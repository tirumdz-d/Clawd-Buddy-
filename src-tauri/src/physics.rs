use crate::desktop_window::SurfaceRect;
use serde::{Deserialize, Serialize};
use std::collections::VecDeque;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum ImpactSeverity {
    None,
    Light,
    Medium,
    Heavy,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub struct CollisionEvent {
    pub severity: ImpactSeverity,
    pub normal_x: f32,
    pub normal_y: f32,
    pub impact_speed: f32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PhysicsConfig {
    pub gravity: f32,
    pub air_drag: f32,
    pub ground_friction: f32,
    pub restitution: f32,
    pub max_speed: f32,
    pub reaction_cooldown_sec: f32,
}

impl Default for PhysicsConfig {
    fn default() -> Self {
        Self {
            gravity: 1850.0,
            air_drag: 0.992,
            ground_friction: 0.84,
            restitution: 0.48,
            max_speed: 2400.0,
            reaction_cooldown_sec: 0.35,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PhysicsBody {
    pub x: f32,
    pub y: f32,
    pub width: f32,
    pub height: f32,
    pub vx: f32,
    pub vy: f32,
    pub rotation: f32,
    pub angular_velocity: f32,
    pub grounded: bool,
    pub is_dragging: bool,
    pub squash_x: f32,
    pub squash_y: f32,
    pub reaction_cooldown: f32,
    pub fall_start_y: Option<f32>,
    #[serde(skip)]
    drag_samples: VecDeque<(f32, f32, f32)>,
}

impl PhysicsBody {
    pub fn new(x: f32, y: f32, width: f32, height: f32) -> Self {
        Self {
            x, y, width, height,
            vx: 0.0, vy: 0.0, rotation: 0.0, angular_velocity: 0.0,
            grounded: false, is_dragging: false,
            squash_x: 1.0, squash_y: 1.0, reaction_cooldown: 0.0,
            fall_start_y: None, drag_samples: VecDeque::with_capacity(8),
        }
    }

    pub fn start_drag(&mut self, pointer_x: f32, pointer_y: f32, now_sec: f32) {
        self.is_dragging = true;
        self.grounded = false;
        self.vx = 0.0;
        self.vy = 0.0;
        self.angular_velocity = 0.0;
        self.fall_start_y = None;
        self.drag_samples.clear();
        self.drag_samples.push_back((pointer_x, pointer_y, now_sec));
    }

    pub fn update_drag(&mut self, target_x: f32, target_y: f32, now_sec: f32) {
        if !self.is_dragging { return; }
        let dx = target_x - self.x;
        self.rotation = (dx * 0.015).clamp(-0.45, 0.45);
        self.x = target_x;
        self.y = target_y;
        self.drag_samples.push_back((target_x, target_y, now_sec));
        while self.drag_samples.len() > 6 { self.drag_samples.pop_front(); }
    }

    pub fn release_throw(&mut self, config: &PhysicsConfig) {
        if !self.is_dragging { return; }
        self.is_dragging = false;
        if self.drag_samples.len() >= 2 {
            let first = self.drag_samples.front().copied().unwrap();
            let last = self.drag_samples.back().copied().unwrap();
            let dt = (last.2 - first.2).max(0.016);
            self.vx = ((last.0 - first.0) / dt).clamp(-config.max_speed, config.max_speed);
            self.vy = ((last.1 - first.1) / dt).clamp(-config.max_speed, config.max_speed);
            self.angular_velocity = (self.vx * 0.008).clamp(-12.0, 12.0);
        }
        self.fall_start_y = Some(self.y);
        self.drag_samples.clear();
    }

    pub fn apply_impulse(&mut self, ix: f32, iy: f32, spin: f32, config: &PhysicsConfig) {
        self.grounded = false;
        self.vx = (self.vx + ix).clamp(-config.max_speed, config.max_speed);
        self.vy = (self.vy + iy).clamp(-config.max_speed, config.max_speed);
        self.angular_velocity = (self.angular_velocity + spin).clamp(-14.0, 14.0);
        if self.fall_start_y.is_none() { self.fall_start_y = Some(self.y); }
    }

    pub fn step(
        &mut self,
        dt: f32,
        bounds: SurfaceRect,
        window_surfaces: &[SurfaceRect],
        config: &PhysicsConfig,
    ) -> Option<CollisionEvent> {
        let dt = dt.clamp(0.001, 0.05);
        self.reaction_cooldown = (self.reaction_cooldown - dt).max(0.0);

        let recover = (dt * 12.0).min(1.0);
        self.squash_x += (1.0 - self.squash_x) * recover;
        self.squash_y += (1.0 - self.squash_y) * recover;

        if self.is_dragging { return None; }

        let prev_bottom = self.y + self.height;

        if !self.grounded {
            self.vy += config.gravity * dt;
            self.vx *= config.air_drag;
            self.vy *= config.air_drag;
            if self.vy > 0.0 && self.fall_start_y.is_none() { self.fall_start_y = Some(self.y); }
        } else {
            self.vx *= config.ground_friction;
            if self.vx.abs() < 4.0 { self.vx = 0.0; }
            self.rotation *= 0.80;
            self.angular_velocity = 0.0;
        }

        self.x += self.vx * dt;
        self.y += self.vy * dt;
        self.rotation += self.angular_velocity * dt;

        let mut strongest_event: Option<CollisionEvent> = None;

        let min_x = bounds.x;
        let max_x = bounds.x + bounds.width - self.width;
        if self.x < min_x {
            let speed = self.vx.abs();
            self.x = min_x;
            self.vx = speed * config.restitution;
            self.angular_velocity *= -0.7;
            strongest_event = self.register_collision(speed, 1.0, 0.0, config);
        } else if self.x > max_x {
            let speed = self.vx.abs();
            self.x = max_x;
            self.vx = -speed * config.restitution;
            self.angular_velocity *= -0.7;
            strongest_event = self.register_collision(speed, -1.0, 0.0, config);
        }

        if self.y < bounds.y {
            let speed = self.vy.abs();
            self.y = bounds.y;
            self.vy = speed * config.restitution;
            strongest_event = self.register_collision(speed, 0.0, 1.0, config);
        }

        let mut landed = false;
        if self.vy >= 0.0 {
            let new_bottom = self.y + self.height;
            let foot_left = self.x + self.width * 0.2;
            let foot_right = self.x + self.width * 0.8;

            for surf in window_surfaces {
                let within_x = foot_right > surf.x && foot_left < surf.x + surf.width;
                let crossed_top = prev_bottom <= surf.y + 8.0 && new_bottom >= surf.y;
                if within_x && crossed_top {
                    self.y = surf.y - self.height;
                    landed = true;
                    if let Some(ev) = self.handle_floor_impact(config) { strongest_event = Some(ev); }
                    break;
                }
            }
        }

        let floor_y = bounds.y + bounds.height - self.height;
        if !landed && self.y >= floor_y {
            self.y = floor_y;
            landed = true;
            if let Some(ev) = self.handle_floor_impact(config) { strongest_event = Some(ev); }
        }

        if !landed && self.grounded {
            let still_supported = (self.y - floor_y).abs() < 2.0
                || window_surfaces.iter().any(|s| {
                    let foot_left = self.x + self.width * 0.2;
                    let foot_right = self.x + self.width * 0.8;
                    foot_right > s.x && foot_left < s.x + s.width && ((self.y + self.height) - s.y).abs() < 4.0
                });
            if !still_supported {
                self.grounded = false;
                self.fall_start_y = Some(self.y);
            }
        }

        strongest_event
    }

    fn handle_floor_impact(&mut self, config: &PhysicsConfig) -> Option<CollisionEvent> {
        let impact_speed = self.vy.abs();
        let fall_distance = self.fall_start_y.map(|start| (self.y - start).max(0.0)).unwrap_or(0.0);

        if impact_speed > 260.0 {
            self.vy = -impact_speed * config.restitution;
            self.vx *= 0.85;
            self.grounded = false;
            self.squash_x = 1.25;
            self.squash_y = 0.75;
        } else {
            self.vy = 0.0;
            self.grounded = true;
            if impact_speed > 60.0 {
                self.squash_x = 1.18;
                self.squash_y = 0.82;
            }
        }
        self.fall_start_y = None;

        let effective_speed = if fall_distance > 420.0 { impact_speed.max(950.0) } else { impact_speed };
        self.register_collision(effective_speed, 0.0, -1.0, config)
    }

    fn register_collision(&mut self, speed: f32, nx: f32, ny: f32, config: &PhysicsConfig) -> Option<CollisionEvent> {
        if self.reaction_cooldown > 0.0 { return None; }
        let severity = if speed >= 900.0 {
            ImpactSeverity::Heavy
        } else if speed >= 420.0 {
            ImpactSeverity::Medium
        } else if speed >= 150.0 {
            ImpactSeverity::Light
        } else {
            ImpactSeverity::None
        };
        if severity == ImpactSeverity::None { return None; }
        self.reaction_cooldown = config.reaction_cooldown_sec;
        Some(CollisionEvent { severity, normal_x: nx, normal_y: ny, impact_speed: speed })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn desktop_1080p() -> SurfaceRect {
        SurfaceRect { x: 0.0, y: 0.0, width: 1920.0, height: 1040.0, is_desktop_floor: true }
    }

    #[test]
    fn clawd_never_escapes_boundaries() {
        let cfg = PhysicsConfig::default();
        let mut body = PhysicsBody::new(100.0, 100.0, 96.0, 96.0);
        body.apply_impulse(2100.0, -1400.0, 8.0, &cfg);
        for _ in 0..240 {
            body.step(1.0 / 60.0, desktop_1080p(), &[], &cfg);
            assert!(body.x >= 0.0 && body.x <= 1920.0 - 96.0);
            assert!(body.y >= 0.0 && body.y <= 1040.0 - 96.0);
        }
    }

    #[test]
    fn throw_velocity_tracks_drag_samples() {
        let cfg = PhysicsConfig::default();
        let mut body = PhysicsBody::new(200.0, 200.0, 96.0, 96.0);
        body.start_drag(200.0, 200.0, 1.00);
        body.update_drag(270.0, 160.0, 1.05);
        body.update_drag(360.0, 110.0, 1.10);
        body.release_throw(&cfg);
        assert!(body.vx > 1000.0);
        assert!(body.vy < -500.0);
    }
}

import { SurfaceRect } from "./types";

export interface CollisionImpact {
  severity: "light" | "medium" | "heavy";
  speed: number;
}

export class PhysicsSim {
  public x = 240;
  public y = 180;
  public width = 80;
  public height = 80;
  public vx = 0;
  public vy = 0;
  public rotation = 0;
  public angularVelocity = 0;
  public grounded = false;
  public isDragging = false;
  public squashX = 1;
  public squashY = 1;
  public facingLeft = false;

  private gravity = 1850;
  private airDrag = 0.992;
  private groundFriction = 0.84;
  private restitution = 0.48;
  private maxSpeed = 2300;
  private reactionCooldown = 0;
  private fallStartY: number | null = null;
  private dragSamples: Array<{ x: number; y: number; t: number }> = [];

  public startDrag(px: number, py: number, nowSec: number): void {
    this.isDragging = true;
    this.grounded = false;
    this.vx = 0;
    this.vy = 0;
    this.angularVelocity = 0;
    this.fallStartY = null;
    this.dragSamples = [{ x: px, y: py, t: nowSec }];
  }

  public updateDrag(targetX: number, targetY: number, nowSec: number): void {
    if (!this.isDragging) return;
    const dx = targetX - this.x;
    this.rotation = Math.max(-0.45, Math.min(0.45, dx * 0.015));
    if (Math.abs(dx) > 1) this.facingLeft = dx < 0;
    this.x = targetX;
    this.y = targetY;
    this.dragSamples.push({ x: targetX, y: targetY, t: nowSec });
    if (this.dragSamples.length > 6) this.dragSamples.shift();
  }

  public releaseThrow(enableThrow: boolean): boolean {
    if (!this.isDragging) return false;
    this.isDragging = false;
    let thrown = false;
    if (enableThrow && this.dragSamples.length >= 2) {
      const a = this.dragSamples[0];
      const b = this.dragSamples[this.dragSamples.length - 1];
      const dt = Math.max(0.016, b.t - a.t);
      this.vx = Math.max(-this.maxSpeed, Math.min(this.maxSpeed, (b.x - a.x) / dt));
      this.vy = Math.max(-this.maxSpeed, Math.min(this.maxSpeed, (b.y - a.y) / dt));
      this.angularVelocity = Math.max(-12, Math.min(12, this.vx * 0.008));
      thrown = Math.hypot(this.vx, this.vy) > 250;
    }
    this.fallStartY = this.y;
    this.dragSamples = [];
    return thrown;
  }

  public applyImpulse(ix: number, iy: number, spin = 0): void {
    this.grounded = false;
    this.vx = Math.max(-this.maxSpeed, Math.min(this.maxSpeed, this.vx + ix));
    this.vy = Math.max(-this.maxSpeed, Math.min(this.maxSpeed, this.vy + iy));
    this.angularVelocity = Math.max(-14, Math.min(14, this.angularVelocity + spin));
    if (this.fallStartY === null) this.fallStartY = this.y;
  }

  public step(dt: number, bounds: SurfaceRect, windowSurfaces: SurfaceRect[]): CollisionImpact | null {
    const stepDt = Math.max(0.001, Math.min(0.05, dt));
    this.reactionCooldown = Math.max(0, this.reactionCooldown - stepDt);

    const rec = Math.min(1, stepDt * 12);
    this.squashX += (1 - this.squashX) * rec;
    this.squashY += (1 - this.squashY) * rec;

    if (this.isDragging) return null;

    const prevBottom = this.y + this.height;

    if (!this.grounded) {
      this.vy += this.gravity * stepDt;
      this.vx *= this.airDrag;
      this.vy *= this.airDrag;
      if (this.vy > 0 && this.fallStartY === null) this.fallStartY = this.y;
    } else {
      this.vx *= this.groundFriction;
      if (Math.abs(this.vx) < 4) this.vx = 0;
      this.rotation *= 0.8;
      this.angularVelocity = 0;
    }

    this.x += this.vx * stepDt;
    this.y += this.vy * stepDt;
    this.rotation += this.angularVelocity * stepDt;

    let impact: CollisionImpact | null = null;
    const register = (speed: number): CollisionImpact | null => {
      if (this.reactionCooldown > 0) return null;
      const severity = speed >= 900 ? "heavy" : speed >= 420 ? "medium" : speed >= 150 ? "light" : null;
      if (!severity) return null;
      this.reactionCooldown = 0.35;
      return { severity, speed };
    };

    const minX = bounds.x;
    const maxX = bounds.x + bounds.width - this.width;
    if (this.x < minX) {
      const spd = Math.abs(this.vx);
      this.x = minX;
      this.vx = spd * this.restitution;
      this.angularVelocity *= -0.7;
      impact = register(spd) ?? impact;
    } else if (this.x > maxX) {
      const spd = Math.abs(this.vx);
      this.x = maxX;
      this.vx = -spd * this.restitution;
      this.angularVelocity *= -0.7;
      impact = register(spd) ?? impact;
    }

    if (this.y < bounds.y) {
      const spd = Math.abs(this.vy);
      this.y = bounds.y;
      this.vy = spd * this.restitution;
      impact = register(spd) ?? impact;
    }

    let landed = false;
    const handleFloor = (): CollisionImpact | null => {
      const spd = Math.abs(this.vy);
      const fallDist = this.fallStartY !== null ? Math.max(0, this.y - this.fallStartY) : 0;
      if (spd > 260) {
        this.vy = -spd * this.restitution;
        this.vx *= 0.85;
        this.grounded = false;
        this.squashX = 1.26;
        this.squashY = 0.74;
      } else {
        this.vy = 0;
        this.grounded = true;
        if (spd > 60) {
          this.squashX = 1.18;
          this.squashY = 0.82;
        }
      }
      this.fallStartY = null;
      return register(fallDist > 420 ? Math.max(spd, 950) : spd);
    };

    if (this.vy >= 0) {
      const newBottom = this.y + this.height;
      const footL = this.x + this.width * 0.2;
      const footR = this.x + this.width * 0.8;
      for (const s of windowSurfaces) {
        if (footR > s.x && footL < s.x + s.width && prevBottom <= s.y + 8 && newBottom >= s.y) {
          this.y = s.y - this.height;
          landed = true;
          impact = handleFloor() ?? impact;
          break;
        }
      }
    }

    const floorY = bounds.y + bounds.height - this.height;
    if (!landed && this.y >= floorY) {
      this.y = floorY;
      landed = true;
      impact = handleFloor() ?? impact;
    }

    if (!landed && this.grounded) {
      const footL = this.x + this.width * 0.2;
      const footR = this.x + this.width * 0.8;
      const supported =
        Math.abs(this.y - floorY) < 2 ||
        windowSurfaces.some(
          (s) => footR > s.x && footL < s.x + s.width && Math.abs(this.y + this.height - s.y) < 4
        );
      if (!supported) {
        this.grounded = false;
        this.fallStartY = this.y;
      }
    }

    return impact;
  }
}

import { AnimationController } from "./animationController";
import { AudioManager } from "./audioManager";
import { EmotionSystem } from "./emotionSystem";
import { PhysicsSim } from "./physicsSim";
import { SpeechBubble } from "./speechBubble";
import { SpriteRenderer } from "./spriteRenderer";
import { Hitbox, SurfaceRect } from "./types";

interface ToyBall {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  rot: number;
  dragging: boolean;
  kickCooldown: number;
}

export class ToysSystem {
  public laserActive = false;
  public ball: ToyBall | null = null;
  private laserCooldown = 0;

  constructor(
    private physics: PhysicsSim,
    private anim: AnimationController,
    private emotion: EmotionSystem,
    private audio: AudioManager,
    private speech: SpeechBubble
  ) {}

  public toggleLaser(): boolean {
    this.laserActive = !this.laserActive;
    if (this.laserActive) {
      this.audio.play("cmd_beep", 60);
      this.speech.say("Cham do kia!! Bat no!!", 2.2);
    }
    return this.laserActive;
  }

  public toggleBall(): boolean {
    if (this.ball) {
      this.ball = null;
      this.audio.play("pop", 60);
      return false;
    }
    this.ball = {
      x: Math.max(80, Math.min(window.innerWidth - 80, this.physics.x + (Math.random() < 0.5 ? -140 : 140))),
      y: Math.max(80, this.physics.y - 120),
      vx: (Math.random() - 0.5) * 320,
      vy: -200,
      radius: 20,
      rot: 0,
      dragging: false,
      kickCooldown: 0,
    };
    this.audio.play("bounce", 60);
    this.speech.say("Bong ne! Da chung di!", 2.2);
    return true;
  }

  public getBallHitbox(dpr: number): Hitbox | null {
    if (!this.ball) return null;
    const r = this.ball.radius + 8;
    return {
      x: (this.ball.x - r) * dpr,
      y: (this.ball.y - r) * dpr,
      width: r * 2 * dpr,
      height: r * 2 * dpr,
    };
  }

  public onPointerDown(x: number, y: number): boolean {
    if (this.ball && Math.hypot(x - this.ball.x, y - this.ball.y) <= this.ball.radius + 10) {
      this.ball.dragging = true;
      this.ball.vx = 0;
      this.ball.vy = 0;
      return true;
    }
    return false;
  }

  public onPointerMove(x: number, y: number, dx: number, dy: number): boolean {
    if (this.ball && this.ball.dragging) {
      this.ball.x = x;
      this.ball.y = y;
      this.ball.vx = dx * 28;
      this.ball.vy = dy * 28;
      return true;
    }
    return false;
  }

  public onPointerUp(): boolean {
    if (this.ball && this.ball.dragging) {
      this.ball.dragging = false;
      this.audio.play("jump", 70);
      return true;
    }
    return false;
  }

  public update(dt: number, cursor: { x: number; y: number }, bounds: SurfaceRect): boolean {
    let overridingBehavior = false;
    this.laserCooldown = Math.max(0, this.laserCooldown - dt);

    const clawdCx = this.physics.x + this.physics.width / 2;
    const clawdCy = this.physics.y + this.physics.height * 0.72;

    // 1. Red Laser Pointer Chase!
    if (this.laserActive && !this.physics.isDragging) {
      overridingBehavior = true;
      const dx = cursor.x - clawdCx;
      const dy = cursor.y - clawdCy;
      const dist = Math.hypot(dx, dy);

      if (this.physics.grounded) {
        if (Math.abs(dx) > 22) {
          const dir = dx > 0 ? 1 : -1;
          this.physics.vx = dir * Math.min(340, 180 + Math.abs(dx) * 0.65);
          this.physics.facingLeft = dir < 0;
          this.anim.request("Run");
          if (Math.random() < dt * 8) this.audio.play("footstep", 140);
        }
        // Leap toward laser dot when close or laser is elevated
        if (dist < 160 && dy < -30 && this.laserCooldown <= 0) {
          this.laserCooldown = 0.85;
          this.physics.applyImpulse(dx * 2.2, -560);
          this.anim.request("Jump", true);
          this.audio.play("jump", 120);
          this.emotion.applyDelta({ happiness: 3, energy: -1 });
        } else if (dist < 38 && this.laserCooldown <= 0) {
          this.laserCooldown = 1.1;
          this.anim.request("Rolling", true);
          this.physics.applyImpulse((Math.random() - 0.5) * 180, -240, 6);
          this.audio.play("pop", 120);
        }
      }
    }

    // 2. Bouncy Pixel Ball Physics + Clawd Kicking it!
    if (this.ball) {
      const b = this.ball;
      b.kickCooldown = Math.max(0, b.kickCooldown - dt);

      if (!b.dragging) {
        b.vy += 1550 * dt;
        b.vx *= 0.994;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.rot += b.vx * dt * 0.03;

        if (b.x - b.radius < bounds.x) {
          b.x = bounds.x + b.radius;
          b.vx = Math.abs(b.vx) * 0.78;
          this.audio.play("bounce", 90);
        } else if (b.x + b.radius > bounds.x + bounds.width) {
          b.x = bounds.x + bounds.width - b.radius;
          b.vx = -Math.abs(b.vx) * 0.78;
          this.audio.play("bounce", 90);
        }
        if (b.y - b.radius < bounds.y) {
          b.y = bounds.y + b.radius;
          b.vy = Math.abs(b.vy) * 0.78;
        } else if (b.y + b.radius > bounds.y + bounds.height) {
          b.y = bounds.y + bounds.height - b.radius;
          if (Math.abs(b.vy) > 120) {
            b.vy = -Math.abs(b.vy) * 0.72;
            this.audio.play("bounce", 110);
          } else {
            b.vy = 0;
            b.vx *= 0.92;
          }
        }

        // Clawd chases and kicks the ball if laser isn't active
        if (!this.laserActive && !this.physics.isDragging && this.physics.grounded) {
          const dx = b.x - clawdCx;
          const dy = b.y - clawdCy;
          const dist = Math.hypot(dx, dy);

          if (dist < 48 && b.kickCooldown <= 0) {
            b.kickCooldown = 0.65;
            const kickDir = dx >= 0 ? 1 : -1;
            b.vx = kickDir * (380 + Math.random() * 240);
            b.vy = -(420 + Math.random() * 220);
            this.physics.squashX = 1.22;
            this.physics.squashY = 0.82;
            this.anim.request("Celebrate", true);
            this.audio.play("bounce", 70);
            this.emotion.applyDelta({ happiness: 6, affection: 2 });
          } else if (Math.abs(dx) > 40 && Math.abs(dx) < 520) {
            overridingBehavior = true;
            const dir = dx > 0 ? 1 : -1;
            this.physics.vx = dir * 195;
            this.physics.facingLeft = dir < 0;
            this.anim.request("Run");
          }
        }
      }
    }

    return overridingBehavior;
  }

  public render(ctx: CanvasRenderingContext2D, sprites: SpriteRenderer, cursor: { x: number; y: number }): void {
    // Draw bouncy ball
    if (this.ball) {
      sprites.drawTool(ctx, "pixel_ball", this.ball.x, this.ball.y, 3, { rotation: this.ball.rot });
    }

    // Draw crisp pixel glowing red laser dot
    if (this.laserActive) {
      ctx.save();
      ctx.fillStyle = "rgba(255, 50, 50, 0.32)";
      ctx.fillRect(Math.round(cursor.x) - 8, Math.round(cursor.y) - 8, 16, 16);
      ctx.fillStyle = "#FF2E2E";
      ctx.fillRect(Math.round(cursor.x) - 4, Math.round(cursor.y) - 4, 8, 8);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(Math.round(cursor.x) - 1, Math.round(cursor.y) - 1, 2, 2);
      ctx.restore();
    }
  }
}

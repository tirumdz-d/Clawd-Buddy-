import { AnimationController } from "./animationController";
import { AudioManager } from "./audioManager";
import { EmotionSystem } from "./emotionSystem";
import { PhysicsSim } from "./physicsSim";
import { SpriteRenderer, ToolKey } from "./spriteRenderer";
import { AppSettings } from "./types";

export type PlayTool = "hand" | "hammer" | "whip" | "squish" | "tickle";

interface Particle {
  tool: ToolKey;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  scale: number;
}

export class InteractionSystem {
  public activeTool: PlayTool = "hand";
  private particles: Particle[] = [];
  private hammerAnim = 0;
  private hammerPos = { x: 0, y: 0 };
  private whipPoints: Array<{ x: number; y: number; life: number }> = [];
  private squishHeld = false;
  private petAccumulator = 0;
  private tickleAccumulator = 0;
  private shakeAccumulator = 0;
  private lastDragDx = 0;
  private wasHovering = false;
  private hoverGreetCooldown = 0;

  constructor(
    private physics: PhysicsSim,
    private anim: AnimationController,
    private emotion: EmotionSystem,
    private audio: AudioManager
  ) {}

  public spawnParticle(tool: ToolKey, x: number, y: number, vx: number, vy: number, life = 0.85, scale = 2): void {
    this.particles.push({ tool, x, y, vx, vy, life, maxLife: life, scale });
  }

  public triggerHammer(targetX: number, targetY: number, settings: AppSettings): void {
    if (!settings.enableHammer) return;
    this.hammerPos = { x: targetX, y: targetY };
    this.hammerAnim = 0.34;
    this.audio.play("hammer", 95);
    this.physics.squashX = 1.45;
    this.physics.squashY = 0.52;
    this.physics.applyImpulse((Math.random() - 0.5) * 240, -240, (Math.random() - 0.5) * 4);
    this.anim.request("BeingHit", true);
    this.emotion.applyDelta({ annoyance: 18, fear: 12, happiness: -10 });

    const cx = this.physics.x + this.physics.width / 2;
    const cy = this.physics.y + this.physics.height * 0.52;
    for (let i = 0; i < 4; i++) {
      const ang = (Math.PI * 2 * i) / 4;
      this.spawnParticle("star", cx, cy, Math.cos(ang) * 110, Math.sin(ang) * 90 - 60, 0.9, 2);
    }
  }

  public triggerWhip(x: number, y: number, dx: number, dy: number, settings: AppSettings): void {
    if (!settings.enableWhip) return;
    this.whipPoints.push({ x, y, life: 0.25 });
    if (this.whipPoints.length > 14) this.whipPoints.shift();

    const inside =
      x >= this.physics.x &&
      x <= this.physics.x + this.physics.width &&
      y >= this.physics.y + this.physics.height * 0.35 &&
      y <= this.physics.y + this.physics.height;

    if (inside && Math.hypot(dx, dy) > 8) {
      this.audio.play("whip", 140);
      const dir = dx >= 0 ? 1 : -1;
      this.physics.applyImpulse(dir * 520, -480, dir * 5);
      this.anim.request(Math.random() < 0.5 ? "Angry" : "Scared", true);
      this.emotion.applyDelta({ fear: 16, annoyance: 22, happiness: -12 });
      this.spawnParticle("anger", this.physics.x + this.physics.width * 0.78, this.physics.y + this.physics.height * 0.45, dir * 40, -50, 0.8, 2);
    }
  }

  public beginSquish(settings: AppSettings): void {
    if (!settings.enableSquish) return;
    this.squishHeld = true;
    this.anim.request("BeingSquished", true);
  }

  public releaseSquish(): void {
    if (!this.squishHeld) return;
    this.squishHeld = false;
    this.physics.squashX = 0.78;
    this.physics.squashY = 1.32;
    this.physics.applyImpulse(0, -260);
    this.audio.play("pop", 60);
    this.anim.request("Shocked", true);
    this.emotion.applyDelta({ curiosity: 5, annoyance: 4 });
  }

  public handleHover(x: number, y: number, speed: number, settings: AppSettings): void {
    const inside =
      x >= this.physics.x + this.physics.width * 0.14 &&
      x <= this.physics.x + this.physics.width * 0.86 &&
      y >= this.physics.y + this.physics.height * 0.42 &&
      y <= this.physics.y + this.physics.height;

    if (!inside) {
      this.wasHovering = false;
      this.petAccumulator = 0;
      this.tickleAccumulator = 0;
      return;
    }
    if (this.physics.isDragging) return;

    // Cute gentle greeting wave when pointer first enters Clawd while idle!
    if (!this.wasHovering) {
      this.wasHovering = true;
      if (this.hoverGreetCooldown <= 0 && this.activeTool === "hand") {
        const cur = this.anim.getState();
        if (cur === "Idle" || cur === "Sit" || cur === "LookingLeft" || cur === "LookingRight") {
          this.anim.request("Wave");
          this.hoverGreetCooldown = 6.0;
        }
      }
      return;
    }

    const sens = settings.interactionSensitivity;
    if (this.activeTool === "tickle") {
      this.tickleAccumulator += speed * sens;
      if (this.tickleAccumulator > 75) {
        this.tickleAccumulator = 0;
        this.audio.play("happy", 180);
        this.anim.request("BeingTickled", false);
        if (this.physics.grounded) this.physics.applyImpulse((Math.random() - 0.5) * 160, -200);
        this.emotion.applyDelta({ happiness: 6, annoyance: 3 });
        if (this.emotion.stats.annoyance > 72) {
          this.anim.request("Angry", true);
          this.audio.play("angry", 220);
          this.spawnParticle("anger", this.physics.x + this.physics.width * 0.78, this.physics.y + this.physics.height * 0.45, 20, -40, 0.8, 2);
        }
      }
    } else if (this.activeTool === "hand" && settings.enablePetting && speed > 2.2 && speed < 34) {
      // Smooth petting: requires actual rubbing motion across Clawd, plays cute ^ ^ pet_1/pet_2!
      this.petAccumulator += speed * sens;
      if (this.petAccumulator > 130) {
        this.petAccumulator = 0;
        this.anim.request("BeingStroked", false);
        this.physics.squashX = 1.08;
        this.physics.squashY = 0.93;
        this.audio.play("happy", 320);
        this.emotion.applyDelta({ happiness: 8, affection: 10, fear: -8, annoyance: -10 });
        this.spawnParticle(
          "heart",
          this.physics.x + this.physics.width * (0.3 + Math.random() * 0.4),
          this.physics.y + this.physics.height * 0.44,
          (Math.random() - 0.5) * 32,
          -62,
          0.95,
          2
        );
      }
    }
  }

  public poke(): void {
    this.physics.squashX = 1.22;
    this.physics.squashY = 0.82;
    this.audio.play("pop", 90);
    if (this.emotion.stats.annoyance > 55) {
      this.anim.request("Angry", true);
      this.spawnParticle("anger", this.physics.x + this.physics.width * 0.78, this.physics.y + this.physics.height * 0.45, 15, -35, 0.7, 2);
    } else {
      this.anim.request("Shocked", true);
    }
    this.emotion.applyDelta({ annoyance: 6, curiosity: 8 });
  }

  public flick(dir: number): void {
    this.audio.play("bounce", 90);
    this.physics.applyImpulse(dir * 680, -390, dir * 7);
    this.anim.request("Shocked", true);
    this.emotion.applyDelta({ annoyance: 10, fear: 6 });
  }

  public flip(): void {
    this.audio.play("jump", 100);
    this.physics.applyImpulse(0, -520, 12);
    this.anim.request("Celebrate", true);
  }

  public trackDragShake(dx: number): void {
    if (dx * this.lastDragDx < -18) {
      this.shakeAccumulator++;
      if (this.shakeAccumulator > 6) {
        this.shakeAccumulator = 0;
        this.anim.request("Dizzy", true);
        this.audio.play("scared", 200);
        this.emotion.applyDelta({ fear: 12, annoyance: 12 });
      }
    }
    this.lastDragDx = dx;
  }

  public update(dt: number): void {
    if (this.hoverGreetCooldown > 0) this.hoverGreetCooldown = Math.max(0, this.hoverGreetCooldown - dt);
    if (this.squishHeld) {
      this.physics.squashX = Math.min(1.48, this.physics.squashX + dt * 1.4);
      this.physics.squashY = Math.max(0.45, this.physics.squashY - dt * 1.4);
    }
    if (this.hammerAnim > 0) this.hammerAnim = Math.max(0, this.hammerAnim - dt);

    for (let i = this.whipPoints.length - 1; i >= 0; i--) {
      this.whipPoints[i].life -= dt;
      if (this.whipPoints[i].life <= 0) this.whipPoints.splice(i, 1);
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
  }

  public render(
    ctx: CanvasRenderingContext2D,
    sprites: SpriteRenderer,
    cursor: { x: number; y: number },
    showHoverTool = true
  ): void {
    for (const p of this.particles) {
      sprites.drawTool(ctx, p.tool, p.x, p.y, p.scale, { opacity: Math.max(0, p.life / p.maxLife) });
    }

    if (this.whipPoints.length >= 2) {
      ctx.save();
      ctx.strokeStyle = "#3E2723";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(this.whipPoints[0].x, this.whipPoints[0].y);
      for (let i = 1; i < this.whipPoints.length; i++) {
        ctx.lineTo(this.whipPoints[i].x, this.whipPoints[i].y);
      }
      ctx.stroke();
      ctx.restore();
    }

    if (this.hammerAnim > 0 || (this.activeTool === "hammer" && showHoverTool)) {
      const swinging = this.hammerAnim > 0;
      const hx = swinging ? this.hammerPos.x : cursor.x + 18;
      const hy = swinging ? this.hammerPos.y - 12 : cursor.y - 18;
      sprites.drawTool(ctx, swinging ? "hammer_hit" : "hammer_up", hx, hy, 3);
    }
  }
}

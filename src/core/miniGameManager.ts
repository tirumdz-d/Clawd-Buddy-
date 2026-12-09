import { AudioManager } from "./audioManager";
import { SpriteRenderer } from "./spriteRenderer";

export type MiniGameKind = "none" | "flappy" | "basketball" | "cursor" | "coins";

export class MiniGameManager {
  public active: MiniGameKind = "none";
  private score = 0;
  private best = 0;
  private gameOver = false;
  private x = 220;
  private y = 260;
  private vx = 0;
  private vy = 0;
  private pipes: Array<{ x: number; gapY: number; passed: boolean }> = [];
  private coins: Array<{ x: number; y: number; bad: boolean; vy: number }> = [];
  private hoop = { x: 620, y: 240 };
  private timer = 0;
  private keys = new Set<string>();
  private draggingBall = false;
  private ballStart = { x: 220, y: 420 };

  constructor(private audio: AudioManager) {
    window.addEventListener("keydown", (e) => {
      if (this.active === "none") return;
      this.keys.add(e.code);
      if (e.code === "Escape") {
        this.stop();
      } else if (this.active === "flappy" && e.code === "Space") {
        this.flap();
      } else if (this.gameOver && (e.code === "Space" || e.code === "Enter")) {
        this.start(this.active);
      }
    });
    window.addEventListener("keyup", (e) => this.keys.delete(e.code));
  }

  public isRunning(): boolean {
    return this.active !== "none";
  }

  public start(kind: MiniGameKind): void {
    this.active = kind;
    this.score = 0;
    this.gameOver = false;
    this.timer = 0;
    this.best = Number(localStorage.getItem(`clawd_best_${kind}`) ?? "0");
    this.pipes = [];
    this.coins = [];

    const cx = window.innerWidth / 2;
    const cy = window.innerHeight / 2;

    if (kind === "flappy") {
      this.x = Math.max(140, cx - 220);
      this.y = cy;
      this.vy = -260;
    } else if (kind === "basketball") {
      this.ballStart = { x: cx - 200, y: cy + 120 };
      this.x = this.ballStart.x;
      this.y = this.ballStart.y;
      this.vx = 0; this.vy = 0;
      this.hoop = { x: cx + 200, y: cy - 60 };
    } else if (kind === "cursor") {
      this.x = 120; this.y = 120;
    } else if (kind === "coins") {
      this.x = cx;
      this.y = window.innerHeight - 130;
    }
    this.audio.play("menu", 50);
  }

  public stop(): void {
    this.active = "none";
    this.draggingBall = false;
  }

  private saveBest(): void {
    if (this.score > this.best) {
      this.best = this.score;
      localStorage.setItem(`clawd_best_${this.active}`, String(this.best));
    }
  }

  public flap(): void {
    if (this.active !== "flappy") return;
    if (this.gameOver) {
      this.start("flappy");
      return;
    }
    this.vy = -380;
    this.audio.play("jump", 60);
  }

  public onPointerDown(px: number, py: number): void {
    if (this.active === "flappy") {
      this.flap();
    } else if (this.active === "basketball") {
      if (Math.hypot(px - this.x, py - this.y) < 60) {
        this.draggingBall = true;
      }
    }
  }

  public onPointerUp(px: number, py: number): void {
    if (this.active === "basketball" && this.draggingBall) {
      this.draggingBall = false;
      this.vx = (this.ballStart.x - px) * 5.2;
      this.vy = (this.ballStart.y - py) * 5.2;
      this.audio.play("jump", 80);
    }
  }

  public update(dt: number, cursor: { x: number; y: number }): void {
    if (this.active === "none" || this.gameOver) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.timer += dt;

    if (this.active === "flappy") {
      this.vy += 1100 * dt;
      this.y += this.vy * dt;
      if (this.timer > 1.55) {
        this.timer = 0;
        this.pipes.push({ x: w + 40, gapY: 160 + Math.random() * Math.max(120, h - 380), passed: false });
      }
      for (const p of this.pipes) {
        p.x -= 240 * dt;
        if (!p.passed && p.x + 56 < this.x) {
          p.passed = true;
          this.score++;
          this.saveBest();
          this.audio.play("coin", 60);
        }
        const hitX = this.x + 42 > p.x && this.x + 8 < p.x + 56;
        const hitY = this.y + 8 < p.gapY - 82 || this.y + 48 > p.gapY + 82;
        if (hitX && hitY) {
          this.gameOver = true;
          this.audio.play("hit", 100);
        }
      }
      this.pipes = this.pipes.filter((p) => p.x > -80);
      if (this.y < 0 || this.y > h - 64) {
        this.gameOver = true;
        this.audio.play("hit", 100);
      }
    } else if (this.active === "basketball") {
      if (this.draggingBall) {
        this.x = cursor.x;
        this.y = cursor.y;
      } else if (Math.abs(this.vx) > 1 || Math.abs(this.vy) > 1) {
        this.vy += 1350 * dt;
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        if (Math.hypot(this.x - this.hoop.x, this.y - this.hoop.y) < 42 && this.vy > 0) {
          this.score++;
          this.saveBest();
          this.audio.play("coin", 80);
          this.hoop.y = 140 + Math.random() * Math.max(120, h - 380);
          this.x = this.ballStart.x;
          this.y = this.ballStart.y;
          this.vx = 0; this.vy = 0;
        } else if (this.y > h || this.x > w + 60 || this.x < -60) {
          this.x = this.ballStart.x;
          this.y = this.ballStart.y;
          this.vx = 0; this.vy = 0;
        }
      }
    } else if (this.active === "cursor") {
      const speed = 220 + this.score * 6;
      const dx = cursor.x - this.x;
      const dy = cursor.y - this.y;
      const d = Math.hypot(dx, dy) || 1;
      this.x += (dx / d) * speed * dt;
      this.y += (dy / d) * speed * dt;
      this.score = Math.floor(this.timer * 10);
      this.saveBest();
      if (d < 36) {
        this.gameOver = true;
        this.audio.play("angry", 120);
      }
    } else if (this.active === "coins") {
      const speed = 460;
      if (this.keys.has("ArrowLeft") || this.keys.has("KeyA")) this.x -= speed * dt;
      if (this.keys.has("ArrowRight") || this.keys.has("KeyD")) this.x += speed * dt;
      this.x = Math.max(32, Math.min(w - 96, this.x));
      if (this.timer > 0.65) {
        this.timer = 0;
        this.coins.push({
          x: 60 + Math.random() * (w - 120),
          y: -20,
          bad: Math.random() < 0.25,
          vy: 230 + Math.random() * 140,
        });
      }
      for (const c of this.coins) {
        c.y += c.vy * dt;
        if (Math.hypot(c.x - (this.x + 32), c.y - (this.y + 32)) < 44) {
          c.y = h + 99;
          if (c.bad) {
            this.gameOver = true;
            this.audio.play("hammer", 100);
          } else {
            this.score++;
            this.saveBest();
            this.audio.play("coin", 60);
          }
        }
      }
      this.coins = this.coins.filter((c) => c.y < h + 40);
    }
  }

  public render(ctx: CanvasRenderingContext2D, sprites: SpriteRenderer): void {
    if (this.active === "none") return;

    // Subtle dark pixel HUD banner at top-center
    ctx.save();
    ctx.fillStyle = "#1E1B18";
    ctx.fillRect(window.innerWidth / 2 - 210, 14, 420, 40);
    ctx.strokeStyle = "#D97657";
    ctx.lineWidth = 3;
    ctx.strokeRect(window.innerWidth / 2 - 210, 14, 420, 40);
    ctx.fillStyle = "#FFF5EE";
    ctx.font = "bold 14px monospace";
    ctx.textAlign = "center";
    ctx.fillText(
      `[${this.active.toUpperCase()}] SCORE: ${this.score} | BEST: ${this.best} | ESC: EXIT`,
      window.innerWidth / 2,
      39
    );

    if (this.active === "flappy") {
      ctx.fillStyle = "#4CAF50";
      for (const p of this.pipes) {
        ctx.fillRect(p.x, 0, 56, p.gapY - 82);
        ctx.fillRect(p.x, p.gapY + 82, 56, window.innerHeight - (p.gapY + 82));
      }
      sprites.drawClawd(ctx, this.vy < 0 ? "jump" : "fall", this.x, this.y, 4);
    } else if (this.active === "basketball") {
      sprites.drawTool(ctx, "hoop", this.hoop.x, this.hoop.y, 5);
      if (this.draggingBall) {
        ctx.strokeStyle = "#FFD646";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(this.ballStart.x, this.ballStart.y);
        ctx.lineTo(this.x, this.y);
        ctx.stroke();
      }
      sprites.drawClawd(ctx, "sit", this.x - 32, this.y - 32, 4, { rotation: this.vx * 0.005 });
    } else if (this.active === "cursor") {
      sprites.drawClawd(ctx, "run_1", this.x - 32, this.y - 32, 4);
    } else if (this.active === "coins") {
      for (const c of this.coins) {
        sprites.drawTool(ctx, c.bad ? "hammer_hit" : "coin", c.x, c.y, 3);
      }
      sprites.drawClawd(ctx, "excited", this.x, this.y, 4);
    }

    if (this.gameOver) {
      ctx.fillStyle = "#1E1B18";
      ctx.fillRect(window.innerWidth / 2 - 170, window.innerHeight / 2 - 48, 340, 96);
      ctx.strokeStyle = "#D97657";
      ctx.strokeRect(window.innerWidth / 2 - 170, window.innerHeight / 2 - 48, 340, 96);
      ctx.fillStyle = "#FFD646";
      ctx.font = "bold 18px monospace";
      ctx.fillText("GAME OVER!", window.innerWidth / 2, window.innerHeight / 2 - 8);
      ctx.fillStyle = "#FFF5EE";
      ctx.font = "13px monospace";
      ctx.fillText("SPACE / CLICK TO RETRY — ESC TO EXIT", window.innerWidth / 2, window.innerHeight / 2 + 24);
    }
    ctx.restore();
  }
}

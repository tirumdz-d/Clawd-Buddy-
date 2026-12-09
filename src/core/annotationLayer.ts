import { AudioManager } from "./audioManager";

export type DrawToolKind = "arrow" | "rect" | "circle" | "pen";

export interface ScreenShape {
  type: DrawToolKind;
  color: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  points?: Array<{ x: number; y: number }>;
  label?: string;
}

export interface AiDrawCommand {
  type: "arrow" | "rect" | "circle";
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  r?: number;
  color?: string;
  label?: string;
}

const COLORS = ["#FF5252", "#FFD646", "#4ADE80", "#38BDF8", "#D97657"];

export class AnnotationLayer {
  private toolbar: HTMLDivElement;
  public active = false;
  public tool: DrawToolKind = "arrow";
  public color = "#FF5252";
  private shapes: ScreenShape[] = [];
  private draft: ScreenShape | null = null;

  constructor(private audio: AudioManager, private onStateChange: () => void) {
    this.toolbar = document.createElement("div");
    this.toolbar.className = "draw-toolbar hidden";
    document.body.appendChild(this.toolbar);

    window.addEventListener("keydown", (e) => {
      if (this.active && e.code === "Escape") {
        this.setActive(false);
      } else if (this.active && e.ctrlKey && e.code === "KeyZ") {
        this.undo();
      }
    });
  }

  public getRect(): DOMRect | null {
    return this.active ? this.toolbar.getBoundingClientRect() : null;
  }

  public hasShapes(): boolean {
    return this.shapes.length > 0;
  }

  public setActive(next: boolean): void {
    this.active = next;
    this.draft = null;
    this.toolbar.classList.toggle("hidden", !next);
    if (next) this.renderToolbar();
    this.onStateChange();
  }

  public toggle(): void {
    this.setActive(!this.active);
  }

  public undo(): void {
    this.shapes.pop();
    this.audio.play("menu", 50);
  }

  public clear(): void {
    this.shapes = [];
    this.draft = null;
    this.audio.play("pop", 60);
  }

  /** Converts percentage coordinates (0..100) from AI or Mini CMD into screen pixel shapes! */
  public applyAiCommands(cmds: AiDrawCommand[]): number {
    const W = window.innerWidth;
    const H = window.innerHeight;
    let added = 0;

    for (const c of cmds) {
      const col = c.color && /^#[0-9a-fA-F]{3,8}$/.test(c.color) ? c.color : "#FF5252";
      if (c.type === "arrow") {
        const x1 = ((c.x1 ?? 30) / 100) * W;
        const y1 = ((c.y1 ?? 30) / 100) * H;
        const x2 = ((c.x2 ?? 50) / 100) * W;
        const y2 = ((c.y2 ?? 50) / 100) * H;
        this.shapes.push({ type: "arrow", color: col, x1, y1, x2, y2, label: c.label });
        added++;
      } else if (c.type === "rect") {
        const x1 = (((c.x ?? c.x1 ?? 35) / 100)) * W;
        const y1 = (((c.y ?? c.y1 ?? 35) / 100)) * H;
        const x2 = c.w !== undefined ? x1 + (c.w / 100) * W : ((c.x2 ?? 55) / 100) * W;
        const y2 = c.h !== undefined ? y1 + (c.h / 100) * H : ((c.y2 ?? 55) / 100) * H;
        this.shapes.push({ type: "rect", color: col, x1, y1, x2, y2, label: c.label });
        added++;
      } else if (c.type === "circle") {
        const cx = (((c.x ?? c.x1 ?? 50) / 100)) * W;
        const cy = (((c.y ?? c.y1 ?? 50) / 100)) * H;
        const rad = ((c.r ?? 8) / 100) * Math.min(W, H);
        this.shapes.push({ type: "circle", color: col, x1: cx, y1: cy, x2: cx + rad, y2: cy, label: c.label });
        added++;
      }
    }
    if (added > 0) this.audio.play("draw", 80);
    return added;
  }

  public onPointerDown(x: number, y: number, target: EventTarget | null): boolean {
    if (!this.active) return false;
    if (target instanceof Node && this.toolbar.contains(target)) return false;

    this.draft = {
      type: this.tool,
      color: this.color,
      x1: x,
      y1: y,
      x2: x,
      y2: y,
      points: this.tool === "pen" ? [{ x, y }] : undefined,
    };
    return true;
  }

  public onPointerMove(x: number, y: number): boolean {
    if (!this.active || !this.draft) return false;
    this.draft.x2 = x;
    this.draft.y2 = y;
    if (this.draft.type === "pen" && this.draft.points) {
      this.draft.points.push({ x, y });
    }
    return true;
  }

  public onPointerUp(): boolean {
    if (!this.active || !this.draft) return false;
    const dist = Math.hypot(this.draft.x2 - this.draft.x1, this.draft.y2 - this.draft.y1);
    if (dist > 6 || (this.draft.points && this.draft.points.length > 2)) {
      this.shapes.push(this.draft);
      this.audio.play("draw", 60);
    }
    this.draft = null;
    return true;
  }

  private renderToolbar(): void {
    this.toolbar.innerHTML = `
      <span class="dt-title">DRAW</span>
      <button class="pixel-btn sm ${this.tool === "arrow" ? "active" : ""}" data-tool="arrow">Arrow</button>
      <button class="pixel-btn sm ${this.tool === "rect" ? "active" : ""}" data-tool="rect">Box</button>
      <button class="pixel-btn sm ${this.tool === "circle" ? "active" : ""}" data-tool="circle">Circle</button>
      <button class="pixel-btn sm ${this.tool === "pen" ? "active" : ""}" data-tool="pen">Pen</button>
      <span class="dt-sep"></span>
      ${COLORS.map(
        (c) =>
          `<button class="color-dot ${this.color === c ? "selected" : ""}" data-col="${c}" style="background:${c}"></button>`
      ).join("")}
      <span class="dt-sep"></span>
      <button class="pixel-btn sm" id="dt-undo">Undo</button>
      <button class="pixel-btn sm" id="dt-clear">Clear</button>
      <button class="pixel-btn sm active" id="dt-done">Done (Esc)</button>
    `;

    this.toolbar.querySelectorAll("[data-tool]").forEach((b) =>
      b.addEventListener("click", () => {
        this.tool = (b as HTMLElement).dataset.tool as DrawToolKind;
        this.renderToolbar();
      })
    );
    this.toolbar.querySelectorAll("[data-col]").forEach((b) =>
      b.addEventListener("click", () => {
        this.color = (b as HTMLElement).dataset.col || "#FF5252";
        this.renderToolbar();
      })
    );
    this.toolbar.querySelector("#dt-undo")?.addEventListener("click", () => this.undo());
    this.toolbar.querySelector("#dt-clear")?.addEventListener("click", () => this.clear());
    this.toolbar.querySelector("#dt-done")?.addEventListener("click", () => this.setActive(false));
  }

  private drawShape(ctx: CanvasRenderingContext2D, s: ScreenShape): void {
    ctx.save();
    ctx.strokeStyle = s.color;
    ctx.fillStyle = s.color;
    ctx.lineWidth = 4;
    ctx.lineCap = "square";
    ctx.lineJoin = "miter";

    // Crisp dark pixel shadow under lines so they stay legible on both light & dark desktops
    ctx.shadowColor = "rgba(0,0,0,0.65)";
    ctx.shadowOffsetX = 2;
    ctx.shadowOffsetY = 2;

    if (s.type === "arrow") {
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();

      const ang = Math.atan2(s.y2 - s.y1, s.x2 - s.x1);
      const head = 18;
      ctx.beginPath();
      ctx.moveTo(s.x2, s.y2);
      ctx.lineTo(s.x2 - head * Math.cos(ang - 0.45), s.y2 - head * Math.sin(ang - 0.45));
      ctx.lineTo(s.x2 - head * Math.cos(ang + 0.45), s.y2 - head * Math.sin(ang + 0.45));
      ctx.closePath();
      ctx.fill();
    } else if (s.type === "rect") {
      const rx = Math.min(s.x1, s.x2);
      const ry = Math.min(s.y1, s.y2);
      const rw = Math.abs(s.x2 - s.x1);
      const rh = Math.abs(s.y2 - s.y1);
      ctx.fillStyle = `${s.color}24`;
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeRect(rx, ry, rw, rh);
    } else if (s.type === "circle") {
      const rad = Math.max(8, Math.hypot(s.x2 - s.x1, s.y2 - s.y1));
      ctx.beginPath();
      ctx.arc(s.x1, s.y1, rad, 0, Math.PI * 2);
      ctx.fillStyle = `${s.color}20`;
      ctx.fill();
      ctx.stroke();
    } else if (s.type === "pen" && s.points && s.points.length > 1) {
      ctx.beginPath();
      ctx.moveTo(s.points[0].x, s.points[0].y);
      for (let i = 1; i < s.points.length; i++) {
        ctx.lineTo(s.points[i].x, s.points[i].y);
      }
      ctx.stroke();
    }

    // Optional label tag
    if (s.label) {
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;
      ctx.font = "bold 12px Consolas, monospace";
      const pad = 6;
      const tw = ctx.measureText(s.label).width;
      const lx = Math.max(8, Math.min(window.innerWidth - tw - 20, s.type === "arrow" ? s.x1 : Math.min(s.x1, s.x2)));
      const ly = Math.max(24, (s.type === "arrow" ? s.y1 : Math.min(s.y1, s.y2)) - 10);
      ctx.fillStyle = "#1B1817";
      ctx.fillRect(lx - pad, ly - 15, tw + pad * 2, 20);
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 2;
      ctx.strokeRect(lx - pad, ly - 15, tw + pad * 2, 20);
      ctx.fillStyle = "#FFF8F2";
      ctx.fillText(s.label, lx, ly - 1);
    }

    ctx.restore();
  }

  public render(ctx: CanvasRenderingContext2D): void {
    for (const s of this.shapes) this.drawShape(ctx, s);
    if (this.draft) this.drawShape(ctx, this.draft);
  }
}

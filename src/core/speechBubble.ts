export class SpeechBubble {
  private text = "";
  private life = 0;
  private maxLife = 2.6;

  public say(message: string, durationSec = 2.8): void {
    this.text = message.trim();
    this.life = durationSec;
    this.maxLife = durationSec;
  }

  public update(dt: number): void {
    if (this.life > 0) {
      this.life = Math.max(0, this.life - dt);
    }
  }

  public render(ctx: CanvasRenderingContext2D, anchorX: number, anchorY: number, enabled: boolean): void {
    if (!enabled || this.life <= 0 || !this.text) return;

    const alpha = this.life < 0.4 ? this.life / 0.4 : 1;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = "bold 12px Consolas, monospace";

    const maxChars = 28;
    const words = this.text.split(" ");
    const lines: string[] = [];
    let cur = "";
    for (const w of words) {
      if ((cur + " " + w).trim().length > maxChars && cur) {
        lines.push(cur);
        cur = w;
      } else {
        cur = (cur + " " + w).trim();
      }
    }
    if (cur) lines.push(cur);
    const clipped = lines.slice(0, 3);

    const padX = 8;
    const padY = 6;
    const lineH = 15;
    const boxW = Math.max(60, ...clipped.map((l) => ctx.measureText(l).width)) + padX * 2;
    const boxH = clipped.length * lineH + padY * 2;

    const bx = Math.round(Math.max(10, Math.min(window.innerWidth - boxW - 10, anchorX - boxW / 2)));
    const by = Math.round(Math.max(10, anchorY - boxH - 12));

    // Pixel shadow
    ctx.fillStyle = "#2A211C";
    ctx.fillRect(bx + 3, by + 3, boxW, boxH);

    // Cream box + dark pixel border
    ctx.fillStyle = "#FFF8F2";
    ctx.fillRect(bx, by, boxW, boxH);
    ctx.strokeStyle = "#2A211C";
    ctx.lineWidth = 2;
    ctx.strokeRect(bx, by, boxW, boxH);

    // Little pixel pointer tail
    const tailX = Math.round(Math.max(bx + 10, Math.min(bx + boxW - 14, anchorX)));
    ctx.fillStyle = "#FFF8F2";
    ctx.fillRect(tailX - 3, by + boxH - 1, 6, 6);
    ctx.fillStyle = "#2A211C";
    ctx.fillRect(tailX - 4, by + boxH, 2, 5);
    ctx.fillRect(tailX + 2, by + boxH, 2, 5);
    ctx.fillRect(tailX - 2, by + boxH + 4, 4, 2);

    ctx.fillStyle = "#2A211C";
    clipped.forEach((line, i) => {
      ctx.fillText(line, bx + padX, by + padY + 11 + i * lineH);
    });
    ctx.restore();
  }
}

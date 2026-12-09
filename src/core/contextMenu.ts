export interface MenuAction {
  label: string;
  onClick: () => void;
}

export class ContextMenu {
  private el: HTMLDivElement;
  private open = false;

  constructor(private onVisibilityChange: (open: boolean) => void) {
    this.el = document.createElement("div");
    this.el.className = "pixel-menu hidden";
    document.body.appendChild(this.el);

    window.addEventListener("mousedown", (e) => {
      if (this.open && !this.el.contains(e.target as Node)) {
        this.hide();
      }
    });
  }

  public isOpen(): boolean { return this.open; }

  public getRect(): DOMRect | null {
    return this.open ? this.el.getBoundingClientRect() : null;
  }

  public show(x: number, y: number, items: MenuAction[]): void {
    this.el.innerHTML = "";
    for (const item of items) {
      const btn = document.createElement("button");
      btn.className = "pixel-menu-item";
      btn.textContent = item.label;
      btn.addEventListener("click", () => {
        this.hide();
        item.onClick();
      });
      this.el.appendChild(btn);
    }
    this.open = true;
    this.el.classList.remove("hidden");
    const rect = this.el.getBoundingClientRect();
    const left = Math.min(x, window.innerWidth - rect.width - 10);
    const top = Math.min(y, window.innerHeight - rect.height - 10);
    this.el.style.left = `${Math.max(8, left)}px`;
    this.el.style.top = `${Math.max(8, top)}px`;
    this.onVisibilityChange(true);
  }

  public hide(): void {
    if (!this.open) return;
    this.open = false;
    this.el.classList.add("hidden");
    this.onVisibilityChange(false);
  }
}

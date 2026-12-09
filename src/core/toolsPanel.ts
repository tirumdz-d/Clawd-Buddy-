import { DesktopBridge } from "./desktopBridge";
import { bindPanelDrag, restorePanelPosition } from "./panelDrag";

const TOOLS_POS_KEY = "clawd_pos_tools";

export class ToolsPanel {
  private el: HTMLDivElement;
  private open = false;
  private collapsed = false;
  private tab: "clock" | "pomo" | "notes" | "calc" | "files" = "clock";
  private swRunning = false;
  private swMs = 0;
  private pomoSec = 25 * 60;
  private pomoRunning = false;
  private files: Array<{ name: string; path: string }> = [];
  private timerId: number | null = null;

  constructor(private bridge: DesktopBridge, private onVisibilityChange: (open: boolean) => void) {
    this.el = document.createElement("div");
    this.el.className = "pixel-panel hidden";
    document.body.appendChild(this.el);
    restorePanelPosition(this.el, TOOLS_POS_KEY);
  }

  public isOpen(): boolean { return this.open; }

  public getRect(): DOMRect | null {
    return this.open ? this.el.getBoundingClientRect() : null;
  }

  public resetPanelPosition(): void {
    localStorage.removeItem(TOOLS_POS_KEY);
    this.el.style.left = "auto";
    this.el.style.right = "32px";
    this.el.style.top = "72px";
    this.el.style.bottom = "auto";
  }

  private syncInterval(): void {
    const needTick = this.swRunning || this.pomoRunning || (this.open && !this.collapsed && this.tab === "clock");
    if (needTick && this.timerId === null) {
      this.timerId = window.setInterval(() => {
        if (this.swRunning) this.swMs += 200;
        if (this.pomoRunning && this.pomoSec > 0) this.pomoSec = Math.max(0, this.pomoSec - 0.2);
        if (this.open && !this.collapsed && (this.tab === "clock" || this.tab === "pomo")) {
          this.updateTimersUI();
        }
      }, 200);
    } else if (!needTick && this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  public destroy(): void {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  public toggle(tab?: ToolsPanel["tab"]): void {
    if (tab) this.tab = tab;
    this.open = tab ? true : !this.open;
    this.el.classList.toggle("hidden", !this.open);
    if (this.open) this.render();
    this.syncInterval();
    this.onVisibilityChange(this.open);
  }

  public addDroppedFile(name: string, path: string): void {
    if (!this.files.some((f) => f.path === path && f.name === name)) {
      this.files.push({ name, path });
    }
    this.toggle("files");
  }

  private updateTimersUI(): void {
    const clockEl = this.el.querySelector("#clawd-clock-val");
    if (clockEl) clockEl.textContent = new Date().toLocaleTimeString();
    const swEl = this.el.querySelector("#clawd-sw-val");
    if (swEl) swEl.textContent = `${(this.swMs / 1000).toFixed(1)}s`;
    const pEl = this.el.querySelector("#clawd-pomo-val");
    if (pEl) {
      const m = Math.floor(this.pomoSec / 60);
      const s = Math.floor(this.pomoSec % 60);
      pEl.textContent = `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
    }
  }

  private render(): void {
    this.el.classList.toggle("panel-collapsed", this.collapsed);
    this.el.innerHTML = `
      <div class="panel-header">
        <span>:: CLAWD TOOLS</span>
        <div class="cmd-hdr-btns">
          <button class="pixel-btn sm" id="tp-min">${this.collapsed ? "+" : "_"}</button>
          <button class="pixel-btn sm" id="tp-close">X</button>
        </div>
      </div>
      <div class="panel-tabs ${this.collapsed ? "hidden" : ""}">
        <button class="pixel-btn sm ${this.tab === "clock" ? "active" : ""}" data-tab="clock">Clock</button>
        <button class="pixel-btn sm ${this.tab === "pomo" ? "active" : ""}" data-tab="pomo">Focus</button>
        <button class="pixel-btn sm ${this.tab === "notes" ? "active" : ""}" data-tab="notes">Notes</button>
        <button class="pixel-btn sm ${this.tab === "calc" ? "active" : ""}" data-tab="calc">Calc</button>
        <button class="pixel-btn sm ${this.tab === "files" ? "active" : ""}" data-tab="files">Shelf</button>
      </div>
      <div class="panel-body ${this.collapsed ? "hidden" : ""}" id="tp-body"></div>
    `;

    bindPanelDrag(this.el, TOOLS_POS_KEY, () => this.onVisibilityChange(this.open));
    this.el.querySelector("#tp-min")?.addEventListener("click", () => {
      this.collapsed = !this.collapsed;
      this.render();
      this.syncInterval();
      this.onVisibilityChange(this.open);
    });
    this.el.querySelector("#tp-close")?.addEventListener("click", () => this.toggle());
    this.el.querySelectorAll("[data-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.tab = (btn as HTMLElement).dataset.tab as ToolsPanel["tab"];
        this.render();
        this.syncInterval();
      });
    });

    if (this.collapsed) return;

    const body = this.el.querySelector("#tp-body")!;
    if (this.tab === "clock") {
      body.innerHTML = `
        <div class="big-readout" id="clawd-clock-val">${new Date().toLocaleTimeString()}</div>
        <div class="sub-label">${new Date().toLocaleDateString()}</div>
        <hr class="pixel-hr"/>
        <div class="sub-label">STOPWATCH: <strong id="clawd-sw-val">${(this.swMs / 1000).toFixed(1)}s</strong></div>
        <div class="row">
          <button class="pixel-btn sm" id="sw-toggle">${this.swRunning ? "Pause" : "Start"}</button>
          <button class="pixel-btn sm" id="sw-reset">Reset</button>
        </div>
      `;
      body.querySelector("#sw-toggle")?.addEventListener("click", () => { this.swRunning = !this.swRunning; this.syncInterval(); this.render(); });
      body.querySelector("#sw-reset")?.addEventListener("click", () => { this.swRunning = false; this.swMs = 0; this.syncInterval(); this.render(); });
    } else if (this.tab === "pomo") {
      body.innerHTML = `
        <div class="big-readout" id="clawd-pomo-val">25:00</div>
        <div class="row">
          <button class="pixel-btn sm" id="pomo-toggle">${this.pomoRunning ? "Pause" : "Start"}</button>
          <button class="pixel-btn sm" id="pomo-25">25m</button>
          <button class="pixel-btn sm" id="pomo-5">5m</button>
        </div>
      `;
      this.updateTimersUI();
      body.querySelector("#pomo-toggle")?.addEventListener("click", () => { this.pomoRunning = !this.pomoRunning; this.syncInterval(); this.render(); });
      body.querySelector("#pomo-25")?.addEventListener("click", () => { this.pomoRunning = false; this.pomoSec = 25 * 60; this.syncInterval(); this.render(); });
      body.querySelector("#pomo-5")?.addEventListener("click", () => { this.pomoRunning = false; this.pomoSec = 5 * 60; this.syncInterval(); this.render(); });
    } else if (this.tab === "notes") {
      const saved = localStorage.getItem("clawd_quick_notes") ?? "";
      body.innerHTML = `<textarea id="clawd-notes" class="pixel-input" rows="6" placeholder="Ghi chu nhanh...">${saved}</textarea>`;
      body.querySelector("#clawd-notes")?.addEventListener("input", (e) => {
        localStorage.setItem("clawd_quick_notes", (e.target as HTMLTextAreaElement).value);
      });
    } else if (this.tab === "calc") {
      body.innerHTML = `
        <input id="calc-in" class="pixel-input" placeholder="e.g. (12+8)*3" />
        <div class="row"><button class="pixel-btn sm" id="calc-go">=</button><span id="calc-out">0</span></div>
      `;
      body.querySelector("#calc-go")?.addEventListener("click", () => {
        const expr = (body.querySelector("#calc-in") as HTMLInputElement).value.replace(/[^0-9+\-*/().\s]/g, "");
        try {
          const val = Function(`"use strict"; return (${expr || "0"})`)();
          (body.querySelector("#calc-out") as HTMLElement).textContent = String(val);
        } catch {
          (body.querySelector("#calc-out") as HTMLElement).textContent = "ERR";
        }
      });
    } else if (this.tab === "files") {
      if (this.files.length === 0) {
        body.innerHTML = `<div class="sub-label">Keo tha file vao Clawd de giu tam o day.</div>`;
      } else {
        body.innerHTML = this.files
          .map(
            (f, i) => `
            <div class="file-row">
              <span title="${f.path}">${f.name}</span>
              <button class="pixel-btn sm" data-copy="${i}">Copy</button>
              <button class="pixel-btn sm" data-open="${i}">Open</button>
              <button class="pixel-btn sm" data-del="${i}">X</button>
            </div>`
          )
          .join("");
        body.querySelectorAll("[data-copy]").forEach((b) =>
          b.addEventListener("click", () => {
            const idx = Number((b as HTMLElement).dataset.copy);
            navigator.clipboard?.writeText(this.files[idx].path || this.files[idx].name);
          })
        );
        body.querySelectorAll("[data-open]").forEach((b) =>
          b.addEventListener("click", () => {
            const idx = Number((b as HTMLElement).dataset.open);
            this.bridge.openPath(this.files[idx].path);
          })
        );
        body.querySelectorAll("[data-del]").forEach((b) =>
          b.addEventListener("click", () => {
            this.files.splice(Number((b as HTMLElement).dataset.del), 1);
            this.render();
          })
        );
      }
    }
  }
}

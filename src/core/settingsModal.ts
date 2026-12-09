import { bindPanelDrag, restorePanelPosition } from "./panelDrag";
import { AppSettings, HatId, Personality } from "./types";

const SET_POS_KEY = "clawd_pos_settings";

const HATS: Array<{ id: HatId; label: string }> = [
  { id: "none", label: "None" },
  { id: "crown", label: "Gold Crown" },
  { id: "sunglasses", label: "Sunglasses" },
  { id: "wizard", label: "Wizard Hat" },
  { id: "bow", label: "Pink Bow" },
  { id: "straw_hat", label: "Straw Hat" },
  { id: "headphones", label: "Headphones" },
  { id: "chess_king", label: "Chess King" },
];

export class SettingsModal {
  private el: HTMLDivElement;
  private open = false;
  private collapsed = false;

  constructor(
    private getSettings: () => AppSettings,
    private onSave: (next: AppSettings) => void,
    private onReset: () => void,
    private onResetPos: () => void,
    private onVisibilityChange: (open: boolean) => void
  ) {
    this.el = document.createElement("div");
    this.el.className = "pixel-panel settings-panel hidden";
    document.body.appendChild(this.el);
    restorePanelPosition(this.el, SET_POS_KEY);
  }

  public isOpen(): boolean { return this.open; }
  public resetPanelPosition(): void {
    localStorage.removeItem(SET_POS_KEY);
    this.el.style.left = "32px";
    this.el.style.top = "72px";
    this.el.style.right = "auto";
    this.el.style.bottom = "auto";
  }

  public getRect(): DOMRect | null {
    return this.open ? this.el.getBoundingClientRect() : null;
  }

  public toggle(force?: boolean): void {
    this.open = force !== undefined ? force : !this.open;
    this.el.classList.toggle("hidden", !this.open);
    if (this.open) this.render();
    this.onVisibilityChange(this.open);
  }

  private render(): void {
    const s = this.getSettings();
    const chk = (id: string, label: string, val: boolean) =>
      `<label class="set-row"><span>${label}</span><input type="checkbox" id="${id}" ${val ? "checked" : ""}/></label>`;

    this.el.innerHTML = `
      <div class="panel-header">
        <span>:: CLAWD SETTINGS v1.4</span>
        <div class="cmd-hdr-btns"><button class="pixel-btn sm" id="set-min">${this.collapsed ? "+" : "_"}</button><button class="pixel-btn sm" id="set-close">X</button></div>
      </div>
      <div class="panel-body scroll-body ${this.collapsed ? "hidden" : ""}">
        <div class="set-sec">APPEARANCE & WARDROBE (Coins: ${s.coins})</div>
        <label class="set-row"><span>Accessory Hat</span>
          <select id="s-hat" class="pixel-input">
            ${HATS.map((h) => `<option value="${h.id}" ${s.equippedHat === h.id ? "selected" : ""}>${h.label}</option>`).join("")}
          </select>
        </label>
        <label class="set-row"><span>Size</span>
          <select id="s-size" class="pixel-input">
            ${["small", "medium", "large", "custom"].map((v) => `<option value="${v}" ${s.sizePreset === v ? "selected" : ""}>${v}</option>`).join("")}
          </select>
        </label>
        <label class="set-row"><span>Custom Scale (${s.customScale}x)</span>
          <input type="range" id="s-scale" min="3" max="8" step="1" value="${s.customScale}"/>
        </label>
        <label class="set-row"><span>Opacity (${Math.round(s.opacity * 100)}%)</span>
          <input type="range" id="s-opacity" min="0.3" max="1" step="0.05" value="${s.opacity}"/>
        </label>
        ${chk("s-bubbles", "Cute Speech Bubbles", s.showSpeechBubbles)}
        ${chk("s-ontop", "Always On Top", s.alwaysOnTop)}
        ${chk("s-lock", "Click-Through Lock (Tray de tat)", s.clickThroughLock)}

        <div class="set-sec">BEHAVIOR & SMART REACTIONS</div>
        <label class="set-row"><span>Personality</span>
          <select id="s-pers" class="pixel-input">
            ${(["Playful", "Shy", "Chaotic", "Sleepy", "Grumpy"] as Personality[]).map((v) => `<option value="${v}" ${s.personality === v ? "selected" : ""}>${v}</option>`).join("")}
          </select>
        </label>
        ${chk("s-coding", "Auto Laptop Code (VS Code / IDEs)", s.reactToCodingApps)}
        ${chk("s-sysaudio", "Dance to Real Windows Music (WASAPI)", s.reactToSystemAudio)}
        ${chk("s-media", "React to Video Apps (Popcorn)", s.reactToMediaApps)}
        ${chk("s-auto", "Autonomous Movement", s.autonomousMovement)}
        ${chk("s-rand", "Random Cute Events", s.randomEvents)}
        ${chk("s-follow", "Cursor Following", s.cursorFollowing)}

        <div class="set-sec">AI API & STOCKFISH CHESS</div>
        <label class="set-row"><span>AI Base URL</span></label>
        <input id="s-aiurl" class="pixel-input" value="${s.aiBaseUrl}" placeholder="https://api.openai.com/v1"/>
        <label class="set-row"><span>AI API Key</span></label>
        <input id="s-aikey" type="password" class="pixel-input" value="${s.aiApiKey}" placeholder="sk-... (optional for Ollama)"/>
        <label class="set-row"><span>AI Model</span></label>
        <input id="s-aimod" class="pixel-input" value="${s.aiModel}" placeholder="gpt-4o-mini"/>
        <label class="set-row"><span>Stockfish.exe Path</span></label>
        <input id="s-sf" class="pixel-input" value="${s.stockfishPath}" placeholder="C:\\path\\to\\stockfish.exe"/>

        <div class="set-sec">INTERACTION, AUDIO & SYSTEM</div>
        ${chk("s-hammer", "Enable Hammer (Bonk)", s.enableHammer)}
        ${chk("s-whip", "Enable Whip", s.enableWhip)}
        ${chk("s-squish", "Enable Squish", s.enableSquish)}
        ${chk("s-throw", "Enable Throw", s.enableThrow)}
        ${chk("s-pet", "Enable Petting", s.enablePetting)}
        <label class="set-row"><span>Volume (${Math.round(s.masterVolume * 100)}%)</span>
          <input type="range" id="s-vol" min="0" max="1" step="0.05" value="${s.masterVolume}"/>
        </label>
        ${chk("s-typing", "Tiny 8-bit Keyboard Clack (Coding)", s.typingSound)}
        ${chk("s-mute", "Mute Audio", s.muted)}
        ${chk("s-low", "Low Power Mode (30 FPS)", s.lowPowerMode)}
        ${chk("s-full", "Pause When Fullscreen", s.pauseWhenFullscreen)}
        ${chk("s-startup", "Start with Windows (Registry)", s.startWithWindows)}

        <div class="row" style="margin-top:10px;">
          <button class="pixel-btn sm active" id="set-save">Save</button>
          <button class="pixel-btn sm" id="set-pos">Reset Pos</button>
          <button class="pixel-btn sm" id="set-reset">Reset All</button>
        </div>
      </div>
    `;

    this.el.classList.toggle("panel-collapsed", this.collapsed);
    bindPanelDrag(this.el, SET_POS_KEY, () => this.onVisibilityChange(this.open));
    this.el.querySelector("#set-min")?.addEventListener("click", () => { this.collapsed = !this.collapsed; this.render(); this.onVisibilityChange(this.open); });
    this.el.querySelector("#set-close")?.addEventListener("click", () => this.toggle(false));
    this.el.querySelector("#set-pos")?.addEventListener("click", () => this.onResetPos());
    this.el.querySelector("#set-reset")?.addEventListener("click", () => { this.onReset(); this.render(); });
    this.el.querySelector("#set-save")?.addEventListener("click", () => {
      const q = <T extends HTMLElement>(id: string) => this.el.querySelector(`#${id}`) as T;
      const next: AppSettings = {
        ...s,
        equippedHat: q<HTMLSelectElement>("s-hat").value as HatId,
        sizePreset: q<HTMLSelectElement>("s-size").value as AppSettings["sizePreset"],
        customScale: Number(q<HTMLInputElement>("s-scale").value),
        opacity: Number(q<HTMLInputElement>("s-opacity").value),
        showSpeechBubbles: q<HTMLInputElement>("s-bubbles").checked,
        alwaysOnTop: q<HTMLInputElement>("s-ontop").checked,
        clickThroughLock: q<HTMLInputElement>("s-lock").checked,
        personality: q<HTMLSelectElement>("s-pers").value as Personality,
        reactToCodingApps: q<HTMLInputElement>("s-coding").checked,
        reactToSystemAudio: q<HTMLInputElement>("s-sysaudio").checked,
        reactToMediaApps: q<HTMLInputElement>("s-media").checked,
        autonomousMovement: q<HTMLInputElement>("s-auto").checked,
        randomEvents: q<HTMLInputElement>("s-rand").checked,
        cursorFollowing: q<HTMLInputElement>("s-follow").checked,
        aiBaseUrl: q<HTMLInputElement>("s-aiurl").value.trim(),
        aiApiKey: q<HTMLInputElement>("s-aikey").value.trim(),
        aiModel: q<HTMLInputElement>("s-aimod").value.trim(),
        stockfishPath: q<HTMLInputElement>("s-sf").value.trim(),
        enableHammer: q<HTMLInputElement>("s-hammer").checked,
        enableWhip: q<HTMLInputElement>("s-whip").checked,
        enableSquish: q<HTMLInputElement>("s-squish").checked,
        enableThrow: q<HTMLInputElement>("s-throw").checked,
        enablePetting: q<HTMLInputElement>("s-pet").checked,
        masterVolume: Number(q<HTMLInputElement>("s-vol").value),
        typingSound: q<HTMLInputElement>("s-typing").checked,
        muted: q<HTMLInputElement>("s-mute").checked,
        lowPowerMode: q<HTMLInputElement>("s-low").checked,
        pauseWhenFullscreen: q<HTMLInputElement>("s-full").checked,
        startWithWindows: q<HTMLInputElement>("s-startup").checked,
      };
      this.onSave(next);
      this.toggle(false);
    });
  }
}

import { AiDrawCommand, AnnotationLayer } from "./annotationLayer";
import { AudioManager } from "./audioManager";
import { CuteActionKind } from "./behaviorController";
import { DesktopBridge } from "./desktopBridge";
import { EmotionSystem } from "./emotionSystem";
import { bindPanelDrag, restorePanelPosition } from "./panelDrag";
import { AppSettings, ChatMessage, HatId } from "./types";

const CMD_POS_KEY = "clawd_pos_cmd";

export interface MiniCmdActions {
  onBonk: () => void;
  onFeed: () => void;
  onPopcorn: () => void;
  onToggleCode: () => void;
  onToggleMusicParty: () => boolean;
  onToggleLaser: () => boolean;
  onToggleBall: () => boolean;
  onOpenChess: (fen?: string) => void;
  onSetHat: (hat: HatId) => void;
  onCute: (kind: CuteActionKind) => void;
  onAgentState: (state: "idle" | "thinking" | "reading" | "terminal" | "pointing") => void;
  getSettings: () => AppSettings;
  onSaveSettings: (next: AppSettings) => void;
}

interface PendingApproval {
  toolName: "edit_file" | "write_file" | "bash";
  summary: string;
  preview: string;
  args: Record<string, string>;
  resolve: (allowed: boolean) => void;
}

interface TerminalEntry {
  kind: "banner" | "sys" | "user" | "clawd" | "tool" | "err";
  text: string;
  detail?: string;
}

const VALID_HATS: HatId[] = ["none", "crown", "sunglasses", "wizard", "bow", "straw_hat", "headphones", "chess_king"];

function buildClaudeCodePrompt(cwd: string): string {
  return `Ban la Clawd Code — tro ly lap trinh dong lenh (giong Claude Code) tich hop trong ung dung Desktop Pet Clawd tren Windows.
Thu muc lam viec hien tai (cwd): ${cwd}

Nguyen tac tra loi:
- Tra loi bang tieng Viet ngan gon, truc dien, thuc te, KHONG noi nham hay nhap vai ruom ra.
- Khi nguoi dung yeu cau doc file, tim code, sua code, chay lenh, ve len man hinh, hoac dieu khien Clawd nhay/lam dong tac -> HAY GOI TOOL bang duy nhat 1 the <tool>{...}</tool> o cuoi phan hoi.
- Cac tool ho tro:
  1. {"name":"list_dir","args":{"path":""}} — Xem cay thu muc.
  2. {"name":"read_file","args":{"path":"src/main.ts","start_line":1}} — Doc file co so dong.
  3. {"name":"grep","args":{"pattern":"tu_khoa","path":""}} — Tim chuoi trong project.
  4. {"name":"edit_file","args":{"path":"file.ts","old_str":"doan_cu","new_str":"doan_moi"}} — Sua chinh xac 1 doan code (he thong se hoi quyen nguoi dung).
  5. {"name":"write_file","args":{"path":"file.ts","content":"noi_dung"}} — Tao/ghi file moi (he thong se hoi quyen nguoi dung).
  6. {"name":"bash","args":{"command":"git status"}} — Chay lenh PowerShell trong cwd (he thong se hoi quyen nguoi dung).
  7. {"name":"pet_action","args":{"action":"dj|guitar|headbang|vibe_sway|sing|dance|backflip|spin|ramen|boba|gaming|heart_hug|magic|bonk|eat|code|music"}} — Dieu khien Clawd nhay/bieu dien ngay lap tuc!
  8. {"name":"draw_screen","args":{"shapes":[{"type":"arrow","x1":40,"y1":35,"x2":55,"y2":50,"color":"#FF5252","label":"Day"}]}} — Ve mui ten/o vuong/hinh tron (toa do 0..100%).

Neu nguoi dung bao Clawd nhay theo nhac hay lam hanh dong gi, hay goi tool pet_action ngay, dung bao la khong lam duoc.`;
}

export class MiniCmd {
  private el: HTMLDivElement;
  private open = false;
  private collapsed = false;
  private showApiConfig = false;
  private busy = false;
  private cwd = ".";
  private history: ChatMessage[] = [];
  private inputHistory: string[] = [];
  private inputHistoryIdx = -1;
  private pendingApproval: PendingApproval | null = null;
  private entries: TerminalEntry[] = [];

  constructor(
    private bridge: DesktopBridge,
    private audio: AudioManager,
    private emotion: EmotionSystem,
    private annotations: AnnotationLayer,
    private actions: MiniCmdActions,
    private onVisibilityChange: () => void
  ) {
    this.el = document.createElement("div");
    this.el.className = "pixel-panel cmd-panel hidden";
    document.body.appendChild(this.el);
    restorePanelPosition(this.el, CMD_POS_KEY);

    this.initCwd();
  }

  private async initCwd(): Promise<void> {
    const saved = this.actions.getSettings().workspaceCwd;
    if (saved) {
      this.cwd = saved;
    } else {
      this.cwd = await this.bridge.wsGetDefaultCwd();
    }
    this.entries = [{ kind: "banner", text: "" }];
  }

  public isOpen(): boolean { return this.open; }

  public getRect(): DOMRect | null {
    return this.open ? this.el.getBoundingClientRect() : null;
  }

  public resetPanelPosition(): void {
    localStorage.removeItem(CMD_POS_KEY);
    this.el.style.left = "auto";
    this.el.style.top = "auto";
    this.el.style.right = "20px";
    this.el.style.bottom = "20px";
  }

  public toggle(force?: boolean): void {
    this.open = force !== undefined ? force : !this.open;
    this.el.classList.toggle("hidden", !this.open);
    if (this.open) {
      const saved = this.actions.getSettings().workspaceCwd;
      if (saved) this.cwd = saved;
      this.render();
      setTimeout(() => (this.el.querySelector("#cmd-input") as HTMLInputElement | null)?.focus(), 30);
    }
    this.onVisibilityChange();
  }

  private pushEntry(entry: TerminalEntry): void {
    this.entries.push(entry);
    if (this.entries.length > 80) this.entries.shift();
    if (this.open) this.renderLogsOnly();
  }

  private escapeHtml(str: string): string {
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\n/g, "<br/>");
  }

  private renderLogsOnly(): void {
    const out = this.el.querySelector("#cmd-output");
    if (!out) return;
    const s = this.actions.getSettings();
    const shortCwd = this.cwd.length > 42 ? "..." + this.cwd.slice(-39) : this.cwd;

    out.innerHTML = this.entries
      .map((e) => {
        if (e.kind === "banner") {
          return `<div class="cc-banner">
            <div class="cc-logo">▐▛███▜▌<br/>▝▜█████▛▘<br/>&nbsp;&nbsp;▘▘ ▝▝</div>
            <div class="cc-meta">
              <div><strong>Clawd Code</strong> <span class="cc-ver">v1.4</span></div>
              <div class="cc-dim">${this.escapeHtml(s.aiModel || "Offline Mode")} · ${this.escapeHtml(shortCwd)}</div>
              <div class="cc-dim">Go <code>/help</code>, <code>! &lt;lenh&gt;</code>, <code>/ls</code>, <code>/read</code> hoac chat</div>
            </div>
          </div>`;
        }
        if (e.kind === "tool") {
          const detailHtml = e.detail
            ? `<pre class="cc-tool-detail">${this.escapeHtml(e.detail.slice(0, 900))}${e.detail.length > 900 ? "\n..." : ""}</pre>`
            : "";
          return `<div class="cmd-line cc-tool"><span class="cc-dot">⏺</span> <strong>${this.escapeHtml(e.text)}</strong>${detailHtml}</div>`;
        }
        const prefix = e.kind === "user" ? "❯ " : e.kind === "clawd" ? "● " : e.kind === "err" ? "✖ " : "· ";
        return `<div class="cmd-line cmd-${e.kind}">${prefix}${this.escapeHtml(e.text)}</div>`;
      })
      .join("");
    out.scrollTop = out.scrollHeight;
  }

  private askPermission(
    toolName: PendingApproval["toolName"],
    summary: string,
    preview: string,
    args: Record<string, string>
  ): Promise<boolean> {
    return new Promise((resolve) => {
      this.pendingApproval = { toolName, summary, preview, args, resolve };
      this.render();
      this.onVisibilityChange();
    });
  }

  private async executeLocalSlashOrBang(raw: string): Promise<string | null> {
    const text = raw.trim();
    const low = text.toLowerCase();

    // Direct shell execution via `! <command>` (exact Claude Code shortcut!)
    if (text.startsWith("!")) {
      const shellCmd = text.slice(1).trim();
      if (!shellCmd) return "Cu phap: ! <lenh PowerShell> (vi du: ! git status)";
      this.actions.onAgentState("terminal");
      this.pushEntry({ kind: "tool", text: `Bash(${shellCmd})` });
      try {
        const res = await this.bridge.wsRunBash(this.cwd, shellCmd);
        const combined = [res.stdout.trim(), res.stderr.trim()].filter(Boolean).join("\n") || "(khong co output)";
        this.pushEntry({
          kind: "tool",
          text: `Exit ${res.exitCode}${res.timedOut ? " [TIMEOUT]" : ""}`,
          detail: combined,
        });
      } catch (e) {
        this.pushEntry({ kind: "err", text: String(e instanceof Error ? e.message : e) });
      } finally {
        this.actions.onAgentState("idle");
      }
      return "";
    }

    if (low === "/help" || low === "help") {
      return [
        "Claude Code CLI Commands:",
        "  /cwd <path>     Doi thu muc project (hoac cd <path>)",
        "  /ls [dir]       Xem cay file trong project",
        "  /read <file>    Doc noi dung file co so dong",
        "  /grep <text>    Tim kiem code toan project",
        "  ! <lenh>        Chay truc tiep lenh PowerShell trong cwd",
        "  /compact        Rut gon lich su chat cho tiet kiem token",
        "  /clear          Xoa man hinh terminal",
        "  /see [hoi]      Chup & xem man hinh (can model Vision)",
        "  /chess [FEN]    Mo Stockfish Chess Study",
        "  /draw           Ve mui ten / o vuong / hinh tron len man hinh",
        "Pet & Music:",
        "  /music, /dj, /guitar, /headbang, /sing, /dance, /vibe",
        "  /backflip, /spin, /ramen, /boba, /gaming, /hug, /magic, /bonk, /eat",
        "  /laser, /ball, /hat <ten>, /status, /calc <bieu thuc>",
      ].join("\n");
    }

    if (low === "/clear") {
      this.entries = [{ kind: "banner", text: "" }];
      this.history = [];
      this.renderLogsOnly();
      return "";
    }

    if (low === "/compact") {
      this.history = this.history.slice(-2);
      return "Da nen lich su hoi thoai (giu 2 luot gan nhat de tiet kiem token).";
    }

    if (low === "/cwd" || low.startsWith("/cwd ") || low.startsWith("cd ")) {
      const target = low.startsWith("cd ") ? text.slice(3).trim() : text.slice(4).trim();
      if (!target) return `Thu muc hien tai: ${this.cwd}`;
      try {
        const nextCwd = await this.bridge.wsSetCwd(this.cwd, target);
        this.cwd = nextCwd;
        this.actions.onSaveSettings({ ...this.actions.getSettings(), workspaceCwd: nextCwd });
        this.pushEntry({ kind: "tool", text: `CWD -> ${nextCwd}` });
        this.render();
        return "";
      } catch (e) {
        return `Loi doi thu muc: ${String(e instanceof Error ? e.message : e)}`;
      }
    }

    if (low === "/ls" || low.startsWith("/ls ")) {
      const sub = text.slice(3).trim();
      this.actions.onAgentState("reading");
      try {
        const out = await this.bridge.wsListDir(this.cwd, sub);
        this.pushEntry({ kind: "tool", text: `List(${sub || "."})`, detail: out });
      } catch (e) {
        this.pushEntry({ kind: "err", text: String(e instanceof Error ? e.message : e) });
      } finally {
        this.actions.onAgentState("idle");
      }
      return "";
    }

    if (low.startsWith("/read ")) {
      const parts = text.slice(6).trim().split(/\s+/);
      const file = parts[0];
      const start = parts[1] ? Number(parts[1]) : 1;
      this.actions.onAgentState("reading");
      try {
        const out = await this.bridge.wsReadFile(this.cwd, file, start, 80);
        this.pushEntry({ kind: "tool", text: `Read(${file})`, detail: out });
      } catch (e) {
        this.pushEntry({ kind: "err", text: String(e instanceof Error ? e.message : e) });
      } finally {
        this.actions.onAgentState("idle");
      }
      return "";
    }

    if (low.startsWith("/grep ")) {
      const pat = text.slice(6).trim();
      this.actions.onAgentState("reading");
      try {
        const out = await this.bridge.wsGrep(this.cwd, pat, "");
        this.pushEntry({ kind: "tool", text: `Grep("${pat}")`, detail: out });
      } catch (e) {
        this.pushEntry({ kind: "err", text: String(e instanceof Error ? e.message : e) });
      } finally {
        this.actions.onAgentState("idle");
      }
      return "";
    }

    // Pet & Music slash commands
    const cuteMap: Record<string, CuteActionKind> = {
      "/dj": "dj",
      "/guitar": "guitar",
      "/headbang": "headbang",
      "/sing": "sing",
      "/sway": "vibe_sway",
      "/vibe": "vibing",
      "/dance": "dance",
      "/backflip": "backflip",
      "/spin": "spin",
      "/hug": "heart_hug",
      "/ramen": "ramen",
      "/boba": "boba",
      "/gaming": "gaming",
      "/magic": "magic",
      "/shy": "shy_hide",
      "/coffee": "coffee",
      "/roll": "roll",
      "/wave": "wave",
    };
    if (low in cuteMap) {
      this.actions.onCute(cuteMap[low]);
      this.pushEntry({ kind: "tool", text: `Action(${cuteMap[low]})` });
      return "";
    }

    if (low === "/music") {
      const on = this.actions.onToggleMusicParty();
      return on ? "Da bat Music Party Mode (DJ / Guitar / Dance)!" : "Da tat Music Party Mode (van tu nhay khi Windows co nhac).";
    }
    if (low === "/chess" || low.startsWith("/chess ")) {
      const arg = text.slice(6).trim();
      this.actions.onOpenChess(arg || undefined);
      return "Da mo bang Chess Study (Stockfish UCI).";
    }
    if (low === "/laser") {
      const on = this.actions.onToggleLaser();
      return on ? "Da bat tia laser do! (Esc de tat)." : "Da tat tia laser.";
    }
    if (low === "/ball") {
      const on = this.actions.onToggleBall();
      return on ? "Da tha qua bong pixel!" : "Da cat qua bong.";
    }
    if (low.startsWith("/hat")) {
      const hatArg = (text.split(/\s+/)[1] || "").toLowerCase() as HatId;
      if (VALID_HATS.includes(hatArg)) {
        this.actions.onSetHat(hatArg);
        return hatArg === "none" ? "Da thao phu kien." : `Da doi: ${hatArg}`;
      }
      return `Phu kien: ${VALID_HATS.join(", ")}`;
    }
    if (low === "/bonk") { this.actions.onBonk(); return "Bonk!"; }
    if (low === "/eat" || low === "/snack") { this.actions.onFeed(); return "Rop rop~ banh quy!"; }
    if (low === "/popcorn") { this.actions.onPopcorn(); return "Om xo bong ngo!"; }
    if (low === "/code") { this.actions.onToggleCode(); return "Da bat/tat Laptop Code Mode."; }
    if (low === "/status" || low === "/mood") {
      const s = this.emotion.stats;
      const cfg = this.actions.getSettings();
      return `CWD: ${this.cwd}\nModel: ${cfg.aiModel} @ ${cfg.aiBaseUrl}\nMood: ${this.emotion.getDominantMood()} | Coins: ${cfg.coins} | Hat: ${cfg.equippedHat} | Vui:${Math.round(s.happiness)} NL:${Math.round(s.energy)}`;
    }
    if (low.startsWith("/calc ")) {
      const expr = text.slice(6).replace(/[^0-9+\-*/().%\s]/g, "");
      try {
        const val = Function(`"use strict"; return (${expr || "0"})`)();
        return `${expr} = ${val}`;
      } catch {
        return "Bieu thuc khong hop le.";
      }
    }
    if (low.startsWith("/draw")) {
      const parts = text.split(/\s+/);
      const sub = (parts[1] || "").toLowerCase();
      if (sub === "clear") { this.annotations.clear(); return "Da xoa net ve."; }
      if (sub === "arrow" && parts.length >= 6) {
        this.annotations.applyAiCommands([{ type: "arrow", x1: +parts[2], y1: +parts[3], x2: +parts[4], y2: +parts[5], label: parts.slice(6).join(" ") || undefined }]);
        this.actions.onAgentState("pointing");
        return "Da ve mui ten.";
      }
      if (sub === "rect" && parts.length >= 6) {
        this.annotations.applyAiCommands([{ type: "rect", x: +parts[2], y: +parts[3], w: +parts[4], h: +parts[5], label: parts.slice(6).join(" ") || undefined }]);
        this.actions.onAgentState("pointing");
        return "Da ve o vuong.";
      }
      if (sub === "circle" && parts.length >= 5) {
        this.annotations.applyAiCommands([{ type: "circle", x: +parts[2], y: +parts[3], r: +parts[4], label: parts.slice(5).join(" ") || undefined }]);
        this.actions.onAgentState("pointing");
        return "Da ve hinh tron.";
      }
      this.annotations.toggle();
      return "Da bat/tat thanh cong cu ve tay (Esc de xong).";
    }

    // Offline helpful shortcuts if no API key configured
    const s = this.actions.getSettings();
    const isLocalhost = s.aiBaseUrl.includes("localhost") || s.aiBaseUrl.includes("127.0.0.1");
    if (!s.aiApiKey.trim() && !isLocalhost) {
      if (/(nhay|nhac|dj|guitar|quay)/i.test(low)) {
        this.actions.onCute("dj");
        return "Bat DJ len quay luon! (Go /music de tat hoac /guitar, /headbang, /sing)";
      }
      return "Chua cai API Key. Ban van dung duoc full lenh local: /ls, /read, /grep, ! <powershell>, /dj, /guitar, /chess, /draw. Hoac bam [API] de ket noi UnoRouter / OpenRouter / OpenAI / Ollama!";
    }
    return null;
  }

  private async runAgentTool(toolObj: { name: string; args?: Record<string, unknown> }): Promise<{ ok: boolean; output: string; stopLoop?: boolean }> {
    const name = String(toolObj.name || "").toLowerCase();
    const args = (toolObj.args || {}) as Record<string, unknown>;

    try {
      if (name === "list_dir") {
        const p = String(args.path ?? "");
        this.actions.onAgentState("reading");
        const out = await this.bridge.wsListDir(this.cwd, p);
        this.pushEntry({ kind: "tool", text: `List(${p || "."})`, detail: out });
        return { ok: true, output: out };
      }

      if (name === "read_file") {
        const p = String(args.path ?? "");
        const start = args.start_line ? Number(args.start_line) : 1;
        this.actions.onAgentState("reading");
        const out = await this.bridge.wsReadFile(this.cwd, p, start, 100);
        this.pushEntry({ kind: "tool", text: `Read(${p})`, detail: out });
        return { ok: true, output: out };
      }

      if (name === "grep") {
        const pat = String(args.pattern ?? "");
        const p = String(args.path ?? "");
        this.actions.onAgentState("reading");
        const out = await this.bridge.wsGrep(this.cwd, pat, p);
        this.pushEntry({ kind: "tool", text: `Grep("${pat}")`, detail: out });
        return { ok: true, output: out };
      }

      if (name === "pet_action") {
        const act = String(args.action ?? "dance").toLowerCase();
        if (act === "bonk") this.actions.onBonk();
        else if (act === "eat") this.actions.onFeed();
        else if (act === "code") this.actions.onToggleCode();
        else if (act === "music") this.actions.onToggleMusicParty();
        else this.actions.onCute(act as CuteActionKind);
        this.pushEntry({ kind: "tool", text: `ClawdAction(${act})` });
        return { ok: true, output: `Clawd da thuc hien dong tac ${act}.`, stopLoop: true };
      }

      if (name === "draw_screen") {
        const shapes = (Array.isArray(args.shapes) ? args.shapes : []) as AiDrawCommand[];
        const count = this.annotations.applyAiCommands(shapes);
        if (count > 0) this.actions.onAgentState("pointing");
        this.pushEntry({ kind: "tool", text: `DrawScreen(${count} shapes)` });
        return { ok: true, output: `Da ve ${count} hinh len man hinh.`, stopLoop: true };
      }

      if (name === "edit_file") {
        const p = String(args.path ?? "");
        const oldStr = String(args.old_str ?? "");
        const newStr = String(args.new_str ?? "");
        const preview = `- ${oldStr.slice(0, 180)}\n+ ${newStr.slice(0, 180)}`;
        const allowed = await this.askPermission("edit_file", `Edit(${p})`, preview, { path: p });
        if (!allowed) {
          this.pushEntry({ kind: "sys", text: `Nguoi dung tu choi Edit(${p}).` });
          return { ok: false, output: "User denied file edit permission.", stopLoop: true };
        }
        this.actions.onAgentState("terminal");
        const res = await this.bridge.wsEditFile(this.cwd, p, oldStr, newStr);
        this.pushEntry({ kind: "tool", text: `Edit(${p})`, detail: res });
        return { ok: true, output: res };
      }

      if (name === "write_file") {
        const p = String(args.path ?? "");
        const content = String(args.content ?? "");
        const allowed = await this.askPermission("write_file", `Write(${p})`, content.slice(0, 260), { path: p });
        if (!allowed) {
          this.pushEntry({ kind: "sys", text: `Nguoi dung tu choi Write(${p}).` });
          return { ok: false, output: "User denied write_file permission.", stopLoop: true };
        }
        this.actions.onAgentState("terminal");
        const res = await this.bridge.wsWriteFile(this.cwd, p, content);
        this.pushEntry({ kind: "tool", text: `Write(${p})`, detail: res });
        return { ok: true, output: res };
      }

      if (name === "bash") {
        const cmd = String(args.command ?? "");
        const allowed = await this.askPermission("bash", `Bash(${cmd})`, `cwd: ${this.cwd}\n$ ${cmd}`, { command: cmd });
        if (!allowed) {
          this.pushEntry({ kind: "sys", text: `Nguoi dung tu choi chay lenh: ${cmd}` });
          return { ok: false, output: "User denied bash execution.", stopLoop: true };
        }
        this.actions.onAgentState("terminal");
        const res = await this.bridge.wsRunBash(this.cwd, cmd);
        const combined = [res.stdout.trim(), res.stderr.trim()].filter(Boolean).join("\n") || "(no output)";
        this.pushEntry({ kind: "tool", text: `Bash(${cmd}) -> exit ${res.exitCode}`, detail: combined });
        return { ok: res.exitCode === 0, output: `exit=${res.exitCode}\n${combined}` };
      }

      return { ok: false, output: `Tool khong ho tro: ${name}`, stopLoop: true };
    } catch (err) {
      const msg = String(err instanceof Error ? err.message : err);
      this.pushEntry({ kind: "err", text: `Tool ${name}: ${msg}` });
      return { ok: false, output: msg };
    }
  }

  public async handleSend(rawText: string, withScreen = false): Promise<void> {
    if (this.busy) return;
    let text = rawText.trim();
    if (!text && !withScreen) return;

    if (text) {
      this.inputHistory.push(text);
      if (this.inputHistory.length > 40) this.inputHistory.shift();
      this.inputHistoryIdx = this.inputHistory.length;
    }

    if (text.toLowerCase().startsWith("/see")) {
      withScreen = true;
      text = text.slice(4).trim() || "Mo ta ngan gon thu dang hien tren man hinh va dung tool draw_screen chi mui ten neu can.";
    }
    if (!text && withScreen) {
      text = "Quan sat man hinh va giai thich ngan gon cho minh.";
    }

    this.pushEntry({ kind: "user", text: withScreen ? `[Vision] ${text}` : text });

    if (!withScreen) {
      const localReply = await this.executeLocalSlashOrBang(text);
      if (localReply !== null) {
        if (localReply) {
          this.pushEntry({ kind: "clawd", text: localReply });
          this.audio.play("cmd_beep", 80);
        }
        return;
      }
    }

    const s = this.actions.getSettings();
    const isLocal = s.aiBaseUrl.includes("localhost") || s.aiBaseUrl.includes("127.0.0.1");
    if (!s.aiApiKey.trim() && !isLocal) {
      this.pushEntry({ kind: "err", text: "Chua co API Key! Bam [API] de nhap UnoRouter / OpenRouter / OpenAI / Ollama." });
      this.showApiConfig = true;
      this.render();
      return;
    }

    this.busy = true;
    this.actions.onAgentState("thinking");

    try {
      let screenshotDataUrl: string | undefined;
      if (withScreen) {
        this.audio.play("shutter", 100);
        this.pushEntry({ kind: "sys", text: "Dang chup man hinh..." });
        screenshotDataUrl = await this.bridge.captureScreenForAi();
      }

      let currentPrompt = text;
      const sysPrompt = buildClaudeCodePrompt(this.cwd);

      // Claude Code multi-step agent loop (up to 3 tool steps max for speed & safety)
      for (let step = 0; step < 3; step++) {
        const rawReply = await this.bridge.aiChatRequest({
          baseUrl: s.aiBaseUrl,
          apiKey: s.aiApiKey,
          model: s.aiModel,
          systemPrompt: sysPrompt,
          history: this.history,
          userMessage: currentPrompt,
          screenshotDataUrl: step === 0 ? screenshotDataUrl : undefined,
        });

        // Parse optional legacy <draw> tag or universal <tool> tag
        const drawMatch = rawReply.match(/<draw>([\s\S]*?)<\/draw>/i);
        const toolMatch = rawReply.match(/<tool>([\s\S]*?)<\/tool>/i);
        const cleanReply = rawReply
          .replace(/<tool>[\s\S]*?<\/tool>/gi, "")
          .replace(/<draw>[\s\S]*?<\/draw>/gi, "")
          .trim();

        if (cleanReply) {
          this.pushEntry({ kind: "clawd", text: cleanReply });
        }

        if (drawMatch) {
          try {
            const parsed = JSON.parse(drawMatch[1].trim());
            const arr: AiDrawCommand[] = Array.isArray(parsed) ? parsed : [parsed];
            if (this.annotations.applyAiCommands(arr) > 0) this.actions.onAgentState("pointing");
          } catch { /* ignore */ }
        }

        this.history.push({ role: "user", content: currentPrompt });
        this.history.push({ role: "assistant", content: rawReply });
        if (this.history.length > 10) this.history = this.history.slice(-10);

        if (!toolMatch) break;

        let toolJson: { name: string; args?: Record<string, unknown> } | null = null;
        try {
          toolJson = JSON.parse(toolMatch[1].trim());
        } catch {
          break;
        }
        if (!toolJson || !toolJson.name) break;

        const toolRes = await this.runAgentTool(toolJson);
        if (toolRes.stopLoop) break;

        currentPrompt = `[Tool Result: ${toolJson.name}]\n${toolRes.output.slice(0, 3500)}\nHay tra loi ngan gon ket qua cho nguoi dung (hoac goi tool tiep neu that su can).`;
        this.actions.onAgentState("thinking");
      }

      this.audio.play("cmd_beep", 80);
    } catch (err) {
      this.pushEntry({ kind: "err", text: String(err instanceof Error ? err.message : err) });
    } finally {
      this.busy = false;
      this.actions.onAgentState("idle");
    }
  }

  private render(): void {
    const s = this.actions.getSettings();
    const permHtml = this.pendingApproval
      ? `<div class="cc-perm-box">
          <div class="cc-perm-title">⚠ Cho phep Clawd thuc thi: <strong>${this.escapeHtml(this.pendingApproval.summary)}</strong>?</div>
          <pre class="cc-tool-detail">${this.escapeHtml(this.pendingApproval.preview)}</pre>
          <div class="row" style="margin-top:6px;">
            <button class="pixel-btn sm active" id="perm-allow">Allow Once</button>
            <button class="pixel-btn sm" id="perm-deny">Deny</button>
          </div>
        </div>`
      : "";

    this.el.classList.toggle("panel-collapsed", this.collapsed);
    this.el.innerHTML = `
      <div class="panel-header cmd-header">
        <span>:: CLAWD CODE v1.4</span>
        <div class="cmd-hdr-btns">
          <button class="pixel-btn sm ${this.showApiConfig ? "active" : ""}" id="cmd-api-btn">API</button>
          <button class="pixel-btn sm" id="cmd-min">${this.collapsed ? "+" : "_"}</button>
          <button class="pixel-btn sm" id="cmd-close">X</button>
        </div>
      </div>

      <div class="cmd-api-box ${this.showApiConfig && !this.collapsed ? "" : "hidden"}" id="cmd-api-box">
        <div class="cmd-presets">
          <button class="pixel-btn sm" data-preset="unorouter">UnoRouter</button>
          <button class="pixel-btn sm" data-preset="openrouter">OpenRouter</button>
          <button class="pixel-btn sm" data-preset="openai">OpenAI</button>
          <button class="pixel-btn sm" data-preset="deepseek">DeepSeek</button>
          <button class="pixel-btn sm" data-preset="ollama">Ollama</button>
        </div>
        <input id="api-url" class="pixel-input cmd-inp" placeholder="Base URL (OpenAI-compatible /v1)" value="${s.aiBaseUrl}"/>
        <input id="api-key" type="password" class="pixel-input cmd-inp" placeholder="API Key (bo trong neu dung Ollama)" value="${s.aiApiKey}"/>
        <div class="row" style="margin-top:4px;">
          <input id="api-model" class="pixel-input cmd-inp" placeholder="Model (chon model VL/Vision neu muon Xem man hinh)" value="${s.aiModel}"/>
          <button class="pixel-btn sm active" id="api-save">Luu</button>
        </div>
      </div>

      <div class="cmd-output ${this.collapsed ? "hidden" : ""}" id="cmd-output"></div>

      ${!this.collapsed ? permHtml : ""}

      <div class="cmd-quick-bar ${this.collapsed ? "hidden" : ""}">
        <button class="pixel-btn sm" id="cmd-ls">/ls</button>
        <button class="pixel-btn sm" id="cmd-see">Xem MH</button>
        <button class="pixel-btn sm" id="cmd-music">Music DJ</button>
        <button class="pixel-btn sm" id="cmd-chess">Chess</button>
        <button class="pixel-btn sm" id="cmd-draw">Ve</button>
        <button class="pixel-btn sm" id="cmd-clr-draw">Xoa ve</button>
      </div>

      <form class="cmd-form ${this.collapsed ? "hidden" : ""}" id="cmd-form">
        <span class="cmd-prompt">❯</span>
        <input id="cmd-input" class="cmd-text" autocomplete="off" placeholder="Hoi code, /read, /grep, ! git status, /dj..." />
        <button type="submit" class="pixel-btn sm active">Run</button>
      </form>
    `;

    bindPanelDrag(this.el, CMD_POS_KEY, () => this.onVisibilityChange());
    this.renderLogsOnly();

    this.el.querySelector("#cmd-min")?.addEventListener("click", () => {
      this.collapsed = !this.collapsed;
      this.render();
      this.onVisibilityChange();
    });
    this.el.querySelector("#cmd-close")?.addEventListener("click", () => this.toggle(false));
    this.el.querySelector("#cmd-api-btn")?.addEventListener("click", () => {
      this.showApiConfig = !this.showApiConfig;
      this.render();
      this.onVisibilityChange();
    });

    this.el.querySelector("#perm-allow")?.addEventListener("click", () => {
      const p = this.pendingApproval;
      this.pendingApproval = null;
      this.render();
      p?.resolve(true);
    });
    this.el.querySelector("#perm-deny")?.addEventListener("click", () => {
      const p = this.pendingApproval;
      this.pendingApproval = null;
      this.render();
      p?.resolve(false);
    });

    this.el.querySelectorAll("[data-preset]").forEach((b) =>
      b.addEventListener("click", () => {
        const p = (b as HTMLElement).dataset.preset;
        const urlEl = this.el.querySelector("#api-url") as HTMLInputElement;
        const modEl = this.el.querySelector("#api-model") as HTMLInputElement;
        if (p === "unorouter") { urlEl.value = "https://api.unorouter.ai/v1"; modEl.value = "nvidia/nemotron-3.5-super-vl"; }
        if (p === "openrouter") { urlEl.value = "https://openrouter.ai/api/v1"; modEl.value = "nvidia/nemotron-3.5-super-vl:free"; }
        if (p === "openai") { urlEl.value = "https://api.openai.com/v1"; modEl.value = "gpt-4o-mini"; }
        if (p === "deepseek") { urlEl.value = "https://api.deepseek.com/v1"; modEl.value = "deepseek-chat"; }
        if (p === "ollama") { urlEl.value = "http://localhost:11434/v1"; modEl.value = "qwen2.5vl:7b"; }
      })
    );

    this.el.querySelector("#api-save")?.addEventListener("click", () => {
      const next: AppSettings = {
        ...this.actions.getSettings(),
        aiBaseUrl: (this.el.querySelector("#api-url") as HTMLInputElement).value.trim(),
        aiApiKey: (this.el.querySelector("#api-key") as HTMLInputElement).value.trim(),
        aiModel: (this.el.querySelector("#api-model") as HTMLInputElement).value.trim(),
      };
      this.actions.onSaveSettings(next);
      this.showApiConfig = false;
      this.pushEntry({ kind: "sys", text: `Da luu API: ${next.aiModel} @ ${next.aiBaseUrl}` });
      this.render();
      this.onVisibilityChange();
    });

    this.el.querySelector("#cmd-ls")?.addEventListener("click", () => void this.handleSend("/ls", false));
    this.el.querySelector("#cmd-see")?.addEventListener("click", () => {
      const inp = this.el.querySelector("#cmd-input") as HTMLInputElement;
      const q = inp.value.trim();
      inp.value = "";
      void this.handleSend(q, true);
    });
    this.el.querySelector("#cmd-music")?.addEventListener("click", () => void this.handleSend("/music", false));
    this.el.querySelector("#cmd-chess")?.addEventListener("click", () => this.actions.onOpenChess());
    this.el.querySelector("#cmd-draw")?.addEventListener("click", () => this.annotations.toggle());
    this.el.querySelector("#cmd-clr-draw")?.addEventListener("click", () => {
      this.annotations.clear();
      this.pushEntry({ kind: "sys", text: "Da xoa net ve tren man hinh." });
    });

    const inputEl = this.el.querySelector("#cmd-input") as HTMLInputElement | null;
    inputEl?.addEventListener("keydown", (e) => {
      if (e.key === "ArrowUp" && this.inputHistory.length > 0) {
        e.preventDefault();
        this.inputHistoryIdx = Math.max(0, this.inputHistoryIdx - 1);
        inputEl.value = this.inputHistory[this.inputHistoryIdx] || "";
      } else if (e.key === "ArrowDown" && this.inputHistory.length > 0) {
        e.preventDefault();
        this.inputHistoryIdx = Math.min(this.inputHistory.length, this.inputHistoryIdx + 1);
        inputEl.value = this.inputHistory[this.inputHistoryIdx] || "";
      }
    });

    this.el.querySelector("#cmd-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const inp = this.el.querySelector("#cmd-input") as HTMLInputElement;
      const val = inp.value;
      inp.value = "";
      void this.handleSend(val, false);
    });
  }
}

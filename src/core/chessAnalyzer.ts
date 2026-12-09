import { AiDrawCommand, AnnotationLayer } from "./annotationLayer";
import { AudioManager } from "./audioManager";
import { applySingleMove, resolveChessInputToFen, START_FEN } from "./chessMoves";
import { DesktopBridge } from "./desktopBridge";
import { bindPanelDrag, restorePanelPosition } from "./panelDrag";
import { SpeechBubble } from "./speechBubble";
import { AppSettings, BoardCalibration, ChessAnalysisResult } from "./types";

const POS_KEY = "clawd_pos_chess";

const PIECE_UNICODE: Record<string, string> = {
  K: "♔", Q: "♕", R: "♖", B: "♗", N: "♘", P: "♙",
  k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟",
};

const STUDY_PRESETS: Array<{ name: string; input: string }> = [
  { name: "Ban co ban dau (Moi)", input: START_FEN },
  { name: "Caro-Kann Classic (Trang di)", input: "1. e4 c6" },
  { name: "Caro-Kann Advance (Den di)", input: "1. e4 c6 2. d4 d5 3. e5" },
  { name: "London System mau (1.d4 d5 2.Bf4...)", input: "1. d4 d5 2. Bf4 f6 3. c3 Nd7 4. Nf3 Bg4 5. Nh4 b6" },
];

export class ChessAnalyzer {
  private el: HTMLDivElement;
  private open = false;
  private collapsed = false;
  public calibrating = false;
  private calDragStart: { x: number; y: number } | null = null;
  private calDraft: { x: number; y: number; size: number } | null = null;
  private board: BoardCalibration | null = null;

  private rawInput = START_FEN;
  private activeFen = START_FEN;
  private fenHistory: string[] = [START_FEN];
  private lastResult: ChessAnalysisResult | null = null;
  private statusText = "Dan chuoi FEN hoac danh sach nuoc (vd: 1. d4 d5 2. Bf4...) roi bam Phan tich!";
  private aiExplanation = "";
  private busy = false;

  constructor(
    private bridge: DesktopBridge,
    private annotations: AnnotationLayer,
    private audio: AudioManager,
    private speech: SpeechBubble,
    private getSettings: () => AppSettings,
    private onSaveSettings: (next: AppSettings) => void,
    private onClawdReact: (state: "Thinking" | "Pointing" | "Idle") => void,
    private onVisibilityChange: () => void
  ) {
    this.el = document.createElement("div");
    this.el.className = "pixel-panel chess-panel hidden";
    document.body.appendChild(this.el);
    restorePanelPosition(this.el, POS_KEY);

    try {
      const saved = localStorage.getItem("clawd_chess_board");
      if (saved) this.board = JSON.parse(saved);
    } catch { /* ignore */ }

    window.addEventListener("keydown", (e) => {
      if (this.calibrating && e.code === "Escape") {
        this.calibrating = false;
        this.calDragStart = null;
        this.calDraft = null;
        this.onVisibilityChange();
      }
    });
  }

  public isOpen(): boolean { return this.open; }

  public getRect(): DOMRect | null {
    return this.open ? this.el.getBoundingClientRect() : null;
  }

  public resetPanelPosition(): void {
    localStorage.removeItem(POS_KEY);
    this.el.style.left = "auto";
    this.el.style.right = "16px";
    this.el.style.top = "44px";
    this.el.style.bottom = "auto";
  }

  public toggle(force?: boolean): void {
    this.open = force !== undefined ? force : !this.open;
    this.el.classList.toggle("hidden", !this.open);
    if (this.open) this.render();
    this.onVisibilityChange();
  }

  public startBoardCalibration(): void {
    this.calibrating = true;
    this.calDragStart = null;
    this.calDraft = null;
    // Temporarily collapse panel while dragging over board so it NEVER gets in the way!
    this.collapsed = true;
    if (this.open) this.render();
    this.speech.say("Keo khung vuong boc ban co 8x8! (Esc huy)", 4.0);
    this.onVisibilityChange();
  }

  public onPointerDown(x: number, y: number, target: EventTarget | null): boolean {
    if (!this.calibrating) return false;
    if (target instanceof Node && this.el.contains(target)) return false;
    this.calDragStart = { x, y };
    this.calDraft = { x, y, size: 10 };
    return true;
  }

  public onPointerMove(x: number, y: number): boolean {
    if (!this.calibrating || !this.calDragStart) return false;
    const size = Math.max(Math.abs(x - this.calDragStart.x), Math.abs(y - this.calDragStart.y));
    this.calDraft = {
      x: x >= this.calDragStart.x ? this.calDragStart.x : this.calDragStart.x - size,
      y: y >= this.calDragStart.y ? this.calDragStart.y : this.calDragStart.y - size,
      size,
    };
    return true;
  }

  public onPointerUp(): boolean {
    if (!this.calibrating || !this.calDraft) return false;
    if (this.calDraft.size >= 80) {
      this.board = {
        x: Math.round(this.calDraft.x),
        y: Math.round(this.calDraft.y),
        size: Math.round(this.calDraft.size),
        flipped: this.board?.flipped ?? false,
      };
      localStorage.setItem("clawd_chess_board", JSON.stringify(this.board));
      this.statusText = `Da luu khung ban co ${this.board.size}x${this.board.size}px!`;
      this.audio.play("coin", 60);
      this.speech.say("Da can chuan ban co 8x8!", 2.4);
    }
    this.calibrating = false;
    this.collapsed = false;
    this.calDragStart = null;
    this.calDraft = null;
    if (this.open) this.render();
    this.onVisibilityChange();
    return true;
  }

  public renderCalibrationOverlay(ctx: CanvasRenderingContext2D): void {
    if (!this.calibrating) return;
    ctx.save();
    ctx.fillStyle = "rgba(20, 18, 17, 0.25)";
    ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);

    ctx.fillStyle = "#1B1817";
    ctx.fillRect(window.innerWidth / 2 - 220, 16, 440, 36);
    ctx.strokeStyle = "#4ADE80";
    ctx.lineWidth = 3;
    ctx.strokeRect(window.innerWidth / 2 - 220, 16, 440, 36);
    ctx.fillStyle = "#FFF8F2";
    ctx.font = "bold 13px Consolas, monospace";
    ctx.textAlign = "center";
    ctx.fillText("KEO KHUNG VUONG TRUNG 8x8 BAN CO (ESC DE HUY)", window.innerWidth / 2, 39);

    if (this.calDraft && this.calDraft.size > 16) {
      const { x, y, size } = this.calDraft;
      const cell = size / 8;
      ctx.strokeStyle = "#4ADE80";
      ctx.lineWidth = 3;
      ctx.strokeRect(x, y, size, size);
      ctx.lineWidth = 1;
      ctx.strokeStyle = "rgba(74, 222, 128, 0.65)";
      for (let i = 1; i < 8; i++) {
        ctx.beginPath();
        ctx.moveTo(x + cell * i, y); ctx.lineTo(x + cell * i, y + size);
        ctx.moveTo(x, y + cell * i); ctx.lineTo(x + size, y + cell * i);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private squareToPercent(sq: string): { x: number; y: number } | null {
    if (!this.board || sq.length < 2) return null;
    const file = sq.charCodeAt(0) - 97;
    const rank = Number(sq[1]) - 1;
    if (file < 0 || file > 7 || rank < 0 || rank > 7) return null;

    const col = this.board.flipped ? 7 - file : file;
    const row = this.board.flipped ? rank : 7 - rank;
    const cell = this.board.size / 8;
    const px = this.board.x + (col + 0.5) * cell;
    const py = this.board.y + (row + 0.5) * cell;

    return {
      x: (px / window.innerWidth) * 100,
      y: (py / window.innerHeight) * 100,
    };
  }

  public drawTopArrows(): void {
    if (!this.lastResult || this.lastResult.lines.length === 0) return;
    if (!this.board) {
      this.statusText = "Bam [Can ban co] va keo khung 8x8 truoc de ve mui ten trung o!";
      this.render();
      return;
    }

    this.annotations.clear();
    const colors = ["#4ADE80", "#38BDF8", "#FFD646"];
    const cmds: AiDrawCommand[] = [];

    this.lastResult.lines.slice(0, 3).forEach((line, idx) => {
      const from = this.squareToPercent(line.fromSq);
      const to = this.squareToPercent(line.toSq);
      if (from && to) {
        cmds.push({
          type: "arrow",
          x1: from.x,
          y1: from.y,
          x2: to.x,
          y2: to.y,
          color: colors[idx] || "#FFD646",
          label: `#${line.rank} ${line.bestMove} (${line.scoreDisplay})`,
        });
      }
    });

    if (cmds.length > 0) {
      this.annotations.applyAiCommands(cmds);
      this.onClawdReact("Pointing");
      const top = this.lastResult.lines[0];
      this.speech.say(`Nuoc dep: ${top.bestMove} (${top.scoreDisplay})!`, 3.0);
    }
  }

  public async runAnalysis(inputOverride?: string): Promise<ChessAnalysisResult | null> {
    if (this.busy) return null;
    if (inputOverride !== undefined) this.rawInput = inputOverride.trim();

    try {
      const resolved = resolveChessInputToFen(this.rawInput);
      this.activeFen = resolved.fen;
      if (this.fenHistory[this.fenHistory.length - 1] !== this.activeFen) {
        this.fenHistory.push(this.activeFen);
        if (this.fenHistory.length > 40) this.fenHistory.shift();
      }
    } catch (err) {
      this.statusText = `Loi doc FEN/PGN: ${String(err instanceof Error ? err.message : err)}`;
      if (this.open) this.render();
      return null;
    }

    const s = this.getSettings();
    this.busy = true;
    this.aiExplanation = "";
    this.statusText = "Stockfish dang tinh Top 3 nuoc di...";
    this.onClawdReact("Thinking");
    if (this.open) this.render();

    try {
      const res = await this.bridge.analyzeChessFen(this.activeFen, s.stockfishPath, s.chessDepth, 3);
      this.lastResult = res;
      this.statusText = `Xong! Luot ${res.sideToMove === "White" ? "Trang" : "Den"} — Best: ${res.bestMove}`;
      this.audio.play("coin", 80);
      this.onClawdReact("Pointing");
      if (this.board) {
        this.drawTopArrows();
      } else {
        this.speech.say(`Stockfish chon ${res.bestMove}!`, 3.0);
      }
      return res;
    } catch (err) {
      this.statusText = String(err instanceof Error ? err.message : err);
      this.onClawdReact("Idle");
      return null;
    } finally {
      this.busy = false;
      if (this.open) this.render();
    }
  }

  private stepQuickMove(moveText: string): void {
    const trimmed = moveText.trim();
    if (!trimmed) return;
    try {
      // Support multiple space-separated moves at once (e.g. "e4 c6 d4")
      let cur = this.activeFen;
      const parts = trimmed.replace(/\d+\.+/g, " ").split(/\s+/).filter(Boolean);
      for (const m of parts) {
        cur = applySingleMove(cur, m);
      }
      this.activeFen = cur;
      this.rawInput = cur;
      this.fenHistory.push(cur);
      this.lastResult = null;
      this.annotations.clear();
      this.statusText = `Da di "${trimmed}" -> bam Phan tich de xem nuoc tiep theo!`;
      this.render();
    } catch (err) {
      this.statusText = String(err instanceof Error ? err.message : err);
      this.render();
    }
  }

  private renderMiniBoardHtml(): string {
    const boardPart = this.activeFen.split(" ")[0] || "";
    const rows = boardPart.split("/");
    if (rows.length !== 8) return "";

    const grid: string[][] = rows.map((r) => {
      const cells: string[] = [];
      for (const ch of r) {
        if (ch >= "1" && ch <= "8") {
          for (let i = 0; i < Number(ch); i++) cells.push("");
        } else {
          cells.push(ch);
        }
      }
      return cells;
    });

    const flipped = this.board?.flipped ?? false;
    const html: string[] = [];
    for (let vr = 0; vr < 8; vr++) {
      for (let vc = 0; vc < 8; vc++) {
        const r = flipped ? 7 - vr : vr;
        const c = flipped ? 7 - vc : vc;
        const p = grid[r]?.[c] || "";
        const dark = (r + c) % 2 === 1;
        const glyph = p ? (PIECE_UNICODE[p] || p) : "";
        const pieceCls = p ? (p === p.toUpperCase() ? "mb-w" : "mb-b") : "";
        html.push(`<div class="mb-cell ${dark ? "mb-d" : "mb-l"} ${pieceCls}">${glyph}</div>`);
      }
    }
    return `<div class="mini-board" title="The co hien tai Stockfish dang nhin thay">${html.join("")}</div>`;
  }

  public async explainWithAi(): Promise<void> {
    if (!this.lastResult || this.busy) return;
    const s = this.getSettings();
    const isLocal = s.aiBaseUrl.includes("localhost") || s.aiBaseUrl.includes("127.0.0.1");
    if (!s.aiApiKey.trim() && !isLocal) {
      this.aiExplanation = "Chua cai API Key ben thu 3! Mo Mini CMD -> bam [API] de dien Key truoc.";
      this.render();
      return;
    }

    this.busy = true;
    this.aiExplanation = "Clawd dang nho AI giai thich nuoc di...";
    this.onClawdReact("Thinking");
    this.render();

    try {
      const linesSummary = this.lastResult.lines
        .map((l) => `#${l.rank}: ${l.bestMove} (${l.scoreDisplay}, ${l.styleTag}) — PV: ${l.pv.join(" ")}`)
        .join("\n");

      const prompt = `Day la the co FEN (de phan tich/luyen tap): ${this.lastResult.fen}
Luot di: ${this.lastResult.sideToMove}.
Ket qua Stockfish Top 3:
${linesSummary}

Hay giai thich ngan gon bang tieng Viet (3-5 dong):
1. Tai sao nuoc #1 (${this.lastResult.bestMove}) manh nhat?
2. Nuoc nao la lua chon an toan / it rui ro nhat?
3. De doa nao cua doi phuong can chu y?`;

      const reply = await this.bridge.aiChatRequest({
        baseUrl: s.aiBaseUrl,
        apiKey: s.aiApiKey,
        model: s.aiModel,
        systemPrompt: "Ban la HLV co vua than thien ten Clawd. Giai thich ngan gon, de hieu, chinh xac dua tren ket qua Stockfish.",
        history: [],
        userMessage: prompt,
      });
      this.aiExplanation = reply.trim();
      this.audio.play("cmd_beep", 80);
      this.onClawdReact("Pointing");
    } catch (err) {
      this.aiExplanation = `Loi AI: ${String(err instanceof Error ? err.message : err)}`;
      this.onClawdReact("Idle");
    } finally {
      this.busy = false;
      this.render();
    }
  }

  private render(): void {
    const s = this.getSettings();
    const turnLabel = this.activeFen.split(" ")[1] === "b" ? "Luot DEN" : "Luot TRANG";
    const boardInfo = this.board
      ? `Khung: ${this.board.size}px (${this.board.flipped ? "Den duoi" : "Trang duoi"}) | ${turnLabel}`
      : `Chua can ban co | ${turnLabel}`;

    const linesHtml = this.lastResult
      ? this.lastResult.lines
          .map(
            (l) => `
            <div class="chess-line">
              <span class="chess-rank">#${l.rank}</span>
              <strong>${l.bestMove}</strong>
              <span class="chess-score">${l.scoreDisplay}</span>
              <span class="chess-tag">${l.styleTag}</span>
              <div class="chess-pv">${l.pv.join(" ")}</div>
            </div>`
          )
          .join("")
      : "";

    this.el.classList.toggle("panel-collapsed", this.collapsed);
    this.el.innerHTML = `
      <div class="panel-header">
        <span>:: CHESS STUDY (KEO DE DI CHUYEN)</span>
        <div class="cmd-hdr-btns">
          <button class="pixel-btn sm" id="ch-min" title="Thu gon / Mo rong">${this.collapsed ? "+" : "_"}</button>
          <button class="pixel-btn sm" id="ch-close">X</button>
        </div>
      </div>
      <div class="panel-body scroll-body ${this.collapsed ? "hidden" : ""}">
        <div class="chess-top-grid">
          ${this.renderMiniBoardHtml()}
          <div class="chess-mini-side">
            <div class="chess-note">Stockfish chi tinh theo ban co nho ben trai! Dan <strong>FEN</strong> hoac <strong>danh sach nuoc (PGN)</strong> ben duoi.</div>
            <div class="row" style="margin-top:4px;flex-wrap:wrap;">
              <button class="pixel-btn sm" id="ch-cal">Can ban co</button>
              <button class="pixel-btn sm" id="ch-flip">Xoay goc</button>
              <button class="pixel-btn sm" id="ch-clr">Xoa mui ten</button>
            </div>
          </div>
        </div>

        <label class="set-row" style="margin-top:6px;"><span>Stockfish.exe</span>
          <button class="pixel-btn sm" id="ch-detect">Auto tim</button>
        </label>
        <input id="ch-sf" class="pixel-input" value="${s.stockfishPath}" placeholder="Dan duong dan stockfish.exe"/>

        <label class="set-row" style="margin-top:4px;">
          <span>Depth: ${s.chessDepth}</span>
          <input type="range" id="ch-depth" min="10" max="18" step="1" value="${s.chessDepth}"/>
        </label>

        <div class="set-sec">DAN FEN HOAC DANH SACH NUOC (PGN)</div>
        <select id="ch-preset" class="pixel-input" style="margin-bottom:4px;">
          <option value="">-- Chon nhanh the co mau --</option>
          ${STUDY_PRESETS.map((p, i) => `<option value="${i}">${p.name}</option>`).join("")}
        </select>
        <textarea id="ch-fen" class="pixel-input" rows="2" placeholder="Vi du: 1. d4 d5 2. Bf4 f6 3. c3 Nd7 4. Nf3 Bg4 5. Nh4 b6">${this.rawInput}</textarea>

        <div class="row">
          <input id="ch-step" class="pixel-input" placeholder="Di them nuoc (vd: e3 hoac Nc6)"/>
          <button class="pixel-btn sm" id="ch-step-go">Di</button>
          <button class="pixel-btn sm" id="ch-undo">Lui</button>
        </div>

        <div class="row">
          <button class="pixel-btn sm active" id="ch-go" ${this.busy ? "disabled" : ""}>${this.busy ? "Dang tinh..." : "Phan tich Stockfish"}</button>
          <button class="pixel-btn sm" id="ch-reset-board">Reset</button>
        </div>

        <div class="chess-status">${boardInfo}<br/>${this.statusText}</div>

        ${linesHtml ? `<div class="chess-lines">${linesHtml}</div>` : ""}

        ${
          this.lastResult
            ? `<div class="row">
                <button class="pixel-btn sm" id="ch-draw">Ve mui ten</button>
                <button class="pixel-btn sm active" id="ch-ai">AI Giai thich</button>
              </div>`
            : ""
        }

        ${this.aiExplanation ? `<div class="chess-ai-box">${this.aiExplanation.replace(/\n/g, "<br/>")}</div>` : ""}
      </div>
    `;

    bindPanelDrag(this.el, POS_KEY, () => this.onVisibilityChange());

    this.el.querySelector("#ch-min")?.addEventListener("click", () => {
      this.collapsed = !this.collapsed;
      this.render();
      this.onVisibilityChange();
    });
    this.el.querySelector("#ch-close")?.addEventListener("click", () => this.toggle(false));

    const saveFields = () => {
      const sf = (this.el.querySelector("#ch-sf") as HTMLInputElement).value.trim();
      const depth = Number((this.el.querySelector("#ch-depth") as HTMLInputElement).value);
      this.rawInput = (this.el.querySelector("#ch-fen") as HTMLTextAreaElement).value.trim();
      this.onSaveSettings({ ...this.getSettings(), stockfishPath: sf, chessDepth: depth });
    };

    this.el.querySelector("#ch-detect")?.addEventListener("click", async () => {
      const cur = (this.el.querySelector("#ch-sf") as HTMLInputElement).value.trim();
      const found = await this.bridge.detectStockfishPath(cur);
      if (found) {
        (this.el.querySelector("#ch-sf") as HTMLInputElement).value = found;
        this.statusText = `Tim thay: ${found}`;
        saveFields();
      } else {
        this.statusText = "Chua thay stockfish.exe! Hay tai ban AVX2 roi dan duong dan.";
      }
      this.render();
    });

    this.el.querySelector("#ch-preset")?.addEventListener("change", (e) => {
      const idx = (e.target as HTMLSelectElement).value;
      if (idx !== "") {
        this.rawInput = STUDY_PRESETS[Number(idx)].input;
        try {
          const r = resolveChessInputToFen(this.rawInput);
          this.activeFen = r.fen;
          this.fenHistory = [r.fen];
          this.statusText = `Da nap "${STUDY_PRESETS[Number(idx)].name}". Bam Phan tich!`;
        } catch { /* ignore */ }
        this.render();
      }
    });

    this.el.querySelector("#ch-step-go")?.addEventListener("click", () => {
      const mv = (this.el.querySelector("#ch-step") as HTMLInputElement).value;
      this.stepQuickMove(mv);
    });
    this.el.querySelector("#ch-step")?.addEventListener("keydown", (e) => {
      if ((e as KeyboardEvent).key === "Enter") {
        this.stepQuickMove((e.target as HTMLInputElement).value);
      }
    });

    this.el.querySelector("#ch-undo")?.addEventListener("click", () => {
      if (this.fenHistory.length > 1) {
        this.fenHistory.pop();
        this.activeFen = this.fenHistory[this.fenHistory.length - 1];
        this.rawInput = this.activeFen;
        this.lastResult = null;
        this.annotations.clear();
        this.statusText = "Da lui 1 buoc.";
        this.render();
      }
    });

    this.el.querySelector("#ch-reset-board")?.addEventListener("click", () => {
      this.rawInput = START_FEN;
      this.activeFen = START_FEN;
      this.fenHistory = [START_FEN];
      this.lastResult = null;
      this.annotations.clear();
      this.statusText = "Da dua ve ban co ban dau.";
      this.render();
    });

    this.el.querySelector("#ch-go")?.addEventListener("click", () => {
      saveFields();
      void this.runAnalysis();
    });
    this.el.querySelector("#ch-cal")?.addEventListener("click", () => {
      saveFields();
      this.startBoardCalibration();
    });
    this.el.querySelector("#ch-flip")?.addEventListener("click", () => {
      if (this.board) {
        this.board.flipped = !this.board.flipped;
        localStorage.setItem("clawd_chess_board", JSON.stringify(this.board));
        if (this.lastResult) this.drawTopArrows();
      }
      this.render();
    });
    this.el.querySelector("#ch-clr")?.addEventListener("click", () => this.annotations.clear());
    this.el.querySelector("#ch-draw")?.addEventListener("click", () => this.drawTopArrows());
    this.el.querySelector("#ch-ai")?.addEventListener("click", () => void this.explainWithAi());
  }
}

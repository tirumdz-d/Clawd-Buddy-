import "./styles.css";
import { AnimationController } from "./core/animationController";
import { AnnotationLayer } from "./core/annotationLayer";
import { AudioManager } from "./core/audioManager";
import { BehaviorController, CuteActionKind } from "./core/behaviorController";
import { ChessAnalyzer } from "./core/chessAnalyzer";
import { ContextMenu } from "./core/contextMenu";
import { DesktopBridge } from "./core/desktopBridge";
import { EmotionSystem } from "./core/emotionSystem";
import { InteractionSystem, PlayTool } from "./core/interactionSystem";
import { MiniCmd } from "./core/miniCmd";
import { MiniGameManager } from "./core/miniGameManager";
import { isAnyPanelDragging } from "./core/panelDrag";
import { PhysicsSim } from "./core/physicsSim";
import { SettingsModal } from "./core/settingsModal";
import { SpeechBubble } from "./core/speechBubble";
import { SpriteRenderer } from "./core/spriteRenderer";
import { ToolsPanel } from "./core/toolsPanel";
import { ToysSystem } from "./core/toysSystem";
import { AppSettings, DEFAULT_SETTINGS, HatId, Hitbox, SurfaceRect, SystemAudioLevel } from "./core/types";

class ClawdApp {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private bridge = new DesktopBridge();
  private sprites = new SpriteRenderer();
  private anim = new AnimationController();
  private audio = new AudioManager();
  private emotion = new EmotionSystem("Playful");
  private physics = new PhysicsSim();
  private speech = new SpeechBubble();
  private interaction: InteractionSystem;
  private behavior: BehaviorController;
  private toys: ToysSystem;
  private miniGame: MiniGameManager;
  private annotations: AnnotationLayer;
  private chess: ChessAnalyzer;
  private miniCmd: MiniCmd;
  private menu: ContextMenu;
  private tools: ToolsPanel;
  private settingsModal: SettingsModal;

  private settings: AppSettings = { ...DEFAULT_SETTINGS };
  private windowSurfaces: SurfaceRect[] = [];
  private latestAudio: SystemAudioLevel = { peak: 0, smoothed: 0, isPlaying: false, beatHit: false, energy: "silent" };
  private cursor = { x: 200, y: 200 };
  private dragOffset = { x: 0, y: 0 };
  private isSleeping = false;
  private isShuttingDown = false;
  private pausedByFullscreen = false;
  private lastTime = performance.now();
  private lastUserActivity = performance.now();
  private lastSurfacePoll = 0;
  private lastAppPoll = 0;
  private lastAudioPoll = 0;
  private lastHitboxSync = 0;
  private lastHitboxSignature = "";

  constructor() {
    this.canvas = document.getElementById("clawd-canvas") as HTMLCanvasElement;
    this.ctx = this.canvas.getContext("2d")!;
    this.interaction = new InteractionSystem(this.physics, this.anim, this.emotion, this.audio);
    this.behavior = new BehaviorController(this.physics, this.anim, this.emotion, this.audio, this.interaction);
    this.toys = new ToysSystem(this.physics, this.anim, this.emotion, this.audio, this.speech);
    this.miniGame = new MiniGameManager(this.audio);

    const onUiChange = () => this.syncHitboxes(true);
    this.annotations = new AnnotationLayer(this.audio, onUiChange);
    this.menu = new ContextMenu(onUiChange);
    this.tools = new ToolsPanel(this.bridge, onUiChange);
    this.settingsModal = new SettingsModal(
      () => this.settings,
      (next) => this.applySettings(next, true),
      async () => this.applySettings(await this.bridge.resetSettings(), false),
      () => this.resetAllPositions(),
      onUiChange
    );
    this.chess = new ChessAnalyzer(
      this.bridge,
      this.annotations,
      this.audio,
      this.speech,
      () => this.settings,
      (next) => this.applySettings(next, true),
      (st) => {
        if (st === "Thinking") this.anim.request("Thinking", true);
        else if (st === "Pointing") this.anim.request("Pointing", true);
        else if (this.anim.getState() === "Thinking") this.anim.request("Idle", true);
      },
      onUiChange
    );
    this.miniCmd = new MiniCmd(
      this.bridge,
      this.audio,
      this.emotion,
      this.annotations,
      {
        onBonk: () => this.doBonk(),
        onFeed: () => this.doFeed(),
        onPopcorn: () => { this.behavior.startPopcorn(); this.speech.say("Rop rop~ xem chung nao!", 2.4); },
        onToggleCode: () => {
          const on = this.behavior.toggleManualCoding();
          this.speech.say(on ? "Mo laptop len code thoi!" : "Cat laptop nghi chut~", 2.2);
        },
        onToggleMusicParty: () => {
          const on = this.behavior.toggleManualMusicParty();
          this.speech.say(on ? "Len nhac quay DJ nao!!" : "Tam dung quay nhe~", 2.4);
          return on;
        },
        onToggleLaser: () => {
          const on = this.toys.toggleLaser();
          this.syncHitboxes(true);
          return on;
        },
        onToggleBall: () => {
          const on = this.toys.toggleBall();
          this.syncHitboxes(true);
          return on;
        },
        onOpenChess: (fen) => {
          this.chess.toggle(true);
          if (fen) void this.chess.runAnalysis(fen);
        },
        onSetHat: (hat) => this.equipHat(hat),
        onCute: (kind) => this.doCute(kind),
        onAgentState: (st) => {
          if (st === "thinking") this.anim.request("Thinking", true);
          else if (st === "reading") this.anim.request("ReadBook", true);
          else if (st === "terminal") this.anim.request("TerminalWork", true);
          else if (st === "pointing") {
            this.anim.request("Pointing", true);
            this.speech.say("Nhin cho minh chi ne!", 2.4);
          } else {
            const cur = this.anim.getState();
            if (cur === "Thinking" || cur === "ReadBook" || cur === "TerminalWork") {
              this.anim.request("Happy", true);
            }
          }
        },
        getSettings: () => this.settings,
        onSaveSettings: (next) => this.applySettings(next, true),
      },
      onUiChange
    );

    this.resizeCanvas();
    this.bindEvents();
    this.init();
  }

  private cleanShutdown(): void {
    this.isShuttingDown = true;
    this.audio.shutdown();
    this.tools.destroy();
  }

  private async init(): Promise<void> {
    const loaded = await this.bridge.loadSettings();
    this.applySettings(loaded, false);
    this.resetCharacterPosition();
    this.anim.request("Wave", true);
    this.speech.say("Clawd v1.4! Double-click mo Clawd Code, bat nhac la minh nhay!", 3.5);

    await this.bridge.onNativeEvent("app:shutdown", () => this.cleanShutdown());
    await this.bridge.onNativeEvent("tray:open_cmd", () => this.miniCmd.toggle(true));
    await this.bridge.onNativeEvent("tray:toggle_music_party", () => {
      const on = this.behavior.toggleManualMusicParty();
      this.speech.say(on ? "Len nhac quay DJ nao!!" : "Tam dung quay nhe~", 2.2);
    });
    await this.bridge.onNativeEvent("tray:open_chess", () => this.chess.toggle(true));
    await this.bridge.onNativeEvent("tray:toggle_draw", () => this.annotations.toggle());
    await this.bridge.onNativeEvent("tray:toggle_laser", () => { this.toys.toggleLaser(); this.syncHitboxes(true); });
    await this.bridge.onNativeEvent("tray:toggle_ball", () => { this.toys.toggleBall(); this.syncHitboxes(true); });
    await this.bridge.onNativeEvent("tray:toggle_mute", () => {
      this.applySettings({ ...this.settings, muted: !this.settings.muted }, true);
      this.speech.say(this.settings.muted ? "Da tat am thanh!" : "Da bat lai am thanh!", 2.0);
    });
    await this.bridge.onNativeEvent<number | null>("tray:sleep", (mins) => this.startSleepSequence(mins));
    await this.bridge.onNativeEvent("tray:wake_up", () => this.wakeUpSequence());
    await this.bridge.onNativeEvent("scheduler:wake_up", () => this.wakeUpSequence());
    await this.bridge.onNativeEvent("tray:toggle_click_through", () => {
      this.applySettings({ ...this.settings, clickThroughLock: !this.settings.clickThroughLock }, true);
    });
    await this.bridge.onNativeEvent("tray:toggle_code", () => this.behavior.toggleManualCoding());
    await this.bridge.onNativeEvent("tray:feed", () => this.doFeed());
    await this.bridge.onNativeEvent("tray:reset_pos", () => this.resetAllPositions());
    await this.bridge.onNativeEvent("tray:open_settings", () => this.settingsModal.toggle(true));

    this.syncHitboxes(true);
    requestAnimationFrame((t) => this.loop(t));
  }

  private addCoins(amount: number): void {
    this.settings = { ...this.settings, coins: this.settings.coins + amount };
    void this.bridge.saveSettings(this.settings);
  }

  private equipHat(hat: HatId): void {
    this.applySettings({ ...this.settings, equippedHat: hat }, true);
    this.anim.request("Celebrate", true);
    this.audio.play("coin", 80);
    this.speech.say(hat === "none" ? "Thao mu thoai mai qua!" : `Doi ${hat} nhin oach chua!`, 2.4);
  }

  private doCute(kind: CuteActionKind): void {
    this.lastUserActivity = performance.now();
    this.behavior.triggerCuteAction(kind);
    const msgs: Partial<Record<CuteActionKind, string>> = {
      dj: "DJ Clawd len san!!",
      guitar: "Solo guitar chay pho!!",
      headbang: "Bass cang qua!!",
      sing: "La la la~",
      backflip: "Lon nhao 10 diem!",
      ramen: "Mi ramen nong hoi~",
      boba: "Tra sua tran chau ngon qua!",
      gaming: "Dang leo rank do nha!",
      heart_hug: "Om mot cai ne <3",
      magic: "Um ba la pixel!",
    };
    if (msgs[kind]) this.speech.say(msgs[kind]!, 2.2);
  }

  private doBonk(): void {
    this.lastUserActivity = performance.now();
    this.interaction.triggerHammer(
      this.physics.x + this.physics.width / 2,
      this.physics.y + this.physics.height * 0.55,
      this.settings
    );
    const lines = ["Auuu!! >_<", "Bonk nhe thoi!!", "Chong mat qua..."];
    this.speech.say(lines[Math.floor(Math.random() * lines.length)], 2.2);
  }

  private doFeed(): void {
    this.lastUserActivity = performance.now();
    this.behavior.feedCookie();
    this.addCoins(2);
    this.speech.say("Rop rop~ ngon qua! (+2 coin)", 2.4);
  }

  private getPixelScale(): number {
    const dpr = window.devicePixelRatio || 1;
    const base =
      this.settings.sizePreset === "small" ? 3 :
      this.settings.sizePreset === "large" ? 6 :
      this.settings.sizePreset === "custom" ? this.settings.customScale : 4;
    return Math.max(2, Math.round(base * (dpr > 1.5 ? 1.25 : 1)));
  }

  private applySettings(next: AppSettings, persist: boolean): void {
    this.settings = next;
    const size = 24 * this.getPixelScale();
    this.physics.width = size;
    this.physics.height = size;
    this.audio.volume = next.masterVolume;
    this.audio.muted = next.muted;
    this.audio.enabled = next.soundEffects;
    this.audio.typingSoundEnabled = next.typingSound;
    this.audio.syncMuteState();
    this.emotion.setPersonality(next.personality);
    if (persist) void this.bridge.saveSettings(next);
    this.syncHitboxes(true);
  }

  private resetCharacterPosition(): void {
    this.physics.x = Math.round(window.innerWidth * 0.72);
    this.physics.y = Math.round(window.innerHeight - this.physics.height - 20);
    this.physics.vx = 0;
    this.physics.vy = 0;
    this.physics.grounded = false;
  }

  private resetAllPositions(): void {
    this.resetCharacterPosition();
    this.chess.resetPanelPosition();
    this.miniCmd.resetPanelPosition();
    this.tools.resetPanelPosition();
    this.settingsModal.resetPanelPosition();
    this.syncHitboxes(true);
    this.speech.say("Da dat lai vi tri Clawd & cac bang!", 2.4);
  }

  private startSleepSequence(minutes: number | null): void {
    if (this.isSleeping) return;
    this.audio.play("sleep");
    this.anim.request("Sleep", true);
    this.speech.say("Ngu ngon nhe... Zzz", 1.1);
    this.interaction.spawnParticle("zzz", this.physics.x + this.physics.width * 0.65, this.physics.y + this.physics.height * 0.45, 12, -30, 1.2, 2);
    setTimeout(() => {
      this.isSleeping = true;
      this.audio.shutdown();
      void this.bridge.enterSleep(minutes);
    }, 1100);
  }

  private wakeUpSequence(): void {
    this.isSleeping = false;
    this.audio.resumeAfterSleep();
    this.audio.muted = this.settings.muted;
    this.audio.syncMuteState();
    void this.bridge.wakeUp();
    this.audio.play("wake");
    this.anim.request("WakeUp", true);
    this.speech.say("Day roi ne! Chay thoi!", 2.5);
    this.emotion.applyDelta({ energy: 50, sleepiness: -60, happiness: 15 });
  }

  private setTool(tool: PlayTool): void {
    this.interaction.activeTool = tool;
    this.audio.play("menu", 50);
    this.syncHitboxes(true);
  }

  private getClawdVisibleBounds(): { x: number; y: number; w: number; h: number } {
    const padX = this.physics.width * 0.14;
    const topTrim = this.physics.height * 0.36;
    return {
      x: this.physics.x + padX,
      y: this.physics.y + topTrim,
      w: this.physics.width - padX * 2,
      h: this.physics.height - topTrim,
    };
  }

  private isInsideClawd(x: number, y: number): boolean {
    const b = this.getClawdVisibleBounds();
    return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
  }

  private resizeCanvas(): void {
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = Math.floor(window.innerWidth * dpr);
    this.canvas.height = Math.floor(window.innerHeight * dpr);
    this.canvas.style.width = `${window.innerWidth}px`;
    this.canvas.style.height = `${window.innerHeight}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = false;
  }

  private bindEvents(): void {
    window.addEventListener("resize", () => this.resizeCanvas());
    window.addEventListener("beforeunload", () => this.cleanShutdown());
    window.addEventListener("pagehide", () => this.cleanShutdown());

    window.addEventListener("keydown", (e) => {
      this.lastUserActivity = performance.now();
      if (e.code === "Escape" && this.toys.laserActive) {
        this.toys.toggleLaser();
        this.syncHitboxes(true);
      }
    });

    window.addEventListener("dblclick", (e) => {
      if (this.isInsideClawd(e.clientX, e.clientY) && this.interaction.activeTool === "hand") {
        this.miniCmd.toggle(true);
      }
    });

    window.addEventListener("pointerdown", (e) => {
      this.lastUserActivity = performance.now();
      this.cursor = { x: e.clientX, y: e.clientY };
      if (isAnyPanelDragging()) return;
      if (this.chess.calibrating && e.button === 0) {
        if (this.chess.onPointerDown(e.clientX, e.clientY, e.target)) return;
      }
      if (this.annotations.active && e.button === 0) {
        if (this.annotations.onPointerDown(e.clientX, e.clientY, e.target)) return;
      }
      if (this.miniGame.isRunning()) {
        this.miniGame.onPointerDown(e.clientX, e.clientY);
        return;
      }
      if (e.button === 0 && this.toys.onPointerDown(e.clientX, e.clientY)) {
        this.syncHitboxes(true);
        return;
      }
      if (e.button !== 0 || !this.isInsideClawd(e.clientX, e.clientY)) return;

      if (this.interaction.activeTool === "hammer") {
        this.doBonk();
      } else if (this.interaction.activeTool === "squish") {
        this.interaction.beginSquish(this.settings);
      } else if (this.interaction.activeTool === "hand") {
        this.dragOffset = { x: e.clientX - this.physics.x, y: e.clientY - this.physics.y };
        this.physics.startDrag(this.physics.x, this.physics.y, performance.now() / 1000);
        this.anim.request("BeingDragged", true);
        this.syncHitboxes(true);
      }
    });

    window.addEventListener("pointermove", (e) => {
      const dx = e.clientX - this.cursor.x;
      const dy = e.clientY - this.cursor.y;
      const speed = Math.hypot(dx, dy);
      this.cursor = { x: e.clientX, y: e.clientY };
      if (speed > 2) this.lastUserActivity = performance.now();

      if (isAnyPanelDragging()) return;
      if (this.chess.calibrating) {
        if (this.chess.onPointerMove(e.clientX, e.clientY)) return;
      }
      if (this.annotations.active) {
        if (this.annotations.onPointerMove(e.clientX, e.clientY)) return;
      }
      if (this.miniGame.isRunning()) return;
      if (this.toys.onPointerMove(e.clientX, e.clientY, dx, dy)) return;

      if (this.physics.isDragging) {
        this.physics.updateDrag(
          e.clientX - this.dragOffset.x,
          e.clientY - this.dragOffset.y,
          performance.now() / 1000
        );
        this.interaction.trackDragShake(dx);
      } else if (this.interaction.activeTool === "whip" && e.buttons === 1) {
        this.interaction.triggerWhip(e.clientX, e.clientY, dx, dy, this.settings);
      } else {
        this.interaction.handleHover(e.clientX, e.clientY, speed, this.settings);
      }
    });

    window.addEventListener("pointerup", (e) => {
      if (this.chess.calibrating) {
        if (this.chess.onPointerUp()) return;
      }
      if (this.annotations.active) {
        if (this.annotations.onPointerUp()) return;
      }
      if (this.miniGame.isRunning()) {
        this.miniGame.onPointerUp(e.clientX, e.clientY);
        return;
      }
      if (this.toys.onPointerUp()) {
        this.syncHitboxes(true);
        return;
      }
      if (this.physics.isDragging) {
        const thrown = this.physics.releaseThrow(this.settings.enableThrow);
        this.anim.request(thrown ? "Fall" : "Idle", true);
        if (thrown) this.audio.play("jump", 100);
        this.syncHitboxes(true);
      }
      this.interaction.releaseSquish();
    });

    window.addEventListener("dragover", (e) => {
      e.preventDefault();
      if (this.isInsideClawd(e.clientX, e.clientY)) this.anim.request("Excited");
    });
    window.addEventListener("drop", (e) => {
      e.preventDefault();
      const files = e.dataTransfer?.files;
      if (files && files.length > 0) {
        for (const f of Array.from(files)) {
          const p = (f as File & { path?: string }).path ?? f.name;
          this.tools.addDroppedFile(f.name, p);
        }
        this.audio.play("happy");
        this.speech.say("Da giu file vao Shelf!", 2.2);
      }
    });

    window.addEventListener("contextmenu", (e) => {
      if (!this.isInsideClawd(e.clientX, e.clientY) && this.bridge.native) return;
      e.preventDefault();
      const codingLabel = this.behavior.isCodingMode() ? "Stop Laptop Code" : "Laptop Code Mode";
      const musicLabel = this.behavior.isMusicMode() ? "Stop Music Party" : "Music Dance Party ->";
      const audioTag = this.latestAudio.isPlaying ? " ♫" : "";
      const moodSummary = `[${this.emotion.getDominantMood()} | ${this.settings.coins}c${audioTag}]`;
      this.menu.show(e.clientX, e.clientY, [
        { label: `Status: ${moodSummary}`, onClick: () => this.speech.say(`Vui:${Math.round(this.emotion.stats.happiness)} NL:${Math.round(this.emotion.stats.energy)} Audio:${this.latestAudio.energy}`, 3.0) },
        { label: "Clawd Code Terminal (CLI)", onClick: () => this.miniCmd.toggle(true) },
        { label: musicLabel, onClick: () => this.showMusicSubmenu(e.clientX, e.clientY) },
        { label: "Cute & Fun Animations ->", onClick: () => this.showCuteSubmenu(e.clientX, e.clientY) },
        { label: "Chess Study (Stockfish)", onClick: () => this.chess.toggle(true) },
        { label: this.annotations.active ? "Stop Drawing" : "Draw on Screen ->", onClick: () => this.annotations.toggle() },
        ...(this.annotations.hasShapes() ? [{ label: "Clear Screen Drawings", onClick: () => this.annotations.clear() }] : []),
        { label: "BONK! (Hammer Hit)", onClick: () => this.doBonk() },
        { label: "Snacks (Cookie/Ramen/Boba) ->", onClick: () => this.showSnackSubmenu(e.clientX, e.clientY) },
        { label: codingLabel, onClick: () => this.behavior.toggleManualCoding() },
        { label: "Toys (Laser / Ball) ->", onClick: () => this.showToysSubmenu(e.clientX, e.clientY) },
        { label: "Wardrobe (Pixel Hats) ->", onClick: () => this.showWardrobeSubmenu(e.clientX, e.clientY) },
        { label: "Play Tools & Mini-Games ->", onClick: () => this.showPlayAndGamesSubmenu(e.clientX, e.clientY) },
        { label: "Tools (Clock/Notes/Shelf)", onClick: () => this.tools.toggle() },
        { label: this.settings.muted ? "Unmute Sound" : "Mute Sound", onClick: () => this.applySettings({ ...this.settings, muted: !this.settings.muted }, true) },
        { label: `Sleep (${this.settings.defaultSleepMinutes}m)`, onClick: () => this.startSleepSequence(this.settings.defaultSleepMinutes) },
        { label: "Settings", onClick: () => this.settingsModal.toggle(true) },
        { label: "Quit Clawd (Tat han)", onClick: () => { this.cleanShutdown(); void this.bridge.quitApp(); } },
      ]);
    });
  }

  private showMusicSubmenu(x: number, y: number): void {
    this.menu.show(x, y, [
      { label: this.behavior.isMusicMode() ? "Stop Music Dance" : "Auto Party Mode (All)", onClick: () => this.behavior.toggleManualMusicParty() },
      { label: "DJ Turntable Deck", onClick: () => this.doCute("dj") },
      { label: "Electric Guitar Solo", onClick: () => this.doCute("guitar") },
      { label: "Bass-Drop Headbang", onClick: () => this.doCute("headbang") },
      { label: "Chill Sway (Headphones)", onClick: () => this.doCute("vibe_sway") },
      { label: "Karaoke Sing (Mic)", onClick: () => this.doCute("sing") },
      { label: "Happy Dance", onClick: () => this.doCute("dance") },
    ]);
  }

  private showSnackSubmenu(x: number, y: number): void {
    this.menu.show(x, y, [
      { label: "Cookie (Crunch!)", onClick: () => this.doFeed() },
      { label: "Steaming Ramen Bowl", onClick: () => this.doCute("ramen") },
      { label: "Iced Boba / Tra Sua", onClick: () => this.doCute("boba") },
      { label: "Coffee Break", onClick: () => this.doCute("coffee") },
      { label: "Popcorn Bucket", onClick: () => this.behavior.startPopcorn() },
    ]);
  }

  private showCuteSubmenu(x: number, y: number): void {
    this.menu.show(x, y, [
      { label: "Acrobatic Backflip!", onClick: () => this.doCute("backflip") },
      { label: "360 Happy Spin", onClick: () => this.doCute("spin") },
      { label: "Giant Heart Hug", onClick: () => this.doCute("heart_hug") },
      { label: "Retro Gamepad Gaming", onClick: () => this.doCute("gaming") },
      { label: "Pixel Magic Cast", onClick: () => this.doCute("magic") },
      { label: "Shy Cover Face", onClick: () => this.doCute("shy_hide") },
      { label: "Tumble Roll!", onClick: () => this.doCute("roll") },
      { label: "Wave Hello", onClick: () => this.doCute("wave") },
      { label: "Nightcap Sleepy", onClick: () => this.doCute("nightcap") },
      { label: "Celebrate Jump!", onClick: () => this.doCute("celebrate") },
    ]);
  }

  private showToysSubmenu(x: number, y: number): void {
    this.menu.show(x, y, [
      { label: this.toys.laserActive ? "Turn Off Laser Pointer" : "Red Laser Pointer (Esc exit)", onClick: () => { this.toys.toggleLaser(); this.syncHitboxes(true); } },
      { label: this.toys.ball ? "Remove Bouncy Ball" : "Spawn Bouncy Pixel Ball", onClick: () => { this.toys.toggleBall(); this.syncHitboxes(true); } },
    ]);
  }

  private showWardrobeSubmenu(x: number, y: number): void {
    const hats: Array<[HatId, string]> = [
      ["none", "No Hat (Clean)"],
      ["crown", "Gold Crown"],
      ["sunglasses", "Cool Sunglasses"],
      ["wizard", "Wizard Hat"],
      ["bow", "Cute Pink Bow"],
      ["straw_hat", "Straw Hat"],
      ["headphones", "Cyber Headphones"],
      ["chess_king", "Chess Grandmaster"],
    ];
    this.menu.show(
      x,
      y,
      hats.map(([id, label]) => ({
        label: this.settings.equippedHat === id ? `* ${label}` : label,
        onClick: () => this.equipHat(id),
      }))
    );
  }

  private showPlayAndGamesSubmenu(x: number, y: number): void {
    this.menu.show(x, y, [
      { label: "Hand (Drag / Pet)", onClick: () => this.setTool("hand") },
      { label: "Hammer Mode (Multi-Bonk)", onClick: () => this.setTool("hammer") },
      { label: "Whip Mode", onClick: () => this.setTool("whip") },
      { label: "Squish Mode", onClick: () => this.setTool("squish") },
      { label: "Tickle Mode", onClick: () => this.setTool("tickle") },
      { label: "Game: Flappy Clawd", onClick: () => { this.miniGame.start("flappy"); this.syncHitboxes(true); } },
      { label: "Game: Basketball", onClick: () => { this.miniGame.start("basketball"); this.syncHitboxes(true); } },
      { label: "Game: Catch Cursor", onClick: () => { this.miniGame.start("cursor"); this.syncHitboxes(true); } },
      { label: "Game: Coin Catcher", onClick: () => { this.miniGame.start("coins"); this.syncHitboxes(true); } },
    ]);
  }

  private syncHitboxes(force = false): void {
    if (this.isShuttingDown) return;
    const dpr = window.devicePixelRatio || 1;
    const boxes: Hitbox[] = [];

    const cb = this.getClawdVisibleBounds();
    const pad = 10;
    boxes.push({
      x: Math.round((cb.x - pad) * dpr),
      y: Math.round((cb.y - pad) * dpr),
      width: Math.round((cb.w + pad * 2) * dpr),
      height: Math.round((cb.h + pad * 2) * dpr),
    });

    const ballBox = this.toys.getBallHitbox(dpr);
    if (ballBox) {
      boxes.push({ x: Math.round(ballBox.x), y: Math.round(ballBox.y), width: Math.round(ballBox.width), height: Math.round(ballBox.height) });
    }

    const pushDomRect = (r: DOMRect | null) => {
      if (!r || r.width <= 0 || r.height <= 0) return;
      boxes.push({ x: Math.round(r.left * dpr), y: Math.round(r.top * dpr), width: Math.round(r.width * dpr), height: Math.round(r.height * dpr) });
    };
    pushDomRect(this.menu.getRect());
    pushDomRect(this.tools.getRect());
    pushDomRect(this.settingsModal.getRect());
    pushDomRect(this.miniCmd.getRect());
    pushDomRect(this.chess.getRect());
    pushDomRect(this.annotations.getRect());

    const forceInteractive =
      isAnyPanelDragging() ||
      this.miniGame.isRunning() ||
      this.physics.isDragging ||
      Boolean(this.toys.ball?.dragging) ||
      this.toys.laserActive ||
      this.annotations.active ||
      this.chess.calibrating;

    const needsKeyboardFocus =
      this.miniGame.isRunning() ||
      this.tools.isOpen() ||
      this.settingsModal.isOpen() ||
      this.miniCmd.isOpen() ||
      this.chess.isOpen() ||
      this.annotations.active ||
      this.chess.calibrating ||
      this.toys.laserActive;

    const sig = `${forceInteractive ? 1 : 0}:${needsKeyboardFocus ? 1 : 0}|${boxes
      .map((b) => `${b.x >> 1},${b.y >> 1},${b.width >> 1},${b.height >> 1}`)
      .join(";")}`;

    if (!force && sig === this.lastHitboxSignature) return;
    this.lastHitboxSignature = sig;

    if (this.bridge.native) {
      void this.bridge.updateHitboxes(boxes, forceInteractive, needsKeyboardFocus);
    }
  }

  private loop(now: number): void {
    if (this.isShuttingDown) return;

    const isActiveMotion =
      !this.physics.grounded ||
      Math.abs(this.physics.vx) > 5 ||
      this.physics.isDragging ||
      this.anim.isMusicState() ||
      this.miniGame.isRunning() ||
      this.toys.laserActive ||
      Boolean(this.toys.ball) ||
      this.annotations.active ||
      this.chess.calibrating ||
      now - this.lastUserActivity < 3000;

    const targetFps = this.settings.lowPowerMode ? 24 : isActiveMotion ? Math.max(30, this.settings.fpsLimit) : 24;
    const minFrameMs = 1000 / targetFps;
    const dtMs = now - this.lastTime;
    if (dtMs < minFrameMs) {
      requestAnimationFrame((t) => this.loop(t));
      return;
    }
    this.lastTime = now;
    const dt = Math.min(0.05, dtMs / 1000);

    // Poll real Windows WASAPI system audio peak (~8x/s, ultra-fast atomic read in Rust)
    if (this.bridge.native && now - this.lastAudioPoll > 120 && !this.isSleeping) {
      const audioDt = (now - this.lastAudioPoll) / 1000;
      this.lastAudioPoll = now;
      void this.bridge.getSystemAudioLevel().then((lvl) => {
        this.latestAudio = lvl;
        this.behavior.syncSystemAudio(lvl, this.settings, Math.min(0.3, audioDt));
      });
    }

    if (this.bridge.native && now - this.lastSurfacePoll > 1200 && !this.isSleeping) {
      this.lastSurfacePoll = now;
      if (this.settings.climbing) {
        void this.bridge.getWindowSurfaces().then((s) => { this.windowSurfaces = s; });
      } else {
        this.windowSurfaces = [];
      }
      if (this.settings.pauseWhenFullscreen) {
        void this.bridge.isFullscreenActive().then((f) => { this.pausedByFullscreen = f; });
      }
    }

    if (this.bridge.native && now - this.lastAppPoll > 1800 && !this.isSleeping) {
      this.lastAppPoll = now;
      void this.bridge.getActiveAppContext().then((ctx) => {
        this.behavior.syncForegroundApp(ctx, this.settings);
      });
    }

    if (this.isSleeping || this.pausedByFullscreen) {
      requestAnimationFrame((t) => this.loop(t));
      return;
    }

    this.ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    this.annotations.render(this.ctx);

    if (this.miniGame.isRunning()) {
      this.miniGame.update(dt, this.cursor);
      this.miniGame.render(this.ctx, this.sprites);
    } else {
      const bounds: SurfaceRect = { x: 0, y: 0, width: window.innerWidth, height: window.innerHeight, is_desktop_floor: true };
      const impact = this.physics.step(dt, bounds, this.windowSurfaces);
      if (impact) {
        if (impact.severity === "heavy") {
          this.anim.request("BeingHit", true);
          this.audio.play("hit", 120);
          this.emotion.applyDelta({ fear: 12, annoyance: 10 });
          this.speech.say("Uii da!!", 1.8);
        } else if (impact.severity === "medium") {
          this.anim.request("Land", false);
          this.audio.play("bounce", 100);
        } else {
          this.anim.request("Land", false);
          this.audio.play("land", 100);
        }
      }

      if (!this.physics.grounded && !this.physics.isDragging && this.physics.vy > 140) {
        this.anim.request("Fall");
      }

      const toyActive = this.toys.update(dt, this.cursor, bounds);
      if (!toyActive) {
        this.behavior.update(dt, this.settings, this.cursor, bounds, this.isSleeping);
      }
      this.interaction.update(dt);
      this.speech.update(dt);

      const frame = this.anim.update(dtMs, this.settings.animationSpeed);
      this.sprites.drawClawd(
        this.ctx,
        frame,
        this.physics.x,
        this.physics.y,
        this.getPixelScale(),
        {
          flipX: this.physics.facingLeft,
          rotation: this.physics.rotation,
          squashX: this.physics.squashX,
          squashY: this.physics.squashY,
          opacity: this.settings.opacity,
          hat: this.chess.isOpen() && this.settings.equippedHat === "none" ? "chess_king" : this.settings.equippedHat,
        }
      );

      this.toys.render(this.ctx, this.sprites, this.cursor);

      const nearClawd = this.isInsideClawd(this.cursor.x, this.cursor.y);
      this.interaction.render(this.ctx, this.sprites, this.cursor, nearClawd);

      this.speech.render(
        this.ctx,
        this.physics.x + this.physics.width / 2,
        this.physics.y + this.physics.height * 0.42,
        this.settings.showSpeechBubbles
      );
    }

    this.chess.renderCalibrationOverlay(this.ctx);

    if (now - this.lastHitboxSync > 100) {
      this.lastHitboxSync = now;
      this.syncHitboxes(false);
    }

    requestAnimationFrame((t) => this.loop(t));
  }
}

new ClawdApp();

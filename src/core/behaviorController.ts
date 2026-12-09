import { AnimationController, CharacterState } from "./animationController";
import { AudioManager } from "./audioManager";
import { EmotionSystem } from "./emotionSystem";
import { InteractionSystem } from "./interactionSystem";
import { PhysicsSim } from "./physicsSim";
import { ActiveAppContext, AppSettings, SurfaceRect, SystemAudioLevel } from "./types";

export type CuteActionKind =
  | "dance" | "vibing" | "vibe_sway" | "dj" | "guitar" | "headbang" | "sing"
  | "coffee" | "ramen" | "boba" | "gaming" | "magic" | "heart_hug" | "backflip" | "spin" | "shy_hide"
  | "yawn" | "love" | "celebrate" | "peek" | "wave" | "roll" | "nightcap";

export class BehaviorController {
  private decisionTimer = 1.8;
  private walkTimer = 0;
  private walkSpeed = 0;
  private blinkTimer = 2.8;
  private randomEventCooldown = 6.5;
  private particleTimer = 0;

  private manualCoding = false;
  private autoCodingActive = false;
  private manualMusicParty = false;
  private autoMusicActive = false;
  private musicSoundDuration = 0;
  private musicSilenceDuration = 0;
  private musicStyleTimer = 0;
  private latestAudio: SystemAudioLevel = { peak: 0, smoothed: 0, isPlaying: false, beatHit: false, energy: "silent" };
  private currentActivity: ActiveAppContext["activity"] = "other";

  constructor(
    private physics: PhysicsSim,
    private anim: AnimationController,
    private emotion: EmotionSystem,
    private audio: AudioManager,
    private interaction: InteractionSystem
  ) {
    this.anim.onFrameChange = (state, frame) => {
      const cx = this.physics.x + this.physics.width / 2;
      const midY = this.physics.y + this.physics.height * 0.62;

      if (state === "CodingLoop" && (frame === "gif_code_13" || frame === "gif_code_14" || frame === "gif_code_15")) {
        if (Math.random() < 0.72) this.audio.play("key_clack", 65);
      } else if (state === "TerminalWork" && frame === "terminal_2") {
        if (Math.random() < 0.6) this.audio.play("key_clack", 80);
      } else if (state === "Eating" && (frame === "eat_2" || frame === "eat_3")) {
        this.audio.play("crunch", 180);
        this.interaction.spawnParticle("crumb", cx + 10, midY, 22 + Math.random() * 20, -28, 0.55, 2);
      } else if (state === "Popcorn" && frame === "popcorn_2") {
        if (Math.random() < 0.65) {
          this.audio.play("crunch", 320);
          this.interaction.spawnParticle("crumb", cx + 12, midY, 18, -24, 0.5, 1.5);
        }
      } else if (state === "Ramen" && frame === "ramen_2") {
        this.audio.play("pop", 320);
      }
    };
  }

  public toggleManualCoding(): boolean {
    this.manualCoding = !this.manualCoding;
    if (this.manualCoding) {
      this.manualMusicParty = false;
      this.enterCoding();
    } else if (!this.autoCodingActive) {
      this.exitCoding();
    }
    return this.manualCoding;
  }

  public isCodingMode(): boolean {
    return this.manualCoding || this.autoCodingActive;
  }

  public toggleManualMusicParty(): boolean {
    this.manualMusicParty = !this.manualMusicParty;
    if (this.manualMusicParty) {
      this.manualCoding = false;
      this.pickMusicState("groove", true);
    } else if (!this.autoMusicActive && this.anim.isMusicState()) {
      this.anim.request("Idle", true);
    }
    return this.manualMusicParty;
  }

  public isMusicMode(): boolean {
    return this.manualMusicParty || this.autoMusicActive;
  }

  public syncSystemAudio(level: SystemAudioLevel, settings: AppSettings, dt: number): void {
    this.latestAudio = level;
    if (!settings.reactToSystemAudio) {
      if (this.autoMusicActive) {
        this.autoMusicActive = false;
        if (!this.manualMusicParty && this.anim.isMusicState()) this.anim.request("Idle", true);
      }
      return;
    }

    if (level.isPlaying) {
      this.musicSoundDuration += dt;
      this.musicSilenceDuration = 0;
      if (this.musicSoundDuration >= 0.45 && !this.autoMusicActive) {
        this.autoMusicActive = true;
        this.musicStyleTimer = 0;
      }
    } else {
      this.musicSilenceDuration += dt;
      this.musicSoundDuration = 0;
      if (this.musicSilenceDuration >= 2.2 && this.autoMusicActive) {
        this.autoMusicActive = false;
        if (!this.manualMusicParty && this.anim.isMusicState()) {
          this.anim.request("Idle", true);
        }
      }
    }

    // Physical beat bounce pulse when dancing to real Windows audio!
    if ((this.autoMusicActive || this.manualMusicParty) && level.beatHit && this.physics.grounded && !this.physics.isDragging) {
      const pulse = Math.min(0.18, 0.06 + level.peak * 0.16);
      this.physics.squashX = 1 + pulse;
      this.physics.squashY = 1 - pulse * 0.85;
    }
  }

  public syncForegroundApp(ctx: ActiveAppContext, settings: AppSettings): void {
    if (ctx.activity === "self") return;
    this.currentActivity = ctx.activity;

    const wantAutoCoding = settings.reactToCodingApps && ctx.activity === "coding";
    if (wantAutoCoding && !this.autoCodingActive) {
      this.autoCodingActive = true;
      if (this.physics.grounded && !this.physics.isDragging && !this.manualMusicParty) {
        this.enterCoding();
      }
    } else if (!wantAutoCoding && this.autoCodingActive) {
      this.autoCodingActive = false;
      if (!this.manualCoding) {
        this.exitCoding();
      }
    }
  }

  private pickMusicState(energy: SystemAudioLevel["energy"], force = false): void {
    let pool: CharacterState[];
    if (energy === "hype") {
      pool = ["Headbang", "DJ", "Guitar", "Dance"];
    } else if (energy === "groove") {
      pool = ["DJ", "Guitar", "Dance", "Sing", "VibeSway"];
    } else {
      pool = ["VibeSway", "Vibing", "Sing", "Dance"];
    }
    const cur = this.anim.getState();
    const filtered = pool.filter((s) => s !== cur);
    const chosen = filtered[Math.floor(Math.random() * filtered.length)] ?? pool[0];
    this.walkTimer = 0;
    this.walkSpeed = 0;
    this.physics.vx = 0;
    this.anim.request(chosen, force);
    this.musicStyleTimer = 9 + Math.random() * 7;
  }

  private enterCoding(): void {
    this.walkTimer = 0;
    this.walkSpeed = 0;
    this.physics.vx = 0;
    this.physics.facingLeft = false;
    if (!this.anim.isCodingState()) {
      this.anim.request("CodingEnter");
      this.audio.play("menu", 120);
    }
  }

  private exitCoding(): void {
    if (this.anim.isCodingState()) {
      this.anim.request("CodingExit", true);
    }
  }

  public feedCookie(): void {
    this.manualCoding = false;
    this.manualMusicParty = false;
    this.walkTimer = 0;
    this.walkSpeed = 0;
    this.anim.request("Eating", true);
    this.audio.play("crunch", 120);
    this.emotion.applyDelta({ energy: 22, happiness: 14, affection: 12, annoyance: -12 });
    const cx = this.physics.x + this.physics.width / 2;
    this.interaction.spawnParticle("heart", cx, this.physics.y + this.physics.height * 0.42, 0, -50, 0.9, 2);
  }

  public startPopcorn(): void {
    this.manualCoding = false;
    this.manualMusicParty = false;
    this.walkTimer = 0;
    this.walkSpeed = 0;
    this.anim.request("Popcorn", true);
    this.audio.play("crunch", 140);
  }

  public triggerCuteAction(kind: CuteActionKind): void {
    this.manualCoding = false;
    this.walkTimer = 0;
    this.walkSpeed = 0;
    const cx = this.physics.x + this.physics.width / 2;
    const topY = this.physics.y + this.physics.height * 0.45;

    // Looping music performances stay active until stopped or switched
    const isMusicChoice = ["dance", "vibing", "vibe_sway", "dj", "guitar", "headbang", "sing"].includes(kind);
    this.manualMusicParty = isMusicChoice;

    switch (kind) {
      case "dj":
        this.anim.request("DJ", true);
        this.audio.play("coin", 100);
        this.interaction.spawnParticle("eq_bar", cx + 18, topY - 6, 10, -34, 1.0, 2);
        break;
      case "guitar":
        this.anim.request("Guitar", true);
        this.audio.play("coin", 100);
        this.interaction.spawnParticle("music_note", cx + 18, topY - 4, 22, -40, 1.0, 2);
        break;
      case "headbang":
        this.anim.request("Headbang", true);
        this.audio.play("bounce", 100);
        this.interaction.spawnParticle("eq_bar", cx, topY - 8, 0, -36, 1.0, 2);
        break;
      case "vibe_sway":
        this.anim.request("VibeSway", true);
        this.audio.play("happy", 100);
        this.interaction.spawnParticle("music_note", cx + 14, topY - 6, 14, -36, 1.1, 2);
        break;
      case "sing":
        this.anim.request("Sing", true);
        this.audio.play("happy", 100);
        this.interaction.spawnParticle("music_note", cx + 16, topY - 4, 18, -38, 1.0, 2);
        break;
      case "dance":
        this.anim.request("Dance", true);
        this.audio.play("happy", 100);
        this.interaction.spawnParticle("sparkle", cx - 18, topY, -25, -45, 0.9, 2);
        this.interaction.spawnParticle("sparkle", cx + 18, topY, 25, -45, 0.9, 2);
        break;
      case "vibing":
        this.anim.request("Vibing", true);
        this.audio.play("coin", 100);
        this.interaction.spawnParticle("music_note", cx + 16, topY - 6, 18, -38, 1.1, 2);
        break;
      case "backflip":
        this.anim.request("Backflip", true);
        this.physics.applyImpulse(0, -460);
        this.audio.play("jump", 100);
        this.interaction.spawnParticle("sparkle", cx, topY, 0, -40, 0.8, 2);
        break;
      case "spin":
        this.anim.request("Spin", true);
        this.audio.play("pop", 100);
        this.interaction.spawnParticle("star", cx, topY, 0, -44, 0.8, 2);
        break;
      case "heart_hug":
        this.anim.request("HeartHug", true);
        this.audio.play("happy", 100);
        this.interaction.spawnParticle("heart", cx - 12, topY - 4, -14, -48, 1.0, 2);
        this.interaction.spawnParticle("heart", cx + 12, topY - 4, 14, -48, 1.0, 2);
        break;
      case "ramen":
        this.anim.request("Ramen", true);
        this.audio.play("pop", 100);
        this.emotion.applyDelta({ energy: 25, happiness: 15 });
        break;
      case "boba":
        this.anim.request("Boba", true);
        this.audio.play("pop", 100);
        this.emotion.applyDelta({ energy: 18, happiness: 14 });
        break;
      case "gaming":
        this.anim.request("Gaming", true);
        this.audio.play("cmd_beep", 100);
        break;
      case "magic":
        this.anim.request("MagicCast", true);
        this.audio.play("coin", 100);
        this.interaction.spawnParticle("magic_spark", cx - 18, topY - 4, -22, -45, 1.0, 2);
        this.interaction.spawnParticle("magic_spark", cx + 18, topY - 4, 22, -45, 1.0, 2);
        break;
      case "shy_hide":
        this.anim.request("ShyHide", true);
        break;
      case "coffee":
        this.anim.request("CoffeeBreak", true);
        this.audio.play("pop", 100);
        break;
      case "yawn":
        this.anim.request("YawnStretch", true);
        break;
      case "love":
        this.anim.request("Love", true);
        this.audio.play("happy", 100);
        this.interaction.spawnParticle("heart", cx, topY - 4, 0, -52, 1.0, 2);
        break;
      case "celebrate":
        this.anim.request("Celebrate", true);
        this.audio.play("coin", 100);
        this.physics.applyImpulse(0, -340);
        this.interaction.spawnParticle("sparkle", cx - 20, topY, -40, -60, 0.9, 2);
        this.interaction.spawnParticle("star", cx + 20, topY, 40, -60, 0.9, 2);
        break;
      case "peek":
        this.anim.request("Peek", true);
        break;
      case "wave":
        this.anim.request("Wave", true);
        this.audio.play("pop", 100);
        break;
      case "roll":
        this.anim.request("Rolling", true);
        this.physics.applyImpulse((Math.random() < 0.5 ? -1 : 1) * 240, -140, 8);
        this.audio.play("bounce", 100);
        break;
      case "nightcap":
        this.anim.request("SleepNightCap", true);
        this.interaction.spawnParticle("zzz", cx + 14, topY - 4, 10, -28, 1.1, 2);
        break;
    }
  }

  public update(
    dt: number,
    settings: AppSettings,
    cursor: { x: number; y: number },
    bounds: SurfaceRect,
    isSleeping: boolean
  ): void {
    if (isSleeping || this.physics.isDragging) return;

    this.emotion.tick(dt);
    const state = this.anim.getState();
    const cx = this.physics.x + this.physics.width / 2;
    const topY = this.physics.y + this.physics.height * 0.45;

    // Rich ambient particles
    this.particleTimer -= dt;
    if (this.particleTimer <= 0) {
      if (state === "CodingLoop") {
        this.particleTimer = 1.9 + Math.random() * 1.4;
        this.interaction.spawnParticle("code_tag", cx + 16 + (Math.random() - 0.5) * 14, topY + 4, 12, -34, 1.1, 2);
      } else if (state === "TerminalWork") {
        this.particleTimer = 1.1;
        this.interaction.spawnParticle("terminal_icon", cx + 18, topY, 10, -32, 0.95, 2);
      } else if (state === "DJ" || state === "Headbang") {
        this.particleTimer = this.latestAudio.beatHit ? 0.35 : 0.65;
        const pTool = Math.random() < 0.5 ? "music_note" : "eq_bar";
        this.interaction.spawnParticle(pTool, cx + (Math.random() - 0.5) * 32, topY - 4, (Math.random() - 0.5) * 26, -42, 0.9, 2);
      } else if (state === "Vibing" || state === "VibeSway" || state === "Guitar" || state === "Sing") {
        this.particleTimer = 0.72;
        this.interaction.spawnParticle("music_note", cx + (Math.random() - 0.5) * 26, topY - 4, (Math.random() - 0.5) * 22, -40, 0.95, 2);
      } else if (state === "Dance") {
        this.particleTimer = 0.55;
        this.interaction.spawnParticle("sparkle", cx + (Math.random() - 0.5) * 32, topY, (Math.random() - 0.5) * 24, -42, 0.75, 2);
      } else if (state === "MagicCast") {
        this.particleTimer = 0.45;
        this.interaction.spawnParticle("magic_spark", cx + (Math.random() - 0.5) * 34, topY - 4, (Math.random() - 0.5) * 24, -42, 0.85, 2);
      } else if (state === "Love" || state === "HeartHug") {
        this.particleTimer = 0.55;
        this.interaction.spawnParticle("heart", cx + (Math.random() - 0.5) * 22, topY, (Math.random() - 0.5) * 16, -48, 0.9, 2);
      } else if (state === "Thinking" || state === "ReadBook") {
        this.particleTimer = 1.25;
        this.interaction.spawnParticle("bulb", cx + 16, topY - 6, 6, -24, 0.9, 2);
      }
    }

    // Never override active Claude Code tool / AI states
    if (state === "Thinking" || state === "Pointing" || state === "ReadBook" || state === "TerminalWork") {
      return;
    }

    // 1. REAL SYSTEM AUDIO / MANUAL MUSIC PARTY (Priority over idle, works even when Spotify/YT Music/SoundCloud is minimized!)
    const musicWanted = (this.manualMusicParty || (this.autoMusicActive && !this.manualCoding && !this.autoCodingActive)) && this.physics.grounded;
    if (musicWanted) {
      this.musicStyleTimer -= dt;
      if (!this.anim.isMusicState() && (state === "Idle" || state === "Sit" || state === "Blink" || state === "LookingLeft" || state === "LookingRight" || state === "WalkLeft" || state === "WalkRight")) {
        this.pickMusicState(this.manualMusicParty ? "groove" : this.latestAudio.energy, true);
      } else if (this.anim.isMusicState() && this.musicStyleTimer <= 0) {
        // Dynamically rotate between DJ, Guitar, Headbang, Sing, Sway, Dance while song keeps playing!
        this.pickMusicState(this.manualMusicParty ? "groove" : this.latestAudio.energy, false);
      }
      return;
    }

    // 2. Coding Mode (VS Code / IDEs / Manual)
    if ((this.autoCodingActive || this.manualCoding) && this.physics.grounded) {
      if (!this.anim.isCodingState() && (state === "Idle" || state === "Sit" || state === "Blink" || state === "LookingLeft" || state === "LookingRight")) {
        this.enterCoding();
      }
      if (state === "CodingLoop" && settings.randomEvents && Math.random() < dt * 0.014) {
        const pick = Math.random();
        this.anim.request(pick < 0.45 ? "CoffeeBreak" : pick < 0.75 ? "Boba" : "Eating");
      }
      return;
    }

    // 3. Video App Fallback (Popcorn)
    if (settings.reactToMediaApps && this.physics.grounded && state === "Idle" && this.currentActivity === "video") {
      if (Math.random() < dt * 0.25) {
        this.startPopcorn();
        return;
      }
    }

    // Natural blinking
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0 && state === "Idle") {
      this.anim.request("Blink");
      this.blinkTimer = 2.4 + Math.random() * 3.2;
    }

    // Active walking movement
    if (this.walkTimer > 0 && this.physics.grounded) {
      this.walkTimer -= dt;
      this.physics.vx = this.walkSpeed;
      this.physics.facingLeft = this.walkSpeed < 0;
      if (Math.random() < dt * 5) this.audio.play("footstep", 190);
      if (this.walkTimer <= 0) {
        this.walkSpeed = 0;
        this.anim.request("Idle");
      }
      return;
    }

    // Follow or avoid cursor
    const cy = this.physics.y + this.physics.height * 0.75;
    const dist = Math.hypot(cursor.x - cx, cursor.y - cy);
    if (settings.cursorFollowing && this.physics.grounded && dist > 95 && dist < 340) {
      if (this.emotion.stats.fear > 60) {
        const dir = cursor.x > cx ? -1 : 1;
        this.walkSpeed = dir * 210;
        this.walkTimer = 0.6;
        this.anim.request("Run");
        return;
      }
      if (state === "Idle") {
        this.anim.request(cursor.x < cx ? "LookingLeft" : "LookingRight");
      }
    }

    if (!settings.autonomousMovement || !this.physics.grounded) return;

    this.decisionTimer -= dt * Math.max(0.3, settings.idleFrequency);
    this.randomEventCooldown -= dt;
    if (this.decisionTimer > 0) return;
    this.decisionTimer = 1.9 + Math.random() * 2.8;

    const hour = new Date().getHours();
    const isLateNight = hour >= 23 || hour <= 4;

    // Super varied random cute events!
    if (settings.randomEvents && this.randomEventCooldown <= 0 && Math.random() < 0.45) {
      this.randomEventCooldown = 8 + Math.random() * 10;
      const pool: Array<() => void> = isLateNight
        ? [
            () => this.triggerCuteAction("nightcap"),
            () => this.triggerCuteAction("coffee"),
            () => this.triggerCuteAction("yawn"),
            () => this.triggerCuteAction("ramen"),
            () => this.triggerCuteAction("gaming"),
          ]
        : [
            () => this.triggerCuteAction("backflip"),
            () => this.triggerCuteAction("spin"),
            () => this.triggerCuteAction("ramen"),
            () => this.triggerCuteAction("boba"),
            () => this.triggerCuteAction("gaming"),
            () => this.triggerCuteAction("heart_hug"),
            () => this.triggerCuteAction("magic"),
            () => this.triggerCuteAction("shy_hide"),
            () => this.triggerCuteAction("coffee"),
            () => this.triggerCuteAction("yawn"),
            () => this.triggerCuteAction("roll"),
            () => this.feedCookie(),
            () => { this.anim.request("Ghost", true); this.audio.play("pop", 120); },
            () => {
              const dir = this.physics.x > bounds.x + bounds.width / 2 ? -1 : 1;
              this.walkSpeed = dir * 270;
              this.walkTimer = 1.5;
              this.anim.request("Run");
            },
          ];
      pool[Math.floor(Math.random() * pool.length)]();
      return;
    }

    const mood = this.emotion.getDominantMood();
    const r = Math.random();
    if (mood === "Sleepy" && r < 0.45) {
      this.triggerCuteAction(isLateNight ? "nightcap" : "yawn");
      return;
    }
    if (mood === "Happy" && r < 0.22) {
      this.triggerCuteAction(Math.random() < 0.5 ? "heart_hug" : "spin");
      return;
    }

    if (r < 0.38) {
      const dir = Math.random() < 0.5 ? -1 : 1;
      const speed = mood === "Happy" ? 135 : 95;
      this.walkSpeed = dir * speed;
      this.walkTimer = 1.0 + Math.random() * 1.8;
      this.anim.request(dir < 0 ? "WalkLeft" : "WalkRight");
    } else if (r < 0.52) {
      this.physics.applyImpulse((Math.random() - 0.5) * 160, -480);
      this.anim.request("Jump");
      this.audio.play("jump", 150);
    } else if (r < 0.66) {
      this.anim.request("Sit");
    } else if (r < 0.78) {
      this.anim.request("YawnStretch");
    } else if (r < 0.88) {
      this.anim.request(Math.random() < 0.5 ? "LookingLeft" : "LookingRight");
    } else {
      this.anim.request("Idle");
    }
  }
}

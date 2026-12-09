import { FrameKey } from "./spriteRenderer";

export type CharacterState =
  | "Idle" | "Blink" | "LookingLeft" | "LookingRight"
  | "WalkLeft" | "WalkRight" | "Run" | "Jump" | "Fall" | "Land"
  | "Sit" | "Sleep" | "WakeUp"
  | "Happy" | "Excited" | "Angry" | "Scared" | "Sad" | "Dizzy" | "Shocked" | "Embarrassed"
  | "BeingDragged" | "BeingHit" | "BeingSquished" | "BeingStroked" | "BeingTickled"
  | "Climbing" | "Ghost"
  | "CodingEnter" | "CodingLoop" | "CodingExit"
  | "CoffeeBreak" | "Vibing" | "Dance" | "YawnStretch" | "Love" | "Peek" | "Celebrate"
  | "Wave" | "Eating" | "Popcorn" | "Thinking" | "Pointing" | "Rolling" | "SleepNightCap"
  // NEW v1.4 Music-Reactive (looping cleanly while music plays!)
  | "DJ" | "Guitar" | "Headbang" | "VibeSway" | "Sing"
  // NEW v1.4 Claude Code Agent Tool states
  | "ReadBook" | "TerminalWork"
  // NEW v1.4 Cute & Acrobatic animations
  | "Backflip" | "Spin" | "HeartHug" | "Ramen" | "Boba" | "Gaming" | "MagicCast" | "ShyHide";

interface Clip {
  frames: FrameKey[];
  durationMs: number;
  loop: boolean;
  priority: number;
  interruptible: boolean;
  next?: CharacterState;
}

const CLIPS: Record<CharacterState, Clip> = {
  Idle: { frames: ["idle_0", "idle_breathe"], durationMs: 650, loop: true, priority: 1, interruptible: true },
  Blink: { frames: ["blink", "idle_0"], durationMs: 120, loop: false, priority: 2, interruptible: true, next: "Idle" },
  LookingLeft: { frames: ["look_left"], durationMs: 600, loop: false, priority: 2, interruptible: true, next: "Idle" },
  LookingRight: { frames: ["look_right"], durationMs: 600, loop: false, priority: 2, interruptible: true, next: "Idle" },
  WalkLeft: { frames: ["walk_1", "idle_0", "walk_2", "idle_0"], durationMs: 125, loop: true, priority: 3, interruptible: true },
  WalkRight: { frames: ["walk_1", "idle_0", "walk_2", "idle_0"], durationMs: 125, loop: true, priority: 3, interruptible: true },
  Run: { frames: ["run_1", "run_2"], durationMs: 85, loop: true, priority: 4, interruptible: true },
  Jump: { frames: ["idle_breathe", "jump"], durationMs: 90, loop: false, priority: 5, interruptible: true },
  Fall: { frames: ["fall"], durationMs: 120, loop: true, priority: 5, interruptible: true },
  Land: { frames: ["land", "idle_0"], durationMs: 110, loop: false, priority: 6, interruptible: true, next: "Idle" },
  Sit: { frames: ["sit", "idle_breathe"], durationMs: 900, loop: true, priority: 2, interruptible: true },
  Sleep: { frames: ["sleep_0", "sleep_1"], durationMs: 850, loop: true, priority: 10, interruptible: false },
  WakeUp: { frames: ["sleep_0", "blink", "yawn_1", "stretch", "wave_1", "idle_0"], durationMs: 220, loop: false, priority: 9, interruptible: false, next: "Idle" },

  Happy: { frames: ["happy", "excited", "happy"], durationMs: 200, loop: false, priority: 6, interruptible: true, next: "Idle" },
  Excited: { frames: ["excited", "jump", "happy"], durationMs: 160, loop: false, priority: 6, interruptible: true, next: "Idle" },
  Angry: { frames: ["angry", "idle_0", "angry", "angry"], durationMs: 220, loop: false, priority: 7, interruptible: true, next: "Idle" },
  Scared: { frames: ["scared", "shocked", "scared"], durationMs: 180, loop: false, priority: 7, interruptible: true, next: "Idle" },
  Sad: { frames: ["sad", "sit"], durationMs: 450, loop: false, priority: 5, interruptible: true, next: "Idle" },
  Dizzy: { frames: ["dizzy_0", "dizzy_1", "dizzy_0", "dizzy_1", "dizzy_0", "dizzy_1"], durationMs: 200, loop: false, priority: 8, interruptible: false, next: "Idle" },
  Shocked: { frames: ["shocked", "idle_0"], durationMs: 260, loop: false, priority: 7, interruptible: true, next: "Idle" },
  Embarrassed: { frames: ["embarrassed", "blink", "embarrassed"], durationMs: 260, loop: false, priority: 6, interruptible: true, next: "Idle" },

  BeingDragged: { frames: ["fall"], durationMs: 100, loop: true, priority: 9, interruptible: false },
  BeingHit: { frames: ["land", "dizzy_0"], durationMs: 120, loop: false, priority: 10, interruptible: false, next: "Dizzy" },
  BeingSquished: { frames: ["land"], durationMs: 100, loop: true, priority: 9, interruptible: false },
  BeingStroked: { frames: ["pet_1", "pet_2", "love_1", "pet_2"], durationMs: 190, loop: false, priority: 7, interruptible: true, next: "Idle" },
  BeingTickled: { frames: ["excited", "happy", "dance_1", "dance_3"], durationMs: 120, loop: false, priority: 7, interruptible: true, next: "Idle" },
  Climbing: { frames: ["climb", "walk_1"], durationMs: 140, loop: true, priority: 5, interruptible: true },
  Ghost: { frames: ["ghost", "ghost", "ghost", "ghost"], durationMs: 450, loop: false, priority: 6, interruptible: true, next: "Idle" },

  CodingEnter: {
    frames: [
      "gif_code_0", "gif_code_1", "gif_code_2", "gif_code_3", "gif_code_4",
      "gif_code_5", "gif_code_6", "gif_code_7", "gif_code_8", "gif_code_9",
      "gif_code_10", "gif_code_11", "gif_code_12",
    ],
    durationMs: 95,
    loop: false,
    priority: 5,
    interruptible: true,
    next: "CodingLoop",
  },
  CodingLoop: { frames: ["gif_code_13", "gif_code_14", "gif_code_15"], durationMs: 90, loop: true, priority: 5, interruptible: true },
  CodingExit: {
    frames: ["gif_code_16", "gif_code_17", "gif_code_18", "gif_code_19", "gif_code_20", "gif_code_21", "gif_code_22"],
    durationMs: 95,
    loop: false,
    priority: 5,
    interruptible: true,
    next: "Idle",
  },

  CoffeeBreak: { frames: ["coffee_1", "coffee_2", "coffee_1", "coffee_2", "coffee_1", "happy"], durationMs: 520, loop: false, priority: 4, interruptible: true, next: "Idle" },
  Vibing: { frames: ["vibing_1", "vibing_2"], durationMs: 240, loop: true, priority: 4, interruptible: true },
  Dance: { frames: ["dance_1", "dance_2", "dance_3", "dance_2"], durationMs: 165, loop: true, priority: 4, interruptible: true },
  YawnStretch: { frames: ["yawn_1", "yawn_2", "yawn_2", "yawn_1", "stretch", "stretch", "idle_0"], durationMs: 270, loop: false, priority: 3, interruptible: true, next: "Idle" },
  Love: { frames: ["love_1", "love_2", "love_1", "love_2", "happy"], durationMs: 240, loop: false, priority: 5, interruptible: true, next: "Idle" },
  Peek: { frames: ["peek_1", "peek_1", "peek_2", "peek_1", "peek_2", "idle_0"], durationMs: 360, loop: false, priority: 3, interruptible: true, next: "Idle" },
  Celebrate: { frames: ["celebrate_1", "excited", "celebrate_1", "happy", "celebrate_1"], durationMs: 180, loop: false, priority: 6, interruptible: true, next: "Idle" },
  Wave: { frames: ["wave_1", "wave_2", "wave_1", "wave_2", "happy"], durationMs: 165, loop: false, priority: 4, interruptible: true, next: "Idle" },
  Eating: { frames: ["eat_1", "eat_2", "eat_3", "eat_2", "eat_3", "eat_2", "happy"], durationMs: 230, loop: false, priority: 6, interruptible: true, next: "Idle" },
  Popcorn: { frames: ["popcorn_1", "popcorn_2", "popcorn_1", "popcorn_2", "popcorn_1", "popcorn_2"], durationMs: 340, loop: false, priority: 4, interruptible: true, next: "Idle" },
  Thinking: { frames: ["think_1", "think_2"], durationMs: 340, loop: true, priority: 7, interruptible: true },
  Pointing: { frames: ["point_1", "point_2", "point_1", "point_2", "happy"], durationMs: 220, loop: false, priority: 7, interruptible: true, next: "Idle" },
  Rolling: { frames: ["roll_1", "roll_2", "roll_1", "roll_2", "roll_1", "happy"], durationMs: 140, loop: false, priority: 4, interruptible: true, next: "Idle" },
  SleepNightCap: { frames: ["sleep_cap_1", "sleep_cap_2", "sleep_cap_1", "sleep_cap_2", "yawn_1"], durationMs: 620, loop: false, priority: 3, interruptible: true, next: "Idle" },

  // NEW v1.4 Music-Reactive Looping States
  DJ: { frames: ["dj_1", "dj_2", "dj_3", "dj_2"], durationMs: 175, loop: true, priority: 5, interruptible: true },
  Guitar: { frames: ["guitar_1", "guitar_2", "guitar_3", "guitar_2"], durationMs: 165, loop: true, priority: 5, interruptible: true },
  Headbang: { frames: ["headbang_1", "headbang_2"], durationMs: 145, loop: true, priority: 5, interruptible: true },
  VibeSway: { frames: ["vibe_sway_1", "vibe_sway_2", "vibe_sway_3", "vibe_sway_2"], durationMs: 240, loop: true, priority: 5, interruptible: true },
  Sing: { frames: ["sing_1", "sing_2"], durationMs: 230, loop: true, priority: 5, interruptible: true },

  // NEW v1.4 Claude Code Dev Tool States
  ReadBook: { frames: ["read_book_1", "read_book_2"], durationMs: 360, loop: true, priority: 7, interruptible: true },
  TerminalWork: { frames: ["terminal_1", "terminal_2"], durationMs: 190, loop: true, priority: 7, interruptible: true },

  // NEW v1.4 Fun & Cute Animations
  Backflip: { frames: ["backflip_1", "backflip_2", "backflip_3", "backflip_4", "land", "celebrate_1"], durationMs: 120, loop: false, priority: 6, interruptible: true, next: "Idle" },
  Spin: { frames: ["spin_1", "spin_2", "spin_3", "spin_2", "spin_1", "happy"], durationMs: 110, loop: false, priority: 5, interruptible: true, next: "Idle" },
  HeartHug: { frames: ["heart_hug_1", "heart_hug_2", "heart_hug_1", "heart_hug_2", "heart_hug_1", "happy"], durationMs: 280, loop: false, priority: 5, interruptible: true, next: "Idle" },
  Ramen: { frames: ["ramen_1", "ramen_2", "ramen_1", "ramen_2", "ramen_1", "happy"], durationMs: 320, loop: false, priority: 5, interruptible: true, next: "Idle" },
  Boba: { frames: ["boba_1", "boba_2", "boba_1", "boba_2", "boba_1", "happy"], durationMs: 360, loop: false, priority: 5, interruptible: true, next: "Idle" },
  Gaming: { frames: ["gaming_1", "gaming_2", "gaming_1", "gaming_2", "gaming_1", "gaming_2", "celebrate_1"], durationMs: 220, loop: false, priority: 4, interruptible: true, next: "Idle" },
  MagicCast: { frames: ["magic_1", "magic_2", "magic_1", "magic_2", "magic_1", "celebrate_1"], durationMs: 220, loop: false, priority: 5, interruptible: true, next: "Idle" },
  ShyHide: { frames: ["shy_hide_1", "shy_hide_2", "shy_hide_1", "shy_hide_2", "idle_0"], durationMs: 380, loop: false, priority: 4, interruptible: true, next: "Idle" },
};

const MUSIC_STATES = new Set<CharacterState>(["DJ", "Guitar", "Headbang", "VibeSway", "Sing", "Vibing", "Dance"]);

export class AnimationController {
  private state: CharacterState = "Idle";
  private frameIdx = 0;
  private elapsed = 0;
  private onDone?: (state: CharacterState) => void;
  public onFrameChange?: (state: CharacterState, frame: FrameKey, idx: number) => void;

  public getState(): CharacterState {
    return this.state;
  }

  public isCodingState(): boolean {
    return this.state === "CodingEnter" || this.state === "CodingLoop";
  }

  public isMusicState(): boolean {
    return MUSIC_STATES.has(this.state);
  }

  public request(next: CharacterState, force = false, onDone?: (s: CharacterState) => void): boolean {
    if (this.state === next) return true;
    const cur = CLIPS[this.state];
    const nxt = CLIPS[next];
    if (!force && !cur.interruptible && nxt.priority <= cur.priority) {
      return false;
    }
    this.state = next;
    this.frameIdx = 0;
    this.elapsed = 0;
    this.onDone = onDone;
    return true;
  }

  public update(dtMs: number, speedMultiplier = 1): FrameKey {
    const clip = CLIPS[this.state];
    this.elapsed += dtMs * Math.max(0.25, speedMultiplier);

    if (this.elapsed >= clip.durationMs) {
      this.elapsed -= clip.durationMs;
      if (this.frameIdx + 1 < clip.frames.length) {
        this.frameIdx++;
        this.onFrameChange?.(this.state, clip.frames[this.frameIdx], this.frameIdx);
      } else if (clip.loop) {
        this.frameIdx = 0;
        this.onFrameChange?.(this.state, clip.frames[0], 0);
      } else {
        const finished = this.state;
        const cb = this.onDone;
        this.onDone = undefined;
        if (clip.next) {
          this.state = clip.next;
          this.frameIdx = 0;
        }
        cb?.(finished);
      }
    }

    const active = CLIPS[this.state];
    return active.frames[Math.min(this.frameIdx, active.frames.length - 1)];
  }
}

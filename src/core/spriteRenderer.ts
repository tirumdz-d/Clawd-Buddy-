import clawdSheetUrl from "../assets/sprites/clawd_sheet.png";
import clawdCodingSheetUrl from "../assets/sprites/clawd_coding_sheet.png";
import hatsSheetUrl from "../assets/sprites/hats_sheet.png";
import toolsSheetUrl from "../assets/sprites/tools_sheet.png";
import { HatId } from "./types";

export const BASE_FRAME_INDEX = {
  idle_0: 0, idle_breathe: 1, blink: 2, look_left: 3, look_right: 4,
  walk_1: 5, walk_2: 6, run_1: 7, run_2: 8,
  jump: 9, fall: 10, land: 11, sit: 12, sleep_0: 13, sleep_1: 14,
  happy: 15, excited: 16, angry: 17, scared: 18, sad: 19,
  dizzy_0: 20, dizzy_1: 21, shocked: 22, embarrassed: 23, ghost: 24, climb: 25,
  coding_pull: 26, coding_1: 27, coding_2: 28, coding_fast_1: 29, coding_fast_2: 30,
  coffee_1: 31, coffee_2: 32,
  vibing_1: 33, vibing_2: 34,
  dance_1: 35, dance_2: 36, dance_3: 37,
  yawn_1: 38, yawn_2: 39, stretch: 40,
  love_1: 41, love_2: 42, peek_1: 43, peek_2: 44, celebrate_1: 45,
  pet_1: 46, pet_2: 47, wave_1: 48, wave_2: 49,
  eat_1: 50, eat_2: 51, eat_3: 52,
  popcorn_1: 53, popcorn_2: 54,
  think_1: 55, think_2: 56, point_1: 57, point_2: 58,
  roll_1: 59, roll_2: 60, sleep_cap_1: 61, sleep_cap_2: 62,
  // NEW v1.4 frames (63..98)
  dj_1: 63, dj_2: 64, dj_3: 65,
  guitar_1: 66, guitar_2: 67, guitar_3: 68,
  headbang_1: 69, headbang_2: 70,
  vibe_sway_1: 71, vibe_sway_2: 72, vibe_sway_3: 73,
  sing_1: 74, sing_2: 75,
  read_book_1: 76, read_book_2: 77,
  terminal_1: 78, terminal_2: 79,
  backflip_1: 80, backflip_2: 81, backflip_3: 82, backflip_4: 83,
  spin_1: 84, spin_2: 85, spin_3: 86,
  heart_hug_1: 87, heart_hug_2: 88,
  ramen_1: 89, ramen_2: 90,
  boba_1: 91, boba_2: 92,
  gaming_1: 93, gaming_2: 94,
  magic_1: 95, magic_2: 96,
  shy_hide_1: 97, shy_hide_2: 98,
} as const;

export const GIF_CODING_FRAME_INDEX = {
  gif_code_0: 0, gif_code_1: 1, gif_code_2: 2, gif_code_3: 3, gif_code_4: 4,
  gif_code_5: 5, gif_code_6: 6, gif_code_7: 7, gif_code_8: 8, gif_code_9: 9,
  gif_code_10: 10, gif_code_11: 11, gif_code_12: 12, gif_code_13: 13,
  gif_code_14: 14, gif_code_15: 15, gif_code_16: 16, gif_code_17: 17,
  gif_code_18: 18, gif_code_19: 19, gif_code_20: 20, gif_code_21: 21, gif_code_22: 22,
} as const;

export const HAT_INDEX: Record<Exclude<HatId, "none">, number> = {
  crown: 0, sunglasses: 1, wizard: 2, bow: 3, straw_hat: 4, headphones: 5, chess_king: 6,
};

export type BaseFrameKey = keyof typeof BASE_FRAME_INDEX;
export type GifCodingFrameKey = keyof typeof GIF_CODING_FRAME_INDEX;
export type FrameKey = BaseFrameKey | GifCodingFrameKey;

export const TOOL_INDEX = {
  hammer_up: 0, hammer_hit: 1, heart: 2, star: 3, coin: 4,
  zzz: 5, anger: 6, hoop: 7, code_tag: 8, music_note: 9,
  sparkle: 10, crumb: 11, bulb: 12, pixel_ball: 13, chess_knight: 14,
  eq_bar: 15, terminal_icon: 16, magic_spark: 17,
} as const;

export type ToolKey = keyof typeof TOOL_INDEX;

const BASE_TILE = 24;
const CODING_TILE = 120;
const TOOL_TILE = 16;

const SKIP_HAT_FRAMES = new Set<string>([
  "sleep_0", "sleep_1", "sleep_cap_1", "sleep_cap_2", "ghost",
  "vibing_1", "vibing_2", "vibe_sway_1", "vibe_sway_2", "vibe_sway_3",
  "dj_1", "dj_2", "dj_3", "headbang_1", "headbang_2",
  "coffee_1", "coffee_2", "eat_1", "eat_2", "eat_3",
  "popcorn_1", "popcorn_2", "ramen_1", "ramen_2", "boba_1", "boba_2",
  "terminal_1", "terminal_2", "dizzy_0", "dizzy_1", "land", "roll_1", "roll_2",
  "backflip_1", "backflip_2", "backflip_3", "backflip_4", "spin_2",
]);

export class SpriteRenderer {
  private clawdImg = new Image();
  private codingImg = new Image();
  private hatsImg = new Image();
  private toolsImg = new Image();
  private loadedCount = 0;

  constructor() {
    this.clawdImg.src = clawdSheetUrl;
    this.codingImg.src = clawdCodingSheetUrl;
    this.hatsImg.src = hatsSheetUrl;
    this.toolsImg.src = toolsSheetUrl;
    this.clawdImg.onload = () => { this.loadedCount++; };
    this.codingImg.onload = () => { this.loadedCount++; };
    this.hatsImg.onload = () => { this.loadedCount++; };
    this.toolsImg.onload = () => { this.loadedCount++; };
  }

  public isReady(): boolean {
    return this.loadedCount >= 4;
  }

  public drawClawd(
    ctx: CanvasRenderingContext2D,
    frame: FrameKey,
    x: number,
    y: number,
    pixelScale: number,
    opts: {
      flipX?: boolean;
      rotation?: number;
      squashX?: number;
      squashY?: number;
      opacity?: number;
      hat?: HatId;
    } = {}
  ): void {
    const isGifCoding = frame in GIF_CODING_FRAME_INDEX;
    const img = isGifCoding ? this.codingImg : this.clawdImg;
    if (!img.complete) return;

    const srcTile = isGifCoding ? CODING_TILE : BASE_TILE;
    const idx = isGifCoding
      ? GIF_CODING_FRAME_INDEX[frame as GifCodingFrameKey]
      : BASE_FRAME_INDEX[frame as BaseFrameKey];

    const drawSize = BASE_TILE * pixelScale;
    const { flipX = false, rotation = 0, squashX = 1, squashY = 1, opacity = 1, hat = "none" } = opts;

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = opacity;
    const anchorX = Math.round(x + drawSize / 2);
    const anchorY = Math.round(y + drawSize);
    ctx.translate(anchorX, anchorY);
    if (rotation !== 0) ctx.rotate(rotation);
    ctx.scale((flipX ? -1 : 1) * squashX, squashY);

    ctx.drawImage(
      img,
      idx * srcTile,
      0,
      srcTile,
      srcTile,
      Math.round(-drawSize / 2),
      Math.round(-drawSize),
      drawSize,
      drawSize
    );

    if (!isGifCoding && hat !== "none" && !SKIP_HAT_FRAMES.has(frame) && this.hatsImg.complete) {
      const hatIdx = HAT_INDEX[hat];
      let dyPx = 0;
      if (frame === "idle_breathe" || frame === "sit" || frame === "pet_2" || frame === "peek_1" || frame === "shy_hide_1" || frame === "shy_hide_2") dyPx = 1;
      else if (frame === "walk_1" || frame === "happy" || frame === "wave_2" || frame === "love_2" || frame === "point_1" || frame === "heart_hug_2" || frame === "gaming_2" || frame === "sing_2") dyPx = -1;
      else if (frame === "run_1" || frame === "shocked" || frame === "stretch" || frame === "magic_2") dyPx = -2;
      else if (frame === "excited" || frame === "fall" || frame === "celebrate_1") dyPx = -3;
      else if (frame === "jump") dyPx = -4;

      ctx.drawImage(
        this.hatsImg,
        hatIdx * BASE_TILE,
        0,
        BASE_TILE,
        BASE_TILE,
        Math.round(-drawSize / 2),
        Math.round(-drawSize + dyPx * pixelScale),
        drawSize,
        drawSize
      );
    }

    ctx.restore();
  }

  public drawTool(
    ctx: CanvasRenderingContext2D,
    tool: ToolKey,
    x: number,
    y: number,
    pixelScale: number,
    opts: { rotation?: number; opacity?: number; flipX?: boolean } = {}
  ): void {
    if (!this.toolsImg.complete) return;
    const idx = TOOL_INDEX[tool];
    const size = TOOL_TILE * pixelScale;
    const { rotation = 0, opacity = 1, flipX = false } = opts;

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = opacity;
    ctx.translate(Math.round(x), Math.round(y));
    if (rotation !== 0) ctx.rotate(rotation);
    if (flipX) ctx.scale(-1, 1);
    ctx.drawImage(
      this.toolsImg,
      idx * TOOL_TILE,
      0,
      TOOL_TILE,
      TOOL_TILE,
      Math.round(-size / 2),
      Math.round(-size / 2),
      size,
      size
    );
    ctx.restore();
  }
}

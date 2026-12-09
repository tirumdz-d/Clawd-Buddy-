export type Personality = "Playful" | "Shy" | "Chaotic" | "Sleepy" | "Grumpy";
export type HatId = "none" | "crown" | "sunglasses" | "wizard" | "bow" | "straw_hat" | "headphones" | "chess_king";

export interface AppSettings {
  sizePreset: "small" | "medium" | "large" | "custom";
  customScale: number;
  animationSpeed: number;
  opacity: number;
  alwaysOnTop: boolean;
  autonomousMovement: boolean;
  randomEvents: boolean;
  climbing: boolean;
  cursorFollowing: boolean;
  reactToCodingApps: boolean;
  reactToMediaApps: boolean;
  reactToSystemAudio: boolean;
  workspaceCwd: string;
  showSpeechBubbles: boolean;
  clickThroughLock: boolean;
  idleFrequency: number;
  personality: Personality;
  equippedHat: HatId;
  coins: number;
  enableHammer: boolean;
  enableWhip: boolean;
  enableSquish: boolean;
  enableThrow: boolean;
  enablePetting: boolean;
  interactionSensitivity: number;
  masterVolume: number;
  soundEffects: boolean;
  ambientSounds: boolean;
  typingSound: boolean;
  muted: boolean;
  defaultSleepMinutes: number;
  autoSleepEnabled: boolean;
  fpsLimit: number;
  lowPowerMode: boolean;
  pauseWhenFullscreen: boolean;
  startWithWindows: boolean;
  minimizeToTray: boolean;
  aiBaseUrl: string;
  aiApiKey: string;
  aiModel: string;
  stockfishPath: string;
  chessDepth: number;
}

export const DEFAULT_SETTINGS: AppSettings = {
  sizePreset: "medium",
  customScale: 4,
  animationSpeed: 1.0,
  opacity: 1.0,
  alwaysOnTop: true,
  autonomousMovement: true,
  randomEvents: true,
  climbing: true,
  cursorFollowing: true,
  reactToCodingApps: true,
  reactToMediaApps: true,
  reactToSystemAudio: true,
  workspaceCwd: "",
  showSpeechBubbles: true,
  clickThroughLock: false,
  idleFrequency: 1.0,
  personality: "Playful",
  equippedHat: "none",
  coins: 25,
  enableHammer: true,
  enableWhip: true,
  enableSquish: true,
  enableThrow: true,
  enablePetting: true,
  interactionSensitivity: 1.0,
  masterVolume: 0.45,
  soundEffects: true,
  ambientSounds: true,
  typingSound: false,
  muted: false,
  defaultSleepMinutes: 15,
  autoSleepEnabled: false,
  fpsLimit: 60,
  lowPowerMode: false,
  pauseWhenFullscreen: true,
  startWithWindows: false,
  minimizeToTray: true,
  aiBaseUrl: "https://api.openai.com/v1",
  aiApiKey: "",
  aiModel: "gpt-4o-mini",
  stockfishPath: "",
  chessDepth: 14,
};

export interface SurfaceRect {
  x: number;
  y: number;
  width: number;
  height: number;
  is_desktop_floor: boolean;
}

export interface Hitbox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ActiveAppContext {
  isCoding: boolean;
  activity: "coding" | "music" | "video" | "other" | "self";
  appName: string;
  windowTitle: string;
}

export interface SystemAudioLevel {
  peak: number;
  smoothed: number;
  isPlaying: boolean;
  beatHit: boolean;
  energy: "silent" | "chill" | "groove" | "hype";
}

export interface BashOutput {
  exitCode: number;
  stdout: string;
  stderr: string;
  timedOut: boolean;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface ChessLine {
  rank: number;
  bestMove: string;
  fromSq: string;
  toSq: string;
  scoreCp: number | null;
  mateIn: number | null;
  scoreDisplay: string;
  depth: number;
  pv: string[];
  styleTag: string;
}

export interface ChessAnalysisResult {
  fen: string;
  sideToMove: string;
  enginePath: string;
  bestMove: string;
  lines: ChessLine[];
}

export interface BoardCalibration {
  x: number;
  y: number;
  size: number;
  flipped: boolean;
}

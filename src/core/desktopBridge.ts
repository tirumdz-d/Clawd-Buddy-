import {
  ActiveAppContext,
  AppSettings,
  BashOutput,
  ChatMessage,
  ChessAnalysisResult,
  DEFAULT_SETTINGS,
  Hitbox,
  SurfaceRect,
  SystemAudioLevel,
} from "./types";

declare global {
  interface Window {
    __TAURI_INTERNALS__?: unknown;
  }
}

const isTauri = () => typeof window.__TAURI_INTERNALS__ !== "undefined";

async function invokeSafe<T>(cmd: string, args?: Record<string, unknown>): Promise<T | null> {
  if (!isTauri()) return null;
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    return await invoke<T>(cmd, args);
  } catch {
    return null;
  }
}

async function invokeOrThrow<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  if (!isTauri()) {
    throw new Error("Tinh nang nay chi hoat dong khi chay ban app Windows (Tauri).");
  }
  const { invoke } = await import("@tauri-apps/api/core");
  return await invoke<T>(cmd, args);
}

export class DesktopBridge {
  public readonly native: boolean;

  constructor() {
    this.native = isTauri();
  }

  public async onNativeEvent<T>(event: string, cb: (payload: T) => void): Promise<void> {
    if (!this.native) return;
    const { listen } = await import("@tauri-apps/api/event");
    await listen<T>(event, (ev) => cb(ev.payload));
  }

  public async loadSettings(): Promise<AppSettings> {
    const res = await invokeSafe<AppSettings>("load_settings");
    if (res) return { ...DEFAULT_SETTINGS, ...res };
    try {
      const local = localStorage.getItem("clawd_settings");
      if (local) return { ...DEFAULT_SETTINGS, ...JSON.parse(local) };
    } catch { /* ignore */ }
    return { ...DEFAULT_SETTINGS };
  }

  public async saveSettings(next: AppSettings): Promise<void> {
    localStorage.setItem("clawd_settings", JSON.stringify(next));
    await invokeSafe("save_settings", { next });
  }

  public async resetSettings(): Promise<AppSettings> {
    localStorage.removeItem("clawd_settings");
    const res = await invokeSafe<AppSettings>("reset_settings");
    return res ?? { ...DEFAULT_SETTINGS };
  }

  public async getWindowSurfaces(): Promise<SurfaceRect[]> {
    return (await invokeSafe<SurfaceRect[]>("get_window_surfaces")) ?? [];
  }

  public async getActiveAppContext(): Promise<ActiveAppContext> {
    return (
      (await invokeSafe<ActiveAppContext>("get_active_app_context")) ?? {
        isCoding: false,
        activity: "other",
        appName: "",
        windowTitle: "",
      }
    );
  }

  public async getSystemAudioLevel(): Promise<SystemAudioLevel> {
    return (
      (await invokeSafe<SystemAudioLevel>("get_system_audio_level")) ?? {
        peak: 0,
        smoothed: 0,
        isPlaying: false,
        beatHit: false,
        energy: "silent",
      }
    );
  }

  public async isFullscreenActive(): Promise<boolean> {
    return (await invokeSafe<boolean>("is_fullscreen_active")) ?? false;
  }

  public async captureScreenForAi(): Promise<string> {
    return await invokeOrThrow<string>("capture_screen_for_ai");
  }

  public async aiChatRequest(payload: {
    baseUrl: string;
    apiKey: string;
    model: string;
    systemPrompt: string;
    history: ChatMessage[];
    userMessage: string;
    screenshotDataUrl?: string;
  }): Promise<string> {
    if (this.native) {
      const res = await invokeOrThrow<{ reply: string }>("ai_chat_request", { payload });
      return res.reply;
    }
    const url = payload.baseUrl.replace(/\/+$/, "") + "/chat/completions";
    const resp = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(payload.apiKey ? { Authorization: `Bearer ${payload.apiKey}` } : {}),
      },
      body: JSON.stringify({
        model: payload.model,
        messages: [
          { role: "system", content: payload.systemPrompt },
          ...payload.history.slice(-6),
          { role: "user", content: payload.userMessage },
        ],
      }),
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    return data.choices?.[0]?.message?.content ?? "(No reply)";
  }

  // --- Claude Code Workspace Tools ---

  public async wsGetDefaultCwd(): Promise<string> {
    return (await invokeSafe<string>("ws_get_default_cwd")) ?? ".";
  }

  public async wsSetCwd(currentCwd: string, target: string): Promise<string> {
    return await invokeOrThrow<string>("ws_set_cwd", { currentCwd, target });
  }

  public async wsListDir(cwd: string, relPath = ""): Promise<string> {
    return await invokeOrThrow<string>("ws_list_dir", { cwd, relPath });
  }

  public async wsReadFile(cwd: string, relPath: string, startLine?: number, maxLines?: number): Promise<string> {
    return await invokeOrThrow<string>("ws_read_file", {
      cwd,
      relPath,
      startLine: startLine ?? null,
      maxLines: maxLines ?? null,
    });
  }

  public async wsGrep(cwd: string, pattern: string, relPath = ""): Promise<string> {
    return await invokeOrThrow<string>("ws_grep", { cwd, pattern, relPath });
  }

  public async wsEditFile(cwd: string, relPath: string, oldStr: string, newStr: string): Promise<string> {
    return await invokeOrThrow<string>("ws_edit_file", { cwd, relPath, oldStr, newStr });
  }

  public async wsWriteFile(cwd: string, relPath: string, content: string): Promise<string> {
    return await invokeOrThrow<string>("ws_write_file", { cwd, relPath, content });
  }

  public async wsRunBash(cwd: string, command: string): Promise<BashOutput> {
    return await invokeOrThrow<BashOutput>("ws_run_bash", { cwd, command });
  }

  // --- Chess Stockfish UCI ---

  public async detectStockfishPath(customPath: string): Promise<string | null> {
    return await invokeSafe<string | null>("detect_stockfish_path", { customPath });
  }

  public async analyzeChessFen(
    fen: string,
    stockfishPath: string,
    depth: number,
    multiPv = 3
  ): Promise<ChessAnalysisResult> {
    return await invokeOrThrow<ChessAnalysisResult>("analyze_chess_fen", {
      fen,
      stockfishPath,
      depth,
      multiPv,
    });
  }

  public async updateHitboxes(
    boxes: Hitbox[],
    forceInteractive: boolean,
    needsKeyboardFocus: boolean
  ): Promise<void> {
    await invokeSafe("update_hitboxes", { boxes, forceInteractive, needsKeyboardFocus });
  }

  public async enterSleep(minutes: number | null): Promise<void> {
    await invokeSafe("enter_sleep_mode", { minutes });
  }

  public async wakeUp(): Promise<void> {
    await invokeSafe("wake_from_sleep");
  }

  public async quitApp(): Promise<void> {
    await invokeSafe("quit_app");
  }

  public async openPath(path: string): Promise<void> {
    await invokeSafe("open_path_default", { path });
  }
}

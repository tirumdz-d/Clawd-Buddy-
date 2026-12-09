pub mod ai_client;
pub mod audio_meter;
pub mod autostart;
pub mod chess_engine;
pub mod desktop_window;
pub mod physics;
pub mod screen_capture;
pub mod screen_manager;
pub mod settings;
pub mod sleep_manager;
pub mod tray;
pub mod workspace_tools;

use ai_client::{AiRequestPayload, AiResponsePayload};
use audio_meter::SystemAudioLevel;
use chess_engine::ChessAnalysisResult;
use desktop_window::{win32, ActiveAppContext, CursorPoint, Hitbox, SurfaceRect};
use screen_manager::{get_screen_layout, ScreenLayout};
use settings::{AppSettings, SettingsManager};
use sleep_manager::{SleepManager, SleepState};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;
use tauri::{Emitter, Manager, PhysicalPosition, PhysicalSize, State, WindowEvent};
use workspace_tools::BashOutput;

struct SharedState {
    hitboxes: Vec<Hitbox>,
    overlay_origin: (i32, i32),
    force_interactive: bool,
    needs_keyboard_focus: bool,
    click_through_lock: bool,
    settings_mgr: SettingsManager,
    sleep_mgr: SleepManager,
}

fn apply_window_focus_policy(window: &tauri::WebviewWindow, allow_activate: bool) {
    #[cfg(target_os = "windows")]
    {
        if let Ok(hwnd) = window.hwnd() {
            let raw_addr = hwnd.0 as usize;
            win32::apply_overlay_no_activate(raw_addr, !allow_activate);
        }
    }
    #[cfg(not(target_os = "windows"))]
    let _ = (window, allow_activate);
}

#[tauri::command]
fn quit_app(app: tauri::AppHandle) {
    tray::force_clean_quit(&app);
}

#[tauri::command]
fn get_desktop_info(state: State<'_, Arc<Mutex<SharedState>>>) -> (ScreenLayout, SurfaceRect, Vec<SurfaceRect>) {
    let layout = get_screen_layout();
    let work = win32::get_primary_work_area();
    let surfaces = win32::collect_window_surfaces();
    if let Ok(mut guard) = state.lock() {
        guard.overlay_origin = (work.x as i32, work.y as i32);
    }
    (layout, work, surfaces)
}

#[tauri::command]
fn get_window_surfaces() -> Vec<SurfaceRect> {
    win32::collect_window_surfaces()
}

#[tauri::command]
fn get_global_cursor() -> Option<CursorPoint> {
    win32::get_cursor_position()
}

#[tauri::command]
fn get_active_app_context() -> ActiveAppContext {
    win32::get_active_app_context()
}

#[tauri::command]
fn is_fullscreen_active() -> bool {
    win32::is_fullscreen_game_running()
}

#[tauri::command]
fn get_system_audio_level(audio_state: State<'_, Arc<Mutex<SystemAudioLevel>>>) -> SystemAudioLevel {
    audio_state.lock().map(|g| g.clone()).unwrap_or_default()
}

#[tauri::command]
fn capture_screen_for_ai() -> Result<String, String> {
    screen_capture::capture_primary_screen_data_url()
}

#[tauri::command]
async fn ai_chat_request(payload: AiRequestPayload) -> Result<AiResponsePayload, String> {
    ai_client::send_chat_completion(payload).await
}

// --- Claude Code Local Workspace Commands ---

#[tauri::command]
fn ws_get_default_cwd() -> String {
    workspace_tools::default_workspace_dir()
}

#[tauri::command]
fn ws_set_cwd(current_cwd: String, target: String) -> Result<String, String> {
    workspace_tools::set_cwd(&current_cwd, &target)
}

#[tauri::command]
fn ws_list_dir(cwd: String, rel_path: String) -> Result<String, String> {
    workspace_tools::list_dir(&cwd, &rel_path)
}

#[tauri::command]
fn ws_read_file(
    cwd: String,
    rel_path: String,
    start_line: Option<usize>,
    max_lines: Option<usize>,
) -> Result<String, String> {
    workspace_tools::read_file_numbered(&cwd, &rel_path, start_line, max_lines)
}

#[tauri::command]
fn ws_grep(cwd: String, pattern: String, rel_path: String) -> Result<String, String> {
    workspace_tools::grep_files(&cwd, &pattern, &rel_path)
}

#[tauri::command]
fn ws_edit_file(
    cwd: String,
    rel_path: String,
    old_str: String,
    new_str: String,
) -> Result<String, String> {
    workspace_tools::edit_file_exact(&cwd, &rel_path, &old_str, &new_str)
}

#[tauri::command]
fn ws_write_file(cwd: String, rel_path: String, content: String) -> Result<String, String> {
    workspace_tools::write_file_full(&cwd, &rel_path, &content)
}

#[tauri::command]
async fn ws_run_bash(cwd: String, command: String) -> Result<BashOutput, String> {
    tauri::async_runtime::spawn_blocking(move || workspace_tools::run_bash_command(&cwd, &command))
        .await
        .map_err(|e| format!("Loi thuc thi bash: {e}"))?
}

// --- Stockfish Chess UCI Commands ---

#[tauri::command]
fn detect_stockfish_path(custom_path: String) -> Option<String> {
    chess_engine::detect_stockfish_binary(&custom_path).map(|p| p.display().to_string())
}

#[tauri::command]
async fn analyze_chess_fen(
    fen: String,
    stockfish_path: String,
    depth: u32,
    multi_pv: u32,
) -> Result<ChessAnalysisResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        chess_engine::analyze_fen_with_stockfish(&fen, &stockfish_path, depth, multi_pv)
    })
    .await
    .map_err(|e| format!("Loi luong Stockfish: {e}"))?
}

#[tauri::command]
fn update_hitboxes(
    app: tauri::AppHandle,
    state: State<'_, Arc<Mutex<SharedState>>>,
    boxes: Vec<Hitbox>,
    force_interactive: bool,
    needs_keyboard_focus: bool,
) {
    let mut focus_changed = false;
    if let Ok(mut guard) = state.lock() {
        guard.hitboxes = boxes;
        guard.force_interactive = force_interactive;
        if guard.needs_keyboard_focus != needs_keyboard_focus {
            guard.needs_keyboard_focus = needs_keyboard_focus;
            focus_changed = true;
        }
    }
    if focus_changed {
        if let Some(w) = app.get_webview_window("overlay") {
            apply_window_focus_policy(&w, needs_keyboard_focus);
        }
    }
}

#[tauri::command]
fn load_settings(state: State<'_, Arc<Mutex<SharedState>>>) -> AppSettings {
    state.lock().map(|g| g.settings_mgr.settings.clone()).unwrap_or_default()
}

#[tauri::command]
fn save_settings(
    app: tauri::AppHandle,
    state: State<'_, Arc<Mutex<SharedState>>>,
    next: AppSettings,
) -> AppSettings {
    if let Some(w) = app.get_webview_window("overlay") {
        let _ = w.set_always_on_top(next.always_on_top);
    }
    let _ = autostart::set_autostart(next.start_with_windows);
    state
        .lock()
        .map(|mut g| {
            g.click_through_lock = next.click_through_lock;
            g.settings_mgr.update(next.clone())
        })
        .unwrap_or(next)
}

#[tauri::command]
fn reset_settings(state: State<'_, Arc<Mutex<SharedState>>>) -> AppSettings {
    let _ = autostart::set_autostart(false);
    state
        .lock()
        .map(|mut g| {
            g.click_through_lock = false;
            g.settings_mgr.reset()
        })
        .unwrap_or_default()
}

#[tauri::command]
fn get_sleep_state(state: State<'_, Arc<Mutex<SharedState>>>) -> SleepState {
    state.lock().map(|g| g.sleep_mgr.state.clone()).unwrap_or_default()
}

#[tauri::command]
fn enter_sleep_mode(
    app: tauri::AppHandle,
    state: State<'_, Arc<Mutex<SharedState>>>,
    minutes: Option<u64>,
) -> SleepState {
    if let Some(w) = app.get_webview_window("overlay") {
        let _ = w.set_ignore_cursor_events(true);
        let _ = w.hide();
    }
    state
        .lock()
        .map(|mut g| g.sleep_mgr.sleep_for_minutes(minutes))
        .unwrap_or_default()
}

#[tauri::command]
fn wake_from_sleep(
    app: tauri::AppHandle,
    state: State<'_, Arc<Mutex<SharedState>>>,
) -> SleepState {
    if let Some(w) = app.get_webview_window("overlay") {
        apply_window_focus_policy(&w, false);
        let _ = w.show();
    }
    state.lock().map(|mut g| g.sleep_mgr.wake_up()).unwrap_or_default()
}

#[tauri::command]
fn open_path_default(path: String) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("cmd")
            .args(["/C", "start", "", &path])
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let exiting = Arc::new(AtomicBool::new(false));
    let exiting_win = exiting.clone();

    tauri::Builder::default()
        .on_window_event(move |window, event| {
            if let WindowEvent::CloseRequested { .. } | WindowEvent::Destroyed = event {
                exiting_win.store(true, Ordering::SeqCst);
                let _ = window.app_handle().emit("app:shutdown", ());
                window.app_handle().exit(0);
                std::process::exit(0);
            }
        })
        .setup(move |app| {
            let app_dir = app.path().app_data_dir().unwrap_or_else(|_| std::env::temp_dir().join("clawd"));
            let settings_mgr = SettingsManager::load(app_dir.join("settings.json"));
            let sleep_mgr = SleepManager::load(app_dir.join("sleep.json"));
            let work = win32::get_primary_work_area();
            let initial_lock = settings_mgr.settings.click_through_lock;

            let shared = Arc::new(Mutex::new(SharedState {
                hitboxes: Vec::new(),
                overlay_origin: (work.x as i32, work.y as i32),
                force_interactive: false,
                needs_keyboard_focus: false,
                click_through_lock: initial_lock,
                settings_mgr,
                sleep_mgr,
            }));
            app.manage(shared.clone());

            // Start real Windows WASAPI Core Audio system peak meter watcher
            let audio_state = audio_meter::start_system_audio_watcher(exiting.clone());
            app.manage(audio_state);

            if let Some(window) = app.get_webview_window("overlay") {
                let _ = window.set_position(PhysicalPosition::new(work.x as i32, work.y as i32));
                let _ = window.set_size(PhysicalSize::new(work.width as u32, work.height as u32));
                apply_window_focus_policy(&window, false);
                let _ = window.set_ignore_cursor_events(true);

                if let Ok(guard) = shared.lock() {
                    if guard.sleep_mgr.state.is_sleeping && !guard.sleep_mgr.should_wake_now() {
                        let _ = window.hide();
                    }
                }
            }

            let _ = tray::setup_tray(app.handle());

            let handle = app.handle().clone();
            let thread_state = shared.clone();
            let exiting_bg = exiting.clone();
            thread::spawn(move || {
                thread::sleep(Duration::from_millis(250));
                let mut last_ignore: Option<bool> = None;
                let mut tick_count: u32 = 0;
                let mut cached_origin = (0i32, 0i32);

                while !exiting_bg.load(Ordering::Relaxed) {
                    let (is_sleeping, should_wake, force_ui, locked, boxes) = {
                        if let Ok(g) = thread_state.lock() {
                            (
                                g.sleep_mgr.state.is_sleeping,
                                g.sleep_mgr.should_wake_now(),
                                g.force_interactive,
                                g.click_through_lock,
                                g.hitboxes.clone(),
                            )
                        } else {
                            (false, false, false, false, Vec::new())
                        }
                    };

                    if should_wake {
                        if let Ok(mut g) = thread_state.lock() {
                            g.sleep_mgr.wake_up();
                        }
                        if let Some(w) = handle.get_webview_window("overlay") {
                            apply_window_focus_policy(&w, false);
                            let _ = w.show();
                        }
                        let _ = handle.emit("scheduler:wake_up", ());
                    }

                    if is_sleeping {
                        thread::sleep(Duration::from_millis(500));
                        continue;
                    }

                    if let Some(w) = handle.get_webview_window("overlay") {
                        if tick_count % 40 == 0 {
                            if let Ok(p) = w.inner_position() {
                                cached_origin = (p.x, p.y);
                            }
                        }
                        tick_count = tick_count.wrapping_add(1);

                        let want_ignore = if locked {
                            true
                        } else if force_ui {
                            false
                        } else if boxes.is_empty() {
                            true
                        } else if let Some(pt) = win32::get_cursor_position() {
                            !desktop_window::is_point_in_hitboxes(pt, &boxes, cached_origin.0, cached_origin.1)
                        } else {
                            true
                        };

                        if last_ignore != Some(want_ignore) {
                            let _ = w.set_ignore_cursor_events(want_ignore);
                            last_ignore = Some(want_ignore);
                        }
                    }

                    thread::sleep(Duration::from_millis(24));
                }
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            quit_app,
            get_desktop_info,
            get_window_surfaces,
            get_global_cursor,
            get_active_app_context,
            is_fullscreen_active,
            get_system_audio_level,
            capture_screen_for_ai,
            ai_chat_request,
            ws_get_default_cwd,
            ws_set_cwd,
            ws_list_dir,
            ws_read_file,
            ws_grep,
            ws_edit_file,
            ws_write_file,
            ws_run_bash,
            detect_stockfish_path,
            analyze_chess_fen,
            update_hitboxes,
            load_settings,
            save_settings,
            reset_settings,
            get_sleep_state,
            enter_sleep_mode,
            wake_from_sleep,
            open_path_default
        ])
        .run(tauri::generate_context!())
        .expect("error while running Clawd desktop pet");
}

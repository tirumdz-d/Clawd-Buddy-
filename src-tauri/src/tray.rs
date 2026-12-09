use tauri::menu::{Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager};

pub fn force_clean_quit(app: &AppHandle) {
    let _ = app.emit("app:shutdown", ());
    if let Some(w) = app.get_webview_window("overlay") {
        let _ = w.hide();
        let _ = w.destroy();
    }
    app.exit(0);
    std::process::exit(0);
}

pub fn setup_tray(app: &AppHandle) -> tauri::Result<()> {
    let cmd_item = MenuItem::with_id(app, "open_cmd", "Open Clawd Code Terminal", true, None::<&str>)?;
    let music_item = MenuItem::with_id(app, "toggle_music_party", "Music Dance Party (DJ/Guitar)", true, None::<&str>)?;
    let chess_item = MenuItem::with_id(app, "open_chess", "Chess Study (Stockfish UCI)", true, None::<&str>)?;
    let draw_item = MenuItem::with_id(app, "toggle_draw", "Draw on Screen (Arrows/Box)", true, None::<&str>)?;
    let laser_item = MenuItem::with_id(app, "toggle_laser", "Laser Pointer Toy", true, None::<&str>)?;
    let ball_item = MenuItem::with_id(app, "toggle_ball", "Spawn Bouncy Ball", true, None::<&str>)?;
    let mute_item = MenuItem::with_id(app, "toggle_mute", "Mute / Unmute Sound", true, None::<&str>)?;
    let wake_item = MenuItem::with_id(app, "wake_up", "Wake Up Clawd", true, None::<&str>)?;
    let click_through = MenuItem::with_id(app, "toggle_click_through", "Toggle Click-Through Lock", true, None::<&str>)?;
    let code_item = MenuItem::with_id(app, "toggle_code", "Toggle Laptop Coding Mode", true, None::<&str>)?;
    let feed_item = MenuItem::with_id(app, "feed_clawd", "Feed Cookie / Ramen", true, None::<&str>)?;
    let reset_item = MenuItem::with_id(app, "reset_pos", "Reset Position & Panels", true, None::<&str>)?;
    let settings_item = MenuItem::with_id(app, "open_settings", "Settings", true, None::<&str>)?;

    let s5 = MenuItem::with_id(app, "sleep_5", "5 minutes", true, None::<&str>)?;
    let s15 = MenuItem::with_id(app, "sleep_15", "15 minutes", true, None::<&str>)?;
    let s30 = MenuItem::with_id(app, "sleep_30", "30 minutes", true, None::<&str>)?;
    let s60 = MenuItem::with_id(app, "sleep_60", "1 hour", true, None::<&str>)?;
    let sindef = MenuItem::with_id(app, "sleep_indef", "Until I wake Clawd", true, None::<&str>)?;
    let sleep_menu = Submenu::with_items(app, "Sleep Now", true, &[&s5, &s15, &s30, &s60, &sindef])?;

    let sep1 = PredefinedMenuItem::separator(app)?;
    let sep2 = PredefinedMenuItem::separator(app)?;
    let quit_item = MenuItem::with_id(app, "quit", "Quit Clawd (Tat han)", true, None::<&str>)?;

    let menu = Menu::with_items(
        app,
        &[
            &cmd_item,
            &music_item,
            &chess_item,
            &draw_item,
            &laser_item,
            &ball_item,
            &mute_item,
            &sep1,
            &wake_item,
            &sleep_menu,
            &click_through,
            &code_item,
            &feed_item,
            &reset_item,
            &settings_item,
            &sep2,
            &quit_item,
        ],
    )?;

    let mut builder = TrayIconBuilder::new()
        .menu(&menu)
        .tooltip("Clawd v1.4 — Desktop Pet & Code Buddy")
        .on_menu_event(|app, event| match event.id.as_ref() {
            "open_cmd" => {
                if let Some(w) = app.get_webview_window("overlay") { let _ = w.show(); }
                let _ = app.emit("tray:open_cmd", ());
            }
            "toggle_music_party" => { let _ = app.emit("tray:toggle_music_party", ()); }
            "open_chess" => {
                if let Some(w) = app.get_webview_window("overlay") { let _ = w.show(); }
                let _ = app.emit("tray:open_chess", ());
            }
            "toggle_draw" => {
                if let Some(w) = app.get_webview_window("overlay") { let _ = w.show(); }
                let _ = app.emit("tray:toggle_draw", ());
            }
            "toggle_laser" => { let _ = app.emit("tray:toggle_laser", ()); }
            "toggle_ball" => { let _ = app.emit("tray:toggle_ball", ()); }
            "toggle_mute" => { let _ = app.emit("tray:toggle_mute", ()); }
            "wake_up" => {
                if let Some(w) = app.get_webview_window("overlay") { let _ = w.show(); }
                let _ = app.emit("tray:wake_up", ());
            }
            "toggle_click_through" => { let _ = app.emit("tray:toggle_click_through", ()); }
            "toggle_code" => { let _ = app.emit("tray:toggle_code", ()); }
            "feed_clawd" => { let _ = app.emit("tray:feed", ()); }
            "sleep_5" => { let _ = app.emit("tray:sleep", Some(5u64)); }
            "sleep_15" => { let _ = app.emit("tray:sleep", Some(15u64)); }
            "sleep_30" => { let _ = app.emit("tray:sleep", Some(30u64)); }
            "sleep_60" => { let _ = app.emit("tray:sleep", Some(60u64)); }
            "sleep_indef" => { let _ = app.emit("tray:sleep", Option::<u64>::None); }
            "reset_pos" => { let _ = app.emit("tray:reset_pos", ()); }
            "open_settings" => {
                if let Some(w) = app.get_webview_window("overlay") { let _ = w.show(); }
                let _ = app.emit("tray:open_settings", ());
            }
            "quit" => force_clean_quit(app),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let app = tray.app_handle();
                if let Some(w) = app.get_webview_window("overlay") { let _ = w.show(); }
                let _ = app.emit("tray:wake_up", ());
            }
        });

    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    builder.build(app)?;
    Ok(())
}

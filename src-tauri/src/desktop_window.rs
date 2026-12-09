use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub struct SurfaceRect {
    pub x: f32,
    pub y: f32,
    pub width: f32,
    pub height: f32,
    pub is_desktop_floor: bool,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub struct CursorPoint {
    pub x: i32,
    pub y: i32,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub struct Hitbox {
    pub x: f32,
    pub y: f32,
    pub width: f32,
    pub height: f32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ActiveAppContext {
    pub is_coding: bool,
    pub activity: String, // "coding" | "music" | "video" | "other"
    pub app_name: String,
    pub window_title: String,
}

const CODING_EXECUTABLES: &[&str] = &[
    "code.exe",
    "code - insiders.exe",
    "cursor.exe",
    "windsurf.exe",
    "zed.exe",
    "webstorm64.exe",
    "idea64.exe",
    "pycharm64.exe",
    "clion64.exe",
    "rustrover64.exe",
    "goland64.exe",
    "rider64.exe",
    "phpstorm64.exe",
    "devenv.exe",
    "sublime_text.exe",
    "notepad++.exe",
    "neovide.exe",
    "opencode.exe",
    "windowsterminal.exe",
    "wt.exe",
    "powershell.exe",
    "pwsh.exe",
    "cmd.exe",
];

const CODING_TITLE_HINTS: &[&str] = &[
    "visual studio code",
    " - cursor",
    " - windsurf",
    "webstorm",
    "intellij",
    "pycharm",
    "rustrover",
    "android studio",
    "firebase studio",
    "github codespaces",
    "codesandbox",
    "stackblitz",
    "replit",
];

const MUSIC_EXECUTABLES: &[&str] = &[
    "spotify.exe",
    "applemusic.exe",
    "foobar2000.exe",
    "musicbee.exe",
    "tidal.exe",
];

const MUSIC_TITLE_HINTS: &[&str] = &[
    "youtube music",
    "spotify",
    "soundcloud",
    "zing mp3",
    "nhaccuatui",
];

const VIDEO_EXECUTABLES: &[&str] = &[
    "vlc.exe",
    "potplayermini64.exe",
    "mpv.exe",
    "mpc-hc64.exe",
];

const VIDEO_TITLE_HINTS: &[&str] = &[
    " - youtube",
    "netflix",
    "twitch",
    "bilibili",
];

pub fn classify_app_activity(exe_name: &str, window_title: &str) -> ActiveAppContext {
    let exe_lower = exe_name.to_lowercase();
    let title_lower = window_title.to_lowercase();

    if CODING_EXECUTABLES.iter().any(|&c| exe_lower == c)
        || CODING_TITLE_HINTS.iter().any(|&h| title_lower.contains(h))
    {
        return ActiveAppContext {
            is_coding: true,
            activity: "coding".to_string(),
            app_name: exe_name.to_string(),
            window_title: window_title.to_string(),
        };
    }

    if MUSIC_EXECUTABLES.iter().any(|&m| exe_lower == m)
        || MUSIC_TITLE_HINTS.iter().any(|&h| title_lower.contains(h))
    {
        return ActiveAppContext {
            is_coding: false,
            activity: "music".to_string(),
            app_name: exe_name.to_string(),
            window_title: window_title.to_string(),
        };
    }

    if VIDEO_EXECUTABLES.iter().any(|&v| exe_lower == v)
        || VIDEO_TITLE_HINTS.iter().any(|&h| title_lower.contains(h))
    {
        return ActiveAppContext {
            is_coding: false,
            activity: "video".to_string(),
            app_name: exe_name.to_string(),
            window_title: window_title.to_string(),
        };
    }

    ActiveAppContext {
        is_coding: false,
        activity: "other".to_string(),
        app_name: exe_name.to_string(),
        window_title: window_title.to_string(),
    }
}

#[cfg(target_os = "windows")]
pub mod win32 {
    use super::{classify_app_activity, ActiveAppContext, CursorPoint, SurfaceRect};
    use std::mem::size_of;
    use windows::core::PWSTR;
    use windows::Win32::Foundation::{CloseHandle, BOOL, HWND, LPARAM, POINT, RECT};
    use windows::Win32::Graphics::Dwm::{
        DwmGetWindowAttribute, DWMWA_CLOAKED, DWMWA_EXTENDED_FRAME_BOUNDS,
    };
    use windows::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_FORMAT,
        PROCESS_QUERY_LIMITED_INFORMATION,
    };
    use windows::Win32::UI::Shell::{SHQueryUserNotificationState, QUNS_RUNNING_D3D_FULL_SCREEN};
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetCursorPos, GetForegroundWindow, GetWindowLongW, GetWindowTextW,
        GetWindowThreadProcessId, IsIconic, IsWindowVisible, SetWindowLongW,
        SystemParametersInfoW, GWL_EXSTYLE, SPI_GETWORKAREA,
        SYSTEM_PARAMETERS_INFO_UPDATE_FLAGS, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW,
    };

    pub fn apply_overlay_no_activate(raw_hwnd_addr: usize, no_activate: bool) {
        let hwnd = HWND(raw_hwnd_addr as *mut core::ffi::c_void);
        unsafe {
            let current = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
            let mut next = current | WS_EX_TOOLWINDOW.0;
            if no_activate {
                next |= WS_EX_NOACTIVATE.0;
            } else {
                next &= !WS_EX_NOACTIVATE.0;
            }
            if next != current {
                let _ = SetWindowLongW(hwnd, GWL_EXSTYLE, next as i32);
            }
        }
    }

    pub fn get_cursor_position() -> Option<CursorPoint> {
        let mut pt = POINT::default();
        unsafe {
            if GetCursorPos(&mut pt).is_ok() {
                return Some(CursorPoint { x: pt.x, y: pt.y });
            }
        }
        None
    }

    pub fn get_active_app_context() -> ActiveAppContext {
        unsafe {
            let hwnd = GetForegroundWindow();
            if hwnd.0.is_null() {
                return ActiveAppContext {
                    is_coding: false,
                    activity: "other".into(),
                    app_name: String::new(),
                    window_title: String::new(),
                };
            }

            let mut pid: u32 = 0;
            GetWindowThreadProcessId(hwnd, Some(&mut pid));
            if pid == 0 || pid == std::process::id() {
                return ActiveAppContext {
                    is_coding: false,
                    activity: "self".into(),
                    app_name: "Clawd".into(),
                    window_title: String::new(),
                };
            }

            let mut title_buf = [0u16; 256];
            let title_len = GetWindowTextW(hwnd, &mut title_buf);
            let title = if title_len > 0 {
                String::from_utf16_lossy(&title_buf[..title_len as usize])
            } else {
                String::new()
            };

            let mut exe_name = String::new();
            if let Ok(proc_handle) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) {
                let mut path_buf = [0u16; 512];
                let mut path_len = path_buf.len() as u32;
                if QueryFullProcessImageNameW(
                    proc_handle,
                    PROCESS_NAME_FORMAT(0),
                    PWSTR(path_buf.as_mut_ptr()),
                    &mut path_len,
                )
                .is_ok()
                {
                    let full_path = String::from_utf16_lossy(&path_buf[..path_len as usize]);
                    if let Some(name) = full_path.rsplit(['\\', '/']).next() {
                        exe_name = name.to_string();
                    }
                }
                let _ = CloseHandle(proc_handle);
            }

            classify_app_activity(&exe_name, &title)
        }
    }

    pub fn is_fullscreen_game_running() -> bool {
        unsafe {
            if let Ok(state) = SHQueryUserNotificationState() {
                return state == QUNS_RUNNING_D3D_FULL_SCREEN;
            }
        }
        false
    }

    pub fn get_primary_work_area() -> SurfaceRect {
        let mut rect = RECT::default();
        unsafe {
            let _ = SystemParametersInfoW(
                SPI_GETWORKAREA,
                0,
                Some(&mut rect as *mut RECT as *mut core::ffi::c_void),
                SYSTEM_PARAMETERS_INFO_UPDATE_FLAGS(0),
            );
        }
        SurfaceRect {
            x: rect.left as f32,
            y: rect.top as f32,
            width: (rect.right - rect.left).max(640) as f32,
            height: (rect.bottom - rect.top).max(400) as f32,
            is_desktop_floor: true,
        }
    }

    struct EnumState {
        self_pid: u32,
        surfaces: Vec<SurfaceRect>,
    }

    unsafe extern "system" fn enum_window_proc(hwnd: HWND, lparam: LPARAM) -> BOOL {
        let state = &mut *(lparam.0 as *mut EnumState);
        let mut pid: u32 = 0;
        GetWindowThreadProcessId(hwnd, Some(&mut pid));
        if pid == state.self_pid {
            return BOOL(1);
        }
        if !IsWindowVisible(hwnd).as_bool() || IsIconic(hwnd).as_bool() {
            return BOOL(1);
        }

        let ex_style = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
        if (ex_style & WS_EX_TOOLWINDOW.0) != 0 {
            return BOOL(1);
        }

        let mut cloaked: u32 = 0;
        let _ = DwmGetWindowAttribute(
            hwnd,
            DWMWA_CLOAKED,
            &mut cloaked as *mut u32 as *mut core::ffi::c_void,
            size_of::<u32>() as u32,
        );
        if cloaked != 0 {
            return BOOL(1);
        }

        let mut rect = RECT::default();
        if DwmGetWindowAttribute(
            hwnd,
            DWMWA_EXTENDED_FRAME_BOUNDS,
            &mut rect as *mut RECT as *mut core::ffi::c_void,
            size_of::<RECT>() as u32,
        )
        .is_ok()
        {
            let width = rect.right - rect.left;
            let height = rect.bottom - rect.top;
            if width >= 200 && height >= 90 && rect.top > 12 {
                state.surfaces.push(SurfaceRect {
                    x: rect.left as f32,
                    y: rect.top as f32,
                    width: width as f32,
                    height: height as f32,
                    is_desktop_floor: false,
                });
            }
        }
        BOOL(1)
    }

    pub fn collect_window_surfaces() -> Vec<SurfaceRect> {
        let mut state = EnumState {
            self_pid: std::process::id(),
            surfaces: Vec::with_capacity(16),
        };
        unsafe {
            let _ = EnumWindows(
                Some(enum_window_proc),
                LPARAM(&mut state as *mut EnumState as isize),
            );
        }
        state.surfaces
    }
}

#[cfg(not(target_os = "windows"))]
pub mod win32 {
    use super::{ActiveAppContext, CursorPoint, SurfaceRect};
    pub fn apply_overlay_no_activate(_raw_hwnd_addr: usize, _no_activate: bool) {}
    pub fn get_cursor_position() -> Option<CursorPoint> { None }
    pub fn get_active_app_context() -> ActiveAppContext {
        ActiveAppContext { is_coding: false, activity: "other".into(), app_name: String::new(), window_title: String::new() }
    }
    pub fn is_fullscreen_game_running() -> bool { false }
    pub fn get_primary_work_area() -> SurfaceRect {
        SurfaceRect { x: 0.0, y: 0.0, width: 1920.0, height: 1040.0, is_desktop_floor: true }
    }
    pub fn collect_window_surfaces() -> Vec<SurfaceRect> { Vec::new() }
}

pub fn is_point_in_hitboxes(pt: CursorPoint, boxes: &[Hitbox], origin_x: i32, origin_y: i32) -> bool {
    let local_x = (pt.x - origin_x) as f32;
    let local_y = (pt.y - origin_y) as f32;
    boxes.iter().any(|b| {
        local_x >= b.x
            && local_x <= b.x + b.width
            && local_y >= b.y
            && local_y <= b.y + b.height
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_coding_music_video_apps() {
        assert_eq!(classify_app_activity("Code.exe", "main.ts - Visual Studio Code").activity, "coding");
        assert_eq!(classify_app_activity("Spotify.exe", "Ngọt - Cá Hồi").activity, "music");
        assert_eq!(classify_app_activity("chrome.exe", "Lo-fi - YouTube Music").activity, "music");
        assert_eq!(classify_app_activity("chrome.exe", "Rust Tutorial - YouTube").activity, "video");
        assert_eq!(classify_app_activity("Discord.exe", "General").activity, "other");
    }
}

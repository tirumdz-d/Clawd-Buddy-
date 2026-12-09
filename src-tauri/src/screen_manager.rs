use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub struct MonitorRect {
    pub x: i32,
    pub y: i32,
    pub width: i32,
    pub height: i32,
    pub work_x: i32,
    pub work_y: i32,
    pub work_width: i32,
    pub work_height: i32,
    pub is_primary: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScreenLayout {
    pub virtual_x: i32,
    pub virtual_y: i32,
    pub virtual_width: i32,
    pub virtual_height: i32,
    pub monitors: Vec<MonitorRect>,
}

#[cfg(target_os = "windows")]
pub fn get_screen_layout() -> ScreenLayout {
    use std::mem::size_of;
    use windows::Win32::Foundation::{BOOL, LPARAM, RECT};
    use windows::Win32::Graphics::Gdi::{
        EnumDisplayMonitors, GetMonitorInfoW, HDC, HMONITOR, MONITORINFO,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        GetSystemMetrics, SM_CXVIRTUALSCREEN, SM_CYVIRTUALSCREEN, SM_XVIRTUALSCREEN,
        SM_YVIRTUALSCREEN,
    };

    unsafe extern "system" fn monitor_enum_proc(
        hmonitor: HMONITOR,
        _hdc: HDC,
        _rect: *mut RECT,
        lparam: LPARAM,
    ) -> BOOL {
        let list = &mut *(lparam.0 as *mut Vec<MonitorRect>);
        let mut info = MONITORINFO {
            cbSize: size_of::<MONITORINFO>() as u32,
            ..Default::default()
        };
        if GetMonitorInfoW(hmonitor, &mut info).as_bool() {
            let r = info.rcMonitor;
            let w = info.rcWork;
            list.push(MonitorRect {
                x: r.left,
                y: r.top,
                width: r.right - r.left,
                height: r.bottom - r.top,
                work_x: w.left,
                work_y: w.top,
                work_width: w.right - w.left,
                work_height: w.bottom - w.top,
                is_primary: (info.dwFlags & 1) != 0,
            });
        }
        BOOL(1)
    }

    let mut monitors: Vec<MonitorRect> = Vec::new();
    unsafe {
        let _ = EnumDisplayMonitors(
            HDC::default(),
            None,
            Some(monitor_enum_proc),
            LPARAM(&mut monitors as *mut Vec<MonitorRect> as isize),
        );
        let vx = GetSystemMetrics(SM_XVIRTUALSCREEN);
        let vy = GetSystemMetrics(SM_YVIRTUALSCREEN);
        let vw = GetSystemMetrics(SM_CXVIRTUALSCREEN).max(640);
        let vh = GetSystemMetrics(SM_CYVIRTUALSCREEN).max(400);

        ScreenLayout {
            virtual_x: vx,
            virtual_y: vy,
            virtual_width: vw,
            virtual_height: vh,
            monitors,
        }
    }
}

#[cfg(not(target_os = "windows"))]
pub fn get_screen_layout() -> ScreenLayout {
    ScreenLayout {
        virtual_x: 0,
        virtual_y: 0,
        virtual_width: 1920,
        virtual_height: 1080,
        monitors: vec![MonitorRect {
            x: 0, y: 0, width: 1920, height: 1080,
            work_x: 0, work_y: 0, work_width: 1920, work_height: 1040,
            is_primary: true,
        }],
    }
}

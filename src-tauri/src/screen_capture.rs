use base64::Engine;
use image::codecs::jpeg::JpegEncoder;
use image::ExtendedColorType;

/// Captures the primary Windows desktop ONLY when explicitly triggered by the user
/// (e.g. clicking "Xem man hinh" or running `/see` in Mini CMD).
/// Returns a `data:image/jpeg;base64,...` string scaled to max width 1280px.
#[cfg(target_os = "windows")]
pub fn capture_primary_screen_data_url() -> Result<String, String> {
    use std::mem::size_of;
    use windows::Win32::Foundation::HWND;
    use windows::Win32::Graphics::Gdi::{
        BitBlt, CreateCompatibleBitmap, CreateCompatibleDC, DeleteDC, DeleteObject, GetDC,
        GetDIBits, ReleaseDC, SelectObject, BITMAPINFO, BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS,
        HGDIOBJ, SRCCOPY,
    };
    use windows::Win32::UI::WindowsAndMessaging::{GetSystemMetrics, SM_CXSCREEN, SM_CYSCREEN};

    unsafe {
        let width = GetSystemMetrics(SM_CXSCREEN);
        let height = GetSystemMetrics(SM_CYSCREEN);
        if width <= 0 || height <= 0 {
            return Err("Khong doc duoc kich thuoc man hinh Windows.".into());
        }

        let hdc_screen = GetDC(HWND::default());
        if hdc_screen.is_invalid() {
            return Err("Khong mo duoc DC man hinh.".into());
        }

        let hdc_mem = CreateCompatibleDC(hdc_screen);
        if hdc_mem.is_invalid() {
            let _ = ReleaseDC(HWND::default(), hdc_screen);
            return Err("Khong tao duoc CompatibleDC.".into());
        }

        let hbitmap = CreateCompatibleBitmap(hdc_screen, width, height);
        if hbitmap.is_invalid() {
            let _ = DeleteDC(hdc_mem);
            let _ = ReleaseDC(HWND::default(), hdc_screen);
            return Err("Khong tao duoc Bitmap man hinh.".into());
        }

        let old_obj = SelectObject(hdc_mem, HGDIOBJ(hbitmap.0));
        let blt_res = BitBlt(hdc_mem, 0, 0, width, height, hdc_screen, 0, 0, SRCCOPY);

        let mut bmi = BITMAPINFO {
            bmiHeader: BITMAPINFOHEADER {
                biSize: size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: width,
                biHeight: -height, // top-down DIB
                biPlanes: 1,
                biBitCount: 32,
                biCompression: BI_RGB.0,
                ..Default::default()
            },
            ..Default::default()
        };

        let mut bgra = vec![0u8; (width as usize) * (height as usize) * 4];
        let lines = if blt_res.is_ok() {
            GetDIBits(
                hdc_mem,
                hbitmap,
                0,
                height as u32,
                Some(bgra.as_mut_ptr() as *mut core::ffi::c_void),
                &mut bmi,
                DIB_RGB_COLORS,
            )
        } else {
            0
        };

        // Always free GDI handles cleanly
        let _ = SelectObject(hdc_mem, old_obj);
        let _ = DeleteObject(HGDIOBJ(hbitmap.0));
        let _ = DeleteDC(hdc_mem);
        let _ = ReleaseDC(HWND::default(), hdc_screen);

        if lines == 0 {
            return Err("BitBlt/GetDIBits that bai khi chup man hinh.".into());
        }

        // Downscale neatly to max width 1280px (keeps Vision API fast and low token cost)
        let src_w = width as usize;
        let src_h = height as usize;
        let max_w = 1280usize;
        let (out_w, out_h) = if src_w > max_w {
            let h = (src_h * max_w) / src_w;
            (max_w, h.max(1))
        } else {
            (src_w, src_h)
        };

        let mut rgb = Vec::with_capacity(out_w * out_h * 3);
        for y in 0..out_h {
            let sy = (y * src_h) / out_h;
            for x in 0..out_w {
                let sx = (x * src_w) / out_w;
                let idx = (sy * src_w + sx) * 4;
                rgb.push(bgra[idx + 2]); // R
                rgb.push(bgra[idx + 1]); // G
                rgb.push(bgra[idx]);     // B
            }
        }

        let mut jpeg_bytes = Vec::new();
        let mut encoder = JpegEncoder::new_with_quality(&mut jpeg_bytes, 76);
        encoder
            .encode(&rgb, out_w as u32, out_h as u32, ExtendedColorType::Rgb8)
            .map_err(|e| format!("Loi nen JPEG: {e}"))?;

        let b64 = base64::engine::general_purpose::STANDARD.encode(&jpeg_bytes);
        Ok(format!("data:image/jpeg;base64,{b64}"))
    }
}

#[cfg(not(target_os = "windows"))]
pub fn capture_primary_screen_data_url() -> Result<String, String> {
    Err("Chup man hinh chi ho tro tren Windows.".into())
}

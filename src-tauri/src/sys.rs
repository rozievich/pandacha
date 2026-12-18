//! Small OS helpers: how long the user has been idle, and a screenshot for "look at my screen".
//! Only the *time* since the last input is read, never which keys were pressed.

use base64::Engine;
use std::io::Cursor;

#[cfg(target_os = "macos")]
pub fn idle_seconds() -> f64 {
    #[link(name = "CoreGraphics", kind = "framework")]
    extern "C" {
        fn CGEventSourceSecondsSinceLastEventType(state: i32, event_type: u32) -> f64;
    }
    // kCGEventSourceStateCombinedSessionState = 0, kCGAnyInputEventType = ~0
    unsafe { CGEventSourceSecondsSinceLastEventType(0, u32::MAX) }
}

#[cfg(windows)]
pub fn idle_seconds() -> f64 {
    use windows_sys::Win32::System::SystemInformation::GetTickCount;
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO};
    unsafe {
        let mut info = LASTINPUTINFO { cbSize: std::mem::size_of::<LASTINPUTINFO>() as u32, dwTime: 0 };
        if GetLastInputInfo(&mut info) == 0 {
            return 0.0;
        }
        GetTickCount().wrapping_sub(info.dwTime) as f64 / 1000.0
    }
}

#[cfg(not(any(target_os = "macos", windows)))]
pub fn idle_seconds() -> f64 {
    0.0
}

/// Screenshot of the monitor at (x, y) (physical pixels), scaled down and JPEG-encoded, as base64.
pub fn screenshot_b64(x: i32, y: i32) -> Result<String, String> {
    let monitors = xcap::Monitor::all().map_err(|e| e.to_string())?;
    let monitor = monitors
        .iter()
        .find(|m| {
            let (mx, my) = (m.x().unwrap_or(0), m.y().unwrap_or(0));
            let (mw, mh) = (m.width().unwrap_or(0) as i32, m.height().unwrap_or(0) as i32);
            x >= mx && x < mx + mw && y >= my && y < my + mh
        })
        .or_else(|| monitors.first())
        .ok_or("no monitor")?;
    let img = monitor.capture_image().map_err(|e| e.to_string())?;
    let img = image::DynamicImage::ImageRgba8(img);
    // The API downsizes large images anyway; 1568 px on the long side keeps text readable.
    let (w, h) = (img.width(), img.height());
    let k = (1568.0 / w.max(h) as f32).min(1.0);
    let img = if k < 1.0 {
        img.resize((w as f32 * k) as u32, (h as f32 * k) as u32, image::imageops::FilterType::Triangle)
    } else {
        img
    };
    let rgb = img.to_rgb8();
    let mut buf = Cursor::new(Vec::new());
    image::codecs::jpeg::JpegEncoder::new_with_quality(&mut buf, 82)
        .encode_image(&rgb)
        .map_err(|e| e.to_string())?;
    Ok(base64::engine::general_purpose::STANDARD.encode(buf.into_inner()))
}

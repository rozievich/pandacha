//! The island at the top of the screen (NotchIsland's notch, as a floating pill on Windows):
//! battery, what is playing (with controls) and how loud it is playing.
//!
//! - Windows: the system media session (GlobalSystemMediaTransportControls), which sees Spotify,
//!   Yandex Music / YouTube in the browser, the Media Player… and WASAPI loopback for loudness.
//! - macOS (for development): Spotify and Music through AppleScript; no loudness.

use serde::Serialize;

#[derive(Serialize, Clone, Default)]
pub struct Battery {
    pub percent: f32,
    pub charging: bool,
}

pub fn battery() -> Option<Battery> {
    let manager = starship_battery::Manager::new().ok()?;
    let b = manager.batteries().ok()?.flatten().next()?;
    use starship_battery::State;
    Some(Battery {
        percent: (b.state_of_charge().value * 100.0).round(),
        charging: matches!(b.state(), State::Charging | State::Full),
    })
}

#[derive(Serialize, Clone, Default)]
pub struct NowPlaying {
    pub app: String,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub playing: bool,
    /// seconds
    pub position: f64,
    /// seconds, 0 when unknown
    pub duration: f64,
    /// data: URL of the cover art, when there is one
    pub cover: Option<String>,
}

// ------------------------------------------------------------------ Windows
#[cfg(windows)]
mod imp {
    use super::NowPlaying;
    use base64::Engine;
    use std::sync::Mutex;
    use windows::Media::Control::{
        GlobalSystemMediaTransportControlsSession as Session,
        GlobalSystemMediaTransportControlsSessionManager as Manager,
        GlobalSystemMediaTransportControlsSessionPlaybackStatus as Status,
    };
    use windows::Storage::Streams::DataReader;

    // the cover is read only when the song changes
    static COVER: Mutex<(String, Option<String>)> = Mutex::new((String::new(), None));

    fn init() {
        unsafe {
            let _ = windows::Win32::System::WinRT::RoInitialize(windows::Win32::System::WinRT::RO_INIT_MULTITHREADED);
        }
    }

    /// The app the island showed last, so a paused player (YouTube in a browser…) stays in control.
    static LAST_APP: std::sync::Mutex<String> = std::sync::Mutex::new(String::new());

    fn app_id(s: &Session) -> String {
        s.SourceAppUserModelId().map(|h| h.to_string()).unwrap_or_default()
    }

    /// Which player to show and control. Windows' "current" session is often not the browser
    /// (e.g. Spotify paused in the background while YouTube plays), so: the one playing now,
    /// else the one shown before, else Windows' current one, else any.
    fn session() -> windows::core::Result<Session> {
        init();
        let m = Manager::RequestAsync()?.get()?;
        let last = LAST_APP.lock().map(|l| l.clone()).unwrap_or_default();
        let mut previous = None;
        let mut any = None;
        if let Ok(list) = m.GetSessions() {
            for i in 0..list.Size().unwrap_or(0) {
                let Ok(s) = list.GetAt(i) else { continue };
                let playing = s
                    .GetPlaybackInfo()
                    .and_then(|p| p.PlaybackStatus())
                    .map(|st| st == Status::Playing)
                    .unwrap_or(false);
                if playing {
                    if let Ok(mut l) = LAST_APP.lock() { *l = app_id(&s); }
                    return Ok(s);
                }
                if previous.is_none() && !last.is_empty() && app_id(&s) == last {
                    previous = Some(s.clone());
                }
                if any.is_none() { any = Some(s); }
            }
        }
        let s = match previous {
            Some(s) => s,
            None => match m.GetCurrentSession() {
                Ok(s) => s,
                Err(e) => any.ok_or(e)?,
            },
        };
        if let Ok(mut l) = LAST_APP.lock() { *l = app_id(&s); }
        Ok(s)
    }

    fn ticks_now() -> i64 {
        // 100 ns ticks since 1601-01-01, like WinRT DateTime
        let unix = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_nanos() as i64 / 100)
            .unwrap_or(0);
        unix + 116_444_736_000_000_000
    }

    fn cover(s: &Session, key: &str) -> Option<String> {
        if let Ok(c) = COVER.lock() {
            if c.0 == key {
                return c.1.clone();
            }
        }
        let read = || -> windows::core::Result<Option<String>> {
            let props = s.TryGetMediaPropertiesAsync()?.get()?;
            let Ok(thumb) = props.Thumbnail() else { return Ok(None) };
            let stream = thumb.OpenReadAsync()?.get()?;
            let size = stream.Size()? as u32;
            if size == 0 || size > 4_000_000 {
                return Ok(None);
            }
            let kind = stream.ContentType().map(|h| h.to_string()).unwrap_or_default();
            let reader = DataReader::CreateDataReader(&stream)?;
            reader.LoadAsync(size)?.get()?;
            let mut buf = vec![0u8; size as usize];
            reader.ReadBytes(&mut buf)?;
            let kind = if kind.starts_with("image/") { kind } else { "image/png".into() };
            Ok(Some(format!("data:{kind};base64,{}", base64::engine::general_purpose::STANDARD.encode(buf))))
        };
        let url = read().ok().flatten();
        if let Ok(mut c) = COVER.lock() {
            *c = (key.to_string(), url.clone());
        }
        url
    }

    pub fn now_playing() -> Option<NowPlaying> {
        let s = session().ok()?;
        let props = s.TryGetMediaPropertiesAsync().ok()?.get().ok()?;
        let title = props.Title().ok()?.to_string();
        if title.is_empty() {
            return None;
        }
        let artist = props.Artist().map(|h| h.to_string()).unwrap_or_default();
        let album = props.AlbumTitle().map(|h| h.to_string()).unwrap_or_default();
        let playing = s
            .GetPlaybackInfo()
            .and_then(|i| i.PlaybackStatus())
            .map(|st| st == Status::Playing)
            .unwrap_or(false);
        let (mut position, mut duration) = (0.0, 0.0);
        if let Ok(t) = s.GetTimelineProperties() {
            let pos = t.Position().map(|d| d.Duration).unwrap_or(0);
            let end = t.EndTime().map(|d| d.Duration).unwrap_or(0);
            let updated = t.LastUpdatedTime().map(|d| d.UniversalTime).unwrap_or(0);
            let mut p = pos as f64 / 1e7;
            if playing && updated > 0 {
                p += ((ticks_now() - updated).max(0)) as f64 / 1e7;
            }
            duration = end as f64 / 1e7;
            position = if duration > 0.0 { p.min(duration) } else { p };
        }
        let app = s.SourceAppUserModelId().map(|h| h.to_string()).unwrap_or_default();
        let app = app.rsplit(['\\', '!']).next().unwrap_or(&app).trim_end_matches(".exe").to_string();
        let key = format!("{title}\u{1}{artist}");
        let cover = cover(&s, &key);
        Some(NowPlaying { app, title, artist, album, playing, position, duration, cover })
    }

    pub fn control(action: &str) -> Result<(), String> {
        let s = session().map_err(|e| e.to_string())?;
        let op = match action {
            "toggle" => s.TryTogglePlayPauseAsync(),
            "next" => s.TrySkipNextAsync(),
            "prev" => s.TrySkipPreviousAsync(),
            _ => return Err("unknown action".into()),
        };
        op.and_then(|o| o.get()).map(|_| ()).map_err(|e| e.to_string())
    }

    // ---- loudness of what the PC is playing (WASAPI loopback through cpal)
    use std::sync::atomic::{AtomicU32, Ordering};
    static LEVEL: AtomicU32 = AtomicU32::new(0);
    static STARTED: std::sync::Once = std::sync::Once::new();

    pub fn audio_level() -> Option<f32> {
        STARTED.call_once(|| {
            std::thread::spawn(|| {
                use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
                let host = cpal::default_host();
                let Some(dev) = host.default_output_device() else { return };
                let Ok(cfg) = dev.default_output_config() else { return };
                let err = |_| {};
                // On WASAPI an input stream on an output device captures what it plays (loopback).
                let stream = match cfg.sample_format() {
                    cpal::SampleFormat::F32 => dev.build_input_stream(
                        &cfg.into(),
                        |data: &[f32], _: &_| {
                            let rms = (data.iter().map(|v| v * v).sum::<f32>() / data.len().max(1) as f32).sqrt();
                            LEVEL.store(rms.to_bits(), Ordering::Relaxed);
                        },
                        err,
                        None,
                    ),
                    cpal::SampleFormat::I16 => dev.build_input_stream(
                        &cfg.into(),
                        |data: &[i16], _: &_| {
                            let rms = (data.iter().map(|v| (*v as f32 / 32768.0).powi(2)).sum::<f32>()
                                / data.len().max(1) as f32)
                                .sqrt();
                            LEVEL.store(rms.to_bits(), Ordering::Relaxed);
                        },
                        err,
                        None,
                    ),
                    _ => return,
                };
                let Ok(stream) = stream else { return };
                if stream.play().is_err() {
                    return;
                }
                loop {
                    std::thread::sleep(std::time::Duration::from_secs(3600));
                }
            });
        });
        Some(f32::from_bits(LEVEL.load(Ordering::Relaxed)))
    }
}

// ------------------------------------------------------------------ macOS (development)
#[cfg(target_os = "macos")]
mod imp {
    use super::NowPlaying;
    use std::process::Command;

    const SCRIPT: &str = r#"
set out to ""
if application "Spotify" is running then
  tell application "Spotify"
    if player state is not stopped then
      set out to "Spotify" & tab & (player state as string) & tab & (name of current track) & tab & (artist of current track) & tab & (album of current track) & tab & (player position as string) & tab & ((duration of current track) / 1000 as string)
    end if
  end tell
end if
if out is "" and application "Music" is running then
  tell application "Music"
    if player state is not stopped then
      set out to "Music" & tab & (player state as string) & tab & (name of current track) & tab & (artist of current track) & tab & (album of current track) & tab & (player position as string) & tab & (duration of current track as string)
    end if
  end tell
end if
return out
"#;

    fn num(s: &str) -> f64 {
        s.trim().replace(',', ".").parse().unwrap_or(0.0)
    }

    pub fn now_playing() -> Option<NowPlaying> {
        let out = Command::new("osascript").args(["-e", SCRIPT]).output().ok()?;
        let text = String::from_utf8_lossy(&out.stdout);
        let f: Vec<&str> = text.trim_end_matches('\n').split('\t').collect();
        if f.len() < 7 {
            return None;
        }
        Some(NowPlaying {
            app: f[0].into(),
            playing: f[1] == "playing",
            title: f[2].into(),
            artist: f[3].into(),
            album: f[4].into(),
            position: num(f[5]),
            duration: num(f[6]),
            cover: None,
        })
    }

    pub fn control(action: &str) -> Result<(), String> {
        let cmd = match action {
            "toggle" => "playpause",
            "next" => "next track",
            "prev" => "previous track",
            _ => return Err("unknown action".into()),
        };
        let app = now_playing().map(|n| n.app).ok_or("nothing is playing")?;
        Command::new("osascript")
            .args(["-e", &format!("tell application \"{app}\" to {cmd}")])
            .output()
            .map(|_| ())
            .map_err(|e| e.to_string())
    }

    pub fn audio_level() -> Option<f32> {
        None
    }
}

#[cfg(not(any(windows, target_os = "macos")))]
mod imp {
    use super::NowPlaying;
    pub fn now_playing() -> Option<NowPlaying> {
        None
    }
    pub fn control(_: &str) -> Result<(), String> {
        Err("not supported".into())
    }
    pub fn audio_level() -> Option<f32> {
        None
    }
}

pub use imp::{audio_level, control, now_playing};

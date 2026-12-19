use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{AppHandle, Manager};

/// Everything the user can change in the Settings window.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct Settings {
    /// "blob" (Bulutcha) or "spark" (Uchqun).
    pub character: String,
    /// Size multiplier of the character (0.6 … 1.6).
    pub size: f64,
    /// The user's own Claude API key. Empty: use ANTHROPIC_API_KEY or an `ant auth login` sign-in.
    pub api_key: String,
    /// Google Gemini key (aistudio.google.com), used when the model is a Gemini one.
    #[serde(default)]
    pub gemini_key: String,
    pub model: String,
    /// Language of the answers: "uz", "ru" or "en".
    pub language: String,
    /// Allow "look at my screen" questions.
    pub screen_enabled: bool,
    /// The pet walks around by itself.
    pub wander: bool,
    /// The pet says things by itself (when sad, bored, sleepy…).
    pub chatter: bool,
    pub autostart: bool,
    /// Now and then the pet looks at what you're doing and jokes about it (uses the AI).
    pub companion: bool,
    /// For those remarks it may also look at a picture of the front window (not only its title).
    pub watch_screen: bool,
    /// The pet writes an evening summary of the day.
    pub summary: bool,
    /// Read the pet's answers aloud.
    pub speak: bool,
    /// City for prayer times and weather (an islomapi.uz region name works best in Uzbekistan).
    pub city: String,
    /// Show prayer times on the island.
    pub prayer: bool,
    /// Remind 10 minutes before each prayer.
    pub prayer_remind: bool,
    /// Show the weather on the island.
    pub weather: bool,
    /// Private iCal address of the user's calendar (stays on this computer).
    pub calendar_url: String,
    /// Length of a focus session, minutes.
    pub focus_minutes: u32,
    /// The island at the top of the screen (clock, battery, music).
    pub island: bool,
    /// Song lyrics under the playing track.
    pub lyrics: bool,
    /// Seconds on the island's clock.
    pub seconds: bool,
    /// It dresses for the weather (umbrella, scarf, sunglasses) and for holidays.
    pub outfits: bool,
    /// It gets hungry and asks to be fed.
    pub care: bool,
    /// Reminders to rest your eyes, drink water and stand up.
    pub health: bool,
    /// It jumps onto other windows and walks along their top edge.
    pub perch: bool,
    /// It runs after the mouse cursor.
    pub chase: bool,
    /// It dances when music is playing.
    pub music_dance: bool,
    /// Last position of the pet window (physical pixels), restored on start.
    pub pos: Option<(i32, i32)>,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            character: "blob".into(),
            size: 1.0,
            api_key: String::new(),
            gemini_key: String::new(),
            model: "gemini-flash-latest".into(),
            language: "uz".into(),
            screen_enabled: true,
            wander: true,
            chatter: true,
            autostart: false,
            companion: true,
            watch_screen: false,
            summary: true,
            speak: false,
            city: "Toshkent".into(),
            prayer: true,
            prayer_remind: true,
            weather: true,
            calendar_url: String::new(),
            focus_minutes: 25,
            island: true,
            lyrics: true,
            seconds: false,
            outfits: true,
            care: true,
            health: true,
            perch: true,
            music_dance: true,
            chase: true,
            pos: None,
        }
    }
}

pub struct Store {
    pub settings: Mutex<Settings>,
    path: PathBuf,
}

impl Store {
    pub fn load(app: &AppHandle) -> Self {
        let dir = app
            .path()
            .app_config_dir()
            .unwrap_or_else(|_| std::env::temp_dir().join("pandacha"));
        let _ = std::fs::create_dir_all(&dir);
        let path = dir.join("settings.json");
        let settings = std::fs::read_to_string(&path)
            .ok()
            .and_then(|s| serde_json::from_str(&s).ok())
            .unwrap_or_default();
        Self { settings: Mutex::new(settings), path }
    }

    pub fn get(&self) -> Settings {
        self.settings.lock().unwrap().clone()
    }

    pub fn set(&self, s: Settings) {
        if let Ok(text) = serde_json::to_string_pretty(&s) {
            let _ = std::fs::write(&self.path, text);
        }
        *self.settings.lock().unwrap() = s;
    }
}

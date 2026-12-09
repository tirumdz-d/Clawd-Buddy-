use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct AppSettings {
    pub size_preset: String,
    pub custom_scale: u32,
    pub animation_speed: f32,
    pub opacity: f32,
    pub always_on_top: bool,
    pub autonomous_movement: bool,
    pub random_events: bool,
    pub climbing: bool,
    pub cursor_following: bool,
    pub react_to_coding_apps: bool,
    pub react_to_media_apps: bool,
    pub react_to_system_audio: bool,
    pub workspace_cwd: String,
    pub show_speech_bubbles: bool,
    pub click_through_lock: bool,
    pub idle_frequency: f32,
    pub personality: String,
    pub equipped_hat: String,
    pub coins: u32,
    pub enable_hammer: bool,
    pub enable_whip: bool,
    pub enable_squish: bool,
    pub enable_throw: bool,
    pub enable_petting: bool,
    pub interaction_sensitivity: f32,
    pub master_volume: f32,
    pub sound_effects: bool,
    pub ambient_sounds: bool,
    pub typing_sound: bool,
    pub muted: bool,
    pub default_sleep_minutes: u64,
    pub auto_sleep_enabled: bool,
    pub fps_limit: u32,
    pub low_power_mode: bool,
    pub pause_when_fullscreen: bool,
    pub start_with_windows: bool,
    pub minimize_to_tray: bool,
    // 3rd-party AI API
    pub ai_base_url: String,
    pub ai_api_key: String,
    pub ai_model: String,
    // Chess Study & Stockfish UCI
    pub stockfish_path: String,
    pub chess_depth: u32,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            size_preset: "medium".into(),
            custom_scale: 4,
            animation_speed: 1.0,
            opacity: 1.0,
            always_on_top: true,
            autonomous_movement: true,
            random_events: true,
            climbing: true,
            cursor_following: true,
            react_to_coding_apps: true,
            react_to_media_apps: true,
            react_to_system_audio: true,
            workspace_cwd: String::new(),
            show_speech_bubbles: true,
            click_through_lock: false,
            idle_frequency: 1.0,
            personality: "Playful".into(),
            equipped_hat: "none".into(),
            coins: 25,
            enable_hammer: true,
            enable_whip: true,
            enable_squish: true,
            enable_throw: true,
            enable_petting: true,
            interaction_sensitivity: 1.0,
            master_volume: 0.45,
            sound_effects: true,
            ambient_sounds: true,
            typing_sound: false,
            muted: false,
            default_sleep_minutes: 15,
            auto_sleep_enabled: false,
            fps_limit: 60,
            low_power_mode: false,
            pause_when_fullscreen: true,
            start_with_windows: false,
            minimize_to_tray: true,
            ai_base_url: "https://api.openai.com/v1".into(),
            ai_api_key: String::new(),
            ai_model: "gpt-4o-mini".into(),
            stockfish_path: String::new(),
            chess_depth: 14,
        }
    }
}

pub struct SettingsManager {
    path: PathBuf,
    pub settings: AppSettings,
}

impl SettingsManager {
    pub fn load(path: PathBuf) -> Self {
        let settings = fs::read_to_string(&path)
            .ok()
            .and_then(|s| serde_json::from_str::<AppSettings>(&s).ok())
            .unwrap_or_default();
        Self { path, settings }
    }

    pub fn update(&mut self, next: AppSettings) -> AppSettings {
        self.settings = next;
        self.save();
        self.settings.clone()
    }

    pub fn reset(&mut self) -> AppSettings {
        self.settings = AppSettings::default();
        self.save();
        self.settings.clone()
    }

    fn save(&self) {
        if let Some(parent) = self.path.parent() {
            let _ = fs::create_dir_all(parent);
        }
        if let Ok(json) = serde_json::to_string_pretty(&self.settings) {
            let _ = fs::write(&self.path, json);
        }
    }
}

use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct SleepState {
    pub is_sleeping: bool,
    pub wake_at_epoch_ms: Option<i64>,
}

pub struct SleepManager {
    path: PathBuf,
    pub state: SleepState,
}

impl SleepManager {
    pub fn load(path: PathBuf) -> Self {
        let state = fs::read_to_string(&path)
            .ok()
            .and_then(|s| serde_json::from_str::<SleepState>(&s).ok())
            .unwrap_or_default();
        Self { path, state }
    }

    fn save(&self) {
        if let Some(parent) = self.path.parent() { let _ = fs::create_dir_all(parent); }
        if let Ok(json) = serde_json::to_string_pretty(&self.state) { let _ = fs::write(&self.path, json); }
    }

    pub fn sleep_for_minutes(&mut self, minutes: Option<u64>) -> SleepState {
        self.state.is_sleeping = true;
        self.state.wake_at_epoch_ms = minutes.map(|m| Utc::now().timestamp_millis() + (m as i64) * 60_000);
        self.save();
        self.state.clone()
    }

    pub fn wake_up(&mut self) -> SleepState {
        self.state.is_sleeping = false;
        self.state.wake_at_epoch_ms = None;
        self.save();
        self.state.clone()
    }

    pub fn should_wake_now(&self) -> bool {
        if !self.state.is_sleeping { return false; }
        match self.state.wake_at_epoch_ms {
            Some(target) => Utc::now().timestamp_millis() >= target,
            None => false,
        }
    }
}

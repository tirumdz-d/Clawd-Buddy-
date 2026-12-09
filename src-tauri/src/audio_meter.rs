use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemAudioLevel {
    pub peak: f32,
    pub smoothed: f32,
    pub is_playing: bool,
    pub beat_hit: bool,
    pub energy: String, // "silent" | "chill" | "groove" | "hype"
}

impl Default for SystemAudioLevel {
    fn default() -> Self {
        Self {
            peak: 0.0,
            smoothed: 0.0,
            is_playing: false,
            beat_hit: false,
            energy: "silent".into(),
        }
    }
}

pub fn classify_audio_sample(peak: f32, prev_smooth: f32) -> SystemAudioLevel {
    let clamped = peak.clamp(0.0, 1.0);
    let smoothed = prev_smooth * 0.72 + clamped * 0.28;
    let is_playing = smoothed > 0.014 || clamped > 0.028;
    let beat_hit = is_playing && clamped > (smoothed * 1.38).max(0.11);

    let energy = if !is_playing {
        "silent"
    } else if smoothed < 0.14 {
        "chill"
    } else if smoothed < 0.36 {
        "groove"
    } else {
        "hype"
    };

    SystemAudioLevel {
        peak: clamped,
        smoothed,
        is_playing,
        beat_hit,
        energy: energy.to_string(),
    }
}

#[cfg(target_os = "windows")]
fn spawn_windows_audio_thread(
    shared: Arc<Mutex<SystemAudioLevel>>,
    exiting: Arc<AtomicBool>,
) {
    use windows::Win32::Media::Audio::Endpoints::IAudioMeterInformation;
    use windows::Win32::Media::Audio::{
        eConsole, eMultimedia, eRender, IMMDeviceEnumerator, MMDeviceEnumerator,
    };
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoUninitialize, CLSCTX_ALL, COINIT_MULTITHREADED,
    };

    thread::spawn(move || unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);

        let acquire_meter = || -> Option<IAudioMeterInformation> {
            let enumerator: IMMDeviceEnumerator =
                CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).ok()?;
            let device = enumerator
                .GetDefaultAudioEndpoint(eRender, eMultimedia)
                .or_else(|_| enumerator.GetDefaultAudioEndpoint(eRender, eConsole))
                .ok()?;
            device.Activate::<IAudioMeterInformation>(CLSCTX_ALL, None).ok()
        };

        let mut meter: Option<IAudioMeterInformation> = acquire_meter();
        let mut last_refresh = Instant::now();
        let mut prev_smooth = 0.0f32;

        while !exiting.load(Ordering::Relaxed) {
            if meter.is_none() || last_refresh.elapsed() > Duration::from_secs(5) {
                meter = acquire_meter();
                last_refresh = Instant::now();
            }

            let raw_peak = if let Some(ref m) = meter {
                match m.GetPeakValue() {
                    Ok(v) => v,
                    Err(_) => {
                        meter = None;
                        0.0
                    }
                }
            } else {
                0.0
            };

            let sample = classify_audio_sample(raw_peak, prev_smooth);
            prev_smooth = sample.smoothed;

            if let Ok(mut guard) = shared.lock() {
                *guard = sample;
            }

            thread::sleep(Duration::from_millis(65));
        }

        CoUninitialize();
    });
}

#[cfg(not(target_os = "windows"))]
fn spawn_windows_audio_thread(
    _shared: Arc<Mutex<SystemAudioLevel>>,
    _exiting: Arc<AtomicBool>,
) {}

pub fn start_system_audio_watcher(exiting: Arc<AtomicBool>) -> Arc<Mutex<SystemAudioLevel>> {
    let shared = Arc::new(Mutex::new(SystemAudioLevel::default()));
    spawn_windows_audio_thread(shared.clone(), exiting);
    shared
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_music_energy_and_beats() {
        let silent = classify_audio_sample(0.001, 0.0);
        assert!(!silent.is_playing);
        assert_eq!(silent.energy, "silent");

        let chill = classify_audio_sample(0.08, 0.07);
        assert!(chill.is_playing);
        assert_eq!(chill.energy, "chill");

        let beat = classify_audio_sample(0.55, 0.22);
        assert!(beat.is_playing);
        assert!(beat.beat_hit);
    }
}

//! Settings: a small JSON file in the OS config directory. It holds preferences
//! only (coat, size, toggles, window position). No input data is ever stored.

use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    pub version: u32,
    pub coat: String,
    /// User-mixed coats, validated by the UI (`sanitizeCoat`) before use.
    pub custom_coats: Vec<Value>,
    pub gear: String,
    pub custom_gear: Option<Value>,
    /// "3d", "soft" or "sticker".
    pub art_style: String,
    /// Scale of the cat: 0.5 ..= 2.5.
    pub size: f64,
    /// 0.2 ..= 1.0
    pub opacity: f64,
    /// Minutes of quiet before sleeping; 0 = never.
    pub sleep_minutes: f64,
    pub daydream: bool,
    /// "right" or "left": where the cat keeps its mouse.
    pub mouse_side: String,
    pub key_labels: bool,
    /// "auto", "us", "es", "fr" or "de".
    pub legend: String,
    pub eye_follow: bool,
    pub privacy: bool,
    pub detect_passwords: bool,
    pub green_screen: bool,
    /// Show a live words-per-minute badge by the cat.
    pub typing_speed: bool,
    pub click_through: bool,
    pub always_on_top: bool,
    pub autostart: bool,
    /// "auto", "en" or "es".
    pub language: String,
    /// Window position in physical pixels; None = default corner.
    pub position: Option<(i32, i32)>,
    pub welcomed: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            version: 1,
            coat: "orange-tabby".into(),
            custom_coats: Vec::new(),
            gear: "cream".into(),
            custom_gear: None,
            art_style: "3d".into(),
            size: 1.0,
            opacity: 1.0,
            sleep_minutes: 5.0,
            daydream: true,
            mouse_side: "right".into(),
            // Linux has no password-field detection, so key names start hidden there.
            key_labels: !cfg!(target_os = "linux"),
            legend: "auto".into(),
            eye_follow: true,
            privacy: false,
            detect_passwords: true,
            green_screen: false,
            typing_speed: false,
            click_through: false,
            always_on_top: true,
            autostart: false,
            language: "auto".into(),
            position: None,
            welcomed: false,
        }
    }
}

impl Settings {
    /// Clamp numbers and fix unknown enum strings.
    pub fn sanitized(mut self) -> Self {
        let d = Settings::default();
        let fin = |v: f64, lo: f64, hi: f64, def: f64| if v.is_finite() { v.clamp(lo, hi) } else { def };
        self.size = fin(self.size, 0.5, 2.5, d.size);
        self.opacity = fin(self.opacity, 0.2, 1.0, d.opacity);
        self.sleep_minutes = fin(self.sleep_minutes, 0.0, 120.0, d.sleep_minutes);
        if self.mouse_side != "left" {
            self.mouse_side = "right".into();
        }
        if !["auto", "us", "es", "fr", "de"].contains(&self.legend.as_str()) {
            self.legend = "auto".into();
        }
        if !["3d", "soft", "sticker"].contains(&self.art_style.as_str()) {
            self.art_style = "3d".into();
        }
        if !["auto", "en", "es"].contains(&self.language.as_str()) {
            self.language = "auto".into();
        }
        if self.coat.len() > 64 {
            self.coat = d.coat;
        }
        if self.gear.len() > 64 {
            self.gear = d.gear;
        }
        self.custom_coats.truncate(24);
        self
    }

    /// Merge a partial JSON object (from the settings window) into these settings.
    pub fn merged(&self, patch: &Value) -> Settings {
        let mut base = serde_json::to_value(self).unwrap_or(Value::Null);
        if let (Value::Object(b), Value::Object(p)) = (&mut base, patch) {
            for (k, v) in p {
                if b.contains_key(k) && k != "version" {
                    b.insert(k.clone(), v.clone());
                }
            }
        }
        serde_json::from_value::<Settings>(base).unwrap_or_else(|_| self.clone()).sanitized()
    }
}

pub fn path(dir: &Path) -> PathBuf {
    dir.join("settings.json")
}

pub fn load(dir: &Path) -> Settings {
    fs::read_to_string(path(dir))
        .ok()
        .and_then(|s| serde_json::from_str::<Settings>(&s).ok())
        .unwrap_or_default()
        .sanitized()
}

/// Write atomically: a temp file, then rename over the old one.
pub fn save(dir: &Path, s: &Settings) -> std::io::Result<()> {
    fs::create_dir_all(dir)?;
    let tmp = dir.join("settings.json.tmp");
    fs::write(&tmp, serde_json::to_vec_pretty(s)?)?;
    fs::rename(tmp, path(dir))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn round_trips_and_ignores_unknown_fields() {
        let dir = std::env::temp_dir().join(format!("keymew-test-{}", std::process::id()));
        let mut s = Settings::default();
        s.coat = "calico".into();
        s.size = 1.6;
        save(&dir, &s).unwrap();
        assert_eq!(load(&dir), s);
        fs::write(path(&dir), r#"{"coat":"white","bogus":1,"size":99}"#).unwrap();
        let l = load(&dir);
        assert_eq!(l.coat, "white");
        assert_eq!(l.size, 2.5);
        fs::remove_dir_all(dir).ok();
    }

    #[test]
    fn merge_only_touches_known_fields() {
        let s = Settings::default();
        let m = s.merged(&serde_json::json!({"privacy": true, "opacity": 0.01, "nope": 3, "mouseSide": "weird"}));
        assert!(m.privacy);
        assert_eq!(m.opacity, 0.2);
        assert_eq!(m.mouse_side, "right");
    }

    #[test]
    fn settings_never_contain_input_fields() {
        let json = serde_json::to_string(&Settings::default()).unwrap();
        for bad in ["key\"", "keys\"", "history", "typed", "text", "clipboard"] {
            assert!(!json.to_lowercase().contains(bad), "settings must not have a '{bad}' field");
        }
    }

    #[test]
    fn corrupt_file_falls_back_to_defaults() {
        let dir = std::env::temp_dir().join(format!("keymew-test-c-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        fs::write(path(&dir), "{not json").unwrap();
        assert_eq!(load(&dir), Settings::default());
        fs::remove_dir_all(dir).ok();
    }
}

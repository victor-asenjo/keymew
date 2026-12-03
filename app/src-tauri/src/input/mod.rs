//! Global input → cat events.
//!
//! Pipeline: native hook (per platform) → `Raw` event on a channel → `Hub` (pure
//! state machine) → `Out` events → the cat window. The hub keeps only the set of
//! keys currently held down, in memory, and only so that auto-repeat can be ignored
//! and every press can be matched with its release. Nothing is logged or written.

pub mod keymap;

#[cfg(target_os = "linux")]
mod linux;
#[cfg(target_os = "macos")]
mod macos;
#[cfg(windows)]
mod windows;

use serde::Serialize;
use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{channel, RecvTimeoutError, Sender};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Button {
    Left,
    Right,
    Middle,
}

/// What a platform backend reports.
#[derive(Debug, Clone)]
pub enum Raw {
    /// A physical key. `raw` is the platform's own key number, used only to ask the
    /// OS whether the key is still down (stuck-key recovery).
    Key { code: &'static str, raw: u32, down: bool },
    Button { button: Button, down: bool },
    Wheel { dy: i32 },
    /// Absolute pointer position in global screen coordinates (platform units).
    Pointer { x: f64, y: f64 },
    /// Relative pointer motion (only from raw devices that have no position).
    #[allow(dead_code)] // produced by the Linux evdev backend
    Motion { dx: f64, dy: f64 },
    /// A password field or other secure input has focus (true) or lost it.
    #[cfg_attr(not(any(windows, target_os = "macos")), allow(dead_code))] // no detection on Linux
    Secure(bool),
}

/// What the cat window receives. Key codes are `None` whenever they must stay hidden.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(tag = "t")]
pub enum Out {
    #[serde(rename = "k")]
    Key { c: Option<&'static str>, h: &'static str, d: bool },
    #[serde(rename = "b")]
    Button { b: Button, d: bool },
    #[serde(rename = "w")]
    Wheel { dy: i32 },
    /// Pointer relative to the cat window, in logical pixels.
    #[serde(rename = "p")]
    Pointer { x: f64, y: f64 },
    #[serde(rename = "r")]
    Motion { dx: f64, dy: f64 },
    #[serde(rename = "secure")]
    Secure { on: bool },
    #[serde(rename = "clear")]
    Clear,
}

/// Window geometry, updated by the app when the cat window moves or rescales.
#[derive(Debug, Clone, Copy)]
pub struct Geom {
    pub x: f64,
    pub y: f64,
    pub scale: f64,
    /// Window size in logical pixels.
    pub w: f64,
    pub h: f64,
}

/// Settings the hub reads on every event.
pub struct Shared {
    pub privacy: AtomicBool,
    pub detect_passwords: AtomicBool,
    pub geom: Mutex<Geom>,
}

impl Shared {
    pub fn new(privacy: bool, detect_passwords: bool) -> Self {
        Self {
            privacy: AtomicBool::new(privacy),
            detect_passwords: AtomicBool::new(detect_passwords),
            geom: Mutex::new(Geom { x: 0.0, y: 0.0, scale: 1.0, w: 230.0, h: 196.0 }),
        }
    }
}

/// How the backend is doing, for the settings window.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    /// "windows-hooks", "macos-event-tap", "x11-xinput2", "evdev", "none".
    pub backend: &'static str,
    /// "ok", "limited", "needs-permission", "unavailable".
    pub state: &'static str,
    pub detail: String,
    /// Whether password fields can be detected on this platform.
    pub secure_detection: &'static str,
}

/// Platform hooks: start them, and ask whether a key is still physically down.
pub trait Backend: Send + Sync {
    fn is_down(&self, raw: u32) -> Option<bool>;
    fn status(&self) -> Status;
}

pub const POINTER_INTERVAL: Duration = Duration::from_millis(16);
/// Pointer farther than this from the cat's window (logical px) is "far".
pub const NEAR_MARGIN: f64 = 240.0;
/// Far pointer: at most 10 updates a second, and only after it moved this far.
pub const FAR_INTERVAL: Duration = Duration::from_millis(100);
pub const FAR_MIN_MOVE: f64 = 8.0;
const WATCHDOG_EVERY: Duration = Duration::from_millis(400);
const MAX_HOLD_WITHOUT_QUERY: Duration = Duration::from_secs(20);

/// The pure part of the pipeline: no threads, no OS calls, fully unit-tested.
pub struct Hub {
    pressed: HashMap<&'static str, (u32, Instant)>,
    secure: bool,
    was_private: bool,
    pending_pointer: Option<(f64, f64)>,
    pending_motion: (f64, f64),
    last_pointer_emit: Option<Instant>,
    last_sent: Option<(f64, f64)>,
    pointer_logical: bool,
}

impl Hub {
    pub fn new(pointer_logical: bool, privacy: bool) -> Self {
        Self {
            pressed: HashMap::new(),
            secure: false,
            was_private: privacy,
            pending_pointer: None,
            pending_motion: (0.0, 0.0),
            last_pointer_emit: None,
            last_sent: None,
            pointer_logical,
        }
    }

    pub fn held_count(&self) -> usize {
        self.pressed.len()
    }

    fn hidden(&self, shared: &Shared) -> bool {
        shared.privacy.load(Ordering::Relaxed)
            || (self.secure && shared.detect_passwords.load(Ordering::Relaxed))
    }

    /// Apply a privacy toggle that happened since the last event.
    pub fn sync_privacy(&mut self, shared: &Shared, out: &mut Vec<Out>) {
        let private = shared.privacy.load(Ordering::Relaxed);
        if private != self.was_private {
            self.was_private = private;
            self.pressed.clear();
            out.push(Out::Clear);
        }
    }

    pub fn handle(&mut self, ev: Raw, now: Instant, shared: &Shared, out: &mut Vec<Out>) {
        self.sync_privacy(shared, out);
        match ev {
            Raw::Key { code, raw, down } => {
                if down {
                    if self.pressed.contains_key(code) {
                        return; // auto-repeat
                    }
                    self.pressed.insert(code, (raw, now));
                } else if self.pressed.remove(code).is_none() {
                    return; // release of a key we never saw go down
                }
                let c = if self.hidden(shared) { None } else { Some(code) };
                out.push(Out::Key { c, h: keymap::hand(code), d: down });
            }
            Raw::Button { button, down } => out.push(Out::Button { b: button, d: down }),
            Raw::Wheel { dy } => {
                if dy != 0 {
                    out.push(Out::Wheel { dy: dy.signum() });
                }
            }
            Raw::Pointer { x, y } => self.pending_pointer = Some((x, y)),
            Raw::Motion { dx, dy } => {
                self.pending_motion.0 += dx;
                self.pending_motion.1 += dy;
            }
            Raw::Secure(on) => {
                if on == self.secure {
                    return;
                }
                self.secure = on;
                if on {
                    self.pressed.clear();
                    out.push(Out::Clear);
                }
                // Turning secure mode off is always forwarded, so switching detection off
                // while a password field has focus can't leave the cat stuck in it.
                if !on || shared.detect_passwords.load(Ordering::Relaxed) {
                    out.push(Out::Secure { on });
                }
            }
        }
    }

    /// Pointer updates go out as often as they matter: up to 60 a second near the cat's
    /// window (click-through and close-up gaze), at most 10 a second and only after an
    /// 8 px move when far away. Each update costs a message into the web view, so this
    /// keeps the app cheap while you use the mouse elsewhere.
    pub fn flush_pointer(&mut self, now: Instant, shared: &Shared, out: &mut Vec<Out>) {
        if self.pending_pointer.is_none() && self.pending_motion == (0.0, 0.0) {
            return;
        }
        let since = self.last_pointer_emit.map(|t| now.duration_since(t));
        if since.is_some_and(|d| d < POINTER_INTERVAL) {
            return;
        }
        let mut emitted = false;
        if let Some((x, y)) = self.pending_pointer {
            let g = *shared.geom.lock().unwrap();
            let s = if g.scale > 0.0 { g.scale } else { 1.0 };
            let (rx, ry) = if self.pointer_logical {
                (x - g.x / s, y - g.y / s)
            } else {
                ((x - g.x) / s, (y - g.y) / s)
            };
            let near = rx > -NEAR_MARGIN && ry > -NEAR_MARGIN && rx < g.w + NEAR_MARGIN && ry < g.h + NEAR_MARGIN;
            let moved = self.last_sent.map_or(f64::INFINITY, |(lx, ly)| (rx - lx).hypot(ry - ly));
            if near || moved == f64::INFINITY {
                self.pending_pointer = None;
                out.push(Out::Pointer { x: rx, y: ry });
                self.last_sent = Some((rx, ry));
                emitted = true;
            } else if moved < FAR_MIN_MOVE {
                self.pending_pointer = None; // a far, tiny move changes nothing visible
            } else if since.is_none_or(|d| d >= FAR_INTERVAL) {
                self.pending_pointer = None;
                out.push(Out::Pointer { x: rx, y: ry });
                self.last_sent = Some((rx, ry));
                emitted = true;
            }
        }
        if self.pending_motion != (0.0, 0.0) {
            let (dx, dy) = self.pending_motion;
            self.pending_motion = (0.0, 0.0);
            out.push(Out::Motion { dx, dy });
            emitted = true;
        }
        if emitted {
            self.last_pointer_emit = Some(now);
        }
    }

    /// Release keys whose key-up was lost (lock screen, elevated window, sleep).
    pub fn watchdog(&mut self, now: Instant, is_down: &dyn Fn(u32) -> Option<bool>, shared: &Shared, out: &mut Vec<Out>) {
        let stuck: Vec<&'static str> = self
            .pressed
            .iter()
            .filter(|(_, (raw, since))| match is_down(*raw) {
                Some(down) => !down,
                None => now.duration_since(*since) > MAX_HOLD_WITHOUT_QUERY,
            })
            .map(|(c, _)| *c)
            .collect();
        let hidden = self.hidden(shared);
        for code in stuck {
            self.pressed.remove(code);
            out.push(Out::Key { c: if hidden { None } else { Some(code) }, h: keymap::hand(code), d: false });
        }
    }

    pub fn wants_tick(&self) -> bool {
        self.pending_pointer.is_some() || self.pending_motion != (0.0, 0.0)
    }
}

/// Start the platform hooks and the hub thread. Returns the backend handle.
pub fn start(shared: Arc<Shared>, emit: impl Fn(Vec<Out>) + Send + 'static) -> Arc<dyn Backend> {
    let (tx, rx) = channel::<Raw>();
    let backend = platform_start(tx.clone());
    let b2 = backend.clone();
    let pointer_logical = cfg!(target_os = "macos");
    thread::Builder::new()
        .name("keymew-hub".into())
        .spawn(move || {
            let mut hub = Hub::new(pointer_logical, shared.privacy.load(Ordering::Relaxed));
            let mut last_watchdog = Instant::now();
            loop {
                let timeout = if hub.wants_tick() {
                    POINTER_INTERVAL
                } else if hub.held_count() > 0 {
                    WATCHDOG_EVERY
                } else {
                    Duration::from_millis(1000)
                };
                let mut out = Vec::new();
                match rx.recv_timeout(timeout) {
                    Ok(ev) => {
                        let now = Instant::now();
                        hub.handle(ev, now, &shared, &mut out);
                        // Drain whatever else is queued before emitting.
                        while let Ok(ev) = rx.try_recv() {
                            hub.handle(ev, now, &shared, &mut out);
                        }
                    }
                    Err(RecvTimeoutError::Timeout) => hub.sync_privacy(&shared, &mut out),
                    Err(RecvTimeoutError::Disconnected) => break,
                }
                let now = Instant::now();
                hub.flush_pointer(now, &shared, &mut out);
                if hub.held_count() > 0 && now.duration_since(last_watchdog) >= WATCHDOG_EVERY {
                    last_watchdog = now;
                    hub.watchdog(now, &|raw| b2.is_down(raw), &shared, &mut out);
                }
                if !out.is_empty() {
                    emit(out);
                }
            }
        })
        .expect("spawn hub thread");
    drop(tx);
    backend
}

/// Turn password-field detection on or off (Windows: UI Automation; macOS: Secure Event Input).
pub fn set_password_detection(on: bool) {
    #[cfg(windows)]
    windows::set_password_detection(on);
    #[cfg(target_os = "macos")]
    macos::set_password_detection(on);
    #[cfg(target_os = "linux")]
    linux::set_password_detection(on);
    let _ = on;
}

/// Open the OS page where the user grants input access (macOS only).
pub fn open_permission_settings() {
    #[cfg(target_os = "macos")]
    macos::open_permission_settings();
}

#[cfg(windows)]
fn platform_start(tx: Sender<Raw>) -> Arc<dyn Backend> {
    windows::start(tx)
}

#[cfg(target_os = "macos")]
fn platform_start(tx: Sender<Raw>) -> Arc<dyn Backend> {
    macos::start(tx)
}

#[cfg(target_os = "linux")]
fn platform_start(tx: Sender<Raw>) -> Arc<dyn Backend> {
    linux::start(tx)
}

#[cfg(not(any(windows, target_os = "macos", target_os = "linux")))]
fn platform_start(_tx: Sender<Raw>) -> Arc<dyn Backend> {
    struct NoBackend;
    impl Backend for NoBackend {
        fn is_down(&self, _raw: u32) -> Option<bool> {
            None
        }
        fn status(&self) -> Status {
            Status { backend: "none", state: "unavailable", detail: "Unsupported platform".into(), secure_detection: "none" }
        }
    }
    Arc::new(NoBackend)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn key(code: &'static str, down: bool) -> Raw {
        Raw::Key { code, raw: 1, down }
    }

    fn run(hub: &mut Hub, shared: &Shared, evs: Vec<Raw>) -> Vec<Out> {
        let mut out = Vec::new();
        for e in evs {
            hub.handle(e, Instant::now(), shared, &mut out);
        }
        out
    }

    #[test]
    fn forwards_physical_keys_with_their_paw() {
        let shared = Shared::new(false, true);
        let mut hub = Hub::new(false, false);
        let out = run(&mut hub, &shared, vec![key("KeyA", true), key("KeyJ", true), key("KeyA", false), key("KeyJ", false)]);
        assert_eq!(
            out,
            vec![
                Out::Key { c: Some("KeyA"), h: "L", d: true },
                Out::Key { c: Some("KeyJ"), h: "R", d: true },
                Out::Key { c: Some("KeyA"), h: "L", d: false },
                Out::Key { c: Some("KeyJ"), h: "R", d: false },
            ]
        );
        assert_eq!(hub.held_count(), 0, "nothing is kept after release");
    }

    #[test]
    fn ignores_auto_repeat_and_unmatched_releases() {
        let shared = Shared::new(false, true);
        let mut hub = Hub::new(false, false);
        let out = run(&mut hub, &shared, vec![key("KeyS", true), key("KeyS", true), key("KeyS", true), key("KeyS", false), key("KeyS", false), key("KeyQ", false)]);
        assert_eq!(out.len(), 2);
    }

    #[test]
    fn privacy_mode_withholds_key_identity() {
        let shared = Shared::new(true, true);
        let mut hub = Hub::new(false, true);
        let out = run(&mut hub, &shared, vec![key("KeyP", true), key("KeyP", false), key("Space", true)]);
        assert_eq!(
            out,
            vec![
                Out::Key { c: None, h: "R", d: true },
                Out::Key { c: None, h: "R", d: false },
                Out::Key { c: None, h: "T", d: true },
            ]
        );
        let json = serde_json::to_string(&out).unwrap();
        assert!(!json.contains("KeyP"), "no key name leaves the hub: {json}");
    }

    #[test]
    fn turning_privacy_on_clears_held_keys() {
        let shared = Shared::new(false, true);
        let mut hub = Hub::new(false, false);
        run(&mut hub, &shared, vec![key("KeyX", true)]);
        shared.privacy.store(true, Ordering::Relaxed);
        let out = run(&mut hub, &shared, vec![key("KeyX", false)]);
        assert_eq!(out, vec![Out::Clear]);
        assert_eq!(hub.held_count(), 0);
    }

    #[test]
    fn password_fields_hide_keys_when_detection_is_on() {
        let shared = Shared::new(false, true);
        let mut hub = Hub::new(false, false);
        let out = run(&mut hub, &shared, vec![Raw::Secure(true), key("KeyH", true)]);
        assert_eq!(out, vec![Out::Clear, Out::Secure { on: true }, Out::Key { c: None, h: "R", d: true }]);
        let out = run(&mut hub, &shared, vec![key("KeyH", false), Raw::Secure(false), key("KeyH", true)]);
        assert_eq!(
            out,
            vec![Out::Key { c: None, h: "R", d: false }, Out::Secure { on: false }, Out::Key { c: Some("KeyH"), h: "R", d: true }]
        );
    }

    #[test]
    fn password_detection_can_be_switched_off() {
        let shared = Shared::new(false, false);
        let mut hub = Hub::new(false, false);
        let out = run(&mut hub, &shared, vec![Raw::Secure(true), key("KeyH", true)]);
        assert_eq!(out, vec![Out::Clear, Out::Key { c: Some("KeyH"), h: "R", d: true }]);
    }

    #[test]
    fn switching_detection_off_inside_a_password_field_releases_secure_mode() {
        let shared = Shared::new(false, true);
        let mut hub = Hub::new(false, false);
        run(&mut hub, &shared, vec![Raw::Secure(true)]);
        shared.detect_passwords.store(false, Ordering::Relaxed);
        let out = run(&mut hub, &shared, vec![Raw::Secure(false), key("KeyH", true)]);
        assert_eq!(out, vec![Out::Secure { on: false }, Out::Key { c: Some("KeyH"), h: "R", d: true }]);
    }

    #[test]
    fn pointer_is_relative_to_the_window_and_rate_limited() {
        let shared = Shared::new(false, true);
        *shared.geom.lock().unwrap() = Geom { x: 1000.0, y: 500.0, scale: 2.0, w: 230.0, h: 196.0 };
        let mut hub = Hub::new(false, false);
        let t0 = Instant::now();
        let mut out = Vec::new();
        hub.handle(Raw::Pointer { x: 1100.0, y: 700.0 }, t0, &shared, &mut out);
        hub.flush_pointer(t0, &shared, &mut out);
        assert_eq!(out, vec![Out::Pointer { x: 50.0, y: 100.0 }]);
        out.clear();
        hub.handle(Raw::Pointer { x: 1200.0, y: 700.0 }, t0, &shared, &mut out);
        hub.flush_pointer(t0 + Duration::from_millis(5), &shared, &mut out);
        assert!(out.is_empty(), "second update inside 16 ms is held back");
        hub.flush_pointer(t0 + Duration::from_millis(20), &shared, &mut out);
        assert_eq!(out, vec![Out::Pointer { x: 100.0, y: 100.0 }]);
    }

    #[test]
    fn macos_pointer_uses_logical_points() {
        let shared = Shared::new(false, true);
        *shared.geom.lock().unwrap() = Geom { x: 2000.0, y: 1000.0, scale: 2.0, w: 230.0, h: 196.0 };
        let mut hub = Hub::new(true, false);
        let mut out = Vec::new();
        hub.handle(Raw::Pointer { x: 1050.0, y: 520.0 }, Instant::now(), &shared, &mut out);
        hub.flush_pointer(Instant::now(), &shared, &mut out);
        assert_eq!(out, vec![Out::Pointer { x: 50.0, y: 20.0 }]);
    }

    #[test]
    fn far_pointer_is_sent_rarely_and_tiny_far_moves_not_at_all() {
        let shared = Shared::new(false, true);
        *shared.geom.lock().unwrap() = Geom { x: 0.0, y: 0.0, scale: 1.0, w: 230.0, h: 196.0 };
        let mut hub = Hub::new(false, false);
        let t0 = Instant::now();
        let mut out = Vec::new();
        let send = |hub: &mut Hub, x: f64, ms: u64, out: &mut Vec<Out>| {
            hub.handle(Raw::Pointer { x, y: 900.0 }, t0, &shared, out);
            hub.flush_pointer(t0 + Duration::from_millis(ms), &shared, out);
        };
        send(&mut hub, 1500.0, 0, &mut out); // first position always goes out
        assert_eq!(out.len(), 1);
        send(&mut hub, 1520.0, 50, &mut out); // far, 20 px, but only 50 ms after the last one: held
        assert_eq!(out.len(), 1);
        hub.flush_pointer(t0 + Duration::from_millis(120), &shared, &mut out); // its turn comes
        assert_eq!(out.len(), 2);
        send(&mut hub, 1521.0, 400, &mut out); // far and 1 px: dropped
        assert_eq!(out.len(), 2);
        send(&mut hub, 100.0, 420, &mut out); // near the window: 60 Hz again
        assert_eq!(out.len(), 3);
    }

    #[test]
    fn watchdog_releases_stuck_keys() {
        let shared = Shared::new(false, true);
        let mut hub = Hub::new(false, false);
        let t0 = Instant::now();
        let mut out = Vec::new();
        hub.handle(key("KeyW", true), t0, &shared, &mut out);
        hub.handle(key("KeyE", true), t0, &shared, &mut out);
        out.clear();
        hub.watchdog(t0, &|_| Some(true), &shared, &mut out);
        assert!(out.is_empty());
        hub.watchdog(t0, &|_| Some(false), &shared, &mut out);
        assert_eq!(out.len(), 2);
        assert_eq!(hub.held_count(), 0);
        // Platforms that can't be asked fall back to a time limit.
        hub.handle(key("KeyR", true), t0, &shared, &mut out);
        out.clear();
        hub.watchdog(t0 + Duration::from_secs(5), &|_| None, &shared, &mut out);
        assert!(out.is_empty());
        hub.watchdog(t0 + Duration::from_secs(25), &|_| None, &shared, &mut out);
        assert_eq!(out, vec![Out::Key { c: Some("KeyR"), h: "L", d: false }]);
    }

    #[test]
    fn wheel_is_reduced_to_a_direction() {
        let shared = Shared::new(false, true);
        let mut hub = Hub::new(false, false);
        let out = run(&mut hub, &shared, vec![Raw::Wheel { dy: -240 }, Raw::Wheel { dy: 0 }, Raw::Wheel { dy: 3 }]);
        assert_eq!(out, vec![Out::Wheel { dy: -1 }, Out::Wheel { dy: 1 }]);
    }
}

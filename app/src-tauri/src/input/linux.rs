//! Linux backend.
//!
//! * **X11**: XInput2 raw events on the root window (`XI_RawKeyPress/Release`,
//!   `XI_RawButtonPress/Release`, `XI_RawMotion`). Raw key events carry a keycode
//!   (evdev code + 8): a key position, no keysym and no text.
//! * **Wayland**: compositors deliberately don't let ordinary apps see global
//!   input. If the user's account can read `/dev/input/event*` (membership of the
//!   `input` group), keys and buttons are read from the devices directly (evdev).
//!   Otherwise the cat falls back to XWayland, where it only sees X11 apps.
//!
//! No password-field detection exists on Linux; see docs/PRIVACY_ARCHITECTURE.md.

use super::{keymap, Backend, Button, Raw, Status};
use std::collections::HashSet;
use std::fs::{self, File, OpenOptions};
use std::io::Read;
use std::os::fd::AsRawFd;
use std::path::PathBuf;
use std::sync::mpsc::Sender;
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

use x11rb::connection::Connection;
use x11rb::protocol::xinput::{self, ConnectionExt as _};
use x11rb::protocol::xproto::ConnectionExt as _;
use x11rb::protocol::Event;

pub fn set_password_detection(_on: bool) {}

struct LinuxBackend {
    status: Mutex<Status>,
}

impl Backend for LinuxBackend {
    fn is_down(&self, _raw: u32) -> Option<bool> {
        None
    }

    fn status(&self) -> Status {
        self.status.lock().unwrap().clone()
    }
}

fn is_wayland() -> bool {
    std::env::var_os("WAYLAND_DISPLAY").is_some()
        || std::env::var("XDG_SESSION_TYPE").map(|s| s == "wayland").unwrap_or(false)
}

pub fn start(tx: Sender<Raw>) -> Arc<dyn Backend> {
    let wayland = is_wayland();
    let status = |backend, state, detail: &str| Status {
        backend,
        state,
        detail: detail.to_string(),
        secure_detection: "none",
    };
    let st = if wayland {
        match start_evdev(tx.clone()) {
            Ok(n) if n > 0 => status("evdev", "ok", ""),
            Ok(_) | Err(_) => match start_x11(tx) {
                Ok(()) => status(
                    "x11-xinput2",
                    "limited",
                    "Wayland session: the cat only sees typing in X11 apps. To let it see every app, add your account to the 'input' group (see the Linux notes in the documentation), then log out and back in.",
                ),
                Err(e) => status("none", "unavailable", &format!("No input source available: {e}")),
            },
        }
    } else {
        match start_x11(tx.clone()) {
            Ok(()) => status("x11-xinput2", "ok", ""),
            Err(e) => match start_evdev(tx) {
                Ok(n) if n > 0 => status("evdev", "ok", ""),
                _ => status("none", "unavailable", &format!("XInput2 is not available: {e}")),
            },
        }
    };
    Arc::new(LinuxBackend { status: Mutex::new(st) })
}

// ---------------------------------------------------------------------- X11

fn start_x11(tx: Sender<Raw>) -> Result<(), String> {
    let (conn, screen) = x11rb::connect(None).map_err(|e| e.to_string())?;
    let root = conn.setup().roots[screen].root;
    conn.xinput_xi_query_version(2, 2)
        .map_err(|e| e.to_string())?
        .reply()
        .map_err(|e| e.to_string())?;
    let mask = xinput::XIEventMask::RAW_KEY_PRESS
        | xinput::XIEventMask::RAW_KEY_RELEASE
        | xinput::XIEventMask::RAW_BUTTON_PRESS
        | xinput::XIEventMask::RAW_BUTTON_RELEASE
        | xinput::XIEventMask::RAW_MOTION;
    conn.xinput_xi_select_events(
        root,
        &[xinput::EventMask { deviceid: xinput::Device::ALL_MASTER.into(), mask: vec![mask] }],
    )
    .map_err(|e| e.to_string())?
    .check()
    .map_err(|e| e.to_string())?;
    conn.flush().map_err(|e| e.to_string())?;
    thread::Builder::new()
        .name("keymew-x11".into())
        .spawn(move || {
            let mut last_query = Instant::now() - Duration::from_secs(1);
            while let Ok(ev) = conn.wait_for_event() {
                match ev {
                    Event::XinputRawKeyPress(e) => x11_key(&tx, e.detail, true),
                    Event::XinputRawKeyRelease(e) => x11_key(&tx, e.detail, false),
                    Event::XinputRawButtonPress(e) => x11_button(&tx, e.detail, true),
                    Event::XinputRawButtonRelease(e) => x11_button(&tx, e.detail, false),
                    Event::XinputRawMotion(_) => {
                        if last_query.elapsed() >= Duration::from_millis(12) {
                            last_query = Instant::now();
                            if let Ok(Ok(r)) = conn.query_pointer(root).map(|c| c.reply()) {
                                let _ = tx.send(Raw::Pointer { x: r.root_x as f64, y: r.root_y as f64 });
                            }
                        }
                    }
                    _ => {}
                }
            }
        })
        .map_err(|e| e.to_string())?;
    Ok(())
}

fn x11_key(tx: &Sender<Raw>, keycode: u32, down: bool) {
    if keycode < 8 {
        return;
    }
    let evdev = (keycode - 8) as u16;
    if let Some(code) = keymap::from_evdev(evdev) {
        let _ = tx.send(Raw::Key { code, raw: evdev as u32, down });
    }
}

fn x11_button(tx: &Sender<Raw>, button: u32, down: bool) {
    let ev = match button {
        1 => Raw::Button { button: Button::Left, down },
        2 => Raw::Button { button: Button::Middle, down },
        3 => Raw::Button { button: Button::Right, down },
        4 if down => Raw::Wheel { dy: -1 },
        5 if down => Raw::Wheel { dy: 1 },
        _ => return,
    };
    let _ = tx.send(ev);
}

// -------------------------------------------------------------------- evdev

const EV_KEY: u16 = 1;
const EV_REL: u16 = 2;
const KEY_A: usize = 30;
const KEY_SPACE: usize = 57;
const BTN_LEFT: u16 = 0x110;
const BTN_RIGHT: u16 = 0x111;
const BTN_MIDDLE: u16 = 0x112;
const REL_X: u16 = 0;
const REL_Y: u16 = 1;
const REL_WHEEL: u16 = 8;

/// `EVIOCGBIT(ev, len)`: read a device's capability bits for event type `ev`.
fn eviocgbit(ev: u32, len: u32) -> u64 {
    ((2u64) << 30) | ((len as u64) << 16) | ((b'E' as u64) << 8) | (0x20 + ev as u64)
}

fn bit(bits: &[u8], n: usize) -> bool {
    bits.get(n / 8).is_some_and(|b| b & (1 << (n % 8)) != 0)
}

fn caps(f: &File) -> (bool, bool) {
    let fd = f.as_raw_fd();
    let mut keys = [0u8; 96];
    let mut rels = [0u8; 2];
    unsafe {
        libc::ioctl(fd, eviocgbit(EV_KEY as u32, keys.len() as u32) as _, keys.as_mut_ptr());
        libc::ioctl(fd, eviocgbit(EV_REL as u32, rels.len() as u32) as _, rels.as_mut_ptr());
    }
    let keyboard = bit(&keys, KEY_A) && bit(&keys, KEY_SPACE);
    let mouse = bit(&rels, REL_X as usize) && bit(&keys, BTN_LEFT as usize);
    (keyboard, mouse)
}

fn scan(known: &mut HashSet<PathBuf>, tx: &Sender<Raw>) -> Result<usize, String> {
    let mut opened = 0;
    for entry in fs::read_dir("/dev/input").map_err(|e| e.to_string())?.flatten() {
        let path = entry.path();
        let is_event = path.file_name().and_then(|n| n.to_str()).is_some_and(|n| n.starts_with("event"));
        if !is_event || known.contains(&path) {
            continue;
        }
        let Ok(f) = OpenOptions::new().read(true).open(&path) else { continue };
        let (keyboard, mouse) = caps(&f);
        if !(keyboard || mouse) {
            continue;
        }
        known.insert(path);
        opened += 1;
        let tx = tx.clone();
        thread::Builder::new()
            .name("keymew-evdev".into())
            .spawn(move || read_device(f, tx))
            .map_err(|e| e.to_string())?;
    }
    Ok(opened)
}

fn start_evdev(tx: Sender<Raw>) -> Result<usize, String> {
    let mut known = HashSet::new();
    let n = scan(&mut known, &tx)?;
    if n > 0 {
        // Pick up keyboards and mice plugged in later.
        thread::Builder::new()
            .name("keymew-evdev-scan".into())
            .spawn(move || loop {
                thread::sleep(Duration::from_secs(5));
                let _ = scan(&mut known, &tx);
            })
            .map_err(|e| e.to_string())?;
    }
    Ok(n)
}

fn read_device(mut f: File, tx: Sender<Raw>) {
    const SZ: usize = std::mem::size_of::<libc::input_event>();
    let mut buf = vec![0u8; SZ * 64];
    loop {
        let n = match f.read(&mut buf) {
            Ok(0) | Err(_) => return, // device unplugged
            Ok(n) => n,
        };
        for chunk in buf[..n].chunks_exact(SZ) {
            let ev: libc::input_event = unsafe { std::ptr::read_unaligned(chunk.as_ptr() as *const libc::input_event) };
            let raw = match (ev.type_, ev.code) {
                (EV_KEY, BTN_LEFT) => Some(Raw::Button { button: Button::Left, down: ev.value != 0 }),
                (EV_KEY, BTN_RIGHT) => Some(Raw::Button { button: Button::Right, down: ev.value != 0 }),
                (EV_KEY, BTN_MIDDLE) => Some(Raw::Button { button: Button::Middle, down: ev.value != 0 }),
                (EV_KEY, c) if c < 0x100 && ev.value != 2 => {
                    keymap::from_evdev(c).map(|code| Raw::Key { code, raw: c as u32, down: ev.value == 1 })
                }
                (EV_REL, REL_X) => Some(Raw::Motion { dx: ev.value as f64, dy: 0.0 }),
                (EV_REL, REL_Y) => Some(Raw::Motion { dx: 0.0, dy: ev.value as f64 }),
                (EV_REL, REL_WHEEL) if ev.value != 0 => Some(Raw::Wheel { dy: -ev.value.signum() }),
                _ => None,
            };
            if let Some(r) = raw {
                if tx.send(r).is_err() {
                    return;
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn eviocgbit_matches_the_kernel_macro() {
        // EVIOCGBIT(EV_KEY, 96) from <linux/input.h> on x86_64/aarch64.
        assert_eq!(eviocgbit(1, 96), 0x8060_4521);
    }

    /// Real X server test: CI runs it under Xvfb with `cargo test -- --ignored`.
    #[test]
    #[ignore = "needs an X server"]
    fn x11_backend_reports_physical_keys_and_buttons() {
        use x11rb::protocol::xtest::ConnectionExt as _;
        let (tx, rx) = std::sync::mpsc::channel();
        start_x11(tx).expect("XInput2 is available");
        thread::sleep(Duration::from_millis(300));
        let (conn, screen) = x11rb::connect(None).unwrap();
        let root = conn.setup().roots[screen].root;
        // X keycodes are evdev + 8: A = 30 + 8, J = 36 + 8. Types: 2/3 key press/release, 4/5 button.
        for (ty, detail) in [(2u8, 38u8), (3, 38), (2, 44), (3, 44), (4, 1), (5, 1)] {
            conn.xtest_fake_input(ty, detail, x11rb::CURRENT_TIME, root, 0, 0, 0).unwrap();
        }
        conn.flush().unwrap();
        let mut keys = Vec::new();
        let mut buttons = Vec::new();
        let deadline = Instant::now() + Duration::from_secs(5);
        while (keys.len() < 4 || buttons.len() < 2) && Instant::now() < deadline {
            match rx.recv_timeout(Duration::from_millis(200)) {
                Ok(Raw::Key { code, down, .. }) => keys.push((code, down)),
                Ok(Raw::Button { button, down }) => buttons.push((button, down)),
                _ => {}
            }
        }
        assert_eq!(keys, vec![("KeyA", true), ("KeyA", false), ("KeyJ", true), ("KeyJ", false)]);
        assert_eq!(buttons, vec![(Button::Left, true), (Button::Left, false)]);
    }

    #[test]
    fn bit_reads_little_endian_bitsets() {
        let mut b = [0u8; 8];
        b[3] |= 1 << 6; // bit 30 = KEY_A
        assert!(bit(&b, KEY_A));
        assert!(!bit(&b, KEY_SPACE));
    }
}

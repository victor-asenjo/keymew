//! macOS backend.
//!
//! * A **listen-only** `CGEventTap` (it can observe, never modify or block) on a
//!   dedicated run-loop thread. Key events are reduced to the virtual key code
//!   (`kCGKeyboardEventKeycode`), a physical position; the tap never asks for the
//!   event's Unicode string.
//! * Key events need the "Input Monitoring" permission. Until it is granted the tap
//!   is not created; a poll notices the grant and starts the tap without a restart.
//! * When a password field (or any app) turns on Secure Event Input, macOS stops
//!   delivering key events to taps altogether. `IsSecureEventInputEnabled` is
//!   polled so the cat can show its padlock.

use super::{keymap, Backend, Button, Raw, Status};
use std::ffi::c_void;
use std::sync::atomic::{AtomicBool, AtomicU8, Ordering};
use std::sync::mpsc::Sender;
use std::sync::{Arc, OnceLock};
use std::thread;
use std::time::Duration;

type CFMachPortRef = *mut c_void;
type CFRunLoopSourceRef = *mut c_void;
type CFRunLoopRef = *mut c_void;
type CFStringRef = *const c_void;
type CGEventRef = *mut c_void;
type CGEventTapProxy = *mut c_void;

#[repr(C)]
#[derive(Clone, Copy)]
struct CGPoint {
    x: f64,
    y: f64,
}

type TapCallback = extern "C" fn(CGEventTapProxy, u32, CGEventRef, *mut c_void) -> CGEventRef;

#[link(name = "ApplicationServices", kind = "framework")]
extern "C" {
    fn CGEventTapCreate(tap: u32, place: u32, options: u32, mask: u64, callback: TapCallback, user: *mut c_void) -> CFMachPortRef;
    fn CGEventTapEnable(tap: CFMachPortRef, enable: bool);
    fn CGEventGetIntegerValueField(event: CGEventRef, field: u32) -> i64;
    fn CGEventGetFlags(event: CGEventRef) -> u64;
    fn CGEventGetLocation(event: CGEventRef) -> CGPoint;
    fn CGEventSourceKeyState(state: i32, key: u16) -> bool;
}

#[link(name = "CoreFoundation", kind = "framework")]
extern "C" {
    fn CFMachPortCreateRunLoopSource(alloc: *const c_void, port: CFMachPortRef, order: isize) -> CFRunLoopSourceRef;
    fn CFRunLoopGetCurrent() -> CFRunLoopRef;
    fn CFRunLoopAddSource(rl: CFRunLoopRef, source: CFRunLoopSourceRef, mode: CFStringRef);
    fn CFRunLoopRun();
    static kCFRunLoopCommonModes: CFStringRef;
}

#[link(name = "IOKit", kind = "framework")]
extern "C" {
    fn IOHIDCheckAccess(request: u32) -> u32;
    fn IOHIDRequestAccess(request: u32) -> bool;
}

#[link(name = "Carbon", kind = "framework")]
extern "C" {
    fn IsSecureEventInputEnabled() -> bool;
}

const K_CG_SESSION_EVENT_TAP: u32 = 1;
const K_CG_HEAD_INSERT: u32 = 0;
const K_CG_LISTEN_ONLY: u32 = 1;
const FIELD_KEYCODE: u32 = 9;
const FIELD_MOUSE_BUTTON: u32 = 3;
const FIELD_SCROLL_Y: u32 = 11;
const HID_SYSTEM_STATE: i32 = 1;
const IOHID_LISTEN_EVENT: u32 = 1;
const IOHID_GRANTED: u32 = 0;
const IOHID_DENIED: u32 = 1;

const EV_LDOWN: u32 = 1;
const EV_LUP: u32 = 2;
const EV_RDOWN: u32 = 3;
const EV_RUP: u32 = 4;
const EV_MOVED: u32 = 5;
const EV_LDRAG: u32 = 6;
const EV_RDRAG: u32 = 7;
const EV_KEYDOWN: u32 = 10;
const EV_KEYUP: u32 = 11;
const EV_FLAGS: u32 = 12;
const EV_SCROLL: u32 = 22;
const EV_ODOWN: u32 = 25;
const EV_OUP: u32 = 26;
const EV_ODRAG: u32 = 27;
const EV_TAP_DISABLED_TIMEOUT: u32 = 0xFFFF_FFFE;
const EV_TAP_DISABLED_USER: u32 = 0xFFFF_FFFF;

static TX: OnceLock<Sender<Raw>> = OnceLock::new();
static TAP: OnceLock<usize> = OnceLock::new();
static DETECT_PASSWORDS: AtomicBool = AtomicBool::new(true);
/// 0 = unknown, 1 = granted and running, 2 = waiting for permission, 3 = tap failed.
static STATE: AtomicU8 = AtomicU8::new(0);

fn send(ev: Raw) {
    if let Some(tx) = TX.get() {
        let _ = tx.send(ev);
    }
}

pub fn set_password_detection(on: bool) {
    DETECT_PASSWORDS.store(on, Ordering::Relaxed);
    if !on {
        send(Raw::Secure(false));
    }
}

struct MacBackend;

impl Backend for MacBackend {
    fn is_down(&self, raw: u32) -> Option<bool> {
        Some(unsafe { CGEventSourceKeyState(HID_SYSTEM_STATE, raw as u16) })
    }

    fn status(&self) -> Status {
        let (state, detail) = match STATE.load(Ordering::Relaxed) {
            1 => ("ok", String::new()),
            2 => ("needs-permission", "Allow Keymew in System Settings → Privacy & Security → Input Monitoring.".into()),
            3 => ("unavailable", "The event tap could not be created.".into()),
            _ => ("limited", "Starting…".into()),
        };
        Status { backend: "macos-event-tap", state, detail, secure_detection: "secure-event-input" }
    }
}

pub fn open_permission_settings() {
    let _ = std::process::Command::new("open")
        .arg("x-apple.systempreferences:com.apple.preference.security?Privacy_ListenEvent")
        .spawn();
}

pub fn start(tx: Sender<Raw>) -> Arc<dyn Backend> {
    let _ = TX.set(tx);
    thread::Builder::new()
        .name("keymew-tap".into())
        .spawn(|| unsafe {
            let mut asked = false;
            loop {
                match IOHIDCheckAccess(IOHID_LISTEN_EVENT) {
                    IOHID_GRANTED => break,
                    IOHID_DENIED => {}
                    _ => {
                        if !asked {
                            asked = true;
                            IOHIDRequestAccess(IOHID_LISTEN_EVENT);
                        }
                    }
                }
                STATE.store(2, Ordering::Relaxed);
                thread::sleep(Duration::from_secs(2));
            }
            let mask: u64 = [
                EV_LDOWN, EV_LUP, EV_RDOWN, EV_RUP, EV_MOVED, EV_LDRAG, EV_RDRAG, EV_KEYDOWN, EV_KEYUP, EV_FLAGS,
                EV_SCROLL, EV_ODOWN, EV_OUP, EV_ODRAG,
            ]
            .iter()
            .fold(0u64, |m, t| m | (1u64 << t));
            let tap = CGEventTapCreate(K_CG_SESSION_EVENT_TAP, K_CG_HEAD_INSERT, K_CG_LISTEN_ONLY, mask, tap_callback, std::ptr::null_mut());
            if tap.is_null() {
                STATE.store(3, Ordering::Relaxed);
                return;
            }
            let _ = TAP.set(tap as usize);
            let source = CFMachPortCreateRunLoopSource(std::ptr::null(), tap, 0);
            CFRunLoopAddSource(CFRunLoopGetCurrent(), source, kCFRunLoopCommonModes);
            CGEventTapEnable(tap, true);
            STATE.store(1, Ordering::Relaxed);
            CFRunLoopRun();
        })
        .expect("spawn tap thread");
    thread::Builder::new()
        .name("keymew-secure".into())
        .spawn(|| {
            let mut last = false;
            loop {
                let on = DETECT_PASSWORDS.load(Ordering::Relaxed) && unsafe { IsSecureEventInputEnabled() };
                if on != last {
                    last = on;
                    send(Raw::Secure(on));
                }
                thread::sleep(Duration::from_millis(500));
            }
        })
        .expect("spawn secure-input thread");
    Arc::new(MacBackend)
}

/// Device-dependent modifier bits (NX_DEVICE*KEYMASK) tell left from right.
fn modifier_down(keycode: u16, flags: u64) -> Option<bool> {
    let bit = match keycode {
        0x38 => 0x0000_0002, // left shift
        0x3C => 0x0000_0004, // right shift
        0x3B => 0x0000_0001, // left control
        0x3E => 0x0000_2000, // right control
        0x3A => 0x0000_0020, // left option
        0x3D => 0x0000_0040, // right option
        0x37 => 0x0000_0008, // left command
        0x36 => 0x0000_0010, // right command
        0x3F => 0x0080_0000, // fn
        _ => return None,
    };
    Some(flags & bit != 0)
}

extern "C" fn tap_callback(_proxy: CGEventTapProxy, etype: u32, event: CGEventRef, _user: *mut c_void) -> CGEventRef {
    unsafe {
        match etype {
            EV_KEYDOWN | EV_KEYUP => {
                let kc = CGEventGetIntegerValueField(event, FIELD_KEYCODE) as u16;
                if let Some(code) = keymap::from_mac(kc) {
                    send(Raw::Key { code, raw: kc as u32, down: etype == EV_KEYDOWN });
                }
            }
            EV_FLAGS => {
                let kc = CGEventGetIntegerValueField(event, FIELD_KEYCODE) as u16;
                if let Some(code) = keymap::from_mac(kc) {
                    if kc == 0x39 {
                        // Caps Lock reports a toggle, not press/release: show a tap.
                        send(Raw::Key { code, raw: kc as u32, down: true });
                        send(Raw::Key { code, raw: kc as u32, down: false });
                    } else if let Some(down) = modifier_down(kc, CGEventGetFlags(event)) {
                        send(Raw::Key { code, raw: kc as u32, down });
                    }
                }
            }
            EV_LDOWN => send(Raw::Button { button: Button::Left, down: true }),
            EV_LUP => send(Raw::Button { button: Button::Left, down: false }),
            EV_RDOWN => send(Raw::Button { button: Button::Right, down: true }),
            EV_RUP => send(Raw::Button { button: Button::Right, down: false }),
            EV_ODOWN | EV_OUP => {
                if CGEventGetIntegerValueField(event, FIELD_MOUSE_BUTTON) == 2 {
                    send(Raw::Button { button: Button::Middle, down: etype == EV_ODOWN });
                }
            }
            EV_MOVED | EV_LDRAG | EV_RDRAG | EV_ODRAG => {
                let p = CGEventGetLocation(event);
                send(Raw::Pointer { x: p.x, y: p.y });
            }
            EV_SCROLL => {
                let d = CGEventGetIntegerValueField(event, FIELD_SCROLL_Y);
                if d != 0 {
                    send(Raw::Wheel { dy: -(d.signum() as i32) });
                }
            }
            EV_TAP_DISABLED_TIMEOUT | EV_TAP_DISABLED_USER => {
                if let Some(t) = TAP.get() {
                    CGEventTapEnable(*t as CFMachPortRef, true);
                }
            }
            _ => {}
        }
    }
    event
}

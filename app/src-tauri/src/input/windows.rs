//! Windows backend.
//!
//! * `WH_KEYBOARD_LL` / `WH_MOUSE_LL` hooks on a dedicated thread with its own
//!   message loop. The keyboard hook reads only the scan code, the "extended" flag
//!   and (for a few ambiguous keys) the virtual-key code. It never calls
//!   `ToUnicode`, so it never learns which character a key produces.
//! * A UI Automation focus watcher reports when the focused control is a password
//!   field (`IsPassword`), so the cat can hide key names there.
//!
//! Limitation: Windows does not deliver input to a non-elevated hook while an
//! elevated (administrator) window has focus, nor on the secure desktop (UAC,
//! Ctrl+Alt+Del, lock screen). The cat simply doesn't react there.

use super::{keymap, Backend, Button, Raw, Status};
use std::cell::RefCell;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::Sender;
use std::sync::{Arc, OnceLock};
use std::thread;

use windows::core::BOOL;
use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, WPARAM};
use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, CLSCTX_INPROC_SERVER, COINIT_MULTITHREADED};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::UI::Accessibility::{CUIAutomation, IUIAutomation, SetWinEventHook, HWINEVENTHOOK};
use windows::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, MapVirtualKeyW, MAPVK_VK_TO_VSC_EX};
use windows::Win32::UI::WindowsAndMessaging::{
    CallNextHookEx, DispatchMessageW, GetMessageW, KillTimer, SetTimer, SetWindowsHookExW, TranslateMessage,
    EVENT_OBJECT_FOCUS, EVENT_SYSTEM_FOREGROUND, HC_ACTION, KBDLLHOOKSTRUCT, LLKHF_EXTENDED, MSG, MSLLHOOKSTRUCT,
    WH_KEYBOARD_LL, WH_MOUSE_LL, WINEVENT_OUTOFCONTEXT, WINEVENT_SKIPOWNPROCESS, WM_KEYDOWN, WM_LBUTTONDOWN,
    WM_LBUTTONUP, WM_MBUTTONDOWN, WM_MBUTTONUP, WM_MOUSEMOVE, WM_MOUSEWHEEL, WM_RBUTTONDOWN, WM_RBUTTONUP,
    WM_SYSKEYDOWN,
};

static TX: OnceLock<Sender<Raw>> = OnceLock::new();
static DETECT_PASSWORDS: AtomicBool = AtomicBool::new(true);
static HOOKED: AtomicBool = AtomicBool::new(false);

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

struct WinBackend;

impl Backend for WinBackend {
    fn is_down(&self, raw: u32) -> Option<bool> {
        // High bit set = key is down right now.
        Some(unsafe { GetAsyncKeyState(raw as i32) } as u16 & 0x8000 != 0)
    }

    fn status(&self) -> Status {
        let ok = HOOKED.load(Ordering::Relaxed);
        Status {
            backend: "windows-hooks",
            state: if ok { "ok" } else { "unavailable" },
            detail: if ok { String::new() } else { "The keyboard hook could not be installed.".into() },
            secure_detection: "uia",
        }
    }
}

pub fn start(tx: Sender<Raw>) -> Arc<dyn Backend> {
    let _ = TX.set(tx);
    thread::Builder::new()
        .name("keymew-hooks".into())
        .spawn(|| unsafe {
            let hmod = GetModuleHandleW(None).ok();
            let kb = SetWindowsHookExW(WH_KEYBOARD_LL, Some(keyboard_proc), hmod.map(|m| m.into()), 0);
            let ms = SetWindowsHookExW(WH_MOUSE_LL, Some(mouse_proc), hmod.map(|m| m.into()), 0);
            HOOKED.store(kb.is_ok() && ms.is_ok(), Ordering::Relaxed);
            pump();
        })
        .expect("spawn hook thread");
    thread::Builder::new()
        .name("keymew-focus".into())
        .spawn(|| unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
            if let Ok(uia) = CoCreateInstance::<_, IUIAutomation>(&CUIAutomation, None, CLSCTX_INPROC_SERVER) {
                UIA.with(|u| *u.borrow_mut() = Some(uia));
            }
            let flags = WINEVENT_OUTOFCONTEXT | WINEVENT_SKIPOWNPROCESS;
            SetWinEventHook(EVENT_OBJECT_FOCUS, EVENT_OBJECT_FOCUS, None, Some(focus_proc), 0, 0, flags);
            SetWinEventHook(EVENT_SYSTEM_FOREGROUND, EVENT_SYSTEM_FOREGROUND, None, Some(focus_proc), 0, 0, flags);
            pump();
        })
        .expect("spawn focus thread");
    Arc::new(WinBackend)
}

unsafe fn pump() {
    let mut msg = MSG::default();
    while GetMessageW(&mut msg, None, 0, 0).as_bool() {
        let _ = TranslateMessage(&msg);
        DispatchMessageW(&msg);
    }
}

unsafe extern "system" fn keyboard_proc(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
    if code == HC_ACTION as i32 {
        let k = &*(lparam.0 as *const KBDLLHOOKSTRUCT);
        let msg = wparam.0 as u32;
        let down = msg == WM_KEYDOWN || msg == WM_SYSKEYDOWN;
        let mut extended = k.flags.0 & LLKHF_EXTENDED.0 != 0;
        let mut scan = k.scanCode;
        if scan == 0 {
            // Injected events may carry only a virtual-key code.
            let ex = MapVirtualKeyW(k.vkCode, MAPVK_VK_TO_VSC_EX);
            scan = ex & 0xFF;
            extended = ex & 0xFF00 == 0xE000;
        }
        if let Some(c) = keymap::from_windows(scan, extended, k.vkCode) {
            send(Raw::Key { code: c, raw: k.vkCode, down });
        }
    }
    CallNextHookEx(None, code, wparam, lparam)
}

unsafe extern "system" fn mouse_proc(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
    if code == HC_ACTION as i32 {
        let m = &*(lparam.0 as *const MSLLHOOKSTRUCT);
        match wparam.0 as u32 {
            WM_MOUSEMOVE => send(Raw::Pointer { x: m.pt.x as f64, y: m.pt.y as f64 }),
            WM_LBUTTONDOWN => send(Raw::Button { button: Button::Left, down: true }),
            WM_LBUTTONUP => send(Raw::Button { button: Button::Left, down: false }),
            WM_RBUTTONDOWN => send(Raw::Button { button: Button::Right, down: true }),
            WM_RBUTTONUP => send(Raw::Button { button: Button::Right, down: false }),
            WM_MBUTTONDOWN => send(Raw::Button { button: Button::Middle, down: true }),
            WM_MBUTTONUP => send(Raw::Button { button: Button::Middle, down: false }),
            WM_MOUSEWHEEL => {
                let delta = ((m.mouseData >> 16) & 0xFFFF) as u16 as i16 as i32;
                // Positive delta = wheel pushed away (scroll up).
                send(Raw::Wheel { dy: -delta.signum() });
            }
            _ => {}
        }
    }
    CallNextHookEx(None, code, wparam, lparam)
}

// ----------------------------------------------------------------- passwords

thread_local! {
    static UIA: RefCell<Option<IUIAutomation>> = const { RefCell::new(None) };
    static LAST: RefCell<Option<bool>> = const { RefCell::new(None) };
}

unsafe fn check_focus() {
    if !DETECT_PASSWORDS.load(Ordering::Relaxed) {
        return;
    }
    let is_password = UIA.with(|u| {
        u.borrow()
            .as_ref()
            .and_then(|uia| uia.GetFocusedElement().ok())
            .and_then(|el| el.CurrentIsPassword().ok())
            .map(|b: BOOL| b.as_bool())
            .unwrap_or(false)
    });
    let changed = LAST.with(|l| {
        let mut l = l.borrow_mut();
        let c = *l != Some(is_password);
        *l = Some(is_password);
        c
    });
    if changed {
        send(Raw::Secure(is_password));
    }
}

unsafe extern "system" fn focus_proc(
    _hook: HWINEVENTHOOK,
    _event: u32,
    _hwnd: HWND,
    _id_object: i32,
    _id_child: i32,
    _thread: u32,
    _time: u32,
) {
    check_focus();
    // Some apps finish moving focus a moment after the event: look again shortly.
    SetTimer(None, 0, 180, Some(recheck));
}

unsafe extern "system" fn recheck(_hwnd: HWND, _msg: u32, id: usize, _time: u32) {
    let _ = KillTimer(None, id);
    check_focus();
}

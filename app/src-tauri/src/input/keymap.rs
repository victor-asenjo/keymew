//! Physical key identities. Every platform backend translates its native key
//! number (Windows scan code, macOS virtual key code, Linux evdev code) into a W3C
//! `KeyboardEvent.code` string, which names a key *position*, never a character.
//! Nothing here can tell what text a key would produce in the active layout.

use serde::Deserialize;
use std::collections::HashMap;
use std::sync::OnceLock;

/// The shared layout file also used by the renderer (`packages/cat`).
const LAYOUT_JSON: &str = include_str!("../../../../packages/cat/src/layout.json");

#[derive(Deserialize)]
struct Layout {
    keys: Vec<Entry>,
    extra: Vec<Entry>,
}

#[derive(Deserialize)]
struct Entry {
    code: String,
    hand: String,
}

fn hands() -> &'static HashMap<String, &'static str> {
    static H: OnceLock<HashMap<String, &'static str>> = OnceLock::new();
    H.get_or_init(|| {
        let layout: Layout = serde_json::from_str(LAYOUT_JSON).expect("layout.json is valid");
        layout
            .keys
            .into_iter()
            .chain(layout.extra)
            .map(|e| {
                let h = match e.hand.as_str() {
                    "L" => "L",
                    "T" => "T",
                    _ => "R",
                };
                (e.code, h)
            })
            .collect()
    })
}

/// Which paw presses a key: "L", "R" or "T" (thumb: either paw).
pub fn hand(code: &str) -> &'static str {
    hands().get(code).copied().unwrap_or("R")
}

#[allow(dead_code)] // used by tests and some platforms
pub fn is_known(code: &str) -> bool {
    hands().contains_key(code)
}

/// PC scan code set 1 (also the Linux evdev numbering for codes 1..=88).
fn set1(scan: u32) -> Option<&'static str> {
    Some(match scan {
        0x01 => "Escape",
        0x02 => "Digit1",
        0x03 => "Digit2",
        0x04 => "Digit3",
        0x05 => "Digit4",
        0x06 => "Digit5",
        0x07 => "Digit6",
        0x08 => "Digit7",
        0x09 => "Digit8",
        0x0A => "Digit9",
        0x0B => "Digit0",
        0x0C => "Minus",
        0x0D => "Equal",
        0x0E => "Backspace",
        0x0F => "Tab",
        0x10 => "KeyQ",
        0x11 => "KeyW",
        0x12 => "KeyE",
        0x13 => "KeyR",
        0x14 => "KeyT",
        0x15 => "KeyY",
        0x16 => "KeyU",
        0x17 => "KeyI",
        0x18 => "KeyO",
        0x19 => "KeyP",
        0x1A => "BracketLeft",
        0x1B => "BracketRight",
        0x1C => "Enter",
        0x1D => "ControlLeft",
        0x1E => "KeyA",
        0x1F => "KeyS",
        0x20 => "KeyD",
        0x21 => "KeyF",
        0x22 => "KeyG",
        0x23 => "KeyH",
        0x24 => "KeyJ",
        0x25 => "KeyK",
        0x26 => "KeyL",
        0x27 => "Semicolon",
        0x28 => "Quote",
        0x29 => "Backquote",
        0x2A => "ShiftLeft",
        0x2B => "Backslash",
        0x2C => "KeyZ",
        0x2D => "KeyX",
        0x2E => "KeyC",
        0x2F => "KeyV",
        0x30 => "KeyB",
        0x31 => "KeyN",
        0x32 => "KeyM",
        0x33 => "Comma",
        0x34 => "Period",
        0x35 => "Slash",
        0x36 => "ShiftRight",
        0x37 => "NumpadMultiply",
        0x38 => "AltLeft",
        0x39 => "Space",
        0x3A => "CapsLock",
        0x3B => "F1",
        0x3C => "F2",
        0x3D => "F3",
        0x3E => "F4",
        0x3F => "F5",
        0x40 => "F6",
        0x41 => "F7",
        0x42 => "F8",
        0x43 => "F9",
        0x44 => "F10",
        0x45 => "NumLock",
        0x46 => "ScrollLock",
        0x47 => "Numpad7",
        0x48 => "Numpad8",
        0x49 => "Numpad9",
        0x4A => "NumpadSubtract",
        0x4B => "Numpad4",
        0x4C => "Numpad5",
        0x4D => "Numpad6",
        0x4E => "NumpadAdd",
        0x4F => "Numpad1",
        0x50 => "Numpad2",
        0x51 => "Numpad3",
        0x52 => "Numpad0",
        0x53 => "NumpadDecimal",
        0x56 => "IntlBackslash",
        0x57 => "F11",
        0x58 => "F12",
        _ => return None,
    })
}

/// Windows low-level keyboard hook: scan code + "extended" (E0 prefix) flag.
/// `vk` is only used for the few keys whose scan codes are ambiguous.
#[cfg_attr(not(windows), allow(dead_code))]
pub fn from_windows(scan: u32, extended: bool, vk: u32) -> Option<&'static str> {
    match vk {
        0x90 => return Some("NumLock"),
        0x13 => return Some("Pause"),
        0x2C => return Some("PrintScreen"),
        0xA1 => return Some("ShiftRight"),
        0xAD => return Some("AudioVolumeMute"),
        0xAE => return Some("AudioVolumeDown"),
        0xAF => return Some("AudioVolumeUp"),
        0xB0 => return Some("MediaTrackNext"),
        0xB1 => return Some("MediaTrackPrevious"),
        0xB3 => return Some("MediaPlayPause"),
        _ => {}
    }
    if !extended {
        return match scan {
            0x64 => Some("F13"),
            0x65 => Some("F14"),
            0x66 => Some("F15"),
            0x67 => Some("F16"),
            0x68 => Some("F17"),
            0x69 => Some("F18"),
            0x6A => Some("F19"),
            0x6B => Some("F20"),
            0x70 => Some("KanaMode"),
            0x73 => Some("IntlRo"),
            0x79 => Some("Convert"),
            0x7B => Some("NonConvert"),
            0x7D => Some("IntlYen"),
            0xF1 => Some("Lang2"),
            0xF2 => Some("Lang1"),
            _ => set1(scan),
        };
    }
    Some(match scan {
        0x1C => "NumpadEnter",
        0x1D => "ControlRight",
        0x35 => "NumpadDivide",
        0x37 => "PrintScreen",
        0x38 => "AltRight",
        0x47 => "Home",
        0x48 => "ArrowUp",
        0x49 => "PageUp",
        0x4B => "ArrowLeft",
        0x4D => "ArrowRight",
        0x4F => "End",
        0x50 => "ArrowDown",
        0x51 => "PageDown",
        0x52 => "Insert",
        0x53 => "Delete",
        0x5B => "MetaLeft",
        0x5C => "MetaRight",
        0x5D => "ContextMenu",
        0x36 => "ShiftRight",
        // 0x2A with E0 is a "fake shift" some keyboards send around navigation keys.
        _ => return None,
    })
}

/// Linux evdev key codes (`KEY_*` from linux/input-event-codes.h).
/// X11 keycodes are evdev + 8.
#[allow(dead_code)] // Linux only (and tests)
pub fn from_evdev(code: u16) -> Option<&'static str> {
    if (1..=88).contains(&code) && code != 84 && code != 85 {
        return set1(code as u32);
    }
    Some(match code {
        85 => "Lang1",
        89 => "IntlRo",
        92 => "Convert",
        94 => "NonConvert",
        96 => "NumpadEnter",
        97 => "ControlRight",
        98 => "NumpadDivide",
        99 => "PrintScreen",
        100 => "AltRight",
        102 => "Home",
        103 => "ArrowUp",
        104 => "PageUp",
        105 => "ArrowLeft",
        106 => "ArrowRight",
        107 => "End",
        108 => "ArrowDown",
        109 => "PageDown",
        110 => "Insert",
        111 => "Delete",
        113 => "AudioVolumeMute",
        114 => "AudioVolumeDown",
        115 => "AudioVolumeUp",
        117 => "NumpadEqual",
        119 => "Pause",
        121 => "NumpadComma",
        122 => "Lang1",
        123 => "Lang2",
        124 => "IntlYen",
        125 => "MetaLeft",
        126 => "MetaRight",
        127 => "ContextMenu",
        138 => "Help",
        163 => "MediaTrackNext",
        164 => "MediaPlayPause",
        165 => "MediaTrackPrevious",
        183 => "F13",
        184 => "F14",
        185 => "F15",
        186 => "F16",
        187 => "F17",
        188 => "F18",
        189 => "F19",
        190 => "F20",
        _ => return None,
    })
}

/// macOS virtual key codes (`kVK_*` from HIToolbox/Events.h). These are
/// positions on the ANSI/ISO key grid, independent of the input source.
#[allow(dead_code)] // macOS only (and tests)
pub fn from_mac(vk: u16) -> Option<&'static str> {
    Some(match vk {
        0x00 => "KeyA",
        0x01 => "KeyS",
        0x02 => "KeyD",
        0x03 => "KeyF",
        0x04 => "KeyH",
        0x05 => "KeyG",
        0x06 => "KeyZ",
        0x07 => "KeyX",
        0x08 => "KeyC",
        0x09 => "KeyV",
        0x0A => "IntlBackslash",
        0x0B => "KeyB",
        0x0C => "KeyQ",
        0x0D => "KeyW",
        0x0E => "KeyE",
        0x0F => "KeyR",
        0x10 => "KeyY",
        0x11 => "KeyT",
        0x12 => "Digit1",
        0x13 => "Digit2",
        0x14 => "Digit3",
        0x15 => "Digit4",
        0x16 => "Digit6",
        0x17 => "Digit5",
        0x18 => "Equal",
        0x19 => "Digit9",
        0x1A => "Digit7",
        0x1B => "Minus",
        0x1C => "Digit8",
        0x1D => "Digit0",
        0x1E => "BracketRight",
        0x1F => "KeyO",
        0x20 => "KeyU",
        0x21 => "BracketLeft",
        0x22 => "KeyI",
        0x23 => "KeyP",
        0x24 => "Enter",
        0x25 => "KeyL",
        0x26 => "KeyJ",
        0x27 => "Quote",
        0x28 => "KeyK",
        0x29 => "Semicolon",
        0x2A => "Backslash",
        0x2B => "Comma",
        0x2C => "Slash",
        0x2D => "KeyN",
        0x2E => "KeyM",
        0x2F => "Period",
        0x30 => "Tab",
        0x31 => "Space",
        0x32 => "Backquote",
        0x33 => "Backspace",
        0x35 => "Escape",
        0x36 => "MetaRight",
        0x37 => "MetaLeft",
        0x38 => "ShiftLeft",
        0x39 => "CapsLock",
        0x3A => "AltLeft",
        0x3B => "ControlLeft",
        0x3C => "ShiftRight",
        0x3D => "AltRight",
        0x3E => "ControlRight",
        0x3F => "Fn",
        0x40 => "F17",
        0x41 => "NumpadDecimal",
        0x43 => "NumpadMultiply",
        0x45 => "NumpadAdd",
        0x47 => "NumLock",
        0x48 => "AudioVolumeUp",
        0x49 => "AudioVolumeDown",
        0x4A => "AudioVolumeMute",
        0x4B => "NumpadDivide",
        0x4C => "NumpadEnter",
        0x4E => "NumpadSubtract",
        0x4F => "F18",
        0x50 => "F19",
        0x51 => "NumpadEqual",
        0x52 => "Numpad0",
        0x53 => "Numpad1",
        0x54 => "Numpad2",
        0x55 => "Numpad3",
        0x56 => "Numpad4",
        0x57 => "Numpad5",
        0x58 => "Numpad6",
        0x59 => "Numpad7",
        0x5A => "F20",
        0x5B => "Numpad8",
        0x5C => "Numpad9",
        0x5D => "IntlYen",
        0x5E => "IntlRo",
        0x5F => "NumpadComma",
        0x60 => "F5",
        0x61 => "F6",
        0x62 => "F7",
        0x63 => "F3",
        0x64 => "F8",
        0x65 => "F9",
        0x66 => "Lang2",
        0x67 => "F11",
        0x68 => "Lang1",
        0x69 => "F13",
        0x6A => "F16",
        0x6B => "F14",
        0x6D => "F10",
        0x6E => "ContextMenu",
        0x6F => "F12",
        0x71 => "F15",
        0x72 => "Insert",
        0x73 => "Home",
        0x74 => "PageUp",
        0x75 => "Delete",
        0x76 => "F4",
        0x77 => "End",
        0x78 => "F2",
        0x79 => "PageDown",
        0x7A => "F1",
        0x7B => "ArrowLeft",
        0x7C => "ArrowRight",
        0x7D => "ArrowDown",
        0x7E => "ArrowUp",
        _ => return None,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_platform_code_is_in_the_shared_layout() {
        for scan in 0..0x100u32 {
            for ext in [false, true] {
                if let Some(c) = from_windows(scan, ext, 0) {
                    assert!(is_known(c), "windows {scan:#x} ext={ext} -> {c} missing from layout.json");
                }
            }
        }
        for code in 0..0x200u16 {
            if let Some(c) = from_evdev(code) {
                assert!(is_known(c), "evdev {code} -> {c} missing from layout.json");
            }
        }
        for vk in 0..0x80u16 {
            if let Some(c) = from_mac(vk) {
                assert!(is_known(c), "mac {vk:#x} -> {c} missing from layout.json");
            }
        }
    }

    #[test]
    fn the_same_physical_key_has_the_same_code_on_every_platform() {
        assert_eq!(from_windows(0x1E, false, 0x41), Some("KeyA"));
        assert_eq!(from_evdev(30), Some("KeyA"));
        assert_eq!(from_mac(0x00), Some("KeyA"));
        assert_eq!(from_windows(0x4B, true, 0x25), Some("ArrowLeft"));
        assert_eq!(from_evdev(105), Some("ArrowLeft"));
        assert_eq!(from_mac(0x7B), Some("ArrowLeft"));
        assert_eq!(from_windows(0x1D, true, 0xA3), Some("ControlRight"));
        assert_eq!(from_evdev(97), Some("ControlRight"));
        assert_eq!(from_mac(0x3E), Some("ControlRight"));
    }

    #[test]
    fn hands_follow_touch_typing() {
        for c in ["KeyQ", "KeyA", "KeyZ", "KeyG", "ShiftLeft", "Escape", "Digit5"] {
            assert_eq!(hand(c), "L", "{c}");
        }
        for c in ["KeyY", "KeyJ", "KeyM", "Enter", "ArrowUp", "Digit6", "Numpad1"] {
            assert_eq!(hand(c), "R", "{c}");
        }
        assert_eq!(hand("Space"), "T");
        assert_eq!(hand("SomethingNew"), "R");
    }

    #[test]
    fn fake_shift_is_ignored() {
        assert_eq!(from_windows(0x2A, true, 0xA0), None);
    }
}

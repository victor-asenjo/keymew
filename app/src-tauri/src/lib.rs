//! Keymew desktop app: a transparent always-on-top cat window, a settings window,
//! a tray / menu-bar icon and global input hooks. No network code exists in this
//! crate and no network plugin is enabled (see docs/PRIVACY_ARCHITECTURE.md).

mod input;
mod settings;

use serde_json::{json, Value};
use settings::Settings;
use std::path::PathBuf;
use std::sync::atomic::Ordering;
use std::sync::mpsc::{channel, Sender};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;
use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{TrayIcon, TrayIconBuilder};
use tauri::{AppHandle, Emitter, LogicalSize, Manager, PhysicalPosition, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

/// The cat window's size at 100 % (logical pixels). Matches the scene's 400:340 aspect.
const BASE_W: f64 = 230.0;
const BASE_H: f64 = 196.0;

struct AppState {
    settings: Mutex<Settings>,
    dir: PathBuf,
    shared: Arc<input::Shared>,
    backend: Mutex<Option<Arc<dyn input::Backend>>>,
    passthrough: Mutex<bool>,
    lang: Mutex<&'static str>,
    tray: Mutex<Option<TrayIcon>>,
    shortcut_error: Mutex<Option<String>>,
    save_tx: Sender<()>,
}

// ----------------------------------------------------------------- strings

fn t(lang: &str, key: &str) -> &'static str {
    let es = lang == "es";
    match key {
        "settings" => if es { "Ajustes…" } else { "Settings…" },
        "privacy" => if es { "Modo privado" } else { "Privacy mode" },
        "lock" => if es { "Bloquear (los clics lo atraviesan)" } else { "Lock (clicks pass through)" },
        "hide" => if es { "Ocultar el gato" } else { "Hide the cat" },
        "show" => if es { "Mostrar el gato" } else { "Show the cat" },
        "quit" => if es { "Salir de Keymew" } else { "Quit Keymew" },
        "settings_title" => if es { "Keymew · Ajustes" } else { "Keymew · Settings" },
        _ => "",
    }
}

fn resolve_lang(pref: &str) -> &'static str {
    match pref {
        "es" => "es",
        "en" => "en",
        _ => {
            let sys = sys_locale::get_locale().unwrap_or_default().to_lowercase();
            if sys.starts_with("es") || sys.starts_with("ca") || sys.starts_with("gl") || sys.starts_with("eu") {
                "es"
            } else {
                "en"
            }
        }
    }
}

fn accel(letter: &str) -> String {
    if cfg!(target_os = "macos") {
        format!("Cmd+Alt+{letter}")
    } else {
        format!("Ctrl+Alt+{letter}")
    }
}

// ----------------------------------------------------------------- menus

fn build_menu(app: &AppHandle, s: &Settings, lang: &str) -> tauri::Result<Menu<tauri::Wry>> {
    let visible = app.get_webview_window("cat").and_then(|w| w.is_visible().ok()).unwrap_or(true);
    let settings = MenuItem::with_id(app, "settings", t(lang, "settings"), true, None::<&str>)?;
    let privacy = CheckMenuItem::with_id(app, "privacy", t(lang, "privacy"), true, s.privacy, Some(accel("P")))?;
    let lock = CheckMenuItem::with_id(app, "lock", t(lang, "lock"), true, s.click_through, Some(accel("L")))?;
    let toggle = MenuItem::with_id(app, "toggle", t(lang, if visible { "hide" } else { "show" }), true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", t(lang, "quit"), true, None::<&str>)?;
    let sep = PredefinedMenuItem::separator(app)?;
    let sep2 = PredefinedMenuItem::separator(app)?;
    Menu::with_items(app, &[&settings, &sep, &privacy, &lock, &toggle, &sep2, &quit])
}

fn refresh_tray(app: &AppHandle) {
    let state = app.state::<AppState>();
    let s = state.settings.lock().unwrap().clone();
    let lang = *state.lang.lock().unwrap();
    let tray = state.tray.lock().unwrap().clone();
    if let (Some(tray), Ok(menu)) = (tray, build_menu(app, &s, lang)) {
        let _ = tray.set_menu(Some(menu));
    }
}

fn on_menu(app: &AppHandle, id: &str) {
    match id {
        "settings" => open_settings_window(app),
        "privacy" => toggle_flag(app, "privacy"),
        "lock" => toggle_flag(app, "clickThrough"),
        "toggle" => {
            if let Some(w) = app.get_webview_window("cat") {
                if w.is_visible().unwrap_or(true) {
                    let _ = w.hide();
                } else {
                    let _ = w.show();
                }
            }
            refresh_tray(app);
        }
        "quit" => app.exit(0),
        _ => {}
    }
}

fn toggle_flag(app: &AppHandle, key: &str) {
    let state = app.state::<AppState>();
    let cur = serde_json::to_value(&*state.settings.lock().unwrap()).unwrap_or(Value::Null);
    let on = cur.get(key).and_then(Value::as_bool).unwrap_or(false);
    apply_patch(app, &json!({ key: !on }));
}

// ----------------------------------------------------------------- settings

fn apply_patch(app: &AppHandle, patch: &Value) -> Settings {
    let state = app.state::<AppState>();
    let (old, new) = {
        let mut s = state.settings.lock().unwrap();
        let old = s.clone();
        let new = old.merged(patch);
        *s = new.clone();
        (old, new)
    };
    apply_side_effects(app, &old, &new);
    let _ = state.save_tx.send(());
    let _ = app.emit("km-settings", &new);
    new
}

fn apply_side_effects(app: &AppHandle, old: &Settings, new: &Settings) {
    let state = app.state::<AppState>();
    state.shared.privacy.store(new.privacy, Ordering::Relaxed);
    state.shared.detect_passwords.store(new.detect_passwords, Ordering::Relaxed);
    if old.detect_passwords != new.detect_passwords {
        input::set_password_detection(new.detect_passwords);
    }
    if let Some(win) = app.get_webview_window("cat") {
        if (old.size - new.size).abs() > f64::EPSILON {
            resize_cat(&win, new.size);
        }
        if old.always_on_top != new.always_on_top {
            let _ = win.set_always_on_top(new.always_on_top);
        }
        if old.click_through != new.click_through {
            let _ = win.set_ignore_cursor_events(new.click_through);
            *state.passthrough.lock().unwrap() = new.click_through;
        }
        if new.position.is_none() && old.position.is_some() {
            place_default(&win);
        }
    }
    if old.autostart != new.autostart {
        let al = app.autolaunch();
        let _ = if new.autostart { al.enable() } else { al.disable() };
    }
    if old.language != new.language {
        *state.lang.lock().unwrap() = resolve_lang(&new.language);
        if let Some(w) = app.get_webview_window("settings") {
            let _ = w.set_title(t(resolve_lang(&new.language), "settings_title"));
        }
    }
    if old.privacy != new.privacy || old.click_through != new.click_through || old.language != new.language {
        refresh_tray(app);
    }
}

// ----------------------------------------------------------------- windows

fn resize_cat(win: &WebviewWindow, size: f64) {
    let (Ok(scale), Ok(old), Ok(pos)) = (win.scale_factor(), win.outer_size(), win.outer_position()) else { return };
    let (w, h) = (BASE_W * size, BASE_H * size);
    let _ = win.set_size(LogicalSize::new(w, h));
    // Keep the cat sitting on the same spot: anchor the bottom centre.
    let nx = pos.x + ((old.width as f64 - w * scale) / 2.0).round() as i32;
    let ny = pos.y + (old.height as f64 - h * scale).round() as i32;
    let _ = win.set_position(PhysicalPosition::new(nx, ny));
}

fn place_default(win: &WebviewWindow) {
    let Ok(Some(m)) = win.primary_monitor() else { return };
    place_on(win, &m, "br");
}

fn place_on(win: &WebviewWindow, m: &tauri::Monitor, corner: &str) {
    let Ok(size) = win.outer_size() else { return };
    let area = m.work_area();
    let margin = (16.0 * m.scale_factor()).round() as i32;
    let (ax, ay, aw, ah) = (area.position.x, area.position.y, area.size.width as i32, area.size.height as i32);
    let (w, h) = (size.width as i32, size.height as i32);
    let (x, y) = match corner {
        "tl" => (ax + margin, ay + margin),
        "tr" => (ax + aw - w - margin, ay + margin),
        "bl" => (ax + margin, ay + ah - h - margin),
        "center" => (ax + (aw - w) / 2, ay + (ah - h) / 2),
        _ => (ax + aw - w - margin, ay + ah - h - margin),
    };
    let _ = win.set_position(PhysicalPosition::new(x, y));
}

/// Is a saved position still on a connected display?
fn position_visible(win: &WebviewWindow, (x, y): (i32, i32)) -> bool {
    let Ok(size) = win.outer_size() else { return false };
    let (cx, cy) = (x + size.width as i32 / 2, y + size.height as i32 / 2);
    win.available_monitors().unwrap_or_default().iter().any(|m| {
        let p = m.position();
        let s = m.size();
        cx >= p.x && cy >= p.y && cx < p.x + s.width as i32 && cy < p.y + s.height as i32
    })
}

fn update_geom(app: &AppHandle) {
    let Some(win) = app.get_webview_window("cat") else { return };
    let (Ok(pos), Ok(scale), Ok(size)) = (win.inner_position(), win.scale_factor(), win.inner_size()) else { return };
    let state = app.state::<AppState>();
    *state.shared.geom.lock().unwrap() = input::Geom {
        x: pos.x as f64,
        y: pos.y as f64,
        scale,
        w: size.width as f64 / scale,
        h: size.height as f64 / scale,
    };
}

fn create_cat_window(app: &AppHandle, s: &Settings) -> tauri::Result<WebviewWindow> {
    let win = WebviewWindowBuilder::new(app, "cat", WebviewUrl::App("index.html".into()))
        .title("Keymew")
        .transparent(true)
        .decorations(false)
        .always_on_top(s.always_on_top)
        .visible_on_all_workspaces(true)
        .skip_taskbar(true)
        .resizable(false)
        .maximizable(false)
        .minimizable(false)
        .shadow(false)
        .focused(false)
        // Never take keyboard focus: patting or dragging the cat must not pull
        // focus away from the app you are typing in.
        .focusable(false)
        .inner_size(BASE_W * s.size, BASE_H * s.size)
        .visible(false);
    #[cfg(windows)]
    let win = win.additional_browser_args(WEBVIEW2_ARGS);
    let win = win.build()?;
    match s.position {
        Some(p) if position_visible(&win, p) => {
            let _ = win.set_position(PhysicalPosition::new(p.0, p.1));
        }
        _ => place_default(&win),
    }
    if s.click_through {
        let _ = win.set_ignore_cursor_events(true);
    }
    win.show()?;
    Ok(win)
}

fn open_settings_window(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("settings") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
        return;
    }
    let lang = *app.state::<AppState>().lang.lock().unwrap();
    let b = WebviewWindowBuilder::new(app, "settings", WebviewUrl::App("settings.html".into()))
        .title(t(lang, "settings_title"))
        .inner_size(600.0, 760.0)
        .min_inner_size(440.0, 520.0)
        .center()
        .focused(true);
    #[cfg(windows)]
    let b = b.additional_browser_args(WEBVIEW2_ARGS);
    let _ = b.build();
}

/// WebView2 switches: no SmartScreen lookups or Edge UI features for our local pages.
/// Both windows must share them (WebView2 requires identical arguments per user-data folder).
#[cfg(windows)]
const WEBVIEW2_ARGS: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection";

// ----------------------------------------------------------------- commands

#[tauri::command]
fn get_settings(state: State<AppState>) -> Settings {
    state.settings.lock().unwrap().clone()
}

#[tauri::command]
fn update_settings(app: AppHandle, patch: Value) -> Settings {
    apply_patch(&app, &patch)
}

#[tauri::command]
fn reset_settings(app: AppHandle) -> Settings {
    let defaults = serde_json::to_value(Settings::default()).unwrap_or(Value::Null);
    let mut patch = defaults;
    if let Value::Object(m) = &mut patch {
        m.insert("welcomed".into(), Value::Bool(true));
    }
    apply_patch(&app, &patch)
}

/// Let clicks pass through the transparent parts of the cat window.
#[tauri::command]
fn set_passthrough(app: AppHandle, state: State<AppState>, on: bool) {
    let locked = state.settings.lock().unwrap().click_through;
    let want = on || locked;
    let mut cur = state.passthrough.lock().unwrap();
    if *cur != want {
        if let Some(w) = app.get_webview_window("cat") {
            if w.set_ignore_cursor_events(want).is_ok() {
                *cur = want;
            }
        }
    }
}

#[tauri::command]
fn show_context_menu(app: AppHandle, window: WebviewWindow) {
    let state = app.state::<AppState>();
    let s = state.settings.lock().unwrap().clone();
    let lang = *state.lang.lock().unwrap();
    if let Ok(menu) = build_menu(&app, &s, lang) {
        let _ = window.popup_menu(&menu);
    }
}

#[tauri::command]
async fn open_settings(app: AppHandle) {
    open_settings_window(&app);
}

#[tauri::command]
fn quit(app: AppHandle) {
    app.exit(0);
}

#[tauri::command]
fn input_status(state: State<AppState>) -> Value {
    let st = state
        .backend
        .lock()
        .unwrap()
        .as_ref()
        .map(|b| b.status())
        .unwrap_or(input::Status { backend: "none", state: "limited", detail: "Starting…".into(), secure_detection: "none" });
    let shortcut_error = state.shortcut_error.lock().unwrap().clone();
    json!({ "input": st, "shortcutError": shortcut_error })
}

#[tauri::command]
fn open_permission_settings() {
    input::open_permission_settings();
}

#[tauri::command]
fn move_cat(app: AppHandle, place: String) {
    let Some(win) = app.get_webview_window("cat") else { return };
    let monitors = win.available_monitors().unwrap_or_default();
    if place == "next-display" && monitors.len() > 1 {
        let cur = win.current_monitor().ok().flatten();
        let idx = cur
            .and_then(|c| monitors.iter().position(|m| m.position() == c.position()))
            .unwrap_or(0);
        place_on(&win, &monitors[(idx + 1) % monitors.len()], "br");
    } else if let Ok(Some(m)) = win.current_monitor() {
        place_on(&win, &m, &place);
    }
}

#[tauri::command]
fn app_info(app: AppHandle) -> Value {
    json!({
        "version": app.package_info().version.to_string(),
        "os": std::env::consts::OS,
        "arch": std::env::consts::ARCH,
        "monitors": app.get_webview_window("cat").and_then(|w| w.available_monitors().ok()).map(|m| m.len()).unwrap_or(1),
    })
}

/// Start-up errors from the windows; printed only in builds run with KM_TRACE set.
#[tauri::command]
fn report_error(message: String) {
    if std::env::var_os("KM_TRACE").is_some() {
        eprintln!("webview error: {message}");
    }
}

/// The cat window tells us the language it resolved, and that it is ready.
/// Async on purpose: building a window from a sync command deadlocks the main thread on Windows.
#[tauri::command]
async fn cat_ready(app: AppHandle) {
    update_geom(&app);
    let state = app.state::<AppState>();
    let welcomed = state.settings.lock().unwrap().welcomed;
    if !welcomed {
        open_settings_window(&app);
    }
}

// ----------------------------------------------------------------- run

pub fn run() {
    #[cfg(target_os = "linux")]
    {
        // Wayland doesn't let apps place or raise their own windows; XWayland does.
        if std::env::var_os("GDK_BACKEND").is_none() {
            std::env::set_var("GDK_BACKEND", "x11");
        }
    }

    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| open_settings_window(app)))
        .plugin(tauri_plugin_autostart::init(MacosLauncher::LaunchAgent, Some(vec!["--autostart"])))
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, sc, ev| {
                    if ev.state() != ShortcutState::Pressed {
                        return;
                    }
                    if sc.key == Code::KeyP {
                        toggle_flag(app, "privacy");
                    } else if sc.key == Code::KeyL {
                        toggle_flag(app, "clickThrough");
                    }
                })
                .build(),
        )
        .invoke_handler(tauri::generate_handler![
            get_settings,
            update_settings,
            reset_settings,
            set_passthrough,
            show_context_menu,
            open_settings,
            quit,
            input_status,
            open_permission_settings,
            move_cat,
            app_info,
            cat_ready,
            report_error
        ])
        .setup(|app| {
            #[cfg(target_os = "macos")]
            app.set_activation_policy(tauri::ActivationPolicy::Accessory);

            let handle = app.handle().clone();
            let dir = app.path().app_config_dir()?;
            let s = settings::load(&dir);
            let shared = Arc::new(input::Shared::new(s.privacy, s.detect_passwords));

            // Debounced saver: write the settings file 400 ms after the last change.
            let (save_tx, save_rx) = channel::<()>();
            {
                let h = handle.clone();
                thread::spawn(move || {
                    while save_rx.recv().is_ok() {
                        while save_rx.recv_timeout(Duration::from_millis(400)).is_ok() {}
                        let state = h.state::<AppState>();
                        let snapshot = state.settings.lock().unwrap().clone();
                        let _ = settings::save(&state.dir, &snapshot);
                    }
                });
            }

            app.manage(AppState {
                settings: Mutex::new(s.clone()),
                dir,
                shared: shared.clone(),
                backend: Mutex::new(None),
                passthrough: Mutex::new(s.click_through),
                lang: Mutex::new(resolve_lang(&s.language)),
                tray: Mutex::new(None),
                shortcut_error: Mutex::new(None),
                save_tx,
            });

            let cat_win = create_cat_window(&handle, &s)?;
            #[cfg(debug_assertions)]
            if std::env::var_os("KM_DEVTOOLS").is_some() {
                cat_win.open_devtools();
            }
            let _ = &cat_win;
            update_geom(&handle);

            // Global input → cat window.
            let emitter = handle.clone();
            let backend = input::start(shared, move |batch| {
                let _ = emitter.emit_to("cat", "km-input", batch);
            });
            input::set_password_detection(s.detect_passwords);
            *app.state::<AppState>().backend.lock().unwrap() = Some(backend);

            // Tray / menu-bar icon.
            let lang = resolve_lang(&s.language);
            let menu = build_menu(&handle, &s, lang)?;
            let mut tb = TrayIconBuilder::with_id("keymew").tooltip("Keymew").menu(&menu).show_menu_on_left_click(true);
            if let Some(icon) = app.default_window_icon() {
                tb = tb.icon(icon.clone());
            }
            match tb.build(app) {
                Ok(tray) => *app.state::<AppState>().tray.lock().unwrap() = Some(tray),
                Err(e) => eprintln!("tray unavailable: {e}"),
            }
            app.on_menu_event(|app, ev| on_menu(app, ev.id().as_ref()));

            // Global shortcuts: privacy mode and lock.
            let mods = if cfg!(target_os = "macos") { Modifiers::SUPER | Modifiers::ALT } else { Modifiers::CONTROL | Modifiers::ALT };
            let gs = handle.global_shortcut();
            let mut errors = Vec::new();
            for code in [Code::KeyP, Code::KeyL] {
                if let Err(e) = gs.register(Shortcut::new(Some(mods), code)) {
                    errors.push(e.to_string());
                }
            }
            if !errors.is_empty() {
                *app.state::<AppState>().shortcut_error.lock().unwrap() = Some(errors.join("; "));
            }

            // Keep autostart in step with the setting (the OS entry may have been removed).
            let al = handle.autolaunch();
            if s.autostart != al.is_enabled().unwrap_or(false) {
                let _ = if s.autostart { al.enable() } else { al.disable() };
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() != "cat" {
                return;
            }
            match event {
                WindowEvent::Moved(pos) => {
                    let app = window.app_handle();
                    update_geom(app);
                    let state = app.state::<AppState>();
                    state.settings.lock().unwrap().position = Some((pos.x, pos.y));
                    let _ = state.save_tx.send(());
                }
                WindowEvent::ScaleFactorChanged { .. } | WindowEvent::Resized(_) => update_geom(window.app_handle()),
                _ => {}
            }
        })
        .build(tauri::generate_context!())
        .expect("error while building Keymew")
        .run(|app, event| {
            // Closing the settings window must not quit: the cat lives in the tray.
            if let tauri::RunEvent::ExitRequested { api, code, .. } = event {
                if code.is_none() && app.get_webview_window("cat").is_some() {
                    api.prevent_exit();
                }
            }
        });
}

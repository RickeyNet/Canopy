//! Canopy native shell. App logic lives in TypeScript (src/core); this file
//! registers plugins, stores AI API keys, runs the `claude` CLI, and handles the focus timer's
//! notifications and optional Windows media controls (windows_media.rs). Updates come from
//! GitHub Releases through the updater plugin (src/platform/updater.ts).

mod claude_code;
#[cfg(windows)]
mod windows_media;

use std::sync::Mutex;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager};
use tauri_plugin_notification::NotificationExt;

const KEY_SERVICE: &str = "skilltree";

/// One keychain entry per provider. "anthropic-api-key" is the name earlier versions used,
/// so a key saved by them is the Anthropic entry as it stands.
fn key_user(provider: &str) -> Result<String, String> {
    match provider {
        "anthropic" | "openai" | "xai" => Ok(format!("{provider}-api-key")),
        _ => Err("that provider has no API key".into()),
    }
}

fn entry(provider: &str) -> Result<keyring::Entry, String> {
    keyring::Entry::new(KEY_SERVICE, &key_user(provider)?).map_err(|e| e.to_string())
}

#[tauri::command]
fn set_api_key(provider: String, key: String) -> Result<(), String> {
    entry(&provider)?.set_password(&key).map_err(|e| e.to_string())
}

#[tauri::command]
fn get_api_key(provider: String) -> Result<Option<String>, String> {
    match entry(&provider)?.get_password() {
        Ok(k) => Ok(Some(k)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command]
fn delete_api_key(provider: String) -> Result<(), String> {
    match entry(&provider)?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}

/// A notification the focus timer shows at `at_ms` (Unix ms). Planned in TypeScript
/// (`plannedNotices` in src/core/focus.ts); `id` is stable so a reschedule never shows one twice.
#[derive(Clone, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct Notice {
    id: String,
    at_ms: u64,
    title: String,
    body: String,
}

/// Pending notices plus the ids already shown. Fired from a native thread because the
/// webview's timers are throttled while the window is minimised or hidden.
#[derive(Default)]
struct Clock {
    pending: Vec<Notice>,
    shown: Vec<String>,
}

fn now_ms() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
}

fn show(app: &AppHandle, n: &Notice) {
    #[cfg(debug_assertions)]
    eprintln!("[notify] {} at {} (due {}): {}", n.id, now_ms(), n.at_ms, n.title);
    let _ = app.notification().builder().title(&n.title).body(&n.body).show();
}

/// Take the notices whose time has come, oldest first, marking them shown.
fn take_due(clock: &mut Clock, now: u64) -> Vec<Notice> {
    let (due, rest): (Vec<_>, Vec<_>) = clock.pending.drain(..).partition(|n| n.at_ms <= now);
    clock.pending = rest;
    let due: Vec<_> = due.into_iter().filter(|n| !clock.shown.contains(&n.id)).collect();
    clock.shown.extend(due.iter().map(|n| n.id.clone()));
    // Ids only need remembering while their round can still be rescheduled.
    let len = clock.shown.len();
    if len > 64 {
        clock.shown.drain(..len - 64);
    }
    due
}

/// Replace the planned notifications: pause, stop and skip send an empty or shorter list.
/// One that is already due is shown, not dropped, so a reschedule racing its time can't lose it.
#[tauri::command]
fn schedule_notices(app: AppHandle, clock: tauri::State<'_, Mutex<Clock>>, notices: Vec<Notice>) {
    let due = {
        let mut c = clock.lock().unwrap();
        let due = take_due(&mut c, now_ms());
        c.pending = notices.into_iter().filter(|n| !c.shown.contains(&n.id)).collect();
        due
    };
    for n in &due {
        show(&app, n);
    }
}

/// Checks the wall clock twice a second, so sleep or a suspended process can't make it drift.
fn start_clock(app: AppHandle) {
    std::thread::spawn(move || loop {
        std::thread::sleep(Duration::from_millis(500));
        let due = take_due(&mut app.state::<Mutex<Clock>>().lock().unwrap(), now_ms());
        for n in &due {
            show(&app, n);
        }
    });
}

/// Windows 11 rounds window corners; the retro frame wants them square. Older Windows ignores the call.
#[tauri::command]
fn set_square_corners(window: tauri::WebviewWindow, square: bool) {
    #[cfg(windows)]
    {
        use std::ffi::c_void;
        #[link(name = "dwmapi")]
        unsafe extern "system" {
            fn DwmSetWindowAttribute(hwnd: *mut c_void, attribute: u32, value: *const c_void, size: u32) -> i32;
        }
        const DWMWA_WINDOW_CORNER_PREFERENCE: u32 = 33;
        // DWMWCP_DONOTROUND or DWMWCP_DEFAULT.
        let preference: u32 = u32::from(square);
        if let Ok(hwnd) = window.hwnd() {
            // SAFETY: a live window handle and a u32 of the size passed.
            unsafe {
                DwmSetWindowAttribute(hwnd.0, DWMWA_WINDOW_CORNER_PREFERENCE, (&raw const preference).cast(), 4);
            }
        }
    }
    #[cfg(not(windows))]
    let _ = (window, square);
}

/// The installer's shortcuts carry the bundle identifier as their AppUserModelID. The process must claim the same id
/// before it opens a window, or Windows treats the window and the pinned shortcut as two apps: the window gets a
/// button of its own, apart from the pin, and the pin's icon can go blank. Dev builds keep their own id.
fn set_app_id() {
    #[cfg(all(windows, not(debug_assertions)))]
    {
        #[link(name = "shell32")]
        unsafe extern "system" {
            fn SetCurrentProcessExplicitAppUserModelID(app_id: *const u16) -> i32;
        }
        let id: Vec<u16> = "com.skilltree.app".encode_utf16().chain([0]).collect();
        // SAFETY: a NUL-terminated UTF-16 string that outlives the call.
        unsafe {
            SetCurrentProcessExplicitAppUserModelID(id.as_ptr());
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    set_app_id();
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .manage(Mutex::new(Clock::default()))
        .setup(|app| {
            start_clock(app.handle().clone());
            // The window starts with the retro frame; the webview switches it if the setting says otherwise.
            if let Some(window) = app.get_webview_window("main") {
                set_square_corners(window, true);
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            set_api_key,
            get_api_key,
            delete_api_key,
            schedule_notices,
            set_square_corners,
            #[cfg(windows)]
            windows_media::windows_media,
            claude_code::claude_code_complete
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
    #[test]
    fn the_anthropic_entry_keeps_the_name_saved_keys_are_under() {
        assert_eq!(super::key_user("anthropic").unwrap(), "anthropic-api-key");
        assert_eq!(super::key_user("openai").unwrap(), "openai-api-key");
        assert!(super::key_user("claude-code").is_err());
    }
}

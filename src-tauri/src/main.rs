#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod alert;
mod i18n;
mod db;
mod menu;
mod runner;

use std::sync::Arc;

use runner::AppState;
use tauri::{Emitter, Manager, RunEvent, State};
use tauri_plugin_window_state::{StateFlags, WindowExt};

type S<'a> = State<'a, Arc<AppState>>;

#[tauri::command]
fn list_buttons(state: S) -> Result<Vec<db::Button>, String> {
    db::list(&state.db.lock().unwrap())
}

#[tauri::command]
fn create_button(state: S, input: db::ButtonInput) -> Result<db::Button, String> {
    db::create(&state.db.lock().unwrap(), input)
}

#[tauri::command]
fn update_button(state: S, id: i64, input: db::ButtonInput) -> Result<db::Button, String> {
    db::update(&state.db.lock().unwrap(), id, input)
}

#[tauri::command]
fn delete_button(state: S, id: i64) -> Result<(), String> {
    state.stop(id)?;
    db::delete(&state.db.lock().unwrap(), id)
}

#[tauri::command]
fn reorder_buttons(state: S, ids: Vec<i64>) -> Result<(), String> {
    db::reorder(&state.db.lock().unwrap(), &ids)
}

#[tauri::command]
fn run_button(state: S, id: i64) -> Result<String, String> {
    state.inner().run(id)
}

#[tauri::command]
fn stop_button(state: S, id: i64) -> Result<(), String> {
    state.stop(id)
}

#[tauri::command]
fn running_buttons(state: S) -> Vec<i64> {
    state.running()
}

#[tauri::command]
fn update_menu(app: tauri::AppHandle, selected: bool, running: bool, command: bool, has_url: bool) {
    // A running command app can't be run again. If it has an address, 'Open' opens just that address.
    let opens = !command || (running && has_url);
    menu::set_text(&app, "run", if opens { i18n::t("열기", "Open") } else { i18n::t("실행", "Run") });
    menu::set_enabled(&app, &[
        ("info", selected),
        ("run", selected && !(command && running && !has_url)),
        ("delete", selected),
        ("stop", selected && running),
        ("log", selected && command),
    ]);
}

/// Open the macOS Character Viewer (emoji picker). The chosen character goes into the focused field.
#[tauri::command]
fn show_character_palette(app: tauri::AppHandle) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    app.run_on_main_thread(|| {
        use objc2::MainThreadMarker;
        use objc2_app_kit::NSApplication;
        if let Some(mtm) = MainThreadMarker::new() {
            NSApplication::sharedApplication(mtm).orderFrontCharacterPalette(None);
        }
    })
    .map_err(|e| e.to_string())?;
    Ok(())
}

/// Delete confirmation. Shown on the main thread; waits for the answer.
#[tauri::command]
async fn confirm_delete(app: tauri::AppHandle, name: String, running: bool, icon: Option<Vec<u8>>) -> Result<bool, String> {
    let (tx, rx) = std::sync::mpsc::channel();
    app.run_on_main_thread(move || {
        let _ = tx.send(alert::confirm_delete(&name, running, icon.as_deref()));
    })
    .map_err(|e| e.to_string())?;
    rx.recv().map_err(|e| e.to_string())
}

/// Error and notice alert. True if the default button (action) was pressed.
#[tauri::command]
async fn show_alert(app: tauri::AppHandle, title: String, message: String, action: Option<String>, icon: Option<Vec<u8>>) -> Result<bool, String> {
    let (tx, rx) = std::sync::mpsc::channel();
    app.run_on_main_thread(move || {
        let _ = tx.send(alert::show(&title, &message, action.as_deref(), icon.as_deref()));
    })
    .map_err(|e| e.to_string())?;
    rx.recv().map_err(|e| e.to_string())
}

/// macOS major version. The UI uses it to pick the system control generation (capsules from 26, etc.).
#[tauri::command]
fn macos_major() -> u32 {
    std::process::Command::new("/usr/bin/sw_vers")
        .arg("-productVersion")
        .output()
        .ok()
        .and_then(|o| String::from_utf8(o.stdout).ok())
        .and_then(|v| v.trim().split('.').next().and_then(|m| m.parse().ok()))
        .unwrap_or(0)
}

/// UI language (ko, en). The webview reads it before the first render.
#[tauri::command]
fn ui_language() -> &'static str {
    i18n::code()
}

/// Whether the working folder still exists, so the info sheet shows the same warning however it was opened.
#[tauri::command]
fn folder_exists(path: String) -> bool {
    path.is_empty() || std::path::Path::new(&path).is_dir()
}

#[tauri::command]
fn open_log(state: S, id: i64) -> Result<(), String> {
    state.open_last_log(id)
}

fn main() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_window_state::Builder::default().with_state_flags(StateFlags::all() & !StateFlags::VISIBLE).build())
        .menu(menu::build)
        .on_menu_event(|app, event| {
            // Items the app handles are passed to the UI. macOS handles system items (copy, quit, etc.).
            let _ = app.emit("menu", event.id().0.as_str());
        })
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&dir)?;
            let conn = db::open(&dir.join("app-desk.sqlite3"))?;
            app.manage(AppState::new(conn, dir.join("logs")));
            // The window is created hidden; restore the last size and position first, then show it,
            // so that it does not appear at the default size and then jump.
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.restore_state(StateFlags::all() & !StateFlags::VISIBLE);
                window.show()?;
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            list_buttons,
            create_button,
            update_button,
            delete_button,
            reorder_buttons,
            run_button,
            stop_button,
            running_buttons,
            open_log,
            update_menu,
            show_character_palette,
            confirm_delete,
            show_alert,
            macos_major,
            folder_exists,
            ui_language
        ])
        .build(tauri::generate_context!())
        .expect("failed to start App desk");

    app.run(|handle, event| {
        match event {
            // Commands started by App desk are stopped together with it.
            RunEvent::Exit => handle.state::<Arc<AppState>>().stop_all(),
            // Clicking the Dock icon shows the closed window again.
            RunEvent::Reopen { has_visible_windows: false, .. } => {
                if let Some(w) = handle.get_webview_window("main") {
                    let _ = w.show();
                    let _ = w.set_focus();
                }
            }
            RunEvent::WindowEvent { label, event: tauri::WindowEvent::CloseRequested { api, .. }, .. } if label == "main" => {
                // Like macOS apps, closing the window keeps the app, and the commands it started keep running.
                api.prevent_close();
                if let Some(w) = handle.get_webview_window("main") {
                    let _ = w.hide();
                }
            }
            _ => {}
        }
    });
}

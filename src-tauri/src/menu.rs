//! macOS menu bar. Item names and shortcuts follow macOS conventions, in Korean or English per the UI language (i18n.rs).

use tauri::menu::{AboutMetadata, Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::{AppHandle, Runtime};

use crate::i18n::t;

pub fn build<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<Menu<R>> {
    let sep = || PredefinedMenuItem::separator(app);
    let item = |id: &str, text: &str, accel: Option<&str>| MenuItem::with_id(app, id, text, true, accel);
    // Items that need a selected app start disabled. The UI enables them with update_menu.
    let target = |id: &str, text: &str, accel: Option<&str>| MenuItem::with_id(app, id, text, false, accel);

    let about = AboutMetadata {
        name: Some(t("앱데스크", "App desk").into()),
        // In the About window version comes first and short_version (build number) in parentheses: 'Version 0.1.0(1)'.
        version: Some(app.package_info().version.to_string()),
        short_version: Some("1".into()),
        comments: if crate::i18n::korean() { Some("App desk".into()) } else { None },
        copyright: Some("Copyright © 2026 yhk1038. All rights reserved.".into()),
        ..Default::default()
    };

    let app_menu = Submenu::with_items(app, t("앱데스크", "App desk"), true, &[
        &PredefinedMenuItem::about(app, Some(t("앱데스크에 관하여", "About App desk")), Some(about))?,
        &sep()?,
        &PredefinedMenuItem::services(app, Some(t("서비스", "Services")))?,
        &sep()?,
        &PredefinedMenuItem::hide(app, Some(t("앱데스크 가리기", "Hide App desk")))?,
        &PredefinedMenuItem::hide_others(app, Some(t("기타 가리기", "Hide Others")))?,
        &PredefinedMenuItem::show_all(app, Some(t("모두 보기", "Show All")))?,
        &sep()?,
        &PredefinedMenuItem::quit(app, Some(t("앱데스크 종료", "Quit App desk")))?,
    ])?;

    let file = Submenu::with_items(app, t("파일", "File"), true, &[
        &item("new", t("새 앱…", "New App…"), Some("CmdOrCtrl+N"))?,
        &sep()?,
        &target("run", t("실행", "Run"), Some("CmdOrCtrl+O"))?,
        &target("stop", t("중지", "Stop"), Some("CmdOrCtrl+."))?,
        &target("log", t("마지막 로그 보기", "Show Last Log"), Some("CmdOrCtrl+L"))?,
        &sep()?,
        &target("info", t("정보 가져오기", "Get Info"), Some("CmdOrCtrl+I"))?,
        &sep()?,
        &target("delete", t("앱 삭제…", "Delete App…"), Some("CmdOrCtrl+Backspace"))?,
        &sep()?,
        &PredefinedMenuItem::close_window(app, Some(t("윈도우 닫기", "Close Window")))?,
    ])?;

    let edit = Submenu::with_items(app, t("편집", "Edit"), true, &[
        &PredefinedMenuItem::undo(app, Some(t("실행 취소", "Undo")))?,
        &PredefinedMenuItem::redo(app, Some(t("실행 복귀", "Redo")))?,
        &sep()?,
        &PredefinedMenuItem::cut(app, Some(t("오려두기", "Cut")))?,
        &PredefinedMenuItem::copy(app, Some(t("복사하기", "Copy")))?,
        &PredefinedMenuItem::paste(app, Some(t("붙여넣기", "Paste")))?,
        &PredefinedMenuItem::select_all(app, Some(t("전체 선택", "Select All")))?,
        &sep()?,
        &item("find", t("찾기", "Find"), Some("CmdOrCtrl+F"))?,
    ])?;

    let view = Submenu::with_items(app, t("보기", "View"), true, &[
        &item("arrange", t("순서 편집", "Edit Order"), Some("CmdOrCtrl+E"))?,
        &sep()?,
        &PredefinedMenuItem::fullscreen(app, Some(t("전체 화면 시작", "Enter Full Screen")))?,
    ])?;

    let window = Submenu::with_items(app, t("윈도우", "Window"), true, &[
        &PredefinedMenuItem::minimize(app, Some(t("최소화", "Minimize")))?,
        &PredefinedMenuItem::maximize(app, Some(t("확대/축소", "Zoom")))?,
    ])?;
    #[cfg(target_os = "macos")]
    window.set_as_windows_menu_for_nsapp()?;

    // macOS puts a search field at the top of the Help menu.
    let help = Submenu::with_items(app, t("도움말", "Help"), true, &[&item("help", t("앱데스크 도움말", "App desk Help"), Some("CmdOrCtrl+Shift+/"))?])?;
    #[cfg(target_os = "macos")]
    help.set_as_help_menu_for_nsapp()?;

    Menu::with_items(app, &[&app_menu, &file, &edit, &view, &window, &help])
}

/// Rename a menu item ('Run' or 'Open' depending on the selected app).
pub fn set_text<R: Runtime>(app: &AppHandle<R>, id: &str, text: &str) {
    let Some(menu) = app.menu() else { return };
    let Ok(items) = menu.items() else { return };
    for sub in items.iter().filter_map(|i| i.as_submenu()) {
        if let Some(item) = sub.get(id).and_then(|i| i.as_menuitem().cloned()) {
            let _ = item.set_text(text);
        }
    }
}

/// Enable or disable menu items to match the selection.
pub fn set_enabled<R: Runtime>(app: &AppHandle<R>, states: &[(&str, bool)]) {
    let Some(menu) = app.menu() else { return };
    let Ok(items) = menu.items() else { return };
    for sub in items.iter().filter_map(|i| i.as_submenu()) {
        for (id, on) in states {
            if let Some(item) = sub.get(*id).and_then(|i| i.as_menuitem().cloned()) {
                let _ = item.set_enabled(*on);
            }
        }
    }
}

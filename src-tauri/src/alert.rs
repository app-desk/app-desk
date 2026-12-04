//! Confirmation for irreversible actions. Shows a macOS alert (NSAlert) directly.
//! The delete button has red text (destructive action); Return and Esc both go to Cancel.

#[cfg(target_os = "macos")]
use crate::i18n::t;

#[cfg(target_os = "macos")]
pub fn confirm_delete(name: &str, running: bool, icon: Option<&[u8]>) -> bool {
    use objc2::MainThreadMarker;
    use objc2_app_kit::{NSAlert, NSAlertFirstButtonReturn, NSAlertStyle};
    use objc2_foundation::NSString;

    let Some(mtm) = MainThreadMarker::new() else { return false };
    let alert = NSAlert::new(mtm);
    alert.setAlertStyle(NSAlertStyle::Warning);
    alert.setMessageText(&NSString::from_str(&if crate::i18n::korean() {
        format!("“{name}” 앱을 삭제하겠습니까?")
    } else {
        format!("Are you sure you want to delete “{name}”?")
    }));
    alert.setInformativeText(&NSString::from_str(if running {
        t("실행 중인 명령도 중지됩니다. 이 동작은 실행 취소할 수 없습니다.", "Its running command will also be stopped. You can’t undo this action.")
    } else {
        t("이 동작은 실행 취소할 수 없습니다.", "You can’t undo this action.")
    }));
    set_icon(&alert, icon);
    // The first button added becomes the default button (Return) at the right end.
    let cancel = alert.addButtonWithTitle(&NSString::from_str(t("취소", "Cancel")));
    cancel.setKeyEquivalent(&NSString::from_str("\r"));
    let delete = alert.addButtonWithTitle(&NSString::from_str(t("삭제", "Delete")));
    delete.setHasDestructiveAction(true);
    // A button can have only one key equivalent. Esc is intercepted only while the alert is up, and presses Cancel.
    let monitor = escape_presses(cancel.clone());
    let response = alert.runModal();
    if let Some(m) = monitor {
        unsafe { objc2_app_kit::NSEvent::removeMonitor(&m) };
    }
    response == NSAlertFirstButtonReturn + 1
}

#[cfg(target_os = "macos")]
fn escape_presses(button: objc2::rc::Retained<objc2_app_kit::NSButton>) -> Option<objc2::rc::Retained<objc2::runtime::AnyObject>> {
    use block2::RcBlock;
    use objc2_app_kit::{NSEvent, NSEventMask};
    use std::ptr::NonNull;

    const ESCAPE: u16 = 53;
    let handler = RcBlock::new(move |event: NonNull<NSEvent>| -> *mut NSEvent {
        if unsafe { event.as_ref() }.keyCode() == ESCAPE {
            unsafe { button.performClick(None) };
            return std::ptr::null_mut();
        }
        event.as_ptr()
    });
    unsafe { NSEvent::addLocalMonitorForEventsMatchingMask_handler(NSEventMask::KeyDown, &handler) }
}

/// Error and notice alert. With `action`, the right default button performs it and 'OK' is added on the left.
/// True if the default button (action) was pressed.
#[cfg(target_os = "macos")]
pub fn show(title: &str, message: &str, action: Option<&str>, icon: Option<&[u8]>) -> bool {
    use objc2::MainThreadMarker;
    use objc2_app_kit::{NSAlert, NSAlertFirstButtonReturn, NSAlertStyle};
    use objc2_foundation::NSString;

    let Some(mtm) = MainThreadMarker::new() else { return false };
    let alert = NSAlert::new(mtm);
    alert.setAlertStyle(NSAlertStyle::Warning);
    alert.setMessageText(&NSString::from_str(title));
    alert.setInformativeText(&NSString::from_str(message));
    set_icon(&alert, icon);
    // As in Finder's "original item can't be found" alert, 'OK' is the default button on the right (Return),
    // and the action that goes to fix it is the secondary button on the left. Esc is 'OK' too.
    let ok = alert.addButtonWithTitle(&NSString::from_str(t("확인", "OK")));
    if let Some(label) = action {
        alert.addButtonWithTitle(&NSString::from_str(label));
    }
    let monitor = escape_presses(ok.clone());
    let response = alert.runModal();
    if let Some(m) = monitor {
        unsafe { objc2_app_kit::NSEvent::removeMonitor(&m) };
    }
    action.is_some() && response == NSAlertFirstButtonReturn + 1
}

#[cfg(not(target_os = "macos"))]
pub fn show(_title: &str, _message: &str, _action: Option<&str>, _icon: Option<&[u8]>) -> bool {
    false
}

#[cfg(not(target_os = "macos"))]
pub fn confirm_delete(_name: &str, _running: bool, _icon: Option<&[u8]>) -> bool {
    false
}

/// To show which app it concerns, use that app's tile (badged with App desk, drawn as PNG by the webview) as the large icon.
/// If there is no image or it can't be read, macOS shows the App desk icon by default.
#[cfg(target_os = "macos")]
fn set_icon(alert: &objc2_app_kit::NSAlert, png: Option<&[u8]>) {
    use objc2::AllocAnyThread;
    use objc2_app_kit::NSImage;
    use objc2_foundation::{NSData, NSSize};
    let Some(png) = png else { return };
    let data = NSData::with_bytes(png);
    if let Some(image) = NSImage::initWithData(NSImage::alloc(), &data) {
        image.setSize(NSSize::new(64.0, 64.0));
        unsafe { alert.setIcon(Some(&image)) };
    }
}

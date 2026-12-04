//! UI language. Among the bundle's localizations (ko, en), macOS picks the one matching the user's language settings
//! (`NSBundle.preferredLocalizations`). Menus, alerts, error messages, and the webview all follow this value.
//! Anything other than Korean is shown in English.

use std::sync::OnceLock;

static KOREAN: OnceLock<bool> = OnceLock::new();

/// Whether the UI language is Korean.
pub fn korean() -> bool {
    *KOREAN.get_or_init(detect)
}

/// Language code told to the webview.
pub fn code() -> &'static str {
    if korean() { "ko" } else { "en" }
}

/// Of the Korean and English strings, the one matching the UI language.
pub fn t<'a>(ko: &'a str, en: &'a str) -> &'a str {
    if korean() { ko } else { en }
}

#[cfg(target_os = "macos")]
fn detect() -> bool {
    use objc2_foundation::NSBundle;
    let preferred = NSBundle::mainBundle().preferredLocalizations();
    match preferred.firstObject() {
        Some(first) => first.to_string().starts_with("ko"),
        // Run outside a bundle (executing the dev binary directly): look at the system settings.
        None => std::env::var("LANG").map(|l| l.starts_with("ko")).unwrap_or(false),
    }
}

#[cfg(not(target_os = "macos"))]
fn detect() -> bool {
    std::env::var("LANG").map(|l| l.starts_with("ko")).unwrap_or(false)
}

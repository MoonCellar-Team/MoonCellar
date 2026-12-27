use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    App, AppHandle, Manager, Window, WindowEvent,
};

pub const MAIN_WINDOW_LABEL: &str = "main";
pub const TRAY_ID: &str = "mooncellar-tray";

const MENU_SHOW_ID: &str = "tray-show";
const MENU_HIDE_ID: &str = "tray-hide";
const MENU_QUIT_ID: &str = "tray-quit";

pub struct TrayState {
    available: AtomicBool,
    close_to_tray: AtomicBool,
    exiting: AtomicBool,
}

impl Default for TrayState {
    fn default() -> Self {
        Self {
            available: AtomicBool::new(false),
            close_to_tray: AtomicBool::new(false),
            exiting: AtomicBool::new(false),
        }
    }
}

#[allow(dead_code)]
impl TrayState {
    pub fn is_available(&self) -> bool {
        self.available.load(Ordering::Acquire)
    }

    pub fn set_available(&self, value: bool) {
        self.available.store(value, Ordering::Release);
    }

    pub fn close_to_tray(&self) -> bool {
        self.close_to_tray.load(Ordering::Acquire)
    }

    pub fn set_close_to_tray(&self, value: bool) {
        self.close_to_tray.store(value, Ordering::Release);
    }

    pub fn mark_exiting(&self) {
        self.exiting.store(true, Ordering::Release);
    }

    pub fn should_hide_on_close(&self) -> bool {
        !self.exiting.load(Ordering::Acquire)
            && self.available.load(Ordering::Acquire)
            && self.close_to_tray.load(Ordering::Acquire)
    }
}

pub fn has_background_flag<I, S>(args: I) -> bool
where
    I: IntoIterator<Item = S>,
    S: AsRef<str>,
{
    args.into_iter().any(|arg| {
        matches!(
            arg.as_ref(),
            "--background" | "--minimized" | "--tray" | "-m"
        )
    })
}

pub fn start_in_background() -> bool {
    has_background_flag(std::env::args().skip(1))
}

pub fn show_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(MAIN_WINDOW_LABEL) {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

pub fn hide_main_window(app: &AppHandle) -> bool {
    if let Some(window) = app.get_webview_window(MAIN_WINDOW_LABEL) {
        return window.hide().is_ok();
    }
    false
}

pub fn toggle_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(MAIN_WINDOW_LABEL) {
        let visible = window.is_visible().unwrap_or(false);
        let minimized = window.is_minimized().unwrap_or(false);
        if visible && !minimized {
            let _ = window.hide();
        } else {
            let _ = window.unminimize();
            let _ = window.show();
            let _ = window.set_focus();
        }
    }
}

pub fn request_quit(app: &AppHandle) {
    app.state::<TrayState>().mark_exiting();
    app.exit(0);
}

fn build_menu(app: &AppHandle) -> tauri::Result<Menu<tauri::Wry>> {
    let menu = Menu::new(app)?;
    let show_item = MenuItem::with_id(app, MENU_SHOW_ID, "Show window", true, None::<&str>)?;
    let hide_item = MenuItem::with_id(app, MENU_HIDE_ID, "Hide to tray", true, None::<&str>)?;
    let sep_quit = PredefinedMenuItem::separator(app)?;
    let quit_item = MenuItem::with_id(app, MENU_QUIT_ID, "Quit", true, None::<&str>)?;

    menu.append(&show_item)?;
    menu.append(&hide_item)?;
    menu.append(&sep_quit)?;
    menu.append(&quit_item)?;
    Ok(menu)
}

fn build_tray(app: &App) -> tauri::Result<()> {
    let menu = build_menu(app.handle())?;

    let mut builder = TrayIconBuilder::with_id(TRAY_ID)
        .tooltip(app.package_info().name.clone())
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            MENU_SHOW_ID => show_main_window(app),
            MENU_HIDE_ID => {
                let _ = hide_main_window(app);
            }
            MENU_QUIT_ID => request_quit(app),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                toggle_main_window(tray.app_handle());
            }
        });

    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }

    builder.build(app)?;
    Ok(())
}

pub fn setup(app: &App) -> bool {
    let state = app.state::<TrayState>();
    match build_tray(app) {
        Ok(()) => {
            state.set_available(true);
            if start_in_background() {
                let _ = hide_main_window(app.handle());
            } else {
                show_main_window(app.handle());
            }
            true
        }
        Err(err) => {
            eprintln!("system tray unavailable: {err}");
            state.set_available(false);
            show_main_window(app.handle());
            false
        }
    }
}

pub fn handle_window_event(window: &Window, event: &WindowEvent) {
    if window.label() != MAIN_WINDOW_LABEL {
        return;
    }
    match event {
        WindowEvent::CloseRequested { api, .. } => {
            let state = window.app_handle().state::<TrayState>();
            if state.should_hide_on_close() {
                api.prevent_close();
                let _ = window.hide();
            } else {
                state.mark_exiting();
            }
        }
        WindowEvent::Destroyed => {
            let state = window.app_handle().state::<TrayState>();
            if !state.should_hide_on_close() {
                state.mark_exiting();
                window.app_handle().exit(0);
            }
        }
        _ => {}
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hide_on_close_requires_available_enabled_and_not_exiting() {
        let state = TrayState::default();
        assert!(!state.should_hide_on_close());

        state.set_available(true);
        assert!(!state.should_hide_on_close());

        state.set_close_to_tray(true);
        assert!(state.should_hide_on_close());

        state.set_close_to_tray(false);
        assert!(!state.should_hide_on_close());

        state.set_close_to_tray(true);
        state.mark_exiting();
        assert!(!state.should_hide_on_close());
    }

    #[test]
    fn recognizes_background_cli_flags() {
        assert!(has_background_flag(["--background"]));
        assert!(has_background_flag(["--minimized"]));
        assert!(has_background_flag(["--tray"]));
        assert!(has_background_flag(["-m"]));
        assert!(has_background_flag(["--foo", "--tray"]));
        assert!(!has_background_flag(["--help", "other"]));
        assert!(!has_background_flag(Vec::<&str>::new()));
    }
}

mod gamepad;
pub mod host_env;
#[cfg(not(any(target_os = "android", target_os = "ios")))]
mod tray;

#[tauri::command]
fn ping(name: &str) -> String {
    format!("Привет от Rust-ядра, {name}!")
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .setup(|app| {
            #[cfg(not(any(target_os = "android", target_os = "ios")))]
            tray::setup(app);
            gamepad::spawn(app.handle().clone());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![ping]);

    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    let builder = builder
        .manage(tray::TrayState::default())
        .on_window_event(|window, event| {
            tray::handle_window_event(window, event);
        });

    builder
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

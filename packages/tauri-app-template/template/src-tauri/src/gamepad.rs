#[cfg(not(mobile))]
pub fn spawn(app: tauri::AppHandle) {
    use gilrs::{Axis, Button, EventType, Gilrs};
    use std::time::{Duration, Instant};
    use tauri::{Emitter, Manager};

    let is_main_visible = |app: &tauri::AppHandle| -> bool {
        app.get_webview_window("main")
            .and_then(|w| w.is_visible().ok())
            .unwrap_or(false)
    };

    std::thread::spawn(move || {
        let mut gilrs = match Gilrs::new() {
            Ok(g) => g,
            Err(_) => return,
        };

        let emit_connected = |g: &Gilrs| {
            let name = g
                .gamepads()
                .find(|(_, pad)| pad.is_connected())
                .map(|(_, pad)| pad.name().to_string());
            let _ = app.emit("mc-gamepad-device", name);
        };
        emit_connected(&gilrs);

        let mut last_dir: Option<&'static str> = None;
        let mut last_dir_at = Instant::now();

        loop {
            let visible = is_main_visible(&app);
            while let Some(ev) = gilrs.next_event() {
                match ev.event {
                    EventType::Connected | EventType::Disconnected => {
                        emit_connected(&gilrs);
                    }
                    EventType::ButtonPressed(btn, _) => {
                        if !visible {
                            continue;
                        }
                        let action = match btn {
                            Button::South => Some("confirm"),
                            Button::East => Some("back"),
                            Button::LeftTrigger => Some("prev_tab"),
                            Button::RightTrigger => Some("next_tab"),
                            _ => None,
                        };
                        if let Some(a) = action {
                            let _ = app.emit("mc-gamepad", a);
                        }
                    }
                    _ => {}
                }
            }

            if !visible {
                last_dir = None;
                std::thread::sleep(Duration::from_millis(100));
                continue;
            }

            let mut cur_dir: Option<&'static str> = None;
            for (_, pad) in gilrs.gamepads() {
                if !pad.is_connected() {
                    continue;
                }
                if pad.is_pressed(Button::DPadUp) {
                    cur_dir = Some("up");
                    break;
                }
                if pad.is_pressed(Button::DPadDown) {
                    cur_dir = Some("down");
                    break;
                }
                if pad.is_pressed(Button::DPadLeft) {
                    cur_dir = Some("left");
                    break;
                }
                if pad.is_pressed(Button::DPadRight) {
                    cur_dir = Some("right");
                    break;
                }

                let dx = pad.value(Axis::DPadX);
                let dy = pad.value(Axis::DPadY);
                if dy > 0.5 {
                    cur_dir = Some("up");
                    break;
                }
                if dy < -0.5 {
                    cur_dir = Some("down");
                    break;
                }
                if dx < -0.5 {
                    cur_dir = Some("left");
                    break;
                }
                if dx > 0.5 {
                    cur_dir = Some("right");
                    break;
                }

                let lx = pad.value(Axis::LeftStickX);
                let ly = pad.value(Axis::LeftStickY);
                if ly.abs() > lx.abs() {
                    if ly > 0.55 {
                        cur_dir = Some("up");
                        break;
                    }
                    if ly < -0.55 {
                        cur_dir = Some("down");
                        break;
                    }
                } else {
                    if lx < -0.55 {
                        cur_dir = Some("left");
                        break;
                    }
                    if lx > 0.55 {
                        cur_dir = Some("right");
                        break;
                    }
                }
            }

            if let Some(dir) = cur_dir {
                let repeat_ms = if last_dir == Some(dir) { 180 } else { 0 };
                if last_dir != Some(dir) || last_dir_at.elapsed() >= Duration::from_millis(repeat_ms)
                {
                    last_dir = Some(dir);
                    last_dir_at = Instant::now();
                    let _ = app.emit("mc-gamepad", dir);
                }
            } else {
                last_dir = None;
            }

            std::thread::sleep(Duration::from_millis(16));
        }
    });
}

#[cfg(mobile)]
pub fn spawn(_app: tauri::AppHandle) {}

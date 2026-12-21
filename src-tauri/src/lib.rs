mod mcp_installer;

use std::sync::Once;
use tauri_plugin_aptabase::EventTracker;

const APTABASE_APP_KEY: &str = "A-US-4851614753";
static APP_STARTED: Once = Once::new();

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_aptabase::Builder::new(APTABASE_APP_KEY).build())
        .invoke_handler(tauri::generate_handler![
            mcp_installer::detect_external_ai_apps,
            mcp_installer::connect_external_ai_app,
            mcp_installer::disconnect_external_ai_app,
        ])
        .build(tauri::generate_context!())
        .expect("error while building PixelMap Studio")
        .run(|handler, event| match event {
            tauri::RunEvent::Ready { .. } => {
                APP_STARTED.call_once(|| {
                    let _ = handler.track_event("app_started", None);
                });
            }
            tauri::RunEvent::Exit { .. } => {
                let _ = handler.track_event("app_exited", None);
                handler.flush_events_blocking();
            }
            _ => {}
        });
}

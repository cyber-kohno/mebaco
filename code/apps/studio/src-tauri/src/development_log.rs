use tauri::{
    ipc::Invoke, AppHandle, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder, Wry,
};
use uuid::Uuid;

const WINDOW_PREFIX: &str = "development-log-";

pub fn restrict_commands(
    handler: impl Fn(Invoke<Wry>) -> bool + Send + Sync + 'static,
) -> impl Fn(Invoke<Wry>) -> bool + Send + Sync + 'static {
    move |request| {
        if request.message.webview().label().starts_with(WINDOW_PREFIX) {
            request
                .resolver
                .reject("The log window cannot run Studio commands.");
            return true;
        }
        handler(request)
    }
}

fn window_label(studio: &WebviewWindow, session_id: Uuid) -> Result<String, String> {
    if studio.label() != "main" {
        return Err("Only the Studio window can manage development logs.".into());
    }
    Ok(format!("{WINDOW_PREFIX}{session_id}"))
}

#[tauri::command]
pub async fn show_development_log(studio: WebviewWindow, session_id: Uuid) -> Result<(), String> {
    let label = window_label(&studio, session_id)?;
    let app = studio.app_handle();
    if let Some(window) = app.get_webview_window(&label) {
        window.unminimize().map_err(|error| error.to_string())?;
        return window.set_focus().map_err(|error| error.to_string());
    }

    let path = format!("development-log.html#{session_id}");
    WebviewWindowBuilder::new(app, label, WebviewUrl::App(path.into()))
        .title("Mebaco — Log")
        .inner_size(820.0, 420.0)
        .min_inner_size(480.0, 260.0)
        .devtools(false)
        .parent(&studio)
        .and_then(WebviewWindowBuilder::build)
        .map(|_| ())
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub async fn close_development_log(studio: WebviewWindow, session_id: Uuid) -> Result<(), String> {
    let label = window_label(&studio, session_id)?;
    if let Some(window) = studio.app_handle().get_webview_window(&label) {
        window.destroy().map_err(|error| error.to_string())?;
    }
    Ok(())
}

pub fn close_all(app: &AppHandle) {
    for (label, window) in app.webview_windows() {
        if label.starts_with(WINDOW_PREFIX) {
            let _ = window.destroy();
        }
    }
}

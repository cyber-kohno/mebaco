use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, EventTarget};
use webview2_com::{
    take_pwstr, DevToolsProtocolEventReceivedEventHandler,
    Microsoft::Web::WebView2::Win32::ICoreWebView2Controller,
};
use windows::core::{w, Result};

#[derive(Clone, Deserialize, Serialize)]
struct Entry {
    level: String,
    text: String,
}

#[derive(Deserialize)]
struct LogEvent {
    entry: Entry,
}

pub fn forward_browser_diagnostics(
    controller: ICoreWebView2Controller,
    app: AppHandle,
) -> Result<()> {
    let handler = DevToolsProtocolEventReceivedEventHandler::create(Box::new(move |_, args| {
        let Some(args) = args else { return Ok(()) };
        let mut json = Default::default();
        unsafe { args.ParameterObjectAsJson(&mut json)? };
        if let Ok(LogEvent { mut entry }) = serde_json::from_str(&take_pwstr(json)) {
            if matches!(entry.level.as_str(), "warning" | "error") {
                entry.text = entry.text.chars().take(2000).collect();
                let _ = app.emit_to(
                    EventTarget::webview("main"),
                    "mebaco://development/browser-diagnostic",
                    entry,
                );
            }
        }
        Ok(())
    }));

    unsafe {
        let webview = controller.CoreWebView2()?;
        let receiver = webview.GetDevToolsProtocolEventReceiver(w!("Log.entryAdded"))?;
        // The event registration lives as long as the main WebView.
        receiver.add_DevToolsProtocolEventReceived(&handler, &mut 0)?;
        webview.CallDevToolsProtocolMethod(w!("Log.enable"), w!("{}"), None)
    }
}

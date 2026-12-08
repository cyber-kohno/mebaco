#[cfg(not(feature = "bundle-runner"))]
use tauri::{webview::PageLoadEvent, Manager};

#[cfg(all(windows, feature = "bundle-runner"))]
mod bundle_data;
mod bundle_executable;
#[cfg(all(windows, bundle_runner_template, not(feature = "bundle-runner")))]
mod bundle_icon;
#[cfg(feature = "bundle-runner")]
mod bundle_runner;
#[cfg(all(windows, feature = "bundle-runner"))]
mod bundle_shortcut;
#[cfg(not(feature = "bundle-runner"))]
mod client_launch;
#[cfg(not(feature = "bundle-runner"))]
mod development_log;
#[cfg(not(feature = "bundle-runner"))]
mod edit_history;
mod http_server;
#[cfg(not(feature = "bundle-runner"))]
mod mcp;
#[cfg(not(feature = "bundle-runner"))]
mod product_info;
mod resource;
mod storage;
#[cfg(all(windows, not(feature = "bundle-runner")))]
mod webview_diagnostics;
#[cfg(windows)]
mod webview_shortcuts;
#[cfg(any(windows, not(feature = "bundle-runner")))]
mod windows_shortcut;

#[cfg(feature = "bundle-runner")]
pub use bundle_runner::run as run_bundle;

#[cfg(not(feature = "bundle-runner"))]
fn app_window_title() -> String {
    format!("Mebaco v{}", env!("CARGO_PKG_VERSION"))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
#[cfg(not(feature = "bundle-runner"))]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_process::init())
        .manage(edit_history::EditHistory::default())
        .manage(resource::ResourceSessions::default())
        .manage(http_server::HttpServers::default())
        .manage(mcp::McpSessions::default())
        .invoke_handler(development_log::restrict_commands(
            tauri::generate_handler![
                development_log::show_development_log,
                development_log::close_development_log,
                http_server::http_server_start,
                http_server::http_server_stop,
                http_server::http_server_status,
                http_server::http_server_respond,
                http_server::http_server_issue_token,
                http_server::http_server_token_status,
                http_server::http_server_revoke_token,
                product_info::get_product_info,
                bundle_executable::bundle_executable_save,
                bundle_executable::bundle_executable_prepare_icon,
                client_launch::client_get_startup_launch_request,
                client_launch::client_create_launcher_shortcut,
                edit_history::edit_history_record,
                edit_history::edit_history_undo,
                edit_history::edit_history_redo,
                edit_history::edit_history_clear,
                edit_history::edit_history_status,
                edit_history::edit_history_create_checkpoint,
                edit_history::edit_history_get_checkpoint,
                edit_history::edit_history_finish_checkpoint,
                edit_history::edit_history_commit_checkpoint,
                mcp::session::mcp_start_session,
                mcp::session::mcp_stop_session,
                mcp::session::mcp_update_session_dirty,
                mcp::session::mcp_probe_session,
                mcp::session::mcp_diagnostics,
                mcp::bridge::mcp_respond,
                resource::resource_create_session,
                resource::resource_mount_asset,
                resource::resource_dispose_session,
                resource::resource_validate_path,
                resource::resource_exists,
                resource::resource_list,
                resource::resource_glob,
                resource::resource_rename_file,
                resource::resource_copy_file,
                resource::resource_create_dir,
                resource::resource_create_file,
                resource::resource_delete_file,
                resource::resource_read_text,
                resource::resource_write_text,
                resource::resource_open_sqlite,
                resource::resource_query_sqlite,
                resource::resource_execute_sqlite,
                resource::resource_begin_sqlite_transaction,
                resource::resource_query_sqlite_transaction,
                resource::resource_execute_sqlite_transaction,
                resource::resource_commit_sqlite_transaction,
                resource::resource_rollback_sqlite_transaction,
                storage::storage_get,
                storage::storage_set,
            ],
        ))
        .on_window_event(|window, event| {
            if matches!(event, tauri::WindowEvent::Destroyed) {
                if window.label() == "main" {
                    development_log::close_all(window.app_handle());
                }
                window
                    .state::<http_server::HttpServers>()
                    .stop_webview(window.label());
            }
        })
        .on_page_load(|webview, payload| {
            if matches!(payload.event(), PageLoadEvent::Started) {
                if webview.label() == "main" {
                    development_log::close_all(webview.app_handle());
                }
                webview
                    .state::<http_server::HttpServers>()
                    .stop_webview(webview.label());
            }
            if webview.label() == "main" && matches!(payload.event(), PageLoadEvent::Finished) {
                let main_window = webview.window();
                let _ = main_window.set_title(&app_window_title());
                let _ = main_window.show();
                let _ = main_window.set_focus();

                if let Some(splashscreen) =
                    main_window.app_handle().get_webview_window("splashscreen")
                {
                    let _ = splashscreen.close();
                }
            }
        })
        .setup(|app| {
            #[cfg(windows)]
            if let Some(window) = app.get_webview_window("main") {
                let handle = app.handle().clone();
                window.with_webview(move |webview| {
                    if let Err(error) =
                        webview_shortcuts::disable_browser_reload(webview.controller())
                    {
                        log::error!("Failed to disable WebView2 reload shortcuts: {error}");
                    }
                    if let Err(error) = webview_diagnostics::forward_browser_diagnostics(
                        webview.controller(),
                        handle,
                    ) {
                        log::error!("Failed to subscribe to WebView2 browser diagnostics: {error}");
                    }
                })?;
            }

            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

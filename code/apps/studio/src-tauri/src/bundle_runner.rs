#[cfg(windows)]
pub fn run() {
    use crate::bundle_executable::window_icon;
    use crate::{bundle_data, bundle_shortcut, http_server, resource, webview_shortcuts};
    use tauri::{Manager, WebviewWindowBuilder};
    use windows::core::PCWSTR;
    use windows::Win32::System::LibraryLoader::GetModuleHandleW;

    let mut context = tauri::generate_context!("standalone/tauri.conf.json");
    context.set_default_window_icon(None);
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .manage(resource::ResourceSessions::default())
        .manage(http_server::HttpServers::default())
        .invoke_handler(tauri::generate_handler![
            bundle_data::bundle_archive,
            bundle_data::bundle_profile,
            bundle_data::bundle_save_resource_path,
            bundle_data::bundle_change_data_folder,
            bundle_shortcut::bundle_startup_launch,
            bundle_shortcut::bundle_create_launcher_shortcut,
            http_server::http_server_start,
            http_server::http_server_stop,
            http_server::http_server_status,
            http_server::http_server_respond,
            http_server::http_server_issue_token,
            http_server::http_server_token_status,
            http_server::http_server_revoke_token,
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
            bundle_data::storage_get,
            bundle_data::storage_set,
        ])
        .on_window_event(|window, event| {
            if matches!(event, tauri::WindowEvent::Destroyed) {
                window
                    .state::<http_server::HttpServers>()
                    .stop_webview(window.label());
            }
        })
        .on_page_load(|webview, payload| {
            if matches!(payload.event(), tauri::webview::PageLoadEvent::Started) {
                webview
                    .state::<http_server::HttpServers>()
                    .stop_webview(webview.label());
            }
        })
        .setup(|app| {
            let startup = bundle_data::BundleData::initialize(app.handle());
            let window = WebviewWindowBuilder::from_config(app, &app.config().app.windows[0])?;
            let window = match &startup {
                Ok(data) => window.data_directory(data.webview_folder()),
                Err(_) => window.incognito(true),
            };
            app.manage(startup);
            let window = window.build()?;
            let module = unsafe { GetModuleHandleW(PCWSTR::null()) };
            if let (Ok(hwnd), Ok(module)) = (window.hwnd(), module) {
                if let Some(icons) = window_icon::apply(hwnd, module) {
                    app.manage(icons);
                }
            }
            window.with_webview(|webview| {
                if let Err(error) = webview_shortcuts::disable_browser_reload(webview.controller())
                {
                    log::error!("Failed to disable WebView2 reload shortcuts: {error}");
                }
            })?;
            Ok(())
        })
        .run(context)
        .expect("error while running the application");
}

#[cfg(not(windows))]
pub fn run() {
    eprintln!("The Bundle runner is available on Windows x64.");
}

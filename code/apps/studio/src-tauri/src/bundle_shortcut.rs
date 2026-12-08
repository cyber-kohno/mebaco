use crate::windows_shortcut;
use serde::Serialize;
use std::{ffi::OsString, path::PathBuf};
use tauri::AppHandle;
use tauri_plugin_fs::FsExt;

const LAUNCH_FLAG: &str = "--bundle-launch";

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ShortcutLaunch {
    bundle_id: String,
    launcher_id: String,
}

fn parse_launch(arguments: impl IntoIterator<Item = OsString>) -> Option<ShortcutLaunch> {
    let [flag, bundle_id, launcher_id]: [OsString; 3] =
        arguments.into_iter().collect::<Vec<_>>().try_into().ok()?;
    if flag != LAUNCH_FLAG {
        return None;
    }
    Some(ShortcutLaunch {
        bundle_id: bundle_id.into_string().ok()?,
        launcher_id: launcher_id.into_string().ok()?,
    })
}

#[tauri::command]
pub(crate) fn bundle_startup_launch() -> Option<ShortcutLaunch> {
    parse_launch(std::env::args_os().skip(1))
}

#[tauri::command]
pub(crate) async fn bundle_create_launcher_shortcut(
    app: AppHandle,
    destination_path: PathBuf,
    description: String,
    bundle_id: String,
    launcher_id: String,
) -> Result<(), String> {
    if !app.fs_scope().is_allowed(&destination_path) {
        return Err("Select a shortcut path in the save dialog.".into());
    }
    if uuid::Uuid::parse_str(&bundle_id).is_err()
        || launcher_id.is_empty()
        || launcher_id.len() > 256
        || launcher_id.chars().any(char::is_control)
        || description.contains('\0')
    {
        return Err("The Launcher shortcut information is invalid.".into());
    }

    let arguments = format!(
        "{LAUNCH_FLAG} {} {}",
        windows_shortcut::quote_windows_argument(&bundle_id),
        windows_shortcut::quote_windows_argument(&launcher_id),
    );
    tauri::async_runtime::spawn_blocking(move || {
        windows_shortcut::create(&destination_path, &description, &arguments, false)
    })
    .await
    .map_err(|error| format!("The shortcut task could not be completed: {error}"))?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn shortcut_startup_requires_a_bundle_and_launcher() {
        let request =
            parse_launch([LAUNCH_FLAG, "bundle", "launcher"].map(OsString::from)).unwrap();
        assert_eq!(request.bundle_id, "bundle");
        assert_eq!(request.launcher_id, "launcher");
        assert!(parse_launch([LAUNCH_FLAG, "bundle"].map(OsString::from)).is_none());
        assert!(
            parse_launch(["--client-launch", "bundle", "launcher"].map(OsString::from)).is_none()
        );
    }
}

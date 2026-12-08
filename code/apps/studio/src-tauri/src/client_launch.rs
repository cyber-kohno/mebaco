use crate::windows_shortcut::quote_windows_argument;
use serde::{Deserialize, Serialize};
use std::ffi::OsString;

const CLIENT_LAUNCH_FLAG: &str = "--client-launch";

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ClientLaunchRequest {
    pub workspace_id: String,
    pub installation_id: String,
    pub bundle_id: String,
    pub launcher_id: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateShortcutRequest {
    pub destination_path: String,
    pub description: String,
    pub launch: ClientLaunchRequest,
}

fn parse_startup_request<I>(arguments: I) -> Option<ClientLaunchRequest>
where
    I: IntoIterator<Item = OsString>,
{
    let mut arguments = arguments.into_iter();
    while let Some(argument) = arguments.next() {
        if argument != CLIENT_LAUNCH_FLAG {
            continue;
        }
        return Some(ClientLaunchRequest {
            workspace_id: arguments.next()?.into_string().ok()?,
            installation_id: arguments.next()?.into_string().ok()?,
            bundle_id: arguments.next()?.into_string().ok()?,
            launcher_id: arguments.next()?.into_string().ok()?,
        });
    }
    None
}

fn validate_reference(value: &str, label: &str) -> Result<(), String> {
    if value.is_empty() || value.len() > 256 || value.chars().any(char::is_control) {
        return Err(format!("The {label} is invalid."));
    }
    Ok(())
}

fn validate_launch_request(request: &ClientLaunchRequest) -> Result<(), String> {
    if request.workspace_id != "default" {
        return Err("The requested client workspace is not available.".to_string());
    }
    validate_reference(&request.installation_id, "installation ID")?;
    validate_reference(&request.bundle_id, "Bundle ID")?;
    validate_reference(&request.launcher_id, "Launcher ID")
}

fn shortcut_arguments(request: &ClientLaunchRequest) -> String {
    [
        CLIENT_LAUNCH_FLAG.to_string(),
        quote_windows_argument(&request.workspace_id),
        quote_windows_argument(&request.installation_id),
        quote_windows_argument(&request.bundle_id),
        quote_windows_argument(&request.launcher_id),
    ]
    .join(" ")
}

#[cfg(windows)]
fn create_windows_shortcut(request: CreateShortcutRequest) -> Result<(), String> {
    validate_launch_request(&request.launch)?;
    crate::windows_shortcut::create(
        std::path::Path::new(&request.destination_path),
        &request.description,
        &shortcut_arguments(&request.launch),
        true,
    )
}

#[cfg(not(windows))]
fn create_windows_shortcut(_request: CreateShortcutRequest) -> Result<(), String> {
    Err("Windows shortcuts can only be created on Windows.".to_string())
}

#[tauri::command]
pub fn client_get_startup_launch_request() -> Option<ClientLaunchRequest> {
    parse_startup_request(std::env::args_os().skip(1))
        .filter(|request| validate_launch_request(request).is_ok())
}

#[tauri::command]
pub async fn client_create_launcher_shortcut(request: CreateShortcutRequest) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || create_windows_shortcut(request))
        .await
        .map_err(|error| format!("The shortcut task could not be completed: {error}"))?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_client_launch_arguments() {
        let request = parse_startup_request([
            OsString::from("--unrelated"),
            OsString::from(CLIENT_LAUNCH_FLAG),
            OsString::from("default"),
            OsString::from("installation-id"),
            OsString::from("bundle-id"),
            OsString::from("launcher-id"),
        ])
        .unwrap();

        assert_eq!(request.workspace_id, "default");
        assert_eq!(request.installation_id, "installation-id");
        assert_eq!(request.bundle_id, "bundle-id");
        assert_eq!(request.launcher_id, "launcher-id");
    }

    #[test]
    fn rejects_incomplete_client_launch_arguments() {
        assert!(parse_startup_request([
            OsString::from(CLIENT_LAUNCH_FLAG),
            OsString::from("default"),
        ])
        .is_none());
    }

    #[test]
    fn quotes_windows_arguments() {
        assert_eq!(quote_windows_argument("plain"), "\"plain\"");
        assert_eq!(quote_windows_argument("a b"), "\"a b\"");
        assert_eq!(quote_windows_argument("a\\\"b"), "\"a\\\\\\\"b\"");
        assert_eq!(quote_windows_argument("tail\\"), "\"tail\\\\\"");
    }

    #[cfg(windows)]
    #[test]
    fn creates_a_windows_shortcut_file() {
        use std::time::{SystemTime, UNIX_EPOCH};

        let unique = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let directory = std::env::temp_dir().join(format!(
            "mebaco-shortcut-test-{}-{unique}",
            std::process::id()
        ));
        std::fs::create_dir(&directory).unwrap();
        let destination = directory.join("launcher.lnk");

        create_windows_shortcut(CreateShortcutRequest {
            destination_path: destination.to_string_lossy().into_owned(),
            description: "Mebaco shortcut test".to_string(),
            launch: ClientLaunchRequest {
                workspace_id: "default".to_string(),
                installation_id: "installation-id".to_string(),
                bundle_id: "bundle-id".to_string(),
                launcher_id: "launcher-id".to_string(),
            },
        })
        .unwrap();

        assert!(destination.is_file());
        std::fs::remove_file(destination).unwrap();
        std::fs::remove_dir(directory).unwrap();
    }
}

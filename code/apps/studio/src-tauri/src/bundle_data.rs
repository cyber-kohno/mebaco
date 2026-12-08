use crate::bundle_executable::replace_file;
use serde::{de::DeserializeOwned, Deserialize, Serialize};
use std::{
    collections::BTreeMap,
    fs::{self, File, OpenOptions},
    os::windows::fs::OpenOptionsExt,
    path::{Path, PathBuf},
    thread,
    time::{Duration, Instant},
};
use tauri::{AppHandle, Manager, State};
use tauri_plugin_fs::FsExt;

#[derive(Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Settings {
    resource_paths: BTreeMap<String, String>,
}

pub(crate) struct BundleData {
    id: String,
    archive: Vec<u8>,
    home: PathBuf,
}

pub(crate) type Startup = Result<BundleData, String>;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Profile {
    bundle_id: String,
    data_folder: PathBuf,
    resource_paths: BTreeMap<String, String>,
}

fn read_json<T: DeserializeOwned>(path: &Path) -> Result<Option<T>, String> {
    match fs::read(path) {
        Ok(bytes) => serde_json::from_slice(&bytes)
            .map(Some)
            .map_err(|error| error.to_string()),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(error) => Err(error.to_string()),
    }
}

fn write_json(path: &Path, value: &impl Serialize) -> Result<(), String> {
    let bytes = serde_json::to_vec_pretty(value).map_err(|error| error.to_string())?;
    replace_file(path, |temporary| {
        fs::write(temporary, bytes).map_err(|error| error.to_string())
    })
}

fn storage_file(folder: &Path) -> PathBuf {
    folder.join("storage/key-value.json")
}

fn lock_data(home: &Path) -> Result<File, String> {
    const ERROR_SHARING_VIOLATION: i32 = 32;
    let started = Instant::now();
    let lock_path = home.join("session.lock");
    loop {
        match OpenOptions::new()
            .write(true)
            .create(true)
            .truncate(false)
            .share_mode(0)
            .open(&lock_path)
        {
            Ok(lock) => return Ok(lock),
            Err(error)
                if error.raw_os_error() == Some(ERROR_SHARING_VIOLATION)
                    && started.elapsed() < Duration::from_secs(5) =>
            {
                thread::sleep(Duration::from_millis(20))
            }
            Err(error) => return Err(format!("The application data could not be locked: {error}")),
        }
    }
}

impl BundleData {
    pub fn initialize(app: &AppHandle) -> Startup {
        let (id, archive) = crate::bundle_executable::read_embedded()?;
        let home = app
            .path()
            .local_data_dir()
            .map_err(|error| error.to_string())?
            .join(&id);
        fs::create_dir_all(&home).map_err(|error| error.to_string())?;
        Ok(Self { id, archive, home })
    }

    pub fn webview_folder(&self) -> PathBuf {
        self.home.join("webview")
    }

    fn with_folder<T>(&self, work: impl FnOnce(&Path) -> Result<T, String>) -> Result<T, String> {
        // Serialize the operation, including folder lookup, across all processes using this Bundle.
        let _lock = lock_data(&self.home)?;
        let folder = read_json::<PathBuf>(&self.home.join("location.json"))?
            .unwrap_or_else(|| self.home.clone());
        work(&folder)
    }

    pub fn with_storage<T>(
        &self,
        id: &str,
        work: impl FnOnce(&Path) -> Result<T, String>,
    ) -> Result<T, String> {
        if id != self.id {
            return Err("Storage is only available for this Bundle.".into());
        }
        self.with_folder(|folder| work(&storage_file(folder)))
    }

    fn profile(&self) -> Result<Profile, String> {
        self.with_folder(|folder| {
            let settings: Settings = read_json(&folder.join("settings.json"))?.unwrap_or_default();
            Ok(Profile {
                bundle_id: self.id.clone(),
                data_folder: folder.to_path_buf(),
                resource_paths: settings.resource_paths,
            })
        })
    }

    fn change_folder(&self, selected: PathBuf) -> Result<PathBuf, String> {
        self.with_folder(|current| self.change_folder_from(current, selected))
    }

    fn change_folder_from(&self, current: &Path, selected: PathBuf) -> Result<PathBuf, String> {
        let destination = selected.canonicalize().map_err(|error| error.to_string())?;
        if current.canonicalize().is_ok_and(|path| path == destination) {
            return Ok(current.to_path_buf());
        }
        if fs::read_dir(&destination)
            .map_err(|error| error.to_string())?
            .next()
            .is_some()
        {
            return Err("Choose an empty folder for the application data.".into());
        }

        let source_storage = storage_file(current);
        let settings: Settings = read_json(&current.join("settings.json"))?.unwrap_or_default();
        let settings_path = destination.join("settings.json");
        let target_storage = storage_file(&destination);
        let mut created_storage = false;
        // Reserve the empty folder so another application cannot select it simultaneously.
        OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&settings_path)
            .map_err(|error| error.to_string())?;
        let copy = (|| {
            write_json(&settings_path, &settings)?;
            if source_storage
                .try_exists()
                .map_err(|error| error.to_string())?
            {
                fs::create_dir(destination.join("storage")).map_err(|error| error.to_string())?;
                created_storage = true;
                fs::copy(&source_storage, &target_storage).map_err(|error| error.to_string())?;
            }
            write_json(&self.home.join("location.json"), &selected)
        })();
        if let Err(error) = copy {
            if created_storage {
                let _ = fs::remove_file(&target_storage);
                let _ = fs::remove_dir(destination.join("storage"));
            }
            let _ = fs::remove_file(&settings_path);
            return Err(error);
        }
        Ok(selected)
    }

    fn save_resource_path(&self, resource_id: String, path: String) -> Result<(), String> {
        self.with_folder(|folder| {
            let settings_path = folder.join("settings.json");
            let mut settings: Settings = read_json(&settings_path)?.unwrap_or_default();
            settings.resource_paths.insert(resource_id, path);
            write_json(&settings_path, &settings)
        })
    }
}

fn data(state: &Startup) -> Result<&BundleData, String> {
    state.as_ref().map_err(Clone::clone)
}

#[tauri::command]
pub(crate) fn bundle_archive(startup: State<'_, Startup>) -> Result<tauri::ipc::Response, String> {
    Ok(tauri::ipc::Response::new(data(&startup)?.archive.clone()))
}

async fn run_blocking<T: Send + 'static>(
    work: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(work)
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
pub(crate) async fn bundle_profile(app: AppHandle) -> Result<Profile, String> {
    run_blocking(move || data(&app.state::<Startup>())?.profile()).await
}

#[tauri::command]
pub(crate) async fn bundle_save_resource_path(
    app: AppHandle,
    resource_id: String,
    path: String,
) -> Result<(), String> {
    run_blocking(move || data(&app.state::<Startup>())?.save_resource_path(resource_id, path)).await
}

#[tauri::command]
pub(crate) async fn bundle_change_data_folder(
    app: AppHandle,
    folder: PathBuf,
) -> Result<PathBuf, String> {
    if !folder.is_absolute() || !app.fs_scope().is_allowed(&folder) {
        return Err("Select a data folder in the folder dialog.".into());
    }
    run_blocking(move || data(&app.state::<Startup>())?.change_folder(folder)).await
}

#[tauri::command]
pub(crate) async fn storage_get(
    app: AppHandle,
    request: crate::storage::StorageGetRequest,
) -> Result<serde_json::Value, String> {
    run_blocking(move || crate::storage::storage_get(app, request)).await
}

#[tauri::command]
pub(crate) async fn storage_set(
    app: AppHandle,
    request: crate::storage::StorageSetRequest,
) -> Result<(), String> {
    run_blocking(move || crate::storage::storage_set(app, request)).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Barrier;

    #[test]
    fn bundle_instances_preserve_concurrent_edits_and_follow_folder_changes() {
        let id = uuid::Uuid::new_v4().to_string();
        let root = std::env::temp_dir().join(format!("bundle-data-test-{id}"));
        let home = root.join("home");
        let new_folder = root.join("new");
        fs::create_dir_all(&home).unwrap();
        fs::create_dir(&new_folder).unwrap();
        let first = BundleData {
            id: id.clone(),
            archive: Vec::new(),
            home: home.clone(),
        };
        let second = BundleData {
            id: id.clone(),
            archive: Vec::new(),
            home: home.clone(),
        };
        let start = Barrier::new(2);

        thread::scope(|scope| {
            for (prefix, instance) in [("first", &first), ("second", &second)] {
                let start = &start;
                scope.spawn(move || {
                    start.wait();
                    for index in 0..16 {
                        let key = format!("{prefix}-{index}");
                        instance.save_resource_path(key, prefix.to_owned()).unwrap();
                        instance
                            .with_storage(&instance.id, |path| {
                                let current: u32 = read_json(path)?.unwrap_or_default();
                                fs::create_dir_all(path.parent().unwrap())
                                    .map_err(|error| error.to_string())?;
                                write_json(path, &(current + 1))
                            })
                            .unwrap();
                    }
                });
            }
        });

        assert_eq!(first.profile().unwrap().resource_paths.len(), 32);
        first.change_folder(new_folder.clone()).unwrap();
        let profile = second.profile().unwrap();
        assert_eq!(profile.data_folder, new_folder);
        assert_eq!(profile.resource_paths.len(), 32);
        second
            .with_storage(&id, |path| {
                assert_eq!(path, storage_file(&new_folder));
                assert_eq!(read_json::<u32>(path)?, Some(32));
                Ok(())
            })
            .unwrap();
        fs::remove_dir_all(root).unwrap();
    }
}

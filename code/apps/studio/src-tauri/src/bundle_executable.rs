#[cfg(all(windows, any(feature = "bundle-runner", bundle_runner_template)))]
use std::{fs, path::Path};

#[cfg(all(windows, any(feature = "bundle-runner", bundle_runner_template)))]
pub(crate) fn replace_file(
    path: &Path,
    write: impl FnOnce(&Path) -> Result<(), String>,
) -> Result<(), String> {
    let parent = path.parent().ok_or("Invalid output path.")?;
    let temporary = parent.join(format!(".bundle-{}.tmp", uuid::Uuid::new_v4()));
    fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&temporary)
        .map_err(|error| error.to_string())?;
    let result = write(&temporary)
        .and_then(|()| fs::rename(&temporary, path).map_err(|error| error.to_string()));
    if result.is_err() {
        let _ = fs::remove_file(&temporary);
    }
    result
}

#[cfg(all(windows, any(feature = "bundle-runner", bundle_runner_template)))]
mod pe {
    #[cfg(not(feature = "bundle-runner"))]
    use std::{ffi::c_void, os::windows::ffi::OsStrExt, path::Path};
    use windows::core::PCWSTR;
    #[cfg(not(feature = "bundle-runner"))]
    use windows::Win32::Foundation::{FreeLibrary, HMODULE};
    #[cfg(not(feature = "bundle-runner"))]
    use windows::Win32::System::LibraryLoader::{
        BeginUpdateResourceW, EndUpdateResourceW, EnumResourceLanguagesW, LoadLibraryExW,
        UpdateResourceW, LOAD_LIBRARY_AS_DATAFILE,
    };

    pub const PACKAGE: u16 = 1;
    pub const BUNDLE_ID: u16 = 2;

    pub fn resource_id(id: u16) -> PCWSTR {
        PCWSTR(id as usize as *const u16)
    }

    #[cfg(not(feature = "bundle-runner"))]
    fn icon_resources(path: PCWSTR) -> Result<Vec<(u16, u16, u16)>, String> {
        use windows::core::BOOL;

        unsafe extern "system" fn collect(
            _: HMODULE,
            kind: PCWSTR,
            name: PCWSTR,
            language: u16,
            context: isize,
        ) -> BOOL {
            // The enumeration is synchronous and context points to our live Vec below.
            let resources = unsafe { &mut *(context as *mut Vec<(u16, u16, u16)>) };
            resources.push((
                kind.as_ptr() as usize as u16,
                name.as_ptr() as usize as u16,
                language,
            ));
            true.into()
        }

        let mut resources = Vec::new();
        unsafe {
            let module = LoadLibraryExW(path, None, LOAD_LIBRARY_AS_DATAFILE)
                .map_err(|error| format!("Could not read the executable template: {error}"))?;
            // tauri-build adds one required placeholder ICO and its group.
            let result = [(14, 32512), (3, 1)]
                .into_iter()
                .try_for_each(|(kind, name)| {
                    EnumResourceLanguagesW(
                        Some(module),
                        resource_id(kind),
                        resource_id(name),
                        Some(collect),
                        &mut resources as *mut Vec<_> as isize,
                    )
                });
            let close = FreeLibrary(module);
            result
                .and(close)
                .map_err(|error| format!("Could not inspect the template icon: {error}"))?;
        }
        Ok(resources)
    }

    #[cfg(not(feature = "bundle-runner"))]
    pub fn embed(path: &Path, bytes: &[u8], bundle_id: &str) -> Result<(), String> {
        let path: Vec<_> = path.as_os_str().encode_wide().chain(Some(0)).collect();
        let path = PCWSTR(path.as_ptr());
        let icons = icon_resources(path)?;
        let size = u32::try_from(bytes.len()).map_err(|_| "The Bundle package is too large.")?;
        let id_bytes = bundle_id.as_bytes();
        // The OS copies each buffer before UpdateResourceW returns.
        unsafe {
            let update = BeginUpdateResourceW(path, false)
                .map_err(|error| format!("Could not open the executable for embedding: {error}"))?;
            let rcdata = resource_id(10);
            let result = UpdateResourceW(
                update,
                rcdata,
                resource_id(PACKAGE),
                0,
                Some(bytes.as_ptr().cast::<c_void>()),
                size,
            )
            .and_then(|()| {
                UpdateResourceW(
                    update,
                    rcdata,
                    resource_id(BUNDLE_ID),
                    0,
                    Some(id_bytes.as_ptr().cast::<c_void>()),
                    id_bytes.len() as u32,
                )
            })
            .and_then(|()| {
                icons.into_iter().try_for_each(|(kind, name, language)| {
                    UpdateResourceW(
                        update,
                        resource_id(kind),
                        resource_id(name),
                        language,
                        None,
                        0,
                    )
                })
            });
            let finish = EndUpdateResourceW(update, result.is_err());
            result
                .and(finish)
                .map_err(|error| format!("Could not embed the Bundle: {error}"))
        }
    }

    #[cfg(any(feature = "bundle-runner", test))]
    pub fn load(
        module: Option<windows::Win32::Foundation::HMODULE>,
        id: u16,
    ) -> Result<Vec<u8>, String> {
        use windows::Win32::System::LibraryLoader::{
            FindResourceW, LoadResource, LockResource, SizeofResource,
        };
        unsafe {
            let info = FindResourceW(module, resource_id(id), resource_id(10));
            if info.is_invalid() {
                return Err("This executable does not contain an application package.".into());
            }
            let size = SizeofResource(module, info) as usize;
            let loaded = LoadResource(module, info).map_err(|error| error.to_string())?;
            let data = LockResource(loaded).cast::<u8>();
            if data.is_null() || size == 0 {
                return Err("The embedded application package is empty.".into());
            }
            Ok(std::slice::from_raw_parts(data, size).to_vec())
        }
    }
}

#[cfg(all(windows, any(feature = "bundle-runner", bundle_runner_template)))]
fn validate_bundle_id(id: &str) -> Result<(), String> {
    if uuid::Uuid::parse_str(id).is_ok_and(|uuid| uuid.to_string() == id) {
        Ok(())
    } else {
        Err("The Bundle ID must be a canonical UUID.".into())
    }
}

#[cfg(all(windows, feature = "bundle-runner"))]
pub(crate) fn read_embedded() -> Result<(String, Vec<u8>), String> {
    // A null module selects the executable that owns this process.
    let id =
        String::from_utf8(pe::load(None, pe::BUNDLE_ID)?).map_err(|error| error.to_string())?;
    validate_bundle_id(&id)?;
    Ok((id, pe::load(None, pe::PACKAGE)?))
}

#[cfg(all(windows, bundle_runner_template, not(feature = "bundle-runner")))]
fn write_executable(destination: &Path, bytes: &[u8], id: &str) -> Result<(), String> {
    replace_file(destination, |temporary| {
        fs::write(
            temporary,
            include_bytes!("../target/bundle-runner/template.exe"),
        )
        .map_err(|error| error.to_string())?;
        pe::embed(temporary, bytes, id)
    })
}

#[cfg(not(feature = "bundle-runner"))]
#[tauri::command]
pub(crate) fn bundle_executable_save(
    app: tauri::AppHandle,
    request: tauri::ipc::Request<'_>,
) -> Result<String, String> {
    #[cfg(all(windows, bundle_runner_template))]
    {
        use percent_encoding::percent_decode_str;
        use tauri_plugin_fs::FsExt;
        let header = |name: &str| {
            request
                .headers()
                .get(name)
                .and_then(|value| value.to_str().ok())
                .ok_or_else(|| format!("Missing {name}."))
        };
        let selected = percent_decode_str(header("bundle-output-path")?)
            .decode_utf8()
            .map_err(|error| error.to_string())?;
        let destination = Path::new(selected.as_ref());
        if !destination.is_absolute() || !app.fs_scope().is_allowed(destination) {
            return Err("Select an executable output path in the save dialog.".into());
        }
        if !destination
            .extension()
            .is_some_and(|extension| extension.eq_ignore_ascii_case("exe"))
        {
            return Err("The output file name must end in .exe.".into());
        }
        let id = header("bundle-id")?;
        validate_bundle_id(id)?;
        let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
            return Err("The application package must be binary data.".into());
        };
        if bytes.is_empty() {
            return Err("The application package is empty.".into());
        }
        write_executable(destination, bytes, id)?;
        return Ok(destination
            .file_name()
            .ok_or("Invalid output filename.")?
            .to_string_lossy()
            .into_owned());
    }
    #[cfg(not(all(windows, bundle_runner_template)))]
    {
        let _ = (app, request);
        Err(if cfg!(windows) {
            "The Windows Bundle runner is missing from this Studio build. Run npm run build:bundle-runner and rebuild Studio.".into()
        } else {
            "Executable export is available in Studio for Windows.".into()
        })
    }
}

#[cfg(all(test, windows, bundle_runner_template, not(feature = "bundle-runner")))]
mod tests {
    use super::*;
    use std::os::windows::ffi::OsStrExt;
    use windows::core::PCWSTR;
    use windows::Win32::Foundation::FreeLibrary;
    use windows::Win32::System::LibraryLoader::{
        FindResourceW, LoadLibraryExW, LOAD_LIBRARY_AS_DATAFILE,
    };

    #[test]
    fn executable_template_round_trips_embedded_resources() {
        let id = uuid::Uuid::new_v4().to_string();
        let output = std::env::temp_dir().join(format!("bundle-round-trip-{id}.exe"));
        let payload = b"application archive bytes\0\xff";
        write_executable(&output, payload, &id).unwrap();
        let path: Vec<_> = output.as_os_str().encode_wide().chain(Some(0)).collect();
        let reads = unsafe {
            let module =
                LoadLibraryExW(PCWSTR(path.as_ptr()), None, LOAD_LIBRARY_AS_DATAFILE).unwrap();
            let reads = (
                pe::load(Some(module), pe::PACKAGE),
                pe::load(Some(module), pe::BUNDLE_ID),
                FindResourceW(Some(module), pe::resource_id(32512), pe::resource_id(14))
                    .is_invalid(),
            );
            FreeLibrary(module).unwrap();
            reads
        };
        fs::remove_file(output).unwrap();
        assert_eq!(reads.0.unwrap(), payload);
        assert_eq!(reads.1.unwrap(), id.as_bytes());
        assert!(reads.2);
    }
}

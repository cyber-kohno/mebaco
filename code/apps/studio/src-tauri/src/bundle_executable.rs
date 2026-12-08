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
    pub const ICON_GROUP: u16 = 32512;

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
            let result = [(14, ICON_GROUP), (3, 1)]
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
    pub fn embed(
        path: &Path,
        bytes: &[u8],
        bundle_id: &str,
        icon: Option<&crate::bundle_icon::Resources<'_>>,
    ) -> Result<(), String> {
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
            })
            .and_then(|()| {
                let Some(icon) = icon else { return Ok(()) };
                for (index, image) in icon.images.iter().enumerate() {
                    UpdateResourceW(
                        update,
                        resource_id(3),
                        resource_id((index + 1) as u16),
                        0,
                        Some(image.as_ptr().cast()),
                        image.len() as u32,
                    )?;
                }
                UpdateResourceW(
                    update,
                    resource_id(14),
                    resource_id(ICON_GROUP),
                    0,
                    Some(icon.group.as_ptr().cast()),
                    icon.group.len() as u32,
                )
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

#[cfg(all(
    windows,
    any(feature = "bundle-runner", all(test, bundle_runner_template))
))]
pub(crate) mod window_icon {
    use super::pe::{resource_id, ICON_GROUP};
    use windows::Win32::Foundation::{HINSTANCE, HMODULE, HWND, LPARAM, WPARAM};
    use windows::Win32::UI::HiDpi::{GetDpiForWindow, GetSystemMetricsForDpi};
    use windows::Win32::UI::WindowsAndMessaging::{
        DestroyIcon, LoadImageW, SendMessageW, HICON, ICON_BIG, ICON_SMALL, IMAGE_ICON,
        LR_DEFAULTCOLOR, SM_CXICON, SM_CXSMICON, SM_CYICON, SM_CYSMICON, WM_SETICON,
    };

    // Keep the owned opaque handles in Tauri's managed state until the app exits.
    pub(crate) struct WindowIcon(isize);

    impl Drop for WindowIcon {
        fn drop(&mut self) {
            let _ = unsafe { DestroyIcon(HICON(self.0 as _)) };
        }
    }

    pub(crate) fn apply(hwnd: HWND, module: HMODULE) -> Option<[WindowIcon; 2]> {
        unsafe {
            let dpi = GetDpiForWindow(hwnd);
            let load = |width, height| {
                LoadImageW(
                    Some(HINSTANCE(module.0)),
                    resource_id(ICON_GROUP),
                    IMAGE_ICON,
                    GetSystemMetricsForDpi(width, dpi),
                    GetSystemMetricsForDpi(height, dpi),
                    LR_DEFAULTCOLOR,
                )
                .ok()
                .map(|icon| WindowIcon(icon.0 as isize))
            };
            let small = load(SM_CXSMICON, SM_CYSMICON)?;
            let large = load(SM_CXICON, SM_CYICON)?;
            for (kind, icon) in [(ICON_SMALL, &small), (ICON_BIG, &large)] {
                SendMessageW(
                    hwnd,
                    WM_SETICON,
                    Some(WPARAM(kind as usize)),
                    Some(LPARAM(icon.0)),
                );
            }
            Some([small, large])
        }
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
fn write_executable(
    destination: &Path,
    bytes: &[u8],
    id: &str,
    icon: Option<&[u8]>,
) -> Result<(), String> {
    let icon = icon.map(crate::bundle_icon::resources).transpose()?;
    replace_file(destination, |temporary| {
        fs::write(
            temporary,
            include_bytes!("../target/bundle-runner/template.exe"),
        )
        .map_err(|error| error.to_string())?;
        pe::embed(temporary, bytes, id, icon.as_ref())
    })
}

#[cfg(not(feature = "bundle-runner"))]
#[tauri::command(async)]
pub(crate) fn bundle_executable_prepare_icon(
    request: tauri::ipc::Request<'_>,
) -> Result<tauri::ipc::Response, String> {
    #[cfg(all(windows, bundle_runner_template))]
    {
        let format = request
            .headers()
            .get("bundle-icon-format")
            .and_then(|value| value.to_str().ok())
            .ok_or("Missing bundle-icon-format.")?;
        let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
            return Err("The icon must be binary data.".into());
        };
        crate::bundle_icon::prepare(bytes, format).map(tauri::ipc::Response::new)
    }
    #[cfg(not(all(windows, bundle_runner_template)))]
    {
        let _ = request;
        Err(executable_export_unavailable())
    }
}

#[cfg(all(
    not(feature = "bundle-runner"),
    not(all(windows, bundle_runner_template))
))]
fn executable_export_unavailable() -> String {
    if cfg!(windows) {
        "The Windows Bundle runner is missing from this Studio build. Run npm run build:bundle-runner and rebuild Studio.".into()
    } else {
        "Executable export is available in Studio for Windows.".into()
    }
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
        let (package, icon) = match request.headers().get("bundle-icon-length") {
            Some(length) => {
                let length = length
                    .to_str()
                    .ok()
                    .and_then(|value| value.parse::<usize>().ok())
                    .filter(|&length| length > 0 && length < bytes.len())
                    .ok_or("Invalid executable icon length.")?;
                let (package, icon) = bytes.split_at(bytes.len() - length);
                (package, Some(icon))
            }
            None => (bytes.as_slice(), None),
        };
        if package.is_empty() {
            return Err("The application package is empty.".into());
        }
        write_executable(destination, package, id, icon)?;
        return Ok(destination
            .file_name()
            .ok_or("Invalid output filename.")?
            .to_string_lossy()
            .into_owned());
    }
    #[cfg(not(all(windows, bundle_runner_template)))]
    {
        let _ = (app, request);
        Err(executable_export_unavailable())
    }
}

#[cfg(all(test, windows, bundle_runner_template, not(feature = "bundle-runner")))]
mod tests {
    use super::*;
    use std::os::windows::ffi::OsStrExt;
    use windows::core::{w, PCWSTR};
    use windows::Win32::Foundation::{FreeLibrary, HMODULE, WPARAM};
    use windows::Win32::System::LibraryLoader::{
        FindResourceW, LoadLibraryExW, LoadResource, LockResource, SizeofResource,
        LOAD_LIBRARY_AS_DATAFILE,
    };
    use windows::Win32::UI::Shell::ExtractIconExW;
    use windows::Win32::UI::WindowsAndMessaging::{
        CreateWindowExW, DestroyIcon, DestroyWindow, SendMessageW, HICON, ICON_BIG, ICON_SMALL,
        WINDOW_EX_STYLE, WM_GETICON, WS_OVERLAPPEDWINDOW,
    };

    fn read_window_icons(module: HMODULE) -> (bool, [isize; 2], [isize; 2]) {
        unsafe {
            let hwnd = CreateWindowExW(
                WINDOW_EX_STYLE::default(),
                w!("STATIC"),
                w!("Bundle icon test"),
                WS_OVERLAPPEDWINDOW,
                0,
                0,
                200,
                200,
                None,
                None,
                None,
                None,
            )
            .unwrap();
            let read = || {
                [ICON_SMALL, ICON_BIG]
                    .map(|kind| SendMessageW(hwnd, WM_GETICON, Some(WPARAM(kind as usize)), None).0)
            };
            let before = read();
            let icons = window_icon::apply(hwnd, module);
            let after = read();
            DestroyWindow(hwnd).unwrap();
            (icons.is_some(), before, after)
        }
    }

    #[test]
    fn executable_template_round_trips_embedded_resources() {
        let id = uuid::Uuid::new_v4().to_string();
        let output = std::env::temp_dir().join(format!("bundle-round-trip-{id}.exe"));
        let payload = b"application archive bytes\0\xff";
        write_executable(&output, payload, &id, None).unwrap();
        let path: Vec<_> = output.as_os_str().encode_wide().chain(Some(0)).collect();
        let reads = unsafe {
            let module =
                LoadLibraryExW(PCWSTR(path.as_ptr()), None, LOAD_LIBRARY_AS_DATAFILE).unwrap();
            let reads = (
                pe::load(Some(module), pe::PACKAGE),
                pe::load(Some(module), pe::BUNDLE_ID),
                FindResourceW(Some(module), pe::resource_id(32512), pe::resource_id(14))
                    .is_invalid(),
                read_window_icons(module),
            );
            FreeLibrary(module).unwrap();
            reads
        };
        fs::remove_file(output).unwrap();
        assert_eq!(reads.0.unwrap(), payload);
        assert_eq!(reads.1.unwrap(), id.as_bytes());
        assert!(reads.2);
        let (applied, before, after) = reads.3;
        assert!(!applied);
        assert_eq!(after, before);
    }

    #[test]
    fn executable_template_embeds_icon_group_and_each_image() {
        let id = uuid::Uuid::new_v4().to_string();
        let output = std::env::temp_dir().join(format!("bundle-icon-{id}.exe"));
        let payload = b"application archive";
        let icon =
            crate::bundle_icon::prepare(&crate::bundle_icon::tests::png(256, 256, false), "png")
                .unwrap();
        write_executable(&output, payload, &id, Some(&icon)).unwrap();
        let path: Vec<_> = output.as_os_str().encode_wide().chain(Some(0)).collect();
        let resources = crate::bundle_icon::resources(&icon).unwrap();
        let mut shell_icon = HICON::default();
        let extracted = unsafe {
            let count = ExtractIconExW(PCWSTR(path.as_ptr()), 0, Some(&mut shell_icon), None, 1);
            if !shell_icon.is_invalid() {
                DestroyIcon(shell_icon).unwrap();
            }
            count
        };
        let (package, group, images, window_icons) = unsafe {
            let module =
                LoadLibraryExW(PCWSTR(path.as_ptr()), None, LOAD_LIBRARY_AS_DATAFILE).unwrap();
            let read = |kind, id| {
                let info = FindResourceW(Some(module), pe::resource_id(id), pe::resource_id(kind));
                let size = SizeofResource(Some(module), info);
                let loaded = LoadResource(Some(module), info).ok()?;
                let bytes = LockResource(loaded).cast::<u8>();
                (!bytes.is_null())
                    .then(|| std::slice::from_raw_parts(bytes, size as usize).to_vec())
            };
            let package = pe::load(Some(module), pe::PACKAGE);
            let group = read(14, pe::ICON_GROUP);
            let images: Vec<_> = (1..=4).map(|id| read(3, id)).collect();
            let window_icons = read_window_icons(module);
            FreeLibrary(module).unwrap();
            (package, group, images, window_icons)
        };
        fs::remove_file(output).unwrap();
        assert_eq!(extracted, 1);
        assert_eq!(package.unwrap(), payload);
        assert_eq!(group.unwrap(), resources.group);
        assert_eq!(
            images.into_iter().collect::<Option<Vec<_>>>().unwrap(),
            resources.images
        );
        let (applied, before, after) = window_icons;
        assert!(applied);
        assert_ne!(before, after);
        assert!(after.iter().all(|&handle| handle != 0));
        assert_ne!(after[0], after[1]);
    }
}

#[cfg(windows)]
use std::path::Path;

pub(crate) fn quote_windows_argument(value: &str) -> String {
    let mut result = String::from("\"");
    let mut backslashes = 0usize;
    for character in value.chars() {
        if character == '\\' {
            backslashes += 1;
            continue;
        }
        if character == '"' {
            result.push_str(&"\\".repeat(backslashes * 2 + 1));
            result.push('"');
        } else {
            result.push_str(&"\\".repeat(backslashes));
            result.push(character);
        }
        backslashes = 0;
    }
    result.push_str(&"\\".repeat(backslashes * 2));
    result.push('"');
    result
}

#[cfg(windows)]
fn validate_destination(path: &Path) -> Result<(), String> {
    if !path.is_absolute() {
        return Err("The shortcut destination must be an absolute path.".to_string());
    }
    if !path
        .extension()
        .is_some_and(|extension| extension.eq_ignore_ascii_case("lnk"))
    {
        return Err("The shortcut file must use the .lnk extension.".to_string());
    }
    let parent = path
        .parent()
        .ok_or_else(|| "The shortcut destination has no parent directory.".to_string())?;
    if !parent.is_dir() {
        return Err("The shortcut destination folder does not exist.".to_string());
    }
    Ok(())
}

#[cfg(windows)]
pub(crate) fn create(
    destination: &Path,
    description: &str,
    arguments: &str,
    use_executable_icon: bool,
) -> Result<(), String> {
    use std::os::windows::ffi::OsStrExt;
    use windows::core::{Interface, PCWSTR};
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoUninitialize, IPersistFile, CLSCTX_INPROC_SERVER,
        COINIT_APARTMENTTHREADED,
    };
    use windows::Win32::UI::Shell::{IShellLinkW, ShellLink};

    struct ComApartment;
    impl Drop for ComApartment {
        fn drop(&mut self) {
            unsafe { CoUninitialize() };
        }
    }

    fn wide_path(path: &Path) -> Vec<u16> {
        path.as_os_str().encode_wide().chain(Some(0)).collect()
    }

    fn wide_text(value: &str) -> Vec<u16> {
        value.encode_utf16().chain(Some(0)).collect()
    }

    validate_destination(destination)?;
    let executable = std::env::current_exe().map_err(|error| {
        format!("The application executable path could not be resolved: {error}")
    })?;
    let working_directory = executable
        .parent()
        .ok_or_else(|| "The application executable folder could not be resolved.".to_string())?;
    let executable_wide = wide_path(&executable);
    let working_directory_wide = wide_path(working_directory);
    let destination_wide = wide_path(destination);
    let arguments_wide = wide_text(arguments);
    let description_wide = wide_text(description);

    unsafe {
        CoInitializeEx(None, COINIT_APARTMENTTHREADED)
            .ok()
            .map_err(|error| {
                format!("Windows shortcut services could not be initialized: {error}")
            })?;
        let _apartment = ComApartment;
        let link: IShellLinkW = CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER)
            .map_err(|error| format!("The Windows shortcut could not be created: {error}"))?;
        link.SetPath(PCWSTR(executable_wide.as_ptr()))
            .map_err(|error| format!("The shortcut target could not be set: {error}"))?;
        link.SetArguments(PCWSTR(arguments_wide.as_ptr()))
            .map_err(|error| format!("The shortcut arguments could not be set: {error}"))?;
        link.SetWorkingDirectory(PCWSTR(working_directory_wide.as_ptr()))
            .map_err(|error| format!("The shortcut working folder could not be set: {error}"))?;
        link.SetDescription(PCWSTR(description_wide.as_ptr()))
            .map_err(|error| format!("The shortcut description could not be set: {error}"))?;
        if use_executable_icon {
            link.SetIconLocation(PCWSTR(executable_wide.as_ptr()), 0)
                .map_err(|error| format!("The shortcut icon could not be set: {error}"))?;
        }
        let persistent: IPersistFile = link
            .cast()
            .map_err(|error| format!("The shortcut could not be saved: {error}"))?;
        persistent
            .Save(PCWSTR(destination_wide.as_ptr()), true)
            .map_err(|error| format!("The shortcut file could not be saved: {error}"))?;
    }
    Ok(())
}

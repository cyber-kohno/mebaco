use serde::Deserialize;
use std::{fs, io::Write, path::PathBuf};

pub(super) struct MountedDirectory(pub PathBuf);

impl Drop for MountedDirectory {
    fn drop(&mut self) {
        // The path is a directory created exclusively by this process beneath its temp root.
        let _ = fs::remove_dir_all(&self.0);
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct Contents {
    pub session_id: String,
    directories: Vec<String>,
    files: Vec<FileEntry>,
}

#[derive(Deserialize)]
struct FileEntry {
    path: String,
    size: usize,
}

pub(super) fn read_payload(payload: &[u8]) -> Result<(Contents, &[u8]), String> {
    let (size, bytes) = payload
        .split_first_chunk::<4>()
        .ok_or("Missing Folder Asset header.")?;
    let size = u32::from_le_bytes(*size) as usize;
    let (metadata, data) = bytes
        .split_at_checked(size)
        .ok_or("Invalid Folder Asset header.")?;
    let contents: Contents = serde_json::from_slice(metadata).map_err(|error| error.to_string())?;
    let total = contents
        .files
        .iter()
        .try_fold(0usize, |total, entry| total.checked_add(entry.size));
    if total != Some(data.len()) {
        return Err("Folder Asset file sizes do not match the payload.".into());
    }
    Ok((contents, data))
}

fn entry_path(path: &str) -> Result<PathBuf, String> {
    let invalid_component = |part: &str| {
        let stem = part
            .split('.')
            .next()
            .unwrap_or_default()
            .to_ascii_uppercase();
        let device = matches!(stem.as_str(), "CON" | "PRN" | "AUX" | "NUL")
            || stem
                .strip_prefix("COM")
                .or_else(|| stem.strip_prefix("LPT"))
                .is_some_and(|suffix| {
                    matches!(
                        suffix,
                        "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "¹" | "²" | "³"
                    )
                });
        part.is_empty()
            || part.ends_with(['.', ' '])
            || part.contains(['\\', ':', '<', '>', '"', '|', '?', '*'])
            || part.chars().any(char::is_control)
            || device
    };
    if path.split('/').any(invalid_component) {
        return Err(format!("Invalid Folder Asset entry '{path}'."));
    }
    super::relative_path(path, false)
}

pub(super) fn materialize(
    contents: &Contents,
    mut data: &[u8],
) -> Result<(String, MountedDirectory), String> {
    let id = uuid::Uuid::new_v4().to_string();
    let parent = fs::canonicalize(std::env::temp_dir()).map_err(|error| error.to_string())?;
    let root = parent.join(format!("mebaco-asset-{id}"));
    fs::create_dir(&root).map_err(|error| error.to_string())?;
    let mounted = MountedDirectory(root);
    for directory in &contents.directories {
        fs::create_dir(mounted.0.join(entry_path(directory)?))
            .map_err(|error| error.to_string())?;
    }
    for file in &contents.files {
        let (bytes, rest) = data
            .split_at_checked(file.size)
            .ok_or("Incomplete Folder Asset file.")?;
        let path = mounted.0.join(entry_path(&file.path)?);
        fs::File::create_new(path)
            .and_then(|mut target| target.write_all(bytes))
            .map_err(|error| error.to_string())?;
        data = rest;
    }
    Ok((id, mounted))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stages_relative_files_and_cleans_up_with_the_mount() {
        let meta = br#"{"sessionId":"preview","directories":["js"],"files":[{"path":"js/index.js","size":3}]}"#;
        let mut payload = (meta.len() as u32).to_le_bytes().to_vec();
        payload.extend_from_slice(meta);
        payload.extend_from_slice(b"var");
        let (contents, data) = read_payload(&payload).unwrap();
        let (_, mount) = materialize(&contents, data).unwrap();
        let root = mount.0.clone();
        assert_eq!(fs::read(root.join("js/index.js")).unwrap(), b"var");
        drop(mount);
        assert!(!root.exists());
        assert!(read_payload(&payload[..payload.len() - 1]).is_err());
        for path in [
            "../file",
            "/file",
            "folder/NUL.txt",
            "file:stream",
            "folder\\file",
        ] {
            assert!(entry_path(path).is_err(), "{path}");
        }
    }
}

use ico::{IconDir, IconDirEntry, IconImage, ResourceType};
use std::io::Cursor;

const MAX_BYTES: usize = 8 * 1024 * 1024;
const ICO_HEADER: usize = 6;
const ICO_ENTRY: usize = 16;

// Check the offsets and total allocation before handing the ICO to its decoder.
fn entries(bytes: &[u8]) -> Result<impl Iterator<Item = (&[u8], &[u8])>, String> {
    let invalid = || "Invalid ICO file.".to_owned();
    if bytes.len() < ICO_HEADER || bytes.len() > MAX_BYTES || bytes[..4] != [0, 0, 1, 0] {
        return Err(invalid());
    }
    let count = u16::from_le_bytes([bytes[4], bytes[5]]) as usize;
    let directory_end = ICO_HEADER + count * ICO_ENTRY;
    let directory = bytes.get(ICO_HEADER..directory_end).ok_or_else(invalid)?;
    if count == 0 {
        return Err(invalid());
    }
    let mut total = 0usize;
    let mut entries = Vec::with_capacity(count);
    for header in directory.chunks_exact(ICO_ENTRY) {
        let size = u32::from_le_bytes(header[8..12].try_into().unwrap()) as usize;
        let offset = u32::from_le_bytes(header[12..16].try_into().unwrap()) as usize;
        let end = offset.checked_add(size).ok_or_else(invalid)?;
        total = total.checked_add(size).ok_or_else(invalid)?;
        if size == 0 || offset < directory_end || end > bytes.len() || total > MAX_BYTES {
            return Err(invalid());
        }
        entries.push((&header[..12], &bytes[offset..end]));
    }
    Ok(entries.into_iter())
}

fn validate_ico(bytes: &[u8]) -> Result<(), String> {
    let entries = entries(bytes)?;
    let icon =
        IconDir::read(Cursor::new(bytes)).map_err(|error| format!("Invalid ICO: {error}"))?;
    for ((header, data), entry) in entries.zip(icon.entries()) {
        let width = if header[0] == 0 {
            256
        } else {
            u32::from(header[0])
        };
        let height = if header[1] == 0 {
            256
        } else {
            u32::from(header[1])
        };
        if width != height || entry.width() != width || entry.height() != height {
            return Err(
                "ICO images must be square, at most 256 px, and match their declared dimensions."
                    .into(),
            );
        }
        if entry.is_png() {
            let (decoded_size, _) = decode_png(data, 1, 256)?;
            if decoded_size != width as usize {
                return Err("ICO image does not match its declared dimensions.".into());
            }
        } else {
            entry
                .decode()
                .map_err(|error| format!("Invalid ICO image: {error}"))?;
        }
    }
    Ok(())
}

fn decode_png(bytes: &[u8], min: u32, max: u32) -> Result<(usize, Vec<u8>), String> {
    let invalid = |error| format!("Invalid PNG: {error}");
    let mut decoder = png::Decoder::new(bytes);
    decoder.set_transformations(png::Transformations::normalize_to_color8());
    let mut reader = decoder.read_info().map_err(invalid)?;
    let size = reader.info().width;
    if size != reader.info().height || !(min..=max).contains(&size) {
        return Err(format!(
            "PNG must be square with sides between {min} and {max} px."
        ));
    }
    if reader.info().animation_control.is_some() {
        return Err("Animated PNG is not supported.".into());
    }
    let mut samples = vec![0; reader.output_buffer_size()];
    let frame = reader.next_frame(&mut samples).map_err(invalid)?;
    reader.finish().map_err(invalid)?;

    let samples = &samples[..frame.buffer_size()];
    let pixels = match frame.color_type {
        png::ColorType::Rgba => samples.to_vec(),
        png::ColorType::Rgb => samples
            .chunks_exact(3)
            .flat_map(|p| [p[0], p[1], p[2], 255])
            .collect(),
        png::ColorType::GrayscaleAlpha => samples
            .chunks_exact(2)
            .flat_map(|p| [p[0], p[0], p[0], p[1]])
            .collect(),
        png::ColorType::Grayscale => samples.iter().flat_map(|&v| [v, v, v, 255]).collect(),
        png::ColorType::Indexed => return Err("Could not expand the PNG palette.".into()),
    };
    Ok((size as usize, pixels))
}

fn resize(pixels: &[u8], source: usize, target: usize) -> Vec<u8> {
    let mut reduced = Vec::with_capacity(target * target * 4);
    for y in 0..target {
        let (top, bottom) = (y * source / target, (y + 1) * source / target);
        for x in 0..target {
            let (left, right) = (x * source / target, (x + 1) * source / target);
            // Average premultiplied colors to avoid halos from transparent pixels.
            let mut alpha = 0;
            let mut colors = [0; 3];
            for row in top..bottom {
                let start = (row * source + left) * 4;
                let end = (row * source + right) * 4;
                for pixel in pixels[start..end].chunks_exact(4) {
                    let opacity = usize::from(pixel[3]);
                    alpha += opacity;
                    for (total, &channel) in colors.iter_mut().zip(pixel) {
                        *total += usize::from(channel) * opacity;
                    }
                }
            }
            let area = (right - left) * (bottom - top);
            reduced.extend(colors.map(|color| ((color + alpha / 2) / alpha.max(1)) as u8));
            reduced.push(((alpha + area / 2) / area) as u8);
        }
    }
    reduced
}

pub(crate) fn prepare(bytes: &[u8], format: &str) -> Result<Vec<u8>, String> {
    if bytes.is_empty() || bytes.len() > MAX_BYTES {
        return Err("The icon must be nonempty and at most 8 MiB.".into());
    }
    match format {
        "ico" => {
            validate_ico(bytes)?;
            Ok(bytes.to_vec())
        }
        "png" => {
            let (source, pixels) = decode_png(bytes, 256, 2048)?;
            let mut icon = IconDir::new(ResourceType::Icon);
            for size in [16, 32, 48, 256] {
                let image = IconImage::from_rgba_data(
                    size as u32,
                    size as u32,
                    resize(&pixels, source, size),
                );
                let entry =
                    IconDirEntry::encode_as_bmp(&image).map_err(|error| error.to_string())?;
                icon.add_entry(entry);
            }
            let mut encoded = Vec::new();
            icon.write(&mut encoded)
                .map_err(|error| error.to_string())?;
            Ok(encoded)
        }
        _ => Err("Select a PNG or ICO file.".into()),
    }
}

pub(crate) struct Resources<'a> {
    pub group: Vec<u8>,
    pub images: Vec<&'a [u8]>,
}

pub(crate) fn resources(bytes: &[u8]) -> Result<Resources<'_>, String> {
    validate_ico(bytes)?;
    let mut group = bytes[..ICO_HEADER].to_vec();
    let mut images = Vec::new();
    for (index, (header, data)) in entries(bytes)?.enumerate() {
        group.extend_from_slice(header);
        // GRPICONDIRENTRY stores a resource ID where ICONDIRENTRY has a file offset.
        group.extend_from_slice(&((index + 1) as u16).to_le_bytes());
        images.push(data);
    }
    Ok(Resources { group, images })
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;

    pub(crate) fn png(width: u32, height: u32, animated: bool) -> Vec<u8> {
        let mut bytes = Vec::new();
        let mut encoder = png::Encoder::new(&mut bytes, width, height);
        encoder.set_color(png::ColorType::Rgba);
        if animated {
            encoder.set_animated(1, 0).unwrap();
        }
        let mut writer = encoder.write_header().unwrap();
        let pixels = [24, 52, 80, 128].repeat((width * height) as usize);
        writer.write_image_data(&pixels).unwrap();
        writer.finish().unwrap();
        bytes
    }

    #[test]
    fn png_generates_four_sizes_and_preserves_transparency() {
        let ico = prepare(&png(256, 256, false), "png").unwrap();
        let icon = IconDir::read(Cursor::new(&ico)).unwrap();
        let sizes: Vec<_> = icon.entries().iter().map(|entry| entry.width()).collect();
        assert_eq!(sizes, [16, 32, 48, 256]);
        for entry in icon.entries() {
            let image = entry.decode().unwrap();
            assert_eq!(&image.rgba_data()[..4], &[24, 52, 80, 128]);
        }
        assert_eq!(prepare(&ico, "ico").unwrap(), ico);
    }

    #[test]
    fn rejects_mislabeled_corrupt_or_unsupported_images() {
        assert!(prepare(b"plain text", "png").is_err());
        assert!(prepare(&png(32, 32, false), "png").is_err());
        assert!(prepare(&png(256, 257, false), "png").is_err());
        assert!(prepare(&png(256, 256, true), "png").is_err());
        let mut png = png(256, 256, false);
        png.truncate(png.len() - 10);
        assert!(prepare(&png, "png").is_err());
        let out_of_bounds = [
            0, 0, 1, 0, 1, 0, 16, 16, 0, 0, 1, 0, 32, 0, 255, 255, 255, 255, 22, 0, 0, 0,
        ];
        assert!(prepare(&out_of_bounds, "ico").is_err());
    }
}

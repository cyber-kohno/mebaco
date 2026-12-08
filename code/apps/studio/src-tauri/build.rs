#[path = "../../../release/build-support.rs"]
mod product_build;
fn main() {
    product_build::configure(
        &std::path::PathBuf::from(std::env::var_os("CARGO_MANIFEST_DIR").unwrap()).join("../../.."),
        true,
    );
    println!("cargo:rustc-check-cfg=cfg(bundle_runner_template)");
    if std::env::var_os("CARGO_FEATURE_BUNDLE_RUNNER").is_some() {
        println!("cargo:rerun-if-changed=standalone/tauri.conf.json");
        println!("cargo:rerun-if-changed=standalone/capabilities");
        println!("cargo:rerun-if-changed=target/bundle-runner/icon.ico");
        // Use neutral Windows version metadata for the separate executable.
        std::env::set_var(
            "TAURI_CONFIG",
            r#"{"productName":"Application","identifier":"local.bundle.runner"}"#,
        );
        tauri_build::try_build(
            tauri_build::Attributes::new()
                .capabilities_path_pattern("standalone/capabilities/*.json")
                .windows_attributes(
                    tauri_build::WindowsAttributes::new()
                        .window_icon_path("target/bundle-runner/icon.ico"),
                ),
        )
        .expect("failed to configure the Bundle runner");
    } else {
        println!("cargo:rerun-if-changed=target/bundle-runner/template.exe");
        if std::path::Path::new("target/bundle-runner/template.exe").is_file() {
            println!("cargo:rustc-cfg=bundle_runner_template");
        }
        tauri_build::build();
    }
}

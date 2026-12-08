// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    #[cfg(not(feature = "bundle-runner"))]
    mebaco_studio_lib::run();
    #[cfg(feature = "bundle-runner")]
    mebaco_studio_lib::run_bundle();
}

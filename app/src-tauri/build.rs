fn main() {
    println!("cargo:rerun-if-changed=../../packages/cat/src/layout.json");
    tauri_build::build()
}

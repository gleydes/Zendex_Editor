// Janela sem console no Windows em build de release.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    zendex_editor_lib::run()
}

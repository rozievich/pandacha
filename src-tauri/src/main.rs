// No console window on Windows in release builds (it showed up as a black window behind the pet).
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() { pandacha_lib::run() }

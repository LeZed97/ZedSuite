// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // `--mcp`: started by the Claude desktop app as a local MCP server.
    // Relays stdin/stdout to the running EDC Evolution, without a window.
    let args: Vec<String> = std::env::args().collect();
    if args.iter().any(|a| a == "--mcp") {
        edc_evolution_lib::mcp::run_stdio_bridge(&args);
        return;
    }
    edc_evolution_lib::run()
}

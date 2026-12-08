// Local MCP server: lets Claude Code or the Claude desktop app work on the
// project open in EDC Evolution, with the user's own Claude subscription.
//
// The user adds EDC Evolution as an MCP server in Anthropic's own app:
//   - Claude Code:     HTTP transport, http://127.0.0.1:<port>/mcp + bearer token
//   - Claude desktop:  stdio, by launching this same executable with `--mcp`
//                      (run_stdio_bridge relays stdin/stdout to the HTTP server)
//
// The server only listens on 127.0.0.1, requires the token, and refuses
// requests coming from web pages (Origin header). Tool calls are answered by
// the editor (webview): this module forwards them as a "mcp-tool-call" event
// and waits for `mcp_tool_result`. Nothing is written to the ECU file by a
// tool: proposals are shown to the user, who applies and saves them.

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{Shutdown, TcpListener, TcpStream};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::mpsc::{channel, Sender};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};

pub const DEFAULT_PORT: u16 = 47917;
const SERVER_NAME: &str = "edc-evolution";
const PROTOCOL_VERSION: &str = "2025-06-18";
const TOOL_TIMEOUT: Duration = Duration::from_secs(180);
const MAX_BODY: usize = 8 * 1024 * 1024;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct McpConfig {
    pub enabled: bool,
    pub port: u16,
    pub token: String,
}

impl Default for McpConfig {
    fn default() -> Self {
        Self { enabled: false, port: DEFAULT_PORT, token: new_token() }
    }
}

fn new_token() -> String {
    format!("{}{}", uuid::Uuid::new_v4().simple(), uuid::Uuid::new_v4().simple())
}

struct Running {
    port: u16,
    stop: Arc<AtomicBool>,
}

#[derive(Default)]
pub struct McpState {
    config: Mutex<Option<McpConfig>>,
    running: Mutex<Option<Running>>,
    pending: Arc<Mutex<HashMap<String, Sender<Value>>>>,
    last_error: Mutex<Option<String>>,
}

static CALL_SEQ: AtomicU64 = AtomicU64::new(1);

fn config_path(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_data_dir().ok().map(|d| d.join("mcp.json"))
}

fn load_config(app: &AppHandle) -> McpConfig {
    let state = app.state::<McpState>();
    let mut guard = state.config.lock().unwrap();
    if let Some(c) = guard.as_ref() {
        return c.clone();
    }
    let cfg = config_path(app)
        .and_then(|p| std::fs::read_to_string(p).ok())
        .and_then(|s| serde_json::from_str::<McpConfig>(&s).ok())
        .filter(|c| c.token.len() >= 32 && c.port >= 1024)
        .unwrap_or_default();
    *guard = Some(cfg.clone());
    drop(guard);
    save_config(app, &cfg);
    cfg
}

fn save_config(app: &AppHandle, cfg: &McpConfig) {
    if let Some(p) = config_path(app) {
        if let Some(dir) = p.parent() {
            let _ = std::fs::create_dir_all(dir);
        }
        let _ = std::fs::write(p, serde_json::to_string_pretty(cfg).unwrap_or_default());
    }
    *app.state::<McpState>().config.lock().unwrap() = Some(cfg.clone());
}

/// Called from setup(): starts the server if the user turned it on.
pub fn init(app: &AppHandle) {
    let cfg = load_config(app);
    if cfg.enabled {
        if let Err(e) = start(app, &cfg) {
            set_error(&app, e);
        }
    }
}

fn set_error(app: &AppHandle, e: String) {
    let state = app.state::<McpState>();
    let mut guard = state.last_error.lock().unwrap();
    *guard = Some(e);
}

fn start(app: &AppHandle, cfg: &McpConfig) -> Result<(), String> {
    let state = app.state::<McpState>();
    stop(app);
    let listener = TcpListener::bind(("127.0.0.1", cfg.port))
        .map_err(|e| format!("port {} unavailable: {e}", cfg.port))?;
    let stop_flag = Arc::new(AtomicBool::new(false));
    let flag = stop_flag.clone();
    let app_handle = app.clone();
    let token = cfg.token.clone();
    std::thread::spawn(move || {
        for conn in listener.incoming() {
            if flag.load(Ordering::SeqCst) {
                break;
            }
            if let Ok(stream) = conn {
                let app = app_handle.clone();
                let token = token.clone();
                std::thread::spawn(move || {
                    let _ = handle_connection(stream, &app, &token);
                });
            }
        }
    });
    *state.running.lock().unwrap() = Some(Running { port: cfg.port, stop: stop_flag });
    *state.last_error.lock().unwrap() = None;
    Ok(())
}

fn stop(app: &AppHandle) {
    let taken = {
        let state = app.state::<McpState>();
        let mut guard = state.running.lock().unwrap();
        let taken = guard.take();
        taken
    };
    if let Some(r) = taken {
        r.stop.store(true, Ordering::SeqCst);
        // Wake the accept() loop so the thread sees the flag and exits.
        let _ = TcpStream::connect_timeout(
            &std::net::SocketAddr::from(([127, 0, 0, 1], r.port)),
            Duration::from_millis(300),
        );
    }
}

// ── HTTP ─────────────────────────────────────────────────────────────

struct Request {
    method: String,
    path: String,
    headers: HashMap<String, String>,
    body: Vec<u8>,
}

fn read_request(stream: &mut TcpStream) -> Result<Request, String> {
    stream.set_read_timeout(Some(Duration::from_secs(30))).ok();
    let mut reader = BufReader::new(stream.try_clone().map_err(|e| e.to_string())?);
    let mut line = String::new();
    reader.read_line(&mut line).map_err(|e| e.to_string())?;
    let mut parts = line.split_whitespace();
    let method = parts.next().unwrap_or("").to_string();
    let path = parts.next().unwrap_or("").to_string();
    let mut headers = HashMap::new();
    loop {
        let mut h = String::new();
        let n = reader.read_line(&mut h).map_err(|e| e.to_string())?;
        if n == 0 || h == "\r\n" || h == "\n" {
            break;
        }
        if let Some((k, v)) = h.split_once(':') {
            headers.insert(k.trim().to_ascii_lowercase(), v.trim().to_string());
        }
        if headers.len() > 100 {
            return Err("too many headers".into());
        }
    }
    let len: usize = headers.get("content-length").and_then(|v| v.parse().ok()).unwrap_or(0);
    if len > MAX_BODY {
        return Err("body too large".into());
    }
    let mut body = vec![0u8; len];
    reader.read_exact(&mut body).map_err(|e| e.to_string())?;
    Ok(Request { method, path, headers, body })
}

fn respond(stream: &mut TcpStream, status: &str, content_type: Option<&str>, body: &[u8]) {
    let mut head = format!("HTTP/1.1 {status}\r\nContent-Length: {}\r\nConnection: close\r\n", body.len());
    if let Some(ct) = content_type {
        head.push_str(&format!("Content-Type: {ct}\r\n"));
    }
    head.push_str("\r\n");
    let _ = stream.write_all(head.as_bytes());
    let _ = stream.write_all(body);
    let _ = stream.flush();
    let _ = stream.shutdown(Shutdown::Both);
}

fn origin_allowed(origin: Option<&String>) -> bool {
    match origin {
        None => true,
        Some(o) => {
            let o = o.to_ascii_lowercase();
            o == "null"
                || o.starts_with("http://127.0.0.1")
                || o.starts_with("http://localhost")
                || o.starts_with("tauri://")
        }
    }
}

fn token_ok(headers: &HashMap<String, String>, token: &str) -> bool {
    let Some(auth) = headers.get("authorization") else { return false };
    let Some(given) = auth.strip_prefix("Bearer ").or_else(|| auth.strip_prefix("bearer ")) else {
        return false;
    };
    // constant-time comparison
    let (a, b) = (given.trim().as_bytes(), token.as_bytes());
    a.len() == b.len() && a.iter().zip(b).fold(0u8, |acc, (x, y)| acc | (x ^ y)) == 0
}

fn handle_connection(mut stream: TcpStream, app: &AppHandle, token: &str) -> Result<(), String> {
    let req = read_request(&mut stream)?;
    let path = req.path.split('?').next().unwrap_or("");
    if path != "/mcp" {
        respond(&mut stream, "404 Not Found", None, b"");
        return Ok(());
    }
    if !origin_allowed(req.headers.get("origin")) {
        respond(&mut stream, "403 Forbidden", None, b"");
        return Ok(());
    }
    if !token_ok(&req.headers, token) {
        respond(&mut stream, "401 Unauthorized", Some("application/json"),
            br#"{"error":"missing or wrong EDC Evolution token"}"#);
        return Ok(());
    }
    match req.method.as_str() {
        "POST" => {}
        "DELETE" => {
            respond(&mut stream, "200 OK", None, b"");
            return Ok(());
        }
        // No server-initiated stream: plain JSON responses only.
        _ => {
            respond(&mut stream, "405 Method Not Allowed", None, b"");
            return Ok(());
        }
    }
    let parsed: Value = match serde_json::from_slice(&req.body) {
        Ok(v) => v,
        Err(_) => {
            let body = json!({"jsonrpc":"2.0","id":null,"error":{"code":-32700,"message":"Parse error"}});
            respond(&mut stream, "400 Bad Request", Some("application/json"), body.to_string().as_bytes());
            return Ok(());
        }
    };
    let replies: Vec<Value> = match &parsed {
        Value::Array(items) => items.iter().filter_map(|m| handle_message(app, m)).collect(),
        m => handle_message(app, m).into_iter().collect(),
    };
    if replies.is_empty() {
        respond(&mut stream, "202 Accepted", None, b"");
    } else {
        let body = if parsed.is_array() { Value::Array(replies) } else { replies.into_iter().next().unwrap() };
        respond(&mut stream, "200 OK", Some("application/json"), body.to_string().as_bytes());
    }
    Ok(())
}

// ── MCP ──────────────────────────────────────────────────────────────

fn handle_message(app: &AppHandle, msg: &Value) -> Option<Value> {
    let id = msg.get("id").cloned();
    let method = msg.get("method").and_then(|m| m.as_str()).unwrap_or("");
    // Notifications and responses carry no id: nothing to answer.
    let id = id?;
    let result: Result<Value, (i64, String)> = match method {
        "initialize" => {
            let requested = msg.pointer("/params/protocolVersion").and_then(|v| v.as_str());
            Ok(json!({
                "protocolVersion": requested.unwrap_or(PROTOCOL_VERSION),
                "capabilities": { "tools": {} },
                "serverInfo": { "name": SERVER_NAME, "title": "EDC Evolution", "version": env!("CARGO_PKG_VERSION") },
                "instructions": INSTRUCTIONS,
            }))
        }
        "ping" => Ok(json!({})),
        "tools/list" => Ok(json!({ "tools": tools() })),
        "tools/call" => {
            let name = msg.pointer("/params/name").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let args = msg.pointer("/params/arguments").cloned().unwrap_or(json!({}));
            Ok(call_tool(app, &name, args))
        }
        "resources/list" => Ok(json!({ "resources": [] })),
        "prompts/list" => Ok(json!({ "prompts": [] })),
        _ => Err((-32601, format!("Method not found: {method}"))),
    };
    Some(match result {
        Ok(r) => json!({"jsonrpc":"2.0","id":id,"result":r}),
        Err((code, message)) => json!({"jsonrpc":"2.0","id":id,"error":{"code":code,"message":message}}),
    })
}

const INSTRUCTIONS: &str = "EDC Evolution is an ECU map editor for Bosch EDC15/EDC16 diesel ECUs. \
These tools work on the project the user has open in the EDC Evolution editor. \
Call get_project first, then list_maps, read maps with get_map before changing them, and check the \
limiters that cap them (driver's wish, torque limiter, smoke limiter, boost target/limits, SVBL, injector \
duration, start of injection). Submit changes with propose_changes: the user reviews them cell by cell in \
EDC Evolution and decides what to apply. Be conservative and mechanically safe. Never propose changes that \
remove, disable or defeat emissions equipment or its monitoring (EGR, DPF/FAP, SCR/AdBlue, catalyst, \
lambda/NOx sensors); maps marked EMISSIONS are read-only and the app rejects changes to them.";

fn tools() -> Value {
    json!([
        {
            "name": "get_project",
            "title": "Open project",
            "description": "Vehicle, ECU and file details of the project open in the EDC Evolution editor, the change limit per cell, and how many maps have unsaved edits.",
            "inputSchema": { "type": "object", "properties": {} },
            "annotations": { "readOnlyHint": true }
        },
        {
            "name": "list_maps",
            "title": "List maps",
            "description": "All maps of the open file: address, name, size, unit, axis labels, folder, and flags (HAS_PENDING_EDITS, EMISSIONS read-only).",
            "inputSchema": { "type": "object", "properties": {} },
            "annotations": { "readOnlyHint": true }
        },
        {
            "name": "get_map",
            "title": "Read a map",
            "description": "Axes and current cell values (display units, unsaved edits included) of one map, plus storage range and resolution. Cells are addressed [row, col] as returned here.",
            "inputSchema": {
                "type": "object",
                "properties": { "address": { "type": "string", "description": "Map address from list_maps, e.g. 0x5C4A2" } },
                "required": ["address"]
            },
            "annotations": { "readOnlyHint": true }
        },
        {
            "name": "propose_changes",
            "title": "Propose map changes",
            "description": "Send calibration changes to the user for review in EDC Evolution. Values are absolute targets in display units at the [row, col] of get_map; list only changed cells. Returns what the app accepted, limited or rejected. Nothing is applied until the user approves it in the editor.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "summary": { "type": "string", "description": "What changes and why, expected effect, risks, what to log or check on a dyno." },
                    "changes": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {
                                "address": { "type": "string" },
                                "name": { "type": "string" },
                                "rationale": { "type": "string" },
                                "cells": {
                                    "type": "array",
                                    "items": {
                                        "type": "object",
                                        "properties": { "row": { "type": "integer" }, "col": { "type": "integer" }, "value": { "type": "number" } },
                                        "required": ["row", "col", "value"]
                                    }
                                }
                            },
                            "required": ["address", "name", "rationale", "cells"]
                        }
                    }
                },
                "required": ["summary", "changes"]
            },
            "annotations": { "readOnlyHint": false, "destructiveHint": false }
        }
    ])
}

fn tool_error(text: &str) -> Value {
    json!({ "content": [{ "type": "text", "text": text }], "isError": true })
}

fn call_tool(app: &AppHandle, name: &str, args: Value) -> Value {
    if !matches!(name, "get_project" | "list_maps" | "get_map" | "propose_changes") {
        return tool_error(&format!("Unknown tool {name}"));
    }
    let state = app.state::<McpState>();
    let id = format!("c{}", CALL_SEQ.fetch_add(1, Ordering::SeqCst));
    let (tx, rx) = channel::<Value>();
    state.pending.lock().unwrap().insert(id.clone(), tx);
    if app.emit("mcp-tool-call", json!({ "id": id, "name": name, "arguments": args })).is_err() {
        state.pending.lock().unwrap().remove(&id);
        return tool_error("EDC Evolution could not reach its editor window.");
    }
    let result = rx.recv_timeout(TOOL_TIMEOUT);
    state.pending.lock().unwrap().remove(&id);
    match result {
        Ok(v) => v,
        Err(_) => tool_error("EDC Evolution did not answer in time. Is the app open and responsive?"),
    }
}

// ── Commands for the webview ─────────────────────────────────────────

#[derive(Serialize)]
pub struct McpStatus {
    pub enabled: bool,
    pub running: bool,
    pub port: u16,
    pub token: String,
    pub url: String,
    pub executable: String,
    pub error: Option<String>,
}

fn status(app: &AppHandle) -> McpStatus {
    let cfg = load_config(app);
    let (running, error) = {
        let state = app.state::<McpState>();
        let running = state.running.lock().unwrap().is_some();
        let error = state.last_error.lock().unwrap().clone();
        (running, error)
    };
    McpStatus {
        enabled: cfg.enabled,
        running,
        port: cfg.port,
        url: format!("http://127.0.0.1:{}/mcp", cfg.port),
        token: cfg.token,
        executable: std::env::current_exe().map(|p| p.display().to_string()).unwrap_or_default(),
        error,
    }
}

#[tauri::command]
pub fn mcp_status(app: AppHandle) -> McpStatus {
    status(&app)
}

#[tauri::command]
pub fn mcp_set_enabled(app: AppHandle, enabled: bool) -> McpStatus {
    let mut cfg = load_config(&app);
    cfg.enabled = enabled;
    save_config(&app, &cfg);
    if enabled {
        if let Err(e) = start(&app, &cfg) {
            set_error(&app, e);
        }
    } else {
        stop(&app);
    }
    status(&app)
}

#[tauri::command]
pub fn mcp_regenerate_token(app: AppHandle) -> McpStatus {
    let mut cfg = load_config(&app);
    cfg.token = new_token();
    save_config(&app, &cfg);
    if cfg.enabled {
        if let Err(e) = start(&app, &cfg) {
            set_error(&app, e);
        }
    }
    status(&app)
}

#[tauri::command]
pub fn mcp_tool_result(app: AppHandle, id: String, result: Value) {
    if let Some(tx) = app.state::<McpState>().pending.lock().unwrap().remove(&id) {
        let _ = tx.send(result);
    }
}

// ── stdio bridge for the Claude desktop app ──────────────────────────

/// `EDC Evolution --mcp --port N --token T`: relays MCP messages between
/// stdin/stdout (how the Claude desktop app runs local servers) and the
/// running app's HTTP endpoint. No window is opened.
pub fn run_stdio_bridge(args: &[String]) {
    let mut port = DEFAULT_PORT;
    let mut token = String::new();
    let mut it = args.iter();
    while let Some(a) = it.next() {
        match a.as_str() {
            "--port" => port = it.next().and_then(|v| v.parse().ok()).unwrap_or(DEFAULT_PORT),
            "--token" => token = it.next().cloned().unwrap_or_default(),
            _ => {}
        }
    }
    let stdin = std::io::stdin();
    let mut stdout = std::io::stdout();
    for line in stdin.lock().lines() {
        let Ok(line) = line else { break };
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        let id = serde_json::from_str::<Value>(line).ok().and_then(|v| v.get("id").cloned());
        match post_local(port, &token, line) {
            Ok((code, body)) => {
                if code == 202 || body.trim().is_empty() {
                    continue;
                }
                if code == 401 {
                    if let Some(id) = id {
                        let err = json!({"jsonrpc":"2.0","id":id,"error":{"code":-32001,
                            "message":"EDC Evolution refused the token. Copy the Claude desktop settings again from EDC Evolution → Settings → Claude AI."}});
                        let _ = writeln!(stdout, "{err}");
                    }
                } else {
                    let _ = writeln!(stdout, "{}", body.trim());
                }
            }
            Err(_) => {
                if let Some(id) = id {
                    let err = json!({"jsonrpc":"2.0","id":id,"error":{"code":-32002,
                        "message":"EDC Evolution is not running, or 'Use with Claude Code / Claude desktop' is off in its Settings. Open the app, open a project, and try again."}});
                    let _ = writeln!(stdout, "{err}");
                }
            }
        }
        let _ = stdout.flush();
    }
}

fn post_local(port: u16, token: &str, body: &str) -> Result<(u16, String), String> {
    let addr = std::net::SocketAddr::from(([127, 0, 0, 1], port));
    let mut s = TcpStream::connect_timeout(&addr, Duration::from_secs(3)).map_err(|e| e.to_string())?;
    s.set_read_timeout(Some(TOOL_TIMEOUT + Duration::from_secs(10))).ok();
    let req = format!(
        "POST /mcp HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nAuthorization: Bearer {token}\r\nContent-Type: application/json\r\nAccept: application/json, text/event-stream\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
        body.len()
    );
    s.write_all(req.as_bytes()).map_err(|e| e.to_string())?;
    let mut raw = Vec::new();
    s.read_to_end(&mut raw).map_err(|e| e.to_string())?;
    let text = String::from_utf8_lossy(&raw).to_string();
    let (head, rest) = text.split_once("\r\n\r\n").unwrap_or((&text, ""));
    let code = head.split_whitespace().nth(1).and_then(|c| c.parse().ok()).unwrap_or(0);
    Ok((code, rest.to_string()))
}

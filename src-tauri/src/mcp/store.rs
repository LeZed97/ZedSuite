// Direct access to ZedSuite's on-disk project store:
//
//   %APPDATA%/com.zedsuite.app/projects/<fileId>/
//     project.json
//     original.bin
//     versions.json
//     edits-<versionId>.json
//     version-<versionId>.bin (optional imported version binary)
//
// Atomic temp+rename writes keep data safe even when ZedSuite GUI is running.

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use crate::models::DetectedMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Version {
    pub id: String,
    pub file: String,
    pub name: String,
    pub is_current: bool,
    #[serde(default)]
    pub base_version: Option<String>,
    pub created: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MapEdit {
    pub id: String,
    pub version: String,
    pub map_address: i64,
    pub payload: Value,
    pub created: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectRecord {
    pub id: String,
    pub file_name: String,
    #[serde(default)]
    pub original_name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub project_name: Option<String>,
    pub file_size: usize,
    pub file_type: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ecu_type: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub hardware_version: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub software_version: Option<String>,
    pub status: String,
    pub maps_detected: usize,
    #[serde(default)]
    pub detection_data: Value,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub maps_source: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub byte_order: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ols_ecu_name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub notes: Option<String>,
    pub created: String,
    pub updated: String,
}

pub fn app_data_root() -> Result<PathBuf, String> {
    #[cfg(target_os = "windows")]
    {
        let appdata = std::env::var("APPDATA")
            .map_err(|_| "APPDATA environment variable not set".to_string())?;
        return Ok(PathBuf::from(appdata).join("com.zedsuite.app"));
    }
    #[cfg(target_os = "macos")]
    {
        let home = std::env::var("HOME").map_err(|_| "HOME not set".to_string())?;
        return Ok(PathBuf::from(home)
            .join("Library")
            .join("Application Support")
            .join("com.zedsuite.app"));
    }
    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    {
        let base = std::env::var("XDG_DATA_HOME").unwrap_or_else(|_| {
            let home = std::env::var("HOME").unwrap_or_else(|_| ".".to_string());
            format!("{}/.local/share", home)
        });
        Ok(PathBuf::from(base).join("com.zedsuite.app"))
    }
}

/// Returns whether the MCP server is enabled in `com.zedsuite.app/mcp.json`.
/// Defaults to `true` when the file is absent so headless CLI usage works out of the box.
pub fn is_mcp_enabled() -> bool {
    let Ok(dir) = app_data_root() else {
        return true;
    };
    let path = dir.join("mcp.json");
    let Ok(raw) = fs::read_to_string(path) else {
        return true;
    };
    serde_json::from_str::<Value>(&raw)
        .ok()
        .and_then(|v| v.get("enabled").and_then(|b| b.as_bool()))
        .unwrap_or(true)
}

pub fn projects_root() -> Result<PathBuf, String> {
    if let Ok(custom) = std::env::var("ZEDSUITE_PROJECTS_DIR") {
        let p = PathBuf::from(custom);
        return Ok(p);
    }
    Ok(app_data_root()?.join("projects"))
}

pub fn repo_root() -> PathBuf {
    if let Ok(r) = std::env::var("ZEDSUITE_REPO_DIR") {
        return PathBuf::from(r);
    }
    if let Ok(cwd) = std::env::current_dir() {
        if cwd.join("src").join("lib").join("ecu").exists() {
            return cwd;
        }
        if let Some(parent) = cwd.parent() {
            if parent.join("src").join("lib").join("ecu").exists() {
                return parent.to_path_buf();
            }
        }
    }
    if let Ok(exe) = std::env::current_exe() {
        // src-tauri/target/{debug,release}/zedsuite-mcp.exe -> walk up
        for anc in exe.ancestors() {
            if anc.join("src").join("lib").join("ecu").exists() {
                return anc.to_path_buf();
            }
        }
    }
    PathBuf::from(".")
}

pub fn project_dir(file_id: &str) -> Result<PathBuf, String> {
    if file_id.is_empty() || file_id.contains('/') || file_id.contains('\\') || file_id.contains("..") {
        return Err(format!("Invalid project id: {}", file_id));
    }
    Ok(projects_root()?.join(file_id))
}

pub fn new_id() -> String {
    let u = uuid::Uuid::new_v4();
    let b = u.as_bytes();
    let chars = b"abcdefghijklmnopqrstuvwxyz0123456789";
    let mut s = String::with_capacity(15);
    for i in 0..15 {
        s.push(chars[(b[i] as usize) % chars.len()] as char);
    }
    s
}

pub fn now_iso() -> String {
    // Simple UTC ISO-8601 timestamp without extra chrono crate
    let secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs();
    let days = secs / 86400;
    let rem = secs % 86400;
    let hh = rem / 3600;
    let mm = (rem % 3600) / 60;
    let ss = rem % 60;
    let (y, m, d) = civil_from_days(days as i64);
    format!("{:04}-{:02}-{:02}T{:02}:{:02}:{:02}.000Z", y, m, d, hh, mm, ss)
}

fn civil_from_days(z: i64) -> (i64, u32, u32) {
    let z = z + 719468;
    let era = if z >= 0 { z } else { z - 146096 } / 146097;
    let doe = (z - era * 146097) as u64;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let y = yoe as i64 + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = (doy - (153 * mp + 2) / 5 + 1) as u32;
    let m = if mp < 10 { mp + 3 } else { mp - 9 } as u32;
    let y = if m <= 2 { y + 1 } else { y };
    (y, m, d)
}

pub fn write_atomic(path: &Path, bytes: &[u8]) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("mkdir failed: {}", e))?;
    }
    let tmp = path.with_extension(format!("{}.tmp", new_id()));
    fs::write(&tmp, bytes).map_err(|e| format!("write tmp failed: {}", e))?;
    if let Err(e) = fs::rename(&tmp, path) {
        let _ = fs::remove_file(&tmp);
        return Err(format!("rename failed: {}", e));
    }
    Ok(())
}

pub fn write_json_atomic<T: Serialize>(path: &Path, value: &T, pretty: bool) -> Result<(), String> {
    let data = if pretty {
        serde_json::to_vec_pretty(value)
    } else {
        serde_json::to_vec(value)
    }
    .map_err(|e| format!("serialize failed: {}", e))?;
    write_atomic(path, &data)
}

pub fn list_projects() -> Result<Vec<Value>, String> {
    let root = projects_root()?;
    if !root.exists() {
        return Ok(vec![]);
    }
    let mut out = Vec::new();
    for entry in fs::read_dir(&root).map_err(|e| format!("read_dir failed: {}", e))? {
        let entry = match entry {
            Ok(e) => e,
            Err(_) => continue,
        };
        if !entry.path().is_dir() {
            continue;
        }
        let pj = entry.path().join("project.json");
        if let Ok(raw) = fs::read_to_string(&pj) {
            if let Ok(v) = serde_json::from_str::<Value>(&raw) {
                out.push(v);
            }
        }
    }
    out.sort_by(|a, b| {
        let ca = a.get("created").and_then(|v| v.as_str()).unwrap_or("");
        let cb = b.get("created").and_then(|v| v.as_str()).unwrap_or("");
        cb.cmp(ca)
    });
    Ok(out)
}

pub fn get_project_raw(file_id: &str) -> Result<Value, String> {
    let pj = project_dir(file_id)?.join("project.json");
    let raw = fs::read_to_string(&pj).map_err(|e| format!("project not found ({}): {}", file_id, e))?;
    serde_json::from_str(&raw).map_err(|e| format!("invalid project.json: {}", e))
}

pub fn save_project_raw(file_id: &str, mut val: Value) -> Result<(), String> {
    if let Some(obj) = val.as_object_mut() {
        obj.insert("updated".to_string(), json!(now_iso()));
    }
    let pj = project_dir(file_id)?.join("project.json");
    write_json_atomic(&pj, &val, true)
}

pub fn read_project_maps(file_id: &str) -> Result<Vec<DetectedMap>, String> {
    let proj = get_project_raw(file_id)?;
    let maps_val = proj
        .get("detection_data")
        .and_then(|d| d.get("maps"))
        .cloned()
        .unwrap_or_else(|| json!([]));
    serde_json::from_value(maps_val).map_err(|e| format!("failed to parse maps: {}", e))
}

pub fn list_versions(file_id: &str) -> Result<Vec<Version>, String> {
    let vp = project_dir(file_id)?.join("versions.json");
    if !vp.exists() {
        return Ok(vec![]);
    }
    let raw = fs::read_to_string(&vp).map_err(|e| format!("read versions.json failed: {}", e))?;
    serde_json::from_str(&raw).map_err(|e| format!("parse versions.json failed: {}", e))
}

pub fn write_versions(file_id: &str, versions: &[Version]) -> Result<(), String> {
    let vp = project_dir(file_id)?.join("versions.json");
    write_json_atomic(&vp, &versions, true)
}

pub fn resolve_version(file_id: &str, version_id: Option<&str>) -> Result<Version, String> {
    let versions = list_versions(file_id)?;
    if versions.is_empty() {
        return Err(format!("No versions found for project {}", file_id));
    }
    if let Some(vid) = version_id {
        if let Some(v) = versions.iter().find(|v| v.id == vid || v.name.eq_ignore_ascii_case(vid)) {
            return Ok(v.clone());
        }
        return Err(format!("Version '{}' not found in project {}", vid, file_id));
    }
    if let Some(v) = versions.iter().find(|v| v.is_current) {
        return Ok(v.clone());
    }
    Ok(versions[0].clone())
}

pub fn create_version(file_id: &str, name: &str, base_version_id: Option<&str>, set_current: bool) -> Result<Version, String> {
    let _ = get_project_raw(file_id)?;
    let mut versions = list_versions(file_id)?;
    if set_current {
        for v in &mut versions {
            v.is_current = false;
        }
    }
    let v = Version {
        id: new_id(),
        file: file_id.to_string(),
        name: name.to_string(),
        is_current: set_current,
        base_version: base_version_id.map(|s| s.to_string()),
        created: now_iso(),
    };
    versions.push(v.clone());
    write_versions(file_id, &versions)?;
    Ok(v)
}

pub fn switch_version(file_id: &str, version_id: &str) -> Result<Version, String> {
    let mut versions = list_versions(file_id)?;
    let mut found = None;
    for v in &mut versions {
        if v.id == version_id || v.name.eq_ignore_ascii_case(version_id) {
            v.is_current = true;
            found = Some(v.clone());
        } else {
            v.is_current = false;
        }
    }
    let v = found.ok_or_else(|| format!("Version '{}' not found", version_id))?;
    write_versions(file_id, &versions)?;
    Ok(v)
}

pub fn delete_version(file_id: &str, version_id: &str) -> Result<(), String> {
    let mut versions = list_versions(file_id)?;
    let idx = versions
        .iter()
        .position(|v| v.id == version_id || v.name.eq_ignore_ascii_case(version_id))
        .ok_or_else(|| format!("Version '{}' not found", version_id))?;
    if versions[idx].name == "Ori" {
        return Err("Cannot delete Ori version".to_string());
    }
    if versions.len() <= 1 {
        return Err("Cannot delete the last version".to_string());
    }
    let removed = versions.remove(idx);
    if removed.is_current {
        if let Some(last) = versions.last_mut() {
            last.is_current = true;
        }
    }
    write_versions(file_id, &versions)?;
    let dir = project_dir(file_id)?;
    let _ = fs::remove_file(dir.join(format!("edits-{}.json", removed.id)));
    let _ = fs::remove_file(dir.join(format!("version-{}.bin", removed.id)));
    let _ = fs::remove_file(dir.join(format!("version-{}-maps.json", removed.id)));
    Ok(())
}

pub fn read_version_bytes(file_id: &str, version_id: &str) -> Result<Vec<u8>, String> {
    let dir = project_dir(file_id)?;
    let vbin = dir.join(format!("version-{}.bin", version_id));
    if vbin.exists() {
        return fs::read(&vbin).map_err(|e| format!("read version binary failed: {}", e));
    }
    fs::read(dir.join("original.bin")).map_err(|e| format!("read original.bin failed: {}", e))
}

pub fn list_edits(file_id: &str, version_id: &str) -> Result<Vec<MapEdit>, String> {
    let ep = project_dir(file_id)?.join(format!("edits-{}.json", version_id));
    if !ep.exists() {
        return Ok(vec![]);
    }
    let raw = fs::read_to_string(&ep).map_err(|e| format!("read edits failed: {}", e))?;
    serde_json::from_str(&raw).map_err(|e| format!("parse edits failed: {}", e))
}

pub fn save_edits(file_id: &str, version_id: &str, edits: &[MapEdit]) -> Result<(), String> {
    let ep = project_dir(file_id)?.join(format!("edits-{}.json", version_id));
    write_json_atomic(&ep, &edits, false)
}

/// Extract saved cell edits for a single map address: (row, col) -> displayed value.
pub fn map_edits_for(edits: &[MapEdit], map_address: u32) -> HashMap<(usize, usize), f64> {
    let mut map = HashMap::new();
    for edit in edits {
        if edit.map_address == map_address as i64 {
            if let Some(arr) = edit.payload.get("changedCells").and_then(|v| v.as_array()) {
                for cell in arr {
                    let r = cell.get("row").and_then(|v| v.as_u64());
                    let c = cell.get("col").and_then(|v| v.as_u64());
                    let val = cell.get("value").and_then(|v| v.as_f64());
                    if let (Some(r), Some(c), Some(val)) = (r, c, val) {
                        map.insert((r as usize, c as usize), val);
                    }
                }
            }
        }
    }
    map
}

/// Upsert changed cells for a map address in edits-<versionId>.json (preserving other maps & binary edits).
pub fn upsert_map_edits(
    file_id: &str,
    version_id: &str,
    map_address: u32,
    merged_cells: &HashMap<(usize, usize), f64>,
) -> Result<(), String> {
    let mut edits = list_edits(file_id, version_id)?;
    edits.retain(|e| e.map_address != map_address as i64);
    if !merged_cells.is_empty() {
        let mut cells: Vec<Value> = merged_cells
            .iter()
            .map(|((r, c), v)| json!({ "row": r, "col": c, "value": v }))
            .collect();
        cells.sort_by_key(|v| (
            v.get("row").and_then(|x| x.as_u64()).unwrap_or(0),
            v.get("col").and_then(|x| x.as_u64()).unwrap_or(0),
        ));
        edits.push(MapEdit {
            id: new_id(),
            version: version_id.to_string(),
            map_address: map_address as i64,
            payload: json!({ "changedCells": cells }),
            created: now_iso(),
        });
    }
    save_edits(file_id, version_id, &edits)
}

/// Upsert raw binary byte changes (map_address = -1, payload.type = "binary") — same format as ZedSuite DTC & hex edits.
pub fn upsert_binary_edits(
    file_id: &str,
    version_id: &str,
    changes: &[(usize, u8, u8)], // (address, oldValue, newValue)
) -> Result<(), String> {
    let mut edits = list_edits(file_id, version_id)?;
    let mut merged: HashMap<usize, (u8, u8)> = HashMap::new();
    for e in &edits {
        if e.map_address == -1 && e.payload.get("type").and_then(|v| v.as_str()) == Some("binary") {
            if let Some(arr) = e.payload.get("changes").and_then(|v| v.as_array()) {
                for ch in arr {
                    if let (Some(a), Some(o), Some(n)) = (
                        ch.get("address").and_then(|v| v.as_u64()),
                        ch.get("oldValue").and_then(|v| v.as_u64()),
                        ch.get("newValue").and_then(|v| v.as_u64()),
                    ) {
                        merged.insert(a as usize, (o as u8, n as u8));
                    }
                }
            }
        }
    }
    for &(addr, old_v, new_v) in changes {
        let orig = merged.get(&addr).map(|(o, _)| *o).unwrap_or(old_v);
        if new_v == orig {
            merged.remove(&addr);
        } else {
            merged.insert(addr, (orig, new_v));
        }
    }
    edits.retain(|e| !(e.map_address == -1 && e.payload.get("type").and_then(|v| v.as_str()) == Some("binary")));
    if !merged.is_empty() {
        let mut keys: Vec<usize> = merged.keys().copied().collect();
        keys.sort();
        let arr: Vec<Value> = keys
            .into_iter()
            .map(|a| {
                let (o, n) = merged[&a];
                json!({ "address": a, "oldValue": o, "newValue": n })
            })
            .collect();
        edits.push(MapEdit {
            id: new_id(),
            version: version_id.to_string(),
            map_address: -1,
            payload: json!({ "type": "binary", "changes": arr }),
            created: now_iso(),
        });
    }
    save_edits(file_id, version_id, &edits)
}

/// Apply all edits (both map edits and raw binary/DTC edits) to produce the effective binary bytes.
pub fn build_effective_binary(
    file_id: &str,
    version_id: &str,
    ecu_type: Option<&str>,
    byte_order: Option<&str>,
    maps: &[DetectedMap],
) -> Result<Vec<u8>, String> {
    let mut bytes = read_version_bytes(file_id, version_id)?;
    let edits = list_edits(file_id, version_id)?;

    // 1. Apply raw binary edits (map_address = -1)
    for e in &edits {
        if e.map_address == -1 && e.payload.get("type").and_then(|v| v.as_str()) == Some("binary") {
            if let Some(arr) = e.payload.get("changes").and_then(|v| v.as_array()) {
                for ch in arr {
                    if let (Some(addr), Some(nv)) = (
                        ch.get("address").and_then(|v| v.as_u64()),
                        ch.get("newValue").and_then(|v| v.as_u64()),
                    ) {
                        let a = addr as usize;
                        if a < bytes.len() {
                            bytes[a] = nv as u8;
                        }
                    }
                }
            }
        }
    }

    // 2. Apply map edits using exact ZedSuite layout
    for e in &edits {
        if e.map_address < 0 {
            continue;
        }
        let addr = e.map_address as u32;
        if let Some(map) = maps.iter().find(|m| m.address == addr) {
            let layout = crate::mcp::layout::resolve_layout(map);
            let big_endian = crate::mcp::layout::is_map_big_endian(map, ecu_type, byte_order);
            if let Some(arr) = e.payload.get("changedCells").and_then(|v| v.as_array()) {
                for cell in arr {
                    if let (Some(r), Some(c), Some(val)) = (
                        cell.get("row").and_then(|v| v.as_u64()),
                        cell.get("col").and_then(|v| v.as_u64()),
                        cell.get("value").and_then(|v| v.as_f64()),
                    ) {
                        crate::mcp::layout::write_cell(
                            &mut bytes,
                            map,
                            &layout,
                            r as usize,
                            c as usize,
                            val,
                            big_endian,
                        );
                    }
                }
            }
        }
    }

    Ok(bytes)
}

pub fn create_project(
    file_name: &str,
    project_name: Option<&str>,
    binary: &[u8],
    ecu_type: Option<&str>,
    hardware_version: Option<&str>,
    software_version: Option<&str>,
    detection_data: Value,
    maps_source: Option<&str>,
    byte_order: Option<&str>,
) -> Result<(String, Version), String> {
    let root = projects_root()?;
    fs::create_dir_all(&root).map_err(|e| format!("create projects dir failed: {}", e))?;
    let id = new_id();
    let dir = root.join(&id);
    fs::create_dir_all(&dir).map_err(|e| format!("create project dir failed: {}", e))?;

    let created = now_iso();
    let ext = Path::new(file_name)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("bin")
        .to_lowercase();
    let maps_detected = detection_data
        .get("total_maps")
        .and_then(|v| v.as_u64())
        .unwrap_or(0) as usize;

    let record = ProjectRecord {
        id: id.clone(),
        file_name: file_name.to_string(),
        original_name: file_name.to_string(),
        project_name: project_name.map(|s| s.to_string()),
        file_size: binary.len(),
        file_type: ext,
        ecu_type: ecu_type.map(|s| s.to_string()),
        hardware_version: hardware_version.map(|s| s.to_string()),
        software_version: software_version.map(|s| s.to_string()),
        status: "completed".to_string(),
        maps_detected,
        detection_data,
        maps_source: maps_source.map(|s| s.to_string()),
        byte_order: byte_order.map(|s| s.to_string()),
        ols_ecu_name: None,
        notes: None,
        created: created.clone(),
        updated: created.clone(),
    };

    let ori = Version {
        id: new_id(),
        file: id.clone(),
        name: "Ori".to_string(),
        is_current: true,
        base_version: None,
        created,
    };

    let res = (|| -> Result<(), String> {
        fs::write(dir.join("original.bin"), binary)
            .map_err(|e| format!("write original.bin failed: {}", e))?;
        write_json_atomic(&dir.join("versions.json"), &vec![&ori], true)?;
        write_json_atomic(&dir.join("project.json"), &record, true)?;
        Ok(())
    })();

    if let Err(e) = res {
        let _ = fs::remove_dir_all(&dir);
        return Err(e);
    }

    Ok((id, ori))
}

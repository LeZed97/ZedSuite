// Token-efficient MCP tool registry and handlers for ZedSuite.
// Outputs are compact TSV / matrix strings so LLM context usage stays minimal.

use serde_json::{json, Value};
use std::fs;
use std::path::Path;

use crate::detector::{ECUIdentifier, MapDetector};
use crate::mcp::{checksum, dtc, layout, power, store};
use crate::models::{DetectedMap, MapDimensions};

fn parse_addr(v: &Value) -> Result<u32, String> {
    if let Some(n) = v.as_u64() {
        return Ok(n as u32);
    }
    if let Some(s) = v.as_str() {
        let t = s.trim();
        let hex = t.strip_prefix("0x").or_else(|| t.strip_prefix("0X"));
        if let Some(h) = hex {
            return u32::from_str_radix(h, 16).map_err(|e| format!("bad hex addr '{}': {}", s, e));
        }
        return t.parse::<u32>().map_err(|e| format!("bad addr '{}': {}", s, e));
    }
    Err("missing or invalid address".into())
}

fn req_str<'a>(args: &'a Value, key: &str) -> Result<&'a str, String> {
    args.get(key)
        .and_then(|v| v.as_str())
        .ok_or_else(|| format!("missing required string arg '{}'", key))
}

fn opt_str<'a>(args: &'a Value, key: &str) -> Option<&'a str> {
    args.get(key).and_then(|v| v.as_str())
}

fn fmt_num(v: f64) -> String {
    if v.fract().abs() < 1e-6 {
        format!("{:.0}", v)
    } else if (v * 10.0).fract().abs() < 1e-4 {
        format!("{:.1}", v)
    } else if (v * 100.0).fract().abs() < 1e-3 {
        format!("{:.2}", v)
    } else {
        format!("{:.3}", v)
    }
}

fn map_dims_str(m: &DetectedMap) -> String {
    match &m.dimensions {
        MapDimensions::OneDimensional { length } => format!("1x{}", length),
        MapDimensions::TwoDimensional { rows, cols } => format!("{}x{}", rows, cols),
        MapDimensions::ThreeDimensional { x, y, z } => format!("{}x{}x{}", x, y, z),
    }
}

fn resolve_map<'a>(maps: &'a [DetectedMap], addr_or_name: &Value) -> Result<&'a DetectedMap, String> {
    if let Ok(addr) = parse_addr(addr_or_name) {
        if let Some(m) = maps.iter().find(|m| m.address == addr) {
            return Ok(m);
        }
        return Err(format!("map @0x{:X} not found", addr));
    }
    if let Some(q) = addr_or_name.as_str() {
        let ql = q.to_lowercase();
        if let Some(m) = maps.iter().find(|m| m.name.as_deref().unwrap_or("").to_lowercase() == ql) {
            return Ok(m);
        }
        if let Some(m) = maps.iter().find(|m| m.name.as_deref().unwrap_or("").to_lowercase().contains(&ql)) {
            return Ok(m);
        }
        return Err(format!("map matching '{}' not found", q));
    }
    Err("provide map address (hex/int) or name".into())
}

pub fn list_tools() -> Value {
    json!([
        {
            "name": "list_projects",
            "description": "List ZedSuite projects (compact TSV: id|name|ecu|size|maps|sw|hw).",
            "inputSchema": { "type": "object", "properties": {} }
        },
        {
            "name": "get_project",
            "description": "Get compact metadata + versions for one project.",
            "inputSchema": {
                "type": "object",
                "properties": { "project_id": { "type": "string" } },
                "required": ["project_id"]
            }
        },
        {
            "name": "create_project",
            "description": "Create a new ZedSuite project from a local .bin/.ols/.ori file, identify ECU and detect maps.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "file_path": { "type": "string" },
                    "project_name": { "type": "string" },
                    "tuned_mode": { "type": "boolean" }
                },
                "required": ["file_path"]
            }
        },
        {
            "name": "identify_ecu",
            "description": "Identify ECU family/HW/SW of a binary file path.",
            "inputSchema": {
                "type": "object",
                "properties": { "file_path": { "type": "string" } },
                "required": ["file_path"]
            }
        },
        {
            "name": "list_versions",
            "description": "List versions of a project (id|name|current|edits_count).",
            "inputSchema": {
                "type": "object",
                "properties": { "project_id": { "type": "string" } },
                "required": ["project_id"]
            }
        },
        {
            "name": "create_version",
            "description": "Create a new version in a project (optionally copy edits from base_version).",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "project_id": { "type": "string" },
                    "name": { "type": "string" },
                    "base_version": { "type": "string" },
                    "copy_edits": { "type": "boolean" },
                    "set_current": { "type": "boolean" }
                },
                "required": ["project_id", "name"]
            }
        },
        {
            "name": "switch_version",
            "description": "Set the active version of a project.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "project_id": { "type": "string" },
                    "version": { "type": "string" }
                },
                "required": ["project_id", "version"]
            }
        },
        {
            "name": "list_maps",
            "description": "List maps of a project (compact TSV: addr|name|cat|dims|type|unit|cb|edited).",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "project_id": { "type": "string" },
                    "version": { "type": "string" },
                    "query": { "type": "string" },
                    "category": { "type": "string" },
                    "codeblock": { "type": "integer" },
                    "edited_only": { "type": "boolean" },
                    "offset": { "type": "integer" },
                    "limit": { "type": "integer" }
                },
                "required": ["project_id"]
            }
        },
        {
            "name": "read_map",
            "description": "Read a map as compact matrix TSV with axes. Supports row/col slicing, raw values, and diff_only.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "project_id": { "type": "string" },
                    "map": { "description": "Map address (0x... or int) or name substring" },
                    "version": { "type": "string" },
                    "raw": { "type": "boolean" },
                    "diff_only": { "type": "boolean" },
                    "r0": { "type": "integer" },
                    "r1": { "type": "integer" },
                    "c0": { "type": "integer" },
                    "c1": { "type": "integer" }
                },
                "required": ["project_id", "map"]
            }
        },
        {
            "name": "edit_map",
            "description": "Edit cells in a map (saved to edits-<version>.json). Use sparse `cells: [[r,c,val],...]` or region `op` ('set'|'add'|'mul'|'clamp') with `value` and optional r0/r1/c0/c1.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "project_id": { "type": "string" },
                    "map": { "description": "Map address (0x... or int) or name substring" },
                    "version": { "type": "string" },
                    "cells": { "type": "array", "items": { "type": "array" } },
                    "op": { "type": "string", "enum": ["set", "add", "mul", "clamp_min", "clamp_max", "revert"] },
                    "value": { "type": "number" },
                    "r0": { "type": "integer" },
                    "r1": { "type": "integer" },
                    "c0": { "type": "integer" },
                    "c1": { "type": "integer" }
                },
                "required": ["project_id", "map"]
            }
        },
        {
            "name": "diff_versions",
            "description": "Compact diff of map/binary edits between two versions (defaults to Ori vs current).",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "project_id": { "type": "string" },
                    "version_a": { "type": "string" },
                    "version_b": { "type": "string" }
                },
                "required": ["project_id"]
            }
        },
        {
            "name": "read_hex",
            "description": "Read raw bytes from a project's effective binary (compact hex+ascii).",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "project_id": { "type": "string" },
                    "address": { "description": "Start offset (0x... or int)" },
                    "length": { "type": "integer" },
                    "version": { "type": "string" }
                },
                "required": ["project_id", "address"]
            }
        },
        {
            "name": "write_hex",
            "description": "Patch raw bytes at address in a version (saved as binary edit in edits-<version>.json).",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "project_id": { "type": "string" },
                    "address": { "description": "Start offset (0x... or int)" },
                    "hex": { "type": "string", "description": "Hex bytes e.g. 'FF FF 00'" },
                    "version": { "type": "string" }
                },
                "required": ["project_id", "address", "hex"]
            }
        },
        {
            "name": "search_bytes",
            "description": "Search hex byte pattern in project binary (returns up to `limit` offsets).",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "project_id": { "type": "string" },
                    "hex": { "type": "string" },
                    "version": { "type": "string" },
                    "limit": { "type": "integer" }
                },
                "required": ["project_id", "hex"]
            }
        },
        {
            "name": "list_dtcs",
            "description": "Scan and list DTCs in a project (compact TSV: code|vag|addr|cb|on/off|sys|desc). Filter by `query`, `enabled_only`/`disabled_only`.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "project_id": { "type": "string" },
                    "version": { "type": "string" },
                    "query": { "type": "string" },
                    "enabled_only": { "type": "boolean" },
                    "disabled_only": { "type": "boolean" },
                    "limit": { "type": "integer" }
                },
                "required": ["project_id"]
            }
        },
        {
            "name": "set_dtc",
            "description": "Enable or disable a DTC (by P-code like 'P0401' or VAG numeric code). Saved to edits-<version>.json.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "project_id": { "type": "string" },
                    "code": { "type": "string" },
                    "enabled": { "type": "boolean" },
                    "version": { "type": "string" }
                },
                "required": ["project_id", "code", "enabled"]
            }
        },
        {
            "name": "checksum",
            "description": "Verify or fix ECU checksums (EDC15P/VM v4.1 and EDC16). If fix=true, saves checksum bytes into edits-<version>.json.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "project_id": { "type": "string" },
                    "version": { "type": "string" },
                    "fix": { "type": "boolean" }
                },
                "required": ["project_id"]
            }
        },
        {
            "name": "estimate_power",
            "description": "Run virtual dyno power/torque estimation on a project version (compact RPM/HP/Nm/boost/limit table).",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "project_id": { "type": "string" },
                    "version": { "type": "string" },
                    "cylinders": { "type": "integer" },
                    "displacement_l": { "type": "number" },
                    "efficiency": { "type": "number" },
                    "codeblock": { "type": "integer" }
                },
                "required": ["project_id"]
            }
        },
        {
            "name": "export_bin",
            "description": "Export a project version to a .bin file (applies all map+binary edits, optionally fixes checksum).",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "project_id": { "type": "string" },
                    "output_path": { "type": "string" },
                    "version": { "type": "string" },
                    "fix_checksum": { "type": "boolean" }
                },
                "required": ["project_id", "output_path"]
            }
        }
    ])
}

pub fn call_tool(name: &str, args: &Value) -> Result<String, String> {
    match name {
        "list_projects" => tool_list_projects(),
        "get_project" => tool_get_project(args),
        "create_project" => tool_create_project(args),
        "identify_ecu" => tool_identify_ecu(args),
        "list_versions" => tool_list_versions(args),
        "create_version" => tool_create_version(args),
        "switch_version" => tool_switch_version(args),
        "list_maps" => tool_list_maps(args),
        "read_map" => tool_read_map(args),
        "edit_map" => tool_edit_map(args),
        "diff_versions" => tool_diff_versions(args),
        "read_hex" => tool_read_hex(args),
        "write_hex" => tool_write_hex(args),
        "search_bytes" => tool_search_bytes(args),
        "list_dtcs" => tool_list_dtcs(args),
        "set_dtc" => tool_set_dtc(args),
        "checksum" => tool_checksum(args),
        "estimate_power" => tool_estimate_power(args),
        "export_bin" => tool_export_bin(args),
        _ => Err(format!("Unknown tool: {}", name)),
    }
}

fn tool_list_projects() -> Result<String, String> {
    let projects = store::list_projects()?;
    if projects.is_empty() {
        return Ok("0 projects (dir: ".to_string() + &store::projects_root()?.display().to_string() + ")");
    }
    let mut out = vec!["id|name|ecu|size|maps|sw|hw".to_string()];
    for p in projects {
        let id = p.get("id").and_then(|v| v.as_str()).unwrap_or("");
        let name = p.get("project_name").or_else(|| p.get("file_name")).and_then(|v| v.as_str()).unwrap_or("");
        let ecu = p.get("ecu_type").and_then(|v| v.as_str()).unwrap_or("?");
        let sz = p.get("file_size").and_then(|v| v.as_u64()).unwrap_or(0);
        let maps = p.get("maps_detected").and_then(|v| v.as_u64()).unwrap_or(0);
        let sw = p.get("software_version").and_then(|v| v.as_str()).unwrap_or("-");
        let hw = p.get("hardware_version").and_then(|v| v.as_str()).unwrap_or("-");
        out.push(format!("{}|{}|{}|{}|{}|{}|{}", id, name, ecu, sz, maps, sw, hw));
    }
    Ok(out.join("\n"))
}

fn tool_get_project(args: &Value) -> Result<String, String> {
    let pid = req_str(args, "project_id")?;
    let p = store::get_project_raw(pid)?;
    let vers = store::list_versions(pid)?;
    let mut out = Vec::new();
    out.push(format!(
        "id={} name={} ecu={} size={} maps={} sw={} hw={} bo={}",
        pid,
        p.get("project_name").or_else(|| p.get("file_name")).and_then(|v| v.as_str()).unwrap_or("?"),
        p.get("ecu_type").and_then(|v| v.as_str()).unwrap_or("?"),
        p.get("file_size").and_then(|v| v.as_u64()).unwrap_or(0),
        p.get("maps_detected").and_then(|v| v.as_u64()).unwrap_or(0),
        p.get("software_version").and_then(|v| v.as_str()).unwrap_or("-"),
        p.get("hardware_version").and_then(|v| v.as_str()).unwrap_or("-"),
        p.get("byte_order").and_then(|v| v.as_str()).unwrap_or("auto"),
    ));
    out.push("versions: id|name|cur|edits".into());
    for v in vers {
        let ec = store::list_edits(pid, &v.id).map(|e| e.len()).unwrap_or(0);
        out.push(format!("  {}|{}|{}|{}", v.id, v.name, if v.is_current { "*" } else { "-" }, ec));
    }
    Ok(out.join("\n"))
}

fn tool_identify_ecu(args: &Value) -> Result<String, String> {
    let path = req_str(args, "file_path")?;
    let data = fs::read(path).map_err(|e| format!("read failed: {}", e))?;
    let id = ECUIdentifier::identify(&data);
    Ok(format!(
        "mfg={} ecu={:?} var={} sw={} hw={} pn={} conf={:.0}% size={}",
        id.manufacturer.display_name(),
        id.ecu_type,
        id.variant.as_deref().unwrap_or("-"),
        id.software_version.as_deref().unwrap_or("-"),
        id.hardware_version.as_deref().unwrap_or("-"),
        id.part_number.as_deref().unwrap_or("-"),
        id.confidence * 100.0,
        data.len()
    ))
}

fn tool_create_project(args: &Value) -> Result<String, String> {
    let path_str = req_str(args, "file_path")?;
    let tuned_mode = args.get("tuned_mode").and_then(|v| v.as_bool()).unwrap_or(false);
    let data = fs::read(path_str).map_err(|e| format!("read failed: {}", e))?;
    let file_name = Path::new(path_str)
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("dump.bin");

    let ecu_id = ECUIdentifier::identify(&data);
    let ecu_type_str = format!("{:?}", ecu_id.ecu_type);
    let detector = MapDetector::new();
    let maps = detector.detect_maps_with_options(&data, Some(ecu_type_str.as_str()), tuned_mode);
    let det_json = json!({
        "success": true,
        "maps": maps,
        "total_maps": maps.len(),
        "file_size": data.len(),
        "detector_version": crate::commands::DETECTOR_VERSION,
    });
    let bo = if ecu_type_str.to_uppercase().contains("EDC16") { Some("hilo") } else { Some("lohi") };

    let (pid, ori) = store::create_project(
        file_name,
        opt_str(args, "project_name"),
        &data,
        Some(&ecu_type_str),
        ecu_id.hardware_version.as_deref(),
        ecu_id.software_version.as_deref(),
        det_json,
        Some("detector"),
        bo,
    )?;
    Ok(format!(
        "created project_id={} ori_version_id={} ecu={} maps={} size={}",
        pid, ori.id, ecu_type_str, maps.len(), data.len()
    ))
}

fn tool_list_versions(args: &Value) -> Result<String, String> {
    let pid = req_str(args, "project_id")?;
    let vers = store::list_versions(pid)?;
    let mut out = vec!["id|name|cur|edits".to_string()];
    for v in vers {
        let ec = store::list_edits(pid, &v.id).map(|e| e.len()).unwrap_or(0);
        out.push(format!("{}|{}|{}|{}", v.id, v.name, if v.is_current { "*" } else { "-" }, ec));
    }
    Ok(out.join("\n"))
}

fn tool_create_version(args: &Value) -> Result<String, String> {
    let pid = req_str(args, "project_id")?;
    let name = req_str(args, "name")?;
    let set_cur = args.get("set_current").and_then(|v| v.as_bool()).unwrap_or(true);
    let copy_edits = args.get("copy_edits").and_then(|v| v.as_bool()).unwrap_or(true);
    let base_ver = match opt_str(args, "base_version") {
        Some(bv) => Some(store::resolve_version(pid, Some(bv))?),
        None => store::resolve_version(pid, None).ok(),
    };
    let v = store::create_version(pid, name, base_ver.as_ref().map(|b| b.id.as_str()), set_cur)?;
    if copy_edits {
        if let Some(bv) = &base_ver {
            let edits = store::list_edits(pid, &bv.id)?;
            if !edits.is_empty() {
                store::save_edits(pid, &v.id, &edits)?;
            }
        }
    }
    Ok(format!("created version_id={} name={} current={}", v.id, v.name, v.is_current))
}

fn tool_switch_version(args: &Value) -> Result<String, String> {
    let pid = req_str(args, "project_id")?;
    let ver = req_str(args, "version")?;
    let v = store::switch_version(pid, ver)?;
    Ok(format!("active version_id={} name={}", v.id, v.name))
}

fn tool_list_maps(args: &Value) -> Result<String, String> {
    let pid = req_str(args, "project_id")?;
    let ver = store::resolve_version(pid, opt_str(args, "version"))?;
    let maps = store::read_project_maps(pid)?;
    let edits = store::list_edits(pid, &ver.id)?;
    let edited_addrs: std::collections::HashSet<u32> = edits
        .iter()
        .filter(|e| e.map_address >= 0)
        .map(|e| e.map_address as u32)
        .collect();

    let query = opt_str(args, "query").map(|s| s.to_lowercase());
    let cat = opt_str(args, "category").map(|s| s.to_lowercase());
    let cb = args.get("codeblock").and_then(|v| v.as_u64()).map(|v| v as u32);
    let edited_only = args.get("edited_only").and_then(|v| v.as_bool()).unwrap_or(false);
    let offset = args.get("offset").and_then(|v| v.as_u64()).unwrap_or(0) as usize;
    let limit = args.get("limit").and_then(|v| v.as_u64()).unwrap_or(100) as usize;

    let filtered: Vec<&DetectedMap> = maps
        .iter()
        .filter(|m| {
            if edited_only && !edited_addrs.contains(&m.address) {
                return false;
            }
            if let Some(c) = cb {
                if m.codeblock_id != Some(c) {
                    return false;
                }
            }
            if let Some(ref cq) = cat {
                if !m.category.as_deref().unwrap_or("").to_lowercase().contains(cq) {
                    return false;
                }
            }
            if let Some(ref q) = query {
                let hay = format!(
                    "{} {} 0x{:x}",
                    m.name.as_deref().unwrap_or(""),
                    m.category.as_deref().unwrap_or(""),
                    m.address
                )
                .to_lowercase();
                if !hay.contains(q) {
                    return false;
                }
            }
            true
        })
        .collect();

    let total = filtered.len();
    let mut out = vec![format!("maps {}/{} (ver={}) | addr|name|cat|dims|type|unit|cb|ed", total.min(limit), total, ver.name)];
    for m in filtered.into_iter().skip(offset).take(limit) {
        out.push(format!(
            "0x{:X}|{}|{}|{}|{:?}|{}|{}|{}",
            m.address,
            m.name.as_deref().unwrap_or("?"),
            m.category.as_deref().unwrap_or("-"),
            map_dims_str(m),
            m.data_type,
            m.unit.as_deref().unwrap_or("-"),
            m.codeblock_id.map(|c| c.to_string()).unwrap_or_else(|| "-".into()),
            if edited_addrs.contains(&m.address) { "*" } else { "" },
        ));
    }
    Ok(out.join("\n"))
}

fn tool_read_map(args: &Value) -> Result<String, String> {
    let pid = req_str(args, "project_id")?;
    let proj = store::get_project_raw(pid)?;
    let ecu_type = proj.get("ecu_type").and_then(|v| v.as_str());
    let bo = proj.get("byte_order").and_then(|v| v.as_str());
    let ver = store::resolve_version(pid, opt_str(args, "version"))?;
    let maps = store::read_project_maps(pid)?;
    let m = resolve_map(&maps, args.get("map").ok_or("missing 'map'")?)?;
    let raw_mode = args.get("raw").and_then(|v| v.as_bool()).unwrap_or(false);
    let diff_only = args.get("diff_only").and_then(|v| v.as_bool()).unwrap_or(false);

    let orig_bytes = store::read_version_bytes(pid, &ver.id)?;
    let edits = store::list_edits(pid, &ver.id)?;
    let cell_edits = store::map_edits_for(&edits, m.address);

    let lay = layout::resolve_layout(m);
    let be = layout::is_map_big_endian(m, ecu_type, bo);
    let (ax, ay) = layout::read_axes(&orig_bytes, m, &lay, ecu_type, be);

    let r0 = args.get("r0").and_then(|v| v.as_u64()).unwrap_or(0) as usize;
    let r1 = args.get("r1").and_then(|v| v.as_u64()).map(|v| (v as usize).min(lay.rows)).unwrap_or(lay.rows);
    let c0 = args.get("c0").and_then(|v| v.as_u64()).unwrap_or(0) as usize;
    let c1 = args.get("c1").and_then(|v| v.as_u64()).map(|v| (v as usize).min(lay.cols)).unwrap_or(lay.cols);

    let factor = m.correction_factor.unwrap_or(1.0);
    let offset = m.offset.unwrap_or(0.0);

    let mut out = Vec::new();
    out.push(format!(
        "{} @0x{:X} {}x{} {:?} unit={} f={} o={} be={} ver={} edits={}",
        m.name.as_deref().unwrap_or("?"),
        m.address,
        lay.rows,
        lay.cols,
        m.data_type,
        m.unit.as_deref().unwrap_or("-"),
        factor,
        offset,
        be,
        ver.name,
        cell_edits.len()
    ));

    if diff_only {
        if cell_edits.is_empty() {
            out.push("(no edits)".into());
            return Ok(out.join("\n"));
        }
        out.push("r,c|orig->new".into());
        let mut keys: Vec<(usize, usize)> = cell_edits.keys().copied().collect();
        keys.sort();
        for (r, c) in keys {
            let orig = layout::read_cell(&orig_bytes, m, &lay, r, c, be, false);
            let nv = cell_edits[&(r, c)];
            out.push(format!("{},{}|{}->{}", r, c, fmt_num(orig), fmt_num(nv)));
        }
        return Ok(out.join("\n"));
    }

    // X axis header
    let x_hdr: Vec<String> = (c0..c1)
        .map(|c| fmt_num(*ax.values.get(c).unwrap_or(&(c as f64))))
        .collect();
    out.push(format!("y\\x\t{}", x_hdr.join("\t")));

    for r in r0..r1 {
        let mut row_s = Vec::with_capacity(c1 - c0 + 1);
        row_s.push(fmt_num(*ay.values.get(r).unwrap_or(&(r as f64))));
        for c in c0..c1 {
            let v = if !raw_mode {
                cell_edits
                    .get(&(r, c))
                    .copied()
                    .unwrap_or_else(|| layout::read_cell(&orig_bytes, m, &lay, r, c, be, false))
            } else {
                layout::read_cell(&orig_bytes, m, &lay, r, c, be, true)
            };
            let mark = if cell_edits.contains_key(&(r, c)) { "*" } else { "" };
            row_s.push(format!("{}{}", fmt_num(v), mark));
        }
        out.push(row_s.join("\t"));
    }
    Ok(out.join("\n"))
}

fn tool_edit_map(args: &Value) -> Result<String, String> {
    let pid = req_str(args, "project_id")?;
    let proj = store::get_project_raw(pid)?;
    let ecu_type = proj.get("ecu_type").and_then(|v| v.as_str());
    let bo = proj.get("byte_order").and_then(|v| v.as_str());
    let ver = store::resolve_version(pid, opt_str(args, "version"))?;
    let maps = store::read_project_maps(pid)?;
    let m = resolve_map(&maps, args.get("map").ok_or("missing 'map'")?)?;

    let orig_bytes = store::read_version_bytes(pid, &ver.id)?;
    let edits = store::list_edits(pid, &ver.id)?;
    let mut cell_edits = store::map_edits_for(&edits, m.address);

    let lay = layout::resolve_layout(m);
    let be = layout::is_map_big_endian(m, ecu_type, bo);
    let mut changed = 0usize;

    if let Some(cells) = args.get("cells").and_then(|v| v.as_array()) {
        for item in cells {
            let Some(arr) = item.as_array() else { continue };
            if arr.len() != 3 {
                return Err("each entry in 'cells' must be [row, col, value]".into());
            }
            let r = arr[0].as_u64().ok_or("invalid row")? as usize;
            let c = arr[1].as_u64().ok_or("invalid col")? as usize;
            let v = arr[2].as_f64().ok_or("invalid value")?;
            if r >= lay.rows || c >= lay.cols {
                return Err(format!("cell ({},{}) out of bounds ({}x{})", r, c, lay.rows, lay.cols));
            }
            cell_edits.insert((r, c), v);
            changed += 1;
        }
    } else if let Some(op) = opt_str(args, "op") {
        let r0 = args.get("r0").and_then(|v| v.as_u64()).unwrap_or(0) as usize;
        let r1 = args.get("r1").and_then(|v| v.as_u64()).map(|v| (v as usize).min(lay.rows)).unwrap_or(lay.rows);
        let c0 = args.get("c0").and_then(|v| v.as_u64()).unwrap_or(0) as usize;
        let c1 = args.get("c1").and_then(|v| v.as_u64()).map(|v| (v as usize).min(lay.cols)).unwrap_or(lay.cols);
        let val = args.get("value").and_then(|v| v.as_f64()).unwrap_or(0.0);

        for r in r0..r1 {
            for c in c0..c1 {
                if op == "revert" {
                    if cell_edits.remove(&(r, c)).is_some() {
                        changed += 1;
                    }
                    continue;
                }
                let cur = cell_edits
                    .get(&(r, c))
                    .copied()
                    .unwrap_or_else(|| layout::read_cell(&orig_bytes, m, &lay, r, c, be, false));
                let nv = match op {
                    "set" => val,
                    "add" => cur + val,
                    "mul" => cur * val,
                    "clamp_min" => cur.max(val),
                    "clamp_max" => cur.min(val),
                    _ => return Err(format!("unknown op '{}'", op)),
                };
                if (nv - cur).abs() > 1e-9 || op == "set" {
                    cell_edits.insert((r, c), nv);
                    changed += 1;
                }
            }
        }
    } else {
        return Err("provide either 'cells' or 'op'".into());
    }

    store::upsert_map_edits(pid, &ver.id, m.address, &cell_edits)?;
    Ok(format!(
        "edited {} @0x{:X} ver={} changed={} total_edited_cells={}",
        m.name.as_deref().unwrap_or("?"),
        m.address,
        ver.name,
        changed,
        cell_edits.len()
    ))
}

fn tool_diff_versions(args: &Value) -> Result<String, String> {
    let pid = req_str(args, "project_id")?;
    let vers = store::list_versions(pid)?;
    let va = match opt_str(args, "version_a") {
        Some(n) => store::resolve_version(pid, Some(n))?,
        None => vers.iter().find(|v| v.name == "Ori").cloned().unwrap_or_else(|| vers[0].clone()),
    };
    let vb = store::resolve_version(pid, opt_str(args, "version_b"))?;
    let maps = store::read_project_maps(pid)?;
    let ea = store::list_edits(pid, &va.id)?;
    let eb = store::list_edits(pid, &vb.id)?;

    let mut addrs: std::collections::BTreeSet<i64> = std::collections::BTreeSet::new();
    for e in ea.iter().chain(eb.iter()) {
        addrs.insert(e.map_address);
    }
    if addrs.is_empty() {
        return Ok(format!("diff {} vs {}: no edits", va.name, vb.name));
    }
    let mut out = vec![format!("diff {} vs {} | addr|name|changes", va.name, vb.name)];
    for a in addrs {
        if a == -1 {
            let ca = ea.iter().filter(|e| e.map_address == -1).flat_map(|e| e.payload.get("changes").and_then(|v| v.as_array()).into_iter().flatten()).count();
            let cb = eb.iter().filter(|e| e.map_address == -1).flat_map(|e| e.payload.get("changes").and_then(|v| v.as_array()).into_iter().flatten()).count();
            out.push(format!("RAW/DTC|binary bytes|{} -> {}", ca, cb));
            continue;
        }
        let ma = store::map_edits_for(&ea, a as u32);
        let mb = store::map_edits_for(&eb, a as u32);
        let mut diffs = 0usize;
        let all_k: std::collections::HashSet<(usize, usize)> = ma.keys().chain(mb.keys()).copied().collect();
        for k in all_k {
            if ma.get(&k) != mb.get(&k) {
                diffs += 1;
            }
        }
        if diffs > 0 {
            let name = maps.iter().find(|m| m.address == a as u32).and_then(|m| m.name.as_deref()).unwrap_or("?");
            out.push(format!("0x{:X}|{}|{} cells differ", a, name, diffs));
        }
    }
    Ok(out.join("\n"))
}

fn parse_hex_bytes(s: &str) -> Result<Vec<u8>, String> {
    let clean: String = s.chars().filter(|c| !c.is_whitespace() && *c != ':' && *c != '-').collect();
    if clean.len() % 2 != 0 {
        return Err("hex string must have even length".into());
    }
    let mut out = Vec::with_capacity(clean.len() / 2);
    for i in (0..clean.len()).step_by(2) {
        let b = u8::from_str_radix(&clean[i..i + 2], 16)
            .map_err(|e| format!("bad hex '{}': {}", &clean[i..i + 2], e))?;
        out.push(b);
    }
    Ok(out)
}

fn load_effective(pid: &str, ver_opt: Option<&str>) -> Result<(store::Version, Option<String>, Option<String>, Vec<DetectedMap>, Vec<u8>), String> {
    let proj = store::get_project_raw(pid)?;
    let ecu = proj.get("ecu_type").and_then(|v| v.as_str()).map(|s| s.to_string());
    let bo = proj.get("byte_order").and_then(|v| v.as_str()).map(|s| s.to_string());
    let ver = store::resolve_version(pid, ver_opt)?;
    let maps = store::read_project_maps(pid)?;
    let bytes = store::build_effective_binary(pid, &ver.id, ecu.as_deref(), bo.as_deref(), &maps)?;
    Ok((ver, ecu, bo, maps, bytes))
}

fn tool_read_hex(args: &Value) -> Result<String, String> {
    let pid = req_str(args, "project_id")?;
    let addr = parse_addr(args.get("address").ok_or("missing 'address'")?)? as usize;
    let len = args.get("length").and_then(|v| v.as_u64()).unwrap_or(128).min(2048) as usize;
    let (ver, _, _, _, bytes) = load_effective(pid, opt_str(args, "version"))?;
    if addr >= bytes.len() {
        return Err(format!("address 0x{:X} >= file size 0x{:X}", addr, bytes.len()));
    }
    let end = (addr + len).min(bytes.len());
    let mut out = vec![format!("hex 0x{:X}..0x{:X} ({}B, ver={})", addr, end, end - addr, ver.name)];
    for chunk_start in (addr..end).step_by(16) {
        let chunk_end = (chunk_start + 16).min(end);
        let hex: Vec<String> = bytes[chunk_start..chunk_end].iter().map(|b| format!("{:02X}", b)).collect();
        let asc: String = bytes[chunk_start..chunk_end]
            .iter()
            .map(|&b| if (0x20..=0x7E).contains(&b) { b as char } else { '.' })
            .collect();
        out.push(format!("{:06X}: {:<47} |{}|", chunk_start, hex.join(" "), asc));
    }
    Ok(out.join("\n"))
}

fn tool_write_hex(args: &Value) -> Result<String, String> {
    let pid = req_str(args, "project_id")?;
    let addr = parse_addr(args.get("address").ok_or("missing 'address'")?)? as usize;
    let patch = parse_hex_bytes(req_str(args, "hex")?)?;
    let (ver, _, _, _, bytes) = load_effective(pid, opt_str(args, "version"))?;
    if addr + patch.len() > bytes.len() {
        return Err("patch exceeds file size".into());
    }
    let orig = store::read_version_bytes(pid, &ver.id)?;
    let mut changes = Vec::new();
    for (i, &nb) in patch.iter().enumerate() {
        let a = addr + i;
        changes.push((a, orig[a], nb));
    }
    store::upsert_binary_edits(pid, &ver.id, &changes)?;
    Ok(format!("patched {} byte(s) @0x{:X} in ver={}", patch.len(), addr, ver.name))
}

fn tool_search_bytes(args: &Value) -> Result<String, String> {
    let pid = req_str(args, "project_id")?;
    let pat = parse_hex_bytes(req_str(args, "hex")?)?;
    if pat.is_empty() {
        return Err("empty pattern".into());
    }
    let limit = args.get("limit").and_then(|v| v.as_u64()).unwrap_or(20) as usize;
    let (ver, _, _, _, bytes) = load_effective(pid, opt_str(args, "version"))?;
    let mut hits = Vec::new();
    for i in 0..=bytes.len().saturating_sub(pat.len()) {
        if &bytes[i..i + pat.len()] == pat.as_slice() {
            hits.push(format!("0x{:X}", i));
            if hits.len() >= limit {
                break;
            }
        }
    }
    Ok(format!("{} hit(s) (ver={}): {}", hits.len(), ver.name, hits.join(", ")))
}

fn tool_list_dtcs(args: &Value) -> Result<String, String> {
    let pid = req_str(args, "project_id")?;
    let (ver, ecu, _, _, bytes) = load_effective(pid, opt_str(args, "version"))?;
    let scan = dtc::scan_dtcs(&bytes, ecu.as_deref());
    let query = opt_str(args, "query").map(|s| s.to_lowercase());
    let en_only = args.get("enabled_only").and_then(|v| v.as_bool()).unwrap_or(false);
    let dis_only = args.get("disabled_only").and_then(|v| v.as_bool()).unwrap_or(false);
    let limit = args.get("limit").and_then(|v| v.as_u64()).unwrap_or(100) as usize;

    let filtered: Vec<_> = scan
        .dtcs
        .iter()
        .filter(|d| {
            if en_only && !d.enabled { return false; }
            if dis_only && d.enabled { return false; }
            if let Some(ref q) = query {
                let hay = format!("{} {} {} {}", d.code, d.vag_code, d.system, d.description).to_lowercase();
                if !hay.contains(q) { return false; }
            }
            true
        })
        .collect();

    let mut out = vec![format!(
        "dtcs {}/{} ecu={} layout={} cz={} ver={} | code|vag|addr|cb|st|sys|desc",
        filtered.len().min(limit),
        filtered.len(),
        scan.ecu_family,
        scan.layout,
        scan.control_zone.map(|c| format!("0x{:X}", c)).unwrap_or_else(|| "-".into()),
        ver.name
    )];
    for w in &scan.warnings {
        out.push(format!("WARN: {}", w));
    }
    for d in filtered.into_iter().take(limit) {
        out.push(format!(
            "{}|{}|0x{:X}|{}|{}|{}|{}",
            d.code,
            d.vag_code,
            d.address,
            d.codeblock_id,
            if d.enabled { "ON" } else { "OFF" },
            d.system,
            d.description
        ));
    }
    Ok(out.join("\n"))
}

fn tool_set_dtc(args: &Value) -> Result<String, String> {
    let pid = req_str(args, "project_id")?;
    let code = req_str(args, "code")?;
    let enabled = args.get("enabled").and_then(|v| v.as_bool()).ok_or("missing bool 'enabled'")?;
    let (ver, ecu, _, _, bytes) = load_effective(pid, opt_str(args, "version"))?;
    let (changes, label) = dtc::set_dtc_changes(&bytes, ecu.as_deref(), code, enabled)?;
    let orig = store::read_version_bytes(pid, &ver.id)?;
    let normalized: Vec<(usize, u8, u8)> = changes.into_iter().map(|(a, _, nv)| (a, orig[a], nv)).collect();
    let count = normalized.len();
    store::upsert_binary_edits(pid, &ver.id, &normalized)?;
    Ok(format!(
        "DTC {} set to {} ({} byte(s) changed, ver={})",
        label,
        if enabled { "ON" } else { "OFF" },
        count,
        ver.name
    ))
}

fn tool_checksum(args: &Value) -> Result<String, String> {
    let pid = req_str(args, "project_id")?;
    let fix = args.get("fix").and_then(|v| v.as_bool()).unwrap_or(false);
    let (ver, ecu, _, _, bytes) = load_effective(pid, opt_str(args, "version"))?;
    let (rep, _) = checksum::verify_or_fix(&bytes, ecu.as_deref(), fix);
    if fix && !rep.changed_bytes.is_empty() {
        let orig = store::read_version_bytes(pid, &ver.id)?;
        let normalized: Vec<(usize, u8, u8)> = rep
            .changed_bytes
            .iter()
            .map(|&(a, _, nv)| (a, orig[a], nv))
            .collect();
        store::upsert_binary_edits(pid, &ver.id, &normalized)?;
    }
    Ok(format!(
        "checksum ecu={} variant={} status={} found={} matched={} fixed={} bytes_written={} ver={}",
        rep.ecu_family,
        rep.variant,
        rep.status,
        rep.found,
        rep.matched,
        rep.fixed,
        rep.changed_bytes.len(),
        ver.name
    ))
}

fn tool_estimate_power(args: &Value) -> Result<String, String> {
    let pid = req_str(args, "project_id")?;
    let (ver, ecu, bo, maps, bytes) = load_effective(pid, opt_str(args, "version"))?;
    let cyl = args.get("cylinders").and_then(|v| v.as_u64()).unwrap_or(4) as u32;
    let disp = args.get("displacement_l").and_then(|v| v.as_f64()).unwrap_or(1.896);
    let eff = args.get("efficiency").and_then(|v| v.as_f64()).unwrap_or(0.40);
    let cb = args.get("codeblock").and_then(|v| v.as_u64()).map(|v| v as u32);
    let est = power::estimate(&bytes, &maps, ecu.as_deref(), bo.as_deref(), cyl, disp, eff, cb)?;

    let mut out = vec![
        format!(
            "peak_hp={:.1}hp@{:.0}rpm peak_nm={:.1}Nm@{:.0}rpm torque_based={} boost={} ver={}",
            est.peak_hp.hp, est.peak_hp.rpm, est.peak_nm.nm, est.peak_nm.rpm, est.torque_based, est.has_boost, ver.name
        ),
        format!("src: {}", est.notes.join(" | ")),
        "rpm\tfuel\thp\tnm\tboost\tlimit".into(),
    ];
    for p in est.points {
        out.push(format!(
            "{:.0}\t{:.1}\t{:.1}\t{:.1}\t{}\t{}",
            p.rpm,
            p.fuel,
            p.hp,
            p.nm,
            p.boost_mbar.map(|b| format!("{:.0}", b)).unwrap_or_else(|| "-".into()),
            p.limit
        ));
    }
    Ok(out.join("\n"))
}

fn tool_export_bin(args: &Value) -> Result<String, String> {
    let pid = req_str(args, "project_id")?;
    let out_path = req_str(args, "output_path")?;
    let fix_csum = args.get("fix_checksum").and_then(|v| v.as_bool()).unwrap_or(true);
    let (ver, ecu, _, _, mut bytes) = load_effective(pid, opt_str(args, "version"))?;
    let mut csum_msg = "skipped".to_string();
    if fix_csum {
        let (rep, fixed) = checksum::verify_or_fix(&bytes, ecu.as_deref(), true);
        csum_msg = format!("{}:{}({} fixed)", rep.variant, rep.status, rep.fixed);
        bytes = fixed;
    }
    fs::write(out_path, &bytes).map_err(|e| format!("write export failed: {}", e))?;
    Ok(format!("exported {} bytes (ver={}, csum={}) -> {}", bytes.len(), ver.name, csum_msg, out_path))
}

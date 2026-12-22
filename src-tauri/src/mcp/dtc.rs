// Native Rust DTC detector/modifier for EDC15P and EDC16 (U1/U31/U34).
// Reads P-code descriptions and EDC16 A2L control-map offsets directly from
// the repository's `src/lib/ecu/bosch/dtc/` TypeScript files at runtime so
// there is zero duplicated data bloat.

use serde::Serialize;
use std::collections::{BTreeMap, HashMap, HashSet};
use std::fs;

use crate::mcp::store::repo_root;

#[derive(Debug, Clone, Serialize)]
pub struct DtcEntry {
    pub code: String,
    pub vag_code: u16,
    pub address: usize,
    pub codeblock_id: u32,
    pub enabled: bool,
    pub description: String,
    pub system: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct DtcScanResult {
    pub ecu_family: String,
    pub layout: String,
    pub control_zone: Option<usize>,
    pub dtcs: Vec<DtcEntry>,
    pub warnings: Vec<String>,
}

const EDC16_SIG_U34: [u8; 8] = [0x81, 0xD4, 0x81, 0xD4, 0x81, 0xD4, 0x17, 0x48];
const EDC16_SIG_U31: [u8; 8] = [0x00, 0xEC, 0x00, 0xEC, 0x00, 0xEC, 0x46, 0xEC];

const EDC15P_CODEBLOCKS: [(u32, usize, usize, usize); 3] = [
    (2, 0x4C000, 0x5BFFF, 0x50000),
    (3, 0x5C000, 0x6BFFF, 0x60000),
    (5, 0x6C000, 0x7BFFF, 0x70000),
];

#[derive(Debug, Clone)]
struct Edc16Mapping {
    offset: usize,
    offset_alt: Option<usize>,
    enabled_value: u8,
    p_code: String,
}

#[derive(Debug, Clone)]
struct DbInfo {
    code: String,
    description: String,
    system: String,
}

fn p_code_to_vag(p_code: &str) -> Option<u16> {
    let digits = p_code.strip_prefix('P').or_else(|| p_code.strip_prefix('p'))?;
    let p_num = digits.parse::<u32>().ok()?;
    Some((16384 + p_num + 24 * (p_num / 1000)) as u16)
}

fn load_dtc_db() -> (HashMap<u16, DbInfo>, HashMap<String, DbInfo>) {
    let path = repo_root().join("src/lib/ecu/bosch/dtc/dtc-database.ts");
    let mut by_vag = HashMap::new();
    let mut by_p = HashMap::new();
    let Ok(text) = fs::read_to_string(&path) else {
        return (by_vag, by_p);
    };
    // Parse lines like:
    //   'P0001': { descriptionEN: '...', descriptionFR: '...', systemKey: DTC_SYSTEM_KEYS.FUEL },
    for line in text.lines() {
        let t = line.trim();
        let Some(after_q) = t.strip_prefix('\'') else { continue };
        let Some(end_q) = after_q.find('\'') else { continue };
        let code = after_q[..end_q].to_uppercase();
        if !code.starts_with('P') || code.len() < 4 || !t[end_q..].contains('{') {
            continue;
        }
        let desc = extract_quoted(t, "descriptionEN:")
            .or_else(|| extract_quoted(t, "description:"))
            .or_else(|| extract_quoted(t, "descriptionFR:"))
            .unwrap_or_else(|| format!("DTC {}", code));
        let sys = if let Some(idx) = t.find("systemKey:") {
            let rest = t[idx + "systemKey:".len()..].trim_start();
            let raw = rest.strip_prefix("DTC_SYSTEM_KEYS.").unwrap_or(rest);
            let tok: String = raw
                .chars()
                .take_while(|c| c.is_ascii_alphanumeric() || *c == '_')
                .collect();
            if tok.is_empty() { "OTHER".into() } else { tok }
        } else {
            extract_quoted(t, "system:").unwrap_or_else(|| "OTHER".into())
        };
        let info = DbInfo { code: code.clone(), description: desc, system: sys };
        by_p.insert(code.clone(), info.clone());
        if let Some(vag) = p_code_to_vag(&code) {
            by_vag.insert(vag, info);
        }
    }
    (by_vag, by_p)
}

fn load_edc16_control_map() -> BTreeMap<u16, Edc16Mapping> {
    let path = repo_root().join("src/lib/ecu/bosch/dtc/edc16-control-map.ts");
    let mut map = BTreeMap::new();
    let Ok(text) = fs::read_to_string(&path) else {
        return map;
    };
    // 16485: { offset: 13, offsetAlt: 14, enabledValue: 0x01, description: 'P0101' },
    for line in text.lines() {
        let t = line.trim();
        let Some(colon) = t.find(':') else { continue };
        let Ok(vag) = t[..colon].trim().parse::<u16>() else { continue };
        if !t.contains("offset:") { continue };
        let Some(offset) = extract_num(t, "offset:") else { continue };
        let offset_alt = extract_num(t, "offsetAlt:");
        let enabled_value = extract_num(t, "enabledValue:").unwrap_or(1) as u8;
        let Some(p_code) = extract_quoted(t, "description:") else { continue };
        map.insert(vag, Edc16Mapping { offset, offset_alt, enabled_value, p_code });
    }
    map
}

fn extract_quoted(line: &str, key: &str) -> Option<String> {
    let idx = line.find(key)?;
    let rest = line[idx + key.len()..].trim_start();
    let quote = rest.chars().next()?;
    if quote != '\'' && quote != '"' {
        return None;
    }
    let inner = &rest[1..];
    let mut out = String::new();
    let mut esc = false;
    for ch in inner.chars() {
        if esc {
            out.push(ch);
            esc = false;
        } else if ch == '\\' {
            esc = true;
        } else if ch == quote {
            return Some(out);
        } else {
            out.push(ch);
        }
    }
    None
}

fn extract_num(line: &str, key: &str) -> Option<usize> {
    let idx = line.find(key)?;
    let rest = line[idx + key.len()..].trim_start();
    let tok: String = rest
        .chars()
        .take_while(|c| c.is_ascii_alphanumeric() || *c == 'x' || *c == 'X')
        .collect();
    if let Some(hex) = tok.strip_prefix("0x").or_else(|| tok.strip_prefix("0X")) {
        usize::from_str_radix(hex, 16).ok()
    } else {
        tok.parse::<usize>().ok()
    }
}

fn find_sig(data: &[u8], sig: &[u8], start: usize, end: usize) -> Option<usize> {
    let end = end.min(data.len());
    if end <= start + sig.len() {
        return None;
    }
    for i in start..end - sig.len() {
        if data[i] == sig[0] && &data[i..i + sig.len()] == sig {
            return Some(i + sig.len());
        }
    }
    None
}

pub fn scan_dtcs(data: &[u8], ecu_type: Option<&str>) -> DtcScanResult {
    let t = ecu_type.unwrap_or("").to_uppercase();
    if t.contains("EDC16") || data.len() == 0x200000 || data.len() == 0x100000 {
        scan_edc16(data, &t)
    } else {
        scan_edc15p(data, if t.is_empty() { "EDC15P" } else { &t })
    }
}

fn scan_edc16(data: &[u8], ecu_family: &str) -> DtcScanResult {
    let (search_start, search_end, sigs): (usize, usize, &[&[u8]]) = if data.len() == 0x100000 {
        (0x0A0000, 0x0F0000, &[&EDC16_SIG_U31, &EDC16_SIG_U34])
    } else {
        (0x160000, 0x1E0000, &[&EDC16_SIG_U34, &EDC16_SIG_U31])
    };
    let cz = sigs.iter().find_map(|s| find_sig(data, s, search_start, search_end))
        .or_else(|| sigs.iter().find_map(|s| find_sig(data, s, 0, data.len())));
    let Some(cz_start) = cz else {
        return DtcScanResult {
            ecu_family: ecu_family.into(),
            layout: "edc16".into(),
            control_zone: None,
            dtcs: vec![],
            warnings: vec!["EDC16 control zone signature not found".into()],
        };
    };

    let ctrl_map = load_edc16_control_map();
    let (_, by_p) = load_dtc_db();
    let mut warnings = Vec::new();
    if ctrl_map.is_empty() {
        warnings.push("Could not load src/lib/ecu/bosch/dtc/edc16-control-map.ts".into());
    }

    let mut dtcs = Vec::new();
    for (vag, m) in &ctrl_map {
        let addr = cz_start + m.offset;
        if addr >= data.len() {
            continue;
        }
        let primary = data[addr];
        let alt = m.offset_alt.and_then(|oa| data.get(cz_start + oa).copied());
        let enabled = primary != 0x00 || alt.map(|v| v != 0x00).unwrap_or(false);
        let (desc, sys) = if let Some(info) = by_p.get(&m.p_code.to_uppercase()) {
            (info.description.clone(), info.system.clone())
        } else {
            // Skip undocumented internal Bosch codes if DB loaded
            if !by_p.is_empty() {
                continue;
            }
            (format!("DTC {}", m.p_code), "OTHER".into())
        };
        dtcs.push(DtcEntry {
            code: m.p_code.clone(),
            vag_code: *vag,
            address: addr,
            codeblock_id: 1,
            enabled,
            description: desc,
            system: sys,
        });
    }
    dtcs.sort_by(|a, b| a.code.cmp(&b.code));
    DtcScanResult {
        ecu_family: ecu_family.into(),
        layout: "edc16-control-zone".into(),
        control_zone: Some(cz_start),
        dtcs,
        warnings,
    }
}

fn scan_edc15p(data: &[u8], ecu_family: &str) -> DtcScanResult {
    let (by_vag, _) = load_dtc_db();
    let mut dtcs = Vec::new();
    let mut warnings = Vec::new();
    let mut valid_cbs = 0usize;

    for &(cb_id, start, end, meta_addr) in &EDC15P_CODEBLOCKS {
        if data.len() < meta_addr + 2 {
            continue;
        }
        let meta = u16::from_le_bytes([data[meta_addr], data[meta_addr + 1]]);
        if meta == 0xC3C3 || meta == 0xFFFF || meta == 0x0000 {
            continue;
        }
        valid_cbs += 1;
        let mut seen = HashSet::new();
        let s = start + 0x2800;
        let e = (start + 0x8100).min(end).min(data.len().saturating_sub(8));
        if s >= e {
            continue;
        }
        for i in s..e.saturating_sub(2) {
            if data[i] == 0x23 && i >= 5 {
                let vag = u16::from_le_bytes([data[i + 1], data[i + 2]]);
                if !(16471..=20000).contains(&vag) || !seen.insert(vag) {
                    continue;
                }
                let status = u16::from_le_bytes([data[i - 5], data[i - 4]]);
                let flags = u16::from_le_bytes([data[i - 3], data[i - 2]]);
                let type_b = data[i - 1];
                let enabled = if status == 0xFFFF && flags == 0x0000 && type_b == 0x00 {
                    false
                } else if status == 0x0000 && flags == 0xFFFF {
                    true
                } else if type_b != 0x00 && type_b != 0x23 {
                    true
                } else {
                    status != 0xFFFF
                };
                let (code, desc, sys) = if let Some(info) = by_vag.get(&vag) {
                    (info.code.clone(), info.description.clone(), info.system.clone())
                } else if !by_vag.is_empty() {
                    continue;
                } else {
                    (format!("VAG{}", vag), format!("VAG {}", vag), "OTHER".into())
                };
                dtcs.push(DtcEntry {
                    code,
                    vag_code: vag,
                    address: i + 1,
                    codeblock_id: cb_id,
                    enabled,
                    description: desc,
                    system: sys,
                });
            }
        }
    }
    if valid_cbs == 0 {
        warnings.push("No valid classic EDC15P codeblocks found (compact fault-path layout may require ZedSuite GUI)".into());
    }
    DtcScanResult {
        ecu_family: ecu_family.into(),
        layout: "edc15p-classic".into(),
        control_zone: None,
        dtcs,
        warnings,
    }
}

/// Compute raw byte changes `(addr, old, new)` to enable or disable a DTC (by P-code or VAG numeric code).
pub fn set_dtc_changes(
    data: &[u8],
    ecu_type: Option<&str>,
    code_query: &str,
    enable: bool,
) -> Result<(Vec<(usize, u8, u8)>, String), String> {
    let q = code_query.trim().to_uppercase();
    let t = ecu_type.unwrap_or("").to_uppercase();
    let is_edc16 = t.contains("EDC16") || data.len() == 0x200000 || data.len() == 0x100000;

    if is_edc16 {
        let (search_start, search_end, sigs): (usize, usize, &[&[u8]]) = if data.len() == 0x100000 {
            (0x0A0000, 0x0F0000, &[&EDC16_SIG_U31, &EDC16_SIG_U34])
        } else {
            (0x160000, 0x1E0000, &[&EDC16_SIG_U34, &EDC16_SIG_U31])
        };
        let cz_start = sigs.iter().find_map(|s| find_sig(data, s, search_start, search_end))
            .or_else(|| sigs.iter().find_map(|s| find_sig(data, s, 0, data.len())))
            .ok_or_else(|| "EDC16 control zone signature not found".to_string())?;
        let ctrl_map = load_edc16_control_map();
        let entry = ctrl_map.iter().find(|(vag, m)| {
            m.p_code.eq_ignore_ascii_case(&q) || vag.to_string() == q
        }).ok_or_else(|| format!("DTC '{}' not found in EDC16 control map", code_query))?;

        let mut changes = Vec::new();
        let val = if enable { entry.1.enabled_value } else { 0x00 };
        let a1 = cz_start + entry.1.offset;
        if a1 < data.len() && data[a1] != val {
            changes.push((a1, data[a1], val));
        }
        if let Some(oa) = entry.1.offset_alt {
            let a2 = cz_start + oa;
            if a2 < data.len() && data[a2] != val {
                changes.push((a2, data[a2], val));
            }
        }
        return Ok((changes, format!("{} (VAG {})", entry.1.p_code, entry.0)));
    }

    // EDC15P classic table
    let (by_vag, _) = load_dtc_db();
    let target_vag = if let Ok(v) = q.parse::<u16>() {
        Some(v)
    } else {
        by_vag.iter().find(|(_, info)| info.code.eq_ignore_ascii_case(&q)).map(|(&v, _)| v)
    }.ok_or_else(|| format!("DTC '{}' not found in VAG DTC database", code_query))?;

    let mut changes = Vec::new();
    for &(_, start, end, meta_addr) in &EDC15P_CODEBLOCKS {
        if data.len() < meta_addr + 2 {
            continue;
        }
        let meta = u16::from_le_bytes([data[meta_addr], data[meta_addr + 1]]);
        if meta == 0xC3C3 || meta == 0xFFFF || meta == 0x0000 {
            continue;
        }
        let s = start + 0x2800;
        let e = (start + 0x8100).min(end).min(data.len().saturating_sub(8));
        for i in s..e.saturating_sub(2) {
            if i >= 6 && data[i - 1] == 0x23 {
                let vag = u16::from_le_bytes([data[i], data[i + 1]]);
                if vag == target_vag {
                    let target: [(usize, u8); 5] = if enable {
                        [(i - 6, 0x30), (i - 5, 0x00), (i - 4, 0x30), (i - 3, 0x00), (i - 2, 0x11)]
                    } else {
                        [(i - 6, 0xFF), (i - 5, 0xFF), (i - 4, 0x00), (i - 3, 0x00), (i - 2, 0x00)]
                    };
                    for (a, nv) in target {
                        if data[a] != nv {
                            changes.push((a, data[a], nv));
                        }
                    }
                }
            }
        }
    }
    if changes.is_empty() {
        return Err(format!("DTC VAG {} not found or already in requested state", target_vag));
    }
    Ok((changes, format!("{} (VAG {})", q, target_vag)))
}

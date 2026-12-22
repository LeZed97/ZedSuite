// Native Rust port of ZedSuite's EDC15P (v4.1 / v4.1v2 / v4.1_2002) and EDC16 checksum engines.

use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
pub struct ChecksumReport {
    pub ecu_family: String,
    pub variant: String,
    pub status: String, // "OK" | "FAIL" | "TYPE_ERROR" | "UNSUPPORTED"
    pub found: usize,
    pub matched: usize,
    pub fixed: usize,
    pub changed_bytes: Vec<(usize, u8, u8)>, // (addr, old, new)
}

const EDC16_MAGIC: [u8; 8] = [0xFA, 0xDE, 0xCA, 0xFE, 0xCA, 0xFE, 0xAF, 0xFE];
const EDC16_MAGIC_OFFSET: usize = 0x3C;
const EDC16_ALIGNMENT: usize = 0x100;
const EDC16_TARGET_SUM: u32 = 0xD01FE500;

const V41_SIG: [u8; 11] = [0x67, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0x56, 0x34, 0x2E, 0x31];

fn read_u32_be(d: &[u8], off: usize) -> u32 {
    u32::from_be_bytes([d[off], d[off + 1], d[off + 2], d[off + 3]])
}

fn read_u32_le(d: &[u8], off: usize) -> u32 {
    u32::from_le_bytes([d[off], d[off + 1], d[off + 2], d[off + 3]])
}

fn write_u32_be(d: &mut [u8], off: usize, val: u32) {
    d[off..off + 4].copy_from_slice(&val.to_be_bytes());
}

fn write_u32_le(d: &mut [u8], off: usize, val: u32) {
    d[off..off + 4].copy_from_slice(&val.to_le_bytes());
}

fn read_u16_le(d: &[u8], off: usize) -> u16 {
    u16::from_le_bytes([d[off], d[off + 1]])
}

pub fn verify_or_fix(data: &[u8], ecu_type: Option<&str>, apply_fix: bool) -> (ChecksumReport, Vec<u8>) {
    let t = ecu_type.unwrap_or("").to_uppercase();
    let mut buf = data.to_vec();
    let report = if t.contains("EDC16") || (!t.contains("EDC15") && !find_edc16_regions(&buf).is_empty()) {
        process_edc16(&mut buf, apply_fix)
    } else if t.contains("EDC15") || buf.len() >= 0x80000 {
        process_edc15(&mut buf, apply_fix)
    } else {
        ChecksumReport {
            ecu_family: t,
            variant: "unknown".into(),
            status: "UNSUPPORTED".into(),
            found: 0,
            matched: 0,
            fixed: 0,
            changed_bytes: vec![],
        }
    };

    let mut changed = Vec::new();
    if apply_fix {
        for i in 0..data.len() {
            if data[i] != buf[i] {
                changed.push((i, data[i], buf[i]));
            }
        }
    }
    let mut rep = report;
    rep.changed_bytes = changed;
    (rep, buf)
}

fn find_edc16_regions(d: &[u8]) -> Vec<(usize, usize, usize)> {
    let size = d.len();
    let mut out = Vec::new();
    let mut i = 8usize;
    while i + EDC16_MAGIC.len() <= size {
        if d[i] == EDC16_MAGIC[0] && d[i..i + EDC16_MAGIC.len()] == EDC16_MAGIC {
            let start_addr = read_u32_be(d, i - 8) as i64;
            let end_addr = read_u32_be(d, i - 4) as i64;
            let base = start_addr - (i as i64 - EDC16_MAGIC_OFFSET as i64);
            let start = start_addr - base;
            let end = end_addr - base;
            if start >= 0 && start < end && (end as usize) < size {
                let s = start as usize;
                let e = end as usize;
                if s % EDC16_ALIGNMENT == 0 && (e + 1) % EDC16_ALIGNMENT == 0 && (e + 1 - s) % 4 == 0 {
                    out.push((s, e, e + 1 - 4));
                }
            }
        }
        i += 1;
    }
    out
}

fn process_edc16(buf: &mut [u8], apply_fix: bool) -> ChecksumReport {
    let regions = find_edc16_regions(buf);
    if regions.is_empty() {
        return ChecksumReport {
            ecu_family: "EDC16".into(),
            variant: "edc16".into(),
            status: "UNSUPPORTED".into(),
            found: 0,
            matched: 0,
            fixed: 0,
            changed_bytes: vec![],
        };
    }
    let mut matched = 0usize;
    let mut fixed = 0usize;
    for &(start, end, csum_off) in &regions {
        let mut sum: u32 = 0;
        let mut p = start;
        while p + 3 <= end {
            sum = sum.wrapping_add(read_u32_be(buf, p));
            p += 4;
        }
        if sum == EDC16_TARGET_SUM {
            matched += 1;
        } else {
            fixed += 1;
            if apply_fix {
                let stored = read_u32_be(buf, csum_off);
                let expected = stored.wrapping_add(EDC16_TARGET_SUM.wrapping_sub(sum));
                write_u32_be(buf, csum_off, expected);
            }
        }
    }
    ChecksumReport {
        ecu_family: "EDC16".into(),
        variant: "edc16".into(),
        status: if fixed == 0 { "OK" } else { "FAIL" }.into(),
        found: regions.len(),
        matched,
        fixed,
        changed_bytes: vec![],
    }
}

fn check_empty(d: &[u8], start: usize, end: usize) -> bool {
    if end < 4 || end > d.len() {
        return true;
    }
    d[start..end - 4].iter().all(|&b| b == 0xC3)
}

fn find_v41_sigs(d: &[u8]) -> Vec<usize> {
    let mut out = Vec::new();
    if d.len() < V41_SIG.len() {
        return out;
    }
    for i in 0..=d.len() - V41_SIG.len() {
        if d[i] == 0x67 && d[i..i + V41_SIG.len()] == V41_SIG {
            out.push(i);
        }
    }
    out
}

fn tdi41_calc(d: &[u8], mut start: usize, end: usize, mut a: u16, mut b: u16) -> u32 {
    loop {
        let mut carry: u16 = 0;
        a ^= read_u16_le(d, start);
        start += 2;
        let rot = (b & 0xF) as u32;
        if rot > 0 {
            a = a.rotate_left(rot);
            carry = a & 1;
        }
        b = b.wrapping_sub(read_u16_le(d, start)).wrapping_sub(carry);
        start += 2;
        b ^= a;
        if start == end {
            break;
        }
        a = a.wrapping_sub(read_u16_le(d, start));
        start += 2;
        a = a.wrapping_add(0xDAAC);
        b ^= read_u16_le(d, start);
        start += 2;
        let rot2 = (a & 0xF) as u32;
        if rot2 > 0 {
            b = b.rotate_right(rot2);
        }
    }
    a = a.wrapping_sub(0x8631).wrapping_add(0xDAAC);
    b ^= 0xDF9B;
    ((b as u32) << 16) | (a as u32)
}

fn tdi41_2002_calc(d: &[u8], start: usize, end: usize, sa: u16, sb: u16, sc: u16, sd: u16, first: bool) -> u32 {
    let mut count = start / 2;
    let end_count = end / 2;
    let mut p = start;
    let mut v1: u16 = 0;
    let mut v2: u16 = 0;
    if count != end_count {
        v1 = sa;
        v2 = sb;
        if start == 0x8000 {
            v1 ^= 0xD565;
            v2 = v2.wrapping_add(0x308A);
        }
        loop {
            v1 ^= read_u16_le(d, p);
            let mut v3 = v2 & 0xF;
            count += 1;
            p += 2;
            let mut v4: u16 = 0;
            while v3 > 0 {
                v4 = v1 >> 15;
                v1 = v1.wrapping_mul(2).wrapping_add(v4);
                v3 -= 1;
            }
            v2 = v2.wrapping_sub(v4.wrapping_add(read_u16_le(d, p)));
            v2 ^= v1;
            p += 2;
            count += 1;
            if count > end_count {
                break;
            }
            let v5 = read_u16_le(d, p);
            p += 4;
            v1 = v1.wrapping_add(0xFFFFu16.wrapping_sub(v5).wrapping_add(0xDAAD));
            v2 ^= read_u16_le(d, p - 2);
            let mut v4b = v1 & 0xF;
            count += 2;
            while v4b > 0 {
                let lo = v2 & 1;
                v2 = (v2 >> 1) | (lo << 15);
                v4b -= 1;
            }
            if count > end_count {
                break;
            }
        }
    }
    if start == 0 {
        v1 = v1.wrapping_sub(0x79CF);
        v2 = v2.wrapping_sub(0x1033);
    }
    if !first {
        let mut v5 = sd;
        v1 = v1.wrapping_sub(sc);
        v1 = v1.wrapping_add(0xDAAC);
        let rot = (sc & 0xF) as u32;
        for _ in 0..rot {
            let hi = v5 >> 15;
            v5 = (v5.wrapping_mul(2)).wrapping_add(hi);
        }
        (v1 as u32) | (((v5 ^ v2) as u32) << 16)
    } else {
        (v1 as u32) | ((v2 as u32) << 16)
    }
}

fn process_edc15(buf: &mut [u8], apply_fix: bool) -> ChecksumReport {
    if buf.len() < 0x80000 {
        return ChecksumReport {
            ecu_family: "EDC15".into(),
            variant: "unknown".into(),
            status: "TYPE_ERROR".into(),
            found: 0,
            matched: 0,
            fixed: 0,
            changed_bytes: vec![],
        };
    }
    let sigs = find_v41_sigs(buf);
    if sigs.is_empty() {
        return ChecksumReport {
            ecu_family: "EDC15".into(),
            variant: "unknown".into(),
            status: "TYPE_ERROR".into(),
            found: 0,
            matched: 0,
            fixed: 0,
            changed_bytes: vec![],
        };
    }
    let variant = if sigs.iter().any(|&p| p == 0x58001 || p == 0x64001) {
        "tdi41v2"
    } else {
        let mut has_2002 = false;
        let mut p = 0x4FFFBusize;
        while p + 16 < buf.len() {
            if &buf[p + 13..p + 17] == b"V4.1" {
                has_2002 = true;
                break;
            }
            p += 0x10000;
        }
        if has_2002 {
            "tdi41_2002"
        } else {
            "tdi41"
        }
    };

    match variant {
        "tdi41_2002" => run_tdi41_2002(buf, apply_fix),
        "tdi41v2" => {
            let mut tmp = buf.to_vec();
            let r = run_tdi41_table(&mut tmp, &[0x10000, 0x14000, 0x58000, 0x58B80, 0x64000, 0x70000, 0x70B80, 0x7C000], "tdi41v2", true, apply_fix);
            if r.status == "TYPE_ERROR" {
                run_tdi41_table(buf, &[0x10000, 0x14000, 0x4C000, 0x50000, 0x50B80, 0x5C000, 0x60000, 0x60B80, 0x6C000, 0x70000, 0x70B80, 0x7C000], "tdi41", false, apply_fix)
            } else {
                if apply_fix { buf.copy_from_slice(&tmp); }
                r
            }
        }
        _ => {
            let mut tmp = buf.to_vec();
            let r = run_tdi41_table(&mut tmp, &[0x10000, 0x14000, 0x4C000, 0x50000, 0x50B80, 0x5C000, 0x60000, 0x60B80, 0x6C000, 0x70000, 0x70B80, 0x7C000], "tdi41", false, apply_fix);
            if r.status == "TYPE_ERROR" {
                run_tdi41_table(buf, &[0x10000, 0x14000, 0x58000, 0x58B80, 0x64000, 0x70000, 0x70B80, 0x7C000], "tdi41v2", true, apply_fix)
            } else {
                if apply_fix { buf.copy_from_slice(&tmp); }
                r
            }
        }
    }
}

fn run_tdi41_table(buf: &mut [u8], arr: &[usize], variant: &str, skip_empty: bool, apply_fix: bool) -> ChecksumReport {
    let mut seed_a = 0u16;
    let mut seed_b = 0u16;
    let mut found = 0usize;
    let mut fixed = 0usize;
    let mut matched = 0usize;
    let mut first = true;
    for i in 0..arr.len() - 1 {
        found += 1;
        let s = arr[i];
        let e = arr[i + 1];
        if !first {
            seed_a |= 0x8631;
            seed_b |= 0xEFCD;
        }
        if skip_empty && check_empty(buf, s, e) {
            continue;
        }
        let old = read_u32_le(buf, e - 4);
        let val = tdi41_calc(buf, s, e - 4, seed_a, seed_b);
        if old != val && old != 0xC3C3C3C3 {
            fixed += 1;
            if apply_fix {
                write_u32_le(buf, e - 4, val);
            }
        } else if old == val {
            matched += 1;
        }
        first = false;
    }
    let thresh = if variant == "tdi41v2" { 4 } else { 6 };
    let status = if fixed == 0 {
        "OK"
    } else if matched > 3 {
        "FAIL"
    } else if fixed >= thresh {
        "TYPE_ERROR"
    } else {
        "FAIL"
    };
    ChecksumReport {
        ecu_family: "EDC15".into(),
        variant: variant.into(),
        status: status.into(),
        found,
        matched,
        fixed,
        changed_bytes: vec![],
    }
}

fn run_tdi41_2002(buf: &mut [u8], apply_fix: bool) -> ChecksumReport {
    let seed1 = tdi41_2002_calc(buf, 0x14000, 0x4BFFE, 0x8631, 0xEFCD, 0, 0, true);
    let (s1l, s1m) = (seed1 as u16, (seed1 >> 16) as u16);
    let seed2 = tdi41_2002_calc(buf, 0, 0x7FFE, 0, 0, 0, 0, true);
    let (s2l, s2m) = (seed2 as u16, (seed2 >> 16) as u16);

    let mut found = 2usize;
    let mut fixed = 0usize;
    let mut matched = 0usize;

    let mut check_block = |buf: &mut [u8], start: usize, end: usize, store: usize, sa: u16, sb: u16, sc: u16, sd: u16| {
        if store + 4 > buf.len() || end > buf.len() {
            return;
        }
        let old = read_u32_le(buf, store);
        let val = tdi41_2002_calc(buf, start, end, sa, sb, sc, sd, false);
        if old != val {
            fixed += 1;
            if apply_fix {
                write_u32_le(buf, store, val);
            }
        } else {
            matched += 1;
        }
    };

    check_block(buf, 0x8000, 0xFFFB, 0xFFFC, s2l, s2m, 0x4531, 0x3550);
    check_block(buf, 0x10000, 0x13FFB, 0x13FFC, 0, 0, 0x8631, 0xEFCD);

    let mut p = 0x4FFFBusize;
    while p + 5 < buf.len() {
        if p + 17 <= buf.len() && &buf[p + 13..p + 17] == b"V4.1" {
            check_block(buf, p - 0x3FFB, p, p + 1, s1l, s1m, s1l, s1m);
            check_block(buf, p + 5, p + 0xB80, p + 2945, s1l, s1m, s1l, s1m);
            check_block(buf, p + 0xB85, p + 0xC000, p + 49153, s1l, s1m, s1l, s1m);
            found += 3;
        }
        p += 0x10000;
    }

    let status = if fixed == 0 {
        "OK"
    } else if matched > 3 {
        "FAIL"
    } else if fixed >= found.saturating_sub(1) {
        "TYPE_ERROR"
    } else {
        "FAIL"
    };
    ChecksumReport {
        ecu_family: "EDC15".into(),
        variant: "tdi41_2002".into(),
        status: status.into(),
        found,
        matched,
        fixed,
        changed_bytes: vec![],
    }
}

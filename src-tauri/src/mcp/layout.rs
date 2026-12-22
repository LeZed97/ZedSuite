// Exact Rust port of src/lib/ecu-endianness.ts and src/lib/map-cell-layout.ts
// Ensures MCP reads/writes map cells at the exact same offsets as the ZedSuite GUI.

use crate::models::{DataType, DetectedMap, MapDimensions};

#[derive(Debug, Clone)]
pub struct MapLayout {
    pub api_rows: usize,
    pub api_cols: usize,
    pub rows: usize,
    pub cols: usize,
    pub file_cols: usize,
    pub cell_bytes: usize,
    pub axes_swapped: bool,
    pub rows_reversed: bool,
    pub is_torque_or_iq_col_major: bool,
    pub is_injector_duration: bool,
    pub external: bool,
}

impl MapLayout {
    pub fn cell_index(&self, row: usize, col: usize) -> usize {
        if self.external {
            return row * self.api_cols + col;
        }
        if self.axes_swapped {
            if self.is_torque_or_iq_col_major {
                return row * self.api_rows + col;
            }
            if self.is_injector_duration {
                return row * self.api_cols + col;
            }
            return col * self.api_cols + row;
        }
        let file_row = if self.rows_reversed {
            self.rows.saturating_sub(1 + row)
        } else {
            row
        };
        file_row * self.file_cols + col
    }
}

pub fn is_big_endian_ecu(ecu_type: Option<&str>, project_byte_order: Option<&str>) -> bool {
    if let Some(bo) = project_byte_order {
        if bo == "hilo" {
            return true;
        }
        if bo == "lohi" {
            return false;
        }
    }
    let t = ecu_type.unwrap_or("").to_uppercase();
    t.contains("EDC16") || t.contains("MJD") || t.contains("MAREL")
}

pub fn is_map_big_endian(map: &DetectedMap, ecu_type: Option<&str>, project_byte_order: Option<&str>) -> bool {
    if let Some(le) = map.is_little_endian {
        return !le;
    }
    is_big_endian_ecu(ecu_type, project_byte_order)
}

pub fn has_unsigned_axes(ecu_type: Option<&str>) -> bool {
    let t = ecu_type.unwrap_or("").to_uppercase();
    t.contains("MJD") || t.contains("MAREL")
}

fn api_dims(map: &DetectedMap) -> (usize, usize) {
    match &map.dimensions {
        MapDimensions::TwoDimensional { rows, cols } => (*rows, *cols),
        MapDimensions::OneDimensional { length } => (1, *length),
        MapDimensions::ThreeDimensional { x, y, .. } => (*y, *x),
    }
}

fn should_swap_axes(map: &DetectedMap) -> bool {
    if map.external_source.is_some() {
        return false;
    }
    let name = map.name.as_deref().unwrap_or("").to_lowercase();
    let desc = map.description.as_deref().unwrap_or("").to_lowercase();
    let (api_rows, api_cols) = api_dims(map);

    if name.contains("drivers wish") {
        return true;
    }
    if name.contains("torque limiter") && api_rows > api_cols && api_rows >= 15 && api_cols <= 5 {
        return true;
    }
    if name.contains("n75") && api_rows == 13 && api_cols == 16 {
        let x_iq = desc.contains("x: iq") || desc.contains("x: mg/st");
        let y_rpm = desc.contains("y: rpm") || desc.contains("y: engine speed");
        if x_iq && y_rpm {
            return true;
        }
    }
    false
}

pub fn resolve_layout(map: &DetectedMap) -> MapLayout {
    let (api_rows, api_cols) = api_dims(map);
    let cell_bytes = match map.data_type {
        DataType::UInt8 | DataType::Int8 => 1,
        DataType::UInt32 | DataType::Int32 | DataType::Float32 => 4,
        _ => 2,
    };

    if map.external_source.is_some() {
        return MapLayout {
            api_rows,
            api_cols,
            rows: api_rows,
            cols: api_cols,
            file_cols: api_cols,
            cell_bytes,
            axes_swapped: false,
            rows_reversed: false,
            is_torque_or_iq_col_major: false,
            is_injector_duration: false,
            external: true,
        };
    }

    let name = map.name.as_deref().unwrap_or("").to_lowercase();
    let is_inj_dur = name.contains("injector duration") && !name.contains("selector");
    let is_inj_dur_non00 = is_inj_dur && !name.contains("duration 00");
    let is_egr = name == "egr" || (name.contains("egr") && !name.contains("temperature"));
    let is_idle_rpm = name.contains("idle rpm");
    let is_boost_target = name.contains("boost target map");
    let is_tl = name.contains("torque limiter");
    let is_iq_map = name.contains("iq by map");
    let is_iq_maf = name.contains("iq by maf");

    let mut swap = should_swap_axes(map);
    if is_inj_dur_non00 {
        swap = true;
    }
    if is_egr || is_idle_rpm {
        swap = false;
    }

    let egr_swapped = is_egr && api_rows < api_cols;
    let rows = if is_egr {
        if egr_swapped { api_cols } else { api_rows }
    } else if swap && is_inj_dur_non00 {
        api_rows
    } else if swap {
        api_cols
    } else {
        api_rows
    };
    let cols = if is_egr {
        if egr_swapped { api_rows } else { api_cols }
    } else if swap && is_inj_dur_non00 {
        api_cols
    } else if swap {
        api_rows
    } else {
        api_cols
    };
    let file_cols = if egr_swapped { api_rows } else { api_cols };
    if is_boost_target {
        swap = false;
    }

    MapLayout {
        api_rows,
        api_cols,
        rows,
        cols,
        file_cols,
        cell_bytes,
        axes_swapped: swap,
        rows_reversed: map.rows_reversed.unwrap_or(false),
        is_torque_or_iq_col_major: is_tl || is_iq_map || is_iq_maf,
        is_injector_duration: is_inj_dur,
        external: false,
    }
}

pub fn read_raw_at(bytes: &[u8], addr: usize, dt: &DataType, big_endian: bool) -> f64 {
    match dt {
        DataType::UInt8 => bytes.get(addr).copied().unwrap_or(0) as f64,
        DataType::Int8 => bytes.get(addr).copied().unwrap_or(0) as i8 as f64,
        DataType::UInt16 => {
            if addr + 1 >= bytes.len() { return 0.0; }
            let v = if big_endian {
                u16::from_be_bytes([bytes[addr], bytes[addr + 1]])
            } else {
                u16::from_le_bytes([bytes[addr], bytes[addr + 1]])
            };
            v as f64
        }
        DataType::Int16 => {
            if addr + 1 >= bytes.len() { return 0.0; }
            let v = if big_endian {
                i16::from_be_bytes([bytes[addr], bytes[addr + 1]])
            } else {
                i16::from_le_bytes([bytes[addr], bytes[addr + 1]])
            };
            v as f64
        }
        DataType::UInt32 => {
            if addr + 3 >= bytes.len() { return 0.0; }
            let b = [bytes[addr], bytes[addr + 1], bytes[addr + 2], bytes[addr + 3]];
            (if big_endian { u32::from_be_bytes(b) } else { u32::from_le_bytes(b) }) as f64
        }
        DataType::Int32 => {
            if addr + 3 >= bytes.len() { return 0.0; }
            let b = [bytes[addr], bytes[addr + 1], bytes[addr + 2], bytes[addr + 3]];
            (if big_endian { i32::from_be_bytes(b) } else { i32::from_le_bytes(b) }) as f64
        }
        DataType::Float32 => {
            if addr + 3 >= bytes.len() { return 0.0; }
            let b = [bytes[addr], bytes[addr + 1], bytes[addr + 2], bytes[addr + 3]];
            (if big_endian { f32::from_be_bytes(b) } else { f32::from_le_bytes(b) }) as f64
        }
    }
}

pub fn write_raw_at(bytes: &mut [u8], addr: usize, dt: &DataType, raw: f64, big_endian: bool) {
    match dt {
        DataType::UInt8 => {
            if addr < bytes.len() {
                bytes[addr] = raw.round().clamp(0.0, 255.0) as u8;
            }
        }
        DataType::Int8 => {
            if addr < bytes.len() {
                bytes[addr] = raw.round().clamp(-128.0, 127.0) as i8 as u8;
            }
        }
        DataType::UInt16 => {
            if addr + 1 < bytes.len() {
                let v = raw.round().clamp(0.0, 65535.0) as u16;
                let b = if big_endian { v.to_be_bytes() } else { v.to_le_bytes() };
                bytes[addr] = b[0];
                bytes[addr + 1] = b[1];
            }
        }
        DataType::Int16 => {
            if addr + 1 < bytes.len() {
                let v = raw.round().clamp(-32768.0, 32767.0) as i16;
                let b = if big_endian { v.to_be_bytes() } else { v.to_le_bytes() };
                bytes[addr] = b[0];
                bytes[addr + 1] = b[1];
            }
        }
        DataType::UInt32 => {
            if addr + 3 < bytes.len() {
                let v = raw.round().clamp(0.0, u32::MAX as f64) as u32;
                let b = if big_endian { v.to_be_bytes() } else { v.to_le_bytes() };
                bytes[addr..addr + 4].copy_from_slice(&b);
            }
        }
        DataType::Int32 => {
            if addr + 3 < bytes.len() {
                let v = raw.round().clamp(i32::MIN as f64, i32::MAX as f64) as i32;
                let b = if big_endian { v.to_be_bytes() } else { v.to_le_bytes() };
                bytes[addr..addr + 4].copy_from_slice(&b);
            }
        }
        DataType::Float32 => {
            if addr + 3 < bytes.len() {
                let v = raw as f32;
                let b = if big_endian { v.to_be_bytes() } else { v.to_le_bytes() };
                bytes[addr..addr + 4].copy_from_slice(&b);
            }
        }
    }
}

pub fn read_cell(
    bytes: &[u8],
    map: &DetectedMap,
    layout: &MapLayout,
    row: usize,
    col: usize,
    big_endian: bool,
    raw: bool,
) -> f64 {
    let idx = layout.cell_index(row, col);
    let addr = map.address as usize + idx * layout.cell_bytes;
    let r = read_raw_at(bytes, addr, &map.data_type, big_endian);
    if raw {
        return r;
    }
    let factor = map.correction_factor.unwrap_or(1.0);
    let offset = map.offset.unwrap_or(0.0);
    r * factor + offset
}

pub fn write_cell(
    bytes: &mut [u8],
    map: &DetectedMap,
    layout: &MapLayout,
    row: usize,
    col: usize,
    displayed_val: f64,
    big_endian: bool,
) {
    let factor = map.correction_factor.unwrap_or(1.0);
    let offset = map.offset.unwrap_or(0.0);
    let raw = if factor != 0.0 {
        (displayed_val - offset) / factor
    } else {
        displayed_val
    };
    let idx = layout.cell_index(row, col);
    let addr = map.address as usize + idx * layout.cell_bytes;
    write_raw_at(bytes, addr, &map.data_type, raw, big_endian);
}

#[derive(Debug, Clone)]
pub struct AxisInfo {
    pub values: Vec<f64>,
    pub address: u32,
    pub correction: f64,
    pub offset: f64,
}

pub fn read_axes(
    bytes: &[u8],
    map: &DetectedMap,
    layout: &MapLayout,
    ecu_type: Option<&str>,
    big_endian: bool,
) -> (AxisInfo, AxisInfo) {
    let swap = layout.axes_swapped;
    let name = map.name.as_deref().unwrap_or("").to_lowercase();
    let is_idle_rpm = name.contains("idle rpm");
    let is_boost_target = name.contains("boost target map");

    let x_addr0 = map.x_axis_address.unwrap_or(0);
    let y_addr0 = map.y_axis_address.unwrap_or(0);
    let bx_c = map.x_axis_correction.unwrap_or(1.0);
    let bx_o = map.x_axis_offset.unwrap_or(0.0);
    let by_c = map.y_axis_correction.unwrap_or(1.0);
    let by_o = map.y_axis_offset.unwrap_or(0.0);

    let (mut x_addr, mut x_c, mut x_o) = if swap && !map.external_source.is_some() {
        (y_addr0, by_c, by_o)
    } else {
        (x_addr0, bx_c, bx_o)
    };
    let (mut y_addr, mut y_c, mut y_o) = if swap && !map.external_source.is_some() {
        (x_addr0, bx_c, bx_o)
    } else {
        (y_addr0, by_c, by_o)
    };

    if map.external_source.is_none() && is_boost_target {
        x_addr = x_addr0;
        x_c = map.x_axis_correction.unwrap_or(0.01);
        x_o = map.x_axis_offset.unwrap_or(0.0);
        y_addr = y_addr0;
        y_c = map.y_axis_correction.unwrap_or(1.0);
        y_o = map.y_axis_offset.unwrap_or(0.0);
    }
    if map.external_source.is_none() && is_idle_rpm {
        x_addr = x_addr0;
        x_c = 0.1;
        x_o = -273.1;
        y_addr = y_addr0;
        y_c = map.y_axis_correction.unwrap_or(1.0);
        y_o = map.y_axis_offset.unwrap_or(0.0);
    }

    let unsigned = has_unsigned_axes(ecu_type);
    let read_axis_vec = |addr: u32, len: usize, corr: f64, off: f64, fixed: &Option<Vec<f64>>| -> Vec<f64> {
        if let Some(vals) = fixed {
            if !vals.is_empty() {
                return vals.clone();
            }
        }
        if addr == 0 || (addr as usize) + len * 2 > bytes.len() {
            return (1..=len).map(|i| i as f64).collect();
        }
        let dt = if unsigned { DataType::UInt16 } else { DataType::Int16 };
        (0..len)
            .map(|i| read_raw_at(bytes, addr as usize + i * 2, &dt, big_endian) * corr + off)
            .collect()
    };

    let x_vals = read_axis_vec(x_addr, layout.cols, x_c, x_o, &map.x_axis_values);
    let y_vals = read_axis_vec(y_addr, layout.rows, y_c, y_o, &map.y_axis_values);

    (
        AxisInfo { values: x_vals, address: x_addr, correction: x_c, offset: x_o },
        AxisInfo { values: y_vals, address: y_addr, correction: y_c, offset: y_o },
    )
}

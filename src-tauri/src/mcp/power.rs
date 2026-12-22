// Compact virtual dyno estimator ported from src/lib/power-estimation.ts.
// Models Driver Wish -> Torque Limiter -> Boost/Air/Smoke bound -> Power/Torque curve.

use serde::Serialize;

use crate::mcp::layout::{is_map_big_endian, read_axes, read_cell, resolve_layout};
use crate::models::DetectedMap;

const DIESEL_LHV: f64 = 42.5e6;
const HP_PER_KW: f64 = 1.35962;
const R_AIR: f64 = 287.0;
const T_MANIFOLD: f64 = 330.0;
const MIN_AFR: f64 = 17.0;
const NM_PER_KW: f64 = 9549.3;

const ETA_CURVE: &[(f64, f64)] = &[
    (1000.0, 0.36), (1500.0, 0.39), (2000.0, 0.415), (2500.0, 0.412),
    (3000.0, 0.405), (3500.0, 0.395), (4000.0, 0.375), (4500.0, 0.34),
    (5000.0, 0.305), (5500.0, 0.275),
];

const VM_ETA_CURVE: &[(f64, f64)] = &[
    (1000.0, 0.43), (2200.0, 0.43), (2400.0, 0.4256), (2900.0, 0.4214),
    (3200.0, 0.3827), (3500.0, 0.358), (4000.0, 0.345), (5200.0, 0.345),
];

const VE_CURVE: &[(f64, f64)] = &[
    (1000.0, 0.88), (2000.0, 0.91), (3000.0, 0.91), (3500.0, 0.90),
    (4000.0, 0.88), (4500.0, 0.74), (5000.0, 0.60), (5500.0, 0.48),
];

#[derive(Debug, Clone, Serialize)]
pub struct PowerPoint {
    pub rpm: f64,
    pub fuel: f64,
    pub hp: f64,
    pub kw: f64,
    pub nm: f64,
    pub boost_mbar: Option<f64>,
    pub limit: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct PowerEstimate {
    pub torque_based: bool,
    pub has_boost: bool,
    pub peak_hp: PowerPoint,
    pub peak_nm: PowerPoint,
    pub points: Vec<PowerPoint>,
    pub notes: Vec<String>,
}

fn interp(curve: &[(f64, f64)], x: f64) -> f64 {
    if x <= curve[0].0 { return curve[0].1; }
    if x >= curve[curve.len() - 1].0 { return curve[curve.len() - 1].1; }
    for w in curve.windows(2) {
        if x >= w[0].0 && x <= w[1].0 {
            let t = (x - w[0].0) / (w[1].0 - w[0].0);
            return w[0].1 + t * (w[1].1 - w[0].1);
        }
    }
    curve[curve.len() - 1].1
}

fn interp_xy(xs: &[f64], ys: &[f64], x: f64) -> f64 {
    if xs.is_empty() || ys.is_empty() { return 0.0; }
    let n = xs.len().min(ys.len());
    if n == 1 { return ys[0]; }
    if x <= xs[0] { return ys[0]; }
    if x >= xs[n - 1] { return ys[n - 1]; }
    for i in 0..n - 1 {
        let (x0, x1) = (xs[i], xs[i + 1]);
        if (x >= x0 && x <= x1) || (x <= x0 && x >= x1) {
            let d = x1 - x0;
            let t = if d.abs() < 1e-9 { 0.0 } else { (x - x0) / d };
            return ys[i] + t * (ys[i + 1] - ys[i]);
        }
    }
    ys[n - 1]
}

fn read_map_full_curve(bytes: &[u8], map: &DetectedMap, ecu_type: Option<&str>, bo: Option<&str>) -> (Vec<f64>, Vec<f64>) {
    let layout = resolve_layout(map);
    let be = is_map_big_endian(map, ecu_type, bo);
    let (ax, ay) = read_axes(bytes, map, &layout, ecu_type, be);
    // Determine which axis is RPM
    let x_is_rpm = ax.values.iter().any(|&v| v > 2000.0 && v < 8000.0);
    let y_is_rpm = ay.values.iter().any(|&v| v > 2000.0 && v < 8000.0);
    if y_is_rpm && !x_is_rpm {
        let mut vals = Vec::with_capacity(layout.rows);
        for r in 0..layout.rows {
            vals.push(read_cell(bytes, map, &layout, r, layout.cols - 1, be, false));
        }
        (ay.values, vals)
    } else {
        let mut vals = Vec::with_capacity(layout.cols);
        for c in 0..layout.cols {
            vals.push(read_cell(bytes, map, &layout, layout.rows - 1, c, be, false));
        }
        (ax.values, vals)
    }
}

pub fn estimate(
    bytes: &[u8],
    maps: &[DetectedMap],
    ecu_type: Option<&str>,
    byte_order: Option<&str>,
    cylinders: u32,
    displacement_l: f64,
    efficiency: f64,
    codeblock_filter: Option<u32>,
) -> Result<PowerEstimate, String> {
    let is_vm = ecu_type.unwrap_or("").to_uppercase().contains("VM");
    let is_edc16 = ecu_type.unwrap_or("").to_uppercase().contains("EDC16");
    let eta_scale = efficiency / 0.4;
    let v_cyl_m3 = (displacement_l / 1000.0) / cylinders as f64;

    let match_cb = |m: &DetectedMap| -> bool {
        match codeblock_filter {
            Some(cb) => m.codeblock_id.is_none() || m.codeblock_id == Some(cb),
            None => true,
        }
    };

    let dw = maps
        .iter()
        .find(|m| {
            match_cb(m)
                && m.name
                    .as_deref()
                    .map(|n| {
                        let nl = n.to_lowercase();
                        nl.contains("driver wish") || nl.contains("drivers wish")
                    })
                    .unwrap_or(false)
        })
        .ok_or_else(|| "No Driver Wish map found for power estimation".to_string())?;

    let tl = maps
        .iter()
        .find(|m| {
            match_cb(m)
                && m.name
                    .as_deref()
                    .map(|n| {
                        let nl = n.to_lowercase();
                        nl.contains("torque limiter") && !nl.contains("gearbox") && !nl.contains("iq")
                    })
                    .unwrap_or(false)
        })
        .or_else(|| {
            maps.iter().find(|m| {
                match_cb(m)
                    && m.name
                        .as_deref()
                        .map(|n| n.to_lowercase().contains("torque limiter"))
                        .unwrap_or(false)
            })
        });

    let boost = maps.iter().find(|m| {
        match_cb(m)
            && m.name
                .as_deref()
                .map(|n| {
                    let nl = n.to_lowercase();
                    nl.contains("boost target") || nl.contains("turbo boost")
                })
                .unwrap_or(false)
    });

    let torque_based = is_edc16
        || dw
            .unit
            .as_deref()
            .map(|u| u.to_lowercase().contains("nm"))
            .unwrap_or(false);

    let (dw_rpms, dw_vals) = read_map_full_curve(bytes, dw, ecu_type, byte_order);
    let tl_curve = tl.map(|m| read_map_full_curve(bytes, m, ecu_type, byte_order));
    let boost_curve = boost.map(|m| read_map_full_curve(bytes, m, ecu_type, byte_order));

    let mut notes = Vec::new();
    notes.push(format!("dw: {} @0x{:X}", dw.name.as_deref().unwrap_or("?"), dw.address));
    if let Some(m) = tl {
        notes.push(format!("tl: {} @0x{:X}", m.name.as_deref().unwrap_or("?"), m.address));
    }
    if let Some(m) = boost {
        notes.push(format!("boost: {} @0x{:X}", m.name.as_deref().unwrap_or("?"), m.address));
    }

    let rpm_grid = [1000.0, 1500.0, 2000.0, 2250.0, 2500.0, 3000.0, 3500.0, 3750.0, 4000.0, 4250.0, 4500.0, 5000.0];
    let mut points = Vec::new();

    for &rpm in &rpm_grid {
        let mut fuel = interp_xy(&dw_rpms, &dw_vals, rpm).max(0.0);
        let mut limit = "wish";

        if let Some((ref tr, ref tv)) = tl_curve {
            let tval = interp_xy(tr, tv, rpm).max(0.0);
            if tval < fuel && tval > 0.0 {
                fuel = tval;
                limit = "torque";
            }
        }

        let boost_mbar = boost_curve.as_ref().map(|(br, bv)| interp_xy(br, bv, rpm).max(1000.0));
        if let Some(bmbar) = boost_mbar {
            if !torque_based {
                let p_pa = bmbar * 100.0;
                let rho = p_pa / (R_AIR * T_MANIFOLD);
                let air_mg_per_stroke = rho * v_cyl_m3 * interp(VE_CURVE, rpm) * 1e6;
                let air_fuel_cap = air_mg_per_stroke / MIN_AFR;
                if air_fuel_cap < fuel {
                    fuel = air_fuel_cap;
                    limit = "air";
                }
            }
        }

        let (kw, nm) = if torque_based {
            let nm_v = fuel;
            let kw_v = nm_v * rpm / NM_PER_KW;
            (kw_v, nm_v)
        } else {
            let eta = interp(if is_vm { VM_ETA_CURVE } else { ETA_CURVE }, rpm) * eta_scale;
            // fuel is mg/stroke; 4-stroke fires cylinders/2 times per rev
            let fuel_kg_per_s = (fuel * 1e-6) * (cylinders as f64 / 2.0) * (rpm / 60.0);
            let kw_v = (fuel_kg_per_s * DIESEL_LHV * eta) / 1000.0;
            let nm_v = if rpm > 0.0 { kw_v * NM_PER_KW / rpm } else { 0.0 };
            (kw_v, nm_v)
        };

        points.push(PowerPoint {
            rpm,
            fuel,
            hp: kw * HP_PER_KW,
            kw,
            nm,
            boost_mbar,
            limit: limit.to_string(),
        });
    }

    let peak_hp = points
        .iter()
        .max_by(|a, b| a.hp.partial_cmp(&b.hp).unwrap_or(std::cmp::Ordering::Equal))
        .cloned()
        .ok_or_else(|| "No power points computed".to_string())?;
    let peak_nm = points
        .iter()
        .max_by(|a, b| a.nm.partial_cmp(&b.nm).unwrap_or(std::cmp::Ordering::Equal))
        .cloned()
        .ok_or_else(|| "No torque points computed".to_string())?;

    Ok(PowerEstimate {
        torque_based,
        has_boost: boost.is_some(),
        peak_hp,
        peak_nm,
        points,
        notes,
    })
}

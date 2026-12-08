// Turns the editor's maps into something Claude can read, and Claude's
// proposals back into editor modifications.
//
// Coordinates: everything Claude sees and proposes uses the same DISPLAY
// coordinates as the editor's modification keys ("row-col"): the cell
// layout of resolveMapCellLayout, then the user's row/column flip. That way a
// proposal lands in allMapModifications exactly like a hand edit, and the
// editor's own save path (applyEditsToFileData) writes the bytes.

import { resolveMapCellLayout, resolveAxisLabels } from "@/lib/map-cell-layout";
import { isBigEndianEcu } from "@/lib/ecu-endianness";

export interface TunableMap {
  name: string;
  address: number;
  size: number;
  description?: string;
  map_type?: string;
  category?: string;
  subcategory?: string;
  unit?: string;
  x_label?: string;
  y_label?: string;
  rows_reversed?: boolean;
  external_source?: string | null;
  x_axis_values?: number[] | null;
  y_axis_values?: number[] | null;
  dimensions?: {
    TwoDimensional?: { rows: number; cols: number };
    OneDimensional?: { length: number };
  };
  [extra: string]: unknown;
}

export interface AxisSource {
  address: number;
  correction: number;
  offset: number;
}

export interface MapReaderDeps {
  maps: TunableMap[];
  bytes: ArrayLike<number>;
  ecuType?: string | null;
  modifications: Map<number, Record<string, number>>;
  flips: Map<number, { rowsReversed: boolean; colsReversed: boolean }>;
  cellCorrections: (map: TunableMap) => { correction: number; offset: number };
  axisSources: (map: TunableMap) => { x: AxisSource; y: AxisSource };
}

/** Maps tied to emissions equipment. Claude may read them for context but
 *  EDC Evolution never applies AI changes to them. */
const EMISSIONS_PATTERN =
  /\b(egr|agr|dpf|fap|particulate|soot|regenerat\w*|adblue|scr|urea|def dosing|nox|lambda|o2 sensor|catalyst|catalytic|swirl flap)\b/i;

export function isEmissionsMap(map: Pick<TunableMap, "name" | "description" | "category" | "subcategory">): boolean {
  const text = [map.name, map.description, map.category, map.subcategory].filter(Boolean).join(" ");
  return EMISSIONS_PATTERN.test(text);
}

const round = (v: number, digits = 4) => Number(v.toFixed(digits));

function dataTypeOf(map: TunableMap): string {
  return String((map as { data_type?: string }).data_type || "UInt16");
}

function rawRange(map: TunableMap): { min: number; max: number } {
  const dt = dataTypeOf(map).toLowerCase();
  if (dt === "uint8") return { min: 0, max: 0xff };
  if (dt === "int8") return { min: -0x80, max: 0x7f };
  if (dt === "int16") return { min: -0x8000, max: 0x7fff };
  return { min: 0, max: 0xffff };
}

function layoutOf(map: TunableMap) {
  return resolveMapCellLayout({
    name: map.name,
    description: map.description,
    size: map.size,
    data_type: dataTypeOf(map),
    rows_reversed: map.rows_reversed,
    external_source: map.external_source ?? null,
    dimensions: map.dimensions,
  });
}

function readRawCell(deps: MapReaderDeps, map: TunableMap, byteAddress: number, cellBytes: number): number {
  const b0 = deps.bytes[byteAddress] ?? 0;
  const b1 = deps.bytes[byteAddress + 1] ?? 0;
  const dt = dataTypeOf(map).toLowerCase();
  if (cellBytes < 2) {
    return dt === "int8" && b0 >= 0x80 ? b0 - 0x100 : b0;
  }
  const littleEndian = (map as { is_little_endian?: boolean }).is_little_endian === true;
  const big = !littleEndian && isBigEndianEcu(deps.ecuType);
  const raw = big ? (b0 << 8) | b1 : (b1 << 8) | b0;
  return dt === "int16" && raw >= 0x8000 ? raw - 0x10000 : raw;
}

function readAxis(deps: MapReaderDeps, src: AxisSource, count: number, fixed?: number[] | null): number[] | null {
  if (Array.isArray(fixed) && fixed.length === count) return fixed.map((v) => round(v));
  if (!src.address || src.address <= 0 || count <= 1) return null;
  const big = isBigEndianEcu(deps.ecuType);
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    const a = src.address + i * 2;
    const b0 = deps.bytes[a] ?? 0;
    const b1 = deps.bytes[a + 1] ?? 0;
    const raw = big ? (b0 << 8) | b1 : (b1 << 8) | b0;
    out.push(round(raw * src.correction + src.offset));
  }
  return out;
}

export interface MapSnapshot {
  address: number;
  name: string;
  rows: number;
  cols: number;
  unit: string;
  rowAxis: { label: string; values: number[] | null };
  colAxis: { label: string; values: number[] | null };
  /** Current values (pending edits included), display units, [row][col]. */
  values: number[][];
  /** Values in the file as last saved, display units, [row][col]. */
  original: number[][];
  /** Smallest / largest value the cell storage can hold, display units. */
  minValue: number;
  maxValue: number;
  /** Display precision: one raw step in display units. */
  step: number;
  emissions: boolean;
}

export function snapshotMap(deps: MapReaderDeps, map: TunableMap): MapSnapshot {
  const layout = layoutOf(map);
  const flip = deps.flips.get(map.address);
  const { correction, offset } = deps.cellCorrections(map);
  const mods = deps.modifications.get(map.address) || {};
  const values: number[][] = [];
  const original: number[][] = [];

  for (let r = 0; r < layout.rows; r++) {
    const row: number[] = [];
    const orow: number[] = [];
    for (let c = 0; c < layout.cols; c++) {
      const fileRow = flip?.rowsReversed ? layout.rows - 1 - r : r;
      const fileCol = flip?.colsReversed ? layout.cols - 1 - c : c;
      const byteAddress = map.address + layout.cellIndex(fileRow, fileCol) * layout.cellBytes;
      const orig = round(readRawCell(deps, map, byteAddress, layout.cellBytes) * correction + offset);
      const pending = mods[`${r}-${c}`] ?? mods[`${r},${c}`];
      orow.push(orig);
      row.push(typeof pending === "number" ? round(pending) : orig);
    }
    values.push(row);
    original.push(orow);
  }

  const axes = deps.axisSources(map);
  let colAxis = readAxis(deps, axes.x, layout.cols, map.x_axis_values);
  let rowAxis = readAxis(deps, axes.y, layout.rows, map.y_axis_values);
  if (flip?.colsReversed && colAxis) colAxis = [...colAxis].reverse();
  if (flip?.rowsReversed && rowAxis) rowAxis = [...rowAxis].reverse();
  const labels = resolveAxisLabels(map);
  const range = rawRange(map);
  const lo = range.min * correction + offset;
  const hi = range.max * correction + offset;

  return {
    address: map.address,
    name: map.name,
    rows: layout.rows,
    cols: layout.cols,
    unit: map.unit || "",
    rowAxis: { label: labels.yLabel || "rows", values: rowAxis },
    colAxis: { label: labels.xLabel || "columns", values: colAxis },
    values,
    original,
    minValue: round(Math.min(lo, hi)),
    maxValue: round(Math.max(lo, hi)),
    step: round(Math.abs(correction) || 1, 6),
    emissions: isEmissionsMap(map),
  };
}

/** One line per map: what Claude sees before it asks for a map's data. */
export function mapCatalog(deps: MapReaderDeps): string {
  return deps.maps
    .map((m) => {
      const layout = layoutOf(m);
      const labels = resolveAxisLabels(m);
      const parts = [
        `0x${m.address.toString(16).toUpperCase()}`,
        m.name,
        `${layout.rows}x${layout.cols}`,
        m.unit ? `unit=${m.unit}` : "",
        labels.yLabel ? `rows=${labels.yLabel}` : "",
        labels.xLabel ? `cols=${labels.xLabel}` : "",
        m.category ? `folder=${m.category}${m.subcategory ? "/" + m.subcategory : ""}` : "",
        deps.modifications.has(m.address) ? "HAS_PENDING_EDITS" : "",
        isEmissionsMap(m) ? "EMISSIONS(read-only)" : "",
      ];
      return parts.filter(Boolean).join(" | ");
    })
    .join("\n");
}

/** Text form of a snapshot for the model: axes and a tab-separated grid. */
export function snapshotToText(s: MapSnapshot): string {
  const lines: string[] = [];
  lines.push(`Map "${s.name}" at 0x${s.address.toString(16).toUpperCase()} — ${s.rows} rows x ${s.cols} cols${s.unit ? `, unit ${s.unit}` : ""}`);
  lines.push(`Row axis (${s.rowAxis.label}): ${s.rowAxis.values ? s.rowAxis.values.join(", ") : "n/a (row index)"}`);
  lines.push(`Column axis (${s.colAxis.label}): ${s.colAxis.values ? s.colAxis.values.join(", ") : "n/a (column index)"}`);
  lines.push(`Storage range ${s.minValue} … ${s.maxValue}, resolution ${s.step}`);
  if (s.emissions) lines.push("This is an emissions-related map: read-only, do not propose changes to it.");
  lines.push("Current values (row index first, then one value per column):");
  s.values.forEach((row, r) => lines.push(`r${r}\t${row.join("\t")}`));
  const changed = s.values.some((row, r) => row.some((v, c) => v !== s.original[r][c]));
  if (changed) {
    lines.push("Values as saved in the file (before pending edits):");
    s.original.forEach((row, r) => lines.push(`r${r}\t${row.join("\t")}`));
  }
  return lines.join("\n");
}

export interface ProposedCell {
  row: number;
  col: number;
  value: number;
}

export interface ProposedMapChange {
  address: number;
  name: string;
  rationale: string;
  cells: ProposedCell[];
}

export interface CheckedCell extends ProposedCell {
  before: number;
  /** Value after clamping and rounding to the storage resolution. */
  after: number;
  pct: number | null;
}

export interface CheckedMapChange {
  address: number;
  name: string;
  rationale: string;
  cells: CheckedCell[];
  rejected?: string;
  warnings: string[];
}

/** Validates a proposal against the real map: bounds, storage range,
 *  resolution, the per-cell change cap and the emissions rule. */
export function checkProposal(
  deps: MapReaderDeps,
  change: ProposedMapChange,
  maxCellChangePct: number,
): CheckedMapChange {
  const map = deps.maps.find((m) => m.address === change.address);
  const out: CheckedMapChange = {
    address: change.address,
    name: map?.name || change.name,
    rationale: change.rationale,
    cells: [],
    warnings: [],
  };
  if (!map) {
    out.rejected = "No map at this address.";
    return out;
  }
  if (isEmissionsMap(map)) {
    out.rejected = "Emissions-related map: EDC Evolution does not apply AI changes to it.";
    return out;
  }
  const s = snapshotMap(deps, map);
  const seen = new Set<string>();
  let capped = 0;
  let clamped = 0;
  for (const cell of change.cells || []) {
    const { row, col } = cell;
    if (!Number.isInteger(row) || !Number.isInteger(col) || row < 0 || col < 0 || row >= s.rows || col >= s.cols) {
      out.warnings.push(`Ignored cell r${row} c${col}: outside the ${s.rows}x${s.cols} map.`);
      continue;
    }
    if (typeof cell.value !== "number" || !Number.isFinite(cell.value)) continue;
    const key = `${row}-${col}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const before = s.values[row][col];
    let target = cell.value;
    if (before !== 0) {
      const limit = Math.abs(before) * (maxCellChangePct / 100);
      if (Math.abs(target - before) > limit + 1e-9) {
        target = before + Math.sign(target - before) * limit;
        capped++;
      }
    }
    if (target < s.minValue || target > s.maxValue) {
      target = Math.min(s.maxValue, Math.max(s.minValue, target));
      clamped++;
    }
    const after = round(Math.round(target / s.step) * s.step, 6);
    if (Math.abs(after - before) < 1e-9) continue;
    out.cells.push({
      row,
      col,
      value: cell.value,
      before,
      after,
      pct: before !== 0 ? round(((after - before) / Math.abs(before)) * 100, 1) : null,
    });
  }
  if (capped) out.warnings.push(`${capped} cell(s) limited to ±${maxCellChangePct}% (Settings → Claude AI).`);
  if (clamped) out.warnings.push(`${clamped} cell(s) clamped to the storage range.`);
  if (out.cells.length === 0 && !out.rejected) out.rejected = "No effective change.";
  return out;
}

/** Merges accepted cells into the editor's modification map. A cell set back
 *  to its saved value drops its modification, like a hand edit would. */
export function mergeIntoModifications(
  deps: MapReaderDeps,
  current: Map<number, Record<string, number>>,
  changes: CheckedMapChange[],
): Map<number, Record<string, number>> {
  const next = new Map(current);
  for (const change of changes) {
    if (change.rejected || change.cells.length === 0) continue;
    const map = deps.maps.find((m) => m.address === change.address);
    if (!map) continue;
    const s = snapshotMap(deps, map);
    const cells: Record<string, number> = { ...(next.get(change.address) || {}) };
    for (const cell of change.cells) {
      const key = `${cell.row}-${cell.col}`;
      delete cells[`${cell.row},${cell.col}`];
      if (Math.abs(cell.after - s.original[cell.row][cell.col]) < 1e-9) delete cells[key];
      else cells[key] = cell.after;
    }
    if (Object.keys(cells).length > 0) next.set(change.address, cells);
    else next.delete(change.address);
  }
  return next;
}

// Webview side of the local MCP server (src-tauri/src/mcp.rs).
//
// Rust emits "mcp-tool-call" for each tool call from Claude Code / the Claude
// desktop app; the open editor answers through `mcp_tool_result`. Without an
// open project the bridge answers itself, so Claude can tell the user.

import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { isTauri } from "@/lib/update";
import { mapCatalog, snapshotMap, snapshotToText, checkProposal, type CheckedMapChange, type MapReaderDeps, type ProposedMapChange } from "./map-context";
import type { VehicleInfo } from "./agent";

export interface ToolResult {
  content: Array<{ type: "text"; text: string }>;
  isError?: boolean;
}

export interface McpProposal {
  summary: string;
  changes: CheckedMapChange[];
  receivedAt: number;
}

export interface McpEditorContext {
  deps: () => MapReaderDeps;
  vehicle: () => VehicleInfo & { projectName?: string | null; fileName?: string | null };
  maxCellChangePct: () => number;
  onProposal: (proposal: McpProposal) => void;
}

let editor: McpEditorContext | null = null;
let installed = false;

export function setMcpEditorContext(ctx: McpEditorContext | null): void {
  editor = ctx;
}

const text = (t: string, isError = false): ToolResult => ({ content: [{ type: "text", text: t }], ...(isError ? { isError: true } : {}) });

function parseAddress(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "string") return null;
  const t = value.trim().toLowerCase();
  const n = t.startsWith("0x") ? parseInt(t.slice(2), 16) : /[a-f]/.test(t) ? parseInt(t, 16) : parseInt(t, 10);
  return Number.isFinite(n) ? n : null;
}

export function runMcpTool(ctx: McpEditorContext, name: string, args: any): ToolResult {
  const deps = ctx.deps();
  if (!deps.maps.length) return text("The open project has no maps yet (detection still running, or no definitions imported).", true);
  switch (name) {
    case "get_project": {
      const v = ctx.vehicle();
      const pending = Array.from(deps.modifications.values()).reduce((n, cells) => n + Object.keys(cells).length, 0);
      return text(JSON.stringify({
        project: v.projectName ?? null,
        file: v.fileName ?? null,
        ecu: v.ecuType ?? null,
        vehicle: { brand: v.brand, model: v.model, engine: v.engine, gearbox: v.gearbox, year: v.year, stockPower: v.power, stage: v.stage, notes: v.notes },
        software: v.softwareVersion ?? null,
        hardware: v.hardwareVersion ?? null,
        maps: deps.maps.length,
        mapsWithUnsavedEdits: deps.modifications.size,
        unsavedCells: pending,
        maxCellChangePercent: ctx.maxCellChangePct(),
      }, null, 2));
    }
    case "list_maps":
      return text("address | name | size | unit | axes | folder | flags\n" + mapCatalog(deps));
    case "get_map": {
      const address = parseAddress(args?.address);
      const map = address === null ? undefined : deps.maps.find((m) => m.address === address);
      if (!map) return text(`No map at ${String(args?.address)}. Use list_maps for valid addresses.`, true);
      return text(snapshotToText(snapshotMap(deps, map)));
    }
    case "propose_changes": {
      const raw = Array.isArray(args?.changes) ? args.changes : [];
      if (!raw.length) return text("No changes given.", true);
      const pct = ctx.maxCellChangePct();
      const changes = raw.map((c: any) => {
        const change: ProposedMapChange = {
          address: parseAddress(c?.address) ?? -1,
          name: String(c?.name ?? ""),
          rationale: String(c?.rationale ?? ""),
          cells: Array.isArray(c?.cells) ? c.cells : [],
        };
        return checkProposal(deps, change, pct);
      });
      ctx.onProposal({ summary: String(args?.summary ?? ""), changes, receivedAt: Date.now() });
      const lines = changes.map((c: CheckedMapChange) => {
        const head = `- ${c.name} (0x${c.address.toString(16).toUpperCase()}): `;
        if (c.rejected) return head + `REJECTED — ${c.rejected}`;
        return head + `${c.cells.length} cell(s) ready for review` + (c.warnings.length ? ` — ${c.warnings.join(" ")}` : "");
      });
      return text(
        "Proposal delivered to EDC Evolution. The user now reviews it in the editor and chooses what to apply; " +
          "nothing has been written yet.\n" + lines.join("\n"),
      );
    }
    default:
      return text(`Unknown tool ${name}`, true);
  }
}

/** Installs the listener once, at app start. */
export function installMcpBridge(): void {
  if (installed || typeof window === "undefined" || !isTauri()) return;
  installed = true;
  void listen<{ id: string; name: string; arguments: unknown }>("mcp-tool-call", async (event) => {
    const { id, name, arguments: args } = event.payload;
    let result: ToolResult;
    try {
      result = editor
        ? runMcpTool(editor, name, args)
        : text("No project is open in EDC Evolution. Ask the user to open a project in the editor (and unlock its mappack), then try again.", true);
    } catch (e) {
      result = text(`EDC Evolution error: ${e instanceof Error ? e.message : String(e)}`, true);
    }
    try {
      await invoke("mcp_tool_result", { id, result });
    } catch {
      // the call timed out on the Rust side: nothing else to do
    }
  });
}

export interface McpStatus {
  enabled: boolean;
  running: boolean;
  port: number;
  token: string;
  url: string;
  executable: string;
  error: string | null;
}

export const mcpStatus = () => invoke<McpStatus>("mcp_status");
export const mcpSetEnabled = (enabled: boolean) => invoke<McpStatus>("mcp_set_enabled", { enabled });
export const mcpRegenerateToken = () => invoke<McpStatus>("mcp_regenerate_token");

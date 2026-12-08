// The tuning session: Claude reads the maps it needs through tools, then
// hands back a proposal. Nothing is written here — the editor shows the
// proposal and the user decides what to apply.

import { sendMessages, type ContentBlock, type Message, type ToolDef } from "./client";
import {
  checkProposal,
  mapCatalog,
  snapshotMap,
  snapshotToText,
  type CheckedMapChange,
  type MapReaderDeps,
  type ProposedMapChange,
} from "./map-context";

export interface VehicleInfo {
  ecuType?: string | null;
  brand?: string | null;
  model?: string | null;
  engine?: string | null;
  gearbox?: string | null;
  year?: string | null;
  power?: string | null;
  stage?: string | null;
  notes?: string | null;
  softwareVersion?: string | null;
  hardwareVersion?: string | null;
}

export interface SessionState {
  messages: Message[];
  /** tool_use id of the propose_changes call awaiting the user's feedback. */
  pendingProposalId: string | null;
}

export interface SessionResult {
  state: SessionState;
  /** Claude's text for the user (explanation, question or refusal). */
  text: string;
  summary: string | null;
  changes: CheckedMapChange[];
  usage: { input: number; output: number };
}

export interface RunOptions {
  apiKey: string;
  model: string;
  maxCellChangePct: number;
  deps: MapReaderDeps;
  vehicle: VehicleInfo;
  onStep?: (label: string) => void;
  signal?: { cancelled: boolean };
}

const MAX_TURNS = 16;

const TOOLS: ToolDef[] = [
  {
    name: "get_map",
    description:
      "Read one map of the open ECU file: its axes and current cell values in display units, " +
      "plus the storage range and resolution. Use the address from the map catalog.",
    input_schema: {
      type: "object",
      properties: {
        address: { type: "string", description: "Map address as listed in the catalog, e.g. 0x5C4A2" },
      },
      required: ["address"],
    },
  },
  {
    name: "propose_changes",
    description:
      "Hand your proposed calibration changes to the user for review. Call it once, when you have read " +
      "every map you change and checked the related limiters. Values are absolute target values in the " +
      "map's display units, at [row, col] indexes exactly as returned by get_map. List only cells that change.",
    input_schema: {
      type: "object",
      properties: {
        summary: {
          type: "string",
          description: "Short explanation for the user: what changes, why, expected effect, risks, what to log on the road or dyno.",
        },
        changes: {
          type: "array",
          items: {
            type: "object",
            properties: {
              address: { type: "string", description: "Map address, e.g. 0x5C4A2" },
              name: { type: "string" },
              rationale: { type: "string", description: "One or two sentences on this map's change." },
              cells: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    row: { type: "integer" },
                    col: { type: "integer" },
                    value: { type: "number" },
                  },
                  required: ["row", "col", "value"],
                },
              },
            },
            required: ["address", "name", "rationale", "cells"],
          },
        },
      },
      required: ["summary", "changes"],
    },
  },
];

function systemPrompt(vehicle: VehicleInfo, maxPct: number): string {
  const v = (label: string, value?: string | null) => (value ? `- ${label}: ${value}\n` : "");
  return (
    "You are the calibration assistant built into EDC Evolution, an open source map editor for " +
    "Bosch EDC15/EDC16 diesel ECUs (based on ZedSuite). You help an experienced user adjust " +
    "performance and driveability maps of the file that is open in the editor.\n\n" +
    "Vehicle and file:\n" +
    v("ECU", vehicle.ecuType) + v("Brand", vehicle.brand) + v("Model", vehicle.model) +
    v("Engine", vehicle.engine) + v("Gearbox", vehicle.gearbox) + v("Year", vehicle.year) +
    v("Stock power", vehicle.power) + v("Target stage", vehicle.stage) +
    v("Software", vehicle.softwareVersion) + v("Hardware", vehicle.hardwareVersion) +
    v("User notes", vehicle.notes) +
    "\nHow to work:\n" +
    "- Use get_map to read every map before you change it, and read the maps that limit it " +
    "(driver's wish, torque limiter, smoke limiter, boost target and boost limits, SVBL, injector " +
    "duration selection, start of injection) so the changes are consistent and no limiter silently caps them.\n" +
    "- Be conservative and mechanically safe: keep fuel within what the airflow supports (smoke), keep " +
    "boost within turbo and MAP sensor limits, watch exhaust temperature, injector duration and the " +
    "clutch/gearbox torque capacity. Change smoothly across neighbouring cells; no steps or spikes.\n" +
    `- EDC Evolution caps any single cell at ±${maxPct}% of its current value; stay well inside that.\n` +
    "- Finish with exactly one propose_changes call. Values are absolute, in display units, at the " +
    "[row, col] of get_map. If the request is unclear or unsafe for this vehicle, explain in text instead.\n" +
    "- In the summary, say what the user should verify by logging or on a dyno before road use.\n\n" +
    "Hard limits:\n" +
    "- Never propose changes that remove, disable or defeat emissions equipment or its monitoring " +
    "(EGR, DPF/FAP, SCR/AdBlue, catalyst, lambda/NOx sensors, swirl flaps for emissions). Maps " +
    "marked EMISSIONS are read-only; the app will reject changes to them. If asked, decline briefly " +
    "and offer the performance work you can do.\n" +
    "- Answer in the language the user writes in."
  );
}

function parseAddress(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "string") return null;
  const t = value.trim().toLowerCase();
  const n = t.startsWith("0x") ? parseInt(t.slice(2), 16) : /^[0-9a-f]+$/.test(t) && /[a-f]/.test(t) ? parseInt(t, 16) : parseInt(t, 10);
  return Number.isFinite(n) ? n : null;
}

function textOf(content: ContentBlock[]): string {
  return content
    .filter((b): b is { type: "text"; text: string } => b.type === "text")
    .map((b) => b.text)
    .join("\n")
    .trim();
}

export function startSession(deps: MapReaderDeps, request: string): SessionState {
  const intro =
    "Maps in the open file (address | name | size | unit | axes | folder | flags):\n" +
    mapCatalog(deps) +
    "\n\nRequest from the user:\n" +
    request;
  return { messages: [{ role: "user", content: intro }], pendingProposalId: null };
}

/** Adds the user's follow-up. After a proposal it becomes the answer to the
 *  pending propose_changes call, so Claude revises its own proposal. */
export function continueSession(state: SessionState, followUp: string): SessionState {
  if (state.pendingProposalId) {
    return {
      messages: [
        ...state.messages,
        {
          role: "user",
          content: [
            {
              type: "tool_result",
              tool_use_id: state.pendingProposalId,
              content: `The user reviewed the proposal and replied: ${followUp}\nRevise it (read maps again if needed) and call propose_changes with the complete updated proposal.`,
            },
          ],
        },
      ],
      pendingProposalId: null,
    };
  }
  return { messages: [...state.messages, { role: "user", content: followUp }], pendingProposalId: null };
}

export async function runSession(state: SessionState, opts: RunOptions): Promise<SessionResult> {
  const messages = [...state.messages];
  const usage = { input: 0, output: 0 };
  const system = systemPrompt(opts.vehicle, opts.maxCellChangePct);
  const texts: string[] = [];

  for (let turn = 0; turn < MAX_TURNS; turn++) {
    if (opts.signal?.cancelled) throw new Error("Cancelled");
    opts.onStep?.(turn === 0 ? "Claude is reading the request…" : "Claude is thinking…");
    const res = await sendMessages(opts.apiKey, {
      model: opts.model,
      max_tokens: 8000,
      system,
      tools: TOOLS,
      messages,
    });
    usage.input += res.usage?.input_tokens ?? 0;
    usage.output += res.usage?.output_tokens ?? 0;
    messages.push({ role: "assistant", content: res.content });
    const said = textOf(res.content);
    if (said) texts.push(said);

    const toolUses = res.content.filter(
      (b): b is { type: "tool_use"; id: string; name: string; input: any } => b.type === "tool_use",
    );
    if (toolUses.length === 0) {
      return { state: { messages, pendingProposalId: null }, text: texts.join("\n\n"), summary: null, changes: [], usage };
    }

    const proposal = toolUses.find((t) => t.name === "propose_changes");
    if (proposal) {
      // Any other tool call in the same turn still needs a result: answer
      // them now so the conversation stays valid for a follow-up.
      const others = toolUses.filter((t) => t !== proposal);
      if (others.length) {
        // Not expected; drop them from the stored turn instead of answering.
        const last = messages[messages.length - 1];
        last.content = (last.content as ContentBlock[]).filter(
          (b) => b.type !== "tool_use" || b.id === proposal.id,
        );
      }
      const raw = Array.isArray(proposal.input?.changes) ? proposal.input.changes : [];
      const checked = raw.map((c: any) => {
        const address = parseAddress(c?.address) ?? -1;
        const change: ProposedMapChange = {
          address,
          name: String(c?.name ?? ""),
          rationale: String(c?.rationale ?? ""),
          cells: Array.isArray(c?.cells) ? c.cells : [],
        };
        return checkProposal(opts.deps, change, opts.maxCellChangePct);
      });
      return {
        state: { messages, pendingProposalId: proposal.id },
        text: texts.join("\n\n"),
        summary: String(proposal.input?.summary ?? ""),
        changes: checked,
        usage,
      };
    }

    const results: ContentBlock[] = toolUses.map((t) => {
      if (t.name !== "get_map") {
        return { type: "tool_result", tool_use_id: t.id, content: `Unknown tool ${t.name}`, is_error: true };
      }
      const address = parseAddress(t.input?.address);
      const map = address === null ? undefined : opts.deps.maps.find((m) => m.address === address);
      if (!map) {
        return { type: "tool_result", tool_use_id: t.id, content: `No map at ${String(t.input?.address)}.`, is_error: true };
      }
      opts.onStep?.(`Reading ${map.name}…`);
      return { type: "tool_result", tool_use_id: t.id, content: snapshotToText(snapshotMap(opts.deps, map)) };
    });
    messages.push({ role: "user", content: results });
  }

  return {
    state: { messages, pendingProposalId: null },
    text: [...texts, "Claude stopped before finishing a proposal (too many steps). Try a narrower request."].join("\n\n"),
    summary: null,
    changes: [],
    usage,
  };
}

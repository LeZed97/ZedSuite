"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Sparkles, X, Loader2, AlertTriangle, Send, Settings as SettingsIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MODAL_GLASS, MODAL_GLASS_LIGHT } from "@/lib/modal-glass";
import { getClaudeSettings, CLAUDE_MODELS, CLAUDE_SETTINGS_EVENT } from "@/lib/claude/settings";
import {
  continueSession,
  runSession,
  startSession,
  type SessionState,
  type VehicleInfo,
} from "@/lib/claude/agent";
import { ClaudeSettingsForm } from "@/components/claude-settings-form";
import { snapshotMap, type CheckedMapChange, type MapReaderDeps } from "@/lib/claude/map-context";

interface ClaudeModalProps {
  theme: string;
  isClosing?: boolean;
  /** Read at run time so Claude sees the latest pending edits. */
  getDeps: () => MapReaderDeps;
  vehicle: VehicleInfo;
  onApply: (changes: CheckedMapChange[]) => void;
  onClose: () => void;
}

const PRESETS = [
  "Propose a conservative Stage 1 for this car: more torque in the mid-range, stock turbo, no smoke.",
  "Review the limiters (torque limiter, smoke, boost) and tell me which one caps power first. Don't change anything yet.",
  "Smooth the throttle response at low rpm without raising peak torque.",
];

interface Exchange {
  request: string;
  text: string;
  summary: string | null;
  changes: CheckedMapChange[];
  error?: string;
}

export function ClaudeModal({ theme, isClosing, getDeps, vehicle, onApply, onClose }: ClaudeModalProps) {
  const L = theme === "light";
  const [settings, setSettings] = useState(getClaudeSettings);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState("");
  const [session, setSession] = useState<SessionState | null>(null);
  const [history, setHistory] = useState<Exchange[]>([]);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [applied, setApplied] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [usage, setUsage] = useState({ input: 0, output: 0 });
  const cancelRef = useRef<{ cancelled: boolean }>({ cancelled: false });
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const refresh = () => setSettings(getClaudeSettings());
    window.addEventListener(CLAUDE_SETTINGS_EVENT, refresh);
    return () => window.removeEventListener(CLAUDE_SETTINGS_EVENT, refresh);
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [history, busy]);

  const latest = history.length ? history[history.length - 1] : null;
  const latestChanges = latest?.changes ?? [];
  const modelLabel = CLAUDE_MODELS.find((m) => m.id === settings.model)?.label ?? settings.model;
  const hasKey = settings.apiKey.trim().length > 0;

  const run = async () => {
    const request = input.trim();
    if (!request || busy || !hasKey) return;
    setInput("");
    setBusy(true);
    setApplied(false);
    cancelRef.current = { cancelled: false };
    const deps = getDeps();
    const state = session ? continueSession(session, request) : startSession(deps, request);
    try {
      const res = await runSession(state, {
        apiKey: settings.apiKey.trim(),
        model: settings.model,
        maxCellChangePct: settings.maxCellChangePct,
        deps,
        vehicle,
        onStep: setStep,
        signal: cancelRef.current,
      });
      setSession(res.state);
      setUsage((u) => ({ input: u.input + res.usage.input, output: u.output + res.usage.output }));
      setHistory((h) => [...h, { request, text: res.text, summary: res.summary, changes: res.changes }]);
      setSelected(new Set(res.changes.filter((c) => !c.rejected).map((c) => c.address)));
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      setHistory((h) => [...h, { request, text: "", summary: null, changes: [], error: message }]);
    } finally {
      setBusy(false);
      setStep("");
    }
  };

  const applySelected = () => {
    const chosen = latestChanges.filter((c) => !c.rejected && selected.has(c.address));
    if (!chosen.length) return;
    onApply(chosen);
    setApplied(true);
  };

  const textMain = L ? "text-slate-900" : "text-white";
  const textSoft = L ? "text-slate-600" : "text-white/60";
  const card = L ? "border-black/[0.08] bg-black/[0.03]" : "border-white/[0.08] bg-white/[0.03]";

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center backdrop-blur-sm"
      style={{
        backgroundColor: "#000000a2",
        animation: isClosing ? "backdropFadeOut 0.2s ease-out forwards" : "backdropFadeIn 0.2s ease-out forwards",
      }}
      onClick={busy ? undefined : onClose}
    >
      <div
        className="rounded-lg shadow-2xl border w-full max-w-4xl mx-4 h-[85vh] flex flex-col"
        style={{ ...(L ? MODAL_GLASS_LIGHT : MODAL_GLASS), animation: isClosing ? "scaleOut 0.2s ease-out forwards" : "scaleIn 0.2s ease-out forwards" }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center gap-3 px-5 py-4 border-b" style={{ borderColor: L ? "rgba(0,0,0,0.08)" : "rgba(255,255,255,0.08)" }}>
          <div className="w-9 h-9 rounded-lg flex items-center justify-center bg-gradient-to-br from-cyan-400 via-blue-500 to-violet-500">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className={`text-lg font-semibold leading-tight ${textMain}`}>Claude tuning assistant</h3>
            <p className={`text-xs ${textSoft}`}>
              {hasKey ? modelLabel : "Not connected"} · changes are proposals until you apply and save them
            </p>
          </div>
          <button type="button" onClick={() => setShowSettings((v) => !v)} title="Claude settings" className={`p-2 rounded-md ${L ? "hover:bg-black/10 text-slate-700" : "hover:bg-white/10 text-white/80"}`}>
            <SettingsIcon className="w-4 h-4" />
          </button>
          <button type="button" onClick={onClose} disabled={busy} title="Close" className={`p-2 rounded-md ${L ? "hover:bg-black/10 text-slate-700" : "hover:bg-white/10 text-white/80"}`}>
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Conversation */}
        <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-4">
          {showSettings && (
            <div className={`rounded-md border p-4 ${card}`}>
              <p className={`text-sm font-semibold mb-2 ${textMain}`}>Claude settings</p>
              <ClaudeSettingsForm light={L} onSaved={() => setSettings(getClaudeSettings())} />
            </div>
          )}

          {!hasKey && !showSettings && (
            <div className={`rounded-md border p-4 ${card}`}>
              <p className={`text-sm font-semibold mb-1 ${textMain}`}>Connect your Claude account</p>
              <p className={`text-sm mb-3 ${textSoft}`}>
                EDC Evolution uses your own Anthropic API key. Create one at console.anthropic.com (API usage is billed by
                Anthropic, separately from a Claude.ai subscription), then paste it in Settings → Claude AI. The key stays on
                this computer.
              </p>
              <p className={`text-sm mb-3 ${textSoft}`}>
                Have a Claude Pro or Max subscription? You can use Claude Code or the Claude desktop app instead, with no API
                key: turn it on in Settings → Claude AI.
              </p>
              <Button size="sm" onClick={() => setShowSettings(true)} className="text-white bg-gradient-to-r from-cyan-500 via-blue-500 to-violet-500">
                Open Claude settings
              </Button>
            </div>
          )}

          {hasKey && history.length === 0 && !busy && (
            <div className="space-y-3">
              <p className={`text-sm ${textSoft}`}>
                Describe what you want. Claude reads the maps it needs from the open file, then proposes changes you can
                review cell by cell. Emissions-related maps (EGR, DPF, SCR, lambda…) are never changed.
              </p>
              <div className="flex flex-col gap-2">
                {PRESETS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setInput(p)}
                    className={`text-left text-sm rounded-md border px-3 py-2 transition-colors ${card} ${L ? "hover:bg-black/[0.06] text-slate-800" : "hover:bg-white/[0.06] text-white/85"}`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          )}

          {history.map((ex, i) => {
            const isLatest = i === history.length - 1;
            return (
              <div key={i} className="space-y-2">
                <div className="flex justify-end">
                  <div className={`max-w-[80%] rounded-lg px-3 py-2 text-sm whitespace-pre-wrap ${L ? "bg-blue-600 text-white" : "bg-blue-500/80 text-white"}`}>{ex.request}</div>
                </div>
                {ex.error && (
                  <div className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm flex gap-2 items-start">
                    <AlertTriangle className="w-4 h-4 text-red-500 mt-0.5 flex-shrink-0" />
                    <span className={textMain}>{ex.error}</span>
                  </div>
                )}
                {ex.text && <div className={`text-sm whitespace-pre-wrap ${textMain}`}>{ex.text}</div>}
                {ex.summary && (
                  <div className={`rounded-md border p-3 ${card}`}>
                    <p className={`text-xs uppercase tracking-wide mb-1 ${textSoft}`}>Proposal</p>
                    <p className={`text-sm whitespace-pre-wrap ${textMain}`}>{ex.summary}</p>
                  </div>
                )}
                {ex.changes.length > 0 && (
                  <div className="space-y-2">
                    {ex.changes.map((c) => (
                      <ChangeCard
                        key={`${i}-${c.address}`}
                        change={c}
                        light={L}
                        interactive={isLatest && !applied}
                        checked={isLatest ? selected.has(c.address) : false}
                        getDeps={getDeps}
                        onToggle={(on) =>
                          setSelected((prev) => {
                            const next = new Set(prev);
                            if (on) next.add(c.address);
                            else next.delete(c.address);
                            return next;
                          })
                        }
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          {busy && (
            <div className={`flex items-center gap-2 text-sm ${textSoft}`}>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{step || "Working…"}</span>
              <button type="button" className="underline ml-2" onClick={() => (cancelRef.current.cancelled = true)}>
                Cancel
              </button>
            </div>
          )}
        </div>

        {/* Apply bar */}
        {latestChanges.some((c) => !c.rejected) && !busy && (
          <div className="px-5 py-3 border-t flex items-center gap-3" style={{ borderColor: L ? "rgba(0,0,0,0.08)" : "rgba(255,255,255,0.08)" }}>
            <p className={`text-sm flex-1 ${textSoft}`}>
              {applied
                ? "Applied to the editor as unsaved changes. Check the maps, then save a new version."
                : `${selected.size} of ${latestChanges.filter((c) => !c.rejected).length} map change(s) selected.`}
            </p>
            {!applied && (
              <Button
                size="sm"
                disabled={selected.size === 0}
                onClick={applySelected}
                className="h-9 px-5 text-white bg-gradient-to-r from-cyan-500 via-blue-500 to-violet-500 hover:opacity-90"
              >
                Apply selected
              </Button>
            )}
          </div>
        )}

        {/* Input */}
        <div className="px-5 py-3 border-t" style={{ borderColor: L ? "rgba(0,0,0,0.08)" : "rgba(255,255,255,0.08)" }}>
          <div className="flex gap-2 items-end">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void run();
              }}
              disabled={!hasKey || busy}
              rows={2}
              placeholder={session?.pendingProposalId ? "Ask Claude to revise the proposal…" : "What should Claude do with this file?"}
              className={`flex-1 resize-none rounded-md border px-3 py-2 text-sm outline-none ${L ? "bg-white border-black/15 text-slate-900" : "bg-black/30 border-white/15 text-white placeholder:text-white/40"}`}
            />
            <Button
              size="sm"
              disabled={!hasKey || busy || !input.trim()}
              onClick={() => void run()}
              className="h-10 px-4 text-white bg-gradient-to-r from-cyan-500 via-blue-500 to-violet-500 hover:opacity-90"
              title="Send (Ctrl+Enter)"
            >
              <Send className="w-4 h-4" />
            </Button>
          </div>
          {(usage.input > 0 || usage.output > 0) && (
            <p className={`text-[11px] mt-1.5 ${textSoft}`}>
              Tokens this session: {usage.input.toLocaleString()} in · {usage.output.toLocaleString()} out
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

export function ChangeCard({
  change,
  light,
  interactive,
  checked,
  getDeps,
  onToggle,
}: {
  change: CheckedMapChange;
  light: boolean;
  interactive: boolean;
  checked: boolean;
  getDeps: () => MapReaderDeps;
  onToggle: (on: boolean) => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const textMain = light ? "text-slate-900" : "text-white";
  const textSoft = light ? "text-slate-600" : "text-white/60";
  const axes = useMemo(() => {
    const deps = getDeps();
    const map = deps.maps.find((m) => m.address === change.address);
    if (!map) return null;
    const s = snapshotMap(deps, map);
    return { row: s.rowAxis, col: s.colAxis };
  }, [change.address, getDeps]);
  const cells = showAll ? change.cells : change.cells.slice(0, 24);
  const avg =
    change.cells.filter((c) => c.pct !== null).reduce((a, c) => a + (c.pct ?? 0), 0) /
    Math.max(1, change.cells.filter((c) => c.pct !== null).length);

  return (
    <div className={`rounded-md border p-3 ${change.rejected ? "opacity-70" : ""} ${light ? "border-black/[0.08] bg-black/[0.03]" : "border-white/[0.08] bg-white/[0.03]"}`}>
      <div className="flex items-start gap-2">
        {!change.rejected && (
          <input
            type="checkbox"
            className="mt-1 accent-blue-500"
            disabled={!interactive}
            checked={checked}
            onChange={(e) => onToggle(e.target.checked)}
          />
        )}
        <div className="min-w-0 flex-1">
          <p className={`text-sm font-semibold ${textMain}`}>
            {change.name} <span className={`font-mono text-xs ${textSoft}`}>0x{change.address.toString(16).toUpperCase()}</span>
          </p>
          {change.rationale && <p className={`text-sm ${textSoft}`}>{change.rationale}</p>}
          {change.rejected && <p className="text-sm text-amber-500 mt-1">Not applied: {change.rejected}</p>}
          {change.warnings.map((w) => (
            <p key={w} className="text-xs text-amber-500 mt-1">{w}</p>
          ))}
          {!change.rejected && change.cells.length > 0 && (
            <>
              <p className={`text-xs mt-1 ${textSoft}`}>
                {change.cells.length} cell(s), average {avg >= 0 ? "+" : ""}{avg.toFixed(1)}%
              </p>
              <div className="mt-2 overflow-x-auto">
                <table className={`text-xs font-mono w-full ${textMain}`}>
                  <thead className={textSoft}>
                    <tr>
                      <th className="text-left pr-3 font-normal">Cell</th>
                      <th className="text-left pr-3 font-normal">{axes?.row.label || "Row"}</th>
                      <th className="text-left pr-3 font-normal">{axes?.col.label || "Column"}</th>
                      <th className="text-right pr-3 font-normal">Before</th>
                      <th className="text-right pr-3 font-normal">After</th>
                      <th className="text-right font-normal">Δ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cells.map((c) => (
                      <tr key={`${c.row}-${c.col}`}>
                        <td className="pr-3">r{c.row} c{c.col}</td>
                        <td className="pr-3">{axes?.row.values?.[c.row] ?? "–"}</td>
                        <td className="pr-3">{axes?.col.values?.[c.col] ?? "–"}</td>
                        <td className="text-right pr-3">{c.before}</td>
                        <td className="text-right pr-3">{c.after}</td>
                        <td className={`text-right ${c.after > c.before ? "text-emerald-500" : "text-sky-500"}`}>
                          {c.pct === null ? "" : `${c.pct > 0 ? "+" : ""}${c.pct}%`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {change.cells.length > 24 && (
                <button type="button" className={`text-xs underline mt-1 ${textSoft}`} onClick={() => setShowAll((v) => !v)}>
                  {showAll ? "Show fewer" : `Show all ${change.cells.length} cells`}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

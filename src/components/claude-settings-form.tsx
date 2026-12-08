"use client";

import { useState } from "react";
import { Loader2, CheckCircle2, AlertTriangle, Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CLAUDE_MODELS, getClaudeSettings, saveClaudeSettings, maskKey } from "@/lib/claude/settings";
import { testClaudeKey } from "@/lib/claude/client";
import { openExternal } from "@/lib/open-external";

/** API key, model and change cap for the Claude assistant. Used in the
 *  Settings page and inside the assistant window. */
export function ClaudeSettingsForm({ light, onSaved }: { light: boolean; onSaved?: () => void }) {
  const initial = getClaudeSettings();
  const [apiKey, setApiKey] = useState(initial.apiKey);
  const [model, setModel] = useState(initial.model);
  const [maxPct, setMaxPct] = useState(initial.maxCellChangePct);
  const [reveal, setReveal] = useState(false);
  const [status, setStatus] = useState<{ kind: "idle" | "testing" | "ok" | "error"; message?: string }>({ kind: "idle" });

  const textMain = light ? "text-slate-900" : "text-white";
  const textSoft = light ? "text-slate-600" : "text-white/60";
  const field = `w-full rounded-md border px-3 py-2 text-sm outline-none ${light ? "bg-white border-black/15 text-slate-900" : "bg-black/30 border-white/15 text-white"}`;

  const save = () => {
    saveClaudeSettings({ apiKey: apiKey.trim(), model, maxCellChangePct: Math.min(100, Math.max(1, Number(maxPct) || 30)) });
    onSaved?.();
  };

  const test = async () => {
    save();
    setStatus({ kind: "testing" });
    try {
      await testClaudeKey(apiKey.trim(), model);
      setStatus({ kind: "ok", message: "Connected to Claude." });
    } catch (e) {
      setStatus({ kind: "error", message: e instanceof Error ? e.message : String(e) });
    }
  };

  return (
    <div className="space-y-3">
      <p className={`text-sm ${textSoft}`}>
        The assistant uses your own Anthropic API key, kept only on this computer. API usage is billed by Anthropic,
        separately from a Claude.ai Pro or Max subscription.{" "}
        <button type="button" className="underline" onClick={() => void openExternal("https://console.anthropic.com/settings/keys")}>
          Get an API key
        </button>
      </p>
      <div>
        <label className={`block text-xs mb-1 ${textSoft}`}>Anthropic API key {initial.apiKey && !reveal ? `(saved: ${maskKey(initial.apiKey)})` : ""}</label>
        <div className="flex gap-2">
          <input
            type={reveal ? "text" : "password"}
            autoComplete="off"
            spellCheck={false}
            value={apiKey}
            onChange={(e) => {
              setApiKey(e.target.value);
              setStatus({ kind: "idle" });
            }}
            placeholder="sk-ant-…"
            className={field}
          />
          <button type="button" onClick={() => setReveal((v) => !v)} className={`px-2 rounded-md ${light ? "hover:bg-black/10" : "hover:bg-white/10"} ${textMain}`} title={reveal ? "Hide" : "Show"}>
            {reveal ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className={`block text-xs mb-1 ${textSoft}`}>Model</label>
          <select value={model} onChange={(e) => setModel(e.target.value)} className={field}>
            {CLAUDE_MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={`block text-xs mb-1 ${textSoft}`}>Largest change per cell (%)</label>
          <input type="number" min={1} max={100} value={maxPct} onChange={(e) => setMaxPct(Number(e.target.value))} className={field} />
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Button size="sm" onClick={save} className="text-white bg-gradient-to-r from-cyan-500 via-blue-500 to-violet-500 hover:opacity-90">
          Save
        </Button>
        <Button size="sm" variant="outline" onClick={() => void test()} disabled={!apiKey.trim() || status.kind === "testing"}>
          {status.kind === "testing" ? <Loader2 className="w-4 h-4 animate-spin" /> : "Save and test"}
        </Button>
        {status.kind === "ok" && (
          <span className="text-sm text-emerald-500 flex items-center gap-1"><CheckCircle2 className="w-4 h-4" />{status.message}</span>
        )}
        {status.kind === "error" && (
          <span className="text-sm text-red-500 flex items-center gap-1"><AlertTriangle className="w-4 h-4" />{status.message}</span>
        )}
      </div>
    </div>
  );
}

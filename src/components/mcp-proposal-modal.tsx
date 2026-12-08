"use client";

import { useState } from "react";
import { Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MODAL_GLASS, MODAL_GLASS_LIGHT } from "@/lib/modal-glass";
import { ChangeCard } from "@/components/claude-modal";
import type { McpProposal } from "@/lib/claude/mcp-bridge";
import type { CheckedMapChange, MapReaderDeps } from "@/lib/claude/map-context";

/** Review window for a proposal sent from Claude Code / the Claude app. */
export function McpProposalModal({
  theme,
  proposal,
  getDeps,
  onApply,
  onClose,
}: {
  theme: string;
  proposal: McpProposal;
  getDeps: () => MapReaderDeps;
  onApply: (changes: CheckedMapChange[]) => void;
  onClose: () => void;
}) {
  const L = theme === "light";
  const valid = proposal.changes.filter((c) => !c.rejected);
  const [selected, setSelected] = useState<Set<number>>(() => new Set(valid.map((c) => c.address)));
  const textMain = L ? "text-slate-900" : "text-white";
  const textSoft = L ? "text-slate-600" : "text-white/60";
  const border = L ? "rgba(0,0,0,0.08)" : "rgba(255,255,255,0.08)";

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center backdrop-blur-sm"
      style={{ backgroundColor: "#000000a2", animation: "backdropFadeIn 0.2s ease-out forwards" }}
      onClick={onClose}
    >
      <div
        className="rounded-lg shadow-2xl border w-full max-w-4xl mx-4 max-h-[85vh] flex flex-col"
        style={{ ...(L ? MODAL_GLASS_LIGHT : MODAL_GLASS), animation: "scaleIn 0.2s ease-out forwards" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-5 py-4 border-b" style={{ borderColor: border }}>
          <div className="w-9 h-9 rounded-lg flex items-center justify-center bg-gradient-to-br from-cyan-400 via-blue-500 to-violet-500">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className={`text-lg font-semibold leading-tight ${textMain}`}>Proposal from Claude</h3>
            <p className={`text-xs ${textSoft}`}>Sent from Claude Code / the Claude app · nothing is applied until you choose</p>
          </div>
          <button type="button" onClick={onClose} title="Close" className={`p-2 rounded-md ${L ? "hover:bg-black/10 text-slate-700" : "hover:bg-white/10 text-white/80"}`}>
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-3">
          {proposal.summary && <p className={`text-sm whitespace-pre-wrap ${textMain}`}>{proposal.summary}</p>}
          {proposal.changes.map((c) => (
            <ChangeCard
              key={c.address}
              change={c}
              light={L}
              interactive
              checked={selected.has(c.address)}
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
        <div className="px-5 py-3 border-t flex items-center gap-3" style={{ borderColor: border }}>
          <p className={`text-sm flex-1 ${textSoft}`}>{selected.size} of {valid.length} map change(s) selected.</p>
          <Button size="sm" variant="outline" onClick={onClose}>Dismiss</Button>
          <Button
            size="sm"
            disabled={selected.size === 0}
            onClick={() => onApply(valid.filter((c) => selected.has(c.address)))}
            className="h-9 px-5 text-white bg-gradient-to-r from-cyan-500 via-blue-500 to-violet-500 hover:opacity-90"
          >
            Apply selected
          </Button>
        </div>
      </div>
    </div>
  );
}

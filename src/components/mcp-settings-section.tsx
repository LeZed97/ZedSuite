"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Copy, RefreshCw } from "lucide-react";
import { useSettings } from "@/contexts/settings-context";
import { useIdeStrings } from "@/i18n/ide-strings";
import { isTauri } from "@/lib/update";

interface McpStatusReport {
  zedsuite_bin_path: string;
  zedsuite_bin_found: boolean;
}

interface McpSettingsSectionProps {
  isLight: boolean;
  compact?: boolean;
}

export function McpSettingsSection({ isLight, compact = false }: McpSettingsSectionProps) {
  const { settings, updateSettings, saveSettings } = useSettings();
  const s = useIdeStrings();
  const [status, setStatus] = useState<McpStatusReport | null>(null);
  const [checking, setChecking] = useState(false);
  const [copied, setCopied] = useState(false);

  const refreshStatus = useCallback(async () => {
    if (!isTauri()) {
      setStatus(null);
      return;
    }
    setChecking(true);
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const report = await invoke<McpStatusReport>("get_mcp_status");
      setStatus(report);
    } catch {
      setStatus(null);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  const toggleMcp = async (value: boolean) => {
    const next = { ...settings, mcpEnabled: value };
    updateSettings({ mcpEnabled: value });
    await saveSettings(next);
    if (isTauri()) {
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        await invoke("set_mcp_enabled", { enabled: value });
      } catch {
        // ignore ipc error
      }
    }
  };

  const handleCopyConfig = async () => {
    if (!settings.mcpEnabled) return;
    const payload = JSON.stringify(
      {
        mcpServers: {
          zedsuite: {
            command: status?.zedsuite_bin_path || "zedsuite-mcp",
          },
        },
      },
      null,
      2
    );
    try {
      await navigator.clipboard.writeText(payload);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const labelColor = isLight ? "text-[#111827]" : "text-[#e5e7eb]";
  const descColor = isLight ? "text-[#4b5563]" : "text-[#8b93a2]";
  const dividerCls = isLight ? "divide-black/[0.07]" : "divide-white/[0.07]";
  const btnCls = isLight
    ? "border-black/[0.12] bg-white text-[#111827] hover:bg-black/[0.04]"
    : "border-white/[0.10] bg-white/[0.03] text-[#d7dce3] hover:bg-white/[0.08]";
  const pillBg = isLight ? "bg-black/[0.03] border-black/[0.08]" : "bg-white/[0.03] border-white/[0.08]";

  const zedBadge = (() => {
    if (!settings.mcpEnabled) return { color: "#6b7280", text: s.mcpDisabled };
    if (!status) return { color: "#6b7280", text: isTauri() ? s.mcpChecking : s.mcpBrowserMode };
    return status.zedsuite_bin_found
      ? { color: "#46c08a", text: s.mcpZedReady }
      : { color: "#d9a441", text: s.mcpZedMissing };
  })();

  return (
    <div className={`divide-y ${dividerCls}`}>
      <div className={`flex items-start justify-between gap-4 ${compact ? "py-3 first:pt-1" : "py-3.5 first:pt-0"}`}>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`text-sm font-medium ${labelColor}`}>ZedSuite MCP</span>
            <span className={`inline-flex items-center gap-1.5 rounded border px-1.5 py-0.5 text-[10px] font-medium ${pillBg} ${descColor}`}>
              <span className="h-1.5 w-1.5 rounded-full flex-shrink-0" style={{ background: zedBadge.color }} />
              {zedBadge.text}
            </span>
          </div>
          <p className={`text-xs mt-0.5 ${descColor}`}>{s.mcpZedDesc}</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={settings.mcpEnabled}
          onClick={() => void toggleMcp(!settings.mcpEnabled)}
          className={`relative inline-flex h-5 w-9 flex-shrink-0 items-center rounded-full transition-colors ${
            settings.mcpEnabled ? "bg-[#4c8dff]" : isLight ? "bg-black/15" : "bg-white/15"
          }`}
        >
          <span
            className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
              settings.mcpEnabled ? "translate-x-5" : "translate-x-0.5"
            }`}
          />
        </button>
      </div>

      <div className={`flex flex-wrap items-center justify-between gap-2 ${compact ? "pt-3" : "pt-3.5"}`}>
        <span className={`text-[11px] ${descColor}`}>
          {settings.mcpEnabled ? s.mcpCopyHint : s.mcpBothDisabled}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void refreshStatus()}
            disabled={checking}
            className={`inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors ${btnCls}`}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checking ? "animate-spin" : ""}`} />
            {s.mcpRefresh}
          </button>
          <button
            type="button"
            onClick={() => void handleCopyConfig()}
            disabled={!settings.mcpEnabled}
            className={`inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors disabled:opacity-40 ${btnCls}`}
          >
            {copied ? <Check className="h-3.5 w-3.5 text-[#46c08a]" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? s.mcpCopied : s.mcpCopyConfig}
          </button>
        </div>
      </div>
    </div>
  );
}

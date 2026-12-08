"use client";

import { useEffect, useState } from "react";
import { Copy, Check, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { mcpRegenerateToken, mcpSetEnabled, mcpStatus, type McpStatus } from "@/lib/claude/mcp-bridge";
import { writeSystemClipboardText } from "@/lib/system-clipboard";
import { isTauri } from "@/lib/update";

/** Settings block: let Claude Code / the Claude desktop app work on the open
 *  project through EDC Evolution's local MCP server. */
export function McpConnectForm({ light }: { light: boolean }) {
  const [status, setStatus] = useState<McpStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [showToken, setShowToken] = useState(false);

  useEffect(() => {
    if (!isTauri()) return;
    mcpStatus().then(setStatus).catch((e) => setError(String(e)));
  }, []);

  const textMain = light ? "text-slate-900" : "text-white";
  const textSoft = light ? "text-slate-600" : "text-white/60";
  const codeBox = `rounded-md border px-3 py-2 text-xs font-mono whitespace-pre-wrap break-all ${light ? "bg-black/[0.04] border-black/10 text-slate-800" : "bg-black/30 border-white/10 text-white/85"}`;

  if (!isTauri()) {
    return <p className={`text-sm ${textSoft}`}>Available in the desktop app.</p>;
  }

  const copy = async (key: string, value: string) => {
    const ok = await writeSystemClipboardText(value);
    if (!ok) {
      try {
        await navigator.clipboard.writeText(value);
      } catch {
        return;
      }
    }
    setCopied(key);
    setTimeout(() => setCopied(null), 1500);
  };

  const token = status?.token ?? "";
  const shown = showToken ? token : token ? `${token.slice(0, 6)}…` : "";
  const codeCmd = (t: string) =>
    `claude mcp add --transport http edc-evolution ${status?.url ?? ""} --header "Authorization: Bearer ${t}"`;
  const desktopCfg = (t: string) =>
    JSON.stringify(
      { mcpServers: { "edc-evolution": { command: status?.executable ?? "", args: ["--mcp", "--port", String(status?.port ?? 47917), "--token", t] } } },
      null,
      2,
    );

  const CopyButton = ({ id, value }: { id: string; value: string }) => (
    <button
      type="button"
      onClick={() => void copy(id, value)}
      className={`flex items-center gap-1 text-xs px-2 py-1 rounded-md ${light ? "hover:bg-black/10 text-slate-700" : "hover:bg-white/10 text-white/80"}`}
    >
      {copied === id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
      {copied === id ? "Copied" : "Copy"}
    </button>
  );

  return (
    <div className="space-y-3">
      <p className={`text-sm ${textSoft}`}>
        Work with Claude from <b>Claude Code</b> or the <b>Claude desktop app</b>, using your Claude Pro or Max subscription
        instead of an API key. Claude reads the maps of the project open here and sends proposals, which you review and apply in
        the editor. Only programs on this computer that have the token below can connect.
      </p>

      <label className="flex items-center gap-3 cursor-pointer">
        <input
          type="checkbox"
          className="accent-blue-500 w-4 h-4"
          checked={!!status?.enabled}
          onChange={async (e) => {
            try {
              setStatus(await mcpSetEnabled(e.target.checked));
            } catch (err) {
              setError(String(err));
            }
          }}
        />
        <span className={`text-sm font-medium ${textMain}`}>Allow Claude Code and the Claude app to connect</span>
        {status?.enabled && (
          <span className={`text-xs ${status.running ? "text-emerald-500" : "text-red-500"}`}>
            {status.running ? `listening on 127.0.0.1:${status.port}` : "not running"}
          </span>
        )}
      </label>
      {(status?.error || error) && <p className="text-sm text-red-500">{status?.error || error}</p>}

      {status?.enabled && (
        <>
          <div>
            <div className="flex items-center justify-between mb-1">
              <p className={`text-xs font-semibold ${textMain}`}>Claude Code — run once in a terminal</p>
              <CopyButton id="code" value={codeCmd(token)} />
            </div>
            <div className={codeBox}>{codeCmd(shown)}</div>
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <p className={`text-xs font-semibold ${textMain}`}>
                Claude desktop app — Settings → Developer → Edit Config, merge this in, then restart Claude
              </p>
              <CopyButton id="desktop" value={desktopCfg(token)} />
            </div>
            <div className={codeBox}>{desktopCfg(shown)}</div>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => setShowToken((v) => !v)}>
              {showToken ? "Hide token" : "Show token"}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={async () => {
                setStatus(await mcpRegenerateToken());
              }}
            >
              <RefreshCw className="w-3.5 h-3.5 mr-1.5" /> New token
            </Button>
            <span className={`text-xs ${textSoft}`}>A new token disconnects existing setups until you copy them again.</span>
          </div>
          <p className={`text-xs ${textSoft}`}>
            Then, with a project open and its mappack unlocked, ask Claude for example: “Use EDC Evolution to review my torque
            limiter and propose a conservative Stage 1.” Keep EDC Evolution open while Claude works.
          </p>
        </>
      )}
    </div>
  );
}

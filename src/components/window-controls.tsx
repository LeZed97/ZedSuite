"use client";

// Custom window controls (minimize / maximize / close) for the frameless
// window — the native Windows title bar is disabled (decorations: false in
// tauri.conf.json), so every page header embeds these instead.
// Theme-aware: follows the ambient ThemeProvider (dashboard or editor).
//
// macOS keeps its native traffic lights (title bar shown as an overlay, see
// src-tauri/tauri.macos.conf.json): nothing is drawn here, and the headers
// leave room for the lights at their left with <MacTitlebarSpacer />.

import { useEffect, useState } from "react";
import { Minus, Square, Copy, X } from "lucide-react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useThemeOptional } from "@/contexts/theme-context";
import { isMacOS } from "@/lib/platform";

// strong : icônes en noir (clair) / blanc (sombre) — image personnalisée, sans pastille
export function WindowControls(props: { strong?: boolean } = {}) {
  if (isMacOS()) return null;
  if (typeof window === "undefined" || !(window as any).__TAURI_INTERNALS__) return null;
  return <WindowsControls {...props} />;
}

/** Room for the macOS traffic lights (x 14 to ~68 px) at the left of a
 *  header row; renders nothing on Windows. */
export function MacTitlebarSpacer() {
  if (!isMacOS()) return null;
  return <div data-tauri-drag-region aria-hidden className="w-[74px] flex-shrink-0 self-stretch" />;
}

function WindowsControls({ strong = false }: { strong?: boolean }) {
  const [isMaximized, setIsMaximized] = useState(false);
  const L = (useThemeOptional()?.theme ?? "default") === "light";

  useEffect(() => {
    const win = getCurrentWindow();
    let unlisten: (() => void) | undefined;
    let disposed = false;

    win.isMaximized().then(setIsMaximized).catch(() => {});
    win
      .onResized(async () => {
        try {
          setIsMaximized(await win.isMaximized());
        } catch {
          // window closing
        }
      })
      .then((fn) => {
        if (disposed) fn();
        else unlisten = fn;
      })
      .catch(() => {});

    return () => {
      disposed = true;
      if (unlisten) unlisten();
    };
  }, []);

  const win = () => getCurrentWindow();

  // flex-shrink-0 : les trois boutons gardent leur largeur quelle que soit
  // la place restante — ils ne doivent jamais être rognés ni poussés hors
  // de l'écran quand on réduit la fenêtre.
  const baseBtn = `h-8 w-10 flex-shrink-0 flex items-center justify-center rounded-md transition-colors ${
    L
      ? (strong ? "text-slate-900 hover:text-black hover:bg-black/10" : "text-slate-500 hover:text-black hover:bg-black/10")
      : (strong ? "text-white hover:text-white hover:bg-white/10" : "text-slate-400 hover:text-white hover:bg-white/10")
  }`;

  return (
    <div className="flex items-center gap-0.5 ml-2 flex-shrink-0">
      <button onClick={() => win().minimize()} className={baseBtn} title="Minimize">
        <Minus className="w-4 h-4" />
      </button>
      <button
        onClick={() => win().toggleMaximize()}
        className={baseBtn}
        title={isMaximized ? "Restore" : "Maximize"}
      >
        {isMaximized ? (
          <Copy className="w-3.5 h-3.5 -scale-x-100" />
        ) : (
          <Square className="w-3.5 h-3.5" />
        )}
      </button>
      <button
        onClick={() => win().close()}
        className={`h-8 w-10 flex-shrink-0 flex items-center justify-center rounded-md transition-colors hover:text-white hover:bg-[#e03e2d] ${
          L ? (strong ? "text-slate-900" : "text-slate-500") : (strong ? "text-white" : "text-slate-400")
        }`}
        title="Close"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

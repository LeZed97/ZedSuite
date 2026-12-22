"use client";

import { X, FileJson, RefreshCw, Check, Coins } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/contexts/i18n-context";
import { MODAL_GLASS, MODAL_GLASS_LIGHT } from "@/lib/modal-glass";
import { useThemeOptional } from "@/contexts/theme-context";

interface MappackExportModalProps {
  onClose: () => void;
  onConfirm: () => void;
  cost: number;
  isClosing?: boolean;
  isExporting?: boolean;
  exportComplete?: boolean;
  /** Texte sous le titre ; par défaut celui du mappack de l'app. Une
   *  racine importée (OLS, XDF, JSON) passe le sien. */
  description?: string;
}

export function MappackExportModal({
  onClose,
  onConfirm,
  cost,
  isClosing = false,
  isExporting = false,
  exportComplete = false,
  description,
}: MappackExportModalProps) {
  const { t } = useI18n();
  // Suit le thème de l'écran hôte (dashboard ou éditeur)
  const themeCtx = useThemeOptional();
  const L = (themeCtx?.theme ?? "default") === "light";

  const ink = L ? "text-[#111827]" : "text-[#f1f3f5]";
  const muted = L ? "text-[#4b5563]" : "text-[#98a0ae]";
  const hairline = L ? "border-black/10" : "border-white/[0.09]";
  const iconBox = exportComplete
    ? L
      ? "border-black/10 bg-black/[0.04] text-[#374151]"
      : "border-white/10 bg-white/[0.05] text-[#c9ced6]"
    : L
      ? "border-[#e03e2d]/25 bg-[#e03e2d]/[0.07] text-[#d63626]"
      : "border-[#e03e2d]/30 bg-[#e03e2d]/[0.12] text-[#f06a5a]";

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center backdrop-blur-sm"
      style={{
        backgroundColor: "#000000a2",
        animation: isClosing
          ? "backdropFadeOut 0.2s ease-out forwards"
          : "backdropFadeIn 0.2s ease-out forwards",
      }}
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md mx-4"
        style={{
          animation: isClosing
            ? "modalCollapse 0.2s ease-out forwards"
            : "modalExpand 0.2s ease-out forwards",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="border rounded-lg overflow-hidden" style={L ? MODAL_GLASS_LIGHT : MODAL_GLASS}>
          <div className={`flex items-start gap-3 px-6 py-5 border-b ${hairline}`}>
            <div
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md border ${iconBox}`}
            >
              {exportComplete ? (
                <Check className="h-4 w-4" />
              ) : isExporting ? (
                <RefreshCw className="h-4 w-4 animate-spin" />
              ) : (
                <FileJson className="h-4 w-4" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <h2 className={`text-base font-semibold leading-6 tracking-tight ${ink}`}>
                {isExporting
                  ? t.mappackExport.exporting
                  : exportComplete
                    ? t.mappackExport.complete
                    : t.mappackExport.title}
              </h2>
              {!isExporting && !exportComplete && (
                <p className={`mt-1 text-sm leading-relaxed ${muted}`}>
                  {description ?? t.mappackExport.description}
                </p>
              )}
            </div>
            {!isExporting && !exportComplete && (
              <button
                onClick={onClose}
                className={`-mr-1 -mt-1 p-1.5 rounded-md transition-colors ${muted} ${
                  L ? "hover:bg-black/5 hover:text-[#111827]" : "hover:bg-white/5 hover:text-[#f1f3f5]"
                }`}
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Details - hidden during export/complete */}
          {!isExporting && !exportComplete && cost > 0 && (
            <div className={`flex items-center gap-2 px-6 py-3 border-b text-sm tabular-nums ${hairline} ${muted}`}>
              <Coins className="h-3.5 w-3.5 shrink-0" />
              <span>{t.mappackExport.cost.replace("{cost}", String(cost))}</span>
            </div>
          )}

          {/* Action buttons - hidden during export */}
          {!isExporting && !exportComplete && (
            <div className="px-6 py-4 flex justify-end gap-2">
              <Button onClick={onClose} variant="outline" size="sm" className="h-9 px-4">
                {t.mappackExport.cancel}
              </Button>
              <Button
                onClick={onConfirm}
                size="sm"
                className="h-9 px-5 bg-[#e03e2d] hover:bg-[#c93324] text-white"
              >
                {t.mappackExport.confirm}
              </Button>
            </div>
          )}
        </div>
      </div>

      <style jsx>{`
        @keyframes backdropFadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes backdropFadeOut {
          from { opacity: 1; }
          to { opacity: 0; }
        }
        @keyframes modalExpand {
          from { opacity: 0; transform: translateY(6px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes modalCollapse {
          from { opacity: 1; transform: translateY(0); }
          to { opacity: 0; transform: translateY(6px); }
        }
      `}</style>
    </div>
  );
}

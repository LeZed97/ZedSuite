"use client";

import { X, RefreshCw, Check, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/contexts/i18n-context";
import { MODAL_GLASS, MODAL_GLASS_LIGHT } from "@/lib/modal-glass";
import { useThemeOptional } from "@/contexts/theme-context";

export type ExportChecksumStatus = "checking" | "ok" | "bad" | "unsupported";

interface ChecksumModalProps {
  onClose: () => void;
  onExportWithoutChecksum: () => void;
  /** Checksum déjà bon : export direct, le nom de fichier porte _ChecksumOK */
  onExportChecksumOk: () => void;
  onExportWithChecksum: () => void;
  isClosing?: boolean;
  isCalculating?: boolean;
  calculationComplete?: boolean;
  /** Fichier enregistré : coche verte « Fichier exporté » (même pastille que le mappack) */
  exportComplete?: boolean;
  /** État du checksum des données à exporter, vérifié à l'ouverture :
   *  ok → export direct, bad → proposer la correction avant l'export,
   *  unsupported → checksum non vérifiable, export sans correction seule. */
  status?: ExportChecksumStatus;
}

export function ChecksumModal({
  onClose,
  onExportWithoutChecksum,
  onExportChecksumOk,
  onExportWithChecksum,
  isClosing = false,
  isCalculating = false,
  calculationComplete = false,
  exportComplete = false,
  status = "checking",
}: ChecksumModalProps) {
  const { t } = useI18n();
  // Suit le thème de l'écran hôte (dashboard ou éditeur)
  const themeCtx = useThemeOptional();
  const L = (themeCtx?.theme ?? "default") === "light";

  const busy = isCalculating || status === "checking";
  const done = calculationComplete || exportComplete || (!busy && status === "ok");
  const warn = !busy && !done && (status === "bad" || status === "unsupported");

  const ink = L ? "text-[#111827]" : "text-[#f1f3f5]";
  const muted = L ? "text-[#4b5563]" : "text-[#98a0ae]";
  const hairline = L ? "border-black/10" : "border-white/[0.09]";
  const iconBox = warn
    ? L
      ? "border-[#e03e2d]/25 bg-[#e03e2d]/[0.07] text-[#b82c1e]"
      : "border-[#e03e2d]/30 bg-[#e03e2d]/[0.12] text-[#f06a5a]"
    : L
      ? "border-black/10 bg-black/[0.04] text-[#374151]"
      : "border-white/10 bg-white/[0.05] text-[#c9ced6]";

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
              {done ? (
                <Check className="h-4 w-4" />
              ) : warn ? (
                <AlertTriangle className="h-4 w-4" />
              ) : (
                <RefreshCw className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <h2 className={`text-base font-semibold leading-6 tracking-tight ${ink}`}>
                {exportComplete
                  ? t.checksum.exportComplete
                  : isCalculating
                    ? t.checksum.calculating
                    : calculationComplete
                      ? t.checksum.complete
                      : status === "checking"
                        ? t.checksum.verifying
                        : status === "ok"
                          ? t.checksum.exportStatusOk
                          : status === "unsupported"
                            ? t.checksum.statusUnsupported
                            : t.checksum.exportStatusBad}
              </h2>
              {!isCalculating && !calculationComplete && !exportComplete && status === "unsupported" && (
                <p className={`mt-1 text-sm leading-relaxed ${muted}`}>
                  {t.checksum.exportStatusUnsupportedHint}
                </p>
              )}
            </div>
            {!isCalculating && !calculationComplete && !exportComplete && status !== "checking" && (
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

          {/* Action buttons — selon l'état du checksum */}
          {!isCalculating && !calculationComplete && !exportComplete && status === "ok" && (
            <div className="px-6 py-4 flex justify-end">
              <Button
                onClick={onExportChecksumOk}
                size="sm"
                className="h-9 px-5 bg-[#e03e2d] hover:bg-[#c93324] text-white"
              >
                {t.checksum.exportNow}
              </Button>
            </div>
          )}
          {/* Non vérifiable : pas de bouton « checksum OK » ni de correction,
              l'export garde un nom sans _ChecksumOK */}
          {!isCalculating && !calculationComplete && !exportComplete && status === "unsupported" && (
            <div className="px-6 py-4 flex justify-end">
              <Button onClick={onExportWithoutChecksum} variant="outline" size="sm" className="h-9 px-4">
                {t.checksum.exportWithoutCorrection}
              </Button>
            </div>
          )}
          {!isCalculating && !calculationComplete && !exportComplete && status === "bad" && (
            <div className="px-6 py-4 flex gap-2 justify-end">
              <Button onClick={onExportWithoutChecksum} variant="outline" size="sm" className="h-9 px-4">
                {t.checksum.exportWithoutCorrection}
              </Button>
              <Button
                onClick={onExportWithChecksum}
                size="sm"
                className="h-9 px-5 bg-[#e03e2d] hover:bg-[#c93324] text-white"
              >
                {t.checksum.correctBeforeExport}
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

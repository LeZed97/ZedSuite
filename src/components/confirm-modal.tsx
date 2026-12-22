"use client";

import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MODAL_GLASS, MODAL_GLASS_LIGHT } from "@/lib/modal-glass";
import { useThemeOptional } from "@/contexts/theme-context";

interface ConfirmModalProps {
  title: string;
  description: string;
  /** Primary (confirm) button label. */
  confirmLabel: string;
  /** Secondary (cancel) button label. */
  cancelLabel: string;
  /** Optional middle button (e.g. "Discard") between Cancel and Confirm. */
  middleLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  onMiddle?: () => void;
  /** Disables the confirm button and swaps its label for `loadingLabel`. */
  isLoading?: boolean;
  loadingLabel?: string;
  isClosing?: boolean;
}

/**
 * Confirmation dialog matching the editor Settings window theme:
 * backdrop #000000a2 + blur, container `border rounded-lg` on the shared
 * MODAL_GLASS surface,
 * white title, slate description, outline secondary buttons + a red→orange
 * gradient primary button. Same expand/collapse animations as the other
 * editor modals.
 */
export function ConfirmModal({
  title,
  description,
  confirmLabel,
  cancelLabel,
  middleLabel,
  onConfirm,
  onCancel,
  onMiddle,
  isLoading = false,
  loadingLabel,
  isClosing = false,
}: ConfirmModalProps) {
  // Suit le thème de l'écran hôte (dashboard ou éditeur)
  const themeCtx = useThemeOptional();
  const L = (themeCtx?.theme ?? "default") === "light";

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center backdrop-blur-sm"
      style={{
        backgroundColor: "#000000a2",
        animation: isClosing
          ? "backdropFadeOut 0.2s ease-out forwards"
          : "backdropFadeIn 0.2s ease-out forwards",
      }}
      onClick={onCancel}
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
        <div className="border rounded-lg p-6" style={L ? MODAL_GLASS_LIGHT : MODAL_GLASS}>
          <div className="flex items-start gap-3 mb-4">
            <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md border ${L ? "border-[#e03e2d]/25 bg-[#e03e2d]/[0.07]" : "border-[#e03e2d]/30 bg-[#e03e2d]/[0.12]"}`}>
              <AlertTriangle className={`h-4 w-4 ${L ? "text-[#b82c1e]" : "text-[#f06a5a]"}`} />
            </div>
            <h3 className={`text-base font-semibold leading-6 tracking-tight ${L ? "text-[#111827]" : "text-[#f1f3f5]"}`}>{title}</h3>
          </div>
          <p className={`mb-5 text-sm leading-relaxed ${L ? "text-[#4b5563]" : "text-[#98a0ae]"}`}>{description}</p>
          <div className="flex gap-2 justify-end">
            <Button variant="outline" size="sm" className="h-9 px-4" onClick={onCancel}>
              {cancelLabel}
            </Button>
            {middleLabel && onMiddle && (
              <Button variant="outline" size="sm" className="h-9 px-4" onClick={onMiddle}>
                {middleLabel}
              </Button>
            )}
            <Button
              size="sm"
              className="h-9 px-5 text-white bg-[#e03e2d] hover:bg-[#c93324]"
              onClick={onConfirm}
              disabled={isLoading}
            >
              {isLoading ? loadingLabel || confirmLabel : confirmLabel}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

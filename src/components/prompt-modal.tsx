"use client";

import { useState, useRef, useEffect } from "react";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MODAL_GLASS, MODAL_GLASS_LIGHT } from "@/lib/modal-glass";
import { useThemeOptional } from "@/contexts/theme-context";

interface PromptModalProps {
  title: string;
  /** Optional helper text under the title. */
  description?: string;
  /** Initial input value. */
  initialValue?: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: (value: string) => void;
  onCancel: () => void;
  /** HTML input type (e.g. "text"). Defaults to "text". */
  inputType?: string;
  placeholder?: string;
  isClosing?: boolean;
}

/**
 * Single-input dialog matching the editor Settings window theme:
 * backdrop #000000a2 + blur, container `border rounded-lg` on the shared
 * MODAL_GLASS surface,
 * white title, slate description, outline cancel + red→orange gradient
 * confirm. Auto-focuses/selects the input; Enter confirms, Escape cancels.
 */
export function PromptModal({
  title,
  description,
  initialValue = "",
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  inputType = "text",
  placeholder,
  isClosing = false,
}: PromptModalProps) {
  const [value, setValue] = useState(initialValue);
  // Suit le thème de l'écran hôte (dashboard ou éditeur)
  const themeCtx = useThemeOptional();
  const L = (themeCtx?.theme ?? "default") === "light";

  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // Focus and select the field on open
    const id = requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });
    return () => cancelAnimationFrame(id);
  }, []);

  const confirm = () => onConfirm(value);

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
          <div className="flex items-center gap-3 mb-4">
            <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md border ${L ? "border-black/10 bg-black/[0.04]" : "border-white/10 bg-white/[0.05]"}`}>
              <Pencil className={`h-4 w-4 ${L ? "text-[#4b5563]" : "text-[#98a0ae]"}`} />
            </div>
            <h3 className={`text-base font-semibold tracking-tight ${L ? "text-[#111827]" : "text-[#f1f3f5]"}`}>{title}</h3>
          </div>
          {description && <p className={`mb-4 text-sm leading-relaxed ${L ? "text-[#4b5563]" : "text-[#98a0ae]"}`}>{description}</p>}
          <input
            ref={inputRef}
            type={inputType}
            value={value}
            placeholder={placeholder}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                confirm();
              } else if (e.key === "Escape") {
                e.preventDefault();
                onCancel();
              }
            }}
            className={`w-full px-3 py-2 mb-6 rounded-md text-sm transition-colors focus:outline-none focus:border-[#e03e2d] focus:ring-2 focus:ring-[#e03e2d]/25 ${L ? "text-slate-900 bg-black/[0.04] border border-black/[0.14]" : "text-white bg-white/[0.04] border border-white/[0.12]"}`}
          />
          <div className="flex gap-2 justify-end">
            <Button variant="outline" size="sm" className="h-9 px-4" onClick={onCancel}>
              {cancelLabel}
            </Button>
            <Button
              size="sm"
              className="h-9 px-5 text-white bg-[#e03e2d] hover:bg-[#c93324]"
              onClick={confirm}
            >
              {confirmLabel}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

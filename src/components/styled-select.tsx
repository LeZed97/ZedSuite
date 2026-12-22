"use client";

import { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Check } from "lucide-react";
import { useThemeOptional } from "@/contexts/theme-context";

export interface StyledSelectOption {
  value: string;
  label: string;
}

interface StyledSelectProps {
  value: string;
  options: StyledSelectOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  id?: string;
  className?: string;
  /** Minimum panel width in px (defaults to trigger width). */
  minWidth?: number;
  /**
   * "auto" (default): follow the app theme. "dark": always dark styling —
   * for selects living inside always-dark surfaces (e.g. the Settings modal,
   * which keeps its dark glass look even when the app theme is light).
   */
  appearance?: "auto" | "dark";
}

/**
 * Dropdown styled like the rest of the instrument chrome: a flat graphite
 * trigger showing the current label + a rotating ChevronDown, and a
 * fixed-positioned panel with hoverable items and a Check on the active one.
 * Closes on outside click, Escape, scroll, and resize.
 */
export function StyledSelect({
  value,
  options,
  onChange,
  disabled = false,
  id,
  className = "",
  minWidth,
  appearance = "auto",
}: StyledSelectProps) {
  // Safe outside a ThemeProvider (e.g. the dark-only dashboard) — falls back
  // to the default dark theme.
  const theme = useThemeOptional()?.theme ?? "default";
  // Light styling only when the app theme is light AND the select is not
  // forced dark (always-dark host surfaces like the Settings modal).
  const isLight = appearance !== "dark" && theme === "light";
  const [menuPos, setMenuPos] = useState<{
    x: number;
    y: number;
    w: number;
    /** Panel max height, clamped to the available viewport space. */
    maxH: number;
    /** Set when the panel opens upward: distance from the viewport bottom. */
    bottomPx?: number;
  } | null>(null);
  const isOpen = menuPos !== null;
  const menuRef = useRef<HTMLDivElement>(null);
  // The panel is portaled to document.body (so position:fixed coordinates stay
  // viewport-relative even when an ancestor has a transform/backdrop-filter,
  // e.g. the settings modal's expand animation) — it needs its own ref for the
  // outside-click check.
  const panelRef = useRef<HTMLDivElement>(null);

  const selected = options.find((o) => o.value === value);

  const toggleMenu = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (menuPos) {
      setMenuPos(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    // Long option lists (e.g. years) get an internal scroll, clamped to the
    // viewport; open upward when there is clearly more room above.
    const below = window.innerHeight - rect.bottom - 12;
    const above = rect.top - 12;
    if (below >= 160 || below >= above) {
      setMenuPos({ x: rect.left, y: rect.bottom + 4, w: rect.width, maxH: Math.min(320, below) });
    } else {
      setMenuPos({
        x: rect.left,
        y: rect.bottom + 4,
        w: rect.width,
        maxH: Math.min(320, above),
        bottomPx: window.innerHeight - rect.top + 4,
      });
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        menuRef.current && !menuRef.current.contains(target) &&
        panelRef.current && !panelRef.current.contains(target)
      ) {
        setMenuPos(null);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuPos(null);
    };
    const handleScrollOrResize = (e?: Event) => {
      // Ignore scrolls happening inside the panel itself (long option lists)
      if (e && panelRef.current && e.target instanceof Node && panelRef.current.contains(e.target)) return;
      setMenuPos(null);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    window.addEventListener("resize", handleScrollOrResize);
    window.addEventListener("scroll", handleScrollOrResize, true);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
      window.removeEventListener("resize", handleScrollOrResize);
      window.removeEventListener("scroll", handleScrollOrResize, true);
    };
  }, [isOpen]);

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        id={id}
        onClick={toggleMenu}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        className={`h-8 pl-3 pr-2.5 rounded-md text-sm flex items-center justify-between gap-2 transition-colors ${
          disabled ? "opacity-45 cursor-not-allowed" : "cursor-pointer"
        } ${
          isLight
            ? "bg-white border border-black/[0.14] text-[#111827] hover:bg-black/[0.03]"
            : "bg-white/[0.03] border border-white/[0.10] text-[#e5e7eb] hover:bg-white/[0.06]"
        } ${className}`}
      >
        <span className="truncate">{selected ? selected.label : ""}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 flex-shrink-0 transition-transform duration-150 ${
            isLight ? "text-[#6b7280]" : "text-[#98a0ae]"
          } ${isOpen ? "rotate-180" : ""}`}
        />
      </button>

      {menuPos && createPortal(
        <div
          ref={panelRef}
          role="listbox"
          className="rounded-md p-1 flex flex-col gap-px text-[13px] overflow-y-auto upload-scroll"
          style={{
            position: "fixed",
            left: menuPos.x,
            top: menuPos.bottomPx == null ? menuPos.y : undefined,
            bottom: menuPos.bottomPx,
            maxHeight: menuPos.maxH,
            minWidth: Math.max(menuPos.w, minWidth ?? 0),
            zIndex: 10000,
            background: isLight ? "rgba(255, 255, 255, 0.98)" : "rgba(20, 22, 27, 0.98)",
            border: isLight
              ? "1px solid rgba(15, 23, 42, 0.12)"
              : "1px solid rgba(255, 255, 255, 0.10)",
            boxShadow: isLight
              ? "0 10px 28px rgba(15, 23, 42, 0.14)"
              : "0 10px 28px rgba(0, 0, 0, 0.45)",
            color: isLight ? "#111827" : "#f1f3f5",
          }}
        >
          {options.map((opt) => (
            <button
              key={opt.value}
              type="button"
              role="option"
              aria-selected={value === opt.value}
              className={`px-2.5 py-1.5 text-left rounded-[4px] transition-colors flex items-center justify-between gap-3 ${
                isLight ? "hover:bg-black/[0.05]" : "hover:bg-white/[0.06]"
              } ${value === opt.value ? (isLight ? "bg-black/[0.04]" : "bg-white/[0.05]") : ""}`}
              onClick={() => {
                onChange(opt.value);
                setMenuPos(null);
              }}
            >
              {opt.label}
              {value === opt.value && (
                <Check className={`w-3.5 h-3.5 flex-shrink-0 ${isLight ? "text-[#d63626]" : "text-[#f06a5a]"}`} />
              )}
            </button>
          ))}
        </div>,
        document.body
      )}
    </div>
  );
}

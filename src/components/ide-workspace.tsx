"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import type { LucideIcon } from "lucide-react";
import { useIdeStrings } from "@/i18n/ide-strings";
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronRight,
  Command,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  FileText,
  Gauge,
  GitCompare,
  ListFilter,
  MoreVertical,
  PanelLeft,
  Pin,
  PinOff,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  Search,
  Settings,
  Star,
  Trash2,
  Undo2,
  Upload,
  Wrench,
  X,
} from "lucide-react";

const Plot = dynamic(() => import("react-plotly.js"), {
  ssr: false,
  loading: () => null,
});

export type IdeTheme = "default" | "light" | "oled";

export interface IdePalette {
  app: string;
  panel: string;
  surface: string;
  raised: string;
  border: string;
  borderStrong: string;
  text: string;
  muted: string;
  faint: string;
  accent: string;
  accentHover: string;
  accentSoft: string;
  accentText: string;
  danger: string;
  dangerSoft: string;
  ok: string;
  warn: string;
  hover: string;
  active: string;
  mono: string;
}

export function idePalette(theme: IdeTheme): IdePalette {
  if (theme === "light") {
    return {
      app: "#eceff3",
      panel: "#f6f7f9",
      surface: "#ffffff",
      raised: "#ffffff",
      border: "#d7dce4",
      borderStrong: "#bcc4d0",
      text: "#18202b",
      muted: "#5c6776",
      faint: "#8a94a3",
      accent: "#2563eb",
      accentHover: "#1d4ed8",
      accentSoft: "rgba(37, 99, 235, 0.10)",
      accentText: "#ffffff",
      danger: "#c0392b",
      dangerSoft: "rgba(192, 57, 43, 0.10)",
      ok: "#1f8a5b",
      warn: "#a86a12",
      hover: "rgba(15, 23, 42, 0.055)",
      active: "rgba(37, 99, 235, 0.11)",
      mono: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
    };
  }
  const oled = theme === "oled";
  return {
    app: oled ? "#050506" : "#0b0d11",
    panel: oled ? "#0a0a0c" : "#11141a",
    surface: oled ? "#101013" : "#161a21",
    raised: oled ? "#17171b" : "#1c212a",
    border: oled ? "#232327" : "#262c36",
    borderStrong: oled ? "#33333a" : "#39414f",
    text: oled ? "#f2f3f5" : "#e6e9ef",
    muted: oled ? "#a0a3ad" : "#9aa3b2",
    faint: oled ? "#747781" : "#6b7484",
    accent: "#4c8dff",
    accentHover: "#3b7aeb",
    accentSoft: "rgba(76, 141, 255, 0.15)",
    accentText: "#ffffff",
    danger: "#ef5b5b",
    dangerSoft: "rgba(239, 91, 91, 0.14)",
    ok: "#46c08a",
    warn: "#d9a441",
    hover: "rgba(255, 255, 255, 0.055)",
    active: "rgba(76, 141, 255, 0.16)",
    mono: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
  };
}

export interface IdeVersion {
  id: string;
  name: string;
}

/* ------------------------------------------------------------------ */
/* Title bar                                                           */
/* ------------------------------------------------------------------ */

export function IdeTitleBar({
  projectName,
  ecuType,
  versions,
  currentVersionId,
  onVersionChange,
  onCreateVersion,
  checksumStatus,
  checksumLabel,
  onChecksumClick,
  onRecalcChecksum,
  theme,
  menuOpen,
  onMenuToggle,
  onRenameProject,
  onDeleteProject,
  onCloseProject,
  rightSlot,
}: {
  projectName: string;
  ecuType?: string;
  versions: IdeVersion[];
  currentVersionId: string | null;
  onVersionChange: (id: string) => void;
  onCreateVersion?: () => void;
  checksumStatus: "checking" | "ok" | "bad" | "unsupported";
  checksumLabel: string;
  onChecksumClick: () => void;
  onRecalcChecksum: () => void;
  theme: IdeTheme;
  menuOpen: boolean;
  onMenuToggle: () => void;
  onRenameProject: () => void;
  onDeleteProject: () => void;
  onCloseProject: () => void;
  rightSlot?: React.ReactNode;
}) {
  const p = idePalette(theme);
  const s = useIdeStrings();
  const versionsRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [currentVersionId]);

  const statusColor =
    checksumStatus === "ok" ? p.ok : checksumStatus === "bad" ? p.danger : p.muted;

  return (
    <div
      className="relative flex h-10 flex-shrink-0 items-center gap-3 border-b px-3 select-none"
      style={{ background: p.panel, borderColor: p.border, color: p.text }}
      data-tauri-drag-region
    >
      <div className="flex min-w-0 items-center gap-2">
        <span className="truncate text-[13px] font-semibold tracking-tight" style={{ maxWidth: 260 }} title={projectName}>
          {projectName}
        </span>
        {ecuType ? (
          <span
            className="flex-shrink-0 rounded-[3px] border px-1.5 py-[1px] font-mono text-[10px] uppercase tracking-wide"
            style={{ borderColor: p.border, color: p.muted, background: p.surface }}
          >
            {ecuType}
          </span>
        ) : null}
        <div className="relative">
          <button
            type="button"
            onClick={onMenuToggle}
            onMouseDown={(e) => e.stopPropagation()}
            className="flex h-6 w-6 items-center justify-center rounded-[3px] transition-colors"
            style={{ color: p.muted }}
            onMouseEnter={(e) => (e.currentTarget.style.background = p.hover)}
            onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
            aria-label={s.projectMenu}
            title={s.projectMenu}
          >
            <MoreVertical size={16} />
          </button>
          {menuOpen && (
            <div
              className="absolute left-0 top-7 z-[300] min-w-[190px] rounded-[3px] border p-1 text-xs"
              style={{ background: p.raised, borderColor: p.borderStrong, color: p.text, boxShadow: "0 8px 24px rgba(0,0,0,0.35)" }}
              onMouseDown={(e) => e.stopPropagation()}
            >
              <ProjectMenuItem icon={Settings} label={s.editInfo} onClick={onRenameProject} palette={p} />
              <ProjectMenuItem icon={Trash2} label={s.deleteProject} onClick={onDeleteProject} palette={p} danger />
              <div className="my-1 h-px" style={{ background: p.border }} />
              <ProjectMenuItem icon={ExternalLink} label={s.closeProject} onClick={onCloseProject} palette={p} />
            </div>
          )}
        </div>
      </div>

      <div className="flex min-w-0 flex-1 items-center justify-center gap-2" data-tauri-drag-region>
        <div
          ref={versionsRef}
          className="flex max-w-[520px] items-center overflow-x-auto rounded-[3px] border p-[2px]"
          style={{ borderColor: p.border, background: p.app }}
        >
          {versions.map((version) => {
            const active = version.id === currentVersionId;
            return (
              <button
                key={version.id}
                ref={active ? activeRef : undefined}
                type="button"
                onClick={() => onVersionChange(version.id)}
                className="h-5 flex-shrink-0 rounded-[2px] px-2 text-[11px] font-medium transition-colors"
                style={{
                  background: active ? p.accent : "transparent",
                  color: active ? p.accentText : p.muted,
                }}
                title={version.name}
              >
                {version.name}
              </button>
            );
          })}
          {onCreateVersion && (
            <button
              type="button"
              onClick={onCreateVersion}
              className="ml-[2px] flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-[2px] transition-colors"
              style={{ color: p.muted }}
              onMouseEnter={(e) => (e.currentTarget.style.background = p.hover)}
              onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
              title={s.newVersion}
            >
              <Plus size={12} />
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={onChecksumClick}
          className="flex h-6 items-center gap-1.5 rounded-[3px] px-1.5 text-[11px] transition-colors"
          style={{ color: p.muted }}
          onMouseEnter={(e) => (e.currentTarget.style.background = p.hover)}
          onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
          title={s.checksumDetails}
        >
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: statusColor }} />
          <span style={{ color: statusColor }}>{checksumLabel}</span>
        </button>
        <button
          type="button"
          onClick={onRecalcChecksum}
          className="h-6 rounded-[3px] border px-1.5 text-[11px] font-medium transition-colors"
          style={{ borderColor: p.border, color: p.muted }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = p.hover;
            e.currentTarget.style.color = p.text;
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = "transparent";
            e.currentTarget.style.color = p.muted;
          }}
          title={s.recalcChecksum}
        >
          {s.recalc}
        </button>
        {rightSlot}
      </div>
    </div>
  );
}

function ProjectMenuItem({
  icon: Icon,
  label,
  onClick,
  palette,
  danger,
}: {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  palette: IdePalette;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-2 rounded-[2px] px-2 py-1.5 text-left transition-colors"
      style={{ color: danger ? palette.danger : palette.text }}
      onMouseEnter={(e) => (e.currentTarget.style.background = danger ? palette.dangerSoft : palette.hover)}
      onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
    >
      <Icon size={14} />
      {label}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Action bar                                                          */
/* ------------------------------------------------------------------ */

export function IdeActionBar({
  theme,
  onSave,
  onImport,
  onExport,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  onCommandPalette,
  onToggleSidebar,
  sidebarCollapsed,
  onOpenPower,
  onOpenDtc,
  onOpenSolutions,
  onOpenTools,
  onOpenSettings,
  busy,
  hasUnsavedChanges,
  extraActions,
}: {
  theme: IdeTheme;
  onSave: () => void;
  onImport: () => void;
  onExport: () => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onCommandPalette: () => void;
  onToggleSidebar: () => void;
  sidebarCollapsed: boolean;
  onOpenPower?: () => void;
  onOpenDtc?: () => void;
  onOpenSolutions?: () => void;
  onOpenTools?: () => void;
  onOpenSettings: () => void;
  busy?: "save" | "import" | "export" | "rename" | "delete" | null;
  hasUnsavedChanges: boolean;
  extraActions?: React.ReactNode;
}) {
  const p = idePalette(theme);
  const s = useIdeStrings();
  return (
    <div
      className="flex h-9 flex-shrink-0 items-center gap-1 border-b px-2"
      style={{ background: p.panel, borderColor: p.border, color: p.text }}
    >
      <IconButton label={s.sidebarToggle} palette={p} onClick={onToggleSidebar} active={!sidebarCollapsed}>
        <PanelLeft size={16} />
      </IconButton>
      <div className="mx-1 h-4 w-px" style={{ background: p.border }} />
      <ActionButton label={s.save} shortcut="Ctrl+S" palette={p} onClick={onSave} primary disabled={!!busy} busy={busy === "save"}>
        <Save size={15} />
      </ActionButton>
      <ActionButton label={s.import} palette={p} onClick={onImport} disabled={!!busy} busy={busy === "import"}>
        <Upload size={15} />
      </ActionButton>
      <ActionButton label={s.export} palette={p} onClick={onExport} disabled={!!busy} busy={busy === "export"}>
        <Download size={15} />
      </ActionButton>
      <div className="mx-1 h-4 w-px" style={{ background: p.border }} />
      <IconButton label={s.undo} palette={p} onClick={onUndo} disabled={!canUndo}>
        <Undo2 size={16} />
      </IconButton>
      <IconButton label={s.redo} palette={p} onClick={onRedo} disabled={!canRedo}>
        <Redo2 size={16} />
      </IconButton>

      <div className="flex-1" />

      {hasUnsavedChanges && (
        <span className="mr-1 hidden items-center gap-1 text-[11px] sm:flex" style={{ color: p.warn }}>
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: p.warn }} />
          {s.unsaved}
        </span>
      )}
      {onOpenPower && (
        <ActionButton label={s.power} palette={p} onClick={onOpenPower}>
          <Gauge size={15} />
        </ActionButton>
      )}
      {onOpenDtc && (
        <ActionButton label={s.dtc} palette={p} onClick={onOpenDtc}>
          <AlertCircle size={15} />
        </ActionButton>
      )}
      {onOpenSolutions && (
        <ActionButton label={s.solutions} palette={p} onClick={onOpenSolutions}>
          <Wrench size={15} />
        </ActionButton>
      )}
      {onOpenTools && (
        <ActionButton label={s.tools} palette={p} onClick={onOpenTools}>
          <Wrench size={15} />
        </ActionButton>
      )}
      {extraActions}
      <IconButton label={s.settings} palette={p} onClick={onOpenSettings}>
        <Settings size={16} />
      </IconButton>
      <button
        type="button"
        onClick={onCommandPalette}
        className="ml-1 flex h-6 items-center gap-1.5 rounded-[3px] border px-2 text-[11px] transition-colors"
        style={{ borderColor: p.border, color: p.muted, background: p.surface }}
        onMouseEnter={(e) => (e.currentTarget.style.borderColor = p.borderStrong)}
        onMouseLeave={(e) => (e.currentTarget.style.borderColor = p.border)}
        title={s.commandPalette}
      >
        <Command size={13} />
        <span className="hidden md:inline">Ctrl+K</span>
      </button>
    </div>
  );
}

function ActionButton({
  children,
  label,
  shortcut,
  onClick,
  palette,
  primary,
  disabled,
  busy,
}: {
  children: React.ReactNode;
  label: string;
  shortcut?: string;
  onClick: () => void;
  palette: IdePalette;
  primary?: boolean;
  disabled?: boolean;
  busy?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex h-6 items-center gap-1.5 rounded-[3px] px-1.5 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40"
      style={{
        background: primary ? palette.accent : "transparent",
        color: primary ? palette.accentText : palette.muted,
      }}
      onMouseEnter={(e) => {
        if (!primary) {
          e.currentTarget.style.background = palette.hover;
          e.currentTarget.style.color = palette.text;
        } else {
          e.currentTarget.style.background = palette.accentHover;
        }
      }}
      onMouseLeave={(e) => {
        if (!primary) {
          e.currentTarget.style.background = "transparent";
          e.currentTarget.style.color = palette.muted;
        } else {
          e.currentTarget.style.background = palette.accent;
        }
      }}
      title={shortcut ? `${label} (${shortcut})` : label}
    >
      <span className={busy ? "animate-spin" : undefined}>{children}</span>
      <span className="hidden lg:inline">{label}</span>
    </button>
  );
}

function IconButton({
  children,
  label,
  onClick,
  palette,
  disabled,
  active,
}: {
  children: React.ReactNode;
  label: string;
  onClick: () => void;
  palette: IdePalette;
  disabled?: boolean;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex h-6 w-6 items-center justify-center rounded-[3px] transition-colors disabled:cursor-not-allowed disabled:opacity-35"
      style={{ color: active ? palette.text : palette.muted, background: active ? palette.active : "transparent" }}
      onMouseEnter={(e) => {
        if (!active) e.currentTarget.style.background = palette.hover;
      }}
      onMouseLeave={(e) => {
        if (!active) e.currentTarget.style.background = "transparent";
      }}
      title={label}
      aria-label={label}
    >
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Tabs                                                                */
/* ------------------------------------------------------------------ */

export interface IdeTab {
  id: string;
  kind: "map" | "hexdump" | "diff" | "dtc" | "power" | "tools";
  title: string;
  subtitle?: string;
  dirty?: boolean;
  preview?: boolean;
  closeable?: boolean;
}

export function IdeTabBar({
  theme,
  tabs,
  activeId,
  onActivate,
  onClose,
  onContextMenu,
  onPin,
  onOpenPalette,
  previewOpen,
  onTogglePreview,
  splitId,
  onToggleSplit,
}: {
  theme: IdeTheme;
  tabs: IdeTab[];
  activeId: string | null;
  onActivate: (id: string) => void;
  onClose: (id: string) => void;
  onContextMenu: (tab: IdeTab, x: number, y: number) => void;
  onPin: (id: string) => void;
  onOpenPalette: () => void;
  previewOpen: boolean;
  onTogglePreview: () => void;
  splitId: string | null;
  onToggleSplit: (id: string) => void;
}) {
  const p = idePalette(theme);
  const s = useIdeStrings();
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [overflowOpen, setOverflowOpen] = useState(false);
  const activeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [activeId]);

  return (
    <div className="relative flex h-9 flex-shrink-0 items-stretch border-b" style={{ background: p.panel, borderColor: p.border }}>
      <div ref={scrollerRef} className="flex min-w-0 flex-1 items-stretch overflow-x-auto" style={{ scrollbarWidth: "none" }}>
        {tabs.length === 0 && (
          <div className="flex items-center px-3 text-[11px]" style={{ color: p.faint }}>
            {s.noTabsHint}
          </div>
        )}
        {tabs.map((tab) => {
          const active = tab.id === activeId;
          const split = tab.id === splitId;
          return (
            <div
              key={tab.id}
              ref={active ? activeRef : undefined}
              className="group relative flex h-full min-w-[96px] max-w-[240px] items-center gap-1.5 border-r px-2.5 text-[11px] transition-colors"
              style={{
                borderColor: p.border,
                background: active ? p.surface : "transparent",
                color: active ? p.text : p.muted,
                boxShadow: active ? `inset 0 2px 0 ${p.accent}` : undefined,
              }}
              onMouseEnter={(e) => {
                if (!active) e.currentTarget.style.background = p.hover;
              }}
              onMouseLeave={(e) => {
                if (!active) e.currentTarget.style.background = "transparent";
              }}
              onDoubleClick={() => onPin(tab.id)}
              onContextMenu={(e) => {
                e.preventDefault();
                onContextMenu(tab, e.clientX, e.clientY);
              }}
            >
              <button
                type="button"
                onClick={() => onActivate(tab.id)}
                onAuxClick={(e) => {
                  if (e.button === 1) {
                    e.preventDefault();
                    onClose(tab.id);
                  }
                }}
                className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                title={`${tab.title}${tab.subtitle ? ` · ${tab.subtitle}` : ""}`}
              >
                {tab.kind === "map" ? <FileText size={13} /> : tab.kind === "hexdump" ? <Cpu size={13} /> : tab.kind === "diff" ? <GitCompare size={13} /> : tab.kind === "power" ? <Gauge size={13} /> : tab.kind === "dtc" ? <AlertCircle size={13} /> : <Wrench size={13} />}
                <span className="truncate" style={{ fontStyle: tab.preview ? "italic" : undefined }}>
                  {tab.title}
                </span>
              </button>
              {split && <span className="h-1.5 w-1.5 flex-shrink-0 rounded-full" style={{ background: p.accent }} title={s.inSplitPane} />}
              {tab.dirty && !active && <span className="h-1.5 w-1.5 flex-shrink-0 rounded-full" style={{ background: p.warn }} title={s.unsavedChanges} />}
              <span className="relative flex h-4 w-4 flex-shrink-0 items-center justify-center">
                {tab.dirty && (
                  <span
                    className="absolute h-1.5 w-1.5 rounded-full group-hover:hidden"
                    style={{ background: p.warn }}
                    title={s.unsavedChanges}
                  />
                )}
                {tab.closeable !== false && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onClose(tab.id);
                    }}
                    className={`h-4 w-4 items-center justify-center rounded-[2px] transition-colors ${tab.dirty ? "hidden group-hover:flex" : "flex opacity-0 group-hover:opacity-100"}`}
                    style={{ color: p.muted }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.background = p.hover;
                      e.currentTarget.style.color = p.text;
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.background = "transparent";
                      e.currentTarget.style.color = p.muted;
                    }}
                    aria-label={`${s.closeTab} ${tab.title}`}
                  >
                    <X size={12} />
                  </button>
                )}
              </span>
            </div>
          );
        })}
      </div>

      <div className="flex flex-shrink-0 items-center gap-0.5 border-l px-1" style={{ borderColor: p.border }}>
        <IconButton label={s.allTabs} palette={p} onClick={() => setOverflowOpen((v) => !v)}>
          <ChevronDown size={14} />
        </IconButton>
        <IconButton label={s.splitActiveTab} palette={p} onClick={() => activeId && onToggleSplit(activeId)} disabled={!activeId} active={!!splitId}>
          <GitCompare size={14} />
        </IconButton>
        <IconButton label={s.preview3D} palette={p} onClick={onTogglePreview} active={previewOpen}>
          <PanelLeft size={14} />
        </IconButton>
        <IconButton label={s.commandPalette} palette={p} onClick={onOpenPalette}>
          <Command size={14} />
        </IconButton>
      </div>

      {overflowOpen && (
        <div
          className="absolute right-2 top-9 z-[280] max-h-[320px] min-w-[220px] overflow-y-auto rounded-[3px] border p-1 text-xs"
          style={{ background: p.raised, borderColor: p.borderStrong, color: p.text, boxShadow: "0 8px 24px rgba(0,0,0,0.35)" }}
        >
          {tabs.length === 0 && <div className="px-2 py-1.5" style={{ color: p.faint }}>{s.noTabs}</div>}
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                onActivate(tab.id);
                setOverflowOpen(false);
              }}
              className="flex w-full items-center gap-2 rounded-[2px] px-2 py-1.5 text-left"
              style={{ color: tab.id === activeId ? p.text : p.muted, background: tab.id === activeId ? p.active : "transparent" }}
              onMouseEnter={(e) => {
                if (tab.id !== activeId) e.currentTarget.style.background = p.hover;
              }}
              onMouseLeave={(e) => {
                if (tab.id !== activeId) e.currentTarget.style.background = "transparent";
              }}
            >
              <span className="truncate">{tab.title}</span>
              {tab.dirty && <span className="ml-auto h-1.5 w-1.5 rounded-full" style={{ background: p.warn }} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Map toolbar                                                         */
/* ------------------------------------------------------------------ */

export type MapValueSource = "ori" | "mod" | "delta";
export type MapValueFormat = "physical" | "hex" | "dec";
export type MapOperation = "add" | "fill" | "percent" | "smooth" | "interpolate";

export function MapToolbar({
  theme,
  viewMode,
  onViewModeChange,
  canShow2D,
  canShow3D,
  valueSource,
  onValueSourceChange,
  valueFormat,
  onValueFormatChange,
  heatmap,
  onHeatmapToggle,
  operation,
  onOperationChange,
  operationValue,
  onOperationValueChange,
  onApplyOperation,
  selectionCount,
  selectionStats,
  factor,
  offset,
  onFactorOffsetChange,
  onOpenProperties,
  onViewInHexdump,
}: {
  theme: IdeTheme;
  viewMode: "text" | "2d" | "3d";
  onViewModeChange: (mode: "text" | "2d" | "3d") => void;
  canShow2D: boolean;
  canShow3D: boolean;
  valueSource: MapValueSource;
  onValueSourceChange: (source: MapValueSource) => void;
  valueFormat: MapValueFormat;
  onValueFormatChange: (format: MapValueFormat) => void;
  heatmap: boolean;
  onHeatmapToggle: () => void;
  operation: MapOperation;
  onOperationChange: (operation: MapOperation) => void;
  operationValue: string;
  onOperationValueChange: (value: string) => void;
  onApplyOperation: () => void;
  selectionCount: number;
  selectionStats: { min: number; max: number; avg: number } | null;
  factor: number;
  offset: number;
  onFactorOffsetChange: (next: { factor: number; offset: number }) => void;
  onOpenProperties: () => void;
  onViewInHexdump: () => void;
}) {
  const p = idePalette(theme);
  const s = useIdeStrings();
  const [factorText, setFactorText] = useState(String(factor));
  const [offsetText, setOffsetText] = useState(String(offset));
  useEffect(() => setFactorText(String(factor)), [factor]);
  useEffect(() => setOffsetText(String(offset)), [offset]);

  const applyFactorOffset = () => {
    const f = Number(factorText.replace(",", "."));
    const o = Number(offsetText.replace(",", "."));
    if (!Number.isFinite(f) || !Number.isFinite(o)) return;
    onFactorOffsetChange({ factor: f, offset: o });
  };

  return (
    <div
      className="flex h-9 flex-shrink-0 items-center gap-2 overflow-x-auto border-b px-2"
      style={{ background: p.surface, borderColor: p.border, scrollbarWidth: "thin" }}
    >
      <Segment
        palette={p}
        value={viewMode}
        onChange={(v) => onViewModeChange(v as "text" | "2d" | "3d")}
        options={[
          { value: "text", label: s.table },
          { value: "2d", label: "2D", disabled: !canShow2D },
          { value: "3d", label: "3D", disabled: !canShow3D },
        ]}
      />
      <Divider palette={p} />
      <Segment
        palette={p}
        value={valueSource}
        onChange={(v) => onValueSourceChange(v as MapValueSource)}
        options={[
          { value: "ori", label: s.ori },
          { value: "mod", label: s.mod },
          { value: "delta", label: s.delta },
        ]}
      />
      <Segment
        palette={p}
        value={valueFormat}
        onChange={(v) => onValueFormatChange(v as MapValueFormat)}
        options={[
          { value: "physical", label: s.physical },
          { value: "hex", label: "Hex" },
          { value: "dec", label: "Dec" },
        ]}
      />
      <Divider palette={p} />
      <span className="flex-shrink-0 text-[10px] uppercase tracking-wide" style={{ color: p.faint }}>
        {s.operation}
      </span>
      <select
        value={operation}
        onChange={(e) => onOperationChange(e.target.value as MapOperation)}
        className="h-6 flex-shrink-0 rounded-[3px] border px-1 text-[11px] outline-none"
        style={{ background: p.panel, borderColor: p.border, color: p.text }}
        aria-label={s.operation}
      >
        <option value="add">{s.opAdd}</option>
        <option value="fill">{s.opFill}</option>
        <option value="percent">{s.opPercent}</option>
        <option value="smooth">{s.opSmooth}</option>
        <option value="interpolate">{s.opInterpolate}</option>
      </select>
      <input
        value={operationValue}
        onChange={(e) => onOperationValueChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            onApplyOperation();
          }
        }}
        disabled={operation === "smooth" || operation === "interpolate"}
        className="h-6 w-16 flex-shrink-0 rounded-[3px] border px-1.5 text-right font-mono text-[11px] outline-none disabled:opacity-40"
        style={{ background: p.panel, borderColor: p.border, color: p.text }}
        aria-label={s.opValueLabel}
      />
      <button
        type="button"
        onClick={onApplyOperation}
        disabled={selectionCount === 0}
        className="h-6 flex-shrink-0 rounded-[3px] px-2 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40"
        style={{ background: p.accentSoft, color: p.accent }}
        title={s.applyHint}
      >
        {s.apply}
      </button>
      <Divider palette={p} />
      <button
        type="button"
        onClick={onHeatmapToggle}
        className="flex h-6 flex-shrink-0 items-center gap-1 rounded-[3px] px-1.5 text-[11px] transition-colors"
        style={{ background: heatmap ? p.accentSoft : "transparent", color: heatmap ? p.accent : p.muted }}
        title={s.heatmapHint}
      >
        <span className="grid grid-cols-3 gap-px">
          {["#2b3a67", "#6f8fbf", "#e6c26a"].map((c) => (
            <span key={c} className="h-1.5 w-1.5" style={{ background: c }} />
          ))}
        </span>
        {s.heatmap}
      </button>
      <Divider palette={p} />
      <span className="flex-shrink-0 text-[10px] uppercase tracking-wide" style={{ color: p.faint }}>
        {s.factor}
      </span>
      <input
        value={factorText}
        onChange={(e) => setFactorText(e.target.value)}
        onBlur={applyFactorOffset}
        onKeyDown={(e) => {
          if (e.key === "Enter") applyFactorOffset();
        }}
        className="h-6 w-14 flex-shrink-0 rounded-[3px] border px-1 text-right font-mono text-[11px] outline-none"
        style={{ background: p.panel, borderColor: p.border, color: p.text }}
        aria-label={s.factor}
      />
      <span className="flex-shrink-0 text-[10px] uppercase tracking-wide" style={{ color: p.faint }}>
        {s.offset}
      </span>
      <input
        value={offsetText}
        onChange={(e) => setOffsetText(e.target.value)}
        onBlur={applyFactorOffset}
        onKeyDown={(e) => {
          if (e.key === "Enter") applyFactorOffset();
        }}
        className="h-6 w-14 flex-shrink-0 rounded-[3px] border px-1 text-right font-mono text-[11px] outline-none"
        style={{ background: p.panel, borderColor: p.border, color: p.text }}
        aria-label={s.offset}
      />
      <Divider palette={p} />
      <button
        type="button"
        onClick={onOpenProperties}
        className="h-6 flex-shrink-0 rounded-[3px] px-1.5 text-[11px] transition-colors"
        style={{ color: p.muted }}
        onMouseEnter={(e) => (e.currentTarget.style.background = p.hover)}
        onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
        title={s.properties}
      >
        {s.properties}
      </button>
      <button
        type="button"
        onClick={onViewInHexdump}
        className="h-6 flex-shrink-0 rounded-[3px] px-1.5 text-[11px] transition-colors"
        style={{ color: p.muted }}
        onMouseEnter={(e) => (e.currentTarget.style.background = p.hover)}
        onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
        title={s.viewInHexdump}
      >
        Hex
      </button>
      <div className="flex-1" />
      <span className="flex-shrink-0 whitespace-nowrap font-mono text-[10px]" style={{ color: p.faint }}>
        {selectionCount > 0
          ? `${selectionCount} ${s.selectedShort} · min ${fmt(selectionStats?.min)} · max ${fmt(selectionStats?.max)} · ${s.avgShort} ${fmt(selectionStats?.avg)}`
          : s.noSelection}
      </span>
    </div>
  );
}

function fmt(value?: number) {
  if (value === undefined || !Number.isFinite(value)) return "—";
  return Math.abs(value) >= 1000 ? value.toFixed(0) : value.toFixed(2).replace(/\.?0+$/, "");
}

function Segment({
  palette,
  value,
  onChange,
  options,
}: {
  palette: IdePalette;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string; disabled?: boolean }[];
}) {
  return (
    <div className="flex flex-shrink-0 items-center rounded-[3px] border p-[1px]" style={{ borderColor: palette.border, background: palette.panel }}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            disabled={option.disabled}
            onClick={() => onChange(option.value)}
            className="h-[20px] rounded-[2px] px-2 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-35"
            style={{ background: active ? palette.accent : "transparent", color: active ? palette.accentText : palette.muted }}
            onMouseEnter={(e) => {
              if (!active && !option.disabled) e.currentTarget.style.background = palette.hover;
            }}
            onMouseLeave={(e) => {
              if (!active) e.currentTarget.style.background = "transparent";
            }}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

function Divider({ palette }: { palette: IdePalette }) {
  return <div className="h-4 w-px flex-shrink-0" style={{ background: palette.border }} />;
}

/* ------------------------------------------------------------------ */
/* Command palette                                                     */
/* ------------------------------------------------------------------ */

export interface PaletteMap {
  name: string;
  address: number;
  category?: string;
  dimensions?: string;
}

export interface PaletteAction {
  id: string;
  label: string;
  group: string;
  shortcut?: string;
  keywords?: string;
  run: () => void;
}

export function CommandPalette({
  open,
  onClose,
  theme,
  maps,
  actions,
  onSelectMap,
}: {
  open: boolean;
  onClose: () => void;
  theme: IdeTheme;
  maps: PaletteMap[];
  actions: PaletteAction[];
  onSelectMap: (address: number) => void;
}) {
  const p = idePalette(theme);
  const s = useIdeStrings();
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setIndex(0);
      const timer = setTimeout(() => inputRef.current?.focus(), 20);
      return () => clearTimeout(timer);
    }
  }, [open]);

  const q = query.trim().toLowerCase();
  const mapResults = useMemo(() => {
    if (!q) return maps.slice(0, 8);
    return maps
      .filter((map) => {
        const addr = map.address.toString(16).toLowerCase();
        return (
          map.name.toLowerCase().includes(q) ||
          addr.includes(q.replace(/^0x/, "")) ||
          (map.category || "").toLowerCase().includes(q)
        );
      })
      .slice(0, 40);
  }, [maps, q]);

  const actionResults = useMemo(() => {
    if (!q) return actions.slice(0, 10);
    return actions.filter((action) => `${action.label} ${action.keywords || ""} ${action.group}`.toLowerCase().includes(q)).slice(0, 20);
  }, [actions, q]);

  const rows = useMemo(
    () => [
      ...mapResults.map((map) => ({ kind: "map" as const, map })),
      ...actionResults.map((action) => ({ kind: "action" as const, action })),
    ],
    [mapResults, actionResults],
  );

  useEffect(() => {
    setIndex((i) => Math.min(i, Math.max(0, rows.length - 1)));
  }, [rows.length]);

  useEffect(() => {
    const node = listRef.current?.querySelector<HTMLElement>(`[data-row="${index}"]`);
    node?.scrollIntoView({ block: "nearest" });
  }, [index]);

  if (!open) return null;

  const choose = (rowIndex: number) => {
    const row = rows[rowIndex];
    if (!row) return;
    onClose();
    if (row.kind === "map") onSelectMap(row.map.address);
    else row.action.run();
  };

  let lastGroup = "";
  let flatIndex = -1;

  return (
    <div className="fixed inset-0 z-[400] flex items-start justify-center pt-[12vh]" style={{ background: "rgba(0,0,0,0.45)" }} onMouseDown={onClose}>
      <div
        className="w-full max-w-[640px] overflow-hidden rounded-[4px] border"
        style={{ background: p.raised, borderColor: p.borderStrong, boxShadow: "0 20px 60px rgba(0,0,0,0.5)" }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b px-3" style={{ borderColor: p.border }}>
          <Search size={16} style={{ color: p.faint }} />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setIndex((i) => Math.min(rows.length - 1, i + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setIndex((i) => Math.max(0, i - 1));
              } else if (e.key === "Enter") {
                e.preventDefault();
                choose(index);
              } else if (e.key === "Escape") {
                e.preventDefault();
                onClose();
              }
            }}
            placeholder={s.palettePlaceholder}
            className="h-10 flex-1 bg-transparent text-[13px] outline-none"
            style={{ color: p.text }}
            spellCheck={false}
          />
          <kbd className="rounded-[2px] border px-1 text-[10px]" style={{ borderColor: p.border, color: p.faint }}>Esc</kbd>
        </div>
        <div ref={listRef} className="max-h-[52vh] overflow-y-auto py-1">
          {rows.length === 0 && (
            <div className="px-4 py-6 text-center text-xs" style={{ color: p.faint }}>{s.paletteEmpty}</div>
          )}
          {rows.map((row, rowIndex) => {
            const group = row.kind === "map" ? s.groupMaps : row.action.group;
            const showGroup = group !== lastGroup;
            lastGroup = group;
            flatIndex++;
            const active = flatIndex === index;
            return (
              <div key={row.kind === "map" ? `m-${row.map.address}` : `a-${row.action.id}`}>
                {showGroup && (
                  <div className="px-3 pb-0.5 pt-2 text-[10px] font-semibold uppercase tracking-wider" style={{ color: p.faint }}>
                    {group}
                  </div>
                )}
                <button
                  type="button"
                  data-row={flatIndex}
                  onMouseEnter={() => setIndex(flatIndex)}
                  onClick={() => choose(flatIndex)}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs"
                  style={{ background: active ? p.active : "transparent", color: active ? p.text : p.muted }}
                >
                  {row.kind === "map" ? <FileText size={14} /> : <Command size={14} />}
                  <span className="min-w-0 flex-1 truncate">
                    {row.kind === "map" ? row.map.name : row.action.label}
                  </span>
                  <span className="flex-shrink-0 font-mono text-[10px]" style={{ color: p.faint }}>
                    {row.kind === "map"
                      ? `0x${row.map.address.toString(16).toUpperCase()}${row.map.dimensions ? ` · ${row.map.dimensions}` : ""}`
                      : row.action.shortcut || ""}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
        <div className="flex items-center gap-3 border-t px-3 py-1.5 text-[10px]" style={{ borderColor: p.border, color: p.faint }}>
          <span>↑↓</span>
          <span>Enter</span>
          <span>Esc</span>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Status bar                                                          */
/* ------------------------------------------------------------------ */

export function IdeStatusBar({
  theme,
  fileName,
  fileSize,
  mapCount,
  recognized,
  checksumStatus,
  checksumLabel,
  unsavedCount,
  versionName,
  selection,
  notification,
  onChecksumClick,
}: {
  theme: IdeTheme;
  fileName: string;
  fileSize: number;
  mapCount: number;
  recognized: number;
  checksumStatus: "checking" | "ok" | "bad" | "unsupported";
  checksumLabel: string;
  unsavedCount: number;
  versionName: string;
  selection?: string;
  notification?: string;
  onChecksumClick: () => void;
}) {
  const p = idePalette(theme);
  const s = useIdeStrings();
  const statusColor = checksumStatus === "ok" ? p.ok : checksumStatus === "bad" ? p.danger : p.muted;
  return (
    <div
      className="flex h-6 flex-shrink-0 items-center gap-3 border-t px-2 text-[10px]"
      style={{ background: p.panel, borderColor: p.border, color: p.muted }}
    >
      <span className="truncate" style={{ maxWidth: 240 }} title={fileName}>{fileName || "—"}</span>
      <span className="font-mono" style={{ color: p.faint }}>{formatBytes(fileSize)}</span>
      <span className="font-mono" style={{ color: p.faint }}>{mapCount} {s.mapsCount}</span>
      <span className="hidden sm:inline" style={{ color: p.faint }}>{s.recognizedMaps} {recognized} {s.mapsCount}</span>
      <span className="h-3 w-px" style={{ background: p.border }} />
      <button type="button" onClick={onChecksumClick} className="flex items-center gap-1.5" style={{ color: statusColor }} title={s.checksumDetails}>
        <span className="h-1.5 w-1.5 rounded-full" style={{ background: statusColor }} />
        {checksumLabel}
      </button>
      <div className="flex-1" />
      {selection && <span className="hidden max-w-[420px] truncate font-mono md:inline" style={{ color: p.faint }}>{selection}</span>}
      {notification && <span className="hidden max-w-[220px] truncate lg:inline" style={{ color: p.faint }}>{notification}</span>}
      <span className="rounded-[2px] border px-1.5" style={{ borderColor: p.border, color: p.muted }}>{versionName}</span>
      <span style={{ color: unsavedCount > 0 ? p.warn : p.faint }}>
        {unsavedCount > 0 ? `${unsavedCount} ${s.unsavedChangesCount}` : s.noChanges}
      </span>
    </div>
  );
}

function formatBytes(bytes: number) {
  if (!bytes) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} kB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/* ------------------------------------------------------------------ */
/* Diff panel                                                          */
/* ------------------------------------------------------------------ */

export interface DiffEntry {
  address: number;
  name: string;
  cells: number;
  maxDelta: number;
}

export function DiffPanel({
  theme,
  entries,
  onOpenMap,
  onOpenCompare,
}: {
  theme: IdeTheme;
  entries: DiffEntry[];
  onOpenMap: (address: number) => void;
  onOpenCompare: () => void;
}) {
  const p = idePalette(theme);
  const s = useIdeStrings();
  const [sort, setSort] = useState<"name" | "cells" | "delta">("cells");
  const sorted = useMemo(() => {
    const copy = [...entries];
    copy.sort((a, b) => {
      if (sort === "name") return a.name.localeCompare(b.name);
      if (sort === "delta") return Math.abs(b.maxDelta) - Math.abs(a.maxDelta);
      return b.cells - a.cells;
    });
    return copy;
  }, [entries, sort]);

  return (
    <div className="flex h-full min-h-0 flex-col" style={{ background: p.surface }}>
      <div className="flex h-9 flex-shrink-0 items-center gap-2 border-b px-3" style={{ borderColor: p.border }}>
        <GitCompare size={15} style={{ color: p.muted }} />
        <span className="text-xs font-medium" style={{ color: p.text }}>{s.diffTitle}</span>
        <span className="rounded-[2px] border px-1.5 font-mono text-[10px]" style={{ borderColor: p.border, color: p.muted }}>{entries.length}</span>
        <div className="flex-1" />
        <span className="text-[10px] uppercase tracking-wide" style={{ color: p.faint }}>{s.sortLabel}</span>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value as typeof sort)}
          className="h-6 rounded-[3px] border px-1 text-[11px] outline-none"
          style={{ background: p.panel, borderColor: p.border, color: p.text }}
        >
          <option value="cells">{s.sortCells}</option>
          <option value="delta">{s.sortMaxDelta}</option>
          <option value="name">{s.sortName}</option>
        </select>
        <button
          type="button"
          onClick={onOpenCompare}
          className="h-6 rounded-[3px] border px-2 text-[11px] transition-colors"
          style={{ borderColor: p.border, color: p.muted }}
          onMouseEnter={(e) => (e.currentTarget.style.background = p.hover)}
          onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
        >
          {s.compareVersions}
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {sorted.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
            <GitCompare size={28} style={{ color: p.faint }} />
            <p className="text-xs" style={{ color: p.muted }}>{s.diffEmptyTitle}</p>
            <p className="text-[11px]" style={{ color: p.faint }}>{s.diffEmptyHint}</p>
          </div>
        ) : (
          <table className="w-full border-collapse text-[11px]">
            <thead className="sticky top-0 z-10" style={{ background: p.panel }}>
              <tr style={{ color: p.faint }}>
                <th className="border-b px-2 py-1 text-left font-medium" style={{ borderColor: p.border }}>{s.colMap}</th>
                <th className="border-b px-2 py-1 text-right font-medium" style={{ borderColor: p.border }}>{s.colAddress}</th>
                <th className="border-b px-2 py-1 text-right font-medium" style={{ borderColor: p.border }}>{s.colCells}</th>
                <th className="border-b px-2 py-1 text-right font-medium" style={{ borderColor: p.border }}>{s.colMaxDelta}</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((entry) => (
                <tr
                  key={entry.address}
                  className="cursor-pointer"
                  onClick={() => onOpenMap(entry.address)}
                  onMouseEnter={(e) => (e.currentTarget.style.background = p.hover)}
                  onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                >
                  <td className="border-b px-2 py-1" style={{ borderColor: p.border, color: p.text }}>
                    <span className="flex items-center gap-1.5">
                      <span className="h-1.5 w-1.5 rounded-full" style={{ background: p.warn }} />
                      <span className="truncate">{entry.name}</span>
                    </span>
                  </td>
                  <td className="border-b px-2 py-1 text-right font-mono" style={{ borderColor: p.border, color: p.muted }}>
                    0x{entry.address.toString(16).toUpperCase()}
                  </td>
                  <td className="border-b px-2 py-1 text-right font-mono" style={{ borderColor: p.border, color: p.muted }}>{entry.cells}</td>
                  <td className="border-b px-2 py-1 text-right font-mono" style={{ borderColor: p.border, color: p.warn }}>
                    {entry.maxDelta > 0 ? "+" : ""}{entry.maxDelta.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Docked 3D preview                                                   */
/* ------------------------------------------------------------------ */

export function DockedPreview({
  theme,
  mapName,
  plot3DData,
  canShow3D,
  xLabels,
  yLabels,
  onClose,
  onDetach,
}: {
  theme: IdeTheme;
  mapName?: string;
  plot3DData?: unknown[];
  canShow3D?: boolean;
  xLabels?: string[];
  yLabels?: string[];
  onClose: () => void;
  onDetach?: () => void;
}) {
  const p = idePalette(theme);
  const s = useIdeStrings();
  const ticks = useMemo(() => {
    const build = (labels?: string[]) => {
      if (!labels || labels.length === 0) return { vals: [] as number[], text: [] as string[] };
      const step = Math.max(1, Math.ceil(labels.length / 8));
      const vals: number[] = [];
      const text: string[] = [];
      labels.forEach((label, index) => {
        if (index % step === 0 || index === labels.length - 1) {
          vals.push(index);
          text.push(label);
        }
      });
      return { vals, text };
    };
    return { x: build(xLabels), y: build(yLabels) };
  }, [xLabels, yLabels]);

  return (
    <div className="flex h-full w-[340px] min-w-[240px] flex-col border-l" style={{ background: p.panel, borderColor: p.border }}>
      <div className="flex h-8 flex-shrink-0 items-center gap-2 border-b px-2" style={{ borderColor: p.border }}>
        <Gauge size={14} style={{ color: p.muted }} />
        <span className="min-w-0 flex-1 truncate text-[11px] font-medium" style={{ color: p.text }} title={mapName}>
          {s.preview3DTitle}{mapName ? ` · ${mapName}` : ""}
        </span>
        {onDetach && (
          <button type="button" onClick={onDetach} className="flex h-5 w-5 items-center justify-center rounded-[2px]" style={{ color: p.muted }} title={s.preview3DTitle}>
            <ExternalLink size={13} />
          </button>
        )}
        <button type="button" onClick={onClose} className="flex h-5 w-5 items-center justify-center rounded-[2px]" style={{ color: p.muted }} title={s.closePreview}>
          <X size={13} />
        </button>
      </div>
      <div className="relative min-h-0 flex-1">
        {plot3DData && canShow3D ? (
          // @ts-ignore react-plotly types are loose here
          <Plot
            data={plot3DData}
            layout={{
              paper_bgcolor: "transparent",
              plot_bgcolor: "transparent",
              scene: {
                xaxis: {
                  title: "X",
                  backgroundcolor: "transparent",
                  gridcolor: theme === "light" ? "#d7dce4" : "#374151",
                  color: p.muted,
                  tickmode: "array",
                  tickvals: ticks.x.vals,
                  ticktext: ticks.x.text,
                },
                yaxis: {
                  title: "Y",
                  backgroundcolor: "transparent",
                  gridcolor: theme === "light" ? "#d7dce4" : "#374151",
                  color: p.muted,
                  tickmode: "array",
                  tickvals: ticks.y.vals,
                  ticktext: ticks.y.text,
                },
                zaxis: {
                  title: s.valueAxis,
                  backgroundcolor: "transparent",
                  gridcolor: theme === "light" ? "#d7dce4" : "#374151",
                  color: p.muted,
                },
                camera: { eye: { x: -1.05, y: -1.05, z: 0.6 }, center: { x: 0, y: 0, z: -0.15 }, up: { x: 0, y: 0, z: 1 } },
                aspectmode: "manual",
                aspectratio: { x: 1, y: 1, z: 0.7 },
              },
              margin: { t: 10, r: 0, b: 0, l: 0 },
              autosize: true,
              uirevision: mapName || "preview",
            }}
            config={{ displayModeBar: false, displaylogo: false }}
            style={{ width: "100%", height: "100%" }}
            useResizeHandler
          />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-2 px-4 text-center">
            <Gauge size={26} style={{ color: p.faint }} />
            <p className="text-[11px]" style={{ color: p.muted }}>
              {mapName ? s.no3DView : s.selectMapFor3D}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Small shared bits                                                   */
/* ------------------------------------------------------------------ */

export function IdeEmptyState({
  theme,
  title,
  hint,
  onOpenPalette,
}: {
  theme: IdeTheme;
  title: string;
  hint: string;
  onOpenPalette: () => void;
}) {
  const p = idePalette(theme);
  const s = useIdeStrings();
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
      <div className="flex h-10 w-10 items-center justify-center rounded-[4px] border" style={{ borderColor: p.border, color: p.faint }}>
        <FileText size={20} />
      </div>
      <p className="text-sm font-medium" style={{ color: p.text }}>{title}</p>
      <p className="max-w-sm text-xs" style={{ color: p.muted }}>{hint}</p>
      <button
        type="button"
        onClick={onOpenPalette}
        className="mt-1 flex h-7 items-center gap-1.5 rounded-[3px] border px-2 text-[11px]"
        style={{ borderColor: p.border, color: p.muted }}
      >
        <Command size={13} />
        {s.commandPalette}
      </button>
    </div>
  );
}

export function TabContextMenu({
  theme,
  x,
  y,
  tab,
  onClose,
  onPin,
  onSplit,
  onCloseOthers,
  onCloseAll,
  onCopyAddress,
  onDetach,
  isSplit,
}: {
  theme: IdeTheme;
  x: number;
  y: number;
  tab: IdeTab;
  onClose: () => void;
  onPin: () => void;
  onSplit: () => void;
  onCloseOthers: () => void;
  onCloseAll: () => void;
  onCopyAddress: () => void;
  onDetach?: () => void;
  isSplit: boolean;
}) {
  const p = idePalette(theme);
  const s = useIdeStrings();
  return (
    <div
      className="fixed z-[350] min-w-[190px] rounded-[3px] border p-1 text-xs"
      style={{ left: x, top: y, background: p.raised, borderColor: p.borderStrong, color: p.text, boxShadow: "0 8px 24px rgba(0,0,0,0.4)" }}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <TabMenuItem icon={tab.preview ? Pin : PinOff} label={tab.preview ? s.pinTab : s.unpinPreview} onClick={onPin} palette={p} />
      <TabMenuItem icon={GitCompare} label={isSplit ? s.closeSplitPane : s.splitRight} onClick={onSplit} palette={p} />
      <div className="my-1 h-px" style={{ background: p.border }} />
      <TabMenuItem icon={X} label={s.close} onClick={onClose} palette={p} />
      <TabMenuItem icon={X} label={s.closeOthers} onClick={onCloseOthers} palette={p} />
      <TabMenuItem icon={X} label={s.closeAll} onClick={onCloseAll} palette={p} />
      <div className="my-1 h-px" style={{ background: p.border }} />
      <TabMenuItem icon={Copy} label={s.copyAddress} onClick={onCopyAddress} palette={p} disabled={tab.kind !== "map"} />
    </div>
  );
}

function TabMenuItem({
  icon: Icon,
  label,
  onClick,
  palette,
  disabled,
}: {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  palette: IdePalette;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex w-full items-center gap-2 rounded-[2px] px-2 py-1.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-35"
      style={{ color: palette.text }}
      onMouseEnter={(e) => (e.currentTarget.style.background = palette.hover)}
      onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
    >
      <Icon size={14} />
      {label}
    </button>
  );
}

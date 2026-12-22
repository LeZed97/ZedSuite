import { useI18n } from "@/contexts/i18n-context";

export type AppLanguage = "EN" | "FR" | "ES" | "IT" | "DE" | "PT" | "RO";

export interface IdeStrings {
  // Title bar
  projectMenu: string;
  editInfo: string;
  deleteProject: string;
  closeProject: string;
  newVersion: string;
  checksumDetails: string;
  recalcChecksum: string;
  recalc: string;
  // Action bar
  sidebarToggle: string;
  save: string;
  import: string;
  export: string;
  undo: string;
  redo: string;
  unsaved: string;
  power: string;
  dtc: string;
  solutions: string;
  tools: string;
  diff: string;
  settings: string;
  commandPalette: string;
  // Tabs
  noTabsHint: string;
  inSplitPane: string;
  unsavedChanges: string;
  closeTab: string;
  allTabs: string;
  noTabs: string;
  splitActiveTab: string;
  preview3D: string;
  pinTab: string;
  unpinPreview: string;
  splitRight: string;
  closeSplitPane: string;
  close: string;
  closeOthers: string;
  closeAll: string;
  copyAddress: string;
  // Map toolbar
  table: string;
  ori: string;
  mod: string;
  delta: string;
  physical: string;
  operation: string;
  opAdd: string;
  opFill: string;
  opPercent: string;
  opSmooth: string;
  opInterpolate: string;
  opValueLabel: string;
  apply: string;
  applyHint: string;
  heatmap: string;
  heatmapHint: string;
  factor: string;
  offset: string;
  properties: string;
  viewInHexdump: string;
  selectedShort: string;
  noSelection: string;
  avgShort: string;
  // Command palette
  palettePlaceholder: string;
  paletteEmpty: string;
  groupMaps: string;
  groupActions: string;
  groupTools: string;
  groupView: string;
  // Status bar
  mapsCount: string;
  recognizedMaps: string;
  unsavedChangesCount: string;
  noChanges: string;
  // Diff panel
  diffTitle: string;
  sortLabel: string;
  sortCells: string;
  sortMaxDelta: string;
  sortName: string;
  compareVersions: string;
  diffEmptyTitle: string;
  diffEmptyHint: string;
  colMap: string;
  colAddress: string;
  colCells: string;
  colMaxDelta: string;
  // Docked 3D preview
  preview3DTitle: string;
  closePreview: string;
  no3DView: string;
  selectMapFor3D: string;
  valueAxis: string;
  // Empty state & editor helpers
  emptyTitle: string;
  emptyHint: string;
  mapNotFound: string;
  mapNotFoundHint: string;
  dataGroup: string;
  formatGroup: string;
  search: string;
  filterAll: string;
  filterChanged: string;
  filterFavorites: string;
  filterOpen: string;
  runPowerEstimate: string;
  // Palette actions
  actSave: string;
  actImport: string;
  actExport: string;
  actUndo: string;
  actRedo: string;
  actOpenHexdump: string;
  actOpenDiff: string;
  actCompare: string;
  actPower: string;
  actDtc: string;
  actRecalcChecksum: string;
  actShowPreview: string;
  actHidePreview: string;
  actShowSidebar: string;
  actHideSidebar: string;
  actSettings: string;
  // MCP Settings
  mcpSectionTitle: string;
  mcpDisabled: string;
  mcpChecking: string;
  mcpDesktopOnly: string;
  mcpBrowserMode: string;
  mcpZedReady: string;
  mcpZedMissing: string;
  mcpZedDesc: string;
  mcpVcdsRunning: string;
  mcpVcdsLogsSuffix: string;
  mcpVcdsNotRunning: string;
  mcpVcdsOfflineOk: string;
  mcpVcdsNotFound: string;
  mcpVcdsDesc: string;
  mcpLaunchVcds: string;
  mcpLaunchingVcds: string;
  mcpCheckVcdsInstall: string;
  mcpCopyHint: string;
  mcpBothDisabled: string;
  mcpRefresh: string;
  mcpCopyConfig: string;
  mcpCopied: string;
}

const EN: IdeStrings = {
  projectMenu: "Project menu",
  editInfo: "Edit project info",
  deleteProject: "Delete project…",
  closeProject: "Close project",
  newVersion: "New version",
  checksumDetails: "Checksum details",
  recalcChecksum: "Recalculate checksums",
  recalc: "Recalc",
  sidebarToggle: "Toggle sidebar (Ctrl+B)",
  save: "Save",
  import: "Import",
  export: "Export",
  undo: "Undo (Ctrl+Z)",
  redo: "Redo (Ctrl+Y)",
  unsaved: "unsaved",
  power: "Power",
  dtc: "DTC",
  solutions: "Solutions",
  tools: "Tools",
  diff: "Diff",
  settings: "Settings",
  commandPalette: "Command palette (Ctrl+K)",
  noTabsHint: "No open tabs — click a map in the tree or press Ctrl+K.",
  inSplitPane: "In split pane",
  unsavedChanges: "Unsaved changes",
  closeTab: "Close",
  allTabs: "All open tabs",
  noTabs: "No tabs",
  splitActiveTab: "Split active tab",
  preview3D: "3D preview panel",
  pinTab: "Pin tab",
  unpinPreview: "Unpin preview",
  splitRight: "Split right",
  closeSplitPane: "Close split pane",
  close: "Close",
  closeOthers: "Close others",
  closeAll: "Close all",
  copyAddress: "Copy address",
  table: "Table",
  ori: "Ori",
  mod: "Mod",
  delta: "Δ",
  physical: "Phys.",
  operation: "Op",
  opAdd: "Add",
  opFill: "Fill",
  opPercent: "Percent",
  opSmooth: "Smooth",
  opInterpolate: "Interpolate",
  opValueLabel: "Operation value",
  apply: "Apply",
  applyHint: "Apply to selection (Enter)",
  heatmap: "Heatmap",
  heatmapHint: "Heatmap (colorblind-safe palette)",
  factor: "Factor",
  offset: "Offset",
  properties: "Properties",
  viewInHexdump: "View in hexdump",
  selectedShort: "sel.",
  noSelection: "no selection",
  avgShort: "avg",
  palettePlaceholder: "Search maps, actions, tools…",
  paletteEmpty: "No results.",
  groupMaps: "Maps",
  groupActions: "Actions",
  groupTools: "Tools",
  groupView: "View",
  mapsCount: "maps",
  recognizedMaps: "Recognized",
  unsavedChangesCount: "unsaved changes",
  noChanges: "no changes",
  diffTitle: "Differences Ori → Mod",
  sortLabel: "Sort",
  sortCells: "Cell count",
  sortMaxDelta: "Max Δ",
  sortName: "Name",
  compareVersions: "Compare versions…",
  diffEmptyTitle: "No differences between Ori and the current version.",
  diffEmptyHint: "Edited map cells will appear here.",
  colMap: "Map",
  colAddress: "Address",
  colCells: "Cells",
  colMaxDelta: "Max Δ",
  preview3DTitle: "3D Preview",
  closePreview: "Close preview",
  no3DView: "This map does not have a 3D view.",
  selectMapFor3D: "Select a map to view its 3D surface.",
  valueAxis: "Value",
  emptyTitle: "No open tab",
  emptyHint: "Select a map from the sidebar or press Ctrl+K to open a map, Hexdump, or Diff.",
  mapNotFound: "Map not found",
  mapNotFoundHint: "This map does not exist in the current project.",
  dataGroup: "Data",
  formatGroup: "Format",
  search: "Search",
  filterAll: "All",
  filterChanged: "Changed",
  filterFavorites: "Favorites",
  filterOpen: "Open",
  runPowerEstimate: "Run power estimate",
  actSave: "Save project",
  actImport: "Import file…",
  actExport: "Export file…",
  actUndo: "Undo",
  actRedo: "Redo",
  actOpenHexdump: "Open Hexdump",
  actOpenDiff: "Open Differences (Ori → Mod)",
  actCompare: "Compare versions…",
  actPower: "Power estimation",
  actDtc: "DTC manager",
  actRecalcChecksum: "Recalculate checksums",
  actShowPreview: "Show 3D preview",
  actHidePreview: "Hide 3D preview",
  actShowSidebar: "Show map tree",
  actHideSidebar: "Hide map tree",
  actSettings: "Settings",
  mcpSectionTitle: "MCP Server",
  mcpDisabled: "Disabled",
  mcpChecking: "Checking…",
  mcpDesktopOnly: "Desktop app only",
  mcpBrowserMode: "Browser mode",
  mcpZedReady: "Ready (binary found)",
  mcpZedMissing: "zedsuite-mcp binary not built",
  mcpZedDesc: "Exposes maps, projects, checksums, and power estimation to AI assistants via Model Context Protocol.",
  mcpVcdsRunning: "",
  mcpVcdsLogsSuffix: "",
  mcpVcdsNotRunning: "",
  mcpVcdsOfflineOk: "",
  mcpVcdsNotFound: "",
  mcpVcdsDesc: "",
  mcpLaunchVcds: "",
  mcpLaunchingVcds: "",
  mcpCheckVcdsInstall: "",
  mcpCopyHint: "Copy the MCP JSON config for Antigravity / Claude / Cursor.",
  mcpBothDisabled: "MCP server is disabled.",
  mcpRefresh: "Refresh",
  mcpCopyConfig: "Copy MCP config",
  mcpCopied: "Copied",
};

const FR: IdeStrings = {
  ...EN,
  projectMenu: "Menu projet",
  editInfo: "Modifier les infos",
  deleteProject: "Supprimer le projet…",
  closeProject: "Fermer le projet",
  newVersion: "Nouvelle version",
  checksumDetails: "Détails du checksum",
  recalcChecksum: "Recalculer les checksums",
  recalc: "Recalculer",
  sidebarToggle: "Panneau latéral (Ctrl+B)",
  save: "Enregistrer",
  import: "Importer",
  export: "Exporter",
  undo: "Annuler (Ctrl+Z)",
  redo: "Rétablir (Ctrl+Y)",
  unsaved: "non enregistré",
  power: "Puissance",
  tools: "Outils",
  diff: "Différences",
  settings: "Paramètres",
  commandPalette: "Palette de commandes (Ctrl+K)",
  noTabsHint: "Aucun onglet ouvert — cliquez sur une map ou appuyez sur Ctrl+K.",
  inSplitPane: "Dans le panneau scindé",
  unsavedChanges: "Modifications non enregistrées",
  closeTab: "Fermer",
  allTabs: "Tous les onglets",
  noTabs: "Aucun onglet",
  splitActiveTab: "Scinder l'onglet actif",
  preview3D: "Aperçu 3D",
  pinTab: "Épingler l'onglet",
  unpinPreview: "Désépingler",
  splitRight: "Scinder à droite",
  closeSplitPane: "Fermer le panneau scindé",
  close: "Fermer",
  closeOthers: "Fermer les autres",
  closeAll: "Tout fermer",
  copyAddress: "Copier l'adresse",
  table: "Tableau",
  physical: "Phys.",
  operation: "Op.",
  opAdd: "Ajouter",
  opFill: "Remplir",
  opPercent: "Pourcent",
  opSmooth: "Lisser",
  opInterpolate: "Interpoler",
  apply: "Appliquer",
  applyHint: "Appliquer à la sélection (Entrée)",
  heatmap: "Couleurs",
  factor: "Facteur",
  properties: "Propriétés",
  viewInHexdump: "Voir dans le hexdump",
  selectedShort: "sél.",
  noSelection: "aucune sélection",
  avgShort: "moy.",
  palettePlaceholder: "Rechercher maps, actions, outils…",
  paletteEmpty: "Aucun résultat.",
  groupActions: "Actions",
  groupTools: "Outils",
  groupView: "Affichage",
  recognizedMaps: "Reconnues",
  unsavedChangesCount: "modifications non enregistrées",
  noChanges: "aucune modification",
  diffTitle: "Différences Ori → Mod",
  sortLabel: "Trier",
  sortCells: "Cellules",
  sortName: "Nom",
  compareVersions: "Comparer les versions…",
  diffEmptyTitle: "Aucune différence entre Ori et la version courante.",
  diffEmptyHint: "Les cellules modifiées apparaîtront ici.",
  colAddress: "Adresse",
  colCells: "Cellules",
  preview3DTitle: "Aperçu 3D",
  closePreview: "Fermer l'aperçu",
  no3DView: "Cette map n'a pas de vue 3D.",
  selectMapFor3D: "Sélectionnez une map pour voir l'aperçu 3D.",
  valueAxis: "Valeur",
  emptyTitle: "Aucun onglet ouvert",
  emptyHint: "Cliquez sur une map à gauche ou appuyez sur Ctrl+K.",
  dataGroup: "Données",
  search: "Rechercher",
  filterAll: "Toutes",
  filterChanged: "Modifiées",
  filterFavorites: "Favoris",
  filterOpen: "Ouvertes",
  mcpSectionTitle: "Serveur MCP",
  mcpDisabled: "Désactivé",
  mcpChecking: "Vérification…",
  mcpZedReady: "Prêt (binaire détecté)",
  mcpRefresh: "Actualiser",
  mcpCopyConfig: "Copier config MCP",
  mcpCopied: "Copié",
};

const BY_LANG: Record<AppLanguage, IdeStrings> = {
  EN,
  FR,
  ES: EN,
  IT: EN,
  DE: EN,
  PT: EN,
  RO: EN,
};

export function useIdeStrings(): IdeStrings {
  const { language } = useI18n();
  return BY_LANG[language] ?? EN;
}

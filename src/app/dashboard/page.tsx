"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { FileRecord } from "@/lib/types";
import { PROJECT_NAME_MAX_LENGTH } from "@/lib/types";
import * as store from "@/lib/local/store";
import { Button } from "@/components/ui/button";
import { StyledSelect } from "@/components/styled-select";
import { MODAL_GLASS, MODAL_GLASS_LIGHT } from "@/lib/modal-glass";
import { useToast } from "@/hooks/use-toast";
import { ProjectCreator } from "@/components/project-creator";
import { WindowControls } from "@/components/window-controls";
import { isMacOS } from "@/lib/platform";
import { PowerEstimateModal } from "@/components/power-estimate-modal";
import { ZoomControl } from "@/components/zoom-control";
import ZedGradientDefs, { ZedFileIcon } from "@/components/zed-gradient-defs";
import { ThemeProvider, useTheme } from "@/contexts/theme-context";
import {
  setAppZoom,
  setAppMinWidth,
  editorFloorLogicalWidth,
  storedDashboardZoomPercent,
  APP_MIN_ZOOM_PERCENT,
  APP_MAX_ZOOM_PERCENT,
} from "@/lib/webview-zoom";
import { useI18n } from "@/contexts/i18n-context";
import { useSettings } from "@/contexts/settings-context";
import { DashboardBackground, useDashboardWallpaper } from "@/components/dashboard-background";
import { openExternal, ZEDSUITE_REPO_URL, ZEDSUITE_RELEASES_URL } from "@/lib/open-external";
import { RoadmapModal } from "@/components/roadmap-modal";
import { formatBytes } from "@/lib/format-bytes";
import packageJson from "../../../package.json";
import {
  Plus,
  FileText,
  ArrowRight,
  Trash2,
  X,
  MoreVertical,
  FolderOpen,
  Search,
  Settings,
  HelpCircle,
  User,
  Gauge,
  AlertTriangle,
  ClipboardList,
  HardDrive,
} from "lucide-react";

type File = FileRecord;

// Stage mark: neutral graphite chip, the stage number stays the only emphasis
function getStageIconStyles(stage?: string, isLight?: boolean) {
  const m = /^Stage\s*([123])$/i.exec(stage || "");
  return {
    background: isLight ? "bg-black/[0.04]" : "bg-white/[0.05]",
    border: isLight ? "border-black/10" : "border-white/[0.10]",
    numberColor: isLight ? "text-[#b82c1e]" : "text-[#f06a5a]",
    stageNumber: m ? m[1] : null,
  };
}

// Project Info Edit Modal Component
function ProjectInfoEditModal({
  file,
  onClose,
  onSave,
  isClosing = false,
  t,
}: {
  file: File;
  onClose: () => void;
  onSave: (updatedInfo: Partial<File>) => void;
  isClosing?: boolean;
  t: any;
}) {
  // La modale suit le thème de son écran (dashboard ou éditeur)
  const { theme } = useTheme();
  const L = theme === 'light';
  const labelCls = `block text-xs font-medium mb-1.5 ${L ? 'text-[#374151]' : 'text-[#c9ced6]'}`;
  const inputCls = `w-full h-9 px-3 rounded-md text-sm focus:outline-none focus:border-[#e03e2d] focus:ring-2 focus:ring-[#e03e2d]/25 transition-colors ${L ? 'bg-white border border-black/[0.14] text-[#111827] placeholder:text-[#6b7280]' : 'bg-white/[0.03] border border-white/[0.10] text-[#f1f3f5] placeholder:text-[#6b7280]'}`;
  const inputSmCls = `w-full h-9 px-3 rounded-md text-sm focus:outline-none focus:border-[#e03e2d] focus:ring-2 focus:ring-[#e03e2d]/25 transition-colors ${L ? 'bg-white border border-black/[0.14] text-[#111827] placeholder:text-[#6b7280]' : 'bg-white/[0.03] border border-white/[0.10] text-[#f1f3f5] placeholder:text-[#6b7280]'}`;
  const [projectName, setProjectName] = useState(file.project_name || file.original_name || "");
  const [vehicleBrand, setVehicleBrand] = useState(file.vehicle_brand || "");
  const [vehicleModel, setVehicleModel] = useState(file.vehicle_model || "");
  const [engineType, setEngineType] = useState(file.engine_type || "");
  const [transmissionType, setTransmissionType] = useState(file.transmission_type || "");
  const [year, setYear] = useState(file.year || "");
  const [power, setPower] = useState(file.power || "");
  const [customer, setCustomer] = useState(file.customer || "");
  const [stage, setStage] = useState(file.stage || "");
  const [notes, setNotes] = useState(file.notes || "");
  const date = file.date || new Date(file.created).toISOString().split('T')[0];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      project_name: projectName,
      vehicle_brand: vehicleBrand,
      vehicle_model: vehicleModel,
      engine_type: engineType,
      transmission_type: transmissionType,
      year: year,
      power: power,
      customer: customer,
      stage: stage,
      notes: notes,
    });
  };

  const brands = ["Audi", "Seat", "Skoda", "Volkswagen"];
  const stages = ["Stage 1", "Stage 2", "Stage 3"];
  const transmissions = ["Automatic", "Manual"];
  const years = Array.from({ length: new Date().getFullYear() - 1996 }, (_, i) => new Date().getFullYear() - i);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center backdrop-blur-sm"
      style={{
        backgroundColor: '#000000a2',
        animation: isClosing ? 'backdropFadeOut 0.2s ease-out forwards' : 'backdropFadeIn 0.2s ease-out forwards'
      }}
      // Ne se ferme JAMAIS au clic sur le fond — uniquement via les boutons
      onClick={(e) => e.stopPropagation()}
    >
      <div
        className="relative w-full max-w-4xl max-h-[95vh] overflow-y-auto upload-scroll"
        style={{
          animation: isClosing ? 'modalCollapse 0.2s ease-out forwards' : 'modalExpand 0.2s ease-out forwards'
        }}
      >
        {/* Close button */}
        <button
          onClick={onClose}
          className={`absolute top-4 right-4 z-10 p-1.5 rounded-md transition-colors ${L ? 'hover:bg-black/5 text-[#6b7280] hover:text-[#111827]' : 'hover:bg-white/5 text-[#98a0ae] hover:text-[#f1f3f5]'}`}
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Project Info Form */}
        <div className="max-w-4xl mx-auto">
          <div className="border rounded-lg p-6" style={L ? MODAL_GLASS_LIGHT : MODAL_GLASS}>
            <h2 className={`text-base font-semibold leading-6 tracking-tight mb-5 ${L ? "text-[#111827]" : "text-[#f1f3f5]"}`}>{t.projectInfo.title}</h2>

            <form onSubmit={handleSubmit} className="space-y-5">
              {/* File Info Section */}
              <div>
                <label className={labelCls}>{t.projectInfo.ecuFile}</label>
                <div className={`p-3.5 rounded-md border ${L ? 'border-black/[0.08] bg-black/[0.02]' : 'border-white/[0.08] bg-white/[0.02]'}`}>
                  <div className="flex items-center gap-3.5">
                    {(() => {
                      const iconStyles = getStageIconStyles(stage, L);
                      return (
                        <div className={`w-10 h-10 shrink-0 rounded-md ${iconStyles.background} flex items-center justify-center border ${iconStyles.border}`}>
                          {iconStyles.stageNumber ? (
                            <span className="text-sm font-semibold tabular-nums">
                              <span className={L ? "text-[#111827]" : "text-[#f1f3f5]"}>S</span>
                              <span className={iconStyles.numberColor}>{iconStyles.stageNumber}</span>
                            </span>
                          ) : (
                            <ZedFileIcon className="w-5 h-5" barColor={L ? "#334155" : "#d1d5db"} />
                          )}
                        </div>
                      );
                    })()}
                    <div className="flex-1 min-w-0">
                      <h4 className={`text-sm font-medium truncate ${L ? "text-[#111827]" : "text-[#f1f3f5]"}`} title={file.original_name}>{file.original_name}</h4>
                      <div className={`flex items-center gap-4 text-xs tabular-nums mt-0.5 ${L ? 'text-[#4b5563]' : 'text-[#98a0ae]'}`}>
                        <p>
                          {(file.file_size / 1024).toFixed(2)} KB
                        </p>
                        <div className="flex items-center gap-4">
                          {file.hardware_version && (
                            <span className="flex items-center gap-1.5">
                              <span className={L ? "text-[#6b7280]" : "text-[#6b7280]"}>HW</span>
                              <span className="font-mono">{file.hardware_version}</span>
                            </span>
                          )}
                          {file.software_version && (
                            <span className="flex items-center gap-1.5">
                              <span className={L ? "text-[#6b7280]" : "text-[#6b7280]"}>SW</span>
                              <span className="font-mono">{file.software_version}</span>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    {file.ecu_type && (
                      <span className={`text-[11px] font-mono px-2 py-0.5 rounded border ${L ? "bg-[#d63626]/[0.06] border-[#d63626]/25 text-[#b82c1e]" : "bg-[#e03e2d]/[0.12] border-[#e03e2d]/30 text-[#f08b80]"}`}>
                        {file.ecu_type}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Project Name */}
              <div>
                <label className={labelCls}>{t.projectInfo.projectName}</label>
                <input
                  type="text"
                  value={projectName}
                  maxLength={PROJECT_NAME_MAX_LENGTH}
                  onChange={(e) => setProjectName(e.target.value.slice(0, PROJECT_NAME_MAX_LENGTH))}
                  className={inputCls}
                  placeholder={t.projectInfo.projectNamePlaceholder}
                  spellCheck={false}
                />
              </div>

              {/* Vehicle Information */}
              <div className={`border-t pt-5 ${L ? "border-black/[0.09]" : "border-white/[0.09]"}`}>
                <h3 className={`text-xs font-medium uppercase tracking-wider mb-3 ${L ? "text-[#6b7280]" : "text-[#98a0ae]"}`}>{t.projectInfo.vehicleInfo}</h3>
                <div className="grid md:grid-cols-3 gap-3">
                  {/* Première ligne: Brand - Model - Year */}
                  <div>
                    <label className={labelCls}>{t.projectInfo.brand}</label>
                    <StyledSelect
                      appearance="auto"
                      value={vehicleBrand}
                      onChange={setVehicleBrand}
                      className="w-full"
                      options={[
                        { value: "", label: t.projectInfo.select },
                        ...brands.map((brand) => ({ value: brand, label: brand })),
                      ]}
                    />
                  </div>

                  <div>
                    <label className={labelCls}>{t.projectInfo.model}</label>
                    <input
                      type="text"
                      value={vehicleModel}
                      onChange={(e) => setVehicleModel(e.target.value)}
                      className={inputSmCls}
                      placeholder={t.projectInfo.modelPlaceholder}
                      spellCheck={false}
                    />
                  </div>

                  <div>
                    <label className={labelCls}>{t.projectInfo.year}</label>
                    <StyledSelect
                      appearance="auto"
                      value={String(year)}
                      onChange={setYear}
                      className="w-full"
                      options={[
                        { value: "", label: t.projectInfo.select },
                        ...years.map((y) => ({ value: String(y), label: String(y) })),
                      ]}
                    />
                  </div>

                  {/* Deuxième ligne: Engine Type - Power (HP) - Transmission */}
                  <div>
                    <label className={labelCls}>{t.projectInfo.engineType}</label>
                    <input
                      type="text"
                      value={engineType}
                      onChange={(e) => setEngineType(e.target.value)}
                      className={inputSmCls}
                      placeholder={t.projectInfo.engineTypePlaceholder}
                      spellCheck={false}
                    />
                  </div>

                  <div>
                    <label className={labelCls}>{t.projectInfo.power}</label>
                    <input
                      type="text"
                      value={power}
                      onChange={(e) => setPower(e.target.value)}
                      className={inputSmCls}
                      placeholder={t.projectInfo.powerPlaceholder}
                      spellCheck={false}
                    />
                  </div>

                  <div>
                    <label className={labelCls}>{t.projectInfo.transmission}</label>
                    <StyledSelect
                      appearance="auto"
                      value={transmissionType}
                      onChange={setTransmissionType}
                      className="w-full"
                      options={[
                        { value: "", label: t.projectInfo.select },
                        { value: "Automatic", label: t.projectInfo.automatic },
                        { value: "Manual", label: t.projectInfo.manual },
                      ]}
                    />
                  </div>

                  {/* Troisième ligne: Customer - Stage - Date */}
                  <div>
                    <label className={labelCls}>{t.projectInfo.customer}</label>
                    <input
                      type="text"
                      value={customer}
                      onChange={(e) => setCustomer(e.target.value)}
                      className={inputSmCls}
                      placeholder={t.projectInfo.customerPlaceholder}
                      spellCheck={false}
                    />
                  </div>

                  <div>
                    <label className={labelCls}>{t.projectInfo.stage}</label>
                    <StyledSelect
                      appearance="auto"
                      value={stage}
                      onChange={setStage}
                      className="w-full"
                      options={[
                        { value: "", label: t.projectInfo.select },
                        ...stages.map((s) => ({ value: s, label: s })),
                      ]}
                    />
                  </div>

                  <div>
                    <label className={labelCls}>{t.projectInfo.date}</label>
                    <input
                      type="date"
                      value={date}
                      readOnly
                      className={`${inputSmCls} cursor-not-allowed opacity-75`}
                    />
                  </div>
                </div>
              </div>

              {/* Notes */}
              <div>
                <label className={labelCls}>{t.projectInfo.notes}</label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={3}
                  className={`${inputCls} resize-none`}
                  placeholder={t.projectInfo.notesPlaceholder}
                  spellCheck={false}
                />
              </div>

              {/* Action Buttons */}
              <div className={`flex justify-end gap-2 pt-4 border-t ${L ? "border-black/[0.09]" : "border-white/[0.09]"}`}>
                <button
                  type="button"
                  onClick={onClose}
                  className={`h-8 px-3 rounded-md text-xs font-medium transition-colors ${
                    L ? "text-[#4b5563] hover:bg-black/[0.04]" : "text-[#c9ced6] hover:bg-white/[0.05]"
                  }`}
                >
                  {t.common.close}
                </button>
                <button
                  type="submit"
                  className="h-8 px-3 rounded-md text-xs font-medium bg-[#e03e2d] hover:bg-[#c93324] text-white transition-colors"
                >
                  {t.common.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}

// Le dashboard suit le même système de thèmes que l'éditeur (défaut / clair /
// OLED) — le provider vit ici, le contenu consomme useTheme.
export default function DashboardPage() {
  return (
    <ThemeProvider scope="dashboard">
      <ZedGradientDefs />
      <DashboardContent />
    </ThemeProvider>
  );
}

function DashboardContent() {
  const [files, setFiles] = useState<File[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Affichage du dashboard réduit à 90 % (zoom natif webview — les vh
  // suivent, pas de trou en bas). Rendu à 100 % en quittant l'écran.
  // Vrai dès que la page est défilée : pilote l'apparition du voile derrière
  // l'en-tête fixe (voir plus bas).
  const [isScrolled, setIsScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Zoom du dashboard : 90 % à l'origine, réglable depuis la barre de titre
  // et mémorisé d'une session à l'autre, mêmes règles que l'éditeur (pas de
  // 5 %, valeur libre à la saisie, 50 à 100 %).
  const [dashboardZoom, setDashboardZoom] = useState<number>(() => storedDashboardZoomPercent());
  const clampZoom = (value: number) =>
    Math.min(APP_MAX_ZOOM_PERCENT, Math.max(APP_MIN_ZOOM_PERCENT, Math.round(value)));
  const changeZoom = (delta: number) => setDashboardZoom((z) => clampZoom(z + delta));
  useEffect(() => {
    try {
      localStorage.setItem("zedsuite-dashboard-zoom", String(dashboardZoom));
    } catch {
      // stockage indisponible : le zoom vaut pour la session
    }
    setAppZoom(dashboardZoom / 100);
  }, [dashboardZoom]);

  // Plafond de zoom, comme dans l'éditeur : quand l'écran est trop petit
  // pour tout afficher, le zoom RÉGLÉ redescend par pas de 5 jusqu'à ce que
  // la page tienne en largeur (jamais sous le plancher). Il ne remonte pas
  // tout seul quand la fenêtre est ré-agrandie, c'est le bouton + qui le
  // remonte — même règle que l'éditeur.
  //
  // L'éditeur compare la largeur de la fenêtre à une constante, la largeur
  // minimale de sa barre d'outils. Le dashboard n'en a pas : il se réagence,
  // et ce qui déborde dépend du contenu (longueur des noms de projets,
  // langue des boutons). On mesure donc le débordement réel plutôt que de
  // poser un nombre qui serait faux ailleurs.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const fit = () => {
      const root = document.documentElement;
      // 8 px de marge : en dessous c'est un arrondi de rendu, pas un
      // débordement visible.
      if (root.scrollWidth - root.clientWidth > 8) {
        setDashboardZoom((z) => (z > APP_MIN_ZOOM_PERCENT ? clampZoom(z - 5) : z));
      }
    };
    const raf = requestAnimationFrame(fit);
    window.addEventListener("resize", fit);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", fit);
    };
  }, [dashboardZoom, files.length]);

  useEffect(() => {
    // Même taille minimale que l'éditeur (barre d'outils + liste des maps
    // au zoom le plus bas) pour que la fenêtre ne change pas de contrainte
    // d'une page à l'autre.
    setAppMinWidth(editorFloorLogicalWidth(), 1);
    return () => {
      setAppZoom(1);
    };
  }, []);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [isClosingUploadModal, setIsClosingUploadModal] = useState(false);
  const [selectedFileInfo, setSelectedFileInfo] = useState<File | null>(null);
  const [isClosingProjectInfo, setIsClosingProjectInfo] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  // Nombre de projets par page : gardé tant que l'app est ouverte
  // (sessionStorage survit aux allers-retours éditeur/paramètres et
  // repart à 7 à la prochaine ouverture de l'app).
  const [itemsPerPage, setItemsPerPageState] = useState(() => {
    if (typeof window === "undefined") return 7;
    try {
      const saved = parseInt(sessionStorage.getItem("zedsuite-dashboard-per-page") || "", 10);
      return [7, 10, 20, 50, 100].includes(saved) ? saved : 7;
    } catch {
      return 7;
    }
  });
  const setItemsPerPage = (n: number) => {
    setItemsPerPageState(n);
    try {
      sessionStorage.setItem("zedsuite-dashboard-per-page", String(n));
    } catch {
      // stockage indisponible : on garde seulement l'état en mémoire
    }
  };
  const [currentPage, setCurrentPage] = useState(1);
  const [pageTransition, setPageTransition] = useState(false);
  // Poids total du dossier projets (tous projets, toutes versions)
  const [projectsSize, setProjectsSize] = useState<number | null>(null);
  const [versionCounts, setVersionCounts] = useState<Record<string, number>>({});
  const [showDeleteConfirmModal, setShowDeleteConfirmModal] = useState(false);
  const [isClosingDeleteConfirmModal, setIsClosingDeleteConfirmModal] = useState(false);
  const [fileToDelete, setFileToDelete] = useState<File | null>(null);
  const [showAbout, setShowAbout] = useState(false);
  // Feuille de route publique (ROADMAP.md), même style que la fenêtre info
  const [showRoadmap, setShowRoadmap] = useState(false);
  // Version réelle de l'app (tauri.conf.json) : le texte était figé à v1.0.0
  // Repli : la version du package.json (figée au build) si l'API Tauri ne répond pas
  const [appVersion, setAppVersion] = useState<string>(String((packageJson as { version?: string }).version || ""));
  useEffect(() => {
    void import("@tauri-apps/api/app")
      .then(({ getVersion }) => getVersion().then((v) => { if (v) setAppVersion(v); }).catch(() => undefined))
      .catch(() => undefined);
  }, []);
  const [powerFile, setPowerFile] = useState<File | null>(null);
  const router = useRouter();
  const { toast } = useToast();
  const { t, language } = useI18n();

  const handleUploadClick = () => {
    setShowUploadModal(true);
  };
  const { settings, updateSettings, saveSettings } = useSettings();
  const { theme } = useTheme();

  // Fond d'écran (réglage + thème + image personnalisée) : logique partagée
  // avec la page Paramètres (components/dashboard-background)
  const { wallpaper, isLight, pageBg, customWallpaper } = useDashboardWallpaper(settings.dashboardWallpaper, theme);
  // Image personnalisée sur thème sombre : les surfaces translucides se
  // noient dans une photo claire → tuiles et recherche un peu plus opaques,
  // en gardant l'image visible derrière comme sur le thème clair (bg-white/60)
  const onCustomDark = wallpaper === "custom" && !isLight;
  // Image personnalisée sur thème clair : boutons du haut, pagination et
  // sélecteur du bas en noir (pas de pastille, sur demande)
  const onCustomLight = wallpaper === "custom" && isLight;
  const paginationText = onCustomLight ? "text-slate-900" : "text-slate-700";
  // Image personnalisée : les gris se perdent sur une photo → tous les textes
  // secondaires (dates, HW/SW, client, « Versions : », pagination, compteur)
  // et les icônes en blanc sur thème sombre, en noir sur thème clair
  const subText = onCustomDark ? "text-white" : onCustomLight ? "text-slate-900" : null;
  const darkIcon = onCustomDark ? "text-white hover:text-white hover:bg-white/10" : "text-slate-400 hover:text-white hover:bg-white/10";

  useEffect(() => {
    loadDashboardData();
  }, []);

  const handleCloseUploadModal = () => {
    setIsClosingUploadModal(true);
    setTimeout(() => {
      setShowUploadModal(false);
      setIsClosingUploadModal(false);
    }, 200);
  };

  const handleCloseProjectInfo = () => {
    setIsClosingProjectInfo(true);
    setTimeout(() => {
      setSelectedFileInfo(null);
      setIsClosingProjectInfo(false);
    }, 200);
  };

  const loadDashboardData = async () => {
    try {
      // Read all projects from the local store (app data directory)
      const filesData = await store.listFiles();
      setFiles(filesData);
      store.projectsDirSize().then(setProjectsSize).catch(() => setProjectsSize(null));

      // Get version counts for each file
      const counts: Record<string, number> = {};
      for (const file of filesData) {
        try {
          const versions = await store.listVersions(file.id);
          counts[file.id] = versions.length || 1;
        } catch (err) {
          console.error(`Failed to fetch version count for file ${file.id}:`, err);
          counts[file.id] = 1; // Default to 1 if error
        }
      }
      setVersionCounts(counts);
    } catch (error: any) {
      console.error("Error loading dashboard:", error);
      toast({
        title: t.dashboard.error,
        description: t.dashboard.unableToLoadDashboard,
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleOpenProject = async (file: File) => {
    try {
      setIsLoading(true);

      // Récupérer les versions du fichier (les plus récentes d'abord)
      const versionItems = [...(await store.listVersions(file.id))].sort(
        (a, b) => (b.created > a.created ? 1 : -1)
      );

      const versions = versionItems.map((v: any) => ({
        id: v.id,
        fileId: v.file,
        name: v.name,
        isCurrent: v.is_current,
        baseVersionId: v.base_version || null,
        createdAt: v.created,
      }));

      const currentVersion = versions.find(v => v.isCurrent);

      // Note: We don't load file_data here anymore - the editor page will load it from PocketBase
      // This avoids QuotaExceededError since binary data (1-2MB) exceeds sessionStorage limits

      // Parser detection_data si c'est une chaîne JSON
      let detectionResults = { maps: [], total_maps: 0, processing_time_ms: 0 };
      if (file.detection_data) {
        try {
          detectionResults = typeof file.detection_data === 'string'
            ? JSON.parse(file.detection_data)
            : file.detection_data;
        } catch (err) {
          console.error("Failed to parse detection_data:", err);
        }
      }

      // Stocker les métadonnées du projet dans sessionStorage (SANS file_data pour éviter QuotaExceededError)
      // file_data sera chargé par l'éditeur via /api/versioning/file-data/[fileId]
      sessionStorage.setItem("currentProject", JSON.stringify({
        project_name: file.project_name || file.file_name,
        file_name: file.original_name,
        original_name: file.original_name,
        // Note: file_data is NOT stored here - it will be loaded from PocketBase in the editor
        file_size: file.file_size,
        ecu_type: file.ecu_type,
        vehicle_brand: file.vehicle_brand,
        vehicle_model: file.vehicle_model,
        engine_type: file.engine_type,
        transmission_type: file.transmission_type,
        year: file.year,
        power: file.power,
        customer: file.customer,
        stage: file.stage,
        notes: file.notes,
        hardware_version: file.hardware_version,
        software_version: file.software_version,
        maps_source: file.maps_source,
        byte_order: file.byte_order,
        created: file.created,
        detectionResults: detectionResults,
        fileId: file.id,
        currentVersionId: currentVersion?.id || null,
        versions: versions,
      }));

      // Rediriger vers l'éditeur
      router.push(`/editor?project=${encodeURIComponent(file.file_name)}`);
      // Ne pas désactiver isLoading ici pour éviter le flash de retour au dashboard
    } catch (error: any) {
      console.error("Error opening project:", error);
      setIsLoading(false); // Désactiver seulement en cas d'erreur
      toast({
        title: t.dashboard.error,
        description: t.dashboard.unableToOpenProject,
        variant: "destructive",
      });
    }
  };

  const handleDeleteProject = (file: File, e: React.MouseEvent) => {
    e.stopPropagation();
    setFileToDelete(file);
    setShowDeleteConfirmModal(true);
  };

  const handleCloseDeleteConfirmModal = () => {
    setIsClosingDeleteConfirmModal(true);
    setTimeout(() => {
      setShowDeleteConfirmModal(false);
      setIsClosingDeleteConfirmModal(false);
      setFileToDelete(null);
    }, 200);
  };

  const handleConfirmDelete = async () => {
    if (!fileToDelete) return;

    try {
      setIsLoading(true);
      handleCloseDeleteConfirmModal();

      // Supprimer le dossier projet complet (binaire, versions, éditions)
      await store.deleteFile(fileToDelete.id);

      toast({
        title: t.dashboard.projectDeleted,
        description: t.dashboard.projectDeletedDescription,
      });

      // Recharger la liste des fichiers
      await loadDashboardData();
    } catch (error: any) {
      console.error("Error deleting project:", error);
      toast({
        title: t.dashboard.error,
        description: t.dashboard.unableToDeleteProject,
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  // Filter files based on search query
  const filteredFiles = files.filter((file) => {
    if (!searchQuery.trim()) return true;

    const query = searchQuery.toLowerCase();
    return (
      file.project_name?.toLowerCase().includes(query) ||
      file.original_name?.toLowerCase().includes(query) ||
      file.hardware_version?.toLowerCase().includes(query) ||
      file.software_version?.toLowerCase().includes(query) ||
      file.ecu_type?.toLowerCase().includes(query) ||
      file.vehicle_brand?.toLowerCase().includes(query) ||
      file.vehicle_model?.toLowerCase().includes(query) ||
      file.engine_type?.toLowerCase().includes(query) ||
      file.customer?.toLowerCase().includes(query) ||
      file.stage?.toLowerCase().includes(query) ||
      file.year?.toLowerCase().includes(query)
    );
  });

  // Calculate pagination
  const totalPages = Math.ceil(filteredFiles.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const paginatedFiles = filteredFiles.slice(startIndex, endIndex);

  // Reset to page 1 when search query or items per page changes
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, itemsPerPage]);

  // Handle page change with animation
  const handlePageChange = (newPage: number) => {
    if (newPage === currentPage) return;
    setPageTransition(true);
    setTimeout(() => {
      setCurrentPage(newPage);
      setPageTransition(false);
    }, 150);
  };

  const handleSaveProjectInfo = async (updatedInfo: Partial<File>) => {
    if (!selectedFileInfo) return;

    try {
      setIsLoading(true);

      // Mettre à jour uniquement les champs modifiables
      await store.updateFile(selectedFileInfo.id, {
        project_name: updatedInfo.project_name,
        vehicle_brand: updatedInfo.vehicle_brand,
        vehicle_model: updatedInfo.vehicle_model,
        engine_type: updatedInfo.engine_type,
        transmission_type: updatedInfo.transmission_type,
        year: updatedInfo.year,
        power: updatedInfo.power,
        customer: updatedInfo.customer,
        stage: updatedInfo.stage,
        notes: updatedInfo.notes,
      });

      toast({
        title: t.dashboard.infoSaved,
        description: t.dashboard.infoSavedDescription,
      });

      // Fermer le modal avec animation et recharger les données
      handleCloseProjectInfo();
      await loadDashboardData();
    } catch (error: any) {
      console.error("Error updating project info:", error);
      toast({
        title: t.dashboard.error,
        description: t.dashboard.unableToSaveInfo,
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: pageBg }}>
        <div className="flex flex-col items-center gap-4">
          <div className={`loader loader-lg${theme === "light" ? " loader-light" : ""}`} />
          <p className={theme === "light" ? "text-slate-500" : "text-slate-400"}>{t.dashboard.loading}</p>
        </div>
      </div>
    );
  }

  return (
    // overflow-x: clip (et non hidden) : hidden ferait de cette div le
    // conteneur de référence du sticky de l'en-tête, qui ne collerait
    // jamais — clip coupe le débordement sans créer de contexte de scroll
    <div className="min-h-screen relative" style={{ backgroundColor: pageBg, overflowX: 'clip' }}>
      <DashboardBackground wallpaper={wallpaper} theme={theme} isLight={isLight} customWallpaper={customWallpaper} />

      {/* Zone fixe au-dessus des tuiles : barre fenêtre + titre/recherche/
          upload. Reste en place au défilement ; les tuiles disparaissent en
          fondu derrière (verre + masque dégradé). */}
      <div className="sticky top-0 z-[60]">
        {/* Le voile n'apparaît qu'une fois la page défilée : au repos il
            masquerait le fond d'écran (halos), qui doit courir jusqu'en
            haut de la fenêtre. */}
        <div
          aria-hidden
          className="absolute inset-x-0 top-0 -bottom-8 pointer-events-none transition-opacity duration-200"
          style={{
            opacity: isScrolled ? 1 : 0,
            background: isLight
              ? 'linear-gradient(to bottom, rgba(244,246,250,0.92) 0%, rgba(244,246,250,0.82) 70%, rgba(244,246,250,0) 100%)'
              : 'linear-gradient(to bottom, rgba(9,11,17,0.92) 0%, rgba(9,11,17,0.82) 70%, rgba(9,11,17,0) 100%)',
            backdropFilter: isScrolled ? 'blur(10px)' : 'none',
            WebkitBackdropFilter: isScrolled ? 'blur(10px)' : 'none',
            maskImage: 'linear-gradient(to bottom, black 70%, transparent 100%)',
            WebkitMaskImage: 'linear-gradient(to bottom, black 70%, transparent 100%)',
          }}
        />

      {/* Header — frameless-window title bar, fully transparent so it reads
          as part of the dashboard (no distinct background or border) */}
      <header data-tauri-drag-region className="relative z-[60]" style={{ animation: 'slideInFromTop 0.6s ease-out' }}>
        <div data-tauri-drag-region className="pl-4 pr-2 pt-1 pb-1">
          <div data-tauri-drag-region className="flex items-start justify-between">
            {/* Wordmark centré dans la fenêtre sur toutes les plateformes
                (demande du 09/09 : même interface partout). Sur macOS cela le
                tient aussi à l'écart des feux de la fenêtre. */}
            <div
              data-tauri-drag-region
              className="absolute left-1/2 top-3 -translate-x-1/2 select-none pointer-events-none"
            >
              {/* Même wordmark que l'éditeur : « Zed » en dégradé + BETA */}
              <div data-tauri-drag-region className="relative inline-block select-none">
                <h1 data-tauri-drag-region className="text-[15px] font-semibold tracking-tight">
                  <span className={isLight ? 'text-[#d63626]' : 'text-[#e03e2d]'}>Zed</span><span className={isLight ? 'text-slate-900' : 'text-[#f1f3f5]'}>Suite</span>
                </h1>
              </div>
            </div>

            {/* Single row: app buttons (help, settings) then a hairline, then
                the window controls.
                flex-shrink-0 : réduire/agrandir/fermer restent toujours
                visibles quand la fenêtre rétrécit (c'est le wordmark à gauche
                qui se comprime). */}
            <div className="flex items-center pt-1 flex-shrink-0 ml-auto">
              {/* Zoom de l'écran : la pastille de la barre d'outils de
                  l'éditeur, à l'identique */}
              <ZoomControl
                percent={dashboardZoom}
                onStep={changeZoom}
                onSet={(v) => setDashboardZoom(clampZoom(v))}
                className="mr-1.5"
              />
              <button
                onClick={() => setShowAbout(true)}
                className={`h-8 w-10 flex items-center justify-center rounded-md transition-colors ${isLight ? (onCustomLight ? 'text-slate-900 hover:text-black hover:bg-black/10' : 'text-slate-500 hover:text-black hover:bg-black/10') : darkIcon}`}
                title="Help"
              >
                <HelpCircle className="w-4 h-4" />
              </button>
              <button
                onClick={() => setShowRoadmap(true)}
                className={`h-8 w-10 flex items-center justify-center rounded-md transition-colors ${isLight ? (onCustomLight ? 'text-slate-900 hover:text-black hover:bg-black/10' : 'text-slate-500 hover:text-black hover:bg-black/10') : darkIcon}`}
                title={t.appInfo.roadmapTitle}
              >
                <ClipboardList className="w-4 h-4" />
              </button>
              <button
                onClick={() => router.push('/settings')}
                className={`h-8 w-10 flex items-center justify-center rounded-md transition-colors ${isLight ? (onCustomLight ? 'text-slate-900 hover:text-black hover:bg-black/10' : 'text-slate-500 hover:text-black hover:bg-black/10') : darkIcon}`}
                title={t.userMenu.settings}
              >
                <Settings className="w-4 h-4" />
              </button>
              {!isMacOS() && (
                <>
                  <div className="w-px h-4 bg-white/[0.12] mx-1.5" />
                  <WindowControls strong={onCustomLight || onCustomDark} />
                </>
              )}
            </div>
          </div>
        </div>
      </header>

        {/* Rangée titre / recherche / upload — fixe avec la barre fenêtre */}
        <div className="relative container mx-auto px-4 pt-3 pb-4">
          {/* Trois colonnes : titre à gauche, RECHERCHE AU CENTRE DE LA
              FENÊTRE comme le wordmark, bouton d'import à droite. En
              justify-between la recherche se plaçait entre les deux blocs,
              donc jamais au milieu, et sa position bougeait avec la longueur
              du titre et la langue du bouton. Sous 640 px les trois blocs
              s'empilent. */}
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-center gap-4">
            <div className="flex items-baseline gap-3">
              <h3 className={`text-lg font-semibold tracking-tight ${subText ?? (isLight ? 'text-slate-900' : 'text-[#f1f3f5]')}`}>{t.dashboard.recentFiles}</h3>
              <span className={`text-xs tabular-nums ${subText ?? (isLight ? 'text-slate-600' : 'text-[#98a0ae]')}`}>{filteredFiles.length}</span>
              {projectsSize !== null && (
                <span className={`inline-flex items-center gap-1 text-xs tabular-nums ${subText ?? (isLight ? 'text-slate-500' : 'text-[#6b7280]')}`}>
                  <HardDrive className="w-3 h-3" />
                  {formatBytes(projectsSize, language)}
                </span>
              )}
            </div>

            {/* Search Bar — colonne du milieu, centrée dans la fenêtre */}
            <div className="relative w-full sm:w-80 sm:justify-self-center">
              <Search className={`absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 ${isLight ? 'text-slate-600' : 'text-slate-500'}`} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.dashboard.searchPlaceholder}
                // Thème clair : fond blanc quasi opaque + placeholder foncé, sinon
                // le texte se noyait sur un fond d'écran personnalisé sombre
                className={`w-full pl-10 pr-4 py-2 rounded-lg text-sm focus:outline-none focus:ring-0 transition-colors ${isLight ? 'bg-white/80 border border-black/15 text-slate-900 placeholder:text-slate-600 focus:border-black/30' : onCustomDark ? 'bg-[#0d1017]/45 border border-white/20 text-white placeholder:text-slate-300 focus:border-white/40' : 'bg-white/[0.04] border border-white/10 text-white placeholder:text-slate-500 focus:border-white/25'}`}
                spellCheck={false}
              />
            </div>

            <Button
              onClick={handleUploadClick}
              className="sm:justify-self-end h-9 px-4 rounded-md bg-[#e03e2d] hover:bg-[#c93324] text-white font-medium text-sm shadow-none transition-colors"
            >
              <Plus className="w-4 h-4 mr-2" />
              <span>{t.dashboard.newProject}</span>
            </Button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="relative z-10 container mx-auto px-4 pb-8 pt-2">
        {/* Recent projects — vehicle-style card grid (Autotuner-inspired) */}
        <div style={{ animation: 'slideInFromBottom 0.5s ease-out 0.2s backwards' }}>
          {files.length === 0 ? (
            <div className={`py-20 flex flex-col items-center text-center rounded-md border border-dashed ${isLight ? 'border-black/[0.12]' : 'border-white/[0.10]'}`}>
              <div className={`w-10 h-10 rounded-md border flex items-center justify-center mb-3 ${isLight ? 'border-black/10 bg-black/[0.03] text-[#4b5563]' : 'border-white/10 bg-white/[0.03] text-[#98a0ae]'}`}>
                <FileText className="w-5 h-5" />
              </div>
              <h4 className={`text-sm font-medium mb-1 ${isLight ? 'text-[#111827]' : 'text-[#f1f3f5]'}`}>{t.dashboard.noFiles}</h4>
              <p className={`text-xs ${isLight ? 'text-[#6b7280]' : 'text-[#98a0ae]'}`}>{t.dashboard.startUpload}</p>
            </div>
          ) : filteredFiles.length === 0 ? (
            <div className={`py-20 flex flex-col items-center text-center rounded-md border border-dashed ${isLight ? 'border-black/[0.12]' : 'border-white/[0.10]'}`}>
              <div className={`w-10 h-10 rounded-md border flex items-center justify-center mb-3 ${isLight ? 'border-black/10 bg-black/[0.03] text-[#4b5563]' : 'border-white/10 bg-white/[0.03] text-[#98a0ae]'}`}>
                <Search className="w-5 h-5" />
              </div>
              <h4 className={`text-sm font-medium mb-1 ${isLight ? 'text-[#111827]' : 'text-[#f1f3f5]'}`}>{t.dashboard.noResults}</h4>
              <p className={`text-xs ${isLight ? 'text-[#6b7280]' : 'text-[#98a0ae]'}`}>{t.dashboard.noMatchingFiles} "{searchQuery}"</p>
            </div>
          ) : (
            <>
              <div
                className={`rounded-md border overflow-hidden divide-y transition-all duration-150 ${
                  isLight
                    ? 'bg-white border-black/[0.09] divide-black/[0.06]'
                    : onCustomDark
                      ? 'bg-[#101217]/85 border-white/[0.12] divide-white/[0.07]'
                      : 'bg-[#14161b] border-white/[0.08] divide-white/[0.06]'
                } ${pageTransition ? 'opacity-0 translate-y-1' : 'opacity-100 translate-y-0'}`}
              >
                {/* Column header row */}
                <div className={`hidden md:grid md:grid-cols-[minmax(0,2fr)_110px_130px_minmax(0,1.4fr)_86px_136px] items-center gap-4 px-4 h-9 text-[11px] font-medium ${isLight ? 'bg-black/[0.025] text-[#6b7280]' : 'bg-[#101216] text-[#7c8494]'}`}>
                  <span>Project</span>
                  <span>ECU</span>
                  <span>Vehicle</span>
                  <span>Hardware / Software</span>
                  <span className="text-right">Versions</span>
                  <span className="text-right">Actions</span>
                </div>

                {paginatedFiles.map((file) => {
                  const iconStyles = getStageIconStyles(file.stage, isLight);
                  return (
                    <div
                      key={file.id}
                      className={`group grid grid-cols-1 md:grid-cols-[minmax(0,2fr)_110px_130px_minmax(0,1.4fr)_86px_136px] items-center gap-3 md:gap-4 px-4 py-3 transition-colors cursor-pointer ${
                        isLight
                          ? 'hover:bg-black/[0.03]'
                          : 'hover:bg-[#1a1d24]'
                      }`}
                      onClick={() => handleOpenProject(file)}
                    >
                      {/* Project name + date + stage mark */}
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={`w-8 h-8 rounded flex-shrink-0 ${iconStyles.background} flex items-center justify-center border ${iconStyles.border}`}>
                          {iconStyles.stageNumber ? (
                            <span className="text-[11px] font-semibold tracking-tight tabular-nums">
                              <span className={isLight ? "text-slate-900" : "text-white"}>S</span>
                              <span className={iconStyles.numberColor}>{iconStyles.stageNumber}</span>
                            </span>
                          ) : (
                            <ZedFileIcon className="w-4 h-4" barColor={isLight ? "#334155" : "#d1d5db"} />
                          )}
                        </div>
                        <div className="min-w-0">
                          <h4 className={`text-sm font-medium truncate ${isLight ? 'text-slate-900' : 'text-[#f1f3f5]'}`} title={file.project_name || file.original_name}>
                            {file.project_name || file.original_name}
                          </h4>
                          <p className={`text-[11px] tabular-nums ${subText ?? (isLight ? 'text-slate-500' : 'text-[#7c8494]')}`}>
                            {new Date(file.created).toLocaleDateString("fr-FR")}
                            {file.customer ? `  ${file.customer}` : ''}
                          </p>
                        </div>
                      </div>

                      {/* ECU */}
                      <div className="flex items-center">
                        {file.ecu_type ? (
                          <span className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium font-mono tabular-nums ${
                            isLight
                              ? 'bg-black/[0.04] text-[#374151] border border-black/[0.10]'
                              : 'bg-white/[0.05] text-[#c9ced6] border border-white/[0.10]'
                          }`}>
                            {file.ecu_type}
                          </span>
                        ) : (
                          <span className={`text-xs ${isLight ? 'text-slate-400' : 'text-[#525866]'}`}>—</span>
                        )}
                      </div>

                      {/* Vehicle */}
                      <div className={`text-xs truncate ${subText ?? (isLight ? 'text-slate-700' : 'text-[#b6bcc8]')}`}>
                        {[file.vehicle_brand, file.year].filter(Boolean).join(" ") || "—"}
                      </div>

                      {/* HW / SW */}
                      <div className={`text-[11px] font-mono tabular-nums truncate ${subText ?? (isLight ? 'text-slate-600' : 'text-[#98a0ae]')}`}>
                        {file.hardware_version || file.software_version
                          ? `${file.hardware_version ?? "—"} / ${file.software_version ?? "—"}`
                          : "—"}
                      </div>

                      {/* Versions */}
                      <div className={`text-xs tabular-nums md:text-right ${subText ?? (isLight ? 'text-slate-700' : 'text-[#cbd0da]')}`}>
                        {versionCounts[file.id] || 1}
                      </div>

                      {/* Actions */}
                      <div className="flex items-center md:justify-end gap-0.5 flex-shrink-0 opacity-75 group-hover:opacity-100 transition-opacity">
                        <button
                          className={`h-7 w-7 rounded flex items-center justify-center transition-colors ${isLight ? 'text-slate-500 hover:text-[#b82c1e] hover:bg-[#e03e2d]/[0.08]' : 'text-[#8b93a2] hover:text-[#f06a5a] hover:bg-[#e03e2d]/12'}`}
                          title={t.dashboard.powerTitle}
                          onClick={(e) => {
                            e.stopPropagation();
                            setPowerFile(file);
                          }}
                        >
                          <Gauge className="w-3.5 h-3.5" />
                        </button>
                        <button
                          className={`h-7 w-7 rounded flex items-center justify-center transition-colors ${isLight ? 'text-slate-500 hover:text-slate-900 hover:bg-black/[0.06]' : 'text-[#8b93a2] hover:text-white hover:bg-white/[0.08]'}`}
                          title={t.dashboard.openFolder}
                          onClick={(e) => {
                            e.stopPropagation();
                            store.openProjectDir(file.id).catch(() => {});
                          }}
                        >
                          <FolderOpen className="w-3.5 h-3.5" />
                        </button>
                        <button
                          className={`h-7 w-7 rounded flex items-center justify-center transition-colors ${isLight ? 'text-slate-400 hover:text-[#b82c1e] hover:bg-[#e03e2d]/[0.08]' : 'text-[#8b93a2] hover:text-[#f06a5a] hover:bg-[#e03e2d]/12'}`}
                          title={t.dashboard.delete}
                          onClick={(e) => handleDeleteProject(file, e)}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          className={`h-7 w-7 rounded flex items-center justify-center transition-colors ${isLight ? 'text-slate-500 hover:text-slate-900 hover:bg-black/[0.06]' : 'text-[#8b93a2] hover:text-white hover:bg-white/[0.08]'}`}
                          title={t.projectInfo?.title || "Project info"}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedFileInfo(file);
                          }}
                        >
                          <MoreVertical className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Pagination (only shown when needed) */}
              {(totalPages > 1 || filteredFiles.length > itemsPerPage) && (
                <div className="flex items-center justify-between mt-6">
                  <div className="flex-1" />

                  {totalPages > 1 && (
                    <div className="flex items-center justify-center gap-2">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handlePageChange(Math.max(1, currentPage - 1))}
                        disabled={currentPage === 1}
                        className={isLight
                          ? `${paginationText} hover:text-black hover:bg-black/10 disabled:opacity-50 disabled:cursor-not-allowed`
                          : `${onCustomDark ? 'text-white' : 'text-slate-400'} hover:text-white hover:bg-white/10 disabled:opacity-50 disabled:cursor-not-allowed`}
                      >
                        {t.dashboard.previous}
                      </Button>

                      <div className="flex items-center gap-1">
                        {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                          <Button
                            key={page}
                            size="sm"
                            variant="ghost"
                            onClick={() => handlePageChange(page)}
                            className={`w-8 h-8 p-0 ${
                              currentPage === page
                                ? 'bg-[#e03e2d] text-white'
                                : (isLight ? `${paginationText} hover:text-black hover:bg-black/10` : `${onCustomDark ? 'text-white' : 'text-slate-400'} hover:text-white hover:bg-white/5`)
                            }`}
                          >
                            {page}
                          </Button>
                        ))}
                      </div>

                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handlePageChange(Math.min(totalPages, currentPage + 1))}
                        disabled={currentPage === totalPages}
                        className={isLight
                          ? `${paginationText} hover:text-black hover:bg-black/10 disabled:opacity-50 disabled:cursor-not-allowed`
                          : `${onCustomDark ? 'text-white' : 'text-slate-400'} hover:text-white hover:bg-white/10 disabled:opacity-50 disabled:cursor-not-allowed`}
                      >
                        {t.dashboard.next}
                      </Button>
                    </div>
                  )}

                  {/* Items per page selector */}
                  <div className="flex items-center gap-2 flex-1 justify-end">
                    <span className={`text-sm ${isLight ? paginationText : (onCustomDark ? 'text-white' : 'text-slate-400')}`}>{t.dashboard.show}:</span>
                    <StyledSelect
                      appearance="auto"
                      value={String(itemsPerPage)}
                      onChange={(v) => setItemsPerPage(Number(v))}
                      minWidth={70}
                      options={[
                        { value: "7", label: "7" },
                        { value: "10", label: "10" },
                        { value: "20", label: "20" },
                        { value: "50", label: "50" },
                        { value: "100", label: "100" },
                      ]}
                    />
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </main>

      {/* Upload Modal */}
      {showUploadModal && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center backdrop-blur-sm"
          style={{
            backgroundColor: '#000000a2',
            animation: isClosingUploadModal ? 'backdropFadeOut 0.2s ease-out forwards' : 'backdropFadeIn 0.2s ease-out forwards'
          }}
          // Ne se ferme JAMAIS au clic sur le fond — uniquement via les boutons
          onClick={(e) => e.stopPropagation()}
        >
          <div
            className="relative w-full max-w-4xl max-h-[95vh] overflow-y-auto upload-scroll"
            style={{
              animation: isClosingUploadModal ? 'modalCollapse 0.2s ease-out forwards' : 'modalExpand 0.2s ease-out forwards'
            }}
          >
            {/* Close button */}
            <button
              onClick={handleCloseUploadModal}
              className={`absolute top-4 right-4 z-10 p-2 rounded-lg transition-colors ${isLight ? 'hover:bg-black/5' : 'hover:bg-white/5'}`}
              style={{ color: isLight ? 'rgba(0, 0, 0, 0.6)' : 'rgba(255, 255, 255, 0.6)' }}
            >
              <X className="w-5 h-5" />
            </button>

            {/* ProjectCreator component */}
            <ProjectCreator
              onProjectCreated={(projectName) => {
                handleCloseUploadModal();
                loadDashboardData(); // Recharger la liste des fichiers
              }}
            />
          </div>
        </div>
      )}

      {/* Project Info Modal */}
      {selectedFileInfo && (
        <ProjectInfoEditModal
          file={selectedFileInfo}
          onClose={handleCloseProjectInfo}
          onSave={handleSaveProjectInfo}
          isClosing={isClosingProjectInfo}
          t={t}
        />
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteConfirmModal && fileToDelete && (
        <div
          className="fixed inset-0 flex items-center justify-center backdrop-blur-sm z-[100]"
          style={{
            backgroundColor: '#000000a2',
            animation: isClosingDeleteConfirmModal ? 'fadeOut 0.2s ease-out forwards' : 'fadeIn 0.2s ease-out forwards'
          }}
          onClick={handleCloseDeleteConfirmModal}
        >
          <div
            className={`w-full max-w-sm mx-4 border rounded-lg ${isLight ? "border-black/[0.09]" : "border-white/[0.09]"}`}
            style={{
              ...(isLight ? MODAL_GLASS_LIGHT : MODAL_GLASS),
              animation: isClosingDeleteConfirmModal ? 'scaleOut 0.2s ease-out forwards' : 'scaleIn 0.2s ease-out forwards'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={`flex items-center gap-3 px-5 py-4 border-b ${isLight ? "border-black/[0.09]" : "border-white/[0.09]"}`}>
              <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md border ${isLight ? "border-[#d63626]/25 bg-[#d63626]/[0.06] text-[#b82c1e]" : "border-[#e03e2d]/30 bg-[#e03e2d]/[0.12] text-[#f06a5a]"}`}>
                <AlertTriangle className="h-4 w-4" />
              </div>
              <h3 className={`text-sm font-semibold tracking-tight ${isLight ? 'text-[#111827]' : 'text-[#f1f3f5]'}`}>
                {t.dashboard.deleteConfirmTitle}
              </h3>
            </div>
            <div className="px-5 py-4">
              <p className={`text-xs leading-relaxed mb-1.5 ${isLight ? 'text-[#111827]' : 'text-[#f1f3f5]'}`}>
                {t.dashboard.confirmDelete} &quot;{(() => {
                  const name = fileToDelete.project_name || fileToDelete.original_name || "";
                  return name.length > 45 ? name.slice(0, 45) + "…" : name;
                })()}&quot; ?
              </p>
              <p className={`text-xs leading-relaxed ${isLight ? 'text-[#6b7280]' : 'text-[#98a0ae]'}`}>
                {t.dashboard.deleteWarning}
              </p>
            </div>
            <div className={`flex justify-end gap-2 px-5 py-3 border-t ${isLight ? "border-black/[0.09]" : "border-white/[0.09]"}`}>
              <button
                onClick={handleCloseDeleteConfirmModal}
                className={`h-8 px-3 rounded-md text-xs font-medium transition-colors ${isLight ? 'text-[#4b5563] hover:bg-black/[0.04]' : 'text-[#c9ced6] hover:bg-white/[0.05]'}`}
              >
                {t.dashboard.cancel}
              </button>
              <button
                onClick={handleConfirmDelete}
                className="h-8 px-3 rounded-md text-xs font-medium text-white bg-[#e03e2d] hover:bg-[#c93324] transition-colors"
              >
                {t.dashboard.delete}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Power Estimate Modal */}
      {powerFile && (
        <PowerEstimateModal file={powerFile} onClose={() => setPowerFile(null)} />
      )}

      <RoadmapModal
        open={showRoadmap}
        onClose={() => setShowRoadmap(false)}
        theme={theme}
        language={language}
        version={appVersion}
        labels={{
          title: t.appInfo.roadmapTitle,
          loading: t.appInfo.roadmapLoading,
          openOnGithub: t.appInfo.roadmapOpen,
          close: t.common?.close || "Close",
        }}
      />

      {/* Help / About Modal */}
      {showAbout && (() => {
        const L = isLight;
        const ink = L ? "text-[#111827]" : "text-[#f1f3f5]";
        const muted = L ? "text-[#4b5563]" : "text-[#98a0ae]";
        const hairline = L ? "border-black/[0.09]" : "border-white/[0.09]";
        const linkCls = `underline underline-offset-2 ${L ? "text-[#111827] hover:text-[#e03e2d]" : "text-[#f1f3f5] hover:text-[#f06a5a]"}`;
        return (
        <div
          className="fixed inset-0 flex items-center justify-center backdrop-blur-sm z-[100]"
          style={{ backgroundColor: '#000000a2', animation: 'fadeIn 0.2s ease-out forwards' }}
          onClick={() => setShowAbout(false)}
        >
          <div
            className={`w-full max-w-2xl mx-4 border rounded-lg max-h-[85vh] overflow-y-auto ${hairline}`}
            style={{ ...(theme === "light" ? MODAL_GLASS_LIGHT : MODAL_GLASS), animation: 'scaleIn 0.2s ease-out forwards' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={`flex items-center gap-3 px-5 py-4 border-b ${hairline}`}>
              <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md border ${L ? "border-black/10 bg-black/[0.04]" : "border-white/10 bg-white/[0.05]"}`}>
                <img src="/zedsuite-icon.svg" alt="" className="w-5 h-5 object-contain" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className={`text-base font-semibold leading-6 tracking-tight ${ink}`}>ZedSuite</h3>
                <p className={`text-xs ${muted}`}>{appVersion ? `v${appVersion}` : 'ZedSuite'} — Open source, GPL-3.0</p>
              </div>
              <button
                type="button"
                onClick={() => setShowAbout(false)}
                aria-label="Close"
                className={`p-1.5 rounded-md transition-colors ${L ? "text-[#6b7280] hover:bg-black/[0.05] hover:text-[#111827]" : "text-[#98a0ae] hover:bg-white/[0.05] hover:text-[#f1f3f5]"}`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 py-4">
              <p className={`text-xs leading-relaxed mb-4 ${muted}`}>{t.appInfo.intro}</p>
              <h4 className={`text-[11px] font-medium uppercase tracking-wider mb-2 ${muted}`}>{t.appInfo.whatYouCanDo}</h4>
              {/* La grille se remplit ligne par ligne : le dyno (feature4) est
                  rendu en dernier pour occuper le bas du groupe */}
              <div className={`text-xs grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 pb-4 border-b ${muted} ${hairline}`}>
                <p>• {t.appInfo.feature1}</p>
                <p>• {t.appInfo.feature2}</p>
                <p>• {t.appInfo.feature3}</p>
                <p>• {t.appInfo.feature5}</p>
                <p>• {t.appInfo.feature6}</p>
                <p>• {t.appInfo.feature7}</p>
                <p>• {t.appInfo.feature8}</p>
                <p>• {t.appInfo.feature4}</p>
              </div>
              <div className={`pt-4 pb-4 border-b ${hairline}`}>
                <p className={`text-xs font-medium mb-1 ${ink}`}>{t.appInfo.updatesTitle}</p>
                <p className={`text-xs leading-relaxed ${muted}`}>{t.appInfo.updatesText}</p>
                {/* Liste complète des mises à jour, avec le détail de chacune (sur demande) */}
                <p className={`text-xs mt-2 ${muted}`}>
                  {t.updateDialog.allReleases}{" "}
                  <button type="button" onClick={() => void openExternal(ZEDSUITE_RELEASES_URL)} className={linkCls}>github.com/LeZed97/ZedSuite/releases</button>
                </p>
              </div>
              <div className={`pt-4 text-xs leading-relaxed ${muted}`}>
                <p className={`text-xs font-medium mb-1 ${ink}`}>{t.appInfo.feedbackTitle}</p>
                <p>{t.appInfo.feedbackText}</p>
                <p className="mt-1.5">Source code: <button type="button" onClick={() => void openExternal(ZEDSUITE_REPO_URL)} className={linkCls}>github.com/LeZed97/ZedSuite</button></p>
              </div>
            </div>

            <div className={`flex items-center justify-between gap-3 px-5 py-3 border-t ${hairline}`}>
              <img
                src={theme === "light" ? "/zedperf-light.png" : "/zedperf-dark.png"}
                alt="ZedPerf"
                className="h-5 w-auto object-contain pointer-events-none select-none"
              />
              <button
                type="button"
                onClick={() => setShowAbout(false)}
                className="h-8 px-3 rounded-md text-xs font-medium text-white bg-[#e03e2d] hover:bg-[#c93324] transition-colors"
              >
                {t.common?.close || "Close"}
              </button>
            </div>
          </div>
        </div>
        );
      })()}

      <style jsx>{`
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes fadeOut {
          from { opacity: 1; }
          to { opacity: 0; }
        }
        @keyframes scaleIn {
          from { transform: scale(0.95); opacity: 0; }
          to { transform: scale(1); opacity: 1; }
        }
        @keyframes scaleOut {
          from { transform: scale(1); opacity: 1; }
          to { transform: scale(0.95); opacity: 0; }
        }
      `}</style>
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Check, RefreshCw } from "lucide-react";
import { useI18n } from "@/contexts/i18n-context";
import { useSettings, type UserSettings } from "@/contexts/settings-context";
import { ThemeProvider, useTheme, type Theme } from "@/contexts/theme-context";
import { MacTitlebarSpacer, WindowControls } from "@/components/window-controls";
import { StyledSelect } from "@/components/styled-select";
import { DashboardBackground, useDashboardWallpaper } from "@/components/dashboard-background";
import {
  checkForUpdate,
  isTauri,
  markUpdateCheckDone,
  UPDATE_AVAILABLE_EVENT,
} from "@/lib/update";
import { setAppZoom, setAppMinWidth, storedDashboardZoomPercent, editorFloorLogicalWidth } from "@/lib/webview-zoom";
import {
  clearCustomWallpaper,
  getCustomWallpaper,
  setCustomWallpaperFromFile,
} from "@/lib/custom-wallpaper";
import {
  clearReportLogo,
  getReportLogo,
  setReportLogoFromFile,
  subscribeReportLogo,
} from "@/lib/report-logo";

type Wallpaper = UserSettings["dashboardWallpaper"];

export default function SettingsPage() {
  return (
    // La page Paramètres s'affiche dans le thème du dashboard
    <ThemeProvider scope="dashboard">
      <SettingsContent />
    </ThemeProvider>
  );
}

function SettingsContent() {
  const router = useRouter();
  const { t, language } = useI18n();
  const { settings, updateSettings, saveSettings } = useSettings();
  // Thème du dashboard : provider monté (mise à jour immédiate de la page)
  const { theme: dashboardTheme, setTheme: setDashboardTheme } = useTheme();
  // Même fond que le dashboard (réglage utilisateur, image personnalisée comprise)
  const { wallpaper, isLight, pageBg, customWallpaper } = useDashboardWallpaper(settings.dashboardWallpaper, dashboardTheme);
  // Image personnalisée sur thème clair : bouton retour et contrôles de fenêtre en noir
  const onCustomLight = wallpaper === "custom" && isLight;
  const onCustomDark = wallpaper === "custom" && !isLight;

  // ── Application : version + vérification de mise à jour ──
  const [appVersion, setAppVersion] = useState("—");
  const [updateStatus, setUpdateStatus] = useState<
    "idle" | "checking" | "uptodate" | "available" | "error"
  >("idle");
  const [latestVersion, setLatestVersion] = useState("");

  // Même échelle que le dashboard : son zoom mémorisé (réglable depuis sa
  // barre de titre depuis la 1.1.9, 90 % par défaut), rendu à 100 % en
  // quittant l'écran. Un 90 % figé ici laissait les Paramètres à une autre
  // taille que le dashboard dès que l'utilisateur avait changé son zoom.
  // Même largeur minimale que le dashboard et l'éditeur.
  useEffect(() => {
    setAppZoom(storedDashboardZoomPercent() / 100);
    setAppMinWidth(editorFloorLogicalWidth(), 1);
    return () => {
      setAppZoom(1);
    };
  }, []);

  useEffect(() => {
    if (!isTauri()) {
      setAppVersion("dev");
      return;
    }
    void import("@tauri-apps/api/app").then(({ getVersion }) =>
      getVersion().then(setAppVersion).catch(() => setAppVersion("—"))
    );
  }, []);

  const handleCheckUpdates = async () => {
    if (!isTauri() || updateStatus === "checking") return;
    setUpdateStatus("checking");
    try {
      const info = await checkForUpdate();
      markUpdateCheckDone();
      if (info.update_available) {
        setLatestVersion(info.latest_version);
        setUpdateStatus("available");
        // Ouvre la fenêtre de mise à jour (AppBootstrap l'affiche), même si
        // cette version avait été passée — la demande est explicite ici
        window.dispatchEvent(new CustomEvent(UPDATE_AVAILABLE_EVENT, { detail: info }));
      } else {
        setUpdateStatus("uptodate");
      }
    } catch {
      setUpdateStatus("error");
    }
  };

  const borderCls = isLight ? "border-black/[0.08]" : "border-white/[0.08]";
  const dividerCls = isLight ? "divide-black/[0.07]" : "divide-white/[0.07]";
  const titleColor = isLight ? "text-slate-900" : "text-[#f1f3f5]";
  const labelColor = isLight ? "text-slate-900" : "text-[#e5e7eb]";
  const descColor = isLight ? "text-slate-500" : "text-[#8b93a2]";
  const controlBg = isLight
    ? "bg-white border-black/[0.12] text-[#111827] hover:bg-black/[0.03]"
    : "bg-white/[0.03] border-white/[0.10] text-[#e5e7eb] hover:bg-white/[0.07]";

  const themeOptions = [
    { id: "default" as Theme, label: t.settingsPage.themeDefault, preview: "#0a0b0f", ring: "#312e81" },
    { id: "light" as Theme, label: t.settingsPage.themeLight, preview: "#eef1f6", ring: "#94a3b8" },
    { id: "oled" as Theme, label: t.settingsPage.themeOled, preview: "#000000", ring: "#334155" },
  ];

  const wallpaperOptions: { id: Wallpaper; label: string }[] = [
    { id: "auto", label: t.settingsPage.wallpaperAuto },
    { id: "lines", label: t.settingsPage.wallpaperLines },
    { id: "lines-light", label: t.settingsPage.wallpaperLinesLight },
    { id: "editor", label: t.settingsPage.wallpaperEditor },
    { id: "white", label: t.settingsPage.wallpaperWhite },
    { id: "black", label: t.settingsPage.wallpaperBlack },
    { id: "custom", label: t.settingsPage.wallpaperCustom },
  ];

  // Règles thème/fond (identiques dashboard et éditeur) : le blanc n'est
  // disponible QUE sur le thème clair ; sur clair, seuls Auto et Blanc.
  // L'image personnalisée est disponible avec TOUS les thèmes.
  const isWallpaperDisabled = (scopeTheme: Theme, id: Wallpaper) =>
    id === "custom"
      ? false
      : id === "white" || id === "lines-light"
        ? scopeTheme !== "light"
        : scopeTheme === "light" && id !== "auto";

  // Sélecteur de fichier pour l'image personnalisée du dashboard
  const wallpaperFileRef = useRef<HTMLInputElement>(null);
  const handleCustomWallpaperFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      await setCustomWallpaperFromFile("dashboard", file);
      void setWallpaper("dashboardWallpaper", "custom");
    } catch {
      // image illisible ou stockage plein : on ne change rien
    }
  };

  // Logo personnalisé des feuilles de banc (PDF) : aperçu + sélecteur de
  // fichier. Stocké à part des réglages (data URL, lib/report-logo), comme
  // le fond d'écran personnalisé.
  const [reportLogo, setReportLogo] = useState<string | null>(null);
  useEffect(() => {
    setReportLogo(getReportLogo());
    return subscribeReportLogo(setReportLogo);
  }, []);
  const reportLogoFileRef = useRef<HTMLInputElement>(null);
  const handleReportLogoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      await setReportLogoFromFile(file);
    } catch {
      // image illisible ou stockage plein : on ne change rien
    }
  };

  // La partie entre parenthèses d'un libellé de fond (« (selon le thème) »)
  // est rendue insécable : elle passe entière sur sa propre ligne au lieu de
  // se couper au milieu quand le bouton est étroit.
  const renderWallpaperLabel = (label: string) => {
    const idx = label.indexOf(" (");
    if (idx === -1) return label;
    return (
      <>
        {label.slice(0, idx)}{" "}
        <span className="whitespace-nowrap">{label.slice(idx + 1)}</span>
      </>
    );
  };

  const setWallpaper = async (key: "dashboardWallpaper" | "editorWallpaper", w: Wallpaper) => {
    updateSettings({ [key]: w });
    await saveSettings({ ...settings, [key]: w });
  };

  // Changement de thème : si le fond mémorisé devient invalide pour le
  // nouveau thème (ex. blanc ou traits clairs hors thème clair), la
  // sélection revient automatiquement sur Automatique
  const handleDashboardTheme = (th: Theme) => {
    setDashboardTheme(th);
    const valid =
      th === "light"
        ? ["auto", "white", "lines-light", "custom"]
        : ["auto", "lines", "editor", "black", "custom"];
    if (!valid.includes(settings.dashboardWallpaper)) {
      void setWallpaper("dashboardWallpaper", "auto");
    }
  };

  const renderGroup = (
    title: string,
    scopeTheme: Theme,
    onTheme: (th: Theme) => void,
    wallpaperKey: "dashboardWallpaper" | "editorWallpaper"
  ) => (
    <section className="py-7 first:pt-2">
      <h2 className={`text-sm font-semibold tracking-tight mb-5 ${titleColor}`}>{title}</h2>

      <div className="space-y-6">
        {/* Theme */}
        <div>
          <div className={`text-xs font-medium mb-2.5 ${descColor}`}>{t.settingsPage.themeSection}</div>
          <div className="grid grid-cols-3 gap-2.5">
            {themeOptions.map((opt) => {
              const active = scopeTheme === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onTheme(opt.id)}
                  className={`flex items-center gap-3 rounded-md border px-3.5 py-2.5 text-left transition-colors ${
                    active
                      ? isLight
                        ? "border-[#d63626] bg-[#d63626]/[0.05]"
                        : "border-[#e03e2d] bg-[#e03e2d]/[0.08]"
                      : controlBg
                  }`}
                >
                  <span
                    className="w-5 h-5 rounded-sm border flex-shrink-0"
                    style={{ backgroundColor: opt.preview, borderColor: opt.ring }}
                  />
                  <span className={`text-sm font-medium ${labelColor}`}>{opt.label}</span>
                  {active && <Check className={`w-3.5 h-3.5 ml-auto flex-shrink-0 ${isLight ? "text-[#d63626]" : "text-[#e03e2d]"}`} />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Wallpaper */}
        <div>
          <div className={`text-xs font-medium mb-2.5 ${descColor}`}>{t.settingsPage.wallpaperSection}</div>
          <div className="flex flex-wrap gap-2">
            {wallpaperOptions.map((opt) => {
              const disabled = isWallpaperDisabled(scopeTheme, opt.id);
              const selected = settings[wallpaperKey] === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    if (disabled) return;
                    if (opt.id === "custom" && !getCustomWallpaper("dashboard")) {
                      wallpaperFileRef.current?.click();
                      return;
                    }
                    void setWallpaper(wallpaperKey, opt.id);
                  }}
                  disabled={disabled}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                    disabled
                      ? "opacity-35 cursor-not-allowed " + (isLight ? "border-black/10 text-slate-400" : "border-white/[0.07] text-slate-500")
                      : selected
                        ? isLight
                          ? "border-[#d63626] bg-[#d63626]/[0.06] text-slate-900"
                          : "border-[#e03e2d] bg-[#e03e2d]/[0.10] text-white"
                        : controlBg
                  }`}
                >
                  <span>{renderWallpaperLabel(opt.label)}</span>
                </button>
              );
            })}
          </div>
          {settings[wallpaperKey] === "custom" && (
            <div className="flex gap-2 mt-3">
              <button
                type="button"
                className={`text-xs px-3 py-1.5 rounded-md border transition-colors ${controlBg}`}
                onClick={() => wallpaperFileRef.current?.click()}
              >
                {t.settingsPage.wallpaperCustomChange}
              </button>
              <button
                type="button"
                className={`text-xs px-3 py-1.5 rounded-md border transition-colors ${controlBg}`}
                onClick={() => {
                  clearCustomWallpaper("dashboard");
                  void setWallpaper(wallpaperKey, "auto");
                }}
              >
                {t.settingsPage.wallpaperCustomRemove}
              </button>
            </div>
          )}
        </div>
      </div>

      <input
        ref={wallpaperFileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => void handleCustomWallpaperFile(e)}
      />
    </section>
  );

  return (
    <div className="min-h-screen relative overflow-hidden" style={{ backgroundColor: pageBg }}>
      <DashboardBackground wallpaper={wallpaper} theme={dashboardTheme} isLight={isLight} customWallpaper={customWallpaper} />

      {/* Header */}
      <header data-tauri-drag-region className={`relative z-10 border-b ${borderCls}`}>
        <div data-tauri-drag-region className="max-w-3xl mx-auto px-6 h-14 flex items-center justify-between">
          <div data-tauri-drag-region className="flex items-center gap-3 min-w-0">
            <MacTitlebarSpacer />
            <Button
              variant="ghost"
              size="icon"
              aria-label="Back to dashboard"
              onClick={() => router.push("/dashboard")}
              className={`h-8 w-8 ${isLight ? "text-slate-600 hover:text-black hover:bg-black/[0.06]" : "text-[#98a0ae] hover:text-white hover:bg-white/[0.06]"}`}
            >
              <ArrowLeft className="w-4 h-4" />
            </Button>
            <h1 data-tauri-drag-region className={`text-base font-semibold tracking-tight select-none ${titleColor}`}>{t.settingsPage.title}</h1>
          </div>
          <WindowControls strong={onCustomLight || onCustomDark} />
        </div>
      </header>

      {/* Main Content — flat single-column settings, zero nested cards */}
      <main className="relative z-10 max-w-3xl mx-auto px-6 py-6">
        <div className={`divide-y ${dividerCls}`}>
          {renderGroup(
            t.settingsPage.dashboardSection,
            dashboardTheme,
            handleDashboardTheme,
            "dashboardWallpaper"
          )}

          {/* Preferences */}
          <section className="py-7">
            <h2 className={`text-sm font-semibold tracking-tight mb-4 ${titleColor}`}>{t.settingsPage.preferences}</h2>

            <div className={`divide-y ${dividerCls}`}>
              <div className="flex items-center justify-between gap-6 py-3.5 first:pt-0">
                <div>
                  <div className={`text-sm font-medium ${labelColor}`}>{t.settingsPage.language}</div>
                  <div className={`text-xs mt-0.5 ${descColor}`}>{t.settingsPage.languageDesc}</div>
                </div>
                <StyledSelect
                  appearance="auto"
                  id="language"
                  value={language}
                  minWidth={140}
                  onChange={(value) => {
                    const newLang = value as "EN" | "FR" | "ES" | "IT" | "DE" | "PT" | "RO";
                    updateSettings({ language: newLang });
                    void saveSettings({ ...settings, language: newLang });
                  }}
                  options={[
                    { value: "EN", label: "English" },
                    { value: "FR", label: "Français" },
                    { value: "ES", label: "Español" },
                    { value: "IT", label: "Italiano" },
                    { value: "DE", label: "Deutsch" },
                    { value: "PT", label: "Português" },
                    { value: "RO", label: "Română" },
                  ]}
                />
              </div>

              <div className="flex items-center justify-between gap-6 py-3.5">
                <div>
                  <div className={`text-sm font-medium ${labelColor}`}>{t.settingsPage.companyName}</div>
                  <div className={`text-xs mt-0.5 ${descColor}`}>{t.settingsPage.companyNameDesc}</div>
                </div>
                <input
                  type="text"
                  value={settings.companyName}
                  onChange={(e) => updateSettings({ companyName: e.target.value })}
                  onBlur={async () => {
                    await saveSettings({ ...settings });
                  }}
                  placeholder={t.settingsPage.companyNamePlaceholder}
                  spellCheck={false}
                  className={`w-60 h-9 px-3 rounded-md text-sm border transition-colors ${
                    isLight
                      ? "bg-white border-black/[0.14] text-slate-900 placeholder:text-slate-400"
                      : "bg-white/[0.03] border-white/[0.10] text-white placeholder:text-[#8b93a2]"
                  }`}
                />
              </div>

              <div className="flex items-center justify-between gap-6 py-3.5 last:pb-0">
                <div>
                  <div className={`text-sm font-medium ${labelColor}`}>{t.settingsPage.reportLogo}</div>
                  <div className={`text-xs mt-0.5 ${descColor}`}>{t.settingsPage.reportLogoDesc}</div>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  {reportLogo ? (
                    <>
                      <div
                        className={`h-10 w-36 rounded-md border flex items-center justify-center p-1.5 ${isLight ? 'border-black/[0.10] bg-white' : 'border-white/[0.10] bg-white/[0.04]'}`}
                      >
                        <img src={reportLogo} alt="" className="max-h-full max-w-full object-contain" />
                      </div>
                      <button
                        type="button"
                        className={`text-xs px-3 py-1.5 rounded-md border transition-colors ${controlBg}`}
                        onClick={() => reportLogoFileRef.current?.click()}
                      >
                        {t.settingsPage.reportLogoChange}
                      </button>
                      <button
                        type="button"
                        className={`text-xs px-3 py-1.5 rounded-md border transition-colors ${controlBg}`}
                        onClick={() => clearReportLogo()}
                      >
                        {t.settingsPage.reportLogoRemove}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className={`text-xs px-3 py-1.5 rounded-md border transition-colors ${controlBg}`}
                      onClick={() => reportLogoFileRef.current?.click()}
                    >
                      {t.settingsPage.reportLogoChoose}
                    </button>
                  )}
                  <input
                    ref={reportLogoFileRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void handleReportLogoFile(e)}
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Application */}
          <section className="py-7">
            <h2 className={`text-sm font-semibold tracking-tight mb-4 ${titleColor}`}>{t.settingsPage.appSection}</h2>

            <div className={`divide-y ${dividerCls}`}>
              <div className="flex items-center justify-between py-3.5 first:pt-0">
                <div>
                  <div className={`text-sm font-medium ${labelColor}`}>{t.settingsPage.version}</div>
                  <div className={`text-xs mt-0.5 ${descColor}`}>{t.settingsPage.versionDesc}</div>
                </div>
                <span className={`font-mono text-xs tabular-nums ${descColor}`}>
                  v{appVersion}
                </span>
              </div>

              <div className="flex items-center justify-between gap-6 py-3.5 last:pb-0">
                <div>
                  <div className={`text-sm font-medium ${labelColor}`}>{t.settingsPage.updates}</div>
                  <div className={`text-xs mt-0.5 ${descColor}`}>
                    {updateStatus === "uptodate"
                      ? t.settingsPage.upToDate
                      : updateStatus === "available"
                        ? `${t.settingsPage.updateAvailable} ${latestVersion}`
                        : updateStatus === "error"
                          ? t.settingsPage.updateCheckError
                          : t.settingsPage.updatesDesc}
                  </div>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 px-3.5 text-xs flex-shrink-0"
                  onClick={handleCheckUpdates}
                  disabled={updateStatus === "checking"}
                >
                  {updateStatus === "checking" ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                      {t.settingsPage.checking}
                    </>
                  ) : (
                    t.settingsPage.checkNow
                  )}
                </Button>
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { StyledSelect } from "@/components/styled-select";
import {
  clearCustomWallpaper,
  getCustomWallpaper,
  setCustomWallpaperFromFile,
} from "@/lib/custom-wallpaper";
import { useTheme } from "@/contexts/theme-context";
import { useSettings, UserSettings } from "@/contexts/settings-context";
import { useI18n } from "@/contexts/i18n-context";
import { MODAL_GLASS, MODAL_GLASS_LIGHT } from "@/lib/modal-glass";
import { clearMapDisplayPrefs, hasMapDisplayPrefs } from "@/lib/map-display-prefs";
import { ConfirmModal } from "@/components/confirm-modal";

interface SettingsMenuProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (message: string) => void;
  isClosing?: boolean;
}

type Theme = "default" | "light" | "oled";
type Wallpaper = UserSettings["editorWallpaper"];

/**
 * Menu paramètres de l'éditeur — chaque réglage s'applique IMMÉDIATEMENT
 * (comme la page paramètres du dashboard) : pas de Save/Cancel, la croix
 * ou le clic sur le fond ferment simplement le menu.
 */
export function SettingsMenu({ isOpen, onClose, isClosing = false }: SettingsMenuProps) {
  const { theme, setTheme } = useTheme();
  const { settings, updateSettings, saveSettings } = useSettings();
  const { t } = useI18n();

  // Mémoire d'affichage des maps par calculateur : le bouton « oublier »
  // n'apparaît que s'il y a quelque chose à oublier (relu à l'ouverture)
  const [hasMapPrefs, setHasMapPrefs] = useState(false);
  // Confirmation avant d'oublier (clic trop rapide)
  const [confirmForget, setConfirmForget] = useState(false);
  useEffect(() => {
    if (isOpen) setHasMapPrefs(hasMapDisplayPrefs());
  }, [isOpen]);

  // Application immédiate + persistance d'un réglage
  const apply = async (patch: Partial<UserSettings>) => {
    updateSettings(patch);
    await saveSettings({ ...settings, ...patch });
  };

  // ── Fond d'écran : mêmes règles que le dashboard ──────────────────
  // « Image personnalisée » est disponible avec TOUS les thèmes.
  const wallpaperChoices: { value: Wallpaper; label: string }[] =
    theme === "light"
      ? [
          { value: "auto", label: t.settingsPage.wallpaperAuto },
          { value: "white", label: t.settingsPage.wallpaperWhite },
          { value: "lines-light", label: t.settingsPage.wallpaperLinesLight },
          { value: "custom", label: t.settingsPage.wallpaperCustom },
        ]
      : [
          { value: "auto", label: t.settingsPage.wallpaperAuto },
          { value: "lines", label: t.settingsPage.wallpaperLines },
          { value: "editor", label: t.settingsPage.wallpaperEditor },
          { value: "black", label: t.settingsPage.wallpaperBlack },
          { value: "custom", label: t.settingsPage.wallpaperCustom },
        ];

  // Sélecteur de fichier pour l'image personnalisée (fond de l'éditeur)
  const wallpaperFileRef = useRef<HTMLInputElement>(null);
  const handleWallpaperChange = (value: Wallpaper) => {
    // Première sélection de « Image personnalisée » sans image enregistrée :
    // ouvrir le sélecteur ; le réglage n'est appliqué qu'après un choix.
    if (value === "custom" && !getCustomWallpaper("editor")) {
      wallpaperFileRef.current?.click();
      return;
    }
    void apply({ editorWallpaper: value });
  };
  const handleWallpaperFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      await setCustomWallpaperFromFile("editor", file);
      void apply({ editorWallpaper: "custom" });
    } catch {
      // image illisible ou stockage plein : on ne change rien
    }
  };

  // Changement de thème : appliqué direct ; si le fond mémorisé devient
  // invalide pour ce thème, repli immédiat sur Automatique
  const handleThemeChange = (th: Theme) => {
    setTheme(th);
    const valid =
      th === "light"
        ? ["auto", "white", "lines-light", "custom"]
        : ["auto", "lines", "editor", "black", "custom"];
    if (!valid.includes(settings.editorWallpaper)) {
      void apply({ editorWallpaper: "auto" });
    }
  };

  // ── Le menu suit le thème appliqué ────────────────────────────────
  const menuLight = theme === "light";
  const surface = menuLight ? MODAL_GLASS_LIGHT : MODAL_GLASS;
  const textMain = menuLight ? "text-[#111827]" : "text-[#f1f3f5]";
  const textSub = menuLight ? "text-[#4b5563]" : "text-[#98a0ae]";
  const divider = menuLight ? "border-black/10" : "border-white/[0.09]";
  const sectionLine = menuLight ? "border-black/[0.08]" : "border-white/[0.08]";
  const rowDivide = menuLight ? "divide-black/[0.08]" : "divide-white/[0.08]";
  const rowHover = menuLight ? "hover:bg-black/[0.04]" : "hover:bg-white/[0.05]";
  const linkBtn = `text-xs font-medium px-2.5 h-7 rounded-md border transition-colors ${
    menuLight
      ? "border-black/15 text-[#374151] hover:bg-black/[0.04]"
      : "border-white/[0.12] text-[#c9ced6] hover:bg-white/[0.05]"
  }`;

  // Interrupteur (application immédiate) — piste graphite, accent en position ON
  const Toggle = ({
    id,
    checked,
    onChange,
  }: {
    id: string;
    checked: boolean;
    onChange: (v: boolean) => void;
  }) => (
    <button
      type="button"
      id={id}
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors"
      style={{
        backgroundColor: checked
          ? "#e03e2d"
          : menuLight
            ? "rgba(0, 0, 0, 0.16)"
            : "rgba(255, 255, 255, 0.14)",
      }}
    >
      <span
        className="inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform"
        style={{ transform: checked ? "translateX(18px)" : "translateX(2px)" }}
      />
    </button>
  );

  const Row = ({
    label,
    htmlFor,
    description,
    children,
    extra,
  }: {
    label: string;
    htmlFor: string;
    description?: string;
    children: React.ReactNode;
    extra?: React.ReactNode;
  }) => (
    <div className="flex items-center justify-between gap-6 py-3.5">
      <div className="min-w-0">
        <label htmlFor={htmlFor} className={`block text-sm font-medium ${textMain}`}>
          {label}
        </label>
        {description && <p className={`mt-0.5 text-xs leading-relaxed ${textSub}`}>{description}</p>}
        {extra}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[10050] flex items-center justify-center backdrop-blur-sm"
      style={{
        backgroundColor: "#000000a2",
        animation: isClosing
          ? "backdropFadeOut 0.2s ease-out forwards"
          : "backdropFadeIn 0.2s ease-out forwards",
      }}
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl mx-4 max-h-[90vh] flex flex-col"
        style={{
          animation: isClosing
            ? "modalCollapse 0.2s ease-out forwards"
            : "modalExpand 0.2s ease-out forwards",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="border rounded-lg overflow-hidden flex flex-col" style={surface}>
          {/* Header */}
          <div className={`flex items-center justify-between px-6 py-5 border-b ${divider}`}>
            <h2 className={`text-base font-semibold leading-6 tracking-tight ${textMain}`}>
              {t.settings.title}
            </h2>
            <button
              onClick={onClose}
              className={`-mr-1 p-1.5 rounded-md transition-colors ${textSub} ${rowHover}`}
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Body */}
          <div className="overflow-y-auto upload-scroll px-6 py-2">
            {/* Display Settings */}
            <section className={`py-5 border-b ${sectionLine}`}>
              <h3 className={`text-xs font-semibold uppercase tracking-wider mb-1 ${textSub}`}>
                {t.settings.mapDisplay}
              </h3>
              <div className={`divide-y ${rowDivide}`}>
                <Row label={t.settings.theme} htmlFor="theme" description={t.settings.themeDescription}>
                  <StyledSelect
                    appearance="auto"
                    id="theme"
                    value={theme}
                    onChange={(value) => handleThemeChange(value as Theme)}
                    minWidth={140}
                    options={[
                      { value: "default", label: t.settings.themeDefault },
                      { value: "light", label: t.settings.themeLight },
                      { value: "oled", label: t.settings.themeOled },
                    ]}
                  />
                </Row>

                <Row
                  label={t.settingsPage.wallpaperSection}
                  htmlFor="editor-wallpaper"
                  description={t.settingsPage.wallpaperDesc}
                  extra={
                    settings.editorWallpaper === "custom" ? (
                      <div className="flex flex-wrap gap-2 mt-2">
                        <button
                          className={linkBtn}
                          onClick={() => wallpaperFileRef.current?.click()}
                        >
                          {t.settingsPage.wallpaperCustomChange}
                        </button>
                        <button
                          className={linkBtn}
                          onClick={() => {
                            clearCustomWallpaper("editor");
                            void apply({ editorWallpaper: "auto" });
                          }}
                        >
                          {t.settingsPage.wallpaperCustomRemove}
                        </button>
                      </div>
                    ) : undefined
                  }
                >
                  <StyledSelect
                    appearance="auto"
                    id="editor-wallpaper"
                    value={settings.editorWallpaper}
                    onChange={(value) => handleWallpaperChange(value as Wallpaper)}
                    minWidth={170}
                    options={wallpaperChoices.map((c) => ({ value: c.value, label: c.label }))}
                  />
                  <input
                    ref={wallpaperFileRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void handleWallpaperFile(e)}
                  />
                </Row>

                <Row
                  label={t.settings.easyViewDefault}
                  htmlFor="easyview-default"
                  description={t.settings.easyViewDescription}
                >
                  <Toggle
                    id="easyview-default"
                    checked={settings.easyViewDefault}
                    onChange={(v) => void apply({ easyViewDefault: v })}
                  />
                </Row>

                <Row
                  label={t.settings.disableTableColors}
                  htmlFor="disable-table-colors"
                  description={t.settings.disableTableColorsDescription}
                >
                  <Toggle
                    id="disable-table-colors"
                    checked={settings.disableTableColors}
                    onChange={(v) => void apply({ disableTableColors: v })}
                  />
                </Row>

                <Row
                  label={t.settings.disable3DColors}
                  htmlFor="disable-3d-colors"
                  description={t.settings.disable3DColorsDescription}
                >
                  <Toggle
                    id="disable-3d-colors"
                    checked={settings.disableGraphColors}
                    onChange={(v) => void apply({ disableGraphColors: v })}
                  />
                </Row>

                <Row
                  label={t.settings.rememberMapDisplay}
                  htmlFor="remember-map-display"
                  description={t.settings.rememberMapDisplayDescription}
                  extra={
                    hasMapPrefs ? (
                      <button
                        type="button"
                        onClick={() => setConfirmForget(true)}
                        className={`mt-1.5 text-xs underline underline-offset-2 ${textSub} hover:opacity-80`}
                      >
                        {t.settings.rememberMapDisplayReset}
                      </button>
                    ) : undefined
                  }
                >
                  <Toggle
                    id="remember-map-display"
                    checked={settings.rememberMapDisplay}
                    onChange={(v) => void apply({ rememberMapDisplay: v })}
                  />
                </Row>
              </div>
            </section>

            {/* Auto-Save */}
            <section className={`py-5 border-b ${sectionLine}`}>
              <h3 className={`text-xs font-semibold uppercase tracking-wider mb-1 ${textSub}`}>
                {t.settings.autoSave}
              </h3>
              <div className={`divide-y ${rowDivide}`}>
                <Row
                  label={t.settings.autoSaveEnable}
                  htmlFor="auto-save"
                  description={t.settings.autoSaveDescription}
                >
                  <Toggle
                    id="auto-save"
                    checked={settings.autoSave}
                    onChange={(v) => void apply({ autoSave: v })}
                  />
                </Row>

                <Row label={t.settings.autoSaveInterval} htmlFor="auto-save-interval">
                  <StyledSelect
                    appearance="auto"
                    id="auto-save-interval"
                    value={settings.autoSaveInterval}
                    onChange={(value) => void apply({ autoSaveInterval: value })}
                    disabled={!settings.autoSave}
                    minWidth={140}
                    options={[
                      { value: "2min", label: "2 minutes" },
                      { value: "5min", label: "5 minutes" },
                      { value: "15min", label: "15 minutes" },
                      { value: "30min", label: "30 minutes" },
                    ]}
                  />
                </Row>
              </div>
            </section>

            {/* Language */}
            <section className="py-5">
              <h3 className={`text-xs font-semibold uppercase tracking-wider mb-1 ${textSub}`}>
                {t.settings.language}
              </h3>
              <div className={`divide-y ${rowDivide}`}>
                <Row
                  label={t.settings.displayLanguage}
                  htmlFor="language"
                  description={t.settings.displayLanguageDescription}
                >
                  <StyledSelect
                    appearance="auto"
                    id="language"
                    value={settings.language}
                    onChange={(value) => void apply({ language: value })}
                    minWidth={140}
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
                </Row>
              </div>
            </section>
          </div>
        </div>
      </div>

      {/* Confirmation « oublier les réglages mémorisés » — rendue dans le fond
          du menu (z-index relatif à son contexte d'empilement) ; le clic sur
          son propre fond ne doit pas fermer le menu derrière. */}
      {confirmForget && (
        <div onClick={(e) => e.stopPropagation()}>
          <ConfirmModal
            title={t.settings.rememberMapDisplayResetTitle}
            description={t.settings.rememberMapDisplayResetDescription}
            confirmLabel={t.settings.rememberMapDisplayResetConfirm}
            cancelLabel={t.settings.cancel}
            onCancel={() => setConfirmForget(false)}
            onConfirm={() => {
              clearMapDisplayPrefs();
              setHasMapPrefs(false);
              setConfirmForget(false);
            }}
          />
        </div>
      )}
    </div>
  );
}

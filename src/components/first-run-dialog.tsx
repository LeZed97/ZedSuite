"use client";

// First-launch setup dialog — shown once (zedsuiteFirstRunDone flag).
// Asks for the tuner/company name (optional, printed on exported PDFs),
// the language and the app theme (applied to BOTH the dashboard and the
// editor scopes). Completing it triggers a background update check.

import { useState } from "react";
import { Check, Rocket } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MODAL_GLASS } from "@/lib/modal-glass";
import { useI18n } from "@/contexts/i18n-context";
import { useSettings } from "@/contexts/settings-context";
import { setStoredTheme, type Theme } from "@/contexts/theme-context";

interface FirstRunDialogProps {
  onDone: () => void;
}

export function FirstRunDialog({ onDone }: FirstRunDialogProps) {
  const { t } = useI18n();
  const { settings, updateSettings, saveSettings } = useSettings();
  const [tunerName, setTunerName] = useState(settings.companyName);
  const [theme, setTheme] = useState<Theme>("default");

  const themeOptions = [
    { id: "default" as Theme, label: t.settingsPage.themeDefault, preview: "#0a0b0f", ring: "#312e81" },
    { id: "light" as Theme, label: t.settingsPage.themeLight, preview: "#eef1f6", ring: "#94a3b8" },
    { id: "oled" as Theme, label: t.settingsPage.themeOled, preview: "#000000", ring: "#334155" },
  ];

  // Language switches live so the dialog itself changes language
  const setLanguage = (lang: "EN" | "FR" | "ES" | "IT" | "DE" | "PT" | "RO") => {
    updateSettings({ language: lang });
  };

  const finish = async () => {
    const next = { ...settings, companyName: tunerName.trim() };
    updateSettings({ companyName: next.companyName });
    await saveSettings(next);
    // One theme choice applies to both scopes; each stays adjustable later
    setStoredTheme("dashboard", theme);
    setStoredTheme("editor", theme);
    onDone();
  };

  const knownLanguages = ["EN", "FR", "ES", "IT", "DE", "PT", "RO"];
  const currentLanguage = knownLanguages.includes(settings.language) ? settings.language : "EN";

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center backdrop-blur-md"
      style={{ backgroundColor: "#000000c8" }}
    >
      <div
        className="relative w-full max-w-xl mx-4"
        style={{ animation: "modalExpand 0.25s ease-out forwards" }}
      >
        <div className="border rounded-lg overflow-hidden" style={MODAL_GLASS}>
          {/* Header */}
          <div className="flex items-start gap-3 px-6 py-5 border-b border-white/[0.09]">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#e03e2d]/30 bg-[#e03e2d]/[0.12] text-[#f06a5a]">
              <Rocket className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-semibold leading-6 tracking-tight text-[#f1f3f5]">
                {t.firstRun.title}
              </h2>
              <p className="mt-0.5 text-sm leading-relaxed text-[#98a0ae]">{t.firstRun.subtitle}</p>
            </div>
          </div>

          <div className="px-6 py-5 space-y-6">
            {/* Nom du tuner (optionnel) */}
            <div>
              <label htmlFor="first-run-tuner-name" className="block text-sm font-medium text-[#f1f3f5]">
                {t.firstRun.tunerName}
              </label>
              <p className="mt-0.5 text-xs text-[#98a0ae]">{t.firstRun.tunerNameDesc}</p>
              <input
                id="first-run-tuner-name"
                type="text"
                value={tunerName}
                onChange={(e) => setTunerName(e.target.value)}
                placeholder={t.settingsPage.companyNamePlaceholder}
                spellCheck={false}
                className="mt-2.5 w-full h-9 px-3 rounded-md bg-white/[0.03] border border-white/[0.10] text-sm text-[#f1f3f5] placeholder:text-[#6b7280] focus:outline-none focus:border-[#e03e2d] focus:ring-2 focus:ring-[#e03e2d]/25 transition-colors"
              />
            </div>

            {/* Langue */}
            <div>
              <div className="text-sm font-medium text-[#f1f3f5] mb-2.5">{t.firstRun.language}</div>
              <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={t.firstRun.language}>
                {[
                  { id: "EN" as const, label: "English" },
                  { id: "FR" as const, label: "Français" },
                  { id: "ES" as const, label: "Español" },
                  { id: "IT" as const, label: "Italiano" },
                  { id: "DE" as const, label: "Deutsch" },
                  { id: "PT" as const, label: "Português" },
                  { id: "RO" as const, label: "Română" },
                ].map((opt) => {
                  const selected = currentLanguage === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setLanguage(opt.id)}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-3 h-8 text-xs font-medium transition-colors ${
                        selected
                          ? "border-[#e03e2d] bg-[#e03e2d]/[0.10] text-[#f1f3f5]"
                          : "border-white/[0.10] bg-white/[0.03] text-[#c9ced6] hover:bg-white/[0.06]"
                      }`}
                    >
                      {selected && <Check className="h-3 w-3 text-[#f06a5a]" />}
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Thème */}
            <div>
              <div className="text-sm font-medium text-[#f1f3f5] mb-2.5">{t.firstRun.theme}</div>
              <div className="grid grid-cols-3 gap-2.5" role="radiogroup" aria-label={t.firstRun.theme}>
                {themeOptions.map((opt) => {
                  const selected = theme === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setTheme(opt.id)}
                      className={`flex items-center gap-3 rounded-md border px-3.5 py-2.5 text-left transition-colors ${
                        selected
                          ? "border-[#e03e2d] bg-[#e03e2d]/[0.08]"
                          : "border-white/[0.10] bg-white/[0.03] hover:bg-white/[0.06]"
                      }`}
                    >
                      <span
                        className="w-5 h-5 rounded-sm border flex-shrink-0"
                        style={{ backgroundColor: opt.preview, borderColor: opt.ring }}
                      />
                      <span className="text-sm font-medium text-[#e5e7eb]">{opt.label}</span>
                      {selected && (
                        <Check className="w-3.5 h-3.5 ml-auto flex-shrink-0 text-[#f06a5a]" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="px-6 py-4 border-t border-white/[0.09] flex justify-end">
            <Button
              size="sm"
              className="h-9 px-5 text-white bg-[#e03e2d] hover:bg-[#c93324]"
              onClick={finish}
            >
              {t.firstRun.start}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

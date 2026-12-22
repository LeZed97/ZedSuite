"use client";

// Fenêtre « Solutions » — corrections applicables au binaire.
// Une solution déjà active dans le fichier (sa carte est détectée) est
// affichée comme telle et ne peut pas être ré-appliquée.

import { useState, useMemo } from "react";
import { X, Zap, Shield, Cpu, Check, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  getSolutionsForECU,
  getSolutionCategories,
  solutionMapPatterns,
  type Solution,
} from "@/lib/ecu/solutions";
import { useI18n } from "@/contexts/i18n-context";
import { getModalGlassStyle } from "@/lib/modal-glass";

interface DetectedMapInfo {
  name?: string;
  address?: number;
}

interface SolutionsModalProps {
  ecuType: string | undefined;
  onClose: () => void;
  onApplySolutions: (solutionIds: string[]) => void;
  isClosing?: boolean;
  theme?: "default" | "light" | "oled";
  /** Solutions déjà appliquées dans ce projet : { id: nom de version } */
  usedSolutions?: Record<string, string>;
  /** Cartes détectées dans le fichier (pour l'état « déjà actif ») */
  detectedMaps?: DetectedMapInfo[];
}

const iconMap: Record<string, React.ComponentType<{ className?: string }>> = {
  zap: Zap,
  shield: Shield,
  cpu: Cpu,
};

const categoryIconMap: Record<string, React.ComponentType<{ className?: string }>> = {
  performance: Zap,
  other: Cpu,
};

export function SolutionsModal({
  ecuType,
  onClose,
  onApplySolutions,
  isClosing = false,
  theme = "default",
  usedSolutions = {},
  detectedMaps = [],
}: SolutionsModalProps) {
  const [selectedSolutions, setSelectedSolutions] = useState<Set<string>>(new Set());
  const { t } = useI18n();
  const tr = t.solutions as any;

  const getTranslatedSolution = (solution: Solution) => {
    const translated = (tr as Record<string, { name?: string; description?: string }>)[solution.id];
    return {
      name: translated?.name || solution.name,
      description: translated?.description || solution.description,
    };
  };

  const getTranslatedCategory = (categoryId: string) =>
    tr?.categories?.[categoryId] || categoryId;

  // Une solution est « déjà active » quand la carte qu'elle crée est détectée
  const isSolutionAlreadyActive = useMemo(() => {
    const activeMap: Record<string, boolean> = {};
    for (const [solutionId, patterns] of Object.entries(solutionMapPatterns)) {
      activeMap[solutionId] = detectedMaps.some((map) => {
        const mapName = map.name?.toLowerCase() || "";
        return patterns.some((pattern) => mapName.includes(pattern));
      });
    }
    return activeMap;
  }, [detectedMaps]);

  const ecuConfig = useMemo(() => getSolutionsForECU(ecuType), [ecuType]);
  const categories = getSolutionCategories();

  const solutionsByCategory = useMemo(() => {
    if (!ecuConfig) return {};
    const grouped: Record<string, Solution[]> = {};
    for (const solution of ecuConfig.solutions) {
      if (!grouped[solution.category]) grouped[solution.category] = [];
      grouped[solution.category].push(solution);
    }
    return grouped;
  }, [ecuConfig]);

  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(
    () => new Set(categories.map((c) => c.id))
  );

  const toggleCategory = (categoryId: string) => {
    setExpandedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(categoryId)) next.delete(categoryId);
      else next.add(categoryId);
      return next;
    });
  };

  const toggleSolution = (solutionId: string) => {
    setSelectedSolutions((prev) => {
      const next = new Set(prev);
      if (next.has(solutionId)) next.delete(solutionId);
      else next.add(solutionId);
      return next;
    });
  };

  const handleApply = () => {
    onApplySolutions(Array.from(selectedSolutions));
    onClose();
  };

  const L = theme === "light";
  const ink = L ? "text-[#111827]" : "text-[#f1f3f5]";
  const muted = L ? "text-[#4b5563]" : "text-[#98a0ae]";
  const hairline = L ? "border-black/10" : "border-white/[0.09]";
  const rowHover = L ? "hover:bg-black/[0.03]" : "hover:bg-white/[0.04]";

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center backdrop-blur-sm"
      style={{
        backgroundColor: "#000000a2",
        animation: isClosing
          ? "backdropFadeOut 0.2s ease-out forwards"
          : "backdropFadeIn 0.2s ease-out forwards",
      }}
      // Ne se ferme jamais au clic sur le fond — uniquement via les boutons
      onClick={(e) => e.stopPropagation()}
    >
      <div
        className="relative w-full max-w-2xl max-h-[90vh] overflow-hidden mx-4"
        style={{
          animation: isClosing
            ? "modalCollapse 0.2s ease-out forwards"
            : "modalExpand 0.2s ease-out forwards",
        }}
      >
        <div className="border rounded-lg overflow-hidden" style={getModalGlassStyle(theme)}>
          {/* En-tête */}
          <div className={`flex items-start gap-3 px-6 py-5 border-b ${hairline}`}>
            <div
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md border ${
                L ? "border-black/10 bg-black/[0.04]" : "border-white/10 bg-white/[0.05]"
              }`}
            >
              <Cpu className={`h-4 w-4 ${ink}`} />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className={`text-base font-semibold leading-6 tracking-tight ${ink}`}>
                {tr?.title || "Solutions"}
              </h2>
              <p className={`mt-0.5 text-sm tabular-nums ${muted}`}>
                {ecuConfig ? (
                  <>
                    <span className={`font-medium ${ink}`}>
                      {ecuConfig.manufacturer} {ecuConfig.ecuType}
                    </span>
                    <span className="mx-2">·</span>
                    <span>
                      {ecuConfig.solutions.length}{" "}
                      {tr?.solutionsAvailable || "solutions available"}
                    </span>
                  </>
                ) : (
                  <>
                    {ecuType && (
                      <>
                        <span className={`font-medium ${ink}`}>{ecuType}</span>
                        <span className="mx-2">·</span>
                      </>
                    )}
                    <span>{tr?.noSolutionsForEcu || "No solution is available for this ECU"}</span>
                  </>
                )}
              </p>
            </div>
            <button
              onClick={onClose}
              className={`-mr-1 -mt-1 p-1.5 rounded-md transition-colors ${rowHover} ${
                L ? "text-[#4b5563] hover:text-[#111827]" : "text-[#98a0ae] hover:text-[#f1f3f5]"
              }`}
              aria-label={tr?.close || "Close"}
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Liste */}
          <div className="overflow-y-auto max-h-[60vh] upload-scroll">
            {!ecuConfig ? (
              <div className="px-6 py-12 text-center">
                <Cpu className={`mx-auto mb-3 h-8 w-8 ${muted} opacity-40`} />
                <p className={`text-sm font-medium mb-1 ${ink}`}>
                  {tr?.noSolutionsForEcu || "No solution is available for this ECU"}
                </p>
                <p className={`text-sm ${muted}`}>
                  {tr?.noSolutionsForEcuDescription ||
                    "Solutions currently cover Bosch EDC15P and EDC15VM."}
                </p>
              </div>
            ) : (
              <div>
                {categories.map((category) => {
                  const solutions = solutionsByCategory[category.id] || [];
                  if (solutions.length === 0) return null;

                  const CategoryIcon = categoryIconMap[category.id] || Cpu;
                  const isExpanded = expandedCategories.has(category.id);

                  return (
                    <div key={category.id} className={`border-b ${hairline} last:border-b-0`}>
                      <button
                        onClick={() => toggleCategory(category.id)}
                        className={`w-full flex items-center gap-3 px-6 py-3 text-left ${rowHover} transition-colors`}
                        aria-expanded={isExpanded}
                      >
                        <CategoryIcon className={`h-4 w-4 shrink-0 ${muted}`} />
                        <div className="flex-1 min-w-0 flex items-baseline gap-2">
                          <h3 className={`text-sm font-medium ${ink}`}>
                            {getTranslatedCategory(category.id)}
                          </h3>
                          <span className={`text-xs tabular-nums ${muted}`}>
                            {solutions.length}{" "}
                            {solutions.length > 1
                              ? tr?.solutionsCount || "solutions"
                              : tr?.solutionCount || "solution"}
                          </span>
                        </div>
                        <ChevronRight
                          className={`h-4 w-4 shrink-0 transition-transform duration-200 ${muted} ${
                            isExpanded ? "rotate-90" : ""
                          }`}
                        />
                      </button>

                      {isExpanded && (
                        <div className={`border-t ${hairline}`}>
                          {solutions.map((solution) => {
                            const SolutionIcon = iconMap[solution.icon] || Shield;
                            const isSelected = selectedSolutions.has(solution.id);
                            const isUsed = solution.id in usedSolutions;
                            const usedOnVersion = usedSolutions[solution.id];
                            const isAlreadyActive =
                              !isUsed && (isSolutionAlreadyActive[solution.id] || false);
                            const isDisabled = isUsed || isAlreadyActive;

                            return (
                              <button
                                key={solution.id}
                                onClick={() => !isDisabled && toggleSolution(solution.id)}
                                disabled={isDisabled}
                                aria-pressed={isSelected}
                                className={`w-full flex items-center gap-3 px-6 py-3 text-left border-b last:border-b-0 ${hairline} transition-colors ${
                                  isDisabled
                                    ? "opacity-55 cursor-not-allowed"
                                    : isSelected
                                      ? L
                                        ? "bg-[#e03e2d]/[0.07]"
                                        : "bg-[#e03e2d]/[0.12]"
                                      : rowHover
                                }`}
                              >
                                <SolutionIcon
                                  className={`h-4 w-4 shrink-0 ${
                                    isSelected && !isDisabled ? "text-[#e03e2d]" : muted
                                  }`}
                                />
                                <div className="flex-1 min-w-0">
                                  <div className={`text-sm font-medium ${ink}`}>
                                    {getTranslatedSolution(solution).name}
                                  </div>
                                  <p className={`text-xs truncate ${muted}`}>
                                    {getTranslatedSolution(solution).description}
                                  </p>
                                </div>
                                <div className="flex items-center gap-3 shrink-0">
                                  {isUsed ? (
                                    <span
                                      className={`text-[11px] tabular-nums ${muted}`}
                                      title={usedOnVersion}
                                    >
                                      {usedOnVersion}
                                    </span>
                                  ) : isAlreadyActive ? (
                                    <span
                                      className={`flex items-center gap-1 text-[11px] ${muted}`}
                                    >
                                      <Check className="h-3 w-3" />
                                      {tr?.alreadyActive || "Already active"}
                                    </span>
                                  ) : null}
                                  {!isDisabled && (
                                    <span
                                      className={`flex h-4 w-4 items-center justify-center rounded-[4px] border transition-colors ${
                                        isSelected
                                          ? "border-[#e03e2d] bg-[#e03e2d]"
                                          : L
                                            ? "border-black/25"
                                            : "border-white/25"
                                      }`}
                                    >
                                      {isSelected && <Check className="h-3 w-3 text-white" />}
                                    </span>
                                  )}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Pied */}
          {ecuConfig && (
            <div
              className={`px-6 py-4 border-t flex items-center justify-between gap-4 ${hairline}`}
            >
              <span className={`text-xs tabular-nums ${muted}`}>
                {selectedSolutions.size}{" "}
                {selectedSolutions.size !== 1
                  ? tr?.solutionsCount || "solutions"
                  : tr?.solutionCount || "solution"}{" "}
                {tr?.selected || "selected"}
              </span>
              <Button
                onClick={handleApply}
                disabled={selectedSolutions.size === 0}
                size="sm"
                className="h-8 px-4 text-white bg-[#e03e2d] hover:bg-[#c93324] disabled:opacity-40"
              >
                {tr?.applySolutions || "Apply Solutions"}
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

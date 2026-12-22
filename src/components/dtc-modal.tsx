"use client";

import { useState, useMemo, useCallback, useEffect } from "react";
import { X, Search, AlertTriangle, Check, ChevronRight, Power, PowerOff, Cpu, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getModalGlassStyle } from "@/lib/modal-glass";
import {
  detectEDC15PDTCs,
  detectEDC16DTCs,
  getEDC15PDTCSystems as getDetectedDTCSystems,
  translateSystemName,
  translateDTCDescription,
  type DetectedDTC,
  type DTCDetectionResult,
  type CodeblockInfo,
  type DTCLanguage,
} from "@/lib/ecu/bosch/dtc";
import { useI18n } from "@/contexts/i18n-context";

interface DTCModalProps {
  ecuType: string | undefined;
  fileData: number[] | Uint8Array | null; // Binary file data (can be number[] or Uint8Array)
  onClose: () => void;
  onDisableDTCs: (dtcs: DetectedDTC[], codeblocks: CodeblockInfo[]) => void;
  onEnableDTCs?: (dtcs: DetectedDTC[], codeblocks: CodeblockInfo[]) => void;
  isClosing?: boolean;
  theme?: 'default' | 'light' | 'oled';
  refreshKey?: number; // Used to force re-detection when file data changes
  /** Rendu intégré dans une zakładka (sans fond modal). */
  embedded?: boolean;
}

export function DTCModal({
  ecuType,
  fileData,
  onClose,
  onDisableDTCs,
  onEnableDTCs,
  isClosing = false,
  theme = 'default',
  refreshKey = 0,
  embedded = false,
}: DTCModalProps) {
  const { t, language } = useI18n();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedDTCs, setSelectedDTCs] = useState<Set<string>>(new Set());
  const [filterSystem, setFilterSystem] = useState<string | null>(null);
  const [isDetecting, setIsDetecting] = useState(true);
  const [detectionResult, setDetectionResult] = useState<DTCDetectionResult | null>(null);
  // Track expanded systems - all expanded by default (initialized after systems are detected)
  const [expandedSystems, setExpandedSystems] = useState<Set<string>>(new Set());

  // Detect DTCs when file data changes
  useEffect(() => {
    if (!fileData || fileData.length === 0) {
      setIsDetecting(false);
      setDetectionResult(null);
      return;
    }

    setIsDetecting(true);

    // Convert to Uint8Array if needed
    const dataArray = fileData instanceof Uint8Array ? fileData : new Uint8Array(fileData);

    // Run detection in a setTimeout to avoid blocking UI
    const timeoutId = setTimeout(() => {
      try {
        // Determine which detector to use based on ECU type
        const ecuFamily = ecuType?.toUpperCase() || '';

        let result: DTCDetectionResult;

        if (ecuFamily.includes('EDC15')) {
          result = detectEDC15PDTCs(dataArray, ecuFamily.includes('VM') ? 'EDC15VM' : 'EDC15P');
        } else if (ecuFamily.includes('EDC16')) {
          result = detectEDC16DTCs(dataArray);
        } else {
          // For other ECU types, try EDC16 detector as fallback for VAG ECUs
          // since they share similar DTC structures
          result = detectEDC16DTCs(dataArray);
          if (!result.success || result.dtcs.length === 0) {
            result = {
              success: false,
              ecuType: ecuType || 'Unknown',
              codeblocks: [],
              dtcs: [],
              errors: [`DTC detection not yet implemented for ${ecuType || 'unknown ECU type'}`]
            };
          }
        }

        setDetectionResult(result);
      } catch (error) {
        console.error('DTC detection error:', error);
        setDetectionResult({
          success: false,
          ecuType: ecuType || 'Unknown',
          codeblocks: [],
          dtcs: [],
          errors: [error instanceof Error ? error.message : 'Unknown error during DTC detection']
        });
      } finally {
        setIsDetecting(false);
      }
    }, 100);

    return () => clearTimeout(timeoutId);
  }, [fileData, ecuType, refreshKey]);

  // Get list of systems from detected DTCs
  const systems = useMemo(() => {
    if (!detectionResult?.dtcs) return [];
    return getDetectedDTCSystems(detectionResult.dtcs);
  }, [detectionResult]);

  // Initialize all systems as expanded when detection completes
  useEffect(() => {
    if (systems.length > 0) {
      setExpandedSystems(new Set(systems));
    }
  }, [systems]);

  // Toggle a single system expansion
  const toggleSystem = useCallback((systemId: string) => {
    setExpandedSystems(prev => {
      const newSet = new Set(prev);
      if (newSet.has(systemId)) {
        newSet.delete(systemId);
      } else {
        newSet.add(systemId);
      }
      return newSet;
    });
  }, []);

  // Group DTCs by system
  const dtcsBySystem = useMemo(() => {
    if (!detectionResult?.dtcs) return {};

    const grouped: Record<string, DetectedDTC[]> = {};
    detectionResult.dtcs.forEach(dtc => {
      const system = dtc.system || 'Unknown';
      if (!grouped[system]) {
        grouped[system] = [];
      }
      grouped[system].push(dtc);
    });

    return grouped;
  }, [detectionResult]);

  // Filter DTCs based on search, system filter, and enabled filter
  const filteredDTCsBySystem = useMemo(() => {
    const filtered: Record<string, DetectedDTC[]> = {};
    const query = searchQuery.toLowerCase().trim();

    Object.entries(dtcsBySystem).forEach(([system, dtcs]) => {
      // Apply system filter
      if (filterSystem && system !== filterSystem) return;

      const matchingDTCs = dtcs.filter(dtc => {
        // Apply search filter
        if (query) {
          const matchesCode = dtc.code.toLowerCase().includes(query);
          const matchesDescription = (dtc.description || '').toLowerCase().includes(query);
          const matchesVagCode = dtc.vagCode.toString().includes(query);
          if (!matchesCode && !matchesDescription && !matchesVagCode) return false;
        }

        return true;
      });

      if (matchingDTCs.length > 0) {
        filtered[system] = matchingDTCs;
      }
    });

    return filtered;
  }, [dtcsBySystem, searchQuery, filterSystem]);

  // Total filtered DTCs count
  const totalFilteredDTCs = useMemo(() => {
    return Object.values(filteredDTCsBySystem).reduce((sum, dtcs) => sum + dtcs.length, 0);
  }, [filteredDTCsBySystem]);

  // Enabled DTCs count
  const enabledDTCsCount = useMemo(() => {
    if (!detectionResult?.dtcs) return 0;
    return detectionResult.dtcs.filter(dtc => dtc.enabled).length;
  }, [detectionResult]);

  // Toggle DTC selection
  const toggleDTC = useCallback((code: string) => {
    setSelectedDTCs(prev => {
      const newSet = new Set(prev);
      if (newSet.has(code)) {
        newSet.delete(code);
      } else {
        newSet.add(code);
      }
      return newSet;
    });
  }, []);

  // Select all visible DTCs (only those that are enabled and can be disabled)
  const selectAllVisible = useCallback(() => {
    const allCodes = new Set<string>();
    Object.values(filteredDTCsBySystem).forEach(dtcs => {
      dtcs.forEach(dtc => {
        if (dtc.enabled && dtc.canDisable !== false) {
          allCodes.add(dtc.code);
        }
      });
    });
    setSelectedDTCs(allCodes);
  }, [filteredDTCsBySystem]);

  // Select all enabled DTCs (only those that can be disabled)
  const selectAllEnabled = useCallback(() => {
    const enabledCodes = new Set<string>();
    Object.values(filteredDTCsBySystem).forEach(dtcs => {
      dtcs.forEach(dtc => {
        if (dtc.enabled && dtc.canDisable !== false) {
          enabledCodes.add(dtc.code);
        }
      });
    });
    setSelectedDTCs(enabledCodes);
  }, [filteredDTCsBySystem]);

  // Clear selection
  const clearSelection = useCallback(() => {
    setSelectedDTCs(new Set());
  }, []);

  // Disable selected DTCs
  const handleDisableSelected = useCallback(() => {
    if (!detectionResult) return;
    const selectedDTCList = detectionResult.dtcs.filter(dtc => selectedDTCs.has(dtc.code) && dtc.enabled);
    if (selectedDTCList.length === 0) return;
    onDisableDTCs(selectedDTCList, detectionResult.codeblocks);
    setSelectedDTCs(new Set());
  }, [selectedDTCs, detectionResult, onDisableDTCs]);
  // Réactiver les DTC désactivés de la sélection (sur demande : pouvoir
  // revenir en arrière sur EDC16 comme sur EDC15)
  const handleEnableSelected = useCallback(() => {
    if (!detectionResult || !onEnableDTCs) return;
    const selectedDTCList = detectionResult.dtcs.filter(dtc => selectedDTCs.has(dtc.code) && !dtc.enabled);
    if (selectedDTCList.length === 0) return;
    onEnableDTCs(selectedDTCList, detectionResult.codeblocks);
    setSelectedDTCs(new Set());
  }, [selectedDTCs, detectionResult, onEnableDTCs]);
  const selectedEnabledCount = useMemo(
    () => (detectionResult?.dtcs || []).filter(dtc => selectedDTCs.has(dtc.code) && dtc.enabled).length,
    [detectionResult, selectedDTCs]);
  const selectedDisabledCount = useMemo(
    () => (detectionResult?.dtcs || []).filter(dtc => selectedDTCs.has(dtc.code) && !dtc.enabled).length,
    [detectionResult, selectedDTCs]);


  // Theme-aware tokens
  const isLight = theme === 'light';
  const ink = isLight ? 'text-[#111827]' : 'text-[#f1f3f5]';
  const muted = isLight ? 'text-[#4b5563]' : 'text-[#98a0ae]';
  const hairline = isLight ? 'border-black/10' : 'border-white/[0.09]';
  const rowHover = isLight ? 'hover:bg-black/[0.03]' : 'hover:bg-white/[0.03]';
  const activePill = isLight
    ? 'border-[#d63626] bg-[#d63626]/[0.06] text-[#111827]'
    : 'border-[#e03e2d] bg-[#e03e2d]/[0.10] text-[#f1f3f5]';
  const idlePill = isLight
    ? 'border-black/10 bg-black/[0.02] text-[#4b5563] hover:bg-black/[0.05]'
    : 'border-white/[0.09] bg-white/[0.02] text-[#98a0ae] hover:bg-white/[0.06]';
  const greenText = ink;
  const redText = isLight ? 'text-[#b82c1e]' : 'text-[#f06a5a]';
  const inputBg = isLight
    ? 'bg-black/[0.03] border-black/[0.12] text-[#111827] placeholder:text-[#6b7280]'
    : 'bg-white/[0.03] border-white/[0.10] text-[#f1f3f5] placeholder:text-[#6b7280]';

  return (
    <div
      className={embedded ? "relative flex h-full w-full" : "fixed inset-0 z-[70] flex items-center justify-center backdrop-blur-sm"}
      style={embedded ? { backgroundColor: 'transparent' } : {
        backgroundColor: '#000000a2',
        animation: isClosing ? 'backdropFadeOut 0.2s ease-out forwards' : 'backdropFadeIn 0.2s ease-out forwards'
      }}
      onClick={embedded ? undefined : onClose}
    >
      <div
        className={embedded ? "relative flex h-full w-full max-w-none max-h-none" : "relative w-full max-w-5xl max-h-[90vh] mx-4"}
        style={{
          animation: embedded ? undefined : (isClosing ? 'modalCollapse 0.2s ease-out forwards' : 'modalExpand 0.2s ease-out forwards')
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={embedded ? "border-0 overflow-hidden flex flex-col w-full h-full" : "border rounded-lg overflow-hidden flex flex-col"} style={{ ...getModalGlassStyle(theme), maxHeight: embedded ? 'none' : '90vh' }}>
          {/* Header */}
          <div className={`px-6 py-5 border-b flex-shrink-0 flex items-start gap-3 ${hairline}`}>
            <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md border ${isLight ? 'border-[#e03e2d]/25 bg-[#e03e2d]/[0.07] text-[#b82c1e]' : 'border-[#e03e2d]/30 bg-[#e03e2d]/[0.12] text-[#f06a5a]'}`}>
              <AlertTriangle className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className={`text-base font-semibold leading-6 tracking-tight ${ink}`}>{t.dtcModal.title}</h2>
              <p className={`mt-0.5 text-sm tabular-nums ${muted}`}>
                {isDetecting ? (
                  <span className="flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {t.dtcModal.detecting}
                  </span>
                ) : detectionResult?.success ? (
                  <>
                    <span className={`font-medium ${ink}`}>{ecuType || t.dtcModal.unknownECU}</span>
                    <span className="mx-2">·</span>
                    <span>{detectionResult.dtcs.length} {t.dtcModal.codesDetected}</span>
                    <span className="mx-2">·</span>
                    <span className={greenText}>{enabledDTCsCount} {t.dtcModal.enabled}</span>
                  </>
                ) : (
                  <span className={redText}>
                    {detectionResult?.errors?.[0] || t.dtcModal.noFileLoaded}
                  </span>
                )}
              </p>
              {/* Disposition compacte : codes commutés par chemin de défaut —
                  sous la ligne du calculateur, couleur secondaire du thème */}
              {!isDetecting && detectionResult?.success && detectionResult.grouped && (
                <p className={`text-xs mt-1 ${muted}`}>{t.dtcModal.groupedNotice}</p>
              )}
            </div>
            <button
              onClick={onClose}
              className={`-mr-1 -mt-1 p-1.5 rounded-md transition-colors ${muted} ${
                isLight ? 'hover:bg-black/5 hover:text-[#111827]' : 'hover:bg-white/5 hover:text-[#f1f3f5]'
              }`}
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Search and Filters */}
          {detectionResult?.success && detectionResult.dtcs.length > 0 && (
            <div className={`px-6 py-3.5 border-b flex-shrink-0 space-y-3 ${hairline}`}>
              <div className="relative">
                <Search className={`absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 ${muted}`} />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t.dtcModal.searchPlaceholder}
                  className={`w-full h-9 pl-9 pr-3 rounded-md border text-sm focus:outline-none focus:border-[#e03e2d] focus:ring-2 focus:ring-[#e03e2d]/25 transition-colors ${inputBg}`}
                />
              </div>

              {/* System Filter Pills */}
              <div className="flex flex-wrap gap-1.5">
                <button
                  onClick={() => setFilterSystem(null)}
                  className={`px-2.5 h-7 text-xs rounded-md border tabular-nums transition-colors ${
                    filterSystem === null ? activePill : idlePill
                  }`}
                >
                  {t.dtcModal.allSystems} ({detectionResult.dtcs.length})
                </button>
                {systems.map(system => {
                  const count = dtcsBySystem[system]?.length || 0;
                  const translatedSystem = translateSystemName(system, language as DTCLanguage);
                  return (
                    <button
                      key={system}
                      onClick={() => setFilterSystem(filterSystem === system ? null : system)}
                      className={`px-2.5 h-7 text-xs rounded-md border tabular-nums transition-colors ${
                        filterSystem === system ? activePill : idlePill
                      }`}
                    >
                      {translatedSystem} ({count})
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* DTC List */}
          <div className="flex-1 overflow-y-auto upload-scroll" style={{ minHeight: 0 }}>
            {isDetecting ? (
              <div className="text-center py-14 px-6">
                <Loader2 className={`w-7 h-7 mx-auto mb-3 animate-spin ${muted}`} />
                <p className={`text-sm font-medium mb-1 ${ink}`}>{t.dtcModal.scanningBinary}</p>
                <p className={`text-sm ${muted}`}>{t.dtcModal.detectingCodes}</p>
              </div>
            ) : !detectionResult?.success ? (
              <div className="text-center py-14 px-6">
                <AlertTriangle className={`w-7 h-7 mx-auto mb-3 ${muted} opacity-50`} />
                <p className={`text-sm font-medium mb-1 ${ink}`}>{t.dtcModal.detectionFailed}</p>
                <p className={`text-sm ${muted}`}>{detectionResult?.errors?.[0] || t.dtcModal.unableToDetect}</p>
              </div>
            ) : detectionResult.dtcs.length === 0 ? (
              <div className="text-center py-14 px-6">
                <Cpu className={`w-7 h-7 mx-auto mb-3 ${muted} opacity-50`} />
                <p className={`text-sm font-medium mb-1 ${ink}`}>{t.dtcModal.noDTCsFound}</p>
                <p className={`text-sm ${muted}`}>{t.dtcModal.noDTCsDetected}</p>
              </div>
            ) : totalFilteredDTCs === 0 ? (
              <div className="text-center py-14 px-6">
                <Search className={`w-7 h-7 mx-auto mb-3 ${muted} opacity-50`} />
                <p className={`text-sm font-medium mb-1 ${ink}`}>{t.dtcModal.noResults}</p>
                <p className={`text-sm ${muted}`}>{t.dtcModal.noMatchingCodes}</p>
              </div>
            ) : (
              <div>
                {Object.entries(filteredDTCsBySystem).map(([system, dtcs]) => {
                  const isExpanded = expandedSystems.has(system) || searchQuery.length > 0;
                  const enabledInSystem = dtcs.filter(d => d.enabled).length;
                  const translatedSystemName = translateSystemName(system, language as DTCLanguage);

                  return (
                    <div key={system} className={`border-b last:border-b-0 ${hairline}`}>
                      {/* System Header */}
                      <button
                        onClick={() => toggleSystem(system)}
                        className={`w-full flex items-center gap-2.5 px-6 py-2.5 text-left ${rowHover} transition-colors`}
                        aria-expanded={isExpanded}
                      >
                        <ChevronRight
                          className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${muted} ${isExpanded ? 'rotate-90' : ''}`}
                        />
                        <span className={`text-sm font-medium ${ink}`}>{translatedSystemName}</span>
                        <span className={`text-xs tabular-nums ${muted}`}>{dtcs.length}</span>
                        {enabledInSystem > 0 && (
                          <span className={`text-xs tabular-nums ${muted}`}>
                            · {enabledInSystem} {t.dtcModal.enabled}
                          </span>
                        )}
                      </button>

                      {/* DTC Items */}
                      <div
                        className={`overflow-hidden transition-all duration-300 ${isExpanded ? 'max-h-[2000px]' : 'max-h-0'}`}
                      >
                        <div className={`border-t ${hairline}`}>
                          {dtcs.map(dtc => {
                            const isSelected = selectedDTCs.has(dtc.code);
                            const canDisable = dtc.canDisable !== false; // Default to true for backward compatibility
                            // Sélectionnable dès qu'un mapping existe : actif (pour désactiver)
                            // ou désactivé (pour réactiver)
                            const isSelectable = canDisable;

                            return (
                              <div
                                key={`${dtc.code}-${dtc.address}`}
                                className={`flex items-center gap-3 px-6 py-2 border-b last:border-b-0 transition-colors ${hairline} ${
                                  isSelectable ? `${rowHover} cursor-pointer` : 'opacity-50 cursor-not-allowed'
                                } ${isSelected ? (isLight ? 'bg-[#d63626]/[0.06]' : 'bg-[#e03e2d]/[0.10]') : ''}`}
                                onClick={() => isSelectable && toggleDTC(dtc.code)}
                                title={!canDisable ? t.dtcModal.noMapping : undefined}
                              >
                                {/* Selection Checkbox */}
                                <span
                                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border transition-colors ${
                                    isSelected
                                      ? 'border-[#e03e2d] bg-[#e03e2d]'
                                      : isSelectable
                                        ? isLight ? 'border-black/25' : 'border-white/25'
                                        : 'border-white/10 opacity-30'
                                  }`}
                                >
                                  {isSelected && <Check className="w-3 h-3 text-white" />}
                                </span>

                                {/* Status Indicator */}
                                <span className={`shrink-0 ${dtc.enabled ? greenText : redText}`}>
                                  {dtc.enabled ? <Power className="w-3.5 h-3.5" /> : <PowerOff className="w-3.5 h-3.5" />}
                                </span>

                                {/* DTC Code */}
                                <span className={`font-mono text-sm font-semibold w-14 shrink-0 tabular-nums ${ink}`}>
                                  {dtc.code}
                                </span>

                                {/* VAG Code */}
                                <span className={`font-mono text-xs w-12 shrink-0 tabular-nums ${muted}`}>
                                  {dtc.vagCode}
                                </span>

                                {/* Description */}
                                <span className={`flex-1 text-sm truncate ${muted}`}>
                                  {translateDTCDescription(dtc.code, dtc.description || '', language as DTCLanguage)}
                                </span>

                                {/* Address */}
                                <span className={`font-mono text-xs hidden md:block shrink-0 tabular-nums ${muted}`}>
                                  0x{dtc.address.toString(16).toUpperCase().padStart(5, '0')}
                                </span>

                                {/* Status Badge */}
                                <span className={`text-[11px] font-medium w-7 text-right shrink-0 tabular-nums ${dtc.enabled ? greenText : redText}`}>
                                  {dtc.enabled ? 'ON' : 'OFF'}
                                </span>

                                {/* No Mapping Indicator */}
                                {!canDisable && (
                                  <span className={`text-[11px] tabular-nums ${muted}`} title={t.dtcModal.noMapping}>
                                    N/A
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Footer with Actions */}
          {detectionResult?.success && detectionResult.dtcs.length > 0 && (
            <div className={`px-6 py-3.5 border-t flex-shrink-0 flex items-center justify-between gap-4 ${hairline}`}>
              <div className="flex items-center gap-3">
                <span className={`text-xs tabular-nums ${muted}`}>
                  {selectedDTCs.size} {t.dtcModal.codesSelected}
                </span>
                <button
                  onClick={clearSelection}
                  className={`text-xs px-2 py-1 rounded-md transition-colors ${muted} ${
                    isLight ? 'hover:bg-black/5 hover:text-[#111827]' : 'hover:bg-white/[0.06] hover:text-[#f1f3f5]'
                  }`}
                >
                  {t.dtcModal.clear}
                </button>
              </div>
              <div className="flex items-center gap-2">
                {onEnableDTCs && (
                  <Button
                    onClick={handleEnableSelected}
                    disabled={selectedDisabledCount === 0}
                    variant="outline"
                    size="sm"
                    className="h-8 px-3 text-xs"
                  >
                    <Power className="w-3.5 h-3.5 mr-1.5" />
                    {t.dtcModal.enableSelected}{selectedDisabledCount > 0 ? ` (${selectedDisabledCount})` : ''}
                  </Button>
                )}
                <Button
                  onClick={handleDisableSelected}
                  disabled={selectedEnabledCount === 0}
                  size="sm"
                  className="h-8 px-3 text-xs bg-[#e03e2d] hover:bg-[#c93324] text-white disabled:opacity-40"
                >
                  <PowerOff className="w-3.5 h-3.5 mr-1.5" />
                  {t.dtcModal.disableSelected}{selectedEnabledCount > 0 ? ` (${selectedEnabledCount})` : ''}
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

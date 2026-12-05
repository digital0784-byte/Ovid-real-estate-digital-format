import React, { useMemo } from "react";
import { 
  TraceablePanel, 
  PanelTraceabilityStatus 
} from "../../types";
import {
  computePanelLife,
  getDesignCycles,
  lifeLevelColorClass,
  lifeLevelLabel,
  PanelDesignLifeSettings,
  PanelLifeLevel,
} from "../../services/panelLifeService";
import { DbService } from "../../services/db";
import { 
  Layers, 
  CheckCircle, 
  ArrowUpRight, 
  Building2, 
  AlertTriangle, 
  Wrench, 
  HelpCircle, 
  Truck, 
  RotateCcw,
  Activity,
  MapPin,
  Gauge
} from "lucide-react";

interface Props {
  panels: TraceablePanel[];
  onFilterStatus: (status: PanelTraceabilityStatus | "ALL") => void;
  selectedStatus: PanelTraceabilityStatus | "ALL";
  isAmharic: boolean;
  lifeSettings?: PanelDesignLifeSettings;
  onFilterLowLife?: (level?: PanelLifeLevel) => void;
}

export const TraceabilityDashboard: React.FC<Props> = ({
  panels,
  onFilterStatus,
  selectedStatus,
  isAmharic,
  lifeSettings,
  onFilterLowLife
}) => {
  const effectiveSettings = lifeSettings || DbService.getCachedPanelLifeSettings();
  const total = panels.length;
  const countByStatus = (status: PanelTraceabilityStatus) => 
    panels.filter(p => p.status === status).length;

  const available = countByStatus("AVAILABLE");
  const issued = countByStatus("ISSUED");
  const installed = countByStatus("INSTALLED");
  const inUse = countByStatus("IN_USE");
  const returned = countByStatus("RETURNED");
  const damaged = countByStatus("DAMAGED");
  const underRepair = countByStatus("UNDER_REPAIR");
  const missing = countByStatus("MISSING");
  const lost = countByStatus("LOST");
  const inTransit = countByStatus("IN_TRANSIT");

  const lifeStats = useMemo(() => {
    const levelCounts: Record<PanelLifeLevel, number> = {
      NEW: 0,
      GOOD: 0,
      WATCH: 0,
      REPLACE_SOON: 0,
      END_OF_LIFE: 0,
    };
    let remainingSum = 0;
    const lowLifePanels: Array<{
      panel: TraceablePanel;
      cycles: number;
      designCycles: number;
      remainingPercent: number;
      level: PanelLifeLevel;
    }> = [];

    for (const p of panels) {
      const cycles = p.castingCyclesCount ?? 0;
      const designCycles = getDesignCycles(
        p,
        effectiveSettings.perType,
        effectiveSettings.defaultCycles
      );
      const info = computePanelLife(cycles, designCycles);
      levelCounts[info.level] += 1;
      remainingSum += info.remainingPercent;
      if (
        info.level === "WATCH" ||
        info.level === "REPLACE_SOON" ||
        info.level === "END_OF_LIFE"
      ) {
        lowLifePanels.push({
          panel: p,
          cycles: info.cycles,
          designCycles: info.designCycles,
          remainingPercent: info.remainingPercent,
          level: info.level,
        });
      }
    }

    lowLifePanels.sort((a, b) => a.remainingPercent - b.remainingPercent);
    const avgRemaining = panels.length > 0 ? Math.round(remainingSum / panels.length) : 100;

    return { levelCounts, avgRemaining, lowLifePanels };
  }, [panels, effectiveSettings]);

  // Breakdown aggregates
  const whCount: Record<string, number> = {};
  const storeCount: Record<string, number> = {};
  const projCount: Record<string, number> = {};
  const floorCount: Record<string, number> = {};

  panels.forEach(p => {
    if (p.currentWarehouseId) {
      whCount[p.currentWarehouseId] = (whCount[p.currentWarehouseId] || 0) + 1;
    }
    if (p.currentSiteStoreId) {
      storeCount[p.currentSiteStoreId] = (storeCount[p.currentSiteStoreId] || 0) + 1;
    }
    if (p.currentProjectId) {
      projCount[p.currentProjectId] = (projCount[p.currentProjectId] || 0) + 1;
    }
    if (p.currentFloorId) {
      floorCount[p.currentFloorId] = (floorCount[p.currentFloorId] || 0) + 1;
    }
  });

  const cards = [
    { status: "ALL", label: isAmharic ? "ጠቅላላ ፓነሎች" : "Total Panels", count: total, color: "border-slate-700 bg-slate-900 text-slate-100", icon: Layers },
    { status: "AVAILABLE", label: isAmharic ? "ዝግጁ / በክምችት" : "Available", count: available, color: "border-emerald-600/40 bg-emerald-950/30 text-emerald-300", icon: CheckCircle },
    { status: "ISSUED", label: isAmharic ? "የወጡ" : "Issued", count: issued, color: "border-amber-600/40 bg-amber-950/30 text-amber-300", icon: ArrowUpRight },
    { status: "INSTALLED", label: isAmharic ? "የተገጠሙ" : "Installed", count: installed, color: "border-blue-600/40 bg-blue-950/30 text-blue-300", icon: Building2 },
    { status: "IN_USE", label: isAmharic ? "በአገልግሎት ላይ" : "In Use", count: inUse, color: "border-indigo-600/40 bg-indigo-950/30 text-indigo-300", icon: Activity },
    { status: "RETURNED", label: isAmharic ? "የተመለሱ" : "Returned", count: returned, color: "border-teal-600/40 bg-teal-950/30 text-teal-300", icon: RotateCcw },
    { status: "IN_TRANSIT", label: isAmharic ? "በጉዞ ላይ" : "In Transit", count: inTransit, color: "border-sky-600/40 bg-sky-950/30 text-sky-300", icon: Truck },
    { status: "DAMAGED", label: isAmharic ? "የተጎዱ" : "Damaged", count: damaged, color: "border-rose-600/40 bg-rose-950/30 text-rose-300", icon: AlertTriangle },
    { status: "UNDER_REPAIR", label: isAmharic ? "በጥገና ላይ" : "Under Repair", count: underRepair, color: "border-orange-600/40 bg-orange-950/30 text-orange-300", icon: Wrench },
    { status: "MISSING", label: isAmharic ? "የጠፉ / የጎደሉ" : "Missing", count: missing, color: "border-red-600/50 bg-red-950/40 text-red-400", icon: HelpCircle },
    { status: "LOST", label: isAmharic ? "የተሰረቁ/የጠፉ" : "Lost", count: lost, color: "border-red-900 bg-red-950/60 text-red-500", icon: HelpCircle },
  ];

  const allLevels: PanelLifeLevel[] = ["NEW", "GOOD", "WATCH", "REPLACE_SOON", "END_OF_LIFE"];

  return (
    <div className="space-y-6">
      {/* KPI Cards Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
        {cards.map(card => {
          const Icon = card.icon;
          const isSelected = selectedStatus === card.status;
          return (
            <button
              key={card.status}
              onClick={() => onFilterStatus(card.status as any)}
              className={`p-3.5 rounded-xl border text-left transition-all duration-150 flex flex-col justify-between cursor-pointer ${card.color} ${
                isSelected ? "ring-2 ring-red-500 shadow-lg scale-[1.02]" : "hover:border-slate-500 opacity-90 hover:opacity-100"
              }`}
            >
              <div className="flex items-center justify-between text-xs font-semibold mb-2 opacity-80">
                <span className="truncate">{card.label}</span>
                <Icon size={15} />
              </div>
              <div className="text-2xl font-black font-mono tracking-tight">{card.count}</div>
              <div className="text-[10px] opacity-60 mt-1">
                {total > 0 ? `${((card.count / total) * 100).toFixed(0)}% of fleet` : "0%"}
              </div>
            </button>
          );
        })}
      </div>

      {/* Location Hierarchy Distribution Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-4">
          <div className="flex items-center space-x-2 text-xs font-bold text-amber-400 mb-3 uppercase tracking-wider">
            <Building2 size={14} />
            <span>{isAmharic ? "ስርጭት በፕሮጀክት" : "Panels by Project"}</span>
          </div>
          <div className="space-y-2 text-xs">
            {Object.keys(projCount).length === 0 ? (
              <p className="text-slate-500 text-[11px]">{isAmharic ? "ምንም አልተገኘም" : "No project assignments"}</p>
            ) : (
              Object.entries(projCount).map(([prj, count]) => (
                <div key={prj} className="flex justify-between items-center py-1 border-b border-slate-800/60">
                  <span className="text-slate-300 font-medium truncate">{prj}</span>
                  <span className="font-mono bg-slate-800 px-2 py-0.5 rounded text-amber-300 font-bold">{count}</span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-4">
          <div className="flex items-center space-x-2 text-xs font-bold text-blue-400 mb-3 uppercase tracking-wider">
            <MapPin size={14} />
            <span>{isAmharic ? "ስርጭት በመጋዘን / ስቶር" : "Panels by Facility"}</span>
          </div>
          <div className="space-y-2 text-xs">
            {Object.entries({ ...whCount, ...storeCount }).map(([fac, count]) => (
              <div key={fac} className="flex justify-between items-center py-1 border-b border-slate-800/60">
                <span className="text-slate-300 font-medium truncate">{fac}</span>
                <span className="font-mono bg-slate-800 px-2 py-0.5 rounded text-blue-300 font-bold">{count}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-4">
          <div className="flex items-center space-x-2 text-xs font-bold text-rose-400 mb-3 uppercase tracking-wider">
            <AlertTriangle size={14} />
            <span>{isAmharic ? "ልዩ ትኩረት የሚሹ ፓነሎች" : "Alerts & Scans Required"}</span>
          </div>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between items-center py-1 border-b border-slate-800/60">
              <span className="text-rose-300">{isAmharic ? "ብልሽት ያለባቸው (Damaged)" : "Damaged Panels"}</span>
              <span className="font-mono bg-rose-950/60 border border-rose-800 text-rose-300 px-2 py-0.5 rounded font-bold">{damaged}</span>
            </div>
            <div className="flex justify-between items-center py-1 border-b border-slate-800/60">
              <span className="text-red-400">{isAmharic ? "የጠፉ / የጎደሉ (Missing)" : "Missing Panels"}</span>
              <span className="font-mono bg-red-950/60 border border-red-800 text-red-300 px-2 py-0.5 rounded font-bold">{missing}</span>
            </div>
            <div className="flex justify-between items-center py-1 border-b border-slate-800/60">
              <span className="text-orange-300">{isAmharic ? "በጥገና ላይ ያሉ (Repair)" : "Under Repair"}</span>
              <span className="font-mono bg-orange-950/60 border border-orange-800 text-orange-300 px-2 py-0.5 rounded font-bold">{underRepair}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Panels Near End of Life Card */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div className="flex items-center space-x-2.5">
            <Gauge size={16} className="text-amber-400" />
            <div>
              <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                {isAmharic ? "ለመጠናቀቅ የቀረቡ ፓነሎች" : "Panels near end of life"}
              </h3>
              <p className="text-[11px] text-slate-400">
                {isAmharic ? "የፓነል አጠቃላይ ቀሪ የአገልግሎት ዕድሜ አማካይ:" : "Fleet average remaining life:"}{" "}
                <strong className="text-white font-mono">{lifeStats.avgRemaining}%</strong>
              </p>
            </div>
          </div>
          {onFilterLowLife && (
            <button
              type="button"
              onClick={() => onFilterLowLife()}
              className="px-3 py-1.5 bg-red-600 hover:bg-red-500 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer self-start sm:self-auto"
            >
              {isAmharic
                ? `ዝቅተኛ ዕድሜ ያላቸውን አጣራ (${lifeStats.lowLifePanels.length})`
                : `Filter low-life panels (${lifeStats.lowLifePanels.length})`}
            </button>
          )}
        </div>

        {/* Per-level breakdown */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {allLevels.map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => onFilterLowLife?.(lvl)}
              className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 hover:border-slate-600 text-left transition-colors cursor-pointer"
            >
              <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold border ${lifeLevelColorClass(lvl)}`}>
                {lifeLevelLabel(lvl, isAmharic)}
              </span>
              <div className="text-lg font-black font-mono text-white mt-1.5">
                {lifeStats.levelCounts[lvl]}
              </div>
            </button>
          ))}
        </div>

        {/* Sorted Watch / Replace Soon / End of Life list */}
        {lifeStats.lowLifePanels.length === 0 ? (
          <p className="text-xs text-slate-500">
            {isAmharic
              ? "በአሁኑ ጊዜ በክትትል ወይም በመተካት ደረጃ ላይ ያለ ፓነል የለም።"
              : "No panels are currently at Watch, Replace soon, or End of life."}
          </p>
        ) : (
          <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
            {lifeStats.lowLifePanels.slice(0, 12).map(({ panel, cycles, designCycles, remainingPercent, level }) => (
              <div
                key={panel.panelId}
                className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-xs"
              >
                <div>
                  <span className="font-mono font-bold text-white">{panel.serialNumber}</span>{" "}
                  <span className="text-slate-400">({panel.panelCode})</span>
                  <div className="text-[10px] text-slate-500">{panel.currentLocation}</div>
                </div>
                <div className="flex items-center space-x-2">
                  <span className="font-mono text-slate-300">
                    {cycles} / {designCycles}
                  </span>
                  <span className="font-mono font-bold text-white">{remainingPercent}%</span>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${lifeLevelColorClass(level)}`}>
                    {lifeLevelLabel(level, isAmharic)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

import React, { useState, useMemo, useEffect } from "react";
import { QRCodeSVG } from "qrcode.react";
import { 
  TraceablePanel, 
  PanelTraceabilityStatus, 
  PanelPhysicalCondition,
  RegisteredSite
} from "../../types";
import { PanelTraceabilityService } from "../../services/panelTraceabilityService";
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
  Search, 
  QrCode, 
  Eye, 
  Layers, 
  MapPin, 
  Plus, 
  Printer,
  X,
  CheckSquare,
  AlertTriangle
} from "lucide-react";

export type RegistryLifeFilter = "ALL" | "LOW_LIFE" | PanelLifeLevel;

interface Props {
  panels: TraceablePanel[];
  onSelectPanel: (panel: TraceablePanel) => void;
  onOpenRegisterModal: () => void;
  onOpenReprintModal?: (panel: TraceablePanel) => void;
  isAmharic: boolean;
  selectedStatus: PanelTraceabilityStatus | "ALL";
  onStatusChange: (status: PanelTraceabilityStatus | "ALL") => void;
  lifeFilter?: RegistryLifeFilter;
  onLifeFilterChange?: (val: RegistryLifeFilter) => void;
  lifeSettings?: PanelDesignLifeSettings;
  onRefresh?: () => void;
  currentUser?: { id: string; name: string; role: string };
}

export const PanelRegistryTable: React.FC<Props> = ({
  panels,
  onSelectPanel,
  onOpenRegisterModal,
  onOpenReprintModal,
  isAmharic,
  selectedStatus,
  onStatusChange,
  lifeFilter,
  onLifeFilterChange,
  lifeSettings,
  onRefresh,
  currentUser
}) => {
  const t = (en: string, am: string) => (isAmharic ? am : en);

  const [searchTerm, setSearchTerm] = useState("");
  const [filterCategory, setFilterCategory] = useState<string>("ALL");
  const [filterCondition, setFilterCondition] = useState<string>("ALL");
  const [localLifeFilter, setLocalLifeFilter] = useState<RegistryLifeFilter>("ALL");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkMessage, setBulkMessage] = useState<string>("");
  const [bulkError, setBulkError] = useState<string>("");
  const [viewQrPanel, setViewQrPanel] = useState<TraceablePanel | null>(null);

  const [sites, setSites] = useState<RegisteredSite[]>(() =>
    DbService.getCachedRegisteredSites()
  );
  const [bulkSiteId, setBulkSiteId] = useState<string>(() => DbService.getCachedRegisteredSites()[0]?.id || "");
  const [bulkBuilding, setBulkBuilding] = useState<string>("");
  const [bulkFloor, setBulkFloor] = useState<string>("");
  const [bulkZone, setBulkZone] = useState<string>("");

  useEffect(() => {
    DbService.getRegisteredSites()
      .then((loaded) => {
        if (loaded && loaded.length > 0) setSites(loaded);
      })
      .catch(() => {});
  }, []);

  const selectedBulkSite = useMemo(
    () => sites.find(s => s.id === bulkSiteId) || sites[0],
    [sites, bulkSiteId]
  );

  const bulkFloorOptions = useMemo(() => {
    const count = Math.max(0, Number(selectedBulkSite?.floorsCount) || 0);
    const list: string[] = ["Ground"];
    for (let i = 1; i <= count; i++) {
      list.push(`Floor ${i}`);
    }
    if (bulkFloor && !list.includes(bulkFloor)) list.push(bulkFloor);
    return list;
  }, [selectedBulkSite, bulkFloor]);

  const bulkZoneOptions = useMemo(() => {
    const count = Math.max(0, Number(selectedBulkSite?.zonesPerFloor) || 0);
    const list: string[] = [];
    for (let i = 1; i <= count; i++) {
      list.push(`Zone ${String(i).padStart(2, "0")}`);
    }
    if (bulkZone && !list.includes(bulkZone)) list.push(bulkZone);
    return list;
  }, [selectedBulkSite, bulkZone]);

  const activeLifeFilter = lifeFilter ?? localLifeFilter;
  const setActiveLifeFilter = onLifeFilterChange ?? setLocalLifeFilter;
  const effectiveSettings = lifeSettings || DbService.getCachedPanelLifeSettings();

  const canDisassemble = PanelTraceabilityService.getPermittedActions(
    currentUser?.role || "Super Admin"
  ).includes("DISASSEMBLE");

  const getPanelLife = (p: TraceablePanel) => {
    const cycles = p.castingCyclesCount ?? 0;
    const designCycles = getDesignCycles(
      p,
      effectiveSettings.perType,
      effectiveSettings.defaultCycles
    );
    return computePanelLife(cycles, designCycles);
  };

  const filteredPanels = useMemo(() => {
    return panels.filter(panel => {
      // Status filter
      if (selectedStatus !== "ALL" && panel.status !== selectedStatus) return false;
      // Category filter
      if (filterCategory !== "ALL" && panel.panelCategory !== filterCategory) return false;
      // Condition filter
      if (filterCondition !== "ALL" && panel.condition !== filterCondition) return false;
      // Service life filter
      if (activeLifeFilter !== "ALL") {
        const life = computePanelLife(
          panel.castingCyclesCount ?? 0,
          getDesignCycles(panel, effectiveSettings.perType, effectiveSettings.defaultCycles)
        );
        if (activeLifeFilter === "LOW_LIFE") {
          if (
            life.level !== "WATCH" &&
            life.level !== "REPLACE_SOON" &&
            life.level !== "END_OF_LIFE"
          ) {
            return false;
          }
        } else if (life.level !== activeLifeFilter) {
          return false;
        }
      }

      // Multi-field global search term (Section 13)
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const matches = 
          panel.serialNumber.toLowerCase().includes(q) ||
          panel.panelCode.toLowerCase().includes(q) ||
          panel.QRCode.toLowerCase().includes(q) ||
          panel.barcode.toLowerCase().includes(q) ||
          panel.panelType.toLowerCase().includes(q) ||
          panel.dimensions.toLowerCase().includes(q) ||
          panel.currentLocation.toLowerCase().includes(q) ||
          (panel.currentProjectId && panel.currentProjectId.toLowerCase().includes(q)) ||
          (panel.currentBuildingId && panel.currentBuildingId.toLowerCase().includes(q)) ||
          (panel.currentFloorId && panel.currentFloorId.toLowerCase().includes(q)) ||
          (panel.currentZoneId && panel.currentZoneId.toLowerCase().includes(q)) ||
          (panel.assignedTeamLeaderId && panel.assignedTeamLeaderId.toLowerCase().includes(q)) ||
          (panel.assignedGangChiefId && panel.assignedGangChiefId.toLowerCase().includes(q)) ||
          panel.status.toLowerCase().includes(q) ||
          panel.condition.toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [panels, selectedStatus, filterCategory, filterCondition, activeLifeFilter, effectiveSettings, searchTerm]);

  const syncBulkDefaults = (nextIds: string[]) => {
    setBulkError("");
    if (nextIds.length === 0) return;
    const first = panels.find(p => p.panelId === nextIds[0]);
    if (first) {
      if (!bulkBuilding && first.currentBuildingId) setBulkBuilding(first.currentBuildingId);
      if (!bulkFloor && first.currentFloorId) setBulkFloor(first.currentFloorId);
      if (!bulkZone && first.currentZoneId) setBulkZone(first.currentZoneId);
      if (first.currentSiteId) setBulkSiteId(first.currentSiteId);
    }
  };

  const toggleSelection = (panelId: string) => {
    setSelectedIds(prev => {
      const next = prev.includes(panelId)
        ? prev.filter(id => id !== panelId)
        : [...prev, panelId];
      syncBulkDefaults(next);
      return next;
    });
  };

  const toggleAllVisible = () => {
    const visibleIds = filteredPanels.map(p => p.panelId);
    const allSelected = visibleIds.length > 0 && visibleIds.every(id => selectedIds.includes(id));
    if (allSelected) {
      const next = selectedIds.filter(id => !visibleIds.includes(id));
      setSelectedIds(next);
    } else {
      const next = Array.from(new Set([...selectedIds, ...visibleIds]));
      syncBulkDefaults(next);
      setSelectedIds(next);
    }
  };

  const handleBulkStrip = () => {
    if (selectedIds.length === 0) return;
    setBulkError("");
    if (!bulkBuilding.trim() || !bulkFloor.trim()) {
      setBulkError(t("Select building and floor", "እባክዎ ህንፃ እና ወለል ይምረጡ"));
      return;
    }

    const actor = currentUser || { id: "USER-ADMIN-01", name: "Administrator", role: "Super Admin" };
    const result = PanelTraceabilityService.bulkDisassemble({
      panelIds: selectedIds,
      siteId: selectedBulkSite?.id || bulkSiteId || undefined,
      siteName: selectedBulkSite?.projectName,
      buildingId: bulkBuilding.trim(),
      floorId: bulkFloor.trim(),
      zoneId: bulkZone.trim() || undefined,
      toLocation: [
        selectedBulkSite?.projectName || bulkSiteId,
        bulkBuilding.trim(),
        bulkFloor.trim(),
        bulkZone.trim(),
      ]
        .filter(Boolean)
        .join(" → "),
      reason: "Casting cycle completed — bulk panel strip",
      notes: "Bulk pour completion from Panel Master Registry",
      user: actor,
    });
    setBulkMessage(
      isAmharic
        ? `${result.succeededCount} ፓነሎች ተፈተዋል`
        : `${result.succeededCount} panel(s) stripped`
    );
    setSelectedIds([]);
    onRefresh?.();
    setTimeout(() => setBulkMessage(""), 3500);
  };

  const getStatusBadge = (status: PanelTraceabilityStatus) => {
    const badges: Record<PanelTraceabilityStatus, string> = {
      AVAILABLE: "bg-emerald-950/70 border-emerald-700 text-emerald-300",
      RESERVED: "bg-blue-950/70 border-blue-700 text-blue-300",
      REQUESTED: "bg-amber-950/70 border-amber-700 text-amber-300",
      APPROVED: "bg-cyan-950/70 border-cyan-700 text-cyan-300",
      ISSUED: "bg-amber-950/70 border-amber-600 text-amber-200",
      IN_TRANSIT: "bg-sky-950/70 border-sky-700 text-sky-300",
      AT_SITE_STORE: "bg-teal-950/70 border-teal-700 text-teal-300",
      ASSIGNED: "bg-indigo-950/70 border-indigo-700 text-indigo-300",
      INSTALLED: "bg-blue-950/70 border-blue-600 text-blue-200 font-bold",
      IN_USE: "bg-violet-950/70 border-violet-700 text-violet-300",
      DISASSEMBLED: "bg-slate-800 border-slate-600 text-slate-300",
      RETURNED: "bg-emerald-950/70 border-emerald-600 text-emerald-200",
      DAMAGED: "bg-rose-950/80 border-rose-700 text-rose-300 font-bold animate-pulse",
      UNDER_REPAIR: "bg-orange-950/70 border-orange-700 text-orange-300",
      MISSING: "bg-red-950/90 border-red-700 text-red-300 font-bold",
      LOST: "bg-red-950 border-red-800 text-red-400",
      RETIRED: "bg-slate-900 border-slate-700 text-slate-500 line-through"
    };
    return badges[status] || "bg-slate-800 text-slate-300";
  };

  const getConditionBadge = (cond: PanelPhysicalCondition) => {
    const badges: Record<PanelPhysicalCondition, string> = {
      NEW: "text-emerald-400 border-emerald-800/80 bg-emerald-950/40",
      GOOD: "text-emerald-300 border-emerald-800/60 bg-emerald-950/30",
      USED_GOOD: "text-blue-300 border-blue-800/60 bg-blue-950/30",
      MINOR_DAMAGE: "text-amber-300 border-amber-800/60 bg-amber-950/30",
      DAMAGED: "text-rose-400 border-rose-800/80 bg-rose-950/40 font-bold",
      CRITICAL_DAMAGE: "text-red-400 border-red-800 bg-red-950/60 font-bold",
      UNDER_REPAIR: "text-orange-300 border-orange-800/80 bg-orange-950/40",
      UNUSABLE: "text-slate-400 border-slate-700 bg-slate-900"
    };
    return badges[cond] || "text-slate-400";
  };

  return (
    <div className="space-y-4">
      {/* Search and Filters Bar */}
      <div className="bg-slate-900/90 border border-slate-800 p-4 rounded-xl flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between shadow-md">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder={isAmharic 
              ? "በሲሪያል፣ QR፣ ባርኮድ፣ ዓይነት፣ ሳይዝ፣ ፕሮጀክት ወይም ዞን ፈልግ..." 
              : "Search by Serial, QR, Barcode, Type, Dimension, Location, Team..."}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-slate-950 border border-slate-700/80 rounded-lg text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-red-500 transition-colors"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Status Dropdown */}
          <select
            value={selectedStatus}
            onChange={(e) => onStatusChange(e.target.value as any)}
            className="bg-slate-950 border border-slate-700/80 text-slate-200 text-xs rounded-lg px-3 py-2 focus:outline-none focus:border-red-500"
          >
            <option value="ALL">{isAmharic ? "ሁሉም ሁኔታ (All Status)" : "All Status"}</option>
            <option value="AVAILABLE">AVAILABLE (ዝግጁ)</option>
            <option value="AT_SITE_STORE">AT_SITE_STORE (በስቶር ውስጥ)</option>
            <option value="ISSUED">ISSUED (የወጣ)</option>
            <option value="ASSIGNED">ASSIGNED (የተመደበ)</option>
            <option value="INSTALLED">INSTALLED (የተገጠመ)</option>
            <option value="IN_USE">IN_USE (በአገልግሎት)</option>
            <option value="DISASSEMBLED">DISASSEMBLED (የተነሳ)</option>
            <option value="RETURNED">RETURNED (የተመለሰ)</option>
            <option value="DAMAGED">DAMAGED (የተጎዳ)</option>
            <option value="UNDER_REPAIR">UNDER_REPAIR (በጥገና ላይ)</option>
            <option value="MISSING">MISSING (የጠፋ)</option>
            <option value="IN_TRANSIT">IN_TRANSIT (በጉዞ ላይ)</option>
          </select>

          {/* Condition Dropdown */}
          <select
            value={filterCondition}
            onChange={(e) => setFilterCondition(e.target.value)}
            className="bg-slate-950 border border-slate-700/80 text-slate-200 text-xs rounded-lg px-3 py-2 focus:outline-none focus:border-red-500"
          >
            <option value="ALL">{isAmharic ? "ሁሉም ይዞታ (Condition)" : "All Conditions"}</option>
            <option value="NEW">NEW (አዲስ)</option>
            <option value="GOOD">GOOD (ጥሩ)</option>
            <option value="USED_GOOD">USED_GOOD (ያገለገለ-ጥሩ)</option>
            <option value="MINOR_DAMAGE">MINOR_DAMAGE (ቀላል ብልሽት)</option>
            <option value="DAMAGED">DAMAGED (የተጎዳ)</option>
            <option value="CRITICAL_DAMAGE">CRITICAL_DAMAGE (ከባድ ጉዳት)</option>
            <option value="UNDER_REPAIR">UNDER_REPAIR (በጥገና ላይ)</option>
            <option value="UNUSABLE">UNUSABLE (ከጥቅም ውጪ)</option>
          </select>

          {/* Service Life Dropdown */}
          <select
            value={activeLifeFilter}
            onChange={(e) => setActiveLifeFilter(e.target.value as RegistryLifeFilter)}
            className="bg-slate-950 border border-slate-700/80 text-slate-200 text-xs rounded-lg px-3 py-2 focus:outline-none focus:border-red-500"
          >
            <option value="ALL">{isAmharic ? "ሁሉም የአገልግሎት ዕድሜ" : "All Service Life"}</option>
            <option value="LOW_LIFE">{isAmharic ? "ዝቅተኛ ዕድሜ (≤ 39%)" : "Low Life (≤ 39%)"}</option>
            <option value="NEW">{lifeLevelLabel("NEW", isAmharic)}</option>
            <option value="GOOD">{lifeLevelLabel("GOOD", isAmharic)}</option>
            <option value="WATCH">{lifeLevelLabel("WATCH", isAmharic)}</option>
            <option value="REPLACE_SOON">{lifeLevelLabel("REPLACE_SOON", isAmharic)}</option>
            <option value="END_OF_LIFE">{lifeLevelLabel("END_OF_LIFE", isAmharic)}</option>
          </select>

          <button
            onClick={onOpenRegisterModal}
            className="px-3.5 py-2 bg-red-600 hover:bg-red-500 text-white rounded-lg text-xs font-bold transition-all flex items-center space-x-1.5 shadow-md shadow-red-950/40 cursor-pointer"
          >
            <Plus size={14} />
            <span>{isAmharic ? "አዲስ ፓነል መዝግብ" : "Register Panel"}</span>
          </button>
        </div>
      </div>

      {/* Bulk Action Bar */}
      {(selectedIds.length > 0 || bulkMessage) && (
        <div className="bg-slate-900 border border-amber-700/60 rounded-xl px-4 py-3 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center space-x-2 text-amber-300 font-semibold">
              <CheckSquare size={14} />
              <span>
                {bulkMessage
                  ? bulkMessage
                  : isAmharic
                    ? `${selectedIds.length} ፓነሎች ተመርጠዋል`
                    : `${selectedIds.length} panel(s) selected`}
              </span>
            </div>
            {selectedIds.length > 0 && canDisassemble && (
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label={t("Site", "ሳይት")}
                  value={bulkSiteId}
                  onChange={(e) => setBulkSiteId(e.target.value)}
                  className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-white"
                >
                  {sites.map((s) => (
                    <option key={s.id} value={s.id}>{s.projectName}</option>
                  ))}
                </select>
                <input
                  type="text"
                  aria-label={t("Building", "ህንፃ")}
                  placeholder={t("Building *", "ህንፃ *")}
                  value={bulkBuilding}
                  onChange={(e) => {
                    setBulkBuilding(e.target.value);
                    if (bulkError) setBulkError("");
                  }}
                  className="w-28 bg-slate-950 border border-slate-700 rounded px-2 py-1 text-white placeholder-slate-500"
                />
                <select
                  aria-label={t("Floor", "ወለል")}
                  value={bulkFloor}
                  onChange={(e) => {
                    setBulkFloor(e.target.value);
                    if (bulkError) setBulkError("");
                  }}
                  className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-white"
                >
                  <option value="">{t("Floor *", "ወለል *")}</option>
                  {bulkFloorOptions.map((fl) => (
                    <option key={fl} value={fl}>{fl}</option>
                  ))}
                </select>
                <select
                  aria-label={t("Zone", "ዞን")}
                  value={bulkZone}
                  onChange={(e) => setBulkZone(e.target.value)}
                  className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-white"
                >
                  <option value="">{t("No zone", "ዞን የለም")}</option>
                  {bulkZoneOptions.map((z) => (
                    <option key={z} value={z}>{z}</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleBulkStrip}
                  className="px-3 py-1.5 bg-red-600 hover:bg-red-500 text-white rounded-lg font-bold cursor-pointer"
                >
                  {isAmharic ? "ጣሪያ ተሞልቶ ፓነል ተፈታ" : "Complete pour / Strip panel"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedIds([]);
                    setBulkError("");
                  }}
                  className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg font-semibold cursor-pointer"
                >
                  {isAmharic ? "አጽዳ" : "Clear"}
                </button>
              </div>
            )}
          </div>
          {bulkError && (
            <div className="flex items-center space-x-1.5 text-red-300 bg-red-950/60 border border-red-800 rounded-lg px-3 py-1.5">
              <AlertTriangle size={13} className="shrink-0 text-red-400" />
              <span>{bulkError}</span>
            </div>
          )}
        </div>
      )}

      {/* Results Count */}
      <div className="flex justify-between items-center text-xs text-slate-400 px-1">
        <span>
          {isAmharic ? "የተገኙ ፓነሎች:" : "Showing panels:"} <strong className="text-white font-mono">{filteredPanels.length}</strong> / {panels.length}
        </span>
        {(searchTerm || activeLifeFilter !== "ALL") && (
          <button 
            onClick={() => {
              setSearchTerm("");
              setActiveLifeFilter("ALL");
            }} 
            className="text-red-400 hover:underline cursor-pointer"
          >
            {isAmharic ? "ፍለጋ አጽዳ" : "Clear filter"}
          </button>
        )}
      </div>

      {/* Panels Table */}
      <div className="overflow-x-auto bg-slate-900 border border-slate-800 rounded-xl shadow-lg">
        <table className="w-full text-left text-xs text-slate-300">
          <thead className="bg-slate-950 text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-800 font-bold">
            <tr>
              <th className="px-3 py-3 w-8">
                <input
                  type="checkbox"
                  aria-label="Select all visible panels"
                  checked={filteredPanels.length > 0 && filteredPanels.every(p => selectedIds.includes(p.panelId))}
                  onChange={toggleAllVisible}
                  className="rounded border-slate-700 bg-slate-900"
                />
              </th>
              <th className="px-4 py-3">{isAmharic ? "ሲሪያል ቁጥር / QR" : "Serial / QR"}</th>
              <th className="px-3 py-3">{isAmharic ? "የፓነል ኮድ እና ዓይነት" : "Panel Code & Type"}</th>
              <th className="px-3 py-3">{isAmharic ? "ልኬት (Dimensions)" : "Dimensions"}</th>
              <th className="px-3 py-3">{isAmharic ? "ሁኔታ (Status)" : "Status"}</th>
              <th className="px-3 py-3">{isAmharic ? "ይዞታ (Condition)" : "Condition"}</th>
              <th className="px-3 py-3">{isAmharic ? "የአገልግሎት ዕድሜ" : "Service Life"}</th>
              <th className="px-3 py-3">{isAmharic ? "ወቅታዊ መገኛ" : "Current Location"}</th>
              <th className="px-3 py-3">{isAmharic ? "ተቀጥላዎች (Accessories)" : "Accessories"}</th>
              <th className="px-3 py-3 text-right">{isAmharic ? "እርምጃ" : "Actions"}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60 font-medium">
            {filteredPanels.length === 0 ? (
              <tr>
                <td colSpan={10} className="text-center py-12 text-slate-500">
                  <div className="flex flex-col items-center justify-center space-y-2">
                    <Layers size={28} className="text-slate-600" />
                    <p>{isAmharic ? "ምንም የሚዛመድ ፓነል አልተገኘም" : "No matching panels found"}</p>
                  </div>
                </td>
              </tr>
            ) : (
              filteredPanels.map((p) => {
                const life = getPanelLife(p);
                return (
                <tr 
                  key={p.panelId}
                  className="hover:bg-slate-800/50 transition-colors group cursor-pointer"
                  onClick={() => onSelectPanel(p)}
                >
                  <td className="px-3 py-3" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      aria-label={`Select ${p.serialNumber}`}
                      checked={selectedIds.includes(p.panelId)}
                      onChange={() => toggleSelection(p.panelId)}
                      className="rounded border-slate-700 bg-slate-900"
                    />
                  </td>
                  <td className="px-4 py-3 font-mono font-bold text-white whitespace-nowrap">
                    <div className="flex items-center space-x-2">
                      <div className="w-6 h-6 rounded bg-slate-800 border border-slate-700 flex items-center justify-center text-red-400 group-hover:border-red-500">
                        <QrCode size={13} />
                      </div>
                      <div>
                        <div>{p.serialNumber}</div>
                        <div className="text-[10px] text-slate-500 font-normal font-sans">{p.panelId}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <div className="font-semibold text-slate-100">{p.panelCode}</div>
                    <div className="text-[10px] text-slate-400">{p.panelCategory}</div>
                    {p.stairConfig && (
                      <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded text-[9px] bg-purple-950 text-purple-300 border border-purple-800">
                        Stair Config
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-3 text-slate-300 font-mono whitespace-nowrap">
                    {p.dimensions}
                    {p.weight && (
                      <span className="block text-[10px] text-slate-500">{p.weight} kg</span>
                    )}
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] border ${getStatusBadge(p.status)}`}>
                      {p.status}
                    </span>
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap">
                    <span className={`px-2 py-0.5 rounded border text-[10px] ${getConditionBadge(p.condition)}`}>
                      {p.condition}
                    </span>
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap">
                    <div className="font-mono text-white font-bold">
                      {life.cycles} / {life.designCycles}
                    </div>
                    <div className="flex items-center space-x-1.5 mt-0.5">
                      <span className="text-[10px] font-mono text-slate-300">{life.remainingPercent}%</span>
                      <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold border ${lifeLevelColorClass(life.level)}`}>
                        {lifeLevelLabel(life.level, isAmharic)}
                      </span>
                    </div>
                  </td>
                  <td className="px-3 py-3 max-w-[200px] truncate text-slate-300" title={p.currentLocation}>
                    <div className="flex items-center space-x-1.5">
                      <MapPin size={12} className="text-amber-400 shrink-0" />
                      <span className="truncate">{p.currentLocation}</span>
                    </div>
                    {p.assignedTeamLeaderId && (
                      <div className="text-[10px] text-slate-500 truncate">Leader: {p.assignedTeamLeaderId}</div>
                    )}
                  </td>
                  <td className="px-3 py-3 text-slate-400">
                    {p.associatedAccessories && p.associatedAccessories.length > 0 ? (
                      <span className="px-1.5 py-0.5 bg-slate-800 rounded text-[10px] text-cyan-300 font-mono">
                        {p.associatedAccessories.length} items
                      </span>
                    ) : (
                      <span className="text-slate-600 text-[10px]">-</span>
                    )}
                  </td>
                  <td className="px-3 py-3 text-right whitespace-nowrap">
                    <div className="flex items-center justify-end space-x-1.5">
                      {/* VIEW QR button */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setViewQrPanel(p);
                        }}
                        className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-700 hover:border-cyan-600 rounded text-[10px] font-bold transition-colors flex items-center space-x-1 cursor-pointer"
                        title={isAmharic ? "QR በሙሉ መጠን እይ" : "View QR Code"}
                      >
                        <Eye size={11} className="text-cyan-400" />
                        <span>VIEW QR</span>
                      </button>

                      {/* PRINT QR button */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setViewQrPanel(p);
                          setTimeout(() => window.print(), 100);
                        }}
                        className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-slate-700 hover:border-emerald-600 rounded text-[10px] font-bold transition-colors flex items-center space-x-1 cursor-pointer"
                        title={isAmharic ? "QR መለያ አትም" : "Print QR Label"}
                      >
                        <Printer size={11} className="text-emerald-400" />
                        <span>PRINT QR</span>
                      </button>

                      {/* REPRINT QR button */}
                      {onOpenReprintModal && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenReprintModal(p);
                          }}
                          className="px-2 py-1 bg-amber-950/70 hover:bg-amber-900/90 text-amber-300 border border-amber-800/60 rounded text-[10px] font-bold transition-colors flex items-center space-x-1 cursor-pointer"
                          title={isAmharic ? "QR መልሰህ አትም (Reprint QR)" : "Reprint QR Label"}
                        >
                          <QrCode size={11} className="text-amber-400" />
                          <span>REPRINT QR</span>
                        </button>
                      )}

                      {/* Inspect details button */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectPanel(p);
                        }}
                        className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded text-[10px] font-semibold transition-colors flex items-center space-x-1 cursor-pointer"
                        title={isAmharic ? "ዝርዝር መረጃ" : "Inspect Details"}
                      >
                        <span>{isAmharic ? "ዝርዝር" : "Inspect"}</span>
                      </button>
                    </div>
                  </td>
                </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* VIEW QR MODAL OVERLAY */}
      {viewQrPanel && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 w-full max-w-md rounded-2xl shadow-2xl p-6 text-center space-y-4">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <div className="flex items-center space-x-2 text-left">
                <div className="w-8 h-8 rounded-lg bg-red-600/20 border border-red-500/40 flex items-center justify-center text-red-500">
                  <QrCode size={16} />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-white">
                    {isAmharic ? "የፓነል QR መለያ እና ማተሚያ" : "Panel QR Identification Tag"}
                  </h4>
                  <p className="text-[10px] text-slate-400 font-mono">{viewQrPanel.serialNumber}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewQrPanel(null)}
                className="p-1 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* High-Performance Vector SVG QR Code */}
            <div className="p-4 bg-white rounded-2xl border-2 border-slate-900 mx-auto inline-flex flex-col items-center justify-center shadow-lg">
              <QRCodeSVG
                value={viewQrPanel.QRCode || `DIGITAL-ERP://PANEL/${viewQrPanel.serialNumber}`}
                size={170}
                level="M"
              />
              <span className="text-[10px] font-mono font-bold text-slate-900 mt-2 tracking-wider">
                PANEL IDENTITY VERIFIED
              </span>
            </div>

            {/* Panel Metadata Details */}
            <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800 text-xs font-mono space-y-1.5 text-left">
              <div className="flex justify-between">
                <span className="text-slate-500">Panel ID:</span>
                <span className="text-slate-200 font-bold">{viewQrPanel.panelId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Serial Number:</span>
                <span className="text-amber-400 font-bold">{viewQrPanel.serialNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Panel Code:</span>
                <span className="text-white font-bold">{viewQrPanel.panelCode}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Category / Dim:</span>
                <span className="text-slate-300">{viewQrPanel.panelCategory} ({viewQrPanel.dimensions})</span>
              </div>
              <div className="flex justify-between truncate">
                <span className="text-slate-500">Location:</span>
                <span className="text-slate-300 truncate max-w-[210px]" title={viewQrPanel.currentLocation}>{viewQrPanel.currentLocation}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">QR Identity:</span>
                <span className="text-red-400 text-[11px] truncate max-w-[210px]" title={viewQrPanel.QRCode}>{viewQrPanel.QRCode}</span>
              </div>
            </div>

            {/* Quick Action Buttons: PRINT QR, REPRINT QR, CLOSE */}
            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="py-2.5 px-3 bg-red-600 hover:bg-red-500 text-white rounded-xl text-xs font-bold flex items-center justify-center space-x-1.5 shadow-md shadow-red-950/50 cursor-pointer"
              >
                <Printer size={14} />
                <span>{isAmharic ? "QR አትም" : "PRINT QR"}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const p = viewQrPanel;
                  setViewQrPanel(null);
                  if (onOpenReprintModal) onOpenReprintModal(p);
                }}
                className="py-2.5 px-3 bg-amber-950/80 hover:bg-amber-900 text-amber-300 border border-amber-700/60 rounded-xl text-xs font-bold flex items-center justify-center space-x-1.5 cursor-pointer"
              >
                <QrCode size={14} />
                <span>{isAmharic ? "QR መልሰህ አትም" : "REPRINT QR"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

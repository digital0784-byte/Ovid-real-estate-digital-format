import React, { useState, useEffect, useMemo } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
  CartesianGrid,
  Cell,
} from "recharts";
import { PanelTraceabilityMovement, RegisteredSite } from "../../types";
import {
  buildFloorCycleReport,
  DEFAULT_FLOOR_CYCLE_SETTINGS,
  FloorCycleDataQualityIssueKey,
  FloorCycleRow,
  FloorCycleSettings,
  floorCycleRowsToCsv,
  getFloorCycleDataQualityMovements,
} from "../../services/floorCycleService";
import { canEditDesignCycles } from "../../services/panelLifeService";
import { DbService } from "../../services/db";
import {
  Clock,
  Download,
  SlidersHorizontal,
  ChevronDown,
  ChevronRight,
  AlertTriangle,
  CheckCircle2,
  Building2,
  TrendingDown,
  Award,
  Layers,
  X,
} from "lucide-react";

interface Props {
  movements: PanelTraceabilityMovement[];
  isAmharic: boolean;
  currentUserRole?: string;
  currentUserName?: string;
}

export const FloorCycleTimeView: React.FC<Props> = ({
  movements,
  isAmharic,
  currentUserRole = "Super Admin",
  currentUserName = "Authorized User",
}) => {
  const t = (en: string, am: string) => (isAmharic ? am : en);
  const canEditTargets = canEditDesignCycles(currentUserRole);

  // Registered sites for dropdown labels
  const [sites, setSites] = useState<RegisteredSite[]>(() =>
    DbService.getCachedRegisteredSites()
  );

  useEffect(() => {
    DbService.getRegisteredSites()
      .then((loaded) => {
        if (loaded && loaded.length > 0) setSites(loaded);
      })
      .catch(() => {});
  }, []);

  // Filters
  const [siteFilter, setSiteFilter] = useState<string>("ALL");
  const [buildingFilter, setBuildingFilter] = useState<string>("ALL");
  const [fromDate, setFromDate] = useState<string>("");
  const [toDate, setToDate] = useState<string>("");

  const activeSettingsSiteKey = siteFilter === "ALL" ? undefined : siteFilter;

  // Per-site settings
  const [savedSettings, setSavedSettings] = useState<FloorCycleSettings>(() =>
    DbService.getCachedFloorCycleSettings(activeSettingsSiteKey)
  );
  const [excludeSundaysView, setExcludeSundaysView] = useState<boolean>(
    () => DbService.getCachedFloorCycleSettings(activeSettingsSiteKey).excludeSundays
  );

  // Targets editor box state
  const [targetsOpen, setTargetsOpen] = useState<boolean>(false);
  const [draftTargetDays, setDraftTargetDays] = useState<number>(
    savedSettings.targetDays
  );
  const [draftWarnDays, setDraftWarnDays] = useState<number>(
    savedSettings.warnDays
  );
  const [draftBaselineDays, setDraftBaselineDays] = useState<number>(
    savedSettings.baselineDays
  );
  const [draftExcludeSundays, setDraftExcludeSundays] = useState<boolean>(
    savedSettings.excludeSundays
  );
  const [saveMessage, setSaveMessage] = useState<string>("");

  // Collapsible buildings & data quality inspector
  const [collapsedBuildings, setCollapsedBuildings] = useState<
    Record<string, boolean>
  >({});
  const [selectedIssueKey, setSelectedIssueKey] =
    useState<FloorCycleDataQualityIssueKey | null>(null);

  useEffect(() => {
    const syncFromSettings = (s: FloorCycleSettings) => {
      setSavedSettings(s);
      setExcludeSundaysView(s.excludeSundays);
      setDraftTargetDays(s.targetDays);
      setDraftWarnDays(s.warnDays);
      setDraftBaselineDays(s.baselineDays);
      setDraftExcludeSundays(s.excludeSundays);
    };

    const cached = DbService.getCachedFloorCycleSettings(activeSettingsSiteKey);
    syncFromSettings(cached);

    DbService.getFloorCycleSettings(activeSettingsSiteKey)
      .then(syncFromSettings)
      .catch(() => {});

    const unsub = DbService.subscribeFloorCycleSettings(
      activeSettingsSiteKey,
      syncFromSettings
    );
    const onCustom = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      const expectedKey = activeSettingsSiteKey || "default";
      if (!detail || detail.siteId === expectedKey) {
        syncFromSettings(
          DbService.getCachedFloorCycleSettings(activeSettingsSiteKey)
        );
      }
    };
    window.addEventListener("floor_cycle_settings_updated", onCustom);
    return () => {
      unsub();
      window.removeEventListener("floor_cycle_settings_updated", onCustom);
    };
  }, [activeSettingsSiteKey]);

  const effectiveSettings: FloorCycleSettings = useMemo(
    () => ({
      ...savedSettings,
      excludeSundays: excludeSundaysView,
    }),
    [savedSettings, excludeSundaysView]
  );

  // Site options derived from RegisteredSites + movement siteIds/projectIds
  const siteOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of sites) {
      map.set(s.id, s.projectName);
    }
    for (const m of movements) {
      const key = (m.siteId || m.projectId || "").trim();
      if (key && !map.has(key)) {
        map.set(key, m.siteName || m.projectName || key);
      }
    }
    return Array.from(map.entries()).map(([id, label]) => ({ id, label }));
  }, [sites, movements]);

  // Building options derived from movements (respecting siteFilter)
  const buildingOptions = useMemo(() => {
    const set = new Set<string>();
    for (const m of movements) {
      const siteKey = (m.siteId || m.projectId || "").trim();
      if (siteFilter !== "ALL" && siteKey !== siteFilter) continue;
      const b = (m.buildingId || "").trim();
      if (b) set.add(b);
    }
    return Array.from(set).sort();
  }, [movements, siteFilter]);

  const filters = useMemo(
    () => ({
      siteId: siteFilter !== "ALL" ? siteFilter : undefined,
      buildingId: buildingFilter !== "ALL" ? buildingFilter : undefined,
      from: fromDate || undefined,
      to: toDate || undefined,
    }),
    [siteFilter, buildingFilter, fromDate, toDate]
  );

  const report = useMemo(
    () => buildFloorCycleReport(movements, effectiveSettings, new Date(), filters),
    [movements, effectiveSettings, filters]
  );

  const issueMovementsMap = useMemo(
    () =>
      getFloorCycleDataQualityMovements(
        movements,
        effectiveSettings,
        new Date(),
        filters
      ),
    [movements, effectiveSettings, filters]
  );

  const rowsByBuilding = useMemo(() => {
    const map = new Map<string, FloorCycleRow[]>();
    for (const row of report.rows) {
      const list = map.get(row.buildingId);
      if (list) list.push(row);
      else map.set(row.buildingId, [row]);
    }
    return Array.from(map.entries());
  }, [report.rows]);

  const chartData = useMemo(() => {
    return report.rows
      .filter((r) => r.status !== "DATA_ERROR")
      .map((r) => ({
        name: r.zoneKey
          ? `${r.buildingId} · ${r.floorLabel} (${r.zoneKey})`
          : `${r.buildingId} · ${r.floorLabel}`,
        shortLabel: r.zoneKey ? `${r.floorLabel} (${r.zoneKey})` : r.floorLabel,
        buildingId: r.buildingId,
        days: r.days,
        status: r.status,
        performance: r.performance,
      }));
  }, [report.rows]);

  const handleSaveTargets = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditTargets) return;
    const saved = await DbService.saveFloorCycleSettings(
      {
        targetDays: Number(draftTargetDays) || DEFAULT_FLOOR_CYCLE_SETTINGS.targetDays,
        warnDays: Number(draftWarnDays) || DEFAULT_FLOOR_CYCLE_SETTINGS.warnDays,
        baselineDays:
          Number(draftBaselineDays) || DEFAULT_FLOOR_CYCLE_SETTINGS.baselineDays,
        excludeSundays: draftExcludeSundays,
      },
      activeSettingsSiteKey,
      currentUserName
    );
    setSavedSettings(saved);
    setExcludeSundaysView(saved.excludeSundays);
    setSaveMessage(t("Targets saved", "ዒላማዎች ተቀምጠዋል"));
    setTimeout(() => setSaveMessage(""), 3000);
  };

  const handleExportCsv = () => {
    const csv = floorCycleRowsToCsv(report.rows, isAmharic);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `floor-cycle-time-${siteFilter === "ALL" ? "all-sites" : siteFilter}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const toggleBuildingCollapse = (bId: string) => {
    setCollapsedBuildings((prev) => ({ ...prev, [bId]: !prev[bId] }));
  };

  const getPerformanceBadge = (row: FloorCycleRow) => {
    if (row.performance === "ON_TARGET") {
      return {
        cls: "bg-emerald-950/70 border-emerald-700 text-emerald-300",
        label: t("On Target", "በዒላማ"),
        fill: "#10b981",
      };
    }
    if (row.performance === "WATCH") {
      return {
        cls: "bg-amber-950/70 border-amber-700 text-amber-300",
        label: t("Watch", "ክትትል"),
        fill: "#f59e0b",
      };
    }
    if (row.performance === "OVER") {
      return {
        cls: "bg-red-950/80 border-red-700 text-red-300 font-bold",
        label: t("Over Target", "ከዒላማ በላይ"),
        fill: "#ef4444",
      };
    }
    return {
      cls: "bg-slate-800 border-slate-700 text-slate-400",
      label: t("N/A", "የለም"),
      fill: "#64748b",
    };
  };

  const dataQualityItems: Array<{
    key: FloorCycleDataQualityIssueKey;
    count: number;
    title: string;
    explanation: string;
  }> = [
    {
      key: "missingFloor",
      count: report.dataQuality.missingFloor,
      title: t("Missing Floor", "ያልተሞላ ወለል"),
      explanation: t(
        "Install/disassemble movements with an empty floor cannot be grouped into a floor cycle.",
        "ወለል ያልተሞላባቸው የመትከያ ወይም የመፍቻ እንቅስቃሴዎች በወለል ዑደት ውስጥ ሊካተቱ አይችሉም።"
      ),
    },
    {
      key: "missingBuilding",
      count: report.dataQuality.missingBuilding,
      title: t("Missing Building", "ያልተሞላ ህንፃ"),
      explanation: t(
        "Movements without a building name are excluded from per-building floor cycle timing.",
        "ህንፃ ያልተገለጸባቸው እንቅስቃሴዎች በህንፃ ስሌት ውስጥ አይካተቱም።"
      ),
    },
    {
      key: "unparseableFloor",
      count: report.dataQuality.unparseableFloor,
      title: t("Unparseable Floor", "ያልተለየ የወለል ስም"),
      explanation: t(
        "Custom floor text cannot be ordered numerically; floor-to-floor intervals skip these rows.",
        "የወለል ቁጥር ያልተለየበት ጽሑፍ በቅደም ተከተል እና በወለል-ወደ-ወለል ስሌት ውስጥ አይገባም።"
      ),
    },
    {
      key: "disassembleWithoutInstall",
      count: report.dataQuality.disassembleWithoutInstall,
      title: t("Strip Without Install", "ያለ መትከል የተፈታ"),
      explanation: t(
        "A panel was marked disassembled on a floor/zone that has no matching install record.",
        "ፓነል ከመተከሉ በፊት ወይም የመትከል መዝገብ ሳይኖር እንደተፈታ ተመዝግቧል።"
      ),
    },
    {
      key: "invalidTimestamp",
      count: report.dataQuality.invalidTimestamp,
      title: t("Invalid Timestamp", "የተሳሳተ ቀን/ሰዓት"),
      explanation: t(
        "Movement timestamps could not be parsed as valid dates and were ignored.",
        "የእንቅስቃሴው ቀን እና ሰዓት ትክክለኛ ስላልሆነ ተዘሏል።"
      ),
    },
    {
      key: "negativeDuration",
      count: report.dataQuality.negativeDuration,
      title: t("Negative Duration", "አሉታዊ ቆይታ"),
      explanation: t(
        "Disassemble occurred earlier than the install timestamp; flagged as DATA_ERROR.",
        "የመፍቻው ጊዜ ከመትከያው ጊዜ በፊት ስለሆነ እንደ ስህተት ተመዝግቧል።"
      ),
    },
  ];

  const totalQualityIssues = dataQualityItems.reduce(
    (sum, item) => sum + item.count,
    0
  );

  const selectedIssueList = selectedIssueKey
    ? issueMovementsMap[selectedIssueKey] || []
    : [];

  return (
    <div className="space-y-5">
      {/* Filter & Actions Bar */}
      <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl space-y-3 shadow-lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            {/* Site Filter */}
            <div>
              <label className="text-[10px] text-slate-400 block mb-1">
                {t("Site / Project", "ሳይት / ፕሮጀክት")}
              </label>
              <select
                aria-label={t("Site", "ሳይት")}
                value={siteFilter}
                onChange={(e) => {
                  setSiteFilter(e.target.value);
                  setBuildingFilter("ALL");
                }}
                className="bg-slate-950 border border-slate-700 text-slate-200 rounded-lg px-3 py-1.5 focus:outline-none focus:border-red-500"
              >
                <option value="ALL">{t("All Sites", "ሁሉም ሳይቶች")}</option>
                {siteOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Building Filter */}
            <div>
              <label className="text-[10px] text-slate-400 block mb-1">
                {t("Building", "ህንፃ")}
              </label>
              <select
                aria-label={t("Building", "ህንፃ")}
                value={buildingFilter}
                onChange={(e) => setBuildingFilter(e.target.value)}
                className="bg-slate-950 border border-slate-700 text-slate-200 rounded-lg px-3 py-1.5 focus:outline-none focus:border-red-500"
              >
                <option value="ALL">
                  {t("All Buildings", "ሁሉም ህንፃዎች")}
                </option>
                {buildingOptions.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>

            {/* From Date */}
            <div>
              <label className="text-[10px] text-slate-400 block mb-1">
                {t("From", "ከ")}
              </label>
              <input
                type="date"
                aria-label={t("From Date", "ከቀን")}
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="bg-slate-950 border border-slate-700 text-slate-200 rounded-lg px-2.5 py-1.5"
              />
            </div>

            {/* To Date */}
            <div>
              <label className="text-[10px] text-slate-400 block mb-1">
                {t("To", "እስከ")}
              </label>
              <input
                type="date"
                aria-label={t("To Date", "እስከ ቀን")}
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="bg-slate-950 border border-slate-700 text-slate-200 rounded-lg px-2.5 py-1.5"
              />
            </div>

            {/* Exclude Sundays toggle */}
            <div className="pt-4">
              <label className="inline-flex items-center space-x-2 px-3 py-1.5 bg-slate-950 border border-slate-700 rounded-lg cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={excludeSundaysView}
                  onChange={(e) => setExcludeSundaysView(e.target.checked)}
                  className="rounded border-slate-600 bg-slate-900 accent-red-600"
                />
                <span className="text-slate-200 font-semibold">
                  {t("Exclude Sundays", "እሁድን አስቀር")}
                </span>
              </label>
            </div>

            {(siteFilter !== "ALL" ||
              buildingFilter !== "ALL" ||
              fromDate ||
              toDate) && (
              <div className="pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setSiteFilter("ALL");
                    setBuildingFilter("ALL");
                    setFromDate("");
                    setToDate("");
                  }}
                  className="px-2.5 py-1.5 text-red-400 hover:text-red-300 text-xs font-semibold cursor-pointer"
                >
                  {t("Reset", "አጽዳ")}
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => setTargetsOpen((v) => !v)}
              className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl font-bold flex items-center space-x-1.5 cursor-pointer"
            >
              <SlidersHorizontal size={14} className="text-amber-400" />
              <span>{t("Targets", "ዒላማዎች")}</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={report.rows.length === 0}
              className="px-3.5 py-2 bg-red-600 hover:bg-red-500 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-xl font-bold flex items-center space-x-1.5 cursor-pointer"
            >
              <Download size={14} />
              <span>{t("Export CSV", "CSV አውርድ")}</span>
            </button>
          </div>
        </div>

        {/* Collapsible Targets Settings Box */}
        {targetsOpen && (
          <form
            onSubmit={handleSaveTargets}
            className="mt-3 pt-3 border-t border-slate-800 bg-slate-950/70 rounded-xl p-4 space-y-3 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-bold text-white flex items-center space-x-2">
                  <SlidersHorizontal size={14} className="text-amber-400" />
                  <span>
                    {t("Floor Cycle Time Targets", "የወለል ዑደት ጊዜ ዒላማዎች")}
                  </span>
                </h4>
                <p className="text-[11px] text-amber-300/90 mt-0.5">
                  {t(
                    "Defaults are examples. Set your own targets.",
                    "ነባሪዎቹ ምሳሌዎች ናቸው። የራስዎን ዒላማ ያስቀምጡ።"
                  )}
                </p>
              </div>
              {saveMessage && (
                <span className="px-2.5 py-1 bg-emerald-950/70 border border-emerald-700 text-emerald-300 rounded-lg font-bold flex items-center space-x-1">
                  <CheckCircle2 size={13} />
                  <span>{saveMessage}</span>
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="text-[10px] text-slate-400 block mb-1">
                  {t("Target (days/floor)", "ዒላማ (ቀናት/ወለል)")}
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="1"
                  disabled={!canEditTargets}
                  value={draftTargetDays}
                  onChange={(e) => setDraftTargetDays(Number(e.target.value))}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-white font-mono disabled:opacity-60"
                />
              </div>

              <div>
                <label className="text-[10px] text-slate-400 block mb-1">
                  {t("Warning Threshold (days)", "የማስጠንቀቂያ ገደብ (ቀናት)")}
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="1"
                  disabled={!canEditTargets}
                  value={draftWarnDays}
                  onChange={(e) => setDraftWarnDays(Number(e.target.value))}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-white font-mono disabled:opacity-60"
                />
              </div>

              <div>
                <label className="text-[10px] text-slate-400 block mb-1">
                  {t("Conventional Baseline (days)", "መደበኛ ንጽጽር (ቀናት)")}
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="1"
                  disabled={!canEditTargets}
                  value={draftBaselineDays}
                  onChange={(e) => setDraftBaselineDays(Number(e.target.value))}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-white font-mono disabled:opacity-60"
                />
              </div>

              <div className="flex items-end pb-1">
                <label className="inline-flex items-center space-x-2 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canEditTargets}
                    checked={draftExcludeSundays}
                    onChange={(e) => setDraftExcludeSundays(e.target.checked)}
                    className="rounded border-slate-600 bg-slate-900 accent-red-600"
                  />
                  <span className="text-slate-300">
                    {t("Default: exclude Sundays", "ነባሪ፡ እሁድን አስቀር")}
                  </span>
                </label>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-[11px] text-slate-400">
                {canEditTargets
                  ? t(
                      `Saving for: ${
                        siteFilter === "ALL"
                          ? "All Sites (Default)"
                          : siteOptions.find((s) => s.id === siteFilter)
                              ?.label || siteFilter
                      }`,
                      `የሚቀመጥበት ቦታ፡ ${
                        siteFilter === "ALL"
                          ? "ሁሉም ሳይቶች (ነባሪ)"
                          : siteOptions.find((s) => s.id === siteFilter)
                              ?.label || siteFilter
                      }`
                    )
                  : t(
                      "Read-only: Only Site Manager, Warehouse Manager, Director, or Super Admin can edit targets.",
                      "ለማንበብ ብቻ፡ የሳይት ስራ አስኪያጅ፣ የመጋዘን ስራ አስኪያጅ፣ ዳይሬክተር ወይም ሱፐር አድሚን ብቻ ማስተካከል ይችላሉ።"
                    )}
              </span>
              {canEditTargets && (
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-red-600 hover:bg-red-500 text-white rounded-lg font-bold cursor-pointer"
                >
                  {t("Save Targets", "ዒላማዎችን አስቀምጥ")}
                </button>
              )}
            </div>
          </form>
        )}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-[11px] text-slate-400 flex items-center justify-between">
            <span>{t("Avg Days / Floor", "አማካይ ቀናት / ወለል")}</span>
            <Clock size={14} className="text-red-400" />
          </div>
          <div className="text-xl font-black text-white font-mono mt-1.5">
            {report.summary.averageDays !== null
              ? `${report.summary.averageDays} ${t("d", "ቀ")}`
              : "—"}
          </div>
          <div className="text-[10px] text-slate-500 mt-1">
            {t("Target", "ዒላማ")}: ≤ {effectiveSettings.targetDays}{" "}
            {t("days", "ቀናት")}
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-[11px] text-slate-400 flex items-center justify-between">
            <span>{t("Best / Worst", "ምርጥ / ረጅም")}</span>
            <Award size={14} className="text-emerald-400" />
          </div>
          <div className="text-xl font-black text-white font-mono mt-1.5">
            {report.summary.bestDays !== null &&
            report.summary.worstDays !== null
              ? `${report.summary.bestDays} / ${report.summary.worstDays} ${t("d", "ቀ")}`
              : "—"}
          </div>
          <div className="text-[10px] text-slate-500 mt-1">
            {t("Completed floors", "የተጠናቀቁ ወለሎች")}
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-[11px] text-slate-400 flex items-center justify-between">
            <span>{t("On-Target %", "በዒላማ %")}</span>
            <CheckCircle2 size={14} className="text-emerald-400" />
          </div>
          <div className="text-xl font-black text-emerald-400 font-mono mt-1.5">
            {report.summary.onTargetPercent !== null
              ? `${report.summary.onTargetPercent}%`
              : "—"}
          </div>
          <div className="text-[10px] text-slate-500 mt-1">
            ≤ {effectiveSettings.targetDays} {t("days", "ቀናት")}
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-[11px] text-slate-400 flex items-center justify-between">
            <span>{t("Avg Floor-to-Floor", "አማካይ ወለል-ወደ-ወለል")}</span>
            <Layers size={14} className="text-cyan-400" />
          </div>
          <div className="text-xl font-black text-cyan-300 font-mono mt-1.5">
            {report.summary.averageFloorToFloorDays !== null
              ? `${report.summary.averageFloorToFloorDays} ${t("d", "ቀ")}`
              : "—"}
          </div>
          <div className="text-[10px] text-slate-500 mt-1">
            {t("Start(N) → Start(N+1)", "ጅምር(N) → ጅምር(N+1)")}
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-[11px] text-slate-400 flex items-center justify-between">
            <span>{t("Completed / Active", "የተጠናቀቀ / በሂደት")}</span>
            <Building2 size={14} className="text-amber-400" />
          </div>
          <div className="text-xl font-black text-white font-mono mt-1.5">
            {report.summary.completedCount} / {report.summary.inProgressCount}
          </div>
          <div className="text-[10px] text-slate-500 mt-1">
            {t("Floor zones tracked", "ክትትል የተደረገባቸው ወለሎች")}
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-[11px] text-slate-400 flex items-center justify-between">
            <span>{t("Days Saved", "የተቆጠቡ ቀናት")}</span>
            <TrendingDown size={14} className="text-emerald-400" />
          </div>
          <div
            className={`text-xl font-black font-mono mt-1.5 ${
              report.summary.savedDaysVsBaseline !== null &&
              report.summary.savedDaysVsBaseline < 0
                ? "text-red-400"
                : "text-emerald-400"
            }`}
          >
            {report.summary.savedDaysVsBaseline !== null
              ? `${report.summary.savedDaysVsBaseline > 0 ? "+" : ""}${
                  report.summary.savedDaysVsBaseline
                } ${t("d", "ቀ")}`
              : "—"}
          </div>
          <div className="text-[10px] text-slate-500 mt-1">
            {t("Vs baseline", "ከመደበኛው ንጽጽር")}: {effectiveSettings.baselineDays}{" "}
            {t("d", "ቀ")}
          </div>
        </div>
      </div>

      {/* Trend Chart */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-white">
              {t(
                "Cycle Duration Trend by Floor",
                "የወለል ዑደት ጊዜ አዝማሚያ"
              )}
            </h3>
            <p className="text-xs text-slate-400">
              {t(
                "Days per floor in floor order compared against target line",
                "በወለል ቅደም ተከተል የወሰደው ቀን ከዒላማ መስመር ጋር ሲነጻጸር"
              )}
            </p>
          </div>
          <div className="flex items-center space-x-3 text-[11px]">
            <span className="inline-flex items-center space-x-1 text-emerald-300">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block" />
              <span>{t("On Target", "በዒላማ")}</span>
            </span>
            <span className="inline-flex items-center space-x-1 text-amber-300">
              <span className="w-2.5 h-2.5 rounded-sm bg-amber-500 inline-block" />
              <span>{t("Watch", "ክትትል")}</span>
            </span>
            <span className="inline-flex items-center space-x-1 text-red-300">
              <span className="w-2.5 h-2.5 rounded-sm bg-red-500 inline-block" />
              <span>{t("Over Target", "ከዒላማ በላይ")}</span>
            </span>
          </div>
        </div>

        {chartData.length === 0 ? (
          <div className="h-52 flex flex-col items-center justify-center text-slate-500 text-xs bg-slate-950/60 border border-slate-800 rounded-xl">
            <Clock size={24} className="mb-2 text-slate-600" />
            <p>
              {t(
                "No floor install/strip movements match the selected filters.",
                "ከተመረጡት ማጣሪያዎች ጋር የሚዛመድ የወለል መትከያ/መፍቻ እንቅስቃሴ የለም።"
              )}
            </p>
          </div>
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                margin={{ top: 12, right: 16, left: 0, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis
                  dataKey="shortLabel"
                  tick={{ fill: "#94a3b8", fontSize: 11 }}
                  stroke="#334155"
                />
                <YAxis
                  tick={{ fill: "#94a3b8", fontSize: 11 }}
                  stroke="#334155"
                  unit={` ${t("d", "ቀ")}`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0f172a",
                    borderColor: "#334155",
                    borderRadius: "10px",
                    fontSize: "12px",
                    color: "#f8fafc",
                  }}
                  formatter={(value: any) => [
                    `${value} ${t("days", "ቀናት")}`,
                    t("Cycle", "ዑደት"),
                  ]}
                  labelFormatter={(_, payload) =>
                    payload?.[0]?.payload?.name || ""
                  }
                />
                <ReferenceLine
                  y={effectiveSettings.targetDays}
                  stroke="#10b981"
                  strokeDasharray="4 4"
                  label={{
                    value: `${t("Target", "ዒላማ")} (${effectiveSettings.targetDays}${t("d", "ቀ")})`,
                    fill: "#10b981",
                    fontSize: 10,
                    position: "insideTopRight",
                  }}
                />
                <Bar dataKey="days" radius={[6, 6, 0, 0]} maxBarSize={44}>
                  {chartData.map((entry, idx) => (
                    <Cell
                      key={`bar-${idx}`}
                      fill={
                        entry.performance === "ON_TARGET"
                          ? "#10b981"
                          : entry.performance === "WATCH"
                          ? "#f59e0b"
                          : "#ef4444"
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Collapsible Tables per Building */}
      <div className="space-y-3">
        {rowsByBuilding.length === 0 ? (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center text-xs text-slate-500">
            {t(
              "No floor cycles computed yet. Record panel INSTALL and DISASSEMBLE movements with building and floor.",
              "እስካሁን የተሰላ የወለል ዑደት የለም። ህንፃ እና ወለል ያላቸውን የመትከያ እና የመፍቻ እንቅስቃሴዎች ይመዝግቡ።"
            )}
          </div>
        ) : (
          rowsByBuilding.map(([buildingId, buildingRows]) => {
            const isCollapsed = Boolean(collapsedBuildings[buildingId]);
            return (
              <div
                key={buildingId}
                className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-md"
              >
                <button
                  type="button"
                  onClick={() => toggleBuildingCollapse(buildingId)}
                  className="w-full px-4 py-3 bg-slate-950 border-b border-slate-800 flex items-center justify-between text-left cursor-pointer hover:bg-slate-900/80"
                >
                  <div className="flex items-center space-x-2">
                    {isCollapsed ? (
                      <ChevronRight size={16} className="text-slate-400" />
                    ) : (
                      <ChevronDown size={16} className="text-slate-400" />
                    )}
                    <Building2 size={15} className="text-red-400" />
                    <span className="text-sm font-bold text-white">
                      {buildingId}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] bg-slate-800 text-slate-300 font-mono">
                      {buildingRows.length} {t("floors/zones", "ወለሎች/ዞኖች")}
                    </span>
                  </div>
                </button>

                {!isCollapsed && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs text-slate-300">
                      <thead className="bg-slate-950/70 text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-800 font-bold">
                        <tr>
                          <th className="px-4 py-2.5">{t("Floor", "ወለል")}</th>
                          <th className="px-3 py-2.5">{t("Zone", "ዞን")}</th>
                          <th className="px-3 py-2.5">{t("Panels", "ፓነሎች")}</th>
                          <th className="px-3 py-2.5">{t("Team", "ቡድን")}</th>
                          <th className="px-3 py-2.5">{t("Start", "መጀመሪያ")}</th>
                          <th className="px-3 py-2.5">{t("End", "መጨረሻ")}</th>
                          <th className="px-3 py-2.5">{t("Days", "ቀናት")}</th>
                          <th className="px-3 py-2.5">{t("Status", "ሁኔታ")}</th>
                          <th className="px-3 py-2.5">
                            {t("Performance", "አፈጻጸም")}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60">
                        {buildingRows.map((row) => {
                          const perf = getPerformanceBadge(row);
                          const isInProgressOverWarn =
                            row.status === "IN_PROGRESS" &&
                            row.days > effectiveSettings.warnDays;
                          return (
                            <tr
                              key={row.key}
                              className={`hover:bg-slate-800/40 ${
                                isInProgressOverWarn ? "bg-red-950/20" : ""
                              }`}
                            >
                              <td className="px-4 py-2.5 font-bold text-white whitespace-nowrap">
                                {row.floorLabel}
                              </td>
                              <td className="px-3 py-2.5 text-slate-300">
                                {row.zoneKey || t("All", "ሁሉም")}
                              </td>
                              <td className="px-3 py-2.5 font-mono text-white">
                                {row.panels}
                              </td>
                              <td className="px-3 py-2.5 text-slate-300">
                                {row.team || "—"}
                              </td>
                              <td
                                className="px-3 py-2.5 text-slate-400 whitespace-nowrap font-mono text-[11px]"
                                title={row.startedAt}
                              >
                                {new Date(row.startedAt).toLocaleDateString()}
                              </td>
                              <td
                                className="px-3 py-2.5 text-slate-400 whitespace-nowrap font-mono text-[11px]"
                                title={row.completedAt || ""}
                              >
                                {row.completedAt
                                  ? new Date(row.completedAt).toLocaleDateString()
                                  : t("Ongoing", "በሂደት ላይ")}
                              </td>
                              <td
                                className={`px-3 py-2.5 font-mono font-bold whitespace-nowrap ${
                                  isInProgressOverWarn
                                    ? "text-red-400"
                                    : "text-white"
                                }`}
                              >
                                {row.status === "DATA_ERROR"
                                  ? "—"
                                  : row.status === "IN_PROGRESS"
                                  ? `${t("Day", "ቀን")} ${row.days}`
                                  : `${row.days} ${t("d", "ቀ")}`}
                              </td>
                              <td className="px-3 py-2.5 whitespace-nowrap">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] border font-semibold ${
                                    row.status === "COMPLETED"
                                      ? "bg-emerald-950/60 border-emerald-700 text-emerald-300"
                                      : row.status === "IN_PROGRESS"
                                      ? isInProgressOverWarn
                                        ? "bg-red-950/80 border-red-700 text-red-300"
                                        : "bg-blue-950/60 border-blue-700 text-blue-300"
                                      : "bg-rose-950/80 border-rose-700 text-rose-300"
                                  }`}
                                >
                                  {row.status === "COMPLETED"
                                    ? t("Completed", "ተጠናቋል")
                                    : row.status === "IN_PROGRESS"
                                    ? t("In Progress", "በሂደት ላይ")
                                    : t("Data Error", "የመረጃ ስህተት")}
                                </span>
                              </td>
                              <td className="px-3 py-2.5 whitespace-nowrap">
                                <span
                                  className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${perf.cls}`}
                                >
                                  {perf.label}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Floor-to-Floor Progression */}
      {report.floorToFloor.length > 0 && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-white">
            {t("Floor-to-Floor Intervals", "ወለል-ወደ-ወለል ሽግግር ጊዜ")}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
            {report.floorToFloor.map((item, idx) => (
              <div
                key={`${item.buildingId}-${item.fromFloor}-${item.toFloor}-${idx}`}
                className="bg-slate-950 border border-slate-800 rounded-xl p-3 flex items-center justify-between"
              >
                <div>
                  <div className="text-[10px] text-slate-500">
                    {item.buildingId}
                  </div>
                  <div className="font-bold text-slate-200">
                    {item.fromFloor} → {item.toFloor}
                  </div>
                </div>
                <span className="font-mono font-bold text-cyan-300">
                  {item.days} {t("d", "ቀ")}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Data Quality Panel */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center space-x-2">
              <AlertTriangle
                size={16}
                className={
                  totalQualityIssues > 0 ? "text-amber-400" : "text-emerald-400"
                }
              />
              <span>{t("Data Quality Checks", "የመረጃ ጥራት ቁጥጥር")}</span>
            </h3>
            <p className="text-xs text-slate-400">
              {t(
                "Click any count above zero to inspect the related panel movements.",
                "ከዜሮ በላይ የሆነ ቁጥር ላይ ጠቅ በማድረግ የተያያዙ የፓነል እንቅስቃሴዎችን ይመልከቱ።"
              )}
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-full text-[11px] font-mono bg-slate-950 border border-slate-800 text-slate-300">
            {totalQualityIssues} {t("issues", "ችግሮች")}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
          {dataQualityItems.map((item) => {
            const isActive = selectedIssueKey === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() =>
                  setSelectedIssueKey(isActive ? null : item.key)
                }
                className={`text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                  isActive
                    ? "bg-red-950/30 border-red-600"
                    : item.count > 0
                    ? "bg-slate-950 border-amber-800/70 hover:border-amber-500"
                    : "bg-slate-950/60 border-slate-800 hover:border-slate-700"
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-white">{item.title}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-bold ${
                      item.count > 0
                        ? "bg-amber-950 text-amber-300 border border-amber-700"
                        : "bg-slate-900 text-slate-500 border border-slate-800"
                    }`}
                  >
                    {item.count}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 leading-snug">
                  {item.explanation}
                </p>
              </button>
            );
          })}
        </div>

        {selectedIssueKey && (
          <div className="mt-3 bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold text-amber-300">
                {
                  dataQualityItems.find((d) => d.key === selectedIssueKey)
                    ?.title
                }{" "}
                ({selectedIssueList.length})
              </span>
              <button
                type="button"
                onClick={() => setSelectedIssueKey(null)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>

            {selectedIssueList.length === 0 ? (
              <p className="text-slate-500">
                {t(
                  "No movements flagged for this check.",
                  "ለዚህ ቁጥጥር ምንም የተመዘገበ ችግር የለም።"
                )}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[11px] text-slate-300">
                  <thead className="text-slate-500 uppercase border-b border-slate-800">
                    <tr>
                      <th className="py-1.5 pr-3">ID</th>
                      <th className="py-1.5 pr-3">{t("Panel", "ፓነል")}</th>
                      <th className="py-1.5 pr-3">{t("Action", "ተግባር")}</th>
                      <th className="py-1.5 pr-3">{t("Building", "ህንፃ")}</th>
                      <th className="py-1.5 pr-3">{t("Floor", "ወለል")}</th>
                      <th className="py-1.5 pr-3">{t("Timestamp", "ቀን/ሰዓት")}</th>
                      <th className="py-1.5">{t("User", "ተጠቃሚ")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-mono">
                    {selectedIssueList.slice(0, 50).map((mov, i) => (
                      <tr key={`${mov.movementId || i}`}>
                        <td className="py-1.5 pr-3 text-slate-400">
                          {mov.movementId}
                        </td>
                        <td className="py-1.5 pr-3 text-white font-bold">
                          {mov.serialNumber || mov.panelId}
                        </td>
                        <td className="py-1.5 pr-3 text-red-400">
                          {mov.action}
                        </td>
                        <td className="py-1.5 pr-3">
                          {mov.buildingId || "—"}
                        </td>
                        <td className="py-1.5 pr-3">{mov.floorId || "—"}</td>
                        <td className="py-1.5 pr-3">{mov.timestamp || "—"}</td>
                        <td className="py-1.5 font-sans">
                          {mov.userName || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

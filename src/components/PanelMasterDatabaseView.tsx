import React, { useState, useMemo, useEffect, useCallback } from "react";
import { QRCodeSVG } from "qrcode.react";
import type { DocumentData, QueryDocumentSnapshot } from "firebase/firestore";
import {
  MasterPanelRecord,
  triggerTextDownload,
} from "../data/panelMasterDatabase";
import {
  buildPanelCsv,
  buildPanelRegisterFilename,
  downloadPanelExcelSmart,
  PanelExportScope,
  selectPanelsForExport,
  triggerCsvDownloadSmart,
} from "../services/panelExportService";
import { downloadPanelPdfSmart } from "../services/panelPdfExport";
import {
  openExportReadyModal,
  shareFileToDevice,
  type SmartDownloadResult,
} from "../utils/mobileDownload";
import { PanelPrintReportModal } from "./PanelPrintReportModal";
import { BatchQrLabelsModal } from "./BatchQrLabelsModal";
import {
  Search,
  Download,
  FileSpreadsheet,
  FileCode2,
  FileJson,
  FileText,
  Filter,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Layers,
  Grid,
  Box,
  QrCode,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  RefreshCw,
  Wrench,
  Building,
  X,
  Plus,
  Trash2,
  Edit3,
  Calculator,
  ArrowRight,
  UserCheck,
  Database,
  RotateCcw,
  Printer,
  ChevronDown,
  Copy,
  Check,
} from "lucide-react";
import { DbService } from "../services/db";
import { MasterDataService } from "../services/masterDataService";
import {
  detectQrPayloadFormat,
  PendingPanelScanItem,
  loadPendingPanelScans,
} from "../services/panelScanRegistrationService";
import {
  AccessoryMasterCatalogItem,
  AluminumFormworkPanel,
  PanelStatus,
  PanelType,
} from "../types";

export interface PanelMasterDatabaseViewProps {
  isAmharic?: boolean;
  currentUserRole?: string;
  currentUserName?: string;
  currentUserUid?: string;
  initialSearchTerm?: string;
  refreshSignal?: number;
  pendingItems?: PendingPanelScanItem[];
  onRetryPending?: (item?: PendingPanelScanItem) => Promise<void> | void;
  onRegisterFirstPanel?: () => void;
  lastBatchPanels?: AluminumFormworkPanel[];
  companyName?: string;
}

function parseDimensions(sizeStr?: string): { widthMm: number; heightMm: number } {
  const nums = String(sizeStr || "").replace(/,/g, "").match(/\d+/g);
  if (nums && nums.length >= 2) {
    return { widthMm: Number(nums[0]) || 0, heightMm: Number(nums[1]) || 0 };
  }
  return { widthMm: 0, heightMm: 0 };
}

function toMasterPanelRecord(panel: AluminumFormworkPanel): MasterPanelRecord {
  const { widthMm, heightMm } = parseDimensions(panel.size || panel.dimensions);
  const weightKg = Number(panel.weight) || 0;
  const areaM2 =
    Number(panel.surfaceArea) ||
    (widthMm > 0 && heightMm > 0
      ? Number(((widthMm * heightMm) / 1_000_000).toFixed(4))
      : 0);
  const qty = Math.max(1, Number(panel.quantity) || 1);
  return {
    panelId: panel.id,
    panelCode: panel.panelCode || panel.id,
    panelName: panel.panelName || `${panel.type || "Panel"} ${panel.size || ""}`.trim(),
    category: panel.category || String(panel.type || ""),
    panelType: String(panel.type || ""),
    description: [panel.location, panel.building, panel.zone].filter(Boolean).join(" · "),
    widthMm,
    heightMm,
    thicknessMm: 65,
    areaM2,
    weightKg,
    material: "Aluminum Alloy 6061-T6",
    surfaceFinish: "Standard",
    compatibleAccessories: "",
    bundleQuantity: qty,
    bundleWeightKg: Number((weightKg * qty).toFixed(2)),
    barcode: panel.barcode || panel.serialNumber || panel.id,
    qrCode: panel.qrCode || panel.id,
    serialNumber: panel.serialNumber || panel.id,
    status: String(panel.status || ""),
    manufacturer: panel.manufacturerName || "",
    notes: panel.syncError || "",
  };
}

function getPanelSyncState(
  panel: AluminumFormworkPanel,
  pendingMap: Map<string, PendingPanelScanItem>
): { state: "synced" | "pending" | "failed"; error?: string } {
  const pendingEntry = pendingMap.get(panel.id);
  if (pendingEntry) {
    if (pendingEntry.status === "failed") {
      return { state: "failed", error: pendingEntry.error || panel.syncError };
    }
    return { state: "pending", error: pendingEntry.error };
  }
  if (panel.syncStatus === "failed") {
    return { state: "failed", error: panel.syncError };
  }
  if (panel.syncStatus === "pending") {
    return { state: "pending", error: panel.syncError };
  }
  return { state: "synced" };
}

export const PanelMasterDatabaseView: React.FC<PanelMasterDatabaseViewProps> = ({
  isAmharic = false,
  currentUserName = "",
  currentUserUid = "",
  initialSearchTerm = "",
  refreshSignal = 0,
  pendingItems,
  onRetryPending,
  onRegisterFirstPanel,
  lastBatchPanels = [],
  companyName = "",
}) => {
  const t = useCallback((en: string, am: string) => (isAmharic ? am : en), [isAmharic]);

  // --- Sub-tabs ---
  const [masterViewTab, setMasterViewTab] = useState<"panels" | "accessories" | "compatibility">("panels");

  // --- Real Registry Panel State ---
  const [panels, setPanels] = useState<AluminumFormworkPanel[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string>("");
  const [fromCache, setFromCache] = useState<boolean>(false);
  const [totalServerCount, setTotalServerCount] = useState<number>(0);

  // Filters
  const [searchTerm, setSearchTerm] = useState<string>(initialSearchTerm || "");
  const [selectedType, setSelectedType] = useState<string>("ALL");
  const [selectedSize, setSelectedSize] = useState<string>("ALL");
  const [selectedLocation, setSelectedLocation] = useState<string>("ALL");
  const [selectedBuilding, setSelectedBuilding] = useState<string>("ALL");
  const [selectedZone, setSelectedZone] = useState<string>("ALL");
  const [selectedStatus, setSelectedStatus] = useState<string>("ALL");
  const [selectedManufacturer, setSelectedManufacturer] = useState<string>("ALL");
  const [registeredByMeOnly, setRegisteredByMeOnly] = useState<boolean>(false);

  // Sorting & Pagination
  const [sortField, setSortField] = useState<"id" | "serialNumber" | "type" | "location" | "status" | "createdAt">("createdAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [pageSize, setPageSize] = useState<number>(50);
  const [nextCursor, setNextCursor] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMore, setHasMore] = useState<boolean>(false);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
  const [isRetrying, setIsRetrying] = useState<boolean>(false);

  // Modals & Export Menu
  const [activePanel, setActivePanel] = useState<AluminumFormworkPanel | null>(null);
  const [qrModalPanel, setQrModalPanel] = useState<AluminumFormworkPanel | null>(null);
  const [showExportMenu, setShowExportMenu] = useState<boolean>(false);
  const [exportScope, setExportScope] = useState<PanelExportScope>("filtered");
  const [isPreparingExport, setIsPreparingExport] = useState<boolean>(false);
  const [printReportPanels, setPrintReportPanels] = useState<AluminumFormworkPanel[] | null>(null);
  const [qrLabelsPanels, setQrLabelsPanels] = useState<AluminumFormworkPanel[] | null>(null);
  const [exportFeedback, setExportFeedback] = useState<{
    type: "success" | "error";
    message: string;
    result?: SmartDownloadResult;
  } | null>(null);
  const [copiedRawQrId, setCopiedRawQrId] = useState<string | null>(null);

  // Local pending queue (from parent prop or localStorage)
  const localPendingList = useMemo<PendingPanelScanItem[]>(() => {
    if (Array.isArray(pendingItems)) return pendingItems;
    return loadPendingPanelScans();
  }, [pendingItems, refreshSignal]);

  const pendingMap = useMemo(() => {
    const map = new Map<string, PendingPanelScanItem>();
    for (const item of localPendingList) {
      if (item?.panel?.id) map.set(item.panel.id, item);
    }
    return map;
  }, [localPendingList]);

  // Sync external initialSearchTerm when navigating from batch scan result
  useEffect(() => {
    if (initialSearchTerm) {
      setSearchTerm(initialSearchTerm);
      setMasterViewTab("panels");
    }
  }, [initialSearchTerm]);

  // Query real Firestore registry
  const fetchPanelsPage = useCallback(
    async (opts?: { cursor?: QueryDocumentSnapshot<DocumentData> | null; append?: boolean }) => {
      if (opts?.append) {
        setIsLoadingMore(true);
      } else {
        setIsLoading(true);
        setLoadError("");
      }

      try {
        const res = await DbService.queryFormworkPanelsPage({
          pageSize,
          cursor: opts?.cursor || null,
          typeFilter: selectedType !== "ALL" ? selectedType : undefined,
          statusFilter: selectedStatus !== "ALL" ? selectedStatus : undefined,
          locationFilter: selectedLocation !== "ALL" ? selectedLocation : undefined,
          buildingFilter: selectedBuilding !== "ALL" ? selectedBuilding : undefined,
          zoneFilter: selectedZone !== "ALL" ? selectedZone : undefined,
          manufacturerFilter: selectedManufacturer !== "ALL" ? selectedManufacturer : undefined,
          registeredByUidFilter: registeredByMeOnly && currentUserUid ? currentUserUid : undefined,
          registeredByNameFilter: registeredByMeOnly && currentUserName ? currentUserName : undefined,
          searchQuery: searchTerm.trim() || undefined,
        });

        setFromCache(res.fromCache);
        setNextCursor(res.nextCursor);
        setHasMore(res.hasMore);
        setPanels((prev) => {
          if (opts?.append) {
            const seen = new Set(prev.map((p) => p.id));
            return [...prev, ...res.items.filter((p) => !seen.has(p.id))];
          }
          return res.items;
        });

        if (!opts?.append) {
          DbService.getFormworkPanelCounts()
            .then((counts) => setTotalServerCount(counts.total))
            .catch(() => {});
        }
      } catch (err: any) {
        setLoadError(String(err?.message || t("Failed to load panels from database.", "ፓነሎችን ከዳታቤዝ መጫን አልተቻለም።")));
      } finally {
        setIsLoading(false);
        setIsLoadingMore(false);
      }
    },
    [
      pageSize,
      selectedType,
      selectedStatus,
      selectedLocation,
      selectedBuilding,
      selectedZone,
      selectedManufacturer,
      registeredByMeOnly,
      currentUserUid,
      currentUserName,
      searchTerm,
      t,
    ]
  );

  // Refetch on filter changes / refreshSignal
  useEffect(() => {
    const timer = setTimeout(() => {
      fetchPanelsPage();
    }, 180);
    return () => clearTimeout(timer);
  }, [fetchPanelsPage, refreshSignal]);

  // Realtime listener for newly registered panels (only when unfiltered default view)
  useEffect(() => {
    const hasFilter =
      Boolean(searchTerm.trim()) ||
      selectedType !== "ALL" ||
      selectedStatus !== "ALL" ||
      selectedLocation !== "ALL" ||
      selectedBuilding !== "ALL" ||
      selectedZone !== "ALL" ||
      selectedManufacturer !== "ALL" ||
      registeredByMeOnly;
    if (hasFilter) return;

    const unsub = DbService.subscribeFormworkPanels(
      (livePanels) => {
        setPanels(livePanels);
        setIsLoading(false);
      },
      (err) => {
        console.warn("[PanelMasterDatabaseView] realtime listener notice:", err);
      },
      pageSize
    );
    return () => {
      if (typeof unsub === "function") unsub();
    };
  }, [
    pageSize,
    searchTerm,
    selectedType,
    selectedStatus,
    selectedLocation,
    selectedBuilding,
    selectedZone,
    selectedManufacturer,
    registeredByMeOnly,
  ]);

  // Merge pending/failed local items so they are always visible immediately
  const mergedPanels = useMemo(() => {
    const map = new Map<string, AluminumFormworkPanel>();
    for (const item of localPendingList) {
      if (!item?.panel?.id) continue;
      map.set(item.panel.id, {
        ...item.panel,
        syncStatus: item.status === "failed" ? "failed" : "pending",
        syncError: item.error,
      });
    }
    for (const p of panels) {
      if (!p?.id) continue;
      if (!map.has(p.id)) {
        map.set(p.id, { ...p, syncStatus: p.syncStatus || "synced" });
      }
    }
    return Array.from(map.values());
  }, [panels, localPendingList]);

  // Dynamic filter dropdown options derived ONLY from real loaded records
  const filterOptions = useMemo(() => {
    const types = new Set<string>();
    const sizes = new Set<string>();
    const locations = new Set<string>();
    const buildings = new Set<string>();
    const zones = new Set<string>();
    const statuses = new Set<string>();
    const manufacturers = new Set<string>();

    for (const p of mergedPanels) {
      if (p.type) types.add(String(p.type));
      if (p.size) sizes.add(String(p.size));
      if (p.location) locations.add(String(p.location));
      if (p.building) buildings.add(String(p.building));
      if (p.zone) zones.add(String(p.zone));
      if (p.status) statuses.add(String(p.status));
      if (p.manufacturerName) manufacturers.add(String(p.manufacturerName));
    }

    return {
      types: Array.from(types).sort(),
      sizes: Array.from(sizes).sort(),
      locations: Array.from(locations).sort(),
      buildings: Array.from(buildings).sort(),
      zones: Array.from(zones).sort(),
      statuses: Array.from(statuses).sort(),
      manufacturers: Array.from(manufacturers).sort(),
    };
  }, [mergedPanels]);

  // Client-side refinement (covers pending items + size filter + registered-by-me + search)
  const filteredPanels = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return mergedPanels.filter((p) => {
      if (q) {
        const hit =
          String(p.id || "").toLowerCase().includes(q) ||
          String(p.serialNumber || "").toLowerCase().includes(q) ||
          String(p.panelName || "").toLowerCase().includes(q) ||
          String(p.panelCode || "").toLowerCase().includes(q) ||
          String(p.bundleNumber || "").toLowerCase().includes(q) ||
          String(p.location || "").toLowerCase().includes(q) ||
          String(p.building || "").toLowerCase().includes(q) ||
          String(p.zone || "").toLowerCase().includes(q) ||
          String(p.manufacturerName || "").toLowerCase().includes(q);
        if (!hit) return false;
      }
      if (selectedType !== "ALL" && String(p.type || "") !== selectedType) return false;
      if (selectedSize !== "ALL" && String(p.size || "") !== selectedSize) return false;
      if (selectedLocation !== "ALL" && String(p.location || "") !== selectedLocation) return false;
      if (selectedBuilding !== "ALL" && String(p.building || "") !== selectedBuilding) return false;
      if (selectedZone !== "ALL" && String(p.zone || "") !== selectedZone) return false;
      if (selectedStatus !== "ALL" && String(p.status || "") !== selectedStatus) return false;
      if (selectedManufacturer !== "ALL" && String(p.manufacturerName || "") !== selectedManufacturer) return false;
      if (registeredByMeOnly) {
        const matchUid = currentUserUid && p.registeredByUid === currentUserUid;
        const matchName =
          currentUserName &&
          String(p.registeredBy || "").trim().toLowerCase() === currentUserName.trim().toLowerCase();
        if (!matchUid && !matchName) return false;
      }
      return true;
    });
  }, [
    mergedPanels,
    searchTerm,
    selectedType,
    selectedSize,
    selectedLocation,
    selectedBuilding,
    selectedZone,
    selectedStatus,
    selectedManufacturer,
    registeredByMeOnly,
    currentUserUid,
    currentUserName,
  ]);

  const sortedPanels = useMemo(() => {
    return [...filteredPanels].sort((a, b) => {
      const valA = String((a as any)[sortField] || "").toLowerCase();
      const valB = String((b as any)[sortField] || "").toLowerCase();
      if (valA < valB) return sortOrder === "asc" ? -1 : 1;
      if (valA > valB) return sortOrder === "asc" ? 1 : -1;
      return 0;
    });
  }, [filteredPanels, sortField, sortOrder]);

  const handleSort = (field: typeof sortField) => {
    if (sortField === field) {
      setSortOrder((o) => (o === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortOrder("asc");
    }
  };

  const resetFilters = () => {
    setSearchTerm("");
    setSelectedType("ALL");
    setSelectedSize("ALL");
    setSelectedLocation("ALL");
    setSelectedBuilding("ALL");
    setSelectedZone("ALL");
    setSelectedStatus("ALL");
    setSelectedManufacturer("ALL");
    setRegisteredByMeOnly(false);
  };

  const pendingCount = localPendingList.filter((i) => i.status !== "failed").length;
  const failedCount = localPendingList.filter((i) => i.status === "failed").length;

  const totalWeight = useMemo(
    () => filteredPanels.reduce((sum, p) => sum + (Number(p.weight) || 0), 0),
    [filteredPanels]
  );
  const totalArea = useMemo(
    () =>
      filteredPanels.reduce((sum, p) => {
        if (Number(p.surfaceArea) > 0) return sum + Number(p.surfaceArea);
        const { widthMm, heightMm } = parseDimensions(p.size || p.dimensions);
        return sum + (widthMm > 0 && heightMm > 0 ? (widthMm * heightMm) / 1_000_000 : 0);
      }, 0),
    [filteredPanels]
  );

  // Export real records (All / Filtered / Last scan batch)
  const filterSummaryText = useMemo(() => {
    const parts: string[] = [];
    if (searchTerm.trim()) parts.push(`Search: "${searchTerm.trim()}"`);
    if (selectedType !== "ALL") parts.push(`Type: ${selectedType}`);
    if (selectedSize !== "ALL") parts.push(`Size: ${selectedSize}`);
    if (selectedLocation !== "ALL") parts.push(`Site: ${selectedLocation}`);
    if (selectedBuilding !== "ALL") parts.push(`Building: ${selectedBuilding}`);
    if (selectedZone !== "ALL") parts.push(`Zone: ${selectedZone}`);
    if (selectedStatus !== "ALL") parts.push(`Status: ${selectedStatus}`);
    if (selectedManufacturer !== "ALL") parts.push(`Manufacturer: ${selectedManufacturer}`);
    if (registeredByMeOnly) parts.push("Registered by me");
    return parts.length > 0 ? parts.join(" · ") : t("All records", "ሁሉም መዝገቦች");
  }, [
    searchTerm,
    selectedType,
    selectedSize,
    selectedLocation,
    selectedBuilding,
    selectedZone,
    selectedStatus,
    selectedManufacturer,
    registeredByMeOnly,
    t,
  ]);

  const resolvePanelsForScope = async (scope: PanelExportScope): Promise<AluminumFormworkPanel[]> => {
    let allList = mergedPanels;
    if (scope === "all") {
      try {
        const fetched = await DbService.getAllFormworkPanelsForExport();
        if (Array.isArray(fetched) && fetched.length > 0) {
          const map = new Map<string, AluminumFormworkPanel>();
          for (const item of localPendingList) {
            if (!item?.panel?.id) continue;
            map.set(item.panel.id, {
              ...item.panel,
              syncStatus: item.status === "failed" ? "failed" : "pending",
              syncError: item.error,
            });
          }
          for (const p of fetched) {
            if (!p?.id) continue;
            if (!map.has(p.id)) {
              map.set(p.id, { ...p, syncStatus: p.syncStatus || "synced" });
            }
          }
          allList = Array.from(map.values());
        }
      } catch {
        // Fallback to currently loaded merged panels if full fetch is unavailable
      }
    }
    return selectPanelsForExport(scope, allList, sortedPanels, lastBatchPanels);
  };

  const activeExportProjectLabel = useMemo(() => {
    if (selectedLocation !== "ALL") return selectedLocation;
    if (exportScope === "last_batch" && lastBatchPanels[0]?.location) return lastBatchPanels[0].location;
    if (sortedPanels.length > 0 && new Set(sortedPanels.map((p) => p.location).filter(Boolean)).size === 1) {
      return sortedPanels[0].location;
    }
    return "All_Projects";
  }, [selectedLocation, exportScope, lastBatchPanels, sortedPanels]);

  const handleExportExcel = async () => {
    setIsPreparingExport(true);
    setExportFeedback(null);
    try {
      const target = await resolvePanelsForScope(exportScope);
      if (target.length === 0) {
        setExportFeedback({
          type: "error",
          message: t("No panels available to export to Excel.", "ወደ Excel የሚላክ የተመዘገበ ፓነል የለም።"),
        });
        return;
      }
      const result = await downloadPanelExcelSmart(target, {
        projectName: activeExportProjectLabel,
        pendingMap,
        companyName,
        filterSummary:
          exportScope === "all"
            ? t("All registered panels", "ሁሉም የተመዘገቡ ፓነሎች")
            : exportScope === "last_batch"
              ? t(`Last scan batch (${target.length})`, `የመጨረሻው ስካን ባች (${target.length})`)
              : filterSummaryText,
      });
      setExportFeedback({
        type: "success",
        result,
        message:
          result.method === "server" || result.method === "bridge"
            ? t(
                `Excel ready (${target.length} panels): ${result.filename} — saving to Downloads / File Manager.`,
                `Excel ተዘጋጅቷል (${target.length} ፓነሎች): ${result.filename} — ወደ File Manager / Downloads በመውረድ ላይ ነው።`
              )
            : result.serverError
              ? t(
                  `Excel ready (${target.length} panels): ${result.filename} — tap 'Save Options' if download did not start.`,
                  `Excel ተዘጋጅቷል (${target.length} ፓነሎች): ${result.filename} — ማውረድ ካልጀመረ 'ማውረጃ አማራጮች' የሚለውን ይጫኑ።`
                )
              : t(
                  `Exported ${target.length} panel(s) to Excel: ${result.filename}`,
                  `${target.length} ፓነሎች ወደ Excel ተልከዋል: ${result.filename}`
                ),
      });
      setShowExportMenu(false);
    } catch (err: any) {
      setExportFeedback({
        type: "error",
        message: String(
          err?.message || t("Could not create Excel file. Please try again.", "የExcel ፋይል መፍጠር አልተቻለም። እባክዎ እንደገና ይሞክሩ።")
        ),
      });
    } finally {
      setIsPreparingExport(false);
    }
  };

  const handleExportCsv = async () => {
    setIsPreparingExport(true);
    setExportFeedback(null);
    try {
      const target = await resolvePanelsForScope(exportScope);
      if (target.length === 0) {
        setExportFeedback({
          type: "error",
          message: t("No panels available to export to CSV.", "ወደ CSV የሚላክ የተመዘገበ ፓነል የለም።"),
        });
        return;
      }
      const csv = buildPanelCsv(target, { pendingMap });
      const filename = buildPanelRegisterFilename(activeExportProjectLabel, new Date(), "csv");
      const result = await triggerCsvDownloadSmart(csv, filename);
      setExportFeedback({
        type: "success",
        result,
        message: t(
          `Exported ${target.length} panel(s) to CSV: ${result.filename}`,
          `${target.length} ፓነሎች ወደ CSV ተልከዋል: ${result.filename}`
        ),
      });
      setShowExportMenu(false);
    } catch (err: any) {
      setExportFeedback({
        type: "error",
        message: String(
          err?.message || t("Could not create CSV file. Please try again.", "የCSV ፋይል መፍጠር አልተቻለም። እባክዎ እንደገና ይሞክሩ።")
        ),
      });
    } finally {
      setIsPreparingExport(false);
    }
  };

  const handleDownloadPdfDirect = async () => {
    setIsPreparingExport(true);
    setExportFeedback(null);
    try {
      const target = await resolvePanelsForScope(exportScope);
      if (target.length === 0) {
        setExportFeedback({
          type: "error",
          message: t("No panels available to export to PDF.", "ወደ PDF የሚላክ የተመዘገበ ፓነል የለም።"),
        });
        return;
      }
      const result = await downloadPanelPdfSmart(target, {
        projectName: activeExportProjectLabel,
        pendingMap,
        companyName,
        title: t("Formwork Panel Register Report", "የፎርምወርክ ፓነል መዝገብ ሪፖርት"),
        filterSummary:
          exportScope === "all"
            ? t("All registered panels", "ሁሉም የተመዘገቡ ፓነሎች")
            : exportScope === "last_batch"
              ? t(`Last scan batch (${target.length})`, `የመጨረሻው ስካን ባች (${target.length})`)
              : filterSummaryText,
      });
      setExportFeedback({
        type: "success",
        result,
        message:
          result.method === "server" || result.method === "bridge"
            ? t(
                `PDF ready (${target.length} panels): ${result.filename} — saving to Downloads / File Manager.`,
                `PDF ተዘጋጅቷል (${target.length} ፓነሎች): ${result.filename} — ወደ File Manager / Downloads በመውረድ ላይ ነው።`
              )
            : t(
                `PDF ready (${target.length} panels): ${result.filename} — tap 'Save Options' if download did not start.`,
                `PDF ተዘጋጅቷል (${target.length} ፓነሎች): ${result.filename} — ማውረድ ካልጀመረ 'ማውረጃ አማራጮች' የሚለውን ይጫኑ።`
              ),
      });
      setShowExportMenu(false);
    } catch (err: any) {
      setExportFeedback({
        type: "error",
        message: String(
          err?.message || t("Could not create PDF file. Please try again.", "የPDF ፋይል መፍጠር አልተቻለም። እባክዎ እንደገና ይሞክሩ።")
        ),
      });
    } finally {
      setIsPreparingExport(false);
    }
  };

  const handleOpenPdfReport = async () => {
    setIsPreparingExport(true);
    setExportFeedback(null);
    try {
      const target = await resolvePanelsForScope(exportScope);
      if (target.length === 0) {
        setExportFeedback({
          type: "error",
          message: t("No panels available to export to PDF.", "ወደ PDF የሚላክ የተመዘገበ ፓነል የለም።"),
        });
        return;
      }
      setPrintReportPanels(target);
      setShowExportMenu(false);
    } catch (err: any) {
      setExportFeedback({
        type: "error",
        message: String(
          err?.message || t("Could not prepare PDF report. Please try again.", "የPDF ሪፖርት ማዘጋጀት አልተቻለም። እባክዎ እንደገና ይሞክሩ።")
        ),
      });
    } finally {
      setIsPreparingExport(false);
    }
  };

  const handleOpenQrLabels = async () => {
    setIsPreparingExport(true);
    setExportFeedback(null);
    try {
      const target = await resolvePanelsForScope(exportScope);
      if (target.length === 0) {
        setExportFeedback({
          type: "error",
          message: t("No panels available to print QR labels.", "QR መለያ ለማተም የተመዘገበ ፓነል የለም።"),
        });
        return;
      }
      setQrLabelsPanels(target);
      setShowExportMenu(false);
    } catch (err: any) {
      setExportFeedback({
        type: "error",
        message: String(
          err?.message || t("Could not prepare QR labels.", "የQR መለያዎችን ማዘጋጀት አልተቻለም።")
        ),
      });
    } finally {
      setIsPreparingExport(false);
    }
  };

  const scopedPreviewCount =
    exportScope === "last_batch"
      ? lastBatchPanels.length
      : exportScope === "all"
        ? Math.max(totalServerCount, mergedPanels.length)
        : sortedPanels.length;

  const handleRetryAllOrOne = async (item?: PendingPanelScanItem) => {
    if (!onRetryPending) return;
    setIsRetrying(true);
    try {
      await onRetryPending(item);
      await fetchPanelsPage();
    } finally {
      setIsRetrying(false);
    }
  };

  // --- Accessories Master Catalog (Real Firestore via MasterDataService, starts empty) ---
  const [accessoriesList, setAccessoriesList] = useState<AccessoryMasterCatalogItem[]>([]);
  const [accLoading, setAccLoading] = useState<boolean>(false);
  const [accSearchTerm, setAccSearchTerm] = useState("");
  const [accCategoryFilter, setAccCategoryFilter] = useState("ALL");
  const [accManufacturerFilter, setAccManufacturerFilter] = useState("ALL");
  const [accActiveOnly, setAccActiveOnly] = useState(false);
  const [isAddAccessoryModalOpen, setIsAddAccessoryModalOpen] = useState(false);
  const [editingAccessory, setEditingAccessory] = useState<AccessoryMasterCatalogItem | null>(null);

  const [accFormName, setAccFormName] = useState("");
  const [accFormType, setAccFormType] = useState("");
  const [accFormCategory, setAccFormCategory] = useState("Tie System");
  const [accFormCode, setAccFormCode] = useState("");
  const [accFormDimension, setAccFormDimension] = useState("");
  const [accFormUnit, setAccFormUnit] = useState("Pcs");
  const [accFormMfr, setAccFormMfr] = useState("");
  const [accFormPanels, setAccFormPanels] = useState("Wall Panel, Column Panel");
  const [accFormRatio, setAccFormRatio] = useState<number>(2);
  const [accFormDesc, setAccFormDesc] = useState("");
  const [accFormWeight, setAccFormWeight] = useState<number>(0.5);
  const [accFormActive, setAccFormActive] = useState(true);

  const [simPanelType, setSimPanelType] = useState<string>(PanelType.WALL);
  const [simPanelQty, setSimPanelQty] = useState<number>(50);

  const loadAccessories = useCallback(async () => {
    setAccLoading(true);
    try {
      const items = await MasterDataService.getAccessoryCatalog();
      setAccessoriesList(items);
    } catch {
      setAccessoriesList([]);
    } finally {
      setAccLoading(false);
    }
  }, []);

  useEffect(() => {
    if (masterViewTab === "accessories" || masterViewTab === "compatibility") {
      loadAccessories();
    }
  }, [masterViewTab, loadAccessories]);

  const filteredAccessories = useMemo(() => {
    return accessoriesList.filter((acc) => {
      if (accActiveOnly && !acc.isActive) return false;
      if (accCategoryFilter !== "ALL" && acc.accessoryCategory !== accCategoryFilter) return false;
      if (accManufacturerFilter !== "ALL" && acc.manufacturer !== accManufacturerFilter) return false;
      if (accSearchTerm.trim()) {
        const q = accSearchTerm.toLowerCase().trim();
        if (
          !(acc.accessoryName || "").toLowerCase().includes(q) &&
          !(acc.accessoryCode || "").toLowerCase().includes(q) &&
          !(acc.accessoryType || "").toLowerCase().includes(q) &&
          !(acc.standardDimension || "").toLowerCase().includes(q) &&
          !(acc.manufacturer || "").toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [accessoriesList, accActiveOnly, accCategoryFilter, accManufacturerFilter, accSearchTerm]);

  const handleOpenAddAccModal = (item?: AccessoryMasterCatalogItem) => {
    if (item) {
      setEditingAccessory(item);
      setAccFormName(item.accessoryName);
      setAccFormType(item.accessoryType);
      setAccFormCategory(item.accessoryCategory);
      setAccFormCode(item.accessoryCode);
      setAccFormDimension(item.standardDimension);
      setAccFormUnit(item.unit);
      setAccFormMfr(item.manufacturer);
      setAccFormPanels((item.compatiblePanelTypes || []).join(", "));
      setAccFormRatio(item.defaultQtyRatioPerPanel || 1);
      setAccFormDesc(item.description || "");
      setAccFormWeight(item.weightKg || 0);
      setAccFormActive(item.isActive !== false);
    } else {
      setEditingAccessory(null);
      setAccFormName("");
      setAccFormType("");
      setAccFormCategory("Tie System");
      setAccFormCode("");
      setAccFormDimension("");
      setAccFormUnit("Pcs");
      setAccFormMfr("");
      setAccFormPanels("Wall Panel, Column Panel");
      setAccFormRatio(2);
      setAccFormDesc("");
      setAccFormWeight(0.5);
      setAccFormActive(true);
    }
    setIsAddAccessoryModalOpen(true);
  };

  const handleSaveAccModal = async (e: React.FormEvent) => {
    e.preventDefault();
    const record: AccessoryMasterCatalogItem = {
      id: editingAccessory?.id || `ACC-${Date.now()}`,
      accessoryName: accFormName.trim(),
      accessoryType: accFormType.trim() || accFormCategory,
      accessoryCategory: accFormCategory,
      accessoryCode: accFormCode.trim().toUpperCase(),
      standardDimension: accFormDimension.trim(),
      unit: accFormUnit,
      manufacturer: accFormMfr.trim(),
      compatiblePanelTypes: accFormPanels
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      defaultQtyRatioPerPanel: Math.max(1, Number(accFormRatio) || 1),
      description: accFormDesc.trim(),
      weightKg: Number(accFormWeight) || 0,
      isVerifiedStandard: editingAccessory?.isVerifiedStandard ?? false,
      isActive: accFormActive,
      updatedAt: new Date().toISOString(),
    };
    await MasterDataService.saveAccessoryItem(record);
    setIsAddAccessoryModalOpen(false);
    await loadAccessories();
  };

  const handleToggleAccActive = async (id: string) => {
    const target = accessoriesList.find((a) => a.id === id);
    if (!target) return;
    await MasterDataService.saveAccessoryItem({ ...target, isActive: !target.isActive });
    await loadAccessories();
  };

  const handleDeleteAcc = async (id: string) => {
    await MasterDataService.deleteAccessoryItem(id);
    await loadAccessories();
  };

  const renderSyncBadge = (panel: AluminumFormworkPanel) => {
    const { state, error } = getPanelSyncState(panel, pendingMap);
    if (state === "failed") {
      return (
        <div className="space-y-1">
          <span
            title={error || t("Write failed", "መጻፍ አልተሳካም")}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200"
          >
            <AlertTriangle size={11} />
            <span>{t("✗ Failed", "✗ አልተሳካም")}</span>
          </span>
          {error && (
            <p className="text-[10px] text-rose-600 max-w-[200px] break-words" title={error}>
              {error}
            </p>
          )}
        </div>
      );
    }
    if (state === "pending") {
      return (
        <div className="space-y-1">
          <span
            title={error || t("Pending sync to database", "ወደ ዳታቤዝ ለመላክ በመጠባበቅ ላይ")}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200"
          >
            <Clock size={11} />
            <span>{t("⏳ Pending", "⏳ በመጠባበቅ ላይ")}</span>
          </span>
          {error && (
            <p className="text-[10px] text-amber-700 max-w-[200px] break-words" title={error}>
              {error}
            </p>
          )}
        </div>
      );
    }
    const verifiedTimeLabel = panel.verifiedAt
      ? new Date(panel.verifiedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })
      : "";
    return (
      <div className="space-y-0.5">
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
          <CheckCircle2 size={11} />
          <span>{t("✓ Verified in Firebase", "✓ በFirebase ተረጋግጧል")}</span>
        </span>
        {verifiedTimeLabel && (
          <p className="text-[10px] font-mono text-emerald-700">{verifiedTimeLabel}</p>
        )}
      </div>
    );
  };

  const handleCopyRawQr = async (rawText: string, idKey: string) => {
    try {
      await navigator.clipboard.writeText(rawText);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = rawText;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
      } finally {
        document.body.removeChild(ta);
      }
    }
    setCopiedRawQrId(idKey);
    setTimeout(() => setCopiedRawQrId((cur) => (cur === idKey ? null : cur)), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-slate-900 text-white rounded-2xl p-6 shadow-md border border-slate-800">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-amber-400 text-xs font-bold uppercase tracking-wider">
              <Database size={16} />
              <span>{t("Company Panel Master Registry", "የድርጅቱ ዋና የፓነል መዝገብ")}</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight">
              {t("Master Panel Database", "ማስተር የፓነል ዳታቤዝ")}
            </h2>
            <p className="text-xs text-slate-300 max-w-2xl">
              {t(
                "Live single source of truth backed directly by your organization's Firestore formworkPanels collection. Every panel registered by QR scan or manual form appears here immediately.",
                "ቀጥታ ከድርጅቱ የFirestore formworkPanels ዳታቤዝ ጋር የተገናኘ አንድ እውነተኛ መዝገብ። በQR ስካን ወይም በእጅ የተመዘገበ ማንኛውም ፓነል ወዲያውኑ እዚህ ይታያል።"
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onRegisterFirstPanel && (
              <button
                type="button"
                onClick={onRegisterFirstPanel}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
              >
                <Plus size={15} />
                <span>{t("Register Panel", "ፓነል መዝግብ")}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => fetchPanelsPage()}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
            >
              <RefreshCw size={14} className={isLoading ? "animate-spin" : ""} />
              <span>{t("Refresh", "አድስ")}</span>
            </button>
          </div>
        </div>

        {/* Sub-navigation Tabs */}
        <div className="flex flex-wrap gap-2 mt-5 pt-4 border-t border-slate-800">
          <button
            type="button"
            onClick={() => setMasterViewTab("panels")}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
              masterViewTab === "panels"
                ? "bg-amber-500 text-slate-950"
                : "bg-slate-800 text-slate-300 hover:bg-slate-700"
            }`}
          >
            <Layers size={14} />
            <span>
              {t("Registered Panels", "የተመዘገቡ ፓነሎች")} ({mergedPanels.length.toLocaleString()})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setMasterViewTab("accessories")}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
              masterViewTab === "accessories"
                ? "bg-amber-500 text-slate-950"
                : "bg-slate-800 text-slate-300 hover:bg-slate-700"
            }`}
          >
            <Wrench size={14} />
            <span>
              {t("Accessories Catalog", "የአክሰሰሪዎች ካታሎግ")} ({accessoriesList.length})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setMasterViewTab("compatibility")}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
              masterViewTab === "compatibility"
                ? "bg-amber-500 text-slate-950"
                : "bg-slate-800 text-slate-300 hover:bg-slate-700"
            }`}
          >
            <Calculator size={14} />
            <span>{t("Compatibility Calculator", "የተኳሃኝነት ማስያ")}</span>
          </button>
        </div>
      </div>

      {/* Pending / Failed Sync Alert Banner */}
      {localPendingList.length > 0 && (
        <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-amber-900">
              <AlertTriangle size={18} className="text-amber-600 shrink-0" />
              <div className="text-xs">
                <p className="font-bold">
                  {t(
                    `${pendingCount} pending sync · ${failedCount} failed write(s)`,
                    `${pendingCount} መላክ የሚጠባበቁ · ${failedCount} ያልተሳኩ መዝገቦች`
                  )}
                </p>
                <p className="text-amber-800">
                  {t(
                    "These panels are saved locally on this device and have not yet confirmed on Firestore.",
                    "እነዚህ ፓነሎች በዚህ መሣሪያ ላይ ብቻ ተቀምጠዋል፤ ገና ወደ Firestore አልተላኩም።"
                  )}
                </p>
              </div>
            </div>
            {onRetryPending && (
              <button
                type="button"
                disabled={isRetrying}
                onClick={() => handleRetryAllOrOne()}
                className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <RotateCcw size={13} className={isRetrying ? "animate-spin" : ""} />
                <span>{t("Retry all", "ሁሉንም እንደገና ሞክር")}</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {localPendingList.slice(0, 6).map((entry) => (
              <div
                key={entry.panel.id}
                className="bg-white border border-amber-200 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-mono font-bold text-slate-900 truncate">
                    {entry.panel.id} · {entry.panel.serialNumber}
                  </div>
                  <div className="text-[11px] text-rose-700 truncate">
                    {entry.error ||
                      (entry.status === "failed"
                        ? t("Write failed", "መጻፍ አልተሳካም")
                        : t("Waiting to sync", "ለመላክ በመጠባበቅ ላይ"))}
                  </div>
                </div>
                {onRetryPending && (
                  <button
                    type="button"
                    disabled={isRetrying}
                    onClick={() => handleRetryAllOrOne(entry)}
                    className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold shrink-0 cursor-pointer"
                  >
                    {t("Retry", "እንደገና")}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 1. REGISTERED PANELS VIEW */}
      {/* ========================================================================= */}
      {masterViewTab === "panels" && (
        <div className="space-y-4">
          {/* Metrics Strip */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                {t("Total in Database", "በዳታቤዝ ውስጥ ጠቅላላ")}
              </span>
              <span className="text-xl font-black text-slate-900">
                {Math.max(totalServerCount, mergedPanels.length).toLocaleString()}
              </span>
              {fromCache && (
                <span className="block text-[10px] text-amber-600 font-semibold">
                  {t("Offline cache", "ኦፍላይን ካሽ")}
                </span>
              )}
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                {t("Matching Filters", "የተገኙ ውጤቶች")}
              </span>
              <span className="text-xl font-black text-indigo-700">
                {sortedPanels.length.toLocaleString()}
              </span>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                {t("Total Weight (shown)", "ጠቅላላ ክብደት")}
              </span>
              <span className="text-xl font-black text-slate-900">
                {totalWeight.toFixed(1)} <span className="text-xs font-normal text-slate-500">kg</span>
              </span>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                {t("Total Area (shown)", "ጠቅላላ ስፋት")}
              </span>
              <span className="text-xl font-black text-emerald-700">
                {totalArea.toFixed(2)} <span className="text-xs font-normal text-slate-500">m²</span>
              </span>
            </div>
          </div>

          {/* Search, Filters & Export Toolbar */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
            <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center">
              <div className="relative flex-1">
                <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={t(
                    "Search by ID, serial, name, code, project, building, zone, or manufacturer...",
                    "በID፣ ሴሪያል፣ ስም፣ ኮድ፣ ፕሮጀክት፣ ህንፃ፣ ዞን ወይም አምራች ይፈልጉ..."
                  )}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-9 py-2.5 text-xs focus:outline-none focus:border-amber-500 focus:bg-white transition"
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm("")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setRegisteredByMeOnly((v) => !v)}
                className={`px-3.5 py-2.5 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 transition cursor-pointer shrink-0 ${
                  registeredByMeOnly
                    ? "bg-amber-500 text-slate-950 border-amber-500"
                    : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                }`}
              >
                <UserCheck size={14} />
                <span>{t("Registered by me", "ያስመዘገብኩት")}</span>
              </button>

              <button
                type="button"
                onClick={resetFilters}
                className="px-3 py-2.5 rounded-xl text-xs font-bold border border-slate-200 text-slate-600 hover:bg-slate-100 flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
              >
                <Filter size={13} />
                <span>{t("Clear filters", "ማጣሪያ አጽዳ")}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
              <select
                value={selectedType}
                onChange={(e) => setSelectedType(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 text-xs text-slate-700 focus:outline-none focus:border-amber-500"
              >
                <option value="ALL">{t("All Types", "ሁሉም አይነቶች")}</option>
                {filterOptions.types.map((val) => (
                  <option key={val} value={val}>{val}</option>
                ))}
              </select>

              <select
                value={selectedSize}
                onChange={(e) => setSelectedSize(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 text-xs text-slate-700 focus:outline-none focus:border-amber-500"
              >
                <option value="ALL">{t("All Sizes", "ሁሉም መጠኖች")}</option>
                {filterOptions.sizes.map((val) => (
                  <option key={val} value={val}>{val}</option>
                ))}
              </select>

              <select
                value={selectedLocation}
                onChange={(e) => setSelectedLocation(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 text-xs text-slate-700 focus:outline-none focus:border-amber-500"
              >
                <option value="ALL">{t("All Projects / Sites", "ሁሉም ፕሮጀክቶች")}</option>
                {filterOptions.locations.map((val) => (
                  <option key={val} value={val}>{val}</option>
                ))}
              </select>

              <select
                value={selectedBuilding}
                onChange={(e) => setSelectedBuilding(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 text-xs text-slate-700 focus:outline-none focus:border-amber-500"
              >
                <option value="ALL">{t("All Buildings", "ሁሉም ህንፃዎች")}</option>
                {filterOptions.buildings.map((val) => (
                  <option key={val} value={val}>{val}</option>
                ))}
              </select>

              <select
                value={selectedZone}
                onChange={(e) => setSelectedZone(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 text-xs text-slate-700 focus:outline-none focus:border-amber-500"
              >
                <option value="ALL">{t("All Zones", "ሁሉም ዞኖች")}</option>
                {filterOptions.zones.map((val) => (
                  <option key={val} value={val}>{val}</option>
                ))}
              </select>

              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 text-xs text-slate-700 focus:outline-none focus:border-amber-500"
              >
                <option value="ALL">{t("All Statuses", "ሁሉም ሁኔታዎች")}</option>
                {filterOptions.statuses.map((val) => (
                  <option key={val} value={val}>{val}</option>
                ))}
              </select>

              <select
                value={selectedManufacturer}
                onChange={(e) => setSelectedManufacturer(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 text-xs text-slate-700 focus:outline-none focus:border-amber-500"
              >
                <option value="ALL">{t("All Manufacturers", "ሁሉም አምራቾች")}</option>
                {filterOptions.manufacturers.map((val) => (
                  <option key={val} value={val}>{val}</option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span>{t("Page size:", "የገጽ መጠን:")}</span>
                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  className="bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-xs font-bold text-slate-700"
                >
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                  <option value={200}>200</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2 relative">
                <button
                  type="button"
                  disabled={scopedPreviewCount === 0 || isPreparingExport}
                  onClick={handleExportExcel}
                  className="px-3 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-40 text-emerald-900 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <FileSpreadsheet size={13} className="text-emerald-700" />
                  <span>{isPreparingExport ? t("Preparing...", "በማዘጋጀት ላይ...") : "Excel (.xlsx)"}</span>
                </button>

                <button
                  type="button"
                  disabled={scopedPreviewCount === 0 || isPreparingExport}
                  onClick={handleDownloadPdfDirect}
                  className="px-3 py-1.5 rounded-lg border border-rose-300 bg-rose-50 hover:bg-rose-100 disabled:opacity-40 text-rose-900 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Download size={13} className="text-rose-700" />
                  <span>{isPreparingExport ? t("Preparing...", "በማዘጋጀት ላይ...") : "PDF (.pdf)"}</span>
                </button>

                <button
                  type="button"
                  disabled={scopedPreviewCount === 0 || isPreparingExport}
                  onClick={handleOpenQrLabels}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-slate-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <QrCode size={13} className="text-amber-600" />
                  <span>{t("Print QR labels", "የQR መለያ አትም")}</span>
                </button>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowExportMenu((open) => !open)}
                    className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    <Download size={13} />
                    <span>{t("Export / ላክ", "Export / ላክ")}</span>
                    <ChevronDown size={13} />
                  </button>

                  {showExportMenu && (
                    <div className="absolute left-0 sm:left-auto sm:right-0 mt-2 w-72 max-w-[calc(100vw-2rem)] bg-white border border-slate-200 rounded-2xl shadow-xl p-3 space-y-3 z-40">
                      <div className="space-y-1.5">
                        <div className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                          {t("Export Scope", "የወጪ ወሰን")}
                        </div>
                        <div className="space-y-1 text-xs">
                          <label className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-50 cursor-pointer">
                            <span className="flex items-center gap-2">
                              <input
                                type="radio"
                                name="panel-export-scope"
                                checked={exportScope === "filtered"}
                                onChange={() => setExportScope("filtered")}
                              />
                              <span className="font-semibold text-slate-800">
                                {t("Current filtered result", "አሁን የተጣራው ውጤት")}
                              </span>
                            </span>
                            <span className="font-mono text-[10px] text-slate-500">{sortedPanels.length}</span>
                          </label>
                          <label className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-50 cursor-pointer">
                            <span className="flex items-center gap-2">
                              <input
                                type="radio"
                                name="panel-export-scope"
                                checked={exportScope === "all"}
                                onChange={() => setExportScope("all")}
                              />
                              <span className="font-semibold text-slate-800">
                                {t("Export all panels", "ሁሉንም ፓነሎች ላክ")}
                              </span>
                            </span>
                            <span className="font-mono text-[10px] text-slate-500">
                              {Math.max(totalServerCount, mergedPanels.length)}
                            </span>
                          </label>
                          <label
                            className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg ${
                              lastBatchPanels.length > 0 ? "hover:bg-slate-50 cursor-pointer" : "opacity-45 cursor-not-allowed"
                            }`}
                          >
                            <span className="flex items-center gap-2">
                              <input
                                type="radio"
                                name="panel-export-scope"
                                disabled={lastBatchPanels.length === 0}
                                checked={exportScope === "last_batch"}
                                onChange={() => setExportScope("last_batch")}
                              />
                              <span className="font-semibold text-slate-800">
                                {t("Last scan batch only", "የመጨረሻው ስካን ባች ብቻ")}
                              </span>
                            </span>
                            <span className="font-mono text-[10px] text-slate-500">{lastBatchPanels.length}</span>
                          </label>
                        </div>
                      </div>

                      <div className="border-t border-slate-100 pt-2 space-y-1.5">
                        <button
                          type="button"
                          disabled={scopedPreviewCount === 0 || isPreparingExport}
                          onClick={handleExportExcel}
                          className="w-full px-3 py-2 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-40 text-emerald-900 text-xs font-bold flex items-center justify-between cursor-pointer"
                        >
                          <span className="flex items-center gap-2">
                            <FileSpreadsheet size={14} />
                            <span>{t("Excel (.xlsx)", "Excel (.xlsx)")}</span>
                          </span>
                          <span className="text-[10px] font-semibold text-emerald-700">
                            {t("Panels + Summary", "ፓነሎች + ማጠቃለያ")}
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={scopedPreviewCount === 0 || isPreparingExport}
                          onClick={handleDownloadPdfDirect}
                          className="w-full px-3 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 disabled:opacity-40 text-rose-900 text-xs font-bold flex items-center justify-between cursor-pointer"
                        >
                          <span className="flex items-center gap-2">
                            <Download size={14} />
                            <span>{t("Download PDF (.pdf)", "PDF አውርድ (.pdf)")}</span>
                          </span>
                          <span className="text-[10px] font-semibold text-rose-700">
                            {t("File Manager", "File Manager")}
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={isPreparingExport}
                          onClick={handleOpenPdfReport}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-slate-800 text-xs font-bold flex items-center justify-between cursor-pointer"
                        >
                          <span className="flex items-center gap-2">
                            <Printer size={14} />
                            <span>{t("PDF Preview / QR / Print", "PDF ቅድመ እይታ / QR / አትም")}</span>
                          </span>
                          <span className="text-[10px] font-semibold text-slate-500">
                            A4
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={scopedPreviewCount === 0 || isPreparingExport}
                          onClick={handleExportCsv}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-40 text-slate-800 text-xs font-bold flex items-center justify-between cursor-pointer"
                        >
                          <span className="flex items-center gap-2">
                            <FileText size={14} />
                            <span>CSV</span>
                          </span>
                          <span className="text-[10px] font-semibold text-slate-500">UTF-8</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {exportFeedback && (
            <div
              className={`rounded-xl p-3 text-xs flex flex-wrap items-center justify-between gap-2 border ${
                exportFeedback.type === "success"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                  : "bg-rose-50 border-rose-200 text-rose-800"
              }`}
            >
              <span className="flex items-center gap-2 font-semibold min-w-0">
                {exportFeedback.type === "success" ? <CheckCircle2 size={15} className="shrink-0" /> : <AlertTriangle size={15} className="shrink-0" />}
                <span className="break-all">{exportFeedback.message}</span>
              </span>
              <div className="flex items-center gap-2 shrink-0">
                {exportFeedback.result?.downloadUrl && (
                  <a
                    href={exportFeedback.result.downloadUrl}
                    download={exportFeedback.result.filename}
                    rel="noopener"
                    className="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold"
                  >
                    {t("Download Again", "እንደገና አውርድ")}
                  </a>
                )}
                {exportFeedback.result?.canShare && exportFeedback.result?.blob && (
                  <button
                    type="button"
                    onClick={() =>
                      void shareFileToDevice(
                        exportFeedback.result!.blob,
                        exportFeedback.result!.filename
                      )
                    }
                    className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer"
                  >
                    {t("Save / Share", "አስቀምጥ / አጋራ")}
                  </button>
                )}
                {exportFeedback.result && (
                  <button
                    type="button"
                    onClick={() => openExportReadyModal(exportFeedback.result!)}
                    className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-900 border border-slate-300 text-[11px] font-bold cursor-pointer"
                  >
                    {t("Save Options", "ማውረጃ አማራጮች")}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setExportFeedback(null)}
                  className="p-1 rounded hover:bg-black/5 cursor-pointer"
                  aria-label={t("Dismiss", "ዝጋ")}
                >
                  <X size={13} />
                </button>
              </div>
            </div>
          )}

          {loadError && (
            <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl p-3 text-xs flex items-center gap-2">
              <AlertTriangle size={15} />
              <span>{loadError}</span>
            </div>
          )}

          {/* Table or Empty State */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            {isLoading ? (
              <div className="p-12 text-center text-slate-500 text-xs space-y-2">
                <RefreshCw size={24} className="animate-spin mx-auto text-slate-400" />
                <p>{t("Loading registered panels...", "የተመዘገቡ ፓነሎችን በመጫን ላይ...")}</p>
              </div>
            ) : sortedPanels.length === 0 ? (
              <div className="p-12 text-center space-y-4">
                <div className="w-14 h-14 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                  <Database size={28} />
                </div>
                <div className="space-y-1">
                  <h3 className="text-base font-black text-slate-900">
                    {t("No panels registered yet", "እስካሁን የተመዘገበ ፓነል የለም")}
                  </h3>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    {mergedPanels.length > 0
                      ? t(
                          "No panels match your current search or filters. Clear filters to view all registered panels.",
                          "ለአሁኑ ፍለጋ ወይም ማጣሪያ የሚዛመድ ፓነል አልተገኘም። ሁሉንም ለማየት ማጣሪያውን ያጽዱ።"
                        )
                      : t(
                          "Your company's Master Panel Database starts clean with zero demo data. Register your first panel by QR scan or manual form.",
                          "የድርጅቱ ማስተር ዳታቤዝ ያለምንም የሙከራ ውሂብ ንፁህ ሆኖ ይጀምራል። መጀመሪያ ፓነልዎን በQR ስካን ወይም በእጅ ይመዝግቡ።"
                        )}
                  </p>
                </div>
                <div className="flex items-center justify-center gap-2">
                  {mergedPanels.length > 0 && (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
                    >
                      {t("Clear filters", "ማጣሪያ አጽዳ")}
                    </button>
                  )}
                  {onRegisterFirstPanel && (
                    <button
                      type="button"
                      onClick={onRegisterFirstPanel}
                      className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus size={14} />
                      <span>{t("Register first panel", "መጀመሪያ ፓነል መዝግብ")}</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px] font-bold border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-3 cursor-pointer" onClick={() => handleSort("id")}>
                          <span className="inline-flex items-center gap-1">
                            {t("Panel ID", "ፓነል ID")}
                            <ArrowUpDown size={11} />
                          </span>
                        </th>
                        <th className="px-4 py-3 cursor-pointer" onClick={() => handleSort("serialNumber")}>
                          <span className="inline-flex items-center gap-1">
                            {t("Serial", "ሴሪያል")}
                            <ArrowUpDown size={11} />
                          </span>
                        </th>
                        <th className="px-4 py-3">{t("Name / Code", "ስም / ኮድ")}</th>
                        <th className="px-4 py-3 cursor-pointer" onClick={() => handleSort("type")}>
                          <span className="inline-flex items-center gap-1">
                            {t("Type / Size", "አይነት / መጠን")}
                            <ArrowUpDown size={11} />
                          </span>
                        </th>
                        <th className="px-4 py-3 cursor-pointer" onClick={() => handleSort("location")}>
                          <span className="inline-flex items-center gap-1">
                            {t("Project / Bldg / Zone", "ፕሮጀክት / ህንፃ / ዞን")}
                            <ArrowUpDown size={11} />
                          </span>
                        </th>
                        <th className="px-4 py-3">{t("Manufacturer", "አምራች")}</th>
                        <th className="px-4 py-3 cursor-pointer" onClick={() => handleSort("status")}>
                          <span className="inline-flex items-center gap-1">
                            {t("Status", "ሁኔታ")}
                            <ArrowUpDown size={11} />
                          </span>
                        </th>
                        <th className="px-4 py-3">{t("Sync", "ማመሳሰል")}</th>
                        <th className="px-4 py-3 text-right">{t("Actions", "ተግባራት")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {sortedPanels.map((panel) => {
                        const syncInfo = getPanelSyncState(panel, pendingMap);
                        return (
                          <tr key={panel.id} className="hover:bg-slate-50 transition">
                            <td className="px-4 py-3 font-mono font-bold text-slate-900">
                              {panel.id}
                              {panel.registeredBy && (
                                <span className="block text-[10px] font-sans font-normal text-slate-400">
                                  {t("By", "በ")} {panel.registeredBy}
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 font-mono font-semibold text-slate-700">
                              {panel.serialNumber || "—"}
                            </td>
                            <td className="px-4 py-3">
                              <div className="font-bold text-slate-900">{panel.panelName || "—"}</div>
                              {panel.panelCode && (
                                <span className="text-[10px] font-mono text-slate-500">{panel.panelCode}</span>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <span className="font-semibold text-slate-800 block">{panel.type || "—"}</span>
                              <span className="text-[10px] font-mono text-slate-500">{panel.size || "—"}</span>
                            </td>
                            <td className="px-4 py-3">
                              <span className="font-semibold text-slate-800 block">{panel.location || "—"}</span>
                              <span className="text-[10px] text-slate-500">
                                {[panel.building, panel.zone].filter(Boolean).join(" · ") || "—"}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-slate-600">{panel.manufacturerName || "—"}</td>
                            <td className="px-4 py-3">
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                                {panel.status || "—"}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-1.5">
                                {renderSyncBadge(panel)}
                                {(syncInfo.state === "pending" || syncInfo.state === "failed") &&
                                  onRetryPending &&
                                  pendingMap.get(panel.id) && (
                                    <button
                                      type="button"
                                      disabled={isRetrying}
                                      onClick={() => handleRetryAllOrOne(pendingMap.get(panel.id))}
                                      className="px-2 py-0.5 rounded bg-slate-900 text-white text-[10px] font-bold cursor-pointer"
                                    >
                                      {t("Retry", "እንደገና")}
                                    </button>
                                  )}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div className="flex items-center justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => setQrModalPanel(panel)}
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                                  title={t("Show QR", "QR አሳይ")}
                                >
                                  <QrCode size={15} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setActivePanel(panel)}
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-amber-700 hover:bg-amber-50 cursor-pointer"
                                  title={t("View details", "ዝርዝር እይ")}
                                >
                                  <Eye size={15} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Pagination Footer */}
                <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
                  <span>
                    {t(
                      `Showing ${sortedPanels.length} panel(s)`,
                      `${sortedPanels.length} ፓነሎች እየታዩ ነው`
                    )}
                  </span>
                  {hasMore && (
                    <button
                      type="button"
                      disabled={isLoadingMore}
                      onClick={() => fetchPanelsPage({ cursor: nextCursor, append: true })}
                      className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {isLoadingMore && <RefreshCw size={12} className="animate-spin" />}
                      <span>{t("Load more", "ተጨማሪ ጫን")}</span>
                      <ChevronRight size={14} />
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 2. FORMWORK ACCESSORIES CATALOG (Real Firestore, starts empty) */}
      {/* ========================================================================= */}
      {masterViewTab === "accessories" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
                <Wrench size={20} />
              </div>
              <div>
                <span className="text-[10px] font-bold text-slate-500 uppercase block">
                  {t("Total Accessories", "ጠቅላላ አክሰሰሪዎች")}
                </span>
                <span className="text-xl font-black text-slate-900">{accessoriesList.length}</span>
              </div>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <CheckCircle2 size={20} />
              </div>
              <div>
                <span className="text-[10px] font-bold text-slate-500 uppercase block">
                  {t("Active", "ንቁ")}
                </span>
                <span className="text-xl font-black text-emerald-600">
                  {accessoriesList.filter((a) => a.isActive).length}
                </span>
              </div>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                <Grid size={20} />
              </div>
              <div>
                <span className="text-[10px] font-bold text-slate-500 uppercase block">
                  {t("Categories", "ምድቦች")}
                </span>
                <span className="text-xl font-black text-slate-900">
                  {new Set(accessoriesList.map((a) => a.accessoryCategory).filter(Boolean)).size}
                </span>
              </div>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center">
                <Building size={20} />
              </div>
              <div>
                <span className="text-[10px] font-bold text-slate-500 uppercase block">
                  {t("Manufacturers", "አምራቾች")}
                </span>
                <span className="text-xl font-black text-slate-900">
                  {new Set(accessoriesList.map((a) => a.manufacturer).filter(Boolean)).size}
                </span>
              </div>
            </div>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
            <div className="relative flex-1">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={accSearchTerm}
                onChange={(e) => setAccSearchTerm(e.target.value)}
                placeholder={t("Search accessory name, code, dimension, or manufacturer...", "የአክሰሰሪ ስም፣ ኮድ፣ መጠን ወይም አምራች ይፈልጉ...")}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-4 py-2 text-xs focus:outline-none focus:border-amber-500 focus:bg-white"
              />
            </div>

            <select
              value={accCategoryFilter}
              onChange={(e) => setAccCategoryFilter(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-700"
            >
              <option value="ALL">{t("All Categories", "ሁሉም ምድቦች")}</option>
              {Array.from(new Set(accessoriesList.map((a) => a.accessoryCategory).filter(Boolean)))
                .sort()
                .map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
            </select>

            <select
              value={accManufacturerFilter}
              onChange={(e) => setAccManufacturerFilter(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-700"
            >
              <option value="ALL">{t("All Manufacturers", "ሁሉም አምራቾች")}</option>
              {Array.from(new Set(accessoriesList.map((a) => a.manufacturer).filter(Boolean)))
                .sort()
                .map((mfr) => (
                  <option key={mfr} value={mfr}>{mfr}</option>
                ))}
            </select>

            <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer px-2">
              <input
                type="checkbox"
                checked={accActiveOnly}
                onChange={(e) => setAccActiveOnly(e.target.checked)}
                className="rounded text-amber-500"
              />
              <span>{t("Active Only", "ንቁ ብቻ")}</span>
            </label>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={filteredAccessories.length === 0}
                onClick={() => {
                  const csv =
                    "ID,Name,Type,Category,Code,Dimension,Unit,Manufacturer,WeightKg,Active\n" +
                    filteredAccessories
                      .map(
                        (a) =>
                          `"${a.id}","${a.accessoryName}","${a.accessoryType}","${a.accessoryCategory}","${a.accessoryCode}","${a.standardDimension}","${a.unit}","${a.manufacturer}",${a.weightKg || 0},${a.isActive}`
                      )
                      .join("\n");
                  triggerTextDownload(csv, `formwork_accessories_catalog_${filteredAccessories.length}.csv`, "text/csv");
                }}
                className="px-3 py-2 border border-slate-200 hover:bg-slate-50 disabled:opacity-40 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Download size={13} />
                <span>CSV</span>
              </button>
              <button
                type="button"
                onClick={() => handleOpenAddAccModal()}
                className="px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus size={14} />
                <span>{t("Add Accessory", "አክሰሰሪ ጨምር")}</span>
              </button>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            {accLoading ? (
              <div className="p-10 text-center text-xs text-slate-500">
                <RefreshCw size={20} className="animate-spin mx-auto mb-2 text-slate-400" />
                {t("Loading accessories...", "አክሰሰሪዎችን በመጫን ላይ...")}
              </div>
            ) : filteredAccessories.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <Wrench size={28} className="mx-auto text-slate-300" />
                <p className="text-sm font-bold text-slate-800">
                  {t("No accessories registered yet", "እስካሁን የተመዘገበ አክሰሰሪ የለም")}
                </p>
                <button
                  type="button"
                  onClick={() => handleOpenAddAccModal()}
                  className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-bold cursor-pointer"
                >
                  {t("Add first accessory", "መጀመሪያ አክሰሰሪ ጨምር")}
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px] font-bold border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3">{t("Accessory Name", "የአክሰሰሪ ስም")}</th>
                      <th className="px-4 py-3">{t("Type & Category", "አይነትና ምድብ")}</th>
                      <th className="px-4 py-3">{t("Dimension", "መጠን")}</th>
                      <th className="px-4 py-3">{t("Code", "ኮድ")}</th>
                      <th className="px-4 py-3">{t("Manufacturer", "አምራች")}</th>
                      <th className="px-4 py-3 text-center">{t("Ratio", "ሬሾ")}</th>
                      <th className="px-4 py-3 text-center">{t("Status", "ሁኔታ")}</th>
                      <th className="px-4 py-3 text-right">{t("Actions", "ተግባራት")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredAccessories.map((acc) => (
                      <tr key={acc.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-bold text-slate-900">{acc.accessoryName}</td>
                        <td className="px-4 py-3 text-slate-600">
                          {acc.accessoryType} · {acc.accessoryCategory}
                        </td>
                        <td className="px-4 py-3 font-mono text-amber-700">{acc.standardDimension}</td>
                        <td className="px-4 py-3 font-mono font-bold text-slate-900">{acc.accessoryCode}</td>
                        <td className="px-4 py-3 text-slate-600">{acc.manufacturer || "—"}</td>
                        <td className="px-4 py-3 text-center font-mono">{acc.defaultQtyRatioPerPanel || 1}×</td>
                        <td className="px-4 py-3 text-center">
                          <button
                            type="button"
                            onClick={() => handleToggleAccActive(acc.id)}
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border cursor-pointer ${
                              acc.isActive
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : "bg-slate-100 text-slate-500 border-slate-200"
                            }`}
                          >
                            {acc.isActive ? t("Active", "ንቁ") : t("Inactive", "ንቁ ያልሆነ")}
                          </button>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => handleOpenAddAccModal(acc)}
                              className="p-1.5 text-slate-500 hover:text-amber-600 rounded-lg cursor-pointer"
                            >
                              <Edit3 size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteAcc(acc.id)}
                              className="p-1.5 text-slate-500 hover:text-rose-600 rounded-lg cursor-pointer"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 3. COMPATIBILITY CALCULATOR (Driven by real company accessories) */}
      {/* ========================================================================= */}
      {masterViewTab === "compatibility" && (
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h3 className="font-black text-slate-900 text-sm flex items-center gap-2">
                <Calculator size={16} className="text-emerald-600" />
                <span>{t("Accessories Requirement Calculator", "የአክሰሰሪ ፍላጎት ማስያ")}</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {t(
                  "Computed strictly from accessories registered by your company.",
                  "ከድርጅቱ የተመዘገቡ አክሰሰሪዎች ብቻ የተሰላ።"
                )}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={simPanelType}
                onChange={(e) => setSimPanelType(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-800"
              >
                {Object.values(PanelType).map((pt) => (
                  <option key={pt} value={pt}>{pt}</option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                value={simPanelQty}
                onChange={(e) => setSimPanelQty(Math.max(1, parseInt(e.target.value, 10) || 1))}
                className="w-20 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 text-xs font-mono font-bold text-slate-800 text-center"
              />
            </div>
          </div>

          {accessoriesList.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 space-y-2">
              <ArrowRight size={20} className="mx-auto text-slate-300" />
              <p>
                {t(
                  "Add accessories in the Accessories Catalog tab to calculate panel requirements.",
                  "የፓነል ፍላጎቶችን ለማስላት በአክሰሰሪዎች ካታሎግ ውስጥ አክሰሰሪዎችን ይመዝግቡ።"
                )}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {accessoriesList
                .filter((a) => {
                  const types = (a.compatiblePanelTypes || []).map((x) => x.toLowerCase());
                  if (types.includes("all")) return true;
                  const simLower = simPanelType.toLowerCase();
                  return types.some((x) => simLower.includes(x) || x.includes(simLower));
                })
                .map((acc) => {
                  const ratio = acc.defaultQtyRatioPerPanel || 1;
                  const totalNeeded = ratio * simPanelQty;
                  const totalWeight = acc.weightKg ? (acc.weightKg * totalNeeded).toFixed(1) : "—";
                  return (
                    <div key={acc.id} className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between">
                      <div>
                        <div className="font-extrabold text-slate-900 text-xs">{acc.accessoryName}</div>
                        <span className="text-[11px] text-amber-700 font-mono block">
                          {acc.standardDimension} · {acc.accessoryCode}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-base font-black text-emerald-700 font-mono block">
                          {totalNeeded.toLocaleString()} <span className="text-xs font-normal">{acc.unit}</span>
                        </span>
                        <span className="text-[10px] text-slate-500 font-mono">≈ {totalWeight} kg</span>
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      )}

      {/* Add / Edit Accessory Modal */}
      {isAddAccessoryModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-3 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-lg w-full p-5 shadow-2xl text-xs text-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-sm font-black text-white">
                {editingAccessory
                  ? t("Edit Accessory", "አክሰሰሪ አርትዕ")
                  : t("Add Accessory", "አክሰሰሪ ጨምር")}
              </h3>
              <button
                type="button"
                onClick={() => setIsAddAccessoryModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSaveAccModal} className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-slate-400 block mb-0.5 text-[10px] font-bold">{t("Accessory Name *", "የአክሰሰሪ ስም *")}</label>
                  <input required value={accFormName} onChange={(e) => setAccFormName(e.target.value)} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-white" />
                </div>
                <div>
                  <label className="text-slate-400 block mb-0.5 text-[10px] font-bold">{t("Code *", "ኮድ *")}</label>
                  <input required value={accFormCode} onChange={(e) => setAccFormCode(e.target.value)} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-white font-mono" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-slate-400 block mb-0.5 text-[10px] font-bold">{t("Dimension *", "መጠን *")}</label>
                  <input required value={accFormDimension} onChange={(e) => setAccFormDimension(e.target.value)} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-white font-mono" />
                </div>
                <div>
                  <label className="text-slate-400 block mb-0.5 text-[10px] font-bold">{t("Manufacturer", "አምራች")}</label>
                  <input value={accFormMfr} onChange={(e) => setAccFormMfr(e.target.value)} placeholder={t("Enter manufacturer name", "የአምራች ስም ያስገቡ")} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-white" />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-slate-400 block mb-0.5 text-[10px] font-bold">{t("Category", "ምድብ")}</label>
                  <input value={accFormCategory} onChange={(e) => setAccFormCategory(e.target.value)} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5 text-white" />
                </div>
                <div>
                  <label className="text-slate-400 block mb-0.5 text-[10px] font-bold">{t("Unit", "መለኪያ")}</label>
                  <input value={accFormUnit} onChange={(e) => setAccFormUnit(e.target.value)} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5 text-white" />
                </div>
                <div>
                  <label className="text-slate-400 block mb-0.5 text-[10px] font-bold">{t("Ratio", "ሬሾ")}</label>
                  <input type="number" min={1} value={accFormRatio} onChange={(e) => setAccFormRatio(Number(e.target.value) || 1)} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5 text-white font-mono" />
                </div>
              </div>
              <div>
                <label className="text-slate-400 block mb-0.5 text-[10px] font-bold">{t("Compatible Panel Types (comma separated)", "ተኳሃኝ የፓነል አይነቶች")}</label>
                <input value={accFormPanels} onChange={(e) => setAccFormPanels(e.target.value)} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-white" />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                <button type="button" onClick={() => setIsAddAccessoryModalOpen(false)} className="px-3 py-1.5 rounded-lg border border-slate-800 text-slate-400 hover:text-white cursor-pointer">
                  {t("Cancel", "ሰርዝ")}
                </button>
                <button type="submit" className="px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold cursor-pointer">
                  {t("Save Accessory", "አክሰሰሪ አስቀምጥ")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Panel Detail Modal */}
      {activePanel && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-4 shadow-2xl border border-slate-200 relative max-h-[90vh] overflow-y-auto">
            <button
              type="button"
              onClick={() => setActivePanel(null)}
              className="absolute right-4 top-4 text-slate-400 hover:text-slate-700 p-1.5 rounded-full hover:bg-slate-100 cursor-pointer"
            >
              <X size={20} />
            </button>
            <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
              <div className="w-12 h-12 rounded-xl bg-slate-900 text-amber-400 flex items-center justify-center">
                <Box size={24} />
              </div>
              <div>
                <span className="text-xs font-mono font-bold text-amber-700 block">
                  {activePanel.id} • {activePanel.serialNumber}
                </span>
                <h3 className="text-lg font-extrabold text-slate-900">
                  {activePanel.panelName || activePanel.type}
                </h3>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 bg-slate-50 rounded-xl"><span className="block text-slate-400 font-bold text-[10px]">{t("Type", "አይነት")}</span><span className="font-bold">{activePanel.type}</span></div>
              <div className="p-3 bg-slate-50 rounded-xl"><span className="block text-slate-400 font-bold text-[10px]">{t("Size", "መጠን")}</span><span className="font-mono font-bold">{activePanel.size}</span></div>
              <div className="p-3 bg-slate-50 rounded-xl"><span className="block text-slate-400 font-bold text-[10px]">{t("Status", "ሁኔታ")}</span><span className="font-bold">{activePanel.status}</span></div>
              <div className="p-3 bg-slate-50 rounded-xl"><span className="block text-slate-400 font-bold text-[10px]">{t("Project / Site", "ፕሮጀክት")}</span><span className="font-bold">{activePanel.location || "—"}</span></div>
              <div className="p-3 bg-slate-50 rounded-xl"><span className="block text-slate-400 font-bold text-[10px]">{t("Building", "ህንፃ")}</span><span className="font-bold">{activePanel.building || "—"}</span></div>
              <div className="p-3 bg-slate-50 rounded-xl"><span className="block text-slate-400 font-bold text-[10px]">{t("Zone", "ዞን")}</span><span className="font-bold">{activePanel.zone || "—"}</span></div>
              <div className="p-3 bg-slate-50 rounded-xl"><span className="block text-slate-400 font-bold text-[10px]">{t("Manufacturer", "አምራች")}</span><span className="font-bold">{activePanel.manufacturerName || "—"}</span></div>
              <div className="p-3 bg-slate-50 rounded-xl"><span className="block text-slate-400 font-bold text-[10px]">{t("Registered by", "ያስመዘገበው")}</span><span className="font-bold">{activePanel.registeredBy || "—"}</span></div>
              <div className="p-3 bg-slate-50 rounded-xl"><span className="block text-slate-400 font-bold text-[10px]">{t("Sync", "ማመሳሰል")}</span>{renderSyncBadge(activePanel)}</div>
            </div>
            {(() => {
              const rawQr = String(activePanel.rawQrText || activePanel.qrCode || activePanel.serialNumber || "");
              const format = detectQrPayloadFormat(rawQr);
              return (
                <div className="p-3 bg-slate-900 text-slate-100 rounded-xl space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        {t("Raw QR / Barcode text", "ዋናው የQR / ባርኮድ ጽሑፍ")}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-700 text-amber-300 font-mono text-[10px] font-bold">
                        {format}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopyRawQr(rawQr, activePanel.id)}
                      className="px-2 py-1 rounded bg-slate-700 hover:bg-slate-600 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      {copiedRawQrId === activePanel.id ? <Check size={11} /> : <Copy size={11} />}
                      <span>
                        {copiedRawQrId === activePanel.id
                          ? t("Copied", "ተቀድቷል")
                          : t("Copy raw text", "ጽሑፉን ቅዳ")}
                      </span>
                    </button>
                  </div>
                  <pre className="font-mono text-[11px] bg-slate-950 border border-slate-700 rounded-lg p-2.5 whitespace-pre-wrap break-all text-emerald-300 select-all">
                    {rawQr || "—"}
                  </pre>
                </div>
              );
            })()}
            <div className="flex justify-end">
              <button type="button" onClick={() => setActivePanel(null)} className="px-5 py-2 bg-slate-900 text-white rounded-xl text-xs font-bold cursor-pointer">
                {t("Close", "ዝጋ")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* QR Code Modal */}
      {qrModalPanel && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-200 relative text-center">
            <button
              type="button"
              onClick={() => setQrModalPanel(null)}
              className="absolute right-4 top-4 text-slate-400 hover:text-slate-700 p-1.5 rounded-full hover:bg-slate-100 cursor-pointer"
            >
              <X size={20} />
            </button>
            <h3 className="text-base font-extrabold text-slate-900">
              {t("Panel Digital Identification Tag", "የፓነል ዲጂታል መለያ")}
            </h3>
            <div className="p-6 bg-slate-50 rounded-2xl border border-slate-200 flex flex-col items-center space-y-3">
              <div className="w-40 h-40 bg-white border-2 border-slate-900 p-2 rounded-xl flex items-center justify-center">
                <QRCodeSVG value={qrModalPanel.qrCode || qrModalPanel.serialNumber || qrModalPanel.id} size={130} level="M" />
              </div>
              <div className="font-mono text-xs space-y-0.5">
                <p className="text-amber-700 font-bold">{qrModalPanel.id}</p>
                <p className="text-slate-900 font-bold">{qrModalPanel.serialNumber}</p>
              </div>
            </div>
            <button type="button" onClick={() => setQrModalPanel(null)} className="w-full py-2 bg-slate-900 text-white rounded-xl text-xs font-bold cursor-pointer">
              {t("Done", "ጨርስ")}
            </button>
          </div>
        </div>
      )}
      {/* PDF / A4 Landscape Print Report Modal */}
      {printReportPanels !== null && (
        <PanelPrintReportModal
          isOpen={printReportPanels !== null}
          onClose={() => setPrintReportPanels(null)}
          panels={printReportPanels}
          pendingMap={pendingMap}
          companyName={companyName}
          projectName={activeExportProjectLabel}
          filterSummary={
            exportScope === "all"
              ? t("All registered panels", "ሁሉም የተመዘገቡ ፓነሎች")
              : exportScope === "last_batch"
                ? t(`Last scan batch (${printReportPanels.length})`, `የመጨረሻው ስካን ባች (${printReportPanels.length})`)
                : filterSummaryText
          }
          isAmharic={isAmharic}
        />
      )}

      {/* A4 QR Labels Print Modal (using qrcode) */}
      {qrLabelsPanels !== null && qrLabelsPanels.length > 0 && (
        <BatchQrLabelsModal
          isOpen={qrLabelsPanels !== null}
          onClose={() => setQrLabelsPanels(null)}
          panels={qrLabelsPanels}
          heading={t(
            `Panel QR Labels (${qrLabelsPanels.length})`,
            `የፓነል QR መለያዎች (${qrLabelsPanels.length})`
          )}
          description={t(
            "A4 printable grid encoded with each panel's serial number.",
            "ለእያንዳንዱ ፓነል በሴሪያል ቁጥሩ የተዘጋጀ የA4 QR መለያ ሰሌዳ።"
          )}
          isAmharic={isAmharic}
        />
      )}
    </div>
  );
};

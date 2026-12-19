import * as XLSX from "xlsx";
import QRCode from "qrcode";
import type { AluminumFormworkPanel } from "../types";
import type { PendingPanelScanItem } from "./panelScanRegistrationService";

export type PanelExportScope = "all" | "filtered" | "last_batch";

export const COMPANY_DISPLAY_NAME_STORAGE_KEY = "ovid_company_display_name";

export const PANEL_EXPORT_HEADERS = [
  "No.",
  "Panel ID",
  "Serial",
  "Panel name/code",
  "Type",
  "Size",
  "Category",
  "Manufacturer",
  "Project/Site",
  "Building",
  "Floor",
  "Zone",
  "Status",
  "Casting cycles",
  "Remaining life %",
  "Registered by",
  "Registered at",
  "Sync status",
  "QR value",
] as const;

export type PanelExportRow = Record<(typeof PANEL_EXPORT_HEADERS)[number], string | number>;

export interface PanelExportSummary {
  total: number;
  byType: Array<{ name: string; count: number }>;
  byStatus: Array<{ name: string; count: number }>;
  bySite: Array<{ name: string; count: number }>;
}

export interface PanelExportOptions {
  projectName?: string;
  date?: Date;
  pendingMap?: Map<string, PendingPanelScanItem>;
  companyName?: string;
  filterSummary?: string;
}

export function loadCompanyDisplayName(): string {
  try {
    if (typeof localStorage === "undefined") return "";
    return String(localStorage.getItem(COMPANY_DISPLAY_NAME_STORAGE_KEY) || "").trim();
  } catch {
    return "";
  }
}

export function saveCompanyDisplayName(name: string): void {
  try {
    if (typeof localStorage === "undefined") return;
    const clean = String(name || "").trim();
    if (clean) {
      localStorage.setItem(COMPANY_DISPLAY_NAME_STORAGE_KEY, clean);
    } else {
      localStorage.removeItem(COMPANY_DISPLAY_NAME_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function resolvePanelSyncStatusLabel(
  panel: AluminumFormworkPanel,
  pendingMap?: Map<string, PendingPanelScanItem>
): "Synced" | "Pending" | "Failed" {
  const entry = pendingMap?.get(panel.id);
  if (entry) {
    return entry.status === "failed" ? "Failed" : "Pending";
  }
  if (panel.syncStatus === "failed") return "Failed";
  if (panel.syncStatus === "pending") return "Pending";
  return "Synced";
}

export function selectPanelsForExport(
  scope: PanelExportScope,
  allPanels: AluminumFormworkPanel[],
  filteredPanels: AluminumFormworkPanel[],
  lastBatchPanels: AluminumFormworkPanel[]
): AluminumFormworkPanel[] {
  if (scope === "all") return allPanels;
  if (scope === "last_batch") return lastBatchPanels;
  return filteredPanels;
}

function getPanelRemainingLifePct(panel: AluminumFormworkPanel): string | number {
  const explicitPct = (panel as any).remainingLifePct ?? (panel as any).remainingLifePercent;
  if (typeof explicitPct === "number" && Number.isFinite(explicitPct)) {
    return Number(explicitPct.toFixed(1));
  }
  const designCycles = Number((panel as any).designLifeCycles || (panel as any).designCycles || 0);
  const usedCycles = Number(panel.castingCyclesCount ?? panel.usageCount ?? 0);
  if (designCycles > 0) {
    const pct = Math.max(0, Math.min(100, ((designCycles - usedCycles) / designCycles) * 100));
    return Number(pct.toFixed(1));
  }
  return "";
}

function getPanelNameOrCode(panel: AluminumFormworkPanel): string {
  const name = String(panel.panelName || "").trim();
  const code = String(panel.panelCode || "").trim();
  if (name && code && name !== code) return `${name} (${code})`;
  return name || code || "";
}

export function buildPanelExportRows(
  panels: AluminumFormworkPanel[],
  pendingMap?: Map<string, PendingPanelScanItem>
): PanelExportRow[] {
  return panels.map((panel, index) => ({
    "No.": index + 1,
    "Panel ID": String(panel.id || ""),
    Serial: String(panel.serialNumber || ""),
    "Panel name/code": getPanelNameOrCode(panel),
    Type: String(panel.type || ""),
    Size: String(panel.size || panel.dimensions || ""),
    Category: String(panel.category || ""),
    Manufacturer: String(panel.manufacturerName || ""),
    "Project/Site": String(panel.location || panel.allocatedSite || ""),
    Building: String(panel.building || ""),
    Floor: panel.floor !== undefined && panel.floor !== null ? panel.floor : "",
    Zone: String(panel.zone || ""),
    Status: String(panel.status || ""),
    "Casting cycles": Number(panel.castingCyclesCount ?? panel.usageCount ?? 0),
    "Remaining life %": getPanelRemainingLifePct(panel),
    "Registered by": String(panel.registeredBy || ""),
    "Registered at": String((panel as any).registeredAt || panel.createdAt || ""),
    "Sync status": resolvePanelSyncStatusLabel(panel, pendingMap),
    "QR value": String(panel.qrCode || panel.serialNumber || panel.id || ""),
  }));
}

function toSortedCounts(map: Map<string, number>): Array<{ name: string; count: number }> {
  return Array.from(map.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export function buildPanelExportSummary(panels: AluminumFormworkPanel[]): PanelExportSummary {
  const typeMap = new Map<string, number>();
  const statusMap = new Map<string, number>();
  const siteMap = new Map<string, number>();

  for (const panel of panels) {
    const t = String(panel.type || "Unspecified").trim() || "Unspecified";
    const s = String(panel.status || "Unspecified").trim() || "Unspecified";
    const loc = String(panel.location || panel.allocatedSite || "Unassigned").trim() || "Unassigned";

    typeMap.set(t, (typeMap.get(t) || 0) + 1);
    statusMap.set(s, (statusMap.get(s) || 0) + 1);
    siteMap.set(loc, (siteMap.get(loc) || 0) + 1);
  }

  return {
    total: panels.length,
    byType: toSortedCounts(typeMap),
    byStatus: toSortedCounts(statusMap),
    bySite: toSortedCounts(siteMap),
  };
}

function sanitizeFilenameSegment(input?: string): string {
  const cleaned = String(input || "All_Projects")
    .trim()
    .replace(/[^a-zA-Z0-9\u1200-\u137F_-]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return cleaned || "All_Projects";
}

export function formatIsoDate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function buildPanelRegisterFilename(
  projectName?: string,
  date: Date = new Date(),
  ext: "xlsx" | "csv" = "xlsx"
): string {
  const proj = sanitizeFilenameSegment(projectName || "All_Projects");
  return `Panel_Register_${proj}_${formatIsoDate(date)}.${ext}`;
}

export function computeAutoColumnWidths(
  headers: readonly string[],
  rows: Array<Array<string | number>>
): XLSX.ColInfo[] {
  return headers.map((header, colIdx) => {
    let maxLen = String(header).length;
    for (const row of rows) {
      const cell = row[colIdx];
      const len = String(cell ?? "").length;
      if (len > maxLen) maxLen = len;
    }
    return { wch: Math.min(Math.max(maxLen + 3, 10), 48) };
  });
}

export function buildPanelExcelWorkbook(
  panels: AluminumFormworkPanel[],
  options: PanelExportOptions = {}
): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();
  const headers = [...PANEL_EXPORT_HEADERS];
  const exportRows = buildPanelExportRows(panels, options.pendingMap);

  const aoa: Array<Array<string | number>> = [
    headers,
    ...exportRows.map((row) => headers.map((h) => row[h])),
  ];

  const panelsSheet = XLSX.utils.aoa_to_sheet(aoa);
  panelsSheet["!cols"] = computeAutoColumnWidths(headers, aoa.slice(1));
  panelsSheet["!autofilter"] = {
    ref: XLSX.utils.encode_range({
      s: { r: 0, c: 0 },
      e: { r: Math.max(0, aoa.length - 1), c: headers.length - 1 },
    }),
  };
  // Frozen header row for Excel/SheetJS viewers
  (panelsSheet as any)["!views"] = [{ state: "frozen", ySplit: 1, activeCell: "A2" }];
  (panelsSheet as any)["!freeze"] = { xSplit: 0, ySplit: 1 };

  XLSX.utils.book_append_sheet(wb, panelsSheet, "Panels");

  // Summary Sheet
  const summary = buildPanelExportSummary(panels);
  const summaryRows: Array<Array<string | number>> = [
    ["Panel Register Summary", ""],
    ["Company", options.companyName || ""],
    ["Project / Scope", options.projectName || "All Projects"],
    ["Filters Used", options.filterSummary || "None"],
    ["Export Date", formatIsoDate(options.date || new Date())],
    ["Total Panels", summary.total],
    ["", ""],
    ["Counts by Type", "Count"],
    ...(summary.byType.length > 0
      ? summary.byType.map((item) => [item.name, item.count])
      : [["(None)", 0]]),
    ["", ""],
    ["Counts by Status", "Count"],
    ...(summary.byStatus.length > 0
      ? summary.byStatus.map((item) => [item.name, item.count])
      : [["(None)", 0]]),
    ["", ""],
    ["Counts by Site", "Count"],
    ...(summary.bySite.length > 0
      ? summary.bySite.map((item) => [item.name, item.count])
      : [["(None)", 0]]),
  ];

  const summarySheet = XLSX.utils.aoa_to_sheet(summaryRows);
  summarySheet["!cols"] = computeAutoColumnWidths(["Category", "Count"], summaryRows);
  (summarySheet as any)["!views"] = [{ state: "frozen", ySplit: 1, activeCell: "A2" }];

  XLSX.utils.book_append_sheet(wb, summarySheet, "Summary");
  return wb;
}

export function downloadPanelExcel(
  panels: AluminumFormworkPanel[],
  options: PanelExportOptions = {}
): string {
  const wb = buildPanelExcelWorkbook(panels, options);
  const filename = buildPanelRegisterFilename(options.projectName, options.date, "xlsx");
  XLSX.writeFile(wb, filename);
  return filename;
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildPanelCsv(
  panels: AluminumFormworkPanel[],
  options: PanelExportOptions = {}
): string {
  const headers = [...PANEL_EXPORT_HEADERS];
  const rows = buildPanelExportRows(panels, options.pendingMap);
  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((row) => headers.map((h) => escapeCsvCell(row[h])).join(",")),
  ];
  return `\uFEFF${lines.join("\r\n")}`;
}

export function triggerCsvDownload(csvContent: string, filename: string): void {
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function generateQrDataUrl(value: string, width = 140): Promise<string> {
  const safeVal = String(value || "").trim() || "EMPTY";
  return QRCode.toDataURL(safeVal, {
    width,
    margin: 1,
    errorCorrectionLevel: "M",
  });
}

export async function generateQrDataUrlMap(
  values: string[],
  width = 140
): Promise<Record<string, string>> {
  const unique = Array.from(new Set(values.map((v) => String(v || "").trim()).filter(Boolean)));
  const entries = await Promise.all(
    unique.map(async (val) => {
      try {
        const url = await generateQrDataUrl(val, width);
        return [val, url] as const;
      } catch {
        return [val, ""] as const;
      }
    })
  );
  return Object.fromEntries(entries);
}

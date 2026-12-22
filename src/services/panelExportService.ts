import * as XLSX from "xlsx";
import QRCode from "qrcode";
import type { AluminumFormworkPanel } from "../types";
import type { PendingPanelScanItem } from "./panelScanRegistrationService";
import { downloadBlobSmart, type SmartDownloadResult } from "../utils/mobileDownload";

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
  const explicitPct =
    panel.remainingUsefulLifePercent ??
    (panel as any).remainingLifePct ??
    (panel as any).remainingLifePercent;
  if (typeof explicitPct === "number" && Number.isFinite(explicitPct)) {
    return Number(explicitPct.toFixed(1));
  }
  const designCycles = Number(
    (panel as any).designLifeCycles || (panel as any).designCycles || (panel as any).maxCastingCycles || 0
  );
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
  ext: "xlsx" | "csv" | "html" | "pdf" = "xlsx"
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

export function buildPanelExcelBlob(
  panels: AluminumFormworkPanel[],
  options: PanelExportOptions = {}
): { blob: Blob; filename: string } {
  const wb = buildPanelExcelWorkbook(panels, options);
  const filename = buildPanelRegisterFilename(options.projectName, options.date, "xlsx");
  const buffer = XLSX.write(wb, { bookType: "xlsx", type: "array" }) as ArrayBuffer;
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  return { blob, filename };
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  void downloadBlobSmart(blob, filename);
}

export async function downloadPanelExcelSmart(
  panels: AluminumFormworkPanel[],
  options: PanelExportOptions = {}
): Promise<SmartDownloadResult> {
  const { blob, filename } = buildPanelExcelBlob(panels, options);
  return downloadBlobSmart(blob, filename);
}

export function downloadPanelExcel(
  panels: AluminumFormworkPanel[],
  options: PanelExportOptions = {}
): string {
  const { blob, filename } = buildPanelExcelBlob(panels, options);
  void downloadBlobSmart(blob, filename);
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

export async function triggerCsvDownloadSmart(
  csvContent: string,
  filename: string
): Promise<SmartDownloadResult> {
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  return downloadBlobSmart(blob, filename);
}

export function triggerCsvDownload(csvContent: string, filename: string): void {
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  void downloadBlobSmart(blob, filename);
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

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface PrintableHtmlOptions extends PanelExportOptions {
  title?: string;
  includeQrLabels?: boolean;
  qrMap?: Record<string, string>;
}

export function buildPanelPrintableHtml(
  panels: AluminumFormworkPanel[],
  options: PrintableHtmlOptions = {}
): string {
  const rows = buildPanelExportRows(panels, options.pendingMap);
  const summary = buildPanelExportSummary(panels);
  const todayStr = formatIsoDate(options.date || new Date());
  const title = options.title || "Formwork Panel Register Report";
  const company = String(options.companyName || "").trim();
  const filters = options.filterSummary || "All records";

  const renderCounts = (items: Array<{ name: string; count: number }>) =>
    items.length > 0
      ? items
          .map(
            (i) =>
              `<span class="chip">${escapeHtml(i.name)}: <strong>${escapeHtml(i.count)}</strong></span>`
          )
          .join(" ")
      : `<span class="muted">—</span>`;

  const headerCells = PANEL_EXPORT_HEADERS.map((h) => `<th>${escapeHtml(h)}</th>`).join("");
  const bodyRows =
    rows.length === 0
      ? `<tr><td colspan="${PANEL_EXPORT_HEADERS.length}" class="empty">No panels in this report selection.</td></tr>`
      : rows
          .map(
            (row, idx) =>
              `<tr class="${idx % 2 === 1 ? "alt" : ""}">${PANEL_EXPORT_HEADERS.map(
                (h) => `<td>${escapeHtml(row[h])}</td>`
              ).join("")}</tr>`
          )
          .join("");

  const qrSection =
    options.includeQrLabels && panels.length > 0
      ? `
      <section class="qr-section">
        <div class="qr-header">
          <div>
            ${company ? `<div class="company">${escapeHtml(company)}</div>` : ""}
            <h2>Panel QR Labels Sheet (${panels.length})</h2>
          </div>
          <div class="meta">${escapeHtml(todayStr)}</div>
        </div>
        <div class="qr-grid">
          ${panels
            .map((p) => {
              const serial = String(p.serialNumber || p.id || "").trim();
              const img = options.qrMap?.[serial] || "";
              const loc = [p.location, p.building, p.zone].filter(Boolean).join(" / ");
              return `
              <div class="qr-card">
                <div class="qr-box">${img ? `<img src="${escapeHtml(img)}" alt="QR ${escapeHtml(serial)}" />` : "QR"}</div>
                <div class="qr-info">
                  <div class="qr-serial">${escapeHtml(serial)}</div>
                  <div class="qr-name">${escapeHtml(p.panelName || p.type || "")}</div>
                  <div class="qr-sub">${escapeHtml(p.type || "")} · ${escapeHtml(p.size || "")}</div>
                  <div class="qr-loc">${escapeHtml(loc)}</div>
                </div>
              </div>`;
            })
            .join("")}
        </div>
      </section>`
      : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(title)} — ${escapeHtml(todayStr)}</title>
<style>
  @page { size: A4 landscape; margin: 10mm; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 16px;
    background: #ffffff;
    color: #0f172a;
    font-family: "Noto Sans Ethiopic", "Abyssinica SIL", "Nyala", "Inter", system-ui, -apple-system, sans-serif;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 14px;
    padding: 10px 14px;
    background: #f1f5f9;
    border: 1px solid #cbd5e1;
    border-radius: 10px;
    font-size: 12px;
  }
  .print-btn {
    border: 0;
    background: #0f172a;
    color: #ffffff;
    padding: 8px 14px;
    border-radius: 8px;
    font-weight: 700;
    cursor: pointer;
  }
  .doc-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 16px;
    border-bottom: 2px solid #0f172a;
    padding-bottom: 10px;
    margin-bottom: 12px;
  }
  .company {
    font-size: 11px;
    font-weight: 800;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: #475569;
  }
  h1 { margin: 2px 0 4px; font-size: 20px; font-weight: 900; }
  h2 { margin: 2px 0 0; font-size: 16px; font-weight: 900; }
  .meta { font-size: 11px; color: #334155; text-align: right; line-height: 1.5; }
  .filters { font-size: 11px; color: #475569; }
  .summary-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 10px;
    margin-bottom: 12px;
    font-size: 10px;
  }
  .summary-box {
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    padding: 8px 10px;
    background: #f8fafc;
  }
  .summary-title {
    font-weight: 800;
    text-transform: uppercase;
    color: #475569;
    margin-bottom: 4px;
  }
  .chip { display: inline-block; margin-right: 10px; }
  .muted { color: #94a3b8; }
  .table-wrap { overflow-x: auto; }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 9px;
    line-height: 1.3;
  }
  thead { display: table-header-group; }
  tr { break-inside: avoid; page-break-inside: avoid; }
  th {
    background: #0f172a;
    color: #ffffff;
    border: 1px solid #334155;
    padding: 5px 6px;
    text-align: left;
    font-weight: 700;
    white-space: nowrap;
  }
  td {
    border: 1px solid #cbd5e1;
    padding: 4px 6px;
    vertical-align: top;
    word-break: break-word;
  }
  tr.alt td { background: #f8fafc; }
  td.empty { text-align: center; padding: 24px; color: #64748b; }
  .footer {
    margin-top: 10px;
    padding-top: 8px;
    border-top: 1px solid #cbd5e1;
    display: flex;
    justify-content: space-between;
    font-size: 10px;
    color: #64748b;
  }
  .qr-section { break-before: page; page-break-before: always; padding-top: 18px; }
  .qr-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    border-bottom: 2px solid #0f172a;
    padding-bottom: 6px;
    margin-bottom: 12px;
  }
  .qr-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 8px;
  }
  .qr-card {
    border: 1px solid #94a3b8;
    border-radius: 6px;
    padding: 6px;
    display: flex;
    gap: 8px;
    align-items: center;
    break-inside: avoid;
  }
  .qr-box {
    width: 56px;
    height: 56px;
    flex-shrink: 0;
    border: 1px solid #e2e8f0;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 8px;
    color: #94a3b8;
  }
  .qr-box img { width: 52px; height: 52px; object-fit: contain; }
  .qr-info { min-width: 0; font-size: 9px; line-height: 1.3; }
  .qr-serial { font-family: monospace; font-weight: 800; font-size: 10px; }
  .qr-name { font-weight: 700; }
  .qr-sub { color: #334155; }
  .qr-loc { color: #64748b; font-size: 8px; }
  @media print {
    body { padding: 0; }
    .toolbar { display: none !important; }
    .table-wrap { overflow: visible; }
  }
</style>
</head>
<body>
  <div class="toolbar">
    <span>Open your browser menu → <strong>Print / Save as PDF</strong> (A4 Landscape) · የአሳሽ ምናሌ → <strong>Print / Save as PDF</strong></span>
    <button type="button" class="print-btn" onclick="window.print()">Print / Save PDF</button>
  </div>
  <header class="doc-header">
    <div>
      ${company ? `<div class="company">${escapeHtml(company)}</div>` : ""}
      <h1>${escapeHtml(title)}</h1>
      <div class="filters"><strong>Filters:</strong> ${escapeHtml(filters)}</div>
    </div>
    <div class="meta">
      <div><strong>Date:</strong> ${escapeHtml(todayStr)}</div>
      <div><strong>Total Panels:</strong> ${escapeHtml(summary.total)}</div>
    </div>
  </header>
  <section class="summary-grid">
    <div class="summary-box">
      <div class="summary-title">By Type</div>
      ${renderCounts(summary.byType)}
    </div>
    <div class="summary-box">
      <div class="summary-title">By Status</div>
      ${renderCounts(summary.byStatus)}
    </div>
    <div class="summary-box">
      <div class="summary-title">By Site</div>
      ${renderCounts(summary.bySite)}
    </div>
  </section>
  <div class="table-wrap">
    <table>
      <thead><tr>${headerCells}</tr></thead>
      <tbody>${bodyRows}</tbody>
    </table>
  </div>
  <footer class="footer">
    <span>${company ? `${escapeHtml(company)} — ` : ""}${escapeHtml(title)}</span>
    <span>Printed: ${escapeHtml(todayStr)} · Records: ${rows.length}</span>
  </footer>
  ${qrSection}
</body>
</html>`;
}

export function triggerHtmlReportDownload(htmlContent: string, filename: string): void {
  const blob = new Blob([htmlContent], { type: "text/html;charset=utf-8;" });
  void downloadBlobSmart(blob, filename);
}

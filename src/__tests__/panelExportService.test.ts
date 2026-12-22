import { describe, it, expect } from "vitest";
import * as XLSX from "xlsx";
import {
  buildPanelCsv,
  buildPanelExcelWorkbook,
  buildPanelExportRows,
  buildPanelExportSummary,
  buildPanelPrintableHtml,
  buildPanelRegisterFilename,
  PANEL_EXPORT_HEADERS,
  selectPanelsForExport,
} from "../services/panelExportService";
import { getPdfColumnWidths, PDF_COLUMN_WEIGHTS } from "../services/panelPdfExport";
import { AluminumFormworkPanel, PanelStatus, PanelType } from "../types";

function makePanel(overrides: Partial<AluminumFormworkPanel>): AluminumFormworkPanel {
  return {
    id: "PNL-001",
    serialNumber: "SN-001",
    panelName: "Wall Panel 600x2700",
    panelCode: "WP-600-2700",
    category: "Wall",
    bundleNumber: "B-01",
    size: "600x2700 mm",
    type: PanelType.WALL,
    quantity: 1,
    location: "Site Alpha",
    building: "Block A",
    floor: 2,
    zone: "Zone 1",
    status: PanelStatus.ACTIVE,
    usageCount: 12,
    castingCyclesCount: 12,
    createdAt: "2026-12-10T08:00:00.000Z",
    manufacturerName: "Acme Formwork",
    qrCode: "SN-001",
    registeredBy: "Scanner One",
    syncStatus: "synced",
    ...overrides,
  };
}

describe("panelExportService", () => {
  it("exports exact 19 columns in the required order", () => {
    expect(PANEL_EXPORT_HEADERS).toEqual([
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
    ]);
  });

  it("handles an EMPTY list cleanly for Excel, Summary, and CSV", () => {
    const wb = buildPanelExcelWorkbook([], { projectName: "Empty Site", companyName: "Test Co" });
    expect(wb.SheetNames).toEqual(["Panels", "Summary"]);

    const panelsAoA = XLSX.utils.sheet_to_json<any[]>(wb.Sheets["Panels"], { header: 1 });
    expect(panelsAoA).toHaveLength(1);
    expect(panelsAoA[0]).toEqual([...PANEL_EXPORT_HEADERS]);
    expect((wb.Sheets["Panels"] as any)["!views"]?.[0]?.ySplit).toBe(1);
    expect(wb.Sheets["Panels"]["!cols"]).toHaveLength(19);

    const summary = buildPanelExportSummary([]);
    expect(summary.total).toBe(0);
    expect(summary.byType).toEqual([]);
    expect(summary.byStatus).toEqual([]);
    expect(summary.bySite).toEqual([]);

    const csv = buildPanelCsv([]);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    const lines = csv.replace(/^\uFEFF/, "").split(/\r?\n/);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toBe(PANEL_EXPORT_HEADERS.join(","));
  });

  it("handles a ONE-ROW list with exact field values and counts", () => {
    const panel = makePanel({
      id: "PNL-100",
      serialNumber: "SN-100",
      panelName: "Slab Panel 1200x600",
      panelCode: "SP-1200",
      type: PanelType.SLAB,
      location: "Bole Project",
      building: "Tower 1",
      floor: 5,
      zone: "Zone B",
      status: PanelStatus.IN_USE,
      castingCyclesCount: 25,
      syncStatus: "pending",
      qrCode: "SN-100",
    });

    const rows = buildPanelExportRows([panel]);
    expect(rows).toHaveLength(1);
    expect(rows[0]["No."]).toBe(1);
    expect(rows[0]["Panel ID"]).toBe("PNL-100");
    expect(rows[0]["Serial"]).toBe("SN-100");
    expect(rows[0]["Panel name/code"]).toBe("Slab Panel 1200x600 (SP-1200)");
    expect(rows[0]["Project/Site"]).toBe("Bole Project");
    expect(rows[0]["Floor"]).toBe(5);
    expect(rows[0]["Casting cycles"]).toBe(25);
    expect(rows[0]["Sync status"]).toBe("Pending");
    expect(rows[0]["QR value"]).toBe("SN-100");

    const wb = buildPanelExcelWorkbook([panel], {
      projectName: "Bole Project",
      date: new Date(2026, 11, 18),
    });
    const summaryAoA = XLSX.utils.sheet_to_json<any[]>(wb.Sheets["Summary"], { header: 1 });
    expect(summaryAoA).toContainEqual(["Total Panels", 1]);
    expect(summaryAoA).toContainEqual([PanelType.SLAB, 1]);
    expect(summaryAoA).toContainEqual([PanelStatus.IN_USE, 1]);
    expect(summaryAoA).toContainEqual(["Bole Project", 1]);

    const fname = buildPanelRegisterFilename("Bole Project", new Date(2026, 11, 18));
    expect(fname).toBe("Panel_Register_Bole_Project_2026-12-18.xlsx");
  });

  it("handles FILTERED and LAST BATCH scopes with accurate Summary counts", () => {
    const p1 = makePanel({ id: "P1", serialNumber: "S1", type: PanelType.WALL, status: PanelStatus.ACTIVE, location: "Site A" });
    const p2 = makePanel({ id: "P2", serialNumber: "S2", type: PanelType.WALL, status: PanelStatus.DAMAGED, location: "Site A" });
    const p3 = makePanel({ id: "P3", serialNumber: "S3", type: PanelType.COLUMN, status: PanelStatus.ACTIVE, location: "Site B" });

    const all = [p1, p2, p3];
    const filtered = [p1, p2];
    const lastBatch = [p3];

    expect(selectPanelsForExport("all", all, filtered, lastBatch)).toHaveLength(3);
    expect(selectPanelsForExport("filtered", all, filtered, lastBatch)).toHaveLength(2);
    expect(selectPanelsForExport("last_batch", all, filtered, lastBatch)).toEqual([p3]);

    const summary = buildPanelExportSummary(filtered);
    expect(summary.total).toBe(2);
    expect(summary.byType).toEqual([{ name: PanelType.WALL, count: 2 }]);
    expect(summary.byStatus).toEqual([
      { name: PanelStatus.ACTIVE, count: 1 },
      { name: PanelStatus.DAMAGED, count: 1 },
    ]);
    expect(summary.bySite).toEqual([{ name: "Site A", count: 2 }]);
  });

  it("escapes commas and preserves Amharic characters in CSV", () => {
    const panel = makePanel({
      panelName: "ግድግዳ ፓነል, A",
      location: "አዲስ አበባ ሳይት",
    });
    const csv = buildPanelCsv([panel]);
    expect(csv).toContain("አዲስ አበባ ሳይት");
    expect(csv).toContain('"ግድግዳ ፓነል, A (WP-600-2700)"');
  });

  it("exports remainingUsefulLifePercent and Kumkang panel rows accurately", () => {
    const kumkang = makePanel({
      id: "PNL-KUM-1",
      serialNumber: "V1250500021847",
      panelName: "AL-WALL RK (Rocker Panel) 600x2450 mm",
      panelCode: "RK-600-2450",
      size: "600x2450 mm",
      manufacturerName: "Kumkang Kind",
      remainingUsefulLifePercent: 84.6,
      location: "ጥይት ቤት",
      building: "Block A",
      zone: "Floor 1 · Zone A",
    });

    const rows = buildPanelExportRows([kumkang]);
    expect(rows[0]["Remaining life %"]).toBe(84.6);
    expect(rows[0]["Manufacturer"]).toBe("Kumkang Kind");
    expect(rows[0]["Serial"]).toBe("V1250500021847");

    const wb = buildPanelExcelWorkbook([kumkang], { projectName: "ጥይት ቤት" });
    const panelsAoA = XLSX.utils.sheet_to_json<any[]>(wb.Sheets["Panels"], { header: 1 });
    expect(panelsAoA[1]).toContain("V1250500021847");
    expect(panelsAoA[1]).toContain("Kumkang Kind");
    expect(panelsAoA[1]).toContain(84.6);

    const fname = buildPanelRegisterFilename("ጥይት ቤት", new Date(2026, 11, 19), "html");
    expect(fname).toBe("Panel_Register_ጥይት_ቤት_2026-12-19.html");
  });

  it("builds a standalone A4 printable HTML report with Amharic text and escaped HTML", () => {
    const panel = makePanel({
      serialNumber: "V1250500021847",
      panelName: "<script>alert(1)</script> ግድግዳ ፓነል",
      remainingUsefulLifePercent: 92.3,
      location: "ጥይት ቤት",
    });
    const html = buildPanelPrintableHtml([panel], {
      companyName: "Test Co",
      title: "የፓነል መዝገብ ሪፖርት",
      date: new Date(2026, 11, 19),
    });
    expect(html).toContain("<!DOCTYPE html>");
    expect(html).toContain("size: A4 landscape");
    expect(html).toContain("Noto Sans Ethiopic");
    expect(html).toContain("V1250500021847");
    expect(html).toContain("92.3");
    expect(html).toContain("ጥይት ቤት");
    expect(html).toContain("የፓነል መዝገብ ሪፖርት");
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
  });

  it("produces exact 100% column layout weights and .pdf filename for direct download", () => {
    const sum = PANEL_EXPORT_HEADERS.reduce((acc, h) => acc + PDF_COLUMN_WEIGHTS[h], 0);
    expect(sum).toBeCloseTo(100, 5);

    const widths = getPdfColumnWidths(2134);
    expect(widths).toHaveLength(19);
    expect(widths.reduce((acc, w) => acc + w, 0)).toBe(2134);
    expect(widths.every((w) => w > 0)).toBe(true);

    const pdfName = buildPanelRegisterFilename("ጥይት ቤት", new Date(2026, 11, 19), "pdf");
    expect(pdfName).toBe("Panel_Register_ጥይት_ቤት_2026-12-19.pdf");
  });
});

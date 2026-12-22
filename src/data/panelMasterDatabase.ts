import * as XLSX from "xlsx";
import { downloadBlobSmart } from "../utils/mobileDownload";

export interface MasterPanelRecord {
  panelId: string;
  panelCode: string;
  panelName: string;
  category: string;
  panelType: string;
  description: string;
  widthMm: number;
  heightMm: number;
  thicknessMm: number;
  areaM2: number;
  weightKg: number;
  material: string;
  surfaceFinish: string;
  compatibleAccessories: string;
  bundleQuantity: number;
  bundleWeightKg: number;
  barcode: string;
  qrCode: string;
  serialNumber: string;
  status: string;
  manufacturer: string;
  notes: string;
}

export const MASTER_CATEGORIES = [
  "Internal Wall Panels",
  "External Wall Panels",
  "Extend Wall Panels",
  "Beam Side Panels",
  "Beam Bottom Panels",
  "Beam Panels",
  "Beam Extension Panels",
  "Slab Panels",
  "Soffit Panels",
  "Deck Panels",
  "Column Panels",
  "Internal Corner Panels",
  "External Corner Panels",
  "Kicker Panels",
  "Closure Panels",
  "Filler Panels",
  "Rocker Panels",
  "Drop Head Panels",
  "Prop Head Panels",
  "Deck Beam Panels",
  "Stair Panels",
  "Stair Formwork Panels",
  "Lift Shaft Panels",
  "Bulkhead Panels",
  "Edge Panels",
] as const;

export const MASTER_WIDTHS = [
  50, 75, 100, 125, 150, 175, 200, 225, 250, 275, 300, 325, 350, 375, 400, 425,
  450, 475, 500, 525, 550, 575, 600,
] as const;

export const MASTER_HEIGHTS = [
  150, 200, 250, 300, 350, 400, 450, 500, 550, 600, 650, 700, 750, 800, 850, 900,
  950, 1000, 1050, 1100, 1150, 1200, 1500, 1800, 2100, 2400,
] as const;

function sqlEscape(value: unknown): string {
  return String(value ?? "").replace(/'/g, "''");
}

function csvEscape(value: unknown): string {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

// Utility function to export real panel records to SQL
export function generateSqlExport(data: MasterPanelRecord[]): string {
  const safeData = Array.isArray(data) ? data : [];
  const createTableSql = `-- Aluminum Formwork Panel Master Database SQL Dump
-- Total Records: ${safeData.length}
-- Created At: ${new Date().toISOString()}

DROP TABLE IF EXISTS aluminum_formwork_panels;

CREATE TABLE aluminum_formwork_panels (
  panel_id VARCHAR(64) PRIMARY KEY,
  panel_code VARCHAR(64) NOT NULL,
  panel_name VARCHAR(200) NOT NULL,
  category VARCHAR(100) NOT NULL,
  width_mm INT NOT NULL,
  height_mm INT NOT NULL,
  thickness_mm INT NOT NULL,
  area_m2 NUMERIC(8, 4) NOT NULL,
  weight_kg NUMERIC(8, 2) NOT NULL,
  material VARCHAR(100) NOT NULL,
  surface_finish VARCHAR(100) NOT NULL,
  compatible_accessories TEXT NOT NULL,
  bundle_quantity INT NOT NULL,
  bundle_weight_kg NUMERIC(8, 2) NOT NULL,
  barcode VARCHAR(64),
  qr_code VARCHAR(255),
  serial_number VARCHAR(64) NOT NULL,
  status VARCHAR(50) NOT NULL,
  manufacturer VARCHAR(120),
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_panel_category ON aluminum_formwork_panels(category);
CREATE INDEX idx_panel_code ON aluminum_formwork_panels(panel_code);
CREATE INDEX idx_panel_status ON aluminum_formwork_panels(status);

`;

  const batchSize = 100;
  const insertStatements: string[] = [];

  for (let i = 0; i < safeData.length; i += batchSize) {
    const chunk = safeData.slice(i, i + batchSize);
    const valueRows = chunk
      .map(
        (r) =>
          `('${sqlEscape(r.panelId)}', '${sqlEscape(r.panelCode)}', '${sqlEscape(r.panelName)}', '${sqlEscape(r.category)}', ${Number(r.widthMm) || 0}, ${Number(r.heightMm) || 0}, ${Number(r.thicknessMm) || 0}, ${Number(r.areaM2) || 0}, ${Number(r.weightKg) || 0}, '${sqlEscape(r.material)}', '${sqlEscape(r.surfaceFinish)}', '${sqlEscape(r.compatibleAccessories)}', ${Number(r.bundleQuantity) || 0}, ${Number(r.bundleWeightKg) || 0}, '${sqlEscape(r.barcode)}', '${sqlEscape(r.qrCode)}', '${sqlEscape(r.serialNumber)}', '${sqlEscape(r.status)}', '${sqlEscape(r.manufacturer)}', '${sqlEscape(r.notes)}')`
      )
      .join(",\n  ");

    insertStatements.push(
      `INSERT INTO aluminum_formwork_panels (\n  panel_id, panel_code, panel_name, category, width_mm, height_mm, thickness_mm, area_m2, weight_kg, material, surface_finish, compatible_accessories, bundle_quantity, bundle_weight_kg, barcode, qr_code, serial_number, status, manufacturer, notes\n) VALUES\n  ${valueRows};`
    );
  }

  return createTableSql + insertStatements.join("\n\n");
}

// Export real panel records to JSON string
export function generateJsonExport(data: MasterPanelRecord[]): string {
  return JSON.stringify(Array.isArray(data) ? data : [], null, 2);
}

// Export real panel records to CSV string
export function generateCsvExport(data: MasterPanelRecord[]): string {
  const safeData = Array.isArray(data) ? data : [];
  const headers = [
    "Panel ID",
    "Panel Code",
    "Panel Name",
    "Category",
    "Width (mm)",
    "Height (mm)",
    "Thickness (mm)",
    "Area (m2)",
    "Weight (kg)",
    "Material",
    "Surface Finish",
    "Compatible Accessories",
    "Bundle Quantity",
    "Bundle Weight (kg)",
    "Barcode",
    "QR Code",
    "Serial Number",
    "Status",
    "Manufacturer",
    "Notes",
  ];

  const rows = safeData.map((r) => [
    csvEscape(r.panelId),
    csvEscape(r.panelCode),
    csvEscape(r.panelName),
    csvEscape(r.category),
    Number(r.widthMm) || 0,
    Number(r.heightMm) || 0,
    Number(r.thicknessMm) || 0,
    Number(r.areaM2) || 0,
    Number(r.weightKg) || 0,
    csvEscape(r.material),
    csvEscape(r.surfaceFinish),
    csvEscape(r.compatibleAccessories),
    Number(r.bundleQuantity) || 0,
    Number(r.bundleWeightKg) || 0,
    csvEscape(r.barcode),
    csvEscape(r.qrCode),
    csvEscape(r.serialNumber),
    csvEscape(r.status),
    csvEscape(r.manufacturer),
    csvEscape(r.notes),
  ]);

  return [headers.join(","), ...rows.map((row) => row.join(","))].join("\n");
}

// Export real panel records to Excel Binary/Blob using SheetJS
export function downloadExcelFile(
  data: MasterPanelRecord[],
  fileName: string = "Aluminum_Formwork_Panel_Master_Database.xlsx"
) {
  const safeData = Array.isArray(data) ? data : [];
  const exportData = safeData.map((r) => ({
    "Panel ID": r.panelId ?? "",
    "Panel Code": r.panelCode ?? "",
    "Panel Name": r.panelName ?? "",
    Category: r.category ?? "",
    "Width (mm)": Number(r.widthMm) || 0,
    "Height (mm)": Number(r.heightMm) || 0,
    "Thickness (mm)": Number(r.thicknessMm) || 0,
    "Area (m²)": Number(r.areaM2) || 0,
    "Weight (kg)": Number(r.weightKg) || 0,
    Material: r.material ?? "",
    "Surface Finish": r.surfaceFinish ?? "",
    "Compatible Accessories": r.compatibleAccessories ?? "",
    "Bundle Quantity": Number(r.bundleQuantity) || 0,
    "Bundle Weight (kg)": Number(r.bundleWeightKg) || 0,
    Barcode: r.barcode ?? "",
    "QR Code": r.qrCode ?? "",
    "Serial Number": r.serialNumber ?? "",
    Status: r.status ?? "",
    Manufacturer: r.manufacturer ?? "",
    Notes: r.notes ?? "",
  }));

  const worksheet = XLSX.utils.json_to_sheet(exportData);

  const colWidths = [
    { wch: 18 },
    { wch: 18 },
    { wch: 32 },
    { wch: 22 },
    { wch: 12 },
    { wch: 12 },
    { wch: 14 },
    { wch: 12 },
    { wch: 12 },
    { wch: 24 },
    { wch: 28 },
    { wch: 40 },
    { wch: 16 },
    { wch: 18 },
    { wch: 18 },
    { wch: 40 },
    { wch: 22 },
    { wch: 18 },
    { wch: 26 },
    { wch: 45 },
  ];
  worksheet["!cols"] = colWidths;

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Panel Master DB");
  const buffer = XLSX.write(workbook, { bookType: "xlsx", type: "array" }) as ArrayBuffer;
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  void downloadBlobSmart(blob, fileName);
}

// Download text string helper for SQL, CSV, JSON
export function triggerTextDownload(content: string, fileName: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  void downloadBlobSmart(blob, fileName);
}

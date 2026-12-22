import * as XLSX from "xlsx";
import { UserRole } from "../types";
import { computeAutoColumnWidths, formatIsoDate } from "./panelExportService";
import { downloadBlobSmart } from "../utils/mobileDownload";

export const PENDING_MATERIAL_SCANS_STORAGE_KEY = "ovid_pending_material_scans_v1";

export interface ScannedMaterialInput {
  code: string;
  name: string;
  category: string;
  unit: string;
  quantityReceived: number;
  unitPrice?: number | string;
  supplier?: string;
  minStockLevel?: number | string;
  storageLocation?: string;
  remarks?: string;
}

export interface MaterialMasterRecord {
  id: string;
  itemCode: string;
  code: string;
  barcode: string;
  qrCode: string;
  name: string;
  category: string;
  unit: string;
  quantity: number;
  stockQty: number;
  unitPrice?: number;
  supplier?: string;
  minStockLevel: number;
  reorderLevel: number;
  storageLocation: string;
  warehouseName: string;
  remarks?: string;
  registeredBy: string;
  registeredByUid: string;
  registeredAt: string;
  updatedAt: string;
  syncStatus?: "synced" | "pending" | "failed";
  syncError?: string;
}

export interface MaterialStockTransaction {
  id: string;
  type: "GRV_RECEIPT" | "STOCK_ADD";
  materialId: string;
  itemCode: string;
  materialName: string;
  quantity: number;
  unit: string;
  previousQty: number;
  newQty: number;
  unitPrice?: number;
  supplier?: string;
  storageLocation?: string;
  remarks?: string;
  performedBy: string;
  performedByUid: string;
  performedByRole: string;
  createdAt: string;
}

export interface PendingMaterialQueueItem {
  kind: "new_material" | "stock_add";
  id: string;
  material: MaterialMasterRecord;
  transaction: MaterialStockTransaction;
  queuedAt: string;
  status: "pending" | "failed";
  error?: string;
}

export interface MaterialValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

/**
 * Exact 5 roles permitted to scan & register materials:
 * Warehouse Manager, Store Manager, Head Office, Super Admin, Director
 */
export function canScanRegisterMaterials(role: UserRole | string | undefined | null): boolean {
  const clean = String(role || "").trim().toLowerCase();
  if (!clean) return false;
  return (
    clean === UserRole.WAREHOUSE_MANAGER.toLowerCase() ||
    clean === "warehouse_manager" ||
    clean === UserRole.STORE_MANAGER.toLowerCase() ||
    clean === "store_manager" ||
    clean === UserRole.HEAD_OFFICE.toLowerCase() ||
    clean === "head_office" ||
    clean === "admin" ||
    clean === UserRole.SUPER_ADMIN.toLowerCase() ||
    clean === "super_admin" ||
    clean === UserRole.DIRECTOR.toLowerCase() ||
    clean === "directory"
  );
}

/**
 * Parses a raw EAN / Code128 / QR / JSON string into pre-filled material form fields.
 */
export function parseScannedMaterialCode(rawInput: string | Record<string, any>): Partial<ScannedMaterialInput> & { code: string } {
  if (rawInput && typeof rawInput === "object") {
    const obj = rawInput as Record<string, any>;
    const rawStr = String(obj.raw || "").trim();
    if (rawStr.startsWith("{")) {
      try {
        const parsed = JSON.parse(rawStr);
        if (parsed && typeof parsed === "object") {
          return extractFromJsonObject(parsed, rawStr);
        }
      } catch {
        // fall through to object fields
      }
    }
    const code = String(obj.barcode || obj.qrCode || obj.code || obj.itemCode || obj.serialNumber || obj.id || rawStr).trim();
    return {
      code,
      name: typeof obj.name === "string" ? obj.name : typeof obj.itemName === "string" ? obj.itemName : undefined,
      category: typeof obj.category === "string" ? obj.category : undefined,
      unit: typeof obj.unit === "string" ? obj.unit : undefined,
      quantityReceived: Number.isFinite(Number(obj.quantity)) && Number(obj.quantity) > 0 ? Number(obj.quantity) : undefined,
      unitPrice: Number.isFinite(Number(obj.unitPrice)) && Number(obj.unitPrice) >= 0 ? Number(obj.unitPrice) : undefined,
      supplier: typeof obj.supplier === "string" ? obj.supplier : undefined,
      storageLocation: typeof obj.location === "string" ? obj.location : typeof obj.warehouse === "string" ? obj.warehouse : undefined,
      remarks: typeof obj.remarks === "string" ? obj.remarks : undefined,
    };
  }

  const trimmed = String(rawInput || "").trim();
  if (!trimmed) return { code: "" };

  if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === "object") {
        return extractFromJsonObject(parsed, trimmed);
      }
    } catch {
      // treat as plain code
    }
  }

  return { code: trimmed };
}

function extractFromJsonObject(
  obj: Record<string, any>,
  fallbackCode: string
): Partial<ScannedMaterialInput> & { code: string } {
  const code = String(
    obj.code || obj.itemCode || obj.barcode || obj.sku || obj.qrCode || obj.serialNumber || obj.id || fallbackCode
  ).trim();
  const parsedQty = Number(obj.quantity ?? obj.qty ?? obj.quantityReceived);
  const parsedPrice = Number(obj.unitPrice ?? obj.price);
  const parsedMin = Number(obj.minStockLevel ?? obj.minStock ?? obj.reorderLevel);

  return {
    code,
    name: typeof (obj.name ?? obj.itemName ?? obj.materialName) === "string"
      ? String(obj.name ?? obj.itemName ?? obj.materialName).trim()
      : undefined,
    category: typeof obj.category === "string" ? obj.category.trim() : undefined,
    unit: typeof (obj.unit ?? obj.uom) === "string" ? String(obj.unit ?? obj.uom).trim() : undefined,
    quantityReceived: Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : undefined,
    unitPrice: Number.isFinite(parsedPrice) && parsedPrice >= 0 ? parsedPrice : undefined,
    supplier: typeof obj.supplier === "string" ? obj.supplier.trim() : undefined,
    minStockLevel: Number.isFinite(parsedMin) && parsedMin >= 0 ? parsedMin : undefined,
    storageLocation: typeof (obj.storageLocation ?? obj.warehouse ?? obj.location) === "string"
      ? String(obj.storageLocation ?? obj.warehouse ?? obj.location).trim()
      : undefined,
    remarks: typeof (obj.remarks ?? obj.notes) === "string"
      ? String(obj.remarks ?? obj.notes).trim()
      : undefined,
  };
}

/**
 * Finds an existing material matching a scanned barcode/QR/item code (case-insensitive).
 */
export function findExistingMaterialByCode(
  materials: any[],
  scannedCode: string
): any | null {
  const norm = String(scannedCode || "").trim().toLowerCase();
  if (!norm || !Array.isArray(materials)) return null;

  return (
    materials.find((m) => {
      if (!m || typeof m !== "object") return false;
      const candidates = [m.code, m.itemCode, m.barcode, m.qrCode, m.sku, m.serialNumber, m.id];
      return candidates.some((c) => String(c || "").trim().toLowerCase() === norm);
    }) || null
  );
}

/**
 * Validates the quick material registration form before persisting.
 */
export function validateMaterialForm(input: ScannedMaterialInput): MaterialValidationResult {
  const errors: Record<string, string> = {};
  if (!String(input.code || "").trim()) {
    errors.code = "Barcode / QR code is required.";
  }
  if (!String(input.name || "").trim()) {
    errors.name = "Material name is required.";
  }
  const qty = Number(input.quantityReceived);
  if (!Number.isFinite(qty) || qty <= 0) {
    errors.quantityReceived = "Quantity received must be greater than 0.";
  }
  if (input.unitPrice !== undefined && input.unitPrice !== "") {
    const price = Number(input.unitPrice);
    if (!Number.isFinite(price) || price < 0) {
      errors.unitPrice = "Unit price cannot be negative.";
    }
  }
  if (input.minStockLevel !== undefined && input.minStockLevel !== "") {
    const minStock = Number(input.minStockLevel);
    if (!Number.isFinite(minStock) || minStock < 0) {
      errors.minStockLevel = "Minimum stock level cannot be negative.";
    }
  }
  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function sanitizeMaterialDocId(code: string): string {
  const safe = String(code || "")
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 64);
  return safe ? `MAT-${safe}` : `MAT-${Date.now()}`;
}

export function buildMaterialRecord(
  input: ScannedMaterialInput,
  actor: { uid: string; name: string; role: string },
  existingId?: string
): MaterialMasterRecord {
  const now = new Date().toISOString();
  const code = String(input.code || "").trim();
  const id = existingId || sanitizeMaterialDocId(code);
  const qty = Number(input.quantityReceived) || 0;
  const minStock =
    input.minStockLevel !== undefined && input.minStockLevel !== ""
      ? Math.max(0, Number(input.minStockLevel) || 0)
      : 0;
  const unitPrice =
    input.unitPrice !== undefined && input.unitPrice !== ""
      ? Math.max(0, Number(input.unitPrice) || 0)
      : undefined;
  const loc = String(input.storageLocation || "").trim();

  return {
    id,
    itemCode: code,
    code,
    barcode: code,
    qrCode: code,
    name: String(input.name || "").trim(),
    category: String(input.category || "General").trim() || "General",
    unit: String(input.unit || "Pcs").trim() || "Pcs",
    quantity: qty,
    stockQty: qty,
    ...(unitPrice !== undefined ? { unitPrice } : {}),
    ...(input.supplier ? { supplier: String(input.supplier).trim() } : {}),
    minStockLevel: minStock,
    reorderLevel: minStock,
    storageLocation: loc,
    warehouseName: loc,
    ...(input.remarks ? { remarks: String(input.remarks).trim() } : {}),
    registeredBy: actor.name || "Unknown",
    registeredByUid: actor.uid || "",
    registeredAt: now,
    updatedAt: now,
    syncStatus: "synced",
  };
}

export function buildStockAdditionPayload(
  existing: any,
  qtyToAdd: number,
  options: {
    unitPrice?: number | string;
    supplier?: string;
    storageLocation?: string;
    remarks?: string;
  },
  actor: { uid: string; name: string; role: string }
): { updatedMaterial: MaterialMasterRecord; transaction: MaterialStockTransaction } {
  const now = new Date().toISOString();
  const previousQty = Number(existing?.quantity ?? existing?.stockQty ?? 0) || 0;
  const addQty = Math.max(0, Number(qtyToAdd) || 0);
  const newQty = Number((previousQty + addQty).toFixed(3));
  const code = String(existing?.code || existing?.itemCode || existing?.barcode || existing?.id || "").trim();
  const id = String(existing?.id || sanitizeMaterialDocId(code));
  const parsedPrice =
    options.unitPrice !== undefined && options.unitPrice !== ""
      ? Number(options.unitPrice)
      : existing?.unitPrice;

  const updatedMaterial: MaterialMasterRecord = {
    ...existing,
    id,
    itemCode: existing?.itemCode || code,
    code: existing?.code || code,
    barcode: existing?.barcode || code,
    qrCode: existing?.qrCode || code,
    name: String(existing?.name || existing?.itemName || code),
    category: String(existing?.category || "General"),
    unit: String(existing?.unit || "Pcs"),
    quantity: newQty,
    stockQty: newQty,
    ...(Number.isFinite(parsedPrice) ? { unitPrice: Number(parsedPrice) } : {}),
    supplier: String(options.supplier || existing?.supplier || "").trim() || undefined,
    minStockLevel: Number(existing?.minStockLevel ?? existing?.reorderLevel ?? 0) || 0,
    reorderLevel: Number(existing?.reorderLevel ?? existing?.minStockLevel ?? 0) || 0,
    storageLocation: String(options.storageLocation || existing?.storageLocation || existing?.warehouseName || "").trim(),
    warehouseName: String(options.storageLocation || existing?.warehouseName || existing?.storageLocation || "").trim(),
    remarks: String(options.remarks || existing?.remarks || "").trim() || undefined,
    registeredBy: existing?.registeredBy || actor.name || "Unknown",
    registeredByUid: existing?.registeredByUid || actor.uid || "",
    registeredAt: existing?.registeredAt || existing?.createdAt || now,
    updatedAt: now,
  };

  const transaction: MaterialStockTransaction = {
    id: `STX-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    type: "STOCK_ADD",
    materialId: id,
    itemCode: code,
    materialName: updatedMaterial.name,
    quantity: addQty,
    unit: updatedMaterial.unit,
    previousQty,
    newQty,
    ...(Number.isFinite(parsedPrice) ? { unitPrice: Number(parsedPrice) } : {}),
    ...(options.supplier ? { supplier: String(options.supplier).trim() } : {}),
    ...(options.storageLocation ? { storageLocation: String(options.storageLocation).trim() } : {}),
    ...(options.remarks ? { remarks: String(options.remarks).trim() } : {}),
    performedBy: actor.name || "Unknown",
    performedByUid: actor.uid || "",
    performedByRole: actor.role || "",
    createdAt: now,
  };

  return { updatedMaterial, transaction };
}

// --- Offline Queue Helpers ---
export function loadPendingMaterialScans(): PendingMaterialQueueItem[] {
  try {
    if (typeof localStorage === "undefined") return [];
    const raw = localStorage.getItem(PENDING_MATERIAL_SCANS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function savePendingMaterialScans(items: PendingMaterialQueueItem[]): void {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(PENDING_MATERIAL_SCANS_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
}

// --- Material Master Excel & CSV Exports ---
export const MATERIAL_EXPORT_HEADERS = [
  "No.",
  "Item ID",
  "Code / Barcode",
  "Material Name",
  "Category",
  "Unit",
  "Quantity",
  "Unit Price",
  "Min Stock",
  "Supplier",
  "Storage Location",
  "Remarks",
  "Registered By",
  "Registered At",
  "Sync Status",
] as const;

export function buildMaterialExportRows(materials: any[]): Array<Array<string | number>> {
  return materials.map((m, idx) => [
    idx + 1,
    String(m?.id || ""),
    String(m?.code || m?.itemCode || m?.barcode || ""),
    String(m?.name || m?.itemName || ""),
    String(m?.category || ""),
    String(m?.unit || ""),
    Number(m?.quantity ?? m?.stockQty ?? 0),
    m?.unitPrice !== undefined && m?.unitPrice !== null && m?.unitPrice !== "" ? Number(m.unitPrice) : "",
    Number(m?.minStockLevel ?? m?.reorderLevel ?? 0),
    String(m?.supplier || ""),
    String(m?.storageLocation || m?.warehouseName || ""),
    String(m?.remarks || ""),
    String(m?.registeredBy || ""),
    String(m?.registeredAt || m?.createdAt || ""),
    m?.syncStatus === "failed" ? "Failed" : m?.syncStatus === "pending" ? "Pending" : "Synced",
  ]);
}

export function buildMaterialExcelWorkbook(materials: any[], companyName = ""): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();
  const headers = [...MATERIAL_EXPORT_HEADERS];
  const dataRows = buildMaterialExportRows(materials);
  const aoa: Array<Array<string | number>> = [headers, ...dataRows];
  const sheet = XLSX.utils.aoa_to_sheet(aoa);
  sheet["!cols"] = computeAutoColumnWidths(headers, dataRows);
  (sheet as any)["!views"] = [{ state: "frozen", ySplit: 1, activeCell: "A2" }];
  (sheet as any)["!freeze"] = { xSplit: 0, ySplit: 1 };
  XLSX.utils.book_append_sheet(wb, sheet, "Materials");

  const catCounts = new Map<string, number>();
  for (const m of materials) {
    const c = String(m?.category || "Uncategorized").trim() || "Uncategorized";
    catCounts.set(c, (catCounts.get(c) || 0) + 1);
  }
  const summaryRows: Array<Array<string | number>> = [
    ["Material Master Summary", ""],
    ["Company", companyName],
    ["Export Date", formatIsoDate(new Date())],
    ["Total Items", materials.length],
    ["", ""],
    ["Category", "Items"],
    ...Array.from(catCounts.entries()).sort((a, b) => b[1] - a[1]),
  ];
  const summarySheet = XLSX.utils.aoa_to_sheet(summaryRows);
  summarySheet["!cols"] = computeAutoColumnWidths(["Category", "Items"], summaryRows);
  XLSX.utils.book_append_sheet(wb, summarySheet, "Summary");

  return wb;
}

export function downloadMaterialExcel(materials: any[], companyName = ""): string {
  const wb = buildMaterialExcelWorkbook(materials, companyName);
  const filename = `Material_Master_${formatIsoDate(new Date())}.xlsx`;
  const buffer = XLSX.write(wb, { bookType: "xlsx", type: "array" }) as ArrayBuffer;
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  void downloadBlobSmart(blob, filename);
  return filename;
}

export function buildMaterialPrintableHtml(materials: any[], companyName = "", isAmharic = false): string {
  const escape = (v: unknown) =>
    String(v ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  const rows = buildMaterialExportRows(materials);
  const title = isAmharic ? "የእቃዎች ማስተር ዝርዝር (Material Master Register)" : "Material Master Register";
  const headerHtml = MATERIAL_EXPORT_HEADERS.map(
    (h) => `<th style="border:1px solid #334155;padding:4px 6px;background:#0f172a;color:#fff;font-size:10px;text-align:left;">${escape(h)}</th>`
  ).join("");
  const bodyHtml = rows.length
    ? rows
        .map(
          (r, i) =>
            `<tr style="background:${i % 2 === 1 ? "#f8fafc" : "#fff"};">${r
              .map(
                (cell) =>
                  `<td style="border:1px solid #cbd5e1;padding:4px 6px;font-size:10px;color:#0f172a;">${escape(cell)}</td>`
              )
              .join("")}</tr>`
        )
        .join("")
    : `<tr><td colspan="${MATERIAL_EXPORT_HEADERS.length}" style="border:1px solid #cbd5e1;padding:16px;text-align:center;color:#64748b;font-size:11px;">${
        isAmharic ? "ምንም የተመዘገበ እቃ የለም" : "No materials registered"
      }</td></tr>`;

  return `
    <div style="font-family:'Noto Sans Ethiopic','Abyssinica SIL','Nyala','Inter',system-ui,sans-serif;color:#0f172a;">
      ${companyName ? `<div style="font-size:11px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;color:#475569;">${escape(companyName)}</div>` : ""}
      <h1 style="font-size:18px;font-weight:900;margin:4px 0 8px 0;">${escape(title)}</h1>
      <div style="font-size:11px;color:#475569;margin-bottom:12px;">
        Date: ${escape(formatIsoDate(new Date()))} · Total Items: <strong>${materials.length}</strong>
      </div>
      <table style="width:100%;border-collapse:collapse;">
        <thead><tr>${headerHtml}</tr></thead>
        <tbody>${bodyHtml}</tbody>
      </table>
    </div>
  `;
}

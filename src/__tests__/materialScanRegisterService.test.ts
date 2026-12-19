import { describe, it, expect } from "vitest";
import * as XLSX from "xlsx";
import { UserRole } from "../types";
import {
  buildMaterialExcelWorkbook,
  buildMaterialPrintableHtml,
  buildMaterialRecord,
  buildStockAdditionPayload,
  canScanRegisterMaterials,
  findExistingMaterialByCode,
  MATERIAL_EXPORT_HEADERS,
  parseScannedMaterialCode,
  validateMaterialForm,
} from "../services/materialScanRegisterService";

describe("materialScanRegisterService", () => {
  describe("role gating", () => {
    it("allows exactly Warehouse Manager, Store Manager, Head Office, Super Admin, and Director (plus aliases)", () => {
      expect(canScanRegisterMaterials(UserRole.WAREHOUSE_MANAGER)).toBe(true);
      expect(canScanRegisterMaterials("warehouse_manager")).toBe(true);
      expect(canScanRegisterMaterials(UserRole.STORE_MANAGER)).toBe(true);
      expect(canScanRegisterMaterials("store_manager")).toBe(true);
      expect(canScanRegisterMaterials(UserRole.HEAD_OFFICE)).toBe(true);
      expect(canScanRegisterMaterials("head_office")).toBe(true);
      expect(canScanRegisterMaterials(UserRole.SUPER_ADMIN)).toBe(true);
      expect(canScanRegisterMaterials(UserRole.DIRECTOR)).toBe(true);
      expect(canScanRegisterMaterials("Directory")).toBe(true);
    });

    it("denies unauthorized roles", () => {
      expect(canScanRegisterMaterials(UserRole.SITE_ENGINEER)).toBe(false);
      expect(canScanRegisterMaterials(UserRole.SUPERVISOR)).toBe(false);
      expect(canScanRegisterMaterials(UserRole.HR_MANAGER)).toBe(false);
      expect(canScanRegisterMaterials(UserRole.FINANCE_MANAGER)).toBe(false);
      expect(canScanRegisterMaterials(UserRole.TIME_KEEPER)).toBe(false);
      expect(canScanRegisterMaterials("")).toBe(false);
      expect(canScanRegisterMaterials(undefined)).toBe(false);
    });
  });

  describe("duplicate detection & parsing", () => {
    it("parses plain EAN/Code128 barcodes and JSON payloads", () => {
      expect(parseScannedMaterialCode("6291041500213")).toEqual({ code: "6291041500213" });
      const jsonParsed = parseScannedMaterialCode(
        JSON.stringify({
          code: "MAT-CEM-50",
          name: "OPC Cement 50kg",
          category: "Cement & Concrete",
          unit: "Bag",
          quantity: 100,
          unitPrice: 950,
          supplier: "Derba",
        })
      );
      expect(jsonParsed.code).toBe("MAT-CEM-50");
      expect(jsonParsed.name).toBe("OPC Cement 50kg");
      expect(jsonParsed.quantityReceived).toBe(100);
      expect(jsonParsed.unitPrice).toBe(950);
    });

    it("detects duplicates case-insensitively across code, itemCode, barcode, qrCode, and id", () => {
      const existing = [
        { id: "MAT-001", itemCode: "CEM-50", barcode: "8801234567890", name: "Cement" },
        { id: "MAT-002", qrCode: "QR-REBAR-12", name: "Rebar 12mm" },
      ];
      expect(findExistingMaterialByCode(existing, "cem-50")?.id).toBe("MAT-001");
      expect(findExistingMaterialByCode(existing, "8801234567890")?.id).toBe("MAT-001");
      expect(findExistingMaterialByCode(existing, "qr-rebar-12")?.id).toBe("MAT-002");
      expect(findExistingMaterialByCode(existing, "UNKNOWN-999")).toBeNull();
    });

    it("builds a stock addition transaction without duplicating the existing item", () => {
      const existing = {
        id: "MAT-CEM-50",
        code: "CEM-50",
        name: "Cement 50kg",
        category: "Cement & Concrete",
        unit: "Bag",
        quantity: 40,
        minStockLevel: 20,
      };
      const actor = { uid: "u1", name: "Store Lead", role: UserRole.WAREHOUSE_MANAGER };
      const { updatedMaterial, transaction } = buildStockAdditionPayload(
        existing,
        25,
        { supplier: "Derba", storageLocation: "Main Store" },
        actor
      );
      expect(updatedMaterial.id).toBe("MAT-CEM-50");
      expect(updatedMaterial.quantity).toBe(65);
      expect(transaction.type).toBe("STOCK_ADD");
      expect(transaction.previousQty).toBe(40);
      expect(transaction.quantity).toBe(25);
      expect(transaction.newQty).toBe(65);
      expect(transaction.materialId).toBe("MAT-CEM-50");
    });
  });

  describe("form validation & record builder", () => {
    it("rejects missing name, missing code, non-positive quantity, and negative numbers", () => {
      const res = validateMaterialForm({
        code: "",
        name: "   ",
        category: "General",
        unit: "Pcs",
        quantityReceived: 0,
        unitPrice: -5,
        minStockLevel: -1,
      });
      expect(res.valid).toBe(false);
      expect(res.errors.code).toBeTruthy();
      expect(res.errors.name).toBeTruthy();
      expect(res.errors.quantityReceived).toBeTruthy();
      expect(res.errors.unitPrice).toBeTruthy();
      expect(res.errors.minStockLevel).toBeTruthy();
    });

    it("accepts a valid material form with optional price omitted", () => {
      const res = validateMaterialForm({
        code: "REBAR-16",
        name: "Deformed Rebar 16mm",
        category: "Rebar & Steel",
        unit: "Ton",
        quantityReceived: 12.5,
      });
      expect(res.valid).toBe(true);
      expect(res.errors).toEqual({});

      const record = buildMaterialRecord(
        {
          code: "REBAR-16",
          name: "Deformed Rebar 16mm",
          category: "Rebar & Steel",
          unit: "Ton",
          quantityReceived: 12.5,
          storageLocation: "Yard A",
        },
        { uid: "u2", name: "Warehouse Mgr", role: UserRole.WAREHOUSE_MANAGER }
      );
      expect(record.id).toBe("MAT-REBAR-16");
      expect(record.quantity).toBe(12.5);
      expect(record.storageLocation).toBe("Yard A");
    });
  });

  describe("material exports", () => {
    it("builds a 2-sheet Excel workbook and printable Amharic-safe HTML", () => {
      const items = [
        {
          id: "MAT-1",
          code: "C-100",
          name: "ሲሚንቶ 50kg",
          category: "Cement & Concrete",
          unit: "Bag",
          quantity: 50,
          syncStatus: "synced",
        },
      ];
      const wb = buildMaterialExcelWorkbook(items, "Test Org");
      expect(wb.SheetNames).toEqual(["Materials", "Summary"]);
      const rows = XLSX.utils.sheet_to_json<any[]>(wb.Sheets["Materials"], { header: 1 });
      expect(rows[0]).toEqual([...MATERIAL_EXPORT_HEADERS]);
      expect(rows[1][3]).toBe("ሲሚንቶ 50kg");

      const html = buildMaterialPrintableHtml(items, "Test Org", true);
      expect(html).toContain("Test Org");
      expect(html).toContain("ሲሚንቶ 50kg");
      expect(html).toContain("Noto Sans Ethiopic");
    });
  });
});

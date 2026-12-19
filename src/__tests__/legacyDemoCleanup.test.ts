import { beforeEach, describe, expect, it } from "vitest";
import {
  DEMO_CLEANUP_FLAG_KEY,
  canRunDemoDataCleanup,
  isDemoRecordForCollection,
  runLegacyDemoCleanupOnce,
} from "../services/legacyDemoCleanup";
import { UserRole } from "../types";

describe("legacyDemoCleanup", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("identifies known legacy demo records while preserving real company records", () => {
    expect(isDemoRecordForCollection("formworkPanels", "AFP-1001", {})).toBe(true);
    expect(isDemoRecordForCollection("formworkPanels", "PANEL-REAL-1", { serialNumber: "SN-AL-889021" })).toBe(true);
    expect(isDemoRecordForCollection("formworkPanels", "OVID-WALL-001", { serialNumber: "OVD-2026-0099" })).toBe(false);

    expect(isDemoRecordForCollection("panelMovementLogs", "MOV-2026-001", {})).toBe(true);
    expect(isDemoRecordForCollection("panelMovementLogs", "REAL-MOV-1", { panelId: "PANEL-2026-001" })).toBe(true);
    expect(isDemoRecordForCollection("panelMovementLogs", "REAL-MOV-2", { panelId: "OVID-WALL-001" })).toBe(false);

    expect(isDemoRecordForCollection("materials", "MAT-001", {})).toBe(true);
    expect(isDemoRecordForCollection("materials", "REAL-MAT-99", { name: "Dangote OPC 42.5N Cement" })).toBe(true);
    expect(isDemoRecordForCollection("materials", "REAL-MAT-100", { name: "Company Steel Beam 200mm" })).toBe(false);

    expect(isDemoRecordForCollection("manufacturers", "MFR-MIVAN", {})).toBe(true);
    expect(isDemoRecordForCollection("manufacturers", "MFR-REAL", { name: "Local Ethiopian Fabricator" })).toBe(false);

    expect(isDemoRecordForCollection("registeredSites", "PRJ-001", {})).toBe(true);
    expect(isDemoRecordForCollection("registeredSites", "SITE-REAL-1", { name: "Hawassa Tower Phase 1" })).toBe(false);

    expect(isDemoRecordForCollection("registeredWarehouses", "WH-ADDIS-CENTRAL-01", {})).toBe(true);
    expect(isDemoRecordForCollection("registeredWarehouses", "WH-REAL-1", { name: "Kality Main Depot" })).toBe(false);

    expect(isDemoRecordForCollection("siteStores", "STORE-BOL-01", {})).toBe(true);
    expect(isDemoRecordForCollection("siteStores", "STORE-REAL-1", { name: "Hawassa Store A" })).toBe(false);

    expect(isDemoRecordForCollection("accessoryMasterCatalog", "CAT-ACC-TR-15", {})).toBe(true);
    expect(isDemoRecordForCollection("accessoryMasterCatalog", "ACC-REAL-01", {})).toBe(false);
    expect(isDemoRecordForCollection("panelMasterCatalog", "CAT-IWP-1200-600", {})).toBe(true);
    expect(isDemoRecordForCollection("panelMasterCatalog", "CUSTOM-PNL-01", {})).toBe(false);
  });

  it("cleans legacy demo items from localStorage caches and outbox queues once, keeping real records", () => {
    window.localStorage.setItem(
      "digital_construction_db_formworkPanels",
      JSON.stringify([
        { id: "AFP-1001", serialNumber: "SN-AL-889021" },
        { id: "OVID-REAL-001", serialNumber: "OVD-10001" },
      ])
    );
    window.localStorage.setItem(
      "digital_construction_traceable_panels",
      JSON.stringify([
        { panelId: "PANEL-2026-001", serialNumber: "AL-001245" },
        { panelId: "OVID-TRACE-9", serialNumber: "OVD-TRACE-9" },
      ])
    );
    window.localStorage.setItem(
      "digital_construction_outbox_queue",
      JSON.stringify([
        { collectionName: "formworkPanels", id: "AFP-1002", payload: { serialNumber: "SN-AL-889022" } },
        { collectionName: "formworkPanels", id: "OVID-REAL-002", payload: { serialNumber: "OVD-10002" } },
      ])
    );

    const first = runLegacyDemoCleanupOnce();
    expect(first.ran).toBe(true);
    expect(first.removedCacheCount).toBe(2);
    expect(first.removedOutboxCount).toBe(1);
    expect(window.localStorage.getItem(DEMO_CLEANUP_FLAG_KEY)).toBe("done");

    const remainingPanels = JSON.parse(
      window.localStorage.getItem("digital_construction_db_formworkPanels") || "[]"
    );
    expect(remainingPanels).toEqual([{ id: "OVID-REAL-001", serialNumber: "OVD-10001" }]);

    const remainingTraceable = JSON.parse(
      window.localStorage.getItem("digital_construction_traceable_panels") || "[]"
    );
    expect(remainingTraceable).toEqual([{ panelId: "OVID-TRACE-9", serialNumber: "OVD-TRACE-9" }]);

    const remainingOutbox = JSON.parse(
      window.localStorage.getItem("digital_construction_outbox_queue") || "[]"
    );
    expect(remainingOutbox).toEqual([
      { collectionName: "formworkPanels", id: "OVID-REAL-002", payload: { serialNumber: "OVD-10002" } },
    ]);

    // Running a second time is a no-op because the flag is set
    const second = runLegacyDemoCleanupOnce();
    expect(second.ran).toBe(false);
    expect(second.removedCacheCount).toBe(0);
    expect(second.removedOutboxCount).toBe(0);
  });

  it("restricts Firestore demo cleanup strictly to Super Admin and Director", () => {
    expect(canRunDemoDataCleanup(UserRole.SUPER_ADMIN)).toBe(true);
    expect(canRunDemoDataCleanup(UserRole.DIRECTOR)).toBe(true);
    expect(canRunDemoDataCleanup("Super Admin")).toBe(true);
    expect(canRunDemoDataCleanup("Director")).toBe(true);

    expect(canRunDemoDataCleanup(UserRole.HEAD_OFFICE)).toBe(false);
    expect(canRunDemoDataCleanup(UserRole.WAREHOUSE_MANAGER)).toBe(false);
    expect(canRunDemoDataCleanup(UserRole.FINANCE_MANAGER)).toBe(false);
    expect(canRunDemoDataCleanup(UserRole.SITE_ENGINEER)).toBe(false);
    expect(canRunDemoDataCleanup(UserRole.QR_CODE_SCANNER)).toBe(false);
    expect(canRunDemoDataCleanup(UserRole.EMPLOYEE)).toBe(false);
  });
});

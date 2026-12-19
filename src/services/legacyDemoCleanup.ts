import { collection, doc, getDocs, limit, query, writeBatch } from "firebase/firestore";
import { db, isFirebaseReady, sanitizeForFirestore } from "../firebase";
import { UserRole } from "../types";

export const DEMO_CLEANUP_FLAG_KEY = "ovid_demo_cleanup_v1";

/**
 * Known legacy demo/seed identifiers snapshotted BEFORE the seed arrays were
 * emptied. Used exclusively to identify legacy demo records in local cache
 * (one-time auto-cleanup) and inside the explicit admin-only Firestore cleanup tool.
 */
export const DEMO_FORMWORK_PANEL_IDS = new Set([
  "AFP-1001", "AFP-1002", "AFP-1003", "AFP-1004",
  "AFP-1005", "AFP-1006", "AFP-1007", "AFP-1008",
  "PANEL-2026-001", "PANEL-2026-002", "PANEL-2026-003", "PANEL-2026-004",
  "PANEL-2026-005", "PANEL-2026-006", "PANEL-2026-007", "PANEL-2026-008",
]);

export const DEMO_PANEL_SERIALS = new Set([
  "SN-AL-889021", "SN-AL-889022", "SN-AL-889023", "SN-AL-554101",
  "SN-AL-332190", "SN-AL-110098", "SN-AL-443122", "SN-AL-776251",
  "AL-001245", "AL-001246", "AL-001247", "AL-001248", "AL-001249",
  "STAIR-2026-001", "CA-00892", "IC-00341",
]);

export const DEMO_MOVEMENT_IDS = new Set([
  "PMV-101", "PMV-102", "PMV-103",
  "MOV-2026-001", "MOV-2026-002", "MOV-2026-003", "MOV-2026-004", "MOV-2026-005",
]);

export const DEMO_DAMAGE_IDS = new Set(["PDR-501", "PDR-502"]);
export const DEMO_REPAIR_IDS = new Set(["PRR-901"]);
export const DEMO_SHIPMENT_IDS = new Set(["SHP-2026-001", "SHP-2026-002"]);
export const DEMO_CUSTOMS_IDS = new Set(["CST-2026-101"]);
export const DEMO_DISPATCH_IDS = new Set(["DSP-2026-001", "DSP-2026-002"]);
export const DEMO_RECEIVING_IDS = new Set(["REC-2026-001", "REC-2026-101", "REC-2026-102"]);
export const DEMO_AUDIT_IDS = new Set(["AUD-2026-07", "AUD-2026-01", "AUD-2026-02", "AUD-REQ-901", "AUD-REQ-902", "AUD-REQ-903"]);

export const DEMO_MATERIAL_IDS = new Set([
  "MAT-001", "MAT-002", "MAT-003", "MAT-004", "MAT-005",
  "MAT-006", "MAT-007", "MAT-008", "MAT-009", "MAT-010",
]);

export const DEMO_MATERIAL_NAMES = new Set([
  "Dangote OPC 42.5N Cement",
  "High Tensile Deformed Steel Bar 16mm",
  "Standard Wall Panel 1200x600",
  "H20 Timber Formwork Beam",
  "Heavy Duty Adjustable Steel Prop 3.5m",
  "K-Plate & Wall Tie Assembly",
  "Film Faced Shuttering Plywood 18mm",
  "Bosch Heavy Rotary Hammer Drill",
  "Formwork Release Oil / Mould Agent",
  "Panel Alignment Pin & Wedge Sets",
]);

export const DEMO_MANUFACTURER_IDS = new Set([
  "MFR-MIVAN", "MFR-KUMKANG", "MFR-ALUMA", "MFR-GETO", "MFR-PERI", "MFR-DOKA", "MFR-SFORMS",
]);

export const DEMO_MANUFACTURER_NAMES = new Set([
  "Mivan Technology Corp",
  "Kumkang Kind Formwork",
  "Aluma Systems International",
  "Geto Aluminum Formwork Co.",
  "PERI Formwork Systems",
  "Doka Formwork",
  "Sforms Aluminum Tech",
]);

export const DEMO_SITE_IDS = new Set([
  "Digital Construction ERP-SITE-2026-001",
  "Digital Construction ERP-SITE-2026-002",
  "Digital Construction ERP-SITE-2026-003",
  "Digital Construction ERP-SITE-2026-004",
  "PRJ-001", "PRJ-002", "PRJ-003", "PRJ-004",
]);

export const DEMO_SITE_NAMES = new Set([
  "Digital Bole Heights Phase I",
  "Kazanchis Financial Tower",
  "Gotera Interchange Project",
  "Lideta Smart Apartments",
  "Digital Bole Heights",
  "Digital Saris Block B",
]);

export const DEMO_WAREHOUSE_IDS = new Set([
  "WH-ADDIS-CENTRAL-01", "WH-SARIS-DEPOT-02",
]);

export const DEMO_WAREHOUSE_NAMES = new Set([
  "Central Addis Ababa Main Warehouse",
  "Saris Formwork & Rebar Storage Depot",
]);

export const DEMO_SITE_STORE_IDS = new Set([
  "STORE-BOL-01", "STORE-KAZ-01", "STORE-GOT-01",
]);

export const DEMO_SITE_STORE_NAMES = new Set([
  "Bole Heights Phase 1 Site Store",
  "Kazanchis Tower Site Depot",
  "Gotera Viaduct Ground Yard",
]);

export const DEMO_PANEL_TYPE_IDS = new Set([
  "PT-IWP", "PT-EWP", "PT-EXT", "PT-SOF", "PT-BM", "PT-CA", "PT-IC", "PT-SC",
  "PT-SCR", "PT-SP", "PT-DEP", "PT-WEP", "PT-CP", "PT-IC-STD", "PT-EC-STD",
  "PT-COL", "PT-STP", "PT-BS", "PT-BSI", "PT-FP", "PT-KP", "PT-SEP", "PT-PWP", "PT-SPEC",
]);

export const DEMO_LOCATION_IDS = new Set([
  "LOC-WH1-A1", "LOC-WH1-A2", "LOC-WH1-B1", "LOC-WH1-C1", "LOC-ST1-Y1",
]);

export const DEMO_ACCESSORY_PREFIX = "CAT-ACC-";
export const DEMO_CATALOG_PREFIX = "CAT-";

export type CleanupCollectionName =
  | "formworkPanels"
  | "panelMovementLogs"
  | "panelDamageReports"
  | "panelRepairRecords"
  | "materials"
  | "manufacturers"
  | "registeredSites"
  | "registeredWarehouses"
  | "siteStores";

export const CLEANUP_COLLECTIONS: CleanupCollectionName[] = [
  "formworkPanels",
  "panelMovementLogs",
  "panelDamageReports",
  "panelRepairRecords",
  "materials",
  "manufacturers",
  "registeredSites",
  "registeredWarehouses",
  "siteStores",
];

/**
 * Pure predicate returning true if a document in the given collection matches
 * known legacy demo/seed data.
 */
export function isDemoRecordForCollection(
  collectionName: string,
  docId: string,
  data?: Record<string, any> | null
): boolean {
  const id = String(docId || data?.id || data?.panelId || "").trim();
  const serial = String(data?.serialNumber || "").trim().toUpperCase();
  const name = String(data?.name || data?.projectName || data?.storeName || data?.warehouseName || "").trim();

  switch (collectionName) {
    case "formworkPanels":
    case "traceablePanels":
      if (DEMO_FORMWORK_PANEL_IDS.has(id)) return true;
      if (serial && (DEMO_PANEL_SERIALS.has(serial) || serial.startsWith("SN-AL-"))) return true;
      return false;

    case "panelMovementLogs":
    case "panelTraceabilityMovements":
      if (DEMO_MOVEMENT_IDS.has(id)) return true;
      if (data?.panelId && DEMO_FORMWORK_PANEL_IDS.has(String(data.panelId))) return true;
      return false;

    case "panelDamageReports":
      if (DEMO_DAMAGE_IDS.has(id)) return true;
      if (data?.panelId && DEMO_FORMWORK_PANEL_IDS.has(String(data.panelId))) return true;
      return false;

    case "panelRepairRecords":
      if (DEMO_REPAIR_IDS.has(id)) return true;
      if (data?.panelId && DEMO_FORMWORK_PANEL_IDS.has(String(data.panelId))) return true;
      return false;

    case "overseasShipments":
      return DEMO_SHIPMENT_IDS.has(id);

    case "customsRecords":
      return DEMO_CUSTOMS_IDS.has(id);

    case "dispatchTransfers":
    case "stockTransfers":
      return DEMO_DISPATCH_IDS.has(id);

    case "siteReceivingReports":
    case "goodsReceipts":
      return DEMO_RECEIVING_IDS.has(id);

    case "inventoryAudits":
      return DEMO_AUDIT_IDS.has(id);

    case "materials":
      if (DEMO_MATERIAL_IDS.has(id)) return true;
      if (name && DEMO_MATERIAL_NAMES.has(name)) return true;
      return false;

    case "manufacturers":
      if (DEMO_MANUFACTURER_IDS.has(id)) return true;
      if (name && DEMO_MANUFACTURER_NAMES.has(name)) return true;
      return false;

    case "registeredSites":
    case "registeredProjects":
      if (DEMO_SITE_IDS.has(id)) return true;
      if (name && DEMO_SITE_NAMES.has(name)) return true;
      return false;

    case "registeredWarehouses":
      if (DEMO_WAREHOUSE_IDS.has(id)) return true;
      if (name && DEMO_WAREHOUSE_NAMES.has(name)) return true;
      return false;

    case "siteStores":
      if (DEMO_SITE_STORE_IDS.has(id)) return true;
      if (name && DEMO_SITE_STORE_NAMES.has(name)) return true;
      if (data?.siteId && DEMO_SITE_IDS.has(String(data.siteId))) return true;
      return false;

    case "panelTypes":
      return DEMO_PANEL_TYPE_IDS.has(id);

    case "storageLocations":
      return DEMO_LOCATION_IDS.has(id);

    case "panelMasterCatalog":
      return id.startsWith(DEMO_CATALOG_PREFIX) && !id.startsWith(DEMO_ACCESSORY_PREFIX);

    case "accessoryMasterCatalog":
      return id.startsWith(DEMO_ACCESSORY_PREFIX);

    default:
      return false;
  }
}

const LOCAL_CACHE_COLLECTIONS = [
  "formworkPanels",
  "traceablePanels",
  "panelMovementLogs",
  "panelTraceabilityMovements",
  "panelDamageReports",
  "panelRepairRecords",
  "overseasShipments",
  "customsRecords",
  "dispatchTransfers",
  "stockTransfers",
  "siteReceivingReports",
  "goodsReceipts",
  "inventoryAudits",
  "materials",
  "manufacturers",
  "registeredSites",
  "registeredProjects",
  "registeredWarehouses",
  "siteStores",
  "panelTypes",
  "storageLocations",
  "panelMasterCatalog",
  "accessoryMasterCatalog",
];

/**
 * One-time local cache & offline outbox cleanup.
 * Runs automatically on app startup (guarded by `ovid_demo_cleanup_v1`).
 * NEVER touches Firestore!
 */
export function runLegacyDemoCleanupOnce(): {
  ran: boolean;
  removedCacheCount: number;
  removedOutboxCount: number;
} {
  if (typeof window === "undefined" || !window.localStorage) {
    return { ran: false, removedCacheCount: 0, removedOutboxCount: 0 };
  }
  try {
    if (window.localStorage.getItem(DEMO_CLEANUP_FLAG_KEY) === "done") {
      return { ran: false, removedCacheCount: 0, removedOutboxCount: 0 };
    }
  } catch {
    return { ran: false, removedCacheCount: 0, removedOutboxCount: 0 };
  }

  let removedCacheCount = 0;
  let removedOutboxCount = 0;

  // 1. Clean digital_construction_db_* cache keys
  for (const col of LOCAL_CACHE_COLLECTIONS) {
    const key = `digital_construction_db_${col}`;
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) continue;
      const filtered = parsed.filter(
        (item: any) => !isDemoRecordForCollection(col, item?.id || item?.panelId || "", item)
      );
      if (filtered.length !== parsed.length) {
        removedCacheCount += parsed.length - filtered.length;
        window.localStorage.setItem(key, JSON.stringify(filtered));
      }
    } catch {
      // Ignore malformed cache entries
    }
  }

  // 2. Clean legacy localStorage traceability keys
  const extraKeys: Array<{ key: string; col: string }> = [
    { key: "buildsync_traceability_panels_v1", col: "traceablePanels" },
    { key: "buildsync_traceability_movements_v1", col: "panelTraceabilityMovements" },
    { key: "digital_construction_traceable_panels", col: "traceablePanels" },
    { key: "digital_construction_panel_movements", col: "panelTraceabilityMovements" },
  ];
  for (const { key, col } of extraKeys) {
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) continue;
      const filtered = parsed.filter(
        (item: any) => !isDemoRecordForCollection(col, item?.id || item?.panelId || "", item)
      );
      if (filtered.length !== parsed.length) {
        removedCacheCount += parsed.length - filtered.length;
        window.localStorage.setItem(key, JSON.stringify(filtered));
      }
    } catch {
      // Ignore
    }
  }

  // 3. Clean offline outbox queues
  for (const outboxKey of ["digital_construction_outbox_queue", "erp_durable_sync_queue_v2"]) {
    try {
      const raw = window.localStorage.getItem(outboxKey);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) continue;
      const filtered = parsed.filter((entry: any) => {
        const col = String(entry?.collectionName || "");
        const id = String(entry?.id || "");
        const data = entry?.data || entry?.payload || null;
        return !isDemoRecordForCollection(col, id, data);
      });
      if (filtered.length !== parsed.length) {
        removedOutboxCount += parsed.length - filtered.length;
        window.localStorage.setItem(outboxKey, JSON.stringify(filtered));
      }
    } catch {
      // Ignore
    }
  }

  try {
    window.localStorage.setItem(DEMO_CLEANUP_FLAG_KEY, "done");
  } catch {
    // Ignore
  }

  return { ran: true, removedCacheCount, removedOutboxCount };
}

export interface DemoScanMatch {
  collection: CleanupCollectionName;
  docIds: string[];
  samples: Array<{ id: string; label: string }>;
}

export interface DemoScanResult {
  matches: DemoScanMatch[];
  totalCount: number;
  scannedAt: string;
}

export function canRunDemoDataCleanup(role: UserRole | string): boolean {
  const clean = String(role || "").trim().toLowerCase();
  return (
    clean === UserRole.SUPER_ADMIN.toLowerCase() ||
    clean === UserRole.DIRECTOR.toLowerCase() ||
    clean === "super admin" ||
    clean === "director"
  );
}

/**
 * Dry-run scan across Firestore collections to find documents matching known
 * demo/seed IDs or names. Read-only — never deletes anything.
 */
export async function scanFirestoreDemoData(
  perCollectionLimit: number = 500
): Promise<DemoScanResult> {
  if (!isFirebaseReady || !db) {
    throw new Error("Firestore is not initialized or unavailable.");
  }

  const matches: DemoScanMatch[] = [];
  let totalCount = 0;

  for (const col of CLEANUP_COLLECTIONS) {
    const q = query(collection(db, col), limit(perCollectionLimit));
    const snap = await getDocs(q);
    const matchedIds: string[] = [];
    const samples: Array<{ id: string; label: string }> = [];

    for (const docSnap of snap.docs) {
      const data = docSnap.data() as Record<string, any>;
      if (isDemoRecordForCollection(col, docSnap.id, data)) {
        matchedIds.push(docSnap.id);
        if (samples.length < 5) {
          const label = String(
            data?.serialNumber || data?.name || data?.projectName || data?.storeName || data?.panelId || docSnap.id
          );
          samples.push({ id: docSnap.id, label });
        }
      }
    }

    matches.push({ collection: col, docIds: matchedIds, samples });
    totalCount += matchedIds.length;
  }

  return {
    matches,
    totalCount,
    scannedAt: new Date().toISOString(),
  };
}

/**
 * Admin-only batched delete of strictly the matched demo documents from Firestore.
 * Also writes an audit log entry recording what was deleted and by whom.
 */
export async function deleteFirestoreDemoData(
  matches: DemoScanMatch[],
  actor: { uid?: string; name: string; role: string }
): Promise<{ deletedCount: number; perCollection: Record<string, number> }> {
  if (!canRunDemoDataCleanup(actor.role)) {
    throw new Error("Only Super Admin or Director can delete demo data from Firestore.");
  }
  if (!isFirebaseReady || !db) {
    throw new Error("Firestore is not initialized or unavailable.");
  }

  const perCollection: Record<string, number> = {};
  let deletedCount = 0;
  const CHUNK_SIZE = 400; // Stay safely under Firestore 500-op batch limit

  for (const match of matches) {
    if (!CLEANUP_COLLECTIONS.includes(match.collection)) continue;
    const ids = match.docIds.filter(Boolean);
    perCollection[match.collection] = 0;

    for (let i = 0; i < ids.length; i += CHUNK_SIZE) {
      const chunk = ids.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const docId of chunk) {
        batch.delete(doc(db, match.collection, docId));
      }
      await batch.commit();
      perCollection[match.collection] += chunk.length;
      deletedCount += chunk.length;
    }
  }

  // Write audit log entry
  const auditId = `AUD-DEMO-CLEANUP-${Date.now()}`;
  const auditPayload = sanitizeForFirestore({
    id: auditId,
    action: "REMOVE_DEMO_DATA",
    userId: actor.uid || actor.name,
    userName: actor.name,
    userRole: actor.role,
    timestamp: new Date().toISOString(),
    details: `Removed ${deletedCount} legacy demo document(s): ${JSON.stringify(perCollection)}`,
    severity: "Warning",
    category: "System Governance",
  });
  const auditBatch = writeBatch(db);
  auditBatch.set(doc(db, "auditLogs", auditId), auditPayload);
  await auditBatch.commit();

  return { deletedCount, perCollection };
}

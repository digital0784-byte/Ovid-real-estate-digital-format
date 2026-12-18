import type {
  DailyConsolidatedReport,
  DailyMaterialRequisition,
  DailyReturnReport,
  MaterialIssueRecord,
  MaterialReceivingReport,
  MaterialReturnRecord,
  StoreMaterialItem,
} from "../components/StoreOwnerApp";

export interface MaterialFlowNumbers {
  openingStock: number;
  received: number;
  issued: number;
  returned: number;
}

const DEFAULT_ACCESSORY_UNIT_COST_ETB: Record<string, number> = {
  "Pins (ፒን 16mm)": 350,
  "Wedges (ዌጅ Standard)": 280,
  "Tie Rods (ታይሮድ 1.5m)": 950,
  "Conduits (ኮንድት PVC)": 220,
};

function toNonNegNumber(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return n;
}

function roundQty(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Computes usable closing stock strictly following:
 * Closing Stock = Opening Stock + Received - Issued + Returned
 */
export function computeMaterialClosingStock(flow: MaterialFlowNumbers): number {
  const opening = toNonNegNumber(flow.openingStock);
  const received = toNonNegNumber(flow.received);
  const issued = toNonNegNumber(flow.issued);
  const returned = toNonNegNumber(flow.returned);
  return Math.max(0, roundQty(opening + received - issued + returned));
}

/**
 * Reconciles a DailyConsolidatedReport so every row's closingStock and
 * the report's summary totals match the exact row figures.
 */
export function reconcileDailyConsolidatedReport(
  report: DailyConsolidatedReport
): DailyConsolidatedReport {
  const summaries = (report.materialSummaries || []).map((row) => {
    const openingStock = toNonNegNumber(row.openingStock);
    const received = toNonNegNumber(row.received);
    const issued = toNonNegNumber(row.issued);
    const returned = toNonNegNumber(row.returned);
    const lost = toNonNegNumber(row.lost);
    const damaged = toNonNegNumber(row.damaged);

    return {
      ...row,
      openingStock,
      received,
      issued,
      returned,
      lost,
      damaged,
      closingStock: computeMaterialClosingStock({
        openingStock,
        received,
        issued,
        returned,
      }),
    };
  });

  if (summaries.length === 0) {
    return { ...report, materialSummaries: [] };
  }

  const totalItemsIssued = roundQty(
    summaries.reduce((sum, r) => sum + r.issued, 0)
  );
  const totalItemsReturned = roundQty(
    summaries.reduce((sum, r) => sum + r.returned, 0)
  );
  const totalItemsLost = roundQty(
    summaries.reduce((sum, r) => sum + r.lost, 0)
  );
  const totalItemsDamaged = roundQty(
    summaries.reduce((sum, r) => sum + r.damaged, 0)
  );

  return {
    ...report,
    totalItemsIssued,
    totalItemsReturned,
    totalItemsLost,
    totalItemsDamaged,
    materialSummaries: summaries,
  };
}

function extractDateKey(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  const match = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : null;
}

function matchStoreItem(
  materialName: string,
  storeItems: StoreMaterialItem[]
): StoreMaterialItem | undefined {
  const target = materialName.trim().toLowerCase();
  if (!target) return undefined;
  return (
    storeItems.find((i) => i.name.trim().toLowerCase() === target) ||
    storeItems.find((i) => {
      const n = i.name.trim().toLowerCase();
      return n.includes(target) || target.includes(n);
    })
  );
}

interface MutableDayMaterial {
  materialName: string;
  unit: string;
  received: number;
  issued: number;
  returned: number;
  lost: number;
  damaged: number;
}

export interface BuildDailyConsolidatedReportsInput {
  existingReports: DailyConsolidatedReport[];
  storeItems: StoreMaterialItem[];
  receivingReports: MaterialReceivingReport[];
  issueRecords: MaterialIssueRecord[];
  returnRecords: MaterialReturnRecord[];
  dailyRequisitions: DailyMaterialRequisition[];
  dailyReturnReports: DailyReturnReport[];
}

/**
 * Reconciles stored reports and builds live DailyConsolidatedReport entries
 * for any dates with real site store movements not yet covered by a saved report.
 */
export function buildDailyConsolidatedReports(
  input: BuildDailyConsolidatedReportsInput
): DailyConsolidatedReport[] {
  const reconciledExisting = (input.existingReports || []).map(
    reconcileDailyConsolidatedReport
  );
  const coveredDates = new Set(
    reconciledExisting
      .map((r) => extractDateKey(r.date))
      .filter((d): d is string => Boolean(d))
  );

  // Track latest reconciled closing stock per material from existing reports
  const baselineClosingByMaterial = new Map<string, number>();
  [...reconciledExisting]
    .sort((a, b) => a.date.localeCompare(b.date))
    .forEach((rep) => {
      rep.materialSummaries.forEach((m) => {
        baselineClosingByMaterial.set(
          m.materialName.trim().toLowerCase(),
          m.closingStock
        );
      });
    });

  // Group live movements by date (for dates not already covered by an archived report)
  const dayBuckets = new Map<
    string,
    {
      sites: Set<string>;
      requisitionCount: number;
      returnCount: number;
      materials: Map<string, MutableDayMaterial>;
    }
  >();

  const ensureDay = (dateKey: string) => {
    let bucket = dayBuckets.get(dateKey);
    if (!bucket) {
      bucket = {
        sites: new Set<string>(),
        requisitionCount: 0,
        returnCount: 0,
        materials: new Map<string, MutableDayMaterial>(),
      };
      dayBuckets.set(dateKey, bucket);
    }
    return bucket;
  };

  const ensureMaterial = (
    dateKey: string,
    rawName: string,
    unitFallback = "Pcs"
  ): MutableDayMaterial => {
    const bucket = ensureDay(dateKey);
    const cleanName = rawName.trim() || "General Material";
    const matched = matchStoreItem(cleanName, input.storeItems || []);
    const canonicalName = matched ? matched.name : cleanName;
    const key = canonicalName.toLowerCase();
    let entry = bucket.materials.get(key);
    if (!entry) {
      entry = {
        materialName: canonicalName,
        unit: matched?.unit || unitFallback || "Pcs",
        received: 0,
        issued: 0,
        returned: 0,
        lost: 0,
        damaged: 0,
      };
      bucket.materials.set(key, entry);
    }
    return entry;
  };

  (input.receivingReports || []).forEach((rec) => {
    const dateKey = extractDateKey(rec.deliveryDate);
    if (!dateKey || coveredDates.has(dateKey)) return;
    const mat = ensureMaterial(dateKey, rec.materialName, rec.unit || "Pcs");
    mat.received += toNonNegNumber(rec.quantity);
  });

  (input.issueRecords || []).forEach((iss) => {
    const dateKey = extractDateKey(iss.issueDate);
    if (!dateKey || coveredDates.has(dateKey)) return;
    const bucket = ensureDay(dateKey);
    if (iss.siteName) bucket.sites.add(iss.siteName);
    bucket.requisitionCount += 1;
    const mat = ensureMaterial(dateKey, iss.materialName, iss.unit || "Pcs");
    mat.issued += toNonNegNumber(iss.quantity);
  });

  (input.returnRecords || []).forEach((ret) => {
    const dateKey = extractDateKey(ret.returnDate);
    if (!dateKey || coveredDates.has(dateKey)) return;
    const bucket = ensureDay(dateKey);
    bucket.returnCount += 1;
    const mat = ensureMaterial(dateKey, ret.materialName, "Pcs");
    const qty = toNonNegNumber(ret.quantity);
    if (
      ret.condition === "Damaged" ||
      ret.condition === "Scrap" ||
      ret.condition === "Needs Repair"
    ) {
      mat.damaged += qty;
    } else {
      mat.returned += qty;
    }
  });

  (input.dailyRequisitions || []).forEach((req) => {
    const dateKey = extractDateKey(req.date);
    if (!dateKey || coveredDates.has(dateKey)) return;
    const isIssuedOrActive =
      req.quantityIssued > 0 ||
      req.status === "Issued" ||
      req.status === "Approved" ||
      req.status === "Partially Approved";
    if (!isIssuedOrActive) return;

    const bucket = ensureDay(dateKey);
    if (req.siteName) bucket.sites.add(req.siteName);
    bucket.requisitionCount += 1;

    const pins = toNonNegNumber(req.pinsQty);
    const wedges = toNonNegNumber(req.wedgesQty);
    const tieRods = toNonNegNumber(req.tieRodsQty);
    const conduits = toNonNegNumber(req.conduitsQty);

    if (pins > 0) ensureMaterial(dateKey, "Pins (ፒን 16mm)", "Pcs").issued += pins;
    if (wedges > 0) ensureMaterial(dateKey, "Wedges (ዌጅ Standard)", "Pcs").issued += wedges;
    if (tieRods > 0) ensureMaterial(dateKey, "Tie Rods (ታይሮድ 1.5m)", "Pcs").issued += tieRods;
    if (conduits > 0) ensureMaterial(dateKey, "Conduits (ኮንድት PVC)", "Pcs").issued += conduits;

    if (pins === 0 && wedges === 0 && tieRods === 0 && conduits === 0 && req.quantityIssued > 0) {
      ensureMaterial(dateKey, req.materialName, req.unit || "Pcs").issued += toNonNegNumber(
        req.quantityIssued
      );
    }
  });

  (input.dailyReturnReports || []).forEach((ret) => {
    const dateKey = extractDateKey(ret.date);
    if (!dateKey || coveredDates.has(dateKey)) return;
    const bucket = ensureDay(dateKey);
    if (ret.siteName) bucket.sites.add(ret.siteName);
    bucket.returnCount += 1;

    const applyAcc = (
      name: string,
      returnedVal: number,
      lostVal: number,
      damagedVal: number
    ) => {
      const r = toNonNegNumber(returnedVal);
      const l = toNonNegNumber(lostVal);
      const d = toNonNegNumber(damagedVal);
      if (r + l + d === 0) return;
      const mat = ensureMaterial(dateKey, name, "Pcs");
      mat.returned += r;
      mat.lost += l;
      mat.damaged += d;
    };

    applyAcc("Pins (ፒን 16mm)", ret.pinsReturned, ret.pinsLost, ret.pinsDamaged);
    applyAcc("Wedges (ዌጅ Standard)", ret.wedgesReturned, ret.wedgesLost, ret.wedgesDamaged);
    applyAcc("Tie Rods (ታይሮድ 1.5m)", ret.tieRodsReturned, ret.tieRodsLost, ret.tieRodsDamaged);
    applyAcc("Conduits (ኮንድት PVC)", ret.conduitsReturned, ret.conduitsLost, ret.conduitsDamaged);
  });

  const sortedLiveDates = Array.from(dayBuckets.keys()).sort((a, b) =>
    a.localeCompare(b)
  );

  // Determine opening/closing per (date, material) consistently:
  // - If material exists in storeItems, anchor latest live date's closing stock to storeItems.availableStock
  //   and walk backwards across earlier live dates so Opening + Received - Issued + Returned = Closing.
  // - Otherwise walk forward from baselineClosingByMaterial (or issued shortfall).
  const latestDateByMaterial = new Map<string, string>();
  sortedLiveDates.forEach((dateKey) => {
    const bucket = dayBuckets.get(dateKey)!;
    bucket.materials.forEach((_, matKey) => {
      latestDateByMaterial.set(matKey, dateKey);
    });
  });

  // Walk backwards per store-tracked material to assign opening/closing for each date
  const computedStockByDateMat = new Map<
    string,
    { openingStock: number; closingStock: number }
  >();

  const storeAnchorClosing = new Map<string, number>();
  (input.storeItems || []).forEach((item) => {
    storeAnchorClosing.set(
      item.name.trim().toLowerCase(),
      toNonNegNumber(item.availableStock)
    );
  });

  // Collect all unique materials across live dates
  const datesPerMaterial = new Map<string, string[]>();
  sortedLiveDates.forEach((dateKey) => {
    const bucket = dayBuckets.get(dateKey)!;
    bucket.materials.forEach((_, matKey) => {
      const list = datesPerMaterial.get(matKey) || [];
      list.push(dateKey);
      datesPerMaterial.set(matKey, list);
    });
  });

  datesPerMaterial.forEach((dates, matKey) => {
    const storeItem = (input.storeItems || []).find(
      (i) => i.name.trim().toLowerCase() === matKey
    );
    if (storeItem) {
      let rollingClosing = toNonNegNumber(storeItem.availableStock);
      for (let i = dates.length - 1; i >= 0; i--) {
        const d = dates[i];
        const m = dayBuckets.get(d)!.materials.get(matKey)!;
        const openingStock = Math.max(
          0,
          roundQty(rollingClosing - m.received + m.issued - m.returned)
        );
        const closingStock = computeMaterialClosingStock({
          openingStock,
          received: m.received,
          issued: m.issued,
          returned: m.returned,
        });
        computedStockByDateMat.set(`${d}::${matKey}`, {
          openingStock,
          closingStock,
        });
        rollingClosing = openingStock;
      }
    } else {
      let rollingOpening = baselineClosingByMaterial.get(matKey) ?? 0;
      for (let i = 0; i < dates.length; i++) {
        const d = dates[i];
        const m = dayBuckets.get(d)!.materials.get(matKey)!;
        const minimumOpening = Math.max(0, roundQty(m.issued - m.received));
        const openingStock = Math.max(rollingOpening, minimumOpening);
        const closingStock = computeMaterialClosingStock({
          openingStock,
          received: m.received,
          issued: m.issued,
          returned: m.returned,
        });
        computedStockByDateMat.set(`${d}::${matKey}`, {
          openingStock,
          closingStock,
        });
        rollingOpening = closingStock;
      }
    }
  });

  const liveReports: DailyConsolidatedReport[] = sortedLiveDates
    .filter((d) => dayBuckets.get(d)!.materials.size > 0)
    .map((dateKey) => {
      const bucket = dayBuckets.get(dateKey)!;
      const materialSummaries = Array.from(bucket.materials.entries()).map(
        ([matKey, m]) => {
          const stock = computedStockByDateMat.get(`${dateKey}::${matKey}`) || {
            openingStock: 0,
            closingStock: computeMaterialClosingStock({
              openingStock: 0,
              received: m.received,
              issued: m.issued,
              returned: m.returned,
            }),
          };
          return {
            materialName: m.materialName,
            openingStock: stock.openingStock,
            received: roundQty(m.received),
            issued: roundQty(m.issued),
            returned: roundQty(m.returned),
            lost: roundQty(m.lost),
            damaged: roundQty(m.damaged),
            closingStock: stock.closingStock,
            unit: m.unit,
          };
        }
      );

      let totalLossValueETB = 0;
      let totalDamageValueETB = 0;
      materialSummaries.forEach((row) => {
        const item = matchStoreItem(row.materialName, input.storeItems || []);
        const unitCost =
          item?.unitCost ||
          DEFAULT_ACCESSORY_UNIT_COST_ETB[row.materialName] ||
          400;
        totalLossValueETB += row.lost * unitCost;
        totalDamageValueETB += row.damaged * unitCost;
      });

      const siteList = Array.from(bucket.sites);
      const siteName =
        siteList.length === 1
          ? siteList[0]
          : siteList.length > 1
            ? siteList.join(", ")
            : "Bole Heights Phase I";

      return reconcileDailyConsolidatedReport({
        id: `DCR-${dateKey.replace(/-/g, "")}-LIVE`,
        date: dateKey,
        siteName,
        projectName: "Live Site Store Activity",
        siteStoreOwner: "Site Storekeeper",
        totalRequisitions: bucket.requisitionCount,
        totalReturns: bucket.returnCount,
        totalItemsIssued: 0,
        totalItemsReturned: 0,
        totalItemsLost: 0,
        totalItemsDamaged: 0,
        totalLossValueETB: Math.round(totalLossValueETB),
        totalDamageValueETB: Math.round(totalDamageValueETB),
        sentToWarehouseAt: `${dateKey} 18:00`,
        sentToHeadOfficeAt: `${dateKey} 18:00`,
        syncStatus: "Auto-Synced to HQ & Warehouse",
        materialSummaries,
        blockSummaries: [],
      });
    });

  return [...liveReports, ...reconciledExisting].sort((a, b) =>
    b.date.localeCompare(a.date)
  );
}

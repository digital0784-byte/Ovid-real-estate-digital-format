import { describe, expect, it } from "vitest";
import {
  buildDailyConsolidatedReports,
  computeMaterialClosingStock,
  reconcileDailyConsolidatedReport,
} from "../services/dailyConsolidatedReportService";
import type { DailyConsolidatedReport } from "../components/StoreOwnerApp";

const baseReportFixture: DailyConsolidatedReport = {
  id: "DCR-FIXTURE-01",
  date: "2026-12-16",
  siteName: "Bole Heights Phase I",
  projectName: "Bole Heights",
  siteStoreOwner: "Storekeeper",
  totalRequisitions: 2,
  totalReturns: 1,
  totalItemsIssued: 400,
  totalItemsReturned: 382,
  totalItemsLost: 13,
  totalItemsDamaged: 5,
  totalLossValueETB: 0,
  totalDamageValueETB: 0,
  sentToWarehouseAt: "2026-12-16 18:00",
  sentToHeadOfficeAt: "2026-12-16 18:05",
  syncStatus: "Auto-Synced to HQ & Warehouse",
  blockSummaries: [],
  materialSummaries: [
    {
      materialName: "Pins (ፒን 16mm)",
      openingStock: 500,
      received: 200,
      issued: 150,
      returned: 142,
      lost: 5,
      damaged: 3,
      closingStock: 692,
      unit: "Pcs",
    },
    {
      materialName: "Wedges (ዌጅ Standard)",
      openingStock: 800,
      received: 300,
      issued: 250,
      returned: 240,
      lost: 8,
      damaged: 2,
      closingStock: 1090,
      unit: "Pcs",
    },
    {
      materialName: "Dangote OPC 42.5N Cement",
      openingStock: 1000,
      received: 100,
      issued: 50,
      returned: 0,
      lost: 0,
      damaged: 0,
      closingStock: 1050,
      unit: "Bags",
    },
  ],
};

describe("dailyConsolidatedReportService", () => {
  it("computes closing stock as Opening + Received - Issued + Returned", () => {
    expect(
      computeMaterialClosingStock({
        openingStock: 500,
        received: 200,
        issued: 150,
        returned: 142,
      })
    ).toBe(692);

    expect(
      computeMaterialClosingStock({
        openingStock: 10,
        received: 0,
        issued: 25,
        returned: 0,
      })
    ).toBe(0);
  });

  it("reconciles stale report closingStock and summary totals accurately", () => {
    const stale = {
      ...baseReportFixture,
      totalItemsIssued: 1450,
      totalItemsReturned: 1395,
      totalItemsLost: 35,
      totalItemsDamaged: 20,
      materialSummaries: [
        {
          materialName: "Pins (ፒን 16mm)",
          openingStock: 500,
          received: 200,
          issued: 150,
          returned: 142,
          lost: 5,
          damaged: 3,
          closingStock: 490,
          unit: "Pcs",
        },
        {
          materialName: "Wedges (ዌጅ Standard)",
          openingStock: 800,
          received: 300,
          issued: 250,
          returned: 240,
          lost: 8,
          damaged: 2,
          closingStock: 840,
          unit: "Pcs",
        },
      ],
    };

    const reconciled = reconcileDailyConsolidatedReport(stale);
    expect(reconciled.materialSummaries[0].closingStock).toBe(692);
    expect(reconciled.materialSummaries[1].closingStock).toBe(1090);
    expect(reconciled.totalItemsIssued).toBe(400);
    expect(reconciled.totalItemsReturned).toBe(382);
    expect(reconciled.totalItemsLost).toBe(13);
    expect(reconciled.totalItemsDamaged).toBe(5);
  });

  it("builds live daily reports from real store movements while keeping math consistent", () => {
    const reports = buildDailyConsolidatedReports({
      existingReports: [baseReportFixture],
      storeItems: [
        {
          id: "MAT-001",
          category: "Cement",
          name: "Dangote OPC 42.5N Cement",
          code: "CEM-OPC-50",
          dimensions: "50kg Bag",
          unit: "Bags",
          unitCost: 950,
          totalStock: 1400,
          availableStock: 1200,
          reservedStock: 150,
          minThreshold: 300,
          warehouseLocation: "Store Shed A1",
          status: "In Stock",
        },
      ],
      receivingReports: [
        {
          id: "REC-NEW-1",
          materialName: "Dangote OPC 42.5N Cement",
          materialType: "Cement",
          dimensions: "50kg Bag",
          quantity: 200,
          unit: "Bags",
          source: "Warehouse",
          batchNumber: "B-1",
          bundleNumber: "BN-1",
          serialNumber: "N/A",
          qrCode: "QR-1",
          deliveryDate: "2026-12-17 09:00",
          driverName: "Abebe",
          truckPlate: "ET-3-10001",
          gpsLocation: "9.01° N",
          receivedBy: "Storekeeper",
          signatureSigned: true,
          photoUploaded: true,
        },
      ],
      issueRecords: [
        {
          id: "ISS-NEW-1",
          receiverName: "Kebede",
          receiverRole: "Supervisor",
          department: "Civil",
          siteName: "Bole Heights Phase I",
          building: "Bldg A",
          floor: "Floor 3",
          zone: "Zone 1",
          materialName: "Dangote OPC 42.5N Cement",
          quantity: 50,
          unit: "Bags",
          issueDate: "2026-12-17 10:30",
          qrScanned: true,
          gpsLocation: "9.01° N",
          signatureSigned: true,
        },
      ],
      returnRecords: [],
      dailyRequisitions: [],
      dailyReturnReports: [
        {
          id: "RET-NEW-1",
          requisitionId: "REQ-NEW-1",
          date: "2026-12-17",
          siteName: "Bole Heights Phase I",
          blockNumber: "Block A",
          floorNumber: "Floor 3",
          gangChiefName: "Gang Chief",
          siteStoreOwnerName: "Storekeeper",
          status: "With Damage",
          pinsReturned: 90,
          pinsLost: 4,
          pinsDamaged: 2,
          wedgesReturned: 0,
          wedgesLost: 0,
          wedgesDamaged: 0,
          tieRodsReturned: 0,
          tieRodsLost: 0,
          tieRodsDamaged: 0,
          conduitsReturned: 0,
          conduitsLost: 0,
          conduitsDamaged: 0,
          damageDescription: "Bent pins",
          photoUploaded: false,
          gangChiefSigned: true,
          storeOwnerSigned: true,
          returnedAt: "05:30 PM",
        },
      ],
    });

    expect(reports.length).toBeGreaterThanOrEqual(2);
    expect(reports[0].date).toBe("2026-12-17");

    const cementRow = reports[0].materialSummaries.find((m) =>
      m.materialName.includes("Cement")
    );
    expect(cementRow).toBeDefined();
    expect(cementRow!.openingStock).toBe(1050);
    expect(cementRow!.received).toBe(200);
    expect(cementRow!.issued).toBe(50);
    expect(cementRow!.closingStock).toBe(1200);
    expect(
      cementRow!.openingStock +
        cementRow!.received -
        cementRow!.issued +
        cementRow!.returned
    ).toBe(cementRow!.closingStock);

    const pinsRow = reports[0].materialSummaries.find((m) =>
      m.materialName.includes("Pins")
    );
    expect(pinsRow).toBeDefined();
    expect(pinsRow!.openingStock).toBe(692);
    expect(pinsRow!.returned).toBe(90);
    expect(pinsRow!.lost).toBe(4);
    expect(pinsRow!.damaged).toBe(2);
    expect(pinsRow!.closingStock).toBe(782);
  });
});

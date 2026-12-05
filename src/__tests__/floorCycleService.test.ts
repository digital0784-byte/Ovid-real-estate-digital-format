import { describe, it, expect } from "vitest";
import {
  buildFloorCycleReport,
  daysBetween,
  DEFAULT_FLOOR_CYCLE_SETTINGS,
  floorCycleRowsToCsv,
  parseFloor,
} from "../services/floorCycleService";
import { PanelTraceabilityMovement } from "../types";

const makeMovement = (
  overrides: Partial<PanelTraceabilityMovement>
): PanelTraceabilityMovement => ({
  movementId: overrides.movementId || `MOV-${Math.random().toString(36).slice(2)}`,
  panelId: overrides.panelId || "PANEL-1",
  serialNumber: overrides.serialNumber || "AL-001",
  panelCode: overrides.panelCode || "IWP-1200-600",
  action: overrides.action || "INSTALL",
  fromLocation: overrides.fromLocation || "Store",
  toLocation: overrides.toLocation || "Building A → Floor 1",
  siteId: overrides.siteId,
  projectId: overrides.projectId ?? "PRJ-001",
  buildingId: overrides.buildingId,
  floorId: overrides.floorId,
  zoneId: overrides.zoneId,
  assignedTeamLeaderId: overrides.assignedTeamLeaderId,
  userId: overrides.userId || "USER-1",
  userName: overrides.userName || "Kassahun",
  userRole: overrides.userRole || "Team Leader",
  timestamp: overrides.timestamp || "2026-10-01T08:00:00Z",
  reason: overrides.reason || "Cycle test",
  conditionBefore: "GOOD",
  conditionAfter: "GOOD",
  statusBefore: "ASSIGNED",
  statusAfter: "INSTALLED",
});

describe("floorCycleService", () => {
  it("parses English, ordinal, basement, ground, roof, Amharic, and unparseable floors", () => {
    expect(parseFloor("3")).toEqual({ order: 3, label: "Floor 3" });
    expect(parseFloor("F3")).toEqual({ order: 3, label: "Floor 3" });
    expect(parseFloor("F03")).toEqual({ order: 3, label: "Floor 3" });
    expect(parseFloor("Floor 3")).toEqual({ order: 3, label: "Floor 3" });
    expect(parseFloor("3rd")).toEqual({ order: 3, label: "Floor 3" });
    expect(parseFloor("G")).toEqual({ order: 0, label: "Ground" });
    expect(parseFloor("Ground")).toEqual({ order: 0, label: "Ground" });
    expect(parseFloor("GF")).toEqual({ order: 0, label: "Ground" });
    expect(parseFloor("B1")).toEqual({ order: -1, label: "B1" });
    expect(parseFloor("Basement 1")).toEqual({ order: -1, label: "B1" });
    expect(parseFloor("Roof")).toEqual({ order: 999, label: "Roof" });
    expect(parseFloor("ወለል 3")).toEqual({ order: 3, label: "Floor 3" });
    expect(parseFloor("3ኛ ወለል")).toEqual({ order: 3, label: "Floor 3" });
    expect(parseFloor("መሬት")).toEqual({ order: 0, label: "Ground" });
    expect(parseFloor("ጣሪያ")).toEqual({ order: 999, label: "Roof" });

    const garbage = parseFloor("Mezzanine Wing");
    expect(Number.isNaN(garbage.order)).toBe(true);
    expect(garbage.label).toBe("Mezzanine Wing");
  });

  it("computes simple 7.0-day completed floor cycle across multiple panels", () => {
    const movements: PanelTraceabilityMovement[] = [
      makeMovement({
        panelId: "P1",
        action: "INSTALL",
        buildingId: "Tower A",
        floorId: "F3",
        timestamp: "2026-10-01T08:00:00Z",
      }),
      makeMovement({
        panelId: "P2",
        action: "INSTALL",
        buildingId: "Tower A",
        floorId: "Floor 3",
        timestamp: "2026-10-01T12:00:00Z",
      }),
      makeMovement({
        panelId: "P1",
        action: "DISASSEMBLE",
        buildingId: "Tower A",
        floorId: "3rd",
        timestamp: "2026-10-06T08:00:00Z",
      }),
      makeMovement({
        panelId: "P2",
        action: "DISASSEMBLE",
        buildingId: "Tower A",
        floorId: "3",
        timestamp: "2026-10-08T08:00:00Z",
      }),
    ];

    const report = buildFloorCycleReport(movements, DEFAULT_FLOOR_CYCLE_SETTINGS);
    expect(report.rows).toHaveLength(1);
    const row = report.rows[0];
    expect(row.status).toBe("COMPLETED");
    expect(row.panels).toBe(2);
    expect(row.floorLabel).toBe("Floor 3");
    expect(row.floorOrder).toBe(3);
    expect(row.days).toBe(7.0);
    expect(row.performance).toBe("ON_TARGET");
    expect(report.summary.averageDays).toBe(7.0);
    expect(report.summary.onTargetPercent).toBe(100);
    expect(report.summary.savedDaysVsBaseline).toBe(14.0);
  });

  it("marks floor IN_PROGRESS with live elapsed days when not all panels are stripped", () => {
    const movements: PanelTraceabilityMovement[] = [
      makeMovement({
        panelId: "P1",
        action: "INSTALL",
        buildingId: "Tower A",
        floorId: "Floor 4",
        timestamp: "2026-10-01T08:00:00Z",
      }),
      makeMovement({
        panelId: "P2",
        action: "INSTALL",
        buildingId: "Tower A",
        floorId: "Floor 4",
        timestamp: "2026-10-01T10:00:00Z",
      }),
      makeMovement({
        panelId: "P1",
        action: "DISASSEMBLE",
        buildingId: "Tower A",
        floorId: "Floor 4",
        timestamp: "2026-10-05T08:00:00Z",
      }),
    ];

    const now = new Date("2026-10-12T08:00:00Z"); // 11 days (> warnDays 9)
    const report = buildFloorCycleReport(movements, DEFAULT_FLOOR_CYCLE_SETTINGS, now);
    expect(report.rows).toHaveLength(1);
    expect(report.rows[0].status).toBe("IN_PROGRESS");
    expect(report.rows[0].completedAt).toBeUndefined();
    expect(report.rows[0].days).toBe(11.0);
    expect(report.rows[0].performance).toBe("OVER");
    expect(report.summary.inProgressCount).toBe(1);
    expect(report.summary.completedCount).toBe(0);
    expect(report.summary.averageDays).toBeNull();
  });

  it("treats re-installed panel after strip (rework) as IN_PROGRESS until stripped again", () => {
    const movements: PanelTraceabilityMovement[] = [
      makeMovement({
        panelId: "P1",
        action: "INSTALL",
        buildingId: "Bldg 1",
        floorId: "Floor 2",
        timestamp: "2026-10-01T08:00:00Z",
      }),
      makeMovement({
        panelId: "P1",
        action: "DISASSEMBLE",
        buildingId: "Bldg 1",
        floorId: "Floor 2",
        timestamp: "2026-10-04T08:00:00Z",
      }),
      makeMovement({
        panelId: "P1",
        action: "INSTALL",
        buildingId: "Bldg 1",
        floorId: "Floor 2",
        timestamp: "2026-10-05T08:00:00Z",
      }),
    ];

    const now = new Date("2026-10-07T08:00:00Z");
    const report = buildFloorCycleReport(movements, DEFAULT_FLOOR_CYCLE_SETTINGS, now);
    expect(report.rows[0].status).toBe("IN_PROGRESS");
    expect(report.rows[0].days).toBe(6.0);
  });

  it("marks completedAt < startedAt as DATA_ERROR, excludes from averages, and counts negativeDuration", () => {
    const movements: PanelTraceabilityMovement[] = [
      makeMovement({
        panelId: "P-ERR",
        action: "INSTALL",
        buildingId: "Tower A",
        floorId: "Floor 1",
        timestamp: "2026-10-10T08:00:00Z",
      }),
      makeMovement({
        panelId: "P-ERR",
        action: "DISASSEMBLE",
        buildingId: "Tower A",
        floorId: "Floor 1",
        timestamp: "2026-10-03T08:00:00Z",
      }),
      makeMovement({
        panelId: "P-OK",
        action: "INSTALL",
        buildingId: "Tower A",
        floorId: "Floor 2",
        timestamp: "2026-10-01T08:00:00Z",
      }),
      makeMovement({
        panelId: "P-OK",
        action: "DISASSEMBLE",
        buildingId: "Tower A",
        floorId: "Floor 2",
        timestamp: "2026-10-06T08:00:00Z",
      }),
    ];

    const report = buildFloorCycleReport(movements, DEFAULT_FLOOR_CYCLE_SETTINGS);
    const errRow = report.rows.find((r) => r.floorOrder === 1);
    expect(errRow?.status).toBe("DATA_ERROR");
    expect(errRow?.performance).toBe("N/A");
    expect(errRow?.days).toBe(0);
    expect(report.dataQuality.negativeDuration).toBe(1);
    expect(report.summary.completedCount).toBe(1);
    expect(report.summary.averageDays).toBe(5.0);
  });

  it("calculates floor-to-floor intervals across consecutive floors (6 and 7 -> avg 6.5)", () => {
    const movements: PanelTraceabilityMovement[] = [
      makeMovement({
        panelId: "P1",
        action: "INSTALL",
        buildingId: "Tower A",
        floorId: "Floor 1",
        timestamp: "2026-10-01T08:00:00Z",
      }),
      makeMovement({
        panelId: "P1",
        action: "DISASSEMBLE",
        buildingId: "Tower A",
        floorId: "Floor 1",
        timestamp: "2026-10-06T08:00:00Z",
      }),
      makeMovement({
        panelId: "P2",
        action: "INSTALL",
        buildingId: "Tower A",
        floorId: "Floor 2",
        timestamp: "2026-10-07T08:00:00Z", // +6 days from Floor 1 start
      }),
      makeMovement({
        panelId: "P2",
        action: "DISASSEMBLE",
        buildingId: "Tower A",
        floorId: "Floor 2",
        timestamp: "2026-10-12T08:00:00Z",
      }),
      makeMovement({
        panelId: "P3",
        action: "INSTALL",
        buildingId: "Tower A",
        floorId: "Floor 3",
        timestamp: "2026-10-14T08:00:00Z", // +7 days from Floor 2 start
      }),
    ];

    const report = buildFloorCycleReport(
      movements,
      DEFAULT_FLOOR_CYCLE_SETTINGS,
      new Date("2026-10-16T08:00:00Z")
    );
    expect(report.floorToFloor).toEqual([
      { buildingId: "Tower A", fromFloor: "Floor 1", toFloor: "Floor 2", days: 6 },
      { buildingId: "Tower A", fromFloor: "Floor 2", toFloor: "Floor 3", days: 7 },
    ]);
    expect(report.summary.averageFloorToFloorDays).toBe(6.5);
  });

  it("excludes Sundays when excludeSundays is true (7-day span across one Sunday -> 6 days)", () => {
    const from = new Date("2026-10-05T08:00:00Z"); // Monday
    const to = new Date("2026-10-12T08:00:00Z"); // Monday (spans Sunday Oct 11)
    expect(daysBetween(from, to, false)).toBe(7.0);
    expect(daysBetween(from, to, true)).toBe(6.0);

    const movements: PanelTraceabilityMovement[] = [
      makeMovement({
        panelId: "P1",
        action: "INSTALL",
        buildingId: "Tower A",
        floorId: "Floor 1",
        timestamp: from.toISOString(),
      }),
      makeMovement({
        panelId: "P1",
        action: "DISASSEMBLE",
        buildingId: "Tower A",
        floorId: "Floor 1",
        timestamp: to.toISOString(),
      }),
    ];

    const report = buildFloorCycleReport(movements, {
      ...DEFAULT_FLOOR_CYCLE_SETTINGS,
      excludeSundays: true,
    });
    expect(report.rows[0].days).toBe(6.0);
  });

  it("counts missing floor/building, unparseable floor, disassemble without install, and invalid timestamps without throwing", () => {
    const movements: PanelTraceabilityMovement[] = [
      makeMovement({
        panelId: "P1",
        action: "INSTALL",
        buildingId: "Tower A",
        floorId: "",
      }),
      makeMovement({
        panelId: "P2",
        action: "INSTALL",
        buildingId: "",
        floorId: "Floor 2",
      }),
      makeMovement({
        panelId: "P3",
        action: "INSTALL",
        buildingId: "Tower A",
        floorId: "SkyBridge",
      }),
      makeMovement({
        panelId: "P4",
        action: "DISASSEMBLE",
        buildingId: "Tower A",
        floorId: "Floor 5",
      }),
      makeMovement({
        panelId: "P5",
        action: "INSTALL",
        buildingId: "Tower A",
        floorId: "Floor 6",
        timestamp: "not-a-valid-date",
      }),
    ];

    const report = buildFloorCycleReport(
      movements,
      DEFAULT_FLOOR_CYCLE_SETTINGS,
      new Date("2026-10-10T08:00:00Z")
    );
    expect(report.dataQuality.missingFloor).toBe(1);
    expect(report.dataQuality.missingBuilding).toBe(1);
    expect(report.dataQuality.unparseableFloor).toBe(1);
    expect(report.dataQuality.disassembleWithoutInstall).toBe(1);
    expect(report.dataQuality.invalidTimestamp).toBe(1);

    // Unparseable floor row is kept with NaN floorOrder rather than silently dropped
    const unparseableRow = report.rows.find((r) => r.floorLabel === "SkyBridge");
    expect(unparseableRow).toBeDefined();
    expect(Number.isNaN(unparseableRow!.floorOrder)).toBe(true);
  });

  it("separates buildings and zones cleanly and respects site, building, and date filters", () => {
    const movements: PanelTraceabilityMovement[] = [
      makeMovement({
        panelId: "P1",
        siteId: "SITE-A",
        buildingId: "B1",
        floorId: "Floor 1",
        zoneId: "Zone 01",
        action: "INSTALL",
        timestamp: "2026-10-01T08:00:00Z",
      }),
      makeMovement({
        panelId: "P1",
        siteId: "SITE-A",
        buildingId: "B1",
        floorId: "Floor 1",
        zoneId: "Zone 01",
        action: "DISASSEMBLE",
        timestamp: "2026-10-06T08:00:00Z",
      }),
      makeMovement({
        panelId: "P2",
        siteId: "SITE-A",
        buildingId: "B1",
        floorId: "Floor 1",
        zoneId: "Zone 02",
        action: "INSTALL",
        timestamp: "2026-10-02T08:00:00Z",
      }),
      makeMovement({
        panelId: "P2",
        siteId: "SITE-A",
        buildingId: "B1",
        floorId: "Floor 1",
        zoneId: "Zone 02",
        action: "DISASSEMBLE",
        timestamp: "2026-10-12T08:00:00Z",
      }),
      makeMovement({
        panelId: "P3",
        siteId: "SITE-B",
        buildingId: "B2",
        floorId: "Floor 1",
        action: "INSTALL",
        timestamp: "2026-11-01T08:00:00Z",
      }),
      makeMovement({
        panelId: "P3",
        siteId: "SITE-B",
        buildingId: "B2",
        floorId: "Floor 1",
        action: "DISASSEMBLE",
        timestamp: "2026-11-05T08:00:00Z",
      }),
    ];

    const all = buildFloorCycleReport(movements, DEFAULT_FLOOR_CYCLE_SETTINGS);
    expect(all.rows).toHaveLength(3);

    const onlySiteA = buildFloorCycleReport(
      movements,
      DEFAULT_FLOOR_CYCLE_SETTINGS,
      new Date(),
      { siteId: "SITE-A", buildingId: "B1" }
    );
    expect(onlySiteA.rows).toHaveLength(2);
    expect(onlySiteA.rows.map((r) => r.zoneKey)).toEqual(["Zone 01", "Zone 02"]);

    const dateFiltered = buildFloorCycleReport(
      movements,
      DEFAULT_FLOOR_CYCLE_SETTINGS,
      new Date(),
      { from: "2026-11-01", to: "2026-11-30" }
    );
    expect(dateFiltered.rows).toHaveLength(1);
    expect(dateFiltered.rows[0].buildingId).toBe("B2");
    expect(dateFiltered.rows[0].days).toBe(4.0);
  });

  it("handles empty input gracefully with null averages and no NaN, and exports UTF-8 BOM CSV", () => {
    const empty = buildFloorCycleReport([], DEFAULT_FLOOR_CYCLE_SETTINGS);
    expect(empty.rows).toEqual([]);
    expect(empty.floorToFloor).toEqual([]);
    expect(empty.summary).toEqual({
      completedCount: 0,
      inProgressCount: 0,
      averageDays: null,
      bestDays: null,
      worstDays: null,
      averageFloorToFloorDays: null,
      onTargetPercent: null,
      savedDaysVsBaseline: null,
    });

    const csv = floorCycleRowsToCsv(empty.rows, true);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("ወለል");
  });
});

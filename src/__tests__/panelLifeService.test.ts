import { describe, it, expect } from "vitest";
import {
  DEFAULT_DESIGN_CYCLES,
  canEditDesignCycles,
  computePanelLife,
  getDesignCycles,
  getPanelCycles,
  lifeLevelColorClass,
  lifeLevelLabel,
  nextCastingCycle,
} from "../services/panelLifeService";
import {
  applyPanelRelocation,
  computeFormworkPanelRepairMetrics,
} from "../components/FormworkManagement";
import {
  AluminumFormworkPanel,
  PanelRepairRecord,
  PanelStatus,
  PanelType,
} from "../types";

describe("panelLifeService & formwork life helpers", () => {
  it("computes remaining life and level thresholds accurately across boundaries", () => {
    expect(computePanelLife(0, 100)).toEqual({
      cycles: 0,
      designCycles: 100,
      remainingCycles: 100,
      remainingPercent: 100,
      usedPercent: 0,
      level: "NEW",
    });

    // Boundary 90% -> NEW, 89% -> GOOD
    expect(computePanelLife(10, 100).remainingPercent).toBe(90);
    expect(computePanelLife(10, 100).level).toBe("NEW");
    expect(computePanelLife(11, 100).remainingPercent).toBe(89);
    expect(computePanelLife(11, 100).level).toBe("GOOD");

    // Boundary 40% -> GOOD, 39% -> WATCH
    expect(computePanelLife(60, 100).remainingPercent).toBe(40);
    expect(computePanelLife(60, 100).level).toBe("GOOD");
    expect(computePanelLife(61, 100).remainingPercent).toBe(39);
    expect(computePanelLife(61, 100).level).toBe("WATCH");

    // Boundary 20% -> WATCH, 19% -> REPLACE_SOON
    expect(computePanelLife(80, 100).remainingPercent).toBe(20);
    expect(computePanelLife(80, 100).level).toBe("WATCH");
    expect(computePanelLife(81, 100).remainingPercent).toBe(19);
    expect(computePanelLife(81, 100).level).toBe("REPLACE_SOON");

    // Boundary 1% -> REPLACE_SOON, 0% -> END_OF_LIFE
    expect(computePanelLife(99, 100).remainingPercent).toBe(1);
    expect(computePanelLife(99, 100).level).toBe("REPLACE_SOON");
    expect(computePanelLife(100, 100).remainingPercent).toBe(0);
    expect(computePanelLife(100, 100).level).toBe("END_OF_LIFE");
  });

  it("clamps cycles exceeding designCycles to 0% and falls back to 100 when designCycles invalid", () => {
    const overUsed = computePanelLife(140, 100);
    expect(overUsed.remainingCycles).toBe(0);
    expect(overUsed.remainingPercent).toBe(0);
    expect(overUsed.usedPercent).toBe(100);
    expect(overUsed.level).toBe("END_OF_LIFE");

    expect(computePanelLife(25).designCycles).toBe(DEFAULT_DESIGN_CYCLES);
    expect(computePanelLife(25, 0).designCycles).toBe(DEFAULT_DESIGN_CYCLES);
    expect(computePanelLife(25, -50).designCycles).toBe(DEFAULT_DESIGN_CYCLES);
    expect(computePanelLife(25, Number.NaN).designCycles).toBe(DEFAULT_DESIGN_CYCLES);
    expect(computePanelLife(-5, 100).cycles).toBe(0);
  });

  it("resolves designCycles with precedence: panel.maxDesignCycles > overrides > defaultCycles > 100", () => {
    const overrides = {
      "Wall Panel": 220,
      "Internal Wall Panel": 180,
    };

    expect(
      getDesignCycles({ maxDesignCycles: 150, type: "Wall Panel" }, overrides, 120)
    ).toBe(150);

    expect(
      getDesignCycles({ type: "Wall Panel" }, overrides, 120)
    ).toBe(220);

    expect(
      getDesignCycles({ panelType: "internal wall panel" }, overrides, 120)
    ).toBe(180);

    expect(
      getDesignCycles({ panelCategory: "Slab Panel" }, overrides, 120)
    ).toBe(120);

    expect(getDesignCycles({}, undefined, undefined)).toBe(100);
  });

  it("increments cycles safely via nextCastingCycle and backfills legacy usageCount via getPanelCycles", () => {
    expect(nextCastingCycle(undefined)).toBe(1);
    expect(nextCastingCycle(0)).toBe(1);
    expect(nextCastingCycle(41)).toBe(42);

    expect(getPanelCycles({ castingCyclesCount: 18, usageCount: 5 })).toBe(18);
    expect(getPanelCycles({ usageCount: 12 })).toBe(12);
    expect(getPanelCycles({})).toBe(0);
  });

  it("provides bilingual labels, color classes, and strict editor role gating", () => {
    expect(lifeLevelLabel("NEW", false)).toBe("New");
    expect(lifeLevelLabel("END_OF_LIFE", true)).toContain("የአገልግሎት ጊዜው አልቋል");
    expect(lifeLevelColorClass("END_OF_LIFE")).toContain("red");

    expect(canEditDesignCycles("Warehouse Manager")).toBe(true);
    expect(canEditDesignCycles("Site Manager")).toBe(true);
    expect(canEditDesignCycles("Director")).toBe(true);
    expect(canEditDesignCycles("Super Admin")).toBe(true);
    expect(canEditDesignCycles("Head Office")).toBe(false);
    expect(canEditDesignCycles("Accountant")).toBe(false);
    expect(canEditDesignCycles(undefined)).toBe(false);
  });

  it("does NOT increment usageCount or castingCyclesCount during panel relocation (even to heights/saris)", () => {
    const basePanel: AluminumFormworkPanel = {
      id: "P-100",
      serialNumber: "SN-P-100",
      bundleNumber: "BND-01",
      size: "600x2400",
      dimensions: "600x2400mm",
      type: PanelType.WALL,
      quantity: 1,
      status: PanelStatus.ACTIVE,
      location: "Central Warehouse A",
      zone: "Zone 1",
      usageCount: 14,
      castingCyclesCount: 14,
      remainingUsefulLifePercent: 86,
      createdAt: "2026-10-01T00:00:00Z",
    };

    const movedToHeights = applyPanelRelocation(
      basePanel,
      "Bole Heights Tower A",
      "Zone 2"
    );
    expect(movedToHeights.usageCount).toBe(14);
    expect(movedToHeights.castingCyclesCount).toBe(14);
    expect(movedToHeights.status).toBe(PanelStatus.IN_USE);
    expect(movedToHeights.location).toBe("Bole Heights Tower A");

    const movedToSaris = applyPanelRelocation(
      basePanel,
      "Saris Site Store",
      "Zone 3"
    );
    expect(movedToSaris.usageCount).toBe(14);
    expect(movedToSaris.castingCyclesCount).toBe(14);
    expect(movedToSaris.status).toBe(PanelStatus.IN_USE);

    const movedToRepair = applyPanelRelocation(
      basePanel,
      "Central Repair Yard",
      "Workshop"
    );
    expect(movedToRepair.usageCount).toBe(14);
    expect(movedToRepair.status).toBe(PanelStatus.UNDER_REPAIR);
  });

  it("computes formwork maintenanceCount and totalRepairCost from PanelRepairRecord[]", () => {
    const records: PanelRepairRecord[] = [
      {
        id: "REP-1",
        panelId: "P-100",
        damageReportId: "DMG-1",
        technician: "Workshop A",
        repairDetails: "Straightening",
        cost: 1200,
        repairDate: "2026-10-02",
      },
      {
        id: "REP-2",
        panelId: "P-200",
        damageReportId: "DMG-2",
        technician: "Workshop B",
        repairDetails: "Welding",
        cost: 5000,
        repairDate: "2026-10-03",
      },
      {
        id: "REP-3",
        panelId: "P-100",
        damageReportId: "DMG-3",
        technician: "Workshop A",
        repairDetails: "Weld touch-up",
        cost: 850,
        repairDate: "2026-10-04",
      },
    ];

    expect(computeFormworkPanelRepairMetrics("P-100", records)).toEqual({
      maintenanceCount: 2,
      totalRepairCost: 2050,
    });
    expect(computeFormworkPanelRepairMetrics("P-999", records)).toEqual({
      maintenanceCount: 0,
      totalRepairCost: 0,
    });
  });
});

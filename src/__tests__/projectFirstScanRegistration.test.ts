import { describe, it, expect } from "vitest";
import {
  buildPanelAndMovementLog,
  buildPanelReassignment,
  classifyScannedDuplicate,
  deriveProjectScanOptions,
  evaluateQrProjectMismatch,
  extractPanelSpecsFromQr,
} from "../services/panelScanRegistrationService";
import {
  AluminumFormworkPanel,
  MasterProjectRecord,
  PanelStatus,
  PanelType,
  ProjectZone,
  RegisteredSite,
} from "../types";

const makeExistingPanel = (
  overrides: Partial<AluminumFormworkPanel> = {}
): AluminumFormworkPanel => ({
  id: "AFP-5001",
  serialNumber: "SN-WALL-5001",
  panelName: "Wall Panel 600x2400 mm",
  bundleNumber: "BDL-01",
  size: "600x2400 mm",
  type: PanelType.WALL,
  quantity: 1,
  location: "Alpha Tower",
  building: "Block A",
  floor: 3,
  zone: "Zone A",
  status: PanelStatus.ACTIVE,
  usageCount: 42,
  castingCyclesCount: 42,
  remainingUsefulLifePercent: 79,
  maintenanceCount: 1,
  totalRepairCost: 150,
  createdAt: "2026-01-15T08:00:00.000Z",
  weight: 28.5,
  photo: "https://example.com/panel.jpg",
  ...overrides,
});

describe("Project-first scan registration & QR project ignore", () => {
  it("ignores QR project/site/location/building/zone/floor keys and stores qrProjectName only as informational", () => {
    const specs = extractPanelSpecsFromQr(
      JSON.stringify({
        serialNumber: "sn-qr-901",
        panelName: "Wall Panel 600x2400",
        panelType: "Wall Panel",
        widthMm: 600,
        heightMm: 2400,
        projectName: "Old QR Project",
        site: "Old QR Site",
        location: "Old QR Location",
        building: "Old Block Z",
        zone: "Old Zone 9",
        floor: 12,
      })
    );

    expect(specs.valid).toBe(true);
    expect(specs.qrProjectName).toBe("Old QR Project");
    // Must not carry building/zone/floor/location from QR payload
    expect(specs.floor).toBeUndefined();
    expect((specs as any).location).toBeUndefined();
    expect((specs as any).building).toBeUndefined();
    expect((specs as any).zone).toBeUndefined();
  });

  it("extracts qrProjectName from delimited payloads using site or location aliases without setting floor", () => {
    const specs = extractPanelSpecsFromQr(
      "serial=SN-DLM-44;name=Slab Panel 600x1200;type=Slab Panel;site=Legacy Site;floor=8;zone=Zone Z"
    );

    expect(specs.valid).toBe(true);
    expect(specs.qrProjectName).toBe("Legacy Site");
    expect(specs.floor).toBeUndefined();
  });

  it("uses selected session project/building/zone/floor and keeps qrProjectName informational only", () => {
    const { panel, log } = buildPanelAndMovementLog({
      serialNumber: "SN-QR-901",
      panelName: "Wall Panel 600x2400",
      type: PanelType.WALL,
      size: "600x2400 mm",
      location: "Selected Beta Residence",
      building: "Block B",
      zone: "Zone C",
      floor: 5,
      qrProjectName: "Old QR Project",
      currentUserName: "Scanner Operator",
      existingPanels: [],
      lifeSettings: { defaultCycles: 200, perType: {} },
    });

    expect(panel.location).toBe("Selected Beta Residence");
    expect(panel.building).toBe("Block B");
    expect(panel.zone).toBe("Zone C");
    expect(panel.floor).toBe(5);
    expect(panel.qrProjectName).toBe("Old QR Project");
    expect(log.toLocation).toBe("Selected Beta Residence");
    expect(log.toZone).toBe("Block B / Zone C");
  });

  it("blocks panel creation when no registered project is selected", () => {
    expect(() =>
      buildPanelAndMovementLog({
        serialNumber: "SN-BLOCK-1",
        panelName: "Wall Panel",
        type: PanelType.WALL,
        location: "   ",
        building: "Block A",
        zone: "Zone A",
        floor: 1,
        currentUserName: "Scanner Operator",
        existingPanels: [],
        lifeSettings: { defaultCycles: 200, perType: {} },
      })
    ).toThrow(/registered project/i);
  });

  it("detects QR project mismatch and ignores matching or missing QR project names", () => {
    expect(evaluateQrProjectMismatch("Old Project", "New Project")).toEqual({
      mismatched: true,
      qrProjectName: "Old Project",
      selectedProject: "New Project",
    });

    expect(evaluateQrProjectMismatch("alpha tower", "Alpha Tower")).toEqual({
      mismatched: false,
      qrProjectName: "alpha tower",
      selectedProject: "Alpha Tower",
    });

    expect(evaluateQrProjectMismatch(undefined, "Alpha Tower")).toEqual({
      mismatched: false,
      qrProjectName: undefined,
      selectedProject: "Alpha Tower",
    });
  });

  it("classifies duplicates into none, same_project, or other_project", () => {
    const existing = makeExistingPanel({ location: "Alpha Tower" });

    expect(classifyScannedDuplicate(undefined, "Alpha Tower")).toBe("none");
    expect(classifyScannedDuplicate(existing, "alpha tower")).toBe("same_project");
    expect(classifyScannedDuplicate(existing, "Beta Residence")).toBe("other_project");
  });

  it("re-assigns an existing panel from another project while preserving id, serial, cycles, and life and writing a movement log", () => {
    const existing = makeExistingPanel({
      id: "AFP-5001",
      serialNumber: "SN-WALL-5001",
      location: "Alpha Tower",
      building: "Block A",
      zone: "Zone A",
      floor: 3,
      castingCyclesCount: 42,
      remainingUsefulLifePercent: 79,
    });

    const { updatedPanel, log } = buildPanelReassignment(
      existing,
      {
        location: "Beta Residence",
        building: "Block C",
        zone: "Zone B",
        floor: 6,
        qrProjectName: "Original Factory Site",
      },
      "Kebede Scanner"
    );

    // Location fields updated
    expect(updatedPanel.location).toBe("Beta Residence");
    expect(updatedPanel.building).toBe("Block C");
    expect(updatedPanel.zone).toBe("Zone B");
    expect(updatedPanel.floor).toBe(6);
    expect(updatedPanel.qrProjectName).toBe("Original Factory Site");

    // Identity and lifecycle preserved
    expect(updatedPanel.id).toBe("AFP-5001");
    expect(updatedPanel.serialNumber).toBe("SN-WALL-5001");
    expect(updatedPanel.castingCyclesCount).toBe(42);
    expect(updatedPanel.remainingUsefulLifePercent).toBe(79);

    // Movement log written accurately
    expect(log.panelId).toBe("AFP-5001");
    expect(log.fromLocation).toBe("Alpha Tower");
    expect(log.fromZone).toBe("Block A / Zone A");
    expect(log.toLocation).toBe("Beta Residence");
    expect(log.toZone).toBe("Block C / Zone B");
    expect(log.movedBy).toBe("Kebede Scanner");
    expect(log.notes).toBe("re-assigned by scan");
  });

  it("throws when re-assigning without a selected project", () => {
    const existing = makeExistingPanel();
    expect(() =>
      buildPanelReassignment(
        existing,
        { location: "", building: "Block A", zone: "Zone A" },
        "Operator"
      )
    ).toThrow(/registered project/i);
  });

  it("derives project/building/zone dropdown options strictly from registered master data", () => {
    expect(deriveProjectScanOptions([], [], [])).toEqual([]);

    const sites: RegisteredSite[] = [
      {
        id: "site-1",
        projectName: "Bole Heights",
        location: "Addis Ababa",
        buildingsCount: 2,
        floorsCount: 2,
        zonesPerFloor: 2,
        createdAt: "2026-01-01",
      } as unknown as RegisteredSite,
    ];
    const masterProjects: MasterProjectRecord[] = [
      {
        id: "mp-1",
        name: "Kazanchis Mall",
        code: "KM-01",
        status: "Active",
      } as MasterProjectRecord,
    ];
    const zones: ProjectZone[] = [
      {
        id: "pz-1",
        building: "Kazanchis Mall Tower 1",
        block: "T1",
        tower: "Tower 1",
        floor: 4,
        zone: "Zone East",
      } as ProjectZone,
    ];

    const options = deriveProjectScanOptions(sites, masterProjects, zones);
    expect(options.map((o) => o.name)).toEqual(["Bole Heights", "Kazanchis Mall"]);

    const bole = options.find((o) => o.name === "Bole Heights")!;
    expect(bole.buildings).toEqual(["Block A", "Block B"]);
    expect(bole.zonesByBuilding["Block A"].length).toBe(4);
    expect(bole.zonesByBuilding["Block A"][0]).toEqual({
      label: "Floor 1 · Zone A",
      zone: "Zone A",
      floor: 1,
    });

    const kazanchis = options.find((o) => o.name === "Kazanchis Mall")!;
    expect(kazanchis.buildings).toContain("Kazanchis Mall Tower 1");
    expect(kazanchis.zonesByBuilding["Kazanchis Mall Tower 1"][0]).toEqual({
      label: "Floor 4 · Zone East",
      zone: "Zone East",
      floor: 4,
    });
  });
});

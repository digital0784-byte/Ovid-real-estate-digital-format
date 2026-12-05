import { PanelTraceabilityMovement } from "../types";

export interface FloorCycleSettings {
  targetDays: number;
  warnDays: number;
  baselineDays: number;
  excludeSundays: boolean;
}

export const DEFAULT_FLOOR_CYCLE_SETTINGS: FloorCycleSettings = {
  targetDays: 7,
  warnDays: 9,
  baselineDays: 21,
  excludeSundays: false,
};

export type FloorCycleStatus = "COMPLETED" | "IN_PROGRESS" | "DATA_ERROR";
export type FloorCyclePerformance = "ON_TARGET" | "WATCH" | "OVER" | "N/A";

export interface FloorCycleRow {
  key: string;
  siteId?: string;
  projectId?: string;
  buildingId: string;
  floorLabel: string;
  floorOrder: number;
  zoneKey: string;
  panels: number;
  team?: string;
  startedAt: string;
  completedAt?: string;
  days: number;
  status: FloorCycleStatus;
  performance: FloorCyclePerformance;
}

export interface FloorToFloorRow {
  buildingId: string;
  fromFloor: string;
  toFloor: string;
  days: number;
}

export interface FloorCycleDataQuality {
  missingFloor: number;
  missingBuilding: number;
  unparseableFloor: number;
  disassembleWithoutInstall: number;
  invalidTimestamp: number;
  negativeDuration: number;
}

export type FloorCycleDataQualityIssueKey = keyof FloorCycleDataQuality;

export interface FloorCycleReport {
  rows: FloorCycleRow[];
  floorToFloor: FloorToFloorRow[];
  summary: {
    completedCount: number;
    inProgressCount: number;
    averageDays: number | null;
    bestDays: number | null;
    worstDays: number | null;
    averageFloorToFloorDays: number | null;
    onTargetPercent: number | null;
    savedDaysVsBaseline: number | null;
  };
  dataQuality: FloorCycleDataQuality;
}

export interface FloorCycleFilters {
  siteId?: string;
  buildingId?: string;
  from?: string;
  to?: string;
}

const MS_PER_DAY = 86_400_000;

const round1 = (value: number): number => Math.round(value * 10) / 10;

export function parseFloor(input?: string): { order: number; label: string } {
  if (typeof input !== "string") {
    return { order: Number.NaN, label: "" };
  }
  const raw = input.trim();
  if (!raw) {
    return { order: Number.NaN, label: "" };
  }

  const normalized = raw.replace(/\s+/g, " ");
  const lower = normalized.toLowerCase();

  // Ground floor (English & Amharic)
  if (
    /^(?:g|gf|ground(?:\s*floor)?|0+|f0+|floor\s*0+|l0+|level\s*0+|መሬት|ምድር)$/.test(
      lower
    )
  ) {
    return { order: 0, label: "Ground" };
  }

  // Roof (English & Amharic)
  if (/^(?:roof|rf|rooftop|terrace|ጣሪያ)$/.test(lower)) {
    return { order: 999, label: "Roof" };
  }

  // Basement (English & Amharic)
  const basementMatch =
    lower.match(/^(?:b|bsmt|basement|ቤዝመንት|መሬት\s*ስር)\s*[-_#:]?\s*0*(\d+)$/) ||
    lower.match(/^0*(\d+)\s*(?:ኛ)?\s*(?:basement|ቤዝመንት)$/);
  if (basementMatch) {
    const n = parseInt(basementMatch[1], 10);
    if (Number.isFinite(n) && n > 0) {
      return { order: -n, label: `B${n}` };
    }
    if (n === 0) {
      return { order: 0, label: "Ground" };
    }
  }
  if (/^(?:basement|ቤዝመንት)$/.test(lower)) {
    return { order: -1, label: "B1" };
  }

  // Amharic floor labels: "ወለል 3", "3ኛ ወለል", "3ኛ"
  const amharicMatch =
    normalized.match(/^ወለል\s*[-_#:]?\s*0*(\d+)$/) ||
    normalized.match(/^0*(\d+)\s*ኛ(?:\s*ወለል)?$/);
  if (amharicMatch) {
    const n = parseInt(amharicMatch[1], 10);
    if (n === 0) return { order: 0, label: "Ground" };
    return { order: n, label: `Floor ${n}` };
  }

  // Numeric, ordinal, F-prefixed, Floor-prefixed, Level-prefixed
  const floorMatch =
    lower.match(/^0*(\d+)$/) ||
    lower.match(/^0*(\d+)(?:st|nd|rd|th)(?:\s*(?:floor|fl|flr))?$/) ||
    lower.match(/^(?:f|fl|flr|floor|l|lvl|level)\s*[-_#:]?\s*0*(\d+)$/);
  if (floorMatch) {
    const n = parseInt(floorMatch[1], 10);
    if (n === 0) return { order: 0, label: "Ground" };
    return { order: n, label: `Floor ${n}` };
  }

  // Unparseable text preserves original trimmed label and reports NaN order
  return { order: Number.NaN, label: raw };
}

export function daysBetween(
  from: Date,
  to: Date,
  excludeSundays: boolean
): number {
  const fromMs = from.getTime();
  const toMs = to.getTime();
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs) || toMs <= fromMs) {
    return 0;
  }

  if (!excludeSundays) {
    return round1((toMs - fromMs) / MS_PER_DAY);
  }

  let activeMs = 0;
  let dayStart = Date.UTC(
    from.getUTCFullYear(),
    from.getUTCMonth(),
    from.getUTCDate()
  );

  while (dayStart < toMs) {
    const dayEnd = dayStart + MS_PER_DAY;
    if (new Date(dayStart).getUTCDay() !== 0) {
      const segStart = Math.max(fromMs, dayStart);
      const segEnd = Math.min(toMs, dayEnd);
      if (segEnd > segStart) {
        activeMs += segEnd - segStart;
      }
    }
    dayStart = dayEnd;
  }

  return round1(activeMs / MS_PER_DAY);
}

const parseFilterBoundMs = (value?: string, endOfDay = false): number | null => {
  if (!value || !value.trim()) return null;
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const iso = `${trimmed}${endOfDay ? "T23:59:59.999Z" : "T00:00:00.000Z"}`;
    const parsed = Date.parse(iso);
    return Number.isFinite(parsed) ? parsed : null;
  }
  const parsed = Date.parse(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
};

const resolveSiteKey = (m: PanelTraceabilityMovement): string =>
  (m.siteId || m.projectId || "").trim();

const classifyPerformance = (
  days: number,
  status: FloorCycleStatus,
  settings: FloorCycleSettings
): FloorCyclePerformance => {
  if (status === "DATA_ERROR") return "N/A";
  if (days <= settings.targetDays) return "ON_TARGET";
  if (days <= settings.warnDays) return "WATCH";
  return "OVER";
};

interface EvaluatedReport {
  report: FloorCycleReport;
  issueMovements: Record<FloorCycleDataQualityIssueKey, PanelTraceabilityMovement[]>;
}

function evaluateFloorCycle(
  movements: PanelTraceabilityMovement[],
  rawSettings: FloorCycleSettings = DEFAULT_FLOOR_CYCLE_SETTINGS,
  now: Date = new Date(),
  filters?: FloorCycleFilters
): EvaluatedReport {
  const settings: FloorCycleSettings = {
    targetDays:
      typeof rawSettings?.targetDays === "number" &&
      Number.isFinite(rawSettings.targetDays) &&
      rawSettings.targetDays > 0
        ? rawSettings.targetDays
        : DEFAULT_FLOOR_CYCLE_SETTINGS.targetDays,
    warnDays:
      typeof rawSettings?.warnDays === "number" &&
      Number.isFinite(rawSettings.warnDays) &&
      rawSettings.warnDays > 0
        ? rawSettings.warnDays
        : DEFAULT_FLOOR_CYCLE_SETTINGS.warnDays,
    baselineDays:
      typeof rawSettings?.baselineDays === "number" &&
      Number.isFinite(rawSettings.baselineDays) &&
      rawSettings.baselineDays > 0
        ? rawSettings.baselineDays
        : DEFAULT_FLOOR_CYCLE_SETTINGS.baselineDays,
    excludeSundays: Boolean(rawSettings?.excludeSundays),
  };

  const siteFilter =
    filters?.siteId && filters.siteId !== "ALL" ? filters.siteId.trim() : "";
  const buildingFilter =
    filters?.buildingId && filters.buildingId !== "ALL"
      ? filters.buildingId.trim()
      : "";
  const fromMs = parseFilterBoundMs(filters?.from, false);
  const toMs = parseFilterBoundMs(filters?.to, true);

  const dataQuality: FloorCycleDataQuality = {
    missingFloor: 0,
    missingBuilding: 0,
    unparseableFloor: 0,
    disassembleWithoutInstall: 0,
    invalidTimestamp: 0,
    negativeDuration: 0,
  };

  const issueMovements: Record<
    FloorCycleDataQualityIssueKey,
    PanelTraceabilityMovement[]
  > = {
    missingFloor: [],
    missingBuilding: [],
    unparseableFloor: [],
    disassembleWithoutInstall: [],
    invalidTimestamp: [],
    negativeDuration: [],
  };

  interface ValidEvent {
    movement: PanelTraceabilityMovement;
    ms: number;
    index: number;
    siteKey: string;
    buildingId: string;
    floorLabel: string;
    floorOrder: number;
    zoneKey: string;
  }

  const groups = new Map<string, ValidEvent[]>();

  movements.forEach((m, index) => {
    if (!m) return;
    const siteKey = resolveSiteKey(m);
    const buildingId = (m.buildingId || "").trim();

    if (siteFilter && siteKey !== siteFilter) return;
    if (buildingFilter && buildingId !== buildingFilter) return;

    const ms =
      typeof m.timestamp === "string" && m.timestamp.trim() !== ""
        ? Date.parse(m.timestamp)
        : Number.NaN;

    if (!Number.isFinite(ms)) {
      dataQuality.invalidTimestamp += 1;
      issueMovements.invalidTimestamp.push(m);
      return;
    }

    if (fromMs !== null && ms < fromMs) return;
    if (toMs !== null && ms > toMs) return;

    if (m.action !== "INSTALL" && m.action !== "DISASSEMBLE") return;

    const rawFloor = (m.floorId || "").trim();
    const parsedFloor = parseFloor(rawFloor);

    let hasStructuralMissing = false;
    if (!buildingId) {
      dataQuality.missingBuilding += 1;
      issueMovements.missingBuilding.push(m);
      hasStructuralMissing = true;
    }
    if (!rawFloor) {
      dataQuality.missingFloor += 1;
      issueMovements.missingFloor.push(m);
      hasStructuralMissing = true;
    } else if (Number.isNaN(parsedFloor.order)) {
      dataQuality.unparseableFloor += 1;
      issueMovements.unparseableFloor.push(m);
    }

    if (hasStructuralMissing) {
      return;
    }

    const zoneKey = (m.zoneId || "").trim();
    const key = `${siteKey}|${buildingId}|${parsedFloor.label}|${zoneKey}`;
    const list = groups.get(key);
    const ev: ValidEvent = {
      movement: m,
      ms,
      index,
      siteKey,
      buildingId,
      floorLabel: parsedFloor.label,
      floorOrder: parsedFloor.order,
      zoneKey,
    };
    if (list) {
      list.push(ev);
    } else {
      groups.set(key, [ev]);
    }
  });

  const rows: FloorCycleRow[] = [];

  groups.forEach((events, key) => {
    const installs = events
      .filter((e) => e.movement.action === "INSTALL")
      .sort((a, b) => a.ms - b.ms || a.index - b.index);
    const disassembles = events
      .filter((e) => e.movement.action === "DISASSEMBLE")
      .sort((a, b) => a.ms - b.ms || a.index - b.index);

    const installedPanelIds = new Set(installs.map((e) => e.movement.panelId));

    // Check for DISASSEMBLE without any matching INSTALL on this key
    for (const d of disassembles) {
      if (!installedPanelIds.has(d.movement.panelId)) {
        dataQuality.disassembleWithoutInstall += 1;
        issueMovements.disassembleWithoutInstall.push(d.movement);
      }
    }

    if (installs.length === 0) {
      return;
    }

    const firstInstall = installs[0];
    const startedAt = firstInstall.movement.timestamp;
    const startMs = firstInstall.ms;

    // Per-panel lifecycle check
    const panelFirstInstall = new Map<string, number>();
    const panelLastInstall = new Map<string, number>();
    const panelLastDisassemble = new Map<string, ValidEvent>();

    for (const inst of installs) {
      const pid = inst.movement.panelId;
      if (!panelFirstInstall.has(pid)) {
        panelFirstInstall.set(pid, inst.ms);
      }
      panelLastInstall.set(pid, inst.ms);
    }

    for (const dis of disassembles) {
      const pid = dis.movement.panelId;
      if (installedPanelIds.has(pid)) {
        panelLastDisassemble.set(pid, dis);
      }
    }

    let hasNegativeDuration = false;
    let allStripped = true;
    let latestMatchingDisassemble: ValidEvent | null = null;

    for (const pid of installedPanelIds) {
      const firstInstMs = panelFirstInstall.get(pid)!;
      const lastInstMs = panelLastInstall.get(pid)!;
      const lastDis = panelLastDisassemble.get(pid);

      if (!lastDis) {
        allStripped = false;
        continue;
      }

      if (lastDis.ms < firstInstMs) {
        hasNegativeDuration = true;
      } else if (lastInstMs > lastDis.ms) {
        // Re-installed on the same key after being stripped -> in progress again
        allStripped = false;
      }

      if (!latestMatchingDisassemble || lastDis.ms > latestMatchingDisassemble.ms) {
        latestMatchingDisassemble = lastDis;
      }
    }

    const team =
      installs
        .map(
          (e) =>
            (e.movement.assignedTeamLeaderId || e.movement.userName || "").trim()
        )
        .find((v) => v.length > 0) || undefined;

    let status: FloorCycleStatus;
    let completedAt: string | undefined;
    let days: number;

    if (
      hasNegativeDuration ||
      (allStripped &&
        latestMatchingDisassemble &&
        latestMatchingDisassemble.ms < startMs)
    ) {
      status = "DATA_ERROR";
      completedAt = latestMatchingDisassemble?.movement.timestamp;
      days = 0;
      dataQuality.negativeDuration += 1;
      if (latestMatchingDisassemble) {
        issueMovements.negativeDuration.push(latestMatchingDisassemble.movement);
      } else {
        issueMovements.negativeDuration.push(firstInstall.movement);
      }
    } else if (allStripped && latestMatchingDisassemble) {
      status = "COMPLETED";
      completedAt = latestMatchingDisassemble.movement.timestamp;
      days = daysBetween(
        new Date(startedAt),
        new Date(completedAt),
        settings.excludeSundays
      );
    } else {
      status = "IN_PROGRESS";
      completedAt = undefined;
      days = daysBetween(new Date(startedAt), now, settings.excludeSundays);
    }

    const sample = firstInstall.movement;
    rows.push({
      key,
      siteId: sample.siteId || undefined,
      projectId: sample.projectId || undefined,
      buildingId: firstInstall.buildingId,
      floorLabel: firstInstall.floorLabel,
      floorOrder: firstInstall.floorOrder,
      zoneKey: firstInstall.zoneKey,
      panels: installedPanelIds.size,
      team,
      startedAt,
      completedAt,
      days,
      status,
      performance: classifyPerformance(days, status, settings),
    });
  });

  // Sort rows by building, floorOrder (NaN last), zoneKey
  rows.sort((a, b) => {
    const bCmp = a.buildingId.localeCompare(b.buildingId);
    if (bCmp !== 0) return bCmp;
    const aNaN = Number.isNaN(a.floorOrder);
    const bNaN = Number.isNaN(b.floorOrder);
    if (aNaN && !bNaN) return 1;
    if (!aNaN && bNaN) return -1;
    if (!aNaN && !bNaN && a.floorOrder !== b.floorOrder) {
      return a.floorOrder - b.floorOrder;
    }
    return a.zoneKey.localeCompare(b.zoneKey);
  });

  // Floor-to-floor intervals per building
  const rowsByBuilding = new Map<string, Map<number, FloorCycleRow>>();
  for (const row of rows) {
    if (row.status === "DATA_ERROR" || Number.isNaN(row.floorOrder)) continue;
    let floorMap = rowsByBuilding.get(row.buildingId);
    if (!floorMap) {
      floorMap = new Map<number, FloorCycleRow>();
      rowsByBuilding.set(row.buildingId, floorMap);
    }
    const existing = floorMap.get(row.floorOrder);
    if (
      !existing ||
      Date.parse(row.startedAt) < Date.parse(existing.startedAt)
    ) {
      floorMap.set(row.floorOrder, row);
    }
  }

  const floorToFloor: FloorToFloorRow[] = [];
  const sortedBuildings = Array.from(rowsByBuilding.keys()).sort();
  for (const bId of sortedBuildings) {
    const orderedFloors = Array.from(rowsByBuilding.get(bId)!.values()).sort(
      (a, b) => a.floorOrder - b.floorOrder
    );
    for (let i = 0; i < orderedFloors.length - 1; i++) {
      const curr = orderedFloors[i];
      const next = orderedFloors[i + 1];
      const diff = daysBetween(
        new Date(curr.startedAt),
        new Date(next.startedAt),
        settings.excludeSundays
      );
      floorToFloor.push({
        buildingId: bId,
        fromFloor: curr.floorLabel,
        toFloor: next.floorLabel,
        days: diff,
      });
    }
  }

  // Summary metrics over COMPLETED rows
  const completedRows = rows.filter((r) => r.status === "COMPLETED");
  const inProgressRows = rows.filter((r) => r.status === "IN_PROGRESS");

  const completedCount = completedRows.length;
  const inProgressCount = inProgressRows.length;

  let averageDays: number | null = null;
  let bestDays: number | null = null;
  let worstDays: number | null = null;
  let onTargetPercent: number | null = null;
  let savedDaysVsBaseline: number | null = null;

  if (completedCount > 0) {
    const totalDays = completedRows.reduce((sum, r) => sum + r.days, 0);
    averageDays = round1(totalDays / completedCount);
    bestDays = Math.min(...completedRows.map((r) => r.days));
    worstDays = Math.max(...completedRows.map((r) => r.days));
    const onTargetCount = completedRows.filter(
      (r) => r.days <= settings.targetDays
    ).length;
    onTargetPercent = round1((onTargetCount / completedCount) * 100);
    savedDaysVsBaseline = round1(
      completedRows.reduce((sum, r) => sum + (settings.baselineDays - r.days), 0)
    );
  }

  const averageFloorToFloorDays =
    floorToFloor.length > 0
      ? round1(
          floorToFloor.reduce((sum, item) => sum + item.days, 0) /
            floorToFloor.length
        )
      : null;

  return {
    report: {
      rows,
      floorToFloor,
      summary: {
        completedCount,
        inProgressCount,
        averageDays,
        bestDays,
        worstDays,
        averageFloorToFloorDays,
        onTargetPercent,
        savedDaysVsBaseline,
      },
      dataQuality,
    },
    issueMovements,
  };
}

export function buildFloorCycleReport(
  movements: PanelTraceabilityMovement[],
  settings: FloorCycleSettings = DEFAULT_FLOOR_CYCLE_SETTINGS,
  now: Date = new Date(),
  filters?: FloorCycleFilters
): FloorCycleReport {
  return evaluateFloorCycle(movements, settings, now, filters).report;
}

export function getFloorCycleDataQualityMovements(
  movements: PanelTraceabilityMovement[],
  settings: FloorCycleSettings = DEFAULT_FLOOR_CYCLE_SETTINGS,
  now: Date = new Date(),
  filters?: FloorCycleFilters
): Record<FloorCycleDataQualityIssueKey, PanelTraceabilityMovement[]> {
  return evaluateFloorCycle(movements, settings, now, filters).issueMovements;
}

const escapeCsvField = (value: string | number | undefined): string => {
  const str = value === undefined || value === null ? "" : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

export function floorCycleRowsToCsv(
  rows: FloorCycleRow[],
  isAmharic = false
): string {
  const headers = isAmharic
    ? [
        "ህንፃ (Building)",
        "ወለል (Floor)",
        "ዞን (Zone)",
        "ፓነሎች (Panels)",
        "ቡድን (Team)",
        "መጀመሪያ (Started At)",
        "መጨረሻ (Completed At)",
        "ቀናት (Days)",
        "ሁኔታ (Status)",
        "አፈጻጸም (Performance)",
      ]
    : [
        "Building",
        "Floor",
        "Zone",
        "Panels",
        "Team",
        "Started At",
        "Completed At",
        "Days",
        "Status",
        "Performance",
      ];

  const lines = [headers.map(escapeCsvField).join(",")];
  for (const row of rows) {
    lines.push(
      [
        row.buildingId,
        row.floorLabel,
        row.zoneKey || "-",
        row.panels,
        row.team || "-",
        row.startedAt,
        row.completedAt || "",
        row.days,
        row.status,
        row.performance,
      ]
        .map(escapeCsvField)
        .join(",")
    );
  }

  return "\uFEFF" + lines.join("\r\n");
}

export const DEFAULT_DESIGN_CYCLES = 100;

export type PanelLifeLevel =
  | "NEW"
  | "GOOD"
  | "WATCH"
  | "REPLACE_SOON"
  | "END_OF_LIFE";

export interface PanelLifeInfo {
  cycles: number;
  designCycles: number;
  remainingCycles: number;
  remainingPercent: number;
  usedPercent: number;
  level: PanelLifeLevel;
}

export interface PanelDesignLifeSettings {
  id?: string;
  defaultCycles: number;
  perType: Record<string, number>;
  updatedBy?: string;
  updatedAt?: string;
}

const isPositiveFinite = (val: unknown): val is number =>
  typeof val === "number" && Number.isFinite(val) && val > 0;

export const getDesignCycles = (
  panel: {
    maxDesignCycles?: number;
    type?: string;
    panelType?: string;
    panelCategory?: string;
  },
  overrides?: Record<string, number>,
  defaultCycles?: number
): number => {
  if (isPositiveFinite(panel?.maxDesignCycles)) {
    return panel.maxDesignCycles;
  }

  if (overrides) {
    const candidates = [panel?.type, panel?.panelType, panel?.panelCategory].filter(
      (v): v is string => typeof v === "string" && v.trim().length > 0
    );

    for (const key of candidates) {
      const direct = overrides[key];
      if (isPositiveFinite(direct)) return direct;

      const trimmed = key.trim();
      const trimmedMatch = overrides[trimmed];
      if (isPositiveFinite(trimmedMatch)) return trimmedMatch;

      const lower = trimmed.toLowerCase();
      for (const [overrideKey, overrideVal] of Object.entries(overrides)) {
        if (overrideKey.trim().toLowerCase() === lower && isPositiveFinite(overrideVal)) {
          return overrideVal;
        }
      }
    }
  }

  if (isPositiveFinite(defaultCycles)) {
    return defaultCycles;
  }

  return DEFAULT_DESIGN_CYCLES;
};

export const computePanelLife = (
  cycles: number,
  designCycles?: number
): PanelLifeInfo => {
  const effectiveDesign = isPositiveFinite(designCycles)
    ? designCycles
    : DEFAULT_DESIGN_CYCLES;

  const safeCycles =
    typeof cycles === "number" && Number.isFinite(cycles) && cycles > 0
      ? cycles
      : 0;

  const remainingCycles = Math.max(0, effectiveDesign - safeCycles);
  const rawRemaining = Math.round((1 - safeCycles / effectiveDesign) * 100);
  const remainingPercent = Math.min(100, Math.max(0, rawRemaining));
  const usedPercent = Math.min(100, Math.max(0, 100 - remainingPercent));

  let level: PanelLifeLevel;
  if (remainingPercent >= 90) {
    level = "NEW";
  } else if (remainingPercent >= 40) {
    level = "GOOD";
  } else if (remainingPercent >= 20) {
    level = "WATCH";
  } else if (remainingPercent > 0) {
    level = "REPLACE_SOON";
  } else {
    level = "END_OF_LIFE";
  }

  return {
    cycles: safeCycles,
    designCycles: effectiveDesign,
    remainingCycles,
    remainingPercent,
    usedPercent,
    level,
  };
};

export const lifeLevelLabel = (
  level: PanelLifeLevel,
  isAmharic: boolean
): string => {
  switch (level) {
    case "NEW":
      return isAmharic ? "አዲስ" : "New";
    case "GOOD":
      return isAmharic ? "ጥሩ" : "Good";
    case "WATCH":
      return isAmharic ? "ክትትል" : "Watch";
    case "REPLACE_SOON":
      return isAmharic ? "በቅርቡ ይቀየራል" : "Replace soon";
    case "END_OF_LIFE":
      return isAmharic ? "የአገልግሎት ጊዜው አልቋል" : "End of life";
  }
};

export const lifeLevelColorClass = (level: PanelLifeLevel): string => {
  switch (level) {
    case "NEW":
      return "bg-emerald-100 text-emerald-800 border-emerald-200";
    case "GOOD":
      return "bg-blue-100 text-blue-800 border-blue-200";
    case "WATCH":
      return "bg-amber-100 text-amber-800 border-amber-200";
    case "REPLACE_SOON":
      return "bg-orange-100 text-orange-800 border-orange-300";
    case "END_OF_LIFE":
      return "bg-red-100 text-red-800 border-red-300";
  }
};

export const nextCastingCycle = (current: number | undefined): number => {
  const safeCurrent =
    typeof current === "number" && Number.isFinite(current) && current > 0
      ? current
      : 0;
  return safeCurrent + 1;
};

export const getPanelCycles = (panel: {
  castingCyclesCount?: number;
  usageCount?: number;
}): number => {
  if (typeof panel?.castingCyclesCount === "number" && Number.isFinite(panel.castingCyclesCount)) {
    return Math.max(0, panel.castingCyclesCount);
  }
  if (typeof panel?.usageCount === "number" && Number.isFinite(panel.usageCount)) {
    return Math.max(0, panel.usageCount);
  }
  return 0;
};

const DESIGN_CYCLE_EDITORS = new Set([
  "warehouse manager",
  "site manager",
  "director",
  "super admin",
]);

export const canEditDesignCycles = (role?: string): boolean => {
  if (!role) return false;
  return DESIGN_CYCLE_EDITORS.has(role.trim().toLowerCase());
};

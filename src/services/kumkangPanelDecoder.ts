import { PanelType } from "../types";

export const KUMKANG_MANUFACTURER_NAME = "Kumkang Kind";

export interface KumkangPrefixSpec {
  type: PanelType;
  category: string;
  shortName: string;
  /** Default aluminum formwork weight factor (kg per m²), used when QR omits explicit weight. */
  unitWeightKgPerM2?: number;
  /** Default height/depth (mm) for 1-dimension standard profiles (e.g. MB-1200, PH-150, KP-600). */
  singleDimDefaultHeightMm?: number;
  /** Single-letter prefixes require 2+ dimensions or explicit Kumkang marker to prevent false matches. */
  requireTwoDimsUnlessMarked?: boolean;
}

/**
 * Comprehensive Kumkang Kind (K-Al Form / 금강공업) and standard aluminum formwork
 * panel prefix registry. Covers Wall, Slab/Deck, Soffit, Beam, Column, Corners,
 * Kicker/Rocker, Stair, Lift Shaft, Openings, Bulkhead, Drop/Prop Head, and Support components.
 */
export const KUMKANG_PANEL_CODE_SPECS: Readonly<Record<string, KumkangPrefixSpec>> = {
  // --- WALL PANELS ---
  W: { type: PanelType.WALL, category: "Wall Panels", shortName: "Wall Panel", unitWeightKgPerM2: 19.8, requireTwoDimsUnlessMarked: true },
  WP: { type: PanelType.WALL, category: "Wall Panels", shortName: "Wall Panel", unitWeightKgPerM2: 19.8 },
  IWP: { type: PanelType.WALL, category: "Internal Wall Panels", shortName: "Internal Wall Panel", unitWeightKgPerM2: 19.8 },
  EWP: { type: PanelType.WALL, category: "External Wall Panels", shortName: "External Wall Panel", unitWeightKgPerM2: 20.4 },
  EXW: { type: PanelType.WALL, category: "Extend Wall Panels", shortName: "Extend Wall Panel", unitWeightKgPerM2: 19.8 },
  IW: { type: PanelType.WALL, category: "Internal Wall Panels", shortName: "Internal Wall Panel", unitWeightKgPerM2: 19.8 },
  EW: { type: PanelType.WALL, category: "External Wall Panels", shortName: "External Wall Panel", unitWeightKgPerM2: 20.4 },
  WL: { type: PanelType.WALL, category: "Wall Panels", shortName: "Wall Panel", unitWeightKgPerM2: 19.8 },
  SW: { type: PanelType.WALL, category: "Shear Wall Panels", shortName: "Shear Wall Panel", unitWeightKgPerM2: 20.4 },
  WA: { type: PanelType.WALL, category: "Wall Panels", shortName: "Wall Panel", unitWeightKgPerM2: 19.8 },
  WB: { type: PanelType.WALL, category: "Wall Panels", shortName: "Wall Panel", unitWeightKgPerM2: 19.8 },
  WW: { type: PanelType.WALL, category: "Window Wall Panels", shortName: "Window Wall Panel", unitWeightKgPerM2: 19.8 },
  CW: { type: PanelType.WALL, category: "Core Wall Panels", shortName: "Core Wall Panel", unitWeightKgPerM2: 20.4 },
  PW: { type: PanelType.WALL, category: "Partition Wall Panels", shortName: "Partition Wall Panel", unitWeightKgPerM2: 19.8 },
  RW: { type: PanelType.WALL, category: "Retaining Wall Panels", shortName: "Retaining Wall Panel", unitWeightKgPerM2: 21.0 },
  TW: { type: PanelType.WALL, category: "Tie Wall Panels", shortName: "Tie Wall Panel", unitWeightKgPerM2: 19.8 },
  AW: { type: PanelType.WALL, category: "Adjustable Wall Panels", shortName: "Adjustable Wall Panel", unitWeightKgPerM2: 19.8 },
  DW: { type: PanelType.WALL, category: "Door Wall Panels", shortName: "Door Wall Panel", unitWeightKgPerM2: 19.8 },

  // --- SLAB / DECK / SOFFIT PANELS ---
  S: { type: PanelType.SLAB, category: "Slab Panels", shortName: "Slab Panel", unitWeightKgPerM2: 18.5, requireTwoDimsUnlessMarked: true },
  SL: { type: PanelType.SLAB, category: "Slab Panels", shortName: "Slab Panel", unitWeightKgPerM2: 18.5 },
  SLB: { type: PanelType.SLAB, category: "Slab Panels", shortName: "Slab Panel", unitWeightKgPerM2: 18.5 },
  SP: { type: PanelType.SLAB, category: "Slab Panels", shortName: "Slab Panel", unitWeightKgPerM2: 18.5 },
  SD: { type: PanelType.DECK, category: "Slab Deck Panels", shortName: "Slab Deck Panel", unitWeightKgPerM2: 18.5 },
  DP: { type: PanelType.DECK, category: "Deck Panels", shortName: "Deck Panel", unitWeightKgPerM2: 18.5 },
  DK: { type: PanelType.DECK, category: "Deck Panels", shortName: "Deck Panel", unitWeightKgPerM2: 18.5 },
  DS: { type: PanelType.DECK, category: "Deck Slab Panels", shortName: "Deck Slab Panel", unitWeightKgPerM2: 18.5 },
  SO: { type: PanelType.SOFFIT, category: "Soffit Panels", shortName: "Soffit Panel", unitWeightKgPerM2: 18.8 },
  SF: { type: PanelType.SOFFIT, category: "Soffit Panels", shortName: "Soffit Panel", unitWeightKgPerM2: 18.8 },
  SH: { type: PanelType.SOFFIT, category: "Slab Header Panels", shortName: "Slab Header Panel", unitWeightKgPerM2: 19.0, singleDimDefaultHeightMm: 150 },

  // --- BEAM PANELS ---
  B: { type: PanelType.BEAM, category: "Beam Panels", shortName: "Beam Panel", unitWeightKgPerM2: 20.5, requireTwoDimsUnlessMarked: true },
  BP: { type: PanelType.BEAM, category: "Beam Panels", shortName: "Beam Panel", unitWeightKgPerM2: 20.5 },
  BS: { type: PanelType.BEAM, category: "Beam Side Panels", shortName: "Beam Side Panel", unitWeightKgPerM2: 20.5, singleDimDefaultHeightMm: 300 },
  BB: { type: PanelType.BEAM, category: "Beam Bottom Panels", shortName: "Beam Bottom Panel", unitWeightKgPerM2: 21.0, singleDimDefaultHeightMm: 250 },
  MB: { type: PanelType.BEAM, category: "Middle Beam Panels", shortName: "Middle Beam", unitWeightKgPerM2: 21.0, singleDimDefaultHeightMm: 150 },
  EB: { type: PanelType.BEAM, category: "End Beam Panels", shortName: "End Beam", unitWeightKgPerM2: 21.0, singleDimDefaultHeightMm: 150 },
  DB: { type: PanelType.BEAM, category: "Deck Beam Panels", shortName: "Deck Beam", unitWeightKgPerM2: 21.0, singleDimDefaultHeightMm: 150 },
  BC: { type: PanelType.BEAM, category: "Beam Cap Panels", shortName: "Beam Cap", unitWeightKgPerM2: 20.5, singleDimDefaultHeightMm: 150 },
  BEX: { type: PanelType.BEAM, category: "Beam Extension Panels", shortName: "Beam Extension Panel", unitWeightKgPerM2: 20.5 },
  KDB: { type: PanelType.BEAM, category: "KD-Beam Panels", shortName: "KD-Beam", unitWeightKgPerM2: 21.0, singleDimDefaultHeightMm: 150 },
  BSB: { type: PanelType.BEAM, category: "Beam Side & Bottom Panels", shortName: "Beam Side/Bottom Panel", unitWeightKgPerM2: 20.8 },
  SB: { type: PanelType.BEAM, category: "Slab Beam Panels", shortName: "Slab Beam Panel", unitWeightKgPerM2: 20.5, singleDimDefaultHeightMm: 150 },
  BE: { type: PanelType.BEAM, category: "Beam End Panels", shortName: "Beam End Panel", unitWeightKgPerM2: 20.5, singleDimDefaultHeightMm: 150 },
  BM: { type: PanelType.BEAM, category: "Beam Panels", shortName: "Beam Panel", unitWeightKgPerM2: 20.5, singleDimDefaultHeightMm: 250 },
  BT: { type: PanelType.BEAM, category: "Beam Top Panels", shortName: "Beam Top Panel", unitWeightKgPerM2: 20.5 },
  CB: { type: PanelType.BEAM, category: "Corbel Beam Panels", shortName: "Corbel Beam Panel", unitWeightKgPerM2: 21.0 },
  LB: { type: PanelType.BEAM, category: "Lintel Beam Panels", shortName: "Lintel Beam Panel", unitWeightKgPerM2: 20.5, singleDimDefaultHeightMm: 200 },

  // --- COLUMN PANELS ---
  C: { type: PanelType.COLUMN, category: "Column Panels", shortName: "Column Panel", unitWeightKgPerM2: 21.2, requireTwoDimsUnlessMarked: true },
  CP: { type: PanelType.COLUMN, category: "Column Panels", shortName: "Column Panel", unitWeightKgPerM2: 21.2 },
  COL: { type: PanelType.COLUMN, category: "Column Panels", shortName: "Column Panel", unitWeightKgPerM2: 21.2 },
  CLM: { type: PanelType.COLUMN, category: "Column Panels", shortName: "Column Panel", unitWeightKgPerM2: 21.2 },
  CS: { type: PanelType.COLUMN, category: "Column Side Panels", shortName: "Column Side Panel", unitWeightKgPerM2: 21.2 },
  CC: { type: PanelType.CORNER, category: "Column Corner Panels", shortName: "Column Corner", unitWeightKgPerM2: 22.0 },

  // --- CORNER PANELS (IC, OC, EC, SC, etc.) ---
  IC: { type: PanelType.CORNER, category: "Internal Corner Panels", shortName: "Internal Corner (IC)", unitWeightKgPerM2: 22.0, singleDimDefaultHeightMm: 2450 },
  OC: { type: PanelType.CORNER, category: "Outer Corner Panels", shortName: "Outer Corner (OC)", unitWeightKgPerM2: 22.0, singleDimDefaultHeightMm: 2450 },
  EC: { type: PanelType.CORNER, category: "External Corner Panels", shortName: "External Corner (EC)", unitWeightKgPerM2: 22.0, singleDimDefaultHeightMm: 2450 },
  SC: { type: PanelType.CORNER, category: "Slab Corner Panels", shortName: "Slab Corner (SC)", unitWeightKgPerM2: 21.5, singleDimDefaultHeightMm: 150 },
  ICS: { type: PanelType.CORNER, category: "Internal Corner Slab Panels", shortName: "Internal Corner Slab", unitWeightKgPerM2: 21.5, singleDimDefaultHeightMm: 150 },
  OCS: { type: PanelType.CORNER, category: "Outer Corner Slab Panels", shortName: "Outer Corner Slab", unitWeightKgPerM2: 21.5, singleDimDefaultHeightMm: 150 },
  ECS: { type: PanelType.CORNER, category: "External Corner Slab Panels", shortName: "External Corner Slab", unitWeightKgPerM2: 21.5, singleDimDefaultHeightMm: 150 },
  ICN: { type: PanelType.CORNER, category: "Internal Corner Panels", shortName: "Internal Corner", unitWeightKgPerM2: 22.0 },
  ECN: { type: PanelType.CORNER, category: "External Corner Panels", shortName: "External Corner", unitWeightKgPerM2: 22.0 },
  ICX: { type: PanelType.CORNER, category: "Internal Corner Extension", shortName: "Internal Corner Ext", unitWeightKgPerM2: 22.0 },
  ECX: { type: PanelType.CORNER, category: "External Corner Extension", shortName: "External Corner Ext", unitWeightKgPerM2: 22.0 },
  SCL: { type: PanelType.CORNER, category: "Slab Corner L-Profile", shortName: "Slab Corner L", unitWeightKgPerM2: 21.5, singleDimDefaultHeightMm: 150 },
  LC: { type: PanelType.CORNER, category: "L-Corner Panels", shortName: "L-Corner", unitWeightKgPerM2: 22.0 },
  AC: { type: PanelType.CORNER, category: "Angle Corner Panels", shortName: "Angle Corner", unitWeightKgPerM2: 22.0 },
  WC: { type: PanelType.CORNER, category: "Wall Corner Panels", shortName: "Wall Corner", unitWeightKgPerM2: 22.0 },
  KCC: { type: PanelType.CORNER, category: "Kicker Corner Panels", shortName: "Kicker Corner", unitWeightKgPerM2: 21.5, singleDimDefaultHeightMm: 150 },

  // --- KICKER / ROCKER / CLOSURE / FILLER / SPECIAL ---
  K: { type: PanelType.SPECIAL, category: "Kicker Panels", shortName: "Kicker Panel", unitWeightKgPerM2: 20.0, singleDimDefaultHeightMm: 150, requireTwoDimsUnlessMarked: true },
  KP: { type: PanelType.SPECIAL, category: "Kicker Panels", shortName: "Kicker Panel", unitWeightKgPerM2: 20.0, singleDimDefaultHeightMm: 150 },
  KC: { type: PanelType.SPECIAL, category: "Kicker Corner Panels", shortName: "Kicker Corner", unitWeightKgPerM2: 20.5, singleDimDefaultHeightMm: 150 },
  KA: { type: PanelType.SPECIAL, category: "Kicker Angle Panels", shortName: "Kicker Angle", unitWeightKgPerM2: 20.5, singleDimDefaultHeightMm: 150 },
  KR: { type: PanelType.SPECIAL, category: "Kicker Return Panels", shortName: "Kicker Return", unitWeightKgPerM2: 20.5, singleDimDefaultHeightMm: 150 },
  RK: { type: PanelType.SPECIAL, category: "Rocker Panels", shortName: "Rocker Panel", unitWeightKgPerM2: 20.0, singleDimDefaultHeightMm: 150 },
  RP: { type: PanelType.SPECIAL, category: "Rocker Panels", shortName: "Rocker Panel", unitWeightKgPerM2: 20.0, singleDimDefaultHeightMm: 150 },
  RKR: { type: PanelType.SPECIAL, category: "Rocker Panels", shortName: "Rocker Panel", unitWeightKgPerM2: 20.0, singleDimDefaultHeightMm: 150 },
  CL: { type: PanelType.SPECIAL, category: "Closure Panels", shortName: "Closure Panel", unitWeightKgPerM2: 19.8 },
  CLS: { type: PanelType.SPECIAL, category: "Closure Panels", shortName: "Closure Panel", unitWeightKgPerM2: 19.8 },
  FP: { type: PanelType.SPECIAL, category: "Filler Panels", shortName: "Filler Panel", unitWeightKgPerM2: 19.5 },
  FL: { type: PanelType.SPECIAL, category: "Filler Panels", shortName: "Filler Panel", unitWeightKgPerM2: 19.5 },
  DH: { type: PanelType.SPECIAL, category: "Drop Head Panels", shortName: "Drop Head", unitWeightKgPerM2: 23.0, singleDimDefaultHeightMm: 150 },
  PH: { type: PanelType.SPECIAL, category: "Prop Head Panels", shortName: "Prop Head", unitWeightKgPerM2: 23.0, singleDimDefaultHeightMm: 150 },
  ST: { type: PanelType.SPECIAL, category: "Stair Panels", shortName: "Stair Panel", unitWeightKgPerM2: 20.5, singleDimDefaultHeightMm: 300 },
  STF: { type: PanelType.SPECIAL, category: "Stair Formwork Panels", shortName: "Stair Formwork Panel", unitWeightKgPerM2: 20.5, singleDimDefaultHeightMm: 300 },
  STR: { type: PanelType.SPECIAL, category: "Stair Riser Panels", shortName: "Stair Riser Panel", unitWeightKgPerM2: 20.5, singleDimDefaultHeightMm: 180 },
  LS: { type: PanelType.SPECIAL, category: "Lift Shaft Panels", shortName: "Lift Shaft Panel", unitWeightKgPerM2: 21.0 },
  BH: { type: PanelType.SPECIAL, category: "Bulkhead Panels", shortName: "Bulkhead Panel", unitWeightKgPerM2: 19.8 },
  EP: { type: PanelType.SPECIAL, category: "Edge Panels", shortName: "Edge Panel", unitWeightKgPerM2: 19.8, singleDimDefaultHeightMm: 150 },
  DR: { type: PanelType.SPECIAL, category: "Door Opening Panels", shortName: "Door Opening Panel", unitWeightKgPerM2: 19.8 },
  WN: { type: PanelType.SPECIAL, category: "Window Opening Panels", shortName: "Window Opening Panel", unitWeightKgPerM2: 19.8 },
  OP: { type: PanelType.SPECIAL, category: "Opening Box Panels", shortName: "Opening Panel", unitWeightKgPerM2: 19.8 },
  JB: { type: PanelType.SPECIAL, category: "Jamb Panels", shortName: "Jamb Panel", unitWeightKgPerM2: 19.8 },
  LNT: { type: PanelType.SPECIAL, category: "Lintel Panels", shortName: "Lintel Panel", unitWeightKgPerM2: 20.0 },
  CH: { type: PanelType.SPECIAL, category: "Chajja / Sunshade Panels", shortName: "Chajja Panel", unitWeightKgPerM2: 19.8 },
  SPN: { type: PanelType.SPECIAL, category: "Spandrel Panels", shortName: "Spandrel Panel", unitWeightKgPerM2: 20.0 },
  PC: { type: PanelType.SPECIAL, category: "Parapet / Coping Panels", shortName: "Parapet Panel", unitWeightKgPerM2: 19.8 },
  SM: { type: PanelType.SPECIAL, category: "Sunk / Drop Slab Panels", shortName: "Sunk Panel", unitWeightKgPerM2: 19.5 },
  SU: { type: PanelType.SPECIAL, category: "Sunk Slab Panels", shortName: "Sunk Slab Panel", unitWeightKgPerM2: 19.5 },
  PL: { type: PanelType.SPECIAL, category: "Platform / Working Panels", shortName: "Platform Panel", unitWeightKgPerM2: 20.0 },

  // --- PROPS / WALERS / ACCESSORIES ---
  PP: { type: PanelType.PROP, category: "Props & Shoring", shortName: "Prop / Shore", unitWeightKgPerM2: 18.0, singleDimDefaultHeightMm: 100 },
  PRP: { type: PanelType.PROP, category: "Props & Shoring", shortName: "Prop / Shore", unitWeightKgPerM2: 18.0, singleDimDefaultHeightMm: 100 },
  WLR: { type: PanelType.WALER, category: "Waler Beams", shortName: "Waler Beam", unitWeightKgPerM2: 19.0, singleDimDefaultHeightMm: 100 },
  WAL: { type: PanelType.WALER, category: "Waler Beams", shortName: "Waler Beam", unitWeightKgPerM2: 19.0, singleDimDefaultHeightMm: 100 },
  ACC: { type: PanelType.ACCESSORY, category: "Kumkang Accessories", shortName: "Accessory", unitWeightKgPerM2: 15.0, singleDimDefaultHeightMm: 100 },
};

const KUMKANG_BRAND_TOKEN_REGEX =
  /kumkang|k-?al\s*form|k-?al\b|kalform|\bkk\b|금강/i;

const LEADING_BRAND_PREFIX_REGEX =
  /^(?:KUMKANG\s*KIND|KUMKANG|K-?AL\s*FORM|K-?AL|KALFORM|KK)[\s\-_/:]+/i;

const SORTED_PREFIX_KEYS = Object.keys(KUMKANG_PANEL_CODE_SPECS).sort(
  (a, b) => b.length - a.length
);

export function isKumkangManufacturerToken(raw?: string): boolean {
  return KUMKANG_BRAND_TOKEN_REGEX.test(String(raw || ""));
}

export function normalizeManufacturerName(raw?: string): string | undefined {
  const clean = String(raw || "").trim();
  if (!clean) return undefined;
  if (isKumkangManufacturerToken(clean)) {
    return KUMKANG_MANUFACTURER_NAME;
  }
  return clean;
}

export interface ParsedKumkangPanelCode {
  prefix: string;
  spec: KumkangPrefixSpec;
  panelCode: string;
  panelName: string;
  category: string;
  type: PanelType;
  size: string;
  widthMm: number;
  heightMm: number;
  depthMm?: number;
  surfaceArea: number;
  weight: number;
  serialSuffix?: string;
  isKumkangBranded: boolean;
  manufacturerName?: string;
}

function computeEstimatedWeightAndArea(
  spec: KumkangPrefixSpec,
  widthMm: number,
  heightMm: number,
  depthMm?: number
): { areaM2: number; weightKg: number } {
  const w = Math.max(1, widthMm);
  const h = Math.max(1, heightMm);
  // For 3D corner profiles (e.g. IC-100x100x2450), surface area = (w + d) * h
  const areaRaw = depthMm && depthMm > 0 ? ((w + depthMm) * h) / 1_000_000 : (w * h) / 1_000_000;
  const areaM2 = Number(areaRaw.toFixed(4));
  const factor = spec.unitWeightKgPerM2 ?? 19.8;
  const weightKg = Number(Math.max(0.8, areaM2 * factor).toFixed(2));
  return { areaM2, weightKg };
}

/**
 * Parses a Kumkang Kind or standard aluminum formwork panel code string into
 * structured panel metadata. Handles:
 *  - Optional manufacturer prefixes: "KK-", "KUMKANG-", "KUMKANG KIND ", "K-AL-"
 *  - Separators: "-", "_", "/", spaces, or compact ("W400x2450")
 *  - Dimension operators: "x", "X", "×", "*" with optional "mm"/"H"/"L" units
 *  - 2D codes: "W-400x2450", "W 400 x 2450", "IWP-600x2400-001", "SD600*1200", "SC-150Hx1200"
 *  - 3D corner codes: "IC-100x100x2450", "EC-150x150x2400", "SC-100x150x1200"
 *  - 1D fixed-profile Kumkang components: "MB-1200", "EB-900", "PH-150", "DH-200", "KP-600", "KDB-1500"
 */
export function parseKumkangPanelCode(rawInput: string): ParsedKumkangPanelCode | null {
  const original = String(rawInput || "").trim();
  if (!original) return null;
  // Ignore URLs — handled by master catalog lookup
  if (/^https?:\/\//i.test(original)) return null;

  let working = original
    .replace(/×/g, "x")
    .replace(/\*/g, "x")
    .replace(/\s+/g, " ")
    .trim();

  const isKumkangBranded = isKumkangManufacturerToken(working);
  if (LEADING_BRAND_PREFIX_REGEX.test(working)) {
    working = working.replace(LEADING_BRAND_PREFIX_REGEX, "").trim();
  }

  // Match against known prefix keys longest-first (e.g. KDB before K, IWP before IW before W)
  let matchedPrefix = "";
  let remainder = "";

  for (const key of SORTED_PREFIX_KEYS) {
    // Must be followed by a separator OR immediately by a digit (e.g. W400x2450, SD600x1200)
    const re = new RegExp(`^${key}(?:[\\s\\-_/]+|(?=\\d))(.*)$`, "i");
    const m = working.match(re);
    if (m) {
      matchedPrefix = key;
      remainder = (m[1] || "").trim();
      break;
    }
  }

  if (!matchedPrefix || !remainder) return null;
  const spec = KUMKANG_PANEL_CODE_SPECS[matchedPrefix];
  if (!spec) return null;

  // 1) Try 3-dimension pattern: e.g. 100x100x2450(-001)
  const threeDim = remainder.match(
    /^(\d{2,4})\s*(?:MM|H|L|W)?\s*[xX/]\s*(\d{2,4})\s*(?:MM|H|L|W)?\s*[xX/]\s*(\d{2,4})\s*(?:MM|H|L|W)?(?:\s*[\-_/#: ]\s*([A-Z0-9][A-Z0-9\-_.]*))?$/i
  );
  if (threeDim) {
    const a = Number(threeDim[1]);
    const b = Number(threeDim[2]);
    const c = Number(threeDim[3]);
    if (a >= 25 && b >= 25 && c >= 25 && a <= 6000 && b <= 6000 && c <= 6000) {
      const sizeStr = `${a}x${b}x${c} mm`;
      const { areaM2, weightKg } = computeEstimatedWeightAndArea(spec, a, c, b);
      return {
        prefix: matchedPrefix,
        spec,
        panelCode: `${matchedPrefix}-${a}x${b}x${c}`,
        panelName: `${spec.shortName} ${sizeStr}`,
        category: spec.category,
        type: spec.type,
        size: sizeStr,
        widthMm: a,
        heightMm: c,
        depthMm: b,
        surfaceArea: areaM2,
        weight: weightKg,
        serialSuffix: threeDim[4] ? threeDim[4].toUpperCase() : undefined,
        isKumkangBranded,
        manufacturerName: isKumkangBranded ? KUMKANG_MANUFACTURER_NAME : undefined,
      };
    }
  }

  // 2) Try 2-dimension pattern: e.g. 400x2450(-001), 150Hx1200, 600 x 1200 mm SN01
  const twoDim = remainder.match(
    /^(\d{2,4})\s*(?:MM|H|L|W)?\s*[xX/]\s*(\d{2,4})\s*(?:MM|H|L|W)?(?:\s*[\-_/#: ]\s*([A-Z0-9][A-Z0-9\-_.]*))?$/i
  );
  if (twoDim) {
    const w = Number(twoDim[1]);
    const h = Number(twoDim[2]);
    if (w >= 25 && h >= 25 && w <= 6000 && h <= 6000) {
      const sizeStr = `${w}x${h} mm`;
      const { areaM2, weightKg } = computeEstimatedWeightAndArea(spec, w, h);
      return {
        prefix: matchedPrefix,
        spec,
        panelCode: `${matchedPrefix}-${w}x${h}`,
        panelName: `${spec.shortName} ${sizeStr}`,
        category: spec.category,
        type: spec.type,
        size: sizeStr,
        widthMm: w,
        heightMm: h,
        surfaceArea: areaM2,
        weight: weightKg,
        serialSuffix: twoDim[3] ? twoDim[3].toUpperCase() : undefined,
        isKumkangBranded,
        manufacturerName: isKumkangBranded ? KUMKANG_MANUFACTURER_NAME : undefined,
      };
    }
  }

  // 3) Try 1-dimension standard fixed-profile Kumkang component: e.g. MB-1200, EB-900, PH-150, KP-600
  if (
    spec.singleDimDefaultHeightMm &&
    (!spec.requireTwoDimsUnlessMarked || isKumkangBranded)
  ) {
    const oneDim = remainder.match(
      /^(\d{2,4})\s*(?:MM|H|L|W)?(?:\s*[\-_/#: ]\s*([A-Z0-9][A-Z0-9\-_.]*))?$/i
    );
    if (oneDim) {
      const primary = Number(oneDim[1]);
      if (primary >= 50 && primary <= 6000) {
        const secondary = spec.singleDimDefaultHeightMm;
        const sizeStr = `${primary} mm`;
        const { areaM2, weightKg } = computeEstimatedWeightAndArea(spec, primary, secondary);
        return {
          prefix: matchedPrefix,
          spec,
          panelCode: `${matchedPrefix}-${primary}`,
          panelName: `${spec.shortName} ${sizeStr}`,
          category: spec.category,
          type: spec.type,
          size: sizeStr,
          widthMm: primary,
          heightMm: secondary,
          surfaceArea: areaM2,
          weight: weightKg,
          serialSuffix: oneDim[2] ? oneDim[2].toUpperCase() : undefined,
          isKumkangBranded,
          manufacturerName: isKumkangBranded ? KUMKANG_MANUFACTURER_NAME : undefined,
        };
      }
    }
  }

  return null;
}

export interface ParsedKumkangFactoryLabel {
  serialNumber: string;
  panelCode: string;
  panelName: string;
  category: string;
  type: PanelType;
  size: string;
  widthMm: number;
  heightMm: number;
  depthMm?: number;
  surfaceArea: number;
  weight: number;
  manufacturerName: string;
  qrProjectName?: string;
  plantLocation?: string;
}

const AL_SYSTEM_TYPE_MAP: Readonly<Record<string, { type: PanelType; category: string; label: string; weightFactor: number }>> = {
  WALL: { type: PanelType.WALL, category: "Wall Panels", label: "AL-WALL", weightFactor: 19.8 },
  SLAB: { type: PanelType.SLAB, category: "Slab Panels", label: "AL-SLAB", weightFactor: 18.5 },
  DECK: { type: PanelType.DECK, category: "Deck Panels", label: "AL-DECK", weightFactor: 18.5 },
  SOFFIT: { type: PanelType.SOFFIT, category: "Soffit Panels", label: "AL-SOFFIT", weightFactor: 18.8 },
  BEAM: { type: PanelType.BEAM, category: "Beam Panels", label: "AL-BEAM", weightFactor: 20.5 },
  COL: { type: PanelType.COLUMN, category: "Column Panels", label: "AL-COLUMN", weightFactor: 21.2 },
  COLUMN: { type: PanelType.COLUMN, category: "Column Panels", label: "AL-COLUMN", weightFactor: 21.2 },
  CORNER: { type: PanelType.CORNER, category: "Corner Panels", label: "AL-CORNER", weightFactor: 22.0 },
  STAIR: { type: PanelType.SPECIAL, category: "Stair Panels", label: "AL-STAIR", weightFactor: 20.5 },
  KICKER: { type: PanelType.SPECIAL, category: "Kicker Panels", label: "AL-KICKER", weightFactor: 20.0 },
  ROCKER: { type: PanelType.SPECIAL, category: "Rocker Panels", label: "AL-ROCKER", weightFactor: 20.0 },
  LIFT: { type: PanelType.SPECIAL, category: "Lift Shaft Panels", label: "AL-LIFT", weightFactor: 21.0 },
  SPECIAL: { type: PanelType.SPECIAL, category: "Special Panels", label: "AL-SPECIAL", weightFactor: 20.0 },
  PROP: { type: PanelType.PROP, category: "Props & Shoring", label: "AL-PROP", weightFactor: 18.0 },
  WALER: { type: PanelType.WALER, category: "Waler Beams", label: "AL-WALER", weightFactor: 19.0 },
};

const MFR_BLOCK_REGEX =
  /\b(KUMKANG\s*KIND(?:\s*\(([^)]+)\))?|KUMKANG(?:\s*\(([^)]+)\))?|K-?AL\s*FORM(?:\s*\(([^)]+)\))?|KALFORM(?:\s*\(([^)]+)\))?|금강공업(?:\s*\(([^)]+)\))?)(?=\s|$|[\-_/|,;:])/i;

/**
 * Parses real Kumkang Kind space-separated factory sticker QR payloads, e.g.:
 *   "V1250500021847 AL-WALL RK 600*2450 KUMKANG KIND(EUMSEONG) KINGS TOWER"
 *   "V1250500027144 AL-WALL RK 600*2450 KUMKANG KIND(EUMSEONG) KINGS TOWER"
 *   "V1250500010012 AL-DECK SD 600x1200 KUMKANG KIND(JINCHEON) BOLE HEIGHTS"
 *   "V1250500010099 IC 100*100*2450 KUMKANG KIND(EUMSEONG) KINGS TOWER"
 *
 * Extracts the leading serial number cleanly, detects panel type/sub-code/dimensions,
 * normalizes manufacturer to "Kumkang Kind", and keeps any trailing project name
 * strictly as informational `qrProjectName` (never used for location).
 */
export function parseKumkangFactoryLabel(rawInput: string): ParsedKumkangFactoryLabel | null {
  const original = String(rawInput || "").replace(/\s+/g, " ").trim();
  if (!original || original.startsWith("{") || /^https?:\/\//i.test(original)) {
    return null;
  }

  // Must contain either a Kumkang manufacturer marker or an AL-<TYPE> marker AND spaces
  const mfrMatch = original.match(MFR_BLOCK_REGEX);
  const alMatch = original.match(/\bAL[\s\-_]+(WALL|SLAB|DECK|SOFFIT|BEAM|COLUMN|COL|CORNER|STAIR|KICKER|ROCKER|LIFT|SPECIAL|PROP|WALER)\b/i);
  if (!mfrMatch && !alMatch) {
    return null;
  }

  const normalizedChars = original.replace(/×/g, "x").replace(/\*/g, "x");
  const mfrNormMatch = normalizedChars.match(MFR_BLOCK_REGEX);

  let body = normalizedChars;
  let plantLocation: string | undefined;
  let qrProjectName: string | undefined;

  if (mfrNormMatch && mfrNormMatch.index !== undefined) {
    plantLocation = (
      mfrNormMatch[2] ||
      mfrNormMatch[3] ||
      mfrNormMatch[4] ||
      mfrNormMatch[5] ||
      mfrNormMatch[6] ||
      ""
    ).trim() || undefined;
    const afterMfr = normalizedChars.slice(mfrNormMatch.index + mfrNormMatch[0].length).trim();
    if (afterMfr) {
      qrProjectName = afterMfr.replace(/^[\-_/|,;:]+/, "").trim() || undefined;
    }
    body = normalizedChars.slice(0, mfrNormMatch.index).trim();
  }

  // Extract dimensions (3D first, then 2D, then optional 1D for fixed profiles)
  let widthMm = 0;
  let heightMm = 0;
  let depthMm: number | undefined;
  let sizeStr = "";
  let dimMatchText = "";

  const dim3 = body.match(/\b(\d{2,4})\s*(?:MM|H|L|W)?\s*[xX/]\s*(\d{2,4})\s*(?:MM|H|L|W)?\s*[xX/]\s*(\d{2,4})\s*(?:MM|H|L|W)?\b/);
  const dim2 = !dim3
    ? body.match(/\b(\d{2,4})\s*(?:MM|H|L|W)?\s*[xX/]\s*(\d{2,4})\s*(?:MM|H|L|W)?\b/)
    : null;

  if (dim3) {
    widthMm = Number(dim3[1]);
    depthMm = Number(dim3[2]);
    heightMm = Number(dim3[3]);
    sizeStr = `${widthMm}x${depthMm}x${heightMm} mm`;
    dimMatchText = dim3[0];
  } else if (dim2) {
    widthMm = Number(dim2[1]);
    heightMm = Number(dim2[2]);
    sizeStr = `${widthMm}x${heightMm} mm`;
    dimMatchText = dim2[0];
  }

  // Tokenize the part before the manufacturer block
  const tokens = body
    .split(/\s+/)
    .map((tok) => tok.trim())
    .filter(Boolean);
  if (tokens.length < 2) {
    return null;
  }

  // First token is the unique panel serial number if it looks like an ID (digits + letters, length >= 6)
  // e.g. V1250500021847, KK2026001, 1250500021847
  let serialNumber = "";
  let cursor = 0;
  const firstTok = tokens[0];
  if (
    /^[A-Z0-9][A-Z0-9\-_]{5,}$/i.test(firstTok) &&
    /\d{3,}/.test(firstTok) &&
    !KUMKANG_PANEL_CODE_SPECS[firstTok.toUpperCase()] &&
    !/^AL[\-_]/i.test(firstTok)
  ) {
    serialNumber = firstTok.toUpperCase();
    cursor = 1;
  }

  // Detect AL-<TYPE> system token (e.g. AL-WALL, AL-DECK, AL-SLAB, AL-BEAM)
  let alInfo: { type: PanelType; category: string; label: string; weightFactor: number } | undefined;
  let subSpecKey: string | undefined;
  let subSpec: KumkangPrefixSpec | undefined;

  for (let i = cursor; i < tokens.length; i++) {
    const rawTok = tokens[i];
    const upperTok = rawTok.toUpperCase();
    const cleanedTok = upperTok.replace(/[^A-Z0-9\-_]/g, "");

    const alTokMatch = upperTok.match(/^AL[\-_]?(WALL|SLAB|DECK|SOFFIT|BEAM|COLUMN|COL|CORNER|STAIR|KICKER|ROCKER|LIFT|SPECIAL|PROP|WALER)$/);
    if (alTokMatch) {
      alInfo = AL_SYSTEM_TYPE_MAP[alTokMatch[1]];
      continue;
    }
    if (upperTok === "AL" && i + 1 < tokens.length) {
      const nextUpper = tokens[i + 1].toUpperCase();
      if (AL_SYSTEM_TYPE_MAP[nextUpper]) {
        alInfo = AL_SYSTEM_TYPE_MAP[nextUpper];
        i += 1;
        continue;
      }
    }

    // Match explicit Kumkang prefix code token (e.g. RK, IWP, EWP, WP, SD, SL, IC, OC, EC, SC, BS, BB, MB, EB, KDB, KP, DH, PH, ST, LS)
    if (!subSpec && KUMKANG_PANEL_CODE_SPECS[cleanedTok]) {
      // Avoid mistaking "AL" or pure single-letter dimension suffix
      subSpecKey = cleanedTok;
      subSpec = KUMKANG_PANEL_CODE_SPECS[cleanedTok];
      continue;
    }

    // Also handle 1D dimension right after subSpec (e.g. "V1250500099 MB 1200 KUMKANG KIND")
    if (!dimMatchText && subSpec?.singleDimDefaultHeightMm && /^\d{2,4}(?:MM|H|L|W)?$/i.test(upperTok)) {
      const primary = Number(upperTok.replace(/[^\d]/g, ""));
      if (primary >= 50 && primary <= 6000) {
        widthMm = primary;
        heightMm = subSpec.singleDimDefaultHeightMm;
        sizeStr = `${primary} mm`;
        dimMatchText = rawTok;
      }
    }
  }

  // Must have at least a resolved system or sub-code AND a dimension to register reliably
  if ((!alInfo && !subSpec) || !widthMm || !heightMm) {
    return null;
  }

  // Resolve final panelType (corner sub-codes win inside generic groups; otherwise AL system type wins)
  const resolvedType: PanelType =
    subSpec?.type === PanelType.CORNER
      ? PanelType.CORNER
      : alInfo?.type || subSpec!.type;

  const resolvedCategory = subSpec?.category || alInfo!.category;
  const weightSpec: KumkangPrefixSpec = subSpec || {
    type: resolvedType,
    category: resolvedCategory,
    shortName: alInfo!.category.replace(/ Panels$/i, " Panel"),
    unitWeightKgPerM2: alInfo!.weightFactor,
  };

  const { areaM2, weightKg } = computeEstimatedWeightAndArea(
    weightSpec,
    widthMm,
    heightMm,
    depthMm
  );

  const codePrefix = subSpecKey || (alInfo ? alInfo.label.replace(/^AL-/, "") : "KK");
  const panelCode = depthMm
    ? `${codePrefix}-${widthMm}x${depthMm}x${heightMm}`
    : sizeStr.includes("x")
      ? `${codePrefix}-${widthMm}x${heightMm}`
      : `${codePrefix}-${widthMm}`;

  const nameParts: string[] = [];
  if (alInfo) nameParts.push(alInfo.label);
  if (subSpecKey && subSpec) {
    nameParts.push(`${subSpecKey} (${subSpec.shortName})`);
  } else if (alInfo && !subSpec) {
    nameParts.push(alInfo.category.replace(/ Panels$/i, " Panel"));
  }
  nameParts.push(sizeStr);

  return {
    serialNumber: serialNumber || original.toUpperCase(),
    panelCode,
    panelName: nameParts.join(" "),
    category: resolvedCategory,
    type: resolvedType,
    size: sizeStr,
    widthMm,
    heightMm,
    ...(depthMm ? { depthMm } : {}),
    surfaceArea: areaM2,
    weight: weightKg,
    manufacturerName: KUMKANG_MANUFACTURER_NAME,
    ...(qrProjectName ? { qrProjectName } : {}),
    ...(plantLocation ? { plantLocation } : {}),
  };
}

/**
 * Parses multiline or delimited "KEY: VALUE" QR sticker labels (e.g. printed Kumkang Kind tags):
 *   KUMKANG KIND
 *   CODE: W 400x2450
 *   SN: KK2026-00412
 *   WT: 19.4 kg
 */
export function parseColonKeyValueLines(trimmed: string): Record<string, string> | null {
  if (!trimmed || /^https?:\/\//i.test(trimmed)) return null;
  if (!trimmed.includes(":")) return null;

  const segments = trimmed
    .split(/[;\n|]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (segments.length < 2) return null;

  const out: Record<string, string> = {};
  let sawKumkangLine = isKumkangManufacturerToken(trimmed);

  for (const seg of segments) {
    const colonIdx = seg.indexOf(":");
    if (colonIdx <= 0) {
      if (isKumkangManufacturerToken(seg)) {
        sawKumkangLine = true;
      }
      continue;
    }
    const rawKey = seg.slice(0, colonIdx).trim().toLowerCase().replace(/[\s_-]+/g, "");
    const val = seg.slice(colonIdx + 1).trim();
    if (!rawKey || !val) continue;
    // Skip URL schemes like http: or https:
    if (rawKey === "http" || rawKey === "https") return null;
    out[rawKey] = val;
  }

  if (Object.keys(out).length >= 2) {
    if (sawKumkangLine && !out.manufacturer && !out.manufacturername && !out.mfr && !out.brand) {
      out.manufacturer = KUMKANG_MANUFACTURER_NAME;
    }
    return out;
  }

  return null;
}

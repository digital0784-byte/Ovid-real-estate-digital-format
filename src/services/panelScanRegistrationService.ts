import {
  AluminumFormworkPanel,
  PanelMovementLog,
  PanelStatus,
  PanelType,
  UserRole,
} from "../types";
import {
  computePanelLife,
  getDesignCycles,
  PanelDesignLifeSettings,
} from "./panelLifeService";
import { MASTER_PANEL_DATABASE, MasterPanelRecord } from "../data/panelMasterDatabase";
import type { HardwareScannerTerminator } from "../hooks/useHardwareScanner";

export const PENDING_PANEL_SCANS_STORAGE_KEY = "ovid_pending_panel_scans";
export const HARDWARE_SCANNER_CONFIG_STORAGE_KEY = "ovid_hardware_scanner_config";

export interface NormalizedScannedPanelCode {
  raw: string;
  serialNumber: string;
  idCandidate: string;
  parsed: Record<string, any> | null;
}

export interface ExtractedQrPanelSpecs {
  valid: boolean;
  reasonEn?: string;
  reasonAm?: string;
  serialNumber: string;
  preferredId?: string;
  panelName?: string;
  panelCode?: string;
  category?: string;
  type?: PanelType;
  size?: string;
  weight?: number;
  surfaceArea?: number;
  bundleNumber?: string;
  status?: PanelStatus;
  floor?: number;
  manufacturerName?: string;
  barcode?: string;
  qrCode?: string;
  source: "json" | "master_db" | "delimited" | "code_pattern" | "incomplete";
}

export interface PanelCreationInput {
  serialNumber: string;
  panelName?: string;
  panelCode?: string;
  category?: string;
  bundleNumber?: string;
  size?: string;
  type?: PanelType | string;
  quantity?: number;
  location?: string;
  zone?: string;
  status?: PanelStatus | string;
  weight?: number;
  surfaceArea?: number;
  floor?: number;
  building?: string;
  photo?: string;
  manufacturerName?: string;
  barcode?: string;
  qrCode?: string;
  initialCycles?: number;
  currentUserName: string;
  movementNotes?: string;
  existingPanels: AluminumFormworkPanel[];
  lifeSettings: PanelDesignLifeSettings;
  preferredId?: string;
  idStrategy?: "sequential" | "unique";
}

export interface PendingPanelScanItem {
  panel: AluminumFormworkPanel;
  log: PanelMovementLog;
  queuedAt: string;
}

export interface HardwareScannerConfig {
  enabled: boolean;
  terminator: HardwareScannerTerminator;
  prefixToStrip: string;
  suffixToStrip: string;
}

export const DEFAULT_HARDWARE_SCANNER_CONFIG: HardwareScannerConfig = {
  enabled: false,
  terminator: "Enter",
  prefixToStrip: "",
  suffixToStrip: "",
};

/**
 * Only roles authorized to register/edit formwork may register panels by scan.
 */
export function canRegisterFormworkByScan(role: UserRole | string): boolean {
  const clean = String(role || "").trim().toLowerCase();
  return (
    clean === UserRole.SUPER_ADMIN.toLowerCase() ||
    clean === UserRole.HEAD_OFFICE.toLowerCase() ||
    clean === UserRole.WAREHOUSE_MANAGER.toLowerCase() ||
    clean === UserRole.DIRECTOR.toLowerCase() ||
    clean === UserRole.QR_CODE_SCANNER.toLowerCase() ||
    clean === "directory" ||
    clean === "qr_code_scanner" ||
    clean === "qr scanner"
  );
}

/**
 * Maps arbitrary category/type names (e.g. from QR payloads or Master DB)
 * onto the canonical PanelType enum.
 */
export function mapRawTypeToPanelType(rawType?: string, rawCategory?: string): PanelType | undefined {
  const combined = `${rawType || ""} ${rawCategory || ""}`.trim().toLowerCase();
  if (!combined) return undefined;

  for (const pt of Object.values(PanelType)) {
    if (pt.toLowerCase() === String(rawType || "").trim().toLowerCase()) {
      return pt;
    }
  }

  if (combined.includes("corner")) return PanelType.CORNER;
  if (combined.includes("beam")) return PanelType.BEAM;
  if (combined.includes("soffit")) return PanelType.SOFFIT;
  if (combined.includes("deck")) return PanelType.DECK;
  if (combined.includes("slab")) return PanelType.SLAB;
  if (combined.includes("column")) return PanelType.COLUMN;
  if (combined.includes("wall")) return PanelType.WALL;
  if (combined.includes("prop")) return PanelType.PROP;
  if (combined.includes("waler")) return PanelType.WALER;
  if (combined.includes("accessor")) return PanelType.ACCESSORY;
  if (
    combined.includes("stair") ||
    combined.includes("kicker") ||
    combined.includes("closure") ||
    combined.includes("filler") ||
    combined.includes("rocker") ||
    combined.includes("drop head") ||
    combined.includes("lift shaft") ||
    combined.includes("bulkhead") ||
    combined.includes("edge") ||
    combined.includes("special")
  ) {
    return PanelType.SPECIAL;
  }

  return undefined;
}

const CODE_PREFIX_SPECS: Record<string, { type: PanelType; category: string }> = {
  IWP: { type: PanelType.WALL, category: "Internal Wall Panels" },
  EWP: { type: PanelType.WALL, category: "External Wall Panels" },
  EXW: { type: PanelType.WALL, category: "Extend Wall Panels" },
  WP: { type: PanelType.WALL, category: "Wall Panels" },
  BS: { type: PanelType.BEAM, category: "Beam Side Panels" },
  BB: { type: PanelType.BEAM, category: "Beam Bottom Panels" },
  BP: { type: PanelType.BEAM, category: "Beam Panels" },
  BEX: { type: PanelType.BEAM, category: "Beam Extension Panels" },
  SP: { type: PanelType.SLAB, category: "Slab Panels" },
  SO: { type: PanelType.SOFFIT, category: "Soffit Panels" },
  DP: { type: PanelType.DECK, category: "Deck Panels" },
  CP: { type: PanelType.COLUMN, category: "Column Panels" },
  IC: { type: PanelType.CORNER, category: "Internal Corner Panels" },
  EC: { type: PanelType.CORNER, category: "External Corner Panels" },
  KP: { type: PanelType.SPECIAL, category: "Kicker Panels" },
  CL: { type: PanelType.SPECIAL, category: "Closure Panels" },
  FP: { type: PanelType.SPECIAL, category: "Filler Panels" },
  RP: { type: PanelType.SPECIAL, category: "Rocker Panels" },
  DH: { type: PanelType.SPECIAL, category: "Drop Head Panels" },
  PH: { type: PanelType.SPECIAL, category: "Prop Head Panels" },
  DB: { type: PanelType.BEAM, category: "Deck Beam Panels" },
  ST: { type: PanelType.SPECIAL, category: "Stair Panels" },
  STF: { type: PanelType.SPECIAL, category: "Stair Formwork Panels" },
  LS: { type: PanelType.SPECIAL, category: "Lift Shaft Panels" },
  BH: { type: PanelType.SPECIAL, category: "Bulkhead Panels" },
  EP: { type: PanelType.SPECIAL, category: "Edge Panels" },
};

const MASTER_BY_ID = new Map<string, MasterPanelRecord>();
const MASTER_BY_SERIAL = new Map<string, MasterPanelRecord>();
const MASTER_BY_BARCODE = new Map<string, MasterPanelRecord>();
const MASTER_BY_CODE = new Map<string, MasterPanelRecord>();

for (const rec of MASTER_PANEL_DATABASE) {
  MASTER_BY_ID.set(rec.panelId.toUpperCase(), rec);
  MASTER_BY_SERIAL.set(rec.serialNumber.toUpperCase(), rec);
  MASTER_BY_BARCODE.set(rec.barcode.toUpperCase(), rec);
  MASTER_BY_CODE.set(rec.panelCode.toUpperCase(), rec);
}

function lookupMasterRecord(token: string): MasterPanelRecord | undefined {
  const clean = String(token || "").trim();
  if (!clean) return undefined;

  // Handle QR URL format like https://erp.construction.local/qr/panel/AFP-MST-0001
  const urlMatch = clean.match(/\/qr\/panel\/([A-Za-z0-9_-]+)/i);
  const candidate = (urlMatch ? urlMatch[1] : clean).trim().toUpperCase();

  return (
    MASTER_BY_ID.get(candidate) ||
    MASTER_BY_SERIAL.get(candidate) ||
    MASTER_BY_BARCODE.get(candidate) ||
    MASTER_BY_CODE.get(candidate)
  );
}

function parseDelimitedKeyValues(trimmed: string): Record<string, string> | null {
  // Format 1: key=value pairs separated by ; , | or newline
  if (trimmed.includes("=")) {
    const parts = trimmed.split(/[;|,\n]+/).map((p) => p.trim()).filter(Boolean);
    const out: Record<string, string> = {};
    for (const part of parts) {
      const eqIdx = part.indexOf("=");
      if (eqIdx > 0) {
        const k = part.slice(0, eqIdx).trim().toLowerCase();
        const v = part.slice(eqIdx + 1).trim();
        if (k && v) out[k] = v;
      }
    }
    if (Object.keys(out).length >= 2) {
      return out;
    }
  }

  // Format 2: pipe-separated "SERIAL|NAME|TYPE|SIZE|BUNDLE|WEIGHT"
  if (trimmed.includes("|")) {
    const cols = trimmed.split("|").map((c) => c.trim());
    if (cols.length >= 3 && cols[0]) {
      return {
        serialNumber: cols[0],
        panelName: cols[1] || "",
        panelType: cols[2] || "",
        size: cols[3] || "",
        bundleNumber: cols[4] || "",
        weightKg: cols[5] || "",
      };
    }
  }

  return null;
}

/**
 * Normalizes a scanned QR or barcode string into an uppercase serialNumber
 * and optional idCandidate. Supports both JSON payloads and plain text.
 */
export function normalizeScannedPanelCode(
  rawText: string
): NormalizedScannedPanelCode {
  const trimmed = String(rawText || "").trim();
  if (!trimmed) {
    return { raw: "", serialNumber: "", idCandidate: "", parsed: null };
  }

  try {
    const parsed = JSON.parse(trimmed);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const serialCandidate =
        parsed.serialNumber ??
        parsed.serial ??
        parsed.id ??
        parsed.panelId ??
        parsed.code ??
        parsed.panelCode ??
        trimmed;
      const idVal = parsed.id ?? parsed.panelId ?? parsed.code ?? serialCandidate;
      return {
        raw: trimmed,
        serialNumber: String(serialCandidate || "").trim().toUpperCase(),
        idCandidate: String(idVal || "").trim().toUpperCase(),
        parsed,
      };
    }
  } catch {
    // Try master URL or delimited formats below
  }

  const kv = parseDelimitedKeyValues(trimmed);
  if (kv) {
    const serialCandidate =
      kv.serialnumber || kv.serial || kv.sn || kv.id || kv.panelid || kv.code || trimmed;
    const idVal = kv.id || kv.panelid || kv.code || serialCandidate;
    return {
      raw: trimmed,
      serialNumber: String(serialCandidate || "").trim().toUpperCase(),
      idCandidate: String(idVal || "").trim().toUpperCase(),
      parsed: kv,
    };
  }

  const urlMatch = trimmed.match(/\/qr\/panel\/([A-Za-z0-9_-]+)/i);
  if (urlMatch) {
    const extractedId = urlMatch[1].toUpperCase();
    const master = lookupMasterRecord(extractedId);
    return {
      raw: trimmed,
      serialNumber: (master?.serialNumber || extractedId).toUpperCase(),
      idCandidate: extractedId,
      parsed: master ? { ...master } : null,
    };
  }

  const upper = trimmed.toUpperCase();
  return {
    raw: trimmed,
    serialNumber: upper,
    idCandidate: upper,
    parsed: null,
  };
}

/**
 * Extracts panel name, panel type, size, weight, bundle, etc. directly from
 * the scanned QR payload (JSON, delimited string, Master Panel Catalog match,
 * or structured panel code pattern). Rejects QR codes lacking panel metadata
 * so operators never have to fill panel type or panel name manually.
 */
export function extractPanelSpecsFromQr(rawText: string): ExtractedQrPanelSpecs {
  const normalized = normalizeScannedPanelCode(rawText);
  if (!normalized.serialNumber) {
    return {
      valid: false,
      serialNumber: "",
      reasonEn: "Invalid or empty scanned code.",
      reasonAm: "ባዶ ወይም ልክ ያልሆነ ኮድ።",
      source: "incomplete",
    };
  }

  const parsed = normalized.parsed;
  const masterMatch =
    lookupMasterRecord(normalized.raw) ||
    lookupMasterRecord(normalized.idCandidate) ||
    lookupMasterRecord(normalized.serialNumber) ||
    (parsed?.panelCode ? lookupMasterRecord(String(parsed.panelCode)) : undefined);

  // 1. JSON or Delimited QR payload containing panel fields
  if (parsed) {
    const rawName = String(
      parsed.panelName ?? parsed.panelname ?? parsed.name ?? parsed.title ?? masterMatch?.panelName ?? ""
    ).trim();
    const rawType = String(
      parsed.panelType ?? parsed.paneltype ?? parsed.type ?? masterMatch?.panelType ?? ""
    ).trim();
    const rawCategory = String(
      parsed.category ?? masterMatch?.category ?? ""
    ).trim();
    const rawCode = String(
      parsed.panelCode ?? parsed.panelcode ?? parsed.code ?? masterMatch?.panelCode ?? ""
    ).trim();

    let resolvedType =
      mapRawTypeToPanelType(rawType, rawCategory) ||
      (masterMatch ? mapRawTypeToPanelType(masterMatch.panelType, masterMatch.category) : undefined);

    // Try prefix fallback from panelCode if type wasn't explicitly named
    if (!resolvedType && rawCode) {
      const codePrefix = rawCode.split("-")[0]?.toUpperCase();
      if (codePrefix && CODE_PREFIX_SPECS[codePrefix]) {
        resolvedType = CODE_PREFIX_SPECS[codePrefix].type;
      }
    }

    const widthMm = Number(parsed.widthMm ?? parsed.width ?? masterMatch?.widthMm ?? 0);
    const heightMm = Number(parsed.heightMm ?? parsed.height ?? masterMatch?.heightMm ?? 0);
    const rawSize = String(
      parsed.size ??
        parsed.dimensions ??
        (widthMm > 0 && heightMm > 0 ? `${widthMm}x${heightMm} mm` : masterMatch ? `${masterMatch.widthMm}x${masterMatch.heightMm} mm` : "")
    ).trim();

    const parsedWeight = Number(parsed.weightKg ?? parsed.weight ?? parsed.weightkg ?? masterMatch?.weightKg ?? 0);
    const parsedArea = Number(
      parsed.areaM2 ??
        parsed.surfaceArea ??
        masterMatch?.areaM2 ??
        (widthMm > 0 && heightMm > 0 ? (widthMm * heightMm) / 1_000_000 : 0)
    );

    const panelName =
      rawName ||
      (resolvedType && rawSize ? `${resolvedType} (${rawSize})` : "") ||
      (rawCategory && rawSize ? `${rawCategory} ${rawSize}` : "");

    if (resolvedType && panelName) {
      return {
        valid: true,
        serialNumber: normalized.serialNumber,
        preferredId: normalized.idCandidate !== normalized.serialNumber ? normalized.idCandidate : undefined,
        panelName,
        panelCode: rawCode || undefined,
        category: rawCategory || undefined,
        type: resolvedType,
        size: rawSize || undefined,
        weight: parsedWeight > 0 ? parsedWeight : undefined,
        surfaceArea: parsedArea > 0 ? Number(parsedArea.toFixed(4)) : undefined,
        bundleNumber: String(parsed.bundleNumber ?? parsed.bundlenumber ?? parsed.bundle ?? "").trim() || undefined,
        floor: Number.isFinite(Number(parsed.floor)) && Number(parsed.floor) > 0 ? Number(parsed.floor) : undefined,
        manufacturerName: String(parsed.manufacturerName ?? parsed.manufacturer ?? masterMatch?.manufacturer ?? "").trim() || undefined,
        barcode: String(parsed.barcode ?? masterMatch?.barcode ?? "").trim() || undefined,
        qrCode: normalized.raw,
        status: (parsed.status as PanelStatus) || PanelStatus.ACTIVE,
        source: normalized.raw.trim().startsWith("{")
          ? "json"
          : normalized.raw.includes("/qr/panel/")
            ? "master_db"
            : "delimited",
      };
    }
  }

  // 2. Exact Master Catalog QR / URL / Serial / Barcode match
  if (masterMatch) {
    const mappedType =
      mapRawTypeToPanelType(masterMatch.panelType, masterMatch.category) || PanelType.WALL;
    return {
      valid: true,
      serialNumber: masterMatch.serialNumber.toUpperCase(),
      preferredId: masterMatch.panelId.toUpperCase(),
      panelName: masterMatch.panelName,
      panelCode: masterMatch.panelCode,
      category: masterMatch.category,
      type: mappedType,
      size: `${masterMatch.widthMm}x${masterMatch.heightMm} mm`,
      weight: masterMatch.weightKg,
      surfaceArea: masterMatch.areaM2,
      manufacturerName: masterMatch.manufacturer,
      barcode: masterMatch.barcode,
      qrCode: normalized.raw,
      status: PanelStatus.ACTIVE,
      source: "master_db",
    };
  }

  // 3. Structured panel code embedded in QR e.g. "IWP-600x2400-001" or "SP-450x1200"
  const patternMatch = normalized.serialNumber.match(
    /^([A-Z]{2,3})-(\d{2,4})X(\d{2,4})(?:-([A-Z0-9-]+))?$/i
  );
  if (patternMatch) {
    const prefix = patternMatch[1].toUpperCase();
    const width = Number(patternMatch[2]);
    const height = Number(patternMatch[3]);
    const spec = CODE_PREFIX_SPECS[prefix];
    if (spec && width > 0 && height > 0) {
      const areaM2 = Number(((width * height) / 1_000_000).toFixed(4));
      const weightKg = Number(Math.max(1.2, areaM2 * 19.8).toFixed(2));
      const sizeStr = `${width}x${height} mm`;
      return {
        valid: true,
        serialNumber: normalized.serialNumber,
        panelName: `${spec.category.replace(" Panels", "")} Panel ${sizeStr}`,
        panelCode: `${prefix}-${width}x${height}`,
        category: spec.category,
        type: spec.type,
        size: sizeStr,
        weight: weightKg,
        surfaceArea: areaM2,
        qrCode: normalized.raw,
        status: PanelStatus.ACTIVE,
        source: "code_pattern",
      };
    }
  }

  return {
    valid: false,
    serialNumber: normalized.serialNumber,
    reasonEn:
      "QR code does not contain panel type & name. Use a QR code carrying panel specs or master panel code.",
    reasonAm:
      "QR ኮዱ የፓነል አይነት እና ስም መረጃ የለውም። የፓነል መረጃ የያዘ ትክክለኛ QR ኮድ ይቃኙ።",
    source: "incomplete",
  };
}

/**
 * Checks whether a panel with the same serialNumber or id already exists.
 */
export function findDuplicatePanel(
  panels: AluminumFormworkPanel[],
  normalized: Pick<NormalizedScannedPanelCode, "serialNumber" | "idCandidate">
): AluminumFormworkPanel | undefined {
  const serialUpper = normalized.serialNumber.trim().toUpperCase();
  const idUpper = normalized.idCandidate.trim().toUpperCase();
  if (!serialUpper && !idUpper) return undefined;

  return (panels || []).find((p) => {
    const pId = String(p.id || "").trim().toUpperCase();
    const pSerial = String(p.serialNumber || "").trim().toUpperCase();
    if (serialUpper && (pSerial === serialUpper || pId === serialUpper)) {
      return true;
    }
    if (idUpper && (pId === idUpper || pSerial === idUpper)) {
      return true;
    }
    return false;
  });
}

let uniqueIdSequenceCounter = 0;

export function generateCollisionSafePanelId(
  serialNumber?: string,
  preferredId?: string,
  usedIds?: Set<string>
): string {
  const cleanPreferred = String(preferredId || "").trim().toUpperCase();
  if (
    cleanPreferred &&
    /^AFP-[A-Z0-9_-]{2,120}$/i.test(cleanPreferred) &&
    (!usedIds || !usedIds.has(cleanPreferred))
  ) {
    return cleanPreferred;
  }

  let candidate = "";
  let attempts = 0;
  do {
    uniqueIdSequenceCounter = (uniqueIdSequenceCounter + 1) % 1679616;
    const ts = Date.now().toString(36).toUpperCase();
    const seqPart = uniqueIdSequenceCounter.toString(36).toUpperCase().padStart(2, "0");
    const randPart = Math.random().toString(36).slice(2, 7).toUpperCase().padEnd(5, "0");
    const serialHint = String(serialNumber || "")
      .replace(/[^A-Za-z0-9]/g, "")
      .slice(-4)
      .toUpperCase();
    candidate = serialHint
      ? `AFP-${ts}-${serialHint}${seqPart}${randPart}`.slice(0, 48)
      : `AFP-${ts}-${seqPart}${randPart}`.slice(0, 48);
    attempts += 1;
  } while (usedIds && usedIds.has(candidate) && attempts < 10);

  return candidate;
}

function generateUniquePanelId(
  existingPanels: AluminumFormworkPanel[],
  preferredId?: string,
  serialNumber?: string,
  idStrategy: "sequential" | "unique" = "sequential"
): string {
  const usedIds = new Set(
    (existingPanels || []).map((p) => String(p.id || "").trim().toUpperCase())
  );

  if (idStrategy === "unique") {
    return generateCollisionSafePanelId(serialNumber, preferredId, usedIds);
  }

  const cleanPreferred = String(preferredId || "").trim();
  if (
    cleanPreferred &&
    /^AFP-/i.test(cleanPreferred) &&
    !usedIds.has(cleanPreferred.toUpperCase())
  ) {
    return cleanPreferred.toUpperCase();
  }

  let seq = (existingPanels || []).length + 1;
  let candidate = `AFP-${1000 + seq}`;
  while (usedIds.has(candidate.toUpperCase())) {
    seq += 1;
    candidate = `AFP-${1000 + seq}`;
  }
  return candidate;
}

/**
 * Shared panel + initial movement log builder used by both manual registration
 * and phone/hardware scan-to-register flows.
 */
export function buildPanelAndMovementLog(input: PanelCreationInput): {
  panel: AluminumFormworkPanel;
  log: PanelMovementLog;
} {
  const nowIso = new Date().toISOString();
  const initialCycles = Math.max(0, Math.floor(Number(input.initialCycles) || 0));
  const panelType = (input.type || PanelType.WALL) as PanelType;
  const designCycles = getDesignCycles(
    { type: panelType },
    input.lifeSettings?.perType,
    input.lifeSettings?.defaultCycles
  );
  const life = computePanelLife(initialCycles, designCycles);

  const panelId = generateUniquePanelId(
    input.existingPanels,
    input.preferredId,
    input.serialNumber,
    input.idStrategy || "sequential"
  );
  const location = input.location?.trim() || "Digital Bole Heights";
  const zone = input.zone?.trim() || "Zone A";
  const building = input.building?.trim() || "Block A";
  const sizeStr = input.size?.trim() || "1200x600 mm";
  const panelName = input.panelName?.trim() || `${panelType} (${sizeStr})`;

  const panel: AluminumFormworkPanel = {
    id: panelId,
    serialNumber: String(input.serialNumber || "").trim().toUpperCase(),
    panelName,
    ...(input.panelCode ? { panelCode: input.panelCode.trim().toUpperCase() } : {}),
    ...(input.category ? { category: input.category.trim() } : {}),
    bundleNumber: input.bundleNumber?.trim() || "N/A",
    size: sizeStr,
    type: panelType,
    quantity: Math.max(1, Number(input.quantity) || 1),
    location,
    zone,
    status: (input.status || PanelStatus.ACTIVE) as PanelStatus,
    usageCount: initialCycles,
    castingCyclesCount: initialCycles,
    remainingUsefulLifePercent: life.remainingPercent,
    maintenanceCount: 0,
    totalRepairCost: 0,
    createdAt: nowIso,
    weight: Number(input.weight) || 14.5,
    ...(input.surfaceArea ? { surfaceArea: input.surfaceArea } : {}),
    floor: Number(input.floor) || 1,
    building,
    ...(input.manufacturerName ? { manufacturerName: input.manufacturerName } : {}),
    ...(input.barcode ? { barcode: input.barcode } : {}),
    ...(input.qrCode ? { qrCode: input.qrCode } : {}),
    photo:
      input.photo ||
      "https://images.unsplash.com/photo-1590069261209-f8e9b8642343?w=400",
  };

  const log: PanelMovementLog = {
    id: `PMV-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    panelId,
    fromLocation: "Central Dispatch",
    fromZone: "Registration",
    toLocation: location,
    toZone: `${building} / ${zone}`,
    timestamp: nowIso,
    movedBy: input.currentUserName || "System User",
    notes: input.movementNotes || "Initial panel registration and site assignment",
  };

  return { panel, log };
}

export function loadPendingPanelScans(): PendingPanelScanItem[] {
  try {
    if (typeof window === "undefined" || !window.localStorage) return [];
    const raw = window.localStorage.getItem(PENDING_PANEL_SCANS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function savePendingPanelScans(items: PendingPanelScanItem[]): void {
  try {
    if (typeof window === "undefined" || !window.localStorage) return;
    window.localStorage.setItem(
      PENDING_PANEL_SCANS_STORAGE_KEY,
      JSON.stringify(items)
    );
  } catch {
    // Ignore storage quota / private mode failures
  }
}

export function loadHardwareScannerConfig(): HardwareScannerConfig {
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return DEFAULT_HARDWARE_SCANNER_CONFIG;
    }
    const raw = window.localStorage.getItem(HARDWARE_SCANNER_CONFIG_STORAGE_KEY);
    if (!raw) return DEFAULT_HARDWARE_SCANNER_CONFIG;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") {
      return DEFAULT_HARDWARE_SCANNER_CONFIG;
    }
    const term =
      parsed.terminator === "Tab" || parsed.terminator === "Both"
        ? parsed.terminator
        : "Enter";
    return {
      enabled: Boolean(parsed.enabled),
      terminator: term,
      prefixToStrip: String(parsed.prefixToStrip || ""),
      suffixToStrip: String(parsed.suffixToStrip || ""),
    };
  } catch {
    return DEFAULT_HARDWARE_SCANNER_CONFIG;
  }
}

export function saveHardwareScannerConfig(config: HardwareScannerConfig): void {
  try {
    if (typeof window === "undefined" || !window.localStorage) return;
    window.localStorage.setItem(
      HARDWARE_SCANNER_CONFIG_STORAGE_KEY,
      JSON.stringify(config)
    );
  } catch {
    // Ignore storage errors
  }
}

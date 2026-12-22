import {
  AluminumFormworkPanel,
  MasterProjectRecord,
  PanelMovementLog,
  PanelStatus,
  PanelType,
  ProjectZone,
  RegisteredSite,
  UserRole,
} from "../types";
import {
  computePanelLife,
  getDesignCycles,
  PanelDesignLifeSettings,
} from "./panelLifeService";
import type { MasterPanelRecord } from "../data/panelMasterDatabase";
import type { HardwareScannerTerminator } from "../hooks/useHardwareScanner";
import {
  KUMKANG_MANUFACTURER_NAME,
  KUMKANG_PANEL_CODE_SPECS,
  isKumkangManufacturerToken,
  normalizeManufacturerName,
  parseColonKeyValueLines,
  parseKumkangFactoryLabel,
  parseKumkangPanelCode,
} from "./kumkangPanelDecoder";

export const PENDING_PANEL_SCANS_STORAGE_KEY = "ovid_pending_panel_scans";
export const HARDWARE_SCANNER_CONFIG_STORAGE_KEY = "ovid_hardware_scanner_config";

export type QrPayloadFormat =
  | "JSON"
  | "delimited"
  | "plain serial"
  | "URL"
  | "numeric barcode";

export function detectQrPayloadFormat(rawText: string): QrPayloadFormat {
  const trimmed = String(rawText || "").trim();
  if (!trimmed) return "plain serial";
  if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return "JSON";
      }
    } catch {
      // fall through
    }
  }
  if (/^https?:\/\//i.test(trimmed) || /\/qr\/panel\//i.test(trimmed)) {
    return "URL";
  }
  if (/^\d{6,}$/.test(trimmed)) {
    return "numeric barcode";
  }
  if (
    trimmed.includes("|") ||
    trimmed.includes(";") ||
    trimmed.includes("=") ||
    /\n/.test(trimmed) ||
    /,\s*[^,\s]/.test(trimmed) ||
    /[A-Za-z]\s*:\s*\S/.test(trimmed)
  ) {
    return "delimited";
  }
  return "plain serial";
}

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
  qrProjectName?: string; // Informational only — never used for location/filtering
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
  qrProjectName?: string;
  initialCycles?: number;
  currentUserName: string;
  movementNotes?: string;
  existingPanels: AluminumFormworkPanel[];
  lifeSettings: PanelDesignLifeSettings;
  preferredId?: string;
  idStrategy?: "sequential" | "unique";
  registeredBy?: string;
  registeredByUid?: string;
  syncStatus?: "synced" | "pending" | "failed";
}

export interface PendingPanelScanItem {
  panel: AluminumFormworkPanel;
  log: PanelMovementLog;
  queuedAt: string;
  status?: "pending" | "failed";
  error?: string;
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
    combined.includes("prop head") ||
    combined.includes("lift shaft") ||
    combined.includes("bulkhead") ||
    combined.includes("edge") ||
    combined.includes("chajja") ||
    combined.includes("spandrel") ||
    combined.includes("parapet") ||
    combined.includes("jamb") ||
    combined.includes("lintel") ||
    combined.includes("sunk") ||
    combined.includes("special")
  ) {
    return PanelType.SPECIAL;
  }

  return undefined;
}

const CODE_PREFIX_SPECS: Record<string, { type: PanelType; category: string }> = Object.fromEntries(
  Object.entries(KUMKANG_PANEL_CODE_SPECS).map(([k, v]) => [k, { type: v.type, category: v.category }])
);

function lookupMasterRecord(
  token: string,
  records: MasterPanelRecord[] = []
): MasterPanelRecord | undefined {
  if (!records.length) return undefined;
  const clean = String(token || "").trim();
  if (!clean) return undefined;

  const urlMatch = clean.match(/\/qr\/panel\/([A-Za-z0-9_-]+)/i);
  const candidate = (urlMatch ? urlMatch[1] : clean).trim().toUpperCase();

  return records.find(
    (rec) =>
      String(rec.panelId || "").toUpperCase() === candidate ||
      String(rec.serialNumber || "").toUpperCase() === candidate ||
      String(rec.barcode || "").toUpperCase() === candidate ||
      String(rec.panelCode || "").toUpperCase() === candidate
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

  // Format 3: multiline/delimited "KEY: VALUE" sticker labels (e.g. Kumkang Kind tags)
  const colonKv = parseColonKeyValueLines(trimmed);
  if (colonKv) {
    return colonKv;
  }

  return null;
}

/**
 * Normalizes a scanned QR or barcode string into an uppercase serialNumber
 * and optional idCandidate. Supports both JSON payloads and plain text.
 */
export function normalizeScannedPanelCode(
  rawText: string,
  existingMasterRecords: MasterPanelRecord[] = []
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
        parsed.serialNo ??
        parsed.serial_no ??
        parsed.serial ??
        parsed.sn ??
        parsed.id ??
        parsed.panelId ??
        parsed.panel_id ??
        parsed.code ??
        parsed.panelCode ??
        parsed.panel_code ??
        trimmed;
      const idVal =
        parsed.id ??
        parsed.panelId ??
        parsed.panel_id ??
        parsed.code ??
        parsed.panelCode ??
        parsed.panel_code ??
        serialCandidate;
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
      kv.serialnumber || kv.serialno || kv.serial || kv.sn || kv.id || kv.panelid || kv.panelcode || kv.code || trimmed;
    const idVal = kv.id || kv.panelid || kv.panelcode || kv.code || serialCandidate;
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
    const master = lookupMasterRecord(extractedId, existingMasterRecords);
    return {
      raw: trimmed,
      serialNumber: (master?.serialNumber || extractedId).toUpperCase(),
      idCandidate: extractedId,
      parsed: master ? { ...master } : null,
    };
  }

  const factoryLabel = parseKumkangFactoryLabel(trimmed);
  if (factoryLabel) {
    return {
      raw: trimmed,
      serialNumber: factoryLabel.serialNumber,
      idCandidate: factoryLabel.serialNumber,
      parsed: null,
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
export function extractPanelSpecsFromQr(
  rawText: string,
  existingMasterRecords: MasterPanelRecord[] = []
): ExtractedQrPanelSpecs {
  const normalized = normalizeScannedPanelCode(rawText, existingMasterRecords);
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
    lookupMasterRecord(normalized.raw, existingMasterRecords) ||
    lookupMasterRecord(normalized.idCandidate, existingMasterRecords) ||
    lookupMasterRecord(normalized.serialNumber, existingMasterRecords) ||
    (parsed?.panelCode ? lookupMasterRecord(String(parsed.panelCode), existingMasterRecords) : undefined);

  // 1. JSON or Delimited QR payload containing panel fields (or Kumkang code inside payload)
  if (parsed) {
    const rawName = String(
      parsed.panelName ??
        parsed.panelname ??
        parsed.panel_name ??
        parsed.name ??
        parsed.title ??
        masterMatch?.panelName ??
        ""
    ).trim();
    const rawType = String(
      parsed.panelType ??
        parsed.paneltype ??
        parsed.panel_type ??
        parsed.type ??
        masterMatch?.panelType ??
        ""
    ).trim();
    const rawCategory = String(
      parsed.category ?? masterMatch?.category ?? ""
    ).trim();
    const rawCode = String(
      parsed.panelCode ??
        parsed.panelcode ??
        parsed.panel_code ??
        parsed.code ??
        masterMatch?.panelCode ??
        ""
    ).trim();

    const parsedFromCode =
      (rawCode ? parseKumkangPanelCode(rawCode) : null) ||
      parseKumkangPanelCode(normalized.serialNumber);

    let resolvedType =
      mapRawTypeToPanelType(rawType, rawCategory) ||
      (masterMatch ? mapRawTypeToPanelType(masterMatch.panelType, masterMatch.category) : undefined) ||
      parsedFromCode?.type;

    // Try prefix fallback from panelCode if type wasn't explicitly named
    if (!resolvedType && rawCode) {
      const codePrefix = rawCode.split(/[\s\-_/]+/)[0]?.toUpperCase();
      if (codePrefix && CODE_PREFIX_SPECS[codePrefix]) {
        resolvedType = CODE_PREFIX_SPECS[codePrefix].type;
      }
    }

    const widthMm = Number(
      parsed.widthMm ?? parsed.width_mm ?? parsed.width ?? masterMatch?.widthMm ?? parsedFromCode?.widthMm ?? 0
    );
    const heightMm = Number(
      parsed.heightMm ??
        parsed.height_mm ??
        parsed.height ??
        parsed.lengthMm ??
        parsed.length_mm ??
        parsed.length ??
        masterMatch?.heightMm ??
        parsedFromCode?.heightMm ??
        0
    );
    const rawSize = String(
      parsed.size ??
        parsed.dimensions ??
        parsed.dimension ??
        parsed.dim ??
        (widthMm > 0 && heightMm > 0
          ? `${widthMm}x${heightMm} mm`
          : masterMatch
            ? `${masterMatch.widthMm}x${masterMatch.heightMm} mm`
            : parsedFromCode?.size || "")
    ).trim();

    const rawWeightVal = String(
      parsed.weightKg ?? parsed.weight_kg ?? parsed.weight ?? parsed.weightkg ?? parsed.wt ?? masterMatch?.weightKg ?? ""
    ).replace(/[^\d.]/g, "");
    const parsedWeight = Number(rawWeightVal) || parsedFromCode?.weight || 0;
    const parsedArea = Number(
      parsed.areaM2 ??
        parsed.area_m2 ??
        parsed.area ??
        parsed.surfaceArea ??
        masterMatch?.areaM2 ??
        (widthMm > 0 && heightMm > 0 ? (widthMm * heightMm) / 1_000_000 : parsedFromCode?.surfaceArea || 0)
    );

    const panelName =
      rawName ||
      parsedFromCode?.panelName ||
      (resolvedType && rawSize ? `${resolvedType} (${rawSize})` : "") ||
      (rawCategory && rawSize ? `${rawCategory} ${rawSize}` : "");

    const rawManufacturer = String(
      parsed.manufacturerName ??
        parsed.manufacturername ??
        parsed.manufacturer ??
        parsed.mfr ??
        parsed.brand ??
        parsed.maker ??
        parsed.vendor ??
        masterMatch?.manufacturer ??
        parsedFromCode?.manufacturerName ??
        ""
    ).trim();

    const normalizedManufacturer =
      normalizeManufacturerName(rawManufacturer) ||
      (isKumkangManufacturerToken(String(parsed.system || "")) ||
      isKumkangManufacturerToken(normalized.raw)
        ? KUMKANG_MANUFACTURER_NAME
        : undefined);

    const rawQrProject = String(
      parsed.projectName ??
        parsed.projectname ??
        parsed.project ??
        parsed.site ??
        parsed.sitename ??
        parsed.siteName ??
        parsed.location ??
        parsed.allocatedSite ??
        ""
    ).trim();

    if (resolvedType && panelName) {
      return {
        valid: true,
        serialNumber: normalized.serialNumber,
        preferredId: normalized.idCandidate !== normalized.serialNumber ? normalized.idCandidate : undefined,
        panelName,
        panelCode: rawCode || parsedFromCode?.panelCode || undefined,
        category: rawCategory || parsedFromCode?.category || undefined,
        type: resolvedType,
        size: rawSize || undefined,
        weight: parsedWeight > 0 ? parsedWeight : undefined,
        surfaceArea: parsedArea > 0 ? Number(parsedArea.toFixed(4)) : undefined,
        bundleNumber: String(parsed.bundleNumber ?? parsed.bundlenumber ?? parsed.bundle ?? "").trim() || undefined,
        // Intentionally ignore QR project/site/location/building/zone/floor — session selection wins.
        qrProjectName: rawQrProject || undefined,
        manufacturerName: normalizedManufacturer,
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

  // 3a. Real Kumkang Kind space-separated factory sticker label, e.g.:
  // "V1250500021847 AL-WALL RK 600*2450 KUMKANG KIND(EUMSEONG) KINGS TOWER"
  const factoryLabel = parseKumkangFactoryLabel(normalized.raw);
  if (factoryLabel) {
    return {
      valid: true,
      serialNumber: factoryLabel.serialNumber,
      panelName: factoryLabel.panelName,
      panelCode: factoryLabel.panelCode,
      category: factoryLabel.category,
      type: factoryLabel.type,
      size: factoryLabel.size,
      weight: factoryLabel.weight,
      surfaceArea: factoryLabel.surfaceArea,
      manufacturerName: factoryLabel.manufacturerName,
      qrProjectName: factoryLabel.qrProjectName, // Informational only — selected session project wins!
      qrCode: normalized.raw,
      status: PanelStatus.ACTIVE,
      source: "code_pattern",
    };
  }

  // 3b. Structured Kumkang Kind / aluminum formwork panel code (1D/2D/3D, with or without KK/KUMKANG prefix)
  const kumkangParsed =
    parseKumkangPanelCode(normalized.raw) ||
    parseKumkangPanelCode(normalized.serialNumber);
  if (kumkangParsed) {
    return {
      valid: true,
      serialNumber: normalized.serialNumber,
      panelName: kumkangParsed.panelName,
      panelCode: kumkangParsed.panelCode,
      category: kumkangParsed.category,
      type: kumkangParsed.type,
      size: kumkangParsed.size,
      weight: kumkangParsed.weight,
      surfaceArea: kumkangParsed.surfaceArea,
      manufacturerName: kumkangParsed.manufacturerName,
      qrCode: normalized.raw,
      status: PanelStatus.ACTIVE,
      source: "code_pattern",
    };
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
  const location = String(input.location || "").trim();
  if (!location) {
    throw new Error("A registered project must be selected before creating a panel.");
  }
  const zone = String(input.zone || "").trim() || "Zone A";
  const building = String(input.building || "").trim() || "Block 1";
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
    ...(input.qrProjectName?.trim() ? { qrProjectName: input.qrProjectName.trim() } : {}),
    registeredBy: input.registeredBy || input.currentUserName || "System User",
    ...(input.registeredByUid ? { registeredByUid: input.registeredByUid } : {}),
    ...(input.syncStatus ? { syncStatus: input.syncStatus } : {}),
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

export interface ProjectScanOption {
  name: string;
  buildings: string[];
  zonesByBuilding: Record<string, Array<{ label: string; zone: string; floor: number }>>;
}

function zoneLetter(index: number): string {
  return String.fromCharCode(65 + (index % 26));
}

/**
 * Derives dropdown options for Project -> Building -> Zone/Floor strictly from
 * registered master data (registeredSites + masterProjects + projectZones).
 */
export function deriveProjectScanOptions(
  registeredSites: RegisteredSite[] = [],
  masterProjects: MasterProjectRecord[] = [],
  projectZones: ProjectZone[] = []
): ProjectScanOption[] {
  const byProject = new Map<string, ProjectScanOption>();

  const ensureProject = (rawName: string): ProjectScanOption | null => {
    const name = String(rawName || "").trim();
    if (!name) return null;
    const key = name.toLowerCase();
    let entry = byProject.get(key);
    if (!entry) {
      entry = { name, buildings: [], zonesByBuilding: {} };
      byProject.set(key, entry);
    }
    return entry;
  };

  const addBuildingZone = (
    entry: ProjectScanOption,
    buildingName: string,
    zoneLabel: string,
    zoneName: string,
    floor: number
  ) => {
    const b = String(buildingName || "").trim();
    const zLabel = String(zoneLabel || "").trim();
    const zName = String(zoneName || "").trim();
    if (!b || !zName) return;
    if (!entry.buildings.includes(b)) {
      entry.buildings.push(b);
    }
    if (!entry.zonesByBuilding[b]) {
      entry.zonesByBuilding[b] = [];
    }
    if (!entry.zonesByBuilding[b].some((item) => item.label === zLabel)) {
      entry.zonesByBuilding[b].push({ label: zLabel, zone: zName, floor });
    }
  };

  for (const site of registeredSites) {
    const entry = ensureProject(site.projectName);
    if (!entry) continue;
    const bCount = Math.max(0, Math.min(20, Math.floor(Number(site.buildingsCount) || 0)));
    const fCount = Math.max(0, Math.min(30, Math.floor(Number(site.floorsCount) || 0)));
    const zCount = Math.max(0, Math.min(10, Math.floor(Number(site.zonesPerFloor) || 0)));

    if (bCount > 0) {
      for (let bIdx = 1; bIdx <= bCount; bIdx += 1) {
        const bName = `Block ${String.fromCharCode(64 + ((bIdx - 1) % 26) + 1)}${bIdx > 26 ? bIdx : ""}`;
        const floors = fCount > 0 ? fCount : 1;
        const zonesPerFl = zCount > 0 ? zCount : 1;
        for (let fl = 1; fl <= floors; fl += 1) {
          for (let z = 0; z < zonesPerFl; z += 1) {
            const zName = `Zone ${zoneLetter(z)}`;
            addBuildingZone(entry, bName, `Floor ${fl} · ${zName}`, zName, fl);
          }
        }
      }
    }
  }

  for (const mp of masterProjects) {
    ensureProject(mp.name);
  }

  // Merge matching real ProjectZone records into their project (or into any single/matching project)
  for (const pz of projectZones) {
    const bLabel = String(pz.building || pz.block || pz.tower || "").trim();
    const zName = String(pz.zone || "").trim();
    const fl = Number(pz.floor) || 1;
    if (!bLabel || !zName) continue;

    for (const entry of byProject.values()) {
      const pLower = entry.name.toLowerCase();
      const bLower = bLabel.toLowerCase();
      if (bLower.includes(pLower) || pLower.includes(bLower) || byProject.size === 1) {
        addBuildingZone(entry, bLabel, `Floor ${fl} · ${zName}`, zName, fl);
      } else if (entry.buildings.length === 0) {
        // Offer registered project zones when the master project has no explicit buildingsCount yet
        addBuildingZone(entry, bLabel, `Floor ${fl} · ${zName}`, zName, fl);
      }
    }
  }

  return Array.from(byProject.values()).sort((a, b) => a.name.localeCompare(b.name));
}

export function evaluateQrProjectMismatch(
  qrProjectName: string | undefined,
  selectedProject: string
): { mismatched: boolean; qrProjectName?: string; selectedProject: string } {
  const qr = String(qrProjectName || "").trim();
  const sel = String(selectedProject || "").trim();
  if (!qr || !sel) {
    return { mismatched: false, qrProjectName: qr || undefined, selectedProject: sel };
  }
  return {
    mismatched: qr.toLowerCase() !== sel.toLowerCase(),
    qrProjectName: qr,
    selectedProject: sel,
  };
}

export function classifyScannedDuplicate(
  existing: AluminumFormworkPanel | undefined,
  selectedProject: string
): "none" | "same_project" | "other_project" {
  if (!existing) return "none";
  const existingLoc = String(existing.location || "").trim().toLowerCase();
  const selectedLoc = String(selectedProject || "").trim().toLowerCase();
  if (existingLoc && selectedLoc && existingLoc === selectedLoc) {
    return "same_project";
  }
  return "other_project";
}

/**
 * Re-assigns an existing panel to a newly selected project/building/zone/floor
 * while preserving id, serialNumber, casting cycles, and remaining life.
 */
export function buildPanelReassignment(
  existing: AluminumFormworkPanel,
  target: {
    location: string;
    building: string;
    zone: string;
    floor?: number;
    qrProjectName?: string;
  },
  movedBy: string
): { updatedPanel: AluminumFormworkPanel; log: PanelMovementLog } {
  const nowIso = new Date().toISOString();
  const nextLocation = String(target.location || "").trim();
  if (!nextLocation) {
    throw new Error("A registered project must be selected to re-assign a panel.");
  }
  const nextBuilding = String(target.building || "").trim();
  const nextZone = String(target.zone || "").trim();
  const nextFloor = Number.isFinite(Number(target.floor)) && Number(target.floor) > 0
    ? Number(target.floor)
    : existing.floor || 1;

  const updatedPanel: AluminumFormworkPanel = {
    ...existing,
    location: nextLocation,
    building: nextBuilding || existing.building,
    zone: nextZone || existing.zone,
    floor: nextFloor,
    ...(target.qrProjectName?.trim() ? { qrProjectName: target.qrProjectName.trim() } : {}),
  };

  const log: PanelMovementLog = {
    id: `PMV-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    panelId: existing.id,
    fromLocation: existing.location || "Unassigned",
    fromZone: [existing.building, existing.zone].filter(Boolean).join(" / ") || "—",
    toLocation: nextLocation,
    toZone: [nextBuilding, nextZone].filter(Boolean).join(" / ") || "—",
    timestamp: nowIso,
    movedBy: movedBy || "System User",
    notes: "re-assigned by scan",
  };

  return { updatedPanel, log };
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

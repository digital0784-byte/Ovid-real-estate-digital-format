export const CAMERA_PREFERENCE_STORAGE_KEY = "ovid_qr_preferred_camera_v1";

export interface CameraDeviceInfo {
  id: string;
  label: string;
}

const FRONT_PATTERN = /front|user|selfie|facetime|ፊት/i;
const REAR_PATTERN = /back|rear|environment|world|main|arrière|trasera|ጀርባ/i;
const AVOID_AUX_PATTERN = /ultra|wide|tele|macro|depth|ir|mono|bokeh|0\.5x/i;

export function isFrontCameraLabel(label?: string): boolean {
  return FRONT_PATTERN.test(String(label || ""));
}

export function isRearCameraLabel(label?: string): boolean {
  return REAR_PATTERN.test(String(label || "")) && !isFrontCameraLabel(label);
}

/**
 * Lower score = higher preference for primary rear camera scanning.
 */
export function rankRearCamera(label?: string): number {
  const clean = String(label || "").trim();
  if (!clean) return 15;
  if (FRONT_PATTERN.test(clean)) return 100;
  const isBack = REAR_PATTERN.test(clean);
  const isAux = AVOID_AUX_PATTERN.test(clean);
  if (isBack && !isAux) {
    if (/\b0\b|main|primary/i.test(clean)) return 0;
    return 1;
  }
  if (isBack && isAux) return 5;
  if (!isAux) return 10;
  return 20;
}

export function sortCamerasRearFirst(devices: CameraDeviceInfo[]): CameraDeviceInfo[] {
  return [...devices].sort((a, b) => rankRearCamera(a.label) - rankRearCamera(b.label));
}

export function pickPreferredCamera(
  devices: CameraDeviceInfo[],
  savedCameraId?: string | null
): CameraDeviceInfo | null {
  if (!devices || devices.length === 0) return null;
  if (savedCameraId) {
    const saved = devices.find((d) => d.id === savedCameraId);
    if (saved) return saved;
  }
  return sortCamerasRearFirst(devices)[0];
}

export function pickOppositeCamera(
  devices: CameraDeviceInfo[],
  currentCameraId?: string | null
): CameraDeviceInfo | null {
  if (!devices || devices.length === 0) return null;
  if (devices.length === 1) return devices[0];

  const sorted = sortCamerasRearFirst(devices);
  const currentIdx = sorted.findIndex((d) => d.id === currentCameraId);
  const current = currentIdx >= 0 ? sorted[currentIdx] : sorted[0];
  const currentlyFront = isFrontCameraLabel(current.label);

  if (currentlyFront) {
    const rear = sorted.find((d) => d.id !== current.id && !isFrontCameraLabel(d.label));
    if (rear) return rear;
  } else {
    const front = sorted.find((d) => d.id !== current.id && isFrontCameraLabel(d.label));
    if (front) return front;
  }

  return sorted[(Math.max(0, currentIdx) + 1) % sorted.length];
}

/**
 * Computes an adaptive QR box: ~70% of shorter edge, minimum 200px (capped to viewfinder if smaller).
 */
export function computeQrBox(viewfinderWidth: number, viewfinderHeight: number): {
  width: number;
  height: number;
} {
  const minEdge = Math.max(0, Math.min(viewfinderWidth || 300, viewfinderHeight || 300));
  const target = Math.max(200, Math.floor(minEdge * 0.7));
  const size = minEdge > 0 && minEdge < 200 ? Math.max(120, Math.floor(minEdge * 0.85)) : Math.min(target, minEdge || target);
  return { width: size, height: size };
}

export function loadSavedCameraId(): string {
  try {
    if (typeof window === "undefined" || !window.localStorage) return "";
    return String(window.localStorage.getItem(CAMERA_PREFERENCE_STORAGE_KEY) || "").trim();
  } catch {
    return "";
  }
}

export function saveCameraId(cameraId: string): void {
  try {
    if (typeof window === "undefined" || !window.localStorage) return;
    const clean = String(cameraId || "").trim();
    if (clean) {
      window.localStorage.setItem(CAMERA_PREFERENCE_STORAGE_KEY, clean);
    } else {
      window.localStorage.removeItem(CAMERA_PREFERENCE_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function hasRealCameraLabels(devices: CameraDeviceInfo[]): boolean {
  return devices.some((d) => Boolean(d.label && !/^Camera \d+$/i.test(d.label.trim())));
}

export interface VideoStartCandidate {
  kind: "saved" | "exact_env" | "ideal_env" | "device" | "front";
  config: string | MediaTrackConstraints;
  cameraId?: string;
}

export function buildCameraStartCandidates(options: {
  explicitCameraId?: string;
  savedCameraId?: string;
  preferQuality?: boolean;
}): VideoStartCandidate[] {
  const quality = options.preferQuality !== false
    ? { width: { ideal: 1280 }, height: { ideal: 720 } }
    : {};

  if (options.explicitCameraId) {
    return [
      {
        kind: "device",
        config: { deviceId: { exact: options.explicitCameraId }, ...quality },
        cameraId: options.explicitCameraId,
      },
      {
        kind: "device",
        config: options.explicitCameraId,
        cameraId: options.explicitCameraId,
      },
    ];
  }

  const candidates: VideoStartCandidate[] = [];
  if (options.savedCameraId) {
    candidates.push({
      kind: "saved",
      config: { deviceId: { exact: options.savedCameraId }, ...quality },
      cameraId: options.savedCameraId,
    });
    candidates.push({
      kind: "saved",
      config: options.savedCameraId,
      cameraId: options.savedCameraId,
    });
  }

  candidates.push(
    {
      kind: "exact_env",
      config: { facingMode: { exact: "environment" }, ...quality },
    },
    {
      kind: "exact_env",
      config: { facingMode: { exact: "environment" } },
    },
    {
      kind: "ideal_env",
      config: { facingMode: "environment", ...quality },
    },
    {
      kind: "ideal_env",
      config: { facingMode: "environment" },
    }
  );

  return candidates;
}

import React, { useEffect, useRef, useState, useCallback } from "react";
import { Html5Qrcode, Html5QrcodeSupportedFormats } from "html5-qrcode";
import {
  X,
  Camera,
  AlertCircle,
  RefreshCw,
  CheckCircle2,
  Scan,
  Flashlight,
  ExternalLink,
  ImagePlus,
  SwitchCamera,
  Focus,
  ZoomIn,
} from "lucide-react";
import {
  buildCameraStartCandidates,
  CameraDeviceInfo,
  computeQrBox,
  hasRealCameraLabels,
  isFrontCameraLabel,
  loadSavedCameraId,
  pickOppositeCamera,
  rankRearCamera,
  saveCameraId,
  sortCamerasRearFirst,
} from "../utils/qrCameraHelpers";

export interface ScannedQrPayload {
  raw: string;
  type?: "material" | "panel" | string;
  id?: string;
  name?: string;
  unit?: string;
  panelType?: string;
  zone?: string;
  category?: string;
  dimensions?: string;
  serialNumber?: string;
  [key: string]: any;
}

export interface QrScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onScanSuccess: (payload: ScannedQrPayload) => void;
  title?: string;
  description?: string;
  expectedType?: "material" | "panel" | "any";
  isAmharic?: boolean;
  continuous?: boolean;
  stickyBanner?: string;
}

function playScanBeep() {
  try {
    const AudioCtx =
      window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.12);
    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 200);
  } catch {
    // Ignore audio feedback errors in restricted browsers
  }
}

function triggerScanFeedback() {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(80);
    }
  } catch {
    // Ignore vibration errors
  }
  playScanBeep();
}

export const QrScannerModal: React.FC<QrScannerModalProps> = ({
  isOpen,
  onClose,
  onScanSuccess,
  title,
  description,
  expectedType = "any",
  isAmharic = false,
  continuous = false,
  stickyBanner,
}) => {
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isPermissionDenied, setIsPermissionDenied] = useState(false);
  const [isInitializing, setIsInitializing] = useState(true);
  const [scannedResult, setScannedResult] = useState<ScannedQrPayload | null>(null);
  const [availableCameras, setAvailableCameras] = useState<CameraDeviceInfo[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>(() => loadSavedCameraId());
  const [activeCameraLabel, setActiveCameraLabel] = useState<string>("");
  const [isFrontActive, setIsFrontActive] = useState<boolean>(false);
  const [isSwitchingCamera, setIsSwitchingCamera] = useState<boolean>(false);
  const [isTorchOn, setIsTorchOn] = useState(false);
  const [supportsTorch, setSupportsTorch] = useState(false);
  const [zoomRange, setZoomRange] = useState<{ min: number; max: number; step: number } | null>(null);
  const [zoomValue, setZoomValue] = useState<number>(1);
  const [refocusPulse, setRefocusPulse] = useState<{ x: number; y: number } | null>(null);
  const [photoScanError, setPhotoScanError] = useState<string | null>(null);
  const [isScanningPhoto, setIsScanningPhoto] = useState(false);
  const [isInIframe, setIsInIframe] = useState(false);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const selectedCameraIdRef = useRef<string>(loadSavedCameraId());
  const isFrontActiveRef = useRef<boolean>(false);
  const continuousCooldownUntilRef = useRef<number>(0);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const refocusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const isMountedRef = useRef<boolean>(true);
  const opLockRef = useRef<Promise<void>>(Promise.resolve());

  const onScanSuccessRef = useRef(onScanSuccess);
  onScanSuccessRef.current = onScanSuccess;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const continuousRef = useRef(continuous);
  continuousRef.current = continuous;
  const isAmharicRef = useRef(isAmharic);
  isAmharicRef.current = isAmharic;

  const readerElementId = "real-qr-camera-stream-viewport";
  const fileScanElementId = "qr-file-scan-buffer";

  useEffect(() => {
    selectedCameraIdRef.current = selectedCameraId;
  }, [selectedCameraId]);

  useEffect(() => {
    isFrontActiveRef.current = isFrontActive;
  }, [isFrontActive]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (refocusTimerRef.current) clearTimeout(refocusTimerRef.current);
    };
  }, []);

  useEffect(() => {
    try {
      setIsInIframe(typeof window !== "undefined" && window.self !== window.top);
    } catch {
      setIsInIframe(true);
    }
  }, [isOpen]);

  const stopOrphanVideoStreams = useCallback(() => {
    try {
      const container = document.getElementById(readerElementId);
      if (!container) return;
      const videos = container.querySelectorAll("video");
      videos.forEach((video) => {
        const stream = video.srcObject as MediaStream | null;
        if (stream && typeof stream.getTracks === "function") {
          stream.getTracks().forEach((track) => {
            try {
              track.enabled = false;
              track.stop();
            } catch {}
          });
        }
        try {
          video.pause();
          video.srcObject = null;
        } catch {}
      });
    } catch {}
  }, []);

  const stopScanner = useCallback(async () => {
    if (flashTimerRef.current) {
      clearTimeout(flashTimerRef.current);
      flashTimerRef.current = null;
    }
    const active = scannerRef.current;
    scannerRef.current = null;
    if (active) {
      try {
        await active.stop();
      } catch {
        // Ignore if not running
      }
      try {
        await active.clear();
      } catch (err) {
        console.warn("Scanner clear warning:", err);
      }
    }
    stopOrphanVideoStreams();
  }, [stopOrphanVideoStreams]);

  const enumerateVideoInputsSafe = useCallback(async (): Promise<CameraDeviceInfo[]> => {
    try {
      if (navigator.mediaDevices && typeof navigator.mediaDevices.enumerateDevices === "function") {
        const all = await navigator.mediaDevices.enumerateDevices();
        return all
          .filter((d) => d.kind === "videoinput" && d.deviceId)
          .map((d, idx) => ({
            id: d.deviceId,
            label: d.label || `Camera ${idx + 1}`,
          }));
      }
    } catch {}
    return [];
  }, []);

  const applyContinuousFocus = useCallback(async (instance: Html5Qrcode | null) => {
    if (!instance) return;
    try {
      const caps = (instance as any).getRunningTrackCapabilities?.();
      if (caps && Array.isArray(caps.focusMode) && caps.focusMode.includes("continuous")) {
        await (instance as any).applyVideoConstraints?.({
          advanced: [{ focusMode: "continuous" }],
        });
      }
    } catch {
      // Ignore if device rejects continuous focus constraint
    }
  }, []);

  const handleDecodedString = useCallback(
    (decodedText: string, source: "camera" | "photo" = "camera") => {
      const now = Date.now();
      const isContinuous = continuousRef.current;
      if (isContinuous && source === "camera" && now < continuousCooldownUntilRef.current) {
        return;
      }

      let payload: ScannedQrPayload = { raw: decodedText };
      try {
        const parsed = JSON.parse(decodedText);
        if (parsed && typeof parsed === "object") {
          payload = { ...payload, ...parsed };
        }
      } catch {
        payload.id = decodedText.trim();
      }

      setPhotoScanError(null);
      setScannedResult(payload);

      if (isContinuous) {
        continuousCooldownUntilRef.current = now + 1200;
        triggerScanFeedback();
        onScanSuccessRef.current(payload);
        if (flashTimerRef.current) {
          clearTimeout(flashTimerRef.current);
        }
        flashTimerRef.current = setTimeout(() => {
          setScannedResult(null);
        }, 1100);
        return;
      }

      stopScanner();
      setTimeout(() => {
        onScanSuccessRef.current(payload);
        onCloseRef.current();
      }, 450);
    },
    [stopScanner]
  );

  const startScanner = useCallback(
    async (explicitCameraId?: string, explicitFacingMode?: "environment" | "user") => {
      const runStart = async () => {
        const amharic = isAmharicRef.current;
        setIsInitializing(true);
        setCameraError(null);
        setIsPermissionDenied(false);
        setPhotoScanError(null);
        setScannedResult(null);
        setSupportsTorch(false);
        setIsTorchOn(false);
        setZoomRange(null);
        setZoomValue(1);
        continuousCooldownUntilRef.current = 0;

        // Always stop + clear previous stream completely before opening the next
        await stopScanner();
        await new Promise((r) => setTimeout(r, 240));
        if (!isMountedRef.current) return;

        if (
          typeof window === "undefined" ||
          !window.isSecureContext ||
          !navigator.mediaDevices ||
          typeof navigator.mediaDevices.getUserMedia !== "function"
        ) {
          setIsInitializing(false);
          setIsSwitchingCamera(false);
          setCameraError(
            amharic
              ? "የቀጥታ ካሜራ ለመጠቀም HTTPS ግንኙነት እና ካሜራ የሚደግፍ ብራውዘር ያስፈልጋል። ከታች ያለውን «ከፎቶ ቃኝ» ቁልፍ መጠቀም ይችላሉ።"
              : "Live camera scanning requires HTTPS (secure context) and a supported browser. You can still use \"Scan from photo\" below."
          );
          return;
        }

        const el = document.getElementById(readerElementId);
        if (!el) {
          setIsInitializing(false);
          setIsSwitchingCamera(false);
          return;
        }

        const scanOptions = {
          fps: 18,
          qrbox: (viewfinderWidth: number, viewfinderHeight: number) =>
            computeQrBox(viewfinderWidth, viewfinderHeight),
        };

        const createInstance = () =>
          new Html5Qrcode(readerElementId, {
            formatsToSupport: [
              Html5QrcodeSupportedFormats.QR_CODE,
              Html5QrcodeSupportedFormats.CODE_128,
              Html5QrcodeSupportedFormats.CODE_39,
              Html5QrcodeSupportedFormats.EAN_13,
              Html5QrcodeSupportedFormats.UPC_A,
            ],
            experimentalFeatures: {
              useBarCodeDetectorIfSupported: true,
            },
            verbose: false,
          });

        const tryStartWith = async (config: string | MediaTrackConstraints) => {
          const instance = createInstance();
          scannerRef.current = instance;
          try {
            await instance.start(
              config,
              scanOptions,
              (decodedText: string) => handleDecodedString(decodedText, "camera"),
              () => {}
            );
            return instance;
          } catch (err) {
            try {
              await instance.stop();
            } catch {}
            try {
              await instance.clear();
            } catch {}
            stopOrphanVideoStreams();
            if (scannerRef.current === instance) {
              scannerRef.current = null;
            }
            throw err;
          }
        };

        const isPermissionErr = (err: any) => {
          const name = err?.name || "";
          const msg = String(err?.message || err || "");
          return (
            name === "NotAllowedError" ||
            name === "PermissionDeniedError" ||
            /NotAllowedError|PermissionDeniedError|Permission dismissed|Permission denied|denied by system/i.test(msg)
          );
        };

        try {
          let activeInstance: Html5Qrcode | null = null;
          let lastError: any = null;
          let startedFacingHint: "environment" | "user" | undefined = explicitFacingMode;

          if (explicitFacingMode && !explicitCameraId) {
            const facingCandidates: MediaTrackConstraints[] = [
              { facingMode: { exact: explicitFacingMode }, width: { ideal: 1280 }, height: { ideal: 720 } },
              { facingMode: { exact: explicitFacingMode } },
              { facingMode: explicitFacingMode },
            ];
            for (const cand of facingCandidates) {
              if (!isMountedRef.current) return;
              try {
                activeInstance = await tryStartWith(cand);
                startedFacingHint = explicitFacingMode;
                break;
              } catch (err: any) {
                lastError = err;
                if (isPermissionErr(err)) throw err;
                await new Promise((r) => setTimeout(r, 200));
              }
            }
          } else {
            const savedId = explicitCameraId ? "" : loadSavedCameraId();
            const candidates = buildCameraStartCandidates({
              explicitCameraId,
              savedCameraId: savedId,
              preferQuality: true,
            });

            for (const cand of candidates) {
              if (!isMountedRef.current) return;
              try {
                activeInstance = await tryStartWith(cand.config);
                if (cand.kind === "exact_env" || cand.kind === "ideal_env") {
                  startedFacingHint = "environment";
                }
                if (cand.cameraId) {
                  selectedCameraIdRef.current = cand.cameraId;
                  setSelectedCameraId(cand.cameraId);
                  saveCameraId(cand.cameraId);
                }
                break;
              } catch (err: any) {
                lastError = err;
                if (isPermissionErr(err)) throw err;
                // If saved camera ID no longer exists, drop it so we default back to rear camera
                if (cand.kind === "saved") {
                  saveCameraId("");
                }
                await new Promise((r) => setTimeout(r, 200));
              }
            }

            // Enumerate cameras and prefer rear label (avoiding front/ultra/wide)
            if (!activeInstance) {
              let devices = await enumerateVideoInputsSafe();
              if (!hasRealCameraLabels(devices) && typeof Html5Qrcode.getCameras === "function") {
                try {
                  const cams = await Html5Qrcode.getCameras();
                  if (cams && cams.length > 0) {
                    devices = cams.map((d, idx) => ({
                      id: d.id,
                      label: d.label || `Camera ${idx + 1}`,
                    }));
                  }
                } catch {}
              }

              if (devices.length > 0) {
                const ordered = sortCamerasRearFirst(devices);
                for (const dev of ordered) {
                  if (!isMountedRef.current) return;
                  try {
                    activeInstance = await tryStartWith(dev.id);
                    selectedCameraIdRef.current = dev.id;
                    setSelectedCameraId(dev.id);
                    saveCameraId(dev.id);
                    setActiveCameraLabel(dev.label);
                    startedFacingHint = isFrontCameraLabel(dev.label) ? "user" : "environment";
                    break;
                  } catch (err: any) {
                    lastError = err;
                    if (isPermissionErr(err)) throw err;
                    await new Promise((r) => setTimeout(r, 200));
                  }
                }
              }
            }

            // Final fallback: front camera only if every rear option failed
            if (!activeInstance) {
              try {
                activeInstance = await tryStartWith({ facingMode: "user" });
                startedFacingHint = "user";
              } catch (err: any) {
                lastError = err;
                if (isPermissionErr(err)) throw err;
              }
            }
          }

          if (!activeInstance) {
            throw lastError || new Error("Could not start video source");
          }

          // Apply continuous focus and read torch + zoom capabilities
          await applyContinuousFocus(activeInstance);
          let trackSettings: any = null;
          try {
            trackSettings = (activeInstance as any).getRunningTrackSettings?.() || null;
          } catch {}
          try {
            const caps = (activeInstance as any).getRunningTrackCapabilities?.();
            setSupportsTorch(Boolean(caps && caps.torch));
            if (caps?.zoom && typeof caps.zoom.min === "number" && typeof caps.zoom.max === "number" && caps.zoom.max > caps.zoom.min) {
              const step = typeof caps.zoom.step === "number" && caps.zoom.step > 0 ? caps.zoom.step : 0.1;
              setZoomRange({ min: caps.zoom.min, max: caps.zoom.max, step });
              const initialZoom =
                typeof trackSettings?.zoom === "number"
                  ? trackSettings.zoom
                  : Math.max(caps.zoom.min, Math.min(caps.zoom.max, 1));
              setZoomValue(initialZoom);
            }
          } catch {
            setSupportsTorch(false);
          }

          // Re-enumerate devices NOW that permission is granted so labels are populated
          try {
            const devices = await enumerateVideoInputsSafe();
            if (isMountedRef.current && devices.length > 0) {
              const sorted = sortCamerasRearFirst(devices);
              setAvailableCameras(sorted);

              const activeDeviceId = trackSettings?.deviceId || explicitCameraId || "";
              const matched = sorted.find((d) => d.id === activeDeviceId);
              if (matched) {
                selectedCameraIdRef.current = matched.id;
                setSelectedCameraId(matched.id);
                setActiveCameraLabel(matched.label);
                const facingFromTrack = trackSettings?.facingMode;
                const front =
                  facingFromTrack === "user" ||
                  (facingFromTrack !== "environment" && isFrontCameraLabel(matched.label));
                setIsFrontActive(front);
                if (explicitCameraId || !loadSavedCameraId()) {
                  saveCameraId(matched.id);
                }
              } else {
                const front =
                  trackSettings?.facingMode === "user" ||
                  startedFacingHint === "user";
                setIsFrontActive(front);
                if (!selectedCameraIdRef.current && sorted[0]) {
                  selectedCameraIdRef.current = sorted[0].id;
                  setSelectedCameraId(sorted[0].id);
                  setActiveCameraLabel(sorted[0].label);
                }
              }
            } else if (isMountedRef.current) {
              setIsFrontActive(trackSettings?.facingMode === "user" || startedFacingHint === "user");
            }
          } catch {
            if (isMountedRef.current) {
              setIsFrontActive(trackSettings?.facingMode === "user" || startedFacingHint === "user");
            }
          }

          if (isMountedRef.current) {
            setIsInitializing(false);
            setIsSwitchingCamera(false);
          }
        } catch (err: any) {
          console.error("Camera scanner initialization error:", err);
          if (!isMountedRef.current) return;
          setIsInitializing(false);
          setIsSwitchingCamera(false);

          const errName = err?.name || "";
          const errMsg = err?.message || String(err);
          const embeddedBlocked = typeof window !== "undefined" && window.self !== window.top;

          if (
            errName === "NotAllowedError" ||
            errName === "PermissionDeniedError" ||
            /NotAllowedError|PermissionDeniedError|Permission|denied/i.test(errMsg)
          ) {
            setIsPermissionDenied(true);
            setCameraError(
              amharic
                ? "የካሜራ ፈቃድ ተከልክሏል። ከአድራሻ መስመሩ አጠገብ ያለውን የቁልፍ (🔒) ምልክት ይንኩ → Permissions → Camera → Allow ይምረጡ እና ገጹን እንደገና ይጫኑ (Reload)።"
                : "Camera permission was denied. Tap the lock icon next to the address bar → Permissions → Camera → Allow → reload the page."
            );
          } else if (
            errName === "NotFoundError" ||
            /NotFoundError|No device|not found|Requested device not found/i.test(errMsg)
          ) {
            setCameraError(
              amharic
                ? "ምንም አይነት ካሜራ አልተገኘም። እባክዎን ካሜራ የተገጠመለት መሳሪያ ይጠቀሙ ወይም «ከፎቶ ቃኝ» ይጠቀሙ።"
                : "No camera device was found on this system. You can use \"Scan from photo\" below."
            );
          } else if (
            errName === "NotReadableError" ||
            errName === "AbortError" ||
            /NotReadableError|AbortError|in use|Could not start|Starting videoinput failed/i.test(errMsg)
          ) {
            setCameraError(
              amharic
                ? embeddedBlocked
                  ? "አፑ በPreview መስኮት (iframe) ውስጥ ስለተከፈተ ወይም ሌላ መተግበሪያ ካሜራውን ስለያዘው መክፈት አልተቻለም። «በአዲስ ታብ ክፈት» ወይም «ከፎቶ ቃኝ» ይጠቀሙ።"
                  : "ካሜራውን መክፈት አልተቻለም (ምናልባት በሌላ ፕሮግራም እየተጠቀመበት ነው)። ሌሎች የካሜራ አፖችን ዘግተው እንደገና ይሞክሩ ወይም «ከፎቶ ቃኝ» ይጠቀሙ።"
                : embeddedBlocked
                  ? "Camera stream could not start inside the embedded preview window (or is held by another tab/app). Tap \"Open in new tab\" or use \"Scan from photo\"."
                  : "Camera is currently busy or in use by another application. Close other camera apps and try again, or use \"Scan from photo\"."
            );
          } else {
            setCameraError(
              amharic
                ? `የካሜራ ስህተት፡ ${errMsg || "ካሜራውን መክፈት አልተቻለም"}`
                : `Camera initialization error: ${errMsg || "Could not start camera stream."}`
            );
          }
        }
      };

      opLockRef.current = opLockRef.current.then(runStart, runStart);
      return opLockRef.current;
    },
    [applyContinuousFocus, enumerateVideoInputsSafe, handleDecodedString, stopOrphanVideoStreams, stopScanner]
  );

  // Thumb-friendly switch between Rear and Front camera
  const handleSwitchCamera = useCallback(async () => {
    if (isSwitchingCamera) return;
    setIsSwitchingCamera(true);
    const nextFacing: "environment" | "user" = isFrontActiveRef.current ? "environment" : "user";

    if (availableCameras.length > 1) {
      const nextCam = pickOppositeCamera(availableCameras, selectedCameraIdRef.current);
      if (nextCam && nextCam.id !== selectedCameraIdRef.current) {
        selectedCameraIdRef.current = nextCam.id;
        setSelectedCameraId(nextCam.id);
        setActiveCameraLabel(nextCam.label);
        saveCameraId(nextCam.id);
        await startScanner(nextCam.id, isFrontCameraLabel(nextCam.label) ? "user" : "environment");
        return;
      }
    }

    await startScanner(undefined, nextFacing);
  }, [availableCameras, isSwitchingCamera, startScanner]);

  // Tap-to-refocus handler
  const handleTapToRefocus = async (e: React.MouseEvent<HTMLDivElement>) => {
    if (cameraError || isInitializing) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setRefocusPulse({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    });
    if (refocusTimerRef.current) clearTimeout(refocusTimerRef.current);
    refocusTimerRef.current = setTimeout(() => setRefocusPulse(null), 650);
    await applyContinuousFocus(scannerRef.current);
  };

  // Zoom slider handler
  const handleZoomChange = async (nextZoom: number) => {
    setZoomValue(nextZoom);
    if (!scannerRef.current) return;
    try {
      await (scannerRef.current as any).applyVideoConstraints?.({
        advanced: [{ zoom: nextZoom }],
      });
    } catch {
      // Ignore if device refuses zoom value
    }
  };

  // Fallback photo scan handler
  const handlePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setPhotoScanError(null);
    setIsScanningPhoto(true);
    let fileScanner: Html5Qrcode | null = null;
    try {
      fileScanner = new Html5Qrcode(fileScanElementId, {
        formatsToSupport: [
          Html5QrcodeSupportedFormats.QR_CODE,
          Html5QrcodeSupportedFormats.CODE_128,
          Html5QrcodeSupportedFormats.CODE_39,
          Html5QrcodeSupportedFormats.EAN_13,
          Html5QrcodeSupportedFormats.UPC_A,
        ],
        experimentalFeatures: {
          useBarCodeDetectorIfSupported: true,
        },
        verbose: false,
      });
      const decodedText = await fileScanner.scanFile(file, false);
      handleDecodedString(decodedText, "photo");
    } catch (err: any) {
      console.warn("Photo QR decode error:", err);
      setPhotoScanError(
        isAmharic
          ? "በተመረጠው ፎቶ ውስጥ QR ወይም ባርኮድ አልተገኘም። እባክዎ የጠራ ፎቶ አንስተው እንደገና ይሞክሩ።"
          : "Could not detect a QR code or barcode in that photo. Please try a clearer, well-lit photo."
      );
    } finally {
      if (fileScanner) {
        try {
          await fileScanner.clear();
        } catch {}
      }
      setIsScanningPhoto(false);
    }
  };

  // Toggle torch / flash
  const toggleTorch = async () => {
    if (!scannerRef.current || !supportsTorch) return;
    try {
      await (scannerRef.current as any).applyVideoConstraints?.({
        advanced: [{ torch: !isTorchOn }],
      });
      setIsTorchOn(!isTorchOn);
    } catch (err) {
      console.warn("Failed to toggle torch:", err);
    }
  };

  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => {
        startScanner();
      }, 100);
      return () => {
        clearTimeout(timer);
        opLockRef.current = opLockRef.current.then(() => stopScanner(), () => stopScanner());
      };
    } else {
      opLockRef.current = opLockRef.current.then(() => stopScanner(), () => stopScanner());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  if (!isOpen) return null;

  const defaultTitle =
    expectedType === "material"
      ? isAmharic
        ? "የእቃ / አክሰሰሪ ኪውአር ስካነር"
        : "Scan Material / Accessory QR Code"
      : expectedType === "panel"
        ? isAmharic
          ? "የአሉሚኒየም ፎርምወርክ ፓነል ኪውአር ስካነር"
          : "Scan Aluminum Formwork Panel QR"
        : isAmharic
          ? "የኪውአር ኮድ ካሜራ ስካነር"
          : "Live Camera QR / Barcode Scanner";

  const defaultDesc =
    expectedType === "material"
      ? isAmharic
        ? "የእቃውን ወይም የአክሰሰሪውን የኪውአር መለያ ኮድ ወደ ካሜራው ያቅርቡ"
        : "Point device camera at the material QR sticker label to auto-fill details"
      : expectedType === "panel"
        ? isAmharic
          ? "የፎርምወርክ ፓነሉን የኪውአር መለያ ታግ ወደ ካሜራው ያቅርቡ"
          : "Point device camera at the physical panel QR label to pull up record"
        : isAmharic
          ? "ኮዱን በማእዘኑ ውስጥ ያስገቡ"
          : "Align the QR code or barcode within the live scanning viewfinder";

  const activeFacingText = isFrontActive
    ? isAmharic ? "ፊት" : "Front"
    : isAmharic ? "ጀርባ" : "Back";

  return (
    <div className="fixed inset-0 z-[9999] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-2.5 sm:p-4 animate-fadeIn">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-md w-full overflow-hidden shadow-2xl flex flex-col max-h-[94vh]">
        <div id={fileScanElementId} className="hidden" aria-hidden="true" />
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handlePhotoFileChange}
          className="hidden"
        />

        {/* Header */}
        <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between bg-slate-950/70">
          <div className="flex items-center space-x-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
              <Scan size={18} className="animate-pulse" />
            </div>
            <div className="min-w-0">
              <h3 className="text-xs font-black uppercase text-white truncate tracking-wide">
                {title || defaultTitle}
              </h3>
              <p className="text-[10px] text-slate-400 truncate">
                {description || defaultDesc}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopScanner();
              onClose();
            }}
            className="w-8 h-8 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center transition cursor-pointer shrink-0 ml-2"
            aria-label={isAmharic ? "ዝጋ" : "Close"}
          >
            <X size={16} />
          </button>
        </div>

        {/* Sticky active session banner (e.g. "Scanning into: Project / Building / Zone") */}
        {stickyBanner && (
          <div className="bg-emerald-700 text-white px-4 py-2 text-[11px] font-bold flex items-center gap-2 sticky top-0 z-30 shadow-xs">
            <span className="w-2 h-2 rounded-full bg-emerald-200 animate-pulse shrink-0" />
            <span className="truncate">{stickyBanner}</span>
          </div>
        )}

        {/* Camera Viewport Body */}
        <div className="p-3.5 space-y-2.5 flex-1 overflow-y-auto">
          {isInIframe && (
            <div className="bg-amber-950/60 border border-amber-500/40 rounded-xl p-2.5 flex items-center justify-between gap-2 text-[11px]">
              <p className="text-amber-200 leading-snug">
                {isAmharic
                  ? "በተከተተ መስኮት (Preview) ውስጥ ስለሆኑ ካሜራ ሊታገድ ይችላል። ካሜራ ካልሰራ በአዲስ ታብ ይክፈቱ።"
                  : "Embedded preview windows can block camera access. Open in a new tab if camera is blocked."}
              </p>
              <button
                type="button"
                onClick={() => window.open(window.location.href, "_blank")}
                className="px-2.5 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg font-bold flex items-center space-x-1 shrink-0 cursor-pointer"
              >
                <ExternalLink size={12} />
                <span>{isAmharic ? "በአዲስ ታብ ክፈት" : "Open in new tab"}</span>
              </button>
            </div>
          )}

          {continuous && (
            <div className="bg-emerald-950/60 border border-emerald-500/30 rounded-xl px-3 py-1.5 flex items-center justify-between text-[11px]">
              <span className="text-emerald-300 font-bold">
                {isAmharic ? "ተከታታይ ባች ስካን ሁነታ (Continuous)" : "Continuous Batch Scan Mode Active"}
              </span>
              <span className="text-emerald-400/80 font-mono text-[10px]">
                {isAmharic ? "1.2 ሰከንድ ዕረፍት" : "1.2s pause"}
              </span>
            </div>
          )}

          {/* Large thumb-friendly Switch camera button + optional lens dropdown */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSwitchCamera}
              disabled={isSwitchingCamera || isInitializing}
              className="flex-1 min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-60 border border-slate-700 text-white text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99] transition"
            >
              <SwitchCamera size={16} className="text-amber-400" />
              <span>
                {isAmharic
                  ? `ካሜራ ቀይር (${activeFacingText})`
                  : `Switch camera (${activeFacingText})`}
              </span>
            </button>

            {supportsTorch && (
              <button
                type="button"
                onClick={toggleTorch}
                className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  isTorchOn
                    ? "bg-amber-500 text-slate-950 border-amber-400"
                    : "bg-slate-800 text-slate-200 border-slate-700 hover:bg-slate-700"
                }`}
              >
                <Flashlight size={15} />
                <span>{isTorchOn ? (isAmharic ? "መብራት በርቷል" : "Flash ON") : (isAmharic ? "መብራት" : "Flash")}</span>
              </button>
            )}
          </div>

          {availableCameras.length > 1 && !cameraError && (
            <div className="flex items-center justify-between text-[11px] bg-slate-950/80 px-3 py-1.5 rounded-xl border border-slate-800 gap-2">
              <span className="text-slate-400 flex items-center space-x-1 shrink-0">
                <Camera size={12} />
                <span>{isAmharic ? "ሌንስ:" : "Camera:"}</span>
              </span>
              <select
                value={selectedCameraId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  const cam = availableCameras.find((c) => c.id === nextId);
                  setSelectedCameraId(nextId);
                  selectedCameraIdRef.current = nextId;
                  saveCameraId(nextId);
                  startScanner(nextId, cam && isFrontCameraLabel(cam.label) ? "user" : "environment");
                }}
                className="flex-1 min-w-0 bg-slate-900 text-slate-200 border border-slate-700 rounded-lg px-2 py-1 text-[11px] font-sans focus:outline-none truncate"
              >
                {availableCameras.map((cam) => (
                  <option key={cam.id} value={cam.id}>
                    {cam.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Live Scanner Container (portrait-friendly, NO forced square aspect ratio distortion) */}
          <div
            onClick={handleTapToRefocus}
            className="relative w-full h-[50vh] min-h-[300px] max-h-[430px] bg-slate-950 rounded-2xl overflow-hidden border-2 border-slate-800 shadow-inner flex flex-col items-center justify-center cursor-crosshair select-none"
          >
            <div
              id={readerElementId}
              className={`w-full h-full [&>video]:w-full [&>video]:h-full [&>video]:object-cover ${
                isFrontActive ? "scale-x-[-1]" : ""
              }`}
            />

            {/* Tap-to-refocus ring pulse */}
            {refocusPulse && (
              <div
                style={{ left: refocusPulse.x - 24, top: refocusPulse.y - 24 }}
                className="absolute w-12 h-12 rounded-full border-2 border-amber-400 pointer-events-none animate-ping z-20"
              />
            )}

            {/* Viewfinder Reticle Overlay */}
            {!cameraError && !scannedResult && !isInitializing && (
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                <div className="relative w-[min(70%,260px)] aspect-square border-2 border-amber-400/40 rounded-2xl">
                  <span className="absolute -top-1 -left-1 w-6 h-6 border-t-4 border-l-4 border-amber-400 rounded-tl-lg" />
                  <span className="absolute -top-1 -right-1 w-6 h-6 border-t-4 border-r-4 border-amber-400 rounded-tr-lg" />
                  <span className="absolute -bottom-1 -left-1 w-6 h-6 border-b-4 border-l-4 border-amber-400 rounded-bl-lg" />
                  <span className="absolute -bottom-1 -right-1 w-6 h-6 border-b-4 border-r-4 border-amber-400 rounded-br-lg" />
                  <div className="absolute inset-x-2 h-0.5 bg-gradient-to-r from-transparent via-amber-400 to-transparent shadow-[0_0_10px_#f59e0b] animate-scanLaser" />
                </div>
                <span className="absolute bottom-2.5 right-3 inline-flex items-center gap-1 text-[10px] font-semibold text-white/80 bg-slate-950/60 px-2 py-0.5 rounded-full">
                  <Focus size={10} />
                  <span>{isAmharic ? "ለማተኮር ይንኩ" : "Tap to focus"}</span>
                </span>
              </div>
            )}

            {/* Initializing Spinner */}
            {isInitializing && !cameraError && (
              <div className="absolute inset-0 bg-slate-950/90 flex flex-col items-center justify-center space-y-3 z-10">
                <div className="w-8 h-8 border-3 border-amber-500 border-t-transparent rounded-full animate-spin" />
                <p className="text-xs font-mono text-amber-400 font-bold">
                  {isAmharic ? "ካሜራ በመክፈት ላይ..." : "Starting camera stream..."}
                </p>
                <p className="text-[10px] text-slate-500">
                  {isAmharic ? "እባክዎን ካሜራ ፍቃድ ይጠብቁ" : "Requesting rear camera access..."}
                </p>
              </div>
            )}

            {/* Successful Scan Feedback Flash */}
            {scannedResult && (
              <div className="absolute inset-0 bg-emerald-950/90 flex flex-col items-center justify-center space-y-2 z-20 animate-scaleUp p-4 text-center">
                <div className="w-12 h-12 rounded-full bg-emerald-500/20 border-2 border-emerald-400 flex items-center justify-center text-emerald-400">
                  <CheckCircle2 size={28} />
                </div>
                <p className="text-xs font-black uppercase text-emerald-300">
                  {isAmharic ? "ኮዱ በተሳካ ሁኔታ ተቃኝቷል!" : "Code Decoded Successfully!"}
                </p>
                <p className="text-xs font-mono text-white font-bold bg-slate-900/90 px-3 py-1 rounded-lg border border-emerald-500/40">
                  {scannedResult.serialNumber || scannedResult.id || scannedResult.name || scannedResult.raw}
                </p>
                {continuous && (
                  <p className="text-[10px] text-emerald-200">
                    {isAmharic ? "ቀጣዩን ፓነል ለመቃኘት ዝግጁ..." : "Ready for next panel..."}
                  </p>
                )}
              </div>
            )}

            {/* Camera Error Screen */}
            {cameraError && (
              <div className="absolute inset-0 bg-slate-950 flex flex-col items-center justify-center p-5 text-center space-y-3 z-20 overflow-y-auto">
                <div className="w-11 h-11 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-400 shrink-0">
                  <AlertCircle size={22} />
                </div>
                <div className="space-y-1.5 max-w-xs">
                  <h4 className="text-xs font-bold text-rose-400 uppercase">
                    {isAmharic ? "የካሜራ ፍቃድ / የግንኙነት ስህተት" : "Camera Access Unavailable"}
                  </h4>
                  <p className="text-[11px] text-slate-300 leading-relaxed">{cameraError}</p>
                  {isPermissionDenied && (
                    <ol className="text-[10px] text-left text-slate-400 bg-slate-900/90 border border-slate-800 rounded-xl p-2.5 space-y-1 list-decimal list-inside">
                      <li>
                        {isAmharic
                          ? "ከአድራሻ መስመሩ አጠገብ ያለውን የቁልፍ (🔒) ምልክት ይንኩ"
                          : "Tap the lock icon (🔒) next to the address bar"}
                      </li>
                      <li>
                        {isAmharic
                          ? "Permissions → Camera → Allow ይምረጡ"
                          : "Go to Permissions → Camera → select Allow"}
                      </li>
                      <li>
                        {isAmharic
                          ? "ገጹን እንደገና ይጫኑ (Reload) ወይም ከታች «እንደገና ሞክር» ይጫኑ"
                          : "Reload the page, then tap Try again"}
                      </li>
                    </ol>
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => startScanner()}
                    className="px-3.5 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 transition cursor-pointer shadow-lg shadow-amber-600/20"
                  >
                    <RefreshCw size={13} />
                    <span>{isAmharic ? "እንደገና ሞክር" : "Try again"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isScanningPhoto}
                    className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 transition cursor-pointer"
                  >
                    <ImagePlus size={13} />
                    <span>{isAmharic ? "ከፎቶ ቃኝ" : "Scan from photo"}</span>
                  </button>
                  {isInIframe && (
                    <button
                      type="button"
                      onClick={() => window.open(window.location.href, "_blank")}
                      className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition cursor-pointer border border-slate-700"
                    >
                      <ExternalLink size={13} />
                      <span>{isAmharic ? "በአዲስ ታብ ክፈት" : "Open in new tab"}</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Bilingual scanning distance hint */}
          <p className="text-center text-[11px] font-semibold text-slate-300 bg-slate-950/70 border border-slate-800 rounded-xl px-3 py-1.5">
            {isAmharic
              ? "ስልኩን ከኮዱ 15–30 ሴ.ሜ አርቀው ያቆዩ"
              : "Hold the phone 15–30 cm from the code and keep it steady"}
          </p>

          {/* Zoom slider when device track supports zoom */}
          {zoomRange && !cameraError && (
            <div className="flex items-center gap-2.5 bg-slate-950/80 border border-slate-800 rounded-xl px-3 py-2 text-[11px] text-slate-300">
              <ZoomIn size={14} className="text-amber-400 shrink-0" />
              <span className="font-semibold shrink-0">{isAmharic ? "ማጉያ:" : "Zoom:"}</span>
              <input
                type="range"
                min={zoomRange.min}
                max={zoomRange.max}
                step={zoomRange.step}
                value={zoomValue}
                onChange={(e) => handleZoomChange(Number(e.target.value))}
                className="flex-1 accent-amber-500"
                aria-label={isAmharic ? "ማጉያ" : "Zoom"}
              />
              <span className="font-mono text-[10px] w-10 text-right">{zoomValue.toFixed(1)}x</span>
            </div>
          )}

          {photoScanError && (
            <div className="bg-rose-950/60 border border-rose-500/40 text-rose-200 rounded-xl px-3 py-2 text-[11px]">
              {photoScanError}
            </div>
          )}

          {/* Status & Scan from photo bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 pt-0.5">
            <div className="flex items-center space-x-1.5 font-mono min-w-0">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  cameraError ? "bg-rose-500" : "bg-emerald-500 animate-pulse"
                }`}
              />
              <span className="truncate">
                {cameraError
                  ? isAmharic
                    ? "ካሜራ ተገድቧል — ከፎቶ ይቃኙ"
                    : "Camera blocked — photo fallback ready"
                  : activeCameraLabel
                    ? `${activeFacingText} · ${activeCameraLabel}`
                    : isAmharic
                      ? `${activeFacingText} ካሜራ ንቁ ነው`
                      : `${activeFacingText} camera active`}
              </span>
            </div>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isScanningPhoto}
              className="px-2.5 py-1.5 rounded-lg border border-emerald-500/40 bg-emerald-950/60 hover:bg-emerald-900/60 text-emerald-300 text-[10px] font-bold flex items-center space-x-1 transition cursor-pointer shrink-0"
            >
              <ImagePlus size={12} />
              <span>
                {isScanningPhoto
                  ? isAmharic
                    ? "በመቃኘት ላይ..."
                    : "Scanning..."
                  : isAmharic
                    ? "ከፎቶ ቃኝ"
                    : "Scan from photo"}
              </span>
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="p-3 bg-slate-950 border-t border-slate-800 flex justify-end">
          <button
            type="button"
            onClick={() => {
              stopScanner();
              onClose();
            }}
            className="px-4 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-xl text-xs font-bold transition cursor-pointer"
          >
            {isAmharic ? "ዝጋ" : "Close"}
          </button>
        </div>
      </div>
    </div>
  );
};

export { rankRearCamera };


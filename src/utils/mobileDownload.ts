import { authFetch } from "../services/authService";

export type SmartDownloadMethod = "bridge" | "server" | "share" | "blob";

export interface SmartDownloadResult {
  filename: string;
  method: SmartDownloadMethod;
  downloadUrl?: string;
  serverError?: string;
  canShare: boolean;
  isWebView: boolean;
  isMobile: boolean;
  isEmbedded: boolean;
  blob: Blob;
  sizeBytes: number;
}

export interface StageExportResult {
  downloadUrl: string | null;
  error?: string;
}

type ExportReadyListener = (result: SmartDownloadResult | null) => void;
const exportReadyListeners = new Set<ExportReadyListener>();

export function subscribeExportReady(listener: ExportReadyListener): () => void {
  exportReadyListeners.add(listener);
  return () => {
    exportReadyListeners.delete(listener);
  };
}

export function openExportReadyModal(result: SmartDownloadResult): void {
  exportReadyListeners.forEach((fn) => fn(result));
}

export function dismissExportReadyModal(): void {
  exportReadyListeners.forEach((fn) => fn(null));
}

/**
 * Detects Android APK wrappers / WebViews (PWABuilder, Capacitor, Median, WebIntoApp,
 * Android WebView "; wv", Cordova, TWA, etc.) and standalone mobile PWAs where blob: URL
 * downloads often fail silently inside DownloadManager.
 */
export function isAndroidWebViewOrApk(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = String(navigator.userAgent || "");
  if (!ua) return false;

  const isAndroid = /Android/i.test(ua);
  const hasWebViewMarker =
    /;\s*wv\b/i.test(ua) ||
    /\bVersion\/[\d.]+\s+Chrome\/[\d.]+\s+Mobile\b/i.test(ua) ||
    /\bWebView\b/i.test(ua) ||
    /\bMedian\b/i.test(ua) ||
    /\bGoNative\b/i.test(ua) ||
    /\bCapacitor\b/i.test(ua) ||
    /\bCordova\b/i.test(ua) ||
    /\bFlutter\b/i.test(ua);

  const hasBridge =
    typeof window !== "undefined" &&
    Boolean(
      (window as any).Capacitor?.isNativePlatform?.() ||
        (window as any).ReactNativeWebView ||
        (window as any).Android ||
        (window as any).AndroidInterface ||
        (window as any).median ||
        (window as any).gonative
    );

  const isStandaloneAndroid =
    isAndroid &&
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(display-mode: standalone)").matches;

  return hasBridge || (isAndroid && hasWebViewMarker) || isStandaloneAndroid;
}

export function isAndroidDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  return /Android/i.test(String(navigator.userAgent || ""));
}

export function isMobileBrowser(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = String(navigator.userAgent || "");
  return /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
}

/**
 * Builds an Android intent:// URL that asks the OS to open the real HTTPS download
 * URL in Chrome / the default external browser (essential for APK WebViews that
 * ignore target="_blank" and the HTML download attribute).
 */
export function buildAndroidBrowserIntentUrl(httpsUrl: string): string {
  try {
    const parsed = new URL(httpsUrl);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return httpsUrl;
    }
    const scheme = parsed.protocol.replace(":", "");
    const hostAndPath = `${parsed.host}${parsed.pathname}${parsed.search}`;
    return `intent://${hostAndPath}#Intent;scheme=${scheme};action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;S.browser_fallback_url=${encodeURIComponent(httpsUrl)};end`;
  } catch {
    return httpsUrl;
  }
}

export function canShareUrl(): boolean {
  try {
    return typeof navigator !== "undefined" && typeof navigator.share === "function";
  } catch {
    return false;
  }
}

export async function shareLinkToDevice(url: string, title?: string): Promise<boolean> {
  try {
    if (typeof navigator === "undefined" || typeof navigator.share !== "function") {
      return false;
    }
    await navigator.share({
      title: title || "Download file",
      text: title || "Download file",
      url,
    });
    return true;
  } catch (err: any) {
    if (err?.name === "AbortError") return true;
    return false;
  }
}

export function isRunningInIframe(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function canShareFile(blob: Blob, filename: string): boolean {
  try {
    if (typeof navigator === "undefined" || typeof File === "undefined") return false;
    if (typeof navigator.share !== "function" || typeof navigator.canShare !== "function") {
      return false;
    }
    const file = new File([blob], filename, {
      type: blob.type || "application/octet-stream",
    });
    return navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
}

export async function shareFileToDevice(
  blob: Blob,
  filename: string,
  title?: string
): Promise<boolean> {
  try {
    if (typeof navigator === "undefined" || typeof File === "undefined") return false;
    if (typeof navigator.share !== "function") return false;
    const file = new File([blob], filename, {
      type: blob.type || "application/octet-stream",
    });
    if (typeof navigator.canShare === "function" && !navigator.canShare({ files: [file] })) {
      return false;
    }
    await navigator.share({
      title: title || filename,
      files: [file],
    });
    return true;
  } catch (err: any) {
    // User cancellation should not be treated as a failure
    if (err?.name === "AbortError") return true;
    return false;
  }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || "");
      const idx = result.indexOf(",");
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(reader.error || new Error("Failed to read file bytes"));
    reader.readAsDataURL(blob);
  });
}

async function tryNativeApkBridge(
  blob: Blob,
  filename: string,
  serverUrl?: string | null
): Promise<boolean> {
  if (typeof window === "undefined") return false;
  const w = window as any;
  const mimeType = (blob.type || "application/octet-stream").split(";")[0].trim();

  try {
    const bridge = w.Android || w.AndroidInterface;
    if (bridge) {
      if (typeof bridge.saveBase64File === "function") {
        const base64 = await blobToBase64(blob);
        bridge.saveBase64File(base64, filename, mimeType);
        return true;
      }
      if (serverUrl && typeof bridge.downloadFile === "function") {
        bridge.downloadFile(serverUrl, filename, mimeType);
        return true;
      }
      if (typeof bridge.downloadFile === "function") {
        const base64 = await blobToBase64(blob);
        bridge.downloadFile(`data:${mimeType};base64,${base64}`, filename, mimeType);
        return true;
      }
    }

    if (w.ReactNativeWebView && typeof w.ReactNativeWebView.postMessage === "function") {
      const base64 = serverUrl ? undefined : await blobToBase64(blob);
      w.ReactNativeWebView.postMessage(
        JSON.stringify({
          type: "ERP_FILE_DOWNLOAD",
          filename,
          mimeType,
          url: serverUrl || undefined,
          base64,
        })
      );
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export async function stageExportOnServerDetailed(
  blob: Blob,
  filename: string
): Promise<StageExportResult> {
  const toAbsoluteUrl = (rawUrl: string): string => {
    if (typeof window !== "undefined" && window.location?.origin) {
      return new URL(rawUrl, window.location.origin).toString();
    }
    return rawUrl;
  };

  let lastError = "";

  // Attempt 1: raw binary POST
  try {
    const contentType = (blob.type || "application/octet-stream").split(";")[0].trim();
    const res = await authFetch(
      `/api/exports/stage?filename=${encodeURIComponent(filename)}`,
      {
        method: "POST",
        headers: {
          "Content-Type": contentType || "application/octet-stream",
          "X-Export-Filename": encodeURIComponent(filename),
        },
        body: blob,
      }
    );
    if (res.ok) {
      const data = await res.json().catch(() => null);
      if (data?.success && data?.downloadUrl) {
        return { downloadUrl: toAbsoluteUrl(String(data.downloadUrl)) };
      }
      lastError = data?.message || data?.error || "Server returned invalid export response.";
    } else {
      const errData = await res.json().catch(() => null);
      lastError = errData?.message || errData?.error || `HTTP ${res.status}`;
    }
  } catch (err: any) {
    lastError = String(err?.message || "Network error staging export");
  }

  // Attempt 2: JSON base64 POST fallback (reliable through proxies & strict WebViews)
  try {
    const base64 = await blobToBase64(blob);
    const res = await authFetch("/api/exports/stage-base64", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        filename,
        mimeType: (blob.type || "application/octet-stream").split(";")[0].trim(),
        base64,
      }),
    });
    if (res.ok) {
      const data = await res.json().catch(() => null);
      if (data?.success && data?.downloadUrl) {
        return { downloadUrl: toAbsoluteUrl(String(data.downloadUrl)) };
      }
      lastError = data?.message || data?.error || lastError;
    } else {
      const errData = await res.json().catch(() => null);
      lastError = errData?.message || errData?.error || `HTTP ${res.status}`;
    }
  } catch (err: any) {
    lastError = String(err?.message || lastError || "Network error staging export");
  }

  return { downloadUrl: null, error: lastError || "Export staging unavailable" };
}

export async function stageExportOnServer(
  blob: Blob,
  filename: string
): Promise<string | null> {
  const res = await stageExportOnServerDetailed(blob, filename);
  return res.downloadUrl;
}

export function triggerAnchorDownload(
  url: string,
  filename: string,
  options?: { openInNewTab?: boolean }
): void {
  const isServerHttpUrl = /^https?:\/\//i.test(url);
  const anchor = document.createElement("a");
  anchor.href = url;
  if (options?.openInNewTab) {
    anchor.target = "_blank";
    anchor.rel = "noopener noreferrer";
  } else if (!isServerHttpUrl) {
    // Only set HTML download attribute for blob:/data: URLs; for server HTTPS attachment
    // URLs, Content-Disposition: attachment already handles naming and omitting `download`
    // avoids Android WebViews silently ignoring the click.
    anchor.download = filename;
    anchor.rel = "noopener";
  }
  anchor.style.position = "fixed";
  anchor.style.left = "-9999px";
  anchor.style.opacity = "0";
  document.body.appendChild(anchor);
  anchor.click();
  // Never remove synchronously — Android WebViews & mobile browsers drop the download if removed on the same tick
  setTimeout(() => {
    try {
      if (anchor.parentNode) anchor.parentNode.removeChild(anchor);
    } catch {
      // Ignore DOM cleanup errors
    }
  }, 2500);
}

function triggerIframeDownload(url: string): void {
  try {
    const iframe = document.createElement("iframe");
    iframe.style.display = "none";
    iframe.setAttribute("aria-hidden", "true");
    iframe.src = url;
    document.body.appendChild(iframe);
    setTimeout(() => {
      try {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      } catch {
        // Ignore cleanup errors
      }
    }, 30_000);
  } catch {
    // Fallback handled by caller / modal
  }
}

/**
 * Smart download helper that works across:
 * 1. Native Android APK JS bridges (if wrapped with Android/ReactNativeWebView bridge)
 * 2. Published links, Android APKs/WebViews, TWA, standalone PWAs & mobile browsers
 *    (stages a real HTTPS attachment URL at /api/exports/file/:token/:filename and opens
 *    a fresh-tap Save/Download/Share sheet so Android DownloadManager & Web Share API never
 *    fail silently due to blob: limits or expired user gestures)
 * 3. Standard desktop preview browsers (fast Blob <a download> with delayed cleanup)
 */
export async function downloadBlobSmart(
  blob: Blob,
  filename: string,
  options?: { preferServerInWebView?: boolean; autoOpenSheet?: boolean }
): Promise<SmartDownloadResult> {
  const isWebView = isAndroidWebViewOrApk();
  const isMobile = isMobileBrowser();
  const isEmbedded = isRunningInIframe();
  const shareSupported = canShareFile(blob, filename);
  const needsRobustFlow =
    (isWebView || isMobile || isEmbedded) && options?.preferServerInWebView !== false;

  // Stage real HTTPS download URL on server when running on mobile, APK/WebView, or published/embedded iframe
  let serverUrl: string | undefined;
  let serverError: string | undefined;

  if (needsRobustFlow) {
    const staged = await stageExportOnServerDetailed(blob, filename);
    if (staged.downloadUrl) {
      serverUrl = staged.downloadUrl;
    } else {
      serverError = staged.error;
    }

    // 1. Check native APK bridge if present
    const handledByBridge = await tryNativeApkBridge(blob, filename, serverUrl);
    if (handledByBridge) {
      const bridgeResult: SmartDownloadResult = {
        filename,
        method: "bridge",
        downloadUrl: serverUrl,
        serverError,
        canShare: shareSupported,
        isWebView,
        isMobile,
        isEmbedded,
        blob,
        sizeBytes: blob.size,
      };
      return bridgeResult;
    }

    // 2. If server HTTPS download URL succeeded, trigger real download AND open fresh-tap sheet on APK/mobile
    if (serverUrl) {
      if (isWebView) {
        triggerIframeDownload(serverUrl);
      } else {
        triggerAnchorDownload(serverUrl, filename);
      }

      const result: SmartDownloadResult = {
        filename,
        method: "server",
        downloadUrl: serverUrl,
        canShare: shareSupported,
        isWebView,
        isMobile,
        isEmbedded,
        blob,
        sizeBytes: blob.size,
      };
      if (options?.autoOpenSheet !== false && (isWebView || isMobile)) {
        openExportReadyModal(result);
      }
      return result;
    }
  }

  // 3. Local Blob download (delayed cleanup & long revoke window)
  const blobUrl = URL.createObjectURL(blob);
  triggerAnchorDownload(blobUrl, filename);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);

  const result: SmartDownloadResult = {
    filename,
    method: "blob",
    downloadUrl: serverUrl,
    serverError,
    canShare: shareSupported,
    isWebView,
    isMobile,
    isEmbedded,
    blob,
    sizeBytes: blob.size,
  };

  // On Android APK / mobile browsers / when server staging failed, always give the user a fresh-tap Save/Share sheet
  if (
    options?.autoOpenSheet !== false &&
    (isWebView || isMobile || Boolean(serverError))
  ) {
    openExportReadyModal(result);
  }

  return result;
}

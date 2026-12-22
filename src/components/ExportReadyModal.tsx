import React, { useEffect, useState } from "react";
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  FileText,
  Share2,
  X,
  AlertTriangle,
} from "lucide-react";
import {
  buildAndroidBrowserIntentUrl,
  canShareUrl,
  dismissExportReadyModal,
  isAndroidDevice,
  shareFileToDevice,
  shareLinkToDevice,
  stageExportOnServerDetailed,
  subscribeExportReady,
  triggerAnchorDownload,
  type SmartDownloadResult,
} from "../utils/mobileDownload";

export interface ExportReadyModalProps {
  isAmharic?: boolean;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const ExportReadyModal: React.FC<ExportReadyModalProps> = ({ isAmharic = false }) => {
  const t = (en: string, am: string) => (isAmharic ? am : en);
  const [item, setItem] = useState<SmartDownloadResult | null>(null);
  const [localUrl, setLocalUrl] = useState<string>("");
  const [isSharing, setIsSharing] = useState(false);
  const [isStaging, setIsStaging] = useState(false);
  const [copied, setCopied] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string>("");

  useEffect(() => {
    return subscribeExportReady((next) => {
      setItem(next);
      setCopied(false);
      setStatusMsg("");
      setIsSharing(false);
      setIsStaging(false);
    });
  }, []);

  useEffect(() => {
    if (!item?.blob) {
      setLocalUrl("");
      return;
    }
    const url = URL.createObjectURL(item.blob);
    setLocalUrl(url);
    return () => {
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    };
  }, [item]);

  if (!item) return null;

  const isPdf = item.filename.toLowerCase().endsWith(".pdf");
  const isCsv = item.filename.toLowerCase().endsWith(".csv");
  const onAndroid = isAndroidDevice();
  const effectiveHttpsUrl =
    item.downloadUrl && /^https?:\/\//i.test(item.downloadUrl) ? item.downloadUrl : "";
  const androidChromeIntentUrl = effectiveHttpsUrl
    ? buildAndroidBrowserIntentUrl(effectiveHttpsUrl)
    : "";
  const inlinePdfUrl =
    effectiveHttpsUrl && isPdf
      ? `${effectiveHttpsUrl}${effectiveHttpsUrl.includes("?") ? "&" : "?"}inline=1`
      : "";
  const primaryHref = effectiveHttpsUrl || localUrl;
  const linkShareSupported = Boolean(effectiveHttpsUrl && canShareUrl());

  const handleShareSave = async () => {
    setIsSharing(true);
    setStatusMsg("");
    try {
      const ok = await shareFileToDevice(item.blob, item.filename, item.filename);
      if (ok) {
        setStatusMsg(
          t(
            "Save / Share menu opened. Choose Files, Drive, or Save to device.",
            "የማስቀመጫ / ማጋሪያ ገጽ ተከፍቷል። Files፣ Drive ወይም ስልክ ላይ ማስቀመጥን ይምረጡ።"
          )
        );
      } else if (effectiveHttpsUrl) {
        const linkOk = await shareLinkToDevice(effectiveHttpsUrl, item.filename);
        setStatusMsg(
          linkOk
            ? t(
                "Share menu opened — send the link to Chrome or Telegram/WhatsApp to download.",
                "ማጋሪያ ተከፍቷል — ሊንኩን ወደ Chrome ወይም Telegram/WhatsApp ልከው ያውርዱት።"
              )
            : t(
                "Direct Save/Share is not supported here. Tap 'Open in Chrome' or 'Copy Link'.",
                "ቀጥታ አስቀምጥ/አጋራ እዚህ አይደገፍም። 'በChrome ክፈት' ወይም 'ሊንክ ቅዳ' የሚለውን ይጫኑ።"
              )
        );
      } else {
        setStatusMsg(
          t(
            "Direct Save/Share is not supported by this browser. Try 'Download File' or 'Open in Chrome'.",
            "ይህ ብሮውዘር ቀጥታ አስቀምጥ/አጋራን አይደግፍም። 'ፋይሉን አውርድ' ወይም 'በChrome ክፈት' የሚለውን ይጫኑ።"
          )
        );
      }
    } finally {
      setIsSharing(false);
    }
  };

  const handleShareLink = async () => {
    if (!effectiveHttpsUrl) return;
    setIsSharing(true);
    setStatusMsg("");
    try {
      const ok = await shareLinkToDevice(effectiveHttpsUrl, item.filename);
      if (ok) {
        setStatusMsg(
          t(
            "Share sheet opened — open the link in Chrome or send it to Saved Messages.",
            "ማጋሪያ ተከፍቷል — ሊንኩን በChrome ይክፈቱት ወይም Saved Messages ላይ ይላኩት።"
          )
        );
      } else {
        await handleCopyLink();
      }
    } finally {
      setIsSharing(false);
    }
  };

  const handleRetryStageAndDownload = async () => {
    setIsStaging(true);
    setStatusMsg("");
    try {
      const staged = await stageExportOnServerDetailed(item.blob, item.filename);
      if (staged.downloadUrl) {
        setItem((prev) =>
          prev
            ? { ...prev, downloadUrl: staged.downloadUrl!, serverError: undefined, method: "server" }
            : prev
        );
        triggerAnchorDownload(staged.downloadUrl, item.filename);
        setStatusMsg(
          t(
            "Direct link ready — if download did not start, tap 'Open in Chrome' or 'Copy Link'.",
            "ቀጥታ ሊንክ ተዘጋጅቷል — ማውረድ ካልጀመረ 'በChrome ክፈት' ወይም 'ሊንክ ቅዳ' የሚለውን ይጫኑ።"
          )
        );
      } else {
        if (localUrl) {
          triggerAnchorDownload(localUrl, item.filename);
        }
        setStatusMsg(
          t(
            `Could not create server link (${staged.error || "offline"}).`,
            `የሰርቨር ሊንክ መፍጠር አልተቻለም (${staged.error || "ኦፍላይን"})።`
          )
        );
      }
    } finally {
      setIsStaging(false);
    }
  };

  const handleCopyLink = async () => {
    if (!effectiveHttpsUrl) return;
    try {
      await navigator.clipboard.writeText(effectiveHttpsUrl);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = effectiveHttpsUrl;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
      } catch {
        // Ignore
      } finally {
        document.body.removeChild(ta);
      }
    }
    setCopied(true);
    setStatusMsg(
      t(
        "Link copied! Open Google Chrome, paste the link in the address bar, and press Go to download.",
        "ሊንኩ ተቀድቷል! Google Chrome ይክፈቱ፣ ሊንኩን Paste አድርገው ይክፈቱትና ፋይሉ ወዲያውኑ ይወርዳል።"
      )
    );
    setTimeout(() => setCopied(false), 3000);
  };

  return (
    <div
      className="fixed inset-0 z-[10050] bg-slate-950/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-3 sm:p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-label={t("File Ready to Save", "ፋይሉ ለማስቀመጥ ዝግጁ ነው")}
    >
      <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl border border-slate-200 overflow-hidden">
        <div className="flex items-start justify-between gap-3 px-5 py-4 bg-slate-50 border-b border-slate-200">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                isPdf
                  ? "bg-rose-100 text-rose-700"
                  : isCsv
                    ? "bg-sky-100 text-sky-700"
                    : "bg-emerald-100 text-emerald-700"
              }`}
            >
              {isPdf ? <FileText size={20} /> : <FileSpreadsheet size={20} />}
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-black text-slate-900">
                {t("File Ready to Save", "ፋይሉ ለማስቀመጥ ዝግጁ ነው")}
              </h3>
              <p className="text-[11px] font-mono text-slate-600 break-all mt-0.5">
                {item.filename} ({formatBytes(item.sizeBytes)})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => dismissExportReadyModal()}
            className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-600 cursor-pointer shrink-0"
            aria-label={t("Close", "ዝጋ")}
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5 space-y-3">
          {item.serverError && !effectiveHttpsUrl && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-900 flex items-start gap-2">
              <AlertTriangle size={14} className="shrink-0 mt-0.5 text-amber-600" />
              <span>
                {t(
                  `Direct download link could not be created (${item.serverError}). Tap "Save to Phone / Share" or retry below.`,
                  `ቀጥታ የማውረጃ ሊንክ መፍጠር አልተቻለም (${item.serverError})። "ወደ ስልክ አስቀምጥ / አጋራ" ወይም እንደገና ይሞክሩ።`
                )}
              </span>
            </div>
          )}

          {item.canShare && (
            <button
              type="button"
              disabled={isSharing}
              onClick={() => void handleShareSave()}
              className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-black flex items-center justify-center gap-2 cursor-pointer shadow-sm"
            >
              <Share2 size={16} />
              <span>
                {isSharing
                  ? t("Opening save sheet...", "በመክፈት ላይ...")
                  : t("Save to Phone / Share", "ወደ ስልክ አስቀምጥ / አጋራ")}
              </span>
            </button>
          )}

          {effectiveHttpsUrl ? (
            <a
              href={effectiveHttpsUrl}
              onClick={() => {
                setStatusMsg(
                  t(
                    "Download requested. If your APK does not save it, tap 'Open in Chrome' or 'Copy Link' below.",
                    "ማውረድ ተጠይቋል። APK ፋይሉን ካላወረደ ከታች 'በChrome ክፈት' ወይም 'ሊንክ ቅዳ' የሚለውን ይጫኑ።"
                  )
                );
              }}
              className={`w-full py-2.5 px-4 rounded-xl text-sm font-bold flex items-center justify-center gap-2 ${
                item.canShare
                  ? "bg-slate-900 hover:bg-slate-800 text-white"
                  : "bg-emerald-600 hover:bg-emerald-700 text-white"
              }`}
            >
              <Download size={16} />
              <span>{t("Download File", "ፋይሉን አውርድ")}</span>
            </a>
          ) : (
            <button
              type="button"
              disabled={isStaging}
              onClick={() => void handleRetryStageAndDownload()}
              className={`w-full py-2.5 px-4 rounded-xl text-sm font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 ${
                item.canShare
                  ? "bg-slate-900 hover:bg-slate-800 text-white"
                  : "bg-emerald-600 hover:bg-emerald-700 text-white"
              }`}
            >
              <Download size={16} />
              <span>
                {isStaging
                  ? t("Preparing link...", "ሊንክ በማዘጋጀት ላይ...")
                  : t("Download File", "ፋይሉን አውርድ")}
              </span>
            </button>
          )}

          {effectiveHttpsUrl && (
            <div className="grid grid-cols-2 gap-2">
              <a
                href={onAndroid ? androidChromeIntentUrl : effectiveHttpsUrl}
                target={onAndroid ? undefined : "_blank"}
                rel={onAndroid ? undefined : "noopener noreferrer"}
                onClick={() => {
                  setStatusMsg(
                    t(
                      "Opening external browser (Chrome) to download...",
                      "ፋይሉን ለማውረድ Chrome ብሮውዘርን በመክፈት ላይ..."
                    )
                  );
                }}
                className="py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <ExternalLink size={14} />
                <span>{t("Open in Chrome", "በChrome ክፈት")}</span>
              </a>
              <button
                type="button"
                onClick={() => void handleCopyLink()}
                className="py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 text-xs font-bold flex items-center justify-center gap-1.5 border border-slate-200 cursor-pointer"
              >
                {copied ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                <span>{copied ? t("Copied!", "ተቀድቷል!") : t("Copy Link", "ሊንክ ቅዳ")}</span>
              </button>
            </div>
          )}

          {effectiveHttpsUrl && (linkShareSupported || inlinePdfUrl) && (
            <div className="flex flex-wrap gap-2">
              {linkShareSupported && (
                <button
                  type="button"
                  disabled={isSharing}
                  onClick={() => void handleShareLink()}
                  className="flex-1 py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center justify-center gap-1.5 border border-slate-200 cursor-pointer"
                >
                  <Share2 size={13} />
                  <span>{t("Share Link", "ሊንክ አጋራ")}</span>
                </button>
              )}
              {inlinePdfUrl && (
                <a
                  href={inlinePdfUrl}
                  className="flex-1 py-2 px-3 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs font-bold flex items-center justify-center gap-1.5 border border-rose-200"
                >
                  <Eye size={13} />
                  <span>{t("View PDF", "PDF እዚህ ክፈት")}</span>
                </a>
              )}
            </div>
          )}

          {!effectiveHttpsUrl && primaryHref && (
            <a
              href={primaryHref}
              download={item.filename}
              rel="noopener"
              className="w-full py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center justify-center gap-1.5 border border-slate-200"
            >
              <Download size={13} />
              <span>{t("Try Local Browser Save", "በብሮውዘር አውርድ (ሞክር)")}</span>
            </a>
          )}

          {statusMsg && (
            <p className="text-[11px] font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 leading-relaxed">
              {statusMsg}
            </p>
          )}

          <p className="text-[10px] text-slate-500 leading-relaxed text-center">
            {t(
              "Android APK tip: If 'Download File' does nothing inside your APK, tap 'Open in Chrome' — or tap 'Copy Link', open Chrome, paste it, and the file will save straight to File Manager / Downloads.",
              "የAndroid APK ምክር፦ 'ፋይሉን አውርድ' በAPK ውስጥ ካልሰራ 'በChrome ክፈት' የሚለውን ይጫኑ፤ ወይም 'ሊንክ ቅዳ' ብለው Google Chrome ላይ Paste ካደረጉ ፋይሉ ቀጥታ File Manager / Downloads ውስጥ ይቀመጣል።"
            )}
          </p>
        </div>
      </div>
    </div>
  );
};

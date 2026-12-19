import React, { useState } from "react";
import { Trash2, Search, AlertTriangle, CheckCircle2, RefreshCw, ShieldAlert } from "lucide-react";
import { UserRole } from "../types";
import {
  canRunDemoDataCleanup,
  deleteFirestoreDemoData,
  DemoScanResult,
  scanFirestoreDemoData,
} from "../services/legacyDemoCleanup";

interface DemoDataCleanupCardProps {
  currentUserRole: UserRole;
  currentUserName?: string;
  currentUserUid?: string;
  isAmharic?: boolean;
}

export const DemoDataCleanupCard: React.FC<DemoDataCleanupCardProps> = ({
  currentUserRole,
  currentUserName = "Admin",
  currentUserUid = "",
  isAmharic = false,
}) => {
  const t = (en: string, am: string) => (isAmharic ? am : en);
  const authorized = canRunDemoDataCleanup(currentUserRole);

  const [isScanning, setIsScanning] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [scanResult, setScanResult] = useState<DemoScanResult | null>(null);
  const [confirmText, setConfirmText] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [resultMsg, setResultMsg] = useState("");

  if (!authorized) {
    return null;
  }

  const handleDryRunScan = async () => {
    setIsScanning(true);
    setErrorMsg("");
    setResultMsg("");
    setConfirmText("");
    try {
      const res = await scanFirestoreDemoData();
      setScanResult(res);
    } catch (err: any) {
      setErrorMsg(String(err?.message || t("Failed to scan Firestore.", "Firestore መፈተሽ አልተሳካም።")));
    } finally {
      setIsScanning(false);
    }
  };

  const handleDeleteConfirmed = async () => {
    if (!scanResult || scanResult.totalCount === 0 || confirmText.trim() !== "DELETE") return;
    setIsDeleting(true);
    setErrorMsg("");
    setResultMsg("");
    try {
      const res = await deleteFirestoreDemoData(scanResult.matches, {
        uid: currentUserUid,
        name: currentUserName,
        role: currentUserRole,
      });
      setResultMsg(
        t(
          `Deleted ${res.deletedCount} demo document(s) and recorded an audit log entry.`,
          `${res.deletedCount} የሙከራ መዝገቦች ተሰርዘዋል፣ በኦዲት መዝገብም ተይዘዋል።`
        )
      );
      setScanResult(null);
      setConfirmText("");
    } catch (err: any) {
      setErrorMsg(String(err?.message || t("Delete failed.", "መሰረዝ አልተሳካም።")));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-rose-200 shadow-sm p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-rose-50 text-rose-600 border border-rose-100">
            <ShieldAlert size={20} />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">
              {t("Remove demo data", "የሙከራ ውሂብ አስወግድ")}
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              {t(
                "Super Admin / Director only. Scans Firestore for known legacy seed IDs/names and shows counts first. Only matched demo documents are deleted after you type DELETE.",
                "ለSuper Admin / Director ብቻ። በFirestore ውስጥ ያሉ የቀድሞ የሙከራ ውሂቦችን በብዛት ያሳያል። DELETE ብለው ከጻፉ በኋላ የተገኙትን የሙከራ መዝገቦች ብቻ ይሰርዛል።"
              )}
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={isScanning || isDeleting}
          onClick={handleDryRunScan}
          className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
        >
          {isScanning ? <RefreshCw size={14} className="animate-spin" /> : <Search size={14} />}
          <span>{t("Scan for demo data", "የሙከራ ውሂብ ፈልግ")}</span>
        </button>
      </div>

      {errorMsg && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl p-3 text-xs flex items-center gap-2">
          <AlertTriangle size={15} />
          <span>{errorMsg}</span>
        </div>
      )}

      {resultMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl p-3 text-xs flex items-center gap-2">
          <CheckCircle2 size={15} />
          <span>{resultMsg}</span>
        </div>
      )}

      {scanResult && (
        <div className="space-y-4 pt-2 border-t border-slate-100">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {scanResult.matches.map((m) => (
              <div
                key={m.collection}
                className={`p-3 rounded-xl border text-xs ${
                  m.docIds.length > 0
                    ? "bg-amber-50 border-amber-200 text-amber-900"
                    : "bg-slate-50 border-slate-200 text-slate-500"
                }`}
              >
                <div className="font-mono font-bold truncate">{m.collection}</div>
                <div className="text-lg font-black mt-0.5">{m.docIds.length}</div>
                {m.samples.length > 0 && (
                  <div className="text-[10px] truncate opacity-80 mt-0.5">
                    {m.samples.map((s) => s.id).join(", ")}
                  </div>
                )}
              </div>
            ))}
          </div>

          {scanResult.totalCount === 0 ? (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl p-3 text-xs flex items-center gap-2">
              <CheckCircle2 size={15} />
              <span>
                {t(
                  "No legacy demo documents were found in the scanned Firestore collections.",
                  "በተፈተሹት የFirestore ስብስቦች ውስጥ ምንም የሙከራ መዝገብ አልተገኘም።"
                )}
              </span>
            </div>
          ) : (
            <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 space-y-3">
              <div className="text-xs font-bold text-rose-900 flex items-center gap-2">
                <AlertTriangle size={15} />
                <span>
                  {t(
                    `${scanResult.totalCount} legacy demo document(s) matched. Type DELETE below to permanently remove only these documents.`,
                    `${scanResult.totalCount} የሙከራ መዝገቦች ተገኝተዋል። እነዚህን ብቻ ለመሰረዝ DELETE ብለው ይጻፉ።`
                  )}
                </span>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  placeholder="DELETE"
                  className="flex-1 bg-white border border-rose-300 rounded-xl px-3 py-2 text-xs font-mono font-bold text-slate-900 focus:outline-none focus:border-rose-500"
                />
                <button
                  type="button"
                  disabled={confirmText.trim() !== "DELETE" || isDeleting}
                  onClick={handleDeleteConfirmed}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:bg-slate-300 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                >
                  {isDeleting ? <RefreshCw size={14} className="animate-spin" /> : <Trash2 size={14} />}
                  <span>
                    {t(
                      `Delete ${scanResult.totalCount} demo doc(s)`,
                      `${scanResult.totalCount} የሙከራ መዝገቦችን ሰርዝ`
                    )}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

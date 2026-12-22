import React, { useEffect, useState } from "react";
import { Database, Copy, Check, Wifi, WifiOff, UserCheck, Clock } from "lucide-react";
import { activeFirebaseProjectId, activeFirestoreDatabaseId, auth } from "../firebase";
import { buildFirebaseConsolePanelsUrl } from "../services/verifiedWriteHelper";

export interface FirebaseDatabaseInfoCardProps {
  isAmharic?: boolean;
  userEmail?: string;
  userRole?: string;
  pendingCount?: number;
  compact?: boolean;
}

export const FirebaseDatabaseInfoCard: React.FC<FirebaseDatabaseInfoCardProps> = ({
  isAmharic = false,
  userEmail,
  userRole,
  pendingCount = 0,
  compact = false,
}) => {
  const t = (en: string, am: string) => (isAmharic ? am : en);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== "undefined" ? navigator.onLine !== false : true
  );
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  const projectId = activeFirebaseProjectId || "(unset)";
  const databaseId = activeFirestoreDatabaseId || "(default)";
  const signedInEmail = userEmail || auth?.currentUser?.email || t("Not signed in", "አልገቡም");
  const consoleUrl = buildFirebaseConsolePanelsUrl(projectId, databaseId, "formworkPanels");

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(consoleUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = consoleUrl;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand("copy");
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } finally {
        document.body.removeChild(textarea);
      }
    }
  };

  return (
    <div
      className={`rounded-xl border border-indigo-200 bg-indigo-50/60 ${
        compact ? "p-3 space-y-2" : "p-4 space-y-3"
      } text-xs`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-bold text-indigo-950">
          <Database size={compact ? 14 : 16} className="text-indigo-700 shrink-0" />
          <span>{t("Database / ዳታቤዝ", "Database / ዳታቤዝ")}</span>
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
              isOnline
                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                : "bg-rose-50 text-rose-800 border-rose-200"
            }`}
          >
            {isOnline ? <Wifi size={10} /> : <WifiOff size={10} />}
            <span>{isOnline ? t("Online", "መስመር ላይ") : t("Offline", "ከመስመር ውጭ")}</span>
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
            <Clock size={10} />
            <span>
              {t(`Pending: ${pendingCount}`, `በመጠባበቅ ላይ: ${pendingCount}`)}
            </span>
          </span>
        </div>

        <button
          type="button"
          onClick={handleCopyLink}
          className="px-2.5 py-1.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white text-[11px] font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          {copied ? <Check size={12} /> : <Copy size={12} />}
          <span>
            {copied
              ? t("Copied!", "ተቀድቷል!")
              : t("Copy Firebase Console link", "የFirebase Console ሊንክ ቅዳ")}
          </span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
        <div className="bg-white border border-indigo-100 rounded-lg px-2.5 py-1.5 min-w-0">
          <div className="text-[10px] font-bold uppercase text-slate-400">
            {t("Project ID", "Project ID")}
          </div>
          <div className="font-mono font-bold text-slate-900 truncate" title={projectId}>
            {projectId}
          </div>
        </div>

        <div className="bg-white border border-indigo-100 rounded-lg px-2.5 py-1.5 min-w-0">
          <div className="text-[10px] font-bold uppercase text-slate-400">
            {t("Database ID", "Database ID")}
          </div>
          <div className="font-mono font-bold text-indigo-800 truncate" title={databaseId}>
            {databaseId}
          </div>
        </div>

        <div className="bg-white border border-indigo-100 rounded-lg px-2.5 py-1.5 min-w-0">
          <div className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
            <UserCheck size={10} />
            <span>{t("Signed-in user", "የገባው ተጠቃሚ")}</span>
          </div>
          <div className="font-semibold text-slate-900 truncate" title={`${signedInEmail} ${userRole ? `(${userRole})` : ""}`}>
            {signedInEmail}
            {userRole ? <span className="text-slate-500 font-normal"> · {userRole}</span> : null}
          </div>
        </div>
      </div>

      <p className="text-[11px] text-indigo-900 leading-snug">
        {t(
          "In the Firebase Console choose THIS database in the selector at the top; the '(default)' database will look empty.",
          "በ Firebase Console ላይ ከላይ ባለው መምረጫ ይህን ዳታቤዝ ይምረጡ፤ '(default)' ዳታቤዝ ባዶ ይመስላል።"
        )}
      </p>
    </div>
  );
};

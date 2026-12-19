import React, { useState } from "react";
import { Building2, X, Loader2, CheckCircle2, AlertCircle } from "lucide-react";
import { RegisteredSite, UserRole } from "../types";
import { DbService } from "../services/db";
import {
  buildRegisteredSiteFromInput,
  canRegisterProject,
} from "../services/projectRegistrationService";

export interface QuickRegisterProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUserRole: UserRole;
  isAmharic?: boolean;
  onProjectRegistered: (site: RegisteredSite) => void;
}

export const QuickRegisterProjectModal: React.FC<QuickRegisterProjectModalProps> = ({
  isOpen,
  onClose,
  currentUserRole,
  isAmharic = false,
  onProjectRegistered,
}) => {
  const t = (en: string, am: string) => (isAmharic ? am : en);
  const allowed = canRegisterProject(currentUserRole);

  const [projectName, setProjectName] = useState("");
  const [clientName, setClientName] = useState("");
  const [region, setRegion] = useState("Addis Ababa");
  const [cityWoreda, setCityWoreda] = useState("");
  const [buildingsCount, setBuildingsCount] = useState(1);
  const [floorsCount, setFloorsCount] = useState(5);
  const [zonesPerFloor, setZonesPerFloor] = useState(2);
  const [siteManager, setSiteManager] = useState("");
  const [supervisor, setSupervisor] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const resetForm = () => {
    setProjectName("");
    setClientName("");
    setRegion("Addis Ababa");
    setCityWoreda("");
    setBuildingsCount(1);
    setFloorsCount(5);
    setZonesPerFloor(2);
    setSiteManager("");
    setSupervisor("");
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!allowed) {
      setError(
        t(
          "Only Super Admin, Director, or Head Office can register a project.",
          "ፕሮጀክት መመዝገብ የሚችሉት Super Admin፣ Director ወይም Head Office ብቻ ናቸው።"
        )
      );
      return;
    }

    let newSite: RegisteredSite;
    try {
      newSite = buildRegisteredSiteFromInput({
        projectName,
        clientName,
        region,
        cityWoreda,
        buildingsCount,
        floorsCount,
        zonesPerFloor,
        siteManager,
        supervisor,
        status: "Active",
      });
    } catch (err: any) {
      setError(err?.message || t("Project name is required.", "የፕሮጀክት ስም መሞላት አለበት።"));
      return;
    }

    setSaving(true);
    try {
      await DbService.addRegisteredSite(newSite);
      window.dispatchEvent(new CustomEvent("sites_updated"));
      onProjectRegistered(newSite);
      resetForm();
      onClose();
    } catch (err: any) {
      setError(
        err?.message ||
          t(
            "Failed to save project to database. Please try again.",
            "ፕሮጀክቱን ወደ ዳታቤዝ ማስቀመጥ አልተቻለም። እባክዎ እንደገና ይሞክሩ።"
          )
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[10000] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t("Register New Project", "አዲስ ፕሮጀክት መዝግብ")}
    >
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full overflow-hidden">
        <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0">
              <Building2 size={18} />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-black truncate">
                {t("Register New Project / Site", "አዲስ ፕሮጀክት / ሳይት መዝግብ")}
              </h3>
              <p className="text-[11px] text-slate-300 truncate">
                {t(
                  "Authorized: Super Admin, Director & Head Office",
                  "ፈቃድ ያላቸው፡ Super Admin፣ Director እና Head Office"
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              resetForm();
              onClose();
            }}
            className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer shrink-0"
            aria-label={t("Close", "ዝጋ")}
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          {!allowed && (
            <div className="flex items-start gap-2 bg-rose-50 border border-rose-300 text-rose-900 rounded-xl p-3 font-semibold">
              <AlertCircle size={16} className="shrink-0 mt-0.5 text-rose-600" />
              <span>
                {t(
                  "Only Super Admin, Director, or Head Office can register a project.",
                  "ፕሮጀክት መመዝገብ የሚችሉት Super Admin፣ Director ወይም Head Office ብቻ ናቸው።"
                )}
              </span>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 bg-rose-50 border border-rose-300 text-rose-900 rounded-xl p-3 font-semibold">
              <AlertCircle size={16} className="shrink-0 mt-0.5 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              {t("Project Name *", "የፕሮጀክት ስም *")}
            </label>
            <input
              type="text"
              required
              disabled={!allowed || saving}
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder={t("e.g. Bole Tower Phase 2", "ለምሳሌ፡ ቦሌ ታወር ምዕራፍ 2")}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-slate-900 font-semibold focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {t("Client / Owner", "ደንበኛ / ባለቤት")}
              </label>
              <input
                type="text"
                disabled={!allowed || saving}
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder={t("e.g. Real Estate Owner", "ለምሳሌ፡ ባለቤት")}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-slate-900 focus:outline-none focus:border-amber-500"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {t("Region / City", "ክልል / ከተማ")}
              </label>
              <input
                type="text"
                disabled={!allowed || saving}
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                placeholder="Addis Ababa"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-slate-900 focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              {t("Location / Woreda / Sub-city", "አካባቢ / ወረዳ / ክፍለ ከተማ")}
            </label>
            <input
              type="text"
              disabled={!allowed || saving}
              value={cityWoreda}
              onChange={(e) => setCityWoreda(e.target.value)}
              placeholder={t("e.g. Bole Sub-city, Woreda 03", "ለምሳሌ፡ ቦሌ ክፍለ ከተማ፣ ወረዳ 03")}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-slate-900 focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {t("Buildings", "ህንፃዎች")}
              </label>
              <input
                type="number"
                min={1}
                max={20}
                disabled={!allowed || saving}
                value={buildingsCount}
                onChange={(e) => setBuildingsCount(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-slate-900 font-semibold focus:outline-none focus:border-amber-500"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {t("Floors", "ፎቆች")}
              </label>
              <input
                type="number"
                min={1}
                max={30}
                disabled={!allowed || saving}
                value={floorsCount}
                onChange={(e) => setFloorsCount(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-slate-900 font-semibold focus:outline-none focus:border-amber-500"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {t("Zones / Floor", "ዞኖች / ፎቅ")}
              </label>
              <input
                type="number"
                min={1}
                max={10}
                disabled={!allowed || saving}
                value={zonesPerFloor}
                onChange={(e) => setZonesPerFloor(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-slate-900 font-semibold focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {t("Site / Project Manager", "የሳይት / ፕሮጀክት ስራ አስኪያጅ")}
              </label>
              <input
                type="text"
                disabled={!allowed || saving}
                value={siteManager}
                onChange={(e) => setSiteManager(e.target.value)}
                placeholder={t("Optional", "አማራጭ")}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-slate-900 focus:outline-none focus:border-amber-500"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {t("Supervisor", "ሱፐርቫይዘር")}
              </label>
              <input
                type="text"
                disabled={!allowed || saving}
                value={supervisor}
                onChange={(e) => setSupervisor(e.target.value)}
                placeholder={t("Optional", "አማራጭ")}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-slate-900 focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                resetForm();
                onClose();
              }}
              className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 font-bold cursor-pointer"
            >
              {t("Cancel", "ሰርዝ")}
            </button>
            <button
              type="submit"
              disabled={!allowed || saving || !projectName.trim()}
              className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white font-bold flex items-center gap-1.5 cursor-pointer"
            >
              {saving ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  <span>{t("Saving...", "በማስቀመጥ ላይ...")}</span>
                </>
              ) : (
                <>
                  <CheckCircle2 size={14} />
                  <span>{t("Register Project", "ፕሮጀክት መዝግብ")}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

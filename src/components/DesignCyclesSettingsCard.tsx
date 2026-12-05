import React, { useState, useEffect, useMemo } from "react";
import { Settings, Save, CheckCircle } from "lucide-react";
import { PanelType } from "../types";
import { STANDARD_PANEL_CATEGORIES } from "../services/panelTraceabilityService";
import { DbService } from "../services/db";
import {
  DEFAULT_DESIGN_CYCLES,
  PanelDesignLifeSettings,
  canEditDesignCycles,
} from "../services/panelLifeService";

interface DesignCyclesSettingsCardProps {
  isAmharic: boolean;
  currentUserRole?: string;
  currentUserName?: string;
  extraPanelTypes?: string[];
  variant?: "light" | "dark";
  onSaved?: (settings: PanelDesignLifeSettings) => void;
}

export const DesignCyclesSettingsCard: React.FC<DesignCyclesSettingsCardProps> = ({
  isAmharic,
  currentUserRole,
  currentUserName = "Authorized User",
  extraPanelTypes = [],
  variant = "light",
  onSaved,
}) => {
  const t = (en: string, am: string) => (isAmharic ? am : en);
  const canEdit = canEditDesignCycles(currentUserRole);

  const [defaultCycles, setDefaultCycles] = useState<number>(() =>
    DbService.getCachedPanelLifeSettings().defaultCycles
  );
  const [perType, setPerType] = useState<Record<string, number>>(
    () => ({ ...DbService.getCachedPanelLifeSettings().perType })
  );
  const [isSaving, setIsSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    let active = true;
    DbService.getPanelLifeSettings().then((s) => {
      if (!active) return;
      setDefaultCycles(s.defaultCycles || DEFAULT_DESIGN_CYCLES);
      setPerType({ ...(s.perType || {}) });
    });
    const unsub = DbService.subscribePanelLifeSettings((s) => {
      if (!active) return;
      setDefaultCycles(s.defaultCycles || DEFAULT_DESIGN_CYCLES);
      setPerType({ ...(s.perType || {}) });
    });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  const panelTypeRows = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    const addType = (name: string) => {
      const clean = name.trim();
      if (!clean || seen.has(clean.toLowerCase())) return;
      seen.add(clean.toLowerCase());
      list.push(clean);
    };
    Object.values(PanelType).forEach(addType);
    STANDARD_PANEL_CATEGORIES.forEach(addType);
    extraPanelTypes.forEach(addType);
    Object.keys(perType).forEach(addType);
    return list;
  }, [extraPanelTypes, perType]);

  if (!canEdit) {
    return null;
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const payload: PanelDesignLifeSettings = {
        id: "formworkSettings_panelLife",
        defaultCycles:
          Number.isFinite(defaultCycles) && defaultCycles > 0
            ? Math.round(defaultCycles)
            : DEFAULT_DESIGN_CYCLES,
        perType,
        updatedBy: currentUserName,
        updatedAt: new Date().toISOString(),
      };
      await DbService.savePanelLifeSettings(payload);
      setSavedNotice(true);
      onSaved?.(payload);
      setTimeout(() => setSavedNotice(false), 3000);
    } finally {
      setIsSaving(false);
    }
  };

  const isDark = variant === "dark";

  return (
    <form
      onSubmit={handleSave}
      className={
        isDark
          ? "bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4 text-slate-100"
          : "bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-sm text-slate-900"
      }
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200/20 pb-3">
        <div>
          <h3 className="text-sm font-bold flex items-center space-x-2">
            <Settings size={16} className={isDark ? "text-amber-400" : "text-red-600"} />
            <span>{t("Design cycles per panel type", "በየፓነል ዓይነት የተፈቀደ ዑደት")}</span>
          </h3>
          <p className={`text-xs mt-1 ${isDark ? "text-slate-400" : "text-slate-500"}`}>
            {t(
              "Set this from the panel manufacturer's datasheet. Default 100.",
              "ከፓነል አምራቹ ዳታሺት መሰረት ይህን ያስተካክሉ። ነባሪ 100 ነው።"
            )}
          </p>
        </div>
        <div className="flex items-center space-x-2">
          {savedNotice && (
            <span className="text-xs font-semibold text-emerald-500 flex items-center space-x-1">
              <CheckCircle size={14} />
              <span>{t("Saved", "ተቀምጧል")}</span>
            </span>
          )}
          <button
            type="submit"
            disabled={isSaving}
            className="px-3.5 py-2 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold flex items-center space-x-1.5 cursor-pointer transition-colors"
          >
            <Save size={14} />
            <span>{t("Save", "አስቀምጥ")}</span>
          </button>
        </div>
      </div>

      <div className={`overflow-x-auto rounded-xl border ${isDark ? "border-slate-800" : "border-slate-100"}`}>
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className={isDark ? "bg-slate-950 text-slate-400 border-b border-slate-800" : "bg-slate-50 text-slate-600 border-b border-slate-100"}>
              <th className="p-2.5 font-semibold">{t("Panel Type", "የፓነል ዓይነት")}</th>
              <th className="p-2.5 font-semibold text-right">{t("Design Cycles", "የተፈቀደ ዑደት")}</th>
            </tr>
          </thead>
          <tbody className={isDark ? "divide-y divide-slate-800/70" : "divide-y divide-slate-100"}>
            <tr className={isDark ? "bg-slate-950/40" : "bg-amber-50/40"}>
              <td className="p-2.5 font-bold">
                {t("Default (All unconfigured types)", "ነባሪ (ላልተዋቀሩ ዓይነቶች)")}
              </td>
              <td className="p-2.5 text-right">
                <input
                  type="number"
                  min={1}
                  required
                  value={defaultCycles}
                  onChange={(e) => setDefaultCycles(Math.max(1, Number(e.target.value) || DEFAULT_DESIGN_CYCLES))}
                  className={
                    isDark
                      ? "w-28 bg-slate-950 border border-slate-700 rounded px-2.5 py-1 text-right font-mono font-bold text-white"
                      : "w-28 bg-white border border-slate-300 rounded px-2.5 py-1 text-right font-mono font-bold text-slate-900"
                  }
                />
              </td>
            </tr>
            {panelTypeRows.map((typeName) => {
              const val = perType[typeName];
              return (
                <tr key={typeName}>
                  <td className="p-2.5 font-medium">{typeName}</td>
                  <td className="p-2.5 text-right">
                    <input
                      type="number"
                      min={1}
                      placeholder={String(defaultCycles || DEFAULT_DESIGN_CYCLES)}
                      value={typeof val === "number" && val > 0 ? val : ""}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setPerType((prev) => {
                          const next = { ...prev };
                          const num = Number(raw);
                          if (!raw || !Number.isFinite(num) || num <= 0) {
                            delete next[typeName];
                          } else {
                            next[typeName] = Math.round(num);
                          }
                          return next;
                        });
                      }}
                      className={
                        isDark
                          ? "w-28 bg-slate-950 border border-slate-700 rounded px-2.5 py-1 text-right font-mono text-slate-200 placeholder-slate-500"
                          : "w-28 bg-white border border-slate-200 rounded px-2.5 py-1 text-right font-mono text-slate-800 placeholder-slate-400"
                      }
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </form>
  );
};

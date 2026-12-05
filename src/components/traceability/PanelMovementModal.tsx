import React, { useState, useEffect, useMemo } from "react";
import {
  TraceablePanel,
  PanelTraceabilityStatus,
  PanelPhysicalCondition,
  PanelTraceabilityAction,
  RegisteredSite,
} from "../../types";
import { PanelTraceabilityService } from "../../services/panelTraceabilityService";
import { DbService } from "../../services/db";
import {
  X,
  AlertTriangle,
  CheckCircle,
} from "lucide-react";

interface Props {
  panel: TraceablePanel;
  action: PanelTraceabilityAction;
  onClose: () => void;
  onSuccess: () => void;
  isAmharic: boolean;
  currentUser: { id: string; name: string; role: string };
}

export const PanelMovementModal: React.FC<Props> = ({
  panel,
  action,
  onClose,
  onSuccess,
  isAmharic,
  currentUser,
}) => {
  const t = (en: string, am: string) => (isAmharic ? am : en);

  const [sites, setSites] = useState<RegisteredSite[]>(() =>
    DbService.getCachedRegisteredSites()
  );

  useEffect(() => {
    DbService.getRegisteredSites()
      .then((loaded) => {
        if (loaded && loaded.length > 0) setSites(loaded);
      })
      .catch(() => {});
  }, []);

  const [siteId, setSiteId] = useState<string>(() => {
    if (panel.currentSiteId) return panel.currentSiteId;
    const cached = DbService.getCachedRegisteredSites();
    return cached[0]?.id || "";
  });
  const [project, setProject] = useState(panel.currentProjectId || "PRJ-001");
  const [building, setBuilding] = useState(panel.currentBuildingId || "");
  const [floor, setFloor] = useState(panel.currentFloorId || "");
  const [zone, setZone] = useState(panel.currentZoneId || "");
  const [customLocation, setCustomLocation] = useState("");

  const selectedSite = useMemo(
    () =>
      sites.find((s) => s.id === siteId) ||
      sites.find((s) => s.projectName === panel.currentProjectId) ||
      sites[0],
    [sites, siteId, panel.currentProjectId]
  );

  const floorOptions = useMemo(() => {
    const count = Math.max(0, Number(selectedSite?.floorsCount) || 0);
    const list: string[] = ["Ground"];
    for (let i = 1; i <= count; i++) {
      list.push(`Floor ${i}`);
    }
    if (floor && !list.includes(floor)) {
      list.push(floor);
    }
    return list;
  }, [selectedSite, floor]);

  const zoneOptions = useMemo(() => {
    const count = Math.max(0, Number(selectedSite?.zonesPerFloor) || 0);
    const list: string[] = [];
    for (let i = 1; i <= count; i++) {
      list.push(`Zone ${String(i).padStart(2, "0")}`);
    }
    if (zone && !list.includes(zone)) {
      list.push(zone);
    }
    return list;
  }, [selectedSite, zone]);

  const buildingSuggestions = useMemo(() => {
    const count = Math.max(0, Number(selectedSite?.buildingsCount) || 0);
    const list: string[] = [];
    for (let i = 0; i < count; i++) {
      const letter = String.fromCharCode(65 + (i % 26));
      list.push(`Building ${letter}`);
    }
    if (building && !list.includes(building)) {
      list.push(building);
    }
    return list;
  }, [selectedSite, building]);

  // Status & condition
  const [targetStatus] = useState<PanelTraceabilityStatus>(() => {
    switch (action) {
      case "ISSUE":
        return "ISSUED";
      case "RETURN":
        return "RETURNED";
      case "INSTALL":
        return "INSTALLED";
      case "DISASSEMBLE":
        return "DISASSEMBLED";
      case "TRANSFER":
        return "IN_TRANSIT";
      case "DAMAGE_REPORT":
        return "DAMAGED";
      case "MISSING_REPORT":
        return "MISSING";
      case "REPAIR_COMPLETE":
        return "AVAILABLE";
      default:
        return panel.status;
    }
  });

  const [condition, setCondition] = useState<PanelPhysicalCondition>(
    action === "REPAIR_COMPLETE" ? "GOOD" : panel.condition
  );
  const [reason, setReason] = useState(() => {
    if (action === "DISASSEMBLE") return "Casting cycle completed";
    if (action === "REPAIR_COMPLETE") return "Repair completed and inspected";
    return "";
  });
  const [notes, setNotes] = useState("");
  const [repairCostEtb, setRepairCostEtb] = useState<number>(0);
  const [expectedReturnDate] = useState("2026-10-20");
  const [requesterName] = useState("Kassahun Tadesse (Team Leader)");

  // Damage fields
  const [damageType, setDamageType] = useState<string>("Bent / Deformed");
  const [damageDescription] = useState("");
  const [damageSeverity, setDamageSeverity] = useState<
    "MINOR" | "MODERATE" | "CRITICAL" | "SCRAP"
  >("MINOR");

  // Error state
  const [error, setError] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (
      (action === "INSTALL" || action === "DISASSEMBLE") &&
      (!building.trim() || !floor.trim())
    ) {
      setError(t("Select building and floor", "እባክዎ ህንፃ እና ወለል ይምረጡ"));
      return;
    }

    if (!reason.trim()) {
      setError(
        t(
          "Please provide a valid movement reason / directive.",
          "እባክዎን የእንቅስቃሴውን ምክንያት ያስገቡ"
        )
      );
      return;
    }

    const activeSiteId = selectedSite?.id || siteId || panel.currentSiteId;
    const activeSiteName = selectedSite?.projectName;

    // Determine target location
    let toLocation = customLocation;
    if (!toLocation) {
      if (action === "RETURN") {
        toLocation = "Bole Heights Site Store 01 (Returned & Inspected)";
      } else if (
        action === "ISSUE" ||
        action === "INSTALL" ||
        action === "DISASSEMBLE"
      ) {
        toLocation =
          [activeSiteName || project, building.trim(), floor.trim(), zone.trim()]
            .filter(Boolean)
            .join(" → ") || panel.currentLocation;
      } else if (action === "TRANSFER") {
        toLocation = `In Transit to Destination Site (${activeSiteName || project})`;
      } else {
        toLocation = panel.currentLocation;
      }
    }

    if (action === "DAMAGE_REPORT") {
      const res = PanelTraceabilityService.reportDamage(
        {
          inspectionId: `DMG-${Date.now()}`,
          panelId: panel.panelId,
          serialNumber: panel.serialNumber,
          panelCode: panel.panelCode,
          damageType: damageType as any,
          damageDescription: damageDescription || reason,
          severity: damageSeverity,
          reportedBy: currentUser.name,
          reportedByRole: currentUser.role,
          dateTime: new Date().toISOString(),
          currentLocation: panel.currentLocation,
          repairDecision:
            damageSeverity === "SCRAP"
              ? "RETIRE_AND_SCRAP"
              : "TRANSFER_TO_CENTRAL_WORKSHOP",
          repairStatus: "PENDING_ASSESSMENT",
        },
        currentUser
      );

      if (!res.success) {
        setError(res.error || "Failed to record damage");
        return;
      }
    } else if (action === "RETURN") {
      const res = PanelTraceabilityService.returnPanel(
        {
          returnId: `RET-${Date.now()}`,
          panelSerial: panel.serialNumber,
          panelCode: panel.panelCode,
          panelId: panel.panelId,
          returnDateTime: new Date().toISOString(),
          returnedBy: requesterName,
          returnedByRole: "Team Leader",
          condition,
          damageStatus:
            condition === "DAMAGED" || condition === "CRITICAL_DAMAGE"
              ? "CRITICAL_DAMAGE"
              : "NO_DAMAGE",
          missingAccessories: [],
          inspectionResult:
            condition === "DAMAGED"
              ? "QUARANTINED_FOR_REPAIR"
              : "ACCEPTED_BACK_TO_STOCK",
          inspectorName: currentUser.name,
          inspectorRole: currentUser.role,
          destinationStoreOrWarehouse: toLocation,
          notes,
        },
        currentUser
      );

      if (!res.success) {
        setError(res.error || "Failed to return panel");
        return;
      }
    } else if (action === "ISSUE") {
      const res = PanelTraceabilityService.issuePanel(
        {
          issueId: `ISS-${Date.now()}`,
          panelSerial: panel.serialNumber,
          panelCode: panel.panelCode,
          panelId: panel.panelId,
          requesterId: "USER-REQ-01",
          requesterName,
          requesterRole: "Team Leader",
          project,
          projectId: project,
          site: activeSiteName || "Bole Heights Phase 1 Site",
          siteId: activeSiteId || "SITE-01",
          building: building.trim() || "Tower A",
          floor: floor.trim() || "Ground",
          zone: zone.trim(),
          issueDateTime: new Date().toISOString(),
          expectedReturnDate,
          condition,
          issuedBy: currentUser.name,
          issuedByRole: currentUser.role,
          notes,
        },
        currentUser
      );

      if (!res.success) {
        setError(res.error || "Failed to issue panel");
        return;
      }
    } else if (action === "REPAIR_COMPLETE") {
      const res = PanelTraceabilityService.completeRepair({
        panelId: panel.panelId,
        repairCostEtb: Math.max(0, Number(repairCostEtb) || 0),
        repairedBy: currentUser.name,
        toLocation,
        newStatus: targetStatus,
        newCondition: condition,
        reason,
        notes,
        user: currentUser,
      });

      if (!res.success) {
        setError(res.error || "Failed to complete repair");
        return;
      }
    } else {
      const res = PanelTraceabilityService.recordMovement({
        panelId: panel.panelId,
        action,
        toLocation,
        newStatus: targetStatus,
        newCondition: condition,
        siteId: activeSiteId,
        siteName: activeSiteName,
        projectId: project,
        buildingId: building.trim() || undefined,
        floorId: floor.trim() || undefined,
        zoneId: zone.trim() || undefined,
        reason,
        notes,
        user: currentUser,
      });

      if (!res.success) {
        setError(res.error || "Movement rejected by system rules");
        return;
      }
    }

    onSuccess();
  };

  const showHierarchy =
    action === "ISSUE" ||
    action === "INSTALL" ||
    action === "DISASSEMBLE" ||
    action === "TRANSFER";
  const requireBuildingFloor = action === "INSTALL" || action === "DISASSEMBLE";

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-700 w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="p-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center space-x-2">
              <span className="text-red-500 font-mono">[{action}]</span>
              <span>{panel.serialNumber}</span>
              <span className="text-slate-400 font-normal">({panel.panelCode})</span>
            </h3>
            <p className="text-[11px] text-slate-400">
              {t("Current:", "ወቅታዊ:")}{" "}
              <strong className="text-slate-200">{panel.currentLocation}</strong>
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs overflow-y-auto">
          {error && (
            <div className="p-3 bg-red-950/70 border border-red-800 text-red-300 rounded-lg flex items-start space-x-2">
              <AlertTriangle size={15} className="shrink-0 mt-0.5 text-red-400" />
              <span>{error}</span>
            </div>
          )}

          {/* Location Hierarchy Selectors for Issue / Install / Disassemble / Transfer */}
          {showHierarchy && (
            <div className="bg-slate-950/60 border border-slate-800 p-3.5 rounded-xl space-y-3">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                {t("Destination Location Hierarchy", "የመዳረሻ ቦታ ተዋረድ")}
              </span>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[10px] text-slate-400 block mb-1">
                    {t("Site", "ሳይት")}
                  </label>
                  <select
                    value={siteId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSiteId(nextId);
                      const found = sites.find((s) => s.id === nextId);
                      if (found) setProject(found.id);
                    }}
                    className="w-full bg-slate-900 border border-slate-700 rounded px-2.5 py-1.5 text-white"
                  >
                    <option value="">{t("Select site", "ሳይት ይምረጡ")}</option>
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.projectName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[10px] text-slate-400 block mb-1">
                    {t("Project", "ፕሮጀክት")}
                  </label>
                  <select
                    value={project}
                    onChange={(e) => setProject(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded px-2.5 py-1.5 text-white"
                  >
                    <option value="PRJ-001">Bole Heights Luxury Tower</option>
                    <option value="PRJ-002">CMC Central Business District</option>
                    <option value="PRJ-003">Kazanchis Finance Tower</option>
                    <option value="PRJ-004">Sarbet Mixed-Use Complex</option>
                    {sites.map((s) => (
                      <option key={`prj-${s.id}`} value={s.id}>
                        {s.projectName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[10px] text-slate-400 block mb-1">
                    {t("Building", "ህንፃ")}
                    {requireBuildingFloor ? " *" : ""}
                  </label>
                  <input
                    type="text"
                    list="panel-movement-building-options"
                    value={building}
                    onChange={(e) => {
                      setBuilding(e.target.value);
                      if (error) setError("");
                    }}
                    placeholder={t("e.g. Tower A", "ለምሳሌ ህንፃ A")}
                    className="w-full bg-slate-900 border border-slate-700 rounded px-2.5 py-1.5 text-white"
                  />
                  <datalist id="panel-movement-building-options">
                    {buildingSuggestions.map((b) => (
                      <option key={b} value={b} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="text-[10px] text-slate-400 block mb-1">
                    {t("Floor", "ወለል")}
                    {requireBuildingFloor ? " *" : ""}
                  </label>
                  <select
                    value={floor}
                    onChange={(e) => {
                      setFloor(e.target.value);
                      if (error) setError("");
                    }}
                    className="w-full bg-slate-900 border border-slate-700 rounded px-2.5 py-1.5 text-white"
                  >
                    <option value="">{t("Select floor", "ወለል ይምረጡ")}</option>
                    {floorOptions.map((fl) => (
                      <option key={fl} value={fl}>
                        {fl}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="text-[10px] text-slate-400 block mb-1">
                    {t("Zone (Optional)", "ዞን (አማራጭ)")}
                  </label>
                  <select
                    value={zone}
                    onChange={(e) => setZone(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded px-2.5 py-1.5 text-white"
                  >
                    <option value="">{t("No zone / Whole floor", "ዞን የለም / ሙሉ ወለል")}</option>
                    {zoneOptions.map((z) => (
                      <option key={z} value={z}>
                        {z}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* Condition Inspection */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[10px] text-slate-400 block mb-1">
                {t("Physical Condition", "አካላዊ ይዞታ (Condition)")}
              </label>
              <select
                value={condition}
                onChange={(e) => setCondition(e.target.value as any)}
                className="w-full bg-slate-950 border border-slate-700 rounded px-2.5 py-1.5 text-white"
              >
                <option value="NEW">NEW (አዲስ)</option>
                <option value="GOOD">GOOD (ጥሩ)</option>
                <option value="USED_GOOD">USED_GOOD (ያገለገለ-ጥሩ)</option>
                <option value="MINOR_DAMAGE">MINOR_DAMAGE (ቀላል ብልሽት)</option>
                <option value="DAMAGED">DAMAGED (የተጎዳ)</option>
                <option value="CRITICAL_DAMAGE">CRITICAL_DAMAGE (ከባድ ጉዳት)</option>
                <option value="UNDER_REPAIR">UNDER_REPAIR (በጥገና ላይ)</option>
                <option value="UNUSABLE">UNUSABLE (ከጥቅም ውጪ)</option>
              </select>
            </div>

            <div>
              <label className="text-[10px] text-slate-400 block mb-1">
                {t("Target Status", "ኢላማ ሁኔታ (Target Status)")}
              </label>
              <input
                type="text"
                readOnly
                value={targetStatus}
                className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-slate-400 font-mono"
              />
            </div>
          </div>

          {action === "REPAIR_COMPLETE" && (
            <div className="bg-emerald-950/20 border border-emerald-900/60 p-3 rounded-xl space-y-2">
              <label className="text-[10px] text-emerald-300 block font-bold">
                {t("Repair Cost (ETB)", "የጥገና ወጪ (ብር)")}
              </label>
              <input
                type="number"
                min={0}
                value={repairCostEtb}
                onChange={(e) =>
                  setRepairCostEtb(Math.max(0, Number(e.target.value) || 0))
                }
                className="w-full bg-slate-950 border border-emerald-800 rounded px-2.5 py-1.5 text-white font-mono"
              />
            </div>
          )}

          {action === "DAMAGE_REPORT" && (
            <div className="bg-rose-950/20 border border-rose-900/60 p-3 rounded-xl space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-rose-300 block mb-1">
                    {t("Damage Classification", "የጉዳት ዓይነት")}
                  </label>
                  <select
                    value={damageType}
                    onChange={(e) => setDamageType(e.target.value)}
                    className="w-full bg-slate-950 border border-rose-800 rounded px-2.5 py-1.5 text-white"
                  >
                    <option value="Bent / Deformed">Bent / Deformed</option>
                    <option value="Cracked Weld">Cracked Weld</option>
                    <option value="Face Dent">Face Dent</option>
                    <option value="Corner Damaged">Corner Damaged</option>
                    <option value="Pin Hole Enlarged">Pin Hole Enlarged</option>
                    <option value="Coating Stripped">Coating Stripped</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] text-rose-300 block mb-1">
                    {t("Severity", "የጉዳት መጠን")}
                  </label>
                  <select
                    value={damageSeverity}
                    onChange={(e) => setDamageSeverity(e.target.value as any)}
                    className="w-full bg-slate-950 border border-rose-800 rounded px-2.5 py-1.5 text-white"
                  >
                    <option value="MINOR">MINOR (ቀላል)</option>
                    <option value="MODERATE">MODERATE (መካከለኛ)</option>
                    <option value="CRITICAL">CRITICAL (ከባድ)</option>
                    <option value="SCRAP">SCRAP (ከጥቅም ውጪ)</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* Movement Reason */}
          <div>
            <label className="text-[10px] text-slate-400 block mb-1 font-bold">
              {t(
                "Movement Reason / Official Directive *",
                "የእንቅስቃሴ ምክንያት (Movement Reason) *"
              )}
            </label>
            <input
              type="text"
              required
              placeholder={t(
                "e.g. Formwork erection for 12th floor core shear wall",
                "ምክንያቱን በግልጽ ያስገቡ..."
              )}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded px-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-red-500"
            />
          </div>

          <div>
            <label className="text-[10px] text-slate-400 block mb-1">
              {t("Additional Notes", "ተጨማሪ ማስታወሻ (Notes)")}
            </label>
            <input
              type="text"
              placeholder={t(
                "e.g. Verified with optical plumb line",
                "ተጨማሪ ማስታወሻ..."
              )}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded px-3 py-1.5 text-white placeholder-slate-500"
            />
          </div>

          {/* Action buttons */}
          <div className="pt-3 border-t border-slate-800 flex justify-end space-x-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-semibold cursor-pointer"
            >
              {t("Cancel", "ሰርዝ")}
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white rounded-lg text-xs font-bold transition-all shadow-md shadow-red-950/40 cursor-pointer flex items-center space-x-1.5"
            >
              <CheckCircle size={14} />
              <span>{t("Commit Movement", "እንቅስቃሴውን መዝግብ")}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

import React, { useMemo, useState } from "react";
import { Building2, CheckCircle2, FileText, LogOut, Network, Plus } from "lucide-react";
import type {
  HrmClearanceItem,
  HrmComplianceRuleRecord,
  HrmExitCaseRecord,
  HrmExitType,
  HrmJobPositionRecord,
  HrmOrgUnitRecord,
  HrmOrgUnitType,
  HrmRoleAssignmentRecord,
  SalaryAdvanceLoanRecord,
  UserRole,
  Worker,
} from "../../types";
import {
  HRM_COLLECTIONS,
  computeYearsOfService,
  sanitizeDocId,
  saveHrmRecord,
} from "../../services/hrm/hrmEnterpriseService";
import { calculateExitFinalSettlement } from "../../services/hrm/ethiopianCompliance";
import { canPerformHrmAction } from "../../services/hrm/hrmPermissions";
import { exportExperienceLetterPdf } from "../../services/hrm/hrmExportUtils";

interface Props {
  isAmharic?: boolean;
  currentUserRole: UserRole;
  hrAssignment?: HrmRoleAssignmentRecord | null;
  actorUid: string;
  actorName: string;
  workers: Worker[];
  loans: SalaryAdvanceLoanRecord[];
  orgUnits: HrmOrgUnitRecord[];
  jobPositions: HrmJobPositionRecord[];
  exitCases: HrmExitCaseRecord[];
  activeComplianceRule: HrmComplianceRuleRecord;
  onNotify: (type: "success" | "error" | "info", text: string) => void;
}

const DEFAULT_CLEARANCE: HrmClearanceItem[] = [
  { id: "c-it", department: "IT", item: "Laptop, Email & ERP Access Revocation", cleared: false },
  { id: "c-fin", department: "Finance", item: "Loans, Advances & Petty Cash Settlement", cleared: false },
  { id: "c-asset", department: "Warehouse / Assets", item: "Tools, PPE, Formwork & Company Assets Return", cleared: false },
  { id: "c-dept", department: "Department Head", item: "Work Handover & Project Documents", cleared: false },
  { id: "c-hr", department: "HR", item: "ID Badge, Medical Card & Exit Interview", cleared: false },
  { id: "c-sec", department: "Security", item: "Site Gate Pass & Keys Return", cleared: false },
];

export const HrmOrgExitPanel: React.FC<Props> = ({
  isAmharic,
  currentUserRole,
  hrAssignment,
  actorUid,
  actorName,
  workers,
  loans,
  orgUnits,
  jobPositions,
  exitCases,
  activeComplianceRule,
  onNotify,
}) => {
  const t = (en: string, am: string) => (isAmharic ? am : en);
  const [section, setSection] = useState<"org" | "positions" | "exit">("org");
  const canEditOrg = canPerformHrmAction({ baseRole: currentUserRole, hrAssignment, domain: "organization", action: "create" });
  const canCreateExit = canPerformHrmAction({ baseRole: currentUserRole, hrAssignment, domain: "exit", action: "create" });
  const canApproveExit = canPerformHrmAction({ baseRole: currentUserRole, hrAssignment, domain: "exit", action: "approve" });

  // Org unit form
  const [ouName, setOuName] = useState("");
  const [ouType, setOuType] = useState<HrmOrgUnitType>("Department");
  const [ouParentId, setOuParentId] = useState("");
  const [ouLocation, setOuLocation] = useState("Addis Ababa");

  // Position form
  const [posTitle, setPosTitle] = useState("");
  const [posDept, setPosDept] = useState("Engineering");
  const [posGrade, setPosGrade] = useState("G-5");
  const [posEst, setPosEst] = useState("5");
  const [posDesc, setPosDesc] = useState("");

  // Exit form
  const [exWorkerId, setExWorkerId] = useState(workers[0]?.id || "");
  const [exType, setExType] = useState<HrmExitType>("Resignation");
  const [exLastDate, setExLastDate] = useState(new Date().toISOString().slice(0, 10));
  const [exPendingSalary, setExPendingSalary] = useState("0");
  const [exAssetDeduction, setExAssetDeduction] = useState("0");
  const [exReason, setExReason] = useState("");
  const [exInterview, setExInterview] = useState("");

  const totalApprovedEst = useMemo(() => jobPositions.reduce((s, p) => s + Number(p.approvedEstablishment || 0), 0), [jobPositions]);
  const totalVacant = useMemo(() => jobPositions.reduce((s, p) => s + Math.max(0, Number(p.vacantCount || 0)), 0), [jobPositions]);

  const handleSaveOrgUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    const now = new Date().toISOString();
    const parent = orgUnits.find((o) => o.id === ouParentId);
    await saveHrmRecord(HRM_COLLECTIONS.orgUnits, {
      id: sanitizeDocId("HROU"),
      code: `${ouType.slice(0, 3).toUpperCase()}-${String(orgUnits.length + 1).padStart(3, "0")}`,
      name: ouName.trim(),
      type: ouType,
      parentId: parent?.id,
      parentName: parent?.name,
      location: ouLocation.trim(),
      active: true,
      createdBy: actorName,
      createdByUid: actorUid,
      createdAt: now,
      updatedAt: now,
    });
    setOuName("");
    onNotify("success", t("Organization unit saved.", "የድርጅት መዋቅር ክፍል ተቀምጧል።"));
  };

  const handleSavePosition = async (e: React.FormEvent) => {
    e.preventDefault();
    const now = new Date().toISOString();
    const est = Math.max(1, Number(posEst || 1));
    const matchedFilled = workers.filter(
      (w) => w.status === "Active" && (w.position || w.trade || "").toLowerCase() === posTitle.trim().toLowerCase()
    ).length;
    await saveHrmRecord(HRM_COLLECTIONS.jobPositions, {
      id: sanitizeDocId("HRPOS"),
      code: `POS-${String(jobPositions.length + 1).padStart(3, "0")}`,
      title: posTitle.trim(),
      department: posDept.trim(),
      jobGrade: posGrade.trim(),
      approvedEstablishment: est,
      filledCount: matchedFilled,
      vacantCount: Math.max(0, est - matchedFilled),
      description: posDesc.trim() || posTitle.trim(),
      active: true,
      createdBy: actorName,
      createdByUid: actorUid,
      createdAt: now,
      updatedAt: now,
    });
    setPosTitle("");
    setPosDesc("");
    onNotify("success", t("Job position & establishment saved.", "የሥራ መደብ ተቀምጧል።"));
  };

  const handleCreateExit = async (e: React.FormEvent) => {
    e.preventDefault();
    const w = workers.find((x) => x.id === exWorkerId);
    if (!w) return onNotify("error", t("Select an employee.", "ሠራተኛ ይምረጡ።"));
    const years = computeYearsOfService(w.joinedDate, exLastDate);
    const outstandingLoanBalance = loans
      .filter((l) => l.workerId === w.id && Number(l.remainingBalance || 0) > 0)
      .reduce((s, l) => s + Number(l.remainingBalance || 0), 0);
    const unusedAnnualLeaveDays = Number(w.leaveBalances?.annual || 0);
    const basicSalary = Number(w.basicMonthlySalary || 0);
    const settlement = calculateExitFinalSettlement({
      basicMonthlySalary: basicSalary,
      yearsOfService: years,
      unusedAnnualLeaveDays,
      pendingSalaryAmount: Number(exPendingSalary || 0),
      outstandingLoanBalance,
      assetDeductionAmount: Number(exAssetDeduction || 0),
      exitType: exType,
      rule: activeComplianceRule,
    });
    const now = new Date().toISOString();
    const exitNo = `EXIT-${new Date().getFullYear()}-${String(exitCases.length + 1).padStart(4, "0")}`;
    await saveHrmRecord(
      HRM_COLLECTIONS.exitCases,
      {
        id: sanitizeDocId("HREX"),
        exitNo,
        workerId: w.id,
        employeeId: w.employeeId || w.id,
        employeeName: w.name,
        workerUserId: w.userId,
        department: w.department,
        branch: w.assignedProject,
        position: w.position || w.trade,
        exitType: exType,
        requestDate: now.slice(0, 10),
        lastWorkingDate: exLastDate,
        reason: exReason.trim(),
        yearsOfService: years,
        basicSalaryAtExit: basicSalary,
        unusedAnnualLeaveDays,
        leaveEncashmentAmount: settlement.leaveEncashmentAmount,
        outstandingLoanBalance: settlement.outstandingLoanBalance,
        assetDeductionAmount: settlement.assetDeductionAmount,
        severanceAmount: settlement.severanceAmount,
        pendingSalaryAmount: settlement.pendingSalaryAmount,
        finalNetSettlement: settlement.finalNetSettlement,
        exitInterviewNotes: exInterview.trim() || undefined,
        clearanceItems: DEFAULT_CLEARANCE.map((c) => ({ ...c })),
        assetsReturned: false,
        loansSettled: outstandingLoanBalance === 0,
        financeSettled: false,
        experienceLetterIssued: false,
        workflowStage: "Pending Clearance",
        createdBy: actorName,
        createdByUid: actorUid,
        createdAt: now,
        updatedAt: now,
      },
      {
        actorUid,
        actorName,
        actorRole: currentUserRole,
        action: `CREATE_EXIT_${exType.toUpperCase().replace(/\s+/g, "_")}`,
        module: "Exit",
        entityType: "hrmExitCases",
        entityId: exitNo,
        summary: `${exType} initiated for ${w.name}. Est. Final Settlement: ${settlement.finalNetSettlement} ETB`,
        severity: "WARNING",
      }
    );
    setExReason("");
    setExInterview("");
    onNotify("success", t(`Exit case ${exitNo} created.`, `የስንብት መዝገብ ${exitNo} ተፈጥሯል።`));
  };

  const handleToggleClearance = async (exit: HrmExitCaseRecord, itemId: string) => {
    const nextItems = exit.clearanceItems.map((ci) =>
      ci.id === itemId ? { ...ci, cleared: !ci.cleared, clearedBy: actorName, clearedAt: new Date().toISOString() } : ci
    );
    const allCleared = nextItems.every((ci) => ci.cleared);
    const assetsReturned = nextItems.find((ci) => ci.department === "Warehouse / Assets")?.cleared ?? false;
    await saveHrmRecord(HRM_COLLECTIONS.exitCases, {
      ...exit,
      clearanceItems: nextItems,
      assetsReturned,
      workflowStage: allCleared ? "Pending Approval" : "Pending Clearance",
      updatedAt: new Date().toISOString(),
    });
  };

  const handleIssueExperienceLetter = async (exit: HrmExitCaseRecord) => {
    const w = workers.find((x) => x.id === exit.workerId);
    const letterNo = exit.experienceLetterNo || `EXP-${exit.exitNo}`;
    await exportExperienceLetterPdf({
      letterNo,
      employeeId: exit.employeeId,
      employeeName: exit.employeeName,
      position: exit.position || "Staff",
      department: exit.department,
      joinedDate: w?.joinedDate || "N/A",
      lastWorkingDate: exit.lastWorkingDate,
      exitType: exit.exitType,
      issuedBy: actorName,
    });
    await saveHrmRecord(HRM_COLLECTIONS.exitCases, {
      ...exit,
      experienceLetterIssued: true,
      experienceLetterNo: letterNo,
      updatedAt: new Date().toISOString(),
    });
    onNotify("success", t("Experience letter PDF generated.", "የሥራ ልምድ ደብዳቤ PDF ተዘጋጅቷል።"));
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-950 border border-slate-800 rounded-2xl p-3">
        <div className="flex flex-wrap gap-2">
          <button onClick={() => setSection("org")} className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${section === "org" ? "bg-red-600 text-white" : "bg-slate-900 text-slate-300"}`}>
            <Network size={14} /> {t("Organization Structure & Chart", "የድርጅት መዋቅር")} ({orgUnits.length})
          </button>
          <button onClick={() => setSection("positions")} className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${section === "positions" ? "bg-red-600 text-white" : "bg-slate-900 text-slate-300"}`}>
            <Building2 size={14} /> {t("Positions & Vacancies", "የሥራ መደቦች እና ክፍት ቦታ")} ({totalVacant})
          </button>
          <button onClick={() => setSection("exit")} className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${section === "exit" ? "bg-red-600 text-white" : "bg-slate-900 text-slate-300"}`}>
            <LogOut size={14} /> {t("Exit & Retirement", "ስንብት እና ጡረታ")} ({exitCases.length})
          </button>
        </div>
        <div className="text-xs text-slate-400">
          {t("Approved Establishment", "የጸደቀ መዋቅር")}: <strong className="text-white font-mono">{totalApprovedEst}</strong>
        </div>
      </div>

      {section === "org" && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
          {canEditOrg && (
            <form onSubmit={handleSaveOrgUnit} className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-2.5 h-fit">
              <h3 className="text-sm font-extrabold text-white flex items-center gap-1.5"><Plus size={14} className="text-red-400" /> {t("Add Org Unit", "የመዋቅር ክፍል ጨምር")}</h3>
              <input value={ouName} onChange={(e) => setOuName(e.target.value)} placeholder={t("Unit Name (Branch/Dept/Division/Section)", "የክፍል ስም")} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white" required />
              <select value={ouType} onChange={(e) => setOuType(e.target.value as HrmOrgUnitType)} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white">
                <option value="Branch">Branch</option><option value="Department">Department</option><option value="Division">Division</option><option value="Section">Section</option>
              </select>
              <select value={ouParentId} onChange={(e) => setOuParentId(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white">
                <option value="">{t("Top-level (no parent)", "ዋና ክፍል")}</option>
                {orgUnits.map((o) => <option key={o.id} value={o.id}>{o.type}: {o.name}</option>)}
              </select>
              <input value={ouLocation} onChange={(e) => setOuLocation(e.target.value)} placeholder="Location" className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white" />
              <button type="submit" className="w-full py-2 rounded-xl bg-red-600 text-white text-xs font-bold cursor-pointer">{t("Save Unit", "አስቀምጥ")}</button>
            </form>
          )}
          <div className={`${canEditOrg ? "xl:col-span-2" : "xl:col-span-3"} bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-2`}>
            <h4 className="text-xs font-bold uppercase text-slate-400 mb-3">{t("Organizational Hierarchy", "የድርጅት መዋቅር ገበታ")}</h4>
            {orgUnits.length === 0 ? <div className="py-8 text-center text-xs text-slate-500">{t("No org units added yet.", "ምንም መዋቅር ገና አልተጨመረም።")}</div> : orgUnits.map((u) => (
              <div key={u.id} className={`p-3 rounded-xl bg-slate-900 border border-slate-800 flex justify-between items-center ${u.parentId ? "ml-6 border-l-2 border-l-red-500/60" : ""}`}>
                <div>
                  <span className="text-[10px] uppercase font-bold text-red-400 mr-2">{u.type}</span>
                  <span className="text-xs font-bold text-white">{u.name}</span>
                  {u.parentName && <span className="text-[10px] text-slate-500 ml-2">↳ {u.parentName}</span>}
                </div>
                <span className="text-[10px] text-slate-400 font-mono">{u.code} · {u.location}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {section === "positions" && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
          {canEditOrg && (
            <form onSubmit={handleSavePosition} className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-2.5 h-fit">
              <h3 className="text-sm font-extrabold text-white">{t("Add Job Position & Establishment", "የሥራ መደብ ጨምር")}</h3>
              <input value={posTitle} onChange={(e) => setPosTitle(e.target.value)} placeholder={t("Position Title", "የሥራ መደብ ስም")} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white" required />
              <div className="grid grid-cols-3 gap-2">
                <input value={posDept} onChange={(e) => setPosDept(e.target.value)} placeholder="Dept" className="px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white" />
                <input value={posGrade} onChange={(e) => setPosGrade(e.target.value)} placeholder="Grade" className="px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white" />
                <input type="number" min="1" value={posEst} onChange={(e) => setPosEst(e.target.value)} placeholder="Quota" className="px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white" />
              </div>
              <textarea rows={2} value={posDesc} onChange={(e) => setPosDesc(e.target.value)} placeholder={t("Job description...", "የሥራ መግለጫ...")} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white" />
              <button type="submit" className="w-full py-2 rounded-xl bg-red-600 text-white text-xs font-bold cursor-pointer">{t("Save Position", "መደብ አስቀምጥ")}</button>
            </form>
          )}
          <div className={`${canEditOrg ? "xl:col-span-2" : "xl:col-span-3"} bg-slate-950 border border-slate-800 rounded-2xl p-4 overflow-x-auto`}>
            <table className="w-full text-xs text-left">
              <thead className="text-[11px] uppercase text-slate-400 border-b border-slate-800">
                <tr><th className="py-2 pr-3">Position</th><th className="py-2 pr-3">Dept / Grade</th><th className="py-2 pr-3">Approved</th><th className="py-2 pr-3">Filled</th><th className="py-2">Vacant</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {jobPositions.length === 0 ? <tr><td colSpan={5} className="py-8 text-center text-slate-500">{t("No positions configured yet.", "ምንም የሥራ መደብ አልተጨመረም።")}</td></tr> : jobPositions.map((p) => (
                  <tr key={p.id} className="text-slate-200"><td className="py-2 pr-3 font-bold">{p.title}<div className="text-[10px] text-slate-500">{p.description}</div></td><td className="py-2 pr-3">{p.department} · {p.jobGrade}</td><td className="py-2 pr-3 font-mono">{p.approvedEstablishment}</td><td className="py-2 pr-3 font-mono text-emerald-400">{p.filledCount}</td><td className="py-2 font-mono text-amber-400">{p.vacantCount}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {section === "exit" && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
          {canCreateExit && (
            <form onSubmit={handleCreateExit} className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-2.5 h-fit">
              <h3 className="text-sm font-extrabold text-white">{t("Initiate Exit / Retirement", "ስንብት / ጡረታ ጀምር")}</h3>
              <select value={exWorkerId} onChange={(e) => setExWorkerId(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white" required>
                <option value="">Select Employee...</option>
                {workers.map((w) => <option key={w.id} value={w.id}>{w.employeeId || w.id} — {w.name}</option>)}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <select value={exType} onChange={(e) => setExType(e.target.value as HrmExitType)} className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white">
                  <option value="Resignation">Resignation</option><option value="Retirement">Retirement</option><option value="Contract Expiration">Contract Expiration</option><option value="Termination">Termination</option>
                </select>
                <input type="date" value={exLastDate} onChange={(e) => setExLastDate(e.target.value)} className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white" required />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input type="number" min="0" value={exPendingSalary} onChange={(e) => setExPendingSalary(e.target.value)} placeholder="Pending Salary" className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white" />
                <input type="number" min="0" value={exAssetDeduction} onChange={(e) => setExAssetDeduction(e.target.value)} placeholder="Asset Deduction" className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white" />
              </div>
              <textarea rows={2} value={exReason} onChange={(e) => setExReason(e.target.value)} placeholder={t("Reason...", "ምክንያት...")} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white" required />
              <textarea rows={2} value={exInterview} onChange={(e) => setExInterview(e.target.value)} placeholder={t("Exit interview notes (optional)", "የስንብት ቃለመጠይቅ")} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white" />
              <p className="text-[10px] text-amber-300/90">
                {t("Severance & leave encashment use active Compliance Rules. Verify formulas before final payout.", "የስንብት ክፍያ ከCompliance ደንቦች ይሰላል። ከመክፈልዎ በፊት ህጋዊነቱን ያረጋግጡ።")}
              </p>
              <button type="submit" className="w-full py-2 rounded-xl bg-red-600 text-white text-xs font-bold cursor-pointer">{t("Create Exit & Calculate Settlement", "መዝገብ ፍጠር እና ሂሳብ አስላ")}</button>
            </form>
          )}
          <div className={`${canCreateExit ? "xl:col-span-2" : "xl:col-span-3"} space-y-3`}>
            {exitCases.length === 0 ? <div className="bg-slate-950 border border-slate-800 rounded-2xl p-8 text-center text-xs text-slate-500">{t("No exit or retirement cases.", "ምንም የስንብት ወይም የጡረታ ጉዳይ የለም።")}</div> : exitCases.map((ex) => (
              <div key={ex.id} className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap justify-between gap-2">
                  <div>
                    <div className="font-extrabold text-sm text-white">{ex.employeeName} <span className="text-xs font-mono text-red-400">({ex.exitNo})</span></div>
                    <div className="text-[11px] text-slate-400">{ex.exitType} · Last Day: {ex.lastWorkingDate} · Service: {ex.yearsOfService} yrs · Stage: <strong className="text-amber-300">{ex.workflowStage}</strong></div>
                  </div>
                  <div className="text-right text-[11px] font-mono">
                    <div className="text-emerald-400 font-bold text-sm">Net Settlement: {ex.finalNetSettlement.toLocaleString()} ETB</div>
                    <div className="text-slate-400">Severance: {ex.severanceAmount.toLocaleString()} | Leave: {ex.leaveEncashmentAmount.toLocaleString()} | Loans: -{ex.outstandingLoanBalance.toLocaleString()}</div>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {ex.clearanceItems.map((ci) => (
                    <button key={ci.id} onClick={() => handleToggleClearance(ex, ci.id)} className={`p-2 rounded-lg border text-left text-[10px] cursor-pointer ${ci.cleared ? "bg-emerald-950/60 border-emerald-600/40 text-emerald-200" : "bg-slate-900 border-slate-800 text-slate-300"}`}>
                      <div className="font-bold">{ci.cleared ? "✓ " : "○ "}{ci.department}</div>
                      <div className="opacity-75 truncate">{ci.item}</div>
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-800">
                  <button onClick={() => handleIssueExperienceLetter(ex)} className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-cyan-300 flex items-center gap-1 cursor-pointer">
                    <FileText size={13} /> {t("Experience Letter PDF", "የሥራ ልምድ ደብዳቤ PDF")}
                  </button>
                  {canApproveExit && ex.workflowStage !== "Completed" && (
                    <button onClick={() => saveHrmRecord(HRM_COLLECTIONS.exitCases, { ...ex, workflowStage: "Completed", financeSettled: true, approvedBy: actorName, approvedByUid: actorUid, approvedAt: new Date().toISOString(), updatedAt: new Date().toISOString() }).then(() => onNotify("success", t("Exit completed.", "ስንብቱ ተጠናቋል።")))} className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-xs font-bold text-white flex items-center gap-1 cursor-pointer">
                      <CheckCircle2 size={13} /> {t("Approve & Complete Exit", "አጽድቅ እና አጠናቅ")}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

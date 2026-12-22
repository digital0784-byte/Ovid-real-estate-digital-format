import React, { useMemo, useState } from "react";
import { CheckCircle2, HeartHandshake, Lock, ShieldAlert, XCircle } from "lucide-react";
import type {
  HrmBenefitClaimRecord,
  HrmBenefitEnrollmentRecord,
  HrmBenefitPlanRecord,
  HrmBenefitType,
  HrmDisciplinaryCaseRecord,
  HrmRoleAssignmentRecord,
  UserRole,
  Worker,
} from "../../types";
import {
  HRM_COLLECTIONS,
  checkBenefitEligibility,
  sanitizeDocId,
  saveHrmRecord,
} from "../../services/hrm/hrmEnterpriseService";
import { canPerformHrmAction } from "../../services/hrm/hrmPermissions";

interface Props {
  isAmharic?: boolean;
  currentUserRole: UserRole;
  hrAssignment?: HrmRoleAssignmentRecord | null;
  actorUid: string;
  actorName: string;
  workers: Worker[];
  benefitPlans: HrmBenefitPlanRecord[];
  benefitEnrollments: HrmBenefitEnrollmentRecord[];
  benefitClaims: HrmBenefitClaimRecord[];
  disciplinaryCases: HrmDisciplinaryCaseRecord[];
  onNotify: (type: "success" | "error" | "info", text: string) => void;
}

const BENEFIT_TYPES: HrmBenefitType[] = [
  "Medical",
  "Insurance",
  "Transportation Allowance",
  "Housing Allowance",
  "Meal Allowance",
  "Welfare Program",
  "Other Allowance",
];

export const HrmBenefitsDisciplinePanel: React.FC<Props> = ({
  isAmharic,
  currentUserRole,
  hrAssignment,
  actorUid,
  actorName,
  workers,
  benefitPlans,
  benefitEnrollments,
  benefitClaims,
  disciplinaryCases,
  onNotify,
}) => {
  const t = (en: string, am: string) => (isAmharic ? am : en);
  const canViewDiscipline = canPerformHrmAction({ baseRole: currentUserRole, hrAssignment, domain: "disciplinary", action: "view" });
  const canCreateDiscipline = canPerformHrmAction({ baseRole: currentUserRole, hrAssignment, domain: "disciplinary", action: "create" });
  const canApproveDiscipline = canPerformHrmAction({ baseRole: currentUserRole, hrAssignment, domain: "disciplinary", action: "approve" });
  const canCreateBenefits = canPerformHrmAction({ baseRole: currentUserRole, hrAssignment, domain: "benefits", action: "create" });
  const canApproveBenefits = canPerformHrmAction({ baseRole: currentUserRole, hrAssignment, domain: "benefits", action: "approve" });

  const [section, setSection] = useState<"benefits" | "claims" | "discipline">("benefits");

  // Plan form
  const [plName, setPlName] = useState("");
  const [plType, setPlType] = useState<HrmBenefitType>("Transportation Allowance");
  const [plAmount, setPlAmount] = useState("2000");
  const [plPayroll, setPlPayroll] = useState(true);
  const [plMinMonths, setPlMinMonths] = useState("0");

  // Enrollment form
  const [enPlanId, setEnPlanId] = useState(benefitPlans[0]?.id || "");
  const [enWorkerId, setEnWorkerId] = useState(workers[0]?.id || "");

  // Claim form
  const [clPlanId, setClPlanId] = useState(benefitPlans[0]?.id || "");
  const [clWorkerId, setClWorkerId] = useState(workers[0]?.id || "");
  const [clAmount, setClAmount] = useState("");
  const [clReason, setClReason] = useState("");

  // Disciplinary case form
  const [dcKind, setDcKind] = useState<HrmDisciplinaryCaseRecord["kind"]>("Disciplinary");
  const [dcWorkerId, setDcWorkerId] = useState(workers[0]?.id || "");
  const [dcCategory, setDcCategory] = useState("Policy Violation");
  const [dcSeverity, setDcSeverity] = useState<HrmDisciplinaryCaseRecord["severity"]>("Medium");
  const [dcDate, setDcDate] = useState(new Date().toISOString().slice(0, 10));
  const [dcDesc, setDcDesc] = useState("");
  const [dcWarning, setDcWarning] = useState<NonNullable<HrmDisciplinaryCaseRecord["warningLevel"]>>("Verbal Warning");

  const monthlyCost = useMemo(
    () => benefitEnrollments.filter((e) => e.status === "Active").reduce((s, e) => s + Number(e.monthlyAmount || 0), 0),
    [benefitEnrollments]
  );

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    const now = new Date().toISOString();
    await saveHrmRecord(HRM_COLLECTIONS.benefitPlans, {
      id: sanitizeDocId("HRBPL"),
      code: `BEN-${String(benefitPlans.length + 1).padStart(3, "0")}`,
      name: plName.trim(),
      type: plType,
      monthlyAmount: Number(plAmount || 0),
      employerSharePercent: 100,
      employeeSharePercent: 0,
      taxable: plType === "Housing Allowance" || plType === "Meal Allowance",
      payrollIntegrated: plPayroll,
      eligibilityEmploymentTypes: [],
      eligibilityMinTenureMonths: Number(plMinMonths || 0),
      active: true,
      createdBy: actorName,
      createdByUid: actorUid,
      createdAt: now,
      updatedAt: now,
    });
    setPlName("");
    onNotify("success", t("Benefit plan created.", "የጥቅማጥቅም ዕቅድ ተፈጥሯል።"));
  };

  const handleEnrollBenefit = async (e: React.FormEvent) => {
    e.preventDefault();
    const plan = benefitPlans.find((p) => p.id === enPlanId);
    const worker = workers.find((w) => w.id === enWorkerId);
    if (!plan || !worker) return onNotify("error", t("Select plan and employee.", "ዕቅድ እና ሠራተኛ ይምረጡ።"));
    const check = checkBenefitEligibility({ worker, plan });
    if (!check.eligible) {
      return onNotify("error", `Not eligible: ${check.reasons.join(" ")}`);
    }
    const now = new Date().toISOString();
    await saveHrmRecord(HRM_COLLECTIONS.benefitEnrollments, {
      id: sanitizeDocId("HRBEN"),
      planId: plan.id,
      planName: plan.name,
      benefitType: plan.type,
      workerId: worker.id,
      employeeId: worker.employeeId || worker.id,
      employeeName: worker.name,
      workerUserId: worker.userId,
      department: worker.department,
      effectiveDate: now.slice(0, 10),
      monthlyAmount: plan.monthlyAmount,
      payrollIntegrated: plan.payrollIntegrated,
      status: canApproveBenefits ? "Active" : "Pending",
      createdBy: actorName,
      createdByUid: actorUid,
      createdAt: now,
      updatedAt: now,
    });
    onNotify("success", t("Employee enrolled in benefit plan.", "ሠራተኛው በጥቅማጥቅም ዕቅድ ተመዝግቧል።"));
  };

  const handleSaveClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    const plan = benefitPlans.find((p) => p.id === clPlanId);
    const worker = workers.find((w) => w.id === clWorkerId);
    if (!plan || !worker) return onNotify("error", t("Select plan and employee.", "ዕቅድ እና ሠራተኛ ይምረጡ።"));
    const now = new Date().toISOString();
    await saveHrmRecord(HRM_COLLECTIONS.benefitClaims, {
      id: sanitizeDocId("HRBCL"),
      planId: plan.id,
      planName: plan.name,
      benefitType: plan.type,
      workerId: worker.id,
      employeeId: worker.employeeId || worker.id,
      employeeName: worker.name,
      workerUserId: worker.userId,
      department: worker.department,
      claimDate: now.slice(0, 10),
      amount: Number(clAmount || 0),
      reason: clReason.trim(),
      status: "Pending",
      createdBy: actorName,
      createdByUid: actorUid,
      createdAt: now,
      updatedAt: now,
    });
    setClAmount("");
    setClReason("");
    onNotify("success", t("Benefit claim submitted.", "የጥቅማጥቅም ጥያቄ ቀርቧል።"));
  };

  const handleSaveCase = async (e: React.FormEvent) => {
    e.preventDefault();
    const worker = workers.find((w) => w.id === dcWorkerId);
    if (!worker) return onNotify("error", t("Select employee.", "ሠራተኛ ይምረጡ።"));
    const now = new Date().toISOString();
    const caseNo = `CASE-${new Date().getFullYear()}-${String(disciplinaryCases.length + 1).padStart(4, "0")}`;
    await saveHrmRecord(
      HRM_COLLECTIONS.disciplinaryCases,
      {
        id: sanitizeDocId("HRDISC"),
        caseNumber: caseNo,
        kind: dcKind,
        subjectWorkerId: worker.id,
        subjectEmployeeId: worker.employeeId || worker.id,
        subjectEmployeeName: worker.name,
        subjectDepartment: worker.department,
        reporterUid: actorUid,
        reporterName: actorName,
        category: dcCategory,
        incidentDate: dcDate,
        description: dcDesc.trim(),
        severity: dcSeverity,
        warningLevel: dcWarning,
        confidential: true,
        workflowStage: "Registered",
        approvalHistory: [{ actorUid, actorName, action: "Registered", timestamp: now }],
        createdAt: now,
        updatedAt: now,
      },
      {
        actorUid,
        actorName,
        actorRole: currentUserRole,
        action: "REGISTER_CONFIDENTIAL_CASE",
        module: "Disciplinary",
        entityType: "hrmDisciplinaryCases",
        entityId: caseNo,
        summary: `Confidential ${dcKind} case ${caseNo} registered`,
        severity: "SENSITIVE",
      }
    );
    setDcDesc("");
    onNotify("success", t(`Confidential case ${caseNo} registered.`, `ሚስጥራዊ ጉዳይ ${caseNo} ተመዝግቧል።`));
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-950 border border-slate-800 rounded-2xl p-3">
        <div className="flex flex-wrap gap-2">
          <button onClick={() => setSection("benefits")} className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${section === "benefits" ? "bg-red-600 text-white" : "bg-slate-900 text-slate-300"}`}>
            <HeartHandshake size={14} /> {t("Benefits & Allowances", "ጥቅማጥቅም እና አበል")} ({benefitPlans.length})
          </button>
          <button onClick={() => setSection("claims")} className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${section === "claims" ? "bg-red-600 text-white" : "bg-slate-900 text-slate-300"}`}>
            {t("Benefit Claims", "የጥቅማጥቅም ጥያቄዎች")} ({benefitClaims.length})
          </button>
          {canViewDiscipline && (
            <button onClick={() => setSection("discipline")} className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${section === "discipline" ? "bg-red-600 text-white" : "bg-slate-900 text-slate-300"}`}>
              <ShieldAlert size={14} /> {t("Disciplinary & Grievance (Confidential)", "ዲሲፕሊን እና ቅሬታ (ሚስጥራዊ)")} ({disciplinaryCases.length})
            </button>
          )}
        </div>
        <div className="text-xs font-mono text-emerald-400 font-bold">
          {t("Active Monthly Benefits", "ወርሃዊ ጥቅማጥቅም")}: {monthlyCost.toLocaleString()} ETB
        </div>
      </div>

      {section === "benefits" && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
          {canCreateBenefits && (
            <div className="space-y-4">
              <form onSubmit={handleSavePlan} className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-2.5">
                <h3 className="text-sm font-extrabold text-white">{t("New Benefit Plan", "አዲስ የጥቅማጥቅም ዕቅድ")}</h3>
                <input value={plName} onChange={(e) => setPlName(e.target.value)} placeholder={t("Plan Name", "የዕቅድ ስም")} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white" required />
                <select value={plType} onChange={(e) => setPlType(e.target.value as HrmBenefitType)} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white">
                  {BENEFIT_TYPES.map((bt) => <option key={bt} value={bt}>{bt}</option>)}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <input type="number" min="0" value={plAmount} onChange={(e) => setPlAmount(e.target.value)} placeholder="Monthly ETB" className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white" />
                  <input type="number" min="0" value={plMinMonths} onChange={(e) => setPlMinMonths(e.target.value)} placeholder="Min Months" className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white" />
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-300">
                  <input type="checkbox" checked={plPayroll} onChange={(e) => setPlPayroll(e.target.checked)} />
                  {t("Integrate with Payroll", "ከደመወዝ ጋር አዋህድ")}
                </label>
                <button type="submit" className="w-full py-2 rounded-xl bg-red-600 text-white text-xs font-bold cursor-pointer">{t("Save Plan", "ዕቅድ አስቀምጥ")}</button>
              </form>
              <form onSubmit={handleEnrollBenefit} className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-2.5">
                <h3 className="text-xs font-extrabold text-white">{t("Enroll Employee", "ሠራተኛ መዝግብ")}</h3>
                <select value={enPlanId} onChange={(e) => setEnPlanId(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white" required>
                  <option value="">Select Plan...</option>
                  {benefitPlans.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.monthlyAmount} ETB)</option>)}
                </select>
                <select value={enWorkerId} onChange={(e) => setEnWorkerId(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white" required>
                  <option value="">Select Employee...</option>
                  {workers.map((w) => <option key={w.id} value={w.id}>{w.employeeId || w.id} — {w.name}</option>)}
                </select>
                <button type="submit" className="w-full py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold cursor-pointer">{t("Check Eligibility & Enroll", "ብቁነት ፈትሽ እና መዝግብ")}</button>
              </form>
            </div>
          )}
          <div className={`${canCreateBenefits ? "xl:col-span-2" : "xl:col-span-3"} bg-slate-950 border border-slate-800 rounded-2xl p-4 overflow-x-auto`}>
            <table className="w-full text-xs text-left">
              <thead className="text-[11px] uppercase text-slate-400 border-b border-slate-800">
                <tr><th className="py-2 pr-3">Employee</th><th className="py-2 pr-3">Plan / Type</th><th className="py-2 pr-3">Monthly</th><th className="py-2 pr-3">Payroll</th><th className="py-2">Status</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {benefitEnrollments.length === 0 ? <tr><td colSpan={5} className="py-8 text-center text-slate-500">{t("No active enrollments.", "ምንም ምዝገባ የለም።")}</td></tr> : benefitEnrollments.map((en) => (
                  <tr key={en.id} className="text-slate-200">
                    <td className="py-2 pr-3 font-bold">{en.employeeName}</td>
                    <td className="py-2 pr-3">{en.planName}<div className="text-[10px] text-slate-500">{en.benefitType}</div></td>
                    <td className="py-2 pr-3 font-mono text-emerald-400">{en.monthlyAmount.toLocaleString()} ETB</td>
                    <td className="py-2 pr-3">{en.payrollIntegrated ? "Yes" : "No"}</td>
                    <td className="py-2">{en.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {section === "claims" && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
          <form onSubmit={handleSaveClaim} className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-2.5 h-fit">
            <h3 className="text-sm font-extrabold text-white">{t("Submit Benefit Claim", "የጥቅማጥቅም ጥያቄ አቅርብ")}</h3>
            <select value={clPlanId} onChange={(e) => setClPlanId(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white" required>
              <option value="">Select Plan...</option>
              {benefitPlans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <select value={clWorkerId} onChange={(e) => setClWorkerId(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white" required>
              <option value="">Select Employee...</option>
              {workers.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
            <input type="number" min="1" value={clAmount} onChange={(e) => setClAmount(e.target.value)} placeholder="Claim Amount (ETB)" className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white" required />
            <textarea rows={2} value={clReason} onChange={(e) => setClReason(e.target.value)} placeholder={t("Reason / receipt reference", "ምክንያት / ደረሰኝ")} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white" required />
            <button type="submit" className="w-full py-2 rounded-xl bg-red-600 text-white text-xs font-bold cursor-pointer">{t("Submit Claim", "ጥያቄ ላክ")}</button>
          </form>
          <div className="xl:col-span-2 bg-slate-950 border border-slate-800 rounded-2xl p-4 overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-[11px] uppercase text-slate-400 border-b border-slate-800">
                <tr><th className="py-2 pr-3">Employee</th><th className="py-2 pr-3">Benefit</th><th className="py-2 pr-3">Amount</th><th className="py-2 pr-3">Status</th><th className="py-2">Action</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {benefitClaims.length === 0 ? <tr><td colSpan={5} className="py-8 text-center text-slate-500">{t("No claims submitted.", "ምንም ጥያቄ የለም።")}</td></tr> : benefitClaims.map((c) => (
                  <tr key={c.id} className="text-slate-200">
                    <td className="py-2 pr-3 font-bold">{c.employeeName}</td>
                    <td className="py-2 pr-3">{c.planName}<div className="text-[10px] text-slate-500">{c.reason}</div></td>
                    <td className="py-2 pr-3 font-mono">{c.amount.toLocaleString()} ETB</td>
                    <td className="py-2 pr-3">{c.status}</td>
                    <td className="py-2 flex gap-1.5">
                      {canApproveBenefits && c.status === "Pending" && (
                        <>
                          <button onClick={() => saveHrmRecord(HRM_COLLECTIONS.benefitClaims, { ...c, status: "Approved", approvedAmount: c.amount, reviewedBy: actorName, reviewedAt: new Date().toISOString(), updatedAt: new Date().toISOString() })} className="p-1 rounded bg-emerald-700/30 text-emerald-300 cursor-pointer"><CheckCircle2 size={14} /></button>
                          <button onClick={() => saveHrmRecord(HRM_COLLECTIONS.benefitClaims, { ...c, status: "Rejected", reviewedBy: actorName, reviewedAt: new Date().toISOString(), updatedAt: new Date().toISOString() })} className="p-1 rounded bg-red-700/30 text-red-300 cursor-pointer"><XCircle size={14} /></button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {section === "discipline" && canViewDiscipline && (
        <div className="space-y-4">
          <div className="p-3 rounded-xl bg-amber-950/50 border border-amber-600/40 text-xs text-amber-200 flex items-center gap-2">
            <Lock size={14} />
            {t("Strict Confidentiality: Cases are restricted to authorized HR, Management, and Auditor roles. Every action is logged.", "ጥብቅ ሚስጥራዊነት: ጉዳዮች ለተፈቀደላቸው የHR እና አመራር አካላት ብቻ ይታያሉ።")}
          </div>
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
            {canCreateDiscipline && (
              <form onSubmit={handleSaveCase} className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-2.5 h-fit">
                <h3 className="text-sm font-extrabold text-white">{t("Register Confidential Case", "ሚስጥራዊ ጉዳይ መዝግብ")}</h3>
                <select value={dcKind} onChange={(e) => setDcKind(e.target.value as any)} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white">
                  <option value="Grievance">Grievance</option><option value="Complaint">Complaint</option><option value="Disciplinary">Disciplinary</option>
                </select>
                <select value={dcWorkerId} onChange={(e) => setDcWorkerId(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white" required>
                  <option value="">Select Employee...</option>
                  {workers.map((w) => <option key={w.id} value={w.id}>{w.employeeId || w.id} — {w.name}</option>)}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <input value={dcCategory} onChange={(e) => setDcCategory(e.target.value)} placeholder="Category" className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white" />
                  <select value={dcSeverity} onChange={(e) => setDcSeverity(e.target.value as any)} className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white">
                    <option value="Low">Low</option><option value="Medium">Medium</option><option value="High">High</option><option value="Critical">Critical</option>
                  </select>
                </div>
                <select value={dcWarning} onChange={(e) => setDcWarning(e.target.value as any)} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white">
                  <option value="None">None</option><option value="Verbal Warning">Verbal Warning</option><option value="First Written Warning">First Written Warning</option><option value="Final Written Warning">Final Written Warning</option><option value="Suspension">Suspension</option><option value="Dismissal Recommendation">Dismissal Recommendation</option>
                </select>
                <input type="date" value={dcDate} onChange={(e) => setDcDate(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white" />
                <textarea rows={3} value={dcDesc} onChange={(e) => setDcDesc(e.target.value)} placeholder={t("Incident / complaint details...", "የጉዳዩ ዝርዝር...")} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white" required />
                <button type="submit" className="w-full py-2 rounded-xl bg-red-600 text-white text-xs font-bold cursor-pointer">{t("Register Case", "ጉዳይ መዝግብ")}</button>
              </form>
            )}
            <div className={`${canCreateDiscipline ? "xl:col-span-2" : "xl:col-span-3"} bg-slate-950 border border-slate-800 rounded-2xl p-4 overflow-x-auto`}>
              <table className="w-full text-xs text-left">
                <thead className="text-[11px] uppercase text-slate-400 border-b border-slate-800">
                  <tr><th className="py-2 pr-3">Case #</th><th className="py-2 pr-3">Subject</th><th className="py-2 pr-3">Kind / Severity</th><th className="py-2 pr-3">Warning</th><th className="py-2">Stage</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {disciplinaryCases.length === 0 ? <tr><td colSpan={5} className="py-8 text-center text-slate-500">{t("No cases registered.", "ምንም ጉዳይ አልተመዘገበም።")}</td></tr> : disciplinaryCases.map((c) => (
                    <tr key={c.id} className="text-slate-200">
                      <td className="py-2 pr-3 font-mono text-amber-300">{c.caseNumber}</td>
                      <td className="py-2 pr-3"><div className="font-bold">{c.subjectEmployeeName}</div><div className="text-[10px] text-slate-500">{c.category}</div></td>
                      <td className="py-2 pr-3">{c.kind} · <span className="font-bold text-red-400">{c.severity}</span></td>
                      <td className="py-2 pr-3">{c.warningLevel || "—"}</td>
                      <td className="py-2">
                        <div className="flex items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded bg-slate-800 text-[10px]">{c.workflowStage}</span>
                          {canApproveDiscipline && c.workflowStage !== "Resolved" && c.workflowStage !== "Closed" && (
                            <button onClick={() => saveHrmRecord(HRM_COLLECTIONS.disciplinaryCases, { ...c, workflowStage: "Resolved", resolutionDate: new Date().toISOString().slice(0, 10), approvalHistory: [...c.approvalHistory, { actorUid, actorName, action: "Resolved", timestamp: new Date().toISOString() }], updatedAt: new Date().toISOString() }, { actorUid, actorName, actorRole: currentUserRole, action: "RESOLVE_CASE", module: "Disciplinary", entityType: "hrmDisciplinaryCases", entityId: c.id, summary: `Resolved ${c.caseNumber}`, severity: "SENSITIVE" })} className="px-2 py-0.5 rounded bg-emerald-700/40 text-emerald-300 text-[10px] font-bold cursor-pointer">Resolve</button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

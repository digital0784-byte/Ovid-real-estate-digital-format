import React, { useState } from "react";
import { AlertTriangle, CheckCircle2, GitPullRequest, Scale, ShieldCheck, History, XCircle } from "lucide-react";
import type {
  HrmApprovalRequestRecord,
  HrmAuditLogRecord,
  HrmComplianceRuleRecord,
  HrmEnterpriseRole,
  HrmRoleAssignmentRecord,
  HrmWorkflowConfigRecord,
  UserRole,
} from "../../types";
import {
  HRM_COLLECTIONS,
  buildDefaultWorkflowConfigs,
  sanitizeDocId,
  saveHrmRecord,
  transitionApprovalRequest,
} from "../../services/hrm/hrmEnterpriseService";
import { buildDefaultEthiopianComplianceTemplate } from "../../services/hrm/ethiopianCompliance";
import { ALL_HRM_ENTERPRISE_ROLES, canPerformHrmAction } from "../../services/hrm/hrmPermissions";

interface Props {
  isAmharic?: boolean;
  currentUserRole: UserRole;
  hrAssignment?: HrmRoleAssignmentRecord | null;
  actorUid: string;
  actorName: string;
  workflowConfigs: HrmWorkflowConfigRecord[];
  approvalRequests: HrmApprovalRequestRecord[];
  complianceRules: HrmComplianceRuleRecord[];
  roleAssignments: HrmRoleAssignmentRecord[];
  auditLogs: HrmAuditLogRecord[];
  systemUsers: { uid?: string; id?: string; email?: string; displayName?: string; name?: string; role?: string }[];
  onNotify: (type: "success" | "error" | "info", text: string) => void;
}

export const HrmWorkflowCompliancePanel: React.FC<Props> = ({
  isAmharic,
  currentUserRole,
  hrAssignment,
  actorUid,
  actorName,
  workflowConfigs,
  approvalRequests,
  complianceRules,
  roleAssignments,
  auditLogs,
  systemUsers,
  onNotify,
}) => {
  const t = (en: string, am: string) => (isAmharic ? am : en);
  const [section, setSection] = useState<"workflows" | "compliance" | "roles" | "audit">("workflows");
  const canManageCompliance = canPerformHrmAction({ baseRole: currentUserRole, hrAssignment, domain: "compliance", action: "manageSettings" });
  const canManageRoles = canPerformHrmAction({ baseRole: currentUserRole, hrAssignment, domain: "roles", action: "edit" });
  const canManageWf = canPerformHrmAction({ baseRole: currentUserRole, hrAssignment, domain: "workflows", action: "manageSettings" });
  const canViewAudit = canPerformHrmAction({ baseRole: currentUserRole, hrAssignment, domain: "audit", action: "view" });

  // Compliance editor state
  const activeRule = complianceRules[0] || buildDefaultEthiopianComplianceTemplate(actorName, actorUid);
  const [ruleName, setRuleName] = useState(activeRule.ruleName);
  const [effectiveFrom, setEffectiveFrom] = useState(activeRule.effectiveFrom);
  const [empPension, setEmpPension] = useState(String(activeRule.employeePensionPercent));
  const [erPension, setErPension] = useState(String(activeRule.employerPensionPercent));
  const [otWeekday, setOtWeekday] = useState(String(activeRule.otWeekdayMultiplier));
  const [otNight, setOtNight] = useState(String(activeRule.otNightMultiplier));
  const [otRest, setOtRest] = useState(String(activeRule.otRestDayMultiplier));
  const [otHoliday, setOtHoliday] = useState(String(activeRule.otPublicHolidayMultiplier));
  const [annualLeave, setAnnualLeave] = useState(String(activeRule.annualLeaveBaseDays));
  const [sickLeave, setSickLeave] = useState(String(activeRule.sickLeavePaidDays));
  const [maternityLeave, setMaternityLeave] = useState(String(activeRule.maternityLeaveDays));
  const [verifiedFlag, setVerifiedFlag] = useState(activeRule.verifiedForProduction);

  // Role assignment form
  const [selUserId, setSelUserId] = useState("");
  const [selHrRole, setSelHrRole] = useState<HrmEnterpriseRole>("HR Officer");

  const handleSeedWorkflows = async () => {
    const defaults = buildDefaultWorkflowConfigs(actorName, actorUid);
    for (const cfg of defaults) {
      await saveHrmRecord(HRM_COLLECTIONS.workflowConfigs, cfg);
    }
    onNotify("success", t("Default multi-level approval workflows saved.", "ነባሪ የፈቃድ ሂደቶች ተቀምጠዋል።"));
  };

  const handleDecision = async (req: HrmApprovalRequestRecord, decision: "Approved" | "Rejected") => {
    const comment = decision === "Rejected" ? window.prompt(t("Enter rejection reason (required):", "የውድቅ ምክንያት ያስገቡ:")) || "" : "Approved";
    if (decision === "Rejected" && !comment.trim()) return;
    try {
      const cfg = workflowConfigs.find((c) => c.module === req.module);
      const next = transitionApprovalRequest({
        request: req,
        config: cfg,
        decision,
        actorUid,
        actorName,
        actorRole: currentUserRole,
        comment,
      });
      await saveHrmRecord(HRM_COLLECTIONS.approvalRequests, next, {
        actorUid,
        actorName,
        actorRole: currentUserRole,
        action: `WF_${decision.toUpperCase()}`,
        module: "Workflow",
        entityType: "hrmApprovalRequests",
        entityId: req.id,
        summary: `${decision} ${req.module}: ${req.title}`,
        severity: "INFO",
      });
      onNotify("success", t(`Request ${next.status}.`, `ጥያቄው ${next.status} ሆኗል።`));
    } catch (err: any) {
      onNotify("error", err?.message || "Action failed.");
    }
  };

  const handleSaveCompliance = async (e: React.FormEvent) => {
    e.preventDefault();
    const now = new Date().toISOString();
    const record: HrmComplianceRuleRecord = {
      ...activeRule,
      id: sanitizeDocId("ETHCOMP"),
      ruleName: ruleName.trim(),
      effectiveFrom,
      employeePensionPercent: Number(empPension),
      employerPensionPercent: Number(erPension),
      otWeekdayMultiplier: Number(otWeekday),
      otNightMultiplier: Number(otNight),
      otRestDayMultiplier: Number(otRest),
      otPublicHolidayMultiplier: Number(otHoliday),
      annualLeaveBaseDays: Number(annualLeave),
      sickLeavePaidDays: Number(sickLeave),
      maternityLeaveDays: Number(maternityLeave),
      verifiedForProduction: verifiedFlag,
      active: true,
      updatedBy: actorName,
      updatedByUid: actorUid,
      createdAt: now,
      updatedAt: now,
    };
    await saveHrmRecord(HRM_COLLECTIONS.complianceRules, record, {
      actorUid,
      actorName,
      actorRole: currentUserRole,
      action: "UPDATE_COMPLIANCE_RULES",
      module: "Compliance",
      entityType: "hrmComplianceRules",
      entityId: record.id,
      summary: `Saved effective-dated Ethiopian compliance rule (${effectiveFrom})`,
      severity: "SENSITIVE",
    });
    onNotify("success", t("Compliance rule version saved.", "የኢትዮጵያ የHR ህግ ደንብ ተቀምጧል።"));
  };

  const handleAssignRole = async (e: React.FormEvent) => {
    e.preventDefault();
    const u = systemUsers.find((x) => (x.uid || x.id) === selUserId);
    if (!u) return onNotify("error", t("Select a user.", "ተጠቃሚ ይምረጡ።"));
    const uid = String(u.uid || u.id);
    const now = new Date().toISOString();
    await saveHrmRecord(
      HRM_COLLECTIONS.roleAssignments,
      {
        id: uid,
        userId: uid,
        userEmail: u.email,
        userName: u.displayName || u.name || u.email,
        baseRole: u.role || "Employee",
        hrRole: selHrRole,
        active: true,
        assignedBy: actorName,
        assignedByUid: actorUid,
        createdAt: now,
        updatedAt: now,
      },
      {
        actorUid,
        actorName,
        actorRole: currentUserRole,
        action: "ASSIGN_HR_ROLE",
        module: "RBAC",
        entityType: "hrmRoleAssignments",
        entityId: uid,
        summary: `Assigned HR Role "${selHrRole}" to ${u.email || uid}`,
        severity: "SENSITIVE",
      }
    );
    onNotify("success", t("HR role assigned.", "የHR ሚና ተሰጥቷል።"));
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2 bg-slate-950 border border-slate-800 rounded-2xl p-3">
        <button onClick={() => setSection("workflows")} className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${section === "workflows" ? "bg-red-600 text-white" : "bg-slate-900 text-slate-300"}`}>
          <GitPullRequest size={14} /> {t("Approval Workflows", "የፈቃድ ሂደቶች")} ({approvalRequests.filter((r) => r.status === "Pending").length})
        </button>
        <button onClick={() => setSection("compliance")} className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${section === "compliance" ? "bg-red-600 text-white" : "bg-slate-900 text-slate-300"}`}>
          <Scale size={14} /> {t("Ethiopian Compliance Rules", "የኢትዮጵያ የሥራ ህግ ደንቦች")}
        </button>
        <button onClick={() => setSection("roles")} className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${section === "roles" ? "bg-red-600 text-white" : "bg-slate-900 text-slate-300"}`}>
          <ShieldCheck size={14} /> {t("HR Roles & Permissions", "የHR ሚና እና ፈቃዶች")}
        </button>
        {canViewAudit && (
          <button onClick={() => setSection("audit")} className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${section === "audit" ? "bg-red-600 text-white" : "bg-slate-900 text-slate-300"}`}>
            <History size={14} /> {t("HR Audit Log", "የHR ኦዲት መዝገብ")} ({auditLogs.length})
          </button>
        )}
      </div>

      {section === "workflows" && (
        <div className="space-y-4">
          {canManageWf && workflowConfigs.length === 0 && (
            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 flex items-center justify-between gap-3">
              <div className="text-xs text-slate-300">{t("Initialize default multi-level approval workflows for all HR modules.", "ለሁሉም የHR ክፍሎች ነባሪ የፈቃድ ሂደቶችን ይጫኑ።")}</div>
              <button onClick={handleSeedWorkflows} className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold cursor-pointer">{t("Initialize Workflows", "አስጀምር")}</button>
            </div>
          )}
          <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 overflow-x-auto">
            <h3 className="text-sm font-extrabold text-white mb-3">{t("Pending & Recent Approval Queue", "በመጠባበቅ ላይ ያሉ የፈቃድ ጥያቄዎች")}</h3>
            <table className="w-full text-xs text-left">
              <thead className="text-[11px] uppercase text-slate-400 border-b border-slate-800">
                <tr><th className="py-2 pr-3">Module</th><th className="py-2 pr-3">Title</th><th className="py-2 pr-3">Level</th><th className="py-2 pr-3">Status</th><th className="py-2">Action</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {approvalRequests.length === 0 ? <tr><td colSpan={5} className="py-8 text-center text-slate-500">{t("No approval requests in queue.", "በመጠባበቅ ላይ ያለ ጥያቄ የለም።")}</td></tr> : approvalRequests.map((r) => (
                  <tr key={r.id} className="text-slate-200">
                    <td className="py-2 pr-3 font-bold">{r.module}</td>
                    <td className="py-2 pr-3">{r.title}<div className="text-[10px] text-slate-500">{r.requesterName}</div></td>
                    <td className="py-2 pr-3 font-mono">{r.currentLevel}/{r.totalLevels} ({r.currentApproverRole})</td>
                    <td className="py-2 pr-3">{r.status}</td>
                    <td className="py-2 flex gap-1.5">
                      {r.status === "Pending" && (
                        <>
                          <button onClick={() => handleDecision(r, "Approved")} className="p-1 rounded bg-emerald-700/30 text-emerald-300 cursor-pointer"><CheckCircle2 size={14} /></button>
                          <button onClick={() => handleDecision(r, "Rejected")} className="p-1 rounded bg-red-700/30 text-red-300 cursor-pointer"><XCircle size={14} /></button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {workflowConfigs.map((cfg) => (
              <div key={cfg.id} className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-1.5">
                <div className="text-xs font-extrabold text-white">{cfg.module}</div>
                {cfg.levels.map((l) => (
                  <div key={l.level} className="text-[11px] text-slate-400">L{l.level}: <span className="text-slate-200">{l.label}</span> ({l.approverRole})</div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      {section === "compliance" && (
        <div className="space-y-4">
          <div className="p-3 rounded-xl bg-amber-950/60 border border-amber-500/40 text-xs text-amber-200 flex items-center gap-2">
            <AlertTriangle size={15} />
            {t(
              "Configurable statutory rules — NO hardcoded permanent legal rates. Verify all formulas against current Ethiopian Labor, Tax & Pension Proclamations before production payroll.",
              "ሊቀየሩ የሚችሉ የህግ ደንቦች — ለሥራ ከመጠቀምዎ በፊት የግብር፣ የጡረታ፣ የትርፍ ሰዓት እና የፈቃድ ቀመሮችን ከወቅታዊ የኢትዮጵያ ህግ ጋር ያረጋግጡ።"
            )}
          </div>
          <form onSubmit={handleSaveCompliance} className="bg-slate-950 border border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <label className="text-xs text-slate-400">Rule Name<input value={ruleName} onChange={(e) => setRuleName(e.target.value)} disabled={!canManageCompliance} className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white" /></label>
              <label className="text-xs text-slate-400">Effective From<input type="date" value={effectiveFrom} onChange={(e) => setEffectiveFrom(e.target.value)} disabled={!canManageCompliance} className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white" /></label>
              <label className="text-xs text-slate-400 flex items-end gap-2 pb-2"><input type="checkbox" checked={verifiedFlag} onChange={(e) => setVerifiedFlag(e.target.checked)} disabled={!canManageCompliance} />{t("Legal counsel verified", "በህግ አማካሪ ተረጋግጧል")}</label>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <label className="text-slate-400">Employee Pension (%)<input type="number" step="0.1" value={empPension} onChange={(e) => setEmpPension(e.target.value)} disabled={!canManageCompliance} className="w-full mt-1 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white" /></label>
              <label className="text-slate-400">Employer Pension (%)<input type="number" step="0.1" value={erPension} onChange={(e) => setErPension(e.target.value)} disabled={!canManageCompliance} className="w-full mt-1 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white" /></label>
              <label className="text-slate-400">OT Weekday (x)<input type="number" step="0.05" value={otWeekday} onChange={(e) => setOtWeekday(e.target.value)} disabled={!canManageCompliance} className="w-full mt-1 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white" /></label>
              <label className="text-slate-400">OT Night (x)<input type="number" step="0.05" value={otNight} onChange={(e) => setOtNight(e.target.value)} disabled={!canManageCompliance} className="w-full mt-1 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white" /></label>
              <label className="text-slate-400">OT Rest Day (x)<input type="number" step="0.05" value={otRest} onChange={(e) => setOtRest(e.target.value)} disabled={!canManageCompliance} className="w-full mt-1 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white" /></label>
              <label className="text-slate-400">OT Holiday (x)<input type="number" step="0.05" value={otHoliday} onChange={(e) => setOtHoliday(e.target.value)} disabled={!canManageCompliance} className="w-full mt-1 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white" /></label>
              <label className="text-slate-400">Annual Leave Base (d)<input type="number" value={annualLeave} onChange={(e) => setAnnualLeave(e.target.value)} disabled={!canManageCompliance} className="w-full mt-1 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white" /></label>
              <label className="text-slate-400">Maternity / Sick (d)<div className="flex gap-1 mt-1"><input type="number" value={maternityLeave} onChange={(e) => setMaternityLeave(e.target.value)} disabled={!canManageCompliance} className="w-1/2 px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white" /><input type="number" value={sickLeave} onChange={(e) => setSickLeave(e.target.value)} disabled={!canManageCompliance} className="w-1/2 px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white" /></div></label>
            </div>
            {canManageCompliance && (
              <button type="submit" className="px-5 py-2 rounded-xl bg-red-600 text-white text-xs font-bold cursor-pointer">{t("Save New Effective-Dated Version", "አዲስ እትም አስቀምጥ")}</button>
            )}
          </form>
        </div>
      )}

      {section === "roles" && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
          {canManageRoles && (
            <form onSubmit={handleAssignRole} className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3 h-fit">
              <h3 className="text-sm font-extrabold text-white">{t("Assign Enterprise HR Role", "የHR ሚና ስጥ")}</h3>
              <select value={selUserId} onChange={(e) => setSelUserId(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white" required>
                <option value="">Select User...</option>
                {systemUsers.map((u) => {
                  const id = String(u.uid || u.id || "");
                  return <option key={id} value={id}>{u.displayName || u.name || u.email} ({u.role})</option>;
                })}
              </select>
              <select value={selHrRole} onChange={(e) => setSelHrRole(e.target.value as HrmEnterpriseRole)} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white">
                {ALL_HRM_ENTERPRISE_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
              <button type="submit" className="w-full py-2 rounded-xl bg-red-600 text-white text-xs font-bold cursor-pointer">{t("Save Assignment", "ሚና አስቀምጥ")}</button>
            </form>
          )}
          <div className={`${canManageRoles ? "xl:col-span-2" : "xl:col-span-3"} bg-slate-950 border border-slate-800 rounded-2xl p-4 overflow-x-auto`}>
            <table className="w-full text-xs text-left">
              <thead className="text-[11px] uppercase text-slate-400 border-b border-slate-800">
                <tr><th className="py-2 pr-3">User</th><th className="py-2 pr-3">ERP Role</th><th className="py-2 pr-3">HR Role</th><th className="py-2">Assigned By</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {roleAssignments.length === 0 ? <tr><td colSpan={4} className="py-8 text-center text-slate-500">{t("No custom HR role assignments yet. Users inherit defaults from their ERP role.", "ብጁ የHR ሚና አልተሰጠም።")}</td></tr> : roleAssignments.map((ra) => (
                  <tr key={ra.id} className="text-slate-200"><td className="py-2 pr-3 font-bold">{ra.userName || ra.userEmail || ra.userId}</td><td className="py-2 pr-3 text-slate-400">{ra.baseRole}</td><td className="py-2 pr-3 text-red-300 font-bold">{ra.hrRole}</td><td className="py-2 text-slate-500">{ra.assignedBy}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {section === "audit" && canViewAudit && (
        <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="text-[11px] uppercase text-slate-400 border-b border-slate-800">
              <tr><th className="py-2 pr-3">Timestamp</th><th className="py-2 pr-3">Actor</th><th className="py-2 pr-3">Action</th><th className="py-2 pr-3">Summary</th><th className="py-2">Severity</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {auditLogs.length === 0 ? <tr><td colSpan={5} className="py-8 text-center text-slate-500">{t("No HR audit events yet.", "ምንም የኦዲት መዝገብ የለም።")}</td></tr> : auditLogs.map((l) => (
                <tr key={l.id} className="text-slate-200"><td className="py-2 pr-3 font-mono text-[10px]">{l.timestamp.slice(0, 19).replace("T", " ")}</td><td className="py-2 pr-3">{l.actorName} <span className="text-[10px] text-slate-500">({l.actorRole})</span></td><td className="py-2 pr-3 font-mono text-cyan-300">{l.action}</td><td className="py-2 pr-3">{l.summary}</td><td className="py-2"><span className={`px-2 py-0.5 rounded text-[10px] font-bold ${l.severity === "SENSITIVE" ? "bg-red-950 text-red-300" : l.severity === "WARNING" ? "bg-amber-950 text-amber-300" : "bg-slate-800 text-slate-300"}`}>{l.severity}</span></td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

import React, { useEffect, useMemo, useState } from "react";
import type {
  AttendanceRecord,
  EmployeeTransferRecord,
  HrmApprovalRequestRecord,
  HrmAuditLogRecord,
  HrmBenefitClaimRecord,
  HrmBenefitEnrollmentRecord,
  HrmBenefitPlanRecord,
  HrmComplianceRuleRecord,
  HrmDisciplinaryCaseRecord,
  HrmEmployeeDocumentRecord,
  HrmExitCaseRecord,
  HrmJobPositionRecord,
  HrmKpiRecord,
  HrmLifecycleEventRecord,
  HrmOrgUnitRecord,
  HrmPayrollRunRecord,
  HrmPayslipRecord,
  HrmPerformanceEvaluationRecord,
  HrmPerformanceTemplateRecord,
  HrmRoleAssignmentRecord,
  HrmSelfServiceRequestRecord,
  HrmSkillInventoryRecord,
  HrmTrainingNeedRecord,
  HrmTrainingProgramRecord,
  HrmWorkflowConfigRecord,
  LeaveRequestRecord,
  OvertimeRequestRecord,
  SalaryAdvanceLoanRecord,
  UserRole,
  Worker,
} from "../../types";
import { HRM_COLLECTIONS, subscribeHrmCollection } from "../../services/hrm/hrmEnterpriseService";
import { resolveActiveComplianceRule } from "../../services/hrm/ethiopianCompliance";
import { canPerformHrmAction } from "../../services/hrm/hrmPermissions";
import { HrmLifecycleDocsPanel } from "./HrmLifecycleDocsPanel";
import { HrmPerformanceTrainingPanel } from "./HrmPerformanceTrainingPanel";
import { HrmBenefitsDisciplinePanel } from "./HrmBenefitsDisciplinePanel";
import { HrmOrgExitPanel } from "./HrmOrgExitPanel";
import { HrmWorkflowCompliancePanel } from "./HrmWorkflowCompliancePanel";
import { HrmEmployeeSelfServicePanel } from "./HrmEmployeeSelfServicePanel";
import { HrmAnalyticsAiPanel } from "./HrmAnalyticsAiPanel";
import { HrmTransfersPromotionsPanel } from "./HrmTransfersPromotionsPanel";

export type HrmEnterpriseBridgeTab =
  | "transfers-promotions"
  | "lifecycle-docs"
  | "performance-training"
  | "benefits-discipline"
  | "org-exit"
  | "workflows-compliance"
  | "self-service"
  | "analytics-ai";

interface Props {
  tab: HrmEnterpriseBridgeTab;
  isAmharic?: boolean;
  currentUserRole: UserRole;
  actorUid: string;
  actorName: string;
  actorEmail?: string;
  workers: Worker[];
  attendance: AttendanceRecord[];
  leaveRequests: LeaveRequestRecord[];
  overtimeRequests: OvertimeRequestRecord[];
  payrollRuns: HrmPayrollRunRecord[];
  personalPayslips: HrmPayslipRecord[];
  loans: SalaryAdvanceLoanRecord[];
  systemUsers: { uid?: string; id?: string; email?: string; displayName?: string; name?: string; role?: string }[];
  projectNames?: string[];
  employeeTransfers?: EmployeeTransferRecord[];
  canEditEmployeeProfiles?: boolean;
  onUpdateWorker?: (w: Worker) => Promise<void> | void;
  onLogAction?: (action: string, details: string) => void;
  onNotify: (type: "success" | "error" | "info", text: string) => void;
}

/**
 * Isolated, quota-efficient container that subscribes ONLY to the Firestore collections
 * required by the active enterprise HRM sub-tab and respects strict RBAC.
 */
export const HrmEnterpriseSuiteBridge: React.FC<Props> = ({
  tab,
  isAmharic,
  currentUserRole,
  actorUid,
  actorName,
  actorEmail,
  workers,
  attendance,
  leaveRequests,
  overtimeRequests,
  payrollRuns,
  personalPayslips,
  loans,
  systemUsers,
  projectNames = [],
  employeeTransfers = [],
  canEditEmployeeProfiles = false,
  onUpdateWorker,
  onLogAction,
  onNotify,
}) => {
  const [roleAssignments, setRoleAssignments] = useState<HrmRoleAssignmentRecord[]>([]);
  const [lifecycleEvents, setLifecycleEvents] = useState<HrmLifecycleEventRecord[]>([]);
  const [documents, setDocuments] = useState<HrmEmployeeDocumentRecord[]>([]);
  const [templates, setTemplates] = useState<HrmPerformanceTemplateRecord[]>([]);
  const [kpis, setKpis] = useState<HrmKpiRecord[]>([]);
  const [evaluations, setEvaluations] = useState<HrmPerformanceEvaluationRecord[]>([]);
  const [trainingNeeds, setTrainingNeeds] = useState<HrmTrainingNeedRecord[]>([]);
  const [trainingPrograms, setTrainingPrograms] = useState<HrmTrainingProgramRecord[]>([]);
  const [skills, setSkills] = useState<HrmSkillInventoryRecord[]>([]);
  const [benefitPlans, setBenefitPlans] = useState<HrmBenefitPlanRecord[]>([]);
  const [benefitEnrollments, setBenefitEnrollments] = useState<HrmBenefitEnrollmentRecord[]>([]);
  const [benefitClaims, setBenefitClaims] = useState<HrmBenefitClaimRecord[]>([]);
  const [disciplinaryCases, setDisciplinaryCases] = useState<HrmDisciplinaryCaseRecord[]>([]);
  const [selfServiceRequests, setSelfServiceRequests] = useState<HrmSelfServiceRequestRecord[]>([]);
  const [orgUnits, setOrgUnits] = useState<HrmOrgUnitRecord[]>([]);
  const [jobPositions, setJobPositions] = useState<HrmJobPositionRecord[]>([]);
  const [exitCases, setExitCases] = useState<HrmExitCaseRecord[]>([]);
  const [workflowConfigs, setWorkflowConfigs] = useState<HrmWorkflowConfigRecord[]>([]);
  const [approvalRequests, setApprovalRequests] = useState<HrmApprovalRequestRecord[]>([]);
  const [complianceRules, setComplianceRules] = useState<HrmComplianceRuleRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<HrmAuditLogRecord[]>([]);

  const myAssignment = useMemo(
    () => roleAssignments.find((r) => r.userId === actorUid && r.active) || null,
    [roleAssignments, actorUid]
  );
  const activeComplianceRule = useMemo(
    () => resolveActiveComplianceRule(complianceRules),
    [complianceRules]
  );
  const openVacanciesCount = useMemo(
    () => jobPositions.reduce((s, p) => s + Math.max(0, Number(p.vacantCount || 0)), 0),
    [jobPositions]
  );

  // Scoped subscriptions per active sub-tab
  useEffect(() => {
    const unsubs: (() => void)[] = [];
    const sub = <T extends { id: string }>(
      col: string,
      setter: (items: T[]) => void,
      opts?: { whereField?: string; whereValue?: any; extraWhere?: { field: string; value: any }[]; maxDocs?: number }
    ) => {
      unsubs.push(
        subscribeHrmCollection<T>({
          collectionName: col,
          onData: setter,
          maxDocs: opts?.maxDocs || 200,
          whereField: opts?.whereField,
          whereValue: opts?.whereValue,
          extraWhere: opts?.extraWhere,
          onError: () => {
            // Silently keep empty list if role lacks permission for optional sub-collection
          },
        })
      );
    };

    const isSelfOnly = tab === "self-service";

    if (isSelfOnly) {
      sub<HrmSelfServiceRequestRecord>(HRM_COLLECTIONS.selfServiceRequests, setSelfServiceRequests, {
        whereField: "userId",
        whereValue: actorUid,
      });
      sub<HrmEmployeeDocumentRecord>(HRM_COLLECTIONS.documents, setDocuments, {
        whereField: "workerUserId",
        whereValue: actorUid,
        extraWhere: [
          { field: "isMedical", value: false },
          { field: "restricted", value: false },
          { field: "visibleToEmployee", value: true },
        ],
      });
      sub<HrmPerformanceEvaluationRecord>(HRM_COLLECTIONS.performanceEvaluations, setEvaluations, {
        whereField: "workerUserId",
        whereValue: actorUid,
      });
      sub<HrmTrainingProgramRecord>(HRM_COLLECTIONS.trainingPrograms, setTrainingPrograms);
      return () => unsubs.forEach((u) => u());
    }

    // Load own HR role assignment for non-self-service HR tabs
    sub<HrmRoleAssignmentRecord>(HRM_COLLECTIONS.roleAssignments, setRoleAssignments, {
      maxDocs: canPerformHrmAction({ baseRole: currentUserRole, domain: "roles", action: "view" }) ? 200 : 1,
      ...(canPerformHrmAction({ baseRole: currentUserRole, domain: "roles", action: "view" })
        ? {}
        : { whereField: "userId", whereValue: actorUid }),
    });

    if (tab === "transfers-promotions") {
      sub(HRM_COLLECTIONS.lifecycleEvents, setLifecycleEvents);
    } else if (tab === "lifecycle-docs") {
      sub(HRM_COLLECTIONS.lifecycleEvents, setLifecycleEvents);
      const canReadMedicalDocs = canPerformHrmAction({
        baseRole: currentUserRole,
        domain: "medicalDocuments",
        action: "view",
      });
      sub(
        HRM_COLLECTIONS.documents,
        setDocuments,
        canReadMedicalDocs
          ? undefined
          : {
              extraWhere: [
                { field: "isMedical", value: false },
                { field: "restricted", value: false },
              ],
            }
      );
    } else if (tab === "performance-training") {
      sub(HRM_COLLECTIONS.performanceTemplates, setTemplates);
      sub(HRM_COLLECTIONS.kpis, setKpis);
      sub(HRM_COLLECTIONS.performanceEvaluations, setEvaluations);
      sub(HRM_COLLECTIONS.trainingNeeds, setTrainingNeeds);
      sub(HRM_COLLECTIONS.trainingPrograms, setTrainingPrograms);
      sub(HRM_COLLECTIONS.skillsInventory, setSkills);
    } else if (tab === "benefits-discipline") {
      sub(HRM_COLLECTIONS.benefitPlans, setBenefitPlans);
      sub(HRM_COLLECTIONS.benefitEnrollments, setBenefitEnrollments);
      sub(HRM_COLLECTIONS.benefitClaims, setBenefitClaims);
      if (canPerformHrmAction({ baseRole: currentUserRole, domain: "disciplinary", action: "view" })) {
        sub(HRM_COLLECTIONS.disciplinaryCases, setDisciplinaryCases);
      }
    } else if (tab === "org-exit") {
      sub(HRM_COLLECTIONS.orgUnits, setOrgUnits);
      sub(HRM_COLLECTIONS.jobPositions, setJobPositions);
      sub(HRM_COLLECTIONS.exitCases, setExitCases);
      sub(HRM_COLLECTIONS.complianceRules, setComplianceRules);
    } else if (tab === "workflows-compliance") {
      sub(HRM_COLLECTIONS.workflowConfigs, setWorkflowConfigs);
      sub(HRM_COLLECTIONS.approvalRequests, setApprovalRequests);
      sub(HRM_COLLECTIONS.complianceRules, setComplianceRules);
      if (canPerformHrmAction({ baseRole: currentUserRole, domain: "audit", action: "view" })) {
        sub(HRM_COLLECTIONS.auditLogs, setAuditLogs, { maxDocs: 200 });
      }
    } else if (tab === "analytics-ai") {
      sub(HRM_COLLECTIONS.lifecycleEvents, setLifecycleEvents);
      sub(HRM_COLLECTIONS.exitCases, setExitCases);
      sub(HRM_COLLECTIONS.performanceEvaluations, setEvaluations);
      sub(HRM_COLLECTIONS.trainingPrograms, setTrainingPrograms);
      sub(HRM_COLLECTIONS.benefitEnrollments, setBenefitEnrollments);
      sub(HRM_COLLECTIONS.benefitClaims, setBenefitClaims);
      sub(HRM_COLLECTIONS.jobPositions, setJobPositions);
    }

    return () => unsubs.forEach((u) => u());
  }, [tab, actorUid, currentUserRole]);

  if (tab === "transfers-promotions") {
    return (
      <HrmTransfersPromotionsPanel
        isAmharic={isAmharic}
        currentUserRole={currentUserRole}
        hrAssignment={myAssignment}
        actorUid={actorUid}
        actorName={actorName}
        workers={workers}
        projectNames={projectNames}
        employeeTransfers={employeeTransfers}
        lifecycleEvents={lifecycleEvents}
        canEditEmployeeProfiles={canEditEmployeeProfiles}
        onUpdateWorker={onUpdateWorker || (() => {})}
        onLogAction={onLogAction || (() => {})}
        onNotify={onNotify}
      />
    );
  }
  if (tab === "lifecycle-docs") {
    return (
      <HrmLifecycleDocsPanel
        isAmharic={isAmharic}
        currentUserRole={currentUserRole}
        hrAssignment={myAssignment}
        actorUid={actorUid}
        actorName={actorName}
        workers={workers}
        lifecycleEvents={lifecycleEvents}
        documents={documents}
        onNotify={onNotify}
      />
    );
  }
  if (tab === "performance-training") {
    return (
      <HrmPerformanceTrainingPanel
        isAmharic={isAmharic}
        currentUserRole={currentUserRole}
        hrAssignment={myAssignment}
        actorUid={actorUid}
        actorName={actorName}
        workers={workers}
        templates={templates}
        kpis={kpis}
        evaluations={evaluations}
        trainingNeeds={trainingNeeds}
        trainingPrograms={trainingPrograms}
        skills={skills}
        onNotify={onNotify}
      />
    );
  }
  if (tab === "benefits-discipline") {
    return (
      <HrmBenefitsDisciplinePanel
        isAmharic={isAmharic}
        currentUserRole={currentUserRole}
        hrAssignment={myAssignment}
        actorUid={actorUid}
        actorName={actorName}
        workers={workers}
        benefitPlans={benefitPlans}
        benefitEnrollments={benefitEnrollments}
        benefitClaims={benefitClaims}
        disciplinaryCases={disciplinaryCases}
        onNotify={onNotify}
      />
    );
  }
  if (tab === "org-exit") {
    return (
      <HrmOrgExitPanel
        isAmharic={isAmharic}
        currentUserRole={currentUserRole}
        hrAssignment={myAssignment}
        actorUid={actorUid}
        actorName={actorName}
        workers={workers}
        loans={loans}
        orgUnits={orgUnits}
        jobPositions={jobPositions}
        exitCases={exitCases}
        activeComplianceRule={activeComplianceRule}
        onNotify={onNotify}
      />
    );
  }
  if (tab === "workflows-compliance") {
    return (
      <HrmWorkflowCompliancePanel
        isAmharic={isAmharic}
        currentUserRole={currentUserRole}
        hrAssignment={myAssignment}
        actorUid={actorUid}
        actorName={actorName}
        workflowConfigs={workflowConfigs}
        approvalRequests={approvalRequests}
        complianceRules={complianceRules}
        roleAssignments={roleAssignments}
        auditLogs={auditLogs}
        systemUsers={systemUsers}
        onNotify={onNotify}
      />
    );
  }
  if (tab === "self-service") {
    return (
      <HrmEmployeeSelfServicePanel
        isAmharic={isAmharic}
        actorUid={actorUid}
        actorName={actorName}
        actorEmail={actorEmail}
        workers={workers}
        attendance={attendance}
        leaveRequests={leaveRequests}
        overtimeRequests={overtimeRequests}
        payslips={personalPayslips}
        documents={documents}
        evaluations={evaluations}
        trainingPrograms={trainingPrograms}
        selfServiceRequests={selfServiceRequests}
        complianceRule={activeComplianceRule}
        onNotify={onNotify}
      />
    );
  }
  return (
    <HrmAnalyticsAiPanel
      isAmharic={isAmharic}
      workers={workers}
      attendance={attendance}
      payrollRuns={payrollRuns}
      exitCases={exitCases}
      lifecycleEvents={lifecycleEvents}
      evaluations={evaluations}
      trainingPrograms={trainingPrograms}
      benefitEnrollments={benefitEnrollments}
      benefitClaims={benefitClaims}
      openVacanciesCount={openVacanciesCount}
      canUseAi={canPerformHrmAction({ baseRole: currentUserRole, hrAssignment: myAssignment, domain: "aiAssistant", action: "view" })}
      onNotify={onNotify}
    />
  );
};

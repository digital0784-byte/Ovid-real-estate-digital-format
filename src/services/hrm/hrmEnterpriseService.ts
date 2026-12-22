import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  setDoc,
  where,
} from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { db, storage } from "../../firebase";
import type {
  AttendanceRecord,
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
  HrmPerformanceEvaluationRecord,
  HrmPerformanceTemplateRecord,
  HrmRoleAssignmentRecord,
  HrmSelfServiceRequestRecord,
  HrmSkillInventoryRecord,
  HrmTrainingNeedRecord,
  HrmTrainingProgramRecord,
  HrmWorkflowConfigRecord,
  HrmWorkflowModule,
  Worker,
} from "../../types";

export const HRM_COLLECTIONS = {
  lifecycleEvents: "hrmLifecycleEvents",
  documents: "hrmDocuments",
  performanceTemplates: "hrmPerformanceTemplates",
  kpis: "hrmKpis",
  performanceEvaluations: "hrmPerformanceEvaluations",
  trainingNeeds: "hrmTrainingNeeds",
  trainingPrograms: "hrmTrainingPrograms",
  skillsInventory: "hrmSkillsInventory",
  benefitPlans: "hrmBenefitPlans",
  benefitEnrollments: "hrmBenefitEnrollments",
  benefitClaims: "hrmBenefitClaims",
  disciplinaryCases: "hrmDisciplinaryCases",
  selfServiceRequests: "hrmSelfServiceRequests",
  orgUnits: "hrmOrgUnits",
  jobPositions: "hrmJobPositions",
  exitCases: "hrmExitCases",
  workflowConfigs: "hrmWorkflowConfigs",
  approvalRequests: "hrmApprovalRequests",
  complianceRules: "hrmComplianceRules",
  roleAssignments: "hrmRoleAssignments",
  auditLogs: "hrmAuditLogs",
  notifications: "notifications",
} as const;

export const ALLOWED_DOC_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/jpg",
  "image/png",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
]);

export const MAX_DOC_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB

export function sanitizeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  const ts = Date.now().toString(36).toUpperCase();
  return `${prefix}-${ts}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, "");
}

function stripUndefined<T extends Record<string, any>>(obj: T): T {
  const clean: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined) continue;
    if (Array.isArray(v)) {
      clean[k] = v.map((item) =>
        item && typeof item === "object" && !Array.isArray(item)
          ? stripUndefined(item)
          : item
      );
    } else if (v && typeof v === "object") {
      clean[k] = stripUndefined(v);
    } else {
      clean[k] = v;
    }
  }
  return clean as T;
}

function requireDb() {
  if (!db) {
    throw new Error("Firestore database is not initialized. Please check Firebase configuration.");
  }
  return db;
}

// ============================================================
// GENERIC BOUNDED SUBSCRIPTION & CRUD HELPERS
// ============================================================
export function subscribeHrmCollection<T extends { id: string }>(params: {
  collectionName: string;
  onData: (items: T[]) => void;
  onError?: (err: any) => void;
  maxDocs?: number;
  whereField?: string;
  whereValue?: any;
  extraWhere?: { field: string; value: any }[];
}): () => void {
  if (!db) {
    params.onData([]);
    return () => {};
  }
  const constraints: any[] = [];
  if (params.whereField !== undefined && params.whereValue !== undefined) {
    constraints.push(where(params.whereField, "==", params.whereValue));
  }
  if (params.extraWhere) {
    for (const w of params.extraWhere) {
      constraints.push(where(w.field, "==", w.value));
    }
  }
  constraints.push(limit(Math.min(Math.max(1, params.maxDocs || 200), 500)));
  const q = query(collection(db, params.collectionName), ...constraints);

  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => {
        const data = d.data() as Record<string, any>;
        return { ...data, id: data.id || d.id } as T;
      });
      params.onData(items);
    },
    (err) => {
      if (params.onError) params.onError(err);
      else console.warn(`[HRM] Subscription error on ${params.collectionName}:`, err?.message || err);
    }
  );
}

export async function saveHrmRecord<T extends { id: string }>(
  collectionName: string,
  record: T,
  audit?: Omit<HrmAuditLogRecord, "id" | "timestamp">
): Promise<T> {
  const firestore = requireDb();
  if (!record.id || !/^[a-zA-Z0-9_-]{1,128}$/.test(record.id)) {
    throw new Error("Invalid document ID format.");
  }
  const clean = stripUndefined(record);
  await setDoc(doc(firestore, collectionName, record.id), clean, { merge: true });
  if (audit) {
    await logHrmAuditEvent(audit).catch(() => {});
  }
  return record;
}

export async function deleteHrmRecord(
  collectionName: string,
  id: string,
  audit?: Omit<HrmAuditLogRecord, "id" | "timestamp">
): Promise<void> {
  const firestore = requireDb();
  await deleteDoc(doc(firestore, collectionName, id));
  if (audit) {
    await logHrmAuditEvent(audit).catch(() => {});
  }
}

export async function logHrmAuditEvent(
  event: Omit<HrmAuditLogRecord, "id" | "timestamp">
): Promise<void> {
  if (!db) return;
  const entry: HrmAuditLogRecord = {
    ...event,
    id: sanitizeDocId("HRAUD"),
    timestamp: new Date().toISOString(),
  };
  await setDoc(doc(db, HRM_COLLECTIONS.auditLogs, entry.id), stripUndefined(entry));
}

export async function createHrmInAppNotification(params: {
  title: string;
  message: string;
  targetRole?: string;
  targetUserId?: string;
  category?: string;
  priority?: "low" | "medium" | "high" | "critical";
  actorName: string;
}): Promise<void> {
  if (!db) return;
  const id = sanitizeDocId("HRMNOTIF");
  await setDoc(doc(db, HRM_COLLECTIONS.notifications, id), {
    id,
    title: params.title,
    message: params.message,
    type: "hrm",
    category: params.category || "HRM",
    priority: params.priority || "medium",
    targetRole: params.targetRole || "HR Manager",
    recipientUserId: params.targetUserId || "",
    read: false,
    createdBy: params.actorName,
    createdAt: new Date().toISOString(),
  });
}

// ============================================================
// SECURE DOCUMENT UPLOAD (Firebase Storage — never >1MB base64 in Firestore)
// ============================================================
export function validateHrmDocumentFile(file: { name: string; type: string; size: number }): string | null {
  if (file.size <= 0) return "Selected file is empty.";
  if (file.size > MAX_DOC_UPLOAD_BYTES) {
    return `File exceeds maximum allowed size (${Math.round(MAX_DOC_UPLOAD_BYTES / (1024 * 1024))} MB).`;
  }
  const lowerExt = file.name.toLowerCase().split(".").pop() || "";
  const allowedExts = new Set(["pdf", "jpg", "jpeg", "png", "doc", "docx", "xls", "xlsx"]);
  if (!ALLOWED_DOC_MIME_TYPES.has(file.type) && !allowedExts.has(lowerExt)) {
    return "Unsupported file format. Allowed: PDF, JPG, PNG, DOC, DOCX, XLS, XLSX.";
  }
  return null;
}

export async function uploadHrmDocumentToStorage(params: {
  workerId: string;
  documentId: string;
  version: number;
  file: File;
  isMedical: boolean;
}): Promise<{ storagePath: string; fileUrl: string }> {
  if (!storage) {
    throw new Error("Firebase Storage is not initialized. Verify Storage is enabled in Firebase Console.");
  }
  const safeName = params.file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80);
  const folder = params.isMedical ? "medical" : "docs";
  const storagePath = `hrm/employees/${params.workerId}/${folder}/${params.documentId}_v${params.version}_${safeName}`;
  const storageRef = ref(storage, storagePath);
  await uploadBytes(storageRef, params.file, {
    contentType: params.file.type || "application/octet-stream",
    customMetadata: {
      workerId: params.workerId,
      documentId: params.documentId,
      restricted: params.isMedical ? "true" : "false",
    },
  });
  const fileUrl = await getDownloadURL(storageRef);
  return { storagePath, fileUrl };
}

// ============================================================
// DOMAIN CALCULATION HELPERS (Pure, Unit-Testable)
// ============================================================

/** Calculates document expiration status alerts */
export function classifyDocumentExpiration(
  expiryDate: string | undefined,
  asOfDate: string = new Date().toISOString().slice(0, 10),
  alertWindowDays = 30
): "Expired" | "Expiring Soon" | "Valid" | "No Expiry" {
  if (!expiryDate) return "No Expiry";
  const exp = new Date(expiryDate).getTime();
  const refTime = new Date(asOfDate).getTime();
  if (Number.isNaN(exp) || Number.isNaN(refTime)) return "No Expiry";
  const diffDays = Math.ceil((exp - refTime) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return "Expired";
  if (diffDays <= alertWindowDays) return "Expiring Soon";
  return "Valid";
}

/** Calculates weighted performance evaluation score and rating band */
export function calculatePerformanceScore(params: {
  scores: { weightPercent: number; score: number }[];
  feedback360Scores?: number[];
  feedback360WeightPercent?: number;
}): {
  supervisorScore: number;
  finalScore: number;
  ratingBand: HrmPerformanceEvaluationRecord["ratingBand"];
  pipRequired: boolean;
} {
  const totalWeight = params.scores.reduce((sum, s) => sum + Math.max(0, Number(s.weightPercent || 0)), 0);
  const weightedSum = params.scores.reduce(
    (sum, s) => sum + Math.max(0, Number(s.weightPercent || 0)) * Math.min(100, Math.max(0, Number(s.score || 0))),
    0
  );
  const supervisorScore = totalWeight > 0 ? round2(weightedSum / totalWeight) : 0;

  let finalScore = supervisorScore;
  const f360 = (params.feedback360Scores || []).filter((n) => Number.isFinite(n));
  const f360Weight = Math.min(50, Math.max(0, Number(params.feedback360WeightPercent ?? 20)));
  if (f360.length > 0 && f360Weight > 0) {
    const avg360 = f360.reduce((a, b) => a + Math.min(100, Math.max(0, b)), 0) / f360.length;
    finalScore = round2(supervisorScore * (1 - f360Weight / 100) + avg360 * (f360Weight / 100));
  }

  let ratingBand: HrmPerformanceEvaluationRecord["ratingBand"] = "Meets Expectations";
  if (finalScore >= 90) ratingBand = "Outstanding";
  else if (finalScore >= 80) ratingBand = "Exceeds Expectations";
  else if (finalScore >= 70) ratingBand = "Meets Expectations";
  else if (finalScore >= 55) ratingBand = "Needs Improvement";
  else ratingBand = "Unsatisfactory";

  return {
    supervisorScore,
    finalScore,
    ratingBand,
    pipRequired: finalScore < 60,
  };
}

/** Calculates KPI score percentage */
export function calculateKpiScorePercent(targetValue: number, actualValue: number): number {
  const target = Number(targetValue || 0);
  const actual = Number(actualValue || 0);
  if (target <= 0) return 0;
  return round2(Math.min(120, Math.max(0, (actual / target) * 100)));
}

/** Computes active monthly payroll-eligible benefit totals for a specific worker */
export function computeWorkerPayrollBenefits(params: {
  workerId: string;
  enrollments: HrmBenefitEnrollmentRecord[];
}): {
  totalAllowance: number;
  byType: Record<string, number>;
} {
  const byType: Record<string, number> = {};
  let totalAllowance = 0;
  for (const en of params.enrollments) {
    if (en.workerId !== params.workerId) continue;
    if (en.status !== "Active" || !en.payrollIntegrated) continue;
    const amt = Math.max(0, Number(en.monthlyAmount || 0));
    totalAllowance += amt;
    byType[en.benefitType] = round2((byType[en.benefitType] || 0) + amt);
  }
  return { totalAllowance: round2(totalAllowance), byType };
}

/** Evaluates whether a worker qualifies for a benefit plan */
export function checkBenefitEligibility(params: {
  worker: Worker;
  plan: HrmBenefitPlanRecord;
  asOfDate?: string;
}): { eligible: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (!params.plan.active) {
    reasons.push("Benefit plan is currently inactive.");
  }
  const empType = params.worker.employmentType || "Permanent";
  if (
    params.plan.eligibilityEmploymentTypes.length > 0 &&
    !params.plan.eligibilityEmploymentTypes.includes(empType)
  ) {
    reasons.push(`Employment type "${empType}" is not eligible for this plan.`);
  }
  if (params.plan.eligibilityMinTenureMonths > 0 && params.worker.joinedDate) {
    const joined = new Date(params.worker.joinedDate).getTime();
    const now = new Date(params.asOfDate || new Date().toISOString().slice(0, 10)).getTime();
    const months = Math.floor((now - joined) / (1000 * 60 * 60 * 24 * 30.44));
    if (months < params.plan.eligibilityMinTenureMonths) {
      reasons.push(`Minimum tenure of ${params.plan.eligibilityMinTenureMonths} months required (current: ${Math.max(0, months)}).`);
    }
  }
  if (
    params.plan.eligibilityGrades &&
    params.plan.eligibilityGrades.length > 0 &&
    params.worker.salaryGrade &&
    !params.plan.eligibilityGrades.includes(params.worker.salaryGrade)
  ) {
    reasons.push(`Salary grade "${params.worker.salaryGrade}" is outside eligible grades.`);
  }
  return { eligible: reasons.length === 0, reasons };
}

/** Computes years of service between join date and exit date */
export function computeYearsOfService(joinedDate?: string, endDate?: string): number {
  if (!joinedDate) return 0;
  const start = new Date(joinedDate).getTime();
  const end = new Date(endDate || new Date().toISOString().slice(0, 10)).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return 0;
  return round2((end - start) / (1000 * 60 * 60 * 24 * 365.25));
}

/** Default configurable multi-level approval workflows */
export function buildDefaultWorkflowConfigs(
  actorName: string,
  actorUid: string
): HrmWorkflowConfigRecord[] {
  const now = new Date().toISOString();
  const modules: { module: HrmWorkflowModule; levels: { level: number; approverRole: string; label: string }[] }[] = [
    {
      module: "Leave Request",
      levels: [
        { level: 1, approverRole: "Supervisor", label: "Supervisor / Section Head" },
        { level: 2, approverRole: "HR Manager", label: "HR Manager Approval" },
      ],
    },
    {
      module: "Overtime Request",
      levels: [
        { level: 1, approverRole: "Department Head", label: "Department Head" },
        { level: 2, approverRole: "HR Manager", label: "HR Verification" },
      ],
    },
    {
      module: "Promotion",
      levels: [
        { level: 1, approverRole: "Department Head", label: "Department Recommendation" },
        { level: 2, approverRole: "HR Manager", label: "HR Manager Review" },
        { level: 3, approverRole: "Super Administrator", label: "Director Final Approval" },
      ],
    },
    {
      module: "Transfer",
      levels: [
        { level: 1, approverRole: "Department Head", label: "Releasing/Receiving Head" },
        { level: 2, approverRole: "HR Manager", label: "HR Manager Approval" },
      ],
    },
    {
      module: "Salary Adjustment",
      levels: [
        { level: 1, approverRole: "HR Manager", label: "HR Compensation Review" },
        { level: 2, approverRole: "Payroll Officer", label: "Finance Budget Verification" },
        { level: 3, approverRole: "Super Administrator", label: "Director Approval" },
      ],
    },
    {
      module: "Training Request",
      levels: [
        { level: 1, approverRole: "Department Head", label: "Department Approval" },
        { level: 2, approverRole: "Training Officer", label: "Training Budget & Scheduling" },
      ],
    },
    {
      module: "Employee Benefit",
      levels: [
        { level: 1, approverRole: "HR Officer", label: "Eligibility Verification" },
        { level: 2, approverRole: "HR Manager", label: "HR Approval" },
      ],
    },
    {
      module: "Disciplinary Case",
      levels: [
        { level: 1, approverRole: "HR Manager", label: "HR Investigation Review" },
        { level: 2, approverRole: "Super Administrator", label: "Executive Determination" },
      ],
    },
    {
      module: "Resignation",
      levels: [
        { level: 1, approverRole: "Department Head", label: "Department Clearance" },
        { level: 2, approverRole: "HR Manager", label: "HR Exit Approval" },
      ],
    },
    {
      module: "Retirement",
      levels: [
        { level: 1, approverRole: "HR Manager", label: "HR Service Verification" },
        { level: 2, approverRole: "Payroll Officer", label: "Final Settlement Review" },
        { level: 3, approverRole: "Super Administrator", label: "Director Approval" },
      ],
    },
    {
      module: "Termination",
      levels: [
        { level: 1, approverRole: "HR Manager", label: "Compliance & Documentation Check" },
        { level: 2, approverRole: "Super Administrator", label: "Director Authorization" },
      ],
    },
  ];
  return modules.map((m) => ({
    id: `WF-${m.module.toUpperCase().replace(/[^A-Z0-9]+/g, "-")}`,
    module: m.module,
    active: true,
    levels: m.levels,
    requireRejectionReason: true,
    updatedBy: actorName,
    updatedByUid: actorUid,
    updatedAt: now,
  }));
}

/** Advances or rejects a multi-level approval request */
export function transitionApprovalRequest(params: {
  request: HrmApprovalRequestRecord;
  config?: HrmWorkflowConfigRecord;
  decision: "Approved" | "Rejected";
  actorUid: string;
  actorName: string;
  actorRole: string;
  comment?: string;
}): HrmApprovalRequestRecord {
  const { request, decision } = params;
  if (request.status !== "Pending") {
    throw new Error(`Approval request is already ${request.status}.`);
  }
  if (decision === "Rejected" && (!params.comment || !params.comment.trim())) {
    throw new Error("Rejection reason is mandatory.");
  }
  const now = new Date().toISOString();
  const history = [
    ...request.history,
    {
      level: request.currentLevel,
      actorUid: params.actorUid,
      actorName: params.actorName,
      actorRole: params.actorRole,
      decision,
      comment: params.comment?.trim() || undefined,
      timestamp: now,
    },
  ];
  if (decision === "Rejected") {
    return {
      ...request,
      status: "Rejected",
      rejectionReason: params.comment?.trim(),
      history,
      updatedAt: now,
    };
  }
  const nextLevel = request.currentLevel + 1;
  if (nextLevel > request.totalLevels) {
    return {
      ...request,
      status: "Approved",
      history,
      updatedAt: now,
    };
  }
  const nextCfg = params.config?.levels.find((l) => l.level === nextLevel);
  return {
    ...request,
    currentLevel: nextLevel,
    currentApproverRole: nextCfg?.approverRole || request.currentApproverRole,
    delegatedToUid: undefined,
    delegatedToName: undefined,
    history,
    updatedAt: now,
  };
}

/**
 * Computes comprehensive Enterprise HR Analytics with date, department, and branch filters.
 */
export function computeEnterpriseHrAnalytics(params: {
  workers: Worker[];
  attendance: AttendanceRecord[];
  payrollRuns: HrmPayrollRunRecord[];
  exitCases: HrmExitCaseRecord[];
  lifecycleEvents: HrmLifecycleEventRecord[];
  evaluations: HrmPerformanceEvaluationRecord[];
  trainingPrograms: HrmTrainingProgramRecord[];
  benefitEnrollments: HrmBenefitEnrollmentRecord[];
  benefitClaims: HrmBenefitClaimRecord[];
  departmentFilter?: string;
  branchFilter?: string;
  dateFrom?: string;
  dateTo?: string;
}) {
  const dept = (params.departmentFilter || "").trim().toLowerCase();
  const branch = (params.branchFilter || "").trim().toLowerCase();
  const from = params.dateFrom || "";
  const to = params.dateTo || "";

  const matchesWorker = (w: Worker) => {
    if (dept && dept !== "all" && (w.department || "").toLowerCase() !== dept) return false;
    const wBranch = (w.assignedProject || w.currentSite || "").toLowerCase();
    if (branch && branch !== "all" && wBranch !== branch) return false;
    return true;
  };
  const matchesDate = (iso?: string) => {
    if (!iso) return true;
    const d = iso.slice(0, 10);
    if (from && d < from) return false;
    if (to && d > to) return false;
    return true;
  };

  const filteredWorkers = params.workers.filter(matchesWorker);
  const workerIds = new Set(filteredWorkers.map((w) => w.id));

  const totalEmployees = filteredWorkers.length;
  const activeEmployees = filteredWorkers.filter((w) => w.status === "Active").length;
  const newEmployees = filteredWorkers.filter((w) => matchesDate(w.joinedDate)).length;
  const filteredExits = params.exitCases.filter(
    (e) => (!dept || dept === "all" || e.department.toLowerCase() === dept) && matchesDate(e.lastWorkingDate)
  );
  const resignedEmployees = filteredExits.filter((e) => e.exitType === "Resignation").length;
  const retiredEmployees = filteredExits.filter((e) => e.exitType === "Retirement").length;
  const turnoverRatePercent =
    totalEmployees > 0 ? round2((filteredExits.length / totalEmployees) * 100) : 0;

  // Department-wise statistics
  const deptMap = new Map<string, { department: string; total: number; active: number; avgScoreSum: number; scoreCount: number }>();
  for (const w of filteredWorkers) {
    const key = w.department || "Unassigned";
    const row = deptMap.get(key) || { department: key, total: 0, active: 0, avgScoreSum: 0, scoreCount: 0 };
    row.total += 1;
    if (w.status === "Active") row.active += 1;
    deptMap.set(key, row);
  }
  const filteredEvals = params.evaluations.filter((ev) => workerIds.has(ev.workerId));
  for (const ev of filteredEvals) {
    const row = deptMap.get(ev.department || "Unassigned");
    if (row) {
      row.avgScoreSum += ev.finalScore;
      row.scoreCount += 1;
    }
  }
  const departmentStats = Array.from(deptMap.values()).map((r) => ({
    department: r.department,
    total: r.total,
    active: r.active,
    avgPerformance: r.scoreCount > 0 ? round2(r.avgScoreSum / r.scoreCount) : 0,
  }));

  // Attendance & absenteeism
  const filteredAtt = params.attendance.filter(
    (a) => workerIds.has(a.workerId) && matchesDate(a.date)
  );
  const presentCount = filteredAtt.filter((a) => a.status === "Present" || a.status === "Late").length;
  const absentCount = filteredAtt.filter((a) => a.status === "Absent").length;
  const lateCount = filteredAtt.filter((a) => a.status === "Late").length;
  const attendanceRatePercent =
    filteredAtt.length > 0 ? round2((presentCount / filteredAtt.length) * 100) : 0;
  const absenteeismRatePercent =
    filteredAtt.length > 0 ? round2((absentCount / filteredAtt.length) * 100) : 0;

  // Payroll & overtime cost analysis
  const payrollByPeriod: { period: string; gross: number; net: number; overtime: number }[] = [];
  let totalPayrollCost = 0;
  let totalOvertimeCost = 0;
  for (const run of params.payrollRuns) {
    if (from && run.payPeriod < from.slice(0, 7)) continue;
    if (to && run.payPeriod > to.slice(0, 7)) continue;
    const lines = (run.items || []).filter((li) => workerIds.has(li.workerId));
    const gross = round2(lines.reduce((s, li) => s + Number(li.grossEarnings || 0), 0));
    const net = round2(lines.reduce((s, li) => s + Number(li.netPay || 0), 0));
    const ot = round2(lines.reduce((s, li) => s + Number(li.overtimePay || 0), 0));
    totalPayrollCost += gross;
    totalOvertimeCost += ot;
    payrollByPeriod.push({ period: run.payPeriod, gross, net, overtime: ot });
  }
  payrollByPeriod.sort((a, b) => a.period.localeCompare(b.period));

  // Training effectiveness
  const filteredPrograms = params.trainingPrograms.filter(
    (p) => !dept || dept === "all" || p.department.toLowerCase() === dept
  );
  const totalTrainingBudget = round2(filteredPrograms.reduce((s, p) => s + Number(p.budgetAmount || 0), 0));
  const totalTrainingSpend = round2(filteredPrograms.reduce((s, p) => s + Number(p.actualCost || 0), 0));
  const allTrainEvals = filteredPrograms.flatMap((p) => p.evaluations || []);
  const avgTrainingRating =
    allTrainEvals.length > 0
      ? round2(allTrainEvals.reduce((s, e) => s + Number(e.rating || 0), 0) / allTrainEvals.length)
      : 0;

  // Performance analytics
  const avgPerformanceScore =
    filteredEvals.length > 0
      ? round2(filteredEvals.reduce((s, e) => s + Number(e.finalScore || 0), 0) / filteredEvals.length)
      : 0;

  // Benefits cost
  const activeBenefitMonthlyCost = round2(
    params.benefitEnrollments
      .filter((e) => e.status === "Active" && workerIds.has(e.workerId))
      .reduce((s, e) => s + Number(e.monthlyAmount || 0), 0)
  );
  const paidBenefitClaimsTotal = round2(
    params.benefitClaims
      .filter((c) => (c.status === "Approved" || c.status === "Paid") && workerIds.has(c.workerId))
      .reduce((s, c) => s + Number(c.approvedAmount ?? c.amount ?? 0), 0)
  );

  // Simple 6-month workforce headcount forecast based on net recent hires vs exits
  const netTrendPerMonth = Math.round((newEmployees - filteredExits.length) / 6);
  const workforceForecast = Array.from({ length: 6 }, (_, i) => ({
    month: `+${i + 1}M`,
    projectedHeadcount: Math.max(0, activeEmployees + netTrendPerMonth * (i + 1)),
  }));

  return {
    totalEmployees,
    activeEmployees,
    newEmployees,
    resignedEmployees,
    retiredEmployees,
    turnoverRatePercent,
    departmentStats,
    attendanceRatePercent,
    absenteeismRatePercent,
    presentCount,
    absentCount,
    lateCount,
    totalPayrollCost: round2(totalPayrollCost),
    totalOvertimeCost: round2(totalOvertimeCost),
    payrollByPeriod,
    totalTrainingBudget,
    totalTrainingSpend,
    avgTrainingRating,
    avgPerformanceScore,
    activeBenefitMonthlyCost,
    paidBenefitClaimsTotal,
    workforceForecast,
    pendingProbationsCount: params.lifecycleEvents.filter(
      (e) => e.eventType === "Probation Started" && e.approvalStatus !== "Completed"
    ).length,
  };
}

function round2(n: number): number {
  return Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;
}

// Re-export type helpers for convenience
export type {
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
  HrmPerformanceEvaluationRecord,
  HrmPerformanceTemplateRecord,
  HrmRoleAssignmentRecord,
  HrmSelfServiceRequestRecord,
  HrmSkillInventoryRecord,
  HrmTrainingNeedRecord,
  HrmTrainingProgramRecord,
  HrmWorkflowConfigRecord,
};

/**
 * Enterprise HRM Extension Types
 * Reuses existing Worker, ManpowerPlanRecord, RecruitmentRequestRecord, LeaveRequestRecord,
 * OvertimeRequestRecord, HrmPayrollRunRecord, HrmPayslipRecord, SalaryAdvanceLoanRecord,
 * EmployeeTransferRecord, AttendanceRecord, and UserRole without duplicating records.
 */

export type HrmEnterpriseRole =
  | "HR Manager"
  | "HR Officer"
  | "Recruitment Officer"
  | "Payroll Officer"
  | "Training Officer"
  | "Department Head"
  | "Supervisor"
  | "Employee"
  | "HR Auditor"
  | "Super Administrator";

export type HrmPermissionAction =
  | "view"
  | "create"
  | "edit"
  | "delete"
  | "approve"
  | "reject"
  | "export"
  | "manageSettings";

export type HrmModuleDomain =
  | "lifecycle"
  | "documents"
  | "medicalDocuments"
  | "performance"
  | "training"
  | "benefits"
  | "disciplinary"
  | "selfService"
  | "organization"
  | "exit"
  | "analytics"
  | "workflows"
  | "compliance"
  | "audit"
  | "aiAssistant"
  | "roles";

export interface HrmRoleAssignmentRecord {
  id: string; // matches Firebase Auth UID
  userId: string;
  userEmail?: string;
  userName?: string;
  baseRole: string;
  hrRole: HrmEnterpriseRole;
  departmentScope?: string;
  branchScope?: string;
  customActions?: Partial<Record<HrmPermissionAction, boolean>>;
  active: boolean;
  assignedBy: string;
  assignedByUid: string;
  createdAt: string;
  updatedAt: string;
}

// ============================================================
// 2. EMPLOYEE LIFECYCLE & EMPLOYMENT HISTORY
// ============================================================
export type HrmLifecycleEventType =
  | "Onboarding"
  | "Registration"
  | "Probation Started"
  | "Probation Evaluation"
  | "Confirmation"
  | "Contract Created"
  | "Contract Renewal"
  | "Promotion"
  | "Transfer"
  | "Status Change"
  | "Resignation"
  | "Retirement"
  | "Termination"
  | "Exit Completed";

export interface HrmLifecycleEventRecord {
  id: string;
  workerId: string; // References existing workers/{id}
  employeeId: string; // Display employee ID e.g. OVID-EMP-2026-0001
  employeeName: string;
  eventType: HrmLifecycleEventType;
  effectiveDate: string; // YYYY-MM-DD
  endDate?: string; // e.g., probation end date or contract end date
  previousDepartment?: string;
  newDepartment?: string;
  previousPosition?: string;
  newPosition?: string;
  previousBranch?: string;
  newBranch?: string;
  previousSalary?: number;
  newSalary?: number;
  previousStatus?: string;
  newStatus?: string;
  contractNumber?: string;
  contractType?: "Permanent" | "Fixed-Term" | "Probation" | "Project-Based" | "Daily Labour";
  probationScore?: number; // 0-100
  probationOutcome?: "Confirm" | "Extend" | "Terminate" | "Pending";
  checklistCompleted?: boolean;
  onboardingChecklist?: { item: string; done: boolean }[];
  notes?: string;
  approvalStatus: "Pending" | "Approved" | "Rejected" | "Completed";
  rejectionReason?: string;
  approvedBy?: string;
  approvedByUid?: string;
  approvedAt?: string;
  createdBy: string;
  createdByUid: string;
  createdAt: string;
  updatedAt: string;
}

// ============================================================
// 3. EMPLOYEE DOCUMENT MANAGEMENT
// ============================================================
export type HrmDocumentCategory =
  | "Personal Document"
  | "Educational Certificate"
  | "Experience Certificate"
  | "Employment Contract"
  | "Appointment Letter"
  | "Promotion Letter"
  | "Transfer Letter"
  | "Warning Letter"
  | "Medical Document"
  | "Clearance Document"
  | "Other";

export interface HrmDocumentVersionEntry {
  version: number;
  fileName: string;
  fileType: string;
  fileSizeBytes?: number;
  storagePath?: string;
  fileUrl?: string;
  uploadedBy: string;
  uploadedByUid: string;
  uploadedAt: string;
  changeNote?: string;
}

export interface HrmEmployeeDocumentRecord {
  id: string;
  workerId: string;
  employeeId: string;
  employeeName: string;
  workerUserId?: string; // Optional linked Firebase UID for employee self-service download
  category: HrmDocumentCategory;
  title: string;
  fileName: string;
  fileType: string; // e.g., application/pdf, image/png, image/jpeg
  fileSizeBytes?: number;
  storagePath?: string;
  fileUrl?: string; // Secure download URL (no raw >1MB base64 blobs stored in Firestore)
  restricted: boolean; // True automatically for Medical Document
  isMedical: boolean;
  issueDate?: string;
  expiryDate?: string;
  version: number;
  versionHistory: HrmDocumentVersionEntry[];
  approvalStatus: "Pending" | "Approved" | "Rejected";
  approvedBy?: string;
  approvedByUid?: string;
  approvedAt?: string;
  rejectionReason?: string;
  visibleToEmployee: boolean; // Only approved non-restricted docs can be downloaded in self-service
  notes?: string;
  createdBy: string;
  createdByUid: string;
  createdAt: string;
  updatedAt: string;
}

// ============================================================
// 4. PERFORMANCE MANAGEMENT
// ============================================================
export type HrmEvaluationCycle = "Monthly" | "Quarterly" | "Annual" | "Probation";

export interface HrmKpiCriterion {
  id: string;
  name: string;
  nameAm?: string;
  weightPercent: number; // Sum should equal 100
  targetDescription: string;
  maxScore: number;
}

export interface HrmPerformanceTemplateRecord {
  id: string;
  name: string;
  cycle: HrmEvaluationCycle;
  department?: string;
  jobGrade?: string;
  criteria: HrmKpiCriterion[];
  active: boolean;
  createdBy: string;
  createdByUid: string;
  createdAt: string;
  updatedAt: string;
}

export interface HrmKpiRecord {
  id: string;
  scope: "Department" | "Individual";
  department: string;
  workerId?: string;
  employeeId?: string;
  employeeName?: string;
  period: string; // e.g. 2026-Q1, 2026-12, 2026
  cycle: HrmEvaluationCycle;
  title: string;
  metricUnit: string;
  targetValue: number;
  actualValue: number;
  weightPercent: number;
  scorePercent: number; // calculated (actual/target)*100 capped
  status: "Draft" | "Active" | "Achieved" | "At Risk" | "Missed";
  createdBy: string;
  createdByUid: string;
  createdAt: string;
  updatedAt: string;
}

export interface HrmFeedback360Entry {
  reviewerUid: string;
  reviewerName: string;
  relationship: "Supervisor" | "Peer" | "Subordinate" | "Self";
  score: number; // 0-100
  comment: string;
  submittedAt: string;
}

export interface HrmPerformanceEvaluationRecord {
  id: string;
  workerId: string;
  employeeId: string;
  employeeName: string;
  workerUserId?: string;
  department: string;
  position?: string;
  branch?: string;
  templateId?: string;
  templateName?: string;
  cycle: HrmEvaluationCycle;
  period: string;
  scores: {
    criterionId: string;
    name: string;
    weightPercent: number;
    score: number; // 0-100
    comment?: string;
  }[];
  supervisorScore: number; // 0-100
  feedback360: HrmFeedback360Entry[];
  finalScore: number; // Weighted combined score 0-100
  ratingBand: "Outstanding" | "Exceeds Expectations" | "Meets Expectations" | "Needs Improvement" | "Unsatisfactory";
  supervisorComments?: string;
  employeeComments?: string;
  pipRequired: boolean;
  pipPlan?: string;
  pipTargetDate?: string;
  pipStatus?: "Not Required" | "Active" | "Completed" | "Escalated";
  status: "Draft" | "Pending Review" | "Approved" | "Acknowledged";
  evaluatedBy: string;
  evaluatedByUid: string;
  approvedBy?: string;
  approvedAt?: string;
  createdAt: string;
  updatedAt: string;
}

// ============================================================
// 5. TRAINING & DEVELOPMENT
// ============================================================
export interface HrmTrainingNeedRecord {
  id: string;
  workerId?: string;
  employeeId?: string;
  employeeName?: string;
  department: string;
  skillGap: string;
  priority: "Low" | "Medium" | "High" | "Critical";
  recommendedProgram: string;
  targetQuarter: string;
  estimatedCost: number;
  status: "Identified" | "Planned" | "Approved" | "Completed" | "Deferred";
  requestedBy: string;
  requestedByUid: string;
  createdAt: string;
  updatedAt: string;
}

export interface HrmTrainingProgramRecord {
  id: string;
  code: string;
  title: string;
  category: "Technical" | "Safety" | "Leadership" | "Compliance" | "Soft Skills" | "Digital / ERP";
  department: string;
  provider: string;
  trainerName?: string;
  location: string;
  startDate: string;
  endDate: string;
  durationHours: number;
  capacity: number;
  budgetAmount: number;
  actualCost: number;
  annualPlanYear: number;
  status: "Planned" | "Open" | "In Progress" | "Completed" | "Cancelled";
  enrolledWorkerIds: string[]; // capped <= 200
  attendedWorkerIds: string[]; // capped <= 200
  evaluations: {
    workerId: string;
    workerName: string;
    rating: number; // 1-5
    effectivenessScore?: number; // 0-100
    feedback: string;
    certificateIssued: boolean;
    certificateNo?: string;
    submittedAt: string;
  }[];
  createdBy: string;
  createdByUid: string;
  createdAt: string;
  updatedAt: string;
}

export interface HrmSkillInventoryRecord {
  id: string;
  workerId: string;
  employeeId: string;
  employeeName: string;
  department: string;
  skillName: string;
  proficiency: "Beginner" | "Intermediate" | "Advanced" | "Expert";
  certified: boolean;
  certificateName?: string;
  expiryDate?: string;
  careerGoal?: string;
  developmentActions?: string;
  targetRole?: string;
  targetDate?: string;
  updatedBy: string;
  updatedByUid: string;
  createdAt: string;
  updatedAt: string;
}

// ============================================================
// 6. BENEFITS & EMPLOYEE WELFARE
// ============================================================
export type HrmBenefitType =
  | "Medical"
  | "Insurance"
  | "Transportation Allowance"
  | "Housing Allowance"
  | "Meal Allowance"
  | "Welfare Program"
  | "Other Allowance";

export interface HrmBenefitPlanRecord {
  id: string;
  code: string;
  name: string;
  type: HrmBenefitType;
  monthlyAmount: number;
  employerSharePercent: number;
  employeeSharePercent: number;
  annualLimit?: number;
  taxable: boolean;
  payrollIntegrated: boolean;
  eligibilityEmploymentTypes: string[]; // e.g., ["Permanent", "Contract"]
  eligibilityMinTenureMonths: number;
  eligibilityGrades?: string[];
  description?: string;
  active: boolean;
  createdBy: string;
  createdByUid: string;
  createdAt: string;
  updatedAt: string;
}

export interface HrmBenefitEnrollmentRecord {
  id: string;
  planId: string;
  planName: string;
  benefitType: HrmBenefitType;
  workerId: string;
  employeeId: string;
  employeeName: string;
  workerUserId?: string;
  department: string;
  effectiveDate: string;
  endDate?: string;
  monthlyAmount: number;
  payrollIntegrated: boolean;
  status: "Pending" | "Active" | "Suspended" | "Ended";
  approvedBy?: string;
  approvedAt?: string;
  createdBy: string;
  createdByUid: string;
  createdAt: string;
  updatedAt: string;
}

export interface HrmBenefitClaimRecord {
  id: string;
  enrollmentId?: string;
  planId: string;
  planName: string;
  benefitType: HrmBenefitType;
  workerId: string;
  employeeId: string;
  employeeName: string;
  workerUserId?: string;
  department: string;
  claimDate: string;
  amount: number;
  approvedAmount?: number;
  reason: string;
  receiptRef?: string;
  status: "Pending" | "Approved" | "Rejected" | "Paid";
  rejectionReason?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  createdBy: string;
  createdByUid: string;
  createdAt: string;
  updatedAt: string;
}

// ============================================================
// 7. DISCIPLINARY & GRIEVANCE MANAGEMENT (STRICTLY CONFIDENTIAL)
// ============================================================
export type HrmCaseKind = "Grievance" | "Complaint" | "Disciplinary";
export type HrmCaseSeverity = "Low" | "Medium" | "High" | "Critical";

export interface HrmDisciplinaryCaseRecord {
  id: string;
  caseNumber: string;
  kind: HrmCaseKind;
  subjectWorkerId: string;
  subjectEmployeeId: string;
  subjectEmployeeName: string;
  subjectDepartment: string;
  reporterUid: string;
  reporterName: string;
  isAnonymous?: boolean;
  category: string;
  incidentDate: string;
  description: string;
  severity: HrmCaseSeverity;
  assignedInvestigatorUid?: string;
  assignedInvestigatorName?: string;
  investigationNotes?: string;
  warningLevel?: "None" | "Verbal Warning" | "First Written Warning" | "Final Written Warning" | "Suspension" | "Dismissal Recommendation";
  correctiveAction?: string;
  resolutionSummary?: string;
  resolutionDate?: string;
  confidential: boolean; // Always true by policy
  workflowStage: "Registered" | "Under Investigation" | "Pending Review" | "Pending Approval" | "Resolved" | "Closed" | "Rejected";
  approvalHistory: {
    actorUid: string;
    actorName: string;
    action: string;
    comment?: string;
    timestamp: string;
  }[];
  rejectionReason?: string;
  createdAt: string;
  updatedAt: string;
}

// ============================================================
// 8. EMPLOYEE SELF-SERVICE REQUESTS
// ============================================================
export interface HrmSelfServiceRequestRecord {
  id: string;
  workerId: string;
  employeeId: string;
  employeeName: string;
  userId: string; // Firebase Auth UID of requesting employee
  department: string;
  requestType:
    | "Profile Update"
    | "Document Request"
    | "Experience Letter"
    | "Employment Verification"
    | "Payroll Inquiry"
    | "General HR Request";
  subject: string;
  details: string;
  requestedChanges?: Record<string, string>;
  status: "Pending" | "In Review" | "Approved" | "Rejected" | "Completed";
  hrResponse?: string;
  rejectionReason?: string;
  handledBy?: string;
  handledByUid?: string;
  handledAt?: string;
  createdAt: string;
  updatedAt: string;
}

// ============================================================
// 9. ORGANIZATION & MANPOWER PLANNING
// ============================================================
export type HrmOrgUnitType = "Branch" | "Department" | "Division" | "Section";

export interface HrmOrgUnitRecord {
  id: string;
  code: string;
  name: string;
  nameAm?: string;
  type: HrmOrgUnitType;
  parentId?: string;
  parentName?: string;
  headWorkerId?: string;
  headName?: string;
  location?: string;
  active: boolean;
  createdBy: string;
  createdByUid: string;
  createdAt: string;
  updatedAt: string;
}

export interface HrmJobPositionRecord {
  id: string;
  code: string;
  title: string;
  department: string;
  branch?: string;
  division?: string;
  section?: string;
  jobGrade: string;
  minSalary?: number;
  maxSalary?: number;
  approvedEstablishment: number;
  filledCount: number;
  vacantCount: number;
  reportsToPositionId?: string;
  description: string;
  requiredSkills?: string;
  successionCandidateIds?: string[]; // capped <= 10
  active: boolean;
  createdBy: string;
  createdByUid: string;
  createdAt: string;
  updatedAt: string;
}

// ============================================================
// 10. EXIT & RETIREMENT MANAGEMENT
// ============================================================
export type HrmExitType = "Resignation" | "Retirement" | "Contract Expiration" | "Termination";

export interface HrmClearanceItem {
  id: string;
  department: "IT" | "Finance" | "Warehouse / Assets" | "Department Head" | "HR" | "Security";
  item: string;
  cleared: boolean;
  clearedBy?: string;
  clearedAt?: string;
  notes?: string;
}

export interface HrmExitCaseRecord {
  id: string;
  exitNo: string;
  workerId: string;
  employeeId: string;
  employeeName: string;
  workerUserId?: string;
  department: string;
  branch?: string;
  position?: string;
  exitType: HrmExitType;
  requestDate: string;
  lastWorkingDate: string;
  reason: string;
  yearsOfService: number;
  basicSalaryAtExit: number;
  unusedAnnualLeaveDays: number;
  leaveEncashmentAmount: number;
  outstandingLoanBalance: number;
  assetDeductionAmount: number;
  severanceAmount: number; // Calculated using configurable compliance rule
  pendingSalaryAmount: number;
  finalNetSettlement: number;
  exitInterviewNotes?: string;
  exitInterviewRating?: number; // 1-5
  clearanceItems: HrmClearanceItem[];
  assetsReturned: boolean;
  loansSettled: boolean;
  financeSettled: boolean;
  experienceLetterIssued: boolean;
  experienceLetterNo?: string;
  workflowStage: "Submitted" | "Pending Clearance" | "Pending Settlement" | "Pending Approval" | "Completed" | "Rejected";
  rejectionReason?: string;
  approvedBy?: string;
  approvedByUid?: string;
  approvedAt?: string;
  createdBy: string;
  createdByUid: string;
  createdAt: string;
  updatedAt: string;
}

// ============================================================
// 12. CONFIGURABLE MULTI-LEVEL APPROVAL WORKFLOWS
// ============================================================
export type HrmWorkflowModule =
  | "Recruitment"
  | "Employee Registration"
  | "Leave Request"
  | "Overtime Request"
  | "Payroll"
  | "Salary Adjustment"
  | "Promotion"
  | "Transfer"
  | "Training Request"
  | "Employee Benefit"
  | "Disciplinary Case"
  | "Resignation"
  | "Retirement"
  | "Termination";

export interface HrmWorkflowLevelConfig {
  level: number;
  approverRole: HrmEnterpriseRole | string;
  label: string;
  slaHours?: number;
}

export interface HrmWorkflowConfigRecord {
  id: string;
  module: HrmWorkflowModule;
  active: boolean;
  levels: HrmWorkflowLevelConfig[];
  requireRejectionReason: boolean;
  updatedBy: string;
  updatedByUid: string;
  updatedAt: string;
}

export interface HrmApprovalRequestRecord {
  id: string;
  module: HrmWorkflowModule;
  referenceId: string;
  referenceNo?: string;
  title: string;
  workerId?: string;
  employeeName?: string;
  department?: string;
  requesterUid: string;
  requesterName: string;
  currentLevel: number;
  totalLevels: number;
  currentApproverRole: string;
  delegatedToUid?: string;
  delegatedToName?: string;
  status: "Pending" | "Approved" | "Rejected" | "Cancelled";
  rejectionReason?: string;
  history: {
    level: number;
    actorUid: string;
    actorName: string;
    actorRole: string;
    decision: "Submitted" | "Approved" | "Rejected" | "Delegated";
    comment?: string;
    timestamp: string;
  }[];
  createdAt: string;
  updatedAt: string;
}

// ============================================================
// 14. CONFIGURABLE ETHIOPIAN HR COMPLIANCE RULES
// ============================================================
export interface HrmComplianceHoliday {
  date: string; // YYYY-MM-DD
  name: string;
  nameAm?: string;
}

export interface HrmComplianceRuleRecord {
  id: string;
  ruleName: string;
  effectiveFrom: string; // YYYY-MM-DD
  effectiveTo?: string;
  verifiedForProduction: boolean;
  legalVerificationNotes: string;
  workingHoursPerDay: number;
  workingHoursPerWeek: number;
  probationMaxDays: number;
  noticePeriodDays: number;
  retirementAgeYears: number;
  // Overtime multipliers
  otWeekdayMultiplier: number;
  otNightMultiplier: number;
  otRestDayMultiplier: number;
  otPublicHolidayMultiplier: number;
  // Leave entitlements (days)
  annualLeaveBaseDays: number;
  annualLeaveIncrementPerYears: number;
  sickLeavePaidDays: number;
  maternityLeaveDays: number;
  paternityLeaveDays: number;
  // Severance formula parameters (configurable, NOT hardcoded legal advice)
  severanceFirstYearDays: number;
  severanceAdditionalYearDays: number;
  severanceMaxMonthsCap: number;
  // Tax & Pension (mirrors/extends taxPensionConfigs)
  employeePensionPercent: number;
  employerPensionPercent: number;
  taxBrackets: {
    minAmount: number;
    maxAmount: number | null;
    ratePercent: number;
    deductionAmount: number;
  }[];
  publicHolidays: HrmComplianceHoliday[];
  active: boolean;
  updatedBy: string;
  updatedByUid: string;
  createdAt: string;
  updatedAt: string;
}

// ============================================================
// 21. HR AUDIT & SENSITIVE ACCESS LOGS
// ============================================================
export interface HrmAuditLogRecord {
  id: string;
  actorUid: string;
  actorName: string;
  actorRole: string;
  action: string;
  module: string;
  entityType: string;
  entityId: string;
  summary: string;
  severity: "INFO" | "WARNING" | "SENSITIVE";
  timestamp: string;
}

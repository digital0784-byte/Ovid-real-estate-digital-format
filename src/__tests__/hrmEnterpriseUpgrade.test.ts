import { describe, expect, it } from "vitest";
import { UserRole, type Worker } from "../types";
import {
  ALL_HRM_ENTERPRISE_ROLES,
  canPerformHrmAction,
  mapBaseRoleToHrmEnterpriseRole,
} from "../services/hrm/hrmPermissions";
import {
  buildDefaultEthiopianComplianceTemplate,
  calculateAnnualLeaveEntitlement,
  calculateConfigurableSeverance,
  calculateExitFinalSettlement,
  calculateOvertimePay,
  resolveActiveComplianceRule,
} from "../services/hrm/ethiopianCompliance";
import {
  buildDefaultWorkflowConfigs,
  calculateKpiScorePercent,
  calculatePerformanceScore,
  checkBenefitEligibility,
  classifyDocumentExpiration,
  computeEnterpriseHrAnalytics,
  computeWorkerPayrollBenefits,
  computeYearsOfService,
  transitionApprovalRequest,
  validateHrmDocumentFile,
} from "../services/hrm/hrmEnterpriseService";
import { canAccessHrmSubTab, hasTabAccess } from "../config/navigationAccess";

const sampleWorker: Worker = {
  id: "W-1",
  employeeId: "OVID-EMP-2026-0001",
  name: "Abebe Bikila",
  company: "OVID Real Estate",
  department: "Engineering",
  trade: "Site Engineer",
  position: "Senior Site Engineer",
  employmentType: "Permanent",
  basicMonthlySalary: 30000,
  joinedDate: "2022-01-01",
  assignedProject: "Bole Project",
  status: "Active",
  teamId: "T-1",
  leaveBalances: { annual: 10, sick: 25, maternityPaternity: 0, unpaidUsed: 0 },
};

describe("Enterprise HRM Upgrade — RBAC & Security", () => {
  it("supports all 10 enterprise HR roles and maps base roles accurately", () => {
    expect(ALL_HRM_ENTERPRISE_ROLES).toHaveLength(10);
    expect(mapBaseRoleToHrmEnterpriseRole(UserRole.HR_MANAGER)).toBe("HR Manager");
    expect(mapBaseRoleToHrmEnterpriseRole(UserRole.HR)).toBe("HR Officer");
    expect(mapBaseRoleToHrmEnterpriseRole(UserRole.FINANCE_MANAGER)).toBe("Payroll Officer");
    expect(mapBaseRoleToHrmEnterpriseRole(UserRole.AUDITOR)).toBe("HR Auditor");
    expect(mapBaseRoleToHrmEnterpriseRole(UserRole.EMPLOYEE)).toBe("Employee");
  });

  it("isolates restricted medical documents and confidential disciplinary cases from unauthorized roles", () => {
    expect(canPerformHrmAction({ baseRole: UserRole.HR_MANAGER, domain: "medicalDocuments", action: "view" })).toBe(true);
    expect(canPerformHrmAction({ baseRole: UserRole.EMPLOYEE, domain: "medicalDocuments", action: "view" })).toBe(false);
    expect(canPerformHrmAction({ baseRole: UserRole.AUDITOR, domain: "medicalDocuments", action: "view" })).toBe(false);
    expect(canPerformHrmAction({ baseRole: UserRole.SUPERVISOR, domain: "medicalDocuments", action: "view" })).toBe(false);

    expect(canPerformHrmAction({ baseRole: UserRole.HR_MANAGER, domain: "disciplinary", action: "approve" })).toBe(true);
    expect(canPerformHrmAction({ baseRole: UserRole.AUDITOR, domain: "disciplinary", action: "view" })).toBe(true);
    expect(canPerformHrmAction({ baseRole: UserRole.AUDITOR, domain: "disciplinary", action: "edit" })).toBe(false);
    expect(canPerformHrmAction({ baseRole: UserRole.EMPLOYEE, domain: "disciplinary", action: "view" })).toBe(false);
  });

  it("scopes employee and non-HR roles strictly to Self-Service and prevents admin HR tab access", () => {
    const selfServiceRoles = [
      UserRole.EMPLOYEE,
      UserRole.WORKER,
      UserRole.DRIVER,
      UserRole.STORE_MANAGER,
      UserRole.WAREHOUSE_MANAGER,
      UserRole.ACCOUNTANT,
      UserRole.SITE_ENGINEER,
      UserRole.SUPERVISOR,
      UserRole.HSE_OFFICER,
      UserRole.PROCUREMENT_OFFICER,
      UserRole.QR_CODE_SCANNER,
      UserRole.SYSTEM_OPERATOR,
    ];
    for (const role of selfServiceRoles) {
      expect(hasTabAccess(role, "hrmEnterprise")).toBe(true);
      expect(canAccessHrmSubTab(role, "self-service")).toBe(true);
      expect(canAccessHrmSubTab(role, "dashboard")).toBe(false);
      expect(canAccessHrmSubTab(role, "employees")).toBe(false);
      expect(canAccessHrmSubTab(role, "transfers-promotions")).toBe(false);
      expect(canAccessHrmSubTab(role, "payroll")).toBe(false);
      expect(canAccessHrmSubTab(role, "recruitment")).toBe(false);
      expect(canAccessHrmSubTab(role, "reports")).toBe(false);
      expect(canAccessHrmSubTab(role, "lifecycle-docs")).toBe(false);
      expect(canAccessHrmSubTab(role, "benefits-discipline")).toBe(false);
      expect(canAccessHrmSubTab(role, "workflows-compliance")).toBe(false);
      expect(canAccessHrmSubTab(role, "analytics-ai")).toBe(false);
    }
    expect(hasTabAccess("Pending", "hrmEnterprise")).toBe(false);
    expect(canAccessHrmSubTab(UserRole.HR_MANAGER, "transfers-promotions")).toBe(true);
    expect(canAccessHrmSubTab(UserRole.HR_MANAGER, "lifecycle-docs")).toBe(true);
    expect(canAccessHrmSubTab(UserRole.HR_MANAGER, "analytics-ai")).toBe(true);
  });
});

describe("Enterprise HRM Upgrade — Configurable Ethiopian Compliance", () => {
  it("resolves effective-dated rules cleanly and defaults safely", () => {
    const base = buildDefaultEthiopianComplianceTemplate("HR", "u1");
    const newer = { ...base, id: "ETH-2026", effectiveFrom: "2026-06-01", annualLeaveBaseDays: 18 };
    expect(resolveActiveComplianceRule([base, newer], "2026-03-01").annualLeaveBaseDays).toBe(16);
    expect(resolveActiveComplianceRule([base, newer], "2026-07-01").annualLeaveBaseDays).toBe(18);
  });

  it("calculates annual leave, overtime, severance, and final exit settlement accurately", () => {
    const rule = buildDefaultEthiopianComplianceTemplate();
    expect(calculateAnnualLeaveEntitlement(1, rule)).toBe(16);
    expect(calculateAnnualLeaveEntitlement(5, rule)).toBe(18);

    const otHoliday = calculateOvertimePay({ basicMonthlySalary: 20800, hours: 10, type: "publicHoliday", rule });
    expect(otHoliday).toBeGreaterThan(0);

    // Resignation returns 0 statutory severance; termination uses formula capped at max months
    expect(calculateConfigurableSeverance({ basicMonthlySalary: 30000, yearsOfService: 4, exitType: "Resignation", rule })).toBe(0);
    expect(calculateConfigurableSeverance({ basicMonthlySalary: 30000, yearsOfService: 4, exitType: "Termination", rule })).toBe(60000);

    const settlement = calculateExitFinalSettlement({
      basicMonthlySalary: 30000,
      yearsOfService: 4,
      unusedAnnualLeaveDays: 10,
      pendingSalaryAmount: 15000,
      outstandingLoanBalance: 5000,
      assetDeductionAmount: 1000,
      exitType: "Termination",
      rule,
    });
    expect(settlement.leaveEncashmentAmount).toBe(10000);
    expect(settlement.severanceAmount).toBe(60000);
    expect(settlement.finalNetSettlement).toBe(79000);
  });
});

describe("Enterprise HRM Upgrade — Lifecycle, Docs, Performance, Benefits, Workflows & Analytics", () => {
  it("validates uploaded document formats and size limits, and classifies expiry alerts", () => {
    expect(validateHrmDocumentFile({ name: "contract.pdf", type: "application/pdf", size: 500000 })).toBeNull();
    expect(validateHrmDocumentFile({ name: "malware.exe", type: "application/x-msdownload", size: 100 })).not.toBeNull();
    expect(validateHrmDocumentFile({ name: "huge.pdf", type: "application/pdf", size: 20 * 1024 * 1024 })).not.toBeNull();

    expect(classifyDocumentExpiration("2026-01-01", "2026-02-01")).toBe("Expired");
    expect(classifyDocumentExpiration("2026-02-15", "2026-02-01")).toBe("Expiring Soon");
    expect(classifyDocumentExpiration("2027-01-01", "2026-02-01")).toBe("Valid");
  });

  it("calculates weighted performance scores, 360 feedback, PIP trigger, and KPI score", () => {
    const high = calculatePerformanceScore({
      scores: [{ weightPercent: 50, score: 92 }, { weightPercent: 50, score: 88 }],
      feedback360Scores: [90, 94],
      feedback360WeightPercent: 20,
    });
    expect(high.supervisorScore).toBe(90);
    expect(high.finalScore).toBe(90.4);
    expect(high.ratingBand).toBe("Outstanding");
    expect(high.pipRequired).toBe(false);

    const low = calculatePerformanceScore({ scores: [{ weightPercent: 100, score: 50 }] });
    expect(low.pipRequired).toBe(true);
    expect(low.ratingBand).toBe("Unsatisfactory");
    expect(calculateKpiScorePercent(100, 85)).toBe(85);
  });

  it("enforces benefit eligibility and computes payroll-eligible allowance totals", () => {
    const plan = {
      id: "P-1",
      code: "BEN-001",
      name: "Transport Allowance",
      type: "Transportation Allowance" as const,
      monthlyAmount: 2500,
      employerSharePercent: 100,
      employeeSharePercent: 0,
      taxable: false,
      payrollIntegrated: true,
      eligibilityEmploymentTypes: ["Permanent"],
      eligibilityMinTenureMonths: 6,
      active: true,
      createdBy: "HR",
      createdByUid: "u1",
      createdAt: "",
      updatedAt: "",
    };
    expect(checkBenefitEligibility({ worker: sampleWorker, plan, asOfDate: "2026-01-01" }).eligible).toBe(true);
    expect(checkBenefitEligibility({ worker: { ...sampleWorker, employmentType: "Daily Labourer" }, plan }).eligible).toBe(false);

    const totals = computeWorkerPayrollBenefits({
      workerId: "W-1",
      enrollments: [
        { id: "E1", planId: "P-1", planName: "Transport", benefitType: "Transportation Allowance", workerId: "W-1", employeeId: "E-1", employeeName: "Abebe", department: "Engineering", effectiveDate: "2026-01-01", monthlyAmount: 2500, payrollIntegrated: true, status: "Active", createdBy: "HR", createdByUid: "u1", createdAt: "", updatedAt: "" },
        { id: "E2", planId: "P-2", planName: "Medical", benefitType: "Medical", workerId: "W-1", employeeId: "E-1", employeeName: "Abebe", department: "Engineering", effectiveDate: "2026-01-01", monthlyAmount: 5000, payrollIntegrated: false, status: "Active", createdBy: "HR", createdByUid: "u1", createdAt: "", updatedAt: "" },
      ],
    });
    expect(totals.totalAllowance).toBe(2500);
  });

  it("advances multi-level approval workflows and enforces mandatory rejection reasons", () => {
    const configs = buildDefaultWorkflowConfigs("Admin", "u0");
    const promoCfg = configs.find((c) => c.module === "Promotion")!;
    const req = {
      id: "APR-1",
      module: "Promotion" as const,
      referenceId: "LC-1",
      title: "Promote Abebe",
      requesterUid: "u1",
      requesterName: "HR",
      currentLevel: 1,
      totalLevels: promoCfg.levels.length,
      currentApproverRole: promoCfg.levels[0].approverRole,
      status: "Pending" as const,
      history: [],
      createdAt: "",
      updatedAt: "",
    };
    const l2 = transitionApprovalRequest({ request: req, config: promoCfg, decision: "Approved", actorUid: "u2", actorName: "Head", actorRole: "Department Head" });
    expect(l2.currentLevel).toBe(2);
    expect(l2.status).toBe("Pending");

    expect(() =>
      transitionApprovalRequest({ request: l2, config: promoCfg, decision: "Rejected", actorUid: "u3", actorName: "HR", actorRole: "HR Manager", comment: "" })
    ).toThrow(/mandatory/i);

    const rejected = transitionApprovalRequest({ request: l2, config: promoCfg, decision: "Rejected", actorUid: "u3", actorName: "HR", actorRole: "HR Manager", comment: "Incomplete evaluation" });
    expect(rejected.status).toBe("Rejected");
    expect(rejected.rejectionReason).toBe("Incomplete evaluation");
  });

  it("computes enterprise HR analytics and service tenure accurately", () => {
    expect(computeYearsOfService("2022-01-01", "2026-01-01")).toBeCloseTo(4, 1);
    const analytics = computeEnterpriseHrAnalytics({
      workers: [sampleWorker],
      attendance: [
        { id: "A1", workerId: "W-1", date: "2026-05-01", status: "Present", hoursWorked: 8, overtimeHours: 0, method: "Fingerprint" as any, project: "Bole Project", workerName: "Abebe", checkIn: "08:00" } as any,
        { id: "A2", workerId: "W-1", date: "2026-05-02", status: "Absent", hoursWorked: 0, overtimeHours: 0, method: "Manual Entry" as any, project: "Bole Project", workerName: "Abebe", checkIn: "" } as any,
      ],
      payrollRuns: [],
      exitCases: [],
      lifecycleEvents: [],
      evaluations: [],
      trainingPrograms: [],
      benefitEnrollments: [],
      benefitClaims: [],
      departmentFilter: "Engineering",
    });
    expect(analytics.totalEmployees).toBe(1);
    expect(analytics.attendanceRatePercent).toBe(50);
    expect(analytics.absenteeismRatePercent).toBe(50);
    expect(analytics.workforceForecast).toHaveLength(6);
  });
});

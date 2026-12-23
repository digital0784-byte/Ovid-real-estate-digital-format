import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { UserRole } from "../types";
import { TEMPORARILY_DISABLED_TABS } from "../config/features";
import { FINANCE_ERP_ALLOWED_ROLES } from "../config/financeAccess";
import {
  ALL_RAW_TABS,
  FORMWORK_ALLOWED_ROLES,
  NAVIGATION_SECTIONS,
  ENTERPRISE_OPERATIONS_SUBTABS,
  ENTERPRISE_PHASE2_SUBTABS,
  getVisibleAllTabs,
  buildTabPermissions,
  hasTabAccess,
  canAccessEnterpriseErpSubTab,
  getAllowedEnterpriseSubTabs,
  canAccessHrmSubTab,
  canAccessAttendanceSubTab,
  isSelfServiceOnlyHrmRole,
  HRM_MANAGEMENT_AND_AUDIT_ROLES,
  HrmNavigationSubTab,
  AttendanceSubTabId,
} from "../config/navigationAccess";
import { resolveBiometricMappingPermissions } from "../services/biometricMappingService";
import { resolveHrmPermissions } from "../services/hrmService";

function extractMatches(source: string, regex: RegExp): string[] {
  const results: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = regex.exec(source)) !== null) {
    if (match[1]) results.push(match[1]);
  }
  return results;
}

describe("Horizontal vs Vertical Navigation Role Parity", () => {
  const appPath = path.resolve(process.cwd(), "src/App.tsx");
  const appSource = fs.readFileSync(appPath, "utf8");

  it("NAVIGATION_SECTIONS covers every module in ALL_RAW_TABS with zero duplicates", () => {
    const sectionTabs = NAVIGATION_SECTIONS.flatMap((s) => [...s.tabIds]);
    expect(new Set(sectionTabs).size).toBe(sectionTabs.length);
    expect(new Set(sectionTabs)).toEqual(new Set(ALL_RAW_TABS));
  });

  it("keeps Horizontal Top Bar, Vertical Left Sidebar, and All Modules Modal on identical tab sets", () => {
    const horizontalStart = appSource.indexOf('{hasAccess("dashboard") && (');
    const sidebarStart = appSource.indexOf("{isSidebarOpen && (");
    const mainStart = appSource.indexOf("{/* MAIN VIEW CONTENT CONTAINER */}");
    const modalStart = appSource.indexOf("{showModulesMenu && (");
    const modalEnd = appSource.indexOf("Digital Construction ERP v4.0");

    expect(horizontalStart).toBeGreaterThan(-1);
    expect(sidebarStart).toBeGreaterThan(horizontalStart);
    expect(mainStart).toBeGreaterThan(sidebarStart);
    expect(modalStart).toBeGreaterThan(mainStart);
    expect(modalEnd).toBeGreaterThan(modalStart);

    const horizontalBlock = appSource.slice(horizontalStart, sidebarStart);
    const sidebarBlock = appSource.slice(sidebarStart, mainStart);
    const modalBlock = appSource.slice(modalStart, modalEnd);

    const horizontalTabs = extractMatches(horizontalBlock, /\{hasAccess\("([a-zA-Z0-9_]+)"\)\s*&&/g);
    const sidebarTabs = extractMatches(sidebarBlock, /\{\s*id:\s*"([a-zA-Z0-9_]+)"/g);
    const modalTabs = extractMatches(modalBlock, /\{hasAccess\("([a-zA-Z0-9_]+)"\)\s*&&/g);

    expect(horizontalTabs.length).toBe(ALL_RAW_TABS.length);
    expect(sidebarTabs.length).toBe(ALL_RAW_TABS.length);
    expect(modalTabs.length).toBe(ALL_RAW_TABS.length);

    expect(new Set(horizontalTabs)).toEqual(new Set(ALL_RAW_TABS));
    expect(new Set(sidebarTabs)).toEqual(new Set(ALL_RAW_TABS));
    expect(new Set(modalTabs)).toEqual(new Set(ALL_RAW_TABS));

    // Sidebar section arrays must strictly filter by hasAccess(item.id)
    const sidebarFilterMatches = sidebarBlock.match(/\.filter\(\s*item\s*=>\s*hasAccess\(item\.id\)\s*\)/g) || [];
    expect(sidebarFilterMatches.length).toBe(NAVIGATION_SECTIONS.length);
  });

  it("gates header notification bell with hasAccess('notificationCenter') and guards dashboard quick workflows", () => {
    expect(appSource).toContain('{hasAccess("notificationCenter") && (');
    const dashboardPath = path.resolve(process.cwd(), "src/components/Dashboard.tsx");
    const dashboardSource = fs.readFileSync(dashboardPath, "utf8");
    expect(dashboardSource).toContain("Authorized Workflows");
    expect(dashboardSource).toContain('hasAccess("admin")');
    expect(dashboardSource).toContain('hasAccess("predictions")');
    expect(dashboardSource).toContain('hasAccess("auditLog")');
    expect(dashboardSource).toContain('hasAccess("attendance")');
    expect(dashboardSource).toContain('hasAccess("performance")');
    expect(dashboardSource).toContain('hasAccess("planning")');
    expect(dashboardSource).toContain('hasAccess("progress")');
    expect(dashboardSource).toContain('hasAccess("safetyQuality")');
    expect(dashboardSource).toContain('hasAccess("formworkManagement")');
    expect(dashboardSource).toContain('hasAccess("warehouseSiteStore")');
  });

  it("fails closed for Pending, empty, null, undefined, or unknown roles across top-level and sub-tabs", () => {
    const invalidRoles: Array<string | null | undefined> = ["Pending", "", null, undefined, "Unknown Role"];
    for (const badRole of invalidRoles) {
      for (const tab of ALL_RAW_TABS) {
        expect(hasTabAccess(badRole, tab)).toBe(false);
      }
      for (const sub of [...ENTERPRISE_OPERATIONS_SUBTABS, ...ENTERPRISE_PHASE2_SUBTABS]) {
        expect(canAccessEnterpriseErpSubTab(badRole, sub)).toBe(false);
      }
      const hrmTabs: HrmNavigationSubTab[] = [
        "dashboard",
        "recruitment",
        "employees",
        "biometric-mapping",
        "attendance",
        "payroll",
        "reports",
      ];
      for (const sub of hrmTabs) {
        expect(canAccessHrmSubTab(badRole, sub)).toBe(false);
      }
      const attTabs: AttendanceSubTabId[] = [
        "daily_reports",
        "security_rbac",
        "directory",
        "register",
        "biometric_enrollment",
        "attendance_table",
        "performance_table",
        "clock_in",
        "overtime_reports",
        "break_exceptions",
        "smart_payroll",
      ];
      for (const sub of attTabs) {
        expect(canAccessAttendanceSubTab(badRole, sub)).toBe(false);
      }
    }
  });

  it("produces identical visible module lists for horizontal bar and vertical sidebar for every UserRole", () => {
    const allTabs = getVisibleAllTabs();
    const map = buildTabPermissions();

    for (const role of Object.values(UserRole)) {
      const horizontalAllowed = allTabs.filter((tab) => hasTabAccess(role, tab, map));
      const verticalAllowed = NAVIGATION_SECTIONS.flatMap((section) =>
        section.tabIds.filter((tab) => hasTabAccess(role, tab, map))
      );

      expect(new Set(horizontalAllowed)).toEqual(new Set(verticalAllowed));

      // Disabled tabs never appear
      for (const disabledTab of TEMPORARILY_DISABLED_TABS) {
        expect(horizontalAllowed).not.toContain(disabledTab);
      }

      // Finance ERP strictly 3 roles
      if (FINANCE_ERP_ALLOWED_ROLES.includes(role)) {
        expect(horizontalAllowed).toContain("financeErp");
      } else {
        expect(horizontalAllowed).not.toContain("financeErp");
      }

      // Formwork strictly restricted to FORMWORK_ALLOWED_ROLES (including Director & QR Code Scanner)
      if (FORMWORK_ALLOWED_ROLES.includes(role)) {
        expect(horizontalAllowed).toContain("formworkManagement");
      } else {
        expect(horizontalAllowed).not.toContain("formworkManagement");
      }

      // Biometric mapping obeys service permission
      expect(horizontalAllowed.includes("hrmBiometricMapping")).toBe(
        resolveBiometricMappingPermissions(role).canView
      );
    }
  });

  it("restricts EnterpriseErpHub horizontal sub-tabs strictly by role (including 3-role Cost Control & Admin tabs)", () => {
    const adminOnlyTabs = [
      "intelligence",
      "cloud",
      "apiIntegration",
      "disasterRecovery",
      "adminSettings",
      "flutterApps",
    ] as const;

    for (const role of Object.values(UserRole)) {
      const hasErp = hasTabAccess(role, "enterpriseErp");
      const opsAllowed = getAllowedEnterpriseSubTabs(role, "operations");
      const phase2Allowed = getAllowedEnterpriseSubTabs(role, "enterprise");

      if (!hasErp) {
        expect(opsAllowed).toEqual([]);
        expect(phase2Allowed).toEqual([]);
        continue;
      }

      // Cost Control enforces Finance ERP 3-role boundary
      expect(canAccessEnterpriseErpSubTab(role, "costs")).toBe(
        FINANCE_ERP_ALLOWED_ROLES.includes(role)
      );

      // System/Admin sub-tabs restricted to Super Admin, Director, Head Office
      const isFullAdmin =
        role === UserRole.SUPER_ADMIN ||
        role === UserRole.DIRECTOR ||
        role === UserRole.HEAD_OFFICE;
      for (const adminTab of adminOnlyTabs) {
        expect(canAccessEnterpriseErpSubTab(role, adminTab)).toBe(isFullAdmin);
      }
    }

    // Procurement Officer cannot see admin or safety/concrete/costs tabs inside Enterprise ERP
    expect(canAccessEnterpriseErpSubTab(UserRole.PROCUREMENT_OFFICER, "procurement")).toBe(true);
    expect(canAccessEnterpriseErpSubTab(UserRole.PROCUREMENT_OFFICER, "materials")).toBe(true);
    expect(canAccessEnterpriseErpSubTab(UserRole.PROCUREMENT_OFFICER, "costs")).toBe(false);
    expect(canAccessEnterpriseErpSubTab(UserRole.PROCUREMENT_OFFICER, "safety")).toBe(false);
    expect(canAccessEnterpriseErpSubTab(UserRole.PROCUREMENT_OFFICER, "adminSettings")).toBe(false);

    // Warehouse Manager sees materials/equipment/maintenance/assets, not costs or aiRisks
    expect(canAccessEnterpriseErpSubTab(UserRole.WAREHOUSE_MANAGER, "materials")).toBe(true);
    expect(canAccessEnterpriseErpSubTab(UserRole.WAREHOUSE_MANAGER, "maintenance")).toBe(true);
    expect(canAccessEnterpriseErpSubTab(UserRole.WAREHOUSE_MANAGER, "costs")).toBe(false);
    expect(canAccessEnterpriseErpSubTab(UserRole.WAREHOUSE_MANAGER, "aiRisks")).toBe(false);
  });

  it("restricts HRM horizontal sub-tabs strictly to Self-Service Portal for non-HR/non-management roles", () => {
    const adminAndHrSubTabs: HrmNavigationSubTab[] = [
      "dashboard",
      "attendance",
      "recruitment",
      "employees",
      "transfers-promotions",
      "reports",
      "payroll",
      "lifecycle-docs",
      "performance-training",
      "benefits-discipline",
      "org-exit",
      "workflows-compliance",
      "analytics-ai",
    ];

    for (const role of Object.values(UserRole)) {
      const hrmPerms = resolveHrmPermissions(role);
      const bioPerms = resolveBiometricMappingPermissions(role);
      const selfServiceOnly = isSelfServiceOnlyHrmRole(role);

      // Every valid system role can open hrmEnterprise and see their own Self-Service Portal
      expect(hasTabAccess(role, "hrmEnterprise")).toBe(true);
      expect(canAccessHrmSubTab(role, "self-service")).toBe(true);
      expect(canAccessHrmSubTab(role, "biometric-mapping")).toBe(bioPerms.canView);

      if (selfServiceOnly) {
        for (const sub of adminAndHrSubTabs) {
          expect(canAccessHrmSubTab(role, sub)).toBe(false);
        }
      } else {
        expect(HRM_MANAGEMENT_AND_AUDIT_ROLES.has(role)).toBe(true);
        expect(canAccessHrmSubTab(role, "dashboard")).toBe(true);
        expect(canAccessHrmSubTab(role, "attendance")).toBe(true);
        expect(canAccessHrmSubTab(role, "recruitment")).toBe(!hrmPerms.isEmployee);
        expect(canAccessHrmSubTab(role, "employees")).toBe(!hrmPerms.isEmployee);
        expect(canAccessHrmSubTab(role, "reports")).toBe(!hrmPerms.isEmployee);
        expect(canAccessHrmSubTab(role, "payroll")).toBe(
          hrmPerms.canViewPayrollAmounts || hrmPerms.isEmployee
        );
      }
    }

    // Worker / Employee self-service boundaries
    expect(canAccessHrmSubTab(UserRole.WORKER, "self-service")).toBe(true);
    expect(canAccessHrmSubTab(UserRole.WORKER, "dashboard")).toBe(false);
    expect(canAccessHrmSubTab(UserRole.WORKER, "recruitment")).toBe(false);
    expect(canAccessHrmSubTab(UserRole.WORKER, "employees")).toBe(false);
    expect(canAccessHrmSubTab(UserRole.WORKER, "reports")).toBe(false);
    expect(canAccessHrmSubTab(UserRole.WORKER, "biometric-mapping")).toBe(false);
    expect(canAccessHrmSubTab(UserRole.WORKER, "payroll")).toBe(false);

    // Section Head / Office Manager cannot access full payroll runs tab
    expect(canAccessHrmSubTab(UserRole.SECTION_HEAD, "payroll")).toBe(false);
    expect(canAccessHrmSubTab(UserRole.OFFICE_MANAGER, "payroll")).toBe(false);
  });

  it("restricts Attendance horizontal sub-tabs strictly by role", () => {
    // Worker / Employee / Driver / Assembler only get daily_reports, attendance_table, clock_in, break_exceptions
    for (const role of [UserRole.WORKER, UserRole.EMPLOYEE, UserRole.DRIVER, UserRole.ASSEMBLER]) {
      expect(canAccessAttendanceSubTab(role, "daily_reports")).toBe(true);
      expect(canAccessAttendanceSubTab(role, "attendance_table")).toBe(true);
      expect(canAccessAttendanceSubTab(role, "clock_in")).toBe(true);
      expect(canAccessAttendanceSubTab(role, "break_exceptions")).toBe(true);
      expect(canAccessAttendanceSubTab(role, "security_rbac")).toBe(false);
      expect(canAccessAttendanceSubTab(role, "smart_payroll")).toBe(false);
      expect(canAccessAttendanceSubTab(role, "directory")).toBe(false);
      expect(canAccessAttendanceSubTab(role, "overtime_reports")).toBe(false);
      expect(canAccessAttendanceSubTab(role, "register")).toBe(false);
      expect(canAccessAttendanceSubTab(role, "biometric_enrollment")).toBe(false);
      expect(canAccessAttendanceSubTab(role, "performance_table")).toBe(false);
    }

    // Time Keeper gets register, biometric_enrollment, security_rbac, but not smart_payroll
    expect(canAccessAttendanceSubTab(UserRole.TIME_KEEPER, "register")).toBe(true);
    expect(canAccessAttendanceSubTab(UserRole.TIME_KEEPER, "biometric_enrollment")).toBe(true);
    expect(canAccessAttendanceSubTab(UserRole.TIME_KEEPER, "security_rbac")).toBe(true);
    expect(canAccessAttendanceSubTab(UserRole.TIME_KEEPER, "smart_payroll")).toBe(false);

    // Finance Manager gets smart_payroll, not security_rbac or biometric_enrollment
    expect(canAccessAttendanceSubTab(UserRole.FINANCE_MANAGER, "smart_payroll")).toBe(true);
    expect(canAccessAttendanceSubTab(UserRole.FINANCE_MANAGER, "security_rbac")).toBe(false);
    expect(canAccessAttendanceSubTab(UserRole.FINANCE_MANAGER, "biometric_enrollment")).toBe(false);
  });

  it("grants Director access to Formwork, Panel Traceability, and every non-disabled tab while keeping Finance restricted", () => {
    const visibleTabs = getVisibleAllTabs();
    const map = buildTabPermissions();

    expect(hasTabAccess(UserRole.DIRECTOR, "formworkManagement", map)).toBe(true);
    expect(hasTabAccess(UserRole.DIRECTOR, "panelTraceability", map)).toBe(true);

    for (const tab of visibleTabs) {
      expect(hasTabAccess(UserRole.DIRECTOR, tab, map)).toBe(true);
    }

    for (const disabledTab of TEMPORARILY_DISABLED_TABS) {
      expect(hasTabAccess(UserRole.DIRECTOR, disabledTab, map)).toBe(false);
    }

    expect(hasTabAccess(UserRole.SITE_ENGINEER, "financeErp", map)).toBe(false);
    expect(hasTabAccess(UserRole.SUPERVISOR, "financeErp", map)).toBe(false);
    expect(hasTabAccess(UserRole.HR, "financeErp", map)).toBe(false);
    expect(hasTabAccess(UserRole.HR_MANAGER, "financeErp", map)).toBe(false);
    expect(hasTabAccess(UserRole.DIRECTOR, "financeErp", map)).toBe(true);
  });
});

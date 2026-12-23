import { UserRole } from "../types";
import { isTemporarilyDisabled, SIMULATIONS_ENABLED, SIMULATION_ONLY_TABS } from "./features";
import { FINANCE_ERP_ALLOWED_ROLES, canAccessFinanceErp } from "./financeAccess";
import { resolveBiometricMappingPermissions } from "../services/biometricMappingService";
import { resolveHrmPermissions } from "../services/hrmService";

export const ALL_RAW_TABS: readonly string[] = [
  "dashboard",
  "taskManagement",
  "firestoreExplorer",
  "notificationCenter",
  "customInputHub",
  "workerProfiles",
  "enterpriseErp",
  "procurementWorkflow",
  "financeErp",
  "hrmEnterprise",
  "hrmBiometricMapping",
  "attendance",
  "biometricBoard",
  "fingerprintBoard",
  "biometricKiosk",
  "planning",
  "progress",
  "performance",
  "safetyQuality",
  "predictions",
  "admin",
  "auditLog",
  "aiInspection",
  "headOfficeSync",
  "siteLayout",
  "cadDrawing",
  "projectDocs",
  "surveying",
  "formworkManagement",
  "panelTraceability",
  "securitySettings",
  "mobileApps",
  "launchReadiness",
  "subcontractorPortal",
  "siteStoreMovement",
  "warehouseSiteStore",
  "storeOwnerApp",
];

export const FORMWORK_ALLOWED_ROLES: readonly UserRole[] = [
  UserRole.SUPER_ADMIN,
  UserRole.DIRECTOR,
  UserRole.HEAD_OFFICE,
  UserRole.WAREHOUSE_MANAGER,
  UserRole.QR_CODE_SCANNER,
];

export type NavigationSectionKey =
  | "core"
  | "warehouseErp"
  | "engineeringSite"
  | "attendanceField"
  | "aiMobile";

export interface NavigationSectionMeta {
  key: NavigationSectionKey;
  tabIds: readonly string[];
}

/**
 * Canonical 5-section ordering shared across the Vertical Left Sidebar,
 * Horizontal Top Bar, and "All Modules" modal so all navigation surfaces
 * expose the exact same role-authorized module set.
 */
export const NAVIGATION_SECTIONS: readonly NavigationSectionMeta[] = [
  {
    key: "core",
    tabIds: [
      "dashboard",
      "taskManagement",
      "firestoreExplorer",
      "workerProfiles",
      "customInputHub",
      "notificationCenter",
      "admin",
      "securitySettings",
    ],
  },
  {
    key: "warehouseErp",
    tabIds: [
      "warehouseSiteStore",
      "storeOwnerApp",
      "siteStoreMovement",
      "enterpriseErp",
      "procurementWorkflow",
      "financeErp",
      "hrmEnterprise",
      "hrmBiometricMapping",
      "headOfficeSync",
      "auditLog",
    ],
  },
  {
    key: "engineeringSite",
    tabIds: [
      "formworkManagement",
      "panelTraceability",
      "projectDocs",
      "cadDrawing",
      "siteLayout",
      "surveying",
      "subcontractorPortal",
    ],
  },
  {
    key: "attendanceField",
    tabIds: [
      "attendance",
      "biometricKiosk",
      "fingerprintBoard",
      "biometricBoard",
      "planning",
      "progress",
    ],
  },
  {
    key: "aiMobile",
    tabIds: [
      "aiInspection",
      "predictions",
      "performance",
      "safetyQuality",
      "mobileApps",
      "launchReadiness",
    ],
  },
];

const VALID_USER_ROLES: ReadonlySet<string> = new Set(Object.values(UserRole));

export function getVisibleAllTabs(simulationsEnabled: boolean = SIMULATIONS_ENABLED): string[] {
  return (
    simulationsEnabled
      ? [...ALL_RAW_TABS]
      : ALL_RAW_TABS.filter((tab) => !SIMULATION_ONLY_TABS.has(tab))
  ).filter((tab) => !isTemporarilyDisabled(tab));
}

export function buildRawTabPermissions(allTabs: readonly string[]): Record<UserRole, string[]> {
  return {
    [UserRole.SUPER_ADMIN]: allTabs.filter((t) => t !== "financeErp"),
    [UserRole.SYSTEM_OPERATOR]: [
      "dashboard",
      "taskManagement",
      "firestoreExplorer",
      "auditLog",
      "securitySettings",
      "notificationCenter",
      "customInputHub",
      "headOfficeSync",
      "mobileApps",
      "launchReadiness",
      "predictions",
      "biometricBoard",
      "fingerprintBoard",
      "biometricKiosk",
      "siteLayout",
      "cadDrawing",
      "projectDocs",
      "panelTraceability",
      "siteStoreMovement",
    ],
    [UserRole.HEAD_OFFICE]: allTabs.filter((t) => t !== "financeErp"),
    [UserRole.DIRECTOR]: [...allTabs],
    [UserRole.OFFICE_AND_TECHNICAL_ENGINEERING]: [
      "dashboard",
      "taskManagement",
      "notificationCenter",
      "customInputHub",
      "hrmEnterprise",
      "warehouseSiteStore",
      "panelTraceability",
      "siteStoreMovement",
      "workerProfiles",
      "attendance",
      "planning",
      "progress",
      "performance",
      "safetyQuality",
      "aiInspection",
      "predictions",
      "siteLayout",
      "cadDrawing",
      "projectDocs",
      "surveying",
      "subcontractorPortal",
      "auditLog",
      "securitySettings",
      "mobileApps",
    ],
    [UserRole.OFFICE_MANAGER]: [
      "dashboard",
      "taskManagement",
      "notificationCenter",
      "customInputHub",
      "financeErp",
      "hrmEnterprise",
      "hrmBiometricMapping",
      "warehouseSiteStore",
      "workerProfiles",
      "attendance",
      "projectDocs",
      "auditLog",
      "securitySettings",
      "mobileApps",
    ],
    [UserRole.OPERATION_MANAGER]: [
      "dashboard",
      "taskManagement",
      "notificationCenter",
      "customInputHub",
      "hrmEnterprise",
      "hrmBiometricMapping",
      "enterpriseErp",
      "procurementWorkflow",
      "warehouseSiteStore",
      "workerProfiles",
      "attendance",
      "planning",
      "progress",
      "performance",
      "safetyQuality",
      "projectDocs",
      "subcontractorPortal",
      "auditLog",
      "securitySettings",
      "mobileApps",
    ],
    [UserRole.PROJECT_MANAGER]: allTabs.filter(
      (t) => t !== "formworkManagement" && t !== "storeOwnerApp" && t !== "financeErp"
    ),
    [UserRole.SITE_ENGINEER]: [
      "dashboard",
      "taskManagement",
      "notificationCenter",
      "customInputHub",
      "hrmBiometricMapping",
      "panelTraceability",
      "siteStoreMovement",
      "planning",
      "progress",
      "safetyQuality",
      "aiInspection",
      "predictions",
      "siteLayout",
      "cadDrawing",
      "projectDocs",
      "surveying",
      "subcontractorPortal",
      "securitySettings",
      "mobileApps",
    ],
    [UserRole.SUPERVISOR]: [
      "dashboard",
      "taskManagement",
      "notificationCenter",
      "customInputHub",
      "panelTraceability",
      "siteStoreMovement",
      "workerProfiles",
      "planning",
      "progress",
      "performance",
      "safetyQuality",
      "aiInspection",
      "siteLayout",
      "cadDrawing",
      "projectDocs",
      "surveying",
      "subcontractorPortal",
      "securitySettings",
      "mobileApps",
    ],
    [UserRole.TIME_KEEPER]: [
      "dashboard",
      "taskManagement",
      "notificationCenter",
      "customInputHub",
      "workerProfiles",
      "attendance",
      "biometricBoard",
      "fingerprintBoard",
      "biometricKiosk",
      "performance",
      "progress",
      "securitySettings",
      "mobileApps",
    ],
    [UserRole.TEAM_LEADER]: [
      "dashboard",
      "taskManagement",
      "notificationCenter",
      "customInputHub",
      "panelTraceability",
      "siteStoreMovement",
      "workerProfiles",
      "attendance",
      "fingerprintBoard",
      "progress",
      "safetyQuality",
      "siteLayout",
      "securitySettings",
      "mobileApps",
    ],
    [UserRole.GANG_CHIEF]: [
      "dashboard",
      "taskManagement",
      "notificationCenter",
      "customInputHub",
      "panelTraceability",
      "siteStoreMovement",
      "attendance",
      "fingerprintBoard",
      "progress",
      "safetyQuality",
      "siteLayout",
      "securitySettings",
      "mobileApps",
    ],
    [UserRole.ASSEMBLER]: [
      "dashboard",
      "taskManagement",
      "notificationCenter",
      "customInputHub",
      "attendance",
      "progress",
      "siteLayout",
      "securitySettings",
      "mobileApps",
    ],
    [UserRole.WAREHOUSE_MANAGER]: [
      "dashboard",
      "taskManagement",
      "notificationCenter",
      "customInputHub",
      "warehouseSiteStore",
      "panelTraceability",
      "siteStoreMovement",
      "formworkManagement",
      "enterpriseErp",
      "procurementWorkflow",
      "projectDocs",
      "securitySettings",
      "mobileApps",
      "launchReadiness",
    ],
    [UserRole.SITE_MANAGER]: [
      "dashboard",
      "taskManagement",
      "notificationCenter",
      "customInputHub",
      "storeOwnerApp",
      "warehouseSiteStore",
      "panelTraceability",
      "siteStoreMovement",
      "projectDocs",
      "securitySettings",
      "mobileApps",
    ],
    [UserRole.STORE_MANAGER]: [
      "storeOwnerApp",
      "warehouseSiteStore",
      "notificationCenter",
      "securitySettings",
    ],
    [UserRole.MATERIAL_HANDLING]: [
      "warehouseSiteStore",
      "notificationCenter",
      "securitySettings",
    ],
    [UserRole.GATE_SECURITY_OFFICER]: [
      "warehouseSiteStore",
      "notificationCenter",
      "securitySettings",
    ],
    [UserRole.EMPLOYEE]: [
      "dashboard",
      "taskManagement",
      "notificationCenter",
      "customInputHub",
      "hrmEnterprise",
      "workerProfiles",
      "attendance",
      "progress",
      "siteLayout",
      "securitySettings",
      "mobileApps",
    ],
    [UserRole.WORKER]: [
      "dashboard",
      "taskManagement",
      "notificationCenter",
      "customInputHub",
      "hrmEnterprise",
      "workerProfiles",
      "attendance",
      "progress",
      "siteLayout",
      "securitySettings",
      "mobileApps",
    ],
    [UserRole.HR]: [
      "dashboard",
      "taskManagement",
      "notificationCenter",
      "customInputHub",
      "hrmEnterprise",
      "hrmBiometricMapping",
      "workerProfiles",
      "attendance",
      "biometricBoard",
      "fingerprintBoard",
      "performance",
      "admin",
      "auditLog",
      "securitySettings",
      "mobileApps",
      "launchReadiness",
    ],
    [UserRole.HR_MANAGER]: [
      "dashboard",
      "taskManagement",
      "notificationCenter",
      "customInputHub",
      "hrmEnterprise",
      "hrmBiometricMapping",
      "workerProfiles",
      "attendance",
      "biometricBoard",
      "fingerprintBoard",
      "performance",
      "admin",
      "auditLog",
      "securitySettings",
      "mobileApps",
      "launchReadiness",
    ],
    [UserRole.FINANCE_MANAGER]: [
      "dashboard",
      "taskManagement",
      "notificationCenter",
      "customInputHub",
      "financeErp",
      "hrmEnterprise",
      "enterpriseErp",
      "procurementWorkflow",
      "warehouseSiteStore",
      "siteStoreMovement",
      "workerProfiles",
      "attendance",
      "auditLog",
      "subcontractorPortal",
      "headOfficeSync",
      "securitySettings",
      "mobileApps",
    ],
    [UserRole.ACCOUNTANT]: [
      "dashboard",
      "taskManagement",
      "notificationCenter",
      "customInputHub",
      "enterpriseErp",
      "auditLog",
      "securitySettings",
      "mobileApps",
    ],
    [UserRole.SECTION_HEAD]: [
      "dashboard",
      "taskManagement",
      "notificationCenter",
      "customInputHub",
      "hrmEnterprise",
      "hrmBiometricMapping",
      "warehouseSiteStore",
      "panelTraceability",
      "siteStoreMovement",
      "workerProfiles",
      "attendance",
      "planning",
      "progress",
      "performance",
      "safetyQuality",
      "siteLayout",
      "projectDocs",
      "subcontractorPortal",
      "securitySettings",
      "mobileApps",
    ],
    [UserRole.SURVEYOR]: [
      "dashboard",
      "taskManagement",
      "notificationCenter",
      "customInputHub",
      "siteLayout",
      "cadDrawing",
      "projectDocs",
      "surveying",
      "securitySettings",
      "mobileApps",
    ],
    [UserRole.HSE_OFFICER]: [
      "dashboard",
      "taskManagement",
      "notificationCenter",
      "customInputHub",
      "safetyQuality",
      "aiInspection",
      "workerProfiles",
      "attendance",
      "projectDocs",
      "securitySettings",
      "mobileApps",
    ],
    [UserRole.DRIVER]: [
      "dashboard",
      "taskManagement",
      "notificationCenter",
      "customInputHub",
      "attendance",
      "securitySettings",
      "mobileApps",
    ],
    [UserRole.AUDITOR]: [
      "dashboard",
      "taskManagement",
      "firestoreExplorer",
      "notificationCenter",
      "customInputHub",
      "warehouseSiteStore",
      "panelTraceability",
      "hrmEnterprise",
      "enterpriseErp",
      "procurementWorkflow",
      "siteStoreMovement",
      "auditLog",
      "workerProfiles",
      "attendance",
      "projectDocs",
      "securitySettings",
      "mobileApps",
    ],
    [UserRole.PROCUREMENT_OFFICER]: [
      "dashboard",
      "taskManagement",
      "notificationCenter",
      "procurementWorkflow",
      "enterpriseErp",
      "warehouseSiteStore",
      "auditLog",
      "securitySettings",
      "mobileApps",
    ],
    [UserRole.EVALUATION_COMMITTEE]: [
      "dashboard",
      "taskManagement",
      "notificationCenter",
      "procurementWorkflow",
      "enterpriseErp",
      "auditLog",
      "securitySettings",
      "mobileApps",
    ],
    [UserRole.QR_CODE_SCANNER]: [
      "dashboard",
      "formworkManagement",
      "panelTraceability",
      "taskManagement",
      "notificationCenter",
      "securitySettings",
      "mobileApps",
    ],
  };
}

export function buildTabPermissions(simulationsEnabled: boolean = SIMULATIONS_ENABLED): Record<UserRole, string[]> {
  const allTabs = getVisibleAllTabs(simulationsEnabled);
  const raw = buildRawTabPermissions(allTabs);

  return Object.fromEntries(
    Object.entries(raw).map(([role, tabs]) => {
      const typedRole = role as UserRole;
      const isAllowedFinance = FINANCE_ERP_ALLOWED_ROLES.includes(typedRole);
      const baseTabs = tabs.filter(
        (tab) => !isTemporarilyDisabled(tab) && (tab !== "financeErp" || isAllowedFinance)
      );
      if (isAllowedFinance && !baseTabs.includes("financeErp") && !isTemporarilyDisabled("financeErp")) {
        baseTabs.push("financeErp");
      }
      if (!baseTabs.includes("hrmEnterprise") && !isTemporarilyDisabled("hrmEnterprise")) {
        baseTabs.push("hrmEnterprise");
      }
      return [role, baseTabs];
    })
  ) as Record<UserRole, string[]>;
}

/**
 * Fail-closed role access predicate shared by Horizontal Top Bar,
 * Vertical Left Sidebar, "All Modules" modal, Dashboard quick links, and route guards.
 */
export function hasTabAccess(
  role: UserRole | string | null | undefined,
  tab: string,
  tabPermissionsMap?: Record<UserRole, string[]>,
  simulationsEnabled: boolean = SIMULATIONS_ENABLED
): boolean {
  if (!role || role === "Pending" || !VALID_USER_ROLES.has(role)) {
    return false;
  }
  if (tab === "financeErp") {
    return canAccessFinanceErp(role as UserRole);
  }
  if (isTemporarilyDisabled(tab)) {
    return false;
  }
  if (!simulationsEnabled && SIMULATION_ONLY_TABS.has(tab)) {
    return false;
  }
  if (tab === "formworkManagement") {
    return FORMWORK_ALLOWED_ROLES.includes(role as UserRole);
  }
  if (tab === "hrmBiometricMapping") {
    return resolveBiometricMappingPermissions(role).canView;
  }
  const map = tabPermissionsMap || buildTabPermissions(simulationsEnabled);
  const permissions = map[role as UserRole];
  if (permissions) {
    return permissions.includes(tab);
  }
  return false;
}

export type EnterpriseErpCategory = "operations" | "enterprise";

export const ENTERPRISE_OPERATIONS_SUBTABS = [
  "executive",
  "materials",
  "equipment",
  "procurement",
  "safety",
  "quality",
  "concrete",
  "documents",
  "communication",
  "feedback",
  "client",
  "twin",
  "intelligence",
  "cloud",
] as const;

export const ENTERPRISE_PHASE2_SUBTABS = [
  "siteDiary",
  "permits",
  "assets",
  "maintenance",
  "costs",
  "aiRisks",
  "environmental",
  "training",
  "peerPerformance",
  "multiProject",
  "biDashboard",
  "apiIntegration",
  "disasterRecovery",
  "adminSettings",
  "flutterApps",
] as const;

export type EnterpriseErpSubTabId =
  | (typeof ENTERPRISE_OPERATIONS_SUBTABS)[number]
  | (typeof ENTERPRISE_PHASE2_SUBTABS)[number];

const ENTERPRISE_FULL_ADMIN_ROLES: ReadonlySet<UserRole> = new Set([
  UserRole.SUPER_ADMIN,
  UserRole.DIRECTOR,
  UserRole.HEAD_OFFICE,
]);

const ENTERPRISE_SUBTAB_ROLES: Record<EnterpriseErpSubTabId, ReadonlySet<UserRole>> = {
  executive: new Set([
    UserRole.SUPER_ADMIN,
    UserRole.DIRECTOR,
    UserRole.HEAD_OFFICE,
    UserRole.OPERATION_MANAGER,
    UserRole.PROJECT_MANAGER,
    UserRole.WAREHOUSE_MANAGER,
    UserRole.FINANCE_MANAGER,
    UserRole.ACCOUNTANT,
    UserRole.AUDITOR,
    UserRole.PROCUREMENT_OFFICER,
    UserRole.EVALUATION_COMMITTEE,
  ]),
  materials: new Set([
    UserRole.SUPER_ADMIN,
    UserRole.DIRECTOR,
    UserRole.HEAD_OFFICE,
    UserRole.OPERATION_MANAGER,
    UserRole.PROJECT_MANAGER,
    UserRole.WAREHOUSE_MANAGER,
    UserRole.AUDITOR,
    UserRole.PROCUREMENT_OFFICER,
    UserRole.EVALUATION_COMMITTEE,
  ]),
  equipment: new Set([
    UserRole.SUPER_ADMIN,
    UserRole.DIRECTOR,
    UserRole.HEAD_OFFICE,
    UserRole.OPERATION_MANAGER,
    UserRole.PROJECT_MANAGER,
    UserRole.WAREHOUSE_MANAGER,
    UserRole.AUDITOR,
  ]),
  procurement: new Set([
    UserRole.SUPER_ADMIN,
    UserRole.DIRECTOR,
    UserRole.HEAD_OFFICE,
    UserRole.OPERATION_MANAGER,
    UserRole.PROJECT_MANAGER,
    UserRole.WAREHOUSE_MANAGER,
    UserRole.FINANCE_MANAGER,
    UserRole.ACCOUNTANT,
    UserRole.AUDITOR,
    UserRole.PROCUREMENT_OFFICER,
    UserRole.EVALUATION_COMMITTEE,
  ]),
  safety: new Set([
    UserRole.SUPER_ADMIN,
    UserRole.DIRECTOR,
    UserRole.HEAD_OFFICE,
    UserRole.OPERATION_MANAGER,
    UserRole.PROJECT_MANAGER,
    UserRole.AUDITOR,
  ]),
  quality: new Set([
    UserRole.SUPER_ADMIN,
    UserRole.DIRECTOR,
    UserRole.HEAD_OFFICE,
    UserRole.OPERATION_MANAGER,
    UserRole.PROJECT_MANAGER,
    UserRole.AUDITOR,
  ]),
  concrete: new Set([
    UserRole.SUPER_ADMIN,
    UserRole.DIRECTOR,
    UserRole.HEAD_OFFICE,
    UserRole.OPERATION_MANAGER,
    UserRole.PROJECT_MANAGER,
  ]),
  documents: new Set([
    UserRole.SUPER_ADMIN,
    UserRole.DIRECTOR,
    UserRole.HEAD_OFFICE,
    UserRole.OPERATION_MANAGER,
    UserRole.PROJECT_MANAGER,
    UserRole.WAREHOUSE_MANAGER,
    UserRole.FINANCE_MANAGER,
    UserRole.ACCOUNTANT,
    UserRole.AUDITOR,
    UserRole.PROCUREMENT_OFFICER,
    UserRole.EVALUATION_COMMITTEE,
  ]),
  communication: new Set([
    UserRole.SUPER_ADMIN,
    UserRole.DIRECTOR,
    UserRole.HEAD_OFFICE,
    UserRole.OPERATION_MANAGER,
    UserRole.PROJECT_MANAGER,
    UserRole.WAREHOUSE_MANAGER,
    UserRole.FINANCE_MANAGER,
    UserRole.ACCOUNTANT,
    UserRole.AUDITOR,
    UserRole.PROCUREMENT_OFFICER,
    UserRole.EVALUATION_COMMITTEE,
  ]),
  feedback: new Set([
    UserRole.SUPER_ADMIN,
    UserRole.DIRECTOR,
    UserRole.HEAD_OFFICE,
    UserRole.OPERATION_MANAGER,
    UserRole.PROJECT_MANAGER,
  ]),
  client: new Set([
    UserRole.SUPER_ADMIN,
    UserRole.DIRECTOR,
    UserRole.HEAD_OFFICE,
    UserRole.OPERATION_MANAGER,
    UserRole.PROJECT_MANAGER,
  ]),
  twin: new Set([
    UserRole.SUPER_ADMIN,
    UserRole.DIRECTOR,
    UserRole.HEAD_OFFICE,
    UserRole.OPERATION_MANAGER,
    UserRole.PROJECT_MANAGER,
  ]),
  intelligence: new Set([...ENTERPRISE_FULL_ADMIN_ROLES]),
  cloud: new Set([...ENTERPRISE_FULL_ADMIN_ROLES]),
  siteDiary: new Set([
    UserRole.SUPER_ADMIN,
    UserRole.DIRECTOR,
    UserRole.HEAD_OFFICE,
    UserRole.OPERATION_MANAGER,
    UserRole.PROJECT_MANAGER,
    UserRole.AUDITOR,
  ]),
  permits: new Set([
    UserRole.SUPER_ADMIN,
    UserRole.DIRECTOR,
    UserRole.HEAD_OFFICE,
    UserRole.OPERATION_MANAGER,
    UserRole.PROJECT_MANAGER,
    UserRole.AUDITOR,
  ]),
  assets: new Set([
    UserRole.SUPER_ADMIN,
    UserRole.DIRECTOR,
    UserRole.HEAD_OFFICE,
    UserRole.OPERATION_MANAGER,
    UserRole.PROJECT_MANAGER,
    UserRole.WAREHOUSE_MANAGER,
    UserRole.AUDITOR,
    UserRole.PROCUREMENT_OFFICER,
    UserRole.EVALUATION_COMMITTEE,
  ]),
  maintenance: new Set([
    UserRole.SUPER_ADMIN,
    UserRole.DIRECTOR,
    UserRole.HEAD_OFFICE,
    UserRole.OPERATION_MANAGER,
    UserRole.PROJECT_MANAGER,
    UserRole.WAREHOUSE_MANAGER,
    UserRole.AUDITOR,
  ]),
  // Cost Control writes & views cost tracking — enforce strict Finance ERP 3-role rule
  costs: new Set(FINANCE_ERP_ALLOWED_ROLES),
  aiRisks: new Set([
    UserRole.SUPER_ADMIN,
    UserRole.DIRECTOR,
    UserRole.HEAD_OFFICE,
    UserRole.OPERATION_MANAGER,
    UserRole.PROJECT_MANAGER,
    UserRole.AUDITOR,
  ]),
  environmental: new Set([
    UserRole.SUPER_ADMIN,
    UserRole.DIRECTOR,
    UserRole.HEAD_OFFICE,
    UserRole.OPERATION_MANAGER,
    UserRole.PROJECT_MANAGER,
    UserRole.AUDITOR,
  ]),
  training: new Set([
    UserRole.SUPER_ADMIN,
    UserRole.DIRECTOR,
    UserRole.HEAD_OFFICE,
    UserRole.OPERATION_MANAGER,
    UserRole.PROJECT_MANAGER,
  ]),
  peerPerformance: new Set([
    UserRole.SUPER_ADMIN,
    UserRole.DIRECTOR,
    UserRole.HEAD_OFFICE,
    UserRole.OPERATION_MANAGER,
    UserRole.PROJECT_MANAGER,
    UserRole.WAREHOUSE_MANAGER,
    UserRole.FINANCE_MANAGER,
  ]),
  multiProject: new Set([
    UserRole.SUPER_ADMIN,
    UserRole.DIRECTOR,
    UserRole.HEAD_OFFICE,
    UserRole.OPERATION_MANAGER,
    UserRole.PROJECT_MANAGER,
    UserRole.FINANCE_MANAGER,
    UserRole.AUDITOR,
    UserRole.PROCUREMENT_OFFICER,
    UserRole.EVALUATION_COMMITTEE,
  ]),
  biDashboard: new Set([
    UserRole.SUPER_ADMIN,
    UserRole.DIRECTOR,
    UserRole.HEAD_OFFICE,
    UserRole.OPERATION_MANAGER,
    UserRole.PROJECT_MANAGER,
    UserRole.FINANCE_MANAGER,
    UserRole.ACCOUNTANT,
    UserRole.AUDITOR,
  ]),
  apiIntegration: new Set([...ENTERPRISE_FULL_ADMIN_ROLES]),
  disasterRecovery: new Set([...ENTERPRISE_FULL_ADMIN_ROLES]),
  adminSettings: new Set([...ENTERPRISE_FULL_ADMIN_ROLES]),
  flutterApps: new Set([...ENTERPRISE_FULL_ADMIN_ROLES]),
};

export function canAccessEnterpriseErpSubTab(
  role: UserRole | string | null | undefined,
  subTabId: string
): boolean {
  if (!role || role === "Pending" || !VALID_USER_ROLES.has(role)) return false;
  if (!hasTabAccess(role, "enterpriseErp")) return false;
  if (subTabId === "costs") {
    return canAccessFinanceErp(role as UserRole);
  }
  const allowed = ENTERPRISE_SUBTAB_ROLES[subTabId as EnterpriseErpSubTabId];
  return allowed ? allowed.has(role as UserRole) : false;
}

export function getAllowedEnterpriseSubTabs(
  role: UserRole | string | null | undefined,
  category: EnterpriseErpCategory
): EnterpriseErpSubTabId[] {
  const pool =
    category === "operations" ? ENTERPRISE_OPERATIONS_SUBTABS : ENTERPRISE_PHASE2_SUBTABS;
  return pool.filter((id) => canAccessEnterpriseErpSubTab(role, id));
}

export type HrmNavigationSubTab =
  | "dashboard"
  | "recruitment"
  | "employees"
  | "transfers-promotions"
  | "biometric-mapping"
  | "attendance"
  | "payroll"
  | "reports"
  | "lifecycle-docs"
  | "performance-training"
  | "benefits-discipline"
  | "org-exit"
  | "workflows-compliance"
  | "self-service"
  | "analytics-ai";

/**
 * Roles that retain authorized HR, management, payroll, or audit HRM sub-tabs.
 * Every other valid system role (including Employee, Worker, and field/store/ops staff)
 * is strictly restricted to their own Employee Self-Service Portal inside hrmEnterprise.
 */
export const HRM_MANAGEMENT_AND_AUDIT_ROLES: ReadonlySet<UserRole> = new Set([
  UserRole.SUPER_ADMIN,
  UserRole.HEAD_OFFICE,
  UserRole.DIRECTOR,
  UserRole.HR_MANAGER,
  UserRole.HR,
  UserRole.FINANCE_MANAGER,
  UserRole.OPERATION_MANAGER,
  UserRole.OFFICE_MANAGER,
  UserRole.OFFICE_AND_TECHNICAL_ENGINEERING,
  UserRole.PROJECT_MANAGER,
  UserRole.SECTION_HEAD,
  UserRole.AUDITOR,
]);

export function isSelfServiceOnlyHrmRole(role: UserRole | string | null | undefined): boolean {
  if (!role || role === "Pending" || !VALID_USER_ROLES.has(role)) return true;
  return !HRM_MANAGEMENT_AND_AUDIT_ROLES.has(role as UserRole);
}

export function canAccessHrmSubTab(
  role: UserRole | string | null | undefined,
  subTab: HrmNavigationSubTab
): boolean {
  if (!role || role === "Pending" || !VALID_USER_ROLES.has(role)) return false;
  const perms = resolveHrmPermissions(role);
  const biometricPerms = resolveBiometricMappingPermissions(role);
  if (isSelfServiceOnlyHrmRole(role)) {
    if (subTab === "self-service") return true;
    // Preserve separate hrmBiometricMapping route access for roles explicitly allowed biometric viewing (e.g., Site Engineer, Supervisor)
    if (subTab === "biometric-mapping") return biometricPerms.canView;
    return false;
  }
  switch (subTab) {
    case "dashboard":
    case "attendance":
    case "self-service":
      return true;
    case "recruitment":
    case "employees":
    case "transfers-promotions":
    case "reports":
    case "lifecycle-docs":
    case "performance-training":
    case "benefits-discipline":
    case "org-exit":
    case "workflows-compliance":
    case "analytics-ai":
      return !perms.isEmployee;
    case "biometric-mapping":
      return biometricPerms.canView;
    case "payroll":
      return perms.canViewPayrollAmounts || perms.isEmployee;
    default:
      return false;
  }
}

export type AttendanceSubTabId =
  | "daily_reports"
  | "security_rbac"
  | "directory"
  | "register"
  | "biometric_enrollment"
  | "attendance_table"
  | "performance_table"
  | "clock_in"
  | "overtime_reports"
  | "break_exceptions"
  | "smart_payroll";

const ATTENDANCE_SECURITY_RBAC_ROLES: ReadonlySet<UserRole> = new Set([
  UserRole.SUPER_ADMIN,
  UserRole.HEAD_OFFICE,
  UserRole.DIRECTOR,
  UserRole.HR_MANAGER,
  UserRole.HR,
  UserRole.TIME_KEEPER,
]);

const ATTENDANCE_SELF_SERVICE_ONLY_ROLES: ReadonlySet<UserRole> = new Set([
  UserRole.WORKER,
  UserRole.EMPLOYEE,
  UserRole.DRIVER,
  UserRole.ASSEMBLER,
]);

const ATTENDANCE_PAYROLL_ROLES: ReadonlySet<UserRole> = new Set([
  UserRole.FINANCE_MANAGER,
  UserRole.DIRECTOR,
  UserRole.OFFICE_MANAGER,
  UserRole.HR_MANAGER,
  UserRole.HR,
  UserRole.HEAD_OFFICE,
  UserRole.SUPER_ADMIN,
]);

export function canAccessAttendanceSubTab(
  role: UserRole | string | null | undefined,
  subTab: AttendanceSubTabId
): boolean {
  if (!role || role === "Pending" || !VALID_USER_ROLES.has(role)) return false;
  const typedRole = role as UserRole;
  switch (subTab) {
    case "daily_reports":
    case "attendance_table":
    case "clock_in":
    case "break_exceptions":
      return true;
    case "performance_table":
    case "directory":
    case "overtime_reports":
      return !ATTENDANCE_SELF_SERVICE_ONLY_ROLES.has(typedRole);
    case "register":
    case "biometric_enrollment":
      return typedRole === UserRole.TIME_KEEPER || typedRole === UserRole.HEAD_OFFICE;
    case "security_rbac":
      return ATTENDANCE_SECURITY_RBAC_ROLES.has(typedRole);
    case "smart_payroll":
      return ATTENDANCE_PAYROLL_ROLES.has(typedRole);
    default:
      return false;
  }
}

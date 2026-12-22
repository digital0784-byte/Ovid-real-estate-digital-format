import {
  HrmEnterpriseRole,
  HrmModuleDomain,
  HrmPermissionAction,
  HrmRoleAssignmentRecord,
  UserRole,
} from "../../types";

export const ALL_HRM_ENTERPRISE_ROLES: readonly HrmEnterpriseRole[] = [
  "Super Administrator",
  "HR Manager",
  "HR Officer",
  "Recruitment Officer",
  "Payroll Officer",
  "Training Officer",
  "Department Head",
  "Supervisor",
  "Employee",
  "HR Auditor",
] as const;

export const ALL_HRM_PERMISSION_ACTIONS: readonly HrmPermissionAction[] = [
  "view",
  "create",
  "edit",
  "delete",
  "approve",
  "reject",
  "export",
  "manageSettings",
] as const;

const FULL: HrmPermissionAction[] = [...ALL_HRM_PERMISSION_ACTIONS];
const VIEW_EXPORT: HrmPermissionAction[] = ["view", "export"];
const VIEW_CREATE_EDIT: HrmPermissionAction[] = ["view", "create", "edit"];
const VIEW_CREATE_EDIT_EXPORT: HrmPermissionAction[] = ["view", "create", "edit", "export"];
const APPROVE_SET: HrmPermissionAction[] = ["view", "approve", "reject"];

/**
 * Granular RBAC Matrix for the 10 Enterprise HR roles across all HR domains.
 * Enforced in UI, server API routes, AND mirrored in firestore.rules.
 */
export const HRM_ROLE_PERMISSION_MATRIX: Record<
  HrmEnterpriseRole,
  Partial<Record<HrmModuleDomain, HrmPermissionAction[]>>
> = {
  "Super Administrator": {
    lifecycle: FULL,
    documents: FULL,
    medicalDocuments: ["view", "export"],
    performance: FULL,
    training: FULL,
    benefits: FULL,
    disciplinary: ["view", "approve", "reject", "export", "manageSettings"],
    selfService: ["view", "create"],
    organization: FULL,
    exit: FULL,
    analytics: FULL,
    workflows: FULL,
    compliance: FULL,
    audit: VIEW_EXPORT,
    aiAssistant: ["view", "create"],
    roles: FULL,
  },
  "HR Manager": {
    lifecycle: FULL,
    documents: FULL,
    medicalDocuments: ["view", "create", "edit", "approve", "reject", "export"],
    performance: FULL,
    training: FULL,
    benefits: FULL,
    disciplinary: FULL,
    selfService: ["view", "create", "approve", "reject"],
    organization: FULL,
    exit: FULL,
    analytics: VIEW_EXPORT,
    workflows: FULL,
    compliance: ["view", "create", "edit", "export", "manageSettings"],
    audit: VIEW_EXPORT,
    aiAssistant: ["view", "create"],
    roles: ["view", "create", "edit"],
  },
  "HR Officer": {
    lifecycle: VIEW_CREATE_EDIT_EXPORT,
    documents: VIEW_CREATE_EDIT_EXPORT,
    medicalDocuments: ["view", "create"],
    performance: VIEW_CREATE_EDIT,
    training: VIEW_CREATE_EDIT,
    benefits: VIEW_CREATE_EDIT,
    disciplinary: ["view", "create"],
    selfService: ["view", "create", "edit"],
    organization: VIEW_CREATE_EDIT,
    exit: VIEW_CREATE_EDIT,
    analytics: VIEW_EXPORT,
    workflows: ["view", "create"],
    compliance: ["view"],
    audit: ["view"],
    aiAssistant: ["view", "create"],
    roles: ["view"],
  },
  "Recruitment Officer": {
    lifecycle: ["view", "create", "edit"],
    documents: ["view", "create"],
    performance: [],
    training: ["view"],
    benefits: ["view"],
    disciplinary: [],
    selfService: ["view", "create"],
    organization: ["view"],
    exit: ["view"],
    analytics: ["view", "export"],
    workflows: ["view", "create"],
    compliance: ["view"],
    audit: [],
    aiAssistant: ["view", "create"],
    roles: [],
  },
  "Payroll Officer": {
    lifecycle: ["view"],
    documents: ["view"],
    performance: ["view"],
    training: [],
    benefits: ["view", "create", "edit", "approve", "export"],
    disciplinary: [],
    selfService: ["view", "create"],
    organization: ["view"],
    exit: ["view", "edit", "export"],
    analytics: VIEW_EXPORT,
    workflows: ["view", "approve", "reject"],
    compliance: ["view"],
    audit: ["view"],
    aiAssistant: ["view", "create"],
    roles: [],
  },
  "Training Officer": {
    lifecycle: ["view"],
    documents: ["view", "create"],
    performance: ["view"],
    training: FULL,
    benefits: [],
    disciplinary: [],
    selfService: ["view", "create"],
    organization: ["view"],
    exit: ["view"],
    analytics: VIEW_EXPORT,
    workflows: ["view", "create"],
    compliance: ["view"],
    audit: [],
    aiAssistant: ["view", "create"],
    roles: [],
  },
  "Department Head": {
    lifecycle: ["view", "approve", "reject"],
    documents: ["view"],
    performance: ["view", "create", "edit", "approve", "reject", "export"],
    training: ["view", "create", "approve", "reject"],
    benefits: ["view"],
    disciplinary: ["view", "create"],
    selfService: ["view", "create"],
    organization: ["view"],
    exit: ["view", "approve", "reject"],
    analytics: VIEW_EXPORT,
    workflows: APPROVE_SET,
    compliance: ["view"],
    audit: [],
    aiAssistant: ["view", "create"],
    roles: [],
  },
  Supervisor: {
    lifecycle: ["view"],
    documents: [],
    performance: ["view", "create", "edit"],
    training: ["view", "create"],
    benefits: [],
    disciplinary: ["view", "create"],
    selfService: ["view", "create"],
    organization: ["view"],
    exit: ["view"],
    analytics: ["view"],
    workflows: APPROVE_SET,
    compliance: ["view"],
    audit: [],
    aiAssistant: [],
    roles: [],
  },
  Employee: {
    lifecycle: [],
    documents: [],
    performance: [],
    training: [],
    benefits: [],
    disciplinary: [],
    selfService: ["view", "create"],
    organization: [],
    exit: ["create"],
    analytics: [],
    workflows: [],
    compliance: ["view"],
    audit: [],
    aiAssistant: [],
    roles: [],
  },
  "HR Auditor": {
    lifecycle: VIEW_EXPORT,
    documents: ["view", "export"],
    medicalDocuments: [],
    performance: VIEW_EXPORT,
    training: VIEW_EXPORT,
    benefits: VIEW_EXPORT,
    disciplinary: ["view", "export"],
    selfService: ["view", "create"],
    organization: VIEW_EXPORT,
    exit: VIEW_EXPORT,
    analytics: VIEW_EXPORT,
    workflows: VIEW_EXPORT,
    compliance: VIEW_EXPORT,
    audit: VIEW_EXPORT,
    aiAssistant: ["view", "create"],
    roles: ["view"],
  },
};

/**
 * Maps existing Ovid ERP UserRole values cleanly onto the 10 Enterprise HR roles
 * so existing accounts keep working immediately with zero disruption.
 */
export function mapBaseRoleToHrmEnterpriseRole(
  baseRole: UserRole | string | undefined | null,
  assignment?: Pick<HrmRoleAssignmentRecord, "hrRole" | "active"> | null
): HrmEnterpriseRole {
  if (assignment && assignment.active && assignment.hrRole) {
    return assignment.hrRole;
  }
  switch (baseRole) {
    case UserRole.SUPER_ADMIN:
    case UserRole.DIRECTOR:
    case UserRole.HEAD_OFFICE:
      return "Super Administrator";
    case UserRole.HR_MANAGER:
      return "HR Manager";
    case UserRole.HR:
      return "HR Officer";
    case UserRole.FINANCE_MANAGER:
    case UserRole.ACCOUNTANT:
      return "Payroll Officer";
    case UserRole.OPERATION_MANAGER:
    case UserRole.OFFICE_MANAGER:
    case UserRole.PROJECT_MANAGER:
    case UserRole.SECTION_HEAD:
    case UserRole.OFFICE_AND_TECHNICAL_ENGINEERING:
      return "Department Head";
    case UserRole.SUPERVISOR:
    case UserRole.SITE_ENGINEER:
    case UserRole.TEAM_LEADER:
    case UserRole.GANG_CHIEF:
      return "Supervisor";
    case UserRole.AUDITOR:
      return "HR Auditor";
    default:
      return "Employee";
  }
}

export function canPerformHrmAction(params: {
  baseRole: UserRole | string | undefined | null;
  hrAssignment?: HrmRoleAssignmentRecord | null;
  domain: HrmModuleDomain;
  action: HrmPermissionAction;
}): boolean {
  const hrRole = mapBaseRoleToHrmEnterpriseRole(params.baseRole, params.hrAssignment);
  if (params.hrAssignment?.active && params.hrAssignment.customActions) {
    const override = params.hrAssignment.customActions[params.action];
    if (override === false) return false;
  }
  const allowed = HRM_ROLE_PERMISSION_MATRIX[hrRole]?.[params.domain] || [];
  return allowed.includes(params.action);
}

export function getAllowedHrmActionsForDomain(
  baseRole: UserRole | string | undefined | null,
  domain: HrmModuleDomain,
  hrAssignment?: HrmRoleAssignmentRecord | null
): HrmPermissionAction[] {
  const hrRole = mapBaseRoleToHrmEnterpriseRole(baseRole, hrAssignment);
  return [...(HRM_ROLE_PERMISSION_MATRIX[hrRole]?.[domain] || [])];
}

import { UserRole } from "../types";

export const FINANCE_ERP_ALLOWED_ROLES: UserRole[] = [
  UserRole.FINANCE_MANAGER,
  UserRole.DIRECTOR,
  UserRole.OFFICE_MANAGER,
];

export const financeErpAllowedRoles: UserRole[] = FINANCE_ERP_ALLOWED_ROLES;

export const FINANCE_ERP_ROLES: ReadonlySet<string> = new Set(
  FINANCE_ERP_ALLOWED_ROLES.map((role) => String(role))
);

export function canAccessFinanceErp(role: UserRole | string | null | undefined): boolean {
  if (!role) return false;
  return FINANCE_ERP_ALLOWED_ROLES.includes(role as UserRole) || FINANCE_ERP_ROLES.has(String(role));
}

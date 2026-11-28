import { UserRole } from "../types";

export const financeErpAllowedRoles: UserRole[] = [
  UserRole.FINANCE_MANAGER,
  UserRole.DIRECTOR,
  UserRole.OFFICE_MANAGER,
];

export const FINANCE_ERP_ROLES: ReadonlySet<string> = new Set(
  financeErpAllowedRoles.map((role) => String(role))
);

export function canAccessFinanceErp(role: UserRole | string | null | undefined): boolean {
  if (!role) return false;
  return financeErpAllowedRoles.includes(role as UserRole) || FINANCE_ERP_ROLES.has(String(role));
}

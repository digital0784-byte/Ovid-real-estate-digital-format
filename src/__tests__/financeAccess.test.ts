import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { UserRole } from '../types';
import { FINANCE_ERP_ALLOWED_ROLES, canAccessFinanceErp } from '../config/financeAccess';
import { NotificationService } from '../services/notificationService';

describe('Finance ERP strict 3-role isolation', () => {
  beforeEach(() => {
    localStorage.clear();
    NotificationService.setActiveUserContext(null);
  });

  it('allows ONLY Finance Manager, Director, and Office Manager via canAccessFinanceErp', () => {
    const allowedSet = new Set<UserRole>([
      UserRole.FINANCE_MANAGER,
      UserRole.DIRECTOR,
      UserRole.OFFICE_MANAGER,
    ]);

    expect(new Set(FINANCE_ERP_ALLOWED_ROLES)).toEqual(allowedSet);

    for (const role of Object.values(UserRole)) {
      expect(canAccessFinanceErp(role)).toBe(allowedSet.has(role));
    }

    expect(canAccessFinanceErp(UserRole.SUPER_ADMIN)).toBe(false);
    expect(canAccessFinanceErp(UserRole.HEAD_OFFICE)).toBe(false);
    expect(canAccessFinanceErp(UserRole.PROJECT_MANAGER)).toBe(false);
    expect(canAccessFinanceErp(UserRole.ACCOUNTANT)).toBe(false);
    expect(canAccessFinanceErp(UserRole.AUDITOR)).toBe(false);
    expect(canAccessFinanceErp(UserRole.HR_MANAGER)).toBe(false);
    expect(canAccessFinanceErp(UserRole.HR)).toBe(false);
    expect(canAccessFinanceErp(UserRole.OPERATION_MANAGER)).toBe(false);
    expect(canAccessFinanceErp(null)).toBe(false);
    expect(canAccessFinanceErp(undefined)).toBe(false);
  });

  it('drops financeErp notifications and finance-category notifications for all disallowed roles including Super Admin', () => {
    const financeNotif = NotificationService.createNotification({
      title: 'Treasury Approval Pending',
      description: 'Cash disbursement awaits authorization.',
      category: 'Material Approval Notifications',
      priority: 'High',
      status: 'Unread',
      projectName: 'All Projects',
      targetRoles: [
        UserRole.SUPER_ADMIN,
        UserRole.DIRECTOR,
        UserRole.FINANCE_MANAGER,
        UserRole.PROJECT_MANAGER,
      ],
      actionTab: 'financeErp',
    });

    const financeCategoryNotif = NotificationService.createNotification({
      title: 'Budget Variance Triggered',
      description: 'Project cost variance threshold reached.',
      category: 'Finance Notifications',
      priority: 'Critical',
      status: 'Unread',
      projectName: 'All Projects',
      targetRoles: [
        UserRole.SUPER_ADMIN,
        UserRole.OFFICE_MANAGER,
        UserRole.ACCOUNTANT,
        UserRole.AUDITOR,
      ],
    });

    const superAdminVisible = NotificationService.getNotificationsForRoleAndProject(UserRole.SUPER_ADMIN);
    const directorVisible = NotificationService.getNotificationsForRoleAndProject(UserRole.DIRECTOR);
    const financeVisible = NotificationService.getNotificationsForRoleAndProject(UserRole.FINANCE_MANAGER);
    const projectMgrVisible = NotificationService.getNotificationsForRoleAndProject(UserRole.PROJECT_MANAGER);
    const officeMgrVisible = NotificationService.getNotificationsForRoleAndProject(UserRole.OFFICE_MANAGER);
    const accountantVisible = NotificationService.getNotificationsForRoleAndProject(UserRole.ACCOUNTANT);
    const auditorVisible = NotificationService.getNotificationsForRoleAndProject(UserRole.AUDITOR);

    expect(superAdminVisible.some((n) => n.id === financeNotif.id)).toBe(false);
    expect(projectMgrVisible.some((n) => n.id === financeNotif.id)).toBe(false);
    expect(directorVisible.some((n) => n.id === financeNotif.id)).toBe(true);
    expect(financeVisible.some((n) => n.id === financeNotif.id)).toBe(true);

    expect(superAdminVisible.some((n) => n.id === financeCategoryNotif.id)).toBe(false);
    expect(accountantVisible.some((n) => n.id === financeCategoryNotif.id)).toBe(false);
    expect(auditorVisible.some((n) => n.id === financeCategoryNotif.id)).toBe(false);
    expect(officeMgrVisible.some((n) => n.id === financeCategoryNotif.id)).toBe(true);
  });

  it('defines isFinanceErpRole in firestore.rules and removes non-finance roles from projectBudgets..financialYears', () => {
    const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
    const rulesContent = fs.readFileSync(rulesPath, 'utf-8');

    const fnMatch = rulesContent.match(/function\s+isFinanceErpRole\s*\(\)\s*\{[^}]*\}/);
    expect(fnMatch).not.toBeNull();
    const fnBody = fnMatch![0];
    expect(fnBody).toContain("'Finance Manager'");
    expect(fnBody).toContain("'Director'");
    expect(fnBody).toContain("'Directory'");
    expect(fnBody).toContain("'Office Manager'");

    const startIdx = rulesContent.indexOf('match /projectBudgets/{budgetId}');
    const endIdx = rulesContent.indexOf('// 21B. HUMAN RESOURCE MANAGEMENT');
    expect(startIdx).toBeGreaterThan(-1);
    expect(endIdx).toBeGreaterThan(startIdx);

    const section21Block = rulesContent.slice(startIdx, endIdx);
    expect(section21Block).not.toContain('isAuditor()');
    expect(section21Block).not.toContain('isProjectManager()');
    expect(section21Block).not.toContain('isAccountant()');
    expect(section21Block).not.toContain('isHRManager()');
    expect(section21Block).not.toContain('isProjectHead()');
    expect(section21Block).not.toContain('isWarehouseRole()');
    expect(section21Block).not.toContain('isOperationManager()');
  });

  it('enforces FINANCE_ERP_ROLES on server /api/finance/ai-analysis', () => {
    const serverPath = path.resolve(process.cwd(), 'server.ts');
    const serverContent = fs.readFileSync(serverPath, 'utf-8');
    expect(serverContent).toContain('FINANCE_ERP_ROLES = new Set(["Finance Manager", "Director", "Office Manager"])');
    expect(serverContent).toContain('error: "forbidden_role"');
  });
});

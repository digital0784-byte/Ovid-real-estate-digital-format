import type { HrmComplianceRuleRecord, LeaveRequestRecord, Worker } from "../../types";
import {
  buildDefaultEthiopianComplianceTemplate,
  calculateAnnualLeaveEntitlement,
} from "./ethiopianCompliance";
import { computeYearsOfService } from "./hrmEnterpriseService";

export interface MonthlyLeaveSlice {
  month: string; // YYYY-MM
  days: number;
}

export interface MonthlyLeaveUsage {
  month: string; // YYYY-MM
  approvedDays: number;
  pendingDays: number;
}

export interface AnnualLeaveSummary {
  year: number;
  yearsOfService: number;
  entitledDays: number;
  usedDays: number;
  pendingDays: number;
  remainingDays: number;
  availableAfterPending: number;
  utilizationPercent: number;
  status: "Healthy" | "Low" | "Exhausted";
  monthlyBreakdown: MonthlyLeaveUsage[];
  requests: LeaveRequestRecord[];
}

function parseUtcDate(dateStr: string | undefined | null): Date | null {
  if (!dateStr) return null;
  const m = String(dateStr).trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) {
    return null;
  }
  return dt;
}

function formatMonthUtc(dt: Date): string {
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`;
}

/**
 * Counts inclusive calendar days between two YYYY-MM-DD dates using UTC midnight
 * to avoid DST/timezone off-by-one errors. Returns 0 for invalid or reversed ranges.
 */
export function countLeaveDaysInclusive(startDate: string, endDate: string): number {
  const s = parseUtcDate(startDate);
  const e = parseUtcDate(endDate);
  if (!s || !e || e.getTime() < s.getTime()) return 0;
  return Math.round((e.getTime() - s.getTime()) / 86400000) + 1;
}

/**
 * Splits a leave request range across calendar months (supports single-day, 1-month,
 * 2-month, or arbitrary multi-month spans).
 */
export function splitLeaveDaysByMonth(
  startDate: string,
  endDate: string,
  filterYear?: number
): MonthlyLeaveSlice[] {
  const s = parseUtcDate(startDate);
  const e = parseUtcDate(endDate);
  if (!s || !e || e.getTime() < s.getTime()) return [];

  const slices = new Map<string, number>();
  const cursor = new Date(s.getTime());
  while (cursor.getTime() <= e.getTime()) {
    if (!filterYear || cursor.getUTCFullYear() === filterYear) {
      const key = formatMonthUtc(cursor);
      slices.set(key, (slices.get(key) || 0) + 1);
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return Array.from(slices.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, days]) => ({ month, days }));
}

function countLeaveDaysInYear(lv: LeaveRequestRecord, year: number): number {
  const slices = splitLeaveDaysByMonth(lv.startDate, lv.endDate, year);
  if (slices.length > 0) {
    return slices.reduce((sum, s) => sum + s.days, 0);
  }
  // Fallback if a legacy record has invalid dates but valid totalDays matching year
  if (String(lv.startDate || "").startsWith(String(year))) {
    return Math.max(0, Number(lv.totalDays || 0));
  }
  return 0;
}

/**
 * Computes an employee's live annual leave balance automatically from Approved
 * and Pending Annual Leave requests in Firestore — supporting split/incremental
 * leave usage over 1 month, 2 months, or longer periods.
 */
export function computeAnnualLeaveSummary(params: {
  worker: Partial<Worker> | null | undefined;
  workerUserId?: string;
  leaveRequests: LeaveRequestRecord[];
  year?: number;
  complianceRule?: HrmComplianceRuleRecord;
}): AnnualLeaveSummary {
  const year = params.year || new Date().getUTCFullYear();
  const currentYear = new Date().getUTCFullYear();
  const rule = params.complianceRule || buildDefaultEthiopianComplianceTemplate();
  const workerId = params.worker?.id;
  const workerUserId = params.workerUserId || params.worker?.userId;

  const asOfRef = `${year}-12-31`;
  const yearsOfService = params.worker?.joinedDate
    ? computeYearsOfService(params.worker.joinedDate, asOfRef)
    : 1;
  const statutoryEntitlement = calculateAnnualLeaveEntitlement(yearsOfService, rule);

  const matchingRequests = (params.leaveRequests || [])
    .filter((lv) => lv.leaveType === "Annual Leave")
    .filter((lv) => {
      if (workerId && lv.workerId === workerId) return true;
      if (workerUserId && lv.createdById === workerUserId && (!workerId || lv.workerId === workerUserId)) return true;
      return false;
    })
    .filter((lv) => {
      const startY = Number(String(lv.startDate || "").slice(0, 4));
      const endY = Number(String(lv.endDate || lv.startDate || "").slice(0, 4));
      if (!startY && !endY) return false;
      return startY <= year && endY >= year;
    })
    .sort((a, b) => (b.startDate || "").localeCompare(a.startDate || ""));

  let usedDays = 0;
  let pendingDays = 0;
  const monthMap = new Map<string, MonthlyLeaveUsage>();

  for (const lv of matchingRequests) {
    const isApproved = lv.status === "Approved";
    const isPending = String(lv.status || "").startsWith("Pending");
    if (!isApproved && !isPending) continue;

    const daysInYear = countLeaveDaysInYear(lv, year);
    if (isApproved) usedDays += daysInYear;
    if (isPending) pendingDays += daysInYear;

    const slices = splitLeaveDaysByMonth(lv.startDate, lv.endDate, year);
    for (const slice of slices) {
      const existing = monthMap.get(slice.month) || {
        month: slice.month,
        approvedDays: 0,
        pendingDays: 0,
      };
      if (isApproved) existing.approvedDays += slice.days;
      if (isPending) existing.pendingDays += slice.days;
      monthMap.set(slice.month, existing);
    }
  }

  // Backward compatibility: if HR manually granted a higher carryover balance on worker.leaveBalances.annual
  // for the current year, respect it without ever letting entitlement drop below statutory entitlement.
  const storedBalance =
    year === currentYear && params.worker?.leaveBalances?.annual != null
      ? Number(params.worker.leaveBalances.annual)
      : null;
  const entitledDays =
    storedBalance !== null && Number.isFinite(storedBalance) && storedBalance + usedDays > statutoryEntitlement
      ? Math.max(statutoryEntitlement, storedBalance + usedDays)
      : statutoryEntitlement;

  const remainingDays = Math.max(0, entitledDays - usedDays);
  const availableAfterPending = Math.max(0, entitledDays - usedDays - pendingDays);
  const utilizationPercent =
    entitledDays > 0 ? Math.min(100, Math.round((usedDays / entitledDays) * 100)) : 0;

  let status: AnnualLeaveSummary["status"] = "Healthy";
  if (remainingDays === 0) status = "Exhausted";
  else if (remainingDays <= Math.max(3, Math.floor(entitledDays * 0.25))) status = "Low";

  const monthlyBreakdown = Array.from(monthMap.values()).sort((a, b) =>
    a.month.localeCompare(b.month)
  );

  return {
    year,
    yearsOfService,
    entitledDays,
    usedDays,
    pendingDays,
    remainingDays,
    availableAfterPending,
    utilizationPercent,
    status,
    monthlyBreakdown,
    requests: matchingRequests,
  };
}

/**
 * Checks whether a candidate leave range overlaps an existing Approved or Pending
 * request for the same employee.
 */
export function detectOverlappingLeave(params: {
  startDate: string;
  endDate: string;
  workerId: string;
  existingRequests: LeaveRequestRecord[];
  ignoreRequestId?: string;
}): LeaveRequestRecord | null {
  const s = parseUtcDate(params.startDate);
  const e = parseUtcDate(params.endDate);
  if (!s || !e || e.getTime() < s.getTime()) return null;

  for (const lv of params.existingRequests || []) {
    if (params.ignoreRequestId && lv.id === params.ignoreRequestId) continue;
    if (lv.workerId !== params.workerId) continue;
    if (lv.status === "Rejected") continue;
    const ls = parseUtcDate(lv.startDate);
    const le = parseUtcDate(lv.endDate);
    if (!ls || !le) continue;
    if (s.getTime() <= le.getTime() && e.getTime() >= ls.getTime()) {
      return lv;
    }
  }
  return null;
}

/**
 * Generates an end date for quick split-leave presets (e.g. N days or 1/2/3 months).
 */
export function addCalendarDaysUtc(startDate: string, daysToAdd: number): string {
  const s = parseUtcDate(startDate);
  if (!s) return startDate;
  s.setUTCDate(s.getUTCDate() + daysToAdd);
  return `${s.getUTCFullYear()}-${String(s.getUTCMonth() + 1).padStart(2, "0")}-${String(
    s.getUTCDate()
  ).padStart(2, "0")}`;
}

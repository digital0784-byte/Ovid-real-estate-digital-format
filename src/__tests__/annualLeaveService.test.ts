import { describe, expect, it } from "vitest";
import type { LeaveRequestRecord, Worker } from "../types";
import {
  addCalendarDaysUtc,
  computeAnnualLeaveSummary,
  countLeaveDaysInclusive,
  detectOverlappingLeave,
  splitLeaveDaysByMonth,
} from "../services/hrm/annualLeaveService";
import { buildDefaultEthiopianComplianceTemplate } from "../services/hrm/ethiopianCompliance";

const sampleWorker: Worker = {
  id: "W-101",
  employeeId: "OVID-EMP-2026-0101",
  name: "Kebede Tadesse",
  company: "OVID Real Estate",
  department: "Engineering",
  trade: "Site Engineer",
  position: "Site Engineer",
  employmentType: "Permanent",
  basicMonthlySalary: 25000,
  joinedDate: "2023-01-01",
  assignedProject: "Bole Project",
  status: "Active",
  teamId: "T-1",
  leaveBalances: { annual: 10, sick: 20, maternityPaternity: 0, unpaidUsed: 0 },
};

function makeLeave(overrides: Partial<LeaveRequestRecord>): LeaveRequestRecord {
  return {
    id: overrides.id || "LVR-1",
    requestNo: overrides.requestNo || "LV-2026-001",
    employeeId: sampleWorker.employeeId || sampleWorker.id,
    workerId: sampleWorker.id,
    workerName: sampleWorker.name,
    project: "Bole Project",
    department: "Engineering",
    leaveType: "Annual Leave",
    startDate: "2026-01-05",
    endDate: "2026-01-09",
    totalDays: 5,
    reason: "Split annual leave",
    status: "Approved",
    createdById: "u-101",
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

describe("Annual Leave Incremental Tracking Service", () => {
  it("counts inclusive calendar days safely across month and leap-year boundaries", () => {
    expect(countLeaveDaysInclusive("2026-03-01", "2026-03-01")).toBe(1);
    expect(countLeaveDaysInclusive("2026-03-01", "2026-03-10")).toBe(10);
    expect(countLeaveDaysInclusive("2024-02-28", "2024-03-01")).toBe(3);
    expect(countLeaveDaysInclusive("2026-05-10", "2026-05-01")).toBe(0);
    expect(addCalendarDaysUtc("2026-03-28", 5)).toBe("2026-04-02");
  });

  it("splits multi-month leave spans accurately across calendar months", () => {
    const twoMonths = splitLeaveDaysByMonth("2026-03-25", "2026-04-05");
    expect(twoMonths).toEqual([
      { month: "2026-03", days: 7 },
      { month: "2026-04", days: 5 },
    ]);

    const threeMonths = splitLeaveDaysByMonth("2026-01-30", "2026-03-02");
    expect(threeMonths).toEqual([
      { month: "2026-01", days: 2 },
      { month: "2026-02", days: 28 },
      { month: "2026-03", days: 2 },
    ]);
  });

  it("automatically counts approved and pending annual leave days while ignoring rejected and sick leave", () => {
    const rule = buildDefaultEthiopianComplianceTemplate();
    const requests: LeaveRequestRecord[] = [
      // 5 days approved in Jan
      makeLeave({ id: "L1", startDate: "2026-01-10", endDate: "2026-01-14", totalDays: 5, status: "Approved" }),
      // 6 days approved split across Feb/Mar
      makeLeave({ id: "L2", startDate: "2026-02-26", endDate: "2026-03-03", totalDays: 6, status: "Approved" }),
      // 3 days pending in May
      makeLeave({ id: "L3", startDate: "2026-05-04", endDate: "2026-05-06", totalDays: 3, status: "Pending Section Head" }),
      // Rejected — must NOT count
      makeLeave({ id: "L4", startDate: "2026-06-01", endDate: "2026-06-05", totalDays: 5, status: "Rejected" }),
      // Sick leave — must NOT count toward annual leave
      makeLeave({ id: "L5", leaveType: "Sick Leave", startDate: "2026-07-01", endDate: "2026-07-03", totalDays: 3, status: "Approved" }),
    ];

    const summary = computeAnnualLeaveSummary({
      worker: { ...sampleWorker, leaveBalances: { annual: 6, sick: 20, maternityPaternity: 0, unpaidUsed: 0 } },
      leaveRequests: requests,
      year: 2026,
      complianceRule: rule,
    });

    // Joined 2023-01-01 -> ~4 years by 2026-12-31 -> 16 + floor((4-1)/2) = 17 days
    expect(summary.entitledDays).toBe(17);
    expect(summary.usedDays).toBe(11);
    expect(summary.pendingDays).toBe(3);
    expect(summary.remainingDays).toBe(6);
    expect(summary.availableAfterPending).toBe(3);
    expect(summary.monthlyBreakdown).toEqual([
      { month: "2026-01", approvedDays: 5, pendingDays: 0 },
      { month: "2026-02", approvedDays: 3, pendingDays: 0 },
      { month: "2026-03", approvedDays: 3, pendingDays: 0 },
      { month: "2026-05", approvedDays: 0, pendingDays: 3 },
    ]);
    expect(summary.status).toBe("Healthy");
  });

  it("detects overlapping non-rejected leave dates and allows rejected ranges to be re-requested", () => {
    const existing = [
      makeLeave({ id: "L1", startDate: "2026-04-10", endDate: "2026-04-15", status: "Approved" }),
      makeLeave({ id: "L2", startDate: "2026-05-01", endDate: "2026-05-05", status: "Rejected" }),
    ];
    expect(
      detectOverlappingLeave({ startDate: "2026-04-14", endDate: "2026-04-18", workerId: sampleWorker.id, existingRequests: existing })?.id
    ).toBe("L1");
    expect(
      detectOverlappingLeave({ startDate: "2026-05-02", endDate: "2026-05-04", workerId: sampleWorker.id, existingRequests: existing })
    ).toBeNull();
  });

  it("preserves manual carryover balance accurately without inflating entitlement on approval", () => {
    const rule = buildDefaultEthiopianComplianceTemplate();
    // Suppose HR manually granted 25 days carryover (stored = 25), and 5-day request is just approved (snapshot adjusted to 20)
    const approvedReq = makeLeave({ id: "L-APP", startDate: "2026-04-01", endDate: "2026-04-05", totalDays: 5, status: "Approved" });
    const summary = computeAnnualLeaveSummary({
      worker: { ...sampleWorker, leaveBalances: { annual: 20, sick: 20, maternityPaternity: 0, unpaidUsed: 0 } },
      leaveRequests: [approvedReq],
      year: 2026,
      complianceRule: rule,
    });
    expect(summary.entitledDays).toBe(25);
    expect(summary.usedDays).toBe(5);
    expect(summary.remainingDays).toBe(20);
  });
});

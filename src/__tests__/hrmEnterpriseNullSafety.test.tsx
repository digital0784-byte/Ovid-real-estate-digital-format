import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AttendanceRecord, UserRole, Worker } from "../types";

vi.mock("recharts", () => {
  const MockBox = ({ children }: { children?: React.ReactNode }) => <div>{children}</div>;
  return {
    ResponsiveContainer: MockBox,
    BarChart: MockBox,
    Bar: () => <div />,
    CartesianGrid: () => <div />,
    XAxis: () => <div />,
    YAxis: () => <div />,
    Tooltip: () => <div />,
    Legend: () => <div />,
  };
});

vi.mock("../services/db", () => {
  const noopUnsub = () => () => {};
  return {
    DbService: {
      getProjects: vi.fn().mockResolvedValue([{ id: "P-1", name: "Bole Heights" }]),
      subscribeFinancialAccounts: vi.fn((cb: any) => { cb([]); return () => {}; }),
      subscribeManpowerPlans: vi.fn((cb: any) => { cb([]); return () => {}; }),
      subscribeRecruitmentRequests: vi.fn((cb: any) => {
        cb([
          {
            id: "REC-PARTIAL",
            requestNo: "MRF-001",
            project: undefined,
            department: undefined,
            jobPosition: undefined,
            requestedCount: 2,
            status: "Pending",
            workflowStage: "Pending HR Manager",
            approvalHistory: [{ stage: "Section Head", decision: "Approved", actorName: "Test" }],
          },
        ]);
        return () => {};
      }),
      subscribeExcessRecruitmentRequests: vi.fn((cb: any) => {
        cb([
          {
            id: "EXC-1",
            project: undefined,
            jobPosition: undefined,
            requestedCount: 1,
            excessCount: 1,
            status: "Approved",
            directorDecisionAt: undefined,
          },
        ]);
        return () => {};
      }),
      subscribeEmployeeTransfers: vi.fn((cb: any) => { cb([]); return () => {}; }),
      subscribeTasks: vi.fn((cb: any) => { cb([]); return () => {}; }),
      subscribeUsers: vi.fn((cb: any) => { cb([]); return () => {}; }),
      subscribeAttendanceCorrections: vi.fn((cb: any) => { cb([]); return () => {}; }),
      subscribeAttendanceAuditLogs: vi.fn((cb: any) => { cb([{ id: "AL-1", action: "Update", workerName: undefined, date: undefined, timestamp: undefined }]); return () => {}; }),
      subscribeBiometricDevices: vi.fn((cb: any) => { cb([]); return () => {}; }),
      subscribeBiometricDeviceMappings: vi.fn((cb: any) => { cb([]); return () => {}; }),
      subscribeBiometricMappingAuditLogs: vi.fn((cb: any) => { cb([]); return () => {}; }),
      subscribeUnmappedBiometricEvents: vi.fn((cb: any) => { cb([]); return () => {}; }),
      subscribeWorkSchedules: vi.fn((cb: any) => {
        cb([{ id: "WS-1", project: undefined, department: undefined, shiftStartTime: "08:00", shiftEndTime: "17:00", restDays: [undefined] }]);
        return () => {};
      }),
      subscribeAttendanceDeductionPolicies: vi.fn((cb: any) => { cb([]); return () => {}; }),
      subscribeLeaveRequests: vi.fn((cb: any) => {
        cb([{ id: "LV-1", requestNo: "LV-001", workerId: "W-PARTIAL", workerName: undefined, status: undefined }]);
        return () => {};
      }),
      subscribeOvertimeRequests: vi.fn((cb: any) => {
        cb([{ id: "OT-1", requestNo: "OT-001", workerId: "W-PARTIAL", workerName: undefined, status: undefined, workDate: undefined }]);
        return () => {};
      }),
      subscribeSalaryAdvancesLoans: vi.fn((cb: any) => { cb([]); return () => {}; }),
      subscribeSalaryStructures: vi.fn((cb: any) => { cb([]); return () => {}; }),
      subscribeTaxPensionConfigs: vi.fn((cb: any) => { cb([{ id: "TX-1", updatedAt: undefined }]); return () => {}; }),
      subscribeHrmPayrollRuns: vi.fn((cb: any) => {
        cb([{ id: "PR-1", runNo: "RUN-1", payPeriod: "2026-12", workflowStage: undefined, items: undefined }]);
        return () => {};
      }),
      subscribeHrmPayslips: vi.fn((cb: any) => { cb([]); return () => {}; }),
      subscribeHrmPrivateProfiles: vi.fn((cb: any) => { cb([]); return () => {}; }),
      addAuditLog: noopUnsub,
    },
  };
});

import { HrmEnterpriseModule } from "../components/hrm/HrmEnterpriseModule";

describe("HrmEnterpriseModule Null-Safety Regression Tests", () => {
  it("renders dashboard, recruitment, employees, attendance, payroll, and reports without throwing TypeError on partial/undefined Firestore records", () => {
    const partialWorkers = [
      { id: "W-MISSING-NAME" } as unknown as Worker,
      { id: "W-NULL-NAME", name: undefined, department: undefined, status: "Active" } as unknown as Worker,
      { id: "W-FULLNAME", fullName: "Abebe Bikila", trade: "Formwork", status: "Active" } as unknown as Worker,
    ];

    const partialAttendance = [
      { id: "ATT-1", workerId: "W-MISSING-NAME", date: undefined, checkIn: undefined, checkOut: undefined, status: "Present" } as unknown as AttendanceRecord,
    ];

    expect(() =>
      render(
        <HrmEnterpriseModule
          isAmharic={false}
          currentUserRole={UserRole.HR_MANAGER}
          currentUserProfile={{ uid: "U-HR-1", displayName: "HR Manager" }}
          workers={partialWorkers}
          attendance={partialAttendance}
          onAddWorker={vi.fn()}
          onUpdateWorker={vi.fn()}
          onAddAttendance={vi.fn()}
          onNavigateToTab={vi.fn()}
          onLogAction={vi.fn()}
          initialSubTab="employees"
        />
      )
    ).not.toThrow();

    // Employees tab must fall back safely without calling undefined.slice()
    expect(screen.getAllByText("W-MISSING-NAME").length).toBeGreaterThan(0);
    expect(screen.getByText("Abebe Bikila")).toBeTruthy();

    // Filtering workers must not crash on missing name/position/department
    const searchInput = screen.getByPlaceholderText(/Search by Employee ID, Name/i);
    fireEvent.change(searchInput, { target: { value: "Abebe" } });
    expect(screen.getByText("Abebe Bikila")).toBeTruthy();
    fireEvent.change(searchInput, { target: { value: "" } });

    // Switch through all major sub-tabs to ensure none crash
    for (const label of [/Recruitment & Manpower/i, /Attendance, Shifts & Leave/i, /Ethiopian Payroll/i, /HRM Reports & Export/i, /HRM Dashboard/i]) {
      const btn = screen.queryByText(label);
      if (btn) {
        expect(() => fireEvent.click(btn)).not.toThrow();
      }
    }
  });
});

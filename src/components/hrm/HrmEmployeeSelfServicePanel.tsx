import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Award,
  Calendar,
  CalendarClock,
  FileText,
  Send,
  UserCheck,
  Wallet,
} from "lucide-react";
import type {
  AttendanceRecord,
  HrmComplianceRuleRecord,
  HrmEmployeeDocumentRecord,
  HrmPayslipRecord,
  HrmPerformanceEvaluationRecord,
  HrmSelfServiceRequestRecord,
  HrmTrainingProgramRecord,
  LeaveRequestRecord,
  OvertimeRequestRecord,
  Worker,
} from "../../types";
import { DbService } from "../../services/db";
import {
  HRM_COLLECTIONS,
  createHrmInAppNotification,
  sanitizeDocId,
  saveHrmRecord,
} from "../../services/hrm/hrmEnterpriseService";
import {
  addCalendarDaysUtc,
  computeAnnualLeaveSummary,
  countLeaveDaysInclusive,
  detectOverlappingLeave,
  splitLeaveDaysByMonth,
} from "../../services/hrm/annualLeaveService";

interface Props {
  isAmharic?: boolean;
  actorUid: string;
  actorName: string;
  actorEmail?: string;
  workers: Worker[];
  attendance: AttendanceRecord[];
  leaveRequests: LeaveRequestRecord[];
  overtimeRequests: OvertimeRequestRecord[];
  payslips: HrmPayslipRecord[];
  documents: HrmEmployeeDocumentRecord[];
  evaluations: HrmPerformanceEvaluationRecord[];
  trainingPrograms: HrmTrainingProgramRecord[];
  selfServiceRequests: HrmSelfServiceRequestRecord[];
  complianceRule?: HrmComplianceRuleRecord;
  onNotify: (type: "success" | "error" | "info", text: string) => void;
}

export const HrmEmployeeSelfServicePanel: React.FC<Props> = ({
  isAmharic,
  actorUid,
  actorName,
  workers,
  attendance,
  leaveRequests,
  overtimeRequests,
  payslips,
  documents,
  evaluations,
  trainingPrograms,
  selfServiceRequests,
  complianceRule,
  onNotify,
}) => {
  const t = (en: string, am: string) => (isAmharic ? am : en);
  const currentYear = new Date().getUTCFullYear();
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [busyLeave, setBusyLeave] = useState(false);

  const myWorker = useMemo(
    () =>
      workers.find((w) => w.userId === actorUid) ||
      workers.find((w) => w.name?.toLowerCase() === actorName?.toLowerCase()),
    [workers, actorUid, actorName]
  );

  // HR Request Form
  const [reqType, setReqType] = useState<HrmSelfServiceRequestRecord["requestType"]>("Profile Update");
  const [reqSubject, setReqSubject] = useState("");
  const [reqDetails, setReqDetails] = useState("");

  // Incremental Annual Leave Request Form
  const todayIso = new Date().toISOString().slice(0, 10);
  const [leaveType, setLeaveType] = useState<LeaveRequestRecord["leaveType"]>("Annual Leave");
  const [leaveStart, setLeaveStart] = useState(todayIso);
  const [leaveEnd, setLeaveEnd] = useState(() => addCalendarDaysUtc(todayIso, 4));
  const [leaveReason, setLeaveReason] = useState("");

  const myAttendance = useMemo(
    () => (myWorker ? attendance.filter((a) => a.workerId === myWorker.id).slice(0, 20) : []),
    [attendance, myWorker]
  );
  const myPayslips = useMemo(
    () => payslips.filter((p) => p.workerUserId === actorUid || (myWorker && p.workerId === myWorker.id)),
    [payslips, actorUid, myWorker]
  );
  const myDocs = useMemo(
    () =>
      documents.filter(
        (d) =>
          d.visibleToEmployee &&
          !d.isMedical &&
          !d.restricted &&
          (d.workerUserId === actorUid || (myWorker && d.workerId === myWorker.id))
      ),
    [documents, actorUid, myWorker]
  );
  const myEvals = useMemo(
    () => evaluations.filter((e) => e.workerUserId === actorUid || (myWorker && e.workerId === myWorker.id)),
    [evaluations, actorUid, myWorker]
  );
  const myTrainings = useMemo(
    () => (myWorker ? trainingPrograms.filter((p) => p.enrolledWorkerIds.includes(myWorker.id)) : []),
    [trainingPrograms, myWorker]
  );
  const myRequests = useMemo(
    () => selfServiceRequests.filter((r) => r.userId === actorUid),
    [selfServiceRequests, actorUid]
  );
  const myLeaves = useMemo(
    () =>
      leaveRequests
        .filter((l) => l.createdById === actorUid || (myWorker && l.workerId === myWorker.id))
        .sort((a, b) => (b.startDate || b.createdAt || "").localeCompare(a.startDate || a.createdAt || "")),
    [leaveRequests, actorUid, myWorker]
  );
  const myOt = useMemo(
    () => overtimeRequests.filter((o) => o.createdById === actorUid || (myWorker && o.workerId === myWorker.id)),
    [overtimeRequests, actorUid, myWorker]
  );

  // Automatic Annual Leave Balance & Multi-Month Usage Tracker
  const annualSummary = useMemo(
    () =>
      computeAnnualLeaveSummary({
        worker: myWorker,
        workerUserId: actorUid,
        leaveRequests: myLeaves,
        year: selectedYear,
        complianceRule,
      }),
    [myWorker, actorUid, myLeaves, selectedYear, complianceRule]
  );

  const draftDays = useMemo(
    () => countLeaveDaysInclusive(leaveStart, leaveEnd),
    [leaveStart, leaveEnd]
  );
  const draftSlices = useMemo(
    () => splitLeaveDaysByMonth(leaveStart, leaveEnd),
    [leaveStart, leaveEnd]
  );
  const draftOverlap = useMemo(
    () =>
      detectOverlappingLeave({
        startDate: leaveStart,
        endDate: leaveEnd,
        workerId: myWorker?.id || actorUid,
        existingRequests: myLeaves,
      }),
    [leaveStart, leaveEnd, myWorker, actorUid, myLeaves]
  );
  const exceedsAnnualBalance =
    leaveType === "Annual Leave" && draftDays > annualSummary.availableAfterPending;

  const usedPercent = annualSummary.entitledDays > 0
    ? Math.min(100, (annualSummary.usedDays / annualSummary.entitledDays) * 100)
    : 0;
  const pendingPercent = annualSummary.entitledDays > 0
    ? Math.min(100 - usedPercent, (annualSummary.pendingDays / annualSummary.entitledDays) * 100)
    : 0;

  const handleSubmitLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (draftDays <= 0) {
      onNotify("error", t("End date must be on or after start date.", "የመጨረሻው ቀን ከመጀመሪያው ቀን ማነስ የለበትም።"));
      return;
    }
    if (draftOverlap) {
      onNotify(
        "error",
        t(
          `Dates overlap with existing request (${draftOverlap.startDate} → ${draftOverlap.endDate}).`,
          `ቀኖቹ ከነባር ጥያቄ ጋር ይጋጫሉ (${draftOverlap.startDate} → ${draftOverlap.endDate})።`
        )
      );
      return;
    }
    if (exceedsAnnualBalance) {
      onNotify(
        "error",
        t(
          `Insufficient annual leave balance. Available (after pending): ${annualSummary.availableAfterPending} day(s).`,
          `በቂ ዓመታዊ እረፍት የለዎትም። የሚገኝ ቀሪ (ከተጠየቁት በኋላ)፦ ${annualSummary.availableAfterPending} ቀን።`
        )
      );
      return;
    }

    setBusyLeave(true);
    try {
      const nowIso = new Date().toISOString();
      const rec: LeaveRequestRecord = {
        id: sanitizeDocId("LVR"),
        requestNo: `LV-${nowIso.slice(0, 7)}-${Math.floor(100 + Math.random() * 900)}`,
        employeeId: myWorker?.employeeId || myWorker?.id || "UNLINKED",
        workerId: myWorker?.id || actorUid,
        workerName: myWorker?.name || actorName,
        project: myWorker?.assignedProject || myWorker?.currentSite || "General",
        department: myWorker?.department || "General",
        leaveType,
        startDate: leaveStart,
        endDate: leaveEnd,
        totalDays: draftDays,
        reason: leaveReason.trim() || "Scheduled annual leave",
        status: "Pending Section Head",
        createdById: actorUid,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await DbService.saveLeaveRequest(rec);
      await createHrmInAppNotification({
        title: `Leave Request: ${rec.workerName}`,
        message: `${rec.leaveType} · ${rec.startDate} → ${rec.endDate} (${rec.totalDays}d)`,
        targetRole: "HR Manager",
        category: "HRM Leave",
        actorName,
      }).catch(() => {});
      setLeaveReason("");
      onNotify(
        "success",
        t(
          `Leave request ${rec.requestNo} submitted (${draftDays} day(s)) for approval.`,
          `የእረፍት ጥያቄዎ ${rec.requestNo} (${draftDays} ቀን) ለማረጋገጫ ቀርቧል።`
        )
      );
    } catch (err: any) {
      onNotify("error", err?.message || t("Failed to submit leave request.", "የእረፍት ጥያቄውን መላክ አልተቻለም።"));
    } finally {
      setBusyLeave(false);
    }
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const now = new Date().toISOString();
      await saveHrmRecord(HRM_COLLECTIONS.selfServiceRequests, {
        id: sanitizeDocId("HRESS"),
        workerId: myWorker?.id || actorUid,
        employeeId: myWorker?.employeeId || myWorker?.id || "UNLINKED",
        employeeName: myWorker?.name || actorName,
        userId: actorUid,
        department: myWorker?.department || "General",
        requestType: reqType,
        subject: reqSubject.trim(),
        details: reqDetails.trim(),
        status: "Pending",
        createdAt: now,
        updatedAt: now,
      });
      setReqSubject("");
      setReqDetails("");
      onNotify("success", t("HR request submitted.", "የHR ጥያቄዎ ቀርቧል።"));
    } catch (err: any) {
      onNotify("error", err?.message || t("Failed to submit request.", "ጥያቄውን መላክ አልተቻለም።"));
    }
  };

  return (
    <div className="space-y-5">
      {/* Personal Profile Summary */}
      <div className="bg-slate-950 border border-slate-800 rounded-2xl p-5 flex flex-col md:flex-row justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-3 rounded-xl bg-emerald-600/15 border border-emerald-500/30 text-emerald-400">
            <UserCheck size={20} />
          </div>
          <div>
            <h3 className="text-base font-extrabold text-white">{myWorker?.name || actorName}</h3>
            <p className="text-xs text-slate-400">
              {myWorker
                ? `${myWorker.employeeId || myWorker.id} · ${myWorker.department} · ${myWorker.position || myWorker.trade}`
                : t(
                    "Your user account is not yet linked to an employee profile. Ask HR Manager to link your UID.",
                    "መለያዎ ከሠራተኛ ፕሮፋይል ጋር ገና አልተገናኘም።"
                  )}
            </p>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3 text-center text-xs">
          <div className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800">
            <div className="text-slate-400 text-[10px]">{t("Annual Left", "የቀረ ዓመታዊ")}</div>
            <div className="text-base font-black text-emerald-400 font-mono">
              {annualSummary.remainingDays}d
            </div>
          </div>
          <div className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800">
            <div className="text-slate-400 text-[10px]">{t("Sick Leave", "የህመም ፈቃድ")}</div>
            <div className="text-base font-black text-cyan-400 font-mono">
              {myWorker?.leaveBalances?.sick ?? 0}d
            </div>
          </div>
          <div className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800">
            <div className="text-slate-400 text-[10px]">{t("My Requests", "ጥያቄዎቼ")}</div>
            <div className="text-base font-black text-amber-400 font-mono">
              {myRequests.length + myLeaves.length + myOt.length}
            </div>
          </div>
        </div>
      </div>

      {/* ============================================================
          DEDICATED INCREMENTAL ANNUAL LEAVE TRACKER & REQUEST SECTION
         ============================================================ */}
      <div className="bg-slate-950 border border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="text-sm font-extrabold text-white flex items-center gap-2">
              <CalendarClock size={16} className="text-red-400" />
              {t(
                "Annual Leave Balance Tracker & Split Leave Request",
                "የዓመታዊ እረፍት ቀሪ መከታተያ እና ከፋፍሎ መጠየቂያ"
              )}
            </h4>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {t(
                "Take your annual leave in chunks across 1 month, 2 months, or longer. Days used are counted automatically from approved requests.",
                "ዓመታዊ እረፍትዎን በወር፣ በሁለት ወር ወይም ከዚያ በላይ ከፋፍለው መውሰድ ይችላሉ፤ የተጠቀሙበት ቀን በራስ-ሰር ይቆጠራል።"
              )}
            </p>
          </div>
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
            className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white font-mono"
          >
            {[currentYear - 1, currentYear, currentYear + 1].map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>

        {/* Auto-calculated Balance Strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
            <div className="text-[10px] uppercase text-slate-400 font-bold">
              {t("Entitled Days", "የሚገባዎ ጠቅላላ ቀን")}
            </div>
            <div className="text-xl font-black font-mono text-white mt-0.5">
              {annualSummary.entitledDays}d
            </div>
          </div>
          <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
            <div className="text-[10px] uppercase text-slate-400 font-bold">
              {t("Used (Auto-Counted)", "የተጠቀሙት (በራስ-ሰር)")}
            </div>
            <div className="text-xl font-black font-mono text-cyan-400 mt-0.5">
              {annualSummary.usedDays}d
            </div>
          </div>
          <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
            <div className="text-[10px] uppercase text-slate-400 font-bold">
              {t("Pending Approval", "በማረጋገጫ ላይ ያለ")}
            </div>
            <div className="text-xl font-black font-mono text-amber-400 mt-0.5">
              {annualSummary.pendingDays}d
            </div>
          </div>
          <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
            <div className="text-[10px] uppercase text-slate-400 font-bold">
              {t("Remaining Balance", "የቀረዎ ዓመታዊ እረፍት")}
            </div>
            <div
              className={`text-xl font-black font-mono mt-0.5 ${
                annualSummary.status === "Exhausted"
                  ? "text-red-400"
                  : annualSummary.status === "Low"
                  ? "text-amber-400"
                  : "text-emerald-400"
              }`}
            >
              {annualSummary.remainingDays}d
            </div>
          </div>
        </div>

        {/* Utilization Progress Bar + Monthly Breakdown */}
        <div className="space-y-2">
          <div className="flex justify-between text-[11px] text-slate-400">
            <span>
              {t("Utilization", "አጠቃቀም")}:{" "}
              <strong className="text-white font-mono">{annualSummary.utilizationPercent}%</strong>
            </span>
            <span className="font-mono">
              {t("Available after pending:", "ከተጠየቁት በኋላ የሚቀር:")}{" "}
              <strong className="text-emerald-400">{annualSummary.availableAfterPending}d</strong>
            </span>
          </div>
          <div className="h-3 w-full rounded-full bg-slate-900 border border-slate-800 overflow-hidden flex">
            <div
              className="h-full bg-cyan-500 transition-all"
              style={{ width: `${usedPercent}%` }}
              title={t("Approved Used Days", "የጸደቁ የተጠቀሙባቸው ቀናት")}
            />
            <div
              className="h-full bg-amber-500/80 transition-all"
              style={{ width: `${pendingPercent}%` }}
              title={t("Pending Requested Days", "በማረጋገጫ ላይ ያሉ ቀናት")}
            />
          </div>
          {annualSummary.monthlyBreakdown.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {annualSummary.monthlyBreakdown.map((m) => (
                <div
                  key={m.month}
                  className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-[11px] font-mono text-slate-200"
                >
                  <span className="text-slate-400">{m.month}:</span>{" "}
                  <strong className="text-cyan-400">{m.approvedDays}d</strong>
                  {m.pendingDays > 0 && (
                    <span className="text-amber-400"> (+{m.pendingDays}d {t("pend.", "በመጠባበቅ")})</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Request Form + History */}
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 pt-2">
          <form
            onSubmit={handleSubmitLeave}
            className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 space-y-3 h-fit"
          >
            <h5 className="text-xs font-extrabold text-white">
              {t("Request Leave / Deduct Days", "እረፍት ጠይቅ / ቀን ቀንስ")}
            </h5>
            <select
              value={leaveType}
              onChange={(e) => setLeaveType(e.target.value as LeaveRequestRecord["leaveType"])}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
            >
              <option value="Annual Leave">{t("Annual Leave", "ዓመታዊ እረፍት")}</option>
              <option value="Sick Leave">{t("Sick Leave", "የህመም ፈቃድ")}</option>
              <option value="Maternity/Paternity Leave">
                {t("Maternity/Paternity Leave", "የወሊድ ፈቃድ")}
              </option>
              <option value="Emergency Leave">{t("Emergency Leave", "ድንገተኛ ፈቃድ")}</option>
              <option value="Unpaid Leave">{t("Unpaid Leave", "ያለ ክፍያ ፈቃድ")}</option>
            </select>

            {/* Quick Duration Presets (Days / 1 Month / 2 Months / 3 Months) */}
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: t("2d", "2 ቀን"), add: 1 },
                { label: t("5d", "5 ቀን"), add: 4 },
                { label: t("10d", "10 ቀን"), add: 9 },
                { label: t("1 Mo", "1 ወር"), add: 29 },
                { label: t("2 Mo", "2 ወር"), add: 59 },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setLeaveEnd(addCalendarDaysUtc(leaveStart, preset.add))}
                  className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10px] font-bold text-slate-200 cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] text-slate-400 block mb-1">
                  {t("Start Date", "መጀመሪያ ቀን")}
                </label>
                <input
                  type="date"
                  value={leaveStart}
                  onChange={(e) => setLeaveStart(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
                  required
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-400 block mb-1">
                  {t("End Date", "መጨረሻ ቀን")}
                </label>
                <input
                  type="date"
                  value={leaveEnd}
                  onChange={(e) => setLeaveEnd(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
                  required
                />
              </div>
            </div>

            {/* Live Auto-Count Preview */}
            <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-[11px] space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-400">{t("Requested Days:", "የተጠየቁ ቀናት:")}</span>
                <strong className="font-mono text-white">{draftDays}d</strong>
              </div>
              {draftSlices.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {draftSlices.map((s) => (
                    <span
                      key={s.month}
                      className="px-1.5 py-0.5 rounded bg-slate-900 text-[10px] font-mono text-cyan-300"
                    >
                      {s.month}: {s.days}d
                    </span>
                  ))}
                </div>
              )}
              {leaveType === "Annual Leave" && draftDays > 0 && !exceedsAnnualBalance && (
                <div className="text-[10px] text-emerald-400 font-mono">
                  {t("Remaining after approval:", "ሲጸድቅ የሚቀር:")}{" "}
                  {Math.max(0, annualSummary.availableAfterPending - draftDays)}d
                </div>
              )}
            </div>

            {(exceedsAnnualBalance || draftOverlap) && (
              <div className="p-2 rounded-lg bg-red-950/60 border border-red-500/40 text-[11px] text-red-200 flex items-start gap-1.5">
                <AlertTriangle size={13} className="shrink-0 mt-0.5" />
                <span>
                  {draftOverlap
                    ? t(
                        `Overlaps existing leave (${draftOverlap.startDate} → ${draftOverlap.endDate}).`,
                        `ከነባር እረፍት ጋር ይጋጫል (${draftOverlap.startDate} → ${draftOverlap.endDate})።`
                      )
                    : t(
                        `Exceeds remaining annual balance (${annualSummary.availableAfterPending}d available).`,
                        `ከቀሪው ዓመታዊ እረፍት ይበልጣል (${annualSummary.availableAfterPending} ቀን ብቻ ይቀራል)።`
                      )}
                </span>
              </div>
            )}

            <textarea
              rows={2}
              value={leaveReason}
              onChange={(e) => setLeaveReason(e.target.value)}
              placeholder={t("Reason / handover plan...", "ምክንያት / የሥራ ርክክብ ማስታወሻ...")}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
              required
            />
            <button
              type="submit"
              disabled={busyLeave || draftDays <= 0 || Boolean(draftOverlap) || exceedsAnnualBalance}
              className="w-full py-2 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold cursor-pointer"
            >
              {busyLeave
                ? t("Submitting...", "በመላክ ላይ...")
                : t("Submit Leave Request", "የእረፍት ጥያቄ ላክ")}
            </button>
          </form>

          {/* My Leave History Table */}
          <div className="xl:col-span-2 bg-slate-900/40 border border-slate-800 rounded-2xl p-4 overflow-x-auto">
            <h5 className="text-xs font-extrabold text-white mb-2.5">
              {t("My Leave Usage History", "የእረፍት አጠቃቀም ታሪኬ")} ({myLeaves.length})
            </h5>
            <table className="w-full text-xs text-left">
              <thead className="text-[10px] uppercase text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-2 pr-3">{t("Type", "ዓይነት")}</th>
                  <th className="py-2 pr-3">{t("Dates", "ቀናት")}</th>
                  <th className="py-2 pr-3">{t("Monthly Split", "የወር ክፍፍል")}</th>
                  <th className="py-2 pr-3 text-right">{t("Days", "ቀን")}</th>
                  <th className="py-2">{t("Status", "ሁኔታ")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {myLeaves.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-500">
                      {t("No leave requests submitted yet.", "እስካሁን የእረፍት ጥያቄ አላቀረቡም።")}
                    </td>
                  </tr>
                ) : (
                  myLeaves.slice(0, 20).map((lv) => {
                    const slices = splitLeaveDaysByMonth(lv.startDate, lv.endDate);
                    return (
                      <tr key={lv.id} className="text-slate-200">
                        <td className="py-2 pr-3 font-semibold">{lv.leaveType}</td>
                        <td className="py-2 pr-3 font-mono text-[11px] text-slate-300">
                          {lv.startDate} → {lv.endDate}
                        </td>
                        <td className="py-2 pr-3">
                          <div className="flex flex-wrap gap-1">
                            {slices.map((s) => (
                              <span
                                key={s.month}
                                className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-[10px] font-mono text-cyan-300"
                              >
                                {s.month}: {s.days}d
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="py-2 pr-3 text-right font-mono font-bold">
                          {lv.totalDays}d
                        </td>
                        <td className="py-2">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                              lv.status === "Approved"
                                ? "bg-emerald-950 text-emerald-300 border border-emerald-700/40"
                                : lv.status === "Rejected"
                                ? "bg-red-950 text-red-300 border border-red-700/40"
                                : "bg-amber-950 text-amber-300 border border-amber-700/40"
                            }`}
                          >
                            {lv.status}
                          </span>
                          {lv.status === "Rejected" && lv.rejectionReason && (
                            <div className="text-[10px] text-red-300/90 mt-1 max-w-[180px]">
                              {t("Reason:", "ምክንያት:")} {lv.rejectionReason}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* General HR Request + Personal Overview */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <form
          onSubmit={handleSubmitRequest}
          className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3 h-fit"
        >
          <h4 className="text-sm font-extrabold text-white flex items-center gap-1.5">
            <Send size={14} className="text-red-400" />{" "}
            {t("Submit HR Request / Profile Update", "የHR ጥያቄ አቅርብ")}
          </h4>
          <select
            value={reqType}
            onChange={(e) => setReqType(e.target.value as any)}
            className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
          >
            <option value="Profile Update">Profile Update</option>
            <option value="Document Request">Document Request</option>
            <option value="Experience Letter">Experience Letter</option>
            <option value="Employment Verification">Employment Verification</option>
            <option value="Payroll Inquiry">Payroll Inquiry</option>
            <option value="General HR Request">General HR Request</option>
          </select>
          <input
            value={reqSubject}
            onChange={(e) => setReqSubject(e.target.value)}
            placeholder={t("Subject", "ርዕስ")}
            className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
            required
          />
          <textarea
            rows={3}
            value={reqDetails}
            onChange={(e) => setReqDetails(e.target.value)}
            placeholder={t("Describe your request clearly...", "ጥያቄዎን በግልፅ ይፃፉ...")}
            className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
            required
          />
          <button
            type="submit"
            className="w-full py-2 rounded-xl bg-red-600 text-white text-xs font-bold cursor-pointer"
          >
            {t("Submit Request", "ጥያቄ ላክ")}
          </button>
        </form>

        <div className="xl:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-2">
            <h4 className="text-xs font-extrabold text-white flex items-center gap-1.5">
              <Wallet size={14} className="text-emerald-400" /> {t("My Payslips", "የደመወዝ ወረቀቶቼ")} (
              {myPayslips.length})
            </h4>
            {myPayslips.length === 0 ? (
              <p className="text-[11px] text-slate-500">
                {t("No payslips issued yet.", "ምንም የደመወዝ ወረቀት አልተሰጠም።")}
              </p>
            ) : (
              myPayslips.slice(0, 6).map((p) => (
                <div key={p.id} className="p-2 rounded-lg bg-slate-900 flex justify-between text-xs">
                  <span>{p.payPeriod}</span>
                  <span className="font-mono text-emerald-400 font-bold">
                    {Number(p.netPay || 0).toLocaleString()} ETB
                  </span>
                </div>
              ))
            )}
          </div>

          <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-2">
            <h4 className="text-xs font-extrabold text-white flex items-center gap-1.5">
              <FileText size={14} className="text-cyan-400" />{" "}
              {t("Approved Documents", "የጸደቁ ሰነዶቼ")} ({myDocs.length})
            </h4>
            {myDocs.length === 0 ? (
              <p className="text-[11px] text-slate-500">
                {t("No approved documents available.", "የጸደቀ ሰነድ የለም።")}
              </p>
            ) : (
              myDocs.map((d) => (
                <div
                  key={d.id}
                  className="p-2 rounded-lg bg-slate-900 flex justify-between items-center text-xs"
                >
                  <span className="truncate">{d.title}</span>
                  {d.fileUrl && /^https:\/\//i.test(d.fileUrl) && (
                    <a
                      href={d.fileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-cyan-300 font-bold text-[10px]"
                    >
                      Open
                    </a>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-2">
            <h4 className="text-xs font-extrabold text-white flex items-center gap-1.5">
              <Award size={14} className="text-amber-400" />{" "}
              {t("Performance & Training", "አፈፃፀም እና ስልጠና")}
            </h4>
            {myEvals.slice(0, 3).map((ev) => (
              <div key={ev.id} className="p-2 rounded-lg bg-slate-900 flex justify-between text-xs">
                <span>
                  {ev.period} ({ev.cycle})
                </span>
                <span className="font-mono text-emerald-400">
                  {ev.finalScore}% · {ev.ratingBand}
                </span>
              </div>
            ))}
            {myTrainings.slice(0, 3).map((tr) => (
              <div key={tr.id} className="p-2 rounded-lg bg-slate-900 flex justify-between text-xs">
                <span className="truncate">{tr.title}</span>
                <span className="text-slate-400 text-[10px]">{tr.status}</span>
              </div>
            ))}
            {myEvals.length === 0 && myTrainings.length === 0 && (
              <p className="text-[11px] text-slate-500">
                {t("No evaluation or training records yet.", "መረጃ የለም።")}
              </p>
            )}
          </div>

          <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-2">
            <h4 className="text-xs font-extrabold text-white flex items-center gap-1.5">
              <Calendar size={14} className="text-red-400" />{" "}
              {t("Recent Attendance & Requests", "የቅርብ ሰዓት እና ጥያቄዎች")}
            </h4>
            {myRequests.slice(0, 3).map((r) => (
              <div key={r.id} className="p-2 rounded-lg bg-slate-900 flex justify-between text-xs">
                <span className="truncate">{r.subject}</span>
                <span className="text-amber-300 text-[10px] font-bold">{r.status}</span>
              </div>
            ))}
            {myAttendance.slice(0, 3).map((a) => (
              <div key={a.id} className="p-2 rounded-lg bg-slate-900 flex justify-between text-xs">
                <span>{a.date}</span>
                <span className="text-slate-300">{a.status}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

import React, { useMemo, useState } from "react";
import { Award, Calendar, FileText, Send, UserCheck, Wallet } from "lucide-react";
import type {
  AttendanceRecord,
  HrmEmployeeDocumentRecord,
  HrmPayslipRecord,
  HrmPerformanceEvaluationRecord,
  HrmSelfServiceRequestRecord,
  HrmTrainingProgramRecord,
  LeaveRequestRecord,
  OvertimeRequestRecord,
  Worker,
} from "../../types";
import { HRM_COLLECTIONS, sanitizeDocId, saveHrmRecord } from "../../services/hrm/hrmEnterpriseService";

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
  onNotify,
}) => {
  const t = (en: string, am: string) => (isAmharic ? am : en);
  const myWorker = useMemo(
    () =>
      workers.find((w) => w.userId === actorUid) ||
      workers.find((w) => w.name?.toLowerCase() === actorName?.toLowerCase()),
    [workers, actorUid, actorName]
  );

  const [reqType, setReqType] = useState<HrmSelfServiceRequestRecord["requestType"]>("Profile Update");
  const [reqSubject, setReqSubject] = useState("");
  const [reqDetails, setReqDetails] = useState("");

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
    () => leaveRequests.filter((l) => l.createdById === actorUid || (myWorker && l.workerId === myWorker.id)),
    [leaveRequests, actorUid, myWorker]
  );
  const myOt = useMemo(
    () => overtimeRequests.filter((o) => o.createdById === actorUid || (myWorker && o.workerId === myWorker.id)),
    [overtimeRequests, actorUid, myWorker]
  );

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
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
                : t("Your user account is not yet linked to an employee profile. Ask HR Manager to link your UID.", "መለያዎ ከሠራተኛ ፕሮፋይል ጋር ገና አልተገናኘም።")}
            </p>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3 text-center text-xs">
          <div className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800">
            <div className="text-slate-400 text-[10px]">{t("Annual Leave", "ዓመታዊ ፈቃድ")}</div>
            <div className="text-base font-black text-emerald-400 font-mono">{myWorker?.leaveBalances?.annual ?? 0}</div>
          </div>
          <div className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800">
            <div className="text-slate-400 text-[10px]">{t("Sick Leave", "የህመም ፈቃድ")}</div>
            <div className="text-base font-black text-cyan-400 font-mono">{myWorker?.leaveBalances?.sick ?? 0}</div>
          </div>
          <div className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800">
            <div className="text-slate-400 text-[10px]">{t("My Requests", "ጥያቄዎቼ")}</div>
            <div className="text-base font-black text-amber-400 font-mono">{myRequests.length + myLeaves.length + myOt.length}</div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        {/* Submit HR Request */}
        <form onSubmit={handleSubmitRequest} className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3 h-fit">
          <h4 className="text-sm font-extrabold text-white flex items-center gap-1.5"><Send size={14} className="text-red-400" /> {t("Submit HR Request / Profile Update", "የHR ጥያቄ አቅርብ")}</h4>
          <select value={reqType} onChange={(e) => setReqType(e.target.value as any)} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white">
            <option value="Profile Update">Profile Update</option>
            <option value="Document Request">Document Request</option>
            <option value="Experience Letter">Experience Letter</option>
            <option value="Employment Verification">Employment Verification</option>
            <option value="Payroll Inquiry">Payroll Inquiry</option>
            <option value="General HR Request">General HR Request</option>
          </select>
          <input value={reqSubject} onChange={(e) => setReqSubject(e.target.value)} placeholder={t("Subject", "ርዕስ")} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white" required />
          <textarea rows={3} value={reqDetails} onChange={(e) => setReqDetails(e.target.value)} placeholder={t("Describe your request clearly...", "ጥያቄዎን በግልፅ ይፃፉ...")} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white" required />
          <button type="submit" className="w-full py-2 rounded-xl bg-red-600 text-white text-xs font-bold cursor-pointer">{t("Submit Request", "ጥያቄ ላክ")}</button>
        </form>

        {/* Own Records Overview */}
        <div className="xl:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-2">
            <h4 className="text-xs font-extrabold text-white flex items-center gap-1.5"><Wallet size={14} className="text-emerald-400" /> {t("My Payslips", "የደመወዝ ወረቀቶቼ")} ({myPayslips.length})</h4>
            {myPayslips.length === 0 ? <p className="text-[11px] text-slate-500">{t("No payslips issued yet.", "ምንም የደመወዝ ወረቀት አልተሰጠም።")}</p> : myPayslips.slice(0, 6).map((p) => (
              <div key={p.id} className="p-2 rounded-lg bg-slate-900 flex justify-between text-xs">
                <span>{p.payPeriod}</span>
                <span className="font-mono text-emerald-400 font-bold">{Number(p.netPay || 0).toLocaleString()} ETB</span>
              </div>
            ))}
          </div>

          <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-2">
            <h4 className="text-xs font-extrabold text-white flex items-center gap-1.5"><FileText size={14} className="text-cyan-400" /> {t("Approved Documents", "የጸደቁ ሰነዶቼ")} ({myDocs.length})</h4>
            {myDocs.length === 0 ? <p className="text-[11px] text-slate-500">{t("No approved documents available.", "የጸደቀ ሰነድ የለም።")}</p> : myDocs.map((d) => (
              <div key={d.id} className="p-2 rounded-lg bg-slate-900 flex justify-between items-center text-xs">
                <span className="truncate">{d.title}</span>
                {d.fileUrl && /^https:\/\//i.test(d.fileUrl) && (
                  <a href={d.fileUrl} target="_blank" rel="noopener noreferrer" className="text-cyan-300 font-bold text-[10px]">Open</a>
                )}
              </div>
            ))}
          </div>

          <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-2">
            <h4 className="text-xs font-extrabold text-white flex items-center gap-1.5"><Award size={14} className="text-amber-400" /> {t("Performance & Training", "አፈፃፀም እና ስልጠና")}</h4>
            {myEvals.slice(0, 3).map((ev) => (
              <div key={ev.id} className="p-2 rounded-lg bg-slate-900 flex justify-between text-xs">
                <span>{ev.period} ({ev.cycle})</span>
                <span className="font-mono text-emerald-400">{ev.finalScore}% · {ev.ratingBand}</span>
              </div>
            ))}
            {myTrainings.slice(0, 3).map((tr) => (
              <div key={tr.id} className="p-2 rounded-lg bg-slate-900 flex justify-between text-xs">
                <span className="truncate">{tr.title}</span>
                <span className="text-slate-400 text-[10px]">{tr.status}</span>
              </div>
            ))}
            {myEvals.length === 0 && myTrainings.length === 0 && <p className="text-[11px] text-slate-500">{t("No evaluation or training records yet.", "መረጃ የለም።")}</p>}
          </div>

          <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-2">
            <h4 className="text-xs font-extrabold text-white flex items-center gap-1.5"><Calendar size={14} className="text-red-400" /> {t("Recent Attendance & Requests", "የቅርብ ሰዓት እና ጥያቄዎች")}</h4>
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

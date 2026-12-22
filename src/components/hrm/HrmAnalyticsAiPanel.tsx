import React, { useMemo, useState } from "react";
import { BarChart3, Bot, Download, FileSpreadsheet, Send, ShieldAlert } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type {
  AttendanceRecord,
  HrmBenefitClaimRecord,
  HrmBenefitEnrollmentRecord,
  HrmExitCaseRecord,
  HrmLifecycleEventRecord,
  HrmPayrollRunRecord,
  HrmPerformanceEvaluationRecord,
  HrmTrainingProgramRecord,
  Worker,
} from "../../types";
import { computeEnterpriseHrAnalytics } from "../../services/hrm/hrmEnterpriseService";
import { exportHrmEnterpriseExcel, exportHrmEnterprisePdf } from "../../services/hrm/hrmExportUtils";
import { authFetch } from "../../services/authService";

interface Props {
  isAmharic?: boolean;
  workers: Worker[];
  attendance: AttendanceRecord[];
  payrollRuns: HrmPayrollRunRecord[];
  exitCases: HrmExitCaseRecord[];
  lifecycleEvents: HrmLifecycleEventRecord[];
  evaluations: HrmPerformanceEvaluationRecord[];
  trainingPrograms: HrmTrainingProgramRecord[];
  benefitEnrollments: HrmBenefitEnrollmentRecord[];
  benefitClaims: HrmBenefitClaimRecord[];
  openVacanciesCount: number;
  canUseAi: boolean;
  onNotify: (type: "success" | "error" | "info", text: string) => void;
}

export const HrmAnalyticsAiPanel: React.FC<Props> = ({
  isAmharic,
  workers,
  attendance,
  payrollRuns,
  exitCases,
  lifecycleEvents,
  evaluations,
  trainingPrograms,
  benefitEnrollments,
  benefitClaims,
  openVacanciesCount,
  canUseAi,
  onNotify,
}) => {
  const t = (en: string, am: string) => (isAmharic ? am : en);
  const [deptFilter, setDeptFilter] = useState("all");
  const [branchFilter, setBranchFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  // AI Assistant state
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [aiMessages, setAiMessages] = useState<{ role: "user" | "assistant"; text: string; disclaimer?: string }[]>([]);

  const departments = useMemo(() => Array.from(new Set(workers.map((w) => w.department).filter(Boolean))), [workers]);
  const branches = useMemo(() => Array.from(new Set(workers.map((w) => w.assignedProject || w.currentSite).filter(Boolean))) as string[], [workers]);

  const analytics = useMemo(
    () =>
      computeEnterpriseHrAnalytics({
        workers,
        attendance,
        payrollRuns,
        exitCases,
        lifecycleEvents,
        evaluations,
        trainingPrograms,
        benefitEnrollments,
        benefitClaims,
        departmentFilter: deptFilter,
        branchFilter,
        dateFrom,
        dateTo,
      }),
    [workers, attendance, payrollRuns, exitCases, lifecycleEvents, evaluations, trainingPrograms, benefitEnrollments, benefitClaims, deptFilter, branchFilter, dateFrom, dateTo]
  );

  const handleExport = async (fmt: "xlsx" | "pdf") => {
    try {
      const rows = analytics.departmentStats.map((d) => ({
        Department: d.department,
        TotalEmployees: d.total,
        ActiveEmployees: d.active,
        AvgPerformance: d.avgPerformance,
      }));
      if (fmt === "xlsx") {
        await exportHrmEnterpriseExcel({ filePrefix: "HR_Analytics", sheetName: "Dept_Analytics", rows });
      } else {
        await exportHrmEnterprisePdf({
          filePrefix: "HR_Analytics",
          title: "Enterprise HR Analytics Summary",
          subtitle: `Total: ${analytics.totalEmployees} | Active: ${analytics.activeEmployees} | Turnover: ${analytics.turnoverRatePercent}% | Attendance: ${analytics.attendanceRatePercent}%`,
          columns: [
            { key: "Department", label: "Department" },
            { key: "TotalEmployees", label: "Total" },
            { key: "ActiveEmployees", label: "Active" },
            { key: "AvgPerformance", label: "Avg Score %" },
          ],
          rows,
        });
      }
      onNotify("success", t("Analytics report ready for download.", "የትንታኔ ሪፖርቱ ለማውረድ ዝግጁ ነው።"));
    } catch (err: any) {
      onNotify("error", err?.message || "Export failed.");
    }
  };

  const handleAskAi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiPrompt.trim()) return;
    const question = aiPrompt.trim();
    setAiMessages((m) => [...m, { role: "user", text: question }]);
    setAiPrompt("");
    setAiBusy(true);
    try {
      const res = await authFetch("/api/hrm/ai-assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: question,
          language: isAmharic ? "am" : "en",
          hrSummary: {
            totalEmployees: analytics.totalEmployees,
            activeEmployees: analytics.activeEmployees,
            newEmployees: analytics.newEmployees,
            resignedEmployees: analytics.resignedEmployees,
            retiredEmployees: analytics.retiredEmployees,
            turnoverRatePercent: analytics.turnoverRatePercent,
            attendanceRatePercent: analytics.attendanceRatePercent,
            absenteeismRatePercent: analytics.absenteeismRatePercent,
            avgPerformanceScore: analytics.avgPerformanceScore,
            avgTrainingRating: analytics.avgTrainingRating,
            totalPayrollCost: analytics.totalPayrollCost,
            totalOvertimeCost: analytics.totalOvertimeCost,
            pendingProbationsCount: analytics.pendingProbationsCount,
            openVacanciesCount,
            departmentStats: analytics.departmentStats,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "AI request failed.");
      setAiMessages((m) => [...m, { role: "assistant", text: data.answer, disclaimer: data.disclaimer }]);
    } catch (err: any) {
      setAiMessages((m) => [...m, { role: "assistant", text: err?.message || "Unable to reach AI HR Assistant." }]);
    } finally {
      setAiBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Filters & Export */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-950 border border-slate-800 rounded-2xl p-3">
        <div className="flex flex-wrap gap-2">
          <select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)} className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white">
            <option value="all">{t("All Departments", "ሁሉም ክፍሎች")}</option>
            {departments.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
          <select value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)} className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white">
            <option value="all">{t("All Branches / Sites", "ሁሉም ቅርንጫፎች")}</option>
            {branches.map((b) => <option key={b} value={b}>{b}</option>)}
          </select>
          <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white" />
          <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white" />
        </div>
        <div className="flex gap-2">
          <button onClick={() => handleExport("xlsx")} className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"><FileSpreadsheet size={13} /> Excel</button>
          <button onClick={() => handleExport("pdf")} className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"><Download size={13} /> PDF</button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-6 gap-3">
        {[
          { label: t("Total / Active", "ጠቅላላ / ንቁ"), value: `${analytics.totalEmployees} / ${analytics.activeEmployees}`, color: "text-white" },
          { label: t("Resigned / Retired", "የለቀቁ / ጡረታ"), value: `${analytics.resignedEmployees} / ${analytics.retiredEmployees}`, color: "text-amber-400" },
          { label: t("Turnover Rate", "የሥራ መልቀቅ ምጣኔ"), value: `${analytics.turnoverRatePercent}%`, color: "text-red-400" },
          { label: t("Attendance / Absent", "መገኘት / መቅረት"), value: `${analytics.attendanceRatePercent}% / ${analytics.absenteeismRatePercent}%`, color: "text-emerald-400" },
          { label: t("Payroll Cost", "የደመወዝ ወጪ"), value: `${analytics.totalPayrollCost.toLocaleString()}`, color: "text-cyan-400" },
          { label: t("OT Cost", "የትርፍ ሰዓት ወጪ"), value: `${analytics.totalOvertimeCost.toLocaleString()}`, color: "text-amber-300" },
        ].map((k) => (
          <div key={k.label} className="bg-slate-950 border border-slate-800 rounded-2xl p-3.5">
            <div className="text-[10px] uppercase text-slate-400 font-bold">{k.label}</div>
            <div className={`text-lg font-black font-mono mt-1 ${k.color}`}>{k.value}</div>
          </div>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4">
          <h4 className="text-xs font-extrabold text-white mb-3 flex items-center gap-1.5"><BarChart3 size={14} className="text-red-400" /> {t("Department Headcount", "የክፍሎች የሰው ኃይል")}</h4>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.departmentStats}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="department" stroke="#94a3b8" fontSize={10} />
                <YAxis stroke="#94a3b8" fontSize={10} />
                <Tooltip contentStyle={{ background: "#0f172a", border: "1px solid #334155", fontSize: 11 }} />
                <Bar dataKey="active" fill="#10b981" name="Active" />
                <Bar dataKey="total" fill="#ef4444" name="Total" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4">
          <h4 className="text-xs font-extrabold text-white mb-3">{t("6-Month Workforce Forecast", "የ6-ወር የሰው ኃይል ትንበያ")}</h4>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={analytics.workforceForecast}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="month" stroke="#94a3b8" fontSize={10} />
                <YAxis stroke="#94a3b8" fontSize={10} />
                <Tooltip contentStyle={{ background: "#0f172a", border: "1px solid #334155", fontSize: 11 }} />
                <Line type="monotone" dataKey="projectedHeadcount" stroke="#38bdf8" strokeWidth={2} name="Projected" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Advisory AI HR Assistant */}
      {canUseAi && (
        <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-extrabold text-white flex items-center gap-2"><Bot size={16} className="text-cyan-400" /> {t("Advisory AI HR Assistant", "የAI የHR አማካሪ")}</h4>
            <span className="text-[10px] text-amber-300 flex items-center gap-1">
              <ShieldAlert size={12} /> {t("Advisory only — no autonomous hiring, salary, or disciplinary decisions.", "ለምክር ብቻ — የመጨረሻ ውሳኔ በሰው ኃይል አመራር ይወሰናል።")}
            </span>
          </div>
          <div className="max-h-56 overflow-y-auto space-y-2">
            {aiMessages.length === 0 ? (
              <p className="text-xs text-slate-500">{t("Ask about workforce trends, training suggestions, report summaries, or Ethiopian HR policy guidance.", "ስለ የሰው ኃይል ትንታኔ፣ የስልጠና ምክር፣ ወይም የHR ፖሊሲ ጥያቄ ይጠይቁ።")}</p>
            ) : aiMessages.map((m, i) => (
              <div key={i} className={`p-3 rounded-xl text-xs whitespace-pre-wrap ${m.role === "user" ? "bg-slate-800 text-white ml-8" : "bg-slate-900 border border-slate-800 text-slate-200 mr-8"}`}>
                {m.text}
                {m.disclaimer && <div className="text-[10px] text-amber-300 mt-2 pt-1.5 border-t border-slate-800">{m.disclaimer}</div>}
              </div>
            ))}
          </div>
          <form onSubmit={handleAskAi} className="flex gap-2">
            <input value={aiPrompt} onChange={(e) => setAiPrompt(e.target.value)} placeholder={t("Ask the HR assistant...", "ጥያቄዎን ያስገቡ...")} className="flex-1 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white" />
            <button disabled={aiBusy || !aiPrompt.trim()} type="submit" className="px-4 py-2 rounded-xl bg-cyan-700 hover:bg-cyan-600 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer">
              <Send size={13} /> {aiBusy ? "..." : t("Ask", "ጠይቅ")}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};

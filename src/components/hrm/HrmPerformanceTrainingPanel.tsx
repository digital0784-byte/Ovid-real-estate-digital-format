import React, { useMemo, useState } from "react";
import { Award, BookOpen, CheckCircle2, Plus, Target, TrendingUp } from "lucide-react";
import type {
  HrmEvaluationCycle,
  HrmKpiRecord,
  HrmPerformanceEvaluationRecord,
  HrmPerformanceTemplateRecord,
  HrmRoleAssignmentRecord,
  HrmSkillInventoryRecord,
  HrmTrainingNeedRecord,
  HrmTrainingProgramRecord,
  UserRole,
  Worker,
} from "../../types";
import {
  HRM_COLLECTIONS,
  calculateKpiScorePercent,
  calculatePerformanceScore,
  sanitizeDocId,
  saveHrmRecord,
} from "../../services/hrm/hrmEnterpriseService";
import { canPerformHrmAction } from "../../services/hrm/hrmPermissions";

interface Props {
  isAmharic?: boolean;
  currentUserRole: UserRole;
  hrAssignment?: HrmRoleAssignmentRecord | null;
  actorUid: string;
  actorName: string;
  workers: Worker[];
  templates: HrmPerformanceTemplateRecord[];
  kpis: HrmKpiRecord[];
  evaluations: HrmPerformanceEvaluationRecord[];
  trainingNeeds: HrmTrainingNeedRecord[];
  trainingPrograms: HrmTrainingProgramRecord[];
  skills: HrmSkillInventoryRecord[];
  onNotify: (type: "success" | "error" | "info", text: string) => void;
}

export const HrmPerformanceTrainingPanel: React.FC<Props> = ({
  isAmharic,
  currentUserRole,
  hrAssignment,
  actorUid,
  actorName,
  workers,
  kpis,
  evaluations,
  trainingNeeds,
  trainingPrograms,
  skills,
  onNotify,
}) => {
  const t = (en: string, am: string) => (isAmharic ? am : en);
  const [section, setSection] = useState<"performance" | "kpis" | "training" | "skills">("performance");
  const [busy, setBusy] = useState(false);

  const canCreatePerf = canPerformHrmAction({ baseRole: currentUserRole, hrAssignment, domain: "performance", action: "create" });
  const canApprovePerf = canPerformHrmAction({ baseRole: currentUserRole, hrAssignment, domain: "performance", action: "approve" });
  const canCreateTrain = canPerformHrmAction({ baseRole: currentUserRole, hrAssignment, domain: "training", action: "create" });
  const canEditTrain = canPerformHrmAction({ baseRole: currentUserRole, hrAssignment, domain: "training", action: "edit" });

  // Performance eval form
  const [evWorkerId, setEvWorkerId] = useState(workers[0]?.id || "");
  const [evCycle, setEvCycle] = useState<HrmEvaluationCycle>("Quarterly");
  const [evPeriod, setEvPeriod] = useState(`${new Date().getFullYear()}-Q${Math.ceil((new Date().getMonth() + 1) / 3)}`);
  const [evQuality, setEvQuality] = useState("80");
  const [evProductivity, setEvProductivity] = useState("80");
  const [evSafety, setEvSafety] = useState("85");
  const [evTeamwork, setEvTeamwork] = useState("80");
  const [ev360Peer, setEv360Peer] = useState("");
  const [evComments, setEvComments] = useState("");
  const [evPipPlan, setEvPipPlan] = useState("");

  // KPI form
  const [kpiScope, setKpiScope] = useState<"Department" | "Individual">("Department");
  const [kpiDept, setKpiDept] = useState("Engineering");
  const [kpiWorkerId, setKpiWorkerId] = useState("");
  const [kpiTitle, setKpiTitle] = useState("");
  const [kpiTarget, setKpiTarget] = useState("100");
  const [kpiActual, setKpiActual] = useState("0");
  const [kpiUnit, setKpiUnit] = useState("%");

  // Training program form
  const [tpTitle, setTpTitle] = useState("");
  const [tpCategory, setTpCategory] = useState<HrmTrainingProgramRecord["category"]>("Technical");
  const [tpDept, setTpDept] = useState("All");
  const [tpProvider, setTpProvider] = useState("");
  const [tpStart, setTpStart] = useState(new Date().toISOString().slice(0, 10));
  const [tpEnd, setTpEnd] = useState(new Date().toISOString().slice(0, 10));
  const [tpBudget, setTpBudget] = useState("50000");
  const [tpCapacity, setTpCapacity] = useState("25");
  const [enrollTarget, setEnrollTarget] = useState<Record<string, string>>({});

  // Skill inventory form
  const [skWorkerId, setSkWorkerId] = useState(workers[0]?.id || "");
  const [skName, setSkName] = useState("");
  const [skLevel, setSkLevel] = useState<HrmSkillInventoryRecord["proficiency"]>("Intermediate");
  const [skGoal, setSkGoal] = useState("");

  // Need form
  const [needDept, setNeedDept] = useState("Operations");
  const [needGap, setNeedGap] = useState("");
  const [needProgram, setNeedProgram] = useState("");
  const [needCost, setNeedCost] = useState("15000");

  const avgScore = useMemo(() => {
    if (!evaluations.length) return 0;
    return Math.round((evaluations.reduce((s, e) => s + e.finalScore, 0) / evaluations.length) * 10) / 10;
  }, [evaluations]);

  const handleSaveEvaluation = async (e: React.FormEvent) => {
    e.preventDefault();
    const w = workers.find((x) => x.id === evWorkerId);
    if (!w) return onNotify("error", t("Select an employee.", "ሠራተኛ ይምረጡ።"));
    setBusy(true);
    try {
      const criteriaScores = [
        { criterionId: "quality", name: "Work Quality", weightPercent: 30, score: Number(evQuality) },
        { criterionId: "productivity", name: "Productivity & Targets", weightPercent: 30, score: Number(evProductivity) },
        { criterionId: "safety", name: "Safety & Compliance", weightPercent: 20, score: Number(evSafety) },
        { criterionId: "teamwork", name: "Teamwork & Discipline", weightPercent: 20, score: Number(evTeamwork) },
      ];
      const f360Num = ev360Peer ? [Number(ev360Peer)] : [];
      const calc = calculatePerformanceScore({ scores: criteriaScores, feedback360Scores: f360Num, feedback360WeightPercent: 20 });
      const now = new Date().toISOString();
      const record: HrmPerformanceEvaluationRecord = {
        id: sanitizeDocId("HRPERF"),
        workerId: w.id,
        employeeId: w.employeeId || w.id,
        employeeName: w.name,
        workerUserId: w.userId,
        department: w.department,
        position: w.position || w.trade,
        branch: w.assignedProject,
        cycle: evCycle,
        period: evPeriod,
        scores: criteriaScores,
        supervisorScore: calc.supervisorScore,
        feedback360: ev360Peer
          ? [{ reviewerUid: actorUid, reviewerName: actorName, relationship: "Peer", score: Number(ev360Peer), comment: "360 feedback input", submittedAt: now }]
          : [],
        finalScore: calc.finalScore,
        ratingBand: calc.ratingBand,
        supervisorComments: evComments.trim() || undefined,
        pipRequired: calc.pipRequired,
        pipPlan: calc.pipRequired ? evPipPlan.trim() || "Improvement plan required" : undefined,
        pipStatus: calc.pipRequired ? "Active" : "Not Required",
        status: canApprovePerf ? "Approved" : "Pending Review",
        evaluatedBy: actorName,
        evaluatedByUid: actorUid,
        approvedBy: canApprovePerf ? actorName : undefined,
        approvedAt: canApprovePerf ? now : undefined,
        createdAt: now,
        updatedAt: now,
      };
      await saveHrmRecord(HRM_COLLECTIONS.performanceEvaluations, record, {
        actorUid,
        actorName,
        actorRole: currentUserRole,
        action: "CREATE_EVALUATION",
        module: "Performance",
        entityType: "hrmPerformanceEvaluations",
        entityId: record.id,
        summary: `${evCycle} evaluation for ${w.name}: ${calc.finalScore}/100 (${calc.ratingBand})`,
        severity: "INFO",
      });
      setEvComments("");
      setEvPipPlan("");
      setEv360Peer("");
      onNotify("success", t(`Evaluation saved: ${calc.finalScore}/100 (${calc.ratingBand})`, `ግምገማ ተቀምጧል: ${calc.finalScore}/100`));
    } catch (err: any) {
      onNotify("error", err?.message || "Failed to save evaluation.");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveKpi = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const w = kpiScope === "Individual" ? workers.find((x) => x.id === kpiWorkerId) : undefined;
      const targetValue = Number(kpiTarget || 0);
      const actualValue = Number(kpiActual || 0);
      const scorePercent = calculateKpiScorePercent(targetValue, actualValue);
      const now = new Date().toISOString();
      const record: HrmKpiRecord = {
        id: sanitizeDocId("HRKPI"),
        scope: kpiScope,
        department: w?.department || kpiDept,
        workerId: w?.id,
        employeeId: w?.employeeId,
        employeeName: w?.name,
        period: evPeriod,
        cycle: evCycle,
        title: kpiTitle.trim(),
        metricUnit: kpiUnit,
        targetValue,
        actualValue,
        weightPercent: 25,
        scorePercent,
        status: scorePercent >= 100 ? "Achieved" : scorePercent >= 70 ? "Active" : "At Risk",
        createdBy: actorName,
        createdByUid: actorUid,
        createdAt: now,
        updatedAt: now,
      };
      await saveHrmRecord(HRM_COLLECTIONS.kpis, record);
      setKpiTitle("");
      onNotify("success", t("KPI saved.", "KPI ተቀምጧል።"));
    } catch (err: any) {
      onNotify("error", err?.message || "Failed to save KPI.");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProgram = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const now = new Date().toISOString();
      const record: HrmTrainingProgramRecord = {
        id: sanitizeDocId("HRTRN"),
        code: `TRN-${new Date().getFullYear()}-${String(trainingPrograms.length + 1).padStart(3, "0")}`,
        title: tpTitle.trim(),
        category: tpCategory,
        department: tpDept,
        provider: tpProvider.trim() || "Internal",
        location: "Addis Ababa HQ",
        startDate: tpStart,
        endDate: tpEnd,
        durationHours: 16,
        capacity: Number(tpCapacity || 20),
        budgetAmount: Number(tpBudget || 0),
        actualCost: 0,
        annualPlanYear: new Date().getFullYear(),
        status: "Open",
        enrolledWorkerIds: [],
        attendedWorkerIds: [],
        evaluations: [],
        createdBy: actorName,
        createdByUid: actorUid,
        createdAt: now,
        updatedAt: now,
      };
      await saveHrmRecord(HRM_COLLECTIONS.trainingPrograms, record);
      setTpTitle("");
      setTpProvider("");
      onNotify("success", t("Training program created.", "የስልጠና ፕሮግራም ተፈጥሯል።"));
    } catch (err: any) {
      onNotify("error", err?.message || "Failed to save program.");
    } finally {
      setBusy(false);
    }
  };

  const handleEnroll = async (prog: HrmTrainingProgramRecord) => {
    const wid = enrollTarget[prog.id];
    if (!wid) return;
    if (prog.enrolledWorkerIds.includes(wid)) {
      return onNotify("info", t("Employee is already enrolled.", "ሠራተኛው አስቀድሞ ተመዝግቧል።"));
    }
    if (prog.enrolledWorkerIds.length >= prog.capacity) {
      return onNotify("error", t("Training program is full.", "የስልጠና ፕሮግራሙ ሞልቷል።"));
    }
    try {
      await saveHrmRecord(HRM_COLLECTIONS.trainingPrograms, {
        ...prog,
        enrolledWorkerIds: [...prog.enrolledWorkerIds, wid].slice(0, 200),
        updatedAt: new Date().toISOString(),
      });
      onNotify("success", t("Employee registered for training.", "ሠራተኛው ለስልጠና ተመዝግቧል።"));
    } catch (err: any) {
      onNotify("error", err?.message || "Enrollment failed.");
    }
  };

  const handleIssueCert = async (prog: HrmTrainingProgramRecord, workerId: string) => {
    const w = workers.find((x) => x.id === workerId);
    const already = prog.evaluations.some((e) => e.workerId === workerId && e.certificateIssued);
    if (already) return;
    const certNo = `CERT-${prog.code}-${workerId.slice(-4)}`;
    const nextEvals = [
      ...prog.evaluations.filter((e) => e.workerId !== workerId),
      {
        workerId,
        workerName: w?.name || workerId,
        rating: 5,
        effectivenessScore: 90,
        feedback: "Completed training & certified",
        certificateIssued: true,
        certificateNo: certNo,
        submittedAt: new Date().toISOString(),
      },
    ];
    await saveHrmRecord(HRM_COLLECTIONS.trainingPrograms, {
      ...prog,
      attendedWorkerIds: Array.from(new Set([...prog.attendedWorkerIds, workerId])),
      evaluations: nextEvals,
      updatedAt: new Date().toISOString(),
    });
    onNotify("success", t(`Certificate ${certNo} issued.`, `ሰርተፊኬት ${certNo} ተሰጥቷል።`));
  };

  const handleSaveSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    const w = workers.find((x) => x.id === skWorkerId);
    if (!w) return;
    const now = new Date().toISOString();
    await saveHrmRecord(HRM_COLLECTIONS.skillsInventory, {
      id: sanitizeDocId("HRSKL"),
      workerId: w.id,
      employeeId: w.employeeId || w.id,
      employeeName: w.name,
      department: w.department,
      skillName: skName.trim(),
      proficiency: skLevel,
      certified: false,
      careerGoal: skGoal.trim() || undefined,
      updatedBy: actorName,
      updatedByUid: actorUid,
      createdAt: now,
      updatedAt: now,
    });
    setSkName("");
    setSkGoal("");
    onNotify("success", t("Skill & career plan saved.", "ክህሎት እና የሙያ ዕድገት ዕቅድ ተቀምጧል።"));
  };

  const handleSaveNeed = async (e: React.FormEvent) => {
    e.preventDefault();
    const now = new Date().toISOString();
    await saveHrmRecord(HRM_COLLECTIONS.trainingNeeds, {
      id: sanitizeDocId("HRTND"),
      department: needDept,
      skillGap: needGap.trim(),
      priority: "High",
      recommendedProgram: needProgram.trim(),
      targetQuarter: evPeriod,
      estimatedCost: Number(needCost || 0),
      status: "Identified",
      requestedBy: actorName,
      requestedByUid: actorUid,
      createdAt: now,
      updatedAt: now,
    });
    setNeedGap("");
    setNeedProgram("");
    onNotify("success", t("Training need logged.", "የስልጠና ፍላጎት ተመዝግቧል።"));
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-950 border border-slate-800 rounded-2xl p-3">
        <div className="flex flex-wrap gap-2">
          {([
            { id: "performance", label: t("Evaluations & 360°", "ግምገማ እና 360°"), icon: TrendingUp },
            { id: "kpis", label: t("KPIs & Targets", "KPI እና ግቦች"), icon: Target },
            { id: "training", label: t("Training Plans & Calendar", "ስልጠና እና ፕሮግራሞች"), icon: BookOpen },
            { id: "skills", label: t("Skills & Career Plans", "ክህሎት እና የሙያ ዕቅድ"), icon: Award },
          ] as const).map((tab) => (
            <button key={tab.id} onClick={() => setSection(tab.id)} className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${section === tab.id ? "bg-red-600 text-white" : "bg-slate-900 text-slate-300 hover:bg-slate-800"}`}>
              <tab.icon size={14} /> {tab.label}
            </button>
          ))}
        </div>
        <div className="text-xs text-slate-300 font-bold">
          {t("Avg Performance", "አማካይ ውጤት")}: <span className="text-emerald-400 font-mono">{avgScore}%</span>
        </div>
      </div>

      {section === "performance" && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
          {canCreatePerf && (
            <form onSubmit={handleSaveEvaluation} className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3 h-fit">
              <h3 className="text-sm font-extrabold text-white flex items-center gap-2"><Plus size={15} className="text-red-400" /> {t("New Performance Evaluation", "አዲስ የአፈፃፀም ግምገማ")}</h3>
              <select value={evWorkerId} onChange={(e) => setEvWorkerId(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white" required>
                <option value="">{t("Select Employee...", "ሠራተኛ ይምረጡ...")}</option>
                {workers.map((w) => <option key={w.id} value={w.id}>{w.employeeId || w.id} — {w.name}</option>)}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <select value={evCycle} onChange={(e) => setEvCycle(e.target.value as HrmEvaluationCycle)} className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white">
                  <option value="Monthly">Monthly</option>
                  <option value="Quarterly">Quarterly</option>
                  <option value="Annual">Annual</option>
                  <option value="Probation">Probation</option>
                </select>
                <input value={evPeriod} onChange={(e) => setEvPeriod(e.target.value)} placeholder="2026-Q4" className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white" required />
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <label className="text-slate-400">Quality (30%)<input type="number" min="0" max="100" value={evQuality} onChange={(e) => setEvQuality(e.target.value)} className="w-full mt-0.5 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-white" /></label>
                <label className="text-slate-400">Productivity (30%)<input type="number" min="0" max="100" value={evProductivity} onChange={(e) => setEvProductivity(e.target.value)} className="w-full mt-0.5 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-white" /></label>
                <label className="text-slate-400">Safety (20%)<input type="number" min="0" max="100" value={evSafety} onChange={(e) => setEvSafety(e.target.value)} className="w-full mt-0.5 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-white" /></label>
                <label className="text-slate-400">Teamwork (20%)<input type="number" min="0" max="100" value={evTeamwork} onChange={(e) => setEvTeamwork(e.target.value)} className="w-full mt-0.5 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-white" /></label>
              </div>
              <input type="number" min="0" max="100" value={ev360Peer} onChange={(e) => setEv360Peer(e.target.value)} placeholder={t("Optional 360° Peer Score (0-100)", "የ360° አጋር ውጤት (0-100)")} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white" />
              <textarea rows={2} value={evComments} onChange={(e) => setEvComments(e.target.value)} placeholder={t("Supervisor assessment...", "የሱፐርቫይዘር አስተያየት...")} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white" />
              <input value={evPipPlan} onChange={(e) => setEvPipPlan(e.target.value)} placeholder={t("PIP plan (if score < 60)", "የማሻሻያ ዕቅድ (ውጤት < 60)")} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white" />
              <button disabled={busy} type="submit" className="w-full py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold cursor-pointer">
                {t("Calculate & Save Evaluation", "አስላ እና አስቀምጥ")}
              </button>
            </form>
          )}
          <div className={`${canCreatePerf ? "xl:col-span-2" : "xl:col-span-3"} bg-slate-950 border border-slate-800 rounded-2xl p-4 overflow-x-auto`}>
            <table className="w-full text-xs text-left">
              <thead className="text-[11px] uppercase text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-2 pr-3">{t("Employee", "ሠራተኛ")}</th>
                  <th className="py-2 pr-3">{t("Cycle / Period", "ዙር / ወቅት")}</th>
                  <th className="py-2 pr-3">{t("Score", "ውጤት")}</th>
                  <th className="py-2 pr-3">{t("Rating", "ደረጃ")}</th>
                  <th className="py-2 pr-3">PIP</th>
                  <th className="py-2">{t("Status", "ሁኔታ")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {evaluations.length === 0 ? (
                  <tr><td colSpan={6} className="py-8 text-center text-slate-500">{t("No performance evaluations yet.", "ምንም ግምገማ አልተመዘገበም።")}</td></tr>
                ) : evaluations.map((ev) => (
                  <tr key={ev.id} className="text-slate-200">
                    <td className="py-2.5 pr-3"><div className="font-bold text-white">{ev.employeeName}</div><div className="text-[10px] text-slate-500">{ev.department}</div></td>
                    <td className="py-2.5 pr-3">{ev.cycle} · <span className="font-mono">{ev.period}</span></td>
                    <td className="py-2.5 pr-3 font-mono font-bold text-emerald-400">{ev.finalScore}%</td>
                    <td className="py-2.5 pr-3">{ev.ratingBand}</td>
                    <td className="py-2.5 pr-3">{ev.pipRequired ? <span className="text-amber-400 font-bold">Required</span> : "—"}</td>
                    <td className="py-2.5 flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-[10px] font-bold">{ev.status}</span>
                      {canApprovePerf && ev.status === "Pending Review" && (
                        <button onClick={() => saveHrmRecord(HRM_COLLECTIONS.performanceEvaluations, { ...ev, status: "Approved", approvedBy: actorName, approvedAt: new Date().toISOString(), updatedAt: new Date().toISOString() }).then(() => onNotify("success", "Approved"))} className="p-1 rounded bg-emerald-700/30 text-emerald-300 cursor-pointer"><CheckCircle2 size={14} /></button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {section === "kpis" && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
          {canCreatePerf && (
            <form onSubmit={handleSaveKpi} className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3 h-fit">
              <h3 className="text-sm font-extrabold text-white">{t("Configure KPI", "KPI አዋቅር")}</h3>
              <select value={kpiScope} onChange={(e) => setKpiScope(e.target.value as any)} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white">
                <option value="Department">Department KPI</option>
                <option value="Individual">Individual KPI</option>
              </select>
              {kpiScope === "Individual" ? (
                <select value={kpiWorkerId} onChange={(e) => setKpiWorkerId(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white" required>
                  <option value="">Select Employee...</option>
                  {workers.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                </select>
              ) : (
                <input value={kpiDept} onChange={(e) => setKpiDept(e.target.value)} placeholder="Department" className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white" required />
              )}
              <input value={kpiTitle} onChange={(e) => setKpiTitle(e.target.value)} placeholder={t("KPI Title", "የKPI ርዕስ")} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white" required />
              <div className="grid grid-cols-3 gap-2">
                <input type="number" value={kpiTarget} onChange={(e) => setKpiTarget(e.target.value)} placeholder="Target" className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white" />
                <input type="number" value={kpiActual} onChange={(e) => setKpiActual(e.target.value)} placeholder="Actual" className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white" />
                <input value={kpiUnit} onChange={(e) => setKpiUnit(e.target.value)} placeholder="Unit" className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white" />
              </div>
              <button disabled={busy} type="submit" className="w-full py-2 rounded-xl bg-red-600 text-white text-xs font-bold cursor-pointer">{t("Save KPI", "KPI አስቀምጥ")}</button>
            </form>
          )}
          <div className={`${canCreatePerf ? "xl:col-span-2" : "xl:col-span-3"} bg-slate-950 border border-slate-800 rounded-2xl p-4 overflow-x-auto`}>
            <table className="w-full text-xs text-left">
              <thead className="text-[11px] uppercase text-slate-400 border-b border-slate-800">
                <tr><th className="py-2 pr-3">Scope</th><th className="py-2 pr-3">KPI</th><th className="py-2 pr-3">Target / Actual</th><th className="py-2 pr-3">Score</th><th className="py-2">Status</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {kpis.length === 0 ? <tr><td colSpan={5} className="py-8 text-center text-slate-500">{t("No KPIs configured yet.", "KPI ገና አልተዋቀረም።")}</td></tr> : kpis.map((k) => (
                  <tr key={k.id} className="text-slate-200">
                    <td className="py-2 pr-3">{k.scope}<div className="text-[10px] text-slate-500">{k.employeeName || k.department}</div></td>
                    <td className="py-2 pr-3 font-semibold">{k.title}</td>
                    <td className="py-2 pr-3 font-mono">{k.actualValue} / {k.targetValue} {k.metricUnit}</td>
                    <td className="py-2 pr-3 font-mono text-emerald-400">{k.scorePercent}%</td>
                    <td className="py-2"><span className="px-2 py-0.5 rounded bg-slate-800 text-[10px]">{k.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {section === "training" && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
          {canCreateTrain && (
            <div className="space-y-4">
              <form onSubmit={handleSaveProgram} className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3">
                <h3 className="text-sm font-extrabold text-white">{t("Create Training Program", "የስልጠና ፕሮግራም ፍጠር")}</h3>
                <input value={tpTitle} onChange={(e) => setTpTitle(e.target.value)} placeholder={t("Program Title", "የስልጠና ርዕስ")} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white" required />
                <div className="grid grid-cols-2 gap-2">
                  <select value={tpCategory} onChange={(e) => setTpCategory(e.target.value as any)} className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white">
                    <option value="Technical">Technical</option><option value="Safety">Safety</option><option value="Leadership">Leadership</option><option value="Compliance">Compliance</option><option value="Digital / ERP">Digital / ERP</option>
                  </select>
                  <input value={tpDept} onChange={(e) => setTpDept(e.target.value)} placeholder="Department" className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white" />
                </div>
                <input value={tpProvider} onChange={(e) => setTpProvider(e.target.value)} placeholder={t("Trainer / Provider", "አሰልጣኝ / ተቋም")} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white" />
                <div className="grid grid-cols-2 gap-2">
                  <input type="date" value={tpStart} onChange={(e) => setTpStart(e.target.value)} className="px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white" />
                  <input type="date" value={tpEnd} onChange={(e) => setTpEnd(e.target.value)} className="px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white" />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input type="number" value={tpBudget} onChange={(e) => setTpBudget(e.target.value)} placeholder="Budget (ETB)" className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white" />
                  <input type="number" value={tpCapacity} onChange={(e) => setTpCapacity(e.target.value)} placeholder="Capacity" className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white" />
                </div>
                <button disabled={busy} type="submit" className="w-full py-2 rounded-xl bg-red-600 text-white text-xs font-bold cursor-pointer">{t("Save Program", "ፕሮግራም አስቀምጥ")}</button>
              </form>
              <form onSubmit={handleSaveNeed} className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-2.5">
                <h3 className="text-xs font-extrabold text-slate-200">{t("Training Needs Assessment", "የስልጠና ፍላጎት መለየት")} ({trainingNeeds.length})</h3>
                <input value={needDept} onChange={(e) => setNeedDept(e.target.value)} placeholder="Department" className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white" />
                <input value={needGap} onChange={(e) => setNeedGap(e.target.value)} placeholder={t("Identified Skill Gap", "የተለየ የክህሎት ክፍተት")} className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white" required />
                <input value={needProgram} onChange={(e) => setNeedProgram(e.target.value)} placeholder={t("Recommended Program", "የሚመከር ስልጠና")} className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white" required />
                <input type="number" value={needCost} onChange={(e) => setNeedCost(e.target.value)} placeholder="Est. Cost (ETB)" className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white" />
                <button type="submit" className="w-full py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white cursor-pointer">{t("Add Need", "ፍላጎት መዝግብ")}</button>
              </form>
            </div>
          )}
          <div className={`${canCreateTrain ? "xl:col-span-2" : "xl:col-span-3"} space-y-3`}>
            {trainingPrograms.length === 0 ? (
              <div className="bg-slate-950 border border-slate-800 rounded-2xl p-8 text-center text-xs text-slate-500">{t("No training programs scheduled yet.", "ምንም የስልጠና ፕሮግራም ገና አልተመዘገበም።")}</div>
            ) : trainingPrograms.map((p) => (
              <div key={p.id} className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap justify-between gap-2">
                  <div>
                    <div className="font-extrabold text-sm text-white">{p.title}</div>
                    <div className="text-[11px] text-slate-400">{p.code} · {p.category} · {p.provider} · {p.startDate} → {p.endDate}</div>
                  </div>
                  <div className="text-right text-[11px]">
                    <div className="text-emerald-400 font-mono font-bold">Budget: {p.budgetAmount.toLocaleString()} ETB</div>
                    <div className="text-slate-400">{p.enrolledWorkerIds.length}/{p.capacity} {t("enrolled", "ተመዝግበዋል")} · {p.evaluations.filter((e) => e.certificateIssued).length} {t("certs", "ሰርተፊኬት")}</div>
                  </div>
                </div>
                {canEditTrain && (
                  <div className="flex flex-wrap gap-2 items-center pt-2 border-t border-slate-800">
                    <select value={enrollTarget[p.id] || ""} onChange={(e) => setEnrollTarget({ ...enrollTarget, [p.id]: e.target.value })} className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white flex-1 min-w-[160px]">
                      <option value="">{t("Register employee...", "ሠራተኛ መዝግብ...")}</option>
                      {workers.map((w) => <option key={w.id} value={w.id}>{w.employeeId || w.id} — {w.name}</option>)}
                    </select>
                    <button onClick={() => handleEnroll(p)} className="px-3 py-1.5 rounded-lg bg-red-600 text-xs font-bold text-white cursor-pointer">{t("Enroll", "መዝግብ")}</button>
                    {p.enrolledWorkerIds.slice(0, 5).map((wid) => {
                      const w = workers.find((x) => x.id === wid);
                      const hasCert = p.evaluations.some((e) => e.workerId === wid && e.certificateIssued);
                      return (
                        <button key={wid} disabled={hasCert} onClick={() => handleIssueCert(p, wid)} className="px-2 py-1 rounded bg-slate-800 text-[10px] text-slate-200 disabled:opacity-50 cursor-pointer">
                          {w?.name?.split(" ")[0] || wid}: {hasCert ? "✓ Cert" : "Issue Cert"}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {section === "skills" && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
          {canCreateTrain && (
            <form onSubmit={handleSaveSkill} className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3 h-fit">
              <h3 className="text-sm font-extrabold text-white">{t("Add Skill & Career Plan", "ክህሎት እና የሙያ ዕቅድ ጨምር")}</h3>
              <select value={skWorkerId} onChange={(e) => setSkWorkerId(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white" required>
                <option value="">Select Employee...</option>
                {workers.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </select>
              <input value={skName} onChange={(e) => setSkName(e.target.value)} placeholder={t("Skill Name (e.g., Formwork QA, AutoCAD)", "የክህሎት ስም")} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white" required />
              <select value={skLevel} onChange={(e) => setSkLevel(e.target.value as any)} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white">
                <option value="Beginner">Beginner</option><option value="Intermediate">Intermediate</option><option value="Advanced">Advanced</option><option value="Expert">Expert</option>
              </select>
              <input value={skGoal} onChange={(e) => setSkGoal(e.target.value)} placeholder={t("Career Development Goal", "የሙያ ዕድገት ግብ")} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white" />
              <button type="submit" className="w-full py-2 rounded-xl bg-red-600 text-white text-xs font-bold cursor-pointer">{t("Save Skill", "አስቀምጥ")}</button>
            </form>
          )}
          <div className={`${canCreateTrain ? "xl:col-span-2" : "xl:col-span-3"} bg-slate-950 border border-slate-800 rounded-2xl p-4 overflow-x-auto`}>
            <table className="w-full text-xs text-left">
              <thead className="text-[11px] uppercase text-slate-400 border-b border-slate-800">
                <tr><th className="py-2 pr-3">Employee</th><th className="py-2 pr-3">Skill</th><th className="py-2 pr-3">Level</th><th className="py-2">Career Goal</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {skills.length === 0 ? <tr><td colSpan={4} className="py-8 text-center text-slate-500">{t("No skills recorded yet.", "ምንም ክህሎት አልተመዘገበም።")}</td></tr> : skills.map((s) => (
                  <tr key={s.id} className="text-slate-200"><td className="py-2 pr-3 font-bold">{s.employeeName}</td><td className="py-2 pr-3">{s.skillName}</td><td className="py-2 pr-3 text-cyan-300">{s.proficiency}</td><td className="py-2 text-slate-400">{s.careerGoal || "—"}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

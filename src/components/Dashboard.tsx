import React, { useEffect, useMemo, useState } from "react";
import { 
  Users, 
  CheckCircle2, 
  AlertTriangle, 
  TrendingUp, 
  Calendar, 
  ShieldAlert, 
  Award, 
  ChevronRight, 
  Layers,
  Clock,
  ThumbsUp,
  Activity,
  Star,
  MapPin,
  TrendingDown,
  ClipboardCheck
} from "lucide-react";
import {
  Worker,
  Team,
  ProjectZone,
  AttendanceRecord,
  UserRole,
  PerformanceEvaluation,
  AluminumFormworkPanel,
  PanelMovementLog,
  RecruitmentRequestRecord,
  ExcessRecruitmentRequestRecord,
  ErpTask,
} from "../types";
import { BiometricHeatmap } from "./BiometricHeatmap";
import { DbService } from "../services/db";
import { isFirebaseReady, db } from "../firebase";
import {
  canActorApproveRecruitmentStage,
  canRequesterResubmitRecruitmentRequest,
  resolveHrmPermissions,
} from "../services/hrmService";
import { RoleDashboard } from "./RoleDashboard";
import { DashboardKind, resolveDashboardKind } from "../config/roleDashboards";

interface DashboardProps {
  workers: Worker[];
  teams: Team[];
  zones: ProjectZone[];
  attendance: AttendanceRecord[];
  isAmharic: boolean;
  t: (key: string) => string;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onNavigateToTab?: (tab: string) => void;
  currentUserRole: UserRole;
  currentUserProfile?: any;
  evaluations: PerformanceEvaluation[];
  formworkPanels?: AluminumFormworkPanel[];
  panelMovementLogs?: PanelMovementLog[];
  onAddAttendance?: (record: AttendanceRecord) => void;
  recruitmentRequests?: RecruitmentRequestRecord[];
  excessRecruitmentRequests?: ExcessRecruitmentRequestRecord[];
  erpTasks?: ErpTask[];
  hasAccess?: (tab: string) => boolean;
  tabTitle?: (tab: string, isAmharic: boolean) => string;
}

export const Dashboard: React.FC<DashboardProps> = ({
  workers,
  teams,
  zones,
  attendance,
  isAmharic,
  t,
  setActiveTab,
  onNavigateToTab,
  currentUserRole,
  currentUserProfile,
  evaluations,
  formworkPanels = [],
  panelMovementLogs = [],
  onAddAttendance,
  recruitmentRequests: propRecruitmentRequests,
  excessRecruitmentRequests: propExcessRecruitmentRequests,
  erpTasks: propErpTasks,
  hasAccess,
  tabTitle,
}) => {
  const [liveRecRequests, setLiveRecRequests] = useState<RecruitmentRequestRecord[]>([]);
  const [liveExcessRequests, setLiveExcessRequests] = useState<ExcessRecruitmentRequestRecord[]>([]);
  const [liveErpTasks, setLiveErpTasks] = useState<ErpTask[]>([]);

  useEffect(() => {
    if (propRecruitmentRequests !== undefined || !isFirebaseReady || !db) return;
    const unsub = DbService.subscribeRecruitmentRequests(setLiveRecRequests);
    return () => unsub();
  }, [propRecruitmentRequests]);

  useEffect(() => {
    if (propExcessRecruitmentRequests !== undefined || !isFirebaseReady || !db) return;
    const unsub = DbService.subscribeExcessRecruitmentRequests(setLiveExcessRequests);
    return () => unsub();
  }, [propExcessRecruitmentRequests]);

  useEffect(() => {
    if (propErpTasks !== undefined || !isFirebaseReady || !db) return;
    const unsub = DbService.subscribeTasks(setLiveErpTasks);
    return () => unsub();
  }, [propErpTasks]);

  const recruitmentRequests = propRecruitmentRequests ?? liveRecRequests;
  const excessRecruitmentRequests = propExcessRecruitmentRequests ?? liveExcessRequests;
  const erpTasks = propErpTasks ?? liveErpTasks;
  const actorUid = currentUserProfile?.uid || currentUserProfile?.id || String(currentUserRole);
  const hrmPerms = useMemo(() => resolveHrmPermissions(currentUserRole), [currentUserRole]);

  const navigateTarget = (tab: string) => {
    if (onNavigateToTab) {
      onNavigateToTab(tab);
    } else {
      setActiveTab(tab);
    }
  };

  const pendingDepartmentRecruitments = useMemo(
    () =>
      recruitmentRequests.filter(
        (r) =>
          (r.status === "Pending" && canActorApproveRecruitmentStage(currentUserRole, r.workflowStage)) ||
          canRequesterResubmitRecruitmentRequest({
            request: r,
            actorUid,
            actorRole: currentUserRole,
          }) ||
          (hrmPerms.canRegisterApprovedEmployees &&
            r.workflowStage === "Approved" &&
            r.status === "Approved" &&
            Boolean(r.hrRegistrationAuthorized) &&
            (r.hiredCount || 0) < r.requestedCount)
      ),
    [recruitmentRequests, currentUserRole, actorUid, hrmPerms.canRegisterApprovedEmployees]
  );

  const pendingDepartmentRecTasks = useMemo(
    () =>
      erpTasks.filter((task) => {
        if (task.status === "Completed" || task.status === "Cancelled" || task.status === "Rejected") {
          return false;
        }
        const isHrmCategory =
          task.category === "HRM Recruitment Approval" ||
          task.category === "HRM Recruitment Correction" ||
          task.category === "HRM Employee Registration" ||
          task.category === "HRM Excess Recruitment Approval";
        if (!isHrmCategory) return false;
        const matchesUser =
          (Array.isArray(task.assignedToUserIds) && task.assignedToUserIds.includes(actorUid)) ||
          task.assignedToId === actorUid;
        const matchesRole =
          task.assignedToRole === currentUserRole ||
          (task.assignedToRole === UserRole.OFFICE_MANAGER &&
            currentUserRole === UserRole.OFFICE_AND_TECHNICAL_ENGINEERING) ||
          (task.assignedToRole === UserRole.DIRECTOR &&
            (currentUserRole === UserRole.DIRECTOR || currentUserRole === UserRole.HEAD_OFFICE)) ||
          (task.assignedToRole === UserRole.HR_MANAGER && currentUserRole === UserRole.HR);
        return matchesUser || matchesRole || currentUserRole === UserRole.SUPER_ADMIN;
      }),
    [erpTasks, actorUid, currentUserRole]
  );

  const pendingExcessRequests = useMemo(
    () =>
      hrmPerms.canApproveDirectorStage
        ? excessRecruitmentRequests.filter((e) => e.status === "Pending Director")
        : [],
    [excessRecruitmentRequests, hrmPerms.canApproveDirectorStage]
  );
  // Compute Stats
  const totalWorkers = workers.length;
  const presentCount = attendance.filter(a => a.status === "Present" || a.status === "Late").length;
  const absentCount = attendance.filter(a => a.status === "Absent").length;
  const lateCount = attendance.filter(a => a.status === "Late").length;
  const leaveCount = attendance.filter(a => a.status === "Leave").length;

  const activeZonesCount = zones.filter(z => z.status === "In Progress").length;
  const delayedZonesCount = zones.filter(z => z.status === "Delayed" || (z.status === "In Progress" && z.completionPercentage < 60)).length;
  const completedZonesCount = zones.filter(z => z.status === "Completed").length;

  // Dynamic role-specific calculations for the employee management module
  const roleWorkers = useMemo(() => {
    switch (currentUserRole) {
      case UserRole.GANG_CHIEF:
        return workers.filter(w => w.zone === "Zone B" || (w.gangChief && w.gangChief.length > 0));
      case UserRole.TEAM_LEADER:
        return workers.filter(w => w.zone === "Zone A" || (w.teamLeader && w.teamLeader.length > 0));
      case UserRole.SUPERVISOR:
        return workers.filter(w => w.floor === 4 || (w.supervisor && w.supervisor.length > 0));
      default:
        return workers; // Head Office & Time Keeper see all
    }
  }, [currentUserRole, workers]);

  const roleWorkersCount = roleWorkers.length;

  const roleAttendance = useMemo(() => {
    const today = new Date().toISOString().split("T")[0];
    const workerIds = roleWorkers.map(w => w.id);
    return attendance.filter(a => workerIds.includes(a.workerId) && a.date === today);
  }, [roleWorkers, attendance]);

  const rolePresent = roleAttendance.filter(a => a.status === "Present" || a.status === "Late").length;
  const roleLate = roleAttendance.filter(a => a.status === "Late").length;
  const roleAbsent = Math.max(0, roleWorkersCount - rolePresent);

  const roleAvgPerf = useMemo(() => {
    const workerIds = roleWorkers.map(w => w.id);
    const workerEvals = evaluations.filter(ev => workerIds.includes(ev.workerId));
    if (workerEvals.length === 0) return 82;
    return Math.round(workerEvals.reduce((acc, ev) => acc + ev.totalScore, 0) / workerEvals.length);
  }, [roleWorkers, evaluations]);

  const sortedPerformers = useMemo(() => {
    return [...roleWorkers].map(w => {
      const evs = evaluations.filter(e => e.workerId === w.id);
      const avgScore = evs.length > 0 ? Math.round(evs.reduce((sum, e) => sum + e.totalScore, 0) / evs.length) : 82;
      return { ...w, score: avgScore };
    }).sort((a, b) => b.score - a.score);
  }, [roleWorkers, evaluations]);

  const topPerformer = sortedPerformers[0];
  const lowPerformer = sortedPerformers[sortedPerformers.length - 1];

  // Zone distribution
  const zoneDistribution = useMemo(() => {
    const counts: Record<string, number> = {};
    roleWorkers.forEach(w => {
      const z = w.zone || "Zone A";
      counts[z] = (counts[z] || 0) + 1;
    });
    return Object.entries(counts).map(([zone, count]) => ({ zone, count }));
  }, [roleWorkers]);

  // Average safety score from teams
  const avgSafetyScore = teams.length > 0
    ? Math.round(teams.reduce((acc, t) => acc + (t.safetyScore ?? 0), 0) / teams.length) || 92
    : 92;
  const avgQualityScore = teams.length > 0
    ? Math.round(teams.reduce((acc, t) => acc + (t.qualityScore ?? 0), 0) / teams.length) || 88
    : 88;

  // Calculate Overall project progress (completion % of all zones)
  const totalPercentage = zones.reduce((acc, z) => acc + (z.completionPercentage ?? 0), 0);
  const overallProgress = zones.length > 0 ? Math.round(totalPercentage / zones.length) || 0 : 0;

  // Formwork output data for interactive SVG chart (panel installation trend over last 5 days)
  const panelOutputTrend = useMemo(() => {
    console.log(`[Dashboard] Computing panelOutputTrend with ${formworkPanels?.length || 0} formworkPanels and ${panelMovementLogs?.length || 0} panelMovementLogs.`);
    const days: { day: string; dateStr: string; panels: number }[] = [];
    const now = new Date();

    // Generate last 5 days (chronological order)
    for (let i = 4; i >= 0; i--) {
      const d = new Date();
      d.setDate(now.getDate() - i);
      const dateStr = d.toISOString().split("T")[0];
      const dayName = d.toLocaleDateString("en-US", { weekday: "short" });
      days.push({ day: dayName, dateStr, panels: 0 });
    }

    // Accumulate from movement logs
    if (panelMovementLogs && panelMovementLogs.length > 0) {
      panelMovementLogs.forEach((log) => {
        const rawTs = log.timestamp || (log as any).createdAt;
        if (!rawTs) return;
        const logDate = typeof rawTs === "string" ? rawTs.split("T")[0] : new Date(rawTs).toISOString().split("T")[0];
        const match = days.find((d) => d.dateStr === logDate);
        if (match) {
          match.panels += 1;
        }
      });
    }

    // Accumulate from formwork panels
    if (formworkPanels && formworkPanels.length > 0) {
      formworkPanels.forEach((panel) => {
        const rawDate = panel.createdAt || (panel as any).registeredAt || (panel as any).date;
        if (rawDate) {
          const panelDate = typeof rawDate === "string" ? rawDate.split("T")[0] : new Date(rawDate).toISOString().split("T")[0];
          const match = days.find((d) => d.dateStr === panelDate);
          if (match) {
            match.panels += panel.quantity || 1;
          }
        }
      });
    }

    const totalCalculatedPanels = days.reduce((sum, d) => sum + d.panels, 0);

    // If zero matches for current date range (due to historical seed timestamps), map to recorded dates or spread recorded activity
    if (totalCalculatedPanels === 0) {
      const dateMap: Record<string, number> = {};
      (panelMovementLogs || []).forEach((log) => {
        const rawTs = log.timestamp || (log as any).createdAt;
        if (rawTs) {
          const d = typeof rawTs === "string" ? rawTs.split("T")[0] : new Date(rawTs).toISOString().split("T")[0];
          dateMap[d] = (dateMap[d] || 0) + 1;
        }
      });
      (formworkPanels || []).forEach((p) => {
        const rawDate = p.createdAt || (p as any).registeredAt || (p as any).date;
        if (rawDate) {
          const d = typeof rawDate === "string" ? rawDate.split("T")[0] : new Date(rawDate).toISOString().split("T")[0];
          dateMap[d] = (dateMap[d] || 0) + (p.quantity || 1);
        }
      });

      const sortedDates = Object.keys(dateMap).sort();
      if (sortedDates.length > 0) {
        const recentDates = sortedDates.slice(-5);
        const fallbackResult = recentDates.map((dateStr) => {
          const dObj = new Date(dateStr);
          const dayName = isNaN(dObj.getTime()) ? dateStr : dObj.toLocaleDateString("en-US", { weekday: "short" });
          return {
            day: dayName,
            panels: dateMap[dateStr] || 0
          };
        });
        console.log("[Dashboard] Computed panelOutputTrend (fallback historical dates):", fallbackResult);
        return fallbackResult;
      }
    }

    const trendResult = days.map(({ day, panels }) => ({ day, panels }));
    console.log("[Dashboard] Computed panelOutputTrend (current date range):", trendResult);
    return trendResult;
  }, [panelMovementLogs, formworkPanels]);

  const maxPanels = useMemo(() => {
    const highest = Math.max(...panelOutputTrend.map((p) => p.panels), 0);
    return Math.max(10, highest);
  }, [panelOutputTrend]);

  const dashboardKind = resolveDashboardKind(currentUserRole);
  const fullDashboardKinds: ReadonlySet<DashboardKind> = new Set([
    "executive",
    "hr",
    "siteEngineering",
    "timekeeping",
    "fieldLead",
  ]);
  const hasPendingRecruitmentWork =
    pendingDepartmentRecruitments.length > 0 ||
    pendingExcessRequests.length > 0 ||
    pendingDepartmentRecTasks.length > 0;
  const showFullLegacyDashboard =
    fullDashboardKinds.has(dashboardKind) || hasPendingRecruitmentWork;

  return (
    <div className="space-y-6">
      <RoleDashboard
        currentUserRole={currentUserRole}
        currentUserProfile={currentUserProfile}
        isAmharic={isAmharic}
        data={{
          workers,
          attendance,
          teams,
          zones,
          evaluations,
          formworkPanels,
          panelMovementLogs,
          recruitmentRequests,
          excessRecruitmentRequests,
          erpTasks,
        }}
        hasAccess={hasAccess}
        tabTitle={tabTitle}
        onNavigate={navigateTarget}
      />

      {showFullLegacyDashboard && (
        <>
          {/* Header Banner */}
          <div className="relative bg-gradient-to-r from-slate-900 to-slate-800 rounded-2xl p-6 text-white overflow-hidden shadow-xl border border-slate-700">
        <div className="absolute right-0 top-0 opacity-10">
          <Layers size={250} />
        </div>
        <div className="relative z-10 space-y-2">
          <div className="flex items-center space-x-2">
            <span className="bg-red-600 text-xs uppercase tracking-widest font-semibold px-2.5 py-1 rounded-full">
              Digital Construction ERP System
            </span>
            <span className="flex items-center space-x-1 text-slate-400 text-xs bg-slate-800 px-2 py-1 rounded">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              <span>{isAmharic ? "ኦንላይን" : "Online/Synced"}</span>
            </span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-white font-sans">
            {isAmharic ? "አሉሚኒየም ፎርምወርክ ቁጥጥር" : "Aluminum Formwork Attendance & Productivity"}
          </h1>
          <p className="text-slate-300 text-sm max-w-2xl font-sans">
            {isAmharic 
              ? "የዲጂታል ኮንስትራክሽን ERP ሲስተም መገኘት፣ ምርታማነት፣ ደህንነት እና ጥራት ቁጥጥር በቴክኖሎጂ የተደገፈ ትንበያ ሲስተም።"
              : "Digital Construction ERP's digital command center monitoring real-time cycle times, daily safety audits, spatial workforce allocations, and AI-driven completion predictions."}
          </p>
        </div>
      </div>

      {/* ROLE-BASED COCKPIT PANEL & AUDIT HEURISTIC */}
      <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-xs space-y-5">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="space-y-1">
            <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-red-100 text-red-700 border border-red-200">
              {isAmharic ? "ወቅታዊ የተግባር መለያ" : "Active Role Cockpit"}
            </span>
            <h3 className="text-lg font-bold text-slate-800 flex items-center space-x-2">
              <span>{isAmharic ? "የሥራ ድርሻ እና የተጠቃሚ መግለጫ" : "Authorized Session Console"}</span>
              <span className="text-slate-400 font-normal">|</span>
              <span className="text-red-600 text-sm font-mono">{currentUserRole}</span>
            </h3>
          </div>
          
          <div className="text-xs text-slate-500 font-semibold bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200">
            {isAmharic ? "ደረጃ እና ኃላፊነት:" : "Authority Matrix:"} <span className="text-red-600 font-mono">
              {currentUserRole === UserRole.HEAD_OFFICE ? "Tier-1 (Executive)" :
               currentUserRole === UserRole.TIME_KEEPER ? "Tier-2 (Roster Controller)" :
               currentUserRole === UserRole.TEAM_LEADER ? "Tier-3 (Scheduling & Operations)" :
               currentUserRole === UserRole.GANG_CHIEF ? "Tier-4 (Crew Foreman)" : "Tier-5 (Field Specialist)"}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Active Profile Info */}
          <div className="space-y-3 bg-slate-50/50 p-4 rounded-xl border border-slate-100">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-full bg-slate-900 text-white font-black flex items-center justify-center text-sm shadow-xs">
                {currentUserRole === UserRole.HEAD_OFFICE ? "HO" :
                 currentUserRole === UserRole.PROJECT_MANAGER ? "PM" :
                 currentUserRole === UserRole.TIME_KEEPER ? "TK" :
                 currentUserRole === UserRole.TEAM_LEADER ? "TL" :
                 currentUserRole === UserRole.GANG_CHIEF ? "GC" :
                 currentUserRole === UserRole.SUPERVISOR ? "SV" : "FS"}
              </div>
              <div>
                <span className="font-bold text-slate-800 block text-sm">
                  {currentUserRole === UserRole.HEAD_OFFICE ? "Head Office Manager" :
                   currentUserRole === UserRole.PROJECT_MANAGER ? "Project Manager" :
                   currentUserRole === UserRole.TIME_KEEPER ? "Site Time Keeper" :
                   currentUserRole === UserRole.TEAM_LEADER ? "Team Leader" :
                   currentUserRole === UserRole.GANG_CHIEF ? "Gang Chief" :
                   currentUserRole === UserRole.SUPERVISOR ? "Site Supervisor" :
                   currentUserRole === UserRole.STORE_MANAGER ? "Store Manager" :
                   currentUserRole === UserRole.SITE_MANAGER ? "Site Manager" :
                   currentUserRole === UserRole.WAREHOUSE_MANAGER ? "Warehouse Manager" : "Field Specialist"}
                </span>
                <span className="text-[11px] text-slate-500 font-mono block">
                  ID: {currentUserRole === UserRole.HEAD_OFFICE ? "Digital Construction ERP-HO-01" :
                       currentUserRole === UserRole.PROJECT_MANAGER ? "Digital Construction ERP-PM-01" :
                       currentUserRole === UserRole.WAREHOUSE_MANAGER ? "Digital Construction ERP-WM-01" :
                       currentUserRole === UserRole.STORE_MANAGER ? "Digital Construction ERP-SM-01" :
                       currentUserRole === UserRole.SITE_MANAGER ? "Digital Construction ERP-SM-02" :
                       currentUserRole === UserRole.TIME_KEEPER ? "Digital Construction ERP-TK-01" :
                       currentUserRole === UserRole.TEAM_LEADER ? "Digital Construction ERP-TL-01" :
                       currentUserRole === UserRole.GANG_CHIEF ? "Digital Construction ERP-GC-01" :
                       currentUserRole === UserRole.SUPERVISOR ? "Digital Construction ERP-SV-01" : "Digital Construction ERP-OP-01"}
                </span>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed font-sans">
              {currentUserRole === UserRole.HEAD_OFFICE && (
                isAmharic 
                  ? "የዋና መስሪያ ቤት ኃላፊ ሙሉ ቁጥጥር ያለው ሲሆን የግንባታ ፎቆችን ማቀድ፣ ሰራተኞችን ማስተዳደር፣ ደመወዝ ማጽደቅ እና አጠቃላይ ምርታማነትን መከታተል ይችላል።"
                  : "Head Office has absolute command. Authorized to allocate construction blocks, manage rosters, authorize structural schedules, sign off payroll, and monitor project margins."
              )}
              {currentUserRole === UserRole.PROJECT_MANAGER && (
                isAmharic 
                  ? "የፕሮጀክት ሥራ አስኪያጁ የፕሮጀክቱን አጠቃላይ ሂደት፣ የሀብት አጠቃቀምን እና የሳይት ስራዎችን በበላይነት ይመራል።"
                  : "Project Manager oversees overall site progress, resource allocation, structural milestones, and inter-departmental workflows."
              )}
              {currentUserRole === UserRole.WAREHOUSE_MANAGER && (
                isAmharic 
                  ? "የመጋዘን ሥራ አስኪያጁ የማዕከላዊ መጋዘን እቃዎችን፣ የአሉሚኒየም ፎርምወርክ ፓነሎችንና ማቴሪያሎችን ስርጭትና ክምችት በበላይነት አስተዳድራል።"
                  : "Warehouse Manager oversees central inventory hubs, aluminum formwork stocks, bulk material dispatches, and inter-site transfer logistics."
              )}
              {currentUserRole === UserRole.STORE_MANAGER && (
                isAmharic 
                  ? "የስቶር ሥራ አስኪያጁ ከዋናው መጋዘን ዕቃ መጠየቅ፣ የሳይት ስቶር እቃዎችን መቀበል፣ ለቡድኖች ማደል እና የዕቃዎች ቁጥጥር ያደርጋል።"
                  : "Store Manager requests items from Warehouse Manager, confirms site receipts, issues tools/materials to teams, and manages assigned store operations."
              )}
              {currentUserRole === UserRole.SITE_MANAGER && (
                isAmharic 
                  ? "የሳይት ሥራ አስኪያጁ የሳይት ስቶር ስራዎችን፣ የእቃ መጠየቂያዎችን፣ ርክክብን እና የሳይት አፈጻጸምን ይመራል።"
                  : "Site Manager oversees site store operations, warehouse requisitions, GIV/FATIV receipts, crew allocations, and localized site reporting."
              )}
              {currentUserRole === UserRole.TIME_KEEPER && (
                isAmharic 
                  ? "የመገኘት ተቆጣጣሪው የቡድን መሪዎችን፣ ጋንግ ቺፎችን እና ሳይት ሰራተኞችን የመገኘት ቁጥጥር ይቆጣጠራል። የመለያ ስህተቶችን ማስተካከል እና ሪፖርት ማውጣት ይችላል።"
                  : "Time Keepers manage physical roster entries, biometrics audits, check-in corrections, GPS geofencing exceptions, and overall manpower ratios."
              )}
              {currentUserRole === UserRole.TEAM_LEADER && (
                isAmharic 
                  ? "የስራ ቡድን መሪው የአሉሚኒየም ፎርምወርክ ጊዜ ሰሌዳዎችን ያቅዳል፣ የፓነል ገጠማ ምርታማነትን ይቆጣጠራል፣ እና የእለት ምዝግብ ሪፖርት ለተቆጣጣሪ ያቀርባል።"
                  : "Team Leaders are responsible for physical aluminum formwork schedules, locking pin material logs, panel assembly pace, and scaffolding safety compliance."
              )}
              {currentUserRole === UserRole.GANG_CHIEF && (
                isAmharic 
                  ? "ጋንግ ቺፉ (ፎርማን) የእለት ከእለት የአሉሚኒየም ፓነል ስራዎችን ያስመዘግባል፣ የጥራት ጉድለቶችን (snags) ይለያል፣ እና የደህንነት ስልጠናዎችን (toolbox talks) ይመራል።"
                  : "Gang Chiefs (Foremen) command crews, log actual counts of panels locked/stripped, report alignment defects, and hold site toolbox safety brief talks."
              )}
              {currentUserRole === UserRole.WORKER && (
                isAmharic 
                  ? "የሳይት ሰራተኛው የግል መገኘት ሰዓቱን ያያል፣ በየእለቱ በሚሰራው ስራ ላይ የተሰጠውን የምርታማነት ውጤት ደረጃ እና የስራ ውጤት መከታተል ይችላል።"
                  : "Workers have personal portal access. View daily biometric clock-ins, assigned scaffolding zone coordinates, and personal performance tier rating."
              )}
            </p>
          </div>

          {/* Graphical Reporting Hierarchy Map */}
          <div className="bg-slate-50/50 p-4 rounded-xl border border-slate-100 flex flex-col justify-center space-y-3">
            <span className="text-[10px] block uppercase text-slate-400 font-extrabold tracking-widest text-center font-sans">
              {isAmharic ? "ሪፖርት የማቅረብ ተዋረድ" : "Reporting Hierarchy Tree"}
            </span>
            <div className="flex flex-col space-y-1.5 max-w-xs mx-auto w-full font-sans">
              {[
                { role: UserRole.HEAD_OFFICE, name: isAmharic ? "ዋና መስሪያ ቤት (Director)" : "Head Office (Tier 1)" },
                { role: UserRole.PROJECT_MANAGER, name: isAmharic ? "ፕሮጀክት ማናጀር (PM)" : "Project Manager (Tier 1B)" },
                { role: UserRole.WAREHOUSE_MANAGER, name: isAmharic ? "የመጋዘን ሥራ አስኪያጅ (Warehouse Mgr)" : "Warehouse Manager (Tier 2A)" },
                { role: UserRole.STORE_MANAGER, name: isAmharic ? "የሳይት ስቶር አቃቤ (Store Mgr)" : "Store Manager (Tier 2B)" },
                { role: UserRole.TIME_KEEPER, name: isAmharic ? "መገኘት ተቆጣጣሪ (Time Keeper)" : "Time Keeper (Tier 2C)" },
                { role: UserRole.TEAM_LEADER, name: isAmharic ? "ቡድን መሪ (Team Leader)" : "Team Leader (Tier 3)" },
                { role: UserRole.GANG_CHIEF, name: isAmharic ? "ጋንግ ቺፍ (Gang Chief)" : "Gang Chief (Tier 4)" },
                { role: UserRole.WORKER, name: isAmharic ? "ሳይት ሰራተኛ (Worker)" : "Worker (Tier 5)" }
              ].map((node, index) => {
                const isActive = currentUserRole === node.role;
                return (
                  <div key={index} className="flex items-center">
                    <div className={`w-2 h-2 rounded-full mr-2 shrink-0 ${isActive ? "bg-red-600 ring-4 ring-red-100 animate-pulse" : "bg-slate-300"}`}></div>
                    <div className={`text-[11px] py-1 px-2.5 rounded-md border w-full text-left transition-all ${
                      isActive 
                        ? "bg-slate-950 border-slate-800 text-white font-bold" 
                        : "bg-white border-slate-100 text-slate-500 font-medium"
                    }`}>
                      {node.name}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Role-Based Quick Workflows */}
          <div className="space-y-3 bg-slate-50/50 p-4 rounded-xl border border-slate-100 flex flex-col justify-between">
            <div>
              <span className="text-[10px] block uppercase text-slate-400 font-extrabold tracking-widest font-sans">
                {isAmharic ? "የተፈቀዱ መግቢያዎች" : "Authorized Workflows"}
              </span>
              <p className="text-[11px] text-slate-500 mt-1 mb-3 font-sans">
                {isAmharic ? "በአሁኑ የሥራ ሚናዎ የተፈቀዱትን ክፍሎች በፍጥነት ለመክፈት ከታች ይጫኑ:" : "Quick launch panels permitted under your current credential level:"}
              </p>
            </div>

            <div className="space-y-1.5 font-sans">
              {currentUserRole === UserRole.HEAD_OFFICE && (
                <>
                  {(!hasAccess || hasAccess("admin")) && (
                    <button onClick={() => setActiveTab("admin")} className="w-full text-left px-3 py-2 bg-white hover:bg-slate-100 rounded-lg text-xs font-semibold text-slate-700 border border-slate-200 flex items-center justify-between cursor-pointer">
                      <span>👥 {isAmharic ? "የሰራተኞች አስተዳደር" : "Roster & Employee Hub"}</span>
                      <ChevronRight size={12} className="text-slate-400" />
                    </button>
                  )}
                  {(!hasAccess || hasAccess("predictions")) && (
                    <button onClick={() => setActiveTab("predictions")} className="w-full text-left px-3 py-2 bg-white hover:bg-slate-100 rounded-lg text-xs font-semibold text-slate-700 border border-slate-200 flex items-center justify-between cursor-pointer">
                      <span>🔮 {isAmharic ? "አይአይ ትንበያ ቁጥጥር" : "AI Forecast & Productivity Engine"}</span>
                      <ChevronRight size={12} className="text-slate-400" />
                    </button>
                  )}
                  {(!hasAccess || hasAccess("auditLog")) && (
                    <button onClick={() => setActiveTab("auditLog")} className="w-full text-left px-3 py-2 bg-white hover:bg-slate-100 rounded-lg text-xs font-semibold text-slate-700 border border-slate-200 flex items-center justify-between cursor-pointer">
                      <span>🛡️ {isAmharic ? "የደህንነት ኦዲት መዝገብ" : "System Audit Trail"}</span>
                      <ChevronRight size={12} className="text-slate-400" />
                    </button>
                  )}
                </>
              )}
              {currentUserRole === UserRole.TIME_KEEPER && (
                <>
                  {(!hasAccess || hasAccess("attendance")) && (
                    <button onClick={() => setActiveTab("attendance")} className="w-full text-left px-3 py-2 bg-white hover:bg-slate-100 rounded-lg text-xs font-semibold text-slate-700 border border-slate-200 flex items-center justify-between cursor-pointer">
                      <span>⏰ {isAmharic ? "የዕለት ሰራተኞች መገኘት" : "Worker Attendance Registers"}</span>
                      <ChevronRight size={12} className="text-slate-400" />
                    </button>
                  )}
                  {(!hasAccess || hasAccess("performance")) && (
                    <button onClick={() => setActiveTab("performance")} className="w-full text-left px-3 py-2 bg-white hover:bg-slate-100 rounded-lg text-xs font-semibold text-slate-700 border border-slate-200 flex items-center justify-between cursor-pointer">
                      <span>🏆 {isAmharic ? "የስራ ውጤት ግምገማ" : "Worker Performance Metrics"}</span>
                      <ChevronRight size={12} className="text-slate-400" />
                    </button>
                  )}
                  {(!hasAccess || hasAccess("auditLog")) && (
                    <button onClick={() => setActiveTab("auditLog")} className="w-full text-left px-3 py-2 bg-white hover:bg-slate-100 rounded-lg text-xs font-semibold text-slate-700 border border-slate-200 flex items-center justify-between cursor-pointer">
                      <span>🛡️ {isAmharic ? "የደህንነት ኦዲት መዝገብ" : "System Audit Trail"}</span>
                      <ChevronRight size={12} className="text-slate-400" />
                    </button>
                  )}
                </>
              )}
              {currentUserRole === UserRole.TEAM_LEADER && (
                <>
                  {(!hasAccess || hasAccess("planning")) && (
                    <button onClick={() => setActiveTab("planning")} className="w-full text-left px-3 py-2 bg-white hover:bg-slate-100 rounded-lg text-xs font-semibold text-slate-700 border border-slate-200 flex items-center justify-between cursor-pointer">
                      <span>📅 {isAmharic ? "የግንባታ የጊዜ ሰሌዳ" : "Formwork Gantt Planning"}</span>
                      <ChevronRight size={12} className="text-slate-400" />
                    </button>
                  )}
                  {(!hasAccess || hasAccess("progress")) && (
                    <button onClick={() => setActiveTab("progress")} className="w-full text-left px-3 py-2 bg-white hover:bg-slate-100 rounded-lg text-xs font-semibold text-slate-700 border border-slate-200 flex items-center justify-between cursor-pointer">
                      <span>🏗️ {isAmharic ? "የእለት ፓነል ስራ ምዝገባ" : "Log Daily Panel Progress"}</span>
                      <ChevronRight size={12} className="text-slate-400" />
                    </button>
                  )}
                  {(!hasAccess || hasAccess("safetyQuality")) && (
                    <button onClick={() => setActiveTab("safetyQuality")} className="w-full text-left px-3 py-2 bg-white hover:bg-slate-100 rounded-lg text-xs font-semibold text-slate-700 border border-slate-200 flex items-center justify-between cursor-pointer">
                      <span>⚠️ {isAmharic ? "ደህንነት እና ጥራት ቁጥጥር" : "Formwork Defects & Snags"}</span>
                      <ChevronRight size={12} className="text-slate-400" />
                    </button>
                  )}
                </>
              )}
              {currentUserRole === UserRole.GANG_CHIEF && (
                <>
                  {(!hasAccess || hasAccess("progress")) && (
                    <button onClick={() => setActiveTab("progress")} className="w-full text-left px-3 py-2 bg-white hover:bg-slate-100 rounded-lg text-xs font-semibold text-slate-700 border border-slate-200 flex items-center justify-between cursor-pointer">
                      <span>🏗️ {isAmharic ? "የእለት ፓነል ገጠማ ቁጥር" : "Log Daily Panel Output"}</span>
                      <ChevronRight size={12} className="text-slate-400" />
                    </button>
                  )}
                  {(!hasAccess || hasAccess("safetyQuality")) && (
                    <button onClick={() => setActiveTab("safetyQuality")} className="w-full text-left px-3 py-2 bg-white hover:bg-slate-100 rounded-lg text-xs font-semibold text-slate-700 border border-slate-200 flex items-center justify-between cursor-pointer">
                      <span>⚠️ {isAmharic ? "የጥራት ጉድለቶችን መመዝገብ" : "Log Site Defect Snags"}</span>
                      <ChevronRight size={12} className="text-slate-400" />
                    </button>
                  )}
                </>
              )}
              {currentUserRole === UserRole.WORKER && (
                <>
                  {(!hasAccess || hasAccess("attendance")) && (
                    <button onClick={() => setActiveTab("attendance")} className="w-full text-left px-3 py-2 bg-white hover:bg-slate-100 rounded-lg text-xs font-semibold text-slate-700 border border-slate-200 flex items-center justify-between cursor-pointer">
                      <span>⏰ {isAmharic ? "የእኔ መገኘት ሰሌዳ" : "My Clock-In Logs"}</span>
                      <ChevronRight size={12} className="text-slate-400" />
                    </button>
                  )}
                  {(!hasAccess || hasAccess("progress")) && (
                    <button onClick={() => setActiveTab("progress")} className="w-full text-left px-3 py-2 bg-white hover:bg-slate-100 rounded-lg text-xs font-semibold text-slate-700 border border-slate-200 flex items-center justify-between cursor-pointer">
                      <span>🏗️ {isAmharic ? "የተመደብኩበት ዞን ማሳያ" : "My Scaffolding Zone Assignment"}</span>
                      <ChevronRight size={12} className="text-slate-400" />
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 📊 ROLE-SPECIFIC FIELD METRICS COCKPIT */}
      <div className="bg-slate-900 text-white rounded-2xl border border-slate-800 p-6 space-y-6 shadow-lg">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="space-y-1">
            <span className="bg-red-600 text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full tracking-wider">
              {isAmharic ? "የሥራ ድርሻ ጥልቅ መረጃዎች" : "Role KPI Analyzer"}
            </span>
            <h3 className="text-base font-bold text-slate-100 flex items-center space-x-2">
              <Star className="text-yellow-500 fill-yellow-500" size={16} />
              <span>{isAmharic ? "በእርስዎ የሥራ ኃላፊነት ስር ያሉ ሰራተኞች እና ምርታማነት መረጃ" : `Field Metrics Cockpit for Acting ${currentUserRole}`}</span>
            </h3>
          </div>
          <div className="text-xs bg-slate-800 text-slate-300 px-3 py-1.5 rounded-lg font-mono border border-slate-700">
            Active Sync Location: <span className="text-red-500 font-bold">
              {currentUserRole === UserRole.HEAD_OFFICE || currentUserRole === UserRole.TIME_KEEPER ? "All Site Sectors" : "FL 4 Block B"}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          {/* Stat 1: Total Assigned */}
          <div className="bg-slate-950 p-4 rounded-xl border border-slate-800/60 space-y-2">
            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Assigned Roster</span>
            <div className="flex items-baseline space-x-1.5">
              <span className="text-3xl font-black font-sans text-white">{roleWorkersCount}</span>
              <span className="text-xs text-slate-400">workers</span>
            </div>
            <p className="text-[10px] text-slate-500">Synchronized and active in your dashboard view.</p>
          </div>

          {/* Stat 2: Present Today */}
          <div className="bg-slate-950 p-4 rounded-xl border border-slate-800/60 space-y-2">
            <span className="text-[10px] text-emerald-400 font-bold uppercase tracking-wider block">Present Today</span>
            <div className="flex items-baseline space-x-1.5">
              <span className="text-3xl font-black font-sans text-emerald-400">{rolePresent}</span>
              <span className="text-xs text-slate-400">of {roleWorkersCount}</span>
            </div>
            <p className="text-[10px] text-slate-500">{roleLate} late arrival alerts clocked today.</p>
          </div>

          {/* Stat 3: Absent Today */}
          <div className="bg-slate-950 p-4 rounded-xl border border-slate-800/60 space-y-2">
            <span className="text-[10px] text-red-400 font-bold uppercase tracking-wider block">Absent Today</span>
            <div className="flex items-baseline space-x-1.5">
              <span className="text-3xl font-black font-sans text-red-400">{roleAbsent}</span>
              <span className="text-xs text-slate-400">unreported</span>
            </div>
            <p className="text-[10px] text-slate-500">Requires attendance sheet verification.</p>
          </div>

          {/* Stat 4: Average Score */}
          <div className="bg-slate-950 p-4 rounded-xl border border-slate-800/60 space-y-2">
            <span className="text-[10px] text-yellow-500 font-bold uppercase tracking-wider block">Average Performance</span>
            <div className="flex items-baseline space-x-1.5">
              <span className="text-3xl font-black font-sans text-yellow-500">{roleAvgPerf}%</span>
              <span className="text-xs text-slate-400">grade</span>
            </div>
            <p className="text-[10px] text-slate-500">
              Grade: <span className="font-bold text-slate-300">{roleAvgPerf >= 85 ? "Very Good" : "Good"}</span>
            </p>
          </div>

          {/* Stat 5: Performer Alerts */}
          <div className="bg-slate-950 p-4 rounded-xl border border-slate-800/60 text-[10px] text-slate-300 flex flex-col justify-between min-h-[100px]">
            <div>
              <span className="font-bold text-slate-400 uppercase tracking-wider block mb-1">Performer Highlights</span>
              {topPerformer && (
                <div className="flex justify-between items-center bg-slate-900 p-1.5 rounded">
                  <span className="text-emerald-400 font-bold">
                    Top: {String(topPerformer.name ?? topPerformer.id ?? "Worker").split(" ")[0]}
                  </span>
                  <span className="font-mono text-white font-bold">{topPerformer.score}%</span>
                </div>
              )}
            </div>
            {lowPerformer && topPerformer !== lowPerformer ? (
              <div className="flex justify-between items-center bg-slate-900 p-1.5 rounded mt-1">
                <span className="text-amber-400 font-bold">
                  Low: {String(lowPerformer.name ?? lowPerformer.id ?? "Worker").split(" ")[0]}
                </span>
                <span className="font-mono text-white font-bold">{lowPerformer.score}%</span>
              </div>
            ) : (
              <span className="text-slate-500 italic">No low deviation alerts.</span>
            )}
          </div>
        </div>

        {/* Zone Distribution breakdown list */}
        <div className="bg-slate-950/85 p-4 rounded-xl border border-slate-800 space-y-3">
          <span className="text-xs font-bold text-slate-300 block uppercase tracking-wider">👷 Zone-wise Employee Distribution (Active Sync Grouping)</span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
            {zoneDistribution.map(({ zone, count }) => (
              <div key={zone} className="flex items-center justify-between bg-slate-900 p-2.5 rounded-lg border border-slate-800">
                <span className="font-medium text-slate-400">{zone}</span>
                <span className="font-black bg-red-600/20 text-red-400 px-2 py-0.5 rounded font-sans">{count} workers</span>
              </div>
            ))}
            {zoneDistribution.length === 0 && (
              <span className="text-slate-500 italic">No workers assigned to active sectors.</span>
            )}
          </div>
        </div>
      </div>

      {/* Grid of Key Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {/* Present Card */}
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100 flex items-center space-x-4">
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl">
            <Users size={24} />
          </div>
          <div>
            <p className="text-xs text-slate-500 font-medium">{t("Workers Present")}</p>
            <h3 className="text-2xl font-bold text-slate-900">{presentCount}</h3>
            <p className="text-xs text-emerald-600 font-semibold flex items-center mt-0.5">
              <span>{totalWorkers > 0 ? Math.round((presentCount / totalWorkers) * 100) : 0}% {isAmharic ? "መገኘት" : "Rate"}</span>
            </p>
          </div>
        </div>

        {/* Absent / Late Card */}
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100 flex items-center space-x-4">
          <div className="p-3 bg-amber-50 text-amber-600 rounded-xl">
            <Clock size={24} />
          </div>
          <div>
            <p className="text-xs text-slate-500 font-medium">{t("Late")} / {t("Absent")}</p>
            <h3 className="text-2xl font-bold text-slate-900">{lateCount} / {absentCount}</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {leaveCount} {t("Leave")}
            </p>
          </div>
        </div>

        {/* Active Zones */}
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100 flex items-center space-x-4">
          <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
            <Layers size={24} />
          </div>
          <div>
            <p className="text-xs text-slate-500 font-medium">{t("Active Zones")}</p>
            <h3 className="text-2xl font-bold text-slate-900">{activeZonesCount}</h3>
            <p className="text-xs text-blue-600 font-semibold mt-0.5">
              {completedZonesCount} {isAmharic ? "የተጠናቀቁ" : "Completed"}
            </p>
          </div>
        </div>

        {/* Delayed Zones */}
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100 flex items-center space-x-4">
          <div className="p-3 bg-red-50 text-red-600 rounded-xl">
            <AlertTriangle size={24} />
          </div>
          <div>
            <p className="text-xs text-slate-500 font-medium">{t("Delayed Zones")}</p>
            <h3 className="text-2xl font-bold text-slate-900">{delayedZonesCount}</h3>
            <p className="text-xs text-red-600 font-semibold mt-0.5">
              {isAmharic ? "ፈጣን ድጋፍ የሚሹ" : "Needs Intervention"}
            </p>
          </div>
        </div>
      </div>

      {/* PENDING DEPARTMENT MANPOWER & RECRUITMENT TASKS */}
      {(pendingDepartmentRecruitments.length > 0 ||
        pendingExcessRequests.length > 0 ||
        pendingDepartmentRecTasks.length > 0) && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-red-50 text-red-600 border border-red-100">
                <ClipboardCheck size={18} />
              </div>
              <div>
                <h2 className="text-sm font-extrabold text-slate-900">
                  {isAmharic
                    ? `የክፍልዎ የሰው ኃይል እና የቅጥር ተግባራት (${pendingDepartmentRecruitments.length + pendingExcessRequests.length + pendingDepartmentRecTasks.length})`
                    : `Pending Department Manpower & Recruitment Tasks (${pendingDepartmentRecruitments.length + pendingExcessRequests.length})`}
                </h2>
                <p className="text-[11px] text-slate-500">
                  {isAmharic
                    ? "በክፍልዎ ደረጃ ማጽደቅ፣ ማስተካከል ወይም የሠራተኛ ምዝገባ የሚጠባበቁ የቅጥር ጥያቄዎች"
                    : `Actionable recruitment stages, excess manpower alerts, returned requests, and onboarding tasks assigned to ${currentUserRole}`}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigateTarget("hrmEnterprise:recruitment")}
              className="px-3.5 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <span>{isAmharic ? "ወደ HRM ቅጥር ሂድ" : "Open Recruitment Workflow"}</span>
              <ChevronRight size={14} />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {pendingExcessRequests.map((exc) => (
              <div
                key={`dept-exc-${exc.id}`}
                className="p-3.5 rounded-xl border border-rose-300 bg-rose-50/80 text-xs space-y-2 shadow-2xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-extrabold text-rose-900">{exc.requestNo}</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-600 text-white">
                    EXCESS RECRUITMENT ALERT
                  </span>
                </div>
                <div className="font-bold text-rose-950">
                  +{exc.excessCount}x {exc.jobPosition} · {exc.project}
                </div>
                <div className="text-[11px] text-rose-800">
                  Ref: {exc.recruitmentRequestNo} ({exc.registeredCountSnapshot}/{exc.approvedQuantitySnapshot} filled) · Dept: {exc.department}
                </div>
                <div className="text-[11px] text-rose-700 line-clamp-2">{exc.justification}</div>
                <button
                  type="button"
                  onClick={() => navigateTarget("hrmEnterprise:recruitment")}
                  className="w-full py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-[11px] font-bold cursor-pointer"
                >
                  Review Excess Request (Director)
                </button>
              </div>
            ))}
            {pendingDepartmentRecruitments.map((req) => {
              const isReturned = req.workflowStage === "Returned for Correction";
              const isHrReady = req.workflowStage === "Approved" && req.hrRegistrationAuthorized;
              const registered = Number(req.hiredCount || 0);
              const approved = Number(req.requestedCount || 0);
              return (
                <div
                  key={`dept-rec-${req.id}`}
                  className={`p-3.5 rounded-xl border text-xs space-y-2 ${
                    isReturned
                      ? "bg-amber-50/70 border-amber-200"
                      : isHrReady
                      ? "bg-emerald-50/70 border-emerald-200"
                      : "bg-slate-50 border-slate-200"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-extrabold text-slate-900">{req.requestNo}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        isReturned
                          ? "bg-amber-100 text-amber-800"
                          : isHrReady
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-blue-100 text-blue-800"
                      }`}
                    >
                      {req.workflowStage === "Pending Office Manager"
                        ? "Pending Office Engineer Manager"
                        : isHrReady
                        ? "HR Registration Authorized"
                        : req.workflowStage}
                    </span>
                  </div>
                  <div className="font-bold text-slate-800">
                    {req.requestedCount}x {req.jobPosition} · {req.project}
                  </div>
                  <div className="text-[11px] text-slate-600 flex items-center justify-between gap-2">
                    <span>
                      Dept: {req.department} · Requested by {req.requestedBy}
                    </span>
                    {isHrReady && (
                      <span className="font-bold text-emerald-800 whitespace-nowrap">
                        {registered}/{approved} Registered
                      </span>
                    )}
                  </div>
                  {req.stageSummary && (
                    <div className="text-[11px] text-slate-500 truncate">{req.stageSummary}</div>
                  )}
                  <button
                    type="button"
                    onClick={() => navigateTarget("hrmEnterprise:recruitment")}
                    className="w-full py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer"
                  >
                    {isReturned
                      ? "Revise & Resubmit"
                      : isHrReady
                      ? "Register Approved Employee"
                      : "Review & Decide"}
                  </button>
                </div>
              );
            })}
            {pendingDepartmentRecruitments.length === 0 &&
              pendingExcessRequests.length === 0 &&
              pendingDepartmentRecTasks.map((task) => (
                <div
                  key={`dept-task-${task.id}`}
                  className="p-3.5 rounded-xl border bg-slate-50 border-slate-200 text-xs space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-extrabold text-slate-900">{task.taskId}</span>
                    <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[10px] font-bold">
                      {task.status}
                    </span>
                  </div>
                  <div className="font-bold text-slate-800">{task.taskName}</div>
                  <div className="text-[11px] text-slate-600 line-clamp-2">{task.description}</div>
                  <button
                    type="button"
                    onClick={() => navigateTarget("hrmEnterprise:recruitment")}
                    className="w-full py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer"
                  >
                    Open Task in HRM Recruitment
                  </button>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* BIOMETRIC REAL-TIME HEATMAP MODULE */}
      <BiometricHeatmap 
        workers={workers} 
        attendance={attendance} 
        isAmharic={isAmharic}
        onAddAttendance={onAddAttendance}
      />

      {/* Main Row: Progress Chart & Scores */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Progress and Chart - 2 columns on desktop */}
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 lg:col-span-2 space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-center space-x-2">
                <h2 className="text-lg font-bold text-slate-900">{isAmharic ? "ዕለታዊ የፓነል ገጠማ ምርታማነት" : "Daily Aluminum Panel Assembly Trend"}</h2>
                <span className="text-[10px] font-semibold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full border border-emerald-200">
                  {isAmharic ? "እውነተኛ መዝገብ" : "Live Log Data"}
                </span>
              </div>
              <p className="text-xs text-slate-500">{isAmharic ? "ባለፉት 5 ቀናት የተገጠመው የፓነል ብዛት ማሳያ (መዝገቡን ለመክፈት ቻርቱን ይጫኑ)" : "Number of panels locked per day (Click chart to open full panel log)"}</p>
            </div>
            {(!hasAccess || hasAccess("formworkManagement")) && (
              <button 
                onClick={() => setActiveTab("formworkManagement")}
                className="flex items-center space-x-1 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-medium transition-colors shadow-sm"
                title={isAmharic ? "ወደ የፓነል ማኔጅመንት መዝገብ ይለፉ" : "Go to Formwork Panel Management"}
              >
                <span>{isAmharic ? "ዝርዝር መዝገብ" : "View Inventory"}</span>
                <ChevronRight size={14} />
              </button>
            )}
          </div>

          {/* Scale Legend Explanation Banner */}
          <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-between text-[11px] text-slate-600">
            <div className="flex items-center space-x-2">
              <span className="w-2 h-2 rounded-full bg-slate-800"></span>
              <span>
                {isAmharic 
                  ? `የቻርቱ የላይኛው ወሰን (${maxPanels} Panels) = በ 5 ቀን ውስጥ የተመዘገበ ከፍተኛ ገጠማ | መካከለኛው (${Math.round(maxPanels / 2)} Panels) = የገበታው አጋማሽ ወሰን` 
                  : `Top scale (${maxPanels} Panels) = Peak daily assembly in 5 days | Mid scale (${Math.round(maxPanels / 2)} Panels) = 50% midpoint indicator`}
              </span>
            </div>
            {(!hasAccess || hasAccess("warehouseSiteStore")) && (
              <button 
                onClick={() => setActiveTab("warehouseSiteStore")}
                className="text-xs text-red-600 hover:text-red-700 font-bold underline ml-2 whitespace-nowrap"
              >
                {isAmharic ? "የመጋዘን ስቶክ" : "Warehouse Stock"}
              </button>
            )}
          </div>

          {/* Interactive SVG Custom Chart */}
          <div 
            className={`relative h-48 w-full flex items-end justify-between px-2 pt-4 border-b border-slate-100 ${(!hasAccess || hasAccess("formworkManagement")) ? "cursor-pointer group/chart" : ""}`}
            onClick={() => {
              if (!hasAccess || hasAccess("formworkManagement")) {
                setActiveTab("formworkManagement");
              }
            }}
            title={(!hasAccess || hasAccess("formworkManagement")) ? (isAmharic ? "የፓነል ዝርዝር መዝገብ ለመክፈት እዚህ ይጫኑ" : "Click anywhere on chart to open panel inventory") : undefined}
          >
            {/* Guide gridlines */}
            <div className="absolute inset-0 flex flex-col justify-between pointer-events-none text-[10px] text-slate-400 font-mono">
              <div className="border-b border-dashed border-slate-200 w-full pt-1 flex items-center justify-between">
                <span className="bg-slate-100 px-1.5 py-0.5 rounded text-slate-700 font-bold">{maxPanels} Panels (የላይኛው ወሰን)</span>
                <span className="text-[9px] text-slate-400">{isAmharic ? "ከፍተኛ የገጠማ ደረጃ" : "Peak Scale Limit"}</span>
              </div>
              <div className="border-b border-dashed border-slate-200 w-full flex items-center justify-between">
                <span className="bg-slate-50 px-1.5 py-0.5 rounded text-slate-600">{Math.round(maxPanels / 2)} Panels (የመካከለኛው ወሰን)</span>
                <span className="text-[9px] text-slate-400">{isAmharic ? "አጋማሽ ወሰን (50%)" : "50% Midpoint"}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">0 Panels</span>
                <span className="text-[9px] text-slate-400">{isAmharic ? "መነሻ" : "Baseline"}</span>
              </div>
            </div>

            {/* Render Bars */}
            {panelOutputTrend.map((item, index) => {
              const barHeight = `${(item.panels / maxPanels) * 100}%`;
              return (
                <div 
                  key={index} 
                  className={`relative flex flex-col items-center flex-1 group z-10 ${(!hasAccess || hasAccess("formworkManagement")) ? "cursor-pointer" : ""}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!hasAccess || hasAccess("formworkManagement")) {
                      setActiveTab("formworkManagement");
                    }
                  }}
                >
                  {/* Tooltip on hover */}
                  <div className="absolute bottom-full mb-2 bg-slate-900 text-white text-[11px] px-2.5 py-1 rounded-md opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none whitespace-nowrap shadow-md">
                    <span className="font-bold text-emerald-400">{item.day}:</span> {item.panels} {isAmharic ? "ፓነሎች ተገጥመዋል" : "Panels Assembled"}
                  </div>
                  {/* Visual Bar */}
                  <div 
                    className={`w-10 bg-slate-800 group-hover:bg-red-600 group-hover:scale-105 rounded-t-lg transition-all duration-200 shadow-sm ${(!hasAccess || hasAccess("formworkManagement")) ? "cursor-pointer" : ""}`}
                    style={{ height: barHeight }}
                  ></div>
                  <button 
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!hasAccess || hasAccess("formworkManagement")) {
                        setActiveTab("formworkManagement");
                      }
                    }}
                    className="text-[11px] font-bold text-slate-600 group-hover:text-red-600 mt-2 font-mono transition-colors hover:underline"
                  >
                    {item.day}
                  </button>
                </div>
              );
            })}
          </div>

          {/* Project Completion Bar */}
          <div className="bg-slate-50 p-4 rounded-xl space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="font-semibold text-slate-800 flex items-center space-x-1.5">
                <Layers size={16} className="text-slate-600" />
                <span>{isAmharic ? "አጠቃላይ የፎርምወርክ ፕሮጀክት ሂደት" : "Overall Aluminum Formwork Progress"}</span>
              </span>
              <span className="font-bold text-slate-900">{overallProgress}%</span>
            </div>
            <div className="w-full bg-slate-200 h-3 rounded-full overflow-hidden">
              <div 
                className="bg-red-600 h-full rounded-full transition-all duration-1000"
                style={{ width: `${overallProgress}%` }}
              ></div>
            </div>
            <p className="text-[11px] text-slate-500">
              {isAmharic 
                ? "* በ 20 ፎቆች ውስጥ ካሉት ዞኖች ማጠናቀቂያ አንፃር የተሰላ" 
                : "* Calculated across all planned building blocks, towers, and structural zones."}
            </p>
          </div>
        </div>

        {/* Quality, Safety Index & Mini KPI Indicators */}
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 space-y-6">
          <h2 className="text-lg font-bold text-slate-900">{isAmharic ? "የደህንነት እና ጥራት ደረጃ" : "Safety & Quality Audit Index"}</h2>
          
          {/* Circular Gauges */}
          <div className="grid grid-cols-2 gap-4">
            
            {/* Safety Score Circular Widget */}
            <div className="flex flex-col items-center justify-center space-y-2">
              <div className="relative w-24 h-24 flex items-center justify-center">
                {/* SVG Radial circle */}
                <svg className="w-full h-full transform -rotate-90">
                  <circle cx="48" cy="48" r="40" stroke="#f1f5f9" strokeWidth="8" fill="transparent" />
                  <circle cx="48" cy="48" r="40" stroke="#059669" strokeWidth="8" fill="transparent" 
                    strokeDasharray={251.2}
                    strokeDashoffset={251.2 - (251.2 * avgSafetyScore) / 100}
                  />
                </svg>
                <div className="absolute text-center">
                  <span className="text-lg font-extrabold text-slate-900">{avgSafetyScore}%</span>
                  <p className="text-[9px] text-emerald-600 font-bold uppercase tracking-wider">Safe</p>
                </div>
              </div>
              <span className="text-xs font-semibold text-slate-700">{t("Safety Score")}</span>
            </div>

            {/* Quality Score Circular Widget */}
            <div className="flex flex-col items-center justify-center space-y-2">
              <div className="relative w-24 h-24 flex items-center justify-center">
                {/* SVG Radial circle */}
                <svg className="w-full h-full transform -rotate-90">
                  <circle cx="48" cy="48" r="40" stroke="#f1f5f9" strokeWidth="8" fill="transparent" />
                  <circle cx="48" cy="48" r="40" stroke="#2563eb" strokeWidth="8" fill="transparent" 
                    strokeDasharray={251.2}
                    strokeDashoffset={251.2 - (251.2 * avgQualityScore) / 100}
                  />
                </svg>
                <div className="absolute text-center">
                  <span className="text-lg font-extrabold text-slate-900">{avgQualityScore}%</span>
                  <p className="text-[9px] text-blue-600 font-bold uppercase tracking-wider">Quality</p>
                </div>
              </div>
              <span className="text-xs font-semibold text-slate-700">{t("Quality Score")}</span>
            </div>

          </div>

          <div className="border-t border-slate-100 pt-4 space-y-3 text-sm">
            <div className="flex items-center justify-between text-slate-600">
              <span className="flex items-center space-x-1.5">
                <ShieldAlert size={16} className="text-emerald-500" />
                <span>{isAmharic ? "ዕለታዊ ቶልቦክስ ስብሰባ" : "Daily Toolbox Meetings"}</span>
              </span>
              <span className="bg-emerald-100 text-emerald-800 text-xs px-2 py-0.5 rounded font-semibold">
                {isAmharic ? "ተካሂዷል" : "Completed"}
              </span>
            </div>

            <div className="flex items-center justify-between text-slate-600">
              <span className="flex items-center space-x-1.5">
                <AlertTriangle size={16} className="text-amber-500" />
                <span>{isAmharic ? "ያልተፈቱ የአሰላለፍ ጉድለቶች" : "Open Snags"}</span>
              </span>
              <span className="bg-amber-100 text-amber-800 text-xs px-2 py-0.5 rounded font-semibold">
                2 {isAmharic ? "ጉድለቶች" : "Active"}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Rankings: Top Workers & Top Teams */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        
        {/* Top Workers List */}
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900 flex items-center space-x-2">
              <Award className="text-yellow-500" size={20} />
              <span>{t("Top Performing Workers")}</span>
            </h2>
            {(!hasAccess || hasAccess("performance")) && (
              <button 
                onClick={() => setActiveTab("performance")}
                className="text-xs text-red-600 hover:text-red-700 font-semibold flex items-center space-x-1"
              >
                <span>{isAmharic ? "ሁሉንም አሳይ" : "View All"}</span>
                <ChevronRight size={14} />
              </button>
            )}
          </div>

          <div className="divide-y divide-slate-100">
            {workers.slice(0, 3).map((w, index) => {
              // Mock rank score
              const scores = [96, 94, 87];
              return (
                <div key={w.id} className="flex items-center justify-between py-3">
                  <div className="flex items-center space-x-3">
                    <span className="w-6 h-6 flex items-center justify-center bg-slate-100 rounded-full text-xs font-bold text-slate-600 font-mono">
                      {index + 1}
                    </span>
                    <div>
                      <h4 className="text-sm font-semibold text-slate-800">{w.name || w.id || "Worker"}</h4>
                      <p className="text-[11px] text-slate-500 font-mono">{w.id} | {w.trade || "—"}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="bg-emerald-50 text-emerald-700 text-xs font-bold px-2.5 py-1 rounded-full">
                      {scores[index] || 85} Score
                    </span>
                    <p className="text-[10px] text-slate-400 mt-0.5">{isAmharic ? "እጅግ በጣም ጥሩ" : "Excellent"}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Top Teams List */}
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900 flex items-center space-x-2">
              <Activity className="text-blue-500" size={20} />
              <span>{t("Top Performing Teams")}</span>
            </h2>
            {(!hasAccess || hasAccess("performance")) && (
              <button 
                onClick={() => setActiveTab("performance")}
                className="text-xs text-red-600 hover:text-red-700 font-semibold flex items-center space-x-1"
              >
                <span>{isAmharic ? "ሁሉንም አሳይ" : "View All"}</span>
                <ChevronRight size={14} />
              </button>
            )}
          </div>

          <div className="divide-y divide-slate-100">
            {teams.slice(0, 3).map((team, index) => {
              return (
                <div key={team.id} className="flex items-center justify-between py-3">
                  <div className="flex items-center space-x-3">
                    <span className="w-6 h-6 flex items-center justify-center bg-slate-100 rounded-full text-xs font-bold text-slate-600 font-mono">
                      {index + 1}
                    </span>
                    <div>
                      <h4 className="text-sm font-semibold text-slate-800">{team.name}</h4>
                      <p className="text-[11px] text-slate-500">{team.department}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="bg-blue-50 text-blue-700 text-xs font-bold px-2.5 py-1 rounded-full">
                      {team.averageProductivity}% Prod
                    </span>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      {team.safetyScore}% Safety | {team.qualityScore}% Quality
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

      </div>

      {/* Ethiopian Site Location Banner */}
      <div className="bg-slate-50 rounded-xl p-4 flex flex-col sm:flex-row items-center justify-between border border-slate-100">
        <div className="flex items-center space-x-3 text-sm text-slate-600 mb-3 sm:mb-0">
          <Calendar size={18} className="text-red-600" />
          <span>
            {isAmharic 
              ? "የቦሌ ሃይትስ ሳይት - ግንባታ ሂደት ሪፖርት ማሳያ" 
              : "Bole Heights Construction Site Command Center – Sync active."}
          </span>
        </div>
        <span className="text-xs font-mono text-slate-400 bg-white px-3 py-1 rounded-full shadow-xs border border-slate-200">
          UTC: 2026-07-02
        </span>
      </div>
        </>
      )}
    </div>
  );
};

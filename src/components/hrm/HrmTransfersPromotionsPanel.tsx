import React, { useMemo, useState } from "react";
import {
  ArrowRightLeft,
  Award,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Lock,
  Search,
  Trash2,
  TrendingUp,
  XCircle,
} from "lucide-react";
import type {
  EmployeeTransferRecord,
  HrmLifecycleEventRecord,
  HrmRoleAssignmentRecord,
  UserRole,
  Worker,
} from "../../types";
import { DbService } from "../../services/db";
import {
  HRM_COLLECTIONS,
  createHrmInAppNotification,
  deleteHrmRecord,
  logHrmAuditEvent,
  sanitizeDocId,
  saveHrmRecord,
} from "../../services/hrm/hrmEnterpriseService";
import { canPerformHrmAction } from "../../services/hrm/hrmPermissions";
import {
  exportHrmEnterpriseExcel,
  exportHrmEnterprisePdf,
  exportPromotionLetterPdf,
  exportTransferLetterPdf,
} from "../../services/hrm/hrmExportUtils";

interface Props {
  isAmharic?: boolean;
  currentUserRole: UserRole;
  hrAssignment?: HrmRoleAssignmentRecord | null;
  actorUid: string;
  actorName: string;
  workers: Worker[];
  projectNames: string[];
  employeeTransfers: EmployeeTransferRecord[];
  lifecycleEvents: HrmLifecycleEventRecord[];
  canEditEmployeeProfiles: boolean;
  onUpdateWorker: (w: Worker) => Promise<void> | void;
  onLogAction: (action: string, details: string) => void;
  onNotify: (type: "success" | "error" | "info", text: string) => void;
}

function inferLocationType(w?: Partial<Worker>): "Head Office" | "Construction Site" {
  if (w?.workLocationType === "Head Office") return "Head Office";
  const site = String(w?.assignedProject || w?.currentSite || "").toLowerCase();
  if (site.includes("head office")) return "Head Office";
  return "Construction Site";
}

export const HrmTransfersPromotionsPanel: React.FC<Props> = ({
  isAmharic,
  currentUserRole,
  hrAssignment,
  actorUid,
  actorName,
  workers,
  projectNames,
  employeeTransfers,
  lifecycleEvents,
  canEditEmployeeProfiles,
  onUpdateWorker,
  onLogAction,
  onNotify,
}) => {
  const t = (en: string, am: string) => (isAmharic ? am : en);
  const [section, setSection] = useState<"transfers" | "promotions">("transfers");
  const [search, setSearch] = useState("");
  const [siteFilter, setSiteFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [busy, setBusy] = useState(false);

  const canCreatePromotion = canPerformHrmAction({
    baseRole: currentUserRole,
    hrAssignment,
    domain: "lifecycle",
    action: "create",
  });
  const canApprovePromotion = canPerformHrmAction({
    baseRole: currentUserRole,
    hrAssignment,
    domain: "lifecycle",
    action: "approve",
  });
  const canDeletePromotion = canPerformHrmAction({
    baseRole: currentUserRole,
    hrAssignment,
    domain: "lifecycle",
    action: "delete",
  });
  const canExport = canPerformHrmAction({
    baseRole: currentUserRole,
    hrAssignment,
    domain: "lifecycle",
    action: "export",
  });

  // ── Transfer Form State ──────────────────────────────────────────
  const [trWorkerId, setTrWorkerId] = useState(workers[0]?.id || "");
  const [trToLocationType, setTrToLocationType] = useState<"Head Office" | "Construction Site">("Construction Site");
  const [trToProject, setTrToProject] = useState(projectNames[0] || "Head Office");
  const [trToDepartment, setTrToDepartment] = useState("");
  const [trToPosition, setTrToPosition] = useState("");
  const [trEffectiveDate, setTrEffectiveDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [trReason, setTrReason] = useState("");

  // ── Promotion Form State ─────────────────────────────────────────
  const [prWorkerId, setPrWorkerId] = useState(workers[0]?.id || "");
  const [prNewPosition, setPrNewPosition] = useState("");
  const [prNewDepartment, setPrNewDepartment] = useState("");
  const [prNewBranch, setPrNewBranch] = useState("");
  const [prNewSalary, setPrNewSalary] = useState("");
  const [prEffectiveDate, setPrEffectiveDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [prNotes, setPrNotes] = useState("");
  const [rejectModal, setRejectModal] = useState<{ id: string; reason: string } | null>(null);

  const selectedTrWorker = useMemo(
    () => workers.find((w) => w.id === trWorkerId) || workers[0] || null,
    [workers, trWorkerId]
  );
  const selectedPrWorker = useMemo(
    () => workers.find((w) => w.id === prWorkerId) || workers[0] || null,
    [workers, prWorkerId]
  );

  const promotionEvents = useMemo(
    () =>
      lifecycleEvents
        .filter((ev) => ev.eventType === "Promotion")
        .sort((a, b) => (b.effectiveDate || b.createdAt || "").localeCompare(a.effectiveDate || a.createdAt || "")),
    [lifecycleEvents]
  );

  const filteredTransfers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employeeTransfers
      .filter((tr) => (siteFilter === "all" ? true : tr.toProject === siteFilter || tr.fromProject === siteFilter))
      .filter((tr) =>
        !q
          ? true
          : (tr.workerName || "").toLowerCase().includes(q) ||
            (tr.employeeId || "").toLowerCase().includes(q) ||
            (tr.transferNo || "").toLowerCase().includes(q) ||
            (tr.fromProject || "").toLowerCase().includes(q) ||
            (tr.toProject || "").toLowerCase().includes(q) ||
            (tr.toDepartment || "").toLowerCase().includes(q)
      )
      .sort((a, b) => (b.effectiveDate || b.createdAt || "").localeCompare(a.effectiveDate || a.createdAt || ""));
  }, [employeeTransfers, search, siteFilter]);

  const filteredPromotions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return promotionEvents
      .filter((ev) => (statusFilter === "all" ? true : ev.approvalStatus === statusFilter))
      .filter((ev) =>
        !q
          ? true
          : (ev.employeeName || "").toLowerCase().includes(q) ||
            (ev.employeeId || "").toLowerCase().includes(q) ||
            (ev.previousPosition || "").toLowerCase().includes(q) ||
            (ev.newPosition || "").toLowerCase().includes(q) ||
            (ev.newDepartment || "").toLowerCase().includes(q) ||
            (ev.notes || "").toLowerCase().includes(q)
      );
  }, [promotionEvents, search, statusFilter]);

  const kpis = useMemo(() => {
    const thisMonth = new Date().toISOString().slice(0, 7);
    const transfersThisMonth = employeeTransfers.filter((tr) => (tr.effectiveDate || "").startsWith(thisMonth)).length;
    const pendingPromotions = promotionEvents.filter((ev) => ev.approvalStatus === "Pending").length;
    const approvedPromotions = promotionEvents.filter(
      (ev) => ev.approvalStatus === "Approved" || ev.approvalStatus === "Completed"
    ).length;
    return {
      totalTransfers: employeeTransfers.length,
      transfersThisMonth,
      pendingPromotions,
      approvedPromotions,
    };
  }, [employeeTransfers, promotionEvents]);

  const uniqueSites = useMemo(() => {
    const set = new Set<string>(["Head Office", ...projectNames]);
    employeeTransfers.forEach((tr) => {
      if (tr.fromProject) set.add(tr.fromProject);
      if (tr.toProject) set.add(tr.toProject);
    });
    return Array.from(set).filter(Boolean);
  }, [projectNames, employeeTransfers]);

  // Salary increase live preview for Promotion form
  const salaryPreview = useMemo(() => {
    if (!selectedPrWorker || !prNewSalary.trim()) return null;
    const prev = Number(selectedPrWorker.basicMonthlySalary || 0);
    const next = Number(prNewSalary);
    if (!Number.isFinite(next) || next < 0) return null;
    const diff = next - prev;
    const pct = prev > 0 ? (diff / prev) * 100 : 0;
    return { prev, next, diff, pct };
  }, [selectedPrWorker, prNewSalary]);

  const handleSelectTransferWorker = (workerId: string) => {
    setTrWorkerId(workerId);
    const w = workers.find((x) => x.id === workerId);
    if (w) {
      setTrToDepartment(w.department || "Operations");
      setTrToPosition(w.position || w.trade || "");
    }
  };

  const handleSelectPromotionWorker = (workerId: string) => {
    setPrWorkerId(workerId);
    const w = workers.find((x) => x.id === workerId);
    if (w) {
      setPrNewDepartment(w.department || "Operations");
      setPrNewBranch(w.assignedProject || w.currentSite || "Head Office");
    }
  };

  const handleExecuteTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditEmployeeProfiles) {
      onNotify(
        "error",
        t(
          "According to company policy, only the HR Manager can execute site transfers.",
          "በድርጅቱ ሕግ መሠረት የሠራተኛ ዝውውር መፈጸም የሚችለው HR Manager ብቻ ነው።"
        )
      );
      return;
    }
    const w = selectedTrWorker;
    if (!w) {
      onNotify("error", t("Please select an employee.", "እባክዎ ሠራተኛ ይምረጡ።"));
      return;
    }
    if (!trToProject.trim()) {
      onNotify("error", t("Please select a destination site or project.", "እባክዎ የሚዛወርበትን ሳይት ወይም ፕሮጀክት ይምረጡ።"));
      return;
    }
    setBusy(true);
    try {
      const nowIso = new Date().toISOString();
      const fromLoc = inferLocationType(w);
      const toLoc = trToProject.toLowerCase().includes("head office") ? "Head Office" : trToLocationType;
      const nextDept = trToDepartment.trim() || w.department || "Operations";
      const nextPos = trToPosition.trim() || w.position || w.trade || "Staff";
      const rec: EmployeeTransferRecord = {
        id: sanitizeDocId("TRF"),
        transferNo: `TR-${nowIso.slice(0, 7)}-${Math.floor(100 + Math.random() * 900)}`,
        employeeId: w.employeeId || w.id,
        workerId: w.id,
        workerName: w.name,
        fromWorkLocationType: fromLoc,
        toWorkLocationType: toLoc,
        fromProject: w.assignedProject || w.currentSite || "Unassigned",
        toProject: trToProject.trim(),
        fromDepartment: w.department || "Operations",
        toDepartment: nextDept,
        fromPosition: w.position || w.trade || "Staff",
        toPosition: nextPos,
        effectiveDate: trEffectiveDate,
        reason: trReason.trim() || "Project site deployment rebalance",
        approvedBy: actorName,
        approvedRole: String(currentUserRole),
        status: "Completed",
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      await DbService.saveEmployeeTransfer(rec);
      await onUpdateWorker({
        ...w,
        assignedProject: rec.toProject,
        currentSite: rec.toProject,
        workLocationType: rec.toWorkLocationType,
        department: rec.toDepartment,
        position: rec.toPosition,
        trade: rec.toPosition,
      });

      // Keep lifecycle employment history synchronized without duplicating transfer records
      const lifecycleEntry: HrmLifecycleEventRecord = {
        id: sanitizeDocId("HRLC"),
        workerId: w.id,
        employeeId: rec.employeeId,
        employeeName: w.name,
        eventType: "Transfer",
        effectiveDate: rec.effectiveDate,
        previousBranch: rec.fromProject,
        newBranch: rec.toProject,
        previousDepartment: rec.fromDepartment,
        newDepartment: rec.toDepartment,
        previousPosition: rec.fromPosition,
        newPosition: rec.toPosition,
        previousStatus: w.status,
        newStatus: w.status,
        notes: `${rec.transferNo}: ${rec.reason}`,
        approvalStatus: "Completed",
        approvedBy: actorName,
        approvedByUid: actorUid,
        approvedAt: nowIso,
        createdBy: actorName,
        createdByUid: actorUid,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await saveHrmRecord(HRM_COLLECTIONS.lifecycleEvents, lifecycleEntry).catch(() => {});

      await logHrmAuditEvent({
        actorUid,
        actorName,
        actorRole: currentUserRole,
        action: "EXECUTE_SITE_TRANSFER",
        module: "Transfers",
        entityType: "employeeTransfers",
        entityId: rec.id,
        summary: `Transferred ${w.name} (${rec.employeeId}) from ${rec.fromProject} to ${rec.toProject}`,
        severity: "INFO",
      }).catch(() => {});

      await createHrmInAppNotification({
        title: `Site Transfer: ${w.name}`,
        message: `${rec.fromProject} → ${rec.toProject} (Effective ${rec.effectiveDate})`,
        targetRole: "HR Manager",
        category: "HRM Transfer",
        actorName,
      }).catch(() => {});

      onLogAction(
        "HRM Site Transfer Executed",
        `${w.name}: ${rec.fromWorkLocationType} (${rec.fromProject}) -> ${rec.toWorkLocationType} (${rec.toProject})`
      );
      setTrReason("");
      onNotify(
        "success",
        t(
          `Transferred ${w.name} to ${rec.toProject} (${rec.transferNo}).`,
          `${w.name} ወደ ${rec.toProject} በተሳካ ሁኔታ ተዛውረዋል (${rec.transferNo})።`
        )
      );
    } catch (err: any) {
      onNotify("error", err?.message || t("Transfer failed.", "ዝውውሩ አልተሳካም።"));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitPromotion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreatePromotion) {
      onNotify("error", t("You do not have permission to record promotions.", "የሥራ እድገት የመመዝገብ ፈቃድ የለዎትም።"));
      return;
    }
    const w = selectedPrWorker;
    if (!w) {
      onNotify("error", t("Please select an employee.", "እባክዎ ሠራተኛ ይምረጡ።"));
      return;
    }
    if (!prNewPosition.trim()) {
      onNotify("error", t("Please enter the new promoted position.", "እባክዎ አዲሱን የሥራ መደብ ያስገቡ።"));
      return;
    }
    const parsedSalary = prNewSalary.trim() ? Number(prNewSalary) : undefined;
    if (parsedSalary !== undefined && (!Number.isFinite(parsedSalary) || parsedSalary <= 0)) {
      onNotify("error", t("New salary must be a valid positive number.", "አዲሱ ደመወዝ ትክክለኛ አዎንታዊ ቁጥር መሆን አለበት።"));
      return;
    }

    setBusy(true);
    try {
      const nowIso = new Date().toISOString();
      const autoApprove = canApprovePromotion && canEditEmployeeProfiles;
      const nextDept = prNewDepartment.trim() || w.department || "Operations";
      const nextBranch = prNewBranch.trim() || w.assignedProject || w.currentSite || "Head Office";

      const record: HrmLifecycleEventRecord = {
        id: sanitizeDocId("HRPRO"),
        workerId: w.id,
        employeeId: w.employeeId || w.id,
        employeeName: w.name,
        eventType: "Promotion",
        effectiveDate: prEffectiveDate,
        previousDepartment: w.department || "Operations",
        newDepartment: nextDept,
        previousPosition: w.position || w.trade || "Staff",
        newPosition: prNewPosition.trim(),
        previousBranch: w.assignedProject || w.currentSite || "Unassigned",
        newBranch: nextBranch,
        previousSalary: Number(w.basicMonthlySalary || 0),
        newSalary: parsedSalary,
        previousStatus: w.status,
        newStatus: w.status,
        notes: prNotes.trim() || "Career advancement promotion",
        approvalStatus: autoApprove ? "Approved" : "Pending",
        approvedBy: autoApprove ? actorName : undefined,
        approvedByUid: autoApprove ? actorUid : undefined,
        approvedAt: autoApprove ? nowIso : undefined,
        createdBy: actorName,
        createdByUid: actorUid,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      await saveHrmRecord(HRM_COLLECTIONS.lifecycleEvents, record, {
        actorUid,
        actorName,
        actorRole: currentUserRole,
        action: autoApprove ? "EXECUTE_PROMOTION" : "REQUEST_PROMOTION",
        module: "Promotions",
        entityType: "hrmLifecycleEvents",
        entityId: record.id,
        summary: `Promotion ${record.approvalStatus}: ${w.name} (${record.previousPosition} → ${record.newPosition})`,
        severity: "INFO",
      });

      if (autoApprove) {
        await onUpdateWorker({
          ...w,
          position: record.newPosition || w.position,
          trade: record.newPosition || w.trade,
          department: record.newDepartment || w.department,
          assignedProject: record.newBranch || w.assignedProject,
          currentSite: record.newBranch || w.currentSite,
          workLocationType: inferLocationType({ assignedProject: record.newBranch || w.assignedProject }),
          ...(parsedSalary !== undefined ? { basicMonthlySalary: parsedSalary } : {}),
        });
        onLogAction(
          "HRM Employee Promotion Executed",
          `${w.name}: ${record.previousPosition} -> ${record.newPosition}${parsedSalary !== undefined ? ` (${parsedSalary.toLocaleString()} ETB)` : ""}`
        );
      }

      await createHrmInAppNotification({
        title: autoApprove ? `Employee Promoted: ${w.name}` : `Promotion Pending Approval: ${w.name}`,
        message: `${record.previousPosition} → ${record.newPosition} (Effective ${record.effectiveDate})`,
        targetRole: "HR Manager",
        category: "HRM Promotion",
        actorName,
      }).catch(() => {});

      setPrNewPosition("");
      setPrNewSalary("");
      setPrNotes("");
      onNotify(
        "success",
        autoApprove
          ? t(
              `Promotion executed for ${w.name} (${record.newPosition}).`,
              `የ${w.name} የሥራ እድገት ተፈጽሟል (${record.newPosition})።`
            )
          : t(
              `Promotion submitted for HR Manager approval (${w.name}).`,
              `የ${w.name} የሥራ እድገት ጥያቄ ለHR Manager ማረጋገጫ ቀርቧል።`
            )
      );
    } catch (err: any) {
      onNotify("error", err?.message || t("Failed to save promotion.", "የሥራ እድገቱን ማስቀመጥ አልተቻለም።"));
    } finally {
      setBusy(false);
    }
  };

  const handlePromotionDecision = async (
    ev: HrmLifecycleEventRecord,
    decision: "Approved" | "Rejected",
    reason?: string
  ) => {
    if (!canApprovePromotion || (decision === "Approved" && !canEditEmployeeProfiles)) {
      onNotify(
        "error",
        t(
          "Only the HR Manager can approve promotions and apply employee record updates.",
          "የሥራ እድገት ማጽደቅ እና የሠራተኛ መረጃ ማዘመን የሚችለው HR Manager ብቻ ነው።"
        )
      );
      return;
    }
    setBusy(true);
    try {
      const nowIso = new Date().toISOString();
      const updated: HrmLifecycleEventRecord = {
        ...ev,
        approvalStatus: decision,
        rejectionReason: decision === "Rejected" ? reason : undefined,
        approvedBy: actorName,
        approvedByUid: actorUid,
        approvedAt: nowIso,
        updatedAt: nowIso,
      };
      await saveHrmRecord(HRM_COLLECTIONS.lifecycleEvents, updated, {
        actorUid,
        actorName,
        actorRole: currentUserRole,
        action: `PROMOTION_${decision.toUpperCase()}`,
        module: "Promotions",
        entityType: "hrmLifecycleEvents",
        entityId: ev.id,
        summary: `${decision} promotion for ${ev.employeeName} (${ev.previousPosition} → ${ev.newPosition})`,
        severity: "INFO",
      });

      if (decision === "Approved") {
        const w = workers.find((x) => x.id === ev.workerId);
        if (w) {
          await onUpdateWorker({
            ...w,
            position: ev.newPosition || w.position,
            trade: ev.newPosition || w.trade,
            department: ev.newDepartment || w.department,
            assignedProject: ev.newBranch || w.assignedProject,
            currentSite: ev.newBranch || w.currentSite,
            workLocationType: inferLocationType({ assignedProject: ev.newBranch || w.assignedProject }),
            ...(ev.newSalary != null && ev.newSalary > 0 ? { basicMonthlySalary: ev.newSalary } : {}),
          });
        }
        onLogAction(
          "HRM Employee Promotion Approved",
          `${ev.employeeName}: ${ev.previousPosition} -> ${ev.newPosition}`
        );
      }

      setRejectModal(null);
      onNotify(
        "success",
        decision === "Approved"
          ? t("Promotion approved and employee profile updated.", "የሥራ እድገቱ ጸድቆ የሠራተኛው መረጃ ተዘምኗል።")
          : t("Promotion request rejected.", "የሥራ እድገት ጥያቄው ውድቅ ተደርጓል።")
      );
    } catch (err: any) {
      onNotify("error", err?.message || t("Decision failed.", "እርምጃው አልተሳካም።"));
    } finally {
      setBusy(false);
    }
  };

  const handleExport = async (fmt: "xlsx" | "pdf") => {
    try {
      if (section === "transfers") {
        const rows = filteredTransfers.map((tr) => ({
          TransferNo: tr.transferNo,
          EmployeeID: tr.employeeId,
          Employee: tr.workerName,
          FromSite: tr.fromProject,
          ToSite: tr.toProject,
          FromDept: tr.fromDepartment,
          ToDept: tr.toDepartment,
          Position: tr.toPosition,
          EffectiveDate: tr.effectiveDate,
          Reason: tr.reason,
          ApprovedBy: tr.approvedBy,
        }));
        if (fmt === "xlsx") {
          await exportHrmEnterpriseExcel({ filePrefix: "Site_Transfers", sheetName: "Transfers", rows });
        } else {
          await exportHrmEnterprisePdf({
            filePrefix: "Site_Transfers",
            title: "Employee Site-to-Site Transfer Register",
            columns: [
              { key: "TransferNo", label: "Transfer No" },
              { key: "Employee", label: "Employee" },
              { key: "FromSite", label: "From Site" },
              { key: "ToSite", label: "To Site" },
              { key: "ToDept", label: "Dept" },
              { key: "EffectiveDate", label: "Effective" },
              { key: "ApprovedBy", label: "Approved By" },
            ],
            rows,
          });
        }
      } else {
        const rows = filteredPromotions.map((ev) => ({
          RefID: ev.id,
          EmployeeID: ev.employeeId,
          Employee: ev.employeeName,
          FromPosition: ev.previousPosition || "",
          ToPosition: ev.newPosition || "",
          Department: ev.newDepartment || "",
          PreviousSalary: ev.previousSalary ?? "",
          NewSalary: ev.newSalary ?? "",
          EffectiveDate: ev.effectiveDate,
          Status: ev.approvalStatus,
          ApprovedBy: ev.approvedBy || "",
        }));
        if (fmt === "xlsx") {
          await exportHrmEnterpriseExcel({ filePrefix: "Employee_Promotions", sheetName: "Promotions", rows });
        } else {
          await exportHrmEnterprisePdf({
            filePrefix: "Employee_Promotions",
            title: "Employee Promotion & Career Advancement Register",
            columns: [
              { key: "EmployeeID", label: "Emp ID" },
              { key: "Employee", label: "Employee" },
              { key: "FromPosition", label: "From Pos" },
              { key: "ToPosition", label: "To Pos" },
              { key: "NewSalary", label: "New Salary" },
              { key: "EffectiveDate", label: "Effective" },
              { key: "Status", label: "Status" },
            ],
            rows,
          });
        }
      }
      onNotify("success", t("Export ready for download.", "ፋይሉ ለማውረድ ዝግጁ ነው።"));
    } catch (err: any) {
      onNotify("error", err?.message || t("Export failed.", "ማውረድ አልተሳካም።"));
    }
  };

  return (
    <div className="space-y-5">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4">
          <div className="text-[11px] uppercase tracking-wider text-slate-400 font-bold">
            {t("Total Transfers", "ጠቅላላ ዝውውሮች")}
          </div>
          <div className="text-2xl font-black font-mono tabular-nums text-white mt-1">
            {kpis.totalTransfers}
          </div>
        </div>
        <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4">
          <div className="text-[11px] uppercase tracking-wider text-slate-400 font-bold">
            {t("Transfers This Month", "የዚህ ወር ዝውውሮች")}
          </div>
          <div className="text-2xl font-black font-mono tabular-nums text-cyan-400 mt-1">
            {kpis.transfersThisMonth}
          </div>
        </div>
        <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4">
          <div className="text-[11px] uppercase tracking-wider text-slate-400 font-bold">
            {t("Approved Promotions", "የጸደቁ የሥራ እድገቶች")}
          </div>
          <div className="text-2xl font-black font-mono tabular-nums text-emerald-400 mt-1">
            {kpis.approvedPromotions}
          </div>
        </div>
        <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4">
          <div className="text-[11px] uppercase tracking-wider text-slate-400 font-bold">
            {t("Pending Promotions", "ማረጋገጫ የሚጠብቁ")}
          </div>
          <div className="text-2xl font-black font-mono tabular-nums text-amber-400 mt-1">
            {kpis.pendingPromotions}
          </div>
        </div>
      </div>

      {/* Section Switcher + Export */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-950 border border-slate-800 rounded-2xl p-3">
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setSection("transfers")}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
              section === "transfers" ? "bg-red-600 text-white" : "bg-slate-900 text-slate-300 hover:bg-slate-800"
            }`}
          >
            <ArrowRightLeft size={14} />
            <span>
              {t("Site-to-Site Transfers", "ከሳይት ወደ ሳይት ዝውውር")} ({employeeTransfers.length})
            </span>
          </button>
          <button
            onClick={() => setSection("promotions")}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
              section === "promotions" ? "bg-red-600 text-white" : "bg-slate-900 text-slate-300 hover:bg-slate-800"
            }`}
          >
            <TrendingUp size={14} />
            <span>
              {t("Promotions & Career Growth", "የሥራ እድገት መስጫ")} ({promotionEvents.length})
            </span>
          </button>
        </div>
        {canExport && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => handleExport("xlsx")}
              className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <FileSpreadsheet size={13} /> Excel
            </button>
            <button
              onClick={() => handleExport("pdf")}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <Download size={13} /> PDF
            </button>
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={14} className="absolute left-3 top-2.5 text-slate-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              section === "transfers"
                ? t("Search employee, transfer no, or site...", "ሠራተኛ፣ የዝውውር ቁጥር ወይም ሳይት ይፈልጉ...")
                : t("Search employee, position, or department...", "ሠራተኛ፣ የሥራ መደብ ወይም ክፍል ይፈልጉ...")
            }
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
          />
        </div>
        {section === "transfers" ? (
          <select
            value={siteFilter}
            onChange={(e) => setSiteFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
          >
            <option value="all">{t("All Sites", "ሁሉም ሳይቶች")}</option>
            {uniqueSites.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        ) : (
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
          >
            <option value="all">{t("All Statuses", "ሁሉም ሁኔታዎች")}</option>
            <option value="Pending">{t("Pending", "በመጠባበቅ ላይ")}</option>
            <option value="Approved">{t("Approved", "የጸደቀ")}</option>
            <option value="Rejected">{t("Rejected", "ውድቅ የተደረገ")}</option>
          </select>
        )}
      </div>

      {/* ============================================================
          SECTION 1: SITE-TO-SITE TRANSFERS
         ============================================================ */}
      {section === "transfers" ? (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
          <form
            onSubmit={handleExecuteTransfer}
            className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3 h-fit"
          >
            <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
              <ArrowRightLeft size={15} className="text-red-400" />
              {t("Transfer Employee to Another Site", "ሠራተኛን ወደ ሌላ ሳይት አዛውር")}
            </h3>

            <div>
              <label className="text-[10px] text-slate-400 block mb-1">{t("Employee", "ሠራተኛ")}</label>
              <select
                value={selectedTrWorker?.id || ""}
                onChange={(e) => handleSelectTransferWorker(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
                required
              >
                <option value="">{t("Select Employee...", "ሠራተኛ ይምረጡ...")}</option>
                {workers.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.employeeId || w.id} — {w.name} ({w.assignedProject || w.currentSite || "Unassigned"})
                  </option>
                ))}
              </select>
            </div>

            {selectedTrWorker && (
              <div className="p-2.5 rounded-xl bg-slate-900/70 border border-slate-800 text-[11px] text-slate-300 space-y-0.5">
                <div>
                  <span className="text-slate-500">{t("Current Site:", "ያለበት ሳይት:")}</span>{" "}
                  <strong className="text-white">{selectedTrWorker.assignedProject || selectedTrWorker.currentSite || "Unassigned"}</strong>{" "}
                  <span className="text-slate-500">({inferLocationType(selectedTrWorker)})</span>
                </div>
                <div>
                  <span className="text-slate-500">{t("Current Dept / Position:", "ክፍል / መደብ:")}</span>{" "}
                  {selectedTrWorker.department || "Operations"} · {selectedTrWorker.position || selectedTrWorker.trade || "Staff"}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] text-slate-400 block mb-1">{t("Destination Type", "የመዳረሻ ዓይነት")}</label>
                <select
                  value={trToLocationType}
                  onChange={(e) => {
                    const val = e.target.value as "Head Office" | "Construction Site";
                    setTrToLocationType(val);
                    if (val === "Head Office") setTrToProject("Head Office");
                    else if (trToProject === "Head Office" && projectNames[0]) setTrToProject(projectNames[0]);
                  }}
                  className="w-full px-2.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
                >
                  <option value="Construction Site">{t("Construction Site", "የግንባታ ሳይት")}</option>
                  <option value="Head Office">{t("Head Office", "ዋና መሥሪያ ቤት")}</option>
                </select>
              </div>
              <div>
                <label className="text-[10px] text-slate-400 block mb-1">{t("To Site / Project", "የሚዛወርበት ሳይት")}</label>
                <select
                  value={trToProject}
                  onChange={(e) => {
                    const val = e.target.value;
                    setTrToProject(val);
                    setTrToLocationType(val.toLowerCase().includes("head office") ? "Head Office" : "Construction Site");
                  }}
                  className="w-full px-2.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
                  required
                >
                  <option value="Head Office">Head Office</option>
                  {projectNames.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input
                value={trToDepartment}
                onChange={(e) => setTrToDepartment(e.target.value)}
                placeholder={t("New Dept (optional)", "አዲስ ክፍል (አማራጭ)")}
                className="px-2.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
              />
              <input
                value={trToPosition}
                onChange={(e) => setTrToPosition(e.target.value)}
                placeholder={t("New Position (optional)", "አዲስ መደብ (አማራጭ)")}
                className="px-2.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
              />
            </div>

            <div>
              <label className="text-[10px] text-slate-400 block mb-1">{t("Effective Date", "ተግባራዊ የሚሆንበት ቀን")}</label>
              <input
                type="date"
                value={trEffectiveDate}
                onChange={(e) => setTrEffectiveDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
                required
              />
            </div>

            <textarea
              rows={2}
              value={trReason}
              onChange={(e) => setTrReason(e.target.value)}
              placeholder={t("Transfer reason / justification...", "የዝውውር ምክንያት...")}
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
              required
            />

            {!canEditEmployeeProfiles && (
              <div className="p-2.5 rounded-xl bg-amber-950/60 border border-amber-500/40 text-[11px] text-amber-200 flex items-center gap-1.5">
                <Lock size={13} className="shrink-0" />
                <span>
                  {t(
                    "Only the HR Manager can execute employee transfers.",
                    "የሠራተኛ ዝውውር መፈጸም የሚችለው HR Manager ብቻ ነው።"
                  )}
                </span>
              </div>
            )}

            <button
              type="submit"
              disabled={busy || !canEditEmployeeProfiles}
              className="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ArrowRightLeft size={14} />
              <span>
                {busy
                  ? t("Transferring...", "በማዛወር ላይ...")
                  : canEditEmployeeProfiles
                  ? t("Execute Site Transfer", "ዝውውሩን ፈጽም")
                  : t("Locked (HR Manager Only)", "የተቆለፈ (HR Manager ብቻ)")}
              </span>
            </button>
          </form>

          <div className="xl:col-span-2 bg-slate-950 border border-slate-800 rounded-2xl p-4 overflow-x-auto">
            <h3 className="text-sm font-extrabold text-white mb-3">
              {t("Site-to-Site Transfer History", "የሳይት ዝውውር ታሪክ")}
            </h3>
            <table className="w-full text-xs text-left">
              <thead className="text-[11px] uppercase text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-2 pr-3">{t("Transfer No", "ቁጥር")}</th>
                  <th className="py-2 pr-3">{t("Employee", "ሠራተኛ")}</th>
                  <th className="py-2 pr-3">{t("From → To Site", "ከ → ወደ ሳይት")}</th>
                  <th className="py-2 pr-3">{t("Dept / Position", "ክፍል / መደብ")}</th>
                  <th className="py-2 pr-3">{t("Date", "ቀን")}</th>
                  <th className="py-2">{t("Letter", "ደብዳቤ")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filteredTransfers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500">
                      {t("No site transfers recorded yet.", "እስካሁን የተመዘገበ የሳይት ዝውውር የለም።")}
                    </td>
                  </tr>
                ) : (
                  filteredTransfers.map((tr) => (
                    <tr key={tr.id} className="text-slate-200 hover:bg-slate-900/50">
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-white">{tr.transferNo}</td>
                      <td className="py-2.5 pr-3">
                        <div className="font-bold text-white">{tr.workerName}</div>
                        <div className="text-[10px] text-slate-500 font-mono">{tr.employeeId}</div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <div className="text-slate-400">{tr.fromProject}</div>
                        <div className="text-emerald-400 font-bold">→ {tr.toProject}</div>
                      </td>
                      <td className="py-2.5 pr-3 text-[11px] text-slate-300">
                        <div>{tr.toDepartment}</div>
                        <div className="text-slate-500">{tr.toPosition}</div>
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-[11px]">{tr.effectiveDate}</td>
                      <td className="py-2.5">
                        <button
                          onClick={() =>
                            exportTransferLetterPdf({
                              transferNo: tr.transferNo,
                              employeeId: tr.employeeId,
                              employeeName: tr.workerName,
                              fromLocationType: tr.fromWorkLocationType,
                              toLocationType: tr.toWorkLocationType,
                              fromProject: tr.fromProject,
                              toProject: tr.toProject,
                              fromDepartment: tr.fromDepartment,
                              toDepartment: tr.toDepartment,
                              fromPosition: tr.fromPosition,
                              toPosition: tr.toPosition,
                              effectiveDate: tr.effectiveDate,
                              reason: tr.reason,
                              approvedBy: tr.approvedBy,
                            })
                              .then(() => onNotify("success", t("Transfer letter ready.", "የዝውውር ደብዳቤው ዝግጁ ነው።")))
                              .catch((err) => onNotify("error", err?.message || "PDF failed."))
                          }
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <FileText size={12} /> PDF
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* ============================================================
           SECTION 2: PROMOTIONS & CAREER ADVANCEMENT
           ============================================================ */
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
          {canCreatePromotion && (
            <form
              onSubmit={handleSubmitPromotion}
              className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3 h-fit"
            >
              <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                <Award size={15} className="text-red-400" />
                {t("Grant / Request Promotion", "የሥራ እድገት ስጥ / ጠይቅ")}
              </h3>

              <div>
                <label className="text-[10px] text-slate-400 block mb-1">{t("Employee", "ሠራተኛ")}</label>
                <select
                  value={selectedPrWorker?.id || ""}
                  onChange={(e) => handleSelectPromotionWorker(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
                  required
                >
                  <option value="">{t("Select Employee...", "ሠራተኛ ይምረጡ...")}</option>
                  {workers.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.employeeId || w.id} — {w.name} ({w.position || w.trade || "Staff"})
                    </option>
                  ))}
                </select>
              </div>

              {selectedPrWorker && (
                <div className="p-2.5 rounded-xl bg-slate-900/70 border border-slate-800 text-[11px] text-slate-300 space-y-0.5">
                  <div>
                    <span className="text-slate-500">{t("Current Position:", "ያለበት መደብ:")}</span>{" "}
                    <strong className="text-white">{selectedPrWorker.position || selectedPrWorker.trade || "Staff"}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">{t("Current Salary:", "ያለው ደመወዝ:")}</span>{" "}
                    <strong className="font-mono text-emerald-400">
                      {Number(selectedPrWorker.basicMonthlySalary || 0).toLocaleString()} ETB
                    </strong>
                  </div>
                </div>
              )}

              <div>
                <label className="text-[10px] text-slate-400 block mb-1">{t("New Position / Title", "አዲስ የሥራ መደብ")}</label>
                <input
                  value={prNewPosition}
                  onChange={(e) => setPrNewPosition(e.target.value)}
                  placeholder={t("e.g. Senior Site Engineer", "ለምሳሌ፡ ሲኒየር ሳይት መሐንዲስ")}
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <input
                  value={prNewDepartment}
                  onChange={(e) => setPrNewDepartment(e.target.value)}
                  placeholder={t("New Dept (optional)", "አዲስ ክፍል (አማራጭ)")}
                  className="px-2.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
                />
                <select
                  value={prNewBranch}
                  onChange={(e) => setPrNewBranch(e.target.value)}
                  className="px-2.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
                >
                  <option value="">{t("Same Site / Branch", "ያለበት ሳይት")}</option>
                  <option value="Head Office">Head Office</option>
                  {projectNames.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-slate-400 block mb-1">{t("New Salary (ETB)", "አዲስ ደመወዝ (ብር)")}</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={prNewSalary}
                    onChange={(e) => setPrNewSalary(e.target.value)}
                    placeholder={t("Optional", "አማራጭ")}
                    className="w-full px-2.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white font-mono"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-slate-400 block mb-1">{t("Effective Date", "ተግባራዊ ቀን")}</label>
                  <input
                    type="date"
                    value={prEffectiveDate}
                    onChange={(e) => setPrEffectiveDate(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
                    required
                  />
                </div>
              </div>

              {salaryPreview && (
                <div className="p-2.5 rounded-xl bg-emerald-950/40 border border-emerald-700/40 text-[11px] text-emerald-200 flex items-center justify-between font-mono">
                  <span>{t("Salary Adjustment:", "የደመወዝ ልዩነት:")}</span>
                  <span className="font-bold">
                    {salaryPreview.diff >= 0 ? "+" : ""}
                    {salaryPreview.diff.toLocaleString()} ETB ({salaryPreview.pct >= 0 ? "+" : ""}
                    {salaryPreview.pct.toFixed(1)}%)
                  </span>
                </div>
              )}

              <textarea
                rows={2}
                value={prNotes}
                onChange={(e) => setPrNotes(e.target.value)}
                placeholder={t("Promotion justification / achievement...", "የእድገቱ ምክንያት እና የሥራ አፈፃፀም...")}
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
                required
              />

              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-40 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <TrendingUp size={14} />
                <span>
                  {busy
                    ? t("Saving...", "በማስቀመጥ ላይ...")
                    : canApprovePromotion && canEditEmployeeProfiles
                    ? t("Approve & Execute Promotion", "የሥራ እድገቱን አጽድቅና ፈጽም")
                    : t("Submit for HR Manager Approval", "ለHR Manager ማረጋገጫ ላክ")}
                </span>
              </button>
            </form>
          )}

          <div
            className={`${
              canCreatePromotion ? "xl:col-span-2" : "xl:col-span-3"
            } bg-slate-950 border border-slate-800 rounded-2xl p-4 overflow-x-auto`}
          >
            <h3 className="text-sm font-extrabold text-white mb-3">
              {t("Promotion History & Approvals", "የሥራ እድገት ታሪክ እና ማረጋገጫ")}
            </h3>
            <table className="w-full text-xs text-left">
              <thead className="text-[11px] uppercase text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-2 pr-3">{t("Employee", "ሠራተኛ")}</th>
                  <th className="py-2 pr-3">{t("Position Change", "የመደብ ለውጥ")}</th>
                  <th className="py-2 pr-3">{t("Salary", "ደመወዝ")}</th>
                  <th className="py-2 pr-3">{t("Date", "ቀን")}</th>
                  <th className="py-2 pr-3">{t("Status", "ሁኔታ")}</th>
                  <th className="py-2">{t("Actions", "እርምጃ")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filteredPromotions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500">
                      {t("No promotions recorded yet.", "እስካሁን የተመዘገበ የሥራ እድገት የለም።")}
                    </td>
                  </tr>
                ) : (
                  filteredPromotions.map((ev) => {
                    const diff =
                      ev.newSalary != null && ev.previousSalary != null
                        ? ev.newSalary - ev.previousSalary
                        : null;
                    return (
                      <tr key={ev.id} className="text-slate-200 hover:bg-slate-900/50">
                        <td className="py-2.5 pr-3">
                          <div className="font-bold text-white">{ev.employeeName}</div>
                          <div className="text-[10px] text-slate-500 font-mono">{ev.employeeId}</div>
                        </td>
                        <td className="py-2.5 pr-3">
                          <div className="text-slate-400">{ev.previousPosition || "—"}</div>
                          <div className="text-emerald-400 font-bold">→ {ev.newPosition || "—"}</div>
                          {ev.newDepartment && ev.newDepartment !== ev.previousDepartment && (
                            <div className="text-[10px] text-slate-500">{ev.newDepartment}</div>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-[11px]">
                          {ev.newSalary != null ? (
                            <div>
                              <div className="text-white">{ev.newSalary.toLocaleString()} ETB</div>
                              {diff !== null && (
                                <div className={`text-[10px] ${diff >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                                  {diff >= 0 ? "+" : ""}
                                  {diff.toLocaleString()}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-500">—</span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-[11px]">{ev.effectiveDate}</td>
                        <td className="py-2.5 pr-3">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                              ev.approvalStatus === "Approved" || ev.approvalStatus === "Completed"
                                ? "bg-emerald-950 text-emerald-300 border border-emerald-700/40"
                                : ev.approvalStatus === "Rejected"
                                ? "bg-red-950 text-red-300 border border-red-700/40"
                                : "bg-amber-950 text-amber-300 border border-amber-700/40"
                            }`}
                          >
                            {ev.approvalStatus}
                          </span>
                        </td>
                        <td className="py-2.5">
                          <div className="flex items-center gap-1.5">
                            {canApprovePromotion && canEditEmployeeProfiles && ev.approvalStatus === "Pending" && (
                              <>
                                <button
                                  onClick={() => handlePromotionDecision(ev, "Approved")}
                                  className="p-1 rounded bg-emerald-700/30 text-emerald-300 hover:bg-emerald-700/60 cursor-pointer"
                                  title={t("Approve & Execute", "አጽድቅና ፈጽም")}
                                >
                                  <CheckCircle2 size={14} />
                                </button>
                                <button
                                  onClick={() => setRejectModal({ id: ev.id, reason: "" })}
                                  className="p-1 rounded bg-red-700/30 text-red-300 hover:bg-red-700/60 cursor-pointer"
                                  title={t("Reject", "ውድቅ አድርግ")}
                                >
                                  <XCircle size={14} />
                                </button>
                              </>
                            )}
                            {(ev.approvalStatus === "Approved" || ev.approvalStatus === "Completed") && (
                              <button
                                onClick={() =>
                                  exportPromotionLetterPdf({
                                    refNo: ev.id,
                                    employeeId: ev.employeeId,
                                    employeeName: ev.employeeName,
                                    previousPosition: ev.previousPosition || "—",
                                    newPosition: ev.newPosition || "—",
                                    previousDepartment: ev.previousDepartment || "Operations",
                                    newDepartment: ev.newDepartment || "Operations",
                                    previousSalary: ev.previousSalary,
                                    newSalary: ev.newSalary,
                                    effectiveDate: ev.effectiveDate,
                                    notes: ev.notes,
                                    approvedBy: ev.approvedBy || actorName,
                                  })
                                    .then(() => onNotify("success", t("Promotion letter ready.", "የእድገት ደብዳቤው ዝግጁ ነው።")))
                                    .catch((err) => onNotify("error", err?.message || "PDF failed."))
                                }
                                className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                                title={t("Promotion Letter PDF", "የእድገት ደብዳቤ PDF")}
                              >
                                <FileText size={12} /> PDF
                              </button>
                            )}
                            {canDeletePromotion && (
                              <button
                                onClick={() =>
                                  deleteHrmRecord(HRM_COLLECTIONS.lifecycleEvents, ev.id, {
                                    actorUid,
                                    actorName,
                                    actorRole: currentUserRole,
                                    action: "DELETE_PROMOTION",
                                    module: "Promotions",
                                    entityType: "hrmLifecycleEvents",
                                    entityId: ev.id,
                                    summary: `Deleted promotion record for ${ev.employeeName}`,
                                    severity: "WARNING",
                                  })
                                    .then(() => onNotify("info", t("Promotion deleted.", "መዝገብ ተሰርዟል።")))
                                    .catch((e) => onNotify("error", e.message))
                                }
                                className="p-1 rounded bg-slate-800 text-slate-400 hover:text-red-400 cursor-pointer"
                                title={t("Delete", "ሰርዝ")}
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {rejectModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-slate-950 border border-slate-700 rounded-2xl p-5 w-full max-w-md space-y-3">
            <h4 className="text-sm font-extrabold text-white">
              {t("Rejection Reason (Required)", "የውድቅ ምክንያት (ግዴታ ነው)")}
            </h4>
            <textarea
              rows={3}
              value={rejectModal.reason}
              onChange={(e) => setRejectModal({ ...rejectModal, reason: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setRejectModal(null)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 text-xs text-slate-200 cursor-pointer"
              >
                {t("Cancel", "ሰርዝ")}
              </button>
              <button
                disabled={!rejectModal.reason.trim() || busy}
                onClick={() => {
                  const target = promotionEvents.find((x) => x.id === rejectModal.id);
                  if (target) handlePromotionDecision(target, "Rejected", rejectModal.reason.trim());
                }}
                className="px-3 py-1.5 rounded-lg bg-red-600 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
              >
                {t("Confirm Reject", "ውድቅ አድርግ")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

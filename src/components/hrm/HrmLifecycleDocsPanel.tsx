import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  History,
  Lock,
  Plus,
  Search,
  Trash2,
  Upload,
  XCircle,
  Download,
  FileSpreadsheet,
} from "lucide-react";
import type {
  HrmDocumentCategory,
  HrmEmployeeDocumentRecord,
  HrmLifecycleEventRecord,
  HrmLifecycleEventType,
  HrmRoleAssignmentRecord,
  UserRole,
  Worker,
} from "../../types";
import {
  HRM_COLLECTIONS,
  classifyDocumentExpiration,
  createHrmInAppNotification,
  deleteHrmRecord,
  sanitizeDocId,
  saveHrmRecord,
  uploadHrmDocumentToStorage,
  validateHrmDocumentFile,
} from "../../services/hrm/hrmEnterpriseService";
import { canPerformHrmAction } from "../../services/hrm/hrmPermissions";
import { exportHrmEnterpriseExcel, exportHrmEnterprisePdf } from "../../services/hrm/hrmExportUtils";

interface Props {
  isAmharic?: boolean;
  currentUserRole: UserRole;
  hrAssignment?: HrmRoleAssignmentRecord | null;
  actorUid: string;
  actorName: string;
  workers: Worker[];
  lifecycleEvents: HrmLifecycleEventRecord[];
  documents: HrmEmployeeDocumentRecord[];
  onNotify: (type: "success" | "error" | "info", text: string) => void;
}

const LIFECYCLE_TYPES: HrmLifecycleEventType[] = [
  "Onboarding",
  "Registration",
  "Probation Started",
  "Probation Evaluation",
  "Confirmation",
  "Contract Created",
  "Contract Renewal",
  "Promotion",
  "Transfer",
  "Status Change",
  "Resignation",
  "Retirement",
  "Termination",
  "Exit Completed",
];

const DOC_CATEGORIES: HrmDocumentCategory[] = [
  "Personal Document",
  "Educational Certificate",
  "Experience Certificate",
  "Employment Contract",
  "Appointment Letter",
  "Promotion Letter",
  "Transfer Letter",
  "Warning Letter",
  "Medical Document",
  "Clearance Document",
  "Other",
];

export const HrmLifecycleDocsPanel: React.FC<Props> = ({
  isAmharic,
  currentUserRole,
  hrAssignment,
  actorUid,
  actorName,
  workers,
  lifecycleEvents,
  documents,
  onNotify,
}) => {
  const t = (en: string, am: string) => (isAmharic ? am : en);
  const [section, setSection] = useState<"lifecycle" | "documents">("lifecycle");
  const [search, setSearch] = useState("");
  const [workerFilter, setWorkerFilter] = useState("all");
  const [busy, setBusy] = useState(false);

  const canCreateLifecycle = canPerformHrmAction({ baseRole: currentUserRole, hrAssignment, domain: "lifecycle", action: "create" });
  const canApproveLifecycle = canPerformHrmAction({ baseRole: currentUserRole, hrAssignment, domain: "lifecycle", action: "approve" });
  const canDeleteLifecycle = canPerformHrmAction({ baseRole: currentUserRole, hrAssignment, domain: "lifecycle", action: "delete" });
  const canExportLifecycle = canPerformHrmAction({ baseRole: currentUserRole, hrAssignment, domain: "lifecycle", action: "export" });

  const canCreateDoc = canPerformHrmAction({ baseRole: currentUserRole, hrAssignment, domain: "documents", action: "create" });
  const canApproveDoc = canPerformHrmAction({ baseRole: currentUserRole, hrAssignment, domain: "documents", action: "approve" });
  const canDeleteDoc = canPerformHrmAction({ baseRole: currentUserRole, hrAssignment, domain: "documents", action: "delete" });
  const canViewMedical = canPerformHrmAction({ baseRole: currentUserRole, hrAssignment, domain: "medicalDocuments", action: "view" });
  const canCreateMedical = canPerformHrmAction({ baseRole: currentUserRole, hrAssignment, domain: "medicalDocuments", action: "create" });

  // Lifecycle Form State
  const [lcWorkerId, setLcWorkerId] = useState(workers[0]?.id || "");
  const [lcType, setLcType] = useState<HrmLifecycleEventType>("Probation Evaluation");
  const [lcDate, setLcDate] = useState(new Date().toISOString().slice(0, 10));
  const [lcEndDate, setLcEndDate] = useState("");
  const [lcNewDept, setLcNewDept] = useState("");
  const [lcNewPos, setLcNewPos] = useState("");
  const [lcNewSalary, setLcNewSalary] = useState("");
  const [lcContractNo, setLcContractNo] = useState("");
  const [lcProbationScore, setLcProbationScore] = useState("");
  const [lcProbationOutcome, setLcProbationOutcome] = useState<"Pending" | "Confirm" | "Extend" | "Terminate">("Pending");
  const [lcNotes, setLcNotes] = useState("");

  // Document Form State
  const [docWorkerId, setDocWorkerId] = useState(workers[0]?.id || "");
  const [docCategory, setDocCategory] = useState<HrmDocumentCategory>("Employment Contract");
  const [docTitle, setDocTitle] = useState("");
  const [docIssueDate, setDocIssueDate] = useState(new Date().toISOString().slice(0, 10));
  const [docExpiryDate, setDocExpiryDate] = useState("");
  const [docUrlInput, setDocUrlInput] = useState("");
  const [docNotes, setDocNotes] = useState("");
  const [docFile, setDocFile] = useState<File | null>(null);
  const [docCategoryFilter, setDocCategoryFilter] = useState<string>("all");
  const [rejectModal, setRejectModal] = useState<{ kind: "lifecycle" | "doc"; id: string; reason: string } | null>(null);

  const filteredEvents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return lifecycleEvents
      .filter((ev) => (workerFilter === "all" ? true : ev.workerId === workerFilter))
      .filter((ev) =>
        !q
          ? true
          : ev.employeeName.toLowerCase().includes(q) ||
            ev.employeeId.toLowerCase().includes(q) ||
            ev.eventType.toLowerCase().includes(q) ||
            (ev.notes || "").toLowerCase().includes(q)
      )
      .sort((a, b) => (b.effectiveDate || "").localeCompare(a.effectiveDate || ""));
  }, [lifecycleEvents, search, workerFilter]);

  const visibleDocuments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return documents
      .filter((d) => (!d.isMedical && !d.restricted ? true : canViewMedical))
      .filter((d) => (workerFilter === "all" ? true : d.workerId === workerFilter))
      .filter((d) => (docCategoryFilter === "all" ? true : d.category === docCategoryFilter))
      .filter((d) =>
        !q
          ? true
          : d.title.toLowerCase().includes(q) ||
            d.employeeName.toLowerCase().includes(q) ||
            d.employeeId.toLowerCase().includes(q) ||
            d.fileName.toLowerCase().includes(q)
      )
      .sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));
  }, [documents, search, workerFilter, docCategoryFilter, canViewMedical]);

  const expiringAlerts = useMemo(() => {
    const lcExpiring = lifecycleEvents.filter(
      (ev) =>
        (ev.eventType === "Contract Created" || ev.eventType === "Contract Renewal" || ev.eventType === "Probation Started") &&
        ev.endDate &&
        classifyDocumentExpiration(ev.endDate, undefined, 30) !== "Valid" &&
        classifyDocumentExpiration(ev.endDate, undefined, 30) !== "No Expiry"
    );
    const docsExpiring = visibleDocuments.filter((d) => {
      const s = classifyDocumentExpiration(d.expiryDate, undefined, 30);
      return s === "Expired" || s === "Expiring Soon";
    });
    return { lcExpiring: lcExpiring.length, docsExpiring: docsExpiring.length };
  }, [lifecycleEvents, visibleDocuments]);

  const handleSaveLifecycle = async (e: React.FormEvent) => {
    e.preventDefault();
    const w = workers.find((x) => x.id === lcWorkerId);
    if (!w) {
      onNotify("error", t("Please select an employee.", "እባክዎ ሠራተኛ ይምረጡ።"));
      return;
    }
    setBusy(true);
    try {
      const now = new Date().toISOString();
      const record: HrmLifecycleEventRecord = {
        id: sanitizeDocId("HRLC"),
        workerId: w.id,
        employeeId: w.employeeId || w.id,
        employeeName: w.name,
        eventType: lcType,
        effectiveDate: lcDate,
        endDate: lcEndDate || undefined,
        previousDepartment: w.department,
        newDepartment: lcNewDept.trim() || w.department,
        previousPosition: w.position || w.trade,
        newPosition: lcNewPos.trim() || w.position || w.trade,
        previousStatus: w.status,
        newStatus: lcType === "Resignation" || lcType === "Retirement" || lcType === "Termination" || lcType === "Exit Completed" ? "Inactive" : "Active",
        previousSalary: w.basicMonthlySalary,
        newSalary: lcNewSalary ? Number(lcNewSalary) : undefined,
        contractNumber: lcContractNo.trim() || undefined,
        probationScore: lcProbationScore ? Number(lcProbationScore) : undefined,
        probationOutcome: lcType === "Probation Evaluation" ? lcProbationOutcome : undefined,
        notes: lcNotes.trim() || undefined,
        approvalStatus: canApproveLifecycle ? "Approved" : "Pending",
        createdBy: actorName,
        createdByUid: actorUid,
        createdAt: now,
        updatedAt: now,
      };
      await saveHrmRecord(HRM_COLLECTIONS.lifecycleEvents, record, {
        actorUid,
        actorName,
        actorRole: currentUserRole,
        action: `CREATE_LIFECYCLE_${lcType.toUpperCase().replace(/\s+/g, "_")}`,
        module: "Lifecycle",
        entityType: "hrmLifecycleEvents",
        entityId: record.id,
        summary: `${lcType} recorded for ${w.name} (${record.employeeId})`,
        severity: "INFO",
      });
      await createHrmInAppNotification({
        title: `Employee Lifecycle: ${lcType}`,
        message: `${w.name} (${record.employeeId}) — ${lcType} effective ${lcDate}`,
        targetRole: "HR Manager",
        category: "HRM Lifecycle",
        actorName,
      });
      setLcNotes("");
      setLcNewDept("");
      setLcNewPos("");
      setLcNewSalary("");
      setLcContractNo("");
      setLcProbationScore("");
      onNotify("success", t("Employee lifecycle record saved.", "የሠራተኛ የሥራ ታሪክ መዝገብ ተቀምጧል።"));
    } catch (err: any) {
      onNotify("error", err?.message || t("Failed to save record.", "መዝገቡን ማስቀመጥ አልተቻለም።"));
    } finally {
      setBusy(false);
    }
  };

  const handleUploadDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    const w = workers.find((x) => x.id === docWorkerId);
    if (!w) {
      onNotify("error", t("Please select an employee.", "እባክዎ ሠራተኛ ይምረጡ።"));
      return;
    }
    const isMedical = docCategory === "Medical Document";
    if (isMedical && !canCreateMedical) {
      onNotify("error", t("You do not have permission to upload restricted medical documents.", "ሚስጥራዊ የሕክምና ሰነዶችን የመስቀል ፈቃድ የለዎትም።"));
      return;
    }
    if (!docTitle.trim()) {
      onNotify("error", t("Document title is required.", "የሰነድ ርዕስ ያስፈልጋል።"));
      return;
    }
    if (docFile) {
      const validationErr = validateHrmDocumentFile(docFile);
      if (validationErr) {
        onNotify("error", validationErr);
        return;
      }
    } else if (!docUrlInput.trim()) {
      onNotify("error", t("Select a file to upload or provide a secure document URL.", "የሚሰቀል ፋይል ይምረጡ ወይም አስተማማኝ የሰነድ ሊንክ ያስገቡ።"));
      return;
    }
    setBusy(true);
    try {
      const existingSame = documents.find(
        (d) => d.workerId === w.id && d.category === docCategory && d.title.toLowerCase() === docTitle.trim().toLowerCase()
      );
      const docId = existingSame ? existingSame.id : sanitizeDocId("HRDOC");
      const version = existingSame ? existingSame.version + 1 : 1;
      let fileUrl = docUrlInput.trim();
      let storagePath = "";
      let fileName = docFile ? docFile.name : docTitle.trim();
      let fileType = docFile ? docFile.type || "application/octet-stream" : "text/uri-list";
      let fileSizeBytes = docFile ? docFile.size : undefined;

      if (docFile) {
        const uploaded = await uploadHrmDocumentToStorage({
          workerId: w.id,
          documentId: docId,
          version,
          file: docFile,
          isMedical,
        });
        fileUrl = uploaded.fileUrl;
        storagePath = uploaded.storagePath;
      }

      const now = new Date().toISOString();
      const newVersionEntry = {
        version,
        fileName,
        fileType,
        fileSizeBytes,
        storagePath: storagePath || undefined,
        fileUrl,
        uploadedBy: actorName,
        uploadedByUid: actorUid,
        uploadedAt: now,
        changeNote: existingSame ? `Updated to v${version}` : "Initial upload",
      };
      const record: HrmEmployeeDocumentRecord = {
        id: docId,
        workerId: w.id,
        employeeId: w.employeeId || w.id,
        employeeName: w.name,
        workerUserId: w.userId,
        category: docCategory,
        title: docTitle.trim(),
        fileName,
        fileType,
        fileSizeBytes,
        storagePath: storagePath || undefined,
        fileUrl,
        restricted: isMedical,
        isMedical,
        issueDate: docIssueDate || undefined,
        expiryDate: docExpiryDate || undefined,
        version,
        versionHistory: [...(existingSame?.versionHistory || []), newVersionEntry].slice(-20),
        approvalStatus: canApproveDoc ? "Approved" : "Pending",
        approvedBy: canApproveDoc ? actorName : undefined,
        approvedByUid: canApproveDoc ? actorUid : undefined,
        approvedAt: canApproveDoc ? now : undefined,
        visibleToEmployee: canApproveDoc && !isMedical,
        notes: docNotes.trim() || undefined,
        createdBy: existingSame?.createdBy || actorName,
        createdByUid: existingSame?.createdByUid || actorUid,
        createdAt: existingSame?.createdAt || now,
        updatedAt: now,
      };
      await saveHrmRecord(HRM_COLLECTIONS.documents, record, {
        actorUid,
        actorName,
        actorRole: currentUserRole,
        action: existingSame ? "UPLOAD_DOCUMENT_VERSION" : "UPLOAD_DOCUMENT",
        module: "Documents",
        entityType: "hrmDocuments",
        entityId: record.id,
        summary: `${isMedical ? "[RESTRICTED MEDICAL] " : ""}${record.category}: ${record.title} v${version} for ${w.name}`,
        severity: isMedical ? "SENSITIVE" : "INFO",
      });
      setDocTitle("");
      setDocUrlInput("");
      setDocNotes("");
      setDocFile(null);
      onNotify("success", t(`Document saved (v${version}).`, `ሰነድ ተቀምጧል (v${version})።`));
    } catch (err: any) {
      onNotify("error", err?.message || t("Failed to upload document.", "ሰነድ መስቀል አልተቻለም።"));
    } finally {
      setBusy(false);
    }
  };

  const handleDecision = async (kind: "lifecycle" | "doc", id: string, status: "Approved" | "Rejected", reason?: string) => {
    setBusy(true);
    try {
      const now = new Date().toISOString();
      if (kind === "lifecycle") {
        const rec = lifecycleEvents.find((x) => x.id === id);
        if (!rec) return;
        await saveHrmRecord(
          HRM_COLLECTIONS.lifecycleEvents,
          { ...rec, approvalStatus: status, rejectionReason: reason || undefined, approvedBy: actorName, approvedByUid: actorUid, approvedAt: now, updatedAt: now },
          { actorUid, actorName, actorRole: currentUserRole, action: `LIFECYCLE_${status.toUpperCase()}`, module: "Lifecycle", entityType: "hrmLifecycleEvents", entityId: id, summary: `${status} ${rec.eventType} for ${rec.employeeName}`, severity: "INFO" }
        );
      } else {
        const rec = documents.find((x) => x.id === id);
        if (!rec) return;
        await saveHrmRecord(
          HRM_COLLECTIONS.documents,
          { ...rec, approvalStatus: status, rejectionReason: reason || undefined, visibleToEmployee: status === "Approved" && !rec.isMedical && !rec.restricted, approvedBy: actorName, approvedByUid: actorUid, approvedAt: now, updatedAt: now },
          { actorUid, actorName, actorRole: currentUserRole, action: `DOCUMENT_${status.toUpperCase()}`, module: "Documents", entityType: "hrmDocuments", entityId: id, summary: `${status} document ${rec.title} for ${rec.employeeName}`, severity: rec.isMedical ? "SENSITIVE" : "INFO" }
        );
      }
      setRejectModal(null);
      onNotify("success", t(`Marked as ${status}.`, `ሁኔታ ወደ ${status} ተቀይሯል።`));
    } catch (err: any) {
      onNotify("error", err?.message || t("Action failed.", "እርምጃው አልተሳካም።"));
    } finally {
      setBusy(false);
    }
  };

  const handleExport = async (fmt: "xlsx" | "pdf") => {
    try {
      if (section === "lifecycle") {
        const rows = filteredEvents.map((ev) => ({
          EmployeeID: ev.employeeId,
          Name: ev.employeeName,
          Event: ev.eventType,
          EffectiveDate: ev.effectiveDate,
          EndDate: ev.endDate || "",
          Department: ev.newDepartment || ev.previousDepartment || "",
          Position: ev.newPosition || ev.previousPosition || "",
          Status: ev.approvalStatus,
        }));
        if (fmt === "xlsx") await exportHrmEnterpriseExcel({ filePrefix: "Lifecycle_History", sheetName: "Lifecycle", rows });
        else await exportHrmEnterprisePdf({
          filePrefix: "Lifecycle_History",
          title: "Employee Lifecycle & Employment History",
          columns: [
            { key: "EmployeeID", label: "Emp ID" },
            { key: "Name", label: "Employee" },
            { key: "Event", label: "Event" },
            { key: "EffectiveDate", label: "Effective" },
            { key: "Department", label: "Dept" },
            { key: "Status", label: "Status" },
          ],
          rows,
        });
      } else {
        const rows = visibleDocuments.map((d) => ({
          EmployeeID: d.employeeId,
          Name: d.employeeName,
          Category: d.category,
          Title: d.title,
          Version: `v${d.version}`,
          Expiry: d.expiryDate || "N/A",
          ExpiryAlert: classifyDocumentExpiration(d.expiryDate),
          Approval: d.approvalStatus,
        }));
        if (fmt === "xlsx") await exportHrmEnterpriseExcel({ filePrefix: "Employee_Documents", sheetName: "Documents", rows });
        else await exportHrmEnterprisePdf({
          filePrefix: "Employee_Documents",
          title: "Employee Document Registry",
          columns: [
            { key: "EmployeeID", label: "Emp ID" },
            { key: "Name", label: "Employee" },
            { key: "Category", label: "Category" },
            { key: "Title", label: "Title" },
            { key: "Version", label: "Ver" },
            { key: "ExpiryAlert", label: "Expiry Alert" },
            { key: "Approval", label: "Status" },
          ],
          rows,
        });
      }
      onNotify("success", t("Export ready for download.", "ፋይሉ ለማውረድ ዝግጁ ነው።"));
    } catch (err: any) {
      onNotify("error", err?.message || t("Export failed.", "ማውረድ አልተሳካም።"));
    }
  };

  return (
    <div className="space-y-5">
      {/* Sub-navigation + alerts */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-950 border border-slate-800 rounded-2xl p-3">
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setSection("lifecycle")}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
              section === "lifecycle" ? "bg-red-600 text-white" : "bg-slate-900 text-slate-300 hover:bg-slate-800"
            }`}
          >
            <History size={14} />
            <span>{t("Lifecycle & Employment History", "የሥራ ታሪክ እና ዑደት")} ({lifecycleEvents.length})</span>
          </button>
          <button
            onClick={() => setSection("documents")}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
              section === "documents" ? "bg-red-600 text-white" : "bg-slate-900 text-slate-300 hover:bg-slate-800"
            }`}
          >
            <FileText size={14} />
            <span>{t("Employee Documents", "የሠራተኞች ሰነዶች")} ({visibleDocuments.length})</span>
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(expiringAlerts.lcExpiring > 0 || expiringAlerts.docsExpiring > 0) && (
            <span className="px-3 py-1 rounded-lg bg-amber-950/70 border border-amber-500/40 text-amber-300 text-[11px] font-bold flex items-center gap-1.5">
              <AlertTriangle size={13} />
              {t("Expiring Soon", "ጊዜያቸው የሚያልፍ")}: {expiringAlerts.lcExpiring + expiringAlerts.docsExpiring}
            </span>
          )}
          {canExportLifecycle && (
            <>
              <button onClick={() => handleExport("xlsx")} className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold flex items-center gap-1 cursor-pointer">
                <FileSpreadsheet size={13} /> Excel
              </button>
              <button onClick={() => handleExport("pdf")} className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer">
                <Download size={13} /> PDF
              </button>
            </>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={14} className="absolute left-3 top-2.5 text-slate-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("Search employee, ID, event or document...", "ሠራተኛ፣ መታወቂያ ወይም ሰነድ ይፈልጉ...")}
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
          />
        </div>
        <select
          value={workerFilter}
          onChange={(e) => setWorkerFilter(e.target.value)}
          className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
        >
          <option value="all">{t("All Employees", "ሁሉም ሠራተኞች")}</option>
          {workers.map((w) => (
            <option key={w.id} value={w.id}>
              {w.employeeId || w.id} — {w.name}
            </option>
          ))}
        </select>
        {section === "documents" && (
          <select
            value={docCategoryFilter}
            onChange={(e) => setDocCategoryFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
          >
            <option value="all">{t("All Categories", "ሁሉም ምድቦች")}</option>
            {DOC_CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        )}
      </div>

      {section === "lifecycle" ? (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
          {canCreateLifecycle && (
            <form onSubmit={handleSaveLifecycle} className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3 h-fit">
              <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                <Plus size={15} className="text-red-400" />
                {t("Record Lifecycle Event", "የሥራ ታሪክ ክስተት መዝግብ")}
              </h3>
              <select value={lcWorkerId} onChange={(e) => setLcWorkerId(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white" required>
                <option value="">{t("Select Employee...", "ሠራተኛ ይምረጡ...")}</option>
                {workers.map((w) => (
                  <option key={w.id} value={w.id}>{w.employeeId || w.id} — {w.name}</option>
                ))}
              </select>
              <select value={lcType} onChange={(e) => setLcType(e.target.value as HrmLifecycleEventType)} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white">
                {LIFECYCLE_TYPES.map((lt) => <option key={lt} value={lt}>{lt}</option>)}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-slate-400">{t("Effective Date", "ተግባራዊ ቀን")}</label>
                  <input type="date" value={lcDate} onChange={(e) => setLcDate(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white" required />
                </div>
                <div>
                  <label className="text-[10px] text-slate-400">{t("End / Renewal Date", "የማብቂያ ቀን")}</label>
                  <input type="date" value={lcEndDate} onChange={(e) => setLcEndDate(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input value={lcNewDept} onChange={(e) => setLcNewDept(e.target.value)} placeholder={t("New Department", "አዲስ ክፍል")} className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white" />
                <input value={lcNewPos} onChange={(e) => setLcNewPos(e.target.value)} placeholder={t("New Position", "አዲስ የሥራ መደብ")} className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input type="number" min="0" value={lcNewSalary} onChange={(e) => setLcNewSalary(e.target.value)} placeholder={t("New Salary (ETB)", "አዲስ ደመወዝ")} className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white" />
                <input value={lcContractNo} onChange={(e) => setLcContractNo(e.target.value)} placeholder={t("Contract No.", "የውል ቁጥር")} className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white" />
              </div>
              {lcType === "Probation Evaluation" && (
                <div className="grid grid-cols-2 gap-2">
                  <input type="number" min="0" max="100" value={lcProbationScore} onChange={(e) => setLcProbationScore(e.target.value)} placeholder={t("Score (0-100)", "ውጤት (0-100)")} className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white" />
                  <select value={lcProbationOutcome} onChange={(e) => setLcProbationOutcome(e.target.value as any)} className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white">
                    <option value="Pending">Pending</option>
                    <option value="Confirm">Confirm</option>
                    <option value="Extend">Extend</option>
                    <option value="Terminate">Terminate</option>
                  </select>
                </div>
              )}
              <textarea rows={2} value={lcNotes} onChange={(e) => setLcNotes(e.target.value)} placeholder={t("Justification / notes...", "ምክንያት / ማስታወሻ...")} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white" />
              <button disabled={busy} type="submit" className="w-full py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold disabled:opacity-50 cursor-pointer">
                {busy ? t("Saving...", "በማስቀመጥ ላይ...") : t("Save Lifecycle Event", "መዝግብ")}
              </button>
            </form>
          )}

          <div className={`${canCreateLifecycle ? "xl:col-span-2" : "xl:col-span-3"} bg-slate-950 border border-slate-800 rounded-2xl p-4 overflow-x-auto`}>
            <table className="w-full text-xs text-left">
              <thead className="text-[11px] uppercase text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-2 pr-3">{t("Employee", "ሠራተኛ")}</th>
                  <th className="py-2 pr-3">{t("Event", "ክስተት")}</th>
                  <th className="py-2 pr-3">{t("Date / End", "ቀን / ማብቂያ")}</th>
                  <th className="py-2 pr-3">{t("Changes", "ለውጦች")}</th>
                  <th className="py-2 pr-3">{t("Status", "ሁኔታ")}</th>
                  <th className="py-2">{t("Actions", "እርምጃ")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filteredEvents.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500">
                      {t("No lifecycle records found.", "ምንም የሥራ ታሪክ መዝገብ አልተገኘም።")}
                    </td>
                  </tr>
                ) : (
                  filteredEvents.map((ev) => {
                    const exp = ev.endDate ? classifyDocumentExpiration(ev.endDate) : "No Expiry";
                    return (
                      <tr key={ev.id} className="text-slate-200 hover:bg-slate-900/50">
                        <td className="py-2.5 pr-3">
                          <div className="font-bold text-white">{ev.employeeName}</div>
                          <div className="text-[10px] text-slate-500 font-mono">{ev.employeeId}</div>
                        </td>
                        <td className="py-2.5 pr-3 font-semibold text-red-300">{ev.eventType}</td>
                        <td className="py-2.5 pr-3 font-mono text-[11px]">
                          {ev.effectiveDate}
                          {ev.endDate && <div className={`text-[10px] ${exp === "Expired" ? "text-red-400" : exp === "Expiring Soon" ? "text-amber-400" : "text-slate-500"}`}>→ {ev.endDate} ({exp})</div>}
                        </td>
                        <td className="py-2.5 pr-3 text-[11px] text-slate-400">
                          {ev.newDepartment && ev.newDepartment !== ev.previousDepartment && <div>Dept: {ev.previousDepartment} → {ev.newDepartment}</div>}
                          {ev.newPosition && ev.newPosition !== ev.previousPosition && <div>Pos: {ev.previousPosition} → {ev.newPosition}</div>}
                          {ev.newSalary != null && <div>Salary: {ev.newSalary.toLocaleString()} ETB</div>}
                          {ev.probationScore != null && <div>Probation: {ev.probationScore}/100 ({ev.probationOutcome})</div>}
                          {ev.notes && <div className="truncate max-w-[200px]">{ev.notes}</div>}
                        </td>
                        <td className="py-2.5 pr-3">
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${ev.approvalStatus === "Approved" || ev.approvalStatus === "Completed" ? "bg-emerald-950 text-emerald-300 border border-emerald-700/40" : ev.approvalStatus === "Rejected" ? "bg-red-950 text-red-300 border border-red-700/40" : "bg-amber-950 text-amber-300 border border-amber-700/40"}`}>
                            {ev.approvalStatus}
                          </span>
                        </td>
                        <td className="py-2.5 flex items-center gap-1.5">
                          {canApproveLifecycle && ev.approvalStatus === "Pending" && (
                            <>
                              <button onClick={() => handleDecision("lifecycle", ev.id, "Approved")} className="p-1 rounded bg-emerald-700/30 text-emerald-300 hover:bg-emerald-700/60 cursor-pointer" title="Approve">
                                <CheckCircle2 size={14} />
                              </button>
                              <button onClick={() => setRejectModal({ kind: "lifecycle", id: ev.id, reason: "" })} className="p-1 rounded bg-red-700/30 text-red-300 hover:bg-red-700/60 cursor-pointer" title="Reject">
                                <XCircle size={14} />
                              </button>
                            </>
                          )}
                          {canDeleteLifecycle && (
                            <button onClick={() => deleteHrmRecord(HRM_COLLECTIONS.lifecycleEvents, ev.id, { actorUid, actorName, actorRole: currentUserRole, action: "DELETE_LIFECYCLE", module: "Lifecycle", entityType: "hrmLifecycleEvents", entityId: ev.id, summary: `Deleted ${ev.eventType} for ${ev.employeeName}`, severity: "WARNING" }).then(() => onNotify("info", t("Record deleted.", "መዝገብ ተሰርዟል።"))).catch((e) => onNotify("error", e.message))} className="p-1 rounded bg-slate-800 text-slate-400 hover:text-red-400 cursor-pointer" title="Delete">
                              <Trash2 size={13} />
                            </button>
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
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
          {canCreateDoc && (
            <form onSubmit={handleUploadDoc} className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3 h-fit">
              <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                <Upload size={15} className="text-red-400" />
                {t("Upload / Version Document", "ሰነድ ስቀል / አዲስ እትም")}
              </h3>
              <select value={docWorkerId} onChange={(e) => setDocWorkerId(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white" required>
                <option value="">{t("Select Employee...", "ሠራተኛ ይምረጡ...")}</option>
                {workers.map((w) => (
                  <option key={w.id} value={w.id}>{w.employeeId || w.id} — {w.name}</option>
                ))}
              </select>
              <select value={docCategory} onChange={(e) => setDocCategory(e.target.value as HrmDocumentCategory)} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white">
                {DOC_CATEGORIES.map((c) => <option key={c} value={c}>{c}{c === "Medical Document" ? " (Restricted)" : ""}</option>)}
              </select>
              {docCategory === "Medical Document" && (
                <div className="p-2 rounded-lg bg-amber-950/60 border border-amber-600/40 text-[11px] text-amber-200 flex items-center gap-1.5">
                  <Lock size={13} />
                  {t("Restricted access: visible only to authorized HR roles.", "ሚስጥራዊ: ለተፈቀደላቸው የHR ኃላፊዎች ብቻ ይታያል።")}
                </div>
              )}
              <input value={docTitle} onChange={(e) => setDocTitle(e.target.value)} placeholder={t("Document Title (same title creates new version)", "የሰነድ ርዕስ")} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white" required />
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-slate-400">{t("Issue Date", "የተሰጠበት ቀን")}</label>
                  <input type="date" value={docIssueDate} onChange={(e) => setDocIssueDate(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white" />
                </div>
                <div>
                  <label className="text-[10px] text-slate-400">{t("Expiry Date", "የማብቂያ ቀን")}</label>
                  <input type="date" value={docExpiryDate} onChange={(e) => setDocExpiryDate(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white" />
                </div>
              </div>
              <div>
                <label className="text-[10px] text-slate-400 block mb-1">{t("File (PDF, JPG, PNG, DOC, XLS ≤ 15MB)", "ፋይል (PDF, JPG, PNG ≤ 15MB)")}</label>
                <input type="file" accept=".pdf,.jpg,.jpeg,.png,.doc,.docx,.xls,.xlsx" onChange={(e) => setDocFile(e.target.files?.[0] || null)} className="w-full text-[11px] text-slate-300" />
              </div>
              <input value={docUrlInput} onChange={(e) => setDocUrlInput(e.target.value)} placeholder={t("Or secure external HTTPS link", "ወይም አስተማማኝ HTTPS ሊንክ")} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white" />
              <textarea rows={2} value={docNotes} onChange={(e) => setDocNotes(e.target.value)} placeholder={t("Notes...", "ማስታወሻ...")} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white" />
              <button disabled={busy} type="submit" className="w-full py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold disabled:opacity-50 cursor-pointer">
                {busy ? t("Uploading...", "በመስቀል ላይ...") : t("Save Document", "ሰነድ አስቀምጥ")}
              </button>
            </form>
          )}

          <div className={`${canCreateDoc ? "xl:col-span-2" : "xl:col-span-3"} bg-slate-950 border border-slate-800 rounded-2xl p-4 overflow-x-auto`}>
            <table className="w-full text-xs text-left">
              <thead className="text-[11px] uppercase text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-2 pr-3">{t("Employee", "ሠራተኛ")}</th>
                  <th className="py-2 pr-3">{t("Document", "ሰነድ")}</th>
                  <th className="py-2 pr-3">{t("Ver", "እትም")}</th>
                  <th className="py-2 pr-3">{t("Expiry", "ማብቂያ")}</th>
                  <th className="py-2 pr-3">{t("Status", "ሁኔታ")}</th>
                  <th className="py-2">{t("Actions", "እርምጃ")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {visibleDocuments.length === 0 ? (
                  <tr><td colSpan={6} className="py-8 text-center text-slate-500">{t("No employee documents found.", "ምንም ሰነድ አልተገኘም።")}</td></tr>
                ) : (
                  visibleDocuments.map((d) => {
                    const exp = classifyDocumentExpiration(d.expiryDate);
                    return (
                      <tr key={d.id} className="text-slate-200 hover:bg-slate-900/50">
                        <td className="py-2.5 pr-3">
                          <div className="font-bold text-white">{d.employeeName}</div>
                          <div className="text-[10px] text-slate-500 font-mono">{d.employeeId}</div>
                        </td>
                        <td className="py-2.5 pr-3">
                          <div className="font-semibold flex items-center gap-1">
                            {d.isMedical && <Lock size={12} className="text-amber-400" />}
                            {d.title}
                          </div>
                          <div className="text-[10px] text-slate-400">{d.category} · {d.fileName}</div>
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-cyan-300">v{d.version}</td>
                        <td className="py-2.5 pr-3 font-mono text-[11px]">
                          {d.expiryDate || "—"}
                          {exp !== "No Expiry" && (
                            <div className={`text-[10px] ${exp === "Expired" ? "text-red-400" : exp === "Expiring Soon" ? "text-amber-400" : "text-emerald-400"}`}>
                              {exp}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 pr-3">
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${d.approvalStatus === "Approved" ? "bg-emerald-950 text-emerald-300 border border-emerald-700/40" : d.approvalStatus === "Rejected" ? "bg-red-950 text-red-300 border border-red-700/40" : "bg-amber-950 text-amber-300 border border-amber-700/40"}`}>
                            {d.approvalStatus}
                          </span>
                        </td>
                        <td className="py-2.5 flex items-center gap-1.5">
                          {d.fileUrl && /^https:\/\//i.test(d.fileUrl) && (
                            <a href={d.fileUrl} target="_blank" rel="noopener noreferrer" className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-bold text-cyan-300">
                              {t("Open", "ክፈት")}
                            </a>
                          )}
                          {canApproveDoc && d.approvalStatus === "Pending" && (
                            <>
                              <button onClick={() => handleDecision("doc", d.id, "Approved")} className="p-1 rounded bg-emerald-700/30 text-emerald-300 cursor-pointer"><CheckCircle2 size={14} /></button>
                              <button onClick={() => setRejectModal({ kind: "doc", id: d.id, reason: "" })} className="p-1 rounded bg-red-700/30 text-red-300 cursor-pointer"><XCircle size={14} /></button>
                            </>
                          )}
                          {canDeleteDoc && (
                            <button onClick={() => deleteHrmRecord(HRM_COLLECTIONS.documents, d.id, { actorUid, actorName, actorRole: currentUserRole, action: "DELETE_DOCUMENT", module: "Documents", entityType: "hrmDocuments", entityId: d.id, summary: `Deleted ${d.title}`, severity: d.isMedical ? "SENSITIVE" : "WARNING" }).then(() => onNotify("info", t("Document deleted.", "ሰነድ ተሰርዟል።"))).catch((e) => onNotify("error", e.message))} className="p-1 rounded bg-slate-800 text-slate-400 hover:text-red-400 cursor-pointer"><Trash2 size={13} /></button>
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
      )}

      {rejectModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-slate-950 border border-slate-700 rounded-2xl p-5 w-full max-w-md space-y-3">
            <h4 className="text-sm font-extrabold text-white">{t("Rejection Reason (Required)", "የውድቅ ምክንያት (ግዴታ ነው)")}</h4>
            <textarea rows={3} value={rejectModal.reason} onChange={(e) => setRejectModal({ ...rejectModal, reason: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white" />
            <div className="flex justify-end gap-2">
              <button onClick={() => setRejectModal(null)} className="px-3 py-1.5 rounded-lg bg-slate-800 text-xs text-slate-200 cursor-pointer">{t("Cancel", "ሰርዝ")}</button>
              <button disabled={!rejectModal.reason.trim() || busy} onClick={() => handleDecision(rejectModal.kind, rejectModal.id, "Rejected", rejectModal.reason.trim())} className="px-3 py-1.5 rounded-lg bg-red-600 text-xs font-bold text-white disabled:opacity-50 cursor-pointer">
                {t("Confirm Reject", "ውድቅ አድርግ")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

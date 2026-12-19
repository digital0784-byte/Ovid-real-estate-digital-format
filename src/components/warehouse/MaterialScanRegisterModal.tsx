import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  PackagePlus,
  PlusCircle,
  Printer,
  QrCode,
  RefreshCw,
  RotateCcw,
  Save,
  ScanLine,
  Search,
  X,
} from "lucide-react";
import { QrScannerModal, ScannedQrPayload } from "../QrScannerModal";
import { BatchQrLabelsModal, PrintableQrLabelItem } from "../BatchQrLabelsModal";
import { useHardwareScanner } from "../../hooks/useHardwareScanner";
import { DbService } from "../../services/db";
import {
  buildMaterialPrintableHtml,
  buildMaterialRecord,
  buildStockAdditionPayload,
  downloadMaterialExcel,
  findExistingMaterialByCode,
  loadPendingMaterialScans,
  MaterialMasterRecord,
  parseScannedMaterialCode,
  PendingMaterialQueueItem,
  savePendingMaterialScans,
  ScannedMaterialInput,
  validateMaterialForm,
} from "../../services/materialScanRegisterService";
import { loadCompanyDisplayName } from "../../services/panelExportService";
import { tr } from "./warehouseI18n";

export interface MaterialScanRegisterModalProps {
  isOpen: boolean;
  onClose: () => void;
  isAmharic?: boolean;
  actor: { uid: string; name: string; role: string };
  warehouses?: Array<{ id?: string; name?: string; warehouseName?: string }>;
  suppliers?: Array<{ id?: string; name?: string; supplierName?: string }>;
  onOpenPrint?: (title: string, html: string) => void;
  onMaterialChanged?: () => void;
  onFeedback?: (type: "success" | "error" | "info", message: string) => void;
}

const DEFAULT_CATEGORIES = [
  "Cement & Concrete",
  "Rebar & Steel",
  "Formwork & Scaffolding",
  "Electrical",
  "Plumbing",
  "Finishing",
  "Tools & Hardware",
  "Safety / PPE",
  "Consumables",
  "General",
];

const DEFAULT_UNITS = ["Pcs", "Kg", "Bag", "Liter", "Meter", "m2", "m3", "Set", "Box", "Roll", "Ton"];

export const MaterialScanRegisterModal: React.FC<MaterialScanRegisterModalProps> = ({
  isOpen,
  onClose,
  isAmharic = false,
  actor,
  warehouses = [],
  suppliers = [],
  onOpenPrint,
  onMaterialChanged,
  onFeedback,
}) => {
  const [materials, setMaterials] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  const [pendingQueue, setPendingQueue] = useState<PendingMaterialQueueItem[]>(() =>
    loadPendingMaterialScans()
  );
  const [isSyncingQueue, setIsSyncingQueue] = useState(false);

  const [showCameraScanner, setShowCameraScanner] = useState(false);
  const [hardwareInput, setHardwareInput] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [duplicateExisting, setDuplicateExisting] = useState<any | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error" | "warning";
    text: string;
  } | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [form, setForm] = useState<ScannedMaterialInput>({
    code: "",
    name: "",
    category: "General",
    unit: "Pcs",
    quantityReceived: 1,
    unitPrice: "",
    supplier: "",
    minStockLevel: "",
    storageLocation: "",
    remarks: "",
  });

  const [labelItems, setLabelItems] = useState<PrintableQrLabelItem[] | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const qtyInputRef = useRef<HTMLInputElement | null>(null);

  const loadMaterials = useCallback(async () => {
    setIsLoading(true);
    setLoadError("");
    try {
      const list = await DbService.getMaterials([]);
      setMaterials(Array.isArray(list) ? list : []);
    } catch (err: any) {
      setLoadError(
        String(
          err?.message ||
            tr(isAmharic, "Failed to load materials from database.", "እቃዎችን ከዳታቤዝ መጫን አልተቻለም።")
        )
      );
    } finally {
      setIsLoading(false);
    }
  }, [isAmharic]);

  useEffect(() => {
    if (isOpen) {
      loadMaterials();
      setPendingQueue(loadPendingMaterialScans());
    }
  }, [isOpen, loadMaterials]);

  // Merge pending local queue items so they always show immediately with sync badges
  const mergedMaterials = useMemo(() => {
    const map = new Map<string, any>();
    for (const q of pendingQueue) {
      map.set(q.material.id, {
        ...q.material,
        syncStatus: q.status === "failed" ? "failed" : "pending",
        syncError: q.error,
      });
    }
    for (const m of materials) {
      if (!m?.id) continue;
      if (!map.has(m.id)) {
        map.set(m.id, { ...m, syncStatus: m.syncStatus || "synced" });
      }
    }
    return Array.from(map.values());
  }, [materials, pendingQueue]);

  const filteredMaterials = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return mergedMaterials;
    return mergedMaterials.filter((m) =>
      [m.id, m.code, m.itemCode, m.barcode, m.name, m.category, m.supplier, m.storageLocation]
        .some((v) => String(v || "").toLowerCase().includes(q))
    );
  }, [mergedMaterials, searchQuery]);

  const handleCodeDetected = useCallback(
    (raw: string | ScannedQrPayload) => {
      const parsed = parseScannedMaterialCode(raw);
      if (!parsed.code) return;

      const existing = findExistingMaterialByCode(mergedMaterials, parsed.code);
      setFieldErrors({});
      setStatusMessage(null);
      setFormOpen(true);

      if (existing) {
        setDuplicateExisting(existing);
        setForm({
          code: String(existing.code || existing.itemCode || parsed.code),
          name: String(existing.name || existing.itemName || ""),
          category: String(existing.category || "General"),
          unit: String(existing.unit || "Pcs"),
          quantityReceived: parsed.quantityReceived || 1,
          unitPrice: parsed.unitPrice ?? existing.unitPrice ?? "",
          supplier: parsed.supplier || existing.supplier || "",
          minStockLevel: existing.minStockLevel ?? existing.reorderLevel ?? "",
          storageLocation: parsed.storageLocation || existing.storageLocation || existing.warehouseName || "",
          remarks: parsed.remarks || "",
        });
        setStatusMessage({
          type: "warning",
          text: tr(
            isAmharic,
            `Item "${existing.name}" already exists for code ${parsed.code}. Duplicate creation blocked — add stock to the existing item below.`,
            `"${existing.name}" (${parsed.code}) ቀድሞ ተመዝግቧል። ድግግሞሽ ተከልክሏል — ከታች ክምችት መጨመር ይችላሉ።`
          ),
        });
        setTimeout(() => qtyInputRef.current?.focus(), 60);
      } else {
        setDuplicateExisting(null);
        setForm((prev) => ({
          code: parsed.code,
          name: parsed.name || "",
          category: parsed.category || prev.category || "General",
          unit: parsed.unit || prev.unit || "Pcs",
          quantityReceived: parsed.quantityReceived || 1,
          unitPrice: parsed.unitPrice !== undefined ? parsed.unitPrice : "",
          supplier: parsed.supplier || "",
          minStockLevel: parsed.minStockLevel !== undefined ? parsed.minStockLevel : "",
          storageLocation: parsed.storageLocation || prev.storageLocation || "",
          remarks: parsed.remarks || "",
        }));
        setTimeout(() => nameInputRef.current?.focus(), 60);
      }
    },
    [mergedMaterials, isAmharic]
  );

  useHardwareScanner({
    enabled: isOpen && !showCameraScanner,
    onScan: (code) => handleCodeDetected(code),
  });

  const enqueuePending = useCallback((item: PendingMaterialQueueItem) => {
    setPendingQueue((prev) => {
      const next = [item, ...prev.filter((p) => p.id !== item.id)];
      savePendingMaterialScans(next);
      return next;
    });
  }, []);

  const removePending = useCallback((id: string) => {
    setPendingQueue((prev) => {
      const next = prev.filter((p) => p.id !== id);
      savePendingMaterialScans(next);
      return next;
    });
  }, []);

  const persistMaterialAndTx = async (
    kind: "new_material" | "stock_add",
    material: MaterialMasterRecord,
    transaction: any
  ): Promise<{ synced: boolean; error?: string }> => {
    const matRes = await DbService.addMaterial(material);
    if (!matRes.synced || matRes.queued) {
      const errReason = matRes.error || (matRes.queued ? "Queued offline" : "Write failed");
      const queueItem: PendingMaterialQueueItem = {
        kind,
        id: transaction.id,
        material: {
          ...material,
          syncStatus: matRes.queued ? "pending" : "failed",
          syncError: errReason,
        },
        transaction,
        queuedAt: new Date().toISOString(),
        status: matRes.queued ? "pending" : "failed",
        error: errReason,
      };
      enqueuePending(queueItem);
      return { synced: false, error: errReason };
    }

    const txRes = await DbService.saveStockTransaction(transaction);
    if (!txRes.synced || txRes.queued) {
      const errReason = txRes.error || (txRes.queued ? "Transaction queued offline" : "Transaction write failed");
      enqueuePending({
        kind,
        id: transaction.id,
        material: {
          ...material,
          syncStatus: txRes.queued ? "pending" : "failed",
          syncError: errReason,
        },
        transaction,
        queuedAt: new Date().toISOString(),
        status: txRes.queued ? "pending" : "failed",
        error: errReason,
      });
      return { synced: false, error: errReason };
    }

    return { synced: true };
  };

  const handleSaveNewOrAddStock = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);

    if (duplicateExisting) {
      const qty = Number(form.quantityReceived);
      if (!Number.isFinite(qty) || qty <= 0) {
        setFieldErrors({
          quantityReceived: tr(
            isAmharic,
            "Quantity to add must be greater than 0.",
            "የሚጨመረው ብዛት ከ0 መብለጥ አለበት።"
          ),
        });
        return;
      }
      setFieldErrors({});
      setIsSaving(true);
      try {
        const { updatedMaterial, transaction } = buildStockAdditionPayload(
          duplicateExisting,
          qty,
          {
            unitPrice: form.unitPrice,
            supplier: form.supplier,
            storageLocation: form.storageLocation,
            remarks: form.remarks,
          },
          actor
        );
        const result = await persistMaterialAndTx("stock_add", updatedMaterial, transaction);
        setMaterials((prev) => {
          const exists = prev.some((m) => m.id === updatedMaterial.id);
          return exists
            ? prev.map((m) => (m.id === updatedMaterial.id ? updatedMaterial : m))
            : [updatedMaterial, ...prev];
        });
        if (result.synced) {
          const msg = tr(
            isAmharic,
            `Added ${qty} ${updatedMaterial.unit} to "${updatedMaterial.name}" (New qty: ${updatedMaterial.quantity}).`,
            `${qty} ${updatedMaterial.unit} ወደ "${updatedMaterial.name}" ተጨምሯል (አዲስ ብዛት: ${updatedMaterial.quantity})።`
          );
          setStatusMessage({ type: "success", text: msg });
          onFeedback?.("success", msg);
          onMaterialChanged?.();
          setFormOpen(false);
          setDuplicateExisting(null);
        } else {
          setStatusMessage({
            type: "warning",
            text: tr(
              isAmharic,
              `Saved locally (pending/failed sync): ${result.error}. Use Retry below.`,
              `በአካባቢው ተቀምጧል (አልተመሳሰለም): ${result.error}። ከታች 'እንደገና ሞክር' ይጫኑ።`
            ),
          });
        }
      } finally {
        setIsSaving(false);
      }
      return;
    }

    // New material registration
    const validation = validateMaterialForm(form);
    if (!validation.valid) {
      setFieldErrors(validation.errors);
      return;
    }

    // Guard against duplicate code typed manually
    const duplicate = findExistingMaterialByCode(mergedMaterials, form.code);
    if (duplicate) {
      setDuplicateExisting(duplicate);
      setStatusMessage({
        type: "warning",
        text: tr(
          isAmharic,
          `Code ${form.code} already exists ("${duplicate.name}"). Click "Add stock to existing item" instead.`,
          `ኮድ ${form.code} ቀድሞ ተመዝግቧል ("${duplicate.name}")። በምትኩ "ወደ ነባር እቃ ክምችት ጨምር" ይጠቀሙ።`
        ),
      });
      return;
    }

    setFieldErrors({});
    setIsSaving(true);
    try {
      const record = buildMaterialRecord(form, actor);
      const tx = {
        id: `STX-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
        type: "GRV_RECEIPT",
        materialId: record.id,
        itemCode: record.code,
        materialName: record.name,
        quantity: record.quantity,
        unit: record.unit,
        previousQty: 0,
        newQty: record.quantity,
        ...(record.unitPrice !== undefined ? { unitPrice: record.unitPrice } : {}),
        ...(record.supplier ? { supplier: record.supplier } : {}),
        ...(record.storageLocation ? { storageLocation: record.storageLocation } : {}),
        ...(record.remarks ? { remarks: record.remarks } : {}),
        performedBy: actor.name,
        performedByUid: actor.uid,
        performedByRole: actor.role,
        createdAt: record.registeredAt,
      };

      const result = await persistMaterialAndTx("new_material", record, tx);
      setMaterials((prev) => [
        { ...record, syncStatus: result.synced ? "synced" : "pending" },
        ...prev.filter((m) => m.id !== record.id),
      ]);

      // Offer QR label immediately after registration
      setLabelItems([
        {
          id: record.id,
          code: record.code,
          title: record.name,
          subtitle: `${record.category} • ${record.quantity} ${record.unit}`,
          meta: record.storageLocation || record.supplier || "",
          qrValue: record.code,
        },
      ]);

      if (result.synced) {
        const msg = tr(
          isAmharic,
          `Registered material "${record.name}" (${record.code}) to Master Database.`,
          `"${record.name}" (${record.code}) ወደ እቃዎች ማስተር ዳታቤዝ ተመዝግቧል።`
        );
        setStatusMessage({ type: "success", text: msg });
        onFeedback?.("success", msg);
        onMaterialChanged?.();
      } else {
        setStatusMessage({
          type: "warning",
          text: tr(
            isAmharic,
            `Material saved in offline queue: ${result.error}. Use Retry when online.`,
            `እቃው በኦፍላይን ወረፋ ተቀምጧል: ${result.error}። ኢንተርኔት ሲኖር እንደገና ይሞክሩ።`
          ),
        });
      }
      setFormOpen(false);
    } finally {
      setIsSaving(false);
    }
  };

  const handleRetryPending = async (target?: PendingMaterialQueueItem) => {
    const targets = target ? [target] : pendingQueue;
    if (targets.length === 0) return;
    setIsSyncingQueue(true);
    try {
      for (const item of targets) {
        const matRes = await DbService.addMaterial({
          ...item.material,
          syncStatus: "synced",
          syncError: undefined,
        });
        if (matRes.synced && !matRes.queued) {
          const txRes = await DbService.saveStockTransaction(item.transaction);
          if (txRes.synced && !txRes.queued) {
            removePending(item.id);
            continue;
          }
          enqueuePending({
            ...item,
            status: txRes.queued ? "pending" : "failed",
            error: txRes.error || "Transaction sync failed",
          });
        } else {
          enqueuePending({
            ...item,
            status: matRes.queued ? "pending" : "failed",
            error: matRes.error || "Write failed",
          });
        }
      }
      await loadMaterials();
      onMaterialChanged?.();
    } finally {
      setIsSyncingQueue(false);
    }
  };

  const handleExportExcel = () => {
    downloadMaterialExcel(filteredMaterials, loadCompanyDisplayName());
  };

  const handleExportPdf = () => {
    const html = buildMaterialPrintableHtml(filteredMaterials, loadCompanyDisplayName(), isAmharic);
    if (onOpenPrint) {
      onOpenPrint(tr(isAmharic, "Material Master Register", "የእቃዎች ማስተር ዝርዝር"), html);
    } else {
      window.print();
    }
  };

  const warehouseNames = useMemo(
    () =>
      Array.from(
        new Set(
          warehouses
            .map((w) => String(w.name || w.warehouseName || "").trim())
            .filter(Boolean)
        )
      ),
    [warehouses]
  );

  const supplierNames = useMemo(
    () =>
      Array.from(
        new Set(
          suppliers
            .map((s) => String(s.name || s.supplierName || "").trim())
            .filter(Boolean)
        )
      ),
    [suppliers]
  );

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[9500] bg-slate-950/80 backdrop-blur-sm flex items-start justify-center p-3 sm:p-5 overflow-y-auto ethiopic-font">
      <div className="bg-white rounded-2xl max-w-5xl w-full shadow-2xl border border-slate-200 my-auto max-h-[94vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="bg-slate-900 text-white px-5 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 flex items-center justify-center">
              <ScanLine size={20} />
            </div>
            <div>
              <h3 className="text-base font-black">
                {tr(isAmharic, "Scan & Register Material", "እቃ ስካን አድርገህ መዝግብ")}
              </h3>
              <p className="text-[11px] text-slate-300">
                {tr(
                  isAmharic,
                  "Scan barcode/QR (EAN, Code128, QR, JSON) with camera or hardware scanner.",
                  "ባርኮድ/QR (EAN, Code128, QR, JSON) በካሜራ ወይም በሃርድዌር ስካነር ይቃኙ።"
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={filteredMaterials.length === 0}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet size={13} />
              <span>Excel</span>
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              className="px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Printer size={13} />
              <span>PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
              aria-label={tr(isAmharic, "Close", "ዝጋ")}
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          {/* Scan Controls */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowCameraScanner(true)}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-2 cursor-pointer shadow-xs"
            >
              <Camera size={15} />
              <span>{tr(isAmharic, "Open Camera Scanner", "ካሜራ ስካነር ክፈት")}</span>
            </button>

            <input
              type="text"
              data-scanner-target="true"
              value={hardwareInput}
              onChange={(e) => setHardwareInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && hardwareInput.trim()) {
                  e.preventDefault();
                  const v = hardwareInput.trim();
                  setHardwareInput("");
                  handleCodeDetected(v);
                }
              }}
              placeholder={tr(
                isAmharic,
                "Scan with hardware scanner or type barcode/QR & press Enter...",
                "በሃርድዌር ስካነር ይቃኙ ወይም ኮድ ጽፈው Enter ይጫኑ..."
              )}
              className="flex-1 min-w-[220px] bg-white border border-slate-300 focus:border-emerald-500 rounded-xl px-3 py-2.5 font-mono text-slate-900 outline-none"
            />

            <button
              type="button"
              onClick={() => {
                setDuplicateExisting(null);
                setFieldErrors({});
                setStatusMessage(null);
                setForm({
                  code: "",
                  name: "",
                  category: "General",
                  unit: "Pcs",
                  quantityReceived: 1,
                  unitPrice: "",
                  supplier: "",
                  minStockLevel: "",
                  storageLocation: warehouseNames[0] || "",
                  remarks: "",
                });
                setFormOpen(true);
              }}
              className="px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <PlusCircle size={14} />
              <span>{tr(isAmharic, "New Entry", "አዲስ መዝገብ")}</span>
            </button>
          </div>

          {/* Feedback banner */}
          {statusMessage && (
            <div
              className={`rounded-xl px-3.5 py-2.5 border flex items-start gap-2 font-semibold ${
                statusMessage.type === "success"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                  : statusMessage.type === "warning"
                    ? "bg-amber-50 border-amber-300 text-amber-950"
                    : "bg-rose-50 border-rose-200 text-rose-900"
              }`}
            >
              {statusMessage.type === "success" ? (
                <CheckCircle2 size={16} className="shrink-0 mt-0.5 text-emerald-600" />
              ) : (
                <AlertTriangle size={16} className="shrink-0 mt-0.5 text-amber-600" />
              )}
              <span>{statusMessage.text}</span>
            </div>
          )}

          {/* Inline Keyboard-Friendly Quick Form */}
          {formOpen && (
            <form
              onSubmit={handleSaveNewOrAddStock}
              className={`rounded-2xl border p-4 space-y-3 ${
                duplicateExisting
                  ? "bg-amber-50/60 border-amber-300"
                  : "bg-emerald-50/40 border-emerald-200"
              }`}
            >
              <div className="flex items-center justify-between">
                <h4 className="font-black text-slate-900 flex items-center gap-2 text-sm">
                  <PackagePlus size={16} className={duplicateExisting ? "text-amber-600" : "text-emerald-600"} />
                  <span>
                    {duplicateExisting
                      ? tr(isAmharic, "Add Stock to Existing Item", "ወደ ነባር እቃ ክምችት ጨምር")
                      : tr(isAmharic, "Quick Register New Material", "አዲስ እቃ በፍጥነት መዝግብ")}
                  </span>
                </h4>
                <button
                  type="button"
                  onClick={() => {
                    setFormOpen(false);
                    setDuplicateExisting(null);
                  }}
                  className="text-slate-500 hover:text-slate-800 p-1 rounded cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {tr(isAmharic, "Barcode / QR Code", "ባርኮድ / QR ኮድ")} *
                  </label>
                  <input
                    type="text"
                    readOnly={Boolean(duplicateExisting)}
                    value={form.code}
                    onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
                    className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-mono text-slate-900 outline-none focus:border-emerald-500 read-only:bg-slate-100"
                  />
                  {fieldErrors.code && (
                    <p className="text-[10px] text-rose-600 mt-0.5">{fieldErrors.code}</p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">
                    {tr(isAmharic, "Material Name", "የእቃው ስም")} *
                  </label>
                  <input
                    ref={nameInputRef}
                    type="text"
                    readOnly={Boolean(duplicateExisting)}
                    value={form.name}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder={tr(isAmharic, "e.g. Portland Cement 50kg", "ለምሳሌ፡ ሲሚንቶ 50 ኪ.ግ")}
                    className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900 font-semibold outline-none focus:border-emerald-500 read-only:bg-slate-100"
                  />
                  {fieldErrors.name && (
                    <p className="text-[10px] text-rose-600 mt-0.5">{fieldErrors.name}</p>
                  )}
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {duplicateExisting
                      ? tr(isAmharic, "Quantity to Add", "የሚጨመር ብዛት")
                      : tr(isAmharic, "Quantity Received", "የተቀበለው ብዛት")}{" "}
                    *
                  </label>
                  <input
                    ref={qtyInputRef}
                    type="number"
                    min="0.01"
                    step="any"
                    value={form.quantityReceived}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, quantityReceived: Number(e.target.value) }))
                    }
                    className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-mono font-bold text-slate-900 outline-none focus:border-emerald-500"
                  />
                  {fieldErrors.quantityReceived && (
                    <p className="text-[10px] text-rose-600 mt-0.5">{fieldErrors.quantityReceived}</p>
                  )}
                </div>

                {!duplicateExisting && (
                  <>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        {tr(isAmharic, "Category", "ምድብ")}
                      </label>
                      <input
                        type="text"
                        list="material-categories-list"
                        value={form.category}
                        onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                        className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900 outline-none focus:border-emerald-500"
                      />
                      <datalist id="material-categories-list">
                        {DEFAULT_CATEGORIES.map((c) => (
                          <option key={c} value={c} />
                        ))}
                      </datalist>
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        {tr(isAmharic, "Unit", "መለኪያ")}
                      </label>
                      <input
                        type="text"
                        list="material-units-list"
                        value={form.unit}
                        onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))}
                        className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900 outline-none focus:border-emerald-500"
                      />
                      <datalist id="material-units-list">
                        {DEFAULT_UNITS.map((u) => (
                          <option key={u} value={u} />
                        ))}
                      </datalist>
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        {tr(isAmharic, "Min Stock Level", "ዝቅተኛ ክምችት")}
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={form.minStockLevel ?? ""}
                        onChange={(e) => setForm((f) => ({ ...f, minStockLevel: e.target.value }))}
                        className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-mono text-slate-900 outline-none focus:border-emerald-500"
                      />
                      {fieldErrors.minStockLevel && (
                        <p className="text-[10px] text-rose-600 mt-0.5">{fieldErrors.minStockLevel}</p>
                      )}
                    </div>
                  </>
                )}

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {tr(isAmharic, "Unit Price (optional)", "የአንዱ ዋጋ (አማራጭ)")}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={form.unitPrice ?? ""}
                    onChange={(e) => setForm((f) => ({ ...f, unitPrice: e.target.value }))}
                    className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-mono text-slate-900 outline-none focus:border-emerald-500"
                  />
                  {fieldErrors.unitPrice && (
                    <p className="text-[10px] text-rose-600 mt-0.5">{fieldErrors.unitPrice}</p>
                  )}
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {tr(isAmharic, "Supplier", "አቅራቢ")}
                  </label>
                  <input
                    type="text"
                    list="material-suppliers-list"
                    value={form.supplier ?? ""}
                    onChange={(e) => setForm((f) => ({ ...f, supplier: e.target.value }))}
                    className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900 outline-none focus:border-emerald-500"
                  />
                  <datalist id="material-suppliers-list">
                    {supplierNames.map((s) => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {tr(isAmharic, "Storage Location / Warehouse", "ማከማቻ / መጋዘን")}
                  </label>
                  <input
                    type="text"
                    list="material-warehouses-list"
                    value={form.storageLocation ?? ""}
                    onChange={(e) => setForm((f) => ({ ...f, storageLocation: e.target.value }))}
                    className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900 outline-none focus:border-emerald-500"
                  />
                  <datalist id="material-warehouses-list">
                    {warehouseNames.map((w) => (
                      <option key={w} value={w} />
                    ))}
                  </datalist>
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">
                    {tr(isAmharic, "Remarks", "ማስታወሻ")}
                  </label>
                  <input
                    type="text"
                    value={form.remarks ?? ""}
                    onChange={(e) => setForm((f) => ({ ...f, remarks: e.target.value }))}
                    className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900 outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {duplicateExisting && (
                <div className="text-[11px] text-amber-950 bg-amber-100 border border-amber-300 rounded-lg px-3 py-2">
                  {tr(
                    isAmharic,
                    `Current stock: ${Number(duplicateExisting.quantity ?? duplicateExisting.stockQty ?? 0)} ${duplicateExisting.unit || "Pcs"} → After adding: ${Number(duplicateExisting.quantity ?? duplicateExisting.stockQty ?? 0) + (Number(form.quantityReceived) || 0)} ${duplicateExisting.unit || "Pcs"}`,
                    `አሁን ያለ ክምችት: ${Number(duplicateExisting.quantity ?? duplicateExisting.stockQty ?? 0)} ${duplicateExisting.unit || "Pcs"} → ከተጨመረ በኋላ: ${Number(duplicateExisting.quantity ?? duplicateExisting.stockQty ?? 0) + (Number(form.quantityReceived) || 0)} ${duplicateExisting.unit || "Pcs"}`
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setFormOpen(false);
                    setDuplicateExisting(null);
                  }}
                  className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 font-bold cursor-pointer"
                >
                  {tr(isAmharic, "Cancel", "ሰርዝ")}
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className={`px-5 py-2 rounded-xl text-white font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                    duplicateExisting
                      ? "bg-amber-600 hover:bg-amber-700"
                      : "bg-emerald-600 hover:bg-emerald-700"
                  }`}
                >
                  <Save size={14} />
                  <span>
                    {duplicateExisting
                      ? tr(isAmharic, "Add stock to existing item", "ወደ ነባር እቃ ክምችት ጨምር")
                      : tr(isAmharic, "Register Material & Print Label", "እቃ መዝግብና መለያ አትም")}
                  </span>
                </button>
              </div>
            </form>
          )}

          {/* Pending Sync Queue */}
          {pendingQueue.length > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-amber-900 flex items-center gap-1.5">
                  <Clock size={14} />
                  {tr(
                    isAmharic,
                    `Pending / Failed Sync (${pendingQueue.length})`,
                    `ያልተመሳሰሉ እቃዎች (${pendingQueue.length})`
                  )}
                </span>
                <button
                  type="button"
                  disabled={isSyncingQueue}
                  onClick={() => handleRetryPending()}
                  className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw size={12} />
                  <span>{tr(isAmharic, "Retry All", "ሁሉንም እንደገና ሞክር")}</span>
                </button>
              </div>
              <div className="space-y-1">
                {pendingQueue.map((q) => (
                  <div
                    key={q.id}
                    className="flex flex-wrap items-center justify-between gap-2 bg-white border border-amber-200 rounded-lg px-2.5 py-1.5 text-[11px]"
                  >
                    <div>
                      <span className="font-mono font-bold text-slate-900">{q.material.code}</span>{" "}
                      — <span>{q.material.name}</span>{" "}
                      {q.error && <span className="text-rose-600">({q.error})</span>}
                    </div>
                    <button
                      type="button"
                      disabled={isSyncingQueue}
                      onClick={() => handleRetryPending(q)}
                      className="px-2 py-0.5 rounded bg-slate-900 text-white font-bold cursor-pointer"
                    >
                      {tr(isAmharic, "Retry", "እንደገና")}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Search & Material Master List */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="relative flex-1 min-w-[220px]">
                <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={tr(
                    isAmharic,
                    "Search materials by code, name, category, supplier...",
                    "በኮድ፣ ስም፣ ምድብ፣ አቅራቢ ይፈልጉ..."
                  )}
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 outline-none focus:border-emerald-500"
                />
              </div>
              <button
                type="button"
                onClick={loadMaterials}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw size={13} className={isLoading ? "animate-spin" : ""} />
                <span>{tr(isAmharic, "Refresh", "አድስ")}</span>
              </button>
            </div>

            {loadError && (
              <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl p-2.5 flex items-center gap-2">
                <AlertTriangle size={14} />
                <span>{loadError}</span>
              </div>
            )}

            <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white">
              <div className="overflow-x-auto max-h-[340px]">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-slate-50 text-slate-600 uppercase text-[10px] font-bold border-b border-slate-200 sticky top-0">
                    <tr>
                      <th className="px-3 py-2.5">{tr(isAmharic, "Code", "ኮድ")}</th>
                      <th className="px-3 py-2.5">{tr(isAmharic, "Material Name", "የእቃው ስም")}</th>
                      <th className="px-3 py-2.5">{tr(isAmharic, "Category", "ምድብ")}</th>
                      <th className="px-3 py-2.5">{tr(isAmharic, "Qty / Unit", "ብዛት / መለኪያ")}</th>
                      <th className="px-3 py-2.5">{tr(isAmharic, "Location", "ቦታ")}</th>
                      <th className="px-3 py-2.5">{tr(isAmharic, "Sync", "ማመሳሰል")}</th>
                      <th className="px-3 py-2.5 text-right">{tr(isAmharic, "Label", "መለያ")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredMaterials.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                          {isLoading
                            ? tr(isAmharic, "Loading materials...", "እቃዎችን በመጫን ላይ...")
                            : tr(
                                isAmharic,
                                "No materials registered yet. Scan a barcode/QR to register your first item.",
                                "እስካሁን የተመዘገበ እቃ የለም። የመጀመሪያ እቃዎን ለመመዝገብ ባርኮድ/QR ይቃኙ።"
                              )}
                        </td>
                      </tr>
                    ) : (
                      filteredMaterials.map((m) => (
                        <tr key={m.id} className="hover:bg-slate-50">
                          <td className="px-3 py-2 font-mono font-bold text-slate-900">
                            {m.code || m.itemCode || m.id}
                          </td>
                          <td className="px-3 py-2 font-semibold text-slate-900">
                            {m.name || m.itemName}
                          </td>
                          <td className="px-3 py-2 text-slate-600">{m.category || "—"}</td>
                          <td className="px-3 py-2 font-mono font-bold text-slate-800">
                            {Number(m.quantity ?? m.stockQty ?? 0)} {m.unit || ""}
                          </td>
                          <td className="px-3 py-2 text-slate-600">
                            {m.storageLocation || m.warehouseName || "—"}
                          </td>
                          <td className="px-3 py-2">
                            {m.syncStatus === "failed" ? (
                              <span
                                title={m.syncError || ""}
                                className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200 text-[10px] font-bold"
                              >
                                {tr(isAmharic, "Failed", "አልተሳካም")}
                              </span>
                            ) : m.syncStatus === "pending" ? (
                              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200 text-[10px] font-bold">
                                {tr(isAmharic, "Pending", "በመጠባበቅ ላይ")}
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
                                {tr(isAmharic, "Synced", "ተመሳስሏል")}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                setLabelItems([
                                  {
                                    id: m.id,
                                    code: String(m.code || m.itemCode || m.id),
                                    title: String(m.name || m.itemName || ""),
                                    subtitle: `${m.category || ""} • ${Number(m.quantity ?? m.stockQty ?? 0)} ${m.unit || ""}`.trim(),
                                    meta: String(m.storageLocation || m.warehouseName || m.supplier || ""),
                                    qrValue: String(m.code || m.itemCode || m.id),
                                  },
                                ])
                              }
                              className="px-2 py-1 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <QrCode size={12} />
                              <span>{tr(isAmharic, "QR", "QR")}</span>
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Continuous Camera Scanner Modal */}
      <QrScannerModal
        isOpen={showCameraScanner}
        onClose={() => setShowCameraScanner(false)}
        onScanSuccess={(payload) => {
          handleCodeDetected(payload);
          setShowCameraScanner(false);
        }}
        title={tr(isAmharic, "Scan Material Barcode / QR", "የእቃ ባርኮድ / QR ይቃኙ")}
        description={tr(
          isAmharic,
          "Supports EAN, Code128, QR, and JSON labels.",
          "EAN, Code128, QR እና JSON መለያዎችን ይደግፋል።"
        )}
        expectedType="material"
        isAmharic={isAmharic}
        continuous={true}
      />

      {/* A4 QR Label Print Modal */}
      {labelItems && labelItems.length > 0 && (
        <BatchQrLabelsModal
          isOpen={true}
          onClose={() => setLabelItems(null)}
          items={labelItems}
          heading={tr(isAmharic, "Material QR / Barcode Label", "የእቃ QR / ባርኮድ መለያ")}
          description={tr(
            isAmharic,
            "Ready for A4 printing and attaching to warehouse shelf or material bin.",
            "ለA4 ህትመት እና በመጋዘን መደርደሪያ ላይ ለመለጠፍ ዝግጁ።"
          )}
          isAmharic={isAmharic}
        />
      )}
    </div>
  );
};

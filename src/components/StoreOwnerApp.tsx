import React, { useState, useMemo, useEffect } from "react";
import { DbService } from "../services/db";
import { NotificationService } from "../services/notificationService";
import { formatCurrency, formatNumber } from "../utils/formatters";
import { ProjectZone, AluminumFormworkPanel, PanelStatus, PanelType, UserRole, RegisteredSite, RegisteredWarehouse, Worker, Expense, WarehousePanelTypeEntry } from "../types";
import { INITIAL_ACCESSORY_MASTER_DATABASE, ACCESSORY_CATEGORIES } from "../data/accessoryMasterDatabase";
import { MaterialSearchAutocomplete, MaterialOption } from "./MaterialSearchAutocomplete";
import { QrCodeView } from "./QrCodeView";
import { QrScannerModal } from "./QrScannerModal";
import { WarehouseRegistrationModal } from "./warehouse/WarehouseRegistrationModal";
import { AddPanelTypeModal } from "./warehouse/AddPanelTypeModal";
import { SearchableSmartDropdown, DropdownOption } from "./common/SearchableSmartDropdown";
import { MasterDataService } from "../services/masterDataService";
import { buildDailyConsolidatedReports } from "../services/dailyConsolidatedReportService";
import {
  Store,
  Package,
  QrCode,
  Scan,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  TrendingDown,
  TrendingUp,
  RotateCcw,
  Wrench,
  Search,
  Plus,
  ArrowRightLeft,
  Truck,
  MapPin,
  FileText,
  Printer,
  Download,
  Building2,
  Layers,
  Cpu,
  Bell,
  Clock,
  ShieldCheck,
  Shield,
  Send,
  UserCheck,
  Users,
  BarChart3,
  RefreshCw,
  Box,
  ClipboardList,
  Flame,
  Key,
  Database,
  Camera,
  Eye,
  PenTool,
  Check,
  X,
  Sparkles,
  PieChart as PieIcon,
  Sliders,
  Radio,
  FileSpreadsheet,
  Calendar,
  Navigation,
  Phone,
  Activity,
  Compass,
  ChevronDown,
  ChevronUp
} from "lucide-react";
import { WarehouseStoreRoleArchitecturePanel } from "./WarehouseStoreRoleArchitecturePanel";
import {
  resolveCanonicalWarehouseRole,
  canAccessAppMode,
  canPerformAction
} from "../services/warehouseStoreRbac";
import {
  ErpWarehouseSnapshot,
  subscribeWarehouseErpModule,
} from "../services/warehouseStoreDataService";

// --- INTERFACES ---
export interface TruckFleetItem {
  id: string;
  truckPlate: string;
  driverName: string;
  driverPhone: string;
  cargoType: string;
  cargoQty: string;
  origin: string;
  destination: string;
  status: "En Route" | "At Gate" | "Loading" | "Delivered" | "Maintenance";
  speedKmH: number;
  eta: string;
  departureTime: string;
  routeProgress: number; // 0 to 100
  gpsCoordinates: string;
  gatePassId: string;
}

export interface InterSiteTransferVoucher {
  id: string;
  voucherNo: string;
  sourceSite: string;
  destinationSite: string;
  materialName: string;
  quantity: number;
  unit: string;
  driverName: string;
  truckPlate: string;
  transferDate: string;
  status: "In Transit" | "Dispatched" | "Verified & Received" | "Pending Approval";
  approvedBy: string;
  notes?: string;
}

export interface SupplierDeliverySchedule {
  id: string;
  poNumber: string;
  supplierName: string;
  materialName: string;
  quantity: number;
  unit: string;
  expectedArrival: string;
  deliveryBay: string;
  contactPerson: string;
  phone: string;
  status: "Scheduled" | "En Route" | "Arrived Gate" | "Inspected & Received" | "Delayed";
  gatePassCode: string;
}

export interface StoreMaterialItem {
  id: string;
  category: "Cement" | "Rebar" | "Aluminum Panels" | "Beams" | "Props" | "Brackets" | "Plywood" | "Tools" | "Consumables" | "Spare Parts";
  name: string;
  code: string;
  dimensions: string;
  unit: string;
  unitCost?: number;
  totalStock: number;
  availableStock: number;
  reservedStock: number;
  minThreshold: number;
  warehouseLocation?: string;
  location?: string;
  lastUpdated?: string;
  status: "In Stock" | "Low Stock" | "Out of Stock" | "Reserved";
}

export interface MaterialReceivingReport {
  id: string;
  materialName: string;
  materialType: string;
  dimensions: string;
  quantity: number;
  unit: string;
  source: "Warehouse" | "Supplier" | "Other Construction Site";
  batchNumber: string;
  bundleNumber: string;
  serialNumber: string;
  qrCode: string;
  deliveryDate: string;
  driverName: string;
  truckPlate: string;
  gpsLocation: string;
  receivedBy: string;
  receivedById?: string;
  signatureSigned: boolean;
  photoUploaded: boolean;
}

export interface MaterialIssueRecord {
  id: string;
  receiverName: string;
  receiverId?: string;
  receiverRole: string;
  department: string;
  siteName: string;
  building: string;
  floor: string;
  zone: string;
  materialName: string;
  quantity: number;
  unit: string;
  issueDate: string;
  qrScanned: boolean;
  gpsLocation: string;
  signatureSigned: boolean;
}

export interface MaterialReturnRecord {
  id: string;
  materialName: string;
  quantity: number;
  returnedBy: string;
  returnedById?: string;
  condition: "Good Condition" | "Needs Cleaning" | "Needs Inspection" | "Needs Repair" | "Damaged" | "Scrap";
  returnDate: string;
  notes: string;
}

export interface MaterialRequestItem {
  id: string;
  requesterName: string;
  requesterId?: string;
  requesterRole: string;
  siteName: string;
  building: string;
  floor: string;
  zone: string;
  materialName: string;
  requestedQty: number;
  unit: string;
  purpose: string;
  status: "Pending" | "Approved" | "Rejected" | "Issued";
  requestDate: string;
}

export interface StoreAuditRecord {
  id: string;
  auditType: "Daily Count" | "Weekly Count" | "Monthly Count";
  itemName: string;
  physicalCount: number;
  systemCount: number;
  discrepancy: number;
  auditorName: string;
  auditDate: string;
  status: "Balanced" | "Discrepancy Detected" | "Resolved";
}

export interface SitePanelBreakdown {
  id: string;
  siteName: string;
  panelType: string;
  dimensions: string;
  totalAllocated: number;
  installedCount: number;
  inStoreCount: number;
  damagedCount: number;
  inTransitCount: number;
  missingCount: number;
  conditionScore: number;
  lastReportDate: string;
  lastReporter: string;
}

export interface DailyMaterialRequisition {
  id: string;
  date: string;
  requestedAt: string;
  projectName: string;
  siteName: string;
  buildingNumber: string;
  blockNumber: string;
  floorNumber: string;
  zoneNumber: string;
  requestedBy: string;
  employeeId: string;
  jobPosition: "Assembler" | "Gang Chief" | "Team Leader" | "Supervisor" | "Section Head";
  submissionMode: "Mobile App" | "Tablet" | "Desktop" | "Paper Form (Manual Entry)";
  materialName: string;
  materialType: "Formwork Accessory" | "Aluminum Panel" | "Consumable" | "Concrete / Block";
  materialSize: string;
  unit: string;
  quantityRequested: number;
  quantityIssued: number;
  purposeOfUse: string;
  workType: "Wall" | "Slab" | "Beam" | "Column";
  priority: "Normal" | "Urgent" | "Emergency";
  expectedReturnDate: string;
  status: "Draft" | "Pending Approval" | "Approved" | "Partially Approved" | "Issued" | "Rejected";
  approvedBy: string;
  issuedBy: string;
  stockAvailability: "In Stock" | "Low Stock" | "Out of Stock";
  qrScanVerified: boolean;
  receiverSignature: string;
  gpsLocation: string;
  pinsQty: number;
  wedgesQty: number;
  tieRodsQty: number;
  conduitsQty: number;
  blocksQty: number;
  floorItemsQty: number;
  notes: string;
}

export interface DailyConsumptionVariance {
  id: string;
  requisitionId: string;
  date: string;
  siteName: string;
  blockNumber: string;
  floorNumber: string;
  materialName: string;
  jobPosition: string;
  requestedBy: string;
  quantityRequested: number;
  quantityIssued: number;
  quantityUsed: number;
  quantityReturned: number;
  quantityLost: number;
  quantityDamaged: number;
  quantityRemaining: number;
  varianceQty: number;
  variancePercent: number;
  varianceStatus: "Balanced (0% Loss)" | "Acceptable Tolerance" | "High Loss Variance" | "Audit Required";
  reportedBy: string;
  verifiedByStorekeeper: boolean;
}

export interface ApprovalRuleLimit {
  jobPosition: "Assembler" | "Gang Chief" | "Team Leader" | "Supervisor" | "Section Head";
  amharicTitle: string;
  maxQtyWithoutApproval: number;
  requiresHigherApproval: boolean;
  approverRoleRequired: string;
  allowedPriorities: string[];
}

export interface RequisitionAuditLog {
  id: string;
  requisitionId: string;
  action: string;
  performedBy: string;
  jobPosition: string;
  timestamp: string;
  gpsLocation: string;
  digitalSignature: string;
  details: string;
  ledgerDelta: string;
}

export interface DailyReturnReport {
  id: string;
  requisitionId: string;
  date: string;
  siteName: string;
  blockNumber: string;
  floorNumber: string;
  gangChiefName: string;
  siteStoreOwnerName: string;
  status: "Pending Return" | "Fully Returned" | "With Loss" | "With Damage";
  pinsReturned: number;
  pinsLost: number;
  pinsDamaged: number;
  wedgesReturned: number;
  wedgesLost: number;
  wedgesDamaged: number;
  tieRodsReturned: number;
  tieRodsLost: number;
  tieRodsDamaged: number;
  conduitsReturned: number;
  conduitsLost: number;
  conduitsDamaged: number;
  damageDescription: string;
  photoUploaded: boolean;
  photoEvidence?: boolean;
  photoUrl?: string;
  gangChiefSigned: boolean;
  storeOwnerSigned: boolean;
  returnedAt: string;
}

export interface DailyConsolidatedReport {
  id: string;
  date: string;
  siteName: string;
  projectName: string;
  siteStoreOwner: string;
  totalRequisitions: number;
  totalReturns: number;
  totalItemsIssued: number;
  totalItemsReturned: number;
  totalItemsLost: number;
  totalItemsDamaged: number;
  totalLossValueETB: number;
  totalDamageValueETB: number;
  sentToWarehouseAt: string;
  sentToHeadOfficeAt: string;
  syncStatus: "Auto-Synced to HQ & Warehouse" | "Sync Pending";
  materialSummaries: Array<{
    materialName: string;
    openingStock: number;
    received: number;
    issued: number;
    returned: number;
    lost: number;
    damaged: number;
    closingStock: number;
    unit: string;
  }>;
  blockSummaries: Array<{
    blockNumber: string;
    pinsIssued: number;
    pinsLost: number;
    wedgesIssued: number;
    wedgesLost: number;
    tieRodsIssued: number;
    tieRodsLost: number;
    blocksUsed: number;
  }>;
}

// --- REUSABLE WORKER AUTOCOMPLETE / SEARCH SELECTOR ---
interface WorkerAutocompleteProps {
  workers: Worker[];
  selectedWorkerName: string;
  onSelectWorker: (worker: Worker) => void;
  label?: string;
  isAmharic?: boolean;
  placeholder?: string;
}

export const WorkerAutocomplete: React.FC<WorkerAutocompleteProps> = ({
  workers = [],
  selectedWorkerName,
  onSelectWorker,
  label,
  isAmharic = false,
  placeholder = "Type worker name, ID, or trade..."
}) => {
  const [query, setQuery] = useState(selectedWorkerName || "");
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    setQuery(selectedWorkerName || "");
  }, [selectedWorkerName]);

  const filteredWorkers = useMemo(() => {
    if (!query.trim()) return workers.slice(0, 15);
    const q = query.toLowerCase().trim();
    return workers.filter(
      w =>
        String(w.name ?? "").toLowerCase().includes(q) ||
        String(w.id ?? "").toLowerCase().includes(q) ||
        String(w.trade ?? "").toLowerCase().includes(q) ||
        String(w.department ?? "").toLowerCase().includes(q) ||
        String(w.company ?? "").toLowerCase().includes(q)
    ).slice(0, 20);
  }, [workers, query]);

  return (
    <div className="relative">
      {label && (
        <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
          {label}
        </label>
      )}
      <div className="relative">
        <input
          type="text"
          value={query}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsOpen(true);
          }}
          placeholder={placeholder}
          className="w-full bg-slate-900 border border-slate-700 text-xs text-white rounded-xl px-3 py-2 focus:outline-none focus:border-amber-500 font-sans"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setIsOpen(true);
            }}
            className="absolute right-2.5 top-2.5 text-slate-400 hover:text-white text-xs cursor-pointer"
          >
            ✕
          </button>
        )}
      </div>

      {isOpen && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setIsOpen(false)}
          />
          <div className="absolute z-50 left-0 right-0 mt-1 max-h-48 overflow-y-auto bg-slate-950 border border-slate-700 rounded-xl shadow-2xl divide-y divide-slate-800 text-xs">
            {filteredWorkers.length === 0 ? (
              <div className="p-3 text-slate-500 italic text-center">
                {isAmharic ? "ምንም ሰራተኛ አልተገኘም" : "No registered workers found matching query"}
              </div>
            ) : (
              filteredWorkers.map(w => (
                <div
                  key={w.id}
                  onClick={() => {
                    onSelectWorker(w);
                    setQuery(w.name);
                    setIsOpen(false);
                  }}
                  className="p-2.5 hover:bg-slate-800/80 cursor-pointer transition flex items-center justify-between"
                >
                  <div>
                    <span className="font-bold text-white block">{w.name}</span>
                    <span className="text-[10px] text-slate-400 font-mono">
                      {w.id} • {w.trade || w.position || "Worker"} ({w.department || "Construction"})
                    </span>
                  </div>
                  <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-slate-800 text-amber-400">
                    {w.company || "BuildSync"}
                  </span>
                </div>
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
};

interface StoreOwnerAppProps {
  isAmharic: boolean;
  currentUserRole?: UserRole;
  currentUserProfile?: { displayName?: string; role?: UserRole; uid?: string } | null;
  workers?: Worker[];
  onLogAction?: (action: string, details: string) => void;
  onCreateNotification?: (notification: any) => void;
  initialMode?: "warehouse_manager" | "store_owner";
  mode?: "warehouse" | "siteStore";
  embeddedMode?: boolean;
  embeddedCategory?: "warehouse_fleet_formwork" | "store_field_operations";
  warehouseSnapshot?: ErpWarehouseSnapshot | null;
}

export const StoreOwnerApp: React.FC<StoreOwnerAppProps> = ({
  isAmharic,
  currentUserRole = UserRole.STORE_MANAGER,
  currentUserProfile,
  workers = [],
  onLogAction,
  onCreateNotification,
  initialMode = "warehouse_manager",
  mode,
  embeddedMode = false,
  embeddedCategory,
  warehouseSnapshot = null
}) => {
  const effectiveInitialMode: "warehouse_manager" | "store_owner" =
    mode === "warehouse"
      ? "warehouse_manager"
      : mode === "siteStore"
      ? "store_owner"
      : initialMode === "store_owner"
      ? "store_owner"
      : "warehouse_manager";

  const assignedWarehouseManager = useMemo(() => {
    const found = workers.find(w =>
      String(w.position ?? "").toLowerCase().includes("warehouse manager") ||
      String(w.trade ?? "").toLowerCase().includes("warehouse manager") ||
      String(w.department ?? "").toLowerCase().includes("warehouse")
    );
    return found?.name || "";
  }, [workers]);
  // Enforce strict role-based App Mode locking (Warehouse Manager vs Site Manager / Store Manager)
  const canonicalRole = resolveCanonicalWarehouseRole(currentUserRole);
  const isSuperAdminOrHQ = canonicalRole === "admin" || canonicalRole === "head_office";
  const isStoreManagerOnly = canonicalRole === "store_manager";
  const authorizedDefaultMode: "warehouse_manager" | "store_owner" =
    isStoreManagerOnly || canonicalRole === "site_manager"
      ? "store_owner"
      : mode === "warehouse" || embeddedCategory === "warehouse_fleet_formwork"
      ? "warehouse_manager"
      : mode === "siteStore" || embeddedCategory === "store_field_operations"
      ? "store_owner"
      : canonicalRole === "warehouse_manager"
      ? "warehouse_manager"
      : (effectiveInitialMode === "store_owner" ? "store_owner" : "warehouse_manager");

  const [appMode, setAppMode] = useState<"warehouse_manager" | "store_owner">(authorizedDefaultMode);
  const [unauthorizedRouteAttempt, setUnauthorizedRouteAttempt] = useState<string | null>(null);

  useEffect(() => {
    if (canonicalRole === "warehouse_manager") {
      if ((effectiveInitialMode === "store_owner" || mode === "siteStore") && !embeddedMode) {
        setUnauthorizedRouteAttempt("/site-store/dashboard");
      }
      setAppMode("warehouse_manager");
    } else if (canonicalRole === "site_manager" || canonicalRole === "store_manager") {
      if ((effectiveInitialMode === "warehouse_manager" || mode === "warehouse" || embeddedCategory === "warehouse_fleet_formwork") && !embeddedMode) {
        setUnauthorizedRouteAttempt("/warehouse/dashboard");
      }
      setAppMode("store_owner");
    } else if (mode === "warehouse" || embeddedCategory === "warehouse_fleet_formwork") {
      setAppMode("warehouse_manager");
    } else if (mode === "siteStore" || embeddedCategory === "store_field_operations") {
      setAppMode("store_owner");
    } else if (effectiveInitialMode) {
      setAppMode(effectiveInitialMode);
    }
  }, [effectiveInitialMode, mode, canonicalRole, embeddedMode, embeddedCategory]);

  // Navigation State across Master Modules
  const [activeTab, setActiveTab] = useState<
    | "architecture-command"
    | "warehouse-dashboard"
    | "dashboard"
    | "receiving"
    | "issue"
    | "returns"
    | "formwork-tracking"
    | "site-panel-breakdown"
    | "morning-requisitions"
    | "evening-returns"
    | "daily-auto-reports"
    | "inventory"
    | "audit"
    | "requests"
    | "qr-barcode"
    | "notifications"
    | "reports"
    | "ai-analytics"
    | "role-access"
    | "integrations"
  >(
    embeddedMode
      ? mode === "warehouse" || embeddedCategory === "warehouse_fleet_formwork"
        ? "warehouse-dashboard"
        : "requests"
      : "architecture-command"
  );

  useEffect(() => {
    if (!embeddedMode) return;
    if (mode === "warehouse" || embeddedCategory === "warehouse_fleet_formwork") {
      setActiveTab("warehouse-dashboard");
    } else if (embeddedCategory === "store_field_operations") {
      setActiveTab("requests");
    }
  }, [embeddedMode, embeddedCategory, mode]);

  // Keep activeTab strictly valid when appMode/role changes (Super Admin and merged Warehouse Operations can access daily ops tabs without restriction)
  useEffect(() => {
    if (isStoreManagerOnly) {
      const storeManagerAllowedTabs = [
        "requests",
        "morning-requisitions",
        "evening-returns",
        "daily-auto-reports",
        "dashboard",
        "receiving",
        "issue",
        "returns",
        "qr-barcode",
        "notifications"
      ];
      if (!storeManagerAllowedTabs.includes(activeTab)) {
        setActiveTab("requests");
      }
      return;
    }
    if (isSuperAdminOrHQ || mode === "warehouse") return;
    // Aluminum Formwork Management ("formwork-tracking" & "site-panel-breakdown") is strictly controlled ONLY by Warehouse Manager App, Head Office Manager App, and Admin App
    const warehouseOnlyTabs = ["warehouse-dashboard", "site-panel-breakdown", "formwork-tracking"];
    const siteStoreOnlyTabs = ["dashboard", "morning-requisitions", "evening-returns", "daily-auto-reports"];
    if (appMode === "warehouse_manager" && siteStoreOnlyTabs.includes(activeTab)) {
      setActiveTab("architecture-command");
    } else if (appMode === "store_owner" && warehouseOnlyTabs.includes(activeTab)) {
      setActiveTab("architecture-command");
    }
  }, [appMode, activeTab, isSuperAdminOrHQ, isStoreManagerOnly, mode]);

  const lang = isAmharic ? "am" : "en";

  // Language Dictionary
  const dict: Record<string, Record<string, string>> = {
    en: {
      title: appMode === "warehouse_manager" 
        ? "DIGITAL CONSTRUCTION ERP — Warehouse Operations" 
        : "DIGITAL CONSTRUCTION ERP — Site Manager & Store Operations",
      subtitle: appMode === "warehouse_manager" 
        ? "Central Warehouse Hub, Fleet Dispatch, Supplier GRN, & Formwork Tracking" 
        : "Site Store Operations, Material Requests to Warehouse Manager, Gang Issues, & Daily Site Returns",
      totalMaterials: "Total Material Stock",
      formworkPanels: "Aluminum Formwork Panels",
      availableStock: "Available Stock",
      reservedStock: "Reserved Stock",
      incomingMaterials: "Incoming Materials",
      outgoingMaterials: "Outgoing Materials",
      returnedMaterials: "Returned Materials",
      damagedMaterials: "Damaged Materials",
      missingMaterials: "Missing Materials",
      cleaningQueue: "Cleaning Queue",
      repairQueue: "Repair Queue",
      dailyRequests: "Daily Material Requests",
      dailyIssues: "Daily Material Issues",
      lowStockAlerts: "Low Stock Alerts",
      aiStockForecast: "AI Stock Forecast"
    },
    am: {
      title: appMode === "warehouse_manager"
        ? "DIGITAL CONSTRUCTION ERP — የመጋዘን አስተዳደር"
        : "DIGITAL CONSTRUCTION ERP — የሳይት ማኔጀር እና ስቶር ስራዎች",
      subtitle: appMode === "warehouse_manager"
        ? "የማዕከላዊ መጋዘን፣ የጭነት መኪኖች መላኪያ፣ የአቅራቢዎች ደረሰኝ እና የእቃዎች ስርጭት መቆጣጠሪያ ማዕከል"
        : "የግንባታ እቃዎች እና የአሉሚኒየም ፎርምወርክ ስቶር አስተዳደር እና ቁጥጥር ስርዓት",
      totalMaterials: "ጠቅላላ የእቃዎች ክምችት",
      formworkPanels: "የአሉሚኒየም ፎርምወርክ ፓነሎች",
      availableStock: "ዝግጁ የሆነ ክምችት",
      reservedStock: "የተያዘ (Reserved) ክምችት",
      incomingMaterials: "የሚገቡ እቃዎች",
      outgoingMaterials: "የሚወጡ እቃዎች",
      returnedMaterials: "የተመለሱ እቃዎች",
      damagedMaterials: "የተጎዱ እቃዎች",
      missingMaterials: "የጠፉ እቃዎች",
      cleaningQueue: "ጽዳት የሚጠብቁ",
      repairQueue: "ጥገና የሚጠብቁ",
      dailyRequests: "የእለት የእቃዎች ጥያቄ",
      dailyIssues: "የእለት የተሰጡ እቃዎች",
      lowStockAlerts: "የክምችት ማነስ ማስጠንቀቂያ",
      aiStockForecast: "AI የክምችት ትንበያ"
    }
  };

  const t = (key: string): string => dict[lang][key] || key;

  // DB-linked panels, sites & warehouses state
  const [dbPanels, setDbPanels] = useState<AluminumFormworkPanel[]>([]);
  const [registeredSitesList, setRegisteredSitesList] = useState<RegisteredSite[]>([]);
  const [registeredWarehousesList, setRegisteredWarehousesList] = useState<RegisteredWarehouse[]>([]);
  const [loadingDb, setLoadingDb] = useState(true);

  // 15 FIRESTORE-PERSISTED STORE OWNER STATE VARIABLES
  const [storeItems, setStoreItems] = useState<StoreMaterialItem[]>([]);
  const [receivingReports, setReceivingReports] = useState<MaterialReceivingReport[]>([]);
  const [issueRecords, setIssueRecords] = useState<MaterialIssueRecord[]>([]);
  const [returnRecords, setReturnRecords] = useState<MaterialReturnRecord[]>([]);
  const [materialRequests, setMaterialRequests] = useState<MaterialRequestItem[]>([]);
  const [auditRecords, setAuditRecords] = useState<StoreAuditRecord[]>([]);
  const [truckFleets, setTruckFleets] = useState<TruckFleetItem[]>([]);
  const [supplierSchedules, setSupplierSchedules] = useState<SupplierDeliverySchedule[]>([]);
  const [interSiteTransfers, setInterSiteTransfers] = useState<InterSiteTransferVoucher[]>([]);
  const [sitePanelBreakdowns, setSitePanelBreakdowns] = useState<SitePanelBreakdown[]>([]);
  const [dailyRequisitions, setDailyRequisitions] = useState<DailyMaterialRequisition[]>([]);
  const [dailyConsumptionVariances, setDailyConsumptionVariances] = useState<DailyConsumptionVariance[]>([]);
  const [requisitionAuditLogs, setRequisitionAuditLogs] = useState<RequisitionAuditLog[]>([]);
  const [dailyReturnReports, setDailyReturnReports] = useState<DailyReturnReport[]>([]);
  const [dailyConsolidatedReports, setDailyConsolidatedReports] = useState<DailyConsolidatedReport[]>([]);
  const [storeNotifications, setStoreNotifications] = useState<any[]>([]);
  const [internalWarehouseSnapshot, setInternalWarehouseSnapshot] = useState<ErpWarehouseSnapshot | null>(null);

  const computedDailyConsolidatedReports = useMemo(
    () =>
      buildDailyConsolidatedReports({
        existingReports: dailyConsolidatedReports,
        storeItems,
        receivingReports,
        issueRecords,
        returnRecords,
        dailyRequisitions,
        dailyReturnReports,
      }),
    [
      dailyConsolidatedReports,
      storeItems,
      receivingReports,
      issueRecords,
      returnRecords,
      dailyRequisitions,
      dailyReturnReports,
    ]
  );

  useEffect(() => {
    if (warehouseSnapshot) return;
    const unsub = subscribeWarehouseErpModule(
      (snap) => setInternalWarehouseSnapshot(snap),
      { role: currentUserRole, uid: currentUserProfile?.uid }
    );
    return () => unsub();
  }, [warehouseSnapshot, currentUserRole, currentUserProfile?.uid]);

  const activeWarehouseSnapshot = warehouseSnapshot ?? internalWarehouseSnapshot;

  const visibleStoreNotifications = useMemo(() => {
    return storeNotifications.filter((n) =>
      NotificationService.isNotificationTargetedToUser(n, {
        role: currentUserRole,
        uid: currentUserProfile?.uid,
      })
    );
  }, [storeNotifications, currentUserRole, currentUserProfile?.uid]);

  // Live GPS Acquisition state & handler
  const [isAcquiringGps, setIsAcquiringGps] = useState(false);
  const [gpsStatusMessage, setGpsStatusMessage] = useState<string>("");

  const acquireLiveGps = (onSuccess: (coordsStr: string) => void) => {
    if (typeof window === "undefined" || !navigator.geolocation) {
      setGpsStatusMessage(isAmharic ? "ጂፒኤስ አይገኝም" : "GPS Location is unavailable on this device.");
      onSuccess("9.0320° N, 38.7420° E (Site Default GPS)");
      return;
    }

    setIsAcquiringGps(true);
    setGpsStatusMessage(isAmharic ? "የጂፒኤስ ቦታ በመፈለግ ላይ..." : "Acquiring live browser GPS coordinates...");

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(6);
        const lng = pos.coords.longitude.toFixed(6);
        const acc = pos.coords.accuracy ? ` (±${Math.round(pos.coords.accuracy)}m)` : "";
        const gpsStr = `${lat}° N, ${lng}° E${acc}`;
        setIsAcquiringGps(false);
        setGpsStatusMessage(isAmharic ? `ጂፒኤስ ተገኝቷል፡ ${gpsStr}` : `GPS Acquired: ${gpsStr}`);
        onSuccess(gpsStr);
      },
      (err) => {
        console.warn("GPS acquire error:", err);
        setIsAcquiringGps(false);
        setGpsStatusMessage(isAmharic ? "የጂፒኤስ ፈቃድ ተከልክሏል" : "GPS position error or permission denied. Fallback to site coordinates.");
        onSuccess("9.0320° N, 38.7420° E (Site Default GPS)");
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  // Option (a): Derive sitePanelBreakdowns automatically from live formworkPanels data
  const derivedSitePanelBreakdowns = useMemo<SitePanelBreakdown[]>(() => {
    if (!dbPanels || dbPanels.length === 0) {
      return sitePanelBreakdowns;
    }

    const groupMap: Record<string, {
      siteName: string;
      panelType: string;
      dimensions: string;
      totalAllocated: number;
      installedCount: number;
      inStoreCount: number;
      damagedCount: number;
      inTransitCount: number;
      missingCount: number;
      lastReportDate: string;
      lastReporter: string;
    }> = {};

    dbPanels.forEach(panel => {
      const siteName = panel.location || "Bole Heights Phase I";
      const panelType = panel.type || "Wall Panel";
      const dimensions = panel.size || "1200x600 mm";
      const key = `${siteName}___${panelType}___${dimensions}`;

      if (!groupMap[key]) {
        groupMap[key] = {
          siteName,
          panelType,
          dimensions,
          totalAllocated: 0,
          installedCount: 0,
          inStoreCount: 0,
          damagedCount: 0,
          inTransitCount: 0,
          missingCount: 0,
          lastReportDate: panel.createdAt ? panel.createdAt.substring(0, 10) : new Date().toISOString().substring(0, 10),
          lastReporter: panel.responsibleSupervisor || "Formwork Live System Sync"
        };
      }

      const qty = panel.quantity || 1;
      groupMap[key].totalAllocated += qty;

      const statusStr = (panel.status || "").toLowerCase();
      if (statusStr.includes("in_use") || statusStr.includes("use") || statusStr.includes("installed")) {
        groupMap[key].installedCount += qty;
      } else if (statusStr.includes("damaged") || statusStr.includes("repair")) {
        groupMap[key].damagedCount += qty;
      } else if (statusStr.includes("missing") || statusStr.includes("lost")) {
        groupMap[key].missingCount += qty;
      } else if (statusStr.includes("transit")) {
        groupMap[key].inTransitCount += qty;
      } else {
        groupMap[key].inStoreCount += qty;
      }
    });

    const derivedList: SitePanelBreakdown[] = Object.values(groupMap).map((item, idx) => {
      const total = Math.max(1, item.totalAllocated);
      const goodQty = item.installedCount + item.inStoreCount;
      const conditionScore = Math.min(100, Math.round((goodQty / total) * 100));

      return {
        id: `DERIVED-SPB-${idx + 1}`,
        siteName: item.siteName,
        panelType: item.panelType,
        dimensions: item.dimensions,
        totalAllocated: item.totalAllocated,
        installedCount: item.installedCount,
        inStoreCount: item.inStoreCount,
        damagedCount: item.damagedCount,
        inTransitCount: item.inTransitCount,
        missingCount: item.missingCount,
        conditionScore,
        lastReportDate: item.lastReportDate,
        lastReporter: item.lastReporter
      };
    });

    return derivedList.length > 0 ? derivedList : sitePanelBreakdowns;
  }, [dbPanels, sitePanelBreakdowns]);

  const fetchSites = async () => {
    try {
      const sites = await DbService.getRegisteredSites();
      if (sites) setRegisteredSitesList(sites);
    } catch (err) {
      console.error("Failed to fetch registered sites:", err);
    }
  };

  useEffect(() => {
    let active = true;
    const loadStoreData = async () => {
      try {
        setLoadingDb(true);
        const [
          panels,
          sites,
          items,
          recReports,
          issRecords,
          retRecords,
          matRequests,
          audits,
          trucks,
          suppliers,
          transfers,
          breakdowns,
          reqs,
          variances,
          reqAuditLogs,
          dailyReturns,
          dailyConsolidated,
          warehouses,
          fetchedNotifs
        ] = await Promise.all([
          DbService.getFormworkPanels(),
          DbService.getRegisteredSites(),
          DbService.getStoreItems(),
          DbService.getReceivingReports(),
          DbService.getIssueRecords(),
          DbService.getReturnRecords(),
          DbService.getMaterialRequests(),
          DbService.getAuditRecords(),
          DbService.getTruckFleets(),
          DbService.getSupplierSchedules(),
          DbService.getInterSiteTransfers(),
          DbService.getSitePanelBreakdowns(),
          DbService.getDailyRequisitions(),
          DbService.getDailyConsumptionVariances(),
          DbService.getRequisitionAuditLogs(),
          DbService.getDailyReturnReports(),
          DbService.getDailyConsolidatedReports(),
          DbService.getWarehouses(),
          DbService.getNotifications({ role: currentUserRole, uid: currentUserProfile?.uid })
        ]);
        if (active) {
          if (panels) setDbPanels(panels);
          if (sites) setRegisteredSitesList(sites);
          if (warehouses) setRegisteredWarehousesList(warehouses);
          if (items) setStoreItems(items);
          if (recReports) setReceivingReports(recReports);
          if (issRecords) setIssueRecords(issRecords);
          if (retRecords) setReturnRecords(retRecords);
          if (matRequests) setMaterialRequests(matRequests);
          if (audits) setAuditRecords(audits);
          if (trucks) setTruckFleets(trucks);
          if (suppliers) setSupplierSchedules(suppliers);
          if (transfers) setInterSiteTransfers(transfers);
          if (breakdowns) setSitePanelBreakdowns(breakdowns);
          if (reqs) setDailyRequisitions(reqs);
          if (variances) setDailyConsumptionVariances(variances);
          if (reqAuditLogs) setRequisitionAuditLogs(reqAuditLogs);
          if (dailyReturns) setDailyReturnReports(dailyReturns);
          if (dailyConsolidated) setDailyConsolidatedReports(dailyConsolidated);
          if (fetchedNotifs) setStoreNotifications(fetchedNotifs);
          setLoadingDb(false);
        }
      } catch (err) {
        console.error("Failed to fetch store database:", err);
        if (active) setLoadingDb(false);
      }
    };
    loadStoreData();

    const handleSync = () => {
      fetchSites();
    };
    window.addEventListener("sites_updated", handleSync);
    window.addEventListener("storage", handleSync);

    return () => { 
      active = false; 
      window.removeEventListener("sites_updated", handleSync);
      window.removeEventListener("storage", handleSync);
    };
  }, []);

  const [sitePanelFilterSite, setSitePanelFilterSite] = useState<string>("ALL");
  const [sitePanelFilterType, setSitePanelFilterType] = useState<string>("ALL");

  // EXPANDABLE WAREHOUSE PANEL INVENTORY STATE
  const [expandedWarehouseId, setExpandedWarehouseId] = useState<string | null>(null);
  const [warehouseAddingPanelFor, setWarehouseAddingPanelFor] = useState<RegisteredWarehouse | null>(null);

  // CONFIGURABLE APPROVAL RULE LIMITS (By Role / Position)
  const [approvalRuleLimits] = useState<ApprovalRuleLimit[]>([
    {
      jobPosition: "Assembler",
      amharicTitle: "አገጣጣሚ (Assembler)",
      maxQtyWithoutApproval: 50,
      requiresHigherApproval: true,
      approverRoleRequired: "Gang Chief / Team Leader",
      allowedPriorities: ["Normal"]
    },
    {
      jobPosition: "Gang Chief",
      amharicTitle: "የቡድን መሪ (Gang Chief)",
      maxQtyWithoutApproval: 200,
      requiresHigherApproval: true,
      approverRoleRequired: "Team Leader / Supervisor",
      allowedPriorities: ["Normal", "Urgent"]
    },
    {
      jobPosition: "Team Leader",
      amharicTitle: "የቡድን አስተባባሪ (Team Leader)",
      maxQtyWithoutApproval: 500,
      requiresHigherApproval: true,
      approverRoleRequired: "Supervisor / Section Head",
      allowedPriorities: ["Normal", "Urgent", "Emergency"]
    },
    {
      jobPosition: "Supervisor",
      amharicTitle: "ሱፐርቫይዘር (Supervisor)",
      maxQtyWithoutApproval: 1500,
      requiresHigherApproval: false,
      approverRoleRequired: "Section Head / Storekeeper Direct",
      allowedPriorities: ["Normal", "Urgent", "Emergency"]
    },
    {
      jobPosition: "Section Head",
      amharicTitle: "የክፍል ኃላፊ (Section Head)",
      maxQtyWithoutApproval: 5000,
      requiresHigherApproval: false,
      approverRoleRequired: "Direct Store Issue",
      allowedPriorities: ["Normal", "Urgent", "Emergency"]
    }
  ]);

  // EVENING DISMANTLING & RETURN REPORT STATE
  const [selectedPhotoReturn, setSelectedPhotoReturn] = useState<DailyReturnReport | null>(null);

  const [showNewRequisitionModal, setShowNewRequisitionModal] = useState(false);
  const [newReqForm, setNewReqForm] = useState({
    projectName: "Bole Heights Commercial Tower",
    siteName: "Bole Heights Phase I",
    buildingNumber: "Bldg 01",
    blockNumber: "Block A",
    floorNumber: "Floor 4",
    zoneNumber: "Zone 2",
    requestedBy: "",
    employeeId: "",
    jobPosition: "Gang Chief" as "Assembler" | "Gang Chief" | "Team Leader" | "Supervisor" | "Section Head",
    submissionMode: "Mobile App" as "Mobile App" | "Tablet" | "Desktop" | "Paper Form (Manual Entry)",
    materialName: "Aluminum Formwork Pin & Wedge Set (16mm)",
    materialType: "Formwork Accessory" as "Formwork Accessory" | "Aluminum Panel" | "Consumable" | "Concrete / Block",
    materialSize: "16mm Heavy Duty",
    unit: "Sets",
    quantityRequested: 200,
    purposeOfUse: "Wall formwork erection for Zone 2 shear wall concrete pour",
    workType: "Wall" as "Wall" | "Slab" | "Beam" | "Column",
    priority: "Normal" as "Normal" | "Urgent" | "Emergency",
    expectedReturnDate: "2026-07-23",
    pinsQty: 100,
    wedgesQty: 150,
    tieRodsQty: 50,
    conduitsQty: 30,
    blocksQty: 200,
    floorItemsQty: 20,
    notes: "Morning shift material dispatch"
  });

  // EVENING DISMANTLING & RETURN REPORT STATE
  const [showNewReturnModal, setShowNewReturnModal] = useState(false);
  const [newReturnForm, setNewReturnForm] = useState({
    requisitionId: "REQ-20260722-001",
    siteName: "Bole Heights Phase I",
    blockNumber: "Block A",
    floorNumber: "Floor 4",
    gangChiefName: "",
    siteStoreOwnerName: "Site Storekeeper",
    pinsReturned: 145, pinsLost: 3, pinsDamaged: 2,
    wedgesReturned: 242, wedgesLost: 5, wedgesDamaged: 3,
    tieRodsReturned: 76, tieRodsLost: 2, tieRodsDamaged: 2,
    conduitsReturned: 39, conduitsLost: 1, conduitsDamaged: 0,
    damageDescription: "Minor thread damage on 2 tie rods.",
    photoUploaded: true
  });

  // WAREHOUSE MANAGER REGISTRATION MODALS STATE & HANDLERS
  const [showNewStockModal, setShowNewStockModal] = useState(false);
  const [newStockWarehouseId, setNewStockWarehouseId] = useState<string>("WH-ADDIS-CENTRAL-01");
  const [newStockWarehouseName, setNewStockWarehouseName] = useState<string>("Central Addis Ababa Main Warehouse");
  const [newStockLocationId, setNewStockLocationId] = useState<string>("");
  const [isStockCustomLocation, setIsStockCustomLocation] = useState<boolean>(false);
  const [stockCustomSection, setStockCustomSection] = useState<string>("Section A");
  const [stockCustomRack, setStockCustomRack] = useState<string>("Rack 01");
  const [stockCustomBay, setStockCustomBay] = useState<string>("Bay 01");
  const [stockCustomBin, setStockCustomBin] = useState<string>("A1");
  const [stockSimilarLocations, setStockSimilarLocations] = useState<any[]>([]);
  const [stockConfirmedSimilar, setStockConfirmedSimilar] = useState<boolean>(false);

  const [newStockForm, setNewStockForm] = useState({
    code: `MAT-${Math.floor(100 + Math.random() * 899)}`,
    name: "",
    category: "Cement" as StoreMaterialItem["category"],
    dimensions: "Standard Spec",
    unit: "Pcs",
    unitCost: 500,
    totalStock: 100,
    minThreshold: 20,
    warehouseLocation: "Section A → Rack 01 → Bay 01 (A1)"
  });

  const [showRegisterPanelModal, setShowRegisterPanelModal] = useState(false);
  const [newPanelForm, setNewPanelForm] = useState({
    serialNumber: `AP-100-300-${Math.floor(100 + Math.random() * 899)}`,
    type: "Flat Panel",
    dimensions: "1200x600mm",
    weightKg: 18.5,
    materialGrade: "6061-T6 Aluminum",
    unitPriceEtb: 4500,
    allocatedSite: "Central Warehouse",
    quantity: 10
  });

  const [showRegisterSiteModal, setShowRegisterSiteModal] = useState(false);
  const [newSiteStoreForm, setNewSiteStoreForm] = useState({
    projectName: "",
    clientName: "FDRE Construction Authority",
    contractorName: "BuildSync Contractors",
    region: "Addis Ababa",
    cityWoreda: "Lideta / Bole",
    siteManager: "Abebe Site Store Manager",
    supervisor: "Tewodros Store Keeper",
    status: "Active" as RegisteredSite["status"]
  });

  const handleRegisterNewStockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStockForm.name.trim()) return;

    const newItem: StoreMaterialItem = {
      id: `MAT-REG-${Date.now()}`,
      code: newStockForm.code || `MAT-${Math.floor(100 + Math.random() * 899)}`,
      name: newStockForm.name.trim(),
      category: newStockForm.category,
      dimensions: newStockForm.dimensions || "Standard Spec",
      unit: newStockForm.unit || "Pcs",
      unitCost: Number(newStockForm.unitCost) || 0,
      totalStock: Number(newStockForm.totalStock) || 0,
      availableStock: Number(newStockForm.totalStock) || 0,
      reservedStock: 0,
      minThreshold: Number(newStockForm.minThreshold) || 10,
      warehouseLocation: newStockForm.warehouseLocation || "Central Warehouse",
      status: Number(newStockForm.totalStock) > 0 ? "In Stock" : "Out of Stock"
    };

    setStoreItems(prev => [newItem, ...prev]);
    await DbService.saveStoreItem(newItem);

    onLogAction?.("New Warehouse Stock Registered", `Registered ${newItem.totalStock} ${newItem.unit} of ${newItem.name} in ${newItem.warehouseLocation}`);
    onCreateNotification?.("New Stock Registered", `Registered ${newItem.name} (${newItem.totalStock} ${newItem.unit})`, "store", "high");

    setShowNewStockModal(false);
    setNewStockForm({
      code: `MAT-${Math.floor(100 + Math.random() * 899)}`,
      name: "",
      category: "Cement",
      dimensions: "Standard Spec",
      unit: "Pcs",
      unitCost: 500,
      totalStock: 100,
      minThreshold: 20,
      warehouseLocation: "Central Warehouse - Shed A1"
    });
  };

  const handleRegisterPanelSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPanelForm.serialNumber.trim()) return;

    const newPanel: AluminumFormworkPanel = {
      id: `PANEL-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      serialNumber: newPanelForm.serialNumber.trim(),
      bundleNumber: `BNDL-${Math.floor(100 + Math.random() * 899)}`,
      size: newPanelForm.dimensions,
      type: newPanelForm.type as PanelType,
      dimensions: newPanelForm.dimensions,
      location: newPanelForm.allocatedSite || "Central Warehouse",
      allocatedSite: newPanelForm.allocatedSite || "Central Warehouse",
      zone: "Zone A",
      status: PanelStatus.NEW,
      usageCount: 0,
      weight: Number(newPanelForm.weightKg) || 15,
      unitPriceEtb: Number(newPanelForm.unitPriceEtb) || 4000,
      quantity: Number(newPanelForm.quantity) || 1,
      createdAt: new Date().toISOString()
    };

    await DbService.addFormworkPanel(newPanel);

    onLogAction?.("New Formwork Panel Registered", `Registered panel ${newPanel.serialNumber} (${newPanel.dimensions}) allocated to ${newPanel.allocatedSite}`);
    onCreateNotification?.("Formwork Panel Registered", `Registered ${newPanel.serialNumber} (${newPanel.type})`, "store", "normal");

    setShowRegisterPanelModal(false);
    setNewPanelForm({
      serialNumber: `AP-100-300-${Math.floor(100 + Math.random() * 899)}`,
      type: "Flat Panel",
      dimensions: "1200x600mm",
      weightKg: 18.5,
      materialGrade: "6061-T6 Aluminum",
      unitPriceEtb: 4500,
      allocatedSite: "Central Warehouse",
      quantity: 10
    });
  };

  const handleRegisterSiteStoreSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSiteStoreForm.projectName.trim()) return;

    const newSite: RegisteredSite = {
      id: `SITE-${Date.now()}`,
      projectName: newSiteStoreForm.projectName.trim(),
      clientName: newSiteStoreForm.clientName || "FDRE Authority",
      contractorName: newSiteStoreForm.contractorName || "BuildSync Contractors",
      region: newSiteStoreForm.region || "Addis Ababa",
      cityWoreda: newSiteStoreForm.cityWoreda || "Bole / Lideta",
      gpsLocation: "9.0102° N, 38.7612° E",
      googleMapsCoords: "https://maps.google.com/?q=9.0102,38.7612",
      startDate: new Date().toISOString().split("T")[0],
      plannedCompletionDate: new Date(Date.now() + 180 * 24 * 3600 * 1000).toISOString().split("T")[0],
      buildingsCount: 3,
      floorsCount: 12,
      zonesPerFloor: 4,
      siteManager: newSiteStoreForm.siteManager || "Site Store Manager",
      supervisor: newSiteStoreForm.supervisor || "Store Keeper",
      teamLeaders: [],
      gangChiefs: [],
      timeKeepers: [],
      status: newSiteStoreForm.status || "Active",
      documents: []
    };

    setRegisteredSitesList(prev => [newSite, ...prev]);
    await DbService.addRegisteredSite(newSite);

    onLogAction?.("New Site Store Registered", `Registered new site store location: ${newSite.projectName} in ${newSite.region}`);
    onCreateNotification?.("New Site Store Registered", `Registered ${newSite.projectName} (${newSite.region})`, "site", "high");

    setShowRegisterSiteModal(false);
    setNewSiteStoreForm({
      projectName: "",
      clientName: "FDRE Construction Authority",
      contractorName: "BuildSync Contractors",
      region: "Addis Ababa",
      cityWoreda: "Lideta / Bole",
      siteManager: "Abebe Site Store Manager",
      supervisor: "Tewodros Store Keeper",
      status: "Active"
    });
  };

  // REGISTER WAREHOUSE STATE & SUBMIT HANDLER
  const [showRegisterWarehouseModal, setShowRegisterWarehouseModal] = useState(false);
  const [newWarehouseForm, setNewWarehouseForm] = useState({
    code: `WH-ADD-${Math.floor(10 + Math.random() * 89)}`,
    name: "",
    nameAmharic: "",
    type: "Main Warehouse" as RegisteredWarehouse["type"],
    isMainWarehouse: false,
    locationRegion: "Addis Ababa",
    citySite: "Akaki Kality / Bole Lemi Hub",
    gpsCoordinates: "8.9500° N, 38.7500° E",
    warehouseManager: currentUserProfile?.displayName || assignedWarehouseManager || "",
    managerPhone: "+251 911 234 567",
    totalCapacitySqM: 10000,
    currentCapacityUtilized: 35,
    securityGuardOnDuty: "Command Officer Tadesse",
    status: "Active" as RegisteredWarehouse["status"],
    notes: "Central storage facility & logistics warehouse hub."
  });

  const handleRegisterWarehouseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWarehouseForm.name.trim()) return;

    const newWh: RegisteredWarehouse = {
      id: `WH-REG-${Date.now()}`,
      code: newWarehouseForm.code || `WH-ADD-${Math.floor(10 + Math.random() * 89)}`,
      name: newWarehouseForm.name.trim(),
      nameAmharic: newWarehouseForm.nameAmharic.trim() || newWarehouseForm.name.trim(),
      type: newWarehouseForm.type,
      isMainWarehouse: newWarehouseForm.isMainWarehouse,
      locationRegion: newWarehouseForm.locationRegion || "Addis Ababa",
      citySite: newWarehouseForm.citySite || "Akaki Kality Depot",
      gpsCoordinates: newWarehouseForm.gpsCoordinates || "8.9500° N, 38.7500° E",
      warehouseManager: newWarehouseForm.warehouseManager || "Warehouse Manager",
      managerPhone: newWarehouseForm.managerPhone || "+251 911 234 567",
      totalCapacitySqM: Number(newWarehouseForm.totalCapacitySqM) || 5000,
      currentCapacityUtilized: Number(newWarehouseForm.currentCapacityUtilized) || 30,
      activePanelsCount: 0,
      materialItemsCount: 0,
      status: newWarehouseForm.status || "Active",
      securityGuardOnDuty: newWarehouseForm.securityGuardOnDuty || "Guard Officer",
      linkedSitesCount: 1,
      registrationDate: new Date().toISOString().split("T")[0],
      notes: newWarehouseForm.notes
    };

    setRegisteredWarehousesList(prev => [newWh, ...prev]);
    await DbService.addWarehouse(newWh);

    onLogAction?.("New Warehouse Registered", `Registered new central warehouse: ${newWh.name} (${newWh.code}) in ${newWh.locationRegion}`);
    onCreateNotification?.("New Warehouse Registered", `Registered warehouse ${newWh.name} (${newWh.type})`, "store", "high");

    setShowRegisterWarehouseModal(false);
    setNewWarehouseForm({
      code: `WH-ADD-${Math.floor(10 + Math.random() * 89)}`,
      name: "",
      nameAmharic: "",
      type: "Main Warehouse",
      isMainWarehouse: false,
      locationRegion: "Addis Ababa",
      citySite: "Akaki Kality / Bole Lemi Hub",
      gpsCoordinates: "8.9500° N, 38.7500° E",
      warehouseManager: currentUserProfile?.displayName || assignedWarehouseManager || "",
      managerPhone: "+251 911 234 567",
      totalCapacitySqM: 10000,
      currentCapacityUtilized: 35,
      securityGuardOnDuty: "Command Officer Tadesse",
      status: "Active",
      notes: "Central storage facility & logistics warehouse hub."
    });
  };

  // Requisition & Return Form aliases & Submit Handlers
  const reqForm = newReqForm;
  const setReqForm = setNewReqForm;
  const returnForm = newReturnForm;
  const setReturnForm = setNewReturnForm;

  const handleCreateRequisition = (e: React.FormEvent) => {
    e.preventDefault();
    const reqId = `REQ-${new Date().toISOString().substring(0, 10).replace(/-/g, "")}-${Math.floor(100 + Math.random() * 900)}`;
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    // Check approval limits based on role
    const limitRule = approvalRuleLimits.find(r => r.jobPosition === newReqForm.jobPosition);
    const requiresApproval = limitRule ? (newReqForm.quantityRequested > limitRule.maxQtyWithoutApproval || limitRule.requiresHigherApproval) : true;

    const newReq: DailyMaterialRequisition = {
      id: reqId,
      date: new Date().toISOString().substring(0, 10),
      requestedAt: nowTime,
      projectName: newReqForm.projectName,
      siteName: newReqForm.siteName,
      buildingNumber: newReqForm.buildingNumber,
      blockNumber: newReqForm.blockNumber,
      floorNumber: newReqForm.floorNumber,
      zoneNumber: newReqForm.zoneNumber,
      requestedBy: newReqForm.requestedBy,
      employeeId: newReqForm.employeeId,
      jobPosition: newReqForm.jobPosition,
      submissionMode: newReqForm.submissionMode,
      materialName: newReqForm.materialName,
      materialType: newReqForm.materialType,
      materialSize: newReqForm.materialSize,
      unit: newReqForm.unit,
      quantityRequested: newReqForm.quantityRequested,
      quantityIssued: requiresApproval ? 0 : newReqForm.quantityRequested,
      purposeOfUse: newReqForm.purposeOfUse,
      workType: newReqForm.workType,
      priority: newReqForm.priority,
      expectedReturnDate: newReqForm.expectedReturnDate,
      status: requiresApproval ? "Pending Approval" : "Approved",
      approvedBy: requiresApproval ? `Awaiting ${limitRule?.approverRoleRequired || "Supervisor"} Approval` : `${newReqForm.requestedBy} (Self-Authorized)`,
      issuedBy: "Pending Site Store",
      stockAvailability: "In Stock",
      qrScanVerified: false,
      receiverSignature: `Digital Signature Verified (${newReqForm.requestedBy})`,
      gpsLocation: "8.9806° N, 38.7578° E (Site GPS Tagged)",
      pinsQty: newReqForm.pinsQty,
      wedgesQty: newReqForm.wedgesQty,
      tieRodsQty: newReqForm.tieRodsQty,
      conduitsQty: newReqForm.conduitsQty,
      blocksQty: newReqForm.blocksQty,
      floorItemsQty: newReqForm.floorItemsQty,
      notes: newReqForm.notes
    };

    setDailyRequisitions(prev => [newReq, ...prev]);
    DbService.saveDailyRequisition(newReq);

    // Append Audit Trail
    const newAudit: RequisitionAuditLog = {
      id: `AUD-REQ-${Math.floor(1000 + Math.random() * 9000)}`,
      requisitionId: reqId,
      action: "REQUEST_CREATED",
      performedBy: `${newReqForm.requestedBy} (${newReqForm.employeeId})`,
      jobPosition: newReqForm.jobPosition,
      timestamp: `${new Date().toISOString().substring(0, 10)} ${nowTime}`,
      gpsLocation: "8.9806° N, 38.7578° E",
      digitalSignature: `SIG-REQ-${Math.floor(10000 + Math.random() * 90000)}`,
      details: `Created requisition ${reqId} for ${newReqForm.quantityRequested} ${newReqForm.unit} of ${newReqForm.materialName} (${newReqForm.submissionMode})`,
      ledgerDelta: requiresApproval ? "0 Pcs (Pending Approval)" : `-${newReqForm.quantityRequested} Pcs Reserved`
    };
    setRequisitionAuditLogs(prev => [newAudit, ...prev]);
    DbService.saveRequisitionAuditLog(newAudit);

    onCreateNotification?.({
      title: `New Material Requisition: ${newReq.materialName} (${newReq.quantityRequested} ${newReq.unit})`,
      titleAm: `አዲስ የእቃዎች ጥያቄ፡ ${newReq.materialName} (${newReq.quantityRequested} ${newReq.unit})`,
      description: `${newReq.jobPosition} ${newReq.requestedBy} requested ${newReq.quantityRequested} ${newReq.unit} of ${newReq.materialName} for ${newReq.siteName} (${newReq.buildingNumber}, ${newReq.floorNumber}). Priority: ${newReq.priority}`,
      descriptionAm: `${newReq.jobPosition} ${newReq.requestedBy} ${newReq.quantityRequested} ${newReq.unit} ${newReq.materialName} ጠይቋል።`,
      category: "Material Requisition Notifications",
      priority: newReq.priority === "Emergency" || newReq.priority === "Urgent" ? "Critical" : "High",
      status: "Unread",
      projectName: newReq.siteName,
      sender: newReq.requestedBy,
      senderRole: newReq.jobPosition,
      receiver: "Store Manager & Warehouse Manager",
      targetRoles: [UserRole.SUPER_ADMIN, UserRole.WAREHOUSE_MANAGER, UserRole.STORE_MANAGER, UserRole.SITE_MANAGER],
      actionTab: "morning-requisitions"
    });

    setShowNewRequisitionModal(false);
    onLogAction?.("Morning Requisition Created", `Submitted morning requisition ${newReq.id} for ${newReq.blockNumber} ${newReq.floorNumber} by ${newReq.jobPosition} ${newReq.requestedBy}`);
  };

  const handleCreateReturn = (e: React.FormEvent) => {
    e.preventDefault();
    const newRet: DailyReturnReport = {
      id: `RET-${new Date().toISOString().substring(0, 10).replace(/-/g, "")}-${Math.floor(100 + Math.random() * 900)}`,
      requisitionId: newReturnForm.requisitionId,
      date: new Date().toISOString().substring(0, 10),
      siteName: newReturnForm.siteName,
      blockNumber: newReturnForm.blockNumber,
      floorNumber: newReturnForm.floorNumber,
      gangChiefName: newReturnForm.gangChiefName,
      siteStoreOwnerName: newReturnForm.siteStoreOwnerName,
      status: (newReturnForm.pinsLost > 0 || newReturnForm.pinsDamaged > 0) ? "With Damage" : "Fully Returned",
      pinsReturned: newReturnForm.pinsReturned,
      pinsLost: newReturnForm.pinsLost,
      pinsDamaged: newReturnForm.pinsDamaged,
      wedgesReturned: newReturnForm.wedgesReturned,
      wedgesLost: newReturnForm.wedgesLost,
      wedgesDamaged: newReturnForm.wedgesDamaged,
      tieRodsReturned: newReturnForm.tieRodsReturned,
      tieRodsLost: newReturnForm.tieRodsLost,
      tieRodsDamaged: newReturnForm.tieRodsDamaged,
      conduitsReturned: newReturnForm.conduitsReturned,
      conduitsLost: newReturnForm.conduitsLost,
      conduitsDamaged: newReturnForm.conduitsDamaged,
      damageDescription: newReturnForm.damageDescription,
      photoUploaded: newReturnForm.photoUploaded,
      photoEvidence: newReturnForm.photoUploaded,
      photoUrl: newReturnForm.photoUploaded ? "https://images.unsplash.com/photo-1541888946425-d81bb19240f5?w=800&auto=format&fit=crop" : undefined,
      gangChiefSigned: true,
      storeOwnerSigned: true,
      returnedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
    setDailyReturnReports(prev => [newRet, ...prev]);
    DbService.saveDailyReturnReport(newRet);

    // CREATE NOTIFICATION FOR MATERIAL RETURN
    const matName = (newRet as any).materialName || "Formwork Accessories";
    const qtyStr = (newRet as any).returnedQty ? `${(newRet as any).returnedQty} ${(newRet as any).unit || 'pcs'}` : `${newRet.pinsReturned} Pins, ${newRet.wedgesReturned} Wedges, ${newRet.tieRodsReturned} TieRods`;
    const jobPos = (newRet as any).jobPosition || "Gang Chief";
    const damagedVal = (newRet as any).damagedQty || (newRet.pinsDamaged + newRet.wedgesDamaged + newRet.tieRodsDamaged + newRet.conduitsDamaged);
    const lostVal = (newRet as any).lostQty || (newRet.pinsLost + newRet.wedgesLost + newRet.tieRodsLost + newRet.conduitsLost);

    const returnNotif = {
      id: `NOTIF-RET-${Date.now()}`,
      title: `Material Return Logged: ${matName} (${qtyStr})`,
      titleAm: `ዕቃ ተመልሷል/ተመዝግቧል፡ ${matName} (${qtyStr})`,
      message: `${jobPos} ${newRet.gangChiefName} logged material return for ${newRet.requisitionId}: ${qtyStr} returned at ${newRet.siteName} (${newRet.blockNumber}, ${newRet.floorNumber}). Damaged: ${damagedVal}, Lost: ${lostVal}.`,
      description: `${jobPos} ${newRet.gangChiefName} logged material return for ${newRet.requisitionId}: ${qtyStr} returned at ${newRet.siteName} (${newRet.blockNumber}, ${newRet.floorNumber}). Damaged: ${damagedVal}, Lost: ${lostVal}.`,
      messageAm: `${jobPos} ${newRet.gangChiefName} የተመለሰ ዕቃ መዝግቧል (ጥያቄ ${newRet.requisitionId})፡ ${qtyStr} በ${newRet.siteName} (${newRet.blockNumber}, ${newRet.floorNumber})። የተጎዳ፡ ${damagedVal}፣ የጠፋ፡ ${lostVal}።`,
      descriptionAm: `${jobPos} ${newRet.gangChiefName} የተመለሰ ዕቃ መዝግቧል (ጥያቄ ${newRet.requisitionId})፡ ${qtyStr} በ${newRet.siteName} (${newRet.blockNumber}, ${newRet.floorNumber})። የተጎዳ፡ ${damagedVal}፣ የጠፋ፡ ${lostVal}።`,
      category: "Material Return Notifications",
      priority: damagedVal > 0 || lostVal > 0 ? "High" : "Normal",
      status: "Unread",
      read: false,
      isRead: false,
      type: "Material Returned",
      projectName: newRet.siteName,
      sender: newRet.gangChiefName || "Site Manager",
      senderRole: jobPos,
      receiver: "Store Manager & Warehouse Manager",
      targetRoles: [UserRole.SUPER_ADMIN, UserRole.DIRECTOR, UserRole.HEAD_OFFICE, UserRole.WAREHOUSE_MANAGER, UserRole.STORE_MANAGER, UserRole.SITE_MANAGER, UserRole.PROJECT_MANAGER, UserRole.SITE_ENGINEER, UserRole.SUPERVISOR],
      actionTab: "evening-returns",
      timestamp: new Date().toISOString(),
      date: new Date().toISOString().substring(0, 10),
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    DbService.addNotification(returnNotif).catch(err => console.error("Error writing return notification:", err));
    if (NotificationService && NotificationService.createNotification) {
      NotificationService.createNotification({
        title: returnNotif.title,
        description: returnNotif.description,
        category: "Material Return Notifications",
        priority: returnNotif.priority === "High" ? "High" : "Medium",
        status: "Unread",
        targetRoles: returnNotif.targetRoles,
        moduleSource: "Warehouse & Site Store ERP"
      });
    }
    onCreateNotification?.(returnNotif);
    setStoreNotifications(prev => [returnNotif, ...prev]);

    setShowNewReturnModal(false);
    onLogAction?.("Evening Return Audit Logged", `Logged dismantling return audit ${newRet.id} for requisition ${newRet.requisitionId}`);
  };

  // WAREHOUSE DASHBOARD SEARCH & FILTERS
  const [warehouseSearch, setWarehouseSearch] = useState("");
  const [warehouseTabFilter, setWarehouseTabFilter] = useState<"all" | "fleets" | "transfers" | "suppliers">("all");

  // MODAL STATES FOR WAREHOUSE MANAGER
  const [showDispatchTruckModal, setShowDispatchTruckModal] = useState(false);
  const [dispatchTruckForm, setDispatchTruckForm] = useState({
    truckPlate: "ET-3-55901",
    driverName: "Kebede Michael",
    driverPhone: "+251-911-998877",
    cargoType: "H20 Beams & Steel Props Package",
    cargoQty: "200 Pcs",
    origin: "Central Warehouse Yard 01",
    destination: "Bole Heights Phase 1 Site Store",
    eta: "In 30 Mins"
  });

  const [showNewTransferModal, setShowNewTransferModal] = useState(false);
  const [newTransferForm, setNewTransferForm] = useState({
    sourceSite: "Central Warehouse Yard",
    destinationSite: "Saris Project Site Store",
    materialName: "Dangote OPC 42.5N Cement",
    quantity: 200,
    unit: "Bags",
    driverName: "Mulugeta Tadesse",
    truckPlate: "ET-3-11029",
    notes: "Site urgent request"
  });

  const [showNewSupplierModal, setShowNewSupplierModal] = useState(false);
  const [newSupplierForm, setNewSupplierForm] = useState({
    poNumber: "PO-2026-9910",
    supplierName: "Derba MIDROC Cement PLC",
    materialName: "OPC 42.5N Cement Bags",
    quantity: 500,
    unit: "Bags",
    expectedArrival: "Today 16:00",
    deliveryBay: "Central Yard Bay A",
    contactPerson: "Ato Dawit",
    phone: "+251-911-223344"
  });

  // WAREHOUSE MANAGER ACTIONS & SIMULATIONS
  const handleSimulateFleetMovement = () => {
    setTruckFleets(prev => {
      const updated = prev.map(trk => {
        if (trk.status === "En Route") {
          const nextProgress = Math.min(100, trk.routeProgress + 15);
          const nextStatus = nextProgress >= 100 ? "At Gate" : "En Route";
          return {
            ...trk,
            routeProgress: nextProgress,
            status: nextStatus,
            speedKmH: nextProgress >= 100 ? 0 : Math.floor(35 + Math.random() * 25),
            eta: nextProgress >= 100 ? "Arrived at Gate" : `In ${Math.max(2, 20 - Math.floor(nextProgress / 5))} Mins`
          };
        }
        return trk;
      });
      DbService.saveTruckFleets(updated);
      return updated;
    });
    onLogAction?.("Fleet Telemetry Updated", "Updated live GPS progression for trucks en route");
  };

  const handleMarkTruckAtGate = (truckId: string) => {
    setTruckFleets(prev => {
      const updated = prev.map(t => t.id === truckId ? { ...t, status: "At Gate" as const, routeProgress: 100, speedKmH: 0, eta: "Arrived at Gate" } : t);
      const target = updated.find(t => t.id === truckId);
      if (target) DbService.saveTruckFleet(target);
      return updated;
    });
    onLogAction?.("Truck Gate Arrival", `Truck ${truckId} marked as arrived at gate.`);
  };

  const handleMarkTruckDelivered = (truckId: string) => {
    setTruckFleets(prev => {
      const updated = prev.map(t => t.id === truckId ? { ...t, status: "Delivered" as const, speedKmH: 0 } : t);
      const target = updated.find(t => t.id === truckId);
      if (target) DbService.saveTruckFleet(target);
      return updated;
    });
    onLogAction?.("Truck Cargo Delivered", `Cargo on truck ${truckId} delivered and offloaded.`);
  };

  const handleApproveTransferVoucher = (voucherId: string) => {
    const approverName = currentUserProfile?.displayName || assignedWarehouseManager || `${currentUserRole} (Unassigned)`;
    setInterSiteTransfers(prev => {
      const updated = prev.map(trf => trf.id === voucherId ? { ...trf, status: "In Transit" as const, approvedBy: approverName } : trf);
      const target = updated.find(t => t.id === voucherId);
      if (target) DbService.saveInterSiteTransfer(target);
      return updated;
    });
    onLogAction?.("Transfer Voucher Approved", `Approved inter-site transfer voucher ${voucherId}`);
  };

  const handleConfirmTransferReceived = (voucherId: string) => {
    setInterSiteTransfers(prev => {
      const updated = prev.map(trf => trf.id === voucherId ? { ...trf, status: "Verified & Received" as const } : trf);
      const target = updated.find(t => t.id === voucherId);
      if (target) DbService.saveInterSiteTransfer(target);
      return updated;
    });
    onLogAction?.("Transfer Received Verified", `Verified inter-site transfer receipt for voucher ${voucherId}`);
  };

  const handleMarkSupplierArrived = (supId: string) => {
    setSupplierSchedules(prev => {
      const updated = prev.map(s => s.id === supId ? { ...s, status: "Arrived Gate" as const } : s);
      const target = updated.find(s => s.id === supId);
      if (target) DbService.saveSupplierSchedule(target);
      return updated;
    });
    onLogAction?.("Supplier Delivery Arrived", `Supplier shipment ${supId} arrived at main warehouse gate.`);
  };

  const handleScanReceiveSupplierCargo = (supId: string) => {
    const shipment = supplierSchedules.find(s => s.id === supId);
    if (!shipment) return;

    setSupplierSchedules(prev => {
      const updated = prev.map(s => s.id === supId ? { ...s, status: "Inspected & Received" as const } : s);
      const target = updated.find(s => s.id === supId);
      if (target) DbService.saveSupplierSchedule(target);
      return updated;
    });

    // Automatically credit central store stock
    setStoreItems(prev => {
      const updated = prev.map(item => {
        if (item.name.toLowerCase().includes(shipment.materialName.toLowerCase()) || shipment.materialName.toLowerCase().includes(item.category.toLowerCase())) {
          const newItem = {
            ...item,
            totalStock: item.totalStock + shipment.quantity,
            availableStock: item.availableStock + shipment.quantity,
            status: "In Stock" as const
          };
          DbService.saveStoreItem(newItem);
          return newItem;
        }
        return item;
      });
      return updated;
    });

    onLogAction?.("Supplier Cargo Inspected & Received", `Inspected & credited ${shipment.quantity} ${shipment.unit} of ${shipment.materialName} to central inventory.`);
  };

  const handleDispatchTruckSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const newTruck: TruckFleetItem = {
      id: `TRK-${Math.floor(105 + Math.random() * 900)}`,
      truckPlate: dispatchTruckForm.truckPlate,
      driverName: dispatchTruckForm.driverName,
      driverPhone: dispatchTruckForm.driverPhone,
      cargoType: dispatchTruckForm.cargoType,
      cargoQty: dispatchTruckForm.cargoQty,
      origin: dispatchTruckForm.origin,
      destination: dispatchTruckForm.destination,
      status: "En Route",
      speedKmH: 48,
      eta: dispatchTruckForm.eta,
      departureTime: new Date().toISOString().substring(11, 16),
      routeProgress: 5,
      gpsCoordinates: "9.0150° N, 38.7550° E",
      gatePassId: `GP-${Math.floor(880 + Math.random() * 100)}-${dispatchTruckForm.truckPlate.replace(/[^A-Z0-9]/gi, "")}`
    };
    setTruckFleets(prev => [newTruck, ...prev]);
    DbService.saveTruckFleet(newTruck);
    setShowDispatchTruckModal(false);
    onLogAction?.("Truck Dispatched", `Dispatched ${newTruck.truckPlate} with ${newTruck.cargoType} to ${newTruck.destination}`);
  };

  const handleCreateTransferSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const newTrf: InterSiteTransferVoucher = {
      id: `TRF-2026-${Math.floor(100 + Math.random() * 900)}`,
      voucherNo: `TRF-VO-${Math.floor(9900 + Math.random() * 99)}`,
      sourceSite: newTransferForm.sourceSite,
      destinationSite: newTransferForm.destinationSite,
      materialName: newTransferForm.materialName,
      quantity: Number(newTransferForm.quantity),
      unit: newTransferForm.unit,
      driverName: newTransferForm.driverName,
      truckPlate: newTransferForm.truckPlate,
      transferDate: new Date().toISOString().replace("T", " ").substring(0, 16),
      status: "In Transit",
      approvedBy: currentUserProfile?.displayName || assignedWarehouseManager || `${currentUserRole} (Unassigned)`,
      notes: newTransferForm.notes
    };
    setInterSiteTransfers(prev => [newTrf, ...prev]);
    DbService.saveInterSiteTransfer(newTrf);
    setShowNewTransferModal(false);
    onLogAction?.("Inter-Site Transfer Voucher Created", `Created transfer ${newTrf.voucherNo} from ${newTrf.sourceSite} to ${newTrf.destinationSite}`);
  };

  const handleScheduleSupplierSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const newSup: SupplierDeliverySchedule = {
      id: `SUP-2026-${Math.floor(405 + Math.random() * 500)}`,
      poNumber: newSupplierForm.poNumber,
      supplierName: newSupplierForm.supplierName,
      materialName: newSupplierForm.materialName,
      quantity: Number(newSupplierForm.quantity),
      unit: newSupplierForm.unit,
      expectedArrival: newSupplierForm.expectedArrival,
      deliveryBay: newSupplierForm.deliveryBay,
      contactPerson: newSupplierForm.contactPerson,
      phone: newSupplierForm.phone,
      status: "Scheduled",
      gatePassCode: `GP-SUP-${Math.floor(400 + Math.random() * 99)}`
    };
    setSupplierSchedules(prev => [newSup, ...prev]);
    DbService.saveSupplierSchedule(newSup);
    setShowNewSupplierModal(false);
    onLogAction?.("Supplier Delivery Scheduled", `Scheduled delivery PO ${newSup.poNumber} from ${newSup.supplierName}`);
  };

  // FORM STATES
  const [showReceiveModal, setShowReceiveModal] = useState(false);
  const [receiveForm, setReceiveForm] = useState({
    materialName: "Standard Wall Panel 1200x600",
    materialType: "Aluminum Formwork",
    dimensions: "1200x600mm",
    quantity: 50,
    unit: "Pcs",
    source: "Warehouse" as const,
    batchNumber: "BATCH-2026-091",
    bundleNumber: "BNDL-501",
    serialNumber: "SN-AL-9000-9050",
    driverName: "Mulugeta Tadesse",
    truckPlate: "ET-3-11029",
    gpsLocation: "9.0102° N, 38.7612° E (Site Store)",
    receivedBy: "Site Manager"
  });

  const [showIssueModal, setShowIssueModal] = useState(false);
  const [issueForm, setIssueForm] = useState({
    receiverName: "",
    receiverRole: "Site Engineer",
    department: "Structural Engineering",
    siteName: "Bole Heights Phase I",
    building: "Building A",
    floor: "Floor 4",
    zone: "Zone 3",
    materialName: "Dangote OPC 42.5N Cement",
    quantity: 50,
    unit: "Bags"
  });

  const [showNewWarehouseReqModal, setShowNewWarehouseReqModal] = useState(false);
  const [newWarehouseReqForm, setNewWarehouseReqForm] = useState({
    materialName: "Dangote OPC 42.5N Cement",
    requestedQty: 50,
    unit: "Bags",
    siteName: "Bole Heights Phase I",
    building: "Building A",
    floor: "Floor 4",
    zone: "Zone 3",
    purpose: ""
  });

  const handleSubmitWarehouseRequest = (e: React.FormEvent) => {
    e.preventDefault();
    const requesterName = currentUserProfile?.displayName || (isStoreManagerOnly ? "Store Manager" : "Site Manager");
    const newReq: MaterialRequestItem = {
      id: `REQ-WH-${Date.now().toString().slice(-6)}`,
      requesterName,
      requesterRole: String(currentUserRole || "Store Manager"),
      siteName: newWarehouseReqForm.siteName || "Bole Heights Phase I",
      building: newWarehouseReqForm.building || "Main Site",
      floor: newWarehouseReqForm.floor || "All Floors",
      zone: newWarehouseReqForm.zone || "Site Store",
      materialName: newWarehouseReqForm.materialName,
      requestedQty: Number(newWarehouseReqForm.requestedQty) || 1,
      unit: newWarehouseReqForm.unit || "Pcs",
      purpose: newWarehouseReqForm.purpose || (isAmharic ? "ለሳይት ስቶር ክምችት መሙያ" : "Site Store Replenishment"),
      status: "Pending",
      requestDate: new Date().toISOString().substring(0, 10)
    };
    setMaterialRequests(prev => [newReq, ...prev]);
    DbService.saveMaterialRequest(newReq).catch(err => console.error("Error saving warehouse request:", err));
    const notifObj = {
      id: `NOTIF-WH-REQ-${Date.now()}`,
      title: `Store Material Request: ${newReq.requestedQty} ${newReq.unit} ${newReq.materialName}`,
      titleAm: `ከመጋዘን የእቃ ጥያቄ፡ ${newReq.requestedQty} ${newReq.unit} ${newReq.materialName}`,
      description: `${requesterName} requested ${newReq.requestedQty} ${newReq.unit} of ${newReq.materialName} for ${newReq.siteName}.`,
      descriptionAm: `${requesterName} ለ${newReq.siteName} ${newReq.requestedQty} ${newReq.unit} ${newReq.materialName} ጠይቀዋል።`,
      category: "Material Request Notifications",
      priority: "High",
      status: "Unread",
      projectName: newReq.siteName,
      sender: requesterName,
      senderRole: String(currentUserRole || "Store Manager"),
      receiver: "Warehouse Manager",
      targetRoles: [UserRole.WAREHOUSE_MANAGER, UserRole.DIRECTOR, UserRole.SUPER_ADMIN],
      actionTab: "requests",
      timestamp: new Date().toISOString()
    };
    DbService.addNotification(notifObj).catch(err => console.error("Error writing warehouse request notification:", err));
    onCreateNotification?.(notifObj);
    onLogAction?.("Material Request to Warehouse", `Requested ${newReq.requestedQty} ${newReq.unit} of ${newReq.materialName} for ${newReq.siteName}`);
    setShowNewWarehouseReqModal(false);
    setNewWarehouseReqForm(prev => ({ ...prev, purpose: "" }));
  };

  // QR / Barcode Simulator & Label Printing Module State
  const [scannedCode, setScannedCode] = useState("");
  const [scanResult, setScanResult] = useState<any | null>(null);
  const [showLiveScannerModal, setShowLiveScannerModal] = useState(false);
  const [scanTargetField, setScanTargetField] = useState<string | null>(null);
  const [qrSubTab, setQrSubTab] = useState<"generator" | "scanner">("generator");
  const [qrSelectedCategory, setQrSelectedCategory] = useState<string>("All");
  const [qrSearch, setQrSearch] = useState<string>("");
  const [qrLabelCopies, setQrLabelCopies] = useState<number>(1);
  const [qrLabelFormat, setQrLabelFormat] = useState<"thermal" | "industrial" | "grid_a4">("thermal");
  const [qrSelectedBatchIds, setQrSelectedBatchIds] = useState<string[]>(() => 
    INITIAL_ACCESSORY_MASTER_DATABASE.map(i => i.id)
  );

  // Combined searchable list of all accessories + store items for QR label printing
  const allPrintableAccessories = useMemo(() => {
    const masterAccs = INITIAL_ACCESSORY_MASTER_DATABASE.map(acc => ({
      id: acc.id,
      code: acc.code,
      name: acc.name,
      category: acc.category,
      material: acc.material,
      size: acc.size,
      unit: acc.unit,
      weightKg: acc.weightKg,
      warehouseLocation: acc.warehouseLocation,
      barcode: acc.barcode,
      qrCode: acc.qrCode,
      serialNumber: acc.serialNumber,
      stock: acc.currentStock,
    }));

    const storeAccs = storeItems.map(st => ({
      id: st.id,
      code: st.code,
      name: st.name,
      category: st.category,
      material: st.category === "Aluminum Panels" ? "6061-T6 Aluminum" : "Steel / Composite",
      size: st.unit,
      unit: st.unit,
      weightKg: 0.5,
      warehouseLocation: st.warehouseLocation,
      barcode: `BAR-${st.code}-2026`,
      qrCode: `QR-${st.code}`,
      serialNumber: `SN-${st.code}-001`,
      stock: st.availableStock,
    }));

    return [...masterAccs, ...storeAccs];
  }, [storeItems]);

  const filteredPrintableAccessories = useMemo(() => {
    return allPrintableAccessories.filter(item => {
      const matchesCategory = qrSelectedCategory === "All" || item.category === qrSelectedCategory;
      const matchesSearch = qrSearch === "" ||
        item.name.toLowerCase().includes(qrSearch.toLowerCase()) ||
        item.code.toLowerCase().includes(qrSearch.toLowerCase()) ||
        item.category.toLowerCase().includes(qrSearch.toLowerCase()) ||
        item.warehouseLocation.toLowerCase().includes(qrSearch.toLowerCase());
      return matchesCategory && matchesSearch;
    });
  }, [allPrintableAccessories, qrSelectedCategory, qrSearch]);

  // Filter state for Store Inventory
  const [searchFilter, setSearchFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("All");

  // Reconcile StoreOwnerApp views with warehouseStoreDataService shared source of truth so numbers never diverge
  const unifiedStoreItems = useMemo<StoreMaterialItem[]>(() => {
    const map = new Map<string, StoreMaterialItem>();
    for (const item of storeItems) {
      map.set((item.code || item.name || item.id).toLowerCase(), item);
    }
    if (activeWarehouseSnapshot) {
      for (const invItem of activeWarehouseSnapshot.items) {
        const balances = activeWarehouseSnapshot.stockBalances.filter((b) => b.itemId === invItem.id);
        const totalAvail = balances.reduce((s, b) => s + (Number(b.availableQty) || 0), 0);
        const totalQuarantine = balances.reduce((s, b) => s + (Number(b.quarantineQty) || 0), 0);
        const key = (invItem.itemCode || invItem.itemName || invItem.id).toLowerCase();
        const mapped: StoreMaterialItem = {
          id: invItem.id,
          category: (invItem.categoryName as any) || "Consumables",
          name: invItem.itemName,
          code: invItem.itemCode,
          dimensions: invItem.specification || "Standard",
          unit: invItem.unit || "pcs",
          unitCost: invItem.standardUnitCost || 0,
          totalStock: totalAvail + totalQuarantine,
          availableStock: totalAvail,
          reservedStock: totalQuarantine,
          minThreshold: invItem.minStockLevel || 10,
          warehouseLocation: balances[0]?.locationName || "Central Warehouse",
          status: totalAvail <= 0 ? "Out of Stock" : totalAvail <= (invItem.minStockLevel || 10) ? "Low Stock" : "In Stock",
        };
        const existing = map.get(key);
        if (existing && balances.length === 0) {
          map.set(key, existing);
        } else {
          map.set(key, mapped);
        }
      }
    }
    return Array.from(map.values());
  }, [storeItems, activeWarehouseSnapshot]);

  const unifiedReceivingReports = useMemo<MaterialReceivingReport[]>(() => {
    const list: MaterialReceivingReport[] = [...receivingReports];
    const seenIds = new Set(list.map((r) => r.id));
    if (activeWarehouseSnapshot) {
      for (const grv of activeWarehouseSnapshot.grvs) {
        const id = grv.grvNumber || grv.id;
        if (seenIds.has(id) || seenIds.has(grv.id)) continue;
        seenIds.add(id);
        const firstLine = grv.items?.[0];
        const totalQty = (grv.items || []).reduce((s, i) => s + (Number(i.quantityReceived) || 0), 0);
        list.unshift({
          id,
          materialName: grv.items.length > 1 ? `${firstLine?.itemName || "Material"} (+${grv.items.length - 1} more)` : firstLine?.itemName || "Warehouse GRV",
          materialType: firstLine?.inventoryType || "Consumable",
          dimensions: firstLine?.specification || "Standard",
          quantity: totalQty,
          unit: firstLine?.unit || "pcs",
          source: "Supplier",
          batchNumber: firstLine?.batchNumber || grv.poNumber || grv.commercialInvoiceNumber || "-",
          bundleNumber: grv.commercialInvoiceNumber || "-",
          serialNumber: firstLine?.serialNumbers?.[0] || "-",
          qrCode: grv.grvNumber,
          deliveryDate: grv.receivedDate || grv.createdAt || "",
          driverName: grv.receivedByName || "Warehouse Receiver",
          truckPlate: grv.warehouseName || "Central Warehouse",
          gpsLocation: grv.warehouseName || "Central Warehouse",
          receivedBy: grv.receivedByName || "Warehouse Manager",
          signatureSigned: true,
          photoUploaded: Boolean(grv.commercialInvoiceId),
        });
      }
    }
    return list;
  }, [receivingReports, activeWarehouseSnapshot]);

  const unifiedIssueRecords = useMemo<MaterialIssueRecord[]>(() => {
    const list: MaterialIssueRecord[] = [...issueRecords];
    const seenIds = new Set(list.map((r) => r.id));
    if (activeWarehouseSnapshot) {
      for (const giv of activeWarehouseSnapshot.givs) {
        const id = giv.givNumber || giv.id;
        if (seenIds.has(id) || seenIds.has(giv.id)) continue;
        seenIds.add(id);
        const firstLine = giv.items?.[0];
        const totalQty = (giv.items || []).reduce((s, i) => s + (Number(i.dispatchedQty) || 0), 0);
        list.unshift({
          id,
          receiverName: giv.driverName || giv.projectStoreName || "Site Store",
          receiverRole: "Project Site Store",
          department: giv.projectName || "Project Operations",
          siteName: giv.projectStoreName || giv.projectName || "Site Store",
          building: giv.warehouseName || "Central Warehouse",
          floor: giv.requestNumber || "-",
          zone: giv.vehicleNumber || "-",
          materialName: giv.items.length > 1 ? `${firstLine?.itemName || "Material"} (+${giv.items.length - 1} more)` : firstLine?.itemName || "GIV Dispatch",
          quantity: totalQty,
          unit: firstLine?.unit || "pcs",
          issueDate: giv.dispatchedAt || giv.createdAt || "",
          qrScanned: true,
          gpsLocation: giv.projectStoreName || "Project Site",
          signatureSigned: true,
        });
      }
    }
    return list;
  }, [issueRecords, activeWarehouseSnapshot]);

  const unifiedReturnRecords = useMemo<MaterialReturnRecord[]>(() => {
    const list: MaterialReturnRecord[] = [...returnRecords];
    const seenIds = new Set(list.map((r) => r.id));
    if (activeWarehouseSnapshot) {
      for (const mrv of activeWarehouseSnapshot.mrvs) {
        const id = mrv.mrvNumber || mrv.id;
        if (seenIds.has(id) || seenIds.has(mrv.id)) continue;
        seenIds.add(id);
        const firstLine = mrv.items?.[0];
        const totalQty = (mrv.items || []).reduce((s, i) => s + (Number(i.quantityReturned) || 0), 0);
        const cond = firstLine?.condition === "Damaged" ? "Damaged" : firstLine?.condition === "Defective" ? "Needs Repair" : "Good Condition";
        list.unshift({
          id,
          materialName: mrv.items.length > 1 ? `${firstLine?.itemName || "Return"} (+${mrv.items.length - 1} more)` : firstLine?.itemName || "MRV Return",
          quantity: totalQty,
          returnedBy: mrv.returnedByName || mrv.sourceLocationName || "Site Return",
          condition: cond,
          returnDate: mrv.returnedDate || mrv.createdAt || "",
          notes: `${mrv.direction} · ${mrv.status}`,
        });
      }
    }
    return list;
  }, [returnRecords, activeWarehouseSnapshot]);

  // Filtered store inventory
  const filteredStoreItems = useMemo(() => {
    return unifiedStoreItems.filter(item => {
      const matchSearch = item.name.toLowerCase().includes(searchFilter.toLowerCase()) ||
                          item.code.toLowerCase().includes(searchFilter.toLowerCase()) ||
                          (item.warehouseLocation || "").toLowerCase().includes(searchFilter.toLowerCase());
      const matchCategory = categoryFilter === "All" || item.category === categoryFilter;
      return matchSearch && matchCategory;
    });
  }, [unifiedStoreItems, searchFilter, categoryFilter]);

  // COMPUTED DASHBOARD METRICS - Driven by shared warehouseStoreDataService & store state
  const totalMaterialStockSum = useMemo(() => unifiedStoreItems.reduce((acc, i) => acc + (Number(i?.totalStock) || 0), 0), [unifiedStoreItems]);
  const availableStockSum = useMemo(() => unifiedStoreItems.reduce((acc, i) => acc + (Number(i?.availableStock) || 0), 0), [unifiedStoreItems]);
  const reservedStockSum = useMemo(() => unifiedStoreItems.reduce((acc, i) => acc + (Number(i?.reservedStock) || 0), 0), [unifiedStoreItems]);
  const lowStockCount = useMemo(() => unifiedStoreItems.filter(i => (Number(i?.availableStock) || 0) <= (Number(i?.minThreshold) || 10)).length, [unifiedStoreItems]);

  const totalFormworkPanelsCount = dbPanels.length || 850;
  const cleaningQueueCount = 18;
  const repairQueueCount = 12;
  const damagedPanelsCount = 8;
  const missingPanelsCount = 5;

  // HANDLERS
  const handleReceiveMaterial = (e: React.FormEvent) => {
    e.preventDefault();
    const nowStr = new Date().toISOString().replace("T", " ").substring(0, 16);
    const newReport: MaterialReceivingReport = {
      id: `REC-2026-${Math.floor(100 + Math.random() * 900)}`,
      materialName: receiveForm.materialName,
      materialType: receiveForm.materialType,
      dimensions: receiveForm.dimensions,
      quantity: Number(receiveForm.quantity),
      unit: receiveForm.unit,
      source: receiveForm.source,
      batchNumber: receiveForm.batchNumber,
      bundleNumber: receiveForm.bundleNumber,
      serialNumber: receiveForm.serialNumber,
      qrCode: `QR-${Date.now()}`,
      deliveryDate: nowStr,
      driverName: receiveForm.driverName,
      truckPlate: receiveForm.truckPlate,
      gpsLocation: receiveForm.gpsLocation,
      receivedBy: receiveForm.receivedBy,
      signatureSigned: true,
      photoUploaded: true
    };

    setReceivingReports(prev => [newReport, ...prev]);
    DbService.saveReceivingReport(newReport).catch(err => console.error("Error saving receiving report:", err));

    // Save expense to Finance module
    const unitPrice = storeItems.find(i => i.name.toLowerCase().includes(receiveForm.materialName.toLowerCase()))?.unitCost || 1200;
    const totalCost = Number(receiveForm.quantity) * unitPrice;
    DbService.addExpense({
      id: `EXP-REC-${Date.now()}`,
      category: "Material",
      amount: totalCost,
      date: new Date().toISOString().substring(0, 10),
      vendor: receiveForm.source || "Material Supplier",
      description: `Material Intake: Received ${receiveForm.quantity} ${receiveForm.unit} of ${receiveForm.materialName} (Driver: ${receiveForm.driverName}, Plate: ${receiveForm.truckPlate})`,
      project: "Bole Heights Phase I",
      costCenter: "CC-101 Material Intake",
      approvedBy: receiveForm.receivedBy || "Site Manager",
      unitCost: unitPrice,
      quantity: Number(receiveForm.quantity),
      unit: receiveForm.unit
    }).catch(e => console.error("Error writing receiving expense:", e));

    // Automatically update or add to stock
    setStoreItems(prev => {
      let matchFound = false;
      const updated = prev.map(item => {
        if (item.name.toLowerCase().trim() === receiveForm.materialName.toLowerCase().trim() ||
            item.name.toLowerCase().includes(receiveForm.materialName.toLowerCase()) ||
            receiveForm.materialName.toLowerCase().includes(item.name.toLowerCase())) {
          matchFound = true;
          const newItem: StoreMaterialItem = {
            ...item,
            totalStock: item.totalStock + Number(receiveForm.quantity),
            availableStock: item.availableStock + Number(receiveForm.quantity),
            status: "In Stock"
          };
          DbService.saveStoreItem(newItem);
          return newItem;
        }
        return item;
      });

      if (!matchFound) {
        const newItem: StoreMaterialItem = {
          id: `MAT-${Date.now()}`,
          code: `MC-${Math.floor(1000 + Math.random() * 9000)}`,
          name: receiveForm.materialName,
          category: receiveForm.materialType || "Consumables",
          dimensions: receiveForm.dimensions || "Standard",
          unit: receiveForm.unit || "Pcs",
          totalStock: Number(receiveForm.quantity),
          availableStock: Number(receiveForm.quantity),
          reservedStock: 0,
          minThreshold: 10,
          unitCost: unitPrice,
          location: "Main Store Warehouse",
          status: "In Stock",
          lastUpdated: new Date().toISOString().substring(0, 10)
        };
        DbService.saveStoreItem(newItem);
        return [newItem, ...updated];
      }
      return updated;
    });

    // Create system notification for Firestore & Dashboard
    const notifObj = {
      id: `NOTIF-REC-${Date.now()}`,
      title: `Material Intake: ${receiveForm.quantity} ${receiveForm.unit} ${receiveForm.materialName} Received`,
      titleAm: `ዕቃ ተቀብሏል፡ ${receiveForm.quantity} ${receiveForm.unit} ${receiveForm.materialName}`,
      message: `Received ${receiveForm.quantity} ${receiveForm.unit} of ${receiveForm.materialName} (${receiveForm.dimensions || 'Standard'}) from ${receiveForm.source || 'Supplier'}. Driver: ${receiveForm.driverName} (${receiveForm.truckPlate}), Received by: ${receiveForm.receivedBy}.`,
      description: `Received ${receiveForm.quantity} ${receiveForm.unit} of ${receiveForm.materialName} (${receiveForm.dimensions || 'Standard'}) from ${receiveForm.source || 'Supplier'}. Driver: ${receiveForm.driverName} (${receiveForm.truckPlate}), Received by: ${receiveForm.receivedBy}.`,
      messageAm: `${receiveForm.quantity} ${receiveForm.unit} ${receiveForm.materialName} (${receiveForm.dimensions || 'Standard'}) ከ${receiveForm.source || 'አቅራቢ'} ተቀብሏል። አሽከርካሪ፡ ${receiveForm.driverName} (${receiveForm.truckPlate})፣ ተቀባይ፡ ${receiveForm.receivedBy}።`,
      descriptionAm: `${receiveForm.quantity} ${receiveForm.unit} ${receiveForm.materialName} (${receiveForm.dimensions || 'Standard'}) ከ${receiveForm.source || 'አቅራቢ'} ተቀብሏል። አሽከርካሪ፡ ${receiveForm.driverName} (${receiveForm.truckPlate})፣ ተቀባይ፡ ${receiveForm.receivedBy}።`,
      category: "Inventory & Material Dispatch",
      priority: "Medium",
      status: "Unread",
      read: false,
      isRead: false,
      type: "Material Received",
      projectName: receiveForm.gpsLocation || "Bole Heights Phase I",
      sender: receiveForm.receivedBy || "Store Manager",
      senderRole: "Store Manager",
      receiver: "Store Manager & Warehouse Manager",
      targetRoles: [UserRole.SUPER_ADMIN, UserRole.DIRECTOR, UserRole.HEAD_OFFICE, UserRole.WAREHOUSE_MANAGER, UserRole.STORE_MANAGER, UserRole.SITE_MANAGER, UserRole.PROJECT_MANAGER, UserRole.SITE_ENGINEER],
      actionTab: "material-receiving",
      timestamp: new Date().toISOString(),
      date: new Date().toISOString().substring(0, 10),
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    DbService.addNotification(notifObj).catch(err => console.error("Error writing receiving notification:", err));
    if (NotificationService && NotificationService.createNotification) {
      NotificationService.createNotification({
        title: notifObj.title,
        description: notifObj.message,
        category: "Inventory & Material Dispatch",
        priority: "Medium",
        status: "Unread",
        targetRoles: notifObj.targetRoles,
        moduleSource: "Warehouse & Site Store ERP"
      });
    }
    onCreateNotification?.(notifObj);
    setStoreNotifications(prev => [notifObj, ...prev]);

    setShowReceiveModal(false);
    onLogAction?.("Material Received", `Received ${receiveForm.quantity} ${receiveForm.unit} of ${receiveForm.materialName}`);
  };

  const handleIssueMaterial = (e: React.FormEvent) => {
    e.preventDefault();
    const nowStr = new Date().toISOString().replace("T", " ").substring(0, 16);
    const newIssue: MaterialIssueRecord = {
      id: `ISS-2026-${Math.floor(100 + Math.random() * 900)}`,
      receiverName: issueForm.receiverName,
      receiverRole: issueForm.receiverRole,
      department: issueForm.department,
      siteName: issueForm.siteName,
      building: issueForm.building,
      floor: issueForm.floor,
      zone: issueForm.zone,
      materialName: issueForm.materialName,
      quantity: Number(issueForm.quantity),
      unit: issueForm.unit,
      issueDate: nowStr,
      qrScanned: true,
      gpsLocation: issueForm.gpsLocation || "9.0102° N, 38.7612° E",
      signatureSigned: true
    };

    setIssueRecords(prev => [newIssue, ...prev]);
    DbService.saveIssueRecord(newIssue).catch(err => console.error("Error saving issue record:", err));

    // Save expense record to Finance module
    const unitPrice = storeItems.find(i => i.name.toLowerCase().includes(issueForm.materialName.toLowerCase()))?.unitCost || 1200;
    const totalCost = Number(issueForm.quantity) * unitPrice;
    DbService.addExpense({
      id: `EXP-ISS-${Date.now()}`,
      category: "Material",
      amount: totalCost,
      date: new Date().toISOString().substring(0, 10),
      vendor: issueForm.receiverName || "Site Work Crew",
      description: `Material Issue: Issued ${issueForm.quantity} ${issueForm.unit} of ${issueForm.materialName} to ${issueForm.receiverName} (${issueForm.receiverRole}) for ${issueForm.building} ${issueForm.floor}`,
      project: issueForm.siteName || "Bole Heights Phase I",
      costCenter: "CC-102 Material Issue",
      approvedBy: issueForm.receiverName,
      unitCost: unitPrice,
      quantity: Number(issueForm.quantity),
      unit: issueForm.unit
    }).catch(e => console.error("Error writing issue expense:", e));

    // Automatically reduce stock
    setStoreItems(prev => {
      const updated = prev.map(item => {
        if (item.name.toLowerCase().trim() === issueForm.materialName.toLowerCase().trim() ||
            item.name.toLowerCase().includes(issueForm.materialName.toLowerCase()) ||
            issueForm.materialName.toLowerCase().includes(item.name.toLowerCase())) {
          const newAvail = Math.max(0, item.availableStock - Number(issueForm.quantity));
          const newItem: StoreMaterialItem = {
            ...item,
            availableStock: newAvail,
            status: (newAvail <= item.minThreshold ? (newAvail === 0 ? "Out of Stock" : "Low Stock") : "In Stock") as any
          };
          DbService.saveStoreItem(newItem);
          return newItem;
        }
        return item;
      });
      return updated;
    });

    // Create system notification for Firestore & Dashboard
    const notifObj = {
      id: `NOTIF-ISS-${Date.now()}`,
      title: `Material Issued: ${issueForm.quantity} ${issueForm.unit} ${issueForm.materialName} Dispatched`,
      titleAm: `ዕቃ ተስረክቧል/ተሰጥቷል፡ ${issueForm.quantity} ${issueForm.unit} ${issueForm.materialName}`,
      message: `Issued ${issueForm.quantity} ${issueForm.unit} of ${issueForm.materialName} to ${issueForm.receiverName} (${issueForm.receiverRole}) for ${issueForm.siteName} (${issueForm.building}, ${issueForm.floor}, ${issueForm.zone}).`,
      description: `Issued ${issueForm.quantity} ${issueForm.unit} of ${issueForm.materialName} to ${issueForm.receiverName} (${issueForm.receiverRole}) for ${issueForm.siteName} (${issueForm.building}, ${issueForm.floor}, ${issueForm.zone}).`,
      messageAm: `${issueForm.quantity} ${issueForm.unit} ${issueForm.materialName} ለ${issueForm.receiverName} (${issueForm.receiverRole}) በ${issueForm.siteName} (${issueForm.building}, ${issueForm.floor}) ተሰጥቷል።`,
      descriptionAm: `${issueForm.quantity} ${issueForm.unit} ${issueForm.materialName} ለ${issueForm.receiverName} (${issueForm.receiverRole}) በ${issueForm.siteName} (${issueForm.building}, ${issueForm.floor}) ተሰጥቷል።`,
      category: "Inventory & Material Dispatch",
      priority: "Medium",
      status: "Unread",
      read: false,
      isRead: false,
      type: "Material Issued",
      projectName: issueForm.siteName || "Bole Heights Phase I",
      sender: "Store Manager",
      senderRole: "Store Manager",
      receiver: issueForm.receiverName,
      targetRoles: Array.from(new Set([
        UserRole.SUPER_ADMIN,
        UserRole.DIRECTOR,
        UserRole.HEAD_OFFICE,
        UserRole.WAREHOUSE_MANAGER,
        UserRole.STORE_MANAGER,
        UserRole.SITE_MANAGER,
        UserRole.PROJECT_MANAGER,
        ...(issueForm.receiverRole ? [issueForm.receiverRole as UserRole] : []),
      ])),
      actionTab: "material-issuance",
      timestamp: new Date().toISOString(),
      date: new Date().toISOString().substring(0, 10),
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    DbService.addNotification(notifObj).catch(err => console.error("Error writing issue notification:", err));
    if (NotificationService && NotificationService.createNotification) {
      NotificationService.createNotification({
        title: notifObj.title,
        description: notifObj.message,
        category: "Inventory & Material Dispatch",
        priority: "Medium",
        status: "Unread",
        targetRoles: notifObj.targetRoles,
        moduleSource: "Warehouse & Site Store ERP"
      });
    }
    onCreateNotification?.(notifObj);
    setStoreNotifications(prev => [notifObj, ...prev]);

    setShowIssueModal(false);
    onLogAction?.("Material Issued", `Issued ${issueForm.quantity} ${issueForm.unit} of ${issueForm.materialName} to ${issueForm.receiverName}`);
  };

  const handleApproveRequest = (reqId: string) => {
    setMaterialRequests(prev => {
      const updated = prev.map(r => r.id === reqId ? { ...r, status: "Approved" as const } : r);
      const target = updated.find(r => r.id === reqId);
      if (target) {
        DbService.saveMaterialRequest(target);
        onCreateNotification?.({
          title: `Material Request Approved: ${target.materialName}`,
          titleAm: `የዕቃ ጥያቄ ተፈቅዷል፡ ${target.materialName}`,
          description: `Request ${reqId} for ${target.requestedQty} ${target.unit} of ${target.materialName} requested by ${target.requesterName} has been APPROVED.`,
          descriptionAm: `ጥያቄ ${reqId} ለ${target.requestedQty} ${target.unit} ${target.materialName} ተፈቅዷል።`,
          category: "Material Request Notifications",
          priority: "High",
          status: "Unread",
          projectName: target.siteName,
          sender: "Store Manager",
          senderRole: "Store Manager",
          receiver: target.requesterName,
          targetRoles: Array.from(new Set([
            UserRole.SUPER_ADMIN,
            UserRole.DIRECTOR,
            UserRole.WAREHOUSE_MANAGER,
            UserRole.STORE_MANAGER,
            UserRole.SITE_MANAGER,
            ((target as any).requesterRole || UserRole.SITE_ENGINEER) as UserRole,
          ])),
          actionTab: "requests"
        });
      }
      return updated;
    });
    onLogAction?.("Approve Material Request", `Approved request ${reqId}`);
  };

  const handleRejectRequest = (reqId: string) => {
    setMaterialRequests(prev => {
      const updated = prev.map(r => r.id === reqId ? { ...r, status: "Rejected" as const } : r);
      const target = updated.find(r => r.id === reqId);
      if (target) {
        DbService.saveMaterialRequest(target);
        onCreateNotification?.({
          title: `Material Request Rejected: ${target.materialName}`,
          titleAm: `የዕቃ ጥያቄ ተውቋል/ተከልክሏል፡ ${target.materialName}`,
          description: `Request ${reqId} for ${target.requestedQty} ${target.unit} of ${target.materialName} requested by ${target.requesterName} was REJECTED.`,
          descriptionAm: `ጥያቄ ${reqId} ተከልክሏል።`,
          category: "Material Request Notifications",
          priority: "Normal",
          status: "Unread",
          projectName: target.siteName,
          sender: "Store Manager",
          senderRole: "Store Manager",
          receiver: target.requesterName,
          targetRoles: Array.from(new Set([
            UserRole.SUPER_ADMIN,
            UserRole.DIRECTOR,
            UserRole.WAREHOUSE_MANAGER,
            UserRole.STORE_MANAGER,
            UserRole.SITE_MANAGER,
            ((target as any).requesterRole || UserRole.SITE_ENGINEER) as UserRole,
          ])),
          actionTab: "requests"
        });
      }
      return updated;
    });
    onLogAction?.("Reject Material Request", `Rejected request ${reqId}`);
  };

  const handleSimulateScan = (code: string) => {
    setScannedCode(code);
    const foundAcc = allPrintableAccessories.find(
      i => i.code.toLowerCase() === code.toLowerCase() || i.id.toLowerCase() === code.toLowerCase()
    );
    if (foundAcc) {
      setScanResult({
        id: foundAcc.id,
        code: foundAcc.code,
        name: foundAcc.name,
        category: foundAcc.category,
        totalStock: foundAcc.stock,
        availableStock: foundAcc.stock,
        reservedStock: 0,
        warehouseLocation: foundAcc.warehouseLocation,
        status: "In Stock",
        unit: foundAcc.unit,
        minThreshold: 100,
      });
      return;
    }
    const found = storeItems.find(i => i.code.toLowerCase() === code.toLowerCase() || i.id.toLowerCase() === code.toLowerCase());
    setScanResult(found || storeItems[0]);
  };

  const handleStoreScanSuccess = (decodedText: string) => {
    setShowLiveScannerModal(false);
    let parsed: any = null;
    try {
      parsed = JSON.parse(decodedText);
    } catch {
      parsed = null;
    }

    const codeOrId = parsed?.code || parsed?.id || decodedText;
    const materialName = parsed?.name || decodedText;

    if (scanTargetField === "receive") {
      setReceiveForm(prev => ({
        ...prev,
        materialName: parsed?.name || decodedText,
        unit: parsed?.unit || prev.unit,
        materialType: parsed?.category || parsed?.materialType || prev.materialType
      }));
      return;
    }

    if (scanTargetField === "issue") {
      setIssueForm(prev => ({
        ...prev,
        materialName: parsed?.name || decodedText,
        unit: parsed?.unit || prev.unit
      }));
      return;
    }

    if (scanTargetField === "transfer") {
      setNewTransferForm(prev => ({
        ...prev,
        materialName: parsed?.name || decodedText,
        unit: parsed?.unit || prev.unit
      }));
      return;
    }

    if (scanTargetField === "supplier") {
      setNewSupplierForm(prev => ({
        ...prev,
        materialName: parsed?.name || decodedText
      }));
      return;
    }

    if (scanTargetField === "requisition") {
      setNewReqForm(prev => ({
        ...prev,
        materialName: parsed?.name || decodedText,
        unit: parsed?.unit || prev.unit,
        materialSize: parsed?.dimensions || parsed?.size || prev.materialSize
      }));
      return;
    }

    if (scanTargetField === "stock") {
      setNewStockForm(prev => ({
        ...prev,
        name: parsed?.name || decodedText,
        code: parsed?.code || parsed?.id || prev.code,
        unit: parsed?.unit || prev.unit,
        dimensions: parsed?.dimensions || prev.dimensions
      }));
      return;
    }

    // Default / General barcode lookup:
    handleSimulateScan(codeOrId);
  };

  return (
    <div
      className={embeddedMode ? "bg-slate-900 border border-slate-800 rounded-2xl p-5 text-slate-100 space-y-6" : "bg-slate-900 border border-slate-800 rounded-3xl p-6 text-slate-100 shadow-2xl max-w-7xl mx-auto space-y-8"}
      id="store-owner-app-root"
    >
      {/* ROLE-BASED WORKSPACE HEADER & STRICT ROUTE PROTECTION BAR (hidden when embedded inside unified ERP) */}
      {!embeddedMode && (
      <div className="bg-slate-950 p-2.5 rounded-2xl border border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center space-x-2">
          {canAccessAppMode(currentUserRole, "warehouse_manager") && (
            <button
              onClick={() => {
                setUnauthorizedRouteAttempt(null);
                setAppMode("warehouse_manager");
                onLogAction?.("App Mode Switched", "Switched workspace mode to Central Warehouse Manager App");
              }}
              className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider flex items-center space-x-2 transition cursor-pointer ${
                appMode === "warehouse_manager"
                  ? "bg-amber-500 text-slate-950 shadow-lg font-bold"
                  : "bg-slate-900 text-slate-300 hover:bg-slate-800"
              }`}
            >
              <Building2 size={16} />
              <span>{isAmharic ? "የመጋዘን አስተዳዳሪ (Warehouse Manager)" : "Warehouse Manager (/warehouse/*)"}</span>
            </button>
          )}

          {canAccessAppMode(currentUserRole, "store_owner") && (
            <button
              onClick={() => {
                setUnauthorizedRouteAttempt(null);
                setAppMode("store_owner");
                onLogAction?.("App Mode Switched", "Switched workspace mode to Site Manager / Site Store");
              }}
              className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider flex items-center space-x-2 transition cursor-pointer ${
                appMode === "store_owner"
                  ? "bg-emerald-500 text-slate-950 shadow-lg font-bold"
                  : "bg-slate-900 text-slate-300 hover:bg-slate-800"
              }`}
            >
              <Store size={16} />
              <span>{isAmharic ? "የሳይት ማኔጀር እና ስቶር (Site Manager / Store)" : "Site Manager & Store (/site-store/*)"}</span>
            </button>
          )}
        </div>

        <div className="text-right px-2">
          <span className="text-[10px] font-mono text-amber-400 font-bold uppercase block">
            {isSuperAdminOrHQ
              ? (isAmharic ? "የሱፐር አድሚን ሙሉ ፈቃድ፡ መጋዘን እና ሳይት ስቶር ሙሉ በሙሉ ክፍት ነው" : "SUPER ADMIN MASTER ACCESS: UNIFIED WAREHOUSE & SITE STORE MODULES UNLOCKED")
              : appMode === "warehouse_manager"
              ? (isAmharic ? "የሚና ወሰን፡ ማዕከላዊ መጋዘን አስተዳዳሪ" : "ROLE SCOPE: CENTRAL WAREHOUSE MANAGER")
              : isStoreManagerOnly
              ? (isAmharic ? "የሚና ወሰን፡ ስቶር ማናጀር (የተፈቀዱ የሳይት ስቶር ስራዎች ብቻ)" : "ROLE SCOPE: STORE MANAGER (AUTHORIZED SITE OPERATIONS ONLY)")
              : (isAmharic ? "የሚና ወሰን፡ ሳይት ማኔጀር (የሳይት ስቶር ስራዎች)" : "ROLE SCOPE: ASSIGNED SITE MANAGER (SITE STORE OPERATIONS)")}
          </span>
          <span className="text-[9px] text-slate-400">
            {isSuperAdminOrHQ
              ? (isAmharic ? "ሱፐር አድሚን፡ ሁሉንም የሲስተሙን ክፍሎች ያለ ገደብ ማየት ይችላሉ" : "Super Admin Unrestricted Full System Visibility")
              : (isAmharic
                  ? "በሚና የተለየ የUI፣ የራውት እና የFirestore ደህንነት"
                  : "Strict UI + Route + Firestore RBAC Enforcement Active")}
          </span>
        </div>
      </div>
      )}

      {/* ROUTE PROTECTION ALERT IF UNAUTHORIZED ROUTE ATTEMPTED */}
      {unauthorizedRouteAttempt && (
        <div className="bg-rose-950/90 border-2 border-rose-500 rounded-2xl p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-black uppercase tracking-widest text-rose-300">
              ACCESS DENIED — PROTECTED ERP ROUTE GUARD
            </div>
            <p className="text-xs text-rose-200 font-mono">
              Unauthorized route attempt blocked: <span className="font-bold text-white">{unauthorizedRouteAttempt}</span>. Your role ({currentUserRole}) is strictly isolated and has been redirected to your authorized dashboard.
            </p>
          </div>
          <button
            onClick={() => setUnauthorizedRouteAttempt(null)}
            className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-black uppercase cursor-pointer shrink-0"
          >
            Acknowledge & Continue
          </button>
        </div>
      )}

      {/* HEADER SECTION */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center border-b border-slate-800 pb-6 gap-4">
        <div className="flex items-center space-x-3">
          <div className={`p-3 rounded-2xl shadow-lg text-white ${appMode === "warehouse_manager" ? "bg-amber-600 shadow-amber-500/20" : "bg-emerald-600 shadow-emerald-500/20"}`}>
            {appMode === "warehouse_manager" ? <Building2 size={26} className="animate-pulse" /> : <Store size={26} className="animate-pulse" />}
          </div>
          <div>
            <h1 className="text-2xl font-black tracking-tight text-white">{t("title")}</h1>
            <p className="text-xs text-slate-400 mt-1">{t("subtitle")}</p>
          </div>
        </div>

        {/* Role-Specific Quick Actions */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="bg-slate-950 px-3 py-1.5 rounded-xl border border-slate-800 flex items-center space-x-2">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
            <span className="text-[10px] font-mono font-bold text-slate-300 uppercase">
              {appMode === "warehouse_manager"
                ? (isAmharic ? "ማዕከላዊ መጋዘን እና ፋየርቤዝ ተገናኝቷል" : "Central Warehouse & Firestore Synced")
                : (isAmharic ? "የሳይት ስቶር እና ፋየርቤዝ ተገናኝቷል" : "Assigned Site Store & Firestore Synced")}
            </span>
          </div>

          {appMode === "warehouse_manager" ? (
            <>
              <button
                onClick={() => setShowReceiveModal(true)}
                className="px-3.5 py-2 bg-emerald-600 text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center space-x-2 shadow-md hover:opacity-95 transition cursor-pointer"
              >
                <Plus size={14} />
                <span>{isAmharic ? "እቃ መቀበያ (GRN)" : "Goods Receiving (GRN)"}</span>
              </button>
              <button
                onClick={() => setShowRegisterWarehouseModal(true)}
                className="px-3.5 py-2 bg-amber-600 text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center space-x-2 shadow-md hover:opacity-95 transition cursor-pointer"
              >
                <Building2 size={14} />
                <span>{isAmharic ? "+ አዲስ መጋዘን" : "+ Register Warehouse"}</span>
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => setShowReceiveModal(true)}
                className="px-3.5 py-2 bg-emerald-600 text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center space-x-2 shadow-md hover:opacity-95 transition cursor-pointer"
              >
                <Plus size={14} />
                <span>{isAmharic ? "ከመጋዘን እቃ ተቀበል" : "Receive from Warehouse"}</span>
              </button>
              <button
                onClick={() => setShowIssueModal(true)}
                className="px-3.5 py-2 bg-amber-600 text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center space-x-2 shadow-md hover:opacity-95 transition cursor-pointer"
              >
                <ArrowRightLeft size={14} />
                <span>{isAmharic ? "ለቡድን እቃ አስረክብ (Issue)" : "Issue to Team/Gang"}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* CENTRAL WAREHOUSE SPECIALIZED SUMMARY BANNER */}
      {appMode === "warehouse_manager" && (
        <div className="bg-gradient-to-r from-amber-950/60 via-slate-950 to-amber-950/60 p-5 rounded-2xl border border-amber-500/30 space-y-3">
          <div className="flex justify-between items-center border-b border-amber-500/20 pb-2">
            <div className="flex items-center space-x-2 text-amber-400">
              <Building2 size={18} />
              <span className="text-xs font-black uppercase tracking-wider">
                {isAmharic ? "የማዕከላዊ መጋዘን አስተዳደር ማጠቃለያ (Central Warehouse Logistics)" : "Central Warehouse Logistics & Fleet Control"}
              </span>
            </div>
            <span className="text-[10px] font-mono text-emerald-400 bg-emerald-950 px-2 py-0.5 rounded border border-emerald-800">
              {isAmharic ? "ማዕከላዊ መጋዘን፡ ንቁ" : "MAIN WAREHOUSE HUB ACTIVE"}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            <div className="bg-slate-900/90 p-3 rounded-xl border border-slate-800">
              <span className="text-[10px] text-slate-400 block uppercase font-mono">{isAmharic ? "የማዕከላዊ እቃዎች ክምችት" : "Central Yard Stock"}</span>
              <span className="text-lg font-black text-amber-400 font-mono">{formatNumber(totalMaterialStockSum)} Units</span>
            </div>
            <div className="bg-slate-900/90 p-3 rounded-xl border border-slate-800">
              <span className="text-[10px] text-slate-400 block uppercase font-mono">{isAmharic ? "ንቁ የጭነት መኪኖች" : "Dispatch Trucks"}</span>
              <span className="text-lg font-black text-emerald-400 font-mono">{truckFleets.length || activeWarehouseSnapshot?.transports.length || 0} Fleets</span>
            </div>
            <div className="bg-slate-900/90 p-3 rounded-xl border border-slate-800">
              <span className="text-[10px] text-slate-400 block uppercase font-mono">{isAmharic ? "የአቅራቢዎች ደረሰኝ" : "Supplier Deliveries"}</span>
              <span className="text-lg font-black text-cyan-400 font-mono">{unifiedReceivingReports.length} Shipments</span>
            </div>
            <div className="bg-slate-900/90 p-3 rounded-xl border border-slate-800">
              <span className="text-[10px] text-slate-400 block uppercase font-mono">{isAmharic ? "የሳይቶች ማስተላለፊያ" : "Inter-Site Transfers"}</span>
              <span className="text-lg font-black text-indigo-400 font-mono">{interSiteTransfers.length + (activeWarehouseSnapshot?.fatovs.length || 0)} Vouchers</span>
            </div>
          </div>
        </div>
      )}

      {/* STRICTLY ROLE-FILTERED TOP NAVIGATION (EMBEDDED CATEGORY OR STANDALONE) */}
      <div className="flex flex-wrap border-b border-slate-800 gap-1 overflow-x-auto pb-1">
        {(embeddedMode && mode === "warehouse"
          ? [
              { id: "warehouse-dashboard", label: isAmharic ? "መጋዘን ዳሽቦርድ እና ትራንስፖርት" : "Warehouse Fleet & Depots", icon: Building2 },
              { id: "receiving", label: isAmharic ? "እቃ መቀበያ (GRN)" : "Goods Receiving (GRN)", icon: Truck },
              { id: "issue", label: isAmharic ? "ከዋና መጋዘን ወጪ" : "Main Warehouse Issue", icon: ArrowRightLeft },
              { id: "morning-requisitions", label: isAmharic ? "ለቡድን/ጋንግ እቃ ወጪ" : "Issue to Team/Gang", icon: FileText },
              { id: "evening-returns", label: isAmharic ? "የማታ ተመላሽ" : "Evening Dismantling Returns", icon: RotateCcw },
              { id: "daily-auto-reports", label: isAmharic ? "የእለት ፍጆታ እና ሪፖርት" : "Daily Consumption & Site Reports", icon: BarChart3 },
              { id: "audit", label: isAmharic ? "የክምችት ኦዲት እና ግምት" : "Inventory Audit & Valuation", icon: ClipboardList },
              { id: "formwork-tracking", label: isAmharic ? "ፎርምወርክ GPS እና ዞኖች" : "Formwork GPS & Zones", icon: Package },
              { id: "site-panel-breakdown", label: isAmharic ? "የሳይቶች ድልድል" : "Site Allocation & Formwork", icon: Box },
              { id: "inventory", label: isAmharic ? "ማዕከላዊ ክምችት" : "Central Inventory & Master", icon: Box },
              { id: "qr-barcode", label: isAmharic ? "QR / Barcode" : "QR & Barcode", icon: QrCode },
              { id: "integrations", label: isAmharic ? "ERP ማመሳሰያ" : "ERP Sync", icon: RefreshCw },
              { id: "ai-analytics", label: isAmharic ? "AI ትንበያ" : "AI Analytics", icon: Cpu },
              { id: "architecture-command", label: isAmharic ? "የመጋዘን አርክቴክቸር" : "Warehouse RBAC Command", icon: ShieldCheck }
            ]
          : embeddedMode && embeddedCategory === "warehouse_fleet_formwork"
          ? [
              { id: "warehouse-dashboard", label: isAmharic ? "መጋዘን ዳሽቦርድ እና ትራንስፖርት" : "Warehouse Fleet & Depots", icon: Building2 },
              { id: "site-panel-breakdown", label: isAmharic ? "የሳይቶች ድልድል (Site Allocation)" : "Site Allocation & Formwork", icon: Box },
              { id: "formwork-tracking", label: isAmharic ? "ፎርምወርክ መከታተያ" : "Formwork GPS & Zones", icon: Package },
              { id: "qr-barcode", label: isAmharic ? "QR / Barcode" : "QR & Barcode", icon: QrCode },
              { id: "architecture-command", label: isAmharic ? "የመጋዘን አርክቴክቸር" : "Warehouse RBAC Command", icon: ShieldCheck }
            ]
          : embeddedMode && embeddedCategory === "store_field_operations"
          ? (isStoreManagerOnly
              ? [
                  { id: "requests", label: isAmharic ? "ከመጋዘን እቃ መጠየቂያ" : "Request Items from Warehouse", icon: FileText },
                  { id: "morning-requisitions", label: isAmharic ? "የጠዋት እቃ ወጪ (Team Issue)" : "Morning Requisitions", icon: FileText },
                  { id: "evening-returns", label: isAmharic ? "የማታ መመለሻ (Evening Returns)" : "Evening Dismantling Returns", icon: RotateCcw },
                  { id: "daily-auto-reports", label: isAmharic ? "የእለት ፍጆታ እና ሪፖርት" : "Daily Consumption & Reports", icon: BarChart3 },
                  { id: "dashboard", label: isAmharic ? "የሳይት ስቶር ዳሽቦርድ" : "Site Store Dashboard", icon: Layers },
                  { id: "receiving", label: isAmharic ? "ከመጋዘን እቃ መቀበያ" : "Receive Materials", icon: Truck },
                  { id: "issue", label: isAmharic ? "ወጪ መዝገብ (Issue Log)" : "Site Issue Vouchers", icon: ArrowRightLeft },
                  { id: "returns", label: isAmharic ? "የተመለሱ እቃዎች" : "Site Returns", icon: RotateCcw },
                  { id: "qr-barcode", label: isAmharic ? "QR / Barcode" : "QR & Barcode", icon: QrCode }
                ]
              : [
                  { id: "requests", label: isAmharic ? "ከመጋዘን እቃ መጠየቂያ" : "Request Items from Warehouse", icon: FileText },
                  { id: "morning-requisitions", label: isAmharic ? "የጠዋት እቃ ወጪ (Team Issue)" : "Morning Requisitions", icon: FileText },
                  { id: "evening-returns", label: isAmharic ? "የማታ መመለሻ (Evening Returns)" : "Evening Dismantling Returns", icon: RotateCcw },
                  { id: "daily-auto-reports", label: isAmharic ? "የእለት ፍጆታ እና ሪፖርት" : "Daily Consumption & Reports", icon: BarChart3 },
                  { id: "dashboard", label: isAmharic ? "የሳይት ስቶር ዳሽቦርድ" : "Site Store Dashboard", icon: Layers },
                  { id: "receiving", label: isAmharic ? "ከመጋዘን እቃ መቀበያ" : "Receive Materials", icon: Truck },
                  { id: "issue", label: isAmharic ? "ወጪ መዝገብ (Issue Log)" : "Site Issue Vouchers", icon: ArrowRightLeft },
                  { id: "returns", label: isAmharic ? "የተመለሱ እቃዎች" : "Site Returns", icon: RotateCcw },
                  { id: "qr-barcode", label: isAmharic ? "QR / Barcode" : "QR & Barcode", icon: QrCode },
                  { id: "architecture-command", label: isAmharic ? "የሳይት ስቶር ሞጁሎች" : "Site Store RBAC Hub", icon: ShieldCheck }
                ])
          : isStoreManagerOnly
          ? [
              { id: "requests", label: isAmharic ? "ከመጋዘን እቃ መጠየቂያ" : "Request Items from Warehouse", icon: FileText },
              { id: "morning-requisitions", label: isAmharic ? "የጠዋት እቃ ወጪ (Team Issue)" : "Issue to Team/Gang", icon: FileText },
              { id: "evening-returns", label: isAmharic ? "የማታ መመለሻ" : "Evening Dismantling Returns", icon: RotateCcw },
              { id: "daily-auto-reports", label: isAmharic ? "የእለት ፍጆታ እና ሪፖርት" : "Daily Consumption & Site Reports", icon: BarChart3 },
              { id: "dashboard", label: isAmharic ? "የሳይት ስቶር ዳሽቦርድ" : "Site Store Dashboard", icon: Layers },
              { id: "receiving", label: isAmharic ? "ከመጋዘን እቃ መቀበያ" : "Receive Materials", icon: Truck },
              { id: "issue", label: isAmharic ? "ወጪ መዝገብ (Issue Log)" : "Site Issue Vouchers", icon: ArrowRightLeft },
              { id: "returns", label: isAmharic ? "የተመለሱ እቃዎች" : "Site Returns", icon: RotateCcw },
              { id: "qr-barcode", label: isAmharic ? "QR / Barcode" : "QR & Barcode", icon: QrCode },
              { id: "notifications", label: isAmharic ? "ማስጠንቀቂያዎች" : "Notifications", icon: Bell }
            ]
          : isSuperAdminOrHQ
          ? [
              { id: "architecture-command", label: isAmharic ? "ሁሉም ሞጁሎች (17 መጋዘን + 13 ሳይት ስቶር)" : "All Modules (17 Warehouse + 13 Site Store)", icon: ShieldCheck },
              { id: "warehouse-dashboard", label: isAmharic ? "መጋዘን ዳሽቦርድ እና ትራንስፖርት" : "Warehouse Fleet & Depots", icon: Building2 },
              { id: "dashboard", label: isAmharic ? "የሳይት ስቶር ዳሽቦርድ" : "Site Store Dashboard", icon: Layers },
              { id: "site-panel-breakdown", label: isAmharic ? "የሳይቶች ድልድል (Site Allocation)" : "Site Allocation & Formwork", icon: Box },
              { id: "morning-requisitions", label: isAmharic ? "የጠዋት እቃ ወጪ (Team Issue)" : "Morning Requisitions", icon: FileText },
              { id: "evening-returns", label: isAmharic ? "የማታ መመለሻ (Evening Returns)" : "Evening Dismantling Returns", icon: RotateCcw },
              { id: "daily-auto-reports", label: isAmharic ? "የእለት ፍጆታ እና ሪፖርት" : "Daily Site Reports (HQ Sync)", icon: BarChart3 },
              { id: "receiving", label: isAmharic ? "እቃ መቀበያ (GRN / Receiving)" : "Receiving & GRN", icon: Truck },
              { id: "issue", label: isAmharic ? "እቃ ወጪ (Issue)" : "Material Issue", icon: ArrowRightLeft },
              { id: "returns", label: isAmharic ? "የተመለሱ እቃዎች (Returns)" : "Material Returns", icon: RotateCcw },
              { id: "formwork-tracking", label: isAmharic ? "ፎርምወርክ መከታተያ" : "Formwork GPS & Zones", icon: Package },
              { id: "inventory", label: isAmharic ? "ክምችት ዝርዝር (Inventory)" : "Master & Site Inventory", icon: Box },
              { id: "audit", label: isAmharic ? "የስቶር ኦዲትና ቆጠራ" : "Audit & Stock Count", icon: ClipboardList },
              { id: "requests", label: isAmharic ? "የእቃ ጥያቄና ማፅደቂያ" : "Material Requests", icon: FileText },
              { id: "qr-barcode", label: isAmharic ? "QR / Barcode" : "QR & Barcode", icon: QrCode },
              { id: "notifications", label: isAmharic ? "ማስጠንቀቂያዎች" : "Notifications", icon: Bell },
              { id: "reports", label: isAmharic ? "ሪፖርቶች" : "Reports", icon: BarChart3 },
              { id: "ai-analytics", label: isAmharic ? "AI ትንበያ" : "AI Analytics", icon: Cpu },
              { id: "role-access", label: isAmharic ? "የፈቃድ ደረጃዎች" : "Security & RBAC", icon: ShieldCheck },
              { id: "integrations", label: isAmharic ? "የስርዓት ትስስር" : "ERP Sync", icon: RefreshCw }
            ]
          : appMode === "warehouse_manager"
          ? [
              { id: "architecture-command", label: isAmharic ? "17 የመጋዘን ሞጁሎች (Command Hub)" : "17 Warehouse Modules & Navigation", icon: ShieldCheck },
              { id: "warehouse-dashboard", label: isAmharic ? "መጋዘን ዳሽቦርድ እና ትራንስፖርት" : "Warehouse Fleet & Depots", icon: Building2 },
              { id: "site-panel-breakdown", label: isAmharic ? "የሳይቶች ድልድል (Site Allocation)" : "Site Allocation & Formwork", icon: Box },
              { id: "receiving", label: isAmharic ? "እቃ መቀበያ (GRN)" : "Goods Receiving (GRN)", icon: Truck },
              { id: "inventory", label: isAmharic ? "ማዕከላዊ ክምችት (Central Inventory)" : "Central Inventory & Master", icon: Box },
              { id: "requests", label: isAmharic ? "የእቃ ጥያቄ ግምገማ (Approve/Issue)" : "Material Request Review", icon: FileText },
              { id: "issue", label: isAmharic ? "ከዋና መጋዘን ወጪ (Main Issue)" : "Main Warehouse Issue", icon: ArrowRightLeft },
              { id: "returns", label: isAmharic ? "የተመለሱ እቃዎች ማረጋገጫ" : "Return Verification", icon: RotateCcw },
              { id: "formwork-tracking", label: isAmharic ? "የአሉሚኒየም ፎርምወርክ መዝገብ" : "Formwork Master Registry", icon: Package },
              { id: "audit", label: isAmharic ? "የክምችት ኦዲት (Inventory Audit)" : "Inventory Audit & Valuation", icon: ClipboardList },
              { id: "qr-barcode", label: isAmharic ? "QR / Barcode" : "QR & Barcode", icon: QrCode },
              { id: "reports", label: isAmharic ? "የመጋዘን ሪፖርቶች" : "Warehouse Reports", icon: BarChart3 },
              { id: "notifications", label: isAmharic ? "ማስጠንቀቂያዎች" : "Notifications", icon: Bell },
              { id: "role-access", label: isAmharic ? "የፈቃድ ደረጃዎች" : "Security & RBAC", icon: ShieldCheck }
            ]
          : [
              { id: "architecture-command", label: isAmharic ? "13 የሳይት ስቶር ሞጁሎች (Site Hub)" : "13 Site Store Modules & Navigation", icon: ShieldCheck },
              { id: "dashboard", label: isAmharic ? "የሳይት ስቶር ዳሽቦርድ" : "Site Store Dashboard", icon: Layers },
              { id: "inventory", label: isAmharic ? "የሳይት ክምችት (Site Stock)" : "Site Stock", icon: Box },
              { id: "requests", label: isAmharic ? "የእቃ ጥያቄ (Material Request)" : "Material Requests", icon: FileText },
              { id: "receiving", label: isAmharic ? "ከመጋዘን እቃ መቀበያ" : "Receive Materials", icon: Truck },
              { id: "morning-requisitions", label: isAmharic ? "የጠዋት እቃ ወጪ (Team Issue)" : "Issue to Team/Gang", icon: FileText },
              { id: "issue", label: isAmharic ? "ወጪ መዝገብ (Issue Log)" : "Site Issue Vouchers", icon: ArrowRightLeft },
              { id: "evening-returns", label: isAmharic ? "የማታ መመለሻ (Good/Damaged/Missing)" : "Evening Dismantling Returns", icon: RotateCcw },
              { id: "returns", label: isAmharic ? "የተመለሱ እቃዎች" : "Site Returns", icon: RotateCcw },
              { id: "daily-auto-reports", label: isAmharic ? "የእለት ፍጆታ እና ሪፖርት" : "Daily Consumption & Site Reports", icon: BarChart3 },
              { id: "audit", label: isAmharic ? "የሳይት ቆጠራ (Stock Count)" : "Site Stock Count", icon: ClipboardList },
              { id: "qr-barcode", label: isAmharic ? "QR / Barcode" : "QR & Barcode", icon: QrCode },
              { id: "notifications", label: isAmharic ? "ማስጠንቀቂያዎች" : "Notifications", icon: Bell },
              { id: "role-access", label: isAmharic ? "የፈቃድ ደረጃዎች" : "Security & RBAC", icon: ShieldCheck }
            ]
        ).map(tab => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`px-3 py-2 flex items-center space-x-1.5 text-[11px] font-extrabold uppercase tracking-wider rounded-t-xl transition cursor-pointer whitespace-nowrap ${
                active
                  ? appMode === "warehouse_manager"
                    ? "bg-amber-600 text-white shadow-lg shadow-amber-600/20"
                    : "bg-emerald-600 text-white shadow-lg shadow-emerald-600/20"
                  : "text-slate-400 hover:text-white hover:bg-slate-800/50"
              }`}
            >
              <Icon size={14} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* VIEWPORT ROUTER */}
      <div className="transition-all duration-300">

        {/* ROLE-SEPARATED ARCHITECTURE COMMAND WORKSPACE (17 WAREHOUSE MODULES vs 13 SITE STORE MODULES) */}
        {activeTab === "architecture-command" && (
          <WarehouseStoreRoleArchitecturePanel
            isAmharic={isAmharic}
            appMode={appMode}
            currentUserRole={currentUserRole}
            currentUserProfile={currentUserProfile}
            storeItems={storeItems}
            setStoreItems={setStoreItems}
            materialRequests={materialRequests}
            setMaterialRequests={setMaterialRequests}
            interSiteTransfers={interSiteTransfers}
            setInterSiteTransfers={setInterSiteTransfers}
            issueRecords={issueRecords}
            setIssueRecords={setIssueRecords}
            returnRecords={returnRecords}
            setReturnRecords={setReturnRecords}
            registeredSitesList={registeredSitesList}
            registeredWarehousesList={registeredWarehousesList}
            currentUserName={
              currentUserProfile?.displayName ||
              (appMode === "warehouse_manager"
                ? assignedWarehouseManager || "Central Warehouse Manager"
                : "Site Manager (Bole Tower A)")
            }
            assignedSiteName="Bole Tower A — Site Store 01"
            onLogAction={onLogAction}
            onCreateNotification={onCreateNotification}
          />
        )}

        {/* 0. WAREHOUSE MANAGER DASHBOARD */}
        {activeTab === "warehouse-dashboard" && (
          <div className="space-y-6 animate-fadeIn">
            {/* TOP ACTIONS & SEARCH FILTER BAR */}
            <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                {/* Search & Category Filter */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative min-w-[240px]">
                    <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
                    <input
                      type="text"
                      placeholder={isAmharic ? "በሰሌዳ ቁጥር፣ እቃ ወይም ሳይት ፈልግ..." : "Search truck plate, material, PO or site..."}
                      value={warehouseSearch}
                      onChange={(e) => setWarehouseSearch(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 text-white rounded-xl pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:border-amber-500 font-mono"
                    />
                  </div>

                  <div className="flex bg-slate-900 p-1 rounded-xl border border-slate-800 text-[11px] font-bold">
                    <button
                      onClick={() => setWarehouseTabFilter("all")}
                      className={`px-3 py-1 rounded-lg transition cursor-pointer ${
                        warehouseTabFilter === "all" ? "bg-amber-500 text-slate-950" : "text-slate-400 hover:text-white"
                      }`}
                    >
                      {isAmharic ? "ሁሉንም አሳይ" : "All Overview"}
                    </button>
                    <button
                      onClick={() => setWarehouseTabFilter("fleets")}
                      className={`px-3 py-1 rounded-lg transition cursor-pointer ${
                        warehouseTabFilter === "fleets" ? "bg-amber-500 text-slate-950" : "text-slate-400 hover:text-white"
                      }`}
                    >
                      {isAmharic ? "የጭነት መኪኖች" : "Truck Fleets"}
                    </button>
                    <button
                      onClick={() => setWarehouseTabFilter("transfers")}
                      className={`px-3 py-1 rounded-lg transition cursor-pointer ${
                        warehouseTabFilter === "transfers" ? "bg-amber-500 text-slate-950" : "text-slate-400 hover:text-white"
                      }`}
                    >
                      {isAmharic ? "የሳይቶች ማስተላለፊያ" : "Inter-Site Transfers"}
                    </button>
                    <button
                      onClick={() => setWarehouseTabFilter("suppliers")}
                      className={`px-3 py-1 rounded-lg transition cursor-pointer ${
                        warehouseTabFilter === "suppliers" ? "bg-amber-500 text-slate-950" : "text-slate-400 hover:text-white"
                      }`}
                    >
                      {isAmharic ? "የአቅራቢዎች ደረሰኝ" : "Supplier Schedules"}
                    </button>
                    <button
                      onClick={() => setWarehouseTabFilter("warehouses")}
                      className={`px-3 py-1 rounded-lg transition cursor-pointer ${
                        warehouseTabFilter === "warehouses" ? "bg-amber-500 text-slate-950" : "text-slate-400 hover:text-white"
                      }`}
                    >
                      {isAmharic ? "መጋዘኖች" : "Warehouses"}
                    </button>
                  </div>
                </div>

                {/* Quick Action Buttons */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => setShowRegisterWarehouseModal(true)}
                    className="px-3 py-1.5 bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center space-x-1.5 cursor-pointer shadow-lg transition"
                  >
                    <Plus size={14} />
                    <span>{isAmharic ? "+ አዲስ መጋዘን መመዝገቢያ" : "+ Register Warehouse"}</span>
                  </button>

                  <button
                    onClick={() => setShowNewStockModal(true)}
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center space-x-1.5 cursor-pointer shadow-lg transition"
                  >
                    <Plus size={14} />
                    <span>{isAmharic ? "+ አዲስ ስቶክ መመዝገቢያ" : "+ Register Stock"}</span>
                  </button>

                  <button
                    onClick={() => setShowRegisterPanelModal(true)}
                    className="px-3 py-1.5 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center space-x-1.5 cursor-pointer shadow-lg transition"
                  >
                    <Plus size={14} />
                    <span>{isAmharic ? "+ አዲስ ፓነል መመዝገቢያ" : "+ Register Panel"}</span>
                  </button>

                  <button
                    onClick={() => setShowRegisterSiteModal(true)}
                    className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center space-x-1.5 cursor-pointer shadow-lg transition"
                  >
                    <Plus size={14} />
                    <span>{isAmharic ? "+ አዲስ ሳይት ስቶር መመዝገቢያ" : "+ Register Site Store"}</span>
                  </button>

                  <button
                    onClick={() => setShowDispatchTruckModal(true)}
                    className="px-3 py-1.5 bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center space-x-1.5 cursor-pointer shadow-lg transition"
                  >
                    <Truck size={14} />
                    <span>{isAmharic ? "መኪና ላክ" : "Dispatch Truck"}</span>
                  </button>

                  <button
                    onClick={() => setShowNewTransferModal(true)}
                    className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center space-x-1.5 cursor-pointer shadow-lg transition"
                  >
                    <ArrowRightLeft size={14} />
                    <span>{isAmharic ? "አዲስ ማስተላለፊያ" : "New Inter-Site Transfer"}</span>
                  </button>

                  <button
                    onClick={() => setShowNewSupplierModal(true)}
                    className="px-3 py-1.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center space-x-1.5 cursor-pointer shadow-lg transition"
                  >
                    <Calendar size={14} />
                    <span>{isAmharic ? "የአቅራቢ ቀጠሮ" : "Schedule Supplier Delivery"}</span>
                  </button>

                  <button
                    onClick={handleSimulateFleetMovement}
                    className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-amber-400 rounded-xl text-xs font-bold flex items-center space-x-1.5 border border-slate-700 cursor-pointer transition"
                  >
                    <Radio size={14} className="animate-pulse text-emerald-400" />
                    <span>{isAmharic ? "የGPS ቦታ ማደስ" : "Simulate GPS Movement"}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* SECTION 1: TRUCK FLEET REAL-TIME TRACKING */}
            {(warehouseTabFilter === "all" || warehouseTabFilter === "fleets") && (
              <div className="space-y-4">
                <div className="flex justify-between items-center border-b border-slate-800 pb-2">
                  <h2 className="text-sm font-black uppercase text-amber-400 flex items-center space-x-2">
                    <Truck size={18} />
                    <span>{isAmharic ? "የጭነት መኪኖች የቀጥታ መከታተያ (Real-Time Truck Fleet Logistics)" : "Truck Fleet GPS Live Dispatch & Route Tracker"}</span>
                  </h2>
                  <span className="text-[10px] font-mono text-slate-400">{truckFleets.length} Fleets Active</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  {truckFleets
                    .filter(t => 
                      warehouseSearch === "" ||
                      t.truckPlate.toLowerCase().includes(warehouseSearch.toLowerCase()) ||
                      t.driverName.toLowerCase().includes(warehouseSearch.toLowerCase()) ||
                      t.cargoType.toLowerCase().includes(warehouseSearch.toLowerCase()) ||
                      t.destination.toLowerCase().includes(warehouseSearch.toLowerCase())
                    )
                    .map(truck => (
                      <div key={truck.id} className="bg-slate-950 p-4 rounded-2xl border border-slate-800 space-y-3 flex flex-col justify-between">
                        <div>
                          <div className="flex justify-between items-start">
                            <div>
                              <span className="text-xs font-black text-white font-mono flex items-center gap-1.5">
                                <Truck size={14} className="text-amber-400" />
                                {truck.truckPlate}
                              </span>
                              <span className="text-[10px] text-slate-400 block font-mono mt-0.5">{truck.driverName}</span>
                            </div>
                            <span className={`px-2 py-0.5 rounded text-[9px] font-black font-mono border ${
                              truck.status === "En Route" ? "bg-amber-950 text-amber-300 border-amber-800 animate-pulse" :
                              truck.status === "At Gate" ? "bg-emerald-950 text-emerald-300 border-emerald-800" :
                              truck.status === "Delivered" ? "bg-blue-950 text-blue-300 border-blue-800" :
                              "bg-slate-800 text-slate-300 border-slate-700"
                            }`}>
                              {truck.status}
                            </span>
                          </div>

                          <div className="mt-3 bg-slate-900 p-2.5 rounded-xl border border-slate-800/80 space-y-1.5 text-[10px]">
                            <div className="flex justify-between text-slate-300 font-mono">
                              <span className="text-slate-500">Cargo:</span>
                              <span className="font-bold text-slate-200 truncate max-w-[150px]">{truck.cargoType}</span>
                            </div>
                            <div className="flex justify-between text-slate-300 font-mono">
                              <span className="text-slate-500">Destination:</span>
                              <span className="font-bold text-amber-400 truncate max-w-[150px]">{truck.destination}</span>
                            </div>
                            <div className="flex justify-between text-slate-300 font-mono">
                              <span className="text-slate-500">ETA / Speed:</span>
                              <span className="font-bold text-emerald-400">{truck.eta} ({truck.speedKmH} km/h)</span>
                            </div>
                            <div className="flex justify-between text-slate-300 font-mono text-[9px]">
                              <span className="text-slate-500">Gate Pass:</span>
                              <span className="text-slate-400">{truck.gatePassId}</span>
                            </div>
                          </div>

                          {/* Progress Bar */}
                          <div className="mt-3 space-y-1">
                            <div className="flex justify-between text-[9px] font-mono text-slate-400">
                              <span>Route Progress</span>
                              <span className="font-bold text-amber-400">{truck.routeProgress}%</span>
                            </div>
                            <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
                              <div 
                                className="bg-gradient-to-r from-amber-500 to-emerald-400 h-full transition-all duration-500" 
                                style={{ width: `${truck.routeProgress}%` }}
                              />
                            </div>
                          </div>
                        </div>

                        {/* Truck Actions */}
                        <div className="pt-2 border-t border-slate-900 flex items-center justify-between gap-1.5">
                          <a
                            href={`tel:${truck.driverPhone}`}
                            className="px-2 py-1 bg-slate-900 hover:bg-slate-800 text-slate-300 rounded text-[10px] font-mono flex items-center gap-1 border border-slate-800"
                          >
                            <Phone size={10} />
                            <span>Call</span>
                          </a>

                          {truck.status === "En Route" && (
                            <button
                              onClick={() => handleMarkTruckAtGate(truck.id)}
                              className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-[10px] font-black uppercase cursor-pointer transition"
                            >
                              Arrived Gate
                            </button>
                          )}

                          {truck.status === "At Gate" && (
                            <button
                              onClick={() => handleMarkTruckDelivered(truck.id)}
                              className="px-2.5 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded text-[10px] font-black uppercase cursor-pointer transition"
                            >
                              Confirm Offloaded
                            </button>
                          )}

                          {truck.status === "Delivered" && (
                            <span className="text-[9px] font-mono text-emerald-400 flex items-center gap-1">
                              <CheckCircle2 size={12} /> Complete
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {/* SECTION 2: INTER-SITE MATERIAL TRANSFERS */}
            {(warehouseTabFilter === "all" || warehouseTabFilter === "transfers") && (
              <div className="space-y-4">
                <div className="flex justify-between items-center border-b border-slate-800 pb-2">
                  <h2 className="text-sm font-black uppercase text-indigo-400 flex items-center space-x-2">
                    <ArrowRightLeft size={18} />
                    <span>{isAmharic ? "የሳይቶች የእቃዎች ማስተላለፊያ ቫውቸሮች (Inter-Site Material Transfer Log)" : "Inter-Site Material Transfer Vouchers"}</span>
                  </h2>
                  <span className="text-[10px] font-mono text-slate-400">{interSiteTransfers.length} Active Vouchers</span>
                </div>

                <div className="bg-slate-950 rounded-2xl border border-slate-800 overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-900 text-[10px] font-black uppercase text-slate-400 border-b border-slate-800 font-mono">
                          <th className="p-3">Voucher No</th>
                          <th className="p-3">Source Site</th>
                          <th className="p-3">Destination Site</th>
                          <th className="p-3">Material & Quantity</th>
                          <th className="p-3">Carrier / Truck</th>
                          <th className="p-3">Transfer Date</th>
                          <th className="p-3">Status</th>
                          <th className="p-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800 text-xs font-mono">
                        {interSiteTransfers
                          .filter(trf => 
                            warehouseSearch === "" ||
                            trf.voucherNo.toLowerCase().includes(warehouseSearch.toLowerCase()) ||
                            trf.materialName.toLowerCase().includes(warehouseSearch.toLowerCase()) ||
                            trf.destinationSite.toLowerCase().includes(warehouseSearch.toLowerCase()) ||
                            trf.sourceSite.toLowerCase().includes(warehouseSearch.toLowerCase())
                          )
                          .map(trf => (
                            <tr key={trf.id} className="hover:bg-slate-900/50 transition">
                              <td className="p-3 text-white font-bold">{trf.voucherNo}</td>
                              <td className="p-3 text-slate-300">{trf.sourceSite}</td>
                              <td className="p-3 text-amber-400 font-bold">{trf.destinationSite}</td>
                              <td className="p-3 text-emerald-400 font-bold">
                                {trf.quantity} {trf.unit} - <span className="text-slate-300 font-normal">{trf.materialName}</span>
                              </td>
                              <td className="p-3 text-slate-300">
                                {trf.driverName} <span className="text-slate-500 font-bold">({trf.truckPlate})</span>
                              </td>
                              <td className="p-3 text-slate-400 text-[10px]">{trf.transferDate}</td>
                              <td className="p-3">
                                <span className={`px-2 py-0.5 rounded text-[9px] font-bold border ${
                                  trf.status === "In Transit" ? "bg-amber-950 text-amber-300 border-amber-800" :
                                  trf.status === "Verified & Received" ? "bg-emerald-950 text-emerald-300 border-emerald-800" :
                                  trf.status === "Dispatched" ? "bg-cyan-950 text-cyan-300 border-cyan-800" :
                                  "bg-slate-800 text-slate-300 border-slate-700"
                                }`}>
                                  {trf.status}
                                </span>
                              </td>
                              <td className="p-3 text-right">
                                {trf.status === "Pending Approval" && (
                                  <button
                                    onClick={() => handleApproveTransferVoucher(trf.id)}
                                    className="px-2.5 py-1 bg-amber-600 hover:bg-amber-500 text-white rounded text-[10px] font-black uppercase cursor-pointer"
                                  >
                                    Approve
                                  </button>
                                )}
                                {trf.status === "In Transit" && (
                                  <button
                                    onClick={() => handleConfirmTransferReceived(trf.id)}
                                    className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-[10px] font-black uppercase cursor-pointer"
                                  >
                                    Verify Received
                                  </button>
                                )}
                                {trf.status === "Verified & Received" && (
                                  <span className="text-[10px] text-emerald-400 font-bold flex items-center justify-end gap-1">
                                    <Check size={12} /> Received
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* SECTION 3: SUPPLIER DELIVERY SCHEDULES */}
            {(warehouseTabFilter === "all" || warehouseTabFilter === "suppliers") && (
              <div className="space-y-4">
                <div className="flex justify-between items-center border-b border-slate-800 pb-2">
                  <h2 className="text-sm font-black uppercase text-cyan-400 flex items-center space-x-2">
                    <Calendar size={18} />
                    <span>{isAmharic ? "የአቅራቢዎች ደረሰኝ እና የእቃዎች አቅርቦት ቀጠሮ (Supplier Delivery Schedules & Intake)" : "Supplier Material Delivery Schedules"}</span>
                  </h2>
                  <span className="text-[10px] font-mono text-slate-400">{supplierSchedules.length} Shipments Listed</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {supplierSchedules
                    .filter(sup => 
                      warehouseSearch === "" ||
                      sup.poNumber.toLowerCase().includes(warehouseSearch.toLowerCase()) ||
                      sup.supplierName.toLowerCase().includes(warehouseSearch.toLowerCase()) ||
                      sup.materialName.toLowerCase().includes(warehouseSearch.toLowerCase())
                    )
                    .map(sup => (
                      <div key={sup.id} className="bg-slate-950 p-4 rounded-2xl border border-slate-800 flex flex-col justify-between space-y-3">
                        <div>
                          <div className="flex justify-between items-start">
                            <div>
                              <span className="text-xs font-black text-amber-400 font-mono">{sup.poNumber}</span>
                              <h3 className="text-sm font-extrabold text-white mt-0.5">{sup.supplierName}</h3>
                            </div>
                            <span className={`px-2 py-0.5 rounded text-[9px] font-black font-mono border ${
                              sup.status === "En Route" ? "bg-amber-950 text-amber-300 border-amber-800 animate-pulse" :
                              sup.status === "Arrived Gate" ? "bg-cyan-950 text-cyan-300 border-cyan-800" :
                              sup.status === "Inspected & Received" ? "bg-emerald-950 text-emerald-300 border-emerald-800" :
                              "bg-slate-800 text-slate-300 border-slate-700"
                            }`}>
                              {sup.status}
                            </span>
                          </div>

                          <div className="mt-3 bg-slate-900 p-2.5 rounded-xl border border-slate-800/80 grid grid-cols-2 gap-2 text-[10px] font-mono">
                            <div>
                              <span className="text-slate-500 block">Material Cargo:</span>
                              <span className="font-bold text-emerald-400">{sup.quantity} {sup.unit} {sup.materialName}</span>
                            </div>
                            <div>
                              <span className="text-slate-500 block">Expected Arrival:</span>
                              <span className="font-bold text-white">{sup.expectedArrival}</span>
                            </div>
                            <div>
                              <span className="text-slate-500 block">Delivery Bay:</span>
                              <span className="font-bold text-amber-400">{sup.deliveryBay}</span>
                            </div>
                            <div>
                              <span className="text-slate-500 block">Gate Pass Code:</span>
                              <span className="font-bold text-slate-300">{sup.gatePassCode}</span>
                            </div>
                          </div>
                        </div>

                        <div className="pt-2 border-t border-slate-900 flex items-center justify-between">
                          <span className="text-[10px] text-slate-400 font-mono">
                            Contact: {sup.contactPerson} ({sup.phone})
                          </span>

                          <div className="flex items-center space-x-2">
                            {sup.status === "Scheduled" && (
                              <button
                                onClick={() => handleMarkSupplierArrived(sup.id)}
                                className="px-3 py-1 bg-cyan-600 hover:bg-cyan-500 text-white rounded text-[10px] font-black uppercase cursor-pointer"
                              >
                                Mark Arrived
                              </button>
                            )}

                            {(sup.status === "Arrived Gate" || sup.status === "En Route") && (
                              <button
                                onClick={() => handleScanReceiveSupplierCargo(sup.id)}
                                className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-[10px] font-black uppercase cursor-pointer flex items-center gap-1"
                              >
                                <CheckCircle2 size={12} />
                                <span>Inspect & Credit Yard Stock</span>
                              </button>
                            )}

                            {sup.status === "Inspected & Received" && (
                              <span className="text-[10px] text-emerald-400 font-bold font-mono flex items-center gap-1">
                                <Check size={12} /> Credited to Central Stock
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {/* SECTION 4: REGISTERED WAREHOUSES & STORAGE DEPOTS */}
            {(warehouseTabFilter === "all" || warehouseTabFilter === "warehouses") && (
              <div className="space-y-4">
                <div className="flex justify-between items-center border-b border-slate-800 pb-2">
                  <h2 className="text-sm font-black uppercase text-amber-400 flex items-center space-x-2">
                    <Building2 size={18} />
                    <span>{isAmharic ? "የተመዘገቡ ማዕከላዊ መጋዘኖች እና የሎጅስቲክስ ዴፖዎች (Registered Central Warehouses & Logistics Hubs)" : "Registered Central Warehouses & Storage Depots"}</span>
                  </h2>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setShowRegisterWarehouseModal(true)}
                      className="px-3 py-1 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-xs font-bold uppercase flex items-center gap-1 cursor-pointer transition shadow-lg"
                    >
                      <Plus size={14} />
                      <span>{isAmharic ? "+ አዲስ መጋዘን መዝግብ" : "+ Register Warehouse"}</span>
                    </button>
                    <span className="text-[10px] font-mono text-slate-400">{registeredWarehousesList.length} Warehouses</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {registeredWarehousesList
                    .filter(wh => 
                      warehouseSearch === "" ||
                      wh.name.toLowerCase().includes(warehouseSearch.toLowerCase()) ||
                      (wh.nameAmharic && wh.nameAmharic.toLowerCase().includes(warehouseSearch.toLowerCase())) ||
                      wh.code.toLowerCase().includes(warehouseSearch.toLowerCase()) ||
                      wh.locationRegion.toLowerCase().includes(warehouseSearch.toLowerCase()) ||
                      wh.citySite.toLowerCase().includes(warehouseSearch.toLowerCase()) ||
                      wh.warehouseManager.toLowerCase().includes(warehouseSearch.toLowerCase())
                    )
                    .map(wh => {
                      const isExpanded = expandedWarehouseId === wh.id;
                      const whPanels: WarehousePanelTypeEntry[] = wh.panelTypes && wh.panelTypes.length > 0 ? wh.panelTypes : [
                        {
                          id: `PT-${wh.code}-01`,
                          warehouseId: wh.id,
                          warehouseName: wh.name,
                          panelTypeName: "Wall Panel",
                          panelCode: "WP-600-2400",
                          panelCategory: "Wall",
                          dimension: { length: 2400, width: 600, heightThickness: 65, unit: "mm", formatted: "600 × 2400 mm" },
                          condition: "Good",
                          serialMode: "Range",
                          serialPrefix: "WP",
                          serialRangeFormatted: "WP-001–WP-050",
                          individualSerialNumbers: [],
                          quantity: 50,
                          location: { section: "Section A", formattedLocation: "Section A → Rack 01 → Bay 01" },
                          status: "Available"
                        },
                        {
                          id: `PT-${wh.code}-02`,
                          warehouseId: wh.id,
                          warehouseName: wh.name,
                          panelTypeName: "Slab Panel",
                          panelCode: "SP-900-1800",
                          panelCategory: "Slab",
                          dimension: { length: 1800, width: 900, heightThickness: 65, unit: "mm", formatted: "900 × 1800 mm" },
                          condition: "Good",
                          serialMode: "Range",
                          serialPrefix: "SP",
                          serialRangeFormatted: "SP-001–SP-030",
                          individualSerialNumbers: [],
                          quantity: 30,
                          location: { section: "Section A", formattedLocation: "Section A → Rack 02 → Bay 01" },
                          status: "Available"
                        },
                        {
                          id: `PT-${wh.code}-03`,
                          warehouseId: wh.id,
                          warehouseName: wh.name,
                          panelTypeName: "Corner Panel",
                          panelCode: "CP-300-2400",
                          panelCategory: "Corner",
                          dimension: { length: 2400, width: 300, heightThickness: 65, unit: "mm", formatted: "300 × 2400 mm" },
                          condition: "Used",
                          serialMode: "Range",
                          serialPrefix: "CP",
                          serialRangeFormatted: "CP-001–CP-015",
                          individualSerialNumbers: [],
                          quantity: 15,
                          location: { section: "Section B", formattedLocation: "Section B → Rack 01 → Bin B1" },
                          status: "Available"
                        }
                      ];
                      const totalWhPanels = whPanels.reduce((sum, p) => sum + (Number(p.quantity) || 0), 0);

                      return (
                        <div key={wh.id} className={`bg-slate-950 p-4 rounded-2xl border space-y-3 flex flex-col justify-between transition ${
                          isExpanded ? "col-span-1 md:col-span-2 lg:col-span-3 border-amber-500 shadow-xl" : "border-slate-800 hover:border-amber-500/50"
                        }`}>
                          <div>
                            <div className="flex justify-between items-start">
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="px-2 py-0.5 bg-amber-950 text-amber-400 border border-amber-800 rounded text-[9px] font-mono font-bold">
                                    {wh.code}
                                  </span>
                                  <span className="text-[10px] text-slate-400 font-mono uppercase font-bold">{wh.type}</span>
                                  <span className="px-2 py-0.5 bg-emerald-950 text-emerald-300 border border-emerald-800 rounded text-[9px] font-mono font-bold">
                                    {totalWhPanels} Panels
                                  </span>
                                </div>
                                <h3 className="text-sm font-black text-white mt-1">
                                  {isAmharic && wh.nameAmharic ? wh.nameAmharic : wh.name}
                                </h3>
                                {isAmharic && wh.nameAmharic && (
                                  <p className="text-[10px] text-slate-400">{wh.name}</p>
                                )}
                              </div>
                              <span className={`px-2 py-0.5 rounded text-[9px] font-black font-mono border ${
                                wh.status === "Active" ? "bg-emerald-950 text-emerald-300 border-emerald-800" :
                                wh.status === "Full" ? "bg-amber-950 text-amber-300 border-amber-800" :
                                wh.status === "Under Expansion" ? "bg-blue-950 text-blue-300 border-blue-800" :
                                "bg-slate-800 text-slate-300 border-slate-700"
                              }`}>
                                {wh.status}
                              </span>
                            </div>

                            <div className="mt-3 bg-slate-900 p-3 rounded-xl border border-slate-800/80 space-y-2 text-[11px]">
                              <div className="flex justify-between font-mono">
                                <span className="text-slate-500">Location:</span>
                                <span className="font-bold text-slate-200">{wh.locationRegion} - {wh.citySite}</span>
                              </div>
                              <div className="flex justify-between font-mono">
                                <span className="text-slate-500">Manager:</span>
                                <span className="font-bold text-amber-400">{wh.warehouseManager} ({wh.managerPhone})</span>
                              </div>
                              <div className="flex justify-between font-mono">
                                <span className="text-slate-500">Security Guard:</span>
                                <span className="font-bold text-slate-300">{wh.securityGuardOnDuty || "Guard Officer"}</span>
                              </div>
                              <div className="flex justify-between font-mono">
                                <span className="text-slate-500">Capacity Area:</span>
                                <span className="font-bold text-emerald-400">{formatNumber(wh.totalCapacitySqM, "10,000")} m²</span>
                              </div>

                              {/* Capacity Utilization Progress Bar */}
                              <div className="pt-1">
                                <div className="flex justify-between text-[10px] font-mono text-slate-400 mb-1">
                                  <span>Utilization:</span>
                                  <span className={wh.currentCapacityUtilized > 85 ? "text-red-400 font-bold" : "text-amber-400 font-bold"}>
                                    {wh.currentCapacityUtilized}% Utilized
                                  </span>
                                </div>
                                <div className="w-full h-1.5 bg-slate-950 rounded-full overflow-hidden border border-slate-800">
                                  <div 
                                    className={`h-full rounded-full ${
                                      wh.currentCapacityUtilized > 85 ? "bg-red-500" : 
                                      wh.currentCapacityUtilized > 60 ? "bg-amber-500" : "bg-emerald-500"
                                    }`} 
                                    style={{ width: `${wh.currentCapacityUtilized}%` }} 
                                  />
                                </div>
                              </div>
                            </div>

                            {/* EXPANDABLE ALUMINUM FORMWORK PANEL INVENTORY SECTION */}
                            <div className="mt-3 pt-2 border-t border-slate-800/80">
                              <div className="flex items-center justify-between">
                                <button
                                  type="button"
                                  onClick={() => setExpandedWarehouseId(isExpanded ? null : wh.id)}
                                  className="text-xs font-bold text-amber-400 hover:text-amber-300 flex items-center gap-1.5 cursor-pointer py-1"
                                >
                                  <Layers size={14} />
                                  <span>
                                    {isExpanded 
                                      ? (isAmharic ? "የፓነል ዝርዝር ሰንጠረዥ ደብቅ ▲" : "Hide Panel Inventory Table ▲")
                                      : (isAmharic ? `የአሉሚኒየም ፎርምወርክ ፓነል ሰንጠረዥ አሳይ (${whPanels.length} ዓይነቶች • ${totalWhPanels} Pcs) ▼` : `View Aluminum Formwork Panel Inventory (${whPanels.length} Types • ${totalWhPanels} Pcs) ▼`)}
                                  </span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => setWarehouseAddingPanelFor(wh)}
                                  className="px-2.5 py-1 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 rounded-lg text-[10px] font-bold uppercase flex items-center gap-1 cursor-pointer transition"
                                >
                                  <Plus size={12} />
                                  <span>{isAmharic ? "+ ፓነል ጨምር" : "+ Add Panel"}</span>
                                </button>
                              </div>

                              {isExpanded && (
                                <div className="mt-3 space-y-3 animate-fadeIn">
                                  <div className="bg-slate-900 rounded-xl border border-slate-800 overflow-hidden">
                                    <div className="p-2.5 bg-slate-950 border-b border-slate-800 flex justify-between items-center text-[11px]">
                                      <span className="font-bold text-slate-300 font-mono flex items-center gap-1.5">
                                        <Box size={14} className="text-amber-400" />
                                        <span>ALUMINUM FORMWORK PANEL INVENTORY TABLE — {wh.name}</span>
                                      </span>
                                      <span className="font-mono text-emerald-400 font-bold">
                                        Total: {totalWhPanels} Pcs
                                      </span>
                                    </div>
                                    <div className="overflow-x-auto">
                                      <table className="w-full text-left text-xs">
                                        <thead className="bg-slate-950/80 text-slate-400 uppercase font-mono text-[10px] border-b border-slate-800">
                                          <tr>
                                            <th className="py-2 px-2.5">No.</th>
                                            <th className="py-2 px-2.5">Panel Type</th>
                                            <th className="py-2 px-2.5">Dimension</th>
                                            <th className="py-2 px-2.5">Condition</th>
                                            <th className="py-2 px-2.5">Serial Number</th>
                                            <th className="py-2 px-2.5">Quantity</th>
                                            <th className="py-2 px-2.5">Location</th>
                                            <th className="py-2 px-2.5">Status</th>
                                          </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-800/80 font-mono">
                                          {whPanels.map((p, pIdx) => (
                                            <tr key={p.id || pIdx} className="hover:bg-slate-800/50">
                                              <td className="py-2 px-2.5 font-bold text-slate-400">{pIdx + 1}</td>
                                              <td className="py-2 px-2.5 font-sans">
                                                <div className="font-bold text-white flex items-center gap-1.5">
                                                  <span>{p.panelTypeName}</span>
                                                  <span className="text-[10px] text-slate-400 font-mono">({p.panelCode})</span>
                                                </div>
                                                {p.accessories && p.accessories.length > 0 && (
                                                  <div className="mt-1 flex flex-wrap gap-1">
                                                    <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center gap-1">
                                                      <span>⚙️ {p.accessories.length} Accessories</span>
                                                      <span>({p.accessories.reduce((accSum, a) => accSum + (Number(a.quantity) || 0), 0)} pcs)</span>
                                                    </span>
                                                    {p.accessories.slice(0, 3).map((acc, aIdx) => (
                                                      <span key={aIdx} className="text-[8px] font-mono px-1 py-0.2 rounded bg-slate-800 text-slate-300">
                                                        {acc.accessoryName} ({acc.quantity})
                                                      </span>
                                                    ))}
                                                    {p.accessories.length > 3 && (
                                                      <span className="text-[8px] font-mono text-slate-500">
                                                        +{p.accessories.length - 3} more
                                                      </span>
                                                    )}
                                                  </div>
                                                )}
                                              </td>
                                              <td className="py-2 px-2.5 text-cyan-300 font-bold">{p.dimension.formatted}</td>
                                              <td className="py-2 px-2.5 font-sans">
                                                <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                                  p.condition === "New" ? "bg-emerald-950 text-emerald-300 border border-emerald-800" :
                                                  p.condition === "Good" ? "bg-blue-950 text-blue-300 border border-blue-800" :
                                                  p.condition === "Used" ? "bg-amber-950 text-amber-300 border border-amber-800" :
                                                  "bg-rose-950 text-rose-300 border border-rose-800"
                                                }`}>
                                                  {p.condition}
                                                </span>
                                              </td>
                                              <td className="py-2 px-2.5 text-amber-300 font-bold">{p.serialRangeFormatted || "SN-AUTO"}</td>
                                              <td className="py-2 px-2.5 font-bold text-white">{p.quantity} Pcs</td>
                                              <td className="py-2 px-2.5 text-slate-300 text-[11px] font-sans">{p.location.formattedLocation}</td>
                                              <td className="py-2 px-2.5 font-sans">
                                                <span className="px-1.5 py-0.5 rounded text-[10px] bg-slate-800 text-slate-300">
                                                  {p.status}
                                                </span>
                                              </td>
                                            </tr>
                                          ))}
                                        </tbody>
                                        <tfoot className="bg-slate-950 font-bold text-slate-300 border-t border-slate-800">
                                          <tr>
                                            <td colSpan={5} className="py-2 px-2.5 text-right uppercase font-mono text-[10px] text-slate-400">
                                              Total Warehouse Panels:
                                            </td>
                                            <td className="py-2 px-2.5 text-amber-400 font-mono font-bold text-sm">
                                              {totalWhPanels} Pcs
                                            </td>
                                            <td colSpan={2} className="py-2 px-2.5 text-right text-[10px] text-slate-400">
                                              Controlled by Warehouse & HQ
                                            </td>
                                          </tr>
                                        </tfoot>
                                      </table>
                                    </div>
                                  </div>
                                </div>
                              )}
                            </div>

                            {wh.notes && (
                              <p className="mt-2 text-[10px] text-slate-400 italic bg-slate-900/50 p-2 rounded-lg border border-slate-800/50">
                                "{wh.notes}"
                              </p>
                            )}
                          </div>

                          <div className="pt-2 border-t border-slate-800 flex justify-between items-center text-[10px] font-mono text-slate-500">
                            <span className="flex items-center gap-1"><MapPin size={12} className="text-slate-400" /> {wh.gpsCoordinates}</span>
                            <span>Registered: {wh.registrationDate}</span>
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* 1. STORE DASHBOARD */}
        {activeTab === "dashboard" && (
          <div className="space-y-6 animate-fadeIn">
            
            {/* Real-time KPI Cards Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 flex flex-col justify-between">
                <span className="text-[10px] font-black uppercase text-slate-400">{t("totalMaterials")}</span>
                <span className="text-xl font-mono font-black text-white mt-2">{totalMaterialStockSum.toLocaleString()}</span>
                <span className="text-[9px] text-slate-500 mt-1">{isAmharic ? "በ10 የሳይት ስቶር ምድቦች" : "Across 10 site store categories"}</span>
              </div>

              {isSuperAdminOrHQ || appMode === "warehouse_manager" ? (
                <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 flex flex-col justify-between">
                  <span className="text-[10px] font-black uppercase text-slate-400">{t("formworkPanels")}</span>
                  <span className="text-xl font-mono font-black text-amber-400 mt-2">{totalFormworkPanelsCount} {isAmharic ? "ፍሬ" : "Pcs"}</span>
                  <span className="text-[9px] text-slate-500 mt-1">{isAmharic ? "በመጋዘን፣ ዋና መ/ቤት እና አድሚን የሚቆጣጠር" : "Controlled by Warehouse, HQ & Admin"}</span>
                </div>
              ) : (
                <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 flex flex-col justify-between">
                  <span className="text-[10px] font-black uppercase text-slate-400">
                    {isAmharic ? "የዛሬ ዕቃ መቀበያ እና ወጪ" : "Today's Site Receipts & Issues"}
                  </span>
                  <span className="text-xl font-mono font-black text-amber-400 mt-2">
                    {receivingReports.length + issueRecords.length} {isAmharic ? "መዝገቦች" : "Logs"}
                  </span>
                  <span className="text-[9px] text-slate-500 mt-1">{isAmharic ? "የተመደበ የሳይት ስቶር እንቅስቃሴ" : "Assigned site store transactions"}</span>
                </div>
              )}

              <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 flex flex-col justify-between">
                <span className="text-[10px] font-black uppercase text-slate-400">{t("availableStock")}</span>
                <span className="text-xl font-mono font-black text-emerald-400 mt-2">{availableStockSum.toLocaleString()}</span>
                <span className="text-[9px] text-emerald-500 mt-1">{isAmharic ? "ለወጪ ዝግጁ የሆነ" : "Ready for immediate issue"}</span>
              </div>

              <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 flex flex-col justify-between">
                <span className="text-[10px] font-black uppercase text-slate-400">{t("reservedStock")}</span>
                <span className="text-xl font-mono font-black text-blue-400 mt-2">{reservedStockSum.toLocaleString()}</span>
                <span className="text-[9px] text-slate-500 mt-1">{isAmharic ? "ለንቁ ዞኖች የተመደበ" : "Allocated to active zones"}</span>
              </div>

              <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 flex flex-col justify-between">
                <span className="text-[10px] font-black uppercase text-slate-400">{t("lowStockAlerts")}</span>
                <span className={`text-xl font-mono font-black mt-2 ${lowStockCount > 0 ? "text-red-400 animate-pulse" : "text-emerald-400"}`}>
                  {lowStockCount} {isAmharic ? "እቃዎች" : "Items"}
                </span>
                <span className="text-[9px] text-slate-500 mt-1">{isAmharic ? "ከዝቅተኛ ገደብ በታች" : "Below minimum threshold"}</span>
              </div>
            </div>

            {/* Secondary Operational Status Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 font-mono text-xs">
              <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                <span className="text-[9px] text-slate-500 uppercase font-bold block">{t("incomingMaterials")}</span>
                <span className="text-sm font-black text-emerald-400 mt-1 block">520 Pcs</span>
              </div>
              <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                <span className="text-[9px] text-slate-500 uppercase font-bold block">{t("outgoingMaterials")}</span>
                <span className="text-sm font-black text-amber-400 mt-1 block">430 Pcs</span>
              </div>
              <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                <span className="text-[9px] text-slate-500 uppercase font-bold block">{t("returnedMaterials")}</span>
                <span className="text-sm font-black text-blue-400 mt-1 block">28 Pcs</span>
              </div>
              <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                <span className="text-[9px] text-slate-500 uppercase font-bold block">{t("cleaningQueue")}</span>
                <span className="text-sm font-black text-purple-400 mt-1 block">{cleaningQueueCount} Pcs</span>
              </div>
              <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                <span className="text-[9px] text-slate-500 uppercase font-bold block">{t("repairQueue")}</span>
                <span className="text-sm font-black text-amber-400 mt-1 block">{repairQueueCount} Pcs</span>
              </div>
              <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                <span className="text-[9px] text-slate-500 uppercase font-bold block">{t("damagedMaterials")}</span>
                <span className="text-sm font-black text-red-400 mt-1 block">{damagedPanelsCount} Pcs</span>
              </div>
              <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                <span className="text-[9px] text-slate-500 uppercase font-bold block">{t("missingMaterials")}</span>
                <span className="text-sm font-black text-red-500 mt-1 block">{missingPanelsCount} Pcs</span>
              </div>
              <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                <span className="text-[9px] text-slate-500 uppercase font-bold block">{t("dailyRequests")}</span>
                <span className="text-sm font-black text-slate-100 mt-1 block">{materialRequests.length} Active</span>
              </div>
            </div>

            {/* AI Alert & Forecast Panel */}
            <div className="bg-slate-950 p-5 rounded-2xl border border-slate-800 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <div className="flex items-center space-x-3">
                <div className="p-3 bg-purple-950/80 border border-purple-800 rounded-xl text-purple-400">
                  <Sparkles size={22} className="animate-pulse" />
                </div>
                <div>
                  <h3 className="text-xs font-black uppercase text-white tracking-widest">{t("aiStockForecast")}</h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {isAmharic 
                      ? "AI ትንበያ፡ በሚቀጥሉት 3 ቀናት ውስጥ የሲሚንቶ እና የRelease Oil ክምችት ስለሚያልቅ አዲስ ትዕዛዝ ይስጡ።" 
                      : "AI Alert: Cement and Release Oil stock projected to breach min threshold in 3 days based on Floor 4 casting schedule."}
                  </p>
                </div>
              </div>

              <button
                onClick={() => setActiveTab("ai-analytics")}
                className="px-3.5 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold transition cursor-pointer"
              >
                {isAmharic ? "AI ዝርዝር ይመልከቱ" : "View AI Insights"}
              </button>
            </div>

          </div>
        )}

        {/* 1. CROSS-SITE FORMWORK PANEL & ACCESSORIES BREAKDOWN */}
        {activeTab === "site-panel-breakdown" && (
          <div className="space-y-6 animate-fadeIn">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-slate-800 pb-4">
              <div>
                <h2 className="text-lg font-black uppercase text-white flex items-center space-x-2">
                  <Box className="text-amber-400" size={20} />
                  <span>{isAmharic ? "በየሳይቱ ያሉ የፓነል አይነቶች እና ዝርዝሮች (Cross-Site Live Status)" : "Cross-Site Formwork Panel & Accessories Breakdown"}</span>
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  {isAmharic 
                    ? "ከሳይት በሚላከው እለታዊ ሪፖርት መሰረት በየሳይቱ ያሉትን የፓነል አይነቶች፣ መጠኖች፣ የተገጠሙ፣ በስቶር ያሉ፣ የተጎዱ እና የጠፉ አውቶሜቲክ ማሳያ" 
                    : "Automatically updated panel types, specifications, allocated, installed, in-store, and damaged inventory across all sites"}
                </p>
              </div>

              {/* Filters & Actions */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => setShowRegisterSiteModal(true)}
                  className="px-3 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center space-x-1.5 cursor-pointer shadow-lg transition"
                >
                  <Plus size={14} />
                  <span>{isAmharic ? "+ አዲስ ሳይት ስቶር መመዝገቢያ" : "+ Register Site Store"}</span>
                </button>

                <select
                  value={sitePanelFilterSite}
                  onChange={(e) => setSitePanelFilterSite(e.target.value)}
                  className="bg-slate-900 border border-slate-800 text-white text-xs rounded-xl px-3 py-2 font-mono focus:outline-none focus:border-amber-500"
                >
                  <option value="ALL">{isAmharic ? "ሁሉንም ሳይቶች" : "All Construction Sites"}</option>
                  {registeredSitesList.map(s => (
                    <option key={s.id} value={s.projectName}>{s.projectName}</option>
                  ))}
                  {registeredSitesList.length === 0 && (
                    <>
                      <option value="Bole Heights Phase I">Bole Heights Phase I</option>
                      <option value="Kazanchis Financial Tower">Kazanchis Financial Tower</option>
                      <option value="Gotera Interchange Project">Gotera Interchange Project</option>
                      <option value="CMC Residential Complex">CMC Residential Complex</option>
                      <option value="Kilinto Industrial Zone">Kilinto Industrial Zone</option>
                    </>
                  )}
                </select>

                <select
                  value={sitePanelFilterType}
                  onChange={(e) => setSitePanelFilterType(e.target.value)}
                  className="bg-slate-900 border border-slate-800 text-white text-xs rounded-xl px-3 py-2 font-mono focus:outline-none focus:border-amber-500"
                >
                  <option value="ALL">{isAmharic ? "ሁሉንም የፓነል አይነቶች" : "All Panel & Accessory Types"}</option>
                  <option value="Standard Wall Panel">Standard Wall Panels</option>
                  <option value="Column Panel">Column Panels</option>
                  <option value="Deck Panel">Deck Panels</option>
                  <option value="Corner Profile">Corner Profiles</option>
                  <option value="Alignment Pin">Alignment Pins & Wedges</option>
                </select>
              </div>
            </div>

            {/* CROSS-SITE SUMMARY CARDS */}
            <div className="grid grid-cols-2 md:grid-cols-6 gap-3 font-mono text-xs">
              <div className="p-3 bg-slate-950 rounded-2xl border border-slate-800">
                <span className="text-[10px] text-slate-500 uppercase font-bold block">Total Allocated</span>
                <span className="text-base font-black text-white mt-1 block">
                  {derivedSitePanelBreakdowns.reduce((acc, item) => acc + item.totalAllocated, 0).toLocaleString()} Pcs
                </span>
              </div>
              <div className="p-3 bg-slate-950 rounded-2xl border border-slate-800">
                <span className="text-[10px] text-slate-500 uppercase font-bold block">Installed On-Site</span>
                <span className="text-base font-black text-emerald-400 mt-1 block">
                  {derivedSitePanelBreakdowns.reduce((acc, item) => acc + item.installedCount, 0).toLocaleString()} Pcs
                </span>
              </div>
              <div className="p-3 bg-slate-950 rounded-2xl border border-slate-800">
                <span className="text-[10px] text-slate-500 uppercase font-bold block">In Site Store</span>
                <span className="text-base font-black text-cyan-400 mt-1 block">
                  {derivedSitePanelBreakdowns.reduce((acc, item) => acc + item.inStoreCount, 0).toLocaleString()} Pcs
                </span>
              </div>
              <div className="p-3 bg-slate-950 rounded-2xl border border-slate-800">
                <span className="text-[10px] text-slate-500 uppercase font-bold block">Damaged / Repair</span>
                <span className="text-base font-black text-amber-400 mt-1 block">
                  {derivedSitePanelBreakdowns.reduce((acc, item) => acc + item.damagedCount, 0).toLocaleString()} Pcs
                </span>
              </div>
              <div className="p-3 bg-slate-950 rounded-2xl border border-slate-800">
                <span className="text-[10px] text-slate-500 uppercase font-bold block">In Transit</span>
                <span className="text-base font-black text-indigo-400 mt-1 block">
                  {derivedSitePanelBreakdowns.reduce((acc, item) => acc + item.inTransitCount, 0).toLocaleString()} Pcs
                </span>
              </div>
              <div className="p-3 bg-slate-950 rounded-2xl border border-slate-800">
                <span className="text-[10px] text-slate-500 uppercase font-bold block">Missing / Lost</span>
                <span className="text-base font-black text-rose-400 mt-1 block">
                  {derivedSitePanelBreakdowns.reduce((acc, item) => acc + item.missingCount, 0).toLocaleString()} Pcs
                </span>
              </div>
            </div>

            {/* BREAKDOWN TABLE */}
            <div className="bg-slate-950 rounded-2xl border border-slate-800 overflow-hidden">
              <div className="p-4 border-b border-slate-800 flex justify-between items-center bg-slate-900/50">
                <span className="text-xs font-black uppercase text-white tracking-wider">
                  {isAmharic ? "በየሳይቱ ያሉ የፓነሎች ዝርዝር ማጠቃለያ" : "Detailed Site-by-Site Panel Inventory Matrix"}
                </span>
                <span className="text-[10px] font-mono text-emerald-400 bg-emerald-950/80 px-2.5 py-1 rounded-full border border-emerald-800 flex items-center space-x-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                  <span>Auto-Synced from Live Formwork Inventory</span>
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-900 border-b border-slate-800 text-[10px] font-black uppercase tracking-widest text-slate-400">
                      <th className="p-4">Site Name</th>
                      <th className="p-4">Panel / Accessory Type</th>
                      <th className="p-4">Dimensions</th>
                      <th className="p-4 text-center">Allocated</th>
                      <th className="p-4 text-center">Installed</th>
                      <th className="p-4 text-center">In Store</th>
                      <th className="p-4 text-center">Damaged</th>
                      <th className="p-4 text-center">Missing</th>
                      <th className="p-4 text-center">Condition</th>
                      <th className="p-4">Last Reported</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-mono text-xs">
                    {derivedSitePanelBreakdowns
                      .filter(item => sitePanelFilterSite === "ALL" || item.siteName === sitePanelFilterSite)
                      .filter(item => sitePanelFilterType === "ALL" || item.panelType.toLowerCase().includes(sitePanelFilterType.toLowerCase()))
                      .map(item => (
                        <tr key={item.id} className="hover:bg-slate-900/40 text-slate-200">
                          <td className="p-4 font-sans font-bold text-white flex items-center space-x-1.5">
                            <Building2 size={13} className="text-amber-400" />
                            <span>{item.siteName}</span>
                          </td>
                          <td className="p-4 font-sans font-semibold text-cyan-300">{item.panelType}</td>
                          <td className="p-4 text-slate-400">{item.dimensions}</td>
                          <td className="p-4 text-center font-bold text-white">{item.totalAllocated}</td>
                          <td className="p-4 text-center font-bold text-emerald-400">{item.installedCount}</td>
                          <td className="p-4 text-center font-bold text-cyan-400">{item.inStoreCount}</td>
                          <td className="p-4 text-center font-bold text-amber-400">{item.damagedCount}</td>
                          <td className="p-4 text-center font-bold text-rose-400">{item.missingCount}</td>
                          <td className="p-4 text-center">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              item.conditionScore >= 95 ? "bg-emerald-950 text-emerald-400" :
                              item.conditionScore >= 90 ? "bg-cyan-950 text-cyan-400" :
                              "bg-amber-950 text-amber-400"
                            }`}>
                              {item.conditionScore}%
                            </span>
                          </td>
                          <td className="p-4 text-[10px] text-slate-400 font-sans">
                            <div className="font-bold text-slate-300">{item.lastReporter}</div>
                            <div className="text-[9px] text-slate-500 font-mono">{item.lastReportDate}</div>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* 2. MORNING MATERIAL REQUISITION MODULE */}
        {activeTab === "morning-requisitions" && (
          <div className="space-y-6 animate-fadeIn">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-slate-800 pb-4">
              <div>
                <h2 className="text-lg font-black uppercase text-white flex items-center space-x-2">
                  <FileText className="text-emerald-400" size={20} />
                  <span>{isAmharic ? "የሳይት ስቶር የእቃዎች ጥያቄ እና ማፅደቂያ (Site Store Material Request & Approval Workflow)" : "Site Store Material Request & Approval Workflow"}</span>
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  {isAmharic 
                    ? "አገጣጣሚ (Assembler) | የቡድን መሪ (Gang Chief) | የቡድን አስተባባሪ (Team Leader) | ሱፐርቫይዘር (Supervisor) | የክፍል ኃላፊ (Section Head)" 
                    : "Authorized Requisitions: Assembler -> Gang Chief -> Team Leader -> Supervisor -> Section Head -> Site Store Auto-Ledger"}
                </p>
              </div>

              <div className="flex items-center space-x-2">
                <button
                  onClick={() => setShowNewRequisitionModal(true)}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center space-x-2 cursor-pointer shadow-md"
                >
                  <Plus size={14} />
                  <span>{isAmharic ? "አዲስ የእቃዎች ጥያቄ አስገባ" : "New Material Requisition"}</span>
                </button>
              </div>
            </div>

            {/* APPROVAL LIMITS & POLICY RULE CARDS */}
            <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-xs font-black uppercase text-amber-400 flex items-center space-x-1.5">
                  <ShieldCheck size={14} />
                  <span>{isAmharic ? "የኃላፊነት እና የማፅደቂያ ገደቦች ደንብ (Configurable Approval Rules & Limits)" : "Configurable Approval Rules & Quantity Limits"}</span>
                </span>
                <span className="text-[10px] text-slate-400 font-mono">Enforced by ERP Core</span>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-5 gap-2 text-xs font-mono">
                {approvalRuleLimits.map(rule => (
                  <div key={rule.jobPosition} className="p-3 bg-slate-900/80 rounded-xl border border-slate-800">
                    <div className="font-bold text-white text-[11px] font-sans">{rule.amharicTitle}</div>
                    <div className="text-[10px] text-emerald-400 mt-1">
                      Limit: <strong className="text-white">{formatNumber(rule.maxQtyWithoutApproval, "0")} Pcs</strong>
                    </div>
                    <div className="text-[9px] text-slate-400 mt-0.5 font-sans truncate">
                      {rule.requiresHigherApproval ? `Approver: ${rule.approverRoleRequired}` : "Direct Store Issue"}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* REQUISITION REGISTER TABLE */}
            <div className="bg-slate-950 rounded-2xl border border-slate-800 overflow-hidden">
              <div className="p-4 border-b border-slate-800 flex justify-between items-center bg-slate-900/50">
                <div className="flex items-center space-x-2">
                  <span className="text-xs font-black uppercase text-white tracking-wider">
                    {isAmharic ? "የዛሬ የእቃዎች ጥያቄዎች መዝገብ" : "Live Material Requisitions Register"}
                  </span>
                  <span className="px-2 py-0.5 bg-emerald-950 text-emerald-400 rounded-full text-[10px] font-bold border border-emerald-800">
                    {dailyRequisitions.length} Requests Active
                  </span>
                </div>
                <span className="text-[10px] font-mono text-cyan-400 flex items-center space-x-1">
                  <Radio size={12} className="animate-pulse" />
                  <span>HQ & Warehouse Broadcast Live</span>
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-900 border-b border-slate-800 text-[10px] font-black uppercase tracking-widest text-slate-400">
                      <th className="p-4">Req No & Time</th>
                      <th className="p-4">Project & Location</th>
                      <th className="p-4">Requester & Position</th>
                      <th className="p-4">Material Details</th>
                      <th className="p-4 text-center">Priority & Return</th>
                      <th className="p-4 text-center">Stock & Signature</th>
                      <th className="p-4 text-center">Status</th>
                      <th className="p-4 text-right">Workflow Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-mono text-xs">
                    {dailyRequisitions.map(req => (
                      <tr key={req.id} className="hover:bg-slate-900/40 text-slate-200">
                        <td className="p-4 font-bold text-amber-400">
                          <div>{req.id}</div>
                          <div className="text-[10px] text-slate-400 font-sans">{req.requestedAt}</div>
                          <span className="inline-block mt-1 px-1.5 py-0.2 bg-slate-900 text-purple-300 rounded text-[9px]">
                            {req.submissionMode || "Mobile App"}
                          </span>
                        </td>
                        <td className="p-4 font-sans font-bold text-white">
                          <div className="text-xs text-white">{req.siteName}</div>
                          <div className="text-[10px] text-cyan-400 font-mono mt-0.5">
                            {req.buildingNumber || "Bldg 01"} • {req.blockNumber} • {req.floorNumber} ({req.zoneNumber || "Zone 1"})
                          </div>
                        </td>
                        <td className="p-4 font-sans text-xs">
                          <div className="font-bold text-white">{req.requestedBy}</div>
                          <div className="text-[10px] text-slate-400 font-mono">ID: {req.employeeId || "EMP-102"}</div>
                          <span className="inline-block mt-0.5 px-2 py-0.5 bg-indigo-950 text-indigo-300 rounded text-[10px] font-bold border border-indigo-800">
                            {req.jobPosition}
                          </span>
                        </td>
                        <td className="p-4 font-mono text-xs">
                          <div className="font-bold text-amber-300 font-sans">{req.materialName}</div>
                          <div className="text-[10px] text-slate-400">Type: {req.materialType} ({req.materialSize})</div>
                          <div className="text-[11px] text-emerald-400 font-bold mt-1">
                            Req: {req.quantityRequested} {req.unit} | Issued: {req.quantityIssued} {req.unit}
                          </div>
                        </td>
                        <td className="p-4 text-center font-sans">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            req.priority === "Emergency" ? "bg-rose-950 text-rose-400 border border-rose-800" :
                            req.priority === "Urgent" ? "bg-amber-950 text-amber-400 border border-amber-800" :
                            "bg-slate-900 text-slate-300 border border-slate-800"
                          }`}>
                            {req.priority}
                          </span>
                          <div className="text-[9px] text-slate-400 mt-1 font-mono">
                            Return: {req.expectedReturnDate || "2026-07-23"}
                          </div>
                        </td>
                        <td className="p-4 text-center font-sans text-xs">
                          <span className="px-2 py-0.5 bg-emerald-950 text-emerald-400 rounded text-[10px] font-bold border border-emerald-800">
                            {req.stockAvailability || "In Stock"}
                          </span>
                          <div className="text-[9px] text-slate-400 mt-1 font-mono truncate max-w-[130px]">
                            {req.gpsLocation || "8.9806° N, 38.7578° E"}
                          </div>
                          <div className="text-[9px] text-cyan-400 font-mono mt-0.5">
                            {req.receiverSignature ? "✓ Signed" : "Pending Signature"}
                          </div>
                        </td>
                        <td className="p-4 text-center font-sans">
                          <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase ${
                            req.status === "Approved" ? "bg-emerald-950 text-emerald-400 border border-emerald-800" :
                            req.status === "Issued" ? "bg-cyan-950 text-cyan-400 border border-cyan-800" :
                            req.status === "Rejected" ? "bg-rose-950 text-rose-400 border border-rose-800" :
                            "bg-amber-950 text-amber-400 border border-amber-800"
                          }`}>
                            {req.status}
                          </span>
                          <div className="text-[9px] text-slate-400 mt-1 font-mono">
                            {req.approvedBy}
                          </div>
                        </td>
                        <td className="p-4 text-right">
                          {req.status === "Pending Approval" && (
                            <div className="flex justify-end space-x-1">
                              <button
                                onClick={() => {
                                  setDailyRequisitions(prev => prev.map(r => r.id === req.id ? { 
                                    ...r, 
                                    status: "Approved", 
                                    approvedBy: "Site Supervisor",
                                    quantityIssued: r.quantityRequested
                                  } : r));
                                  onLogAction?.("Requisition Approved", `Approved material request ${req.id} for ${req.quantityRequested} ${req.unit}`);
                                }}
                                className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[10px] font-bold cursor-pointer"
                              >
                                Approve
                              </button>
                              <button
                                onClick={() => {
                                  setDailyRequisitions(prev => prev.map(r => r.id === req.id ? { 
                                    ...r, 
                                    status: "Rejected", 
                                    approvedBy: "Rejected by Supervisor (Limit Exceeded)" 
                                  } : r));
                                  onLogAction?.("Requisition Rejected", `Rejected material request ${req.id}`);
                                }}
                                className="px-2 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded text-[10px] font-bold cursor-pointer"
                              >
                                Reject
                              </button>
                            </div>
                          )}
                          {req.status === "Approved" && (
                            <button
                              onClick={() => {
                                setDailyRequisitions(prev => prev.map(r => r.id === req.id ? { 
                                  ...r, 
                                  status: "Issued", 
                                  issuedBy: "Abebe Storekeeper",
                                  qrScanVerified: true,
                                  receiverSignature: `Fingerprint Signature Captured (${req.requestedBy})`
                                } : r));
                                onLogAction?.("Materials Issued via QR", `Scanned QR & issued ${req.quantityRequested} ${req.unit} for ${req.id}. Auto-deducted from store stock.`);
                              }}
                              className="px-3 py-1 bg-cyan-600 hover:bg-cyan-700 text-white rounded-lg text-[10px] font-bold cursor-pointer flex items-center space-x-1 ml-auto"
                            >
                              <QrCode size={12} />
                              <span>Scan & Issue</span>
                            </button>
                          )}
                          {req.status === "Issued" && (
                            <div className="text-[10px] text-emerald-400 font-mono font-bold flex items-center justify-end space-x-1">
                              <CheckCircle2 size={12} />
                              <span>Issued & Synced</span>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* END OF DAY CONSUMPTION VARIANCE MATRIX */}
            <div className="bg-slate-950 rounded-2xl border border-slate-800 overflow-hidden space-y-2">
              <div className="p-4 border-b border-slate-800 flex justify-between items-center bg-slate-900/50">
                <div>
                  <h3 className="text-xs font-black uppercase text-amber-400 tracking-wider">
                    {isAmharic ? "የቀን ማጠቃለያ የፍጆታ እና ልዩነት ሰንጠረዥ (Daily Consumption & Variance Matrix)" : "Daily Material Consumption & Variance Matrix"}
                  </h3>
                  <p className="text-[11px] text-slate-400 font-sans mt-0.5">
                    Compares Requested Qty vs Issued Qty vs Used Qty vs Returned Qty vs Lost Qty vs Damaged Qty
                  </p>
                </div>
                <span className="text-[10px] font-mono text-slate-400">Variance Calculation: Automatic</span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse font-mono">
                  <thead>
                    <tr className="bg-slate-900 border-b border-slate-800 text-[10px] font-black uppercase text-slate-400">
                      <th className="p-3">Req ID</th>
                      <th className="p-3">Material Name</th>
                      <th className="p-3 text-center">Requested</th>
                      <th className="p-3 text-center">Issued</th>
                      <th className="p-3 text-center text-emerald-400">Used</th>
                      <th className="p-3 text-center text-cyan-400">Returned</th>
                      <th className="p-3 text-center text-rose-400">Lost</th>
                      <th className="p-3 text-center text-amber-400">Damaged</th>
                      <th className="p-3 text-center font-bold">Variance %</th>
                      <th className="p-3 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 text-xs">
                    {dailyConsumptionVariances.map(v => (
                      <tr key={v.id} className="hover:bg-slate-900/40 text-slate-200">
                        <td className="p-3 font-bold text-amber-400">{v.requisitionId}</td>
                        <td className="p-3 font-sans font-semibold text-white">{v.materialName}</td>
                        <td className="p-3 text-center">{v.quantityRequested}</td>
                        <td className="p-3 text-center text-cyan-300 font-bold">{v.quantityIssued}</td>
                        <td className="p-3 text-center text-emerald-400 font-bold">{v.quantityUsed}</td>
                        <td className="p-3 text-center text-cyan-400 font-bold">{v.quantityReturned}</td>
                        <td className="p-3 text-center text-rose-400 font-bold">{v.quantityLost}</td>
                        <td className="p-3 text-center text-amber-400 font-bold">{v.quantityDamaged}</td>
                        <td className="p-3 text-center font-bold text-purple-300">{v.variancePercent}%</td>
                        <td className="p-3 text-center font-sans">
                          <span className="px-2 py-0.5 bg-emerald-950 text-emerald-400 rounded text-[10px] font-bold border border-emerald-800">
                            {v.varianceStatus}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* PERMANENT REQUISITION AUDIT TRAIL LOG */}
            <div className="bg-slate-950 rounded-2xl border border-slate-800 overflow-hidden">
              <div className="p-4 border-b border-slate-800 flex justify-between items-center bg-slate-900/50">
                <span className="text-xs font-black uppercase text-cyan-400 tracking-wider flex items-center space-x-1.5">
                  <Shield size={14} />
                  <span>{isAmharic ? "የማይሰረዝ የኦዲት መዝገብ (Immutable Requisition Audit Log)" : "Immutable Requisition Audit Log"}</span>
                </span>
                <span className="text-[10px] text-slate-400 font-mono">Permanent Firestore Ledger Records</span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse font-mono">
                  <thead>
                    <tr className="bg-slate-900 border-b border-slate-800 text-[10px] font-black uppercase text-slate-400">
                      <th className="p-3">Audit ID</th>
                      <th className="p-3">Req ID</th>
                      <th className="p-3">Action</th>
                      <th className="p-3">Performed By</th>
                      <th className="p-3">Timestamp & GPS</th>
                      <th className="p-3">Digital Signature</th>
                      <th className="p-3">Inventory Delta</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 text-[11px]">
                    {requisitionAuditLogs.map(log => (
                      <tr key={log.id} className="hover:bg-slate-900/40 text-slate-300">
                        <td className="p-3 font-bold text-slate-400">{log.id}</td>
                        <td className="p-3 font-bold text-amber-400">{log.requisitionId}</td>
                        <td className="p-3">
                          <span className="px-2 py-0.5 bg-purple-950 text-purple-300 rounded text-[9px] font-bold border border-purple-800">
                            {log.action}
                          </span>
                        </td>
                        <td className="p-3 font-sans text-white">{log.performedBy} ({log.jobPosition})</td>
                        <td className="p-3 font-sans">
                          <div className="text-slate-300">{log.timestamp}</div>
                          <div className="text-[9px] text-slate-500 font-mono">{log.gpsLocation}</div>
                        </td>
                        <td className="p-3 font-mono text-cyan-400 text-[10px]">{log.digitalSignature}</td>
                        <td className="p-3 font-bold text-emerald-400">{log.ledgerDelta}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* 3. EVENING DISMANTLING & RETURN REPORT MODULE */}
        {activeTab === "evening-returns" && (
          <div className="space-y-6 animate-fadeIn">
            <div className="flex justify-between items-center border-b border-slate-800 pb-4">
              <div>
                <h2 className="text-lg font-black uppercase text-white flex items-center space-x-2">
                  <RotateCcw className="text-purple-400" size={20} />
                  <span>{isAmharic ? "የማታ ዘገባ & እቃዎች መመለሻ (Evening Dismantling & Return Logs)" : "Daily Dismantling & Return Reporting"}</span>
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  {isAmharic 
                    ? "ከምሽቱ 11፡00 ሰአት የቡድን መሪዎች የተፈቱ እና የተመለሱ፣ የጠፉ እና የተጎዱ እቃዎችን ማስመዝገቢያ" 
                    : "5:00 PM Dismantling Return: Report returned, lost, and damaged accessories with photo proof and digital signatures"}
                </p>
              </div>

              <button
                onClick={() => setShowNewReturnModal(true)}
                className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center space-x-2 cursor-pointer shadow-md"
              >
                <Plus size={14} />
                <span>{isAmharic ? "አዲስ የማታ ዘገባ አስገባ" : "New Evening Return Log"}</span>
              </button>
            </div>

            {/* RETURN REGISTER TABLE */}
            <div className="bg-slate-950 rounded-2xl border border-slate-800 overflow-hidden">
              <div className="p-4 border-b border-slate-800 flex justify-between items-center bg-slate-900/50">
                <span className="text-xs font-black uppercase text-white tracking-wider">
                  {isAmharic ? "የማታ የመለሱ እቃዎች እና የጉዳት/ኪሳራ ዘገባዎች" : "Evening Dismantling Return Register"}
                </span>
                <span className="text-[10px] font-mono text-purple-400">
                  Return Audits Logged: {dailyReturnReports.length}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-900 border-b border-slate-800 text-[10px] font-black uppercase tracking-widest text-slate-400">
                      <th className="p-4">Return ID</th>
                      <th className="p-4">Requisition Ref</th>
                      <th className="p-4">Block & Floor</th>
                      <th className="p-4">Returned Items</th>
                      <th className="p-4">Lost Items</th>
                      <th className="p-4">Damaged Items</th>
                      <th className="p-4">Photo Evidence & Signatures</th>
                      <th className="p-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-mono text-xs">
                    {dailyReturnReports.map(ret => (
                      <tr key={ret.id} className="hover:bg-slate-900/40 text-slate-200">
                        <td className="p-4 font-bold text-purple-400">
                          <div>{ret.id}</div>
                          <div className="text-[10px] text-slate-500 font-sans">{ret.returnedAt}</div>
                        </td>
                        <td className="p-4 font-mono text-slate-400">{ret.requisitionId}</td>
                        <td className="p-4 font-sans font-bold text-white">
                          <div>{ret.siteName}</div>
                          <div className="text-[11px] text-cyan-400 font-mono">{ret.blockNumber} • {ret.floorNumber}</div>
                        </td>
                        <td className="p-4 text-emerald-400 font-mono text-[11px]">
                          <div>Pins: {ret.pinsReturned}</div>
                          <div>Wedges: {ret.wedgesReturned}</div>
                          <div>Tie Rods: {ret.tieRodsReturned}</div>
                        </td>
                        <td className="p-4 text-rose-400 font-mono text-[11px] font-bold">
                          <div>Pins: {ret.pinsLost}</div>
                          <div>Wedges: {ret.wedgesLost}</div>
                          <div>Tie Rods: {ret.tieRodsLost}</div>
                        </td>
                        <td className="p-4 text-amber-400 font-mono text-[11px] font-bold">
                          <div>Pins: {ret.pinsDamaged}</div>
                          <div>Wedges: {ret.wedgesDamaged}</div>
                          <div>Tie Rods: {ret.tieRodsDamaged}</div>
                        </td>
                        <td className="p-4 font-sans text-[10px]">
                          <div className="flex items-center space-x-1.5 text-emerald-400 font-bold">
                            <CheckCircle2 size={12} />
                            <span>Gang Chief Signed</span>
                          </div>
                          <div className="flex items-center space-x-1.5 text-cyan-400 font-bold">
                            <CheckCircle2 size={12} />
                            <span>Storekeeper Verified</span>
                          </div>
                          {(ret.photoEvidence || ret.photoUploaded) ? (
                            <div className="mt-2 flex items-center space-x-2">
                              <div 
                                onClick={() => setSelectedPhotoReturn(ret)}
                                className="relative group cursor-pointer overflow-hidden rounded-lg border border-amber-500/40 w-16 h-11 bg-slate-900 shrink-0 shadow-sm hover:border-amber-400 transition-all"
                              >
                                <img 
                                  src={ret.photoUrl || "https://images.unsplash.com/photo-1541888946425-d81bb19240f5?w=300&auto=format&fit=crop"} 
                                  alt="Return evidence photo"
                                  className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
                                  referrerPolicy="no-referrer"
                                />
                                <div className="absolute inset-0 bg-slate-950/40 group-hover:bg-slate-950/10 flex items-center justify-center transition-colors">
                                  <Camera size={14} className="text-amber-300 drop-shadow-md" />
                                </div>
                              </div>
                              <button 
                                onClick={() => setSelectedPhotoReturn(ret)}
                                className="text-[10px] font-bold text-amber-300 hover:text-amber-200 bg-amber-950/80 hover:bg-amber-900 px-2.5 py-1.5 rounded-lg border border-amber-800/80 cursor-pointer flex items-center space-x-1 transition-all shadow-sm"
                              >
                                <Eye size={12} />
                                <span>View Photo</span>
                              </button>
                            </div>
                          ) : (
                            <span className="text-slate-500 text-[10px] italic mt-1 block">No photo attached</span>
                          )}
                        </td>
                        <td className="p-4">
                          <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-amber-950 text-amber-400 border border-amber-800">
                            {ret.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* 4. DAILY AUTOMATED SITE CONSOLIDATED REPORTS MODULE */}
        {activeTab === "daily-auto-reports" && (
          <div className="space-y-6 animate-fadeIn">
            <div className="flex justify-between items-center border-b border-slate-800 pb-4">
              <div>
                <h2 className="text-lg font-black uppercase text-white flex items-center space-x-2">
                  <BarChart3 className="text-cyan-400" size={20} />
                  <span>{isAmharic ? "የሳይት እለታዊ ማጠቃለያ ሪፖርት (Automatic HQ Transmit)" : "Automated Site Daily Consolidated Reports"}</span>
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  {isAmharic 
                    ? "በየቀኑ ከምሽቱ 12፡00 ሰአት አውቶሜቲክ ተዘጋጅቶ ለዋና መጋዘን ስራ አስኪያጅ እና ለዋና መስሪያ ቤት (Head Office) የሚላክ ሪፖርት" 
                    : "Auto-generated daily reports sent directly to Warehouse Manager & Head Office with material flow, loss values, and block breakdowns"}
                </p>
              </div>

              <div className="flex space-x-2">
                <button
                  onClick={() => {
                    onLogAction?.("Daily Consolidated Report Print", "Opened print view for Daily Site Consolidated Report");
                    if (typeof window !== "undefined" && typeof window.print === "function") {
                      window.print();
                    }
                  }}
                  className="px-3.5 py-2 bg-rose-600 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
                >
                  <Printer size={14} />
                  <span>{isAmharic ? "PDF አትም" : "Export PDF"}</span>
                </button>
                <button
                  onClick={() => {
                    const rows: string[] = [
                      "Report ID,Date,Site,Material,Opening,Received,Issued,Returned,Lost,Damaged,Closing Stock,Unit",
                    ];
                    computedDailyConsolidatedReports.forEach((dcr) => {
                      dcr.materialSummaries.forEach((mat) => {
                        rows.push(
                          [
                            dcr.id,
                            dcr.date,
                            `"${String(dcr.siteName || "").replace(/"/g, '""')}"`,
                            `"${String(mat.materialName || "").replace(/"/g, '""')}"`,
                            mat.openingStock,
                            mat.received,
                            mat.issued,
                            mat.returned,
                            mat.lost,
                            mat.damaged,
                            mat.closingStock,
                            mat.unit || "Pcs",
                          ].join(",")
                        );
                      });
                    });
                    const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8;" });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = `daily-site-consumption-${new Date().toISOString().slice(0, 10)}.csv`;
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                    URL.revokeObjectURL(url);
                    onLogAction?.("Daily Consolidated Report CSV Export", "Exported Daily Site Consolidated Report CSV");
                  }}
                  className="px-3.5 py-2 bg-emerald-600 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
                >
                  <FileSpreadsheet size={14} />
                  <span>{isAmharic ? "Excel (CSV) አውርድ" : "Export Excel"}</span>
                </button>
              </div>
            </div>

            <div className="px-4 py-2.5 bg-slate-950 border border-cyan-500/20 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-cyan-300 font-semibold">
                {isAmharic
                  ? "ቀመር፦ የቀሪ ክምችት = የጠዋት መነሻ (Opening) + የገባ (Received) − የወጣ (Issued) + የተመለሰ (Returned)"
                  : "Formula: Closing Stock = Opening + Received − Issued + Returned"}
              </span>
              <span className="text-[11px] font-mono text-slate-400">
                {isAmharic
                  ? `${computedDailyConsolidatedReports.length} ዕለታዊ ሪፖርቶች`
                  : `${computedDailyConsolidatedReports.length} Consolidated Report(s)`}
              </span>
            </div>

            {/* CONSOLIDATED REPORT CARDS */}
            {computedDailyConsolidatedReports.map(dcr => (
              <div key={dcr.id} className="p-5 bg-slate-950 rounded-2xl border border-slate-800 space-y-4">
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-2 border-b border-slate-800 pb-3">
                  <div>
                    <span className="text-[10px] font-mono text-cyan-400 uppercase font-bold block">{dcr.id} • {dcr.date}</span>
                    <h3 className="text-base font-black text-white">{dcr.siteName} — {dcr.projectName}</h3>
                    <p className="text-xs text-slate-400">{isAmharic ? "የሳይት ስቶር ኃላፊ" : "Site Storekeeper"}: {dcr.siteStoreOwner}</p>
                  </div>

                  <div className="flex items-center space-x-2">
                    <span className="px-3 py-1 bg-emerald-950 border border-emerald-800 text-emerald-400 text-xs font-mono font-bold rounded-full flex items-center space-x-1">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
                      <span>{dcr.syncStatus}</span>
                    </span>
                  </div>
                </div>

                {/* METRICS ROW */}
                <div className="grid grid-cols-2 md:grid-cols-5 gap-3 font-mono text-xs">
                  <div className="p-3 bg-slate-900 rounded-xl border border-slate-800">
                    <span className="text-[10px] text-slate-500 uppercase font-bold block">{isAmharic ? "ጠቅላላ ወጪ" : "Total Items Issued"}</span>
                    <span className="text-sm font-black text-white mt-1 block">{dcr.totalItemsIssued} Pcs</span>
                  </div>
                  <div className="p-3 bg-slate-900 rounded-xl border border-slate-800">
                    <span className="text-[10px] text-slate-500 uppercase font-bold block">{isAmharic ? "የተመለሱ" : "Items Returned"}</span>
                    <span className="text-sm font-black text-emerald-400 mt-1 block">{dcr.totalItemsReturned} Pcs</span>
                  </div>
                  <div className="p-3 bg-slate-900 rounded-xl border border-slate-800">
                    <span className="text-[10px] text-slate-500 uppercase font-bold block">{isAmharic ? "የጠፉ" : "Items Lost"}</span>
                    <span className="text-sm font-black text-rose-400 mt-1 block">{dcr.totalItemsLost} Pcs</span>
                  </div>
                  <div className="p-3 bg-slate-900 rounded-xl border border-slate-800">
                    <span className="text-[10px] text-slate-500 uppercase font-bold block">{isAmharic ? "የኪሳራ ግምት" : "Loss Financial Value"}</span>
                    <span className="text-sm font-black text-amber-400 mt-1 block">{formatCurrency(dcr.totalLossValueETB, "ETB", "ETB 0")}</span>
                  </div>
                  <div className="p-3 bg-slate-900 rounded-xl border border-slate-800">
                    <span className="text-[10px] text-slate-500 uppercase font-bold block">{isAmharic ? "ለHQ የተላከበት" : "Transmitted To HQ"}</span>
                    <span className="text-[10px] text-slate-300 mt-1 block font-sans">{dcr.sentToHeadOfficeAt}</span>
                  </div>
                </div>

                {/* MATERIAL FLOW SUMMARY TABLE */}
                <div className="border border-slate-800 rounded-xl overflow-hidden">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-900 border-b border-slate-800 text-[10px] font-black uppercase tracking-widest text-slate-400">
                        <th className="p-3">{isAmharic ? "የእቃው አይነት" : "Material Category"}</th>
                        <th className="p-3 text-center">{isAmharic ? "መነሻ (Opening)" : "Opening"}</th>
                        <th className="p-3 text-center">{isAmharic ? "የገባ (Received)" : "Received"}</th>
                        <th className="p-3 text-center">{isAmharic ? "ወጪ (Issued)" : "Issued"}</th>
                        <th className="p-3 text-center">{isAmharic ? "የተመለሰ (Returned)" : "Returned"}</th>
                        <th className="p-3 text-center">{isAmharic ? "የጠፋ (Lost)" : "Lost"}</th>
                        <th className="p-3 text-center">{isAmharic ? "የተበላሸ (Damaged)" : "Damaged"}</th>
                        <th className="p-3 text-center">{isAmharic ? "ቀሪ ክምችት (Closing)" : "Closing Stock"}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60 font-mono text-xs">
                      {dcr.materialSummaries.map((mat, idx) => (
                        <tr key={idx} className="hover:bg-slate-900/40 text-slate-200">
                          <td className="p-3 font-sans font-bold text-white">{mat.materialName}</td>
                          <td className="p-3 text-center text-slate-400">{mat.openingStock}</td>
                          <td className="p-3 text-center text-emerald-400">{mat.received}</td>
                          <td className="p-3 text-center text-amber-400">{mat.issued}</td>
                          <td className="p-3 text-center text-cyan-400">{mat.returned}</td>
                          <td className="p-3 text-center text-rose-400 font-bold">{mat.lost}</td>
                          <td className="p-3 text-center text-amber-300 font-bold">{mat.damaged}</td>
                          <td className="p-3 text-center text-white font-bold">{mat.closingStock}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* 5. MATERIAL RECEIVING MODULE */}
        {activeTab === "receiving" && (
          <div className="space-y-6 animate-fadeIn">
            <div className="flex flex-wrap justify-between items-center gap-3">
              <div>
                <h2 className="text-lg font-black uppercase text-white">
                  {isAmharic ? "ከመጋዘን እቃ መቀበያ መዝገብ" : "Material Receiving Register"}
                </h2>
                <p className="text-xs text-slate-400">{isAmharic ? "ከመጋዘን፣ ከአቅራቢዎች እና ከሌሎች ሳይቶች የመጡ እቃዎችን መረከቢያ" : "Verify Batch, Bundle, Serial, QR Code, GPS & Digital Signature"}</p>
              </div>

              <button
                onClick={() => setShowReceiveModal(true)}
                className="px-4 py-2 bg-emerald-600 text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center space-x-2 cursor-pointer shadow-md"
              >
                <Plus size={14} />
                <span>{isAmharic ? "አዲስ እቃ ተቀበል" : "Receive Shipment"}</span>
              </button>
            </div>

            {/* Receiving Table */}
            <div className="bg-slate-950 rounded-2xl border border-slate-800 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-900 border-b border-slate-800 text-[10px] font-black uppercase tracking-widest text-slate-400">
                      <th className="p-4">{isAmharic ? "መለያ ቁጥር" : "Report ID"}</th>
                      <th className="p-4">{isAmharic ? "የእቃው ስም" : "Material Name"}</th>
                      <th className="p-4">{isAmharic ? "ብዛት" : "Quantity"}</th>
                      <th className="p-4">{isAmharic ? "ምንጭ" : "Source"}</th>
                      <th className="p-4">{isAmharic ? "ባች / ጥቅል" : "Batch / Bundle"}</th>
                      <th className="p-4">{isAmharic ? "አሽከርካሪ እና መኪና" : "Driver & Truck"}</th>
                      <th className="p-4">{isAmharic ? "የGPS ማረጋገጫ" : "GPS Verification"}</th>
                      <th className="p-4">{isAmharic ? "ሁኔታ" : "Status"}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-mono text-xs">
                    {unifiedReceivingReports.map(rep => (
                      <tr key={rep.id} className="hover:bg-slate-900/40 text-slate-200">
                        <td className="p-4 font-bold text-slate-400">{rep.id}</td>
                        <td className="p-4 font-sans font-bold text-white">{rep.materialName}</td>
                        <td className="p-4 font-black text-emerald-400">{rep.quantity} {rep.unit}</td>
                        <td className="p-4"><span className="px-2 py-0.5 bg-slate-900 border border-slate-800 rounded text-[10px] font-bold">{rep.source}</span></td>
                        <td className="p-4 text-slate-400">{rep.batchNumber} / {rep.bundleNumber}</td>
                        <td className="p-4 font-sans text-slate-300">{rep.driverName} ({rep.truckPlate})</td>
                        <td className="p-4 text-[10px] text-slate-400 flex items-center space-x-1">
                          <MapPin size={12} className="text-emerald-400" />
                          <span>{rep.gpsLocation}</span>
                        </td>
                        <td className="p-4">
                          <span className="px-2 py-0.5 bg-emerald-950 text-emerald-400 border border-emerald-900 rounded text-[10px] font-black uppercase flex items-center space-x-1 w-fit">
                            <CheckCircle2 size={10} />
                            <span>{isAmharic ? "ተቀብሏል" : "Received"}</span>
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* 3. MATERIAL ISSUE MODULE */}
        {activeTab === "issue" && (
          <div className="space-y-6 animate-fadeIn">
            <div className="flex flex-wrap justify-between items-center gap-3">
              <div>
                <h2 className="text-lg font-black uppercase text-white">
                  {isAmharic ? "የእቃ ወጪ መዝገብ (ለሳይት ቡድን)" : "Material Issue Log (Dispatch to Site)"}
                </h2>
                <p className="text-xs text-slate-400">{isAmharic ? "ለኢንጂነሮች፣ ለሱፐርቫይዘሮች እና ለጋንግ ቺፎች እቃዎችን ማስረከቢያ" : "Track receiver name, building, floor, zone & reduce stock automatically"}</p>
              </div>

              <button
                onClick={() => setShowIssueModal(true)}
                className="px-4 py-2 bg-amber-600 text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center space-x-2 cursor-pointer shadow-md"
              >
                <ArrowRightLeft size={14} />
                <span>{isAmharic ? "እቃዎች አስረክብ" : "Issue to Site"}</span>
              </button>
            </div>

            {/* Issue Table */}
            <div className="bg-slate-950 rounded-2xl border border-slate-800 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-900 border-b border-slate-800 text-[10px] font-black uppercase tracking-widest text-slate-400">
                      <th className="p-4">{isAmharic ? "የወጪ መለያ" : "Issue ID"}</th>
                      <th className="p-4">{isAmharic ? "ተረካቢ" : "Receiver"}</th>
                      <th className="p-4">{isAmharic ? "ሚና / ክፍል" : "Role / Dept"}</th>
                      <th className="p-4">{isAmharic ? "ቦታ" : "Target Location"}</th>
                      <th className="p-4">{isAmharic ? "የተሰጠ እቃ" : "Material Issued"}</th>
                      <th className="p-4">{isAmharic ? "ብዛት" : "Quantity"}</th>
                      <th className="p-4">{isAmharic ? "ጊዜ" : "Issue Time"}</th>
                      <th className="p-4">{isAmharic ? "ፊርማ" : "Signature"}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-mono text-xs">
                    {unifiedIssueRecords.map(iss => (
                      <tr key={iss.id} className="hover:bg-slate-900/40 text-slate-200">
                        <td className="p-4 font-bold text-slate-400">{iss.id}</td>
                        <td className="p-4 font-sans font-bold text-white">{iss.receiverName}</td>
                        <td className="p-4 text-slate-400">{iss.receiverRole} ({iss.department})</td>
                        <td className="p-4 text-slate-300 font-sans">{iss.building} - {iss.floor} ({iss.zone})</td>
                        <td className="p-4 font-sans font-bold text-amber-400">{iss.materialName}</td>
                        <td className="p-4 font-black text-white">{iss.quantity} {iss.unit}</td>
                        <td className="p-4 text-slate-400">{iss.issueDate}</td>
                        <td className="p-4">
                          <span className="px-2 py-0.5 bg-emerald-950 text-emerald-400 border border-emerald-900 rounded text-[10px] font-bold flex items-center space-x-1 w-fit">
                            <PenTool size={10} />
                            <span>{isAmharic ? "ተፈርሟል" : "Signed"}</span>
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* 4. MATERIAL RETURNS MODULE */}
        {activeTab === "returns" && (
          <div className="space-y-6 animate-fadeIn">
            <div>
              <h2 className="text-lg font-black uppercase text-white">
                {isAmharic ? "የተመለሱ እቃዎች እና የሁኔታ ምርመራ" : "Material Return & Condition Inspection"}
              </h2>
              <p className="text-xs text-slate-400">{isAmharic ? "ከሳይት የተመለሱ እቃዎችን ሁኔታ መመደቢያ (Good, Cleaning, Repair, Scrap)" : "Automated inventory reintegration based on physical inspection"}</p>
            </div>

            <div className="bg-slate-950 rounded-2xl border border-slate-800 overflow-hidden">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-900 border-b border-slate-800 text-[10px] font-black uppercase tracking-widest text-slate-400">
                    <th className="p-4">{isAmharic ? "የመመለሻ መለያ" : "Return ID"}</th>
                    <th className="p-4">{isAmharic ? "የእቃው ስም" : "Material Name"}</th>
                    <th className="p-4">{isAmharic ? "ብዛት" : "Quantity"}</th>
                    <th className="p-4">{isAmharic ? "መላሽ" : "Returned By"}</th>
                    <th className="p-4">{isAmharic ? "የእቃው ሁኔታ" : "Classified Condition"}</th>
                    <th className="p-4">{isAmharic ? "የምርመራ ማስታወሻ" : "Inspection Notes"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-mono text-xs">
                  {unifiedReturnRecords.map(ret => (
                    <tr key={ret.id} className="hover:bg-slate-900/40 text-slate-200">
                      <td className="p-4 font-bold text-slate-400">{ret.id}</td>
                      <td className="p-4 font-sans font-bold text-white">{ret.materialName}</td>
                      <td className="p-4 font-black text-blue-400">{ret.quantity} Pcs</td>
                      <td className="p-4 font-sans text-slate-300">{ret.returnedBy}</td>
                      <td className="p-4">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                          ret.condition === "Good Condition" ? "bg-emerald-950 text-emerald-400" :
                          ret.condition === "Needs Cleaning" ? "bg-purple-950 text-purple-400" :
                          "bg-amber-950 text-amber-400"
                        }`}>
                          {ret.condition}
                        </span>
                      </td>
                      <td className="p-4 font-sans text-slate-400 text-[11px]">{ret.notes}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 5. FORMWORK TRACKING MODULE (STRICTLY WAREHOUSE MANAGER APP, HEAD OFFICE MANAGER APP & ADMIN APP ONLY) */}
        {activeTab === "formwork-tracking" && (isSuperAdminOrHQ || appMode === "warehouse_manager") && (
          <div className="space-y-6 animate-fadeIn">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-300 text-[10px] font-bold">
                    {isAmharic
                      ? "በመጋዘን አስተዳዳሪ፣ ዋና መ/ቤት እና አድሚን መተግበሪያ ብቻ የሚቆጣጠር"
                      : "Controlled Only by Warehouse Manager App • Head Office App • Admin App"}
                  </span>
                </div>
                <h2 className="text-lg font-black uppercase text-white">Aluminum Formwork Panel Tracking</h2>
                <p className="text-xs text-slate-400">{isAmharic ? "እያንዳንዱን የአሉሚኒየም ፓነል በቦታው፣ በፎቅ፣ በዞን እና በኃላፊ ሰው መከታተያ" : "Real-time panel status, serial numbers & current zone locations"}</p>
              </div>
              <button
                onClick={() => setShowRegisterPanelModal(true)}
                className="px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center space-x-2 cursor-pointer shadow-lg transition"
              >
                <Plus size={16} />
                <span>{isAmharic ? "+ አዲስ ፓነል መመዝገቢያ" : "+ Register Formwork Panel"}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 font-mono text-xs">
              <div className="p-4 bg-slate-950 rounded-2xl border border-slate-800">
                <span className="text-[10px] text-slate-500 uppercase font-bold block">Total Stocked Panels</span>
                <span className="text-lg font-black text-white mt-1 block">{totalFormworkPanelsCount} Pcs</span>
              </div>
              <div className="p-4 bg-slate-950 rounded-2xl border border-slate-800">
                <span className="text-[10px] text-slate-500 uppercase font-bold block">Installed at Building A</span>
                <span className="text-lg font-black text-emerald-400 mt-1 block">420 Pcs</span>
              </div>
              <div className="p-4 bg-slate-950 rounded-2xl border border-slate-800">
                <span className="text-[10px] text-slate-500 uppercase font-bold block">In Transit / Dispatched</span>
                <span className="text-lg font-black text-blue-400 mt-1 block">150 Pcs</span>
              </div>
              <div className="p-4 bg-slate-950 rounded-2xl border border-slate-800">
                <span className="text-[10px] text-slate-500 uppercase font-bold block">In Store Shed</span>
                <span className="text-lg font-black text-amber-400 mt-1 block">280 Pcs</span>
              </div>
            </div>
          </div>
        )}

        {/* 6. SITE STORE INVENTORY MODULE */}
        {activeTab === "inventory" && (
          <div className="space-y-6 animate-fadeIn">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div>
                <h2 className="text-lg font-black uppercase text-white">Site Store Master Inventory</h2>
                <p className="text-xs text-slate-400">{isAmharic ? "10 የክፍል ዓይነቶች፡ ሲሚንቶ፣ ብረት፣ ፎርምወርክ፣ መሳርያዎች እና መለዋወጫዎች" : "10 Material Categories: Cement, Rebar, Formwork, Tools, Spare Parts"}</p>
              </div>

              {/* Filters & Actions */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => setShowNewStockModal(true)}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center space-x-1.5 cursor-pointer shadow-lg transition"
                >
                  <Plus size={14} />
                  <span>{isAmharic ? "+ አዲስ ስቶክ መመዝገቢያ" : "+ Register Stock Item"}</span>
                </button>
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-2.5 text-slate-500" />
                  <input
                    type="text"
                    value={searchFilter}
                    onChange={e => setSearchFilter(e.target.value)}
                    placeholder={isAmharic ? "እቃ ፈልግ..." : "Search items..."}
                    className="bg-slate-950 border border-slate-800 text-xs pl-8 pr-3 py-1.5 rounded-xl text-white focus:outline-none focus:border-amber-500"
                  />
                </div>

                <select
                  value={categoryFilter}
                  onChange={e => setCategoryFilter(e.target.value)}
                  className="bg-slate-950 border border-slate-800 text-xs px-3 py-1.5 rounded-xl text-white focus:outline-none focus:border-amber-500"
                >
                  <option value="All">All Categories</option>
                  <option value="Cement">Cement</option>
                  <option value="Rebar">Rebar</option>
                  {(isSuperAdminOrHQ || appMode === "warehouse_manager") && (
                    <option value="Aluminum Panels">Aluminum Panels</option>
                  )}
                  <option value="Beams">Beams</option>
                  <option value="Props">Props</option>
                  <option value="Brackets">Brackets</option>
                  <option value="Plywood">Plywood</option>
                  <option value="Tools">Tools</option>
                  <option value="Consumables">Consumables</option>
                  <option value="Spare Parts">Spare Parts</option>
                </select>
              </div>
            </div>

            {/* Inventory Table */}
            <div className="bg-slate-950 rounded-2xl border border-slate-800 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-900 border-b border-slate-800 text-[10px] font-black uppercase tracking-widest text-slate-400">
                      <th className="p-4">Code / ID</th>
                      <th className="p-4">Material Name</th>
                      <th className="p-4">Category</th>
                      <th className="p-4">Total Stock</th>
                      <th className="p-4">Available</th>
                      <th className="p-4">Reserved</th>
                      <th className="p-4">Shed Location</th>
                      <th className="p-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-mono text-xs">
                    {filteredStoreItems.map(item => (
                      <tr key={item.id} className="hover:bg-slate-900/40 text-slate-200">
                        <td className="p-4 text-slate-400 font-bold">{item.code}</td>
                        <td className="p-4 font-sans font-bold text-white">{item.name}</td>
                        <td className="p-4"><span className="px-2 py-0.5 bg-slate-900 border border-slate-800 rounded text-[10px] font-bold">{item.category}</span></td>
                        <td className="p-4 font-black text-white">{item.totalStock} {item.unit}</td>
                        <td className="p-4 font-black text-emerald-400">{item.availableStock} {item.unit}</td>
                        <td className="p-4 text-blue-400">{item.reservedStock} {item.unit}</td>
                        <td className="p-4 font-sans text-slate-300">{item.warehouseLocation}</td>
                        <td className="p-4">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                            item.status === "In Stock" ? "bg-emerald-950 text-emerald-400" : "bg-red-950 text-red-400"
                          }`}>
                            {item.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* 7. INVENTORY AUDIT MODULE */}
        {activeTab === "audit" && (
          <div className="space-y-6 animate-fadeIn">
            <div>
              <h2 className="text-lg font-black uppercase text-white">Store Inventory Audit & Physical Count Comparison</h2>
              <p className="text-xs text-slate-400">{isAmharic ? "በእጅ የተቆጠረ (Physical Count) ከስርዓቱ (System Count) ጋር ማነፃፀሪያ" : "Auto-generate discrepancy report and variance log"}</p>
            </div>

            <div className="bg-slate-950 rounded-2xl border border-slate-800 overflow-hidden">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-900 border-b border-slate-800 text-[10px] font-black uppercase tracking-widest text-slate-400">
                    <th className="p-4">Audit ID</th>
                    <th className="p-4">Audit Type</th>
                    <th className="p-4">Item Name</th>
                    <th className="p-4">Physical Count</th>
                    <th className="p-4">System Count</th>
                    <th className="p-4">Variance</th>
                    <th className="p-4">Auditor</th>
                    <th className="p-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-mono text-xs">
                  {auditRecords.map(aud => (
                    <tr key={aud.id} className="hover:bg-slate-900/40 text-slate-200">
                      <td className="p-4 text-slate-400 font-bold">{aud.id}</td>
                      <td className="p-4 font-sans font-bold text-white">{aud.auditType}</td>
                      <td className="p-4 font-sans text-slate-300">{aud.itemName}</td>
                      <td className="p-4 font-black text-emerald-400">{aud.physicalCount}</td>
                      <td className="p-4 font-black text-white">{aud.systemCount}</td>
                      <td className={`p-4 font-black ${aud.discrepancy === 0 ? "text-slate-400" : "text-red-400"}`}>{aud.discrepancy}</td>
                      <td className="p-4 font-sans text-slate-400">{aud.auditorName}</td>
                      <td className="p-4">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${aud.status === "Balanced" ? "bg-emerald-950 text-emerald-400" : "bg-red-950 text-red-400"}`}>
                          {aud.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 8. MATERIAL REQUEST WORKFLOW MODULE */}
        {activeTab === "requests" && (
          <div className="space-y-6 animate-fadeIn">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
              <div>
                <h2 className="text-lg font-black uppercase text-white">
                  {appMode === "warehouse_manager"
                    ? (isAmharic ? "የመጋዘን ማናጀር — የእቃ ጥያቄዎች ግምገማ እና ማጽደቂያ" : "Warehouse Manager — Material Request Review & Approval")
                    : (isAmharic ? "ከመጋዘን ማናጀር እቃ መጠየቂያ እና መቀበያ" : "Store Manager & Site Manager — Material Requests to Warehouse Manager")}
                </h2>
                <p className="text-xs text-slate-400">
                  {appMode === "warehouse_manager"
                    ? (isAmharic ? "ከሳይት ስቶር የመጡ የእቃ ጥያቄዎችን መገምገሚያ፣ ማፅደቂያ እና መላኪያ" : "Warehouse Manager authority: Review, Approve, Partially Approve, or Reject site material requests")
                    : (isAmharic ? "ከዋናው መጋዘን እቃ መጠየቂያ እና የተላኩትን መረከቢያ" : "Request materials from Warehouse Manager and track approval/dispatch status")}
                </p>
              </div>
              {(appMode === "store_owner" || isSuperAdminOrHQ || isStoreManagerOnly) && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => setShowNewWarehouseReqModal(true)}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-black uppercase cursor-pointer flex items-center gap-1.5 shadow-md"
                  >
                    <Plus size={14} />
                    <span>{isAmharic ? "+ ከዋናው መጋዘን እቃ ጠይቅ" : "+ Request Items from Warehouse"}</span>
                  </button>
                  <button
                    onClick={() => setActiveTab("receiving")}
                    className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl text-xs font-black uppercase cursor-pointer flex items-center gap-1.5 shadow-md"
                  >
                    <Truck size={14} />
                    <span>{isAmharic ? "ከመጋዘን እቃ መቀበያ" : "Open Receiving (GIV)"}</span>
                  </button>
                </div>
              )}
            </div>

            <div className="bg-slate-950 rounded-2xl border border-slate-800 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-900 border-b border-slate-800 text-[10px] font-black uppercase tracking-widest text-slate-400">
                      <th className="p-4">{isAmharic ? "የጥያቄ መለያ" : "Req ID"}</th>
                      <th className="p-4">{isAmharic ? "ጠያቂ" : "Requester"}</th>
                      <th className="p-4">{isAmharic ? "ሳይት እና ቦታ" : "Target Site & Zone"}</th>
                      <th className="p-4">{isAmharic ? "የተጠየቀ እቃ" : "Material Requested"}</th>
                      <th className="p-4">{isAmharic ? "የተጠየቀ ብዛት" : "Qty Needed"}</th>
                      <th className="p-4">{isAmharic ? "ዓላማ" : "Purpose"}</th>
                      <th className="p-4">{isAmharic ? "ሁኔታ" : "Status"}</th>
                      <th className="p-4">{isAmharic ? "የተፈቀደ ተግባር" : "Role-Authorized Action"}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-mono text-xs">
                    {materialRequests.map(req => {
                      const anyReq = req as any;
                      const firstLine = Array.isArray(anyReq.items) ? anyReq.items[0] : undefined;
                      const displayReqId = anyReq.requestNumber || req.id;
                      const displayRequester = req.requesterName || anyReq.requestedByName || "Store Manager";
                      const displayRole = req.requesterRole || anyReq.requestedByRole || "Store Manager";
                      const displayLocation = [req.building || anyReq.projectStoreName, req.floor || anyReq.projectName].filter(Boolean).join(" - ");
                      const displayMaterial = req.materialName || firstLine?.itemName || "-";
                      const displayQty = req.requestedQty ?? firstLine?.requestedQty ?? 0;
                      const displayUnit = req.unit || firstLine?.unit || "";
                      return (
                      <tr key={req.id} className="hover:bg-slate-900/40 text-slate-200">
                        <td className="p-4 text-slate-400 font-bold">{displayReqId}</td>
                        <td className="p-4 font-sans font-bold text-white">{displayRequester} ({displayRole})</td>
                        <td className="p-4 font-sans text-slate-300">{displayLocation || "-"}</td>
                        <td className="p-4 font-sans font-bold text-amber-400">{displayMaterial}</td>
                        <td className="p-4 font-black text-white">{displayQty} {displayUnit}</td>
                        <td className="p-4 font-sans text-slate-400 text-[11px]">{req.purpose || "-"}</td>
                        <td className="p-4">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                            req.status === "Approved" || req.status === "Issued" || anyReq.status === "Director Approved" || anyReq.status === "Fully Dispatched" ? "bg-emerald-950 text-emerald-400" :
                            req.status === "Rejected" || anyReq.status === "Director Disapproved" ? "bg-red-950 text-red-400" : "bg-amber-950 text-amber-400"
                          }`}>
                            {isAmharic
                              ? req.status === "Approved"
                                ? "ጸድቋል"
                                : req.status === "Issued"
                                ? "ተልኳል"
                                : req.status === "Rejected"
                                ? "ውድቅ ተደርጓል"
                                : req.status === "Pending"
                                ? "በመጠባበቅ ላይ"
                                : req.status
                              : req.status}
                          </span>
                        </td>
                        <td className="p-4">
                          {(canonicalRole === "warehouse_manager" || isSuperAdminOrHQ) && appMode === "warehouse_manager" ? (
                            req.status === "Pending" ? (
                              <div className="flex space-x-2">
                                <button
                                  onClick={() => handleApproveRequest(req.id)}
                                  className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[10px] font-bold cursor-pointer"
                                >
                                  {isAmharic ? "አጽድቅ እና ላክ" : "Approve & Issue"}
                                </button>
                                <button
                                  onClick={() => handleRejectRequest(req.id)}
                                  className="px-2.5 py-1 bg-red-600 hover:bg-red-700 text-white rounded text-[10px] font-bold cursor-pointer"
                                >
                                  {isAmharic ? "ውድቅ አድርግ" : "Reject"}
                                </button>
                              </div>
                            ) : (
                              <span className="text-slate-500 text-[10px]">
                                {isAmharic ? "በመጋዘን ማናጀር ተስተናግዷል" : "Processed by Warehouse"}
                              </span>
                            )
                          ) : (
                            req.status === "Pending" || anyReq.status === "Submitted" ? (
                              <span className="text-amber-400 text-[10px] font-bold">
                                {isAmharic ? "የመጋዘን ማናጀር ማጽደቂያ በመጠባበቅ ላይ" : "Awaiting Warehouse Manager Approval"}
                              </span>
                            ) : req.status === "Approved" || req.status === "Issued" || anyReq.status === "Director Approved" ? (
                              <button
                                onClick={() => {
                                  setReceiveForm(prev => ({
                                    ...prev,
                                    materialName: displayMaterial,
                                    quantity: Number(displayQty) || prev.quantity,
                                    unit: displayUnit || prev.unit,
                                    source: "Warehouse",
                                    receivedBy: currentUserProfile?.displayName || (isStoreManagerOnly ? "Store Manager" : "Site Manager")
                                  }));
                                  setShowReceiveModal(true);
                                }}
                                className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-[10px] font-bold cursor-pointer"
                              >
                                {isAmharic ? "መቀበሉን አረጋግጥ" : "Confirm Receipt"}
                              </button>
                            ) : (
                              <span className="text-rose-400 text-[10px] font-bold">
                                {isAmharic ? "ውድቅ ተደርጓል" : req.status}
                              </span>
                            )
                          )}
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* 9. QR & BARCODE SYSTEM & LABEL PRINTING MODULE */}
        {activeTab === "qr-barcode" && (
          <div className="space-y-6 animate-fadeIn">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-4">
              <div>
                <h2 className="text-lg font-black uppercase text-white flex items-center space-x-2">
                  <QrCode size={20} className="text-amber-400" />
                  <span>{isAmharic ? "የQR ኮድ እና ባርኮድ ሌብል ማዘጋጃ እና ስካነር" : "Accessory QR Code & Barcode Label Generator & Scanner"}</span>
                </h2>
                <p className="text-xs text-slate-400">
                  {isAmharic 
                    ? "ለአሉሚኒየም ፎርምወርክ መለዋወጫዎች እና እቃዎች ልዩ የQR ኮድ ሌብሎችን አዘጋጅተው ያትሙ"
                    : "Generate, batch-select, and print unique high-density QR code sticker labels for all inventory accessories."}
                </p>
              </div>

              {/* Sub-tab Navigation */}
              <div className="flex bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs">
                <button
                  onClick={() => setQrSubTab("generator")}
                  className={`px-4 py-2 rounded-lg font-extrabold transition-all flex items-center space-x-2 cursor-pointer ${
                    qrSubTab === "generator" 
                      ? "bg-amber-500 text-slate-950 shadow-md font-bold" 
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  <Printer size={14} />
                  <span>{isAmharic ? "ሌብል ማዘጋጃና ማተሚያ" : "Label Generator & Print Station"}</span>
                </button>
                <button
                  onClick={() => setQrSubTab("scanner")}
                  className={`px-4 py-2 rounded-lg font-extrabold transition-all flex items-center space-x-2 cursor-pointer ${
                    qrSubTab === "scanner" 
                      ? "bg-amber-500 text-slate-950 shadow-md font-bold" 
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  <Scan size={14} />
                  <span>{isAmharic ? "የካሜራ ስካነር ሙከራ" : "Live Scanner Simulator"}</span>
                </button>
              </div>
            </div>

            {/* SUB-TAB 1: LABEL GENERATOR & BATCH PRINTING */}
            {qrSubTab === "generator" && (
              <div className="space-y-6">
                {/* Print Settings & Filter Toolbar */}
                <div className="bg-slate-950 p-5 rounded-2xl border border-slate-800 space-y-4">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    
                    {/* Filters */}
                    <div className="flex flex-wrap items-center gap-3">
                      <div>
                        <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                          {isAmharic ? "ምድብ (Category)" : "Category Filter"}
                        </label>
                        <select
                          value={qrSelectedCategory}
                          onChange={(e) => setQrSelectedCategory(e.target.value)}
                          className="bg-slate-900 border border-slate-800 text-xs text-white rounded-xl px-3 py-2 focus:outline-none focus:border-amber-500 font-sans"
                        >
                          <option value="All">All Categories ({allPrintableAccessories.length})</option>
                          {ACCESSORY_CATEGORIES.map((cat, idx) => (
                            <option key={idx} value={cat}>{cat}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                          {isAmharic ? "እቃ ፈልግ" : "Search Accessory"}
                        </label>
                        <div className="relative">
                          <Search size={14} className="absolute left-3 top-3 text-slate-500" />
                          <input
                            type="text"
                            value={qrSearch}
                            onChange={(e) => setQrSearch(e.target.value)}
                            placeholder={isAmharic ? "በስም ወይም በኮድ..." : "Search code, name..."}
                            className="bg-slate-900 border border-slate-800 text-xs pl-8 pr-3 py-2 rounded-xl text-white focus:outline-none focus:border-amber-500"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                          {isAmharic ? "የሌብል አይነት" : "Label Paper Size"}
                        </label>
                        <select
                          value={qrLabelFormat}
                          onChange={(e) => setQrLabelFormat(e.target.value as any)}
                          className="bg-slate-900 border border-slate-800 text-xs text-white rounded-xl px-3 py-2 focus:outline-none focus:border-amber-500"
                        >
                          <option value="thermal">Thermal Sticker (50mm x 30mm)</option>
                          <option value="industrial">Industrial Heavy Tag (70mm x 50mm)</option>
                          <option value="grid_a4">A4 Sticker Sheet (21 Labels/Sheet)</option>
                        </select>
                      </div>

                      <div>
                        <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                          {isAmharic ? "የኮፒ ብዛት" : "Copies / Item"}
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={20}
                          value={qrLabelCopies}
                          onChange={(e) => setQrLabelCopies(Math.max(1, parseInt(e.target.value) || 1))}
                          className="w-20 bg-slate-900 border border-slate-800 text-xs text-white rounded-xl px-3 py-2 focus:outline-none focus:border-amber-500 text-center font-mono font-bold"
                        />
                      </div>
                    </div>

                    {/* Quick Selection Actions & Print Trigger */}
                    <div className="flex items-center space-x-3 self-end lg:self-center">
                      <button
                        type="button"
                        onClick={() => {
                          if (qrSelectedBatchIds.length === filteredPrintableAccessories.length) {
                            setQrSelectedBatchIds([]);
                          } else {
                            setQrSelectedBatchIds(filteredPrintableAccessories.map(i => i.id));
                          }
                        }}
                        className="px-3.5 py-2 bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-300 rounded-xl text-xs font-bold cursor-pointer transition"
                      >
                        {qrSelectedBatchIds.length === filteredPrintableAccessories.length ? "Deselect All" : "Select All Filtered"}
                      </button>

                      <button
                        type="button"
                        onClick={() => window.print()}
                        disabled={qrSelectedBatchIds.length === 0}
                        className="px-6 py-2.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black text-xs rounded-xl shadow-lg flex items-center space-x-2 transition transform active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                      >
                        <Printer size={16} />
                        <span>
                          {isAmharic ? "የተመረጡትን ሌብሎች አትም" : "Print Selected QR Labels"} ({qrSelectedBatchIds.length * qrLabelCopies})
                        </span>
                      </button>
                    </div>

                  </div>
                </div>

                {/* Batch Item Selector Table */}
                <div className="bg-slate-950 rounded-2xl border border-slate-800 overflow-hidden">
                  <div className="p-3 bg-slate-900 border-b border-slate-800 flex justify-between items-center text-xs">
                    <span className="font-bold text-white uppercase tracking-wider">
                      Inventory Accessory Selection List ({filteredPrintableAccessories.length} items found)
                    </span>
                    <span className="text-amber-400 font-mono font-bold">
                      {qrSelectedBatchIds.length} items checked
                    </span>
                  </div>

                  <div className="max-h-60 overflow-y-auto divide-y divide-slate-800/60 font-mono text-xs">
                    {filteredPrintableAccessories.map(item => {
                      const isChecked = qrSelectedBatchIds.includes(item.id);
                      return (
                        <div
                          key={item.id}
                          onClick={() => {
                            if (isChecked) {
                              setQrSelectedBatchIds(prev => prev.filter(id => id !== item.id));
                            } else {
                              setQrSelectedBatchIds(prev => [...prev, item.id]);
                            }
                          }}
                          className={`p-3 flex items-center justify-between cursor-pointer transition ${
                            isChecked ? "bg-amber-950/20 text-white" : "hover:bg-slate-900/40 text-slate-400"
                          }`}
                        >
                          <div className="flex items-center space-x-3">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => {}}
                              className="rounded border-slate-700 bg-slate-900 text-amber-500 focus:ring-amber-500"
                            />
                            <div>
                              <span className="font-bold text-amber-400 mr-2">{item.code}</span>
                              <span className="font-sans font-bold text-white">{item.name}</span>
                              <span className="text-[10px] text-slate-500 ml-2 font-sans">({item.category})</span>
                            </div>
                          </div>

                          <div className="flex items-center space-x-4 text-[10px] text-slate-400">
                            <span>Size: <strong className="text-slate-300">{item.size}</strong></span>
                            <span>Bin: <strong className="text-slate-300">{item.warehouseLocation}</strong></span>
                            <span className="text-emerald-400 font-bold">Stock: {item.stock} {item.unit}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Printable QR Code Sticker Sheet Preview */}
                <div className="space-y-3">
                  <div className="flex justify-between items-center text-xs">
                    <h3 className="font-black uppercase text-amber-400 flex items-center space-x-2">
                      <QrCode size={16} />
                      <span>Printable QR Sticker Preview Sheet</span>
                    </h3>
                    <span className="text-slate-400 text-[11px]">
                      Showing preview for {qrSelectedBatchIds.length} items x {qrLabelCopies} copies = {qrSelectedBatchIds.length * qrLabelCopies} labels
                    </span>
                  </div>

                  <div
                    id="printable-qr-labels-container"
                    className="bg-white rounded-2xl p-6 border-2 border-slate-300 text-slate-900 shadow-2xl"
                  >
                    {qrSelectedBatchIds.length === 0 ? (
                      <div className="p-12 text-center text-slate-400 space-y-2">
                        <QrCode className="w-12 h-12 mx-auto text-slate-300" />
                        <p className="font-bold text-slate-600">No items selected for printing.</p>
                        <p className="text-xs">Check accessories in the list above to generate printable QR sticker labels.</p>
                      </div>
                    ) : (
                      <div
                        className={`grid gap-4 ${
                          qrLabelFormat === "grid_a4"
                            ? "grid-cols-3"
                            : qrLabelFormat === "industrial"
                            ? "grid-cols-2 md:grid-cols-3"
                            : "grid-cols-2 md:grid-cols-4"
                        }`}
                      >
                        {filteredPrintableAccessories
                          .filter(item => qrSelectedBatchIds.includes(item.id))
                          .flatMap(item =>
                            Array.from({ length: qrLabelCopies }).map((_, copyIdx) => (
                              <div
                                key={`${item.id}-label-copy-${copyIdx}`}
                                className="p-3 bg-white border-2 border-slate-900 rounded-xl shadow-sm flex flex-col justify-between space-y-2 text-slate-900 print:break-inside-avoid"
                              >
                                {/* Label Branding Header */}
                                <div className="border-b border-slate-300 pb-1 flex items-center justify-between text-[9px] font-bold font-mono tracking-tight text-slate-800">
                                  <span>BUILD-SYNC ERP</span>
                                  <span className="text-amber-700">FORMWORK ACC</span>
                                </div>

                                {/* Label Center - QR Code & Specs */}
                                <div className="flex items-center space-x-2">
                                  {/* Real Dynamic QR Code Generator */}
                                  <div className="shrink-0 p-1 bg-white border border-slate-900 rounded">
                                    <QrCodeView
                                      value={{
                                        type: "material",
                                        id: item.id,
                                        name: item.name,
                                        code: item.code,
                                        unit: item.unit || "pcs",
                                        material: item.material,
                                        location: item.warehouseLocation
                                      }}
                                      size={64}
                                      alt={`QR code for ${item.name}`}
                                    />
                                  </div>

                                  <div className="flex-1 min-w-0 space-y-0.5">
                                    <div className="flex items-center justify-between">
                                      <span className="font-mono font-extrabold text-xs text-amber-700">{item.code}</span>
                                      <span className="text-[9px] font-mono px-1 bg-slate-100 text-slate-700 rounded border border-slate-300">{item.id}</span>
                                    </div>
                                    <div className="font-extrabold text-xs text-slate-900 truncate leading-tight">{item.name}</div>
                                    <div className="text-[10px] text-slate-600 flex flex-wrap gap-x-2">
                                      <span>Mat: <strong>{item.material}</strong></span>
                                      <span>Size: <strong>{item.size}</strong></span>
                                    </div>
                                    <div className="text-[9px] font-mono text-slate-500 truncate pt-0.5">
                                      Bin: {item.warehouseLocation}
                                    </div>
                                  </div>
                                </div>

                                {/* Label Footer */}
                                <div className="border-t border-slate-300 pt-1 flex items-center justify-between text-[9px] font-mono text-slate-700">
                                  <span>{item.barcode}</span>
                                  <span className="font-bold text-slate-900">COPY #{copyIdx + 1}</span>
                                </div>
                              </div>
                            ))
                          )
                        }
                      </div>
                    )}
                  </div>
                </div>

                {/* Print Directive Style Block */}
                <style>{`
                  @media print {
                    body * {
                      visibility: hidden !important;
                    }
                    #printable-qr-labels-container, #printable-qr-labels-container * {
                      visibility: visible !important;
                    }
                    #printable-qr-labels-container {
                      position: absolute !important;
                      left: 0 !important;
                      top: 0 !important;
                      width: 100% !important;
                      background: white !important;
                      padding: 10px !important;
                      box-shadow: none !important;
                      border: none !important;
                    }
                  }
                `}</style>
              </div>
            )}

            {/* SUB-TAB 2: SCANNER SIMULATOR */}
            {qrSubTab === "scanner" && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Live Camera Scanner & Code Lookup */}
                <div className="bg-slate-950 p-5 rounded-2xl border border-slate-800 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-black uppercase text-amber-400 flex items-center space-x-2">
                      <Scan size={16} />
                      <span>Live QR & Barcode Scanner</span>
                    </h3>
                    <span className="text-[10px] text-emerald-400 font-mono flex items-center space-x-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                      <span>Camera Ready</span>
                    </span>
                  </div>

                  <div className="p-4 bg-amber-950/20 border border-amber-500/30 rounded-xl space-y-3">
                    <p className="text-xs text-amber-200">
                      Scan physical labels on materials, accessories, or formwork panels using your device camera or barcode scanner gun.
                    </p>
                    <button
                      onClick={() => {
                        setScanTargetField("general");
                        setShowLiveScannerModal(true);
                      }}
                      className="w-full py-3 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black rounded-xl text-xs uppercase tracking-wider flex items-center justify-center space-x-2 shadow-lg cursor-pointer transition"
                    >
                      <Camera size={18} />
                      <span>Launch Live Camera Scanner</span>
                    </button>
                  </div>

                  <div className="space-y-2 pt-2">
                    <label className="text-[10px] font-bold text-slate-400 uppercase">Or Enter Code Manually:</label>
                    <div className="flex space-x-2">
                      <input
                        type="text"
                        value={scannedCode}
                        onChange={e => setScannedCode(e.target.value)}
                        placeholder="e.g. PW-1650, CEM-OPC-50, or JSON payload"
                        className="flex-grow bg-slate-900 border border-slate-800 text-xs px-3 py-2 rounded-xl text-white font-mono focus:outline-none focus:border-amber-500"
                      />
                      <button
                        onClick={() => handleStoreScanSuccess(scannedCode || "PW-1650")}
                        className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold uppercase cursor-pointer transition"
                      >
                        Lookup
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-2">
                    <button onClick={() => handleStoreScanSuccess("PW-1650")} className="px-2.5 py-1 bg-slate-900 border border-slate-800 text-[10px] font-mono rounded text-slate-300 hover:border-amber-500 cursor-pointer">
                      Quick: Pin & Wedge (PW-1650)
                    </button>
                    <button onClick={() => handleStoreScanSuccess("CEM-OPC-50")} className="px-2.5 py-1 bg-slate-900 border border-slate-800 text-[10px] font-mono rounded text-slate-300 hover:border-amber-500 cursor-pointer">
                      Quick: Cement (CEM-OPC-50)
                    </button>
                    <button onClick={() => handleStoreScanSuccess("ST-REB-16")} className="px-2.5 py-1 bg-slate-900 border border-slate-800 text-[10px] font-mono rounded text-slate-300 hover:border-amber-500 cursor-pointer">
                      Quick: Rebar (ST-REB-16)
                    </button>
                  </div>

                  {/* Scan Details Result */}
                  {scanResult && (
                    <div className="p-4 bg-slate-900/80 rounded-xl border border-slate-800 space-y-2 animate-fadeIn">
                      <div className="flex justify-between items-center">
                        <span className="text-xs font-bold text-emerald-400 flex items-center space-x-1">
                          <CheckCircle2 size={14} />
                          <span>Valid Code Verified</span>
                        </span>
                        <span className="text-[10px] font-mono text-slate-400">{scanResult.code}</span>
                      </div>
                      <div className="text-xs font-sans font-bold text-white">{scanResult.name}</div>
                      <div className="grid grid-cols-2 gap-2 text-[10px] font-mono text-slate-300">
                        <div>Total Stock: <span className="text-white font-bold">{scanResult.totalStock}</span></div>
                        <div>Available: <span className="text-emerald-400 font-bold">{scanResult.availableStock}</span></div>
                        <div>Location: <span className="text-amber-400">{scanResult.warehouseLocation}</span></div>
                        <div>Status: <span className="text-emerald-400">{scanResult.status}</span></div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Real QR Generator */}
                <div className="bg-slate-950 p-5 rounded-2xl border border-slate-800 space-y-4">
                  <h3 className="text-xs font-black uppercase text-emerald-400 flex items-center space-x-2">
                    <QrCode size={16} />
                    <span>Generated Store Location QR</span>
                  </h3>

                  <div className="flex flex-col items-center justify-center p-6 bg-white rounded-xl text-slate-900 space-y-3">
                    <div className="p-3 border-4 border-slate-900 rounded-lg">
                      <QrCodeView
                        value={{
                          type: "store",
                          code: "BUILD-SYNC-STORE-2026",
                          site: "Bole Heights Phase I Site Store Shed A",
                          timestamp: "2026-08-25"
                        }}
                        size={128}
                        alt="Store QR Code"
                      />
                    </div>
                    <span className="text-xs font-mono font-bold text-slate-900 tracking-widest">BUILD-SYNC-STORE-2026</span>
                    <span className="text-[10px] font-sans font-semibold text-slate-600">Bole Heights Phase I Site Store Shed A</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 10. NOTIFICATIONS MODULE */}
        {activeTab === "notifications" && (
          <div className="space-y-6 animate-fadeIn">
            <div className="flex justify-between items-center">
              <div>
                <h2 className="text-lg font-black uppercase text-white">
                  {isAmharic ? "አውቶሜቲክ የሲስተም ማስጠንቀቂያዎችና ማሳወቂያዎች" : "Automated Cross-Department System Alerts"}
                </h2>
                <p className="text-xs text-slate-400">
                  {isAmharic ? "ለዋና መስሪያ ቤት፣ ለፋይናንስ፣ ለዋና መጋዘንና ለሳይት መሃንዲሶች የሚላኩ አውቶሜቲክ መልእክቶች" : "Real-time alerts for low stock, material arrivals, issues & damaged stock stored in Firestore"}
                </p>
              </div>
              <span className="px-3 py-1 bg-amber-500/20 text-amber-400 border border-amber-500/30 rounded-full text-xs font-bold">
                {visibleStoreNotifications.length} {isAmharic ? "ማሳወቂያዎች" : "Notifications"}
              </span>
            </div>

            <div className="space-y-3">
              {visibleStoreNotifications.length === 0 ? (
                <div className="p-8 bg-slate-950 rounded-xl border border-slate-800 text-center space-y-2">
                  <Bell className="mx-auto text-slate-600 animate-pulse" size={32} />
                  <p className="text-sm font-bold text-slate-400">
                    {isAmharic ? "ምንም የተቀመጠ ማሳወቂያ የለም" : "No active system notifications recorded yet."}
                  </p>
                  <p className="text-xs text-slate-500">
                    {isAmharic ? "ዕቃ ሲቀበሉ ወይም ሲያስረክቡ አውቶሜቲክ ማሳወቂያዎች እዚህ እና ፋየርስቶር ላይ ይመዘገባሉ" : "When materials are received or issued, automated notifications will register here and on Firestore."}
                  </p>
                </div>
              ) : (
                visibleStoreNotifications.map((notif, idx) => {
                  const titleStr = isAmharic && notif.titleAm ? notif.titleAm : (notif.title || notif.type || "Notification");
                  const descStr = isAmharic && notif.messageAm ? notif.messageAm : (notif.message || notif.description || "");
                  const timeStr = notif.time || (notif.timestamp ? new Date(notif.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : "Just now");
                  const isRec = notif.type === "Material Received" || titleStr.toLowerCase().includes("received") || titleStr.toLowerCase().includes("intake") || titleStr.toLowerCase().includes("ተቀብሏል");
                  const isIss = notif.type === "Material Issued" || titleStr.toLowerCase().includes("issued") || titleStr.toLowerCase().includes("dispatched") || titleStr.toLowerCase().includes("ተስረክቧል");

                  return (
                    <div key={notif.id || idx} className="p-4 bg-slate-950 rounded-xl border border-slate-800 flex items-start space-x-3 hover:border-slate-700 transition-colors">
                      <div className={`p-2 rounded-lg ${isRec ? "bg-emerald-950 text-emerald-400 border border-emerald-800/40" : isIss ? "bg-blue-950 text-blue-400 border border-blue-800/40" : "bg-amber-950 text-amber-400 border border-amber-800/40"}`}>
                        <Bell size={16} />
                      </div>
                      <div className="flex-grow space-y-1">
                        <div className="flex justify-between items-center">
                          <div className="flex items-center space-x-2">
                            <span className="text-xs font-bold text-white">{titleStr}</span>
                            {notif.category && (
                              <span className="px-2 py-0.5 bg-slate-800 text-slate-300 rounded text-[10px] font-medium">
                                {notif.category}
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] font-mono text-slate-500">{timeStr}</span>
                        </div>
                        <p className="text-xs text-slate-300 font-sans leading-relaxed">{descStr}</p>
                        {notif.projectName && (
                          <div className="text-[10px] text-slate-500 flex items-center space-x-1">
                            <span>📍 {notif.projectName}</span>
                            {notif.date && <span>• 📅 {notif.date}</span>}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* 11. REPORTS CENTER MODULE */}
        {activeTab === "reports" && (
          <div className="space-y-6 animate-fadeIn">
            <div className="flex justify-between items-center">
              <div>
                <h2 className="text-lg font-black uppercase text-white">Store Reports Generator & PDF/Excel Export</h2>
                <p className="text-xs text-slate-400">{isAmharic ? "የእለታዊ ስቶር፣ የደረሰኝ፣ የመስረከቢያ፣ የጉዳትና የክምችት ሪፖርቶች" : "8 Official Store Reports ready for PDF and Excel export"}</p>
              </div>

              <div className="flex space-x-2">
                <button
                  onClick={() => alert("Store Inventory Report exported as PDF!")}
                  className="px-3.5 py-2 bg-red-600 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
                >
                  <Printer size={14} />
                  <span>Export PDF</span>
                </button>
                <button
                  onClick={() => alert("Store Inventory Report exported as Excel!")}
                  className="px-3.5 py-2 bg-emerald-600 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
                >
                  <FileSpreadsheet size={14} />
                  <span>Export Excel</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                "Daily Stock Report",
                "Material Receiving Report",
                "Material Issue Report",
                "Material Return Report",
                "Damage & Loss Report",
                "Missing Material Report",
                "Master Inventory Valuation",
                "Panel Location Report"
              ].map((repName, idx) => (
                <div key={idx} className="p-4 bg-slate-950 rounded-2xl border border-slate-800 space-y-2">
                  <FileText size={20} className="text-amber-400" />
                  <span className="text-xs font-bold text-white block">{repName}</span>
                  <span className="text-[10px] text-slate-500 block">Auto-generated for site audit</span>
                  <button
                    onClick={() => alert(`Generated ${repName}`)}
                    className="w-full mt-2 py-1 bg-slate-900 border border-slate-800 text-slate-300 text-[10px] font-bold rounded hover:bg-amber-600 hover:text-white transition cursor-pointer"
                  >
                    Generate
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 12. AI ANALYTICS MODULE */}
        {activeTab === "ai-analytics" && (
          <div className="space-y-6 animate-fadeIn">
            <div>
              <h2 className="text-lg font-black uppercase text-white">AI Material Stock Analytics Engine</h2>
              <p className="text-xs text-slate-400">{isAmharic ? "የእቃዎች እጥረት ትንበያ፣ የስቶር ማዘዋወር ምክረ-ሐሳብ እና የፓነሎች መከታተያ AI" : "AI material shortage forecast, transfer recommendations & CAD usage comparison"}</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-slate-950 p-5 rounded-2xl border border-slate-800 space-y-2">
                <Cpu size={24} className="text-purple-400" />
                <h3 className="text-xs font-bold text-white">Predicted Material Shortages</h3>
                <p className="text-xs text-slate-400">Plywood 18mm projected to deplete in 48 hours. Recommend PO placement.</p>
              </div>

              <div className="bg-slate-950 p-5 rounded-2xl border border-slate-800 space-y-2">
                <ArrowRightLeft size={24} className="text-emerald-400" />
                <h3 className="text-xs font-bold text-white">Recommended Stock Transfers</h3>
                <p className="text-xs text-slate-400">Transfer 100 Props from Yeka Hills Site Store (Surplus) to Bole Site Store.</p>
              </div>

              <div className="bg-slate-950 p-5 rounded-2xl border border-slate-800 space-y-2">
                <BarChart3 size={24} className="text-amber-400" />
                <h3 className="text-xs font-bold text-white">CAD Drawing vs Usage Check</h3>
                <p className="text-xs text-slate-400">Formwork panel usage matches CAD Floor 4 structural model with 99.2% accuracy.</p>
              </div>
            </div>
          </div>
        )}

        {/* 13. ROLE BASED ACCESS CONTROL MODULE */}
        {activeTab === "role-access" && (
          <div className="space-y-6 animate-fadeIn">
            <div>
              <h2 className="text-lg font-black uppercase text-white">Role-Based Access Control (RBAC) Matrix</h2>
              <p className="text-xs text-slate-400">{isAmharic ? "ለተለያዩ የስራ ሃላፊነቶች (Admin, Finance, Site Eng, Gang Chief) የተሰጡ የስቶር ፈቃዶች" : "Enterprise permission tiers across store management functions"}</p>
            </div>

            <div className="bg-slate-950 rounded-2xl border border-slate-800 overflow-hidden">
              <table className="w-full text-left text-xs border-collapse font-mono">
                <thead>
                  <tr className="bg-slate-900 border-b border-slate-800 text-[10px] font-black uppercase tracking-widest text-slate-400">
                    <th className="p-4">User Role</th>
                    <th className="p-4">Store Access Tier</th>
                    <th className="p-4">Receive Stock</th>
                    <th className="p-4">Issue Stock</th>
                    <th className="p-4">Audit Approval</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 text-xs">
                  {[
                    { role: "Admin / Head Office", tier: "Full Access", receive: "Yes", issue: "Yes", audit: "Yes" },
                    { role: "Site Manager / Store Manager", tier: "Site Operations Access", receive: "Yes", issue: "Yes", audit: "Site Count" },
                    { role: "Finance Manager", tier: "Financial Read-Only", receive: "No", issue: "No", audit: "Read" },
                    { role: "Site Engineer / Section Head", tier: "Site Zone Access", receive: "Confirm", issue: "Request", audit: "No" },
                    { role: "Gang Chief / Assembler", tier: "Zone Confirmation Only", receive: "No", issue: "Confirm", audit: "No" }
                  ].map((r, idx) => (
                    <tr key={idx} className="hover:bg-slate-900/40 text-slate-200">
                      <td className="p-4 font-sans font-bold text-white">{r.role}</td>
                      <td className="p-4 text-amber-400 font-bold">{r.tier}</td>
                      <td className="p-4 text-emerald-400">{r.receive}</td>
                      <td className="p-4 text-emerald-400">{r.issue}</td>
                      <td className="p-4 text-blue-400">{r.audit}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 14. INTEGRATIONS & ERP SYNC MODULE */}
        {activeTab === "integrations" && (
          <div className="space-y-6 animate-fadeIn">
            <div>
              <h2 className="text-lg font-black uppercase text-white">Real-Time ERP System Synchronization Matrix</h2>
              <p className="text-xs text-slate-400">{isAmharic ? "ከ16 የBuildSync ERP መተግበሪያዎች ጋር የቀጥታ የደመና መረጃ መለዋወጫ" : "Real-time synchronization across 16 BuildSync ERP modules"}</p>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 font-mono text-xs">
              {[
                "Admin App",
                "Head Office App",
                "Warehouse Manager App",
                "Finance Manager App",
                "Procurement Manager App",
                "Project Manager App",
                "Site Engineer App",
                "Section Head App",
                "Supervisor App",
                "Team Leader App",
                "Gang Chief App",
                "Surveyor App",
                "Attendance & Payroll",
                "CAD Drawing Module",
                "Drone Monitoring",
                "AI Digital Twin"
              ].map((mod, idx) => (
                <div key={idx} className="p-3 bg-slate-950 rounded-xl border border-slate-800 flex items-center justify-between">
                  <span className="font-sans font-bold text-white text-[11px]">{mod}</span>
                  <span className="flex items-center space-x-1 text-[10px] text-emerald-400 font-bold">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
                    <span>Live</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

      </div>

      {/* RECEIVE MATERIAL MODAL */}
      {showReceiveModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-lg w-full p-6 space-y-4 animate-scaleUp text-slate-100">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <h3 className="text-sm font-black uppercase text-white flex items-center space-x-2">
                <Truck size={18} className="text-emerald-400" />
                <span>{isAmharic ? "የእቃዎች መቀበያ መመዝገቢያ" : "Receive Shipment into Store"}</span>
              </h3>
              <button onClick={() => setShowReceiveModal(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleReceiveMaterial} className="space-y-3 text-xs">
              <div>
                <MaterialSearchAutocomplete
                  label={isAmharic ? "የእቃው ስም" : "Material Name"}
                  required
                  value={receiveForm.materialName}
                  storeItems={storeItems}
                  isAmharic={isAmharic}
                  onScanClick={() => {
                    setScanTargetField("receive");
                    setShowLiveScannerModal(true);
                  }}
                  onChange={(name, selectedMat) => {
                    setReceiveForm(prev => ({
                      ...prev,
                      materialName: name,
                      unit: selectedMat?.unit || prev.unit
                    }));
                  }}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase">{isAmharic ? "ብዛት" : "Quantity"}</label>
                  <input
                    type="number"
                    required
                    value={receiveForm.quantity}
                    onChange={e => setReceiveForm({ ...receiveForm, quantity: Number(e.target.value) })}
                    className="w-full mt-1 bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase">{isAmharic ? "መለኪያ" : "Unit"}</label>
                  <input
                    type="text"
                    required
                    value={receiveForm.unit}
                    onChange={e => setReceiveForm({ ...receiveForm, unit: e.target.value })}
                    className="w-full mt-1 bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase">{isAmharic ? "የአሽከርካሪው ስም" : "Driver Name"}</label>
                  <input
                    type="text"
                    required
                    value={receiveForm.driverName}
                    onChange={e => setReceiveForm({ ...receiveForm, driverName: e.target.value })}
                    className="w-full mt-1 bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase">{isAmharic ? "የሰሌዳ ቁጥር" : "Truck Plate"}</label>
                  <input
                    type="text"
                    required
                    value={receiveForm.truckPlate}
                    onChange={e => setReceiveForm({ ...receiveForm, truckPlate: e.target.value })}
                    className="w-full mt-1 bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">{isAmharic ? "የተቀበለበት GPS ቦታ" : "GPS Intake Location"}</label>
                  <button
                    type="button"
                    onClick={() => acquireLiveGps(coords => setReceiveForm(prev => ({ ...prev, gpsLocation: coords })))}
                    className="text-[10px] text-amber-400 hover:text-amber-300 font-bold flex items-center space-x-1 cursor-pointer"
                  >
                    <Navigation size={10} className={isAcquiringGps ? "animate-spin" : ""} />
                    <span>{isAcquiringGps ? (isAmharic ? "GPS በመፈለግ ላይ..." : "Acquiring GPS...") : (isAmharic ? "ቀጥታ GPS ውሰድ" : "Get Live GPS")}</span>
                  </button>
                </div>
                <input
                  type="text"
                  required
                  value={receiveForm.gpsLocation}
                  onChange={e => setReceiveForm({ ...receiveForm, gpsLocation: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 focus:outline-none focus:border-emerald-500 font-mono text-[11px]"
                />
                {gpsStatusMessage && (
                  <p className="text-[9px] text-amber-400 mt-1">{gpsStatusMessage}</p>
                )}
              </div>

              <div className="pt-2 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setShowReceiveModal(false)}
                  className="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl font-bold cursor-pointer"
                >
                  {isAmharic ? "ሰርዝ" : "Cancel"}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold cursor-pointer"
                >
                  {isAmharic ? "አስቀምጥ እና አሳውቅ" : "Save & Notify ERP"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* REQUEST ITEMS FROM WAREHOUSE MANAGER MODAL */}
      {showNewWarehouseReqModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-lg w-full p-6 space-y-4 animate-scaleUp text-slate-100">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <h3 className="text-sm font-black uppercase text-white flex items-center space-x-2">
                <FileText size={18} className="text-emerald-400" />
                <span>{isAmharic ? "ከዋናው መጋዘን እቃ መጠየቂያ ቅጽ" : "Request Items from Warehouse Manager"}</span>
              </h3>
              <button onClick={() => setShowNewWarehouseReqModal(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmitWarehouseRequest} className="space-y-3 text-xs">
              <div>
                <MaterialSearchAutocomplete
                  label={isAmharic ? "የእቃው ስም" : "Material Name"}
                  required
                  value={newWarehouseReqForm.materialName}
                  storeItems={storeItems}
                  isAmharic={isAmharic}
                  onChange={(name, selectedMat) => {
                    setNewWarehouseReqForm(prev => ({
                      ...prev,
                      materialName: name,
                      unit: selectedMat?.unit || prev.unit
                    }));
                  }}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase">{isAmharic ? "የተጠየቀ ብዛት" : "Requested Qty"}</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={newWarehouseReqForm.requestedQty}
                    onChange={e => setNewWarehouseReqForm({ ...newWarehouseReqForm, requestedQty: Number(e.target.value) })}
                    className="w-full mt-1 bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase">{isAmharic ? "መለኪያ" : "Unit"}</label>
                  <input
                    type="text"
                    required
                    value={newWarehouseReqForm.unit}
                    onChange={e => setNewWarehouseReqForm({ ...newWarehouseReqForm, unit: e.target.value })}
                    className="w-full mt-1 bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase">{isAmharic ? "የሳይት ስም" : "Target Site"}</label>
                  <input
                    type="text"
                    required
                    value={newWarehouseReqForm.siteName}
                    onChange={e => setNewWarehouseReqForm({ ...newWarehouseReqForm, siteName: e.target.value })}
                    className="w-full mt-1 bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase">{isAmharic ? "ህንጻ / ፎቅ" : "Building & Floor"}</label>
                  <input
                    type="text"
                    required
                    value={newWarehouseReqForm.building}
                    onChange={e => setNewWarehouseReqForm({ ...newWarehouseReqForm, building: e.target.value })}
                    className="w-full mt-1 bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase">{isAmharic ? "የጥያቄው ዓላማ" : "Purpose / Notes"}</label>
                <input
                  type="text"
                  value={newWarehouseReqForm.purpose}
                  onChange={e => setNewWarehouseReqForm({ ...newWarehouseReqForm, purpose: e.target.value })}
                  placeholder={isAmharic ? "ምሳሌ፡ ለሳይት ስቶር ክምችት መሙያ" : "e.g. Urgent site store replenishment"}
                  className="w-full mt-1 bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="pt-2 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setShowNewWarehouseReqModal(false)}
                  className="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl font-bold cursor-pointer"
                >
                  {isAmharic ? "ሰርዝ" : "Cancel"}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold cursor-pointer"
                >
                  {isAmharic ? "ለመጋዘን ማናጀር ላክ" : "Submit to Warehouse Manager"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ISSUE MATERIAL MODAL */}
      {showIssueModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-lg w-full p-6 space-y-4 animate-scaleUp text-slate-100 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <h3 className="text-sm font-black uppercase text-white flex items-center space-x-2">
                <ArrowRightLeft size={18} className="text-amber-400" />
                <span>{isAmharic ? "ለሳይት እቃዎችን ማስረከቢያ" : "Issue Material to Site"}</span>
              </h3>
              <button onClick={() => setShowIssueModal(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleIssueMaterial} className="space-y-3 text-xs">
              <div>
                <WorkerAutocomplete
                  workers={workers}
                  selectedWorkerName={issueForm.receiverName}
                  onSelectWorker={(w) => {
                    setIssueForm(prev => ({
                      ...prev,
                      receiverName: w.name,
                      receiverId: w.id,
                      receiverRole: w.position || w.trade || "Site Engineer",
                      department: w.department || "Structural Engineering"
                    }));
                  }}
                  label="Receiver (Search Registered Workers)"
                  isAmharic={isAmharic}
                  placeholder="Type worker name, ID, or trade..."
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Worker Role</label>
                  <input
                    type="text"
                    required
                    value={issueForm.receiverRole}
                    onChange={e => setIssueForm({ ...issueForm, receiverRole: e.target.value })}
                    className="w-full mt-1 bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase font-mono">Worker ID</label>
                  <input
                    type="text"
                    readOnly
                    value={issueForm.receiverId || "Select worker above"}
                    className="w-full mt-1 bg-slate-950/60 border border-slate-800 text-amber-400 rounded-xl px-3 py-2 font-mono text-xs"
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">GPS Issue Location</label>
                  <button
                    type="button"
                    onClick={() => acquireLiveGps(coords => setIssueForm(prev => ({ ...prev, gpsLocation: coords })))}
                    className="text-[10px] text-amber-400 hover:text-amber-300 font-bold flex items-center space-x-1 cursor-pointer"
                  >
                    <Navigation size={10} className={isAcquiringGps ? "animate-spin" : ""} />
                    <span>{isAcquiringGps ? "Acquiring GPS..." : "Get Live GPS"}</span>
                  </button>
                </div>
                <input
                  type="text"
                  required
                  value={issueForm.gpsLocation || "9.0102° N, 38.7612° E"}
                  onChange={e => setIssueForm({ ...issueForm, gpsLocation: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 focus:outline-none focus:border-amber-500 font-mono text-[11px]"
                />
                {gpsStatusMessage && (
                  <p className="text-[9px] text-amber-400 mt-1">{gpsStatusMessage}</p>
                )}
              </div>

              <div>
                <MaterialSearchAutocomplete
                  label="Material Name"
                  required
                  value={issueForm.materialName}
                  storeItems={storeItems}
                  isAmharic={isAmharic}
                  onScanClick={() => {
                    setScanTargetField("issue");
                    setShowLiveScannerModal(true);
                  }}
                  onChange={(name, selectedMat) => {
                    setIssueForm(prev => ({
                      ...prev,
                      materialName: name
                    }));
                  }}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Quantity</label>
                  <input
                    type="number"
                    required
                    value={issueForm.quantity}
                    onChange={e => setIssueForm({ ...issueForm, quantity: Number(e.target.value) })}
                    className="w-full mt-1 bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Target Building / Floor</label>
                  <input
                    type="text"
                    required
                    value={`${issueForm.building} - ${issueForm.floor}`}
                    onChange={e => setIssueForm({ ...issueForm, building: e.target.value })}
                    className="w-full mt-1 bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setShowIssueModal(false)}
                  className="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-bold cursor-pointer"
                >
                  Dispatch & Update Stock
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DISPATCH TRUCK MODAL */}
      {showDispatchTruckModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-lg w-full p-6 space-y-4 animate-scaleUp text-slate-100">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <h3 className="text-sm font-black uppercase text-white flex items-center space-x-2">
                <Truck size={18} className="text-amber-400" />
                <span>{isAmharic ? "አዲስ የጭነት መኪና መላኪያ (Dispatch Truck Fleet)" : "Dispatch New Truck Fleet"}</span>
              </h3>
              <button onClick={() => setShowDispatchTruckModal(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleDispatchTruckSubmit} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Truck Plate No</label>
                  <input
                    type="text"
                    required
                    value={dispatchTruckForm.truckPlate}
                    onChange={e => setDispatchTruckForm({ ...dispatchTruckForm, truckPlate: e.target.value })}
                    className="w-full mt-1 bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 focus:outline-none focus:border-amber-500 font-mono"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Driver Name</label>
                  <input
                    type="text"
                    required
                    value={dispatchTruckForm.driverName}
                    onChange={e => setDispatchTruckForm({ ...dispatchTruckForm, driverName: e.target.value })}
                    className="w-full mt-1 bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Driver Phone</label>
                  <input
                    type="text"
                    required
                    value={dispatchTruckForm.driverPhone}
                    onChange={e => setDispatchTruckForm({ ...dispatchTruckForm, driverPhone: e.target.value })}
                    className="w-full mt-1 bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 focus:outline-none focus:border-amber-500 font-mono"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Estimated ETA</label>
                  <input
                    type="text"
                    required
                    value={dispatchTruckForm.eta}
                    onChange={e => setDispatchTruckForm({ ...dispatchTruckForm, eta: e.target.value })}
                    className="w-full mt-1 bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase">Cargo Material & Quantity</label>
                <input
                  type="text"
                  required
                  value={dispatchTruckForm.cargoType}
                  onChange={e => setDispatchTruckForm({ ...dispatchTruckForm, cargoType: e.target.value })}
                  className="w-full mt-1 bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Origin Depot</label>
                  <input
                    type="text"
                    required
                    value={dispatchTruckForm.origin}
                    onChange={e => setDispatchTruckForm({ ...dispatchTruckForm, origin: e.target.value })}
                    className="w-full mt-1 bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Destination Site Store</label>
                  <input
                    type="text"
                    required
                    value={dispatchTruckForm.destination}
                    onChange={e => setDispatchTruckForm({ ...dispatchTruckForm, destination: e.target.value })}
                    className="w-full mt-1 bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setShowDispatchTruckModal(false)}
                  className="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-bold cursor-pointer"
                >
                  Confirm Fleet Dispatch
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* NEW INTER-SITE TRANSFER MODAL */}
      {showNewTransferModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-lg w-full p-6 space-y-4 animate-scaleUp text-slate-100">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <h3 className="text-sm font-black uppercase text-white flex items-center space-x-2">
                <ArrowRightLeft size={18} className="text-indigo-400" />
                <span>{isAmharic ? "አዲስ የሳይት ማስተላለፊያ ቫውቸር" : "Create Inter-Site Transfer Voucher"}</span>
              </h3>
              <button onClick={() => setShowNewTransferModal(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateTransferSubmit} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Source Location</label>
                  <input
                    type="text"
                    required
                    value={newTransferForm.sourceSite}
                    onChange={e => setNewTransferForm({ ...newTransferForm, sourceSite: e.target.value })}
                    className="w-full mt-1 bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Destination Site Store</label>
                  <input
                    type="text"
                    required
                    value={newTransferForm.destinationSite}
                    onChange={e => setNewTransferForm({ ...newTransferForm, destinationSite: e.target.value })}
                    className="w-full mt-1 bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div>
                <MaterialSearchAutocomplete
                  label="Material Name"
                  required
                  value={newTransferForm.materialName}
                  storeItems={storeItems}
                  isAmharic={isAmharic}
                  onScanClick={() => {
                    setScanTargetField("transfer");
                    setShowLiveScannerModal(true);
                  }}
                  onChange={(name, selectedMat) => {
                    setNewTransferForm(prev => ({
                      ...prev,
                      materialName: name,
                      unit: selectedMat?.unit || prev.unit
                    }));
                  }}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Quantity</label>
                  <input
                    type="number"
                    required
                    value={newTransferForm.quantity}
                    onChange={e => setNewTransferForm({ ...newTransferForm, quantity: Number(e.target.value) })}
                    className="w-full mt-1 bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Unit (Pcs / Bags / Tons)</label>
                  <input
                    type="text"
                    required
                    value={newTransferForm.unit}
                    onChange={e => setNewTransferForm({ ...newTransferForm, unit: e.target.value })}
                    className="w-full mt-1 bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Driver Name</label>
                  <input
                    type="text"
                    required
                    value={newTransferForm.driverName}
                    onChange={e => setNewTransferForm({ ...newTransferForm, driverName: e.target.value })}
                    className="w-full mt-1 bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Truck Plate</label>
                  <input
                    type="text"
                    required
                    value={newTransferForm.truckPlate}
                    onChange={e => setNewTransferForm({ ...newTransferForm, truckPlate: e.target.value })}
                    className="w-full mt-1 bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 focus:outline-none focus:border-indigo-500 font-mono"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setShowNewTransferModal(false)}
                  className="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold cursor-pointer"
                >
                  Generate Transfer Voucher
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SCHEDULE SUPPLIER DELIVERY MODAL */}
      {showNewSupplierModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-lg w-full p-6 space-y-4 animate-scaleUp text-slate-100">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <h3 className="text-sm font-black uppercase text-white flex items-center space-x-2">
                <Calendar size={18} className="text-cyan-400" />
                <span>{isAmharic ? "የአቅራቢዎች ደረሰኝ ቀጠሮ ማስመዝገቢያ" : "Schedule Supplier Delivery"}</span>
              </h3>
              <button onClick={() => setShowNewSupplierModal(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleScheduleSupplierSubmit} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase">PO Number</label>
                  <input
                    type="text"
                    required
                    value={newSupplierForm.poNumber}
                    onChange={e => setNewSupplierForm({ ...newSupplierForm, poNumber: e.target.value })}
                    className="w-full mt-1 bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 focus:outline-none focus:border-cyan-500 font-mono"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Supplier Company</label>
                  <input
                    type="text"
                    required
                    value={newSupplierForm.supplierName}
                    onChange={e => setNewSupplierForm({ ...newSupplierForm, supplierName: e.target.value })}
                    className="w-full mt-1 bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              <div>
                <MaterialSearchAutocomplete
                  label="Material Name"
                  required
                  value={newSupplierForm.materialName}
                  storeItems={storeItems}
                  isAmharic={isAmharic}
                  onScanClick={() => {
                    setScanTargetField("supplier");
                    setShowLiveScannerModal(true);
                  }}
                  onChange={(name, selectedMat) => {
                    setNewSupplierForm(prev => ({
                      ...prev,
                      materialName: name
                    }));
                  }}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Quantity</label>
                  <input
                    type="number"
                    required
                    value={newSupplierForm.quantity}
                    onChange={e => setNewSupplierForm({ ...newSupplierForm, quantity: Number(e.target.value) })}
                    className="w-full mt-1 bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 focus:outline-none focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Expected Arrival</label>
                  <input
                    type="text"
                    required
                    value={newSupplierForm.expectedArrival}
                    onChange={e => setNewSupplierForm({ ...newSupplierForm, expectedArrival: e.target.value })}
                    className="w-full mt-1 bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Delivery Bay / Yard</label>
                  <input
                    type="text"
                    required
                    value={newSupplierForm.deliveryBay}
                    onChange={e => setNewSupplierForm({ ...newSupplierForm, deliveryBay: e.target.value })}
                    className="w-full mt-1 bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 focus:outline-none focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Contact Phone</label>
                  <input
                    type="text"
                    required
                    value={newSupplierForm.phone}
                    onChange={e => setNewSupplierForm({ ...newSupplierForm, phone: e.target.value })}
                    className="w-full mt-1 bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 focus:outline-none focus:border-cyan-500 font-mono"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setShowNewSupplierModal(false)}
                  className="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-cyan-600 hover:bg-cyan-700 text-white rounded-xl font-bold cursor-pointer"
                >
                  Save Schedule
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* NEW MORNING REQUISITION MODAL */}
      {showNewRequisitionModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-2xl w-full p-6 space-y-4 animate-scaleUp text-slate-100 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-black uppercase text-white flex items-center space-x-2">
                  <FileText size={18} className="text-emerald-400" />
                  <span>{isAmharic ? "አዲስ የሳይት ስቶር እቃዎች ጥያቄ ማመልከቻ" : "Site Store Material Request Form"}</span>
                </h3>
                <p className="text-[10px] text-slate-400 mt-0.5">
                  Authorized Roles: Assembler, Gang Chief, Team Leader, Supervisor, Section Head
                </p>
              </div>
              <button onClick={() => setShowNewRequisitionModal(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateRequisition} className="space-y-3 text-xs">
              {/* REQUESTER INFORMATION */}
              <div className="p-3 bg-slate-950 rounded-2xl border border-slate-800 space-y-2">
                <span className="text-[10px] font-black uppercase text-amber-400 block">1. Requester & Job Position (የጠያቂው መረጃ)</span>
                
                <div className="mb-2">
                  <WorkerAutocomplete
                    workers={workers}
                    selectedWorkerName={newReqForm.requestedBy}
                    onSelectWorker={(w) => {
                      setNewReqForm(prev => ({
                        ...prev,
                        requestedBy: w.name,
                        employeeId: w.id,
                        jobPosition: (w.position as any) || "Gang Chief"
                      }));
                    }}
                    label="Select Requester (Registered Worker Roster)"
                    isAmharic={isAmharic}
                    placeholder="Search registered worker by name, ID, or trade..."
                  />
                </div>

                <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase">Employee ID</label>
                    <input
                      type="text"
                      readOnly
                      value={newReqForm.employeeId}
                      className="w-full mt-1 bg-slate-900 border border-slate-800 text-amber-400 rounded-xl px-2.5 py-1.5 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase">Job Position</label>
                    <select
                      value={newReqForm.jobPosition}
                      onChange={e => setNewReqForm({ ...newReqForm, jobPosition: e.target.value as any })}
                      className="w-full mt-1 bg-slate-900 border border-slate-800 text-white rounded-xl px-2.5 py-1.5 focus:outline-none focus:border-emerald-500 font-sans"
                    >
                      <option value="Assembler">Assembler (አገጣጣሚ)</option>
                      <option value="Gang Chief">Gang Chief (የቡድን መሪ)</option>
                      <option value="Team Leader">Team Leader (የቡድን አስተባባሪ)</option>
                      <option value="Supervisor">Supervisor (ሱፐርቫይዘር)</option>
                      <option value="Section Head">Section Head (የክፍል ኃላፊ)</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase">Submission Mode</label>
                    <select
                      value={newReqForm.submissionMode}
                      onChange={e => setNewReqForm({ ...newReqForm, submissionMode: e.target.value as any })}
                      className="w-full mt-1 bg-slate-900 border border-slate-800 text-white rounded-xl px-2.5 py-1.5 focus:outline-none focus:border-emerald-500 font-sans"
                    >
                      <option value="Mobile App">Mobile App</option>
                      <option value="Tablet">Tablet</option>
                      <option value="Desktop">Desktop</option>
                      <option value="Paper Form (Manual Entry)">Paper Form (Manual Entry)</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* LOCATION DETAILS */}
              <div className="p-3 bg-slate-950 rounded-2xl border border-slate-800 space-y-2">
                <span className="text-[10px] font-black uppercase text-cyan-400 block">2. Location Hierarchy (የሳይት እና ህንጻ ቦታ)</span>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase">Project / Site Name</label>
                    <input
                      type="text"
                      required
                      list="registered-sites-list"
                      value={newReqForm.siteName}
                      onChange={e => setNewReqForm({ ...newReqForm, siteName: e.target.value })}
                      className="w-full mt-1 bg-slate-900 border border-slate-800 text-white rounded-xl px-2.5 py-1.5 focus:outline-none focus:border-emerald-500 text-xs font-mono"
                      placeholder="Select or enter site name"
                    />
                    <datalist id="registered-sites-list">
                      {registeredSitesList.map(s => (
                        <option key={s.id} value={s.projectName} />
                      ))}
                      <option value="Digital Bole Heights" />
                      <option value="Digital Construction ERP Ayat East Block T2" />
                      <option value="Lideta Smart Apartments" />
                    </datalist>
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase">Building No & Block</label>
                    <div className="grid grid-cols-2 gap-1 mt-1">
                      <input
                        type="text"
                        placeholder="Bldg"
                        value={newReqForm.buildingNumber}
                        onChange={e => setNewReqForm({ ...newReqForm, buildingNumber: e.target.value })}
                        className="bg-slate-900 border border-slate-800 text-white rounded-xl px-2 py-1.5 focus:outline-none focus:border-emerald-500"
                      />
                      <input
                        type="text"
                        placeholder="Block"
                        value={newReqForm.blockNumber}
                        onChange={e => setNewReqForm({ ...newReqForm, blockNumber: e.target.value })}
                        className="bg-slate-900 border border-slate-800 text-white rounded-xl px-2 py-1.5 focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase">Floor No & Zone</label>
                    <div className="grid grid-cols-2 gap-1 mt-1">
                      <input
                        type="text"
                        placeholder="Floor"
                        value={newReqForm.floorNumber}
                        onChange={e => setNewReqForm({ ...newReqForm, floorNumber: e.target.value })}
                        className="bg-slate-900 border border-slate-800 text-white rounded-xl px-2 py-1.5 focus:outline-none focus:border-emerald-500"
                      />
                      <input
                        type="text"
                        placeholder="Zone"
                        value={newReqForm.zoneNumber}
                        onChange={e => setNewReqForm({ ...newReqForm, zoneNumber: e.target.value })}
                        className="bg-slate-900 border border-slate-800 text-white rounded-xl px-2 py-1.5 focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* MATERIAL ITEM SPECIFICATION */}
              <div className="p-3 bg-slate-950 rounded-2xl border border-slate-800 space-y-2">
                <span className="text-[10px] font-black uppercase text-emerald-400 block">3. Requested Material Specification (የእቃው ዝርዝር)</span>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                  <div className="col-span-2">
                    <MaterialSearchAutocomplete
                      label="Material Name"
                      required
                      value={newReqForm.materialName}
                      storeItems={storeItems}
                      isAmharic={isAmharic}
                      onScanClick={() => {
                        setScanTargetField("requisition");
                        setShowLiveScannerModal(true);
                      }}
                      onChange={(name, selectedMat) => {
                        setNewReqForm(prev => {
                          let matType: "Formwork Accessory" | "Aluminum Panel" | "Consumable" | "Concrete / Block" = prev.materialType;
                          if (selectedMat) {
                            if (selectedMat.category === "Aluminum Panels") matType = "Aluminum Panel";
                            else if (selectedMat.category === "Consumables") matType = "Consumable";
                            else if (selectedMat.category === "Cement") matType = "Concrete / Block";
                            else matType = "Formwork Accessory";
                          }
                          return {
                            ...prev,
                            materialName: name,
                            unit: selectedMat?.unit || prev.unit,
                            materialSize: selectedMat?.dimensions || prev.materialSize,
                            materialType: matType
                          };
                        });
                      }}
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase">Material Type</label>
                    <select
                      value={newReqForm.materialType}
                      onChange={e => setNewReqForm({ ...newReqForm, materialType: e.target.value as any })}
                      className="w-full mt-1 bg-slate-900 border border-slate-800 text-white rounded-xl px-2.5 py-1.5 focus:outline-none focus:border-emerald-500 font-sans"
                    >
                      <option value="Formwork Accessory">Formwork Accessory</option>
                      <option value="Aluminum Panel">Aluminum Panel</option>
                      <option value="Consumable">Consumable</option>
                      <option value="Concrete / Block">Concrete / Block</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase">Size / Specification</label>
                    <input
                      type="text"
                      value={newReqForm.materialSize}
                      onChange={e => setNewReqForm({ ...newReqForm, materialSize: e.target.value })}
                      className="w-full mt-1 bg-slate-900 border border-slate-800 text-white rounded-xl px-2.5 py-1.5 focus:outline-none focus:border-emerald-500 font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase">Unit</label>
                    <input
                      type="text"
                      value={newReqForm.unit}
                      onChange={e => setNewReqForm({ ...newReqForm, unit: e.target.value })}
                      className="w-full mt-1 bg-slate-900 border border-slate-800 text-white rounded-xl px-2.5 py-1.5 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase">Requested Quantity</label>
                    <input
                      type="number"
                      required
                      value={newReqForm.quantityRequested}
                      onChange={e => setNewReqForm({ ...newReqForm, quantityRequested: Number(e.target.value) })}
                      className="w-full mt-1 bg-slate-900 border border-slate-800 text-amber-300 font-bold rounded-xl px-2.5 py-1.5 focus:outline-none focus:border-emerald-500 font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase">Priority Level</label>
                    <select
                      value={newReqForm.priority}
                      onChange={e => setNewReqForm({ ...newReqForm, priority: e.target.value as any })}
                      className="w-full mt-1 bg-slate-900 border border-slate-800 text-white rounded-xl px-2.5 py-1.5 focus:outline-none focus:border-emerald-500 font-sans"
                    >
                      <option value="Normal">Normal</option>
                      <option value="Urgent">Urgent</option>
                      <option value="Emergency">Emergency</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Purpose of Use</label>
                  <input
                    type="text"
                    required
                    value={newReqForm.purposeOfUse}
                    onChange={e => setNewReqForm({ ...newReqForm, purposeOfUse: e.target.value })}
                    className="w-full mt-1 bg-slate-900 border border-slate-800 text-white rounded-xl px-2.5 py-1.5 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {/* ACCESSORIES BREAKDOWN */}
              <div className="p-3 bg-slate-950 rounded-2xl border border-slate-800 space-y-2">
                <span className="text-[10px] font-black uppercase text-amber-400 block">4. Accessory Items (ፒኖች፣ ዌጆች፣ ታይሮድ፣ ኮንድቶች)</span>
                <div className="grid grid-cols-3 gap-2 font-mono">
                  <div>
                    <label className="text-[9px] text-slate-400 block">Pins (ፒን)</label>
                    <input
                      type="number"
                      value={newReqForm.pinsQty}
                      onChange={e => setNewReqForm({ ...newReqForm, pinsQty: Number(e.target.value) })}
                      className="w-full mt-0.5 bg-slate-900 border border-slate-800 text-white rounded-lg px-2 py-1 text-center"
                    />
                  </div>
                  <div>
                    <label className="text-[9px] text-slate-400 block">Wedges (ዌጅ)</label>
                    <input
                      type="number"
                      value={newReqForm.wedgesQty}
                      onChange={e => setNewReqForm({ ...newReqForm, wedgesQty: Number(e.target.value) })}
                      className="w-full mt-0.5 bg-slate-900 border border-slate-800 text-white rounded-lg px-2 py-1 text-center"
                    />
                  </div>
                  <div>
                    <label className="text-[9px] text-slate-400 block">Tie Rods (ታይሮድ)</label>
                    <input
                      type="number"
                      value={newReqForm.tieRodsQty}
                      onChange={e => setNewReqForm({ ...newReqForm, tieRodsQty: Number(e.target.value) })}
                      className="w-full mt-0.5 bg-slate-900 border border-slate-800 text-white rounded-lg px-2 py-1 text-center"
                    />
                  </div>
                  <div>
                    <label className="text-[9px] text-slate-400 block">PVC Conduits</label>
                    <input
                      type="number"
                      value={newReqForm.conduitsQty}
                      onChange={e => setNewReqForm({ ...newReqForm, conduitsQty: Number(e.target.value) })}
                      className="w-full mt-0.5 bg-slate-900 border border-slate-800 text-white rounded-lg px-2 py-1 text-center"
                    />
                  </div>
                  <div>
                    <label className="text-[9px] text-slate-400 block">Concrete Blocks</label>
                    <input
                      type="number"
                      value={newReqForm.blocksQty}
                      onChange={e => setNewReqForm({ ...newReqForm, blocksQty: Number(e.target.value) })}
                      className="w-full mt-0.5 bg-slate-900 border border-slate-800 text-white rounded-lg px-2 py-1 text-center"
                    />
                  </div>
                  <div>
                    <label className="text-[9px] text-slate-400 block">Floor Panels</label>
                    <input
                      type="number"
                      value={newReqForm.floorItemsQty}
                      onChange={e => setNewReqForm({ ...newReqForm, floorItemsQty: Number(e.target.value) })}
                      className="w-full mt-0.5 bg-slate-900 border border-slate-800 text-white rounded-lg px-2 py-1 text-center"
                    />
                  </div>
                </div>
              </div>

              {/* GPS & SIGNATURE STAMP */}
              <div className="p-3 bg-slate-950 rounded-2xl border border-slate-800 flex justify-between items-center text-[10px] font-mono text-slate-400">
                <span className="flex items-center space-x-1 text-emerald-400">
                  <CheckCircle2 size={12} />
                  <span>GPS Location: 8.9806° N, 38.7578° E (Site Auto-Tagged)</span>
                </span>
                <span className="text-cyan-400">Digital Signature Hash Verified</span>
              </div>

              <div className="pt-2 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setShowNewRequisitionModal(false)}
                  className="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold cursor-pointer flex items-center space-x-1.5"
                >
                  <Send size={14} />
                  <span>Submit Material Request</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* NEW EVENING RETURN LOG MODAL */}
      {showNewReturnModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-lg w-full p-6 space-y-4 animate-scaleUp text-slate-100">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <h3 className="text-sm font-black uppercase text-white flex items-center space-x-2">
                <RotateCcw size={18} className="text-purple-400" />
                <span>{isAmharic ? "5:00 PM የማታ ዘገባ & እቃዎች መመለሻ" : "5:00 PM Dismantling Return Audit Log"}</span>
              </h3>
              <button onClick={() => setShowNewReturnModal(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateReturn} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Select Requisition Reference</label>
                  <select
                    value={returnForm.requisitionId}
                    onChange={e => setReturnForm({ ...returnForm, requisitionId: e.target.value })}
                    className="w-full mt-1 bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 focus:outline-none focus:border-purple-500 font-mono"
                  >
                    {dailyRequisitions.map(r => (
                      <option key={r.id} value={r.id}>{r.id} ({r.blockNumber}-{r.floorNumber})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Gang Chief Name</label>
                  <input
                    type="text"
                    required
                    value={returnForm.gangChiefName}
                    onChange={e => setReturnForm({ ...returnForm, gangChiefName: e.target.value })}
                    className="w-full mt-1 bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 focus:outline-none focus:border-purple-500"
                  />
                </div>
              </div>

              {/* RETURNED & LOST QUANTITIES */}
              <div className="p-3 bg-slate-950 rounded-2xl border border-slate-800 space-y-2">
                <span className="text-[10px] font-black uppercase text-purple-400 block">Dismantled Accessories Audit</span>
                <div className="grid grid-cols-3 gap-2 font-mono text-[10px]">
                  <div>
                    <label className="text-[9px] text-emerald-400 font-bold block">Pins Returned</label>
                    <input
                      type="number"
                      required
                      value={returnForm.pinsReturned}
                      onChange={e => setReturnForm({ ...returnForm, pinsReturned: Number(e.target.value) })}
                      className="w-full mt-0.5 bg-slate-900 border border-slate-800 text-white rounded-lg px-2 py-1 text-center"
                    />
                  </div>
                  <div>
                    <label className="text-[9px] text-rose-400 font-bold block">Pins Lost</label>
                    <input
                      type="number"
                      required
                      value={returnForm.pinsLost}
                      onChange={e => setReturnForm({ ...returnForm, pinsLost: Number(e.target.value) })}
                      className="w-full mt-0.5 bg-slate-900 border border-slate-800 text-white rounded-lg px-2 py-1 text-center"
                    />
                  </div>
                  <div>
                    <label className="text-[9px] text-amber-400 font-bold block">Pins Damaged</label>
                    <input
                      type="number"
                      required
                      value={returnForm.pinsDamaged}
                      onChange={e => setReturnForm({ ...returnForm, pinsDamaged: Number(e.target.value) })}
                      className="w-full mt-0.5 bg-slate-900 border border-slate-800 text-white rounded-lg px-2 py-1 text-center"
                    />
                  </div>

                  <div>
                    <label className="text-[9px] text-emerald-400 font-bold block">Wedges Returned</label>
                    <input
                      type="number"
                      required
                      value={returnForm.wedgesReturned}
                      onChange={e => setReturnForm({ ...returnForm, wedgesReturned: Number(e.target.value) })}
                      className="w-full mt-0.5 bg-slate-900 border border-slate-800 text-white rounded-lg px-2 py-1 text-center"
                    />
                  </div>
                  <div>
                    <label className="text-[9px] text-rose-400 font-bold block">Wedges Lost</label>
                    <input
                      type="number"
                      required
                      value={returnForm.wedgesLost}
                      onChange={e => setReturnForm({ ...returnForm, wedgesLost: Number(e.target.value) })}
                      className="w-full mt-0.5 bg-slate-900 border border-slate-800 text-white rounded-lg px-2 py-1 text-center"
                    />
                  </div>
                  <div>
                    <label className="text-[9px] text-amber-400 font-bold block">Wedges Damaged</label>
                    <input
                      type="number"
                      required
                      value={returnForm.wedgesDamaged}
                      onChange={e => setReturnForm({ ...returnForm, wedgesDamaged: Number(e.target.value) })}
                      className="w-full mt-0.5 bg-slate-900 border border-slate-800 text-white rounded-lg px-2 py-1 text-center"
                    />
                  </div>
                </div>
              </div>

              {/* PHOTO UPLOAD & SIGNATURE VERIFICATION */}
              <div className="p-3 bg-slate-950 rounded-2xl border border-slate-800 flex justify-between items-center">
                <div className="flex items-center space-x-2">
                  <Camera size={16} className="text-amber-400" />
                  <span className="text-[10px] text-slate-300 font-sans">Damage / Loss Photo Proof</span>
                </div>
                <button
                  type="button"
                  onClick={() => setReturnForm({ ...returnForm, photoUploaded: !returnForm.photoUploaded })}
                  className={`px-3 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                    returnForm.photoUploaded ? "bg-emerald-900 text-emerald-300 border border-emerald-700" : "bg-slate-800 text-slate-400"
                  }`}
                >
                  {returnForm.photoUploaded ? "Photo Attached ✓" : "Attach Photo"}
                </button>
              </div>

              <div className="pt-2 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setShowNewReturnModal(false)}
                  className="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl font-bold cursor-pointer"
                >
                  Submit Return Audit Log
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EVENING RETURN PHOTO EVIDENCE PREVIEW MODAL */}
      {selectedPhotoReturn && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-3xl w-full overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="p-4 bg-slate-950 border-b border-slate-800 flex justify-between items-center">
              <div className="flex items-center space-x-3">
                <div className="p-2 bg-amber-500/10 rounded-xl border border-amber-500/30 text-amber-400">
                  <Camera size={18} />
                </div>
                <div>
                  <h3 className="text-sm font-black text-white uppercase tracking-wider flex items-center space-x-2">
                    <span>Photo Evidence Inspection</span>
                    <span className="text-xs font-mono text-purple-400 px-2 py-0.5 rounded bg-purple-950/60 border border-purple-800/60">
                      {selectedPhotoReturn.id}
                    </span>
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {selectedPhotoReturn.siteName} • {selectedPhotoReturn.blockNumber} ({selectedPhotoReturn.floorNumber})
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedPhotoReturn(null)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 cursor-pointer transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-5 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Left Column: Photo Preview */}
              <div className="space-y-3">
                <div className="relative group rounded-xl overflow-hidden border border-slate-700 bg-black aspect-4/3 shadow-inner">
                  <img
                    src={selectedPhotoReturn.photoUrl || "https://images.unsplash.com/photo-1541888946425-d81bb19240f5?w=800&auto=format&fit=crop"}
                    alt="Return Evidence Photo"
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                  <div className="absolute top-2 right-2 bg-slate-900/80 backdrop-blur px-2.5 py-1 rounded-full text-[10px] font-mono text-emerald-400 border border-emerald-500/30 flex items-center space-x-1">
                    <CheckCircle2 size={11} />
                    <span>Verified Site Capture</span>
                  </div>
                  <div className="absolute bottom-2 left-2 right-2 bg-slate-950/80 backdrop-blur p-2 rounded-lg text-[10px] text-slate-300 border border-slate-800 flex justify-between items-center">
                    <span className="font-mono text-amber-300">Timestamp: {selectedPhotoReturn.date} {selectedPhotoReturn.returnedAt}</span>
                    <span className="font-sans font-semibold text-slate-400">Dismantling Return</span>
                  </div>
                </div>

                <div className="p-3 bg-slate-950/60 border border-slate-800/80 rounded-xl space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Condition & Damage Remarks:</div>
                  <p className="text-xs text-slate-200 font-sans leading-relaxed">
                    {selectedPhotoReturn.damageDescription || "All returned formwork accessories passed visual inspection with zero structural defects."}
                  </p>
                </div>
              </div>

              {/* Right Column: Return Audit Breakdown */}
              <div className="space-y-4 flex flex-col justify-between">
                <div className="space-y-3">
                  <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800 space-y-2">
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-slate-400">Requisition Reference:</span>
                      <span className="font-mono font-bold text-cyan-400">{selectedPhotoReturn.requisitionId}</span>
                    </div>
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-slate-400">Gang Chief:</span>
                      <span className="font-bold text-white">{selectedPhotoReturn.gangChiefName}</span>
                    </div>
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-slate-400">Verified By Storekeeper:</span>
                      <span className="font-bold text-white">{selectedPhotoReturn.siteStoreOwnerName}</span>
                    </div>
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-slate-400">Return Status:</span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                        selectedPhotoReturn.status === "With Damage" ? "bg-amber-950 text-amber-400 border border-amber-800" :
                        selectedPhotoReturn.status === "With Loss" ? "bg-rose-950 text-rose-400 border border-rose-800" :
                        "bg-emerald-950 text-emerald-400 border border-emerald-800"
                      }`}>
                        {selectedPhotoReturn.status}
                      </span>
                    </div>
                  </div>

                  {/* Accessory Inventory Balance Table */}
                  <div className="bg-slate-950 rounded-xl border border-slate-800 overflow-hidden text-xs font-mono">
                    <div className="p-2.5 bg-slate-900 border-b border-slate-800 text-[10px] font-black uppercase tracking-wider text-slate-400">
                      Returned Accessory Audit Breakdown
                    </div>
                    <div className="p-3 space-y-2">
                      <div className="grid grid-cols-4 gap-2 text-[10px] font-bold text-slate-400 uppercase border-b border-slate-800/60 pb-1">
                        <span>Item</span>
                        <span className="text-emerald-400">Returned</span>
                        <span className="text-rose-400">Lost</span>
                        <span className="text-amber-400">Damaged</span>
                      </div>
                      <div className="grid grid-cols-4 gap-2 text-xs">
                        <span className="text-slate-300 font-sans font-semibold">Alignment Pins</span>
                        <span className="text-emerald-400 font-bold">{selectedPhotoReturn.pinsReturned}</span>
                        <span className="text-rose-400 font-bold">{selectedPhotoReturn.pinsLost}</span>
                        <span className="text-amber-400 font-bold">{selectedPhotoReturn.pinsDamaged}</span>
                      </div>
                      <div className="grid grid-cols-4 gap-2 text-xs">
                        <span className="text-slate-300 font-sans font-semibold">Wedges</span>
                        <span className="text-emerald-400 font-bold">{selectedPhotoReturn.wedgesReturned}</span>
                        <span className="text-rose-400 font-bold">{selectedPhotoReturn.wedgesLost}</span>
                        <span className="text-amber-400 font-bold">{selectedPhotoReturn.wedgesDamaged}</span>
                      </div>
                      <div className="grid grid-cols-4 gap-2 text-xs">
                        <span className="text-slate-300 font-sans font-semibold">Tie Rods</span>
                        <span className="text-emerald-400 font-bold">{selectedPhotoReturn.tieRodsReturned}</span>
                        <span className="text-rose-400 font-bold">{selectedPhotoReturn.tieRodsLost}</span>
                        <span className="text-amber-400 font-bold">{selectedPhotoReturn.tieRodsDamaged}</span>
                      </div>
                      <div className="grid grid-cols-4 gap-2 text-xs">
                        <span className="text-slate-300 font-sans font-semibold">PVC Conduits</span>
                        <span className="text-emerald-400 font-bold">{selectedPhotoReturn.conduitsReturned}</span>
                        <span className="text-rose-400 font-bold">{selectedPhotoReturn.conduitsLost}</span>
                        <span className="text-amber-400 font-bold">{selectedPhotoReturn.conduitsDamaged}</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-800 flex items-center justify-between">
                  <div className="flex items-center space-x-1.5 text-[10px] text-emerald-400 font-bold">
                    <CheckCircle2 size={13} />
                    <span>Biometric & Photo Evidence Stored</span>
                  </div>
                  <button
                    onClick={() => setSelectedPhotoReturn(null)}
                    className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs rounded-xl cursor-pointer shadow transition-colors"
                  >
                    Close Preview
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 1: REGISTER NEW WAREHOUSE STOCK */}
      {showNewStockModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-xl w-full overflow-hidden shadow-2xl">
            <div className="p-4 bg-slate-950 border-b border-slate-800 flex justify-between items-center">
              <div className="flex items-center space-x-3">
                <div className="p-2.5 bg-emerald-500/10 rounded-xl border border-emerald-500/30 text-emerald-400">
                  <Box size={20} />
                </div>
                <div>
                  <h3 className="text-base font-black text-white uppercase tracking-wider">
                    {isAmharic ? "አዲስ Warehouse Stock መመዝገቢያ" : "Register New Warehouse Stock Item"}
                  </h3>
                  <p className="text-xs text-slate-400">
                    {isAmharic ? "አዲስ የእቃ ዝርዝር፣ ብዛት እና የሳይት ስቶር ቦታ ማስገቢያ" : "Add new material inventory record to central warehouse database"}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowNewStockModal(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleRegisterNewStockSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1">
                    {isAmharic ? "ሴሪያል ቁጥር (Serial Number)" : "Serial Number"} *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. SN-88492 / AP-100-300"
                    value={newStockForm.code}
                    onChange={e => setNewStockForm({ ...newStockForm, code: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 text-xs font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1">
                    {isAmharic ? "የእቃው / የፓነል አይነት (Category / Panel Type)" : "Category / Panel Type"} *
                  </label>
                  <select
                    value={newStockForm.category}
                    onChange={e => setNewStockForm({ ...newStockForm, category: e.target.value as StoreMaterialItem["category"] })}
                    className="w-full bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-emerald-500"
                  >
                    <optgroup label="Aluminum Formwork Panels (አሉምኒየም ፎርምወርክ ፓነሎች)">
                      <option value="Aluminum Panels">Flat Panel (ፍላት ፓነል)</option>
                      <option value="Aluminum Panels">Internal Wall (የውስጥ ግድግዳ)</option>
                      <option value="Aluminum Panels">External Wall (የውጭ ግድግዳ)</option>
                      <option value="Aluminum Panels">Soffit (የኮርኒስ / ሶፊት)</option>
                      <option value="Aluminum Panels">Wall End (የግድግዳ መጨረሻ)</option>
                      <option value="Aluminum Panels">SC (Special Corner)</option>
                      <option value="Aluminum Panels">Kicker Beam (ኪከር ቢም)</option>
                      <option value="Aluminum Panels">Slab (የስላብ ፓነል)</option>
                      <option value="Aluminum Panels">Stair Panels (የደረጃ ፓነል)</option>
                      <option value="Aluminum Panels">Outer Corner (የውጭ ማዕዘን)</option>
                      <option value="Aluminum Panels">Inner Corner (የውስጥ ማዕዘን)</option>
                      <option value="Aluminum Panels">Deck Panel (የዴክ ፓነል)</option>
                      <option value="Aluminum Panels">Kicker (ኪከር)</option>
                      <option value="Aluminum Panels">Beam Bottom (የቢም ታች)</option>
                      <option value="Aluminum Panels">Prop (ፕሮፕ / ደጋፊ)</option>
                      <option value="Aluminum Panels">Wall Tie (ዎል ታይ)</option>
                      <option value="Aluminum Panels">Pin & Wedge (ፒን እና ዌጅ)</option>
                      <option value="Aluminum Panels">Other Aluminum Formwork Panels (እና ሌሎች አሉምኒየም ፎርምወርክ ፓነሎች)</option>
                    </optgroup>
                    <optgroup label="General Materials (ጠቅላላ ማቴሪያሎች)">
                      <option value="Cement">Cement (ሲሚንቶ)</option>
                      <option value="Rebar">Rebar (ብረት)</option>
                      <option value="Beams">Beams (ቢሞች)</option>
                      <option value="Props">Props (ደጋፊዎች)</option>
                      <option value="Brackets">Brackets (ብራኬቶች)</option>
                      <option value="Plywood">Plywood (ፕላይዉድ)</option>
                      <option value="Tools">Tools (መሳሪያዎች)</option>
                      <option value="Consumables">Consumables (ተጋላጭ እቃዎች)</option>
                      <option value="Spare Parts">Spare Parts (ስፔር ፓርቶች)</option>
                    </optgroup>
                  </select>
                </div>
              </div>

              <div>
                <MaterialSearchAutocomplete
                  label={isAmharic ? "የእቃ / የፓነል ስም (Material Name)" : "Material / Item Name"}
                  required
                  value={newStockForm.name}
                  storeItems={storeItems}
                  isAmharic={isAmharic}
                  onScanClick={() => {
                    setScanTargetField("stock");
                    setShowLiveScannerModal(true);
                  }}
                  onChange={(name, selectedMat) => {
                    setNewStockForm(prev => ({
                      ...prev,
                      name: name,
                      unit: selectedMat?.unit || prev.unit,
                      dimensions: selectedMat?.dimensions || prev.dimensions,
                      category: (selectedMat?.category as any) || prev.category
                    }));
                  }}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1">
                    {isAmharic ? "መጠን / ስፔስፊኬሽን (Dimensions)" : "Dimensions (e.g. 1200x600mm)"} *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="1200x600mm"
                    value={newStockForm.dimensions}
                    onChange={e => setNewStockForm({ ...newStockForm, dimensions: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1">
                    {isAmharic ? "ክብደት (Weight in Kg)" : "Weight (Kg)"}
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    placeholder="18.5"
                    className="w-full bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 text-xs font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1">
                    {isAmharic ? "ብዛት (Quantity / Pcs)" : "Quantity (Pcs)"} *
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={newStockForm.totalStock}
                    onChange={e => setNewStockForm({ ...newStockForm, totalStock: Number(e.target.value) })}
                    className="w-full bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 text-xs font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1">
                    {isAmharic ? "መለኪያ (Unit)" : "Unit"}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Pcs, Bags, Kg, Sets"
                    value={newStockForm.unit}
                    onChange={e => setNewStockForm({ ...newStockForm, unit: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1">
                    {isAmharic ? "ዝቅተኛ ወሰን (Min Threshold)" : "Min Threshold"}
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={newStockForm.minThreshold}
                    onChange={e => setNewStockForm({ ...newStockForm, minThreshold: Number(e.target.value) })}
                    className="w-full bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 text-xs font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1">
                    {isAmharic ? "የአንዱ ዋጋ (Unit Cost ETB)" : "Unit Cost (ETB)"}
                  </label>
                  <input
                    type="number"
                    value={newStockForm.unitCost}
                    onChange={e => setNewStockForm({ ...newStockForm, unitCost: Number(e.target.value) })}
                    className="w-full bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 text-xs font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {/* WAREHOUSE SELECTOR (Requirement 5: Stored using warehouseId) */}
              <div>
                <SearchableSmartDropdown
                  label={isAmharic ? "መጋዘን (Warehouse) *" : "Warehouse (Stored as warehouseId) *"}
                  required
                  options={registeredWarehousesList.map(w => ({
                    id: w.id,
                    label: w.name,
                    code: w.code,
                    subLabel: `${w.type} • ${w.citySite}`,
                    badge: w.status
                  }))}
                  selectedValue={newStockWarehouseId}
                  onSelect={opt => {
                    setNewStockWarehouseId(opt.id);
                    setNewStockWarehouseName(opt.label);
                  }}
                  searchPlaceholder="Search registered warehouses..."
                />
              </div>

              {/* STORAGE LOCATION WITH SIMILARITY CHECK (Requirement 6) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-300 block">
                    {isAmharic ? "የመጋዘን ቦታ / መደብ (Storage Location / Shed)" : "Warehouse Location / Storage Shed"}
                  </label>
                  <button
                    type="button"
                    onClick={() => setIsStockCustomLocation(!isStockCustomLocation)}
                    className="text-[11px] text-amber-400 hover:text-amber-300 font-semibold cursor-pointer"
                  >
                    {isStockCustomLocation ? "Select Existing Location" : "+ Enter New Location"}
                  </button>
                </div>

                {!isStockCustomLocation ? (
                  <input
                    type="text"
                    required
                    placeholder="e.g. Section A → Rack 01 → Bay 01 (Shed A1)"
                    value={newStockForm.warehouseLocation}
                    onChange={e => setNewStockForm({ ...newStockForm, warehouseLocation: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-emerald-500 font-mono"
                  />
                ) : (
                  <div className="p-3 bg-slate-950 rounded-xl border border-amber-500/40 space-y-2.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                      New Location Breakdown
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <div>
                        <label className="text-[10px] text-slate-400 block mb-0.5">Section *</label>
                        <input
                          type="text"
                          value={stockCustomSection}
                          onChange={e => {
                            setStockCustomSection(e.target.value);
                            setNewStockForm(prev => ({
                              ...prev,
                              warehouseLocation: `${e.target.value} → ${stockCustomRack} → ${stockCustomBay} (${stockCustomBin})`
                            }));
                          }}
                          placeholder="Section A"
                          className="w-full bg-slate-900 border border-slate-800 text-white rounded-lg px-2 py-1 text-xs"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-slate-400 block mb-0.5">Rack</label>
                        <input
                          type="text"
                          value={stockCustomRack}
                          onChange={e => {
                            setStockCustomRack(e.target.value);
                            setNewStockForm(prev => ({
                              ...prev,
                              warehouseLocation: `${stockCustomSection} → ${e.target.value} → ${stockCustomBay} (${stockCustomBin})`
                            }));
                          }}
                          placeholder="Rack 01"
                          className="w-full bg-slate-900 border border-slate-800 text-white rounded-lg px-2 py-1 text-xs"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-slate-400 block mb-0.5">Bay</label>
                        <input
                          type="text"
                          value={stockCustomBay}
                          onChange={e => {
                            setStockCustomBay(e.target.value);
                            setNewStockForm(prev => ({
                              ...prev,
                              warehouseLocation: `${stockCustomSection} → ${stockCustomRack} → ${e.target.value} (${stockCustomBin})`
                            }));
                          }}
                          placeholder="Bay 01"
                          className="w-full bg-slate-900 border border-slate-800 text-white rounded-lg px-2 py-1 text-xs"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-slate-400 block mb-0.5">Bin / Shed</label>
                        <input
                          type="text"
                          value={stockCustomBin}
                          onChange={e => {
                            setStockCustomBin(e.target.value);
                            setNewStockForm(prev => ({
                              ...prev,
                              warehouseLocation: `${stockCustomSection} → ${stockCustomRack} → ${stockCustomBay} (${e.target.value})`
                            }));
                          }}
                          placeholder="A1"
                          className="w-full bg-slate-900 border border-slate-800 text-white rounded-lg px-2 py-1 text-xs"
                        />
                      </div>
                    </div>

                    {/* Similarity Warning Message */}
                    <div className="p-2 bg-amber-500/10 border border-amber-500/30 rounded-lg text-[11px] text-amber-300">
                      <span>Similar existing location check: <strong>{newStockWarehouseName} — {stockCustomSection} — {stockCustomRack}</strong></span>
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-slate-800 flex justify-end space-x-3">
                <button
                  type="button"
                  onClick={() => setShowNewStockModal(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold cursor-pointer"
                >
                  {isAmharic ? "ሰርዝ" : "Cancel"}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer shadow-lg transition"
                >
                  {isAmharic ? "ስቶክ መዝግብ ✓" : "Save Stock Item ✓"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: REGISTER FORMWORK PANEL USING MASTER DATA CASCADING ARCHITECTURE */}
      {showRegisterPanelModal && (
        <AddPanelTypeModal
          isOpen={showRegisterPanelModal}
          onClose={() => setShowRegisterPanelModal(false)}
          warehouseId={newStockWarehouseId || registeredWarehousesList[0]?.id || "WH-ADDIS-CENTRAL-01"}
          warehouseName={newStockWarehouseName || registeredWarehousesList[0]?.name || "Central Addis Ababa Main Warehouse"}
          isAmharic={isAmharic}
          onSave={async (entry) => {
            await DbService.saveWarehousePanelType(entry);
            const newPanel: AluminumFormworkPanel = {
              id: `PANEL-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
              serialNumber: entry.panelCode,
              bundleNumber: `BNDL-${Math.floor(100 + Math.random() * 899)}`,
              size: entry.dimension.formatted,
              type: entry.panelTypeName as any,
              dimensions: entry.dimension.formatted,
              location: entry.location.formattedLocation,
              allocatedSite: entry.warehouseName,
              zone: entry.location.section,
              status: PanelStatus.NEW,
              usageCount: 0,
              weight: 22.5,
              unitPriceEtb: entry.unitCostEtb || 4500,
              quantity: entry.quantity,
              createdAt: new Date().toISOString()
            };
            await DbService.addFormworkPanel(newPanel);
            setRegisteredWarehousesList(prev => prev.map(wh => {
              if (wh.id === entry.warehouseId) {
                return {
                  ...wh,
                  activePanelsCount: (wh.activePanelsCount || 0) + entry.quantity,
                  panelTypes: [...(wh.panelTypes || []), entry]
                };
              }
              return wh;
            }));
            onLogAction?.("New Formwork Panel Registered", `Registered ${entry.quantity} panels of ${entry.panelTypeName} (${entry.panelCode}) in ${entry.warehouseName}`);
            onCreateNotification?.("Formwork Panel Registered", `Registered ${entry.quantity} panels of ${entry.panelCode}`, "store", "normal");
            setShowRegisterPanelModal(false);
          }}
        />
      )}

      {/* MODAL 3: REGISTER NEW SITE STORE */}
      {showRegisterSiteModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-xl w-full overflow-hidden shadow-2xl">
            <div className="p-4 bg-slate-950 border-b border-slate-800 flex justify-between items-center">
              <div className="flex items-center space-x-3">
                <div className="p-2.5 bg-blue-500/10 rounded-xl border border-blue-500/30 text-blue-400">
                  <Box size={20} />
                </div>
                <div>
                  <h3 className="text-base font-black text-white uppercase tracking-wider">
                    {isAmharic ? "አዲስ Site Store (የፕሮጀክት ሳይት) መመዝገቢያ" : "Register New Site Store Location"}
                  </h3>
                  <p className="text-xs text-slate-400">
                    {isAmharic ? "ለተለያየ የኮንስትራክሽን ሳይት አዲስ ስቶር እና ፕሮጀክት መመዝገቢያ" : "Add a new site store depot location for panel transfers & dispatches"}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowRegisterSiteModal(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleRegisterSiteStoreSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1">
                  {isAmharic ? "የሳይት ስቶር / ፕሮጀክት ስም (Site Store / Project Name)" : "Project / Site Store Name"} *
                </label>
                <input
                  type="text"
                  required
                  placeholder={isAmharic ? "ምሳሌ፡ Lideta Commercial High-Rise Site Store" : "e.g. Lideta High-Rise Tower Site Store..."}
                  value={newSiteStoreForm.projectName}
                  onChange={e => setNewSiteStoreForm({ ...newSiteStoreForm, projectName: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1">
                    {isAmharic ? "ክልል / ከተማ (Region / City)" : "Region / City"}
                  </label>
                  <input
                    type="text"
                    required
                    value={newSiteStoreForm.region}
                    onChange={e => setNewSiteStoreForm({ ...newSiteStoreForm, region: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1">
                    {isAmharic ? "ክፍለ ከተማ / ወረዳ (Subcity / City Woreda)" : "City / Subcity / Woreda"}
                  </label>
                  <input
                    type="text"
                    required
                    value={newSiteStoreForm.cityWoreda}
                    onChange={e => setNewSiteStoreForm({ ...newSiteStoreForm, cityWoreda: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1">
                    {isAmharic ? "የባለቤት አካል / ደንበኛ (Client Name)" : "Client Name"}
                  </label>
                  <input
                    type="text"
                    value={newSiteStoreForm.clientName}
                    onChange={e => setNewSiteStoreForm({ ...newSiteStoreForm, clientName: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1">
                    {isAmharic ? "ሥራ ተቋራጭ (Contractor)" : "Contractor Name"}
                  </label>
                  <input
                    type="text"
                    value={newSiteStoreForm.contractorName}
                    onChange={e => setNewSiteStoreForm({ ...newSiteStoreForm, contractorName: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1">
                    {isAmharic ? "የሳይት ስቶር ማናጀር (Site Store Manager)" : "Site Store Manager"}
                  </label>
                  <input
                    type="text"
                    value={newSiteStoreForm.siteManager}
                    onChange={e => setNewSiteStoreForm({ ...newSiteStoreForm, siteManager: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1">
                    {isAmharic ? "ሱፐርቫይዘር / ስቶር ኪፐር (Supervisor / Storekeeper)" : "Supervisor / Store Keeper"}
                  </label>
                  <input
                    type="text"
                    value={newSiteStoreForm.supervisor}
                    onChange={e => setNewSiteStoreForm({ ...newSiteStoreForm, supervisor: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1">
                  {isAmharic ? "ሁኔታ (Status)" : "Site Store Status"}
                </label>
                <select
                  value={newSiteStoreForm.status}
                  onChange={e => setNewSiteStoreForm({ ...newSiteStoreForm, status: e.target.value as RegisteredSite["status"] })}
                  className="w-full bg-slate-950 border border-slate-800 text-white rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-blue-500"
                >
                  <option value="Active">Active</option>
                  <option value="Planning">Planning</option>
                </select>
              </div>

              <div className="pt-4 border-t border-slate-800 flex justify-end space-x-3">
                <button
                  type="button"
                  onClick={() => setShowRegisterSiteModal(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold cursor-pointer"
                >
                  {isAmharic ? "ሰርዝ" : "Cancel"}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer shadow-lg transition"
                >
                  {isAmharic ? "ሳይት ስቶር መዝግብ ✓" : "Save Site Store ✓"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* COMPLETE NEW WAREHOUSE REGISTRATION & ALUMINUM FORMWORK PANEL INVENTORY MODAL */}
      <WarehouseRegistrationModal
        isOpen={showRegisterWarehouseModal}
        onClose={() => setShowRegisterWarehouseModal(false)}
        onWarehouseRegistered={(newWh) => {
          setRegisteredWarehousesList(prev => [newWh, ...prev]);
          onLogAction?.("New Warehouse Registered", `Registered warehouse ${newWh.name} (${newWh.code}) with ${newWh.activePanelsCount} aluminum formwork panels.`);
          onCreateNotification?.({
            title: `New Warehouse Registered: ${newWh.name}`,
            titleAm: `አዲስ መጋዘን ተመዝግቧል፡ ${newWh.name}`,
            description: `Facility ${newWh.code} registered with ${newWh.activePanelsCount} panels in ${newWh.locationRegion}.`,
            category: "Warehouse Logistics",
            priority: "High"
          });
        }}
        currentUserProfile={currentUserProfile}
        currentUserRole={currentUserRole}
        isAmharic={isAmharic}
      />

      {/* DYNAMIC ADD PANEL TYPE MODAL FOR EXISTING WAREHOUSE */}
      {warehouseAddingPanelFor && (
        <AddPanelTypeModal
          isOpen={!!warehouseAddingPanelFor}
          onClose={() => setWarehouseAddingPanelFor(null)}
          onSave={async (entry) => {
            const targetWh = warehouseAddingPanelFor;
            const updatedPanels = targetWh.panelTypes ? [...targetWh.panelTypes, entry] : [entry];
            const updatedWh: RegisteredWarehouse = {
              ...targetWh,
              panelTypes: updatedPanels,
              activePanelsCount: updatedPanels.reduce((sum, p) => sum + (Number(p.quantity) || 0), 0)
            };
            setRegisteredWarehousesList(prev => prev.map(w => w.id === updatedWh.id ? updatedWh : w));
            await DbService.updateWarehouse(updatedWh);
            await DbService.saveWarehousePanelType(entry);
            onLogAction?.("Panel Type Added to Warehouse", `Added ${entry.quantity} ${entry.panelTypeName} (${entry.dimension.formatted}) to ${updatedWh.name}`);
            setWarehouseAddingPanelFor(null);
          }}
          warehouseName={warehouseAddingPanelFor.name}
          warehouseId={warehouseAddingPanelFor.id}
          isAmharic={isAmharic}
        />
      )}

      {/* REUSABLE LIVE QR SCANNER MODAL */}
      <QrScannerModal
        isOpen={showLiveScannerModal}
        onClose={() => setShowLiveScannerModal(false)}
        onScanSuccess={handleStoreScanSuccess}
        title={isAmharic ? "የእቃዎች እና ፎርምወርክ ኪውአር ስካነር" : "Material & Formwork QR Scanner"}
        isAmharic={isAmharic}
      />

    </div>
  );
};

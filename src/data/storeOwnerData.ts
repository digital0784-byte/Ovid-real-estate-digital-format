import type {
  StoreMaterialItem,
  MaterialReceivingReport,
  MaterialIssueRecord,
  MaterialReturnRecord,
  MaterialRequestItem,
  StoreAuditRecord,
  TruckFleetItem,
  SupplierDeliverySchedule,
  InterSiteTransferVoucher,
  SitePanelBreakdown,
  DailyMaterialRequisition,
  DailyConsumptionVariance,
  RequisitionAuditLog,
  DailyReturnReport,
  DailyConsolidatedReport,
} from "../components/StoreOwnerApp";

// All demo/seed data removed. Company records its own materials, receipts, issues, and transfers.
export const initialStoreItems: StoreMaterialItem[] = [];
export const initialReceivingReports: MaterialReceivingReport[] = [];
export const initialIssueRecords: MaterialIssueRecord[] = [];
export const initialReturnRecords: MaterialReturnRecord[] = [];
export const initialMaterialRequests: MaterialRequestItem[] = [];
export const initialStoreAuditRecords: StoreAuditRecord[] = [];
export const initialTruckFleets: TruckFleetItem[] = [];
export const initialSupplierSchedules: SupplierDeliverySchedule[] = [];
export const initialInterSiteTransfers: InterSiteTransferVoucher[] = [];
export const initialSitePanelBreakdowns: SitePanelBreakdown[] = [];
export const initialDailyRequisitions: DailyMaterialRequisition[] = [];
export const initialDailyConsumptionVariances: DailyConsumptionVariance[] = [];
export const initialRequisitionAuditLogs: RequisitionAuditLog[] = [];
export const initialDailyReturnReports: DailyReturnReport[] = [];
export const initialDailyConsolidatedReports: DailyConsolidatedReport[] = [];

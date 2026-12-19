import { 
  Worker, 
  Team, 
  AttendanceRecord, 
  PerformanceEvaluation, 
  ProjectZone, 
  DailyProgressLog, 
  SafetyLog, 
  QualitySnag, 
  QualityLog, 
  SystemNotification,
  AttendanceMethod,
  UserRole,
  AuditLog,
  AluminumFormworkPanel,
  PanelMovementLog,
  PanelDamageReport,
  PanelRepairRecord,
  PanelType,
  PanelStatus,
  RegisteredSite,
  RegisteredWarehouse,
  OverseasShipment,
  CustomsRecord,
  DispatchTransfer,
  SiteReceivingReport,
  InventoryAuditRecord,
  PayrollRecord
} from "./types";

// Seed Workers (Initial empty master list, populated dynamically via Enrollment or Firestore)
export const initialWorkers: Worker[] = [];

// Seed Teams (Initial empty master list, populated dynamically via Team Management)
export const initialTeams: Team[] = [];

// Seed Attendance Records (Populated dynamically via Biometric Scanner or Firestore)
export const initialAttendance: AttendanceRecord[] = [];

// Seed Performance Evaluations (Populated dynamically via Performance Management)
export const initialEvaluations: PerformanceEvaluation[] = [];

// Seed Project Zones (Aluminum Formwork Planning)
export const initialZones: ProjectZone[] = [
  { 
    id: "B1-F04-ZA", 
    building: "Digital Bole Heights", 
    block: "Block A", 
    tower: "Tower 1", 
    floor: 4, 
    zone: "Zone A", 
    wallStatus: 100, 
    columnStatus: 100, 
    beamStatus: 90, 
    slabStatus: 85, 
    stairStatus: 100, 
    liftCoreStatus: 100, 
    startDate: "2026-06-25", 
    targetDays: 6, 
    completionPercentage: 95, 
    status: "In Progress",
    dailyPanelLogs: [
      { id: "LOG-P-001", loggedBy: "Gang Chief", role: "Gang Chief", date: "2026-07-12", panelType: "Wall Panel W1", length: 2.7, width: 0.6, quantity: 45, calculatedArea: 72.9, notes: "West wall alignment complete" },
      { id: "LOG-P-002", loggedBy: "Supervisor", role: "Supervisor", date: "2026-07-12", panelType: "Slab Deck S2", length: 1.2, width: 0.9, quantity: 30, calculatedArea: 32.4, notes: "Section 1 slab deck panels placed" }
    ]
  },
  { 
    id: "B1-F04-ZB", 
    building: "Digital Bole Heights", 
    block: "Block A", 
    tower: "Tower 1", 
    floor: 4, 
    zone: "Zone B", 
    wallStatus: 70, 
    columnStatus: 80, 
    beamStatus: 40, 
    slabStatus: 20, 
    stairStatus: 0, 
    liftCoreStatus: 60, 
    startDate: "2026-06-28", 
    targetDays: 6, 
    completionPercentage: 55, 
    status: "In Progress",
    dailyPanelLogs: [
      { id: "LOG-P-003", loggedBy: "Gang Chief", role: "Gang Chief", date: "2026-07-13", panelType: "Wall Panel W2", length: 2.7, width: 0.45, quantity: 20, calculatedArea: 24.3, notes: "Inner partition columns aligned" }
    ]
  },
  { id: "B1-F04-ZC", building: "Digital Bole Heights", block: "Block A", tower: "Tower 1", floor: 4, zone: "Zone C", wallStatus: 0, columnStatus: 0, beamStatus: 0, slabStatus: 0, stairStatus: 0, liftCoreStatus: 0, startDate: "2026-07-05", targetDays: 5, completionPercentage: 0, status: "Not Started" },
  { id: "B1-F03-ZA", building: "Digital Bole Heights", block: "Block A", tower: "Tower 1", floor: 3, zone: "Zone A", wallStatus: 100, columnStatus: 100, beamStatus: 100, slabStatus: 100, stairStatus: 100, liftCoreStatus: 100, startDate: "2026-06-18", targetDays: 6, actualDays: 6, completionPercentage: 100, status: "Completed" },
  { id: "B1-F03-ZB", building: "Digital Bole Heights", block: "Block A", tower: "Tower 1", floor: 3, zone: "Zone B", wallStatus: 100, columnStatus: 100, beamStatus: 100, slabStatus: 100, stairStatus: 100, liftCoreStatus: 100, startDate: "2026-06-20", targetDays: 6, actualDays: 8, completionPercentage: 100, status: "Completed" },
  { id: "B1-F03-ZC", building: "Digital Bole Heights", block: "Block A", tower: "Tower 1", floor: 3, zone: "Zone C", wallStatus: 100, columnStatus: 100, beamStatus: 100, slabStatus: 100, stairStatus: 100, liftCoreStatus: 100, startDate: "2026-06-22", targetDays: 5, actualDays: 5, completionPercentage: 100, status: "Completed" },
  { id: "B1-F02-ZA", building: "Digital Bole Heights", block: "Block A", tower: "Tower 1", floor: 2, zone: "Zone A", wallStatus: 100, columnStatus: 100, beamStatus: 100, slabStatus: 100, stairStatus: 100, liftCoreStatus: 100, startDate: "2026-06-10", targetDays: 6, actualDays: 6, completionPercentage: 100, status: "Completed" }
];

// Seed Daily Progress Logs
export const initialProgressLogs: DailyProgressLog[] = [
  { id: "LOG-001", date: "2026-07-01", engineerId: "PM-001", engineerName: "Site Engineer", building: "Digital Bole Heights", floor: 4, zone: "Zone A", installedPanels: 42, removedPanels: 10, remainingPanels: 8, concreteReady: true, inspectionStatus: "Approved", comments: "Walls and columns fully installed. Reinforcement approved. Ready for concrete pour tomorrow.", photoUrl: "" },
  { id: "LOG-002", date: "2026-07-01", engineerId: "PM-001", engineerName: "Site Engineer", building: "Digital Bole Heights", floor: 4, zone: "Zone B", installedPanels: 18, removedPanels: 35, remainingPanels: 24, concreteReady: false, inspectionStatus: "Pending", comments: "Formwork stripping on Floor 3 completed. Stripped panels moved to Floor 4. Beam assembly started.", photoUrl: "" }
];

// Seed Safety Logs
export const initialSafetyLogs: SafetyLog[] = [
  {
    id: "SAF-001",
    date: "2026-07-01",
    toolboxMeetingLogged: true,
    toolboxTopic: "Working safely with aluminum formwork prop releases & heavy wind precautions",
    toolboxAttendeesCount: 15,
    ppeInspectionPassed: true,
    ppeDefectsCount: 1, // one damaged helmet, replaced
    nearMissesCount: 0,
    incidentsCount: 0,
    unsafeActs: ["One worker failed to lock his harness hook on scaffolding (immediately corrected)"],
    unsafeConditions: ["Debris piling up near Zone B staircase (cleared during shift)"],
    safetyScore: 95,
    loggedBy: "Safety Officer Fikru"
  },
  {
    id: "SAF-002",
    date: "2026-06-30",
    toolboxMeetingLogged: true,
    toolboxTopic: "Manual handling of heavy aluminum deck panels and back strain prevention",
    toolboxAttendeesCount: 16,
    ppeInspectionPassed: true,
    ppeDefectsCount: 0,
    nearMissesCount: 1, // small panel fell from prop height, no injury
    incidentsCount: 0,
    unsafeActs: [],
    unsafeConditions: ["Wet slippery slab surface after night rain (spread saw dust)"],
    safetyScore: 90,
    loggedBy: "Safety Officer Fikru"
  }
];

// Seed Quality Snags
export const initialQualitySnags: QualitySnag[] = [
  { id: "SNAG-001", zoneId: "B1-F04-ZA", description: "Formwork wall panel alignment has 3mm variance (limit 2mm)", defectType: "Formwork Alignment", status: "Resolved", reportedDate: "2026-06-29", resolvedDate: "2026-06-30", reportedBy: "Site Engineer", assignedTo: "T-01" },
  { id: "SNAG-002", zoneId: "B1-F04-ZB", description: "Slab formwork gap visible near the lift core connection, requires tape sealing", defectType: "Panel Gap", status: "Open", reportedDate: "2026-07-01", reportedBy: "Site Engineer", assignedTo: "T-01" },
  { id: "SNAG-003", zoneId: "B1-F04-ZB", description: "Minor slurry leak gap on column C4 base plate connection", defectType: "Slurry Leak", status: "In Progress", reportedDate: "2026-07-01", reportedBy: "Site Engineer", assignedTo: "T-02" }
];

// Seed Quality Logs
export const initialQualityLogs: QualityLog[] = [
  { id: "QLOG-001", date: "2026-07-01", zoneId: "B1-F04-ZA", inspectionPassed: true, snagsCount: 0, repairTrackingStatus: "All alignment snags resolved prior to final lock", qualityScore: 98, engineerApprovalSignature: "Eng_Yoseph_Approved" },
  { id: "QLOG-002", date: "2026-07-01", zoneId: "B1-F04-ZB", inspectionPassed: false, snagsCount: 2, repairTrackingStatus: "Sealing of panel gaps and column bases assigned to Assembly Team", qualityScore: 75, engineerApprovalSignature: "Pending_Snag_Resolve" }
];

// Seed Notifications
export const initialNotifications: SystemNotification[] = [
  { id: "NOT-001", type: "Late Worker", title: "Punctuality Alert", message: "Roster check-in recorded 15 minutes after shift start time.", timestamp: "2026-07-01 08:20:00", read: false },
  { id: "NOT-002", type: "Absent Worker", title: "Absenteeism Notification", message: "Unexcused roster absence flagged for automated HR review.", timestamp: "2026-07-01 09:00:00", read: false },
  { id: "NOT-003", type: "Zone Delay", title: "Delay Alert on Zone B", message: "Digital Bole Heights Floor 4 Zone B is currently behind target by 2 days.", timestamp: "2026-07-01 17:00:00", read: false },
  { id: "NOT-004", type: "Concrete Due", title: "Concrete Pouring Reminder", message: "Concrete delivery scheduled for Floor 4 Zone A at 10:00 AM tomorrow.", timestamp: "2026-07-01 18:00:00", read: false },
  { id: "NOT-005", type: "Safety Alert", title: "Unsafe Condition Reported", message: "Slopes and scaffolding hooks warning issued. Wind speeds projected above 30km/h.", timestamp: "2026-07-01 10:30:00", read: true }
];

// Seed Audit Logs for RBAC Actions
export const initialAuditLogs: AuditLog[] = [
  { id: "AUD-001", timestamp: "2026-07-01 08:05:00", userId: "HO-01", userName: "Head Office", role: UserRole.HEAD_OFFICE, action: "Approved Payroll", details: "Approved payroll distribution for active formwork site crews" },
  { id: "AUD-002", timestamp: "2026-07-01 08:30:00", userId: "TK-01", userName: "Time Keeper", role: UserRole.TIME_KEEPER, action: "Approved Attendance Correction", details: "Approved clock-in correction with GPS geofence stamp." },
  { id: "AUD-003", timestamp: "2026-07-01 09:15:00", userId: "TL-01", userName: "Team Leader", role: UserRole.TEAM_LEADER, action: "Assigned Structural Zone", details: "Assigned Assembly Team to Digital Bole Heights B1-F04-ZB" },
  { id: "AUD-004", timestamp: "2026-07-01 11:00:00", userId: "GC-01", userName: "Gang Chief", role: UserRole.GANG_CHIEF, action: "Logged Material Usage", details: "Recorded 14kg of locking pins and 3 replacement corner prop brackets used in Zone B." },
  { id: "AUD-005", timestamp: "2026-07-01 17:15:00", userId: "SYS-01", userName: "System Biometric Node", role: UserRole.WORKER, action: "Clocked Out", details: "Successfully verified attendance check-out via Biometric Fingerprint Scan." }
];

// Complete Amharic Translation dictionary
export const dictionaryAmharic: Record<string, string> = {
  // Navigation / Tabs
  "Dashboard": "ዳሽቦርድ",
  "Attendance": "የመገኘት መዝገብ",
  "Performance": "የሰራተኛ ግምገማ",
  "Planning": "እቅድና መርሃ ግብር",
  "Progress": "የቀን ስራ ሪፖርት",
  "Safety": "ደህንነት",
  "Quality": "ጥራት ቁጥጥር",
  "Admin": "አስተዳደር ፓነል",
  "AI Predictions": "አይአይ ትንበያ",

  // Dashboard Stats
  "DIGITAL CONSTRUCTION ERP SYSTEM": "ዲጂታል ኮንስትራክሽን ERP ሲስተም",
  "Formwork Management": "አሉሚኒየም ፎርምወርክ ቁጥጥር",
  "Workers Present": "የመጡ ሰራተኞች",
  "Absent": "ያልመጡ",
  "Late": "የዘገዩ",
  "Leave": "ፈቃድ ላይ",
  "Active Zones": "ንቁ ዞኖች",
  "Delayed Zones": "የዘገዩ ዞኖች",
  "Overall Progress": "አጠቃላይ ሂደት",
  "Today's Completed": "ዛሬ ያለቁ ዞኖች",
  "Safety Score": "የደህንነት ውጤት",
  "Quality Score": "የጥራት ውጤት",
  "Top Performing Workers": "ከፍተኛ አፈጻጸም ሰራተኞች",
  "Top Performing Teams": "ከፍተኛ አፈጻጸም ቡድኖች",

  // Attendance Panel
  "Worker ID": "የሰራተኛ መለያ",
  "Worker Name": "የሰራተኛ ስም",
  "Department": "የስራ ክፍል",
  "Trade": "ሙያ",
  "Company": "ኩባንያ",
  "Check In": "መግቢያ",
  "Check Out": "መውጫ",
  "Working Hours": "የስራ ሰዓታት",
  "Overtime": "ትርፍ ሰዓት",
  "Status": "ሁኔታ",
  "Method": "የመመዝገቢያ መንገድ",
  "Simulate Attendance Tap": "ምናባዊ መገኘት መመዝገቢያ",
  "Select Worker": "ሰራተኛ ይምረጡ",
  "Select Attendance Method": "የመመዝገቢያ መንገድ ይምረጡ",
  "Simulate Scan": "ፍተሻውን አስመስል",
  "Camera Frame (Face/QR)": "የካሜራ እይታ (ፊት/ኪውአር)",
  "Scan successful!": "ፍተሻው ተሳክቷል!",
  "Register Attendance": "መገኘትን ይመዝግቡ",

  // Planning Scheduler
  "Project Planner & Scheduler": "የፕሮጀክት እቅድና መርሃ ግብር",
  "Enter Parameters": "መለኪያዎችን ያስገቡ",
  "Project Start Date": "ፕሮጀክት የሚጀምርበት ቀን",
  "Number of Floors": "የፎቆች ብዛት",
  "Zones per Floor": "በአንድ ፎቅ ያሉ ዞኖች",
  "Target Days per Zone": "ለአንድ ዞን የሚፈቀድ ቀን",
  "Generate Construction Schedule": "የግንባታ መርሃ ግብር አውጣ",
  "Expected Finish Date": "የሚጠናቀቅበት ቀን",
  "Delayed Days": "የዘገዩ ቀናት",
  "Remaining Days": "የቀሩ ቀናት",
  "Zone Schedule Table": "የዞን መርሃ ግብር ሰንጠረዥ",

  // Daily Progress
  "Engineer Progress Log": "የኢንጅነር የቀን ስራ ሪፖርት",
  "Record Daily Formwork Progress": "የቀን የአሉሚኒየም ፎርምወርክ ስራ ይመዝግቡ",
  "Building & Block": "ህንፃ እና ብሎክ",
  "Floor & Zone": "ፎቅ እና ዞን",
  "Installed Panels": "የተገጠሙ ፓነሎች",
  "Removed Panels": "የተነሱ ፓነሎች",
  "Remaining Panels": "የቀሩ ፓነሎች",
  "Concrete Ready for Pouring": "ኮንክሪት ለመቅዳት ዝግጁ ነው",
  "Inspection Status": "የፍተሻ ሁኔታ",
  "Comments": "አስተያየቶች",
  "Log Daily Progress": "የቀን ስራውን መዝግብ",

  // Safety & Quality
  "Toolbox Meeting Logs": "የቶልቦክስ ስብሰባ መዝገብ",
  "PPE Defect Count": "የደህንነት እቃዎች ጉድለት",
  "Near Misses": "ለጥቂት የተረፉ አደጋዎች",
  "Unsafe Acts": "አደገኛ ድርጊቶች",
  "Unsafe Conditions": "አደገኛ ሁኔታዎች",
  "Quality Snag List": "የጥራት ጉድለቶች ዝርዝር",
  "Add Quality Snag": "አዲስ የጥራት ጉድለት ጨምር",
  "Defect Type": "የጉድለት አይነት",
  "Repair Status": "የጥገና ሁኔታ",

  // AI predictions
  "Predictive Intelligence Analytics": "አይአይ ትንበያ እና ትንተና",
  "Run AI Predictive Engine": "የአይአይ ትንበያ ፕሮግራም አስጀምር",
  "Predict Completion": "የማጠናቀቂያ ቀን ትንበያ",
  "Suggest Manpower Allocation": "የሰራተኞች ድልድል አስተያየት",
  "Overtime & Overload Risk": "የትርፍ ሰዓትና ጫና ስጋት",
  "Generate Management Report": "የአስተዳደር ሪፖርት አውጣ",
  "Loading AI Analysis...": "የአይአይ ትንበያ በመጫን ላይ...",

  // Language & Role Selector
  "Select Role": "የስራ ሚና ይምረጡ",
  "Select Language": "ቋንቋ ይምረጡ",
  "English": "እንግሊዘኛ",
  "Amharic": "አማርኛ",
  "Save": "አስቀምጥ",
  "Close": "ዝጋ"
};

export const initialFormworkPanels: AluminumFormworkPanel[] = [];

export const initialMovementLogs: PanelMovementLog[] = [];

export const initialDamageReports: PanelDamageReport[] = [];

export const initialRepairRecords: PanelRepairRecord[] = [];

export const initialShipments: OverseasShipment[] = [];

export const initialCustomsRecords: CustomsRecord[] = [];

export const initialDispatchTransfers: DispatchTransfer[] = [];

export const initialSiteReceivingReports: SiteReceivingReport[] = [];

export const initialInventoryAudits: InventoryAuditRecord[] = [];

export const initialRegisteredSites: RegisteredSite[] = [];

export const initialWarehouses: RegisteredWarehouse[] = [];

export const initialPayrollRecords: PayrollRecord[] = [];



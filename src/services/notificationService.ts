import { EnterpriseNotification, NotificationCategory, NotificationPriority, NotificationStatus, UserRole } from "../types";
import { canAccessFinanceErp } from "../config/financeAccess";
import { isTemporarilyDisabled } from "../config/features";

const STORAGE_KEY_NOTIFICATIONS = "buildsync_enterprise_notifications";
const STORAGE_KEY_SETTINGS = "buildsync_notification_settings";
const STORAGE_KEY_READ_IDS = "buildsync_read_notification_ids";

export interface NotificationUserContext {
  role?: UserRole | string;
  uid?: string;
  projectName?: string;
}

const CANONICAL_ROLE_ALIASES: Array<{ canonical: string; aliases: string[] }> = [
  { canonical: UserRole.SUPER_ADMIN, aliases: [UserRole.SUPER_ADMIN, "Super Admin", "super_admin", "Admin", "admin", "System Admin"] },
  { canonical: UserRole.DIRECTOR, aliases: [UserRole.DIRECTOR, "Director", "director", "Directory", "directory"] },
  { canonical: UserRole.HEAD_OFFICE, aliases: [UserRole.HEAD_OFFICE, "Head Office", "Head Office Manager", "head_office"] },
  { canonical: UserRole.PROJECT_MANAGER, aliases: [UserRole.PROJECT_MANAGER, "Project Manager", "project_manager", "Project Head"] },
  { canonical: UserRole.SECTION_HEAD, aliases: [UserRole.SECTION_HEAD, "Section Head", "section_head"] },
  { canonical: UserRole.OPERATION_MANAGER, aliases: [UserRole.OPERATION_MANAGER, "Operation Manager", "operation_manager"] },
  { canonical: UserRole.OFFICE_MANAGER, aliases: [UserRole.OFFICE_MANAGER, "Office Manager", "Office Manager Engineer", "office_manager"] },
  { canonical: UserRole.OFFICE_AND_TECHNICAL_ENGINEERING, aliases: [UserRole.OFFICE_AND_TECHNICAL_ENGINEERING, "Office & Technical Engineering"] },
  { canonical: UserRole.FINANCE_MANAGER, aliases: [UserRole.FINANCE_MANAGER, "Finance Manager", "finance_manager"] },
  { canonical: UserRole.ACCOUNTANT, aliases: [UserRole.ACCOUNTANT, "Accountant", "accountant"] },
  { canonical: UserRole.AUDITOR, aliases: [UserRole.AUDITOR, "Auditor", "auditor"] },
  { canonical: UserRole.HR_MANAGER, aliases: [UserRole.HR_MANAGER, "HR Manager", "hr_manager"] },
  { canonical: UserRole.HR, aliases: [UserRole.HR, "HR", "hr"] },
  { canonical: UserRole.WAREHOUSE_MANAGER, aliases: [UserRole.WAREHOUSE_MANAGER, "Warehouse Manager", "warehouse_manager"] },
  { canonical: UserRole.SITE_MANAGER, aliases: [UserRole.SITE_MANAGER, "Site Manager", "site_manager", "Store Owner", "Site Store Owner", "site_store_owner", "store_owner"] },
  { canonical: UserRole.STORE_MANAGER, aliases: [UserRole.STORE_MANAGER, "Store Manager", "store_manager"] },
  { canonical: UserRole.SITE_ENGINEER, aliases: [UserRole.SITE_ENGINEER, "Site Engineer", "site_engineer"] },
  { canonical: UserRole.SURVEYOR, aliases: [UserRole.SURVEYOR, "Surveyor", "surveyor"] },
  { canonical: UserRole.HSE_OFFICER, aliases: [UserRole.HSE_OFFICER, "HSE Officer", "Safety Officer", "hse_officer"] },
  { canonical: UserRole.SUPERVISOR, aliases: [UserRole.SUPERVISOR, "Supervisor", "supervisor"] },
  { canonical: UserRole.TIME_KEEPER, aliases: [UserRole.TIME_KEEPER, "Time Keeper", "time_keeper"] },
  { canonical: UserRole.TEAM_LEADER, aliases: [UserRole.TEAM_LEADER, "Team Leader", "team_leader"] },
  { canonical: UserRole.GANG_CHIEF, aliases: [UserRole.GANG_CHIEF, "Gang Chief", "gang_chief"] },
  { canonical: UserRole.ASSEMBLER, aliases: [UserRole.ASSEMBLER, "Assembler", "assembler"] },
  { canonical: UserRole.MATERIAL_HANDLING, aliases: [UserRole.MATERIAL_HANDLING, "Material Handling", "material_handler"] },
  { canonical: UserRole.DRIVER, aliases: [UserRole.DRIVER, "Driver", "driver"] },
  { canonical: UserRole.GATE_SECURITY_OFFICER, aliases: [UserRole.GATE_SECURITY_OFFICER, "Gate Security Officer", "Security Officer", "gate_security"] },
  { canonical: UserRole.PROCUREMENT_OFFICER, aliases: [UserRole.PROCUREMENT_OFFICER, "Procurement Officer", "procurement_officer"] },
  { canonical: UserRole.EVALUATION_COMMITTEE, aliases: [UserRole.EVALUATION_COMMITTEE, "Evaluation Committee", "evaluation_committee"] },
  { canonical: UserRole.QR_CODE_SCANNER, aliases: [UserRole.QR_CODE_SCANNER, "QR Code Scanner", "qr_code_scanner", "QR Scanner"] },
  { canonical: UserRole.SYSTEM_OPERATOR, aliases: [UserRole.SYSTEM_OPERATOR, "System Operator", "system_operator"] },
  { canonical: UserRole.WORKER, aliases: [UserRole.WORKER, "Worker", "worker"] },
  { canonical: UserRole.EMPLOYEE, aliases: [UserRole.EMPLOYEE, "Employee", "employee"] },
  { canonical: "Pending", aliases: ["Pending", "pending"] }
];

export function normalizeNotificationRole(role?: UserRole | string): string {
  if (!role) return "";
  const cleaned = String(role).trim();
  if (!cleaned) return "";
  const lowered = cleaned.toLowerCase().replace(/_/g, " ").replace(/\s+/g, " ");
  for (const group of CANONICAL_ROLE_ALIASES) {
    if (
      group.aliases.some(
        (alias) => alias.toLowerCase().replace(/_/g, " ").replace(/\s+/g, " ") === lowered
      )
    ) {
      return group.canonical;
    }
  }
  return cleaned;
}

export function getRoleMatchAliases(role?: UserRole | string): string[] {
  const canonical = normalizeNotificationRole(role);
  if (!canonical) return [];
  const group = CANONICAL_ROLE_ALIASES.find((g) => g.canonical === canonical);
  if (group) {
    return Array.from(new Set(group.aliases)).slice(0, 10);
  }
  const raw = String(role || "").trim();
  return Array.from(new Set([canonical, raw].filter(Boolean))).slice(0, 10);
}

// Realistic seed notifications across all 31 Categories
const SEED_NOTIFICATIONS: EnterpriseNotification[] = [
  // 1. Attendance
  {
    id: "NOTIF-ATT-01",
    title: "Biometric Attendance Anomaly Detected",
    titleAm: "የባዮሜትሪክ መገኘት ያልተለመደ ምልክት ታይቷል",
    description: "4 Workers in Gang Chief Tekle's crew logged in via GPS Geofence outside the designated Zone 1 boundary.",
    descriptionAm: "በቡድን መሪ ተክለ ሥር ያሉ 4 ሠራተኞች ከተመደበላቸው ዞን 1 ውጭ በጂፒኤስ ተመዝግበዋል።",
    category: "Attendance Notifications",
    priority: "High",
    status: "Unread",
    projectName: "Addis Ababa Tower Block A",
    siteName: "Bole Main Site",
    building: "Tower A",
    floor: "3rd Floor (+10.8m)",
    zone: "Zone 1 Core",
    sender: "AI Biometric Engine",
    senderRole: "System AI",
    receiver: "Time Keeper / Site Engineer",
    targetRoles: [UserRole.SUPER_ADMIN, UserRole.HEAD_OFFICE, UserRole.PROJECT_MANAGER, UserRole.TIME_KEEPER, UserRole.SUPERVISOR],
    date: "2026-07-23",
    time: "07:15 AM",
    timestamp: Date.now() - 3600000 * 2,
    isAiGenerated: true,
    aiConfidence: 0.94,
    deliveryChannels: { inApp: true, push: true, email: false, sms: true },
    actionTab: "attendance"
  },

  // 2. Warehouse
  {
    id: "NOTIF-WH-01",
    title: "Critical Low Warehouse Stock - Rebar 16mm",
    titleAm: "የዋና ዕቃ ግምጃ ቤት ዝቅተኛ ብረት ስቶክ ማስጠንቀቂያ",
    description: "Deformed Rebar Ø16mm inventory dropped below safety threshold (Current: 4.2 Tons, Min: 10.0 Tons).",
    descriptionAm: "የባለ 16 ሚሜ የብረት ዘንግ ክምችት ከዝቅተኛው ወሰን በታች ወርዷል (አሁን ያለው፡ 4.2 ቶን)።",
    category: "Warehouse Notifications",
    priority: "Critical",
    status: "Unread",
    projectName: "Addis Ababa Tower Block A",
    siteName: "Central Logistics Yard",
    building: "Warehouse B",
    sender: "Warehouse ERP System",
    senderRole: "Warehouse Manager",
    receiver: "Procurement & Store Managers",
    targetRoles: [UserRole.SUPER_ADMIN, UserRole.DIRECTOR, UserRole.HEAD_OFFICE, UserRole.PROJECT_MANAGER, UserRole.WAREHOUSE_MANAGER, UserRole.SITE_MANAGER, UserRole.STORE_MANAGER],
    date: "2026-07-23",
    time: "06:45 AM",
    timestamp: Date.now() - 3600000 * 3,
    isAiGenerated: true,
    aiConfidence: 0.98,
    deliveryChannels: { inApp: true, push: true, email: true, sms: true },
    actionTab: "warehouseSiteStore"
  },

  // 3. Site Store
  {
    id: "NOTIF-STO-01",
    title: "Site Store Panel Issue Request Approved",
    titleAm: "የሳይት ስቶር የፎርምወርክ ፓነል ወጪ ጥያቄ ጸደቀ",
    description: "Site Manager approved material issue ticket #STORE-882 for 45 aluminum wall panels to Zone 2.",
    descriptionAm: "የሳይት ሥራ አስኪያጅ ቁጥር #STORE-882 የ45 አሉሚኒየም ግድግዳ ፓነሎች ወጪ እንዲደረግ አጽድቀዋል።",
    category: "Site Store Notifications",
    priority: "Medium",
    status: "Read",
    projectName: "Addis Ababa Tower Block A",
    siteName: "Bole Main Site",
    building: "Tower A",
    floor: "2nd Floor (+7.2m)",
    zone: "Zone 2 North",
    sender: "Alemayehu T. (Site Manager)",
    senderRole: "Site Manager",
    receiver: "Site Engineers & Gang Chiefs",
    targetRoles: [UserRole.SUPER_ADMIN, UserRole.PROJECT_MANAGER, UserRole.SITE_ENGINEER, UserRole.SITE_MANAGER, UserRole.STORE_MANAGER, UserRole.GANG_CHIEF],
    date: "2026-07-22",
    time: "04:30 PM",
    timestamp: Date.now() - 3600000 * 15,
    deliveryChannels: { inApp: true, push: true, email: false, sms: false },
    actionTab: "warehouseSiteStore"
  },

  // 4. Material Request
  {
    id: "NOTIF-REQ-01",
    title: "Urgent Material Requisition #MR-2026-104",
    titleAm: "አስቸኳይ የቁሳቁስ መጠየቂያ #MR-2026-104",
    description: "Site Engineer submitted requisition for 200 bags of C42.5 PPC Cement for tomorrow morning's slab pour.",
    descriptionAm: "ሳይት ኢንጅነሩ ለነገ ጠዋት ስላብ ማፍሰስ 200 ቦርሳ ሲሚንቶ አጣዳፊ ጥያቄ አቅርበዋል።",
    category: "Material Request Notifications",
    priority: "High",
    status: "Unread",
    projectName: "Commercial Podium Plaza B",
    siteName: "Kazanchis Site",
    building: "Podium Plaza",
    floor: "Ground Floor",
    sender: "Ermias K. (Site Engineer)",
    senderRole: "Site Engineer",
    receiver: "Project Manager & Warehouse",
    targetRoles: [UserRole.SUPER_ADMIN, UserRole.PROJECT_MANAGER, UserRole.WAREHOUSE_MANAGER],
    date: "2026-07-23",
    time: "08:10 AM",
    timestamp: Date.now() - 3600000 * 0.5,
    deliveryChannels: { inApp: true, push: true, email: true, sms: false },
    actionTab: "enterpriseErp"
  },

  // 5. Material Approval
  {
    id: "NOTIF-MAP-01",
    title: "Material Purchase Order #PO-902 Approved",
    titleAm: "የቁሳቁስ ግዢ ትዕዛዝ #PO-902 ጸድቋል",
    description: "Head Office Finance approved ETB 1,450,000 budget for pre-mix concrete dispatch.",
    descriptionAm: "የዋና መሥሪያ ቤት ፋይናንስ 1,450,000 ብር ለሬዲሚክስ ኮንክሪት ትዕዛዝ አጽድቋል።",
    category: "Material Approval Notifications",
    priority: "Medium",
    status: "Acknowledged",
    projectName: "Addis Ababa Tower Block A",
    siteName: "Bole Main Site",
    sender: "Head Office Finance Dept",
    senderRole: "Finance Manager",
    receiver: "Project Manager & Finance",
    targetRoles: [UserRole.SUPER_ADMIN, UserRole.DIRECTOR, UserRole.HEAD_OFFICE, UserRole.FINANCE_MANAGER, UserRole.PROJECT_MANAGER],
    date: "2026-07-22",
    time: "11:20 AM",
    timestamp: Date.now() - 3600000 * 20,
    deliveryChannels: { inApp: true, push: false, email: true, sms: false },
    actionTab: "financeErp"
  },

  // 6. Material Transfer
  {
    id: "NOTIF-TRF-01",
    title: "Inter-Site Material Transfer Dispatched",
    titleAm: "በሳይቶች መካከል የሚደረግ የቁሳቁስ ዝውውር ተላከ",
    description: "Truck #ET-3-8812 loaded with 120 Pin & Wedge boxes en route from Bole Site to Kazanchis Site.",
    descriptionAm: "ተሽከርካሪ ቁጥር #ET-3-8812 የፒንና ዌጅ ሳጥኖችን ጭኖ ከቦሌ ወደ ካዛንቺስ ሳይት በመጓዝ ላይ ነው።",
    category: "Material Transfer Notifications",
    priority: "Low",
    status: "Read",
    projectName: "Commercial Podium Plaza B",
    siteName: "Kazanchis Site",
    sender: "Logistics Dispatch Center",
    senderRole: "Warehouse Manager",
    receiver: "Site Manager, Store Manager & Driver",
    targetRoles: [UserRole.SUPER_ADMIN, UserRole.WAREHOUSE_MANAGER, UserRole.SITE_MANAGER, UserRole.STORE_MANAGER, UserRole.DRIVER],
    date: "2026-07-22",
    time: "02:15 PM",
    timestamp: Date.now() - 3600000 * 18,
    deliveryChannels: { inApp: true, push: true, email: false, sms: false },
    actionTab: "warehouseSiteStore"
  },

  // 7. Material Return
  {
    id: "NOTIF-RET-01",
    title: "Damaged Formwork Panel Return Logged",
    titleAm: "የተበላሹ ፎርምወርክ ፓነሎች መመለሻ ተመዝግቧል",
    description: "8 Bent Aluminum Wall Panels returned to Store from 1st Floor pour site for maintenance refurbishment.",
    descriptionAm: "8 የታጠፉ የአሉሚኒየም ግድግዳ ፓነሎች ከፎቅ 1 ወደ ስቶር ለጥገና ተመልሰዋል።",
    category: "Material Return Notifications",
    priority: "Medium",
    status: "Unread",
    projectName: "Addis Ababa Tower Block A",
    siteName: "Bole Main Site",
    building: "Tower A",
    floor: "1st Floor (+3.6m)",
    sender: "Site Inspection Team",
    senderRole: "Site Engineer",
    receiver: "Site Manager, Store Manager & Formwork Team",
    targetRoles: [UserRole.SUPER_ADMIN, UserRole.DIRECTOR, UserRole.PROJECT_MANAGER, UserRole.SITE_MANAGER, UserRole.STORE_MANAGER, UserRole.ASSEMBLER],
    date: "2026-07-23",
    time: "07:50 AM",
    timestamp: Date.now() - 3600000 * 1,
    deliveryChannels: { inApp: true, push: false, email: false, sms: false },
    actionTab: "formworkManagement"
  },

  // 8. Aluminum Formwork Panel Tracking
  {
    id: "NOTIF-ALU-01",
    title: "AI Missing Panel Alert - 12 Panels Unaccounted",
    titleAm: "የአርቴፊሻል ኢንቴሊጀንስ የጠፉ ፓነሎች ማስጠንቀቂያ - 12 ፓነሎች አልተገኙም",
    description: "AI QR Scanner flagged 12 aluminum deck panels missing during striking cycle on Floor 2, Zone 1.",
    descriptionAm: "ኤአይ ስካነር በፎቅ 2 ዞን 1 ፎርምወርክ ሲነሳ 12 የደብረ ፓነሎች መጎደላቸውን አሳይቷል።",
    category: "Aluminum Formwork Panel Tracking Notifications",
    priority: "Critical",
    status: "Unread",
    projectName: "Addis Ababa Tower Block A",
    siteName: "Bole Main Site",
    building: "Tower A",
    floor: "2nd Floor (+7.2m)",
    zone: "Zone 1 Lift Shaft",
    sender: "BuildSync AI Panel Vision",
    senderRole: "System AI",
    receiver: "Site Engineer & Formwork Assemblers",
    targetRoles: [UserRole.SUPER_ADMIN, UserRole.DIRECTOR, UserRole.PROJECT_MANAGER, UserRole.SITE_ENGINEER, UserRole.SITE_MANAGER, UserRole.STORE_MANAGER, UserRole.ASSEMBLER, UserRole.TEAM_LEADER],
    date: "2026-07-23",
    time: "08:00 AM",
    timestamp: Date.now() - 3600000 * 0.8,
    isAiGenerated: true,
    aiConfidence: 0.96,
    deliveryChannels: { inApp: true, push: true, email: true, sms: true },
    actionTab: "formworkManagement"
  },

  // 9. Procurement
  {
    id: "NOTIF-PRO-01",
    title: "Vendor Quotations Ready for Review - Formwork Accessories",
    titleAm: "የአቅራቢዎች ዋጋ ዝርዝር ለግምገማ ዝግጁ ነው",
    description: "Received 3 competitive bids for high-tensile wall tie rods from Lianxin & Local Suppliers.",
    descriptionAm: "ለዋል ታይሮዶች ከ3 አቅራቢዎች የቀረቡ የዋጋ ሰነዶች ለግምገማ ደርሰዋል።",
    category: "Procurement Notifications",
    priority: "Medium",
    status: "Read",
    projectName: "Addis Ababa Tower Block A",
    sender: "Procurement Portal",
    senderRole: "Head Office",
    receiver: "Head Office & Finance",
    targetRoles: [UserRole.SUPER_ADMIN, UserRole.DIRECTOR, UserRole.HEAD_OFFICE, UserRole.FINANCE_MANAGER],
    date: "2026-07-21",
    time: "03:40 PM",
    timestamp: Date.now() - 3600000 * 40,
    deliveryChannels: { inApp: true, push: false, email: true, sms: false },
    actionTab: "enterpriseErp"
  },

  // 10. Purchase Order
  {
    id: "NOTIF-PO-01",
    title: "PO #PO-2026-880 Dispatched to Supplier",
    titleAm: "የግዢ ትዕዛዝ #PO-2026-880 ለአቅራቢው ተላከ",
    description: "Purchase Order for 50 Tons PPC Cement dispatched to Mugher Cement Factory with delivery SLA Friday.",
    descriptionAm: "የ50 ቶን ሲሚንቶ ግዢ ትዕዛዝ ለሙገር ሲሚንቶ ፋብሪካ በይፋ ተላከ።",
    category: "Purchase Order Notifications",
    priority: "Low",
    status: "Acknowledged",
    projectName: "Commercial Podium Plaza B",
    sender: "Procurement Dept",
    senderRole: "Head Office",
    receiver: "Warehouse & Site Managers",
    targetRoles: [UserRole.SUPER_ADMIN, UserRole.WAREHOUSE_MANAGER, UserRole.SITE_MANAGER, UserRole.STORE_MANAGER],
    date: "2026-07-22",
    time: "10:15 AM",
    timestamp: Date.now() - 3600000 * 22,
    deliveryChannels: { inApp: true, push: false, email: true, sms: false },
    actionTab: "enterpriseErp"
  },

  // 11. Delivery
  {
    id: "NOTIF-DEL-01",
    title: "AI Alert - Delivery Delayed: Pre-Mix Concrete Truck",
    titleAm: "የኤአይ ማስጠንቀቂያ - የሬዲሚክስ ኮንክሪት መኪና መዘግየት",
    description: "Transit GPS indicates Truck #ET-3-1029 delayed in traffic for 45 mins. Concrete slump degradation risk!",
    descriptionAm: "የተሽከርካሪ ጂፒኤስ የኮንክሪት መኪናው በትራፊክ ምክንያት በ45 ደቂቃ መዘግየቱን አሳይቷል። የኮንክሪት ጥራት ስጋት!",
    category: "Delivery Notifications",
    priority: "High",
    status: "Unread",
    projectName: "Addis Ababa Tower Block A",
    siteName: "Bole Main Site",
    sender: "BuildSync Logistics AI",
    senderRole: "System AI",
    receiver: "Site Engineer & Inspector",
    targetRoles: [UserRole.SUPER_ADMIN, UserRole.PROJECT_MANAGER, UserRole.SITE_ENGINEER, UserRole.DRIVER],
    date: "2026-07-23",
    time: "08:12 AM",
    timestamp: Date.now() - 3600000 * 0.2,
    isAiGenerated: true,
    aiConfidence: 0.92,
    deliveryChannels: { inApp: true, push: true, email: false, sms: true },
    actionTab: "enterpriseErp"
  },

  // 12. Finance
  {
    id: "NOTIF-FIN-01",
    title: "Subcontractor IPC #4 Milestone Payment Due",
    titleAm: "የንዑስ ተራዳኢ ክፍያ ሰርተፊኬት #4 ጊዜ ደረሰ",
    description: "Tekle Structural Firm submitted Interim Payment Certificate for ETB 2,850,000 for slab completion.",
    descriptionAm: "ተክለ መዋቅር ድርጅት የ2,850,000 ብር የክፍያ ጥያቄ ሰነድ አቅርቧል።",
    category: "Finance Notifications",
    priority: "High",
    status: "Unread",
    projectName: "Addis Ababa Tower Block A",
    sender: "Subcontractor Management Portal",
    senderRole: "Finance Manager",
    receiver: "Finance Manager & Project Manager",
    targetRoles: [UserRole.SUPER_ADMIN, UserRole.DIRECTOR, UserRole.HEAD_OFFICE, UserRole.FINANCE_MANAGER, UserRole.PROJECT_MANAGER, UserRole.AUDITOR],
    date: "2026-07-23",
    time: "07:00 AM",
    timestamp: Date.now() - 3600000 * 2.5,
    deliveryChannels: { inApp: true, push: true, email: true, sms: false },
    actionTab: "financeErp"
  },

  // 13. Payroll
  {
    id: "NOTIF-PAY-01",
    title: "Weekly Daily Labourer Payroll Disbursement Ready",
    titleAm: "የሳምንታዊ ዕለታዊ ሠራተኞች ደመወዝ ክፍያ ዝግጁ ነው",
    description: "Payroll breakdown generated for 142 site workers (Total: ETB 385,400) awaiting PM digital signature.",
    descriptionAm: "ለ142 የሳይት ሠራተኞች የ385,400 ብር የሳምንት ክፍያ ሰነድ የፕሮጀክት ማናጀሩን ፊርማ በመጠበቅ ላይ ነው።",
    category: "Payroll Notifications",
    priority: "High",
    status: "Unread",
    projectName: "Addis Ababa Tower Block A",
    sender: "Time Keeper & HR Dept",
    senderRole: "Time Keeper",
    receiver: "Project Manager & Finance",
    targetRoles: [UserRole.SUPER_ADMIN, UserRole.DIRECTOR, UserRole.HEAD_OFFICE, UserRole.FINANCE_MANAGER, UserRole.PROJECT_MANAGER, UserRole.HR_MANAGER, UserRole.HR, UserRole.TIME_KEEPER],
    date: "2026-07-23",
    time: "06:30 AM",
    timestamp: Date.now() - 3600000 * 3.5,
    deliveryChannels: { inApp: true, push: true, email: true, sms: false },
    actionTab: "financeErp"
  },

  // 14. Budget
  {
    id: "NOTIF-BUD-01",
    title: "AI Budget Variance Alert - Structural Formwork Overrun",
    titleAm: "የኤአይ የበጀት ልዩነት ማስጠንቀቂያ - የፎርምወርክ ወጪ መጨመር",
    description: "Actual formwork labor and accessories spend exceeded EVM baseline by 8.4% for Month of July.",
    descriptionAm: "የፎርምወርክ ሥራዎች የወጣላቸው ወጪ ከታቀደው በጀት በ8.4% በልጧል።",
    category: "Budget Notifications",
    priority: "High",
    status: "Unread",
    projectName: "Addis Ababa Tower Block A",
    sender: "BuildSync Financial AI Engine",
    senderRole: "System AI",
    receiver: "Head Office & Finance Manager",
    targetRoles: [UserRole.SUPER_ADMIN, UserRole.DIRECTOR, UserRole.HEAD_OFFICE, UserRole.FINANCE_MANAGER, UserRole.PROJECT_MANAGER, UserRole.AUDITOR],
    date: "2026-07-22",
    time: "09:00 PM",
    timestamp: Date.now() - 3600000 * 11,
    isAiGenerated: true,
    aiConfidence: 0.95,
    deliveryChannels: { inApp: true, push: true, email: true, sms: false },
    actionTab: "financeErp"
  },

  // 15. Project Progress
  {
    id: "NOTIF-PRG-01",
    title: "Milestone Achieved: 2nd Floor Slab Pour Complete",
    titleAm: "ታላቅ ስኬት፡ የ2ኛ ፎቅ ስላብ ማፍሰስ ተጠናቋል",
    description: "Concrete pour for 420m² slab achieved 100% completion in 7.5 hours with zero safety incidents.",
    descriptionAm: "420 ካሬ ሜትር ስላብ ማፍሰስ ያለ ምንም አደጋ በ7.5 ሰዓታት ውስጥ ሙሉ በሙሉ ተጠናቋል።",
    category: "Project Progress Notifications",
    priority: "Low",
    status: "Read",
    projectName: "Addis Ababa Tower Block A",
    siteName: "Bole Main Site",
    building: "Tower A",
    floor: "2nd Floor (+7.2m)",
    sender: "Mulugeta B. (Project Manager)",
    senderRole: "Project Manager",
    receiver: "All Project Stakeholders",
    targetRoles: [UserRole.SUPER_ADMIN, UserRole.DIRECTOR, UserRole.HEAD_OFFICE, UserRole.PROJECT_MANAGER, UserRole.SITE_ENGINEER],
    date: "2026-07-22",
    time: "06:00 PM",
    timestamp: Date.now() - 3600000 * 14,
    deliveryChannels: { inApp: true, push: true, email: true, sms: false },
    actionTab: "progress"
  },

  // 16. Daily Report
  {
    id: "NOTIF-REP-01",
    title: "Daily Site Log Submitted for Approval",
    titleAm: "የዕለቱ የሳይት ውሎ ሪፖርት ማረጋገጫ ተላከ",
    description: "Site Supervisor submitted Daily Activity Report #DAR-2026-0722 covering manpower and equipment hours.",
    descriptionAm: "የሳይት ሱፐርቫይዘሩ የዕለቱን የሥራና የሰው ኃይል ውሎ ሪፖርት አቅርበዋል።",
    category: "Daily Report Notifications",
    priority: "Medium",
    status: "Read",
    projectName: "Commercial Podium Plaza B",
    sender: "Tadesse W. (Supervisor)",
    senderRole: "Supervisor",
    receiver: "Project Manager & Section Head",
    targetRoles: [UserRole.SUPER_ADMIN, UserRole.PROJECT_MANAGER, UserRole.SECTION_HEAD, UserRole.SUPERVISOR, UserRole.SITE_ENGINEER],
    date: "2026-07-22",
    time: "05:30 PM",
    timestamp: Date.now() - 3600000 * 15,
    deliveryChannels: { inApp: true, push: false, email: false, sms: false },
    actionTab: "progress"
  },

  // 17. QA/QC
  {
    id: "NOTIF-QA-01",
    title: "Concrete Cube Compressive Test Result Passed (C30)",
    titleAm: "የኮንክሪት ኩብ የ28 ቀን ጥንካሬ ፍተሻ ውጤት አለፈ (C30)",
    description: "28-day crushing test achieved 34.2 MPa (Required: 30.0 MPa). Conforms to ES EN 206 standards.",
    descriptionAm: "የ28 ቀን የኮንክሪት ጥንካሬ ፍተሻ 34.2 ሜጋፓስካል በመስጠት መስፈርቱን አሟልቷል።",
    category: "QA/QC Notifications",
    priority: "Low",
    status: "Acknowledged",
    projectName: "Addis Ababa Tower Block A",
    sender: "Materials Testing Lab",
    senderRole: "Site Engineer",
    receiver: "Engineers & Inspectors",
    targetRoles: [UserRole.SUPER_ADMIN, UserRole.PROJECT_MANAGER, UserRole.SITE_ENGINEER],
    date: "2026-07-21",
    time: "11:00 AM",
    timestamp: Date.now() - 3600000 * 45,
    deliveryChannels: { inApp: true, push: false, email: true, sms: false },
    actionTab: "safetyQuality"
  },

  // 18. NCR
  {
    id: "NOTIF-NCR-01",
    title: "Non-Conformance Report #NCR-2026-012 Issued",
    titleAm: "የጥራት ጉድለት ሪፖርት #NCR-2026-012 ተፃፈ",
    description: "Consultant issued NCR for honeycombing surface on Shear Wall SW-04 between Axis 3 and 4.",
    descriptionAm: "ኮንሰልታንቱ በግድግዳ SW-04 ላይ የታየውን የኮንክሪት ክፍተት ምክንያት የNCR ሪፖርት አውጥተዋል።",
    category: "NCR Notifications",
    priority: "High",
    status: "Unread",
    projectName: "Addis Ababa Tower Block A",
    building: "Tower A",
    floor: "1st Floor (+3.6m)",
    zone: "Zone 1 Core Wall",
    sender: "Quality Lead",
    senderRole: "Site Engineer",
    receiver: "Project Manager & Quality Lead",
    targetRoles: [UserRole.SUPER_ADMIN, UserRole.PROJECT_MANAGER, UserRole.SITE_ENGINEER],
    date: "2026-07-23",
    time: "07:30 AM",
    timestamp: Date.now() - 3600000 * 1.8,
    deliveryChannels: { inApp: true, push: true, email: true, sms: true },
    actionTab: "safetyQuality"
  },

  // 19. HSE
  {
    id: "NOTIF-HSE-01",
    title: "Site Safety Incident Rate Zero Milestone",
    titleAm: "የሳይት ደህንነት አደጋ አልባ የ100 ቀናት ስኬት",
    description: "Bole Site completed 100 consecutive days with zero lost-time injuries (LTI).",
    descriptionAm: "የቦሌ ሳይት ያለ ምንም ከባድ የሥራ አደጋ 100 ተከታታይ ቀናትን አጠናቋል።",
    category: "HSE Notifications",
    priority: "Low",
    status: "Read",
    projectName: "Addis Ababa Tower Block A",
    sender: "HSE Safety Department",
    senderRole: "HSE Officer",
    receiver: "All Site Staff",
    targetRoles: [UserRole.SUPER_ADMIN, UserRole.PROJECT_MANAGER, UserRole.HSE_OFFICER, UserRole.SUPERVISOR, UserRole.TEAM_LEADER],
    date: "2026-07-20",
    time: "09:00 AM",
    timestamp: Date.now() - 3600000 * 70,
    deliveryChannels: { inApp: true, push: false, email: false, sms: false },
    actionTab: "safetyQuality"
  },

  // 20. Toolbox Meeting
  {
    id: "NOTIF-TBX-01",
    title: "Mandatory Morning Safety Toolbox Talk Scheduled",
    titleAm: "የግዴታ የጠዋት ደህንነት ውይይት ማስታወቂያ",
    description: "Topic: Working at Heights & Full Body Harness Hooking Compliance at 07:30 AM in Zone 1 Assembly.",
    descriptionAm: "ርዕስ፡ በከፍታ ቦታዎች ላይ መሥራትና የደህንነት ገመድ አጠቃቀም። ከጠዋቱ 1:30 በዞን 1።",
    category: "Toolbox Meeting Notifications",
    priority: "Medium",
    status: "Acknowledged",
    projectName: "Addis Ababa Tower Block A",
    siteName: "Bole Main Site",
    sender: "HSE Officer Girma",
    senderRole: "HSE Officer",
    receiver: "Gang Chiefs & Subcontractor Crews",
    targetRoles: [UserRole.SUPER_ADMIN, UserRole.HSE_OFFICER, UserRole.SUPERVISOR, UserRole.TEAM_LEADER, UserRole.GANG_CHIEF],
    date: "2026-07-23",
    time: "06:00 AM",
    timestamp: Date.now() - 3600000 * 4,
    deliveryChannels: { inApp: true, push: true, email: false, sms: false },
    actionTab: "safetyQuality"
  },

  // 21. PPE Inspection
  {
    id: "NOTIF-PPE-01",
    title: "Weekly PPE Compliance Audit Completed",
    titleAm: "የሳምንታዊ ደህንነት አልባሳት ፍተሻ ተጠናቋል",
    description: "98.5% compliance observed across 180 workers. 3 missing chin-straps rectified immediately.",
    descriptionAm: "98.5% የደህንነት አልባሳት አጠቃቀም ተረጋግጧል። 3 የሚጎድሉ የቆብ ገመዶች ወዲያውኑ ተስተካክለዋል።",
    category: "PPE Inspection Notifications",
    priority: "Low",
    status: "Read",
    projectName: "Commercial Podium Plaza B",
    sender: "HSE Safety Audit Team",
    senderRole: "HSE Officer",
    receiver: "Site Supervisors & HR",
    targetRoles: [UserRole.SUPER_ADMIN, UserRole.HSE_OFFICER, UserRole.SUPERVISOR, UserRole.HR_MANAGER],
    date: "2026-07-21",
    time: "04:00 PM",
    timestamp: Date.now() - 3600000 * 38,
    deliveryChannels: { inApp: true, push: false, email: false, sms: false },
    actionTab: "safetyQuality"
  },

  // 22. Hazard
  {
    id: "NOTIF-HAZ-01",
    title: "CRITICAL HAZARD: Unprotected Slab Opening Floor 3",
    titleAm: "ከፍተኛ አደጋ፡ ያልተከለለ የፎቅ ክፍተት በፎቅ 3",
    description: "Open shaft floor penetration missing perimeter guardrail on Floor 3, Zone 2. Immediate barricade needed!",
    descriptionAm: "በፎቅ 3 ዞን 2 ላይ ያለ ያልተከለለ ክፍተት ለውድቀት አደጋ የተጋለጠ ነው። ወዲያውኑ አጥር ይሰራለት!",
    category: "Hazard Notifications",
    priority: "Critical",
    status: "Unread",
    projectName: "Addis Ababa Tower Block A",
    building: "Tower A",
    floor: "3rd Floor (+10.8m)",
    zone: "Zone 2 North",
    sender: "BuildSync AI Vision Safety Camera",
    senderRole: "System AI",
    receiver: "HSE Officer & Site Engineers",
    targetRoles: [UserRole.SUPER_ADMIN, UserRole.PROJECT_MANAGER, UserRole.SITE_ENGINEER, UserRole.HSE_OFFICER, UserRole.SUPERVISOR],
    date: "2026-07-23",
    time: "08:15 AM",
    timestamp: Date.now() - 3600000 * 0.1,
    isAiGenerated: true,
    aiConfidence: 0.99,
    deliveryChannels: { inApp: true, push: true, email: true, sms: true },
    actionTab: "safetyQuality"
  },

  // 23. Near Miss
  {
    id: "NOTIF-MIS-01",
    title: "Near Miss Reported: Falling Formwork Wedge Pin",
    titleAm: "ለጥቂት የተረፈ አደጋ ሪፖርት፡ ከከፍታ የወደቀ የፎርምወርክ ፒን",
    description: "A wedge pin dropped from 2nd Floor formwork striking safety helmet below. Zero injuries sustained.",
    descriptionAm: "ከ2ኛ ፎቅ የወደቀ የፎርምወርክ ፒን የሠራተኛውን ደህንነት ቆብ መትቷል። ምንም ጉዳት አልደረሰም።",
    category: "Near Miss Notifications",
    priority: "High",
    status: "Unread",
    projectName: "Addis Ababa Tower Block A",
    building: "Tower A",
    floor: "2nd Floor (+7.2m)",
    sender: "Site Safety Patrol",
    senderRole: "HSE Officer",
    receiver: "HSE Manager & Project Manager",
    targetRoles: [UserRole.SUPER_ADMIN, UserRole.PROJECT_MANAGER, UserRole.HSE_OFFICER, UserRole.SUPERVISOR, UserRole.GANG_CHIEF],
    date: "2026-07-22",
    time: "03:10 PM",
    timestamp: Date.now() - 3600000 * 17,
    deliveryChannels: { inApp: true, push: true, email: false, sms: false },
    actionTab: "safetyQuality"
  },

  // 24. Equipment
  {
    id: "NOTIF-EQP-01",
    title: "Tower Crane #TC-01 Hydraulic Oil Pressure Drop",
    titleAm: "የታወር ክሬን #TC-01 የሃይድሮሊክ ዘይት ግፊት መቀነስ",
    description: "Telemetry sensor registered hydraulic pressure drop to 140 bar. Operational suspension advised.",
    descriptionAm: "የታወር ክሬኑ የሃይድሮሊክ ግፊት ወደ 140 ባር ዝቅ ማለቱን ሴንሰሩ አሳይቷል። የሥራ እገዳ ይመከራል።",
    category: "Equipment Notifications",
    priority: "Critical",
    status: "Unread",
    projectName: "Addis Ababa Tower Block A",
    siteName: "Bole Main Site",
    sender: "IoT Equipment Telemetry",
    senderRole: "System AI",
    receiver: "Equipment Manager & Crane Operator",
    targetRoles: [UserRole.SUPER_ADMIN, UserRole.PROJECT_MANAGER, UserRole.WAREHOUSE_MANAGER, UserRole.SITE_ENGINEER],
    date: "2026-07-23",
    time: "07:45 AM",
    timestamp: Date.now() - 3600000 * 1.5,
    isAiGenerated: true,
    aiConfidence: 0.97,
    deliveryChannels: { inApp: true, push: true, email: true, sms: true },
    actionTab: "enterpriseErp"
  },

  // 25. Vehicle
  {
    id: "NOTIF-VEH-01",
    title: "Dump Truck #ET-3-9901 Fuel Consumption Anomaly",
    titleAm: "የዳምፕ ትራክ #ET-3-9901 ያልተለመደ የነዳጅ ፍጆታ",
    description: "Fuel usage spiked 32% above baseline route standard between Quarry & Bole Site.",
    descriptionAm: "የመኪናው ነዳጅ ፍጆታ ከተለመደው መስፈርት በ32% ጨምሮ ተመዝግቧል።",
    category: "Vehicle Notifications",
    priority: "Medium",
    status: "Read",
    projectName: "Addis Ababa Tower Block A",
    sender: "Fleet Telemetry System",
    senderRole: "System AI",
    receiver: "Fleet Manager & Logistics",
    targetRoles: [UserRole.SUPER_ADMIN, UserRole.WAREHOUSE_MANAGER, UserRole.DRIVER],
    date: "2026-07-21",
    time: "05:00 PM",
    timestamp: Date.now() - 3600000 * 37,
    isAiGenerated: true,
    aiConfidence: 0.89,
    deliveryChannels: { inApp: true, push: false, email: false, sms: false },
    actionTab: "enterpriseErp"
  },

  // 26. Asset
  {
    id: "NOTIF-AST-01",
    title: "Annual High-Value Asset Depreciation Audit",
    titleAm: "የዓመታዊ ከፍተኛ ዋጋ ያላቸው ንብረቶች የዋጋ ቅናሽ ኦዲት",
    description: "Sany Concrete Pump trailer asset depreciation logged in accounting books for Q2.",
    descriptionAm: "የኮንክሪት ፓምፕ መኪናው የሁለተኛ ሩብ ዓመት የንብረት ዋጋ ቅናሽ በሂሳብ መዝገብ ተመዝግቧል።",
    category: "Asset Notifications",
    priority: "Low",
    status: "Acknowledged",
    projectName: "Addis Ababa Tower Block A",
    sender: "Fixed Asset ERP Engine",
    senderRole: "Finance Manager",
    receiver: "Finance Manager & Auditors",
    targetRoles: [UserRole.SUPER_ADMIN, UserRole.DIRECTOR, UserRole.HEAD_OFFICE, UserRole.FINANCE_MANAGER, UserRole.AUDITOR],
    date: "2026-07-20",
    time: "02:00 PM",
    timestamp: Date.now() - 3600000 * 75,
    deliveryChannels: { inApp: true, push: false, email: true, sms: false },
    actionTab: "financeErp"
  },

  // 27. AI Alerts
  {
    id: "NOTIF-AI-01",
    title: "AI Predictive Schedule Risk: 3-Day Delay Predicted",
    titleAm: "የኤአይ ትንበያ፡ የ3 ቀን የሥራ መዘግየት ስጋት ተተንብዮአል",
    description: "Rainfall forecast + rebar curing rates project potential 3-day delay on Floor 4 pouring. Recommended mitigation: Early shift acceleration.",
    descriptionAm: "የዝናብ ትንበያና የብረት ሥራዎች ፍጥነት በፎቅ 4 ላይ የ3 ቀን መዘግየት ሊያመጡ እንደሚችሉ ኤአይ ገምቷል።",
    category: "AI Alerts",
    priority: "High",
    status: "Unread",
    projectName: "Addis Ababa Tower Block A",
    sender: "BuildSync Antigravity AI Engine",
    senderRole: "System AI",
    receiver: "Project Manager & Section Heads",
    targetRoles: [UserRole.SUPER_ADMIN, UserRole.DIRECTOR, UserRole.HEAD_OFFICE, UserRole.PROJECT_MANAGER, UserRole.SECTION_HEAD, UserRole.SITE_ENGINEER],
    date: "2026-07-23",
    time: "08:18 AM",
    timestamp: Date.now() - 3600000 * 0.05,
    isAiGenerated: true,
    aiConfidence: 0.97,
    deliveryChannels: { inApp: true, push: true, email: true, sms: true },
    actionTab: "predictions"
  },

  // 28. Maintenance
  {
    id: "NOTIF-MNT-01",
    title: "Preventive Maintenance Due: Mobile Concrete Mixer #MX-02",
    titleAm: "የቀጠሮ መደበኛ ጥገና፡ የኮንክሪት ሚክሰር መኪና #MX-02",
    description: "Mixer reached 250 operating engine hours. Scheduled for oil filter & drum seal replacement tomorrow.",
    descriptionAm: "ሚክሰሩ 250 የሥራ ሰዓታት በመሙላቱ ነገ የዘይት ፊልተርና የድራም ማኅተም ይቀየራል።",
    category: "Maintenance Notifications",
    priority: "Medium",
    status: "Unread",
    projectName: "Commercial Podium Plaza B",
    sender: "Equipment Fleet Service Center",
    senderRole: "Warehouse Manager",
    receiver: "Equipment Technicians & Warehouse",
    targetRoles: [UserRole.SUPER_ADMIN, UserRole.WAREHOUSE_MANAGER, UserRole.SITE_MANAGER, UserRole.STORE_MANAGER, UserRole.DRIVER],
    date: "2026-07-22",
    time: "08:00 PM",
    timestamp: Date.now() - 3600000 * 12,
    deliveryChannels: { inApp: true, push: true, email: false, sms: false },
    actionTab: "warehouseSiteStore"
  },

  // 29. Document Approval
  {
    id: "NOTIF-DOC-01",
    title: "Structural CAD Drawing #DWG-STR-402 Pending Approval",
    titleAm: "የህንጻ መዋቅር ካድ ዲዛይን ሰነድ #DWG-STR-402 ማጽደቂያ ተላከ",
    description: "Revised beam reinforcement detail drawing submitted for Consultant & PM signature.",
    descriptionAm: "የተሻሻለው የቢም ብረት ዲዛይን ሰነድ የኮንሰልታንቱንና ፕሮጀክት ማናጀሩን ፊርማ በመጠበቅ ላይ ነው።",
    category: "Document Approval Notifications",
    priority: "Medium",
    status: "Read",
    projectName: "Addis Ababa Tower Block A",
    sender: "Consulting Structural Designer",
    senderRole: "Site Engineer",
    receiver: "Project Manager & Site Engineers",
    targetRoles: [UserRole.SUPER_ADMIN, UserRole.PROJECT_MANAGER, UserRole.SITE_ENGINEER, UserRole.SURVEYOR],
    date: "2026-07-21",
    time: "02:30 PM",
    timestamp: Date.now() - 3600000 * 42,
    deliveryChannels: { inApp: true, push: false, email: true, sms: false },
    actionTab: "cadDrawing"
  },

  // 30. User Approval
  {
    id: "NOTIF-USR-01",
    title: "New Subcontractor Site Access Clearance Request",
    titleAm: "የአዲስ ንዑስ ተራዳኢ ሠራተኞች የሳይት መግቢያ ፈቃድ ጥያቄ",
    description: "12 new steel fixers from Tekle Firm submitted biometric identity verification documents.",
    descriptionAm: "12 አዲስ የብረት ሠራተኞች የባዮሜትሪክ መታወቂያ ሰነዶችን አቅርበዋል።",
    category: "User Approval Notifications",
    priority: "Medium",
    status: "Unread",
    projectName: "Addis Ababa Tower Block A",
    sender: "Security Gate Clearance Kiosk",
    senderRole: "Super Admin",
    receiver: "HR & Site Security Admin",
    targetRoles: [UserRole.SUPER_ADMIN, UserRole.DIRECTOR, UserRole.HEAD_OFFICE, UserRole.HR_MANAGER, UserRole.HR, UserRole.GATE_SECURITY_OFFICER, UserRole.PROJECT_MANAGER],
    date: "2026-07-23",
    time: "06:10 AM",
    timestamp: Date.now() - 3600000 * 4,
    deliveryChannels: { inApp: true, push: true, email: false, sms: false },
    actionTab: "admin"
  },

  // 31. System Update
  {
    id: "NOTIF-SYS-01",
    title: "BuildSync ERP v4.8 Update Applied Successfully",
    titleAm: "የቢልድሲንክ ኢአርፒ v4.8 ሥርዓት ማሻሻያ በስኬት ተጠናቋል",
    description: "Includes AI Custom Input Auto-Learning, In-App Notifications (Real-Time), and Biometric Geo-fencing.",
    descriptionAm: "የኤአይ ብጁ መረጃዎች ትምህርት፣ የእውነተኛ ጊዜ ማስታወቂያዎችና የባዮሜትሪክ ጂኦ-ፌንሲንግ አዲስ ማሻሻያዎችን ያካተተ ነው።",
    category: "System Update Notifications",
    priority: "Low",
    status: "Read",
    projectName: "Global System",
    sender: "BuildSync DevOps Engineering",
    senderRole: "System Admin",
    receiver: "All ERP System Users",
    targetRoles: [
      UserRole.SUPER_ADMIN, UserRole.DIRECTOR, UserRole.HEAD_OFFICE, UserRole.OPERATION_MANAGER,
      UserRole.OFFICE_MANAGER, UserRole.OFFICE_AND_TECHNICAL_ENGINEERING,
      UserRole.FINANCE_MANAGER, UserRole.ACCOUNTANT, UserRole.AUDITOR,
      UserRole.HR_MANAGER, UserRole.HR,
      UserRole.WAREHOUSE_MANAGER, UserRole.SITE_MANAGER, UserRole.STORE_MANAGER,
      UserRole.PROJECT_MANAGER, UserRole.SECTION_HEAD, UserRole.SUPERVISOR,
      UserRole.SITE_ENGINEER, UserRole.SURVEYOR, UserRole.HSE_OFFICER,
      UserRole.TEAM_LEADER, UserRole.GANG_CHIEF, UserRole.TIME_KEEPER,
      UserRole.ASSEMBLER, UserRole.MATERIAL_HANDLING, UserRole.DRIVER,
      UserRole.GATE_SECURITY_OFFICER, UserRole.SYSTEM_OPERATOR, UserRole.WORKER, UserRole.EMPLOYEE
    ],
    date: "2026-07-22",
    time: "01:00 AM",
    timestamp: Date.now() - 3600000 * 30,
    deliveryChannels: { inApp: true, push: false, email: false, sms: false },
    actionTab: "dashboard"
  }
];

export function adaptToEnterpriseNotification(rawNotif: any): EnterpriseNotification {
  if (!rawNotif) {
    return {
      id: `NOTIF-${Date.now()}`,
      title: "System Notification",
      description: "",
      category: "System Update Notifications",
      priority: "Medium",
      status: "Unread",
      projectName: "Global System",
      sender: "System Engine",
      receiver: "Super Admin & Director",
      targetRoles: [UserRole.SUPER_ADMIN, UserRole.DIRECTOR],
      date: new Date().toISOString().slice(0, 10),
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      timestamp: Date.now()
    };
  }

  const rawId = rawNotif.id || "";
  const isPersistRead = !!(rawId && NotificationService.isReadPersistently(rawId));
  const activeCtx = NotificationService.getActiveUserContext();
  const activeRole = activeCtx?.role ? normalizeNotificationRole(activeCtx.role) : "";
  const isReadByActiveUser =
    Array.isArray(rawNotif.readBy) &&
    (rawNotif.readBy.includes("all") ||
      (activeRole && rawNotif.readBy.some((r: any) => normalizeNotificationRole(String(r)) === activeRole)) ||
      (activeCtx?.uid && rawNotif.readBy.includes(activeCtx.uid)));

  const isRead = !!(
    isPersistRead ||
    rawNotif.read === true ||
    rawNotif.isRead === true ||
    rawNotif.status === "Read" ||
    rawNotif.status === "Acknowledged" ||
    rawNotif.status === "Completed" ||
    isReadByActiveUser
  );

  // If determined to be read in this browser session, lock it persistently
  if (isRead && rawId) {
    NotificationService.markIdAsReadPersistently(rawId);
  }

  const numericTs = NotificationService.getNumericTimestamp(rawNotif) || Date.now();
  const dateObj = new Date(numericTs);

  const hasExplicitUserTarget = Boolean(
    rawNotif.userId ||
    rawNotif.targetUserId ||
    (rawNotif.recipientId && rawNotif.recipientId !== "all") ||
    (Array.isArray(rawNotif.targetUserIds) && rawNotif.targetUserIds.length > 0)
  );

  const resolvedTargetRoles: (UserRole | string)[] =
    Array.isArray(rawNotif.targetRoles) && rawNotif.targetRoles.length > 0
      ? rawNotif.targetRoles
      : rawNotif.targetRole
      ? [String(rawNotif.targetRole)]
      : hasExplicitUserTarget
      ? []
      : [UserRole.SUPER_ADMIN, UserRole.DIRECTOR];

  if (rawNotif.category && rawNotif.description && rawNotif.status) {
    return {
      ...rawNotif,
      status: isRead ? "Read" : rawNotif.status,
      read: isRead ? true : !!rawNotif.read,
      readBy: Array.isArray(rawNotif.readBy) ? rawNotif.readBy : [],
      timestamp: numericTs,
      targetRoles: resolvedTargetRoles
    } as EnterpriseNotification;
  }

  return {
    id: rawId || `NOTIF-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    title: rawNotif.title || rawNotif.type || "System Notification",
    titleAm: rawNotif.titleAm || rawNotif.title,
    description: rawNotif.message || rawNotif.description || "",
    descriptionAm: rawNotif.descriptionAm || rawNotif.message || "",
    message: rawNotif.message || rawNotif.description || "",
    messageAm: rawNotif.messageAm || rawNotif.descriptionAm || "",
    category: (rawNotif.category as NotificationCategory) || "System Update Notifications",
    priority: (rawNotif.priority as NotificationPriority) || "Medium",
    status: (isRead ? "Read" : (rawNotif.status as NotificationStatus) || "Unread"),
    projectName: rawNotif.projectName || "Global System",
    siteName: rawNotif.siteName || "Main Site",
    sender: rawNotif.sender || "System Engine",
    senderRole: rawNotif.senderRole || "System",
    receiver: rawNotif.receiver || "Authorized Role Users",
    targetRoles: resolvedTargetRoles,
    targetRole: rawNotif.targetRole,
    userId: rawNotif.userId,
    recipientId: rawNotif.recipientId,
    targetUserId: rawNotif.targetUserId,
    targetUserIds: Array.isArray(rawNotif.targetUserIds) ? rawNotif.targetUserIds : undefined,
    date: dateObj.toISOString().slice(0, 10),
    time: dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    timestamp: numericTs,
    isAiGenerated: !!rawNotif.isAiGenerated,
    read: isRead,
    readBy: Array.isArray(rawNotif.readBy) ? rawNotif.readBy : [],
    deliveryChannels: rawNotif.deliveryChannels || { inApp: true, push: false, email: false, sms: false },
    actionTab: rawNotif.actionTab || "dashboard"
  };
}

type NotificationListener = (notifications: EnterpriseNotification[]) => void;

// Web Audio API Sound Synthesizer for notifications
class NotificationAudioEngine {
  private static audioCtx: AudioContext | null = null;

  private static getContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextClass) return null;
      if (!this.audioCtx || this.audioCtx.state === "closed") {
        this.audioCtx = new AudioContextClass();
      }
      if (this.audioCtx.state === "suspended") {
        this.audioCtx.resume();
      }
      return this.audioCtx;
    } catch {
      return null;
    }
  }

  public static play(priority: NotificationPriority = "Medium") {
    try {
      const ctx = this.getContext();
      if (!ctx) return;

      const now = ctx.currentTime;

      if (priority === "Critical") {
        // Urgent 3-tone high frequency alert
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const gain = ctx.createGain();

        osc1.type = "sawtooth";
        osc2.type = "sine";
        osc1.frequency.setValueAtTime(880, now);
        osc1.frequency.setValueAtTime(1174.66, now + 0.12);
        osc1.frequency.setValueAtTime(1396.91, now + 0.24);

        osc2.frequency.setValueAtTime(440, now);
        osc2.frequency.setValueAtTime(587.33, now + 0.12);
        osc2.frequency.setValueAtTime(698.46, now + 0.24);

        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(ctx.destination);

        osc1.start(now);
        osc2.start(now);
        osc1.stop(now + 0.45);
        osc2.stop(now + 0.45);
      } else if (priority === "High") {
        // Clear 2-tone melodic chime
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = "triangle";
        osc.frequency.setValueAtTime(587.33, now); // D5
        osc.frequency.setValueAtTime(880, now + 0.15); // A5

        gain.gain.setValueAtTime(0.15, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now);
        osc.stop(now + 0.4);
      } else {
        // Soft mellow chime
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = "sine";
        osc.frequency.setValueAtTime(523.25, now); // C5
        osc.frequency.setValueAtTime(659.25, now + 0.12); // E5

        gain.gain.setValueAtTime(0.12, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now);
        osc.stop(now + 0.35);
      }
    } catch (e) {
      console.warn("Notification audio play suppressed or unsupported:", e);
    }
  }
}

export class NotificationService {
  private static listeners: Set<NotificationListener> = new Set();
  private static isSoundEnabled: boolean = true;
  private static isPushEnabled: boolean = true;
  private static activeUserContext: NotificationUserContext | null = null;

  public static setActiveUserContext(ctx: NotificationUserContext | null): void {
    this.activeUserContext = ctx ? { ...ctx } : null;
  }

  public static getActiveUserContext(): NotificationUserContext | null {
    return this.activeUserContext;
  }

  // Browser Push Permission Management
  public static getBrowserPermission(): NotificationPermission {
    if (typeof window === "undefined" || !("Notification" in window)) {
      return "denied";
    }
    return Notification.permission;
  }

  public static async requestBrowserPermission(): Promise<NotificationPermission> {
    if (typeof window === "undefined" || !("Notification" in window)) {
      return "denied";
    }
    try {
      const permission = await Notification.requestPermission();
      return permission;
    } catch {
      return "denied";
    }
  }

  // Play auditory chime for notification
  public static playAudioChime(priority: NotificationPriority = "Medium"): void {
    if (!this.isSoundEnabled) return;
    NotificationAudioEngine.play(priority);
  }

  // Send real OS/browser notification
  public static sendNativeBrowserPush(notif: EnterpriseNotification): void {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    if (Notification.permission !== "granted") return;

    try {
      const title = notif.titleAm || notif.title;
      const body = notif.descriptionAm || notif.description;
      
      const nativeNotif = new Notification(title, {
        body: body,
        icon: "/icon.png",
        tag: notif.id,
        badge: "/icon.png",
        requireInteraction: notif.priority === "Critical"
      });

      nativeNotif.onclick = () => {
        window.focus();
        if (notif.actionTab) {
          window.dispatchEvent(new CustomEvent("navigate_to_app_tab", { detail: notif.actionTab }));
        }
        nativeNotif.close();
      };
    } catch (e) {
      console.warn("Native Notification dispatch error:", e);
    }
  }

  // Dispatch live real-time notification across UI, audio, vibration, and browser push
  public static dispatchLiveRealNotification(notif: EnterpriseNotification, options?: { playSound?: boolean; pushBrowser?: boolean; triggerToast?: boolean }): void {
    const playSound = options?.playSound ?? true;
    const pushBrowser = options?.pushBrowser ?? true;
    const triggerToast = options?.triggerToast ?? true;

    // 1. Audio Chime
    if (playSound) {
      this.playAudioChime(notif.priority);
    }

    // 2. Mobile Device Vibration
    if (typeof window !== "undefined" && "navigator" in window && navigator.vibrate) {
      try {
        if (notif.priority === "Critical") {
          navigator.vibrate([200, 100, 200, 100, 300]);
        } else {
          navigator.vibrate([150, 80, 150]);
        }
      } catch {
        // ignore
      }
    }

    // 3. Browser Native Push
    if (pushBrowser) {
      this.sendNativeBrowserPush(notif);
    }

    // 4. In-App Real-Time Floating Banner Event
    if (triggerToast && typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("buildsync_live_notification", { detail: notif }));
    }
  }

  // Persistent Read State Management
  public static getReadNotificationIds(): Set<string> {
    if (typeof window === "undefined") return new Set<string>();
    try {
      const raw = localStorage.getItem(STORAGE_KEY_READ_IDS);
      if (!raw) return new Set<string>();
      const parsed = JSON.parse(raw);
      return new Set<string>(Array.isArray(parsed) ? parsed : []);
    } catch {
      return new Set<string>();
    }
  }

  public static isReadPersistently(id: string): boolean {
    if (!id) return false;
    const readIds = this.getReadNotificationIds();
    return readIds.has(id);
  }

  public static markIdAsReadPersistently(id: string): void {
    if (typeof window === "undefined" || !id) return;
    try {
      const readIds = this.getReadNotificationIds();
      readIds.add(id);
      localStorage.setItem(STORAGE_KEY_READ_IDS, JSON.stringify(Array.from(readIds)));
    } catch (e) {
      console.warn("Error saving read notification ID to localStorage:", e);
    }
  }

  public static markMultipleIdsAsReadPersistently(ids: string[]): void {
    if (typeof window === "undefined" || !ids || ids.length === 0) return;
    try {
      const readIds = this.getReadNotificationIds();
      ids.forEach(id => {
        if (id) readIds.add(id);
      });
      localStorage.setItem(STORAGE_KEY_READ_IDS, JSON.stringify(Array.from(readIds)));
    } catch (e) {
      console.warn("Error saving read notification IDs to localStorage:", e);
    }
  }

  public static isNotificationUnread(notif: any, currentUserRole?: string, currentUserId?: string): boolean {
    if (!notif) return false;
    if (this.isReadPersistently(notif.id)) return false;
    if (notif.status === "Read" || notif.status === "Acknowledged" || notif.status === "Completed") return false;
    if (notif.read === true || notif.isRead === true) return false;
    const normalizedRole = currentUserRole ? normalizeNotificationRole(currentUserRole) : "";
    if (Array.isArray(notif.readBy)) {
      if (notif.readBy.includes("all")) return false;
      if (normalizedRole && notif.readBy.some((r: any) => normalizeNotificationRole(String(r)) === normalizedRole)) {
        return false;
      }
      if (currentUserId && notif.readBy.includes(currentUserId)) {
        return false;
      }
    }
    return true;
  }

  // Safe numeric timestamp extractor
  public static getNumericTimestamp(n: any): number {
    if (!n) return 0;
    // 1. Firestore Timestamp object or object with toDate/seconds
    if (n.timestamp && typeof n.timestamp === "object") {
      if (typeof n.timestamp.toDate === "function") {
        try { return n.timestamp.toDate().getTime(); } catch {}
      }
      if (typeof n.timestamp.seconds === "number") {
        return n.timestamp.seconds * 1000 + Math.floor((n.timestamp.nanoseconds || 0) / 1000000);
      }
    }
    if (n.createdAt && typeof n.createdAt === "object") {
      if (typeof n.createdAt.toDate === "function") {
        try { return n.createdAt.toDate().getTime(); } catch {}
      }
      if (typeof n.createdAt.seconds === "number") {
        return n.createdAt.seconds * 1000 + Math.floor((n.createdAt.nanoseconds || 0) / 1000000);
      }
    }
    // 2. Direct numeric timestamp
    if (typeof n.timestamp === "number" && !isNaN(n.timestamp) && n.timestamp > 0) {
      return n.timestamp;
    }
    // 3. String timestamp (ISO string or numeric string)
    if (typeof n.timestamp === "string") {
      const parsed = Date.parse(n.timestamp);
      if (!isNaN(parsed) && parsed > 0) return parsed;
      const num = Number(n.timestamp);
      if (!isNaN(num) && num > 0) return num;
    }
    // 4. Combined date and time
    if (n.date) {
      if (n.time) {
        const parsed = Date.parse(`${n.date} ${n.time}`);
        if (!isNaN(parsed) && parsed > 0) return parsed;
      }
      const parsed = Date.parse(n.date);
      if (!isNaN(parsed) && parsed > 0) return parsed;
    }
    // 5. createdAt field
    if (n.createdAt) {
      if (typeof n.createdAt === "number" && !isNaN(n.createdAt) && n.createdAt > 0) return n.createdAt;
      const parsed = Date.parse(n.createdAt);
      if (!isNaN(parsed) && parsed > 0) return parsed;
      const num = Number(n.createdAt);
      if (!isNaN(num) && num > 0) return num;
    }
    return 0;
  }

  // Strict sorting: Newest to Oldest (new to old)
  public static sortNewestToOldest<T extends { id?: string; timestamp?: any; date?: string; time?: string; createdAt?: any }>(items: T[]): T[] {
    return [...items].sort((a, b) => {
      const timeB = NotificationService.getNumericTimestamp(b);
      const timeA = NotificationService.getNumericTimestamp(a);
      if (timeB !== timeA) {
        return timeB - timeA;
      }
      const strB = `${b.date || ""} ${b.time || ""} ${b.id || ""}`;
      const strA = `${a.date || ""} ${a.time || ""} ${a.id || ""}`;
      return strB.localeCompare(strA);
    });
  }

  public static getNotifications(): EnterpriseNotification[] {
    if (typeof window === "undefined") return this.sortNewestToOldest(SEED_NOTIFICATIONS);
    const readIds = this.getReadNotificationIds();
    const stored = localStorage.getItem(STORAGE_KEY_NOTIFICATIONS);
    let list: EnterpriseNotification[] = [];
    if (!stored) {
      list = SEED_NOTIFICATIONS;
    } else {
      try {
        list = JSON.parse(stored);
      } catch {
        list = SEED_NOTIFICATIONS;
      }
    }

    // Ensure any previously read item NEVER reverts to Unread
    list = list.map(item => {
      if (readIds.has(item.id)) {
        return {
          ...item,
          status: "Read" as NotificationStatus,
          read: true,
          readBy: Array.isArray(item.readBy) && item.readBy.length > 0 ? item.readBy : ["all"]
        };
      }
      return item;
    });

    // Always return strictly sorted newest to oldest
    return this.sortNewestToOldest(list);
  }

  private static saveNotifications(list: EnterpriseNotification[]): void {
    if (typeof window === "undefined") return;
    const sorted = this.sortNewestToOldest(list);
    localStorage.setItem(STORAGE_KEY_NOTIFICATIONS, JSON.stringify(sorted));
    this.notifyListeners(sorted);
  }

  // Merge remote notifications coming from Firestore onSnapshot
  public static mergeRemoteNotifications(
    remoteItems: any[],
    currentUserRole?: string,
    currentProject?: string,
    currentUserId?: string
  ): void {
    if (!remoteItems || remoteItems.length === 0) return;

    const readIds = this.getReadNotificationIds();
    const currentList = this.getNotifications();
    const currentMap = new Map<string, EnterpriseNotification>(currentList.map(n => [n.id, n]));
    const newIncomingItems: EnterpriseNotification[] = [];

    remoteItems.forEach(item => {
      const adapted = adaptToEnterpriseNotification(item);
      const isAlreadyRead =
        readIds.has(adapted.id) ||
        (adapted as any).read === true ||
        adapted.status === "Read" ||
        !this.isNotificationUnread(adapted, currentUserRole, currentUserId);

      if (isAlreadyRead) {
        adapted.status = "Read";
        (adapted as any).read = true;
      }

      if (!currentMap.has(adapted.id)) {
        currentMap.set(adapted.id, adapted);
        if (!isAlreadyRead) {
          newIncomingItems.push(adapted);
        }
      } else {
        const existing = currentMap.get(adapted.id)!;
        // If it was already read locally or persistently, DO NOT let remote revert it back to Unread
        if (existing.status === "Read" || readIds.has(existing.id) || (existing as any).read === true) {
          existing.status = "Read";
          (existing as any).read = true;
        } else if (item.status && item.status !== existing.status) {
          existing.status = item.status;
        }
      }
    });

    const updatedList = this.sortNewestToOldest(Array.from(currentMap.values()));
    this.saveNotifications(updatedList);

    // Trigger real-time alert ONLY for newly received remote notifications targeted to active user role/UID
    const normalizedRole = normalizeNotificationRole(currentUserRole);
    if (newIncomingItems.length > 0 && normalizedRole && normalizedRole !== "Pending") {
      newIncomingItems.forEach(newItem => {
        if (
          this.isNotificationTargetedToUser(newItem, {
            role: currentUserRole,
            uid: currentUserId,
            projectName: currentProject
          })
        ) {
          this.dispatchLiveRealNotification(newItem);
        }
      });
    }
  }

  public static subscribe(listener: NotificationListener): () => void {
    this.listeners.add(listener);
    // initial trigger
    listener(this.getNotifications());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private static notifyListeners(list: EnterpriseNotification[]): void {
    this.listeners.forEach(fn => fn(this.sortNewestToOldest(list)));
  }

  public static isNotificationTargetedToUser(
    notif: Partial<Omit<EnterpriseNotification, "category" | "priority" | "status" | "timestamp">> & {
      category?: string;
      priority?: string;
      status?: string;
      timestamp?: number | string | any;
    } & Record<string, any>,
    userCtx?: NotificationUserContext | null
  ): boolean {
    if (!notif || !userCtx) return false;
    const canonicalUserRole = normalizeNotificationRole(userCtx.role);
    if (!canonicalUserRole || canonicalUserRole === "Pending") {
      return false;
    }

    const isFinanceNotification =
      notif.actionTab === "financeErp" ||
      /finance/i.test(String(notif.category || ""));
    if (isFinanceNotification && !canAccessFinanceErp(canonicalUserRole)) {
      return false;
    }

    if (notif.actionTab && isTemporarilyDisabled(String(notif.actionTab))) {
      return false;
    }

    // Filter out snoozed notifications if snoozedUntil is in the future
    if (notif.isSnoozed && notif.snoozedUntil) {
      if (new Date(notif.snoozedUntil).getTime() > Date.now()) {
        return false;
      }
    }

    // Project scope check
    const filterProj = userCtx.projectName ? String(userCtx.projectName).trim() : "";
    const notifProj = notif.projectName ? String(notif.projectName).trim() : "";
    if (
      filterProj &&
      filterProj !== "ALL" &&
      filterProj !== "All Projects" &&
      notifProj &&
      notifProj !== "Global System" &&
      notifProj !== "All Projects" &&
      notifProj.toLowerCase() !== filterProj.toLowerCase() &&
      !(filterProj.length >= 3 && notifProj.toLowerCase().includes(filterProj.toLowerCase())) &&
      !(notifProj.length >= 3 && filterProj.toLowerCase().includes(notifProj.toLowerCase()))
    ) {
      return false;
    }

    // Explicit UID targeting check
    const explicitUids = new Set<string>();
    const addUid = (val: any) => {
      if (typeof val === "string") {
        const trimmed = val.trim();
        if (trimmed && trimmed.toLowerCase() !== "all") {
          explicitUids.add(trimmed);
        }
      }
    };
    addUid(notif.userId);
    addUid(notif.targetUserId);
    addUid(notif.recipientId);
    if (Array.isArray(notif.targetUserIds)) {
      notif.targetUserIds.forEach(addUid);
    }

    const rawTargets: string[] = Array.isArray(notif.targetRoles)
      ? notif.targetRoles.map(String).filter(Boolean)
      : notif.targetRole
      ? [String(notif.targetRole)]
      : [];

    if (explicitUids.size > 0) {
      if (userCtx.uid && explicitUids.has(userCtx.uid)) {
        return true;
      }
      // If notification is strictly UID-targeted (no targetRoles), block non-matching users
      if (rawTargets.length === 0) {
        return false;
      }
      // If user has a real Firebase UID (not a synthetic UID-* demo token), enforce strict UID match
      if (userCtx.uid && !userCtx.uid.startsWith("UID-") && !explicitUids.has(userCtx.uid)) {
        return false;
      }
    }

    // Strict canonical role matching — ZERO wildcard bypasses
    if (rawTargets.length === 0) {
      return (
        canonicalUserRole === UserRole.SUPER_ADMIN ||
        canonicalUserRole === UserRole.DIRECTOR
      );
    }

    const userAliases = getRoleMatchAliases(canonicalUserRole).map((a) =>
      normalizeNotificationRole(a).toLowerCase()
    );

    return rawTargets.some((target) => {
      const targetCanonical = normalizeNotificationRole(target).toLowerCase();
      return (
        targetCanonical === canonicalUserRole.toLowerCase() ||
        userAliases.includes(targetCanonical)
      );
    });
  }

  // Filter notifications according to RBAC role, optional UID, and assigned project
  public static getNotificationsForRoleAndProject<
    T extends Partial<Omit<EnterpriseNotification, "category" | "priority" | "status" | "timestamp">> & {
      category?: string;
      priority?: string;
      status?: string;
      timestamp?: number | string | any;
    } & Record<string, any>
  >(
    role: UserRole | string,
    projectName?: string,
    customList?: T[],
    uid?: string
  ): T[] {
    const all = (customList || this.getNotifications()) as T[];
    const readIds = this.getReadNotificationIds();
    const userCtx: NotificationUserContext = { role, uid, projectName };

    const canonicalRole = normalizeNotificationRole(role);
    const filtered = all.filter((n) => {
      if (
        (n.actionTab === "financeErp" || /finance/i.test(String(n.category || ""))) &&
        !canAccessFinanceErp(canonicalRole)
      ) {
        return false;
      }
      return this.isNotificationTargetedToUser(n, userCtx);
    });

    // Ensure read status is respected and sort newest to oldest
    const processed = filtered.map((item) => {
      if (item.id && readIds.has(item.id)) {
        return {
          ...item,
          status: "Read" as NotificationStatus,
          read: true
        };
      }
      return item;
    });

    return this.sortNewestToOldest(processed);
  }

  // Unread count
  public static getUnreadCount(role: UserRole | string, projectName?: string, uid?: string): number {
    const filtered = this.getNotificationsForRoleAndProject(role, projectName, undefined, uid);
    return filtered.filter(n => this.isNotificationUnread(n, String(role), uid) && !n.isArchived).length;
  }

  // Update Notification Status
  public static markAsRead(id: string, role?: string, uid?: string): void {
    if (!id) return;
    this.markIdAsReadPersistently(id);
    const list = this.getNotifications();
    const item = list.find(n => n.id === id);
    if (item) {
      item.status = "Read";
      (item as any).read = true;
      if (!Array.isArray(item.readBy)) item.readBy = [];
      if (role && !item.readBy.includes(role)) item.readBy.push(role);
      if (uid && !item.readBy.includes(uid)) item.readBy.push(uid);
      this.saveNotifications(list);
    }
  }

  public static markAsUnread(id: string): void {
    // Under strict system policy: Once a notification has been read, it must NEVER revert to new / unread.
    // Persistent read record is preserved to ensure an immutable audit history.
    if (!id) return;
    console.info(`[NotificationService] Notification ${id} read status is permanently locked: once read, it cannot revert to unread.`);
  }

  public static acknowledge(id: string, role?: string, uid?: string): void {
    if (!id) return;
    this.markIdAsReadPersistently(id);
    const list = this.getNotifications();
    const item = list.find(n => n.id === id);
    if (item) {
      item.status = "Acknowledged";
      (item as any).read = true;
      if (!Array.isArray(item.readBy)) item.readBy = [];
      if (role && !item.readBy.includes(role)) item.readBy.push(role);
      if (uid && !item.readBy.includes(uid)) item.readBy.push(uid);
      this.saveNotifications(list);
    }
  }

  public static markAsCompleted(id: string, role?: string, uid?: string): void {
    if (!id) return;
    this.markIdAsReadPersistently(id);
    const list = this.getNotifications();
    const item = list.find(n => n.id === id);
    if (item) {
      item.status = "Completed";
      (item as any).read = true;
      if (!Array.isArray(item.readBy)) item.readBy = [];
      if (role && !item.readBy.includes(role)) item.readBy.push(role);
      if (uid && !item.readBy.includes(uid)) item.readBy.push(uid);
      this.saveNotifications(list);
    }
  }

  public static snooze(id: string, hours: number = 4): void {
    const list = this.getNotifications();
    const item = list.find(n => n.id === id);
    if (item) {
      item.isSnoozed = true;
      item.snoozedUntil = new Date(Date.now() + hours * 3600000).toISOString();
      this.saveNotifications(list);
    }
  }

  public static archive(id: string): void {
    const list = this.getNotifications();
    const item = list.find(n => n.id === id);
    if (item) {
      item.isArchived = true;
      this.saveNotifications(list);
    }
  }

  public static deleteNotification(id: string): void {
    const list = this.getNotifications();
    const filtered = list.filter(n => n.id !== id);
    this.saveNotifications(filtered);
  }

  public static markAllAsRead(role: UserRole | string, projectName?: string, uid?: string): void {
    const list = this.getNotifications();
    const readIdsToPersist: string[] = [];

    list.forEach(n => {
      if (this.isNotificationTargetedToUser(n, { role, uid, projectName })) {
        n.status = "Read";
        (n as any).read = true;
        if (!Array.isArray(n.readBy)) n.readBy = [];
        if (role && !n.readBy.includes(String(role))) n.readBy.push(String(role));
        if (uid && !n.readBy.includes(uid)) n.readBy.push(uid);
        readIdsToPersist.push(n.id);
      }
    });

    this.markMultipleIdsAsReadPersistently(readIdsToPersist);
    this.saveNotifications(list);
  }

  // Sound & Push setting getters and setters
  public static isSoundActive(): boolean {
    return this.isSoundEnabled;
  }

  public static setSoundActive(enabled: boolean): void {
    this.isSoundEnabled = enabled;
  }

  public static isPushActive(): boolean {
    return this.isPushEnabled;
  }

  public static setPushActive(enabled: boolean): void {
    this.isPushEnabled = enabled;
  }

  // Create new notification manually or programmatically
  public static createNotification(params: Omit<EnterpriseNotification, "id" | "date" | "time" | "timestamp">): EnterpriseNotification {
    const list = this.getNotifications();
    const now = new Date();

    const safeTargets =
      Array.isArray(params.targetRoles) && params.targetRoles.length > 0
        ? params.targetRoles
        : params.targetRole
        ? [params.targetRole]
        : params.userId || params.targetUserId || params.recipientId || (Array.isArray(params.targetUserIds) && params.targetUserIds.length > 0)
        ? []
        : [UserRole.SUPER_ADMIN, UserRole.DIRECTOR];

    const newNotif: EnterpriseNotification = {
      ...params,
      targetRoles: safeTargets,
      id: `NOTIF-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      date: now.toISOString().slice(0, 10),
      time: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      timestamp: Date.now()
    };

    list.unshift(newNotif);
    this.saveNotifications(list);

    // Live dispatch (Sound + Browser Push + Floating Banner + Vibration) ONLY if targeted to current authenticated user
    if (
      this.activeUserContext &&
      this.isNotificationTargetedToUser(newNotif, this.activeUserContext)
    ) {
      this.dispatchLiveRealNotification(newNotif);
    }

    return newNotif;
  }

  // AI Trigger Simulation Engine - generates dynamic AI alerts
  public static triggerAiAlertGenerator(alertType: 
    | "lowStock"
    | "missingPanels"
    | "delayedDelivery"
    | "budgetOverrun"
    | "attendanceAnomaly"
    | "safetyRisk"
    | "materialShortage"
    | "equipmentMaintenance"
    | "projectDelay"
    | "unusualActivity"
  ): EnterpriseNotification {

    const generators: Record<string, () => Omit<EnterpriseNotification, "id" | "date" | "time" | "timestamp">> = {
      lowStock: () => ({
        title: "AI Alert: Critical Fast-Depleting Stock - Waterproofing Chemical",
        titleAm: "የኤአይ ማስጠንቀቂያ፡ በፍጥነት የሚያልቅ ኬሚካል ስቶክ",
        description: "Predictive burn rate indicates Waterproof Membrane Chemical stock will run out in 18 hours at current application pace.",
        descriptionAm: "የኤአይ ትንበያ አሁን ባለው የሥራ ፍጥነት የውሃ መከላከያ ኬሚካል ክምችት በ18 ሰዓታት ውስጥ እንደሚበቃ አሳይቷል።",
        category: "Warehouse Notifications",
        priority: "Critical",
        status: "Unread",
        projectName: "Addis Ababa Tower Block A",
        siteName: "Central Logistics Yard",
        sender: "BuildSync AI Inventory Engine",
        senderRole: "System AI",
        receiver: "Warehouse, Site & Store Managers",
        targetRoles: [UserRole.SUPER_ADMIN, UserRole.DIRECTOR, UserRole.WAREHOUSE_MANAGER, UserRole.SITE_MANAGER, UserRole.STORE_MANAGER],
        isAiGenerated: true,
        aiConfidence: 0.98,
        deliveryChannels: { inApp: true, push: true, email: true, sms: true },
        actionTab: "warehouseSiteStore"
      }),

      missingPanels: () => ({
        title: "AI Panel Tracker: 18 Decking Panels Missing in Zone 3",
        titleAm: "የኤአይ ፓነል መከታተያ፡ 18 የደብረ ፓነሎች በዞን 3 አልተገኙም",
        description: "Computer vision scan identified mismatch between dismounted panels and store return logs.",
        descriptionAm: "የኮምፒውተር ቪዥን ስካነር ከተነሱት ፓነሎችና ወደ ስቶር ከተመለሱት መካከል የ18 ፓነሎች ልዩነት አግኝቷል።",
        category: "Aluminum Formwork Panel Tracking Notifications",
        priority: "High",
        status: "Unread",
        projectName: "Addis Ababa Tower Block A",
        siteName: "Bole Main Site",
        building: "Tower A",
        floor: "3rd Floor (+10.8m)",
        zone: "Zone 3 South",
        sender: "BuildSync Formwork AI Vision",
        senderRole: "System AI",
        receiver: "Site Engineer, Site Manager & Store Manager",
        targetRoles: [UserRole.SUPER_ADMIN, UserRole.DIRECTOR, UserRole.PROJECT_MANAGER, UserRole.SITE_ENGINEER, UserRole.SITE_MANAGER, UserRole.STORE_MANAGER, UserRole.ASSEMBLER],
        isAiGenerated: true,
        aiConfidence: 0.95,
        deliveryChannels: { inApp: true, push: true, email: false, sms: true },
        actionTab: "formworkManagement"
      }),

      delayedDelivery: () => ({
        title: "AI Logistics Alert: Rebar Truck #ET-3-7720 Delayed 2 Hours",
        titleAm: "የኤአይ ሎጅስቲክስ ማስጠንቀቂያ፡ የብረት መኪናው በ2 ሰዓት ዘግይቷል",
        description: "GPS Geofence breach detected on Mojo Dry Port route due to highway clearance check.",
        descriptionAm: "የጂፒኤስ መከታተያው መኪናው በመንገድ ፍተሻ ምክንያት በ2 ሰዓት መዘግየቱን አሳይቷል።",
        category: "Delivery Notifications",
        priority: "High",
        status: "Unread",
        projectName: "Commercial Podium Plaza B",
        sender: "BuildSync GPS Logistics AI",
        senderRole: "System AI",
        receiver: "Warehouse & Site Logistics",
        targetRoles: [UserRole.SUPER_ADMIN, UserRole.WAREHOUSE_MANAGER, UserRole.DRIVER],
        isAiGenerated: true,
        aiConfidence: 0.91,
        deliveryChannels: { inApp: true, push: true, email: false, sms: true },
        actionTab: "enterpriseErp"
      }),

      budgetOverrun: () => ({
        title: "AI Finance Alert: Equipment Rental Cost Variance +12.5%",
        titleAm: "የኤአይ ፋይናንስ ማስጠንቀቂያ፡ የክሬንና ኤክስካቫተር ኪራይ በ12.5% ጨምሯል",
        description: "Overtime mobile crane operation hours exceeded monthly budget allowance by ETB 210,000.",
        descriptionAm: "የተደረገው የክሬን ትርፍ ሰዓት ሥራ ከወርሃዊው በጀት በላይ የ210,000 ብር ብልጫ አሳይቷል።",
        category: "Budget Notifications",
        priority: "High",
        status: "Unread",
        projectName: "Addis Ababa Tower Block A",
        sender: "BuildSync Cost AI Predictor",
        senderRole: "System AI",
        receiver: "Finance Manager & Project Manager",
        targetRoles: [UserRole.SUPER_ADMIN, UserRole.DIRECTOR, UserRole.HEAD_OFFICE, UserRole.FINANCE_MANAGER, UserRole.PROJECT_MANAGER, UserRole.AUDITOR],
        isAiGenerated: true,
        aiConfidence: 0.96,
        deliveryChannels: { inApp: true, push: true, email: true, sms: false },
        actionTab: "financeErp"
      }),

      attendanceAnomaly: () => ({
        title: "AI Attendance Alert: Duplicate Face Recognition Scan Flagged",
        titleAm: "የኤአይ መገኘት ማስጠንቀቂያ፡ ተደራራቢ የፊት ቅኝት ተመዝግቧል",
        description: "Worker ID #W-204 scanned at Bole Gate and Kazanchis Gate within a 10-minute interval.",
        descriptionAm: "የሠራተኛ መታወቂያ #W-204 በ10 ደቂቃ ልዩነት ውስጥ በሁለት ልዩ ልዩ ሳይቶች ተመዝግቧል።",
        category: "Attendance Notifications",
        priority: "High",
        status: "Unread",
        projectName: "Global System",
        sender: "BuildSync Biometric Anti-Fraud AI",
        senderRole: "System AI",
        receiver: "Time Keeper & HR Admin",
        targetRoles: [UserRole.SUPER_ADMIN, UserRole.DIRECTOR, UserRole.HR_MANAGER, UserRole.HR, UserRole.TIME_KEEPER, UserRole.GATE_SECURITY_OFFICER],
        isAiGenerated: true,
        aiConfidence: 0.99,
        deliveryChannels: { inApp: true, push: true, email: true, sms: true },
        actionTab: "attendance"
      }),

      safetyRisk: () => ({
        title: "AI Safety Camera: Unsecured Perimeter Cable Detected",
        titleAm: "የኤአይ ደህንነት ካሜራ፡ ያልተጠበቀ የፎቅ ጠርዝ ገመድ ተገኝቷል",
        description: "Live camera stream in Zone 2 detected loose safety lifeline near edge pour area.",
        descriptionAm: "የቀጥታ ካሜራ ምስል በዞን 2 የፎቅ ጠርዝ ላይ የላላ የደህንነት ገመድ አሳይቷል።",
        category: "Hazard Notifications",
        priority: "Critical",
        status: "Unread",
        projectName: "Addis Ababa Tower Block A",
        siteName: "Bole Main Site",
        building: "Tower A",
        floor: "4th Floor (+14.4m)",
        zone: "Zone 2 North",
        sender: "BuildSync Safety AI Vision",
        senderRole: "System AI",
        receiver: "HSE Officer & Site Engineers",
        targetRoles: [UserRole.SUPER_ADMIN, UserRole.PROJECT_MANAGER, UserRole.HSE_OFFICER, UserRole.SITE_ENGINEER, UserRole.SUPERVISOR],
        isAiGenerated: true,
        aiConfidence: 0.97,
        deliveryChannels: { inApp: true, push: true, email: true, sms: true },
        actionTab: "safetyQuality"
      }),

      materialShortage: () => ({
        title: "AI Material Forecast: Tie Rod Shortage Forecasted in 48 Hours",
        titleAm: "የኤአይ ትንበያ፡ የፎርምወርክ ታይሮዶች እጥረት በ48 ሰዓታት ውስጥ ያጋጥማል",
        description: "Scheduled column formwork erection requires 400 tie rods; current approved store stock is 120.",
        descriptionAm: "የታቀደው የዓምዶች ሥራ 400 ታይሮዶችን የሚፈልግ ሲሆን በስቶር ያለው ግን 120 ብቻ ነው።",
        category: "Material Request Notifications",
        priority: "High",
        status: "Unread",
        projectName: "Addis Ababa Tower Block A",
        sender: "BuildSync MRP AI Engine",
        senderRole: "System AI",
        receiver: "Site Manager, Store Manager & Project Manager",
        targetRoles: [UserRole.SUPER_ADMIN, UserRole.PROJECT_MANAGER, UserRole.SITE_MANAGER, UserRole.STORE_MANAGER],
        isAiGenerated: true,
        aiConfidence: 0.93,
        deliveryChannels: { inApp: true, push: true, email: false, sms: false },
        actionTab: "warehouseSiteStore"
      }),

      equipmentMaintenance: () => ({
        title: "AI Telemetry Alert: Tower Crane Cable Tension Warning",
        titleAm: "የኤአይ መከታተያ፡ የታወር ክሬን ገመድ ውጥረት ማስጠንቀቂያ",
        description: "Hoisting cable strain sensors detected 5.2% elongation. Immediate calibration required.",
        descriptionAm: "የክሬኑ ገመድ ውጥረት መለኪያ የ5.2% መወጠር አሳይቷል። ወዲያውኑ ፍተሻ ይደረግ።",
        category: "Equipment Notifications",
        priority: "Critical",
        status: "Unread",
        projectName: "Addis Ababa Tower Block A",
        siteName: "Bole Main Site",
        sender: "IoT Crane Strain Sensor AI",
        senderRole: "System AI",
        receiver: "Equipment Manager & Crane Operator",
        targetRoles: [UserRole.SUPER_ADMIN, UserRole.PROJECT_MANAGER, UserRole.WAREHOUSE_MANAGER, UserRole.SITE_ENGINEER],
        isAiGenerated: true,
        aiConfidence: 0.98,
        deliveryChannels: { inApp: true, push: true, email: true, sms: true },
        actionTab: "enterpriseErp"
      }),

      projectDelay: () => ({
        title: "AI Schedule Predictor: Concrete Curing SLA Delay +2 Days",
        titleAm: "የኤአይ የጊዜ ሰሌዳ ትንበያ፡ የኮንክሪት ማድረቂያ ጊዜ በ2 ቀን መዘግየት",
        description: "High humidity levels extended minimum stripping strength cure time by 36 hours.",
        descriptionAm: "ከፍተኛ እርጥበት ምክንያት የፎርምወርክ ማንሻ ጥንካሬ ለማግኘት ተጨማሪ 36 ሰዓታት ያስፈልጋሉ።",
        category: "Project Progress Notifications",
        priority: "High",
        status: "Unread",
        projectName: "Addis Ababa Tower Block A",
        building: "Tower A",
        floor: "3rd Floor (+10.8m)",
        sender: "BuildSync Antigravity Schedule AI",
        senderRole: "System AI",
        receiver: "Project Manager & Section Head",
        targetRoles: [UserRole.SUPER_ADMIN, UserRole.DIRECTOR, UserRole.HEAD_OFFICE, UserRole.PROJECT_MANAGER, UserRole.SECTION_HEAD, UserRole.SITE_ENGINEER],
        isAiGenerated: true,
        aiConfidence: 0.94,
        deliveryChannels: { inApp: true, push: true, email: true, sms: false },
        actionTab: "progress"
      }),

      unusualActivity: () => ({
        title: "AI Security Alert: Late Night Inventory Movement at 02:14 AM",
        titleAm: "የኤአይ ደህንነት ማስጠንቀቂያ፡ ከእኩለ ሌሊት በኋላ የተደረገ የዕቃ ዝውውር",
        description: "Warehouse B Motion Sensors detected unauthorized pallet jack movement during closed hours.",
        descriptionAm: "የግምጃ ቤት ቢ የእንቅስቃሴ ሴንሰሮች ከተዘጋ በኋላ የዕቃ ዝውውር መኖሩን አሳይተዋል።",
        category: "System Update Notifications",
        priority: "Critical",
        status: "Unread",
        projectName: "Addis Ababa Tower Block A",
        siteName: "Central Logistics Yard",
        building: "Warehouse B",
        sender: "BuildSync Security AI Patrol",
        senderRole: "System AI",
        receiver: "Admin & Security Officers",
        targetRoles: [UserRole.SUPER_ADMIN, UserRole.DIRECTOR, UserRole.HEAD_OFFICE, UserRole.WAREHOUSE_MANAGER, UserRole.GATE_SECURITY_OFFICER],
        isAiGenerated: true,
        aiConfidence: 0.99,
        deliveryChannels: { inApp: true, push: true, email: true, sms: true },
        actionTab: "admin"
      })
    };

    const fn = generators[alertType] || generators.lowStock;
    return this.createNotification(fn());
  }
}

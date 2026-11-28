import React, { useState, useEffect, useMemo } from "react";
import { 
  Bell, 
  Search, 
  Filter, 
  Sparkles, 
  ShieldAlert, 
  AlertTriangle, 
  CheckCheck, 
  Clock, 
  CheckCircle2, 
  Archive, 
  Trash2, 
  ExternalLink, 
  RefreshCw, 
  PlusCircle, 
  Layers, 
  Building2, 
  MapPin, 
  UserCheck, 
  Send, 
  SlidersHorizontal, 
  Download, 
  Check, 
  Zap, 
  Calendar, 
  Radio, 
  ShieldCheck, 
  Globe, 
  Mail, 
  MessageSquare, 
  Smartphone, 
  X, 
  ChevronDown, 
  Eye, 
  ChevronRight,
  Volume2,
  VolumeX
} from "lucide-react";
import { 
  EnterpriseNotification, 
  NotificationCategory, 
  NotificationPriority, 
  NotificationStatus, 
  UserRole, 
  NotificationFilterState 
} from "../types";
import { NotificationService, adaptToEnterpriseNotification } from "../services/notificationService";
import { canAccessFinanceErp, financeErpAllowedRoles } from "../config/financeAccess";
import { isTemporarilyDisabled } from "../config/features";

interface EnterpriseNotificationCenterProps {
  currentUserRole: UserRole | string;
  currentUserId?: string;
  selectedProject: string;
  onNavigateToTab?: (tabName: string) => void;
  onLogAudit?: (action: string, details: string) => void;
  systemNotifications?: any[];
  onMarkAsRead?: (id: string) => void;
  onMarkAllAsRead?: () => void;
  isAmharic?: boolean;
}

export const CATEGORY_LABELS_AM: Record<string, string> = {
  "Attendance Notifications": "የመገኘት ማስታወቂያዎች",
  "Warehouse Notifications": "የመጋዘን ማስታወቂያዎች",
  "Site Store Notifications": "የሳይት ስቶር ማስታወቂያዎች",
  "Inventory & Material Dispatch": "የዕቃ ክምችትና ስርጭት",
  "Material Request Notifications": "የቁሳቁስ ጥያቄዎች",
  "Material Approval Notifications": "የቁሳቁስ ማፅደቂያዎች",
  "Material Transfer Notifications": "የዕቃዎች ዝውውር",
  "Material Return Notifications": "የዕቃዎች መመለሻ",
  "Material Requisition Notifications": "የዕለት ፍጆታ ጥያቄዎች",
  "Aluminum Formwork Panel Tracking Notifications": "የአሉሚኒየም ፎርምወርክ ፓነል ዱካ",
  "Procurement Notifications": "የግዢ ማስታወቂያዎች",
  "Purchase Order Notifications": "የግዢ ትዕዛዞች (PO)",
  "Delivery Notifications": "የዕቃዎች ርክክብ",
  "Finance Notifications": "የፋይናንስ ማስታወቂያዎች",
  "Payroll Notifications": "የደመወዝ ክፍያ",
  "Budget Notifications": "የበጀት ማስታወቂያዎች",
  "Project Progress Notifications": "የፕሮጀክት ዕድገት",
  "Daily Report Notifications": "ዕለታዊ ሪፖርቶች",
  "QA/QC Notifications": "የጥራት ቁጥጥር (QA/QC)",
  "NCR Notifications": "የተዛነፉ ስራዎች (NCR)",
  "HSE Notifications": "የጤናና ደህንነት (HSE)",
  "Toolbox Meeting Notifications": "የጠዋት ደህንነት ስብሰባዎች",
  "PPE Inspection Notifications": "የደህንነት አልባሳት ፍተሻ",
  "Hazard Notifications": "የአደጋ ማስጠንቀቂያዎች",
  "Near Miss Notifications": "ጥቃቅን አደጋዎች",
  "Equipment Notifications": "የማሽነሪ ማስታወቂያዎች",
  "Vehicle Notifications": "የተሽከርካሪ ማስታወቂያዎች",
  "Asset Notifications": "የቋሚ ንብረት ማስታወቂያዎች",
  "AI Alerts": "የአይአይ ማንቂያዎች",
  "Maintenance Notifications": "የጥገና ማስታወቂያዎች",
  "Document Approval Notifications": "የሰነድ ማፅደቂያዎች",
  "User Approval Notifications": "የተጠቃሚዎች ማፅደቂያ",
  "System Update Notifications": "የሲስተም ዝመናዎች"
};

const ALL_CATEGORIES: NotificationCategory[] = [
  "Attendance Notifications",
  "Warehouse Notifications",
  "Site Store Notifications",
  "Inventory & Material Dispatch",
  "Material Request Notifications",
  "Material Approval Notifications",
  "Material Transfer Notifications",
  "Material Return Notifications",
  "Material Requisition Notifications",
  "Aluminum Formwork Panel Tracking Notifications",
  "Procurement Notifications",
  "Purchase Order Notifications",
  "Delivery Notifications",
  "Finance Notifications",
  "Payroll Notifications",
  "Budget Notifications",
  "Project Progress Notifications",
  "Daily Report Notifications",
  "QA/QC Notifications",
  "NCR Notifications",
  "HSE Notifications",
  "Toolbox Meeting Notifications",
  "PPE Inspection Notifications",
  "Hazard Notifications",
  "Near Miss Notifications",
  "Equipment Notifications",
  "Vehicle Notifications",
  "Asset Notifications",
  "AI Alerts",
  "Maintenance Notifications",
  "Document Approval Notifications",
  "User Approval Notifications",
  "System Update Notifications"
];

export const EnterpriseNotificationCenter: React.FC<EnterpriseNotificationCenterProps> = ({
  currentUserRole,
  currentUserId,
  selectedProject,
  onNavigateToTab,
  onLogAudit,
  systemNotifications,
  onMarkAsRead,
  onMarkAllAsRead,
  isAmharic = true
}) => {
  const [notifications, setNotifications] = useState<EnterpriseNotification[]>([]);
  const [selectedNotif, setSelectedNotif] = useState<EnterpriseNotification | null>(null);
  const [showAiGeneratorModal, setShowAiGeneratorModal] = useState(false);
  const [showChannelSettingsModal, setShowChannelSettingsModal] = useState(false);
  const [showCreateCustomModal, setShowCreateCustomModal] = useState(false);
  const [selectedCategoryTab, setSelectedCategoryTab] = useState<string>("ALL");
  const [langDisplayMode, setLangDisplayMode] = useState<"both" | "en" | "am">(() => isAmharic ? "am" : "both");
  const [browserPermission, setBrowserPermission] = useState<NotificationPermission>(() => NotificationService.getBrowserPermission());
  const [isSoundOn, setIsSoundOn] = useState<boolean>(() => NotificationService.isSoundActive());

  useEffect(() => {
    if (isAmharic) {
      setLangDisplayMode("am");
    }
  }, [isAmharic]);

  const handleRequestPermission = async () => {
    const perm = await NotificationService.requestBrowserPermission();
    setBrowserPermission(perm);
    if (perm === "granted") {
      NotificationService.createNotification({
        title: "Browser Push Alerts Enabled",
        titleAm: "የብሮውዘር/ስልክ የቀጥታ ማስታወቂያዎች ነቅተዋል",
        description: "Your system will now receive instant push banners and audio chimes for real-time construction workflows.",
        descriptionAm: "ለኮንስትራክሽን ዕለታዊ ስራዎች፣ ለደህንነት እና ለዕቃዎች ዝውውር በቅጽበት የቀጥታ ድምፅና ማስታወቂያ ይደርስዎታል።",
        category: "System Update Notifications",
        priority: "High",
        status: "Unread",
        projectName: selectedProject || "Global System",
        sender: "BuildSync Notification Engine",
        senderRole: "System Admin",
        receiver: String(currentUserRole),
        targetRoles: [currentUserRole as UserRole],
        deliveryChannels: { inApp: true, push: true, email: false, sms: false },
        actionTab: "notificationCenter"
      });
    }
  };

  const toggleSound = () => {
    const next = !isSoundOn;
    setIsSoundOn(next);
    NotificationService.setSoundActive(next);
    if (next) {
      NotificationService.playAudioChime("High");
    }
  };

  const sendRealNotificationPreset = (type: "material" | "safety" | "stock" | "attendance" | "bank") => {
    let preset: Omit<EnterpriseNotification, "id" | "date" | "time" | "timestamp">;
    switch (type) {
      case "material":
        preset = {
          title: "Urgent Material Requisition: 250 Bags C42.5 Cement",
          titleAm: "አስቸኳይ የቁሳቁስ ጥያቄ፡ 250 ቦርሳ ሲሚንቶ",
          description: "Site Store received urgent requisition ticket #MR-901 for 3rd Floor column casting.",
          descriptionAm: "የሳይት ስቶር ለ3ኛ ፎቅ ዓምዶች ማፍሰሻ 250 ቦርሳ ሲሚንቶ አስቸኳይ ጥያቄ ደርሶታል።",
          category: "Material Request Notifications",
          priority: "High",
          status: "Unread",
          projectName: selectedProject || "Addis Ababa Tower Block A",
          siteName: "Bole Main Site",
          sender: "Site Engineer",
          senderRole: "Site Engineer",
          receiver: "Site Manager, Store Manager & Warehouse Manager",
          targetRoles: [UserRole.SUPER_ADMIN, UserRole.WAREHOUSE_MANAGER, UserRole.SITE_MANAGER, UserRole.STORE_MANAGER, UserRole.PROJECT_MANAGER],
          deliveryChannels: { inApp: true, push: true, email: true, sms: true },
          actionTab: "warehouseSiteStore"
        };
        break;
      case "safety":
        preset = {
          title: "Critical HSE Alert: Scaffold Lock Pin Loose on Zone 2",
          titleAm: "አስቸኳይ የደህንነት ማስጠንቀቂያ፡ የስካፎልዲንግ መቆለፊያ ፒን በዞን 2 ላላ",
          description: "Safety inspector reported unsecured cross-brace on 4th floor exterior scaffold.",
          descriptionAm: "የደህንነት ተቆጣጣሪው በ4ኛ ፎቅ ውጫዊ ስካፎልዲንግ ላይ የላላ መቆለፊያ አስመዝግቧል።",
          category: "Hazard Notifications",
          priority: "Critical",
          status: "Unread",
          projectName: selectedProject || "Addis Ababa Tower Block A",
          siteName: "Bole Main Site",
          building: "Tower A",
          floor: "4th Floor",
          sender: "HSE Inspector",
          senderRole: "HSE Officer",
          receiver: "Safety & Site Team",
          targetRoles: [UserRole.SUPER_ADMIN, UserRole.HSE_OFFICER, UserRole.PROJECT_MANAGER, UserRole.SUPERVISOR, UserRole.SITE_ENGINEER],
          deliveryChannels: { inApp: true, push: true, email: true, sms: true },
          actionTab: "safetyQuality"
        };
        break;
      case "stock":
        preset = {
          title: "Low Inventory Alert: 16mm Rebar Below Min Threshold",
          titleAm: "ዝቅተኛ የስቶክ ክምችት ማስጠንቀቂያ፡ 16 ሚሜ ብረት ከዝቅተኛው ወሰን በታች ወርዷል",
          description: "Current warehouse stock: 3.5 Tons (Safety threshold: 8.0 Tons). Urgent PO recommended.",
          descriptionAm: "አሁን በስቶር ያለው 3.5 ቶን ሲሆን ዝቅተኛው ወሰን 8.0 ቶን ነው። በአስቸኳይ ግዢ እንዲፈጸም ይጠየቃል።",
          category: "Warehouse Notifications",
          priority: "High",
          status: "Unread",
          projectName: selectedProject || "Addis Ababa Tower Block A",
          siteName: "Central Logistics Yard",
          sender: "Warehouse Inventory Engine",
          senderRole: "Warehouse Manager",
          receiver: "Procurement & Store",
          targetRoles: [UserRole.SUPER_ADMIN, UserRole.WAREHOUSE_MANAGER, UserRole.SITE_MANAGER, UserRole.STORE_MANAGER, UserRole.HEAD_OFFICE],
          deliveryChannels: { inApp: true, push: true, email: true, sms: false },
          actionTab: "warehouseSiteStore"
        };
        break;
      case "bank":
        preset = {
          title: "New Worker Bank Account Registered for Payroll",
          titleAm: "አዲስ የተመዘገበ ሠራተኛ የባንክ ሂሳብ መረጃ ገብቷል",
          description: "Worker Abebe Kebede registered CBE Bank Account #1000293848123 and Telebirr 0911223344 for direct salary transfer.",
          descriptionAm: "ሠራተኛ አበበ ከበደ የንግድ ባንክ ሂሳብ ቁጥር #1000293848123 እና ቴሌብር 0911223344 ለደመወዝ ክፍያ መዝግቧል።",
          category: "Payroll Notifications",
          priority: "Medium",
          status: "Unread",
          projectName: selectedProject || "Addis Ababa Tower Block A",
          sender: "HR Worker Registration",
          senderRole: "HR Manager",
          receiver: "Finance Manager, Director & Office Manager",
          targetRoles: [...financeErpAllowedRoles],
          deliveryChannels: { inApp: true, push: true, email: false, sms: false },
          actionTab: "financeErp"
        };
        break;
      default:
        preset = {
          title: "Real-Time Biometric Gate Clock-In Logged",
          titleAm: "የቀጥታ ባዮሜትሪክ በር መግቢያ ተመዝግቧል",
          description: "12 Workers from Concrete Crew checked in via Biometric Scanner Gate 1.",
          descriptionAm: "12 የኮንክሪት ቡድን ሠራተኞች በባዮሜትሪክ በር 1 መግቢያቸውን መዝግበዋል።",
          category: "Attendance Notifications",
          priority: "Medium",
          status: "Unread",
          projectName: selectedProject || "Addis Ababa Tower Block A",
          sender: "Biometric Turnstile #1",
          senderRole: "System Biometrics",
          receiver: "Time Keeper & Supervisors",
          targetRoles: [UserRole.SUPER_ADMIN, UserRole.TIME_KEEPER, UserRole.SUPERVISOR, UserRole.PROJECT_MANAGER],
          deliveryChannels: { inApp: true, push: true, email: false, sms: false },
          actionTab: "attendance"
        };
        break;
    }

    NotificationService.createNotification(preset);
  };

  // Filter State
  const [filters, setFilters] = useState<NotificationFilterState>({
    searchQuery: "",
    category: "ALL",
    priority: "ALL",
    status: "ALL",
    projectName: selectedProject || "ALL",
    onlyAiAlerts: false,
    dateRange: "all"
  });

  // Channel settings state
  const [channels, setChannels] = useState({
    inApp: true,
    push: true,
    email: true,
    sms: false
  });

  // Subscribe to NotificationService & sync real systemNotifications
  useEffect(() => {
    const updateList = () => {
      let combined: EnterpriseNotification[] = [];
      const readIds = NotificationService.getReadNotificationIds();

      if (systemNotifications && systemNotifications.length > 0) {
        combined = systemNotifications.map(n => adaptToEnterpriseNotification(n));
      }
      const serviceNotifs = NotificationService.getNotifications();
      const existingMap = new Map(combined.map(c => [c.id, c]));

      serviceNotifs.forEach(sn => {
        if (!existingMap.has(sn.id)) {
          combined.push(sn);
        } else {
          const existing = existingMap.get(sn.id)!;
          if (sn.status === "Read" || (sn as any).read === true || readIds.has(sn.id) || existing.status === "Read" || (existing as any).read === true) {
            existing.status = "Read";
            (existing as any).read = true;
          }
        }
      });

      // Apply persistent read state across all combined items so read notifications never revert to unread
      combined = combined.map(item => {
        if (readIds.has(item.id) || item.status === "Read" || (item as any).read === true) {
          return {
            ...item,
            status: "Read" as NotificationStatus,
            read: true
          };
        }
        return item;
      });

      const filtered = NotificationService.getNotificationsForRoleAndProject(
        currentUserRole,
        selectedProject,
        combined.length > 0 ? combined : undefined,
        currentUserId
      );
      setNotifications(NotificationService.sortNewestToOldest(filtered));
    };

    updateList();

    const unsubscribe = NotificationService.subscribe(() => {
      updateList();
    });

    return () => unsubscribe();
  }, [systemNotifications, currentUserRole, currentUserId, selectedProject]);

  // Sync project filter if top dropdown changes
  useEffect(() => {
    setFilters(prev => ({ ...prev, projectName: selectedProject || "ALL" }));
  }, [selectedProject]);

  const isItemUnread = (n: EnterpriseNotification) => {
    return NotificationService.isNotificationUnread(n, String(currentUserRole), currentUserId);
  };

  // Filtered Notifications - Strictly Sorted Newest to Oldest (new to old)
  const filteredNotifications = useMemo(() => {
    const list = notifications.filter(n => {
      // Search
      if (filters.searchQuery) {
        const q = filters.searchQuery.toLowerCase();
        const matchesTitle = (n.title || "").toLowerCase().includes(q) || (n.titleAm && n.titleAm.toLowerCase().includes(q));
        const matchesDesc = (n.description || "").toLowerCase().includes(q) || (n.descriptionAm && n.descriptionAm.toLowerCase().includes(q));
        const matchesCategory = (n.category || "").toLowerCase().includes(q);
        const matchesSender = (n.sender || "").toLowerCase().includes(q);
        const matchesProject = (n.projectName || "").toLowerCase().includes(q);
        if (!matchesTitle && !matchesDesc && !matchesCategory && !matchesSender && !matchesProject) {
          return false;
        }
      }

      // Category tab or filter
      if (selectedCategoryTab !== "ALL" && n.category !== selectedCategoryTab) {
        return false;
      }
      if (filters.category !== "ALL" && n.category !== filters.category) {
        return false;
      }

      // Priority
      if (filters.priority !== "ALL" && n.priority !== filters.priority) {
        return false;
      }

      // Status
      if (filters.status === "Archived") {
        if (!n.isArchived) return false;
      } else if (filters.status === "Unread") {
        if (!isItemUnread(n) || n.isArchived) return false;
      } else if (filters.status === "Read") {
        if (isItemUnread(n) || n.isArchived) return false;
      } else {
        if (n.isArchived) return false; // hide archived in normal views
        if (filters.status !== "ALL" && n.status !== filters.status) {
          return false;
        }
      }

      // Project
      if (filters.projectName !== "ALL" && n.projectName !== "Global System" && n.projectName !== filters.projectName) {
        return false;
      }

      // AI Only
      if (filters.onlyAiAlerts && !n.isAiGenerated) {
        return false;
      }

      // Date Range
      if (filters.dateRange !== "all") {
        const notifDate = new Date(n.date).getTime();
        const now = Date.now();
        if (filters.dateRange === "today") {
          const oneDay = 86400000;
          if (now - notifDate > oneDay) return false;
        } else if (filters.dateRange === "week") {
          const oneWeek = 86400000 * 7;
          if (now - notifDate > oneWeek) return false;
        } else if (filters.dateRange === "month") {
          const oneMonth = 86400000 * 30;
          if (now - notifDate > oneMonth) return false;
        }
      }

      return true;
    });

    return NotificationService.sortNewestToOldest(list);
  }, [notifications, filters, selectedCategoryTab, currentUserRole]);

  // Statistics
  const stats = useMemo(() => {
    const total = notifications.filter(n => !n.isArchived).length;
    const unread = notifications.filter(n => isItemUnread(n) && !n.isArchived).length;
    const critical = notifications.filter(n => n.priority === "Critical" && isItemUnread(n) && !n.isArchived).length;
    const aiGenerated = notifications.filter(n => n.isAiGenerated && !n.isArchived).length;
    const acknowledged = notifications.filter(n => (n.status === "Acknowledged" || n.status === "Completed") && !n.isArchived).length;
    return { total, unread, critical, aiGenerated, acknowledged };
  }, [notifications, currentUserRole]);

  // Priority Styles
  const getPriorityStyle = (priority: NotificationPriority) => {
    switch (priority) {
      case "Critical":
        return {
          badge: "bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/30 font-bold animate-pulse",
          border: "border-l-4 border-l-red-600 dark:border-l-red-500",
          cardBg: "bg-red-50/30 dark:bg-red-950/10 hover:bg-red-50/70 dark:hover:bg-red-950/20"
        };
      case "High":
        return {
          badge: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30 font-bold",
          border: "border-l-4 border-l-amber-500",
          cardBg: "bg-amber-50/20 dark:bg-amber-950/10 hover:bg-amber-50/50 dark:hover:bg-amber-950/20"
        };
      case "Medium":
        return {
          badge: "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/30 font-semibold",
          border: "border-l-4 border-l-blue-500",
          cardBg: "bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/60"
        };
      default:
        return {
          badge: "bg-slate-500/10 text-slate-600 dark:text-slate-400 border-slate-500/30",
          border: "border-l-4 border-l-slate-400",
          cardBg: "bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/60"
        };
    }
  };

  // Actions
  const handleMarkAllRead = () => {
    NotificationService.markAllAsRead(currentUserRole, selectedProject, currentUserId);
    if (onMarkAllAsRead) onMarkAllAsRead();
    if (onLogAudit) onLogAudit("NOTIFICATIONS_MARK_ALL_READ", `Role: ${currentUserRole}, Project: ${selectedProject}`);
  };

  const handleActionClick = (notif: EnterpriseNotification, action: "read" | "unread" | "ack" | "complete" | "snooze" | "archive" | "delete") => {
    switch (action) {
      case "read":
        NotificationService.markAsRead(notif.id, String(currentUserRole), currentUserId);
        if (onMarkAsRead) onMarkAsRead(notif.id);
        break;
      case "unread":
        // Strict system policy: Once read, a notification never reverts to unread / new
        break;
      case "ack":
        NotificationService.acknowledge(notif.id, String(currentUserRole), currentUserId);
        if (onMarkAsRead) onMarkAsRead(notif.id);
        break;
      case "complete":
        NotificationService.markAsCompleted(notif.id, String(currentUserRole), currentUserId);
        if (onMarkAsRead) onMarkAsRead(notif.id);
        break;
      case "snooze":
        NotificationService.snooze(notif.id, 4);
        break;
      case "archive":
        NotificationService.archive(notif.id);
        break;
      case "delete":
        NotificationService.deleteNotification(notif.id);
        break;
    }
    if (onLogAudit) {
      onLogAudit(`NOTIFICATION_${action.toUpperCase()}`, `Notification ID: ${notif.id}, Title: ${notif.title}`);
    }
  };

  const handleTriggerAiAlert = (type: 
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
  ) => {
    const created = NotificationService.triggerAiAlertGenerator(type);
    setShowAiGeneratorModal(false);
    if (onLogAudit) onLogAudit("AI_ALERT_GENERATED", `Alert Type: ${type}, Notification ID: ${created.id}`);
  };

  // Export CSV
  const handleExportCsv = () => {
    const headers = ["ID", "Title", "Category", "Priority", "Status", "Project", "Site", "Sender", "Date", "Time", "Is AI"];
    const rows = filteredNotifications.map(n => [
      n.id,
      `"${n.title.replace(/"/g, '""')}"`,
      `"${n.category}"`,
      n.priority,
      n.status,
      `"${n.projectName}"`,
      `"${n.siteName}"`,
      `"${n.sender}"`,
      n.date,
      n.time,
      n.isAiGenerated ? "YES" : "NO"
    ]);

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `BuildSync_Notifications_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div id="enterprise-notification-center-root" className="min-h-screen bg-slate-900 text-slate-100 p-4 lg:p-8 space-y-6">
      {/* Top Banner & Header */}
      <div className="bg-gradient-to-r from-slate-900 via-amber-950/40 to-slate-900 rounded-2xl p-6 border border-amber-500/30 shadow-xl relative overflow-hidden">
        <div className="absolute right-0 top-0 bottom-0 opacity-10 pointer-events-none flex items-center pr-10">
          <Bell className="w-64 h-64 text-amber-500" />
        </div>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
          <div>
            <div className="flex items-center space-x-3 mb-2">
              <div className="p-3 bg-amber-500/20 text-amber-400 rounded-xl border border-amber-500/40 shadow-inner">
                <Bell className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center space-x-2">
                  <h1 className="text-2xl font-black tracking-tight text-white">
                    {isAmharic ? "የማስታወቂያዎች ማዕከል (Notification Center)" : "Enterprise Notification Center"}
                  </h1>
                  <span className="px-2.5 py-0.5 text-xs font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 rounded-full flex items-center space-x-1">
                    <Radio className="w-3 h-3 text-emerald-400 animate-pulse" />
                    <span>{isAmharic ? "የቀጥታ ማስታወቂያዎች (Real-Time)" : "In-App Notifications (Real-Time)"}</span>
                  </span>
                </div>
                <p className="text-xs text-slate-300 mt-0.5">
                  {isAmharic ? "የኮንስትራክሽን ኢአርፒ ማሳወቂያዎች • የስራ ድርሻ: " : "BuildSync Smart Construction ERP • RBAC Context: "}
                  <span className="text-amber-400 font-semibold">{currentUserRole}</span>
                </p>
              </div>
            </div>
          </div>

          {/* Top Quick Actions */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Language Selector Mode */}
            <div className="bg-slate-800 p-1 rounded-xl border border-slate-700 flex items-center space-x-1 text-xs">
              <Globe className="w-3.5 h-3.5 text-amber-400 ml-1.5 mr-0.5" />
              <button
                onClick={() => setLangDisplayMode("both")}
                className={`px-2.5 py-1 rounded-lg font-bold transition-all ${
                  langDisplayMode === "both"
                    ? "bg-amber-500 text-slate-950 shadow-sm"
                    : "text-slate-300 hover:bg-slate-700"
                }`}
                title="English & Amharic Dual View"
              >
                ሁለቱም (Both)
              </button>
              <button
                onClick={() => setLangDisplayMode("am")}
                className={`px-2.5 py-1 rounded-lg font-bold transition-all ${
                  langDisplayMode === "am"
                    ? "bg-amber-500 text-slate-950 shadow-sm"
                    : "text-slate-300 hover:bg-slate-700"
                }`}
                title="Amharic Only Mode"
              >
                አማርኛ
              </button>
              <button
                onClick={() => setLangDisplayMode("en")}
                className={`px-2.5 py-1 rounded-lg font-bold transition-all ${
                  langDisplayMode === "en"
                    ? "bg-amber-500 text-slate-950 shadow-sm"
                    : "text-slate-300 hover:bg-slate-700"
                }`}
                title="English Only Mode"
              >
                English
              </button>
            </div>

            <button
              id="btn-trigger-ai-generator"
              onClick={() => setShowAiGeneratorModal(true)}
              className="px-3.5 py-2.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-slate-950 font-black text-xs rounded-xl shadow-lg transition-all flex items-center space-x-2"
            >
              <Sparkles className="w-4 h-4 text-slate-950" />
              <span>{isAmharic ? "የኤአይ ማስጠንቀቂያ ሙከራ" : "የኤአይ ማስጠንቀቂያዎች (AI Alert Sim)"}</span>
            </button>

            <button
              id="btn-channel-settings"
              onClick={() => setShowChannelSettingsModal(true)}
              className="px-3.5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl text-xs font-bold transition-all flex items-center space-x-2"
            >
              <Smartphone className="w-4 h-4 text-amber-400" />
              <span>{isAmharic ? "የመቀበያ መንገዶች" : "የመቀበያ መንገዶች (Channels)"}</span>
            </button>

            <button
              id="btn-export-notifications"
              onClick={handleExportCsv}
              className="px-3.5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl text-xs font-bold transition-all flex items-center space-x-2"
            >
              <Download className="w-4 h-4 text-blue-400" />
              <span>{isAmharic ? "በCSV አውርድ" : "Export CSV"}</span>
            </button>

            {stats.unread > 0 && (
              <button
                id="btn-mark-all-read-main"
                onClick={handleMarkAllRead}
                className="px-3.5 py-2.5 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/40 rounded-xl text-xs font-bold transition-all flex items-center space-x-2"
              >
                <CheckCheck className="w-4 h-4 text-emerald-400" />
                <span>{isAmharic ? "ሁሉንም አንብብ" : "ሁሉንም አንብብ (Mark Read)"}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Metric Cards Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-4 flex items-center justify-between shadow-md">
          <div>
            <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider">
              {isAmharic ? "ጠቅላላ ንቁ" : "Total Active"}
            </p>
            <p className="text-2xl font-black text-white mt-1">{stats.total}</p>
          </div>
          <div className="p-3 bg-slate-700/50 rounded-xl text-slate-300">
            <Bell className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-amber-950/30 border border-amber-500/30 rounded-2xl p-4 flex items-center justify-between shadow-md">
          <div>
            <p className="text-xs text-amber-300 font-semibold uppercase tracking-wider">
              {isAmharic ? "ያልተነበቡ ማንቂያዎች" : "Unread Alerts"}
            </p>
            <p className="text-2xl font-black text-amber-400 mt-1">{stats.unread}</p>
          </div>
          <div className="p-3 bg-amber-500/20 rounded-xl text-amber-400">
            <Radio className="w-5 h-5 animate-pulse" />
          </div>
        </div>

        <div className="bg-red-950/30 border border-red-500/30 rounded-2xl p-4 flex items-center justify-between shadow-md">
          <div>
            <p className="text-xs text-red-300 font-semibold uppercase tracking-wider">
              {isAmharic ? "አስቸኳይ ደረጃ" : "Critical Priority"}
            </p>
            <p className="text-2xl font-black text-red-400 mt-1">{stats.critical}</p>
          </div>
          <div className="p-3 bg-red-500/20 rounded-xl text-red-400">
            <ShieldAlert className="w-5 h-5 animate-bounce" />
          </div>
        </div>

        <div className="bg-indigo-950/30 border border-indigo-500/30 rounded-2xl p-4 flex items-center justify-between shadow-md">
          <div>
            <p className="text-xs text-indigo-300 font-semibold uppercase tracking-wider">
              {isAmharic ? "በአይአይ የተፈጠሩ" : "AI Generated"}
            </p>
            <p className="text-2xl font-black text-indigo-400 mt-1">{stats.aiGenerated}</p>
          </div>
          <div className="p-3 bg-indigo-500/20 rounded-xl text-indigo-400">
            <Sparkles className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-emerald-950/30 border border-emerald-500/30 rounded-2xl p-4 flex items-center justify-between shadow-md col-span-2 sm:col-span-1">
          <div>
            <p className="text-xs text-emerald-300 font-semibold uppercase tracking-wider">
              {isAmharic ? "የተረጋገጡ / የተጠናቀቁ" : "Acknowledged"}
            </p>
            <p className="text-2xl font-black text-emerald-400 mt-1">{stats.acknowledged}</p>
          </div>
          <div className="p-3 bg-emerald-500/20 rounded-xl text-emerald-400">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Real-Time Device Push & Instant Notification Gateway */}
      <div className="bg-gradient-to-r from-slate-900 via-amber-950/20 to-slate-900 border border-amber-500/30 rounded-2xl p-4 shadow-lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Status info */}
          <div className="flex items-start space-x-3">
            <div className="p-2.5 bg-amber-500/20 text-amber-400 rounded-xl border border-amber-500/30 flex-shrink-0 mt-0.5">
              <Radio className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h3 className="text-sm font-bold text-white">
                  የቀጥታ ስልክና ብሮውዘር ማስታወቂያዎች (Live Device Push & Audio Chimes)
                </h3>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                  browserPermission === "granted"
                    ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                    : "bg-amber-500/20 text-amber-300 border-amber-500/40"
                }`}>
                  {browserPermission === "granted" ? "✓ Push Active (ንቁ)" : "⚠ Permission Needed"}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-1 max-w-2xl leading-relaxed">
                በስቶር ውስጥ አዲስ እቃ ሲመጣ፣ የዕቃ ጥያቄ ሲቀርብ፣ ወይም አስቸኳይ የደህንነት ማስጠንቀቂያ ሲከሰት ያለ ምንም መዘግየት በድምፅ እና በስልክ/ኮምፒውተር ማሳወቂያ በቀጥታ ይደርስዎታል።
              </p>
            </div>
          </div>

          {/* Quick controls */}
          <div className="flex flex-wrap items-center gap-2">
            {browserPermission !== "granted" && (
              <button
                id="btn-enable-browser-push-main"
                onClick={handleRequestPermission}
                className="px-3.5 py-2 bg-amber-500 hover:bg-amber-600 active:scale-95 text-slate-950 font-bold text-xs rounded-xl shadow-md transition-all flex items-center space-x-1.5"
              >
                <Smartphone className="w-4 h-4" />
                <span>ማስታወቂያዎችን አብራ / ፍቀድ (Enable)</span>
              </button>
            )}

            <button
              onClick={toggleSound}
              className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-all flex items-center space-x-1.5 ${
                isSoundOn
                  ? "bg-amber-500/20 border-amber-500/40 text-amber-300 hover:bg-amber-500/30"
                  : "bg-slate-800 border-slate-700 text-slate-400 hover:text-white"
              }`}
              title={isSoundOn ? "Mute chime sound" : "Unmute chime sound"}
            >
              <Volume2 className={`w-4 h-4 ${isSoundOn ? "text-amber-400" : "text-slate-500"}`} />
              <span>{isSoundOn ? "ድምፅ በርቷል (Sound ON)" : "ድምፅ ጠፍቷል (Muted)"}</span>
            </button>

            {/* Quick Test Presets Dropdown */}
            <div className="relative group">
              <button
                id="btn-send-real-test-alert"
                onClick={() => sendRealNotificationPreset("material")}
                className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center space-x-1.5"
              >
                <Sparkles className="w-4 h-4 text-amber-300" />
                <span>የቀጥታ የሙከራ ጥሪ (Test Live Alert)</span>
              </button>
            </div>
          </div>
        </div>

        {/* Live Preset Test Triggers row */}
        <div className="mt-3 pt-3 border-t border-slate-800 flex flex-wrap items-center gap-2 text-xs">
          <span className="text-[11px] font-semibold text-slate-400">የተግባራዊ ማስታወቂያ ሙከራዎች (Test Real Workflows):</span>
          <button
            onClick={() => sendRealNotificationPreset("material")}
            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 hover:border-amber-500/40 transition-colors"
          >
            📦 የዕቃ ጥያቄ (Material Request)
          </button>
          <button
            onClick={() => sendRealNotificationPreset("safety")}
            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-red-300 border border-slate-700 hover:border-red-500/40 transition-colors"
          >
            ⚠️ አስቸኳይ ደህንነት (Safety HSE)
          </button>
          <button
            onClick={() => sendRealNotificationPreset("stock")}
            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 hover:border-amber-500/40 transition-colors"
          >
            📉 የስቶክ ክምችት ማነስ (Low Stock)
          </button>
          <button
            onClick={() => sendRealNotificationPreset("bank")}
            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-slate-700 hover:border-emerald-500/40 transition-colors"
          >
            💳 አዲስ የባንክ አካውንት (Bank Reg)
          </button>
          <button
            onClick={() => sendRealNotificationPreset("attendance")}
            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-blue-300 border border-slate-700 hover:border-blue-500/40 transition-colors"
          >
            🕒 ባዮሜትሪክ መገኘት (Biometric Gate)
          </button>
        </div>
      </div>

      {/* Horizontal Category Chips Bar (Scrollable) */}
      <div className="bg-slate-800/90 border border-slate-700/80 rounded-2xl p-3 shadow-md">
        <div className="flex items-center justify-between mb-2 px-1">
          <span className="text-xs font-bold text-slate-300 flex items-center space-x-1.5">
            <Layers className="w-4 h-4 text-amber-400" />
            <span>{isAmharic ? `በምድብ አጣራ (${ALL_CATEGORIES.length} ምድቦች)` : `Filter by Category (${ALL_CATEGORIES.length} Categories)`}</span>
          </span>

          {selectedCategoryTab !== "ALL" && (
            <button
              onClick={() => setSelectedCategoryTab("ALL")}
              className="text-xs text-amber-400 hover:underline font-semibold cursor-pointer"
            >
              {isAmharic ? "ሁሉንም ምድቦች አሳይ" : "Reset Category Filter"}
            </button>
          )}
        </div>

        <div className="flex items-center space-x-2 overflow-x-auto pb-1 scrollbar-thin scrollbar-thumb-slate-700">
          <button
            onClick={() => setSelectedCategoryTab("ALL")}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
              selectedCategoryTab === "ALL"
                ? "bg-amber-500 text-slate-950 shadow-md"
                : "bg-slate-700/60 text-slate-300 hover:bg-slate-700"
            }`}
          >
            {isAmharic ? `ሁሉም ምድቦች (${notifications.filter(n => !n.isArchived).length})` : `All Categories (${notifications.filter(n => !n.isArchived).length})`}
          </button>

          {ALL_CATEGORIES.map((cat) => {
            const count = notifications.filter(n => n.category === cat && !n.isArchived).length;
            return (
              <button
                key={cat}
                onClick={() => setSelectedCategoryTab(cat)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition-all flex items-center space-x-1.5 cursor-pointer ${
                  selectedCategoryTab === cat
                    ? "bg-amber-500 text-slate-950 font-bold shadow-md"
                    : count > 0
                    ? "bg-slate-700/80 text-amber-200 hover:bg-slate-700 border border-amber-500/20"
                    : "bg-slate-900/40 text-slate-400 hover:bg-slate-800 border border-slate-800"
                }`}
              >
                <span>{isAmharic ? (CATEGORY_LABELS_AM[cat] || cat) : cat.replace(" Notifications", "")}</span>
                {count > 0 && (
                  <span className={`px-1.5 py-0.2 text-[10px] rounded-full font-bold ${
                    selectedCategoryTab === cat ? "bg-slate-950 text-amber-400" : "bg-amber-500/20 text-amber-300"
                  }`}>
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Filter & Search Control Bar */}
      <div className="bg-slate-800/90 border border-slate-700/80 rounded-2xl p-4 space-y-4 shadow-lg">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          {/* Search */}
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              placeholder={isAmharic ? "ማስታወቂያዎችን በርዕስ፣ ላኪ፣ ፕሮጀክት ወይም ቦታ ይፈልጉ..." : "Search notifications by title, sender, project, location..."}
              value={filters.searchQuery}
              onChange={(e) => setFilters(prev => ({ ...prev, searchQuery: e.target.value }))}
              className="w-full bg-slate-900/90 text-slate-100 placeholder-slate-400 text-xs pl-10 pr-4 py-2.5 rounded-xl border border-slate-700 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
            />
            {filters.searchQuery && (
              <button
                onClick={() => setFilters(prev => ({ ...prev, searchQuery: "" }))}
                className="absolute right-3 top-3 text-slate-400 hover:text-slate-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Priority Filter */}
          <div className="md:col-span-2">
            <select
              value={filters.priority}
              onChange={(e) => setFilters(prev => ({ ...prev, priority: e.target.value as any }))}
              className="w-full bg-slate-900/90 text-slate-100 text-xs px-3 py-2.5 rounded-xl border border-slate-700 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
            >
              <option value="ALL">{isAmharic ? "ሁሉም ደረጃዎች" : "All Priorities"}</option>
              <option value="Critical">{isAmharic ? "🔴 ወሳኝ / አስቸኳይ" : "🔴 Critical Only"}</option>
              <option value="High">{isAmharic ? "🟠 ከፍተኛ" : "🟠 High Only"}</option>
              <option value="Medium">{isAmharic ? "🔵 መካከለኛ" : "🔵 Medium Only"}</option>
              <option value="Low">{isAmharic ? "⚪ ዝቅተኛ" : "⚪ Low Only"}</option>
            </select>
          </div>

          {/* Status Filter */}
          <div className="md:col-span-2">
            <select
              value={filters.status}
              onChange={(e) => setFilters(prev => ({ ...prev, status: e.target.value as any }))}
              className="w-full bg-slate-900/90 text-slate-100 text-xs px-3 py-2.5 rounded-xl border border-slate-700 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
            >
              <option value="ALL">{isAmharic ? "ሁሉም ሁኔታዎች" : "All Statuses"}</option>
              <option value="Unread">{isAmharic ? "ያልተነበቡ" : "Unread"}</option>
              <option value="Read">{isAmharic ? "የተነበቡ" : "Read"}</option>
              <option value="Acknowledged">{isAmharic ? "የተረጋገጡ" : "Acknowledged"}</option>
              <option value="Completed">{isAmharic ? "የተጠናቀቁ" : "Completed"}</option>
              <option value="Archived">{isAmharic ? "📂 ማህደር የገቡ" : "📂 Archived"}</option>
            </select>
          </div>

          {/* Date Range Filter */}
          <div className="md:col-span-3 flex items-center space-x-2">
            <select
              value={filters.dateRange}
              onChange={(e) => setFilters(prev => ({ ...prev, dateRange: e.target.value as any }))}
              className="w-full bg-slate-900/90 text-slate-100 text-xs px-3 py-2.5 rounded-xl border border-slate-700 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
            >
              <option value="all">{isAmharic ? "ሁሉም ቀናት" : "All Dates"}</option>
              <option value="today">{isAmharic ? "የዛሬ ብቻ" : "Today Only"}</option>
              <option value="week">{isAmharic ? "ያለፉት 7 ቀናት" : "Past 7 Days"}</option>
              <option value="month">{isAmharic ? "ያለፉት 30 ቀናት" : "Past 30 Days"}</option>
            </select>

            {/* AI Only Toggle Button */}
            <button
              onClick={() => setFilters(prev => ({ ...prev, onlyAiAlerts: !prev.onlyAiAlerts }))}
              className={`px-3 py-2.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 whitespace-nowrap transition-all border cursor-pointer ${
                filters.onlyAiAlerts
                  ? "bg-indigo-600 text-white border-indigo-400 shadow-md"
                  : "bg-slate-900/80 text-slate-300 border-slate-700 hover:bg-slate-800"
              }`}
            >
              <Sparkles className={`w-3.5 h-3.5 ${filters.onlyAiAlerts ? "text-amber-300" : "text-indigo-400"}`} />
              <span>{isAmharic ? "አይአይ ብቻ" : "AI Only"}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Notifications List View */}
      <div className="space-y-3">
        <div className="flex items-center justify-between px-1 text-xs text-slate-400">
          <span>
            {isAmharic ? "የሚታዩት " : "Showing "}<strong className="text-slate-200">{filteredNotifications.length}</strong>{isAmharic ? " ማስታወቂያዎች" : " notifications"}
          </span>

          <div className="flex items-center space-x-2">
            <span className="text-[11px] text-slate-400">{isAmharic ? "ቅደም ተከተል፡ አዲስ መጀመሪያ" : "Sort: Newest First"}</span>
          </div>
        </div>

        {filteredNotifications.length === 0 ? (
          <div className="bg-slate-800/60 border border-slate-700/60 rounded-2xl p-12 text-center text-slate-400 space-y-3">
            <CheckCheck className="w-12 h-12 text-emerald-400/50 mx-auto" />
            <h3 className="text-lg font-bold text-slate-200">{isAmharic ? "ምንም ማስታወቂያ አልተገኘም" : "No Notifications Match Filters"}</h3>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              {isAmharic ? "የፍለጋ ቃላትን ወይም የማጣሪያ አማራጮችን በማስተካከል እንደገና ይሞክሩ።" : "Try adjusting search terms, resetting category filters, or switching project contexts."}
            </p>
            <button
              onClick={() => {
                setFilters({
                  searchQuery: "",
                  category: "ALL",
                  priority: "ALL",
                  status: "ALL",
                  projectName: "ALL",
                  onlyAiAlerts: false,
                  dateRange: "all"
                });
                setSelectedCategoryTab("ALL");
              }}
              className="px-4 py-2 bg-amber-500 text-slate-950 font-bold text-xs rounded-xl hover:bg-amber-600 transition-colors cursor-pointer"
            >
              {isAmharic ? "ሁሉንም ማጣሪያዎች አጽዳ" : "Clear All Filters"}
            </button>
          </div>
        ) : (
          filteredNotifications.map((notif) => {
            const style = getPriorityStyle(notif.priority);

            return (
              <div
                key={notif.id}
                className={`border rounded-2xl p-4 transition-all duration-200 shadow-md ${style.border} ${style.cardBg} ${
                  isItemUnread(notif)
                    ? "border-amber-500/40 ring-1 ring-amber-500/20"
                    : "border-slate-800"
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  {/* Left Metadata & Body */}
                  <div className="space-y-2 flex-1 min-w-0">
                    {/* Header Chips */}
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className={`px-2.5 py-0.5 rounded-full border text-[10px] uppercase font-bold tracking-wider ${style.badge}`}>
                        {isAmharic ? (notif.priority === "Critical" ? "ወሳኝ" : notif.priority === "High" ? "ከፍተኛ" : notif.priority === "Medium" ? "መካከለኛ" : "ዝቅተኛ") : notif.priority}
                      </span>

                      <span className="px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700 text-[10px] font-semibold">
                        {isAmharic ? (CATEGORY_LABELS_AM[notif.category] || notif.category) : notif.category}
                      </span>

                      {notif.isAiGenerated && (
                        <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 text-[10px] font-bold flex items-center space-x-1">
                          <Sparkles className="w-3 h-3 text-amber-300" />
                          <span>AI Engine ({Math.round((notif.aiConfidence || 0.95) * 100)}%)</span>
                        </span>
                      )}

                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${
                        isItemUnread(notif)
                          ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                          : notif.status === "Acknowledged"
                          ? "bg-blue-500/20 text-blue-300 border border-blue-500/40"
                          : notif.status === "Completed"
                          ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                          : "bg-slate-700/60 text-slate-400"
                      }`}>
                        {isItemUnread(notif) ? (isAmharic ? "ያልተነበበ" : "Unread") : notif.status === "Unread" ? (isAmharic ? "የተነበበ" : "Read") : notif.status === "Acknowledged" ? (isAmharic ? "የተረጋገጠ" : "Acknowledged") : notif.status === "Completed" ? (isAmharic ? "የተጠናቀቀ" : "Completed") : notif.status}
                      </span>

                      <span className="text-[11px] text-slate-400 ml-auto flex items-center space-x-1">
                        <Clock className="w-3 h-3 inline mr-0.5" />
                        <span>{notif.date} at {notif.time}</span>
                      </span>
                    </div>

                    {/* Titles (EN & Amharic) */}
                    <div>
                      {(langDisplayMode === "both" || langDisplayMode === "en") && (
                        <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                          <span>{notif.title}</span>
                        </h3>
                      )}
                      {(langDisplayMode === "both" || langDisplayMode === "am") && (notif.titleAm || notif.title) && (
                        <p className={`font-semibold text-amber-200/90 ${langDisplayMode === "am" ? "text-sm sm:text-base text-white font-bold" : "text-xs mt-0.5"}`}>
                          {notif.titleAm || notif.title}
                        </p>
                      )}
                    </div>

                    {/* Descriptions */}
                    {(langDisplayMode === "both" || langDisplayMode === "en") && (
                      <p className="text-xs text-slate-300 leading-relaxed">
                        {notif.description}
                      </p>
                    )}
                    {(langDisplayMode === "both" || langDisplayMode === "am") && (notif.descriptionAm || notif.description) && (
                      <p className={`text-xs text-slate-300 leading-relaxed ${langDisplayMode === "both" ? "text-slate-400 italic" : ""}`}>
                        {notif.descriptionAm || notif.description}
                      </p>
                    )}

                    {/* Location & Sender Tags */}
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400 pt-1">
                      <span className="flex items-center space-x-1 text-slate-300">
                        <Building2 className="w-3.5 h-3.5 text-amber-400" />
                        <strong className="text-white">{notif.projectName}</strong>
                      </span>

                      {notif.siteName && (
                        <span className="flex items-center space-x-1">
                          <MapPin className="w-3.5 h-3.5 text-slate-400" />
                          <span>{notif.siteName}</span>
                        </span>
                      )}

                      {(notif.building || notif.floor || notif.zone) && (
                        <span className="flex items-center space-x-1 bg-slate-800/80 px-2 py-0.5 rounded-lg border border-slate-700 text-slate-300">
                          <Layers className="w-3 h-3 text-indigo-400" />
                          <span>
                            {[notif.building, notif.floor, notif.zone].filter(Boolean).join(" • ")}
                          </span>
                        </span>
                      )}

                      <span className="flex items-center space-x-1 text-slate-400">
                        <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
                        <span>{isAmharic ? "ላኪ: " : "Sender: "}<strong>{notif.sender}</strong> ({notif.senderRole || (isAmharic ? "ሲስተም" : "System")})</span>
                      </span>
                    </div>
                  </div>

                  {/* Right Action Buttons Toolbar */}
                  <div className="flex flex-wrap lg:flex-col items-center justify-end gap-2 pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-800">
                    <div className="flex items-center space-x-1.5">
                      {isItemUnread(notif) ? (
                        <button
                          onClick={() => handleActionClick(notif, "read")}
                          className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs rounded-xl shadow transition-all flex items-center space-x-1 cursor-pointer"
                          title={isAmharic ? "እንደተነበበ ምልክት አድርግ" : "Mark as Read"}
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>{isAmharic || langDisplayMode === "am" ? "አንብብ" : "Read"}</span>
                        </button>
                      ) : (
                        <div
                          className="px-2.5 py-1.5 bg-slate-800/80 text-emerald-400 text-xs font-semibold rounded-xl border border-emerald-500/30 flex items-center space-x-1"
                          title="Already Read / የተነበበ"
                        >
                          <CheckCheck className="w-3.5 h-3.5 text-emerald-400" />
                          <span>{isAmharic || langDisplayMode === "am" ? "የተነበበ" : "Read"}</span>
                        </div>
                      )}

                      {notif.status !== "Acknowledged" && notif.status !== "Completed" && (
                        <button
                          onClick={() => handleActionClick(notif, "ack")}
                          className="px-3 py-1.5 bg-blue-600/30 hover:bg-blue-600/50 text-blue-300 border border-blue-500/40 text-xs font-bold rounded-xl transition-all flex items-center space-x-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{isAmharic ? "አረጋግጥ" : "Acknowledge"}</span>
                        </button>
                      )}

                      <button
                        onClick={() => handleActionClick(notif, "snooze")}
                        className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 rounded-xl text-xs transition-all"
                        title="Snooze 4 Hours"
                      >
                        <Clock className="w-3.5 h-3.5" />
                      </button>

                      <button
                        onClick={() => {
                          setSelectedNotif(notif);
                          if (isItemUnread(notif)) {
                            handleActionClick(notif, "read");
                          }
                        }}
                        className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 rounded-xl text-xs transition-all"
                        title="View Full Details"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>

                      <button
                        onClick={() => handleActionClick(notif, "archive")}
                        className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-amber-400 border border-slate-700 rounded-xl text-xs transition-all"
                        title="Archive"
                      >
                        <Archive className="w-3.5 h-3.5" />
                      </button>

                      <button
                        onClick={() => handleActionClick(notif, "delete")}
                        className="p-2 bg-slate-800 hover:bg-red-900/40 text-slate-400 hover:text-red-400 border border-slate-700 rounded-xl text-xs transition-all"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {notif.actionTab &&
                      onNavigateToTab &&
                      !isTemporarilyDisabled(notif.actionTab) &&
                      (notif.actionTab !== "financeErp" || canAccessFinanceErp(currentUserRole)) && (
                      <button
                        onClick={() => onNavigateToTab(notif.actionTab!)}
                        className="w-full px-3 py-1.5 bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-amber-400 font-bold border border-amber-500/40 rounded-xl text-xs transition-all flex items-center justify-center space-x-1.5 cursor-pointer"
                      >
                        <span>{isAmharic || langDisplayMode === "am" ? "ወደ ክፍሉ ሂድ" : "Open Module"}</span>
                        <ExternalLink className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* AI Generator Simulator Modal */}
      {/* Trigger Test Notification Modal */}
      {showAiGeneratorModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-amber-500/40 rounded-2xl max-w-xl w-full p-6 space-y-5 shadow-2xl animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center space-x-2 text-amber-400">
                <Sparkles className="w-5 h-5" />
                <h3 className="font-black text-lg text-white">
                  {isAmharic ? "የሙከራ ማስታወቂያ መላኪያ (Test Alert)" : "Send Test Notification (Admin Only)"}
                </h3>
              </div>
              <button
                onClick={() => setShowAiGeneratorModal(false)}
                className="p-1 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-300">
              {isAmharic 
                ? "ከታች ካሉት የማስጠንቀቂያ አይነቶች አንዱን በመምረጥ የቀጥታ ማሳወቂያ ሙከራ በሲስተሙ ላይ ይላኩ፦" 
                : "Select an automated alert type below to send a test notification across all authorized user views in real-time:"}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[360px] overflow-y-auto pr-1">
              {[
                { type: "lowStock", labelEn: "📦 Low Warehouse Stock", labelAm: "📦 ዝቅተኛ የስቶክ ክምችት", descEn: "Chemical & rebar depletion alert", descAm: "የኬሚካል እና የብረት እቃዎች ክምችት ማነስ" },
                { type: "missingPanels", labelEn: "🏗️ Missing Panels", labelAm: "🏗️ የጎደሉ ፓነሎች", descEn: "Aluminum formwork missing deck panels", descAm: "የተሰረቁ ወይም የጠፉ የአሉሚኒየም ዴክ ፓነሎች" },
                { type: "delayedDelivery", labelEn: "🚚 Delayed Delivery", labelAm: "🚚 የዘገየ የትራንስፖርት ርክክብ", descEn: "Transit truck GPS delay alert", descAm: "በመንገድ ላይ የቆየ የጭነት መኪና" },
                { type: "budgetOverrun", labelEn: "💰 Budget Overrun", labelAm: "💰 የበጀት ማለፍ ማስጠንቀቂያ", descEn: "EVM variance cost overrun spike", descAm: "ከተያዘው በጀት በላይ የወጣ ወጪ ማንቂያ" },
                { type: "attendanceAnomaly", labelEn: "👥 Attendance Anomaly", labelAm: "👥 ያልተለመደ የመገኘት ምልክት", descEn: "Duplicate face/GPS scan fraud check", descAm: "ተደጋጋሚ ወይም አጠራጣሪ የመገኘት ምዝገባ" },
                { type: "safetyRisk", labelEn: "⚠️ Safety Risk", labelAm: "⚠️ የደህንነት ስጋት", descEn: "Unsecured perimeter cable vision detection", descAm: "ያልታሰሩ ገመዶች እና ከፍታ ላይ ያሉ አደጋዎች" },
                { type: "materialShortage", labelEn: "📋 Material Shortage", labelAm: "📋 የቁሳቁስ እጥረት ትንበያ", descEn: "Tie rod supply forecast shortage", descAm: "የታይሮድ እና ፒን እጥረት ሊያጋጥም ይችላል" },
                { type: "equipmentMaintenance", labelEn: "⚙️ Maintenance Due", labelAm: "⚙️ የማሽነሪ ጥገና ጊዜ", descEn: "Tower crane cable strain telemetry", descAm: "የክሬን እና ማሽነሪዎች የዘይትና ኬብል ጥገና" },
                { type: "projectDelay", labelEn: "⏱️ Project Delay", labelAm: "⏱️ የግንባታ መዘግየት", descEn: "Concrete cure climate SLA extension", descAm: "የኮንክሪት ማድረቂያ እና የጊዜ መርሃ-ግብር ማራዘሚያ" },
                { type: "unusualActivity", labelEn: "🔒 Security Patrol", labelAm: "🔒 የጥበቃ እና ደህንነት ማንቂያ", descEn: "Late night unauthorized movement", descAm: "በምሽት ያልተፈቀደ የሰው እንቅስቃሴ በሳይት ላይ" }
              ].map(item => (
                <button
                  key={item.type}
                  onClick={() => handleTriggerAiAlert(item.type as any)}
                  className="p-3 bg-slate-800/90 hover:bg-amber-500/20 hover:border-amber-500/50 border border-slate-700/80 rounded-xl text-left transition-all group cursor-pointer"
                >
                  <p className="text-xs font-bold text-white group-hover:text-amber-300">
                    {isAmharic ? item.labelAm : item.labelEn}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {isAmharic ? item.descAm : item.descEn}
                  </p>
                </button>
              ))}
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-800">
              <button
                onClick={() => setShowAiGeneratorModal(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs rounded-xl cursor-pointer"
              >
                {isAmharic ? "ዝጋ" : "Close"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delivery Channels Settings Modal */}
      {showChannelSettingsModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-5 shadow-2xl animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center space-x-2 text-amber-400">
                <Smartphone className="w-5 h-5" />
                <h3 className="font-black text-base text-white">
                  {isAmharic ? "የማስታወቂያ መቀበያ መንገዶች ማስተካከያ" : "Delivery Channel Configuration"}
                </h3>
              </div>
              <button
                onClick={() => setShowChannelSettingsModal(false)}
                className="p-1 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-300">
              {isAmharic 
                ? `ለተጠቃሚ ሚና (${currentUserRole}) የሚደርሱትን ማስታወቂያዎች መቀበያ መንገድ ይምረጡ፦` 
                : `Configure delivery methods for role-based notifications for ${currentUserRole}:`}
            </p>

            <div className="space-y-3">
              {[
                { key: "inApp", labelEn: "In-App Notification Center", labelAm: "በመተግበሪያው ውስጥ ማሳወቂያ", icon: Bell, descEn: "Real-time popover & top bar bell badge", descAm: "በአናት ባር ላይ የሚታይ ደወልና ባጅ" },
                { key: "push", labelEn: "In-App System Alerts", labelAm: "የቀጥታ ስክሪን ባነር ማንቂያ", icon: Radio, descEn: "Instant in-app notification alerts", descAm: "በስክሪኑ ላይ ተንሳፋፊ ፈጣን ማስታወቂያ" },
                { key: "email", labelEn: "Email Notifications", labelAm: "የኢሜይል ማስታወቂያዎች", icon: Mail, descEn: "Digest and critical instant emails", descAm: "ለዋና ዋና ጉዳዮች ወደ ኢሜይል የሚላክ" },
                { key: "sms", labelEn: "SMS Urgent Alerts", labelAm: "የአጭር የጽሑፍ መልእክት (SMS)", icon: MessageSquare, descEn: "SMS for critical safety & budget overruns", descAm: "ለከፍተኛ አደጋ እና የበጀት ጉዳዮች በSMS" }
              ].map(ch => (
                <div key={ch.key} className="flex items-center justify-between p-3 bg-slate-800/80 rounded-xl border border-slate-700/80">
                  <div className="flex items-center space-x-3">
                    <ch.icon className="w-4 h-4 text-amber-400" />
                    <div>
                      <p className="text-xs font-bold text-white">{isAmharic ? ch.labelAm : ch.labelEn}</p>
                      <p className="text-[10px] text-slate-400">{isAmharic ? ch.descAm : ch.descEn}</p>
                    </div>
                  </div>

                  <input
                    type="checkbox"
                    checked={(channels as any)[ch.key]}
                    onChange={(e) => setChannels(prev => ({ ...prev, [ch.key]: e.target.checked }))}
                    className="w-4 h-4 rounded text-amber-500 focus:ring-amber-500 bg-slate-900 border-slate-700 cursor-pointer"
                  />
                </div>
              ))}
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-800">
              <button
                onClick={() => setShowChannelSettingsModal(false)}
                className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs rounded-xl shadow cursor-pointer"
              >
                {isAmharic ? "ምርጫዎችን አስቀምጥ" : "Save Channel Preferences"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Notification Full Detail Modal */}
      {selectedNotif && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-2xl w-full p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center space-x-2">
                <span className={`px-2.5 py-0.5 rounded-full border text-[10px] uppercase font-bold ${getPriorityStyle(selectedNotif.priority).badge}`}>
                  {selectedNotif.priority} Priority
                </span>
                <span className="text-xs font-bold text-amber-400">{selectedNotif.category}</span>
              </div>

              <button
                onClick={() => setSelectedNotif(null)}
                className="p-1 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <h2 className="text-lg font-bold text-white">{selectedNotif.title}</h2>
              {selectedNotif.titleAm && (
                <p className="text-xs text-amber-200 font-medium mt-1">{selectedNotif.titleAm}</p>
              )}
            </div>

            <div className="p-3 bg-slate-800/80 rounded-xl border border-slate-700 text-xs text-slate-200 space-y-2">
              <p>{selectedNotif.description}</p>
              {selectedNotif.descriptionAm && (
                <p className="text-slate-400 italic pt-1 border-t border-slate-700/60">{selectedNotif.descriptionAm}</p>
              )}
            </div>

            {/* REQUIREMENT 9: IN-APP NOTIFICATION - DAILY MATERIAL MOVEMENT CARD */}
            {(selectedNotif.category === "Daily Report Notifications" || selectedNotif.actionPayload?.dailyReportId) && (
              <div className="p-4 bg-slate-950 border border-cyan-500/40 rounded-xl space-y-3 shadow-lg">
                <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/40">
                      DAILY MATERIAL MOVEMENT
                    </span>
                    <span className="text-xs font-bold text-white">
                      Report Date: {selectedNotif.actionPayload?.reportDate || selectedNotif.date}
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-400 font-mono">
                    ID: {selectedNotif.actionPayload?.dailyReportId || "DMR-TODAY"}
                  </span>
                </div>

                {/* Metric Summary Grid (Prompt 9) */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs font-mono">
                  <div className="p-2.5 bg-slate-900 rounded-lg border border-slate-800">
                    <span className="text-[9px] text-slate-400 block font-sans">Total Issued</span>
                    <span className="font-black text-amber-400 text-sm">
                      {selectedNotif.actionPayload?.totalIssued ?? 145}
                    </span>
                  </div>
                  <div className="p-2.5 bg-slate-900 rounded-lg border border-slate-800">
                    <span className="text-[9px] text-slate-400 block font-sans">Total Returned</span>
                    <span className="font-black text-cyan-400 text-sm">
                      {selectedNotif.actionPayload?.totalReturned ?? 38}
                    </span>
                  </div>
                  <div className="p-2.5 bg-slate-900 rounded-lg border border-slate-800">
                    <span className="text-[9px] text-slate-400 block font-sans">Net Movement</span>
                    <span className="font-black text-white text-sm">
                      {selectedNotif.actionPayload?.netMovement ?? 107}
                    </span>
                  </div>
                  <div className="p-2.5 bg-slate-900 rounded-lg border border-slate-800">
                    <span className="text-[9px] text-slate-400 block font-sans">Damaged Returns</span>
                    <span className="font-black text-rose-400 text-sm">
                      {selectedNotif.actionPayload?.damagedCount ?? 3}
                    </span>
                  </div>
                  <div className="p-2.5 bg-slate-900 rounded-lg border border-slate-800">
                    <span className="text-[9px] text-slate-400 block font-sans">Missing Items</span>
                    <span className="font-black text-red-500 text-sm">
                      {selectedNotif.actionPayload?.missingCount ?? 1}
                    </span>
                  </div>
                </div>

                {/* Multiple Site Stores Breakdown & Projects (Prompt 9 & 10) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div className="p-2.5 bg-slate-900/90 rounded-lg border border-slate-800">
                    <span className="text-[10px] text-slate-400 font-bold block mb-1">Site Stores Breakdown:</span>
                    <div className="space-y-1 font-mono text-[11px] text-slate-300">
                      <div className="flex justify-between"><span>Site Store A (Bole Phase 1):</span><span className="font-bold text-cyan-300">Issued: 100 | Ret: 25 | Net: 75</span></div>
                      <div className="flex justify-between"><span>Site Store B (Tower B):</span><span className="font-bold text-cyan-300">Issued: 80 | Ret: 20 | Net: 60</span></div>
                      <div className="flex justify-between"><span>Site Store C (Basement Central):</span><span className="font-bold text-cyan-300">Issued: 120 | Ret: 40 | Net: 80</span></div>
                      <div className="flex justify-between border-t border-slate-800 pt-1 text-white font-black">
                        <span>ORGANIZATION TOTAL:</span><span className="text-amber-300">Issued: 300 | Ret: 85 | Net: 215</span>
                      </div>
                    </div>
                  </div>

                  <div className="p-2.5 bg-slate-900/90 rounded-lg border border-slate-800 space-y-1.5">
                    <span className="text-[10px] text-slate-400 font-bold block">Projects Monitored:</span>
                    <p className="font-bold text-white text-[11px]">Bole Heights Luxury Residential Tower, Addis Skyview</p>
                    <span className="text-[10px] text-slate-400 font-bold block pt-1">Automated Recipients:</span>
                    <p className="text-[11px] text-amber-300 font-mono">1. Warehouse Manager • 2. Head Office Manager • 3. Super Admin</p>
                    <div className="pt-2">
                      {onNavigateToTab &&
                        !isTemporarilyDisabled(selectedNotif.actionTab || "siteStoreMovement") &&
                        ((selectedNotif.actionTab || "siteStoreMovement") !== "financeErp" || canAccessFinanceErp(currentUserRole)) && (
                        <button
                          onClick={() => {
                            onNavigateToTab(selectedNotif.actionTab || "siteStoreMovement");
                            setSelectedNotif(null);
                          }}
                          className="w-full py-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-black rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-md cursor-pointer"
                        >
                          <span>View Full Report</span>
                          <ExternalLink size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Smart Fields Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs bg-slate-950/60 p-4 rounded-xl border border-slate-800">
              <div>
                <p className="text-slate-400 text-[10px]">Project Name</p>
                <p className="font-bold text-white mt-0.5">{selectedNotif.projectName}</p>
              </div>
              <div>
                <p className="text-slate-400 text-[10px]">Site Name</p>
                <p className="font-bold text-white mt-0.5">{selectedNotif.siteName || "N/A"}</p>
              </div>
              <div>
                <p className="text-slate-400 text-[10px]">Building / Floor / Zone</p>
                <p className="font-bold text-white mt-0.5">
                  {[selectedNotif.building, selectedNotif.floor, selectedNotif.zone].filter(Boolean).join(" • ") || "N/A"}
                </p>
              </div>
              <div>
                <p className="text-slate-400 text-[10px]">Sender</p>
                <p className="font-bold text-white mt-0.5">{selectedNotif.sender} ({selectedNotif.senderRole || "System"})</p>
              </div>
              <div>
                <p className="text-slate-400 text-[10px]">Receiver / Role Targets</p>
                <p className="font-bold text-white mt-0.5">{selectedNotif.receiver}</p>
              </div>
              <div>
                <p className="text-slate-400 text-[10px]">Timestamp</p>
                <p className="font-bold text-white mt-0.5">{selectedNotif.date} {selectedNotif.time}</p>
              </div>
            </div>

            {/* Target RBAC Roles List */}
            <div className="text-xs space-y-1">
              <p className="text-slate-400 font-medium">Authorized RBAC Target Roles:</p>
              <div className="flex flex-wrap gap-1">
                {(selectedNotif.targetRoles || []).map((role, idx) => (
                  <span key={idx} className="px-2 py-0.5 bg-slate-800 text-slate-300 rounded-md border border-slate-700 text-[10px]">
                    {String(role)}
                  </span>
                ))}
              </div>
            </div>

            {/* Footer Buttons */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-800">
              <div className="flex items-center space-x-2">
                <button
                  onClick={() => {
                    handleActionClick(selectedNotif, "ack");
                    setSelectedNotif(null);
                  }}
                  className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl cursor-pointer"
                >
                  {isAmharic ? "አረጋግጥ" : "Acknowledge"}
                </button>
                <button
                  onClick={() => {
                    handleActionClick(selectedNotif, "snooze");
                    setSelectedNotif(null);
                  }}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold rounded-xl cursor-pointer"
                >
                  {isAmharic ? "ለ4 ሰዓት አቆይ" : "Snooze 4h"}
                </button>
              </div>

              {selectedNotif.actionTab &&
                onNavigateToTab &&
                !isTemporarilyDisabled(selectedNotif.actionTab) &&
                (selectedNotif.actionTab !== "financeErp" || canAccessFinanceErp(currentUserRole)) && (
                <button
                  onClick={() => {
                    onNavigateToTab(selectedNotif.actionTab!);
                    setSelectedNotif(null);
                  }}
                  className="px-4 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs rounded-xl flex items-center space-x-1 cursor-pointer"
                >
                  <span>{isAmharic ? "ወደ ክፍሉ ሂድ" : "Open ERP Module"}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

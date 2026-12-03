import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { DbService } from "./services/db";
import { auth, db, isFirebaseReady, handleFirestoreError, OperationType, getDocWithCacheFallback } from "./firebase";
import { onAuthStateChanged } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { QRCodeSVG } from "qrcode.react";
import { SIMULATIONS_ENABLED, SIMULATION_ONLY_TABS, isTemporarilyDisabled } from "./config/features";
import { FINANCE_ERP_ALLOWED_ROLES, canAccessFinanceErp } from "./config/financeAccess";
import {
  resolveUserRole,
  isSensitiveRole,
  hasFreshMfaClaim,
  getMfaStatus,
  enrollMfa,
  verifyMfa,
  signOutCurrentUser,
  saveCachedUserProfile,
  loadCachedUserProfile,
  clearCachedUserProfile
} from "./services/authService";
import { 
  initialWorkers, 
  initialTeams, 
  initialZones, 
  initialAttendance, 
  initialEvaluations, 
  initialProgressLogs, 
  initialSafetyLogs, 
  initialQualitySnags, 
  initialQualityLogs,
  initialAuditLogs
} from "./data";
import { 
  Worker, 
  Team, 
  ProjectZone, 
  AttendanceRecord, 
  PerformanceEvaluation, 
  DailyProgressLog, 
  SafetyLog, 
  QualitySnag, 
  QualityLog, 
  UserRole,
  AuditLog,
  SystemNotification,
  AluminumFormworkPanel,
  PanelMovementLog,
  BiometricDeviceRecord,
  BiometricDeviceMapping
} from "./types";

// Component imports
import { Dashboard } from "./components/Dashboard";
import { Attendance } from "./components/Attendance";
import { PlanningScheduler } from "./components/PlanningScheduler";
import { DailyProgress } from "./components/DailyProgress";
import { Performance } from "./components/Performance";
import { SafetyQuality } from "./components/SafetyQuality";
import { AIPredictions } from "./components/AIPredictions";
import { AdminPanel } from "./components/AdminPanel";
import { AuditLogView } from "./components/AuditLogView";
import { AiPhotoInspection } from "./components/AiPhotoInspection";
import { BiometricAttendanceBoard } from "./components/BiometricAttendanceBoard";
import { FingerprintAttendanceBoard } from "./components/FingerprintAttendanceBoard";
import { BiometricEnrollmentKiosk } from "./components/BiometricEnrollmentKiosk";
import { HeadOfficeSyncModule } from "./components/HeadOfficeSyncModule";
import { SiteLayout } from "./components/SiteLayout";
import { CadDrawingModule } from "./components/CadDrawingModule";
import { ProjectDocumentManager } from "./components/ProjectDocumentManager";
import { SiteRegistrationAndActivity } from "./components/SiteRegistrationAndActivity";
import { SurveyingInstrumentModule } from "./components/SurveyingInstrumentModule";
import { LoginScreen } from "./components/LoginScreen";
import { SecuritySettingsHub } from "./components/SecuritySettingsHub";
import { EnterpriseErpHub } from "./components/EnterpriseErpHub";
import { FinanceErpHub } from "./components/FinanceErpHub";
import { WorkerProfiles } from "./components/WorkerProfiles";
import { FormworkManagement } from "./components/FormworkManagement";
import { MobileAppsHub } from "./components/MobileAppsHub";
import { LaunchReadinessHub } from "./components/LaunchReadinessHub";
import { SubcontractorPortal } from "./components/SubcontractorPortal";
import { StoreOwnerApp } from "./components/StoreOwnerApp";
import { WarehouseSiteStoreModule } from "./components/warehouse/WarehouseSiteStoreModule";
import { SiteStoreMaterialMovementHub } from "./components/SiteStoreMaterialMovementHub";
import { CustomInputGovernanceHub } from "./components/CustomInputGovernanceHub";
import { NotificationBellDropdown } from "./components/NotificationBellDropdown";
import { EnterpriseNotificationCenter } from "./components/EnterpriseNotificationCenter";
import { LiveNotificationToast } from "./components/LiveNotificationToast";
import { NotificationService } from "./services/notificationService";
import { PanelTraceabilityModule } from "./components/PanelTraceabilityModule";
import { TaskManagementSearchHub } from "./components/TaskManagementSearchHub";
import { normalizeLegacyTabToWarehouse, WarehouseHubSectionId } from "./config/warehouseSections";
import { FirestoreDataExplorer } from "./components/FirestoreDataExplorer";
import { HrmEnterpriseModule, HrmSubTab } from "./components/hrm/HrmEnterpriseModule";
import { resolveBiometricMappingPermissions } from "./services/biometricMappingService";
import { PWAInstallButton } from "./components/PWAInstallButton";
import { OfflineIndicator } from "./components/OfflineIndicator";
import { ProcurementWorkflowHub } from "./components/ProcurementWorkflowHub";
import { useBackNavigation } from "./hooks/useBackNavigation";

// Lucide Icons
import { 
  Building2, 
  BookOpen,
  Users, 
  Calendar, 
  Layers, 
  ShieldAlert, 
  Activity, 
  Sparkles, 
  Settings, 
  VolumeX,
  Languages,
  UserCheck,
  ShieldCheck,
  Shield,
  Lock,
  Camera,
  Fingerprint,
  ScanLine,
  Compass,
  Database,
  FileText,
  Cpu,
  Wifi,
  Send,
  RefreshCw,
  CheckCircle2,
  Clock,
  Radio,
  Bell,
  X,
  ArrowRight,
  Grid,
  DollarSign,
  Smartphone,
  Rocket,
  Briefcase,
  Store,
  MapPin,
  MapPinOff,
  PlusCircle,
  ArrowRightLeft,
  Package,
  QrCode,
  ArrowLeft,
  ZoomIn,
  ZoomOut,
  ShoppingCart
} from "lucide-react";

export interface UserProfile {
  uid: string;
  displayName: string;
  name?: string;
  role: UserRole | string;
  requestedRole?: UserRole | string;
  status: string;
  email: string;
  phoneNumber?: string;
  department?: string;
  assignedProject?: string;
  assignedProjects?: string[];
  assignedSite?: string;
  createdAt?: string;
}

export default function App() {

  // Master State Arrays loaded dynamically from DbService
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [zones, setZones] = useState<ProjectZone[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [evaluations, setEvaluations] = useState<PerformanceEvaluation[]>([]);
  const [progressLogs, setProgressLogs] = useState<DailyProgressLog[]>([]);
  const [safetyLogs, setSafetyLogs] = useState<SafetyLog[]>([]);
  const [qualitySnags, setQualitySnags] = useState<QualitySnag[]>([]);
  const [qualityLogs, setQualityLogs] = useState<QualityLog[]>([]);
  const [formworkPanels, setFormworkPanels] = useState<AluminumFormworkPanel[]>([]);
  const [panelMovementLogs, setPanelMovementLogs] = useState<PanelMovementLog[]>([]);
  const [biometricDevices, setBiometricDevices] = useState<BiometricDeviceRecord[]>([]);
  const [biometricDeviceMappings, setBiometricDeviceMappings] = useState<BiometricDeviceMapping[]>([]);
  const [isOnline, setIsOnline] = useState(typeof window !== "undefined" ? navigator.onLine : true);
  const [syncStats, setSyncStats] = useState({
    pendingCount: 0,
    syncingCount: 0,
    failedCount: 0,
    syncedCount: 0,
    isOnline: true,
    isSyncing: false
  });
  const [isLoading, setIsLoading] = useState(true);

  // Shell UI parameters — role is resolved strictly from Firestore `users/{uid}`
  const [currentUserRole, setCurrentUserRole] = useState<UserRole>("Pending" as UserRole);
  const [selectedProject, setSelectedProject] = useState<string>("Addis Ababa Tower Block A");
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [isAmharic, setIsAmharic] = useState(true);
  const [activeTab, setActiveTab] = useState("dashboard");
  const [warehouseInitialSection, setWarehouseInitialSection] = useState<WarehouseHubSectionId | undefined>(undefined);
  const [hrmInitialSubTab, setHrmInitialSubTab] = useState<HrmSubTab>("dashboard");
  const [navigationHistory, setNavigationHistory] = useState<string[]>([]);
  const [showModulesMenu, setShowModulesMenu] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      return window.innerWidth >= 1280;
    }
    return false;
  });

  // User interactive zoom & font scale control (defaults to 90% on mobile for clean fit)
  const [zoomLevel, setZoomLevel] = useState<number>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("erp_user_zoom_level");
      if (saved) {
        const parsed = parseInt(saved, 10);
        if (!isNaN(parsed) && parsed >= 65 && parsed <= 150) return parsed;
      }
      return window.innerWidth < 768 ? 90 : 100;
    }
    return 95;
  });

  const handleZoomIn = () => {
    setZoomLevel(prev => {
      const next = Math.min(140, prev + 5);
      localStorage.setItem("erp_user_zoom_level", next.toString());
      return next;
    });
  };

  const handleZoomOut = () => {
    setZoomLevel(prev => {
      const next = Math.max(65, prev - 5);
      localStorage.setItem("erp_user_zoom_level", next.toString());
      return next;
    });
  };

  const handleResetZoom = () => {
    const def = typeof window !== "undefined" && window.innerWidth < 768 ? 90 : 100;
    setZoomLevel(def);
    localStorage.setItem("erp_user_zoom_level", def.toString());
  };

  // Dynamically sync root html font-size with zoomLevel to scale all Tailwind typography
  useEffect(() => {
    const basePx = (16 * (zoomLevel / 100)).toFixed(2);
    document.documentElement.style.fontSize = `${basePx}px`;
  }, [zoomLevel]);

  // Navigate to tab with history tracking & auto-close drawer on mobile
  const navigateToTab = (newTab: string) => {
    const resolved = normalizeLegacyTabToWarehouse(newTab, currentUserRole);
    let targetTab = resolved.tab;
    if (resolved.blockedAttempt) {
      setDeniedRouteBanner(resolved.blockedAttempt);
    }
    if (resolved.initialSection) {
      setWarehouseInitialSection(resolved.initialSection);
    } else if (targetTab === "warehouseSiteStore") {
      setWarehouseInitialSection(undefined);
    }

    if (newTab === "hrmBiometricMapping") {
      setHrmInitialSubTab("biometric-mapping");
    } else if (newTab.startsWith("hrmEnterprise:")) {
      const sub = newTab.split(":")[1] as HrmSubTab;
      setHrmInitialSubTab(sub || "dashboard");
      targetTab = "hrmEnterprise";
    } else if (newTab === "hrmEnterprise") {
      setHrmInitialSubTab("dashboard");
    }
    if (targetTab === activeTab && !resolved.initialSection) {
      if (typeof window !== "undefined" && window.innerWidth < 1024) {
        setIsSidebarOpen(false);
      }
      return;
    }
    setNavigationHistory(prev => {
      if (prev.length > 0 && prev[prev.length - 1] === activeTab) return prev;
      return [...prev.slice(-25), activeTab];
    });
    setActiveTab(targetTab);
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setIsSidebarOpen(false);
    }
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  // Back Arrow handler: returns to previous section in history or dashboard
  const handleGoBack = () => {
    if (navigationHistory.length > 0) {
      const updated = [...navigationHistory];
      const previousTab = updated.pop()!;
      setNavigationHistory(updated);
      setActiveTab(previousTab);
    } else {
      setActiveTab("dashboard");
    }
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setIsSidebarOpen(false);
    }
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  // Helper to get tab human-readable title in Amharic & English
  const getTabTitle = (tabKey: string, amharic: boolean) => {
    const titles: Record<string, { am: string; en: string }> = {
      dashboard: { am: "ዳሽቦርድ", en: "Dashboard" },
      taskManagement: { am: "ተግባራት & ፍለጋ", en: "Task Management" },
      firestoreExplorer: { am: "ዳታቤዝ መርማሪ", en: "Data Explorer" },
      workerProfiles: { am: "የሰራተኞች መገለጫዎች", en: "Worker Profiles" },
      customInputHub: { am: "የመረጃ ግብአት ማዕከል", en: "Data Input Hub" },
      notificationCenter: { am: "የማስታወቂያዎች ማዕከል", en: "Notifications Center" },
      admin: { am: "የአድሚን ማፅደቂያ ቦርድ", en: "Admin Role Approval" },
      securitySettings: { am: "ደህንነት እና ምርጫዎች", en: "Security & Settings" },
      warehouseSiteStore: { am: "መጋዘን እና ሳይት ስቶር", en: "Warehouse & Site Store" },
      storeOwnerApp: { am: "የሳይት ስቶር መተግበሪያ", en: "Site Store App" },
      enterpriseErp: { am: "ኢንተርፕራይዝ ERP Suite", en: "Enterprise ERP Suite" },
      procurementWorkflow: { am: "የግዢ ሥርዓት እና ቁጥጥር", en: "Procurement Governance" },
      financeErp: { am: "የፋይናንስ ERP Hub", en: "Finance ERP Hub" },
      headOfficeSync: { am: "የደመና መረጃ ሲንክ", en: "Real-Time Cloud Sync" },
      auditLog: { am: "ኦዲት መዝገብ", en: "Audit Log" },
      formworkManagement: { am: "አሉሚኒየም ፎርምወርክ", en: "Formwork Management" },
      panelTraceability: { am: "የፓነል ዱካ መከታተያ", en: "Panel Traceability" },
      projectDocs: { am: "የፕሮጀክት ሰነዶች & CAD", en: "Project Docs & CAD" },
      cadDrawing: { am: "የካድ ንድፎች እና ፎቶዎች", en: "CAD Drawings & Photos" },
      siteLayout: { am: "የሳይት ሌይአውት", en: "Site Layout" },
      surveying: { am: "ሰርቬይንግ እና ኮንክሪት", en: "Surveying & Concrete" },
      subcontractorPortal: { am: "ንዑስ ተቋራጭ ፖርታል", en: "Subcontractor Portal" },
      attendance: { am: "የመገኘት መዝገብ", en: "Attendance & Clock-In" },
      biometricKiosk: { am: "ባዮሜትሪክ ኪዮስክ", en: "Biometric Kiosk" },
      fingerprintBoard: { am: "የስልክ እና ባዮሜትሪክ መገኘት ጣቢያ", en: "Mobile & Biometric Attendance" },
      biometricBoard: { am: "ባዮሜትሪክ ቦርድ", en: "Biometric Board" },
      planning: { am: "የግንባታ እቅድ & Gantt", en: "Planning & Gantt" },
      progress: { am: "ዕለታዊ የዕድገት መዝገብ", en: "Daily Progress Logs" },
      aiInspection: { am: "አይአይ ፎቶ ቁጥጥር", en: "AI Photo Inspection" },
      predictions: { am: "አይአይ ትንበያዎች", en: "AI Predictions" },
      performance: { am: "የሰራተኞች ግምገማ", en: "Performance Evaluation" },
      safetyQuality: { am: "ደህንነት እና ጥራት", en: "Safety & Quality" },
      mobileApps: { am: "የሞባይል መተግበሪያዎች", en: "Mobile Apps Suite" },
      launchReadiness: { am: "ማስጀመሪያ ዝግጁነት", en: "Launch Readiness" }
    };
    const item = titles[tabKey];
    if (!item) return tabKey;
    return amharic ? item.am : item.en;
  };
  const [projectDocsSubTab, setProjectDocsSubTab] = useState<"newModule" | "vault">("newModule");

  // Toast notifications for cross-app data transmissions
  interface AppToast {
    id: string;
    titleEn: string;
    titleAm: string;
    descEn: string;
    descAm: string;
    type: "sync" | "success" | "warning" | "info";
    senderApp: string;
    senderAppAm: string;
    receiverApp: string;
    receiverAppAm: string;
    timestamp: string;
  }
  const [toasts, setToasts] = useState<AppToast[]>([]);
  const [notifications, setNotifications] = useState<SystemNotification[]>([]);

  // Security and Authentication session states
  const [currentUserProfile, setCurrentUserProfile] = useState<UserProfile | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState<boolean>(true);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [mfaVerified, setMfaVerified] = useState<boolean>(false);
  const [mfaChecking, setMfaChecking] = useState<boolean>(false);
  const [mfaEnrolled, setMfaEnrolled] = useState<boolean | null>(null);
  const [mfaQrUri, setMfaQrUri] = useState<string>("");
  const [mfaSecret, setMfaSecret] = useState<string>("");
  const [mfaCodeInput, setMfaCodeInput] = useState<string>("");
  const [mfaError, setMfaError] = useState<string>("");
  const [mfaSubmitting, setMfaSubmitting] = useState<boolean>(false);
  const [sessionTimeoutMinutes, setSessionTimeoutMinutes] = useState(10);
  const [lastActivity, setLastActivity] = useState<number>(Date.now());
  const [loginMetadata, setLoginMetadata] = useState<{ loginTime: string; device: string; ip: string; gps: string } | null>(null);

  // App-wide Location permission gate states & tracking
  const [isCheckingLocation, setIsCheckingLocation] = useState<boolean>(false);
  const [locationGranted, setLocationGranted] = useState<boolean | null>(true);
  const [locationCoords, setLocationCoords] = useState<{ lat: number; lng: number; timestamp: string } | null>(null);

  const requestLocationPermission = React.useCallback(() => {
    if (typeof window === "undefined" || !navigator.geolocation) {
      return;
    }

    setIsCheckingLocation(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocationCoords({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          timestamp: new Date().toISOString()
        });
        setLocationGranted(true);
        setIsCheckingLocation(false);
      },
      (error) => {
        console.warn("Location permission denied or error:", error);
        setIsCheckingLocation(false);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  }, []);

  // Firebase Auth listener and real-time Firestore user profile synchronization (/users/{uid})
  useEffect(() => {
    if (!isFirebaseReady || !auth) {
      setIsAuthLoading(false);
      return;
    }

    let unsubProfile: (() => void) | undefined;
    let offlineFallbackTimer: ReturnType<typeof setTimeout> | undefined;

    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      if (unsubProfile) {
        unsubProfile();
        unsubProfile = undefined;
      }
      if (offlineFallbackTimer) {
        clearTimeout(offlineFallbackTimer);
        offlineFallbackTimer = undefined;
      }

      if (firebaseUser) {
        setIsAuthenticated(true);
        const cachedProfile = loadCachedUserProfile<UserProfile>(firebaseUser.uid);

        if (typeof navigator !== "undefined" && navigator.onLine === false && cachedProfile) {
          setCurrentUserProfile(cachedProfile);
          setCurrentUserRole(cachedProfile.role as UserRole);
          setIsAuthLoading(false);
        } else {
          setIsAuthLoading(true);
          if (cachedProfile) {
            offlineFallbackTimer = setTimeout(() => {
              setCurrentUserProfile((prev) => prev || cachedProfile);
              setCurrentUserRole((prevRole) =>
                prevRole && prevRole !== ("Pending" as UserRole)
                  ? prevRole
                  : (cachedProfile.role as UserRole)
              );
              setIsAuthLoading(false);
            }, 2500);
          }
        }

        if (db) {
          const userDocRef = doc(db, "users", firebaseUser.uid);
          unsubProfile = onSnapshot(
            userDocRef,
            (docSnap) => {
              if (offlineFallbackTimer) {
                clearTimeout(offlineFallbackTimer);
                offlineFallbackTimer = undefined;
              }
              if (docSnap.exists()) {
                const data = docSnap.data();
                const resolvedRole = resolveUserRole(data);
                const effectiveStatus = resolvedRole === "Pending" ? "Pending" : "Active";

                const profile: UserProfile = {
                  uid: firebaseUser.uid,
                  displayName:
                    data.displayName ||
                    data.name ||
                    firebaseUser.displayName ||
                    firebaseUser.email?.split("@")[0] ||
                    "Authenticated User",
                  name: data.name || data.displayName,
                  role: resolvedRole,
                  requestedRole: data.requestedRole || "Worker",
                  status: effectiveStatus,
                  email: data.email || firebaseUser.email || "",
                  phoneNumber: data.phoneNumber || firebaseUser.phoneNumber || "",
                  department: data.department,
                  assignedProject: data.assignedProject,
                  assignedProjects: Array.isArray(data.assignedProjects) ? data.assignedProjects : undefined,
                  assignedSite: data.assignedSite,
                  createdAt: data.createdAt
                };
                if (resolvedRole !== "Pending" && effectiveStatus === "Active") {
                  saveCachedUserProfile(profile);
                } else {
                  clearCachedUserProfile(firebaseUser.uid);
                }
                setCurrentUserProfile(profile);
                setCurrentUserRole(resolvedRole as UserRole);
              } else {
                const profile: UserProfile = {
                  uid: firebaseUser.uid,
                  displayName:
                    firebaseUser.displayName ||
                    firebaseUser.email?.split("@")[0] ||
                    "Registered User",
                  role: "Pending",
                  requestedRole: "Worker",
                  status: "Pending",
                  email: firebaseUser.email || "",
                  phoneNumber: firebaseUser.phoneNumber || ""
                };
                clearCachedUserProfile(firebaseUser.uid);
                setCurrentUserProfile(profile);
                setCurrentUserRole("Pending" as UserRole);
              }
              setIsAuthLoading(false);
            },
            (error: any) => {
              if (offlineFallbackTimer) {
                clearTimeout(offlineFallbackTimer);
                offlineFallbackTimer = undefined;
              }
              handleFirestoreError(error, OperationType.GET, `users/${firebaseUser.uid}`);
              const isUnavailable =
                error?.code === "unavailable" ||
                (typeof navigator !== "undefined" && navigator.onLine === false);
              const fallbackCached = cachedProfile || loadCachedUserProfile<UserProfile>(firebaseUser.uid);
              if (isUnavailable && fallbackCached) {
                setCurrentUserProfile((prev) => prev || fallbackCached);
                setCurrentUserRole(fallbackCached.role as UserRole);
                setIsAuthLoading(false);
                return;
              }
              const fallbackProfile: UserProfile = {
                uid: firebaseUser.uid,
                displayName: firebaseUser.displayName || firebaseUser.email?.split("@")[0] || "Authenticated User",
                role: "Pending" as UserRole,
                status: "Pending",
                email: firebaseUser.email || "",
                phoneNumber: firebaseUser.phoneNumber || "",
                createdAt: new Date().toISOString()
              };
              setCurrentUserProfile((prev) => prev || fallbackProfile);
              setCurrentUserRole((prevRole) =>
                isUnavailable && prevRole && prevRole !== ("Pending" as UserRole)
                  ? prevRole
                  : ("Pending" as UserRole)
              );
              setIsAuthLoading(false);
            }
          );
        } else {
          setIsAuthLoading(false);
        }
      } else {
        setIsAuthenticated(false);
        setCurrentUserProfile(null);
        setCurrentUserRole("Pending" as UserRole);
        setMfaVerified(false);
        setMfaEnrolled(null);
        setMfaQrUri("");
        setMfaSecret("");
        setMfaCodeInput("");
        setMfaError("");
        setIsAuthLoading(false);
      }
    });

    return () => {
      if (offlineFallbackTimer) clearTimeout(offlineFallbackTimer);
      if (unsubProfile) unsubProfile();
      unsubscribe();
    };
  }, []);

  const handleLogout = async () => {
    const logoutUid = currentUserProfile?.uid || auth?.currentUser?.uid;
    clearCachedUserProfile(logoutUid);
    try {
      await signOutCurrentUser();
    } catch (err) {
      console.error("Error signing out from Firebase Auth:", err);
    }
    setIsAuthenticated(false);
    setCurrentUserProfile(null);
    setCurrentUserRole("Pending" as UserRole);
    setMfaVerified(false);
    setMfaEnrolled(null);
    setMfaQrUri("");
    setMfaSecret("");
    setMfaCodeInput("");
    setMfaError("");
    setLocationGranted(null);
    setIsCheckingLocation(false);
    setLocationCoords(null);
    logAction("User Logged Out", "Operator requested secure closure of acting session.");
  };

  const handleRefreshProfile = async () => {
    if (auth?.currentUser && db) {
      setIsAuthLoading(true);
      try {
        await auth.currentUser.getIdToken(true).catch(() => {});
        const snap = await getDocWithCacheFallback(doc(db, "users", auth.currentUser.uid));
        if (snap && snap.exists()) {
          const data = snap.data();
          const resolvedRole = resolveUserRole(data);
          const resolvedStatus = resolvedRole === "Pending" ? "Pending" : "Active";
          const profile: UserProfile = {
            uid: auth.currentUser.uid,
            displayName:
              data.displayName ||
              data.name ||
              auth.currentUser.displayName ||
              auth.currentUser.email?.split("@")[0] ||
              "Authenticated User",
            role: resolvedRole,
            requestedRole: data.requestedRole || "Worker",
            status: resolvedStatus,
            email: data.email || auth.currentUser.email || "",
            phoneNumber: data.phoneNumber || auth.currentUser.phoneNumber || "",
            createdAt: data.createdAt
          };
          setCurrentUserProfile(profile);
          setCurrentUserRole(resolvedRole as UserRole);
        } else {
          setCurrentUserRole("Pending" as UserRole);
        }
        const freshMfa = await hasFreshMfaClaim(false);
        setMfaVerified(freshMfa);
      } catch (err) {
        console.error("Error refreshing user profile:", err);
      } finally {
        setIsAuthLoading(false);
      }
    }
  };

  // Multi-Language Translation Map
  const translations: Record<string, Record<string, string>> = {
    en: {
      "Dashboard": "Dashboard",
      "CAD Drawings & Photos": "CAD & Daily Site Photos",
      "Site Layout": "Site Layout Plan",
      "Real-Time Cloud Sync": "Real-Time Cloud Sync",
      "Attendance": "Attendance",
      "Biometric Board": "Biometric Board",
      "Fingerprint Board": "Fingerprint Board",
      "Biometric Kiosk": "Biometric Kiosk & Enroll",
      "Planning": "Planning & Scheduler",
      "Daily Logs": "Daily Logs",
      "Evaluation": "Performance Evaluation",
      "Safety & Quality": "Safety & Quality",
      "AI Predictions": "AI Forecasting Core",
      "Admin": "Admin Console",
      "Workers Present": "Workers Present",
      "Late": "Late",
      "Absent": "Absent",
      "Leave": "Leave",
      "Active Zones": "Active Zones",
      "Delayed Zones": "Delayed Zones",
      "Safety Score": "Safety Compliance Index",
      "Quality Score": "Quality Audit Index",
      "Top Performing Workers": "Top Rated Workers",
      "Top Performing Teams": "Top Rated Teams",
      "Simulate Attendance Tap": "Register Biometric Check-In/Out",
      "Select Worker": "Select Site Worker",
      "Select Attendance Method": "Attendance Scan Method",
      "Clock In (IN)": "Clock In",
      "Clock Out (OUT)": "Clock Out",
      "Worker Attendance Logs": "Worker Attendance Register",
      "Worker Name": "Worker Name",
      "Trade": "Trade Specialty",
      "Check In": "Check-In Time",
      "Check Out": "Check-Out Time",
      "Working Hours": "Logged Hours",
      "Method": "Scan Tool",
      "Status": "Status",
      "Project Planner & Scheduler": "Digital Construction ERP Aluminum Cycle Scheduler",
      "Project Start Date": "Cycle Commencement Date",
      "Number of Floors": "Estimated Floors",
      "Zones per Floor": "Working Zones/Floor",
      "Target Days per Zone": "Target Duration/Zone",
      "Generate Construction Schedule": "Generate Master Construction Schedule",
      "Zone Schedule Table": "Autogenerated Structural Gantt Timeline",
      "Record Daily Formwork Progress": "Track Daily Panel Assemblies",
      "Building & Block": "Building Bloc & Target",
      "Floor & Zone": "Floor",
      "Installed Panels": "Lock Panels Installed",
      "Removed Panels": "Panels Stripped/Prepped",
      "Remaining Panels": "Panels Stacked",
      "Concrete Ready for Pouring": "Pre-pour Check Passed",
      "Inspection Status": "Quality Audit Sign-off",
      "Comments": "Daily Site Log Notes",
      "Log Daily Progress": "Submit Progress Entry",
      "Add Quality Snag": "Log Alignment Defect / Snag",
      "Defect Type": "Defect Category",
      "Active Snags & Repair Status": "Outstanding Defects Registry",
      "Projects & Docs": "Projects & Site Documents",
      "Surveying & Concrete": "Surveying & Concrete",
      "Enterprise ERP Suite": "Enterprise ERP Suite",
      "Finance ERP Hub": "Finance ERP Hub",
      "Mobile Apps": "Mobile Apps Hub",
      "Launch Readiness": "Commercial Launch Center",
    },
    am: {
      "Dashboard": "ዋና ሰሌዳ (Dashboard)",
      "Projects & Docs": "ፕሮጀክት ምዝገባ እና ሰነድ (Projects)",
      "Surveying & Concrete": "የሰርቬይንግ እና ኮንክሪት ዝግጁነት",
      "CAD Drawings & Photos": "የCAD ስዕሎች እና የዕለት ፎቶዎች (CAD & Photos)",
      "Site Layout": "የሳይት ፕላን (Site Layout)",
      "Real-Time Cloud Sync": "የደመና ማመሳሰያ (Cloud Sync)",
      "Attendance": "የመገኘት ቁጥጥር (Attendance)",
      "Biometric Board": "ባዮሜትሪክ ሰሌዳ",
      "Fingerprint Board": "የጣት አሻራ ሰሌዳ",
      "Biometric Kiosk": "ባዮሜትሪክ ኪዮስክ እና ምዝገባ",
      "Planning": "ማቀጃ እና የጊዜ ሰሌዳ (Scheduler)",
      "Daily Logs": "የእለት ስራዎች ምዝገባ (Daily Logs)",
      "Evaluation": "የሰራተኞች ግምገማ (Performance)",
      "Safety & Quality": "ደህንነት እና ጥራት (Safety/Quality)",
      "AI Predictions": "አይአይ ትንበያ (AI Predictions)",
      "Enterprise ERP Suite": "የድርጅት ERP ስብስብ (ERP Suite)",
      "Finance ERP Hub": "የፋይናንስ ኢአርፒ ማዕከል (Finance ERP)",
      "Mobile Apps": "የሞባይል መተግበሪያዎች (Mobile Apps Hub)",
      "Launch Readiness": "የንግድ ስራ ማስጀመሪያ (Launch Readiness)",
      "Admin": "አስተዳደር ፓነል (Admin)",
      "Workers Present": "የመጡ ሰራተኞች",
      "Late": "የዘገዩ",
      "Absent": "ያልመጡ",
      "Leave": "ፈቃድ ላይ",
      "Active Zones": "ንቁ የሆኑ ዞኖች",
      "Delayed Zones": "የዘገዩ ዞኖች",
      "Safety Score": "የደህንነት ተገዢነት ደረጃ",
      "Quality Score": "የጥራት ቁጥጥር ደረጃ",
      "Top Performing Workers": "ከፍተኛ ውጤት ያመጡ ሰራተኞች",
      "Top Performing Teams": "ደረጃቸውን የጠበቁ ቡድኖች",
      "Simulate Attendance Tap": "የመግቢያ መለያ መታ መድረክ",
      "Select Worker": "ሰራተኛ ይምረጡ",
      "Select Attendance Method": "የመለያ ዘዴ ይምረጡ",
      "Clock In (IN)": "መግቢያ (IN)",
      "Clock Out (OUT)": "መውጫ (OUT)",
      "Worker Attendance Logs": "የመገኘት መዝገብ ሰሌዳ",
      "Worker Name": "የሰራተኛ ስም",
      "Trade": "የስራ ድርሻ",
      "Check In": "የመግቢያ ሰዓት",
      "Check Out": "የመውጫ ሰዓት",
      "Working Hours": "የሰሩበት ሰዓት",
      "Method": "የመለያ መሣሪያ",
      "Status": "ሁኔታ",
      "Project Planner & Scheduler": "የግንባታ ጊዜ እቅድ መርሃ-ግብር",
      "Project Start Date": "ግንባታው የሚጀመርበት ቀን",
      "Number of Floors": "ጠቅላላ የፎቅ ብዛት",
      "Zones per Floor": "በአንድ ፎቅ ውስጥ ያሉ ዞኖች",
      "Target Days per Zone": "የእያንዳንዱ ዞን የቀን ገደብ",
      "Generate Construction Schedule": "የግንባታ የጊዜ ሰሌዳውን በራስ-ሰር አውጣ",
      "Zone Schedule Table": "በራስ-ሰር የተሰራ የግንባታ ሰሌዳ",
      "Record Daily Formwork Progress": "ዕለታዊ የአሉሚኒየም ፎርምወርክ ቁጥጥር",
      "Building & Block": "የህንፃ ብሎክ",
      "Floor & Zone": "ፎቅ",
      "Installed Panels": "የተገጠሙ የአሉሚኒየም ፓነሎች",
      "Removed Panels": "የተነሱ የአሉሚኒየም ፓነሎች",
      "Remaining Panels": "ያልተገጠሙ የቀሩ ፓነሎች",
      "Concrete Ready for Pouring": "ለኮንክሪት ሙሌት ዝግጁ ነው",
      "Inspection Status": "የህንፃ ተቆጣጣሪ ፍቃድ ሁኔታ",
      "Comments": "የእለት ስራዎች ማስታወሻ",
      "Log Daily Progress": "ምዝገባውን መዝግብ",
      "Add Quality Snag": "የጥራት ጉድለቶችን መመዝገቢያ",
      "Defect Type": "የጉድለት አይነት",
      "Active Snags & Repair Status": "ያልተፈቱ የጥራት ጉድለቶች መዝገብ",
    }
  };

  const rawAllTabs = ["dashboard", "taskManagement", "firestoreExplorer", "notificationCenter", "customInputHub", "workerProfiles", "enterpriseErp", "procurementWorkflow", "financeErp", "hrmEnterprise", "hrmBiometricMapping", "attendance", "biometricBoard", "fingerprintBoard", "biometricKiosk", "planning", "progress", "performance", "safetyQuality", "predictions", "admin", "auditLog", "aiInspection", "headOfficeSync", "siteLayout", "cadDrawing", "projectDocs", "surveying", "formworkManagement", "panelTraceability", "securitySettings", "mobileApps", "launchReadiness", "subcontractorPortal", "siteStoreMovement", "warehouseSiteStore", "storeOwnerApp"];
  const allTabs = (
    SIMULATIONS_ENABLED
      ? rawAllTabs
      : rawAllTabs.filter((tab) => !SIMULATION_ONLY_TABS.has(tab))
  ).filter((tab) => !isTemporarilyDisabled(tab));

  // Aluminum Formwork Management System is strictly controlled ONLY by Warehouse Manager App, Head Office Manager App, and Admin App
  const formworkAllowedRoles: UserRole[] = [
    UserRole.SUPER_ADMIN,
    UserRole.HEAD_OFFICE,
    UserRole.WAREHOUSE_MANAGER
  ];

  const tabPermissionsRaw: Record<UserRole, string[]> = {
    [UserRole.SUPER_ADMIN]: allTabs.filter(t => t !== "financeErp"),
    [UserRole.SYSTEM_OPERATOR]: ["dashboard", "taskManagement", "firestoreExplorer", "auditLog", "securitySettings", "notificationCenter", "customInputHub", "headOfficeSync", "mobileApps", "launchReadiness", "predictions", "biometricBoard", "fingerprintBoard", "biometricKiosk", "siteLayout", "cadDrawing", "projectDocs", "panelTraceability", "siteStoreMovement"],
    [UserRole.HEAD_OFFICE]: allTabs.filter(t => t !== "financeErp"),
    [UserRole.DIRECTOR]: allTabs.filter(t => t !== "formworkManagement"),
    [UserRole.OFFICE_AND_TECHNICAL_ENGINEERING]: ["dashboard", "taskManagement", "notificationCenter", "customInputHub", "hrmEnterprise", "warehouseSiteStore", "panelTraceability", "siteStoreMovement", "workerProfiles", "attendance", "planning", "progress", "performance", "safetyQuality", "aiInspection", "predictions", "siteLayout", "cadDrawing", "projectDocs", "surveying", "subcontractorPortal", "auditLog", "securitySettings", "mobileApps"],
    [UserRole.OFFICE_MANAGER]: ["dashboard", "taskManagement", "notificationCenter", "customInputHub", "financeErp", "hrmEnterprise", "hrmBiometricMapping", "warehouseSiteStore", "workerProfiles", "attendance", "projectDocs", "auditLog", "securitySettings", "mobileApps"],
    [UserRole.OPERATION_MANAGER]: ["dashboard", "taskManagement", "notificationCenter", "customInputHub", "hrmEnterprise", "hrmBiometricMapping", "enterpriseErp", "procurementWorkflow", "warehouseSiteStore", "workerProfiles", "attendance", "planning", "progress", "performance", "safetyQuality", "projectDocs", "subcontractorPortal", "auditLog", "securitySettings", "mobileApps"],
    [UserRole.PROJECT_MANAGER]: allTabs.filter(t => t !== "formworkManagement" && t !== "storeOwnerApp" && t !== "financeErp"),
    [UserRole.SITE_ENGINEER]: ["dashboard", "taskManagement", "notificationCenter", "customInputHub", "hrmBiometricMapping", "panelTraceability", "siteStoreMovement", "planning", "progress", "safetyQuality", "aiInspection", "predictions", "siteLayout", "cadDrawing", "projectDocs", "surveying", "subcontractorPortal", "securitySettings", "mobileApps"],
    [UserRole.SUPERVISOR]: ["dashboard", "taskManagement", "notificationCenter", "customInputHub", "panelTraceability", "siteStoreMovement", "workerProfiles", "planning", "progress", "performance", "safetyQuality", "aiInspection", "siteLayout", "cadDrawing", "projectDocs", "surveying", "subcontractorPortal", "securitySettings", "mobileApps"],
    [UserRole.TIME_KEEPER]: ["dashboard", "taskManagement", "notificationCenter", "customInputHub", "workerProfiles", "attendance", "biometricBoard", "fingerprintBoard", "biometricKiosk", "performance", "progress", "securitySettings", "mobileApps"],
    [UserRole.TEAM_LEADER]: ["dashboard", "taskManagement", "notificationCenter", "customInputHub", "panelTraceability", "siteStoreMovement", "workerProfiles", "attendance", "fingerprintBoard", "progress", "safetyQuality", "siteLayout", "securitySettings", "mobileApps"],
    [UserRole.GANG_CHIEF]: ["dashboard", "taskManagement", "notificationCenter", "customInputHub", "panelTraceability", "siteStoreMovement", "attendance", "fingerprintBoard", "progress", "safetyQuality", "siteLayout", "securitySettings", "mobileApps"],
    [UserRole.ASSEMBLER]: ["dashboard", "taskManagement", "notificationCenter", "customInputHub", "attendance", "progress", "siteLayout", "securitySettings", "mobileApps"],
    [UserRole.WAREHOUSE_MANAGER]: ["dashboard", "taskManagement", "notificationCenter", "customInputHub", "warehouseSiteStore", "panelTraceability", "siteStoreMovement", "formworkManagement", "enterpriseErp", "procurementWorkflow", "projectDocs", "securitySettings", "mobileApps", "launchReadiness"],
    [UserRole.SITE_MANAGER]: ["dashboard", "taskManagement", "notificationCenter", "customInputHub", "storeOwnerApp", "warehouseSiteStore", "panelTraceability", "siteStoreMovement", "projectDocs", "securitySettings", "mobileApps"],
    [UserRole.STORE_MANAGER]: ["storeOwnerApp", "warehouseSiteStore", "notificationCenter", "securitySettings"],
    [UserRole.MATERIAL_HANDLING]: ["warehouseSiteStore", "notificationCenter", "securitySettings"],
    [UserRole.GATE_SECURITY_OFFICER]: ["warehouseSiteStore", "notificationCenter", "securitySettings"],
    [UserRole.EMPLOYEE]: ["dashboard", "taskManagement", "notificationCenter", "customInputHub", "hrmEnterprise", "workerProfiles", "attendance", "progress", "siteLayout", "securitySettings", "mobileApps"],
    [UserRole.WORKER]: ["dashboard", "taskManagement", "notificationCenter", "customInputHub", "hrmEnterprise", "workerProfiles", "attendance", "progress", "siteLayout", "securitySettings", "mobileApps"],
    [UserRole.HR]: ["dashboard", "taskManagement", "notificationCenter", "customInputHub", "hrmEnterprise", "hrmBiometricMapping", "workerProfiles", "attendance", "biometricBoard", "fingerprintBoard", "performance", "admin", "auditLog", "securitySettings", "mobileApps", "launchReadiness"],
    [UserRole.HR_MANAGER]: ["dashboard", "taskManagement", "notificationCenter", "customInputHub", "hrmEnterprise", "hrmBiometricMapping", "workerProfiles", "attendance", "biometricBoard", "fingerprintBoard", "performance", "admin", "auditLog", "securitySettings", "mobileApps", "launchReadiness"],
    [UserRole.FINANCE_MANAGER]: ["dashboard", "taskManagement", "notificationCenter", "customInputHub", "financeErp", "hrmEnterprise", "enterpriseErp", "procurementWorkflow", "warehouseSiteStore", "siteStoreMovement", "workerProfiles", "attendance", "auditLog", "subcontractorPortal", "headOfficeSync", "securitySettings", "mobileApps"],
    [UserRole.ACCOUNTANT]: ["dashboard", "taskManagement", "notificationCenter", "customInputHub", "enterpriseErp", "auditLog", "securitySettings", "mobileApps"],
    [UserRole.SECTION_HEAD]: ["dashboard", "taskManagement", "notificationCenter", "customInputHub", "hrmEnterprise", "hrmBiometricMapping", "warehouseSiteStore", "panelTraceability", "siteStoreMovement", "workerProfiles", "attendance", "planning", "progress", "performance", "safetyQuality", "siteLayout", "projectDocs", "subcontractorPortal", "securitySettings", "mobileApps"],
    [UserRole.SURVEYOR]: ["dashboard", "taskManagement", "notificationCenter", "customInputHub", "siteLayout", "cadDrawing", "projectDocs", "surveying", "securitySettings", "mobileApps"],
    [UserRole.HSE_OFFICER]: ["dashboard", "taskManagement", "notificationCenter", "customInputHub", "safetyQuality", "aiInspection", "workerProfiles", "attendance", "projectDocs", "securitySettings", "mobileApps"],
    [UserRole.DRIVER]: ["dashboard", "taskManagement", "notificationCenter", "customInputHub", "attendance", "securitySettings", "mobileApps"],
    [UserRole.AUDITOR]: ["dashboard", "taskManagement", "firestoreExplorer", "notificationCenter", "customInputHub", "warehouseSiteStore", "panelTraceability", "hrmEnterprise", "enterpriseErp", "procurementWorkflow", "siteStoreMovement", "auditLog", "workerProfiles", "attendance", "projectDocs", "securitySettings", "mobileApps"],
    [UserRole.PROCUREMENT_OFFICER]: ["dashboard", "taskManagement", "notificationCenter", "procurementWorkflow", "enterpriseErp", "warehouseSiteStore", "auditLog", "securitySettings", "mobileApps"],
    [UserRole.EVALUATION_COMMITTEE]: ["dashboard", "taskManagement", "notificationCenter", "procurementWorkflow", "enterpriseErp", "auditLog", "securitySettings", "mobileApps"]
  };

  const tabPermissions: Record<UserRole, string[]> = Object.fromEntries(
    Object.entries(tabPermissionsRaw).map(([role, tabs]) => {
      const typedRole = role as UserRole;
      const isAllowedFinance = FINANCE_ERP_ALLOWED_ROLES.includes(typedRole);
      const baseTabs = tabs.filter(
        (tab) => !isTemporarilyDisabled(tab) && (tab !== "financeErp" || isAllowedFinance)
      );
      if (isAllowedFinance && !baseTabs.includes("financeErp") && !isTemporarilyDisabled("financeErp")) {
        baseTabs.push("financeErp");
      }
      return [role, baseTabs];
    })
  ) as Record<UserRole, string[]>;

  const hasAccess = (tab: string): boolean => {
    if (tab === "financeErp") {
      return canAccessFinanceErp(currentUserRole);
    }
    if (isTemporarilyDisabled(tab)) {
      return false;
    }
    if (!SIMULATIONS_ENABLED && SIMULATION_ONLY_TABS.has(tab)) {
      return false;
    }
    if (tab === "formworkManagement") {
      return formworkAllowedRoles.includes(currentUserRole);
    }
    if (tab === "hrmBiometricMapping") {
      return resolveBiometricMappingPermissions(currentUserRole).canView;
    }
    const permissions = tabPermissions[currentUserRole];
    if (permissions) {
      return permissions.includes(tab);
    }
    return true;
  };

  const [deniedRouteBanner, setDeniedRouteBanner] = useState<{
    attemptedRoute: string;
    redirectedTo: string;
    reason: string;
  } | null>(null);

  // Auto-redirect legacy warehouseManagerApp alias and enforce strict role route isolation
  React.useEffect(() => {
    if (!currentUserRole) return;

    if (activeTab === "warehouseManagerApp") {
      const resolved = normalizeLegacyTabToWarehouse("warehouseManagerApp", currentUserRole);
      if (resolved.blockedAttempt) {
        setDeniedRouteBanner(resolved.blockedAttempt);
      }
      if (resolved.initialSection) {
        setWarehouseInitialSection(resolved.initialSection);
      }
      setActiveTab(resolved.tab);
      return;
    }

    if (!hasAccess(activeTab)) {
      const allowed = tabPermissions[currentUserRole] || ["dashboard"];
      const fallback =
        currentUserRole === UserRole.SITE_MANAGER || currentUserRole === UserRole.STORE_MANAGER
          ? "storeOwnerApp"
          : currentUserRole === UserRole.WAREHOUSE_MANAGER ||
            currentUserRole === UserRole.MATERIAL_HANDLING ||
            currentUserRole === UserRole.GATE_SECURITY_OFFICER
          ? "warehouseSiteStore"
          : allowed.includes("dashboard")
          ? "dashboard"
          : allowed[0] || "dashboard";
      setDeniedRouteBanner({
        attemptedRoute: `/${activeTab}`,
        redirectedTo: `/${fallback}`,
        reason: isTemporarilyDisabled(activeTab)
          ? `Module Temporarily Closed — ${getTabTitle(activeTab, false)} is currently closed for all roles.`
          : currentUserRole === UserRole.WAREHOUSE_MANAGER && activeTab === "storeOwnerApp"
          ? "Access Denied — Warehouse Manager cannot access Store Owner App."
          : activeTab === "financeErp"
          ? `Access Denied — Finance ERP Hub is restricted to Finance Manager, Director, and Office Manager (current role: ${currentUserRole}).`
          : `Access Denied — Your role (${currentUserRole}) is not authorized for this module.`
      });
      setActiveTab(fallback);
    }
  }, [currentUserRole, activeTab]);

  const t = (key: string): string => {
    const lang = isAmharic ? "am" : "en";
    return translations[lang][key] || key;
  };

  const isPendingUser = isAuthenticated && (
    currentUserProfile?.status === "Pending" || 
    currentUserProfile?.role === ("Pending" as any) || 
    currentUserRole === ("Pending" as any) ||
    (currentUserProfile != null && currentUserProfile.status !== "Active")
  );

  const { exitHint } = useBackNavigation({
    activeTab,
    setActiveTab,
    enabled: isAuthenticated && !isPendingUser,
    onBack: () => setIsSidebarOpen(false),
  });

  const mfaGateRequired = Boolean(
    isAuthenticated &&
    !isPendingUser &&
    auth?.currentUser &&
    isSensitiveRole(currentUserRole) &&
    !mfaVerified
  );

  // Enforce TOTP MFA verification when an authenticated sensitive-role user lacks a fresh MFA claim
  React.useEffect(() => {
    if (!isAuthenticated || isPendingUser || !auth?.currentUser || !isSensitiveRole(currentUserRole)) {
      return;
    }

    let cancelled = false;
    async function verifyMfaState() {
      setMfaChecking(true);
      setMfaError("");
      try {
        const freshClaim = await hasFreshMfaClaim(false);
        if (freshClaim) {
          if (!cancelled) setMfaVerified(true);
          return;
        }
        const status = await getMfaStatus();
        if (status.verifiedRecently) {
          const refreshed = await hasFreshMfaClaim(true);
          if (refreshed) {
            if (!cancelled) setMfaVerified(true);
            return;
          }
        }
        if (!cancelled) {
          setMfaVerified(false);
          setMfaEnrolled(status.enrolled);
        }
        if (!status.enrolled) {
          const enrollRes = await enrollMfa();
          if (!cancelled) {
            setMfaQrUri(enrollRes.otpauthUri || "");
            setMfaSecret(enrollRes.secret || "");
          }
        }
      } catch (err: any) {
        if (!cancelled) {
          setMfaError(err?.message || "Unable to verify MFA status.");
        }
      } finally {
        if (!cancelled) setMfaChecking(false);
      }
    }

    verifyMfaState();
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, isPendingUser, currentUserRole]);

  const handleSubmitAppMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaCodeInput.trim()) return;
    setMfaSubmitting(true);
    setMfaError("");
    try {
      const res = await verifyMfa(mfaCodeInput.trim());
      if (res.success) {
        setMfaVerified(true);
        setMfaCodeInput("");
        logAction("MFA Verified", `Sensitive-role MFA TOTP verified for ${currentUserRole}`);
      } else {
        let errorMessage = "";
        switch (res.error) {
          case "invalid_mfa_code":
            errorMessage = isAmharic
              ? "የገባው ባለ 6 አሃዝ ኮድ አይዛመድም። እባክዎ በዚህ ስክሪን ላይ ካለው QR ኮድ የተፈጠረውን አዲስ 'Digital Construction ERP' ግቤት ይጠቀሙ፣ የቆዩ 'Digital Construction ERP' ግቤቶችን ይሰርዙ፣ እና የስልክዎን ሰዓት ወደ Automatic ያስተካክሉ።"
              : "The code does not match. Please use the entry created from the QR code on this screen, delete older 'Digital Construction ERP' entries in your authenticator app, and set your phone clock to automatic.";
            break;
          case "rate_limit_exceeded":
            errorMessage = isAmharic
              ? "በጣም ብዙ ሙከራዎች ተደርገዋል። እባክዎ አንድ ደቂቃ ይጠብቁና እንደገና ይሞክሩ።"
              : "Too many attempts. Please wait a minute and try again.";
            break;
          case "mfa_unavailable":
            errorMessage = isAmharic
              ? "የሰርቨር MFA አገልግሎት አልተዋቀረም (ENCRYPTION_SECRET_KEY ይጎድላል)።"
              : "Server MFA is not configured (ENCRYPTION_SECRET_KEY is missing).";
            break;
          case "mfa_verify_failed":
            errorMessage = isAmharic
              ? "ሰርቨሩ የተቀመጠውን የMFA ሚስጥር ማንበብ አልቻለም። እባክዎ አስተዳዳሪ (Admin) MFA እንዲያድስልዎ ይጠይቁ።"
              : "Server could not read the stored MFA secret. Please ask an administrator to reset your MFA.";
            break;
          default:
            errorMessage = res.message
              ? `${res.message}${res.error ? ` (${res.error})` : ""}`
              : (res.error || (isAmharic ? "የMFA ማረጋገጫ አልተሳካም።" : "MFA verification failed."));
            break;
        }
        setMfaError(errorMessage);
      }
    } catch (err: any) {
      setMfaError(err?.message || (isAmharic ? "የMFA ማረጋገጫ አልተሳካም።" : "MFA verification failed."));
    } finally {
      setMfaSubmitting(false);
    }
  };

  // Load master datasets from the real database service ONLY when user is authenticated & authorized
  React.useEffect(() => {
    if (!isAuthenticated || isPendingUser || mfaGateRequired) {
      setIsLoading(false);
      return;
    }

    let active = true;
    async function loadAllData() {
      try {
        setIsLoading(true);
        const [
          fetchedWorkers,
          fetchedTeams,
          fetchedZones,
          fetchedAttendance,
          fetchedEvaluations,
          fetchedProgress,
          fetchedSafety,
          fetchedSnags,
          fetchedQuality,
          fetchedAudit,
          fetchedNotifications,
          fetchedFormworkPanels,
          fetchedPanelMovementLogs
        ] = await Promise.all([
          DbService.getWorkers(),
          DbService.getTeams(),
          DbService.getZones(),
          DbService.getAttendance(),
          DbService.getEvaluations(),
          DbService.getProgressLogs(),
          DbService.getSafetyLogs(),
          DbService.getQualitySnags(),
          DbService.getQualityLogs(),
          DbService.getAuditLogs(),
          DbService.getNotifications({ role: currentUserRole, uid: currentUserProfile?.uid }),
          DbService.getFormworkPanels(),
          DbService.getPanelMovementLogs()
        ]);
        if (active) {
          setWorkers(fetchedWorkers);
          setTeams(fetchedTeams);
          setZones(fetchedZones);
          setAttendance(fetchedAttendance);
          setEvaluations(fetchedEvaluations);
          setProgressLogs(fetchedProgress);
          setSafetyLogs(fetchedSafety);
          setQualitySnags(fetchedSnags);
          setQualityLogs(fetchedQuality);
          setAuditLogs(fetchedAudit);
          setNotifications(fetchedNotifications);
          setFormworkPanels(fetchedFormworkPanels);
          setPanelMovementLogs(fetchedPanelMovementLogs);
        }
      } catch (e) {
        console.error("Error loading master datasets:", e);
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }
    loadAllData();
    return () => {
      active = false;
    };
  }, [isAuthenticated, isPendingUser, mfaGateRequired, currentUserRole, currentUserProfile?.uid]);

  // Attach real-time onSnapshot listeners for formworkPanels and panelMovementLogs collections
  React.useEffect(() => {
    if (typeof window === "undefined" || !isAuthenticated || isPendingUser || mfaGateRequired) return;

    console.log("[App.tsx] Subscribing to real-time formworkPanels and panelMovementLogs from DbService...");

    const unsubPanels = DbService.subscribeFormworkPanels((panels) => {
      console.log(`[App.tsx] Real-time listener updated formworkPanels state with ${panels.length} items. Passed to Dashboard.`);
      setFormworkPanels(panels);
    });

    const unsubLogs = DbService.subscribePanelMovementLogs((logs) => {
      console.log(`[App.tsx] Real-time listener updated panelMovementLogs state with ${logs.length} items. Passed to Dashboard.`);
      setPanelMovementLogs(logs);
    });

    return () => {
      console.log("[App.tsx] Cleaning up formworkPanels and panelMovementLogs listeners.");
      unsubPanels();
      unsubLogs();
    };
  }, [isAuthenticated, isPendingUser, mfaGateRequired]);

  // Handle real-time workers list update from DbService (Firestore onSnapshot) or cross-component registrations
  React.useEffect(() => {
    if (typeof window === "undefined" || !isAuthenticated || isPendingUser || mfaGateRequired) return;

    const unsubWorkers = DbService.subscribeWorkers((liveWorkers) => {
      if (liveWorkers && liveWorkers.length > 0) {
        setWorkers(liveWorkers);
      }
    });

    const syncWorkersList = async () => {
      try {
        const fresh = await DbService.getWorkers();
        if (fresh && fresh.length > 0) {
          setWorkers(fresh);
        }
      } catch (err) {
        console.error("Failed to sync workers in App.tsx:", err);
      }
    };

    window.addEventListener("workers_updated", syncWorkersList);
    window.addEventListener("storage", syncWorkersList);

    return () => {
      unsubWorkers();
      window.removeEventListener("workers_updated", syncWorkersList);
      window.removeEventListener("storage", syncWorkersList);
    };
  }, [isAuthenticated, isPendingUser, mfaGateRequired]);

  // Role-guarded biometric devices & active mappings subscription for Attendance Board integration
  React.useEffect(() => {
    if (typeof window === "undefined" || !isAuthenticated || isPendingUser || mfaGateRequired) {
      setBiometricDevices([]);
      setBiometricDeviceMappings([]);
      return;
    }
    const bioPerms = resolveBiometricMappingPermissions(currentUserRole);
    if (!bioPerms.canView) {
      setBiometricDevices([]);
      setBiometricDeviceMappings([]);
      return;
    }
    const unsubDevices = DbService.subscribeBiometricDevices(setBiometricDevices);
    const unsubMappings = DbService.subscribeBiometricDeviceMappings(setBiometricDeviceMappings);
    return () => {
      unsubDevices();
      unsubMappings();
    };
  }, [isAuthenticated, isPendingUser, mfaGateRequired, currentUserRole]);

  // Handle window online/offline events for unstable network indicator
  React.useEffect(() => {
    if (typeof window === "undefined") return;
    
    const handleOnline = () => {
      setIsOnline(true);
      logAction("Network Status: Online", "Device re-established stable cloud database replication link. Synced local queues.");
    };
    
    const handleOffline = () => {
      setIsOnline(false);
      logAction("Network Status: Offline", "Device disconnected from the cloud. Enabled offline buffer queue.");
    };

    const handleSyncStatus = (event: any) => {
      if (event?.detail) {
        setSyncStats(event.detail);
      }
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("offline_sync_status_changed", handleSyncStatus);

    // Initial stats load
    import("./services/offlineSyncService").then(({ offlineSyncService }) => {
      setSyncStats(offlineSyncService.getStats());
    }).catch(() => {});

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("offline_sync_status_changed", handleSyncStatus);
    };
  }, []);

  // Strict RBAC route isolation & deniedRouteBanner handled in primary activeTab guard above

  // Inactivity timeout handler
  React.useEffect(() => {
    if (!isAuthenticated) return;

    const handleUserActivity = () => {
      setLastActivity(Date.now());
    };

    // Listen to user activity events
    window.addEventListener("mousemove", handleUserActivity);
    window.addEventListener("keydown", handleUserActivity);
    window.addEventListener("click", handleUserActivity);
    window.addEventListener("scroll", handleUserActivity);

    const checkInterval = setInterval(() => {
      const idleTimeMs = Date.now() - lastActivity;
      const limitMs = sessionTimeoutMinutes * 60 * 1000;
      if (idleTimeMs >= limitMs) {
        setIsAuthenticated(false);
        logAction("Session Auto-Logout due to Inactivity", `System terminated inactive token session after ${sessionTimeoutMinutes} minutes.`);
        alert(isAmharic ? "ከእርምጃ ነጻ በመሆንዎ ስርዓቱ በደህንነት ምክንያት በራስ-ሰር ዘግቶታል።" : "Session closed automatically due to inactivity timeout.");
      }
    }, 10000); // Check every 10 seconds

    return () => {
      window.removeEventListener("mousemove", handleUserActivity);
      window.removeEventListener("keydown", handleUserActivity);
      window.removeEventListener("click", handleUserActivity);
      window.removeEventListener("scroll", handleUserActivity);
      clearInterval(checkInterval);
    };
  }, [isAuthenticated, lastActivity, sessionTimeoutMinutes]);

  // Keep NotificationService active user context strictly synchronized
  React.useEffect(() => {
    if (!isAuthenticated || isPendingUser || mfaGateRequired) {
      NotificationService.setActiveUserContext(null);
      return;
    }
    NotificationService.setActiveUserContext({
      role: currentUserRole,
      uid: currentUserProfile?.uid,
      projectName: selectedProject || "ALL"
    });
  }, [isAuthenticated, isPendingUser, mfaGateRequired, currentUserRole, currentUserProfile?.uid, selectedProject]);

  // Real-Time Notification Stream from Firestore & Local Sync for authenticated users
  React.useEffect(() => {
    if (!isAuthenticated || isPendingUser || mfaGateRequired) return;

    // Listen for custom tab navigation events dispatched by notifications
    const handleTabNav = (e: CustomEvent<string>) => {
      if (e.detail) {
        setActiveTab(e.detail);
      }
    };
    window.addEventListener("navigate_to_app_tab" as any, handleTabNav);

    const activeUid = currentUserProfile?.uid;

    // Real-Time Firestore onSnapshot Stream scoped strictly to current user's role & UID
    const unsubscribeNotifications = DbService.subscribeNotifications((fetched) => {
      if (!fetched) return;

      const readIds = NotificationService.getReadNotificationIds();
      const roleTargeted = fetched.filter((item) =>
        NotificationService.isNotificationTargetedToUser(item, {
          role: currentUserRole,
          uid: activeUid,
          projectName: selectedProject || "ALL"
        })
      );

      // Ensure any fetched item that was ever marked read locally or persistently is locked as Read
      const sanitizedFetched = roleTargeted.map((item) => {
        const isAlreadyRead = readIds.has(item.id) ||
          !NotificationService.isNotificationUnread(item, String(currentUserRole), activeUid);

        if (isAlreadyRead) {
          NotificationService.markIdAsReadPersistently(item.id);
          return {
            ...item,
            read: true,
            status: "Read" as const,
            readBy: Array.isArray(item.readBy) ? item.readBy : []
          };
        }
        return item;
      });

      const sortedFetched = NotificationService.sortNewestToOldest(sanitizedFetched);

      setNotifications((prev) => {
        const prevReadIds = new Set(prev.filter(p => p.read === true || p.status === "Read").map(p => p.id));
        const prevIds = new Set(prev.map(n => n.id));
        const newNotifs = sortedFetched.filter(n => !prevIds.has(n.id) && !readIds.has(n.id) && !prevReadIds.has(n.id));

        if (newNotifs.length > 0) {
          newNotifs.forEach(notif => {
            if (
              notif.type === "New Registrant" &&
              NotificationService.isNotificationTargetedToUser(notif, {
                role: currentUserRole,
                uid: activeUid,
                projectName: selectedProject || "ALL"
              })
            ) {
              triggerNotificationToast(
                "New Registrant",
                notif.message || notif.description || notif.title || "New registrant account pending review"
              );
            }
          });
        }

        // Lock any item that was previously read in 'prev' so it NEVER reverts to unread
        const merged = sortedFetched.map(item => {
          if (prevReadIds.has(item.id)) {
            NotificationService.markIdAsReadPersistently(item.id);
            return { ...item, read: true, status: "Read" as const };
          }
          return item;
        });

        return NotificationService.sortNewestToOldest(merged);
      });

      // Synchronize into NotificationService and trigger live alerts/chimes/browser notifications strictly for matching role/UID
      NotificationService.mergeRemoteNotifications(sortedFetched, currentUserRole, selectedProject, activeUid);
    }, undefined, { role: currentUserRole, uid: activeUid });

    return () => {
      window.removeEventListener("navigate_to_app_tab" as any, handleTabNav);
      if (typeof unsubscribeNotifications === "function") {
        unsubscribeNotifications();
      }
    };
  }, [isAuthenticated, isPendingUser, mfaGateRequired, currentUserRole, currentUserProfile?.uid, selectedProject]);

  // Trigger system notification toast for cross-app transmissions
  const triggerNotificationToast = (action: string, details?: string) => {
    let titleEn = "Data Transmitted";
    let titleAm = "መረጃ ተልኳል";
    let descEn = details || action || "System event transmitted successfully";
    let descAm = "ሲስተሙ መረጃን ከአንድ ሞዱል ወደ ሌላው በተሳካ ሁኔታ አስተላልፏል።";
    let type: "sync" | "success" | "warning" | "info" = "info";
    let senderApp = "Active ERP Module";
    let senderAppAm = "አገልግሎት ላይ ያለ ሞዱል";
    let receiverApp = "Central Database";
    let receiverAppAm = "ማዕከላዊ ዳታቤዝ";

    const actLower = String(action || "").toLowerCase();
    const detLower = String(details || "").toLowerCase();

    if (actLower.includes("offline queue") || actLower.includes("offline queue synchronized") || detLower.includes("synchronized pending local")) {
      titleEn = "Offline Buffer Synchronized";
      titleAm = "የመስመር ውጭ መረጃ ተመሳስሏል";
      descEn = "Attendance records successfully transferred from terminal local buffer to cloud storage.";
      descAm = "የመገኘት መዝገቦች ከተርሚናል አካባቢያዊ ማከማቻ ወደ ዋናው መስሪያ ቤት ደመና በተሳካ ሁኔታ ተላልፈዋል";
      senderApp = "Local Terminal Buffer";
      senderAppAm = "የአካባቢ ተርሚናል ማከማቻ";
      receiverApp = "Head Office Cloud DB";
      receiverAppAm = "ዲጂታል ኮንስትራክሽን ERP ዋና መስሪያ ቤት የደመና ዳታቤዝ";
      type = "sync";
    } else if (actLower.includes("biometric") || actLower.includes("attendance logged") || actLower.includes("attendance scan")) {
      titleEn = "Biometric Record Dispatched";
      titleAm = "ባዮሜትሪክ መረጃ ተልኳል";
      descEn = details;
      descAm = "የሰራተኛው ባዮሜትሪክ መረጃ በቀጥታ ወደ ማዕከላዊ የመገኘት መቆጣጠሪያ ተልኳል።";
      senderApp = "Biometric Gate Terminal";
      senderAppAm = "ባዮሜትሪክ መግቢያ በር";
      receiverApp = "Central Attendance DB";
      receiverAppAm = "ማዕከላዊ የመገኘት መዝገብ ዳታቤዝ";
      type = "success";
    } else if (actLower.includes("sap erp") || actLower.includes("erp") || actLower.includes("ledger") || detLower.includes("synchronized to central") || detLower.includes("sap")) {
      titleEn = "SAP ERP Integration Sync";
      titleAm = "ከ SAP ERP ጋር ማመሳሰል";
      descEn = "Financial and materials payload reconciled with external SAP gateway.";
      descAm = "የሂሳብ እና የንብረት ዝመና መረጃ ከውጭ SAP ሲስተም ጋር በተሳካ ሁኔታ ተገናኝቷል።";
      senderApp = "Enterprise ERP Hub";
      senderAppAm = "ኢንተርፕራይዝ ERP ሲስተም";
      receiverApp = "SAP ERP Gateway";
      receiverAppAm = "ማዕከላዊ SAP መግቢያ";
      type = "sync";
    } else if (actLower.includes("performance") || actLower.includes("evaluation") || actLower.includes("evaluated")) {
      titleEn = "Performance File Transmitted";
      titleAm = "የአፈጻጸም ግምገማ ተልኳል";
      descEn = "Worker grading metrics transferred directly to Head Office HR directory.";
      descAm = "የሰራተኛው ውጤትና ግምገማ መረጃ ወደ ዋናው መስሪያ ቤት HR መዝገብ ተላልፏል።";
      senderApp = "Performance Evaluator App";
      senderAppAm = "የአፈጻጸም መመዘኛ መተግበሪያ";
      receiverApp = "Corporate HR Core";
      receiverAppAm = "የዋና መስሪያ ቤት HR ማዕከል";
      type = "success";
    } else if (actLower.includes("safety") || actLower.includes("hse") || actLower.includes("safety score")) {
      titleEn = "HSE Compliance Synced";
      titleAm = "የደህንነት መረጃ ተመሳስሏል";
      descEn = "Daily hazard log & toolbox session details synchronized with safety division.";
      descAm = "የዕለታዊ ደህንነት ውይይት መዝገብ ወደ ዋናው የHSE መቆጣጠሪያ ማዕከል ተልኳል።";
      senderApp = "Site Safety Monitor";
      senderAppAm = "የሳይት ደህንነት ተቆጣጣሪ";
      receiverApp = "HSE Headquarters Hub";
      receiverAppAm = "HSE ዋና መስሪያ ቤት ማዕከል";
      type = "success";
    } else if (actLower.includes("snag") || actLower.includes("quality") || actLower.includes("defect")) {
      titleEn = "Quality Audit Transmitted";
      titleAm = "የጥራት ቁጥጥር መረጃ ተልኳል";
      descEn = "Defect status and repair checklist synchronized with site supervisor app.";
      descAm = "የጥራት ጉድለት ዝርዝር ሪፖርት ወደ ግንባታ ተቆጣጣሪ ክፍል መተግበሪያ ተልኳል።";
      senderApp = "Quality Assurance Auditor";
      senderAppAm = "የጥራት ቁጥጥር ሞዱል";
      receiverApp = "Engineering Defect Core";
      receiverAppAm = "የመሃንዲሶች መቆጣጠሪያ ማዕከል";
      type = "warning";
    } else if (actLower.includes("drone") || actLower.includes("flight") || actLower.includes("mapping")) {
      titleEn = "Drone Photogrammetry Synced";
      titleAm = "የድሮን ካርታ መረጃ ተመሳስሏል";
      descEn = "Aerial raster mapping and topography files dispatched to CAD modeler.";
      descAm = "የድሮን የአየር ላይ ፎቶዎችና ካርታ ወደ CAD ሞዴሊንግ ሲስተም ተልኳል።";
      senderApp = "UAV Drone Flight App";
      senderAppAm = "የድሮን በረራ መተግበሪያ";
      receiverApp = "Autodesk CAD Viewer";
      receiverAppAm = "የCAD ስዕሎች መጋዘን";
      type = "sync";
    } else if (actLower.includes("zone") || actLower.includes("planning") || actLower.includes("progress")) {
      titleEn = "Site Schedule Updated";
      titleAm = "የሳይት ግንባታ እቅድ ተዘምኗል";
      descEn = "Formwork progress metrics synchronized with project scheduler engine.";
      descAm = "የአሉሚኒየም ፎርምወርክ ስራ ሂደት ከጊዜ ሰሌዳው ጋር ተመሳስሏል።";
      senderApp = "Daily Progress Logger";
      senderAppAm = "ዕለታዊ ሂደት መመዝገቢያ";
      receiverApp = "Planning Scheduler Core";
      receiverAppAm = "እቅድና የጊዜ ሰሌዳ ሞዱል";
      type = "info";
    } else if (actLower.includes("worker") || actLower.includes("personnel") || actLower.includes("staff")) {
      titleEn = "Staff Database Replicated";
      titleAm = "የሰራተኞች መረጃ ተዘምኗል";
      descEn = "Employee details automatically replicated to biometric access panels.";
      descAm = "የሰራተኛው አዲስ መረጃ ወደ ባዮሜትሪክ መለያ መሣሪያዎች በተሳካ ሁኔታ ተላልፏል።";
      senderApp = "Personnel Register (HR)";
      senderAppAm = "የሰራተኞች HR መዝገብ";
      receiverApp = "Biometric Control Hub";
      receiverAppAm = "ባዮሜትሪክ ማዕከል";
      type = "sync";
    } else if (actLower.includes("registrant") || actLower.includes("new user") || actLower.includes("register")) {
      titleEn = "New Registrant Registered";
      titleAm = "አዲስ ተመዝጋቢ በሲስተሙ ላይ ገብቷል";
      descEn = details;
      descAm = details;
      senderApp = "Self-Registration Portal";
      senderAppAm = "የምዝገባ ማዕከል";
      receiverApp = "Admin & HQ Consoles";
      receiverAppAm = "የአስተዳደር እና የዋና መ/ቤት ሰሌዳ";
      type = "success";
    } else if (actLower.includes("network status") || actLower.includes("online") || actLower.includes("offline")) {
      titleEn = "Network State Synchronized";
      titleAm = "የኔትወርክ ግንኙነት ተስተካክሏል";
      descEn = actLower.includes("online") ? "Cloud datastore connection restored. Auto-sync active." : "Local buffer fallback activated. Data cached locally.";
      descAm = actLower.includes("online") ? "ከደመና ማከማቻ ጋር ያለው ግንኙነት ተመልሷል። የቀጥታ ማመሳሰል በርቷል።" : "ከደመና ማከማቻ ጋር ያለው ግንኙነት ተቋርጧል። መረጃዎች በአካባቢው ይቀመጣሉ።";
      senderApp = "Device Connectivity Gateway";
      senderAppAm = "የመሳሪያው ግንኙነት መቆጣጠሪያ";
      receiverApp = "Cloud Server Broker";
      receiverAppAm = "የደመና ሰርቨር ማገናኛ";
      type = actLower.includes("online") ? "sync" : "warning";
    } else if (actLower.includes("survey") || actLower.includes("leica") || actLower.includes("instrument")) {
      titleEn = "Leica TS16 Telemetry Transmitted";
      titleAm = "የሰርቬይንግ ልኬት መረጃ ተልኳል";
      descEn = "Survey total station coordinate buffer uploaded to CAD planning system.";
      descAm = "የሰርቬይ መለኪያ መረጃ ከላይካ መሣሪያ በቀጥታ ወደ CAD ዲዛይን ሲስተም ተልኳል።";
      senderApp = "Leica Total Station TS16";
      senderAppAm = "ላይካ ሰርቬይንግ መሣሪያ";
      receiverApp = "Cloud CAD Planner";
      receiverAppAm = "ደመና-ተኮር CAD ሲስተም";
      type = "sync";
    }

    const toastId = `${Date.now()}-${Math.random()}`;
    const newToast: AppToast = {
      id: toastId,
      titleEn,
      titleAm,
      descEn,
      descAm,
      type,
      senderApp,
      senderAppAm,
      receiverApp,
      receiverAppAm,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    };

    setToasts(prev => [newToast, ...prev.slice(0, 4)]); // Keep at most 5 toasts visible

    // Self-dismiss after 6 seconds
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== toastId));
    }, 6000);
  };

  // Audit log generator helper
  const logAction = (action: string, details: string, customizedRole?: UserRole) => {
    const activeRole = customizedRole || currentUserRole;
    const logId = `AUD-${Date.now().toString().slice(-4)}-${Math.floor(1000 + Math.random() * 9000)}`;
    const newLog: AuditLog = {
      id: logId,
      timestamp: new Date().toISOString().replace("T", " ").slice(0, 19),
      userId: currentUserProfile?.uid || (
        activeRole === UserRole.HEAD_OFFICE ? "HO-01" :
        activeRole === UserRole.PROJECT_MANAGER ? "PM-01" :
        activeRole === UserRole.SECTION_HEAD ? "SH-01" :
        activeRole === UserRole.SUPERVISOR ? "SV-01" :
        activeRole === UserRole.SITE_ENGINEER ? "SE-01" :
        activeRole === UserRole.SURVEYOR ? "SR-01" :
        activeRole === UserRole.TIME_KEEPER ? "TK-01" :
        activeRole === UserRole.TEAM_LEADER ? "TL-01" :
        activeRole === UserRole.GANG_CHIEF ? "GC-01" :
        activeRole === UserRole.WAREHOUSE_MANAGER ? "WM-01" :
        activeRole === UserRole.STORE_MANAGER ? "SM-01" : "W-101"
      ),
      userName: currentUserProfile?.displayName ? `${currentUserProfile.displayName} (${currentUserProfile.role})` : `${activeRole} User`,
      role: activeRole,
      action,
      details
    };

    // Restrict location capture strictly to attendance-related actions by field-level roles
    const actLower = action.toLowerCase();
    const isAttendanceAction = actLower.includes("attendance") || actLower.includes("clock");
    
    // Field-level attendance roles
    const fieldAttendanceRoles: (UserRole | string)[] = [
      UserRole.TEAM_LEADER,
      UserRole.GANG_CHIEF,
      UserRole.ASSEMBLER,
      UserRole.TIME_KEEPER,
      UserRole.WORKER
    ];

    const isFieldRole = fieldAttendanceRoles.includes(activeRole) ||
                        ["team leader", "gang chief", "assembler", "time keeper", "worker"].includes(String(activeRole).toLowerCase());

    const isSensitive = isAttendanceAction && isFieldRole;

    if (isSensitive) {
      newLog.gps = {
        latitude: 0,
        longitude: 0,
        status: "locating"
      };
    }

    setAuditLogs((prev) => [newLog, ...prev]);
    triggerNotificationToast(action, details);
    DbService.addAuditLog(newLog).catch(e => console.error("Error writing audit log:", e));

    // Fetch GPS coordinates asynchronously
    if (isSensitive) {
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (position) => {
            const gps = {
              latitude: parseFloat(position.coords.latitude.toFixed(6)),
              longitude: parseFloat(position.coords.longitude.toFixed(6)),
              accuracy: Math.round(position.coords.accuracy),
              status: "acquired" as const
            };
            setAuditLogs((prevLogs) =>
              prevLogs.map((log) => (log.id === logId ? { ...log, gps } : log))
            );
            DbService.addAuditLog({ ...newLog, gps }).catch(e => console.error(e));
          },
          (error) => {
            console.warn("Geolocation failed or denied:", error);
            const statusVal = error.code === error.PERMISSION_DENIED ? ("denied" as const) : ("unavailable" as const);
            const gps = {
              latitude: 0,
              longitude: 0,
              status: statusVal
            };
            setAuditLogs((prevLogs) =>
              prevLogs.map((log) => (log.id === logId ? { ...log, gps } : log))
            );
            DbService.addAuditLog({ ...newLog, gps }).catch(e => console.error(e));
          },
          { enableHighAccuracy: true, timeout: 4500, maximumAge: 0 }
        );
      } else {
        // No geolocation API available on device
        const gps = {
          latitude: 0,
          longitude: 0,
          status: "unavailable" as const
        };
        setAuditLogs((prevLogs) =>
          prevLogs.map((log) => (log.id === logId ? { ...log, gps } : log))
        );
        DbService.addAuditLog({ ...newLog, gps }).catch(e => console.error(e));
      }
    }
  };

  // State Manipulation Handlers
  const handleAddAttendance = async (record: AttendanceRecord) => {
    setAttendance((prev) => {
      const exists = prev.some((r) => r.id === record.id);
      if (exists) {
        return prev.map((r) => (r.id === record.id ? record : r));
      }
      return [record, ...prev];
    });
    await DbService.addAttendanceRecord(record);
    logAction("Biometric Attendance Logged", `Clocked ${record.checkOut ? "OUT" : "IN"} worker ${record.workerName} via ${record.method}. Status: ${record.status}`);
  };

  const handleUpdateZone = async (updatedZone: ProjectZone) => {
    setZones((prev) => prev.map((z) => (z.id === updatedZone.id ? updatedZone : z)));
    await DbService.updateZone(updatedZone);
    logAction("Zone Plan Updated", `Updated completion stats for Zone ${updatedZone.zone} on floor ${updatedZone.floor}. Overall Completion: ${updatedZone.completionPercentage}%`);
  };

  const handleAddZone = async (newZone: ProjectZone) => {
    setZones((prev) => {
      if (prev.some((z) => z.id === newZone.id)) return prev;
      return [...prev, newZone];
    });
    await DbService.updateZone(newZone);
    logAction("New Zone Created", `Created structural project zone ${newZone.id} in building ${newZone.building}`);
  };

  const handleAddLog = async (newLog: DailyProgressLog) => {
    setProgressLogs((prev) => [newLog, ...prev]);
    await DbService.addProgressLog(newLog);
    logAction("Daily Progress Logged", `Logged formwork metrics for ${newLog.zone}. Installed: ${newLog.installedPanels} panels, Stripped: ${newLog.removedPanels} panels.`);
  };

  const handleAddEvaluation = async (newEval: PerformanceEvaluation) => {
    setEvaluations((prev) => [newEval, ...prev]);
    await DbService.addEvaluation(newEval);
    logAction("Worker Performance Evaluated", `Evaluated worker ${newEval.workerName}. Overall Score: ${newEval.totalScore}/100. Rank: ${newEval.level}`);
  };

  const handleAddSafetyLog = async (newSafetyLog: SafetyLog) => {
    setSafetyLogs((prev) => [newSafetyLog, ...prev]);
    await DbService.addSafetyLog(newSafetyLog);
    logAction("Safety Audit Registered", `Logged safety Toolbox topic: "${newSafetyLog.toolboxTopic}". Daily Safety Compliance Index: ${newSafetyLog.safetyScore}%`);
  };

  const handleAddSnag = async (newSnag: QualitySnag) => {
    setQualitySnags((prev) => [newSnag, ...prev]);
    await DbService.addQualitySnag(newSnag);
    logAction("Quality Snag Logged", `Reported structural defect: "${newSnag.description}" under category "${newSnag.defectType}"`);
  };

  const handleResolveSnag = async (snagId: string) => {
    setQualitySnags((prev) => 
      prev.map((snag) => snag.id === snagId ? { ...snag, status: "Resolved" } : snag)
    );
    const target = qualitySnags.find(s => s.id === snagId);
    if (target) {
      await DbService.updateQualitySnag({ ...target, status: "Resolved" });
    }
    logAction("Quality Snag Resolved", `Marked outstanding defect ID: ${snagId} as Resolved & verified.`);
  };

  const showHrManagerOnlyPolicyToast = (actionDescAm: string, actionDescEn: string) => {
    const toastId = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [
      {
        id: toastId,
        titleEn: "HR Manager Authorization Required",
        titleAm: "የHR Manager ፈቃድ ያስፈልጋል",
        descEn: actionDescEn,
        descAm: actionDescAm,
        type: "warning",
        senderApp: "HR Policy Guard",
        senderAppAm: "የHR ሕግ ቁጥጥር",
        receiverApp: String(currentUserRole),
        receiverAppAm: String(currentUserRole),
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
      },
      ...prev.slice(0, 4),
    ]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== toastId));
    }, 6000);
  };

  // Admin roster operations (Company policy: strictly HR Manager ONLY)
  const handleAddWorker = async (w: Worker) => {
    if (currentUserRole !== UserRole.HR_MANAGER) {
      logAction(
        "Unauthorized Worker Registration Blocked",
        `Blocked ${currentUserRole} from registering employee ${w.name} (${w.id}). Only HR Manager is authorized.`
      );
      showHrManagerOnlyPolicyToast(
        "በድርጅቱ ሕግ መሠረት የሠራተኞችን መረጃ ማስመዝገብና ማሻሻል የሚችለው HR manager ብቻ ነው።",
        "According to company policy, only the HR Manager can register or modify employee information."
      );
      return;
    }
    setWorkers((prev) => [w, ...prev.filter(existing => existing.id !== w.id)]);
    await DbService.addWorker(w);
    await DbService.saveUser({
      id: w.id,
      uid: w.id,
      employeeId: w.id,
      displayName: w.name,
      name: w.name,
      phoneNumber: w.phoneNumber || "",
      email: (w as any).email || "",
      role: w.position || w.trade || UserRole.WORKER,
      requestedRole: w.position || w.trade || UserRole.WORKER,
      department: w.department || "",
      trade: w.trade || "",
      status: w.status || "Active",
      createdAt: new Date().toISOString()
    });
    logAction("Worker Registered", `Added/Updated worker ${w.name} (${w.trade}) to department ${w.department}`);

    // Create a system notification strictly for Admin, Director, Head Office, and HR
    const registrantTargetRoles: (UserRole | string)[] = [
      UserRole.SUPER_ADMIN,
      UserRole.DIRECTOR,
      UserRole.HEAD_OFFICE,
      UserRole.HR_MANAGER,
      UserRole.HR
    ];
    const newNotif: SystemNotification = {
      id: `NOTIF-REG-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      type: "New Registrant",
      title: isAmharic ? `አዲስ ተመዝጋቢ: ${w.name}` : `New Registrant: ${w.name}`,
      message: isAmharic 
        ? `አዲስ ሰራተኛ ${w.name} (${w.trade || w.department}) በሲስተሙ ላይ ተመዝግቧል። መለያ ቁጥር: ${w.id}`
        : `New staff member ${w.name} (${w.trade || w.department}) has registered on the system. ID: ${w.id}`,
      category: "User Approval Notifications",
      priority: "High",
      status: "Unread",
      projectName: selectedProject || "Global System",
      targetRoles: registrantTargetRoles,
      timestamp: new Date().toISOString(),
      read: false
    };

    try {
      await DbService.addNotification(newNotif);
      if (
        NotificationService.isNotificationTargetedToUser(newNotif, {
          role: currentUserRole,
          uid: currentUserProfile?.uid,
          projectName: selectedProject || "ALL"
        })
      ) {
        setNotifications((prev) => [newNotif, ...prev]);
      }

      // Create Enterprise Notification for Admin, Director, Head Office, and HR
      NotificationService.createNotification({
        title: `New Registrant: ${w.name}`,
        titleAm: `አዲስ ተመዝጋቢ: ${w.name}`,
        description: `New staff member ${w.name} (${w.position || w.trade || w.department || "Staff"}) has registered on the ERP system. ID: ${w.id}`,
        descriptionAm: `አዲስ ሰራተኛ/ተመዝጋቢ ${w.name} (${w.position || w.trade || w.department || "ሰራተኛ"}) በሲስተሙ ላይ ተመዝግቧል። መለያ ቁጥር: ${w.id}`,
        category: "User Approval Notifications",
        priority: "High",
        status: "Unread",
        projectName: selectedProject || "Global System",
        siteName: "Worker Enrollment Kiosk",
        sender: w.name,
        senderRole: String(w.position || w.trade || "Registered Worker"),
        receiver: "Admin, Director, Head Office & HR",
        targetRoles: registrantTargetRoles,
        deliveryChannels: { inApp: true, push: true, email: true, sms: false },
        actionTab: "admin"
      });

      // Also trigger a toast instantly for current user ONLY if their role matches targetRoles
      if (
        NotificationService.isNotificationTargetedToUser(newNotif, {
          role: currentUserRole,
          uid: currentUserProfile?.uid,
          projectName: selectedProject || "ALL"
        })
      ) {
        triggerNotificationToast("New Registrant", newNotif.message);
      }
    } catch (e) {
      console.error("Error writing system notification for registrant:", e);
    }
  };

  const handleCreateNotification = React.useCallback(async (notifData: any, optionalMessage?: string) => {
    try {
      const isObj = notifData && typeof notifData === "object";
      const title = isObj ? (notifData.title || "Material Event") : String(notifData);
      const desc = isObj ? (notifData.description || notifData.message || notifData.title || "") : (optionalMessage || String(notifData));
      const resolvedTargetRoles: (UserRole | string)[] =
        isObj && Array.isArray(notifData.targetRoles) && notifData.targetRoles.length > 0
          ? notifData.targetRoles
          : isObj && notifData.targetRole
          ? [String(notifData.targetRole)]
          : [UserRole.SUPER_ADMIN, UserRole.DIRECTOR];

      if (NotificationService && NotificationService.createNotification) {
        NotificationService.createNotification(isObj ? { ...notifData, targetRoles: resolvedTargetRoles } : {
          title,
          description: desc,
          category: "Inventory & Material Dispatch",
          priority: "Medium",
          status: "Unread",
          projectName: selectedProject || "Global System",
          targetRoles: resolvedTargetRoles
        });
      }

      const sysNotif: SystemNotification = {
        id: isObj && notifData.id ? notifData.id : `n-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
        type: isObj && notifData.type ? notifData.type : "Material Event",
        title: title,
        message: desc,
        description: desc,
        timestamp: isObj && notifData.timestamp ? notifData.timestamp : new Date().toISOString(),
        read: false,
        status: "Unread",
        category: isObj && notifData.category ? notifData.category : "Inventory & Material Dispatch",
        priority: isObj && notifData.priority ? notifData.priority : "Medium",
        projectName: isObj && notifData.projectName ? notifData.projectName : (selectedProject || "Global System"),
        siteName: isObj && notifData.siteName ? notifData.siteName : "Main Site",
        sender: isObj && notifData.sender ? notifData.sender : "Store Manager",
        senderRole: isObj && notifData.senderRole ? notifData.senderRole : "Store Manager",
        receiver: isObj && notifData.receiver ? notifData.receiver : "Authorized Role Users",
        targetRoles: resolvedTargetRoles,
        actionTab: isObj && notifData.actionTab ? notifData.actionTab : "morning-requisitions",
        titleAm: isObj && notifData.titleAm ? notifData.titleAm : title,
        descriptionAm: isObj && notifData.descriptionAm ? notifData.descriptionAm : desc,
        ...(isObj ? notifData : {})
      };

      await DbService.addNotification(sysNotif);
      const isForCurrentUser = NotificationService.isNotificationTargetedToUser(sysNotif, {
        role: currentUserRole,
        uid: currentUserProfile?.uid,
        projectName: selectedProject || "ALL"
      });
      if (isForCurrentUser) {
        setNotifications((prev) => [sysNotif, ...prev]);
        triggerNotificationToast(title, desc);
      }
    } catch (err) {
      console.error("Error creating notification in App.tsx:", err);
    }
  }, [selectedProject, currentUserRole, currentUserProfile?.uid]);

  const handleMarkAsReadNotification = React.useCallback(async (id: string) => {
    const activeUid = currentUserProfile?.uid;
    // 1. Immediately lock ID into persistent storage for this browser user
    NotificationService.markIdAsReadPersistently(id);
    NotificationService.markAsRead(id, currentUserRole, activeUid);

    setNotifications((prev) => {
      const updated = prev.map((n) => {
        if (n.id === id) {
          const currentReadBy = Array.isArray(n.readBy) ? n.readBy : [];
          const additions = [String(currentUserRole), activeUid].filter((x): x is string => Boolean(x));
          const newReadBy = Array.from(new Set([...currentReadBy, ...additions]));
          return {
            ...n,
            read: true,
            status: "Read",
            readBy: newReadBy
          };
        }
        return n;
      });

      const target = updated.find((n) => n.id === id);
      if (target) {
        const isMultiRole = Array.isArray(target.targetRoles) && target.targetRoles.length > 1;
        const original = prev.find((n) => n.id === id);
        const firestorePayload = isMultiRole && original
          ? { ...original, readBy: target.readBy }
          : target;
        DbService.updateNotification(firestorePayload).catch((e) =>
          console.error("Error updating notification in Firestore:", e)
        );
      }
      return NotificationService.sortNewestToOldest(updated);
    });
  }, [currentUserRole, currentUserProfile?.uid]);

  const handleMarkAllAsReadNotifications = React.useCallback(async () => {
    const activeUid = currentUserProfile?.uid;
    NotificationService.markAllAsRead(currentUserRole, selectedProject, activeUid);

    setNotifications((prev) => {
      const visibleIds = prev
        .filter((n) =>
          NotificationService.isNotificationTargetedToUser(n, {
            role: currentUserRole,
            uid: activeUid,
            projectName: selectedProject || "ALL"
          })
        )
        .map((n) => n.id);
      NotificationService.markMultipleIdsAsReadPersistently(visibleIds);

      const additions = [String(currentUserRole), activeUid].filter((x): x is string => Boolean(x));
      const updated = prev.map((n) => {
        if (!visibleIds.includes(n.id)) return n;
        const currentReadBy = Array.isArray(n.readBy) ? n.readBy : [];
        const newReadBy = Array.from(new Set([...currentReadBy, ...additions]));
        return {
          ...n,
          read: true,
          status: "Read",
          readBy: newReadBy
        };
      });

      updated
        .filter((n) => visibleIds.includes(n.id))
        .forEach((n) => {
          const isMultiRole = Array.isArray(n.targetRoles) && n.targetRoles.length > 1;
          const original = prev.find((p) => p.id === n.id);
          const payload = isMultiRole && original ? { ...original, readBy: n.readBy } : n;
          DbService.updateNotification(payload).catch((e) =>
            console.error("Error updating notification in Firestore:", e)
          );
        });
      return NotificationService.sortNewestToOldest(updated);
    });
  }, [currentUserRole, currentUserProfile?.uid, selectedProject]);

  const isBiometricOnlyWorkerUpdate = (existingWorker: Worker | undefined, nextWorker: Worker): boolean => {
    if (!existingWorker) return false;
    const allowedBiometricKeys = new Set([
      "biometricEnrollmentStatus",
      "biometricWorkflowStage",
      "biometricDeviceId",
      "biometricDeviceName",
      "biometricDeviceModel",
      "biometricDeviceSerialNumber",
      "biometricDeviceUserId",
      "biometricEnrollmentDate",
      "biometricMappingStatus",
      "biometricMappingId",
      "biometricAttendanceActivated",
      "biometricAttendanceActivatedAt",
      "biometricEnrolledBy",
      "biometricEnrolledByUid",
      "biometricRegistered",
      "updatedAt",
    ]);
    const allKeys = new Set([
      ...Object.keys(existingWorker as Record<string, any>),
      ...Object.keys(nextWorker as Record<string, any>),
    ]);
    for (const key of allKeys) {
      if (allowedBiometricKeys.has(key)) continue;
      const prevVal = (existingWorker as Record<string, any>)[key];
      const nextVal = (nextWorker as Record<string, any>)[key];
      if (JSON.stringify(prevVal ?? null) !== JSON.stringify(nextVal ?? null)) {
        return false;
      }
    }
    return true;
  };

  const handleUpdateWorker = async (updatedWorker: Worker) => {
    const existingWorker = workers.find((w) => w.id === updatedWorker.id);
    const isAllowedBiometricOnlyByHrOfficer =
      currentUserRole === UserRole.HR && isBiometricOnlyWorkerUpdate(existingWorker, updatedWorker);

    if (currentUserRole !== UserRole.HR_MANAGER && !isAllowedBiometricOnlyByHrOfficer) {
      logAction(
        "Unauthorized Worker Update Blocked",
        `Blocked ${currentUserRole} from modifying employee ${updatedWorker.name} (${updatedWorker.id}). Only HR Manager is authorized.`
      );
      showHrManagerOnlyPolicyToast(
        "በድርጅቱ ሕግ መሠረት የሠራተኞችን መረጃ ማሻሻልና ማስተካከል የሚችለው HR manager ብቻ ነው።",
        "According to company policy, only the HR Manager can modify and update employee information."
      );
      return;
    }

    setWorkers((prev) => prev.map((w) => (w.id === updatedWorker.id ? updatedWorker : w)));
    await DbService.updateWorker(updatedWorker);
    logAction("Worker Profile Updated", `Modified credentials/skills for ${updatedWorker.name} (${updatedWorker.id})`);
  };

  const handleDeleteWorker = async (id: string) => {
    if (currentUserRole !== UserRole.HR_MANAGER) {
      logAction(
        "Unauthorized Worker Deletion Blocked",
        `Blocked ${currentUserRole} from deleting employee ${id}. Only HR Manager is authorized.`
      );
      showHrManagerOnlyPolicyToast(
        "በድርጅቱ ሕግ መሠረት የሠራተኞችን መረጃ ማሻሻልና መሰረዝ የሚችለው HR manager ብቻ ነው።",
        "According to company policy, only the HR Manager can modify or remove employee information."
      );
      return;
    }
    const worker = workers.find(w => w.id === id);
    setWorkers((prev) => prev.filter((w) => w.id !== id));
    await DbService.deleteWorker(id);
    logAction("Worker Terminated", `Removed worker ${worker ? worker.name : id} from organization roster`);
  };

  const handleAddTeam = async (team: Team) => {
    setTeams((prev) => [...prev, team]);
    await DbService.addTeam(team);
    logAction("Construction Team Created", `Registered team "${team.name}" in department ${team.department}`);
  };

  if (isAuthLoading) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-slate-100 font-sans relative overflow-hidden">
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#0f172a_1px,transparent_1px),linear-gradient(to_bottom,#0f172a_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,#000_70%,transparent_100%)] opacity-30" />
        <div className="relative z-10 flex flex-col items-center space-y-6 max-w-md px-6 text-center">
          <div className="p-4 bg-red-600/10 border border-red-500/30 text-red-500 rounded-2xl shadow-xl shadow-red-600/10 animate-pulse">
            <RefreshCw size={40} className="animate-spin text-red-500" />
          </div>
          <div>
            <h2 className="text-xl font-bold tracking-tight text-white leading-tight">
              {isAmharic ? "የተጠቃሚ መለያ በማረጋገጥ ላይ..." : "Authenticating User Profile..."}
            </h2>
            <p className="text-xs text-slate-400 mt-2 leading-relaxed font-mono">
              {isAmharic 
                ? "እባክዎ የደመና መለያዎ እና የፍቃድ ደረጃዎ እስኪረጋገጥ ድረስ ይጠብቁ..." 
                : "Synchronizing auth session & user profile snapshot from Firestore..."}
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <LoginScreen
        isAmharic={isAmharic}
        onLanguageToggle={() => setIsAmharic(!isAmharic)}
        auditLogsCount={auditLogs.length}
        onLoginSuccess={(role, method, loginLog, registeredProfile) => {
          const activeRole = (registeredProfile?.role as UserRole) || role || ("Pending" as UserRole);
          if (registeredProfile) {
            setCurrentUserProfile(registeredProfile);
          } else if (!auth?.currentUser) {
            setCurrentUserProfile({
              uid: "dev-demo-" + activeRole,
              displayName: `${activeRole} User`,
              role: activeRole,
              status: activeRole === ("Pending" as any) ? "Pending" : "Active",
              email: `${String(activeRole).toLowerCase().replace(/\s+/g, ".")}@company.local`
            });
          }

          setCurrentUserRole(activeRole);
          setIsAuthenticated(true);
          if (auth?.currentUser && isSensitiveRole(activeRole)) {
            setMfaVerified(method.includes("MFA") || method.includes("TOTP"));
          } else {
            setMfaVerified(true);
          }
          setLoginMetadata(loginLog);
          setLocationGranted(null);
          setIsCheckingLocation(false);

          // Route Warehouse Manager, Material Handling & Gate Security to Warehouse & Site Store; Site/Store Manager to Site Store App
          if (
            activeRole === UserRole.WAREHOUSE_MANAGER ||
            activeRole === UserRole.MATERIAL_HANDLING ||
            activeRole === UserRole.GATE_SECURITY_OFFICER
          ) {
            setActiveTab("warehouseSiteStore");
          } else if (activeRole === UserRole.SITE_MANAGER || activeRole === UserRole.STORE_MANAGER) {
            setActiveTab("storeOwnerApp");
          }

          logAction("User Secure Login", `Method: ${method} | Acted as Acting Role: ${activeRole} | Metadata: ${JSON.stringify(loginLog)}`, activeRole);

          if (activeRole !== ("Pending" as any) && (!auth?.currentUser || !isSensitiveRole(activeRole) || method.includes("MFA"))) {
            const activeUid = registeredProfile?.uid || auth?.currentUser?.uid;
            Promise.all([
              DbService.getWorkers(),
              DbService.getAuditLogs(),
              DbService.getNotifications({ role: activeRole, uid: activeUid })
            ]).then(([fetchedWorkers, fetchedAudit, fetchedNotifications]) => {
              setWorkers(fetchedWorkers);
              setAuditLogs(fetchedAudit);
              setNotifications(fetchedNotifications);
            }).catch((err) => {
              console.error("Error refreshing data on login success in background:", err);
            });
          }
        }}
      />
    );
  }

  // App-wide Location Permission Gate disabled for general navigation

  if (isPendingUser) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-slate-100 font-sans relative overflow-hidden p-6">
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#0f172a_1px,transparent_1px),linear-gradient(to_bottom,#0f172a_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,#000_70%,transparent_100%)] opacity-30" />
        
        <div className="relative z-10 max-w-md w-full bg-slate-900 border border-slate-800 rounded-2xl p-8 shadow-2xl space-y-6 text-center">
          <div className="w-16 h-16 bg-amber-500/10 border border-amber-500/30 text-amber-500 rounded-2xl flex items-center justify-center mx-auto shadow-lg shadow-amber-500/10">
            <ShieldAlert size={32} />
          </div>

          <div className="space-y-2">
            <span className="text-[10px] uppercase font-black tracking-widest text-amber-500 bg-amber-500/10 px-2.5 py-1 rounded-full border border-amber-500/20">
              {isAmharic ? "መለያ በማጽደቅ ሂደት ላይ" : "Account Pending Approval"}
            </span>
            <h2 className="text-xl font-extrabold text-white tracking-tight">
              {isAmharic ? "እንኳን ደህና መጡ!" : "Welcome to Digital Construction ERP"}
            </h2>
            <p className="text-sm font-semibold text-slate-300">
              {currentUserProfile?.displayName || auth?.currentUser?.email || "User"}
            </p>
          </div>

          <div className="bg-slate-950/70 p-4 rounded-xl border border-slate-800/80 text-left space-y-2 text-xs font-sans">
            <div className="flex justify-between border-b border-slate-800 pb-2">
              <span className="text-slate-500">{isAmharic ? "ኢሜል:" : "Email:"}</span>
              <span className="font-mono text-slate-300">{currentUserProfile?.email || auth?.currentUser?.email || "N/A"}</span>
            </div>
            <div className="flex justify-between border-b border-slate-800 pb-2">
              <span className="text-slate-500">{isAmharic ? "ስልክ:" : "Phone:"}</span>
              <span className="font-mono text-slate-300">{currentUserProfile?.phoneNumber || "N/A"}</span>
            </div>
            <div className="flex justify-between border-b border-slate-800 pb-2">
              <span className="text-slate-500">{isAmharic ? "የተጠየቀው የስራ ድርሻ:" : "Requested Role:"}</span>
              <span className="font-bold text-amber-400 font-mono">{currentUserProfile?.requestedRole || "Worker"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">{isAmharic ? "የስርዓት ሁኔታ:" : "System Status:"}</span>
              <span className="font-bold text-amber-400 font-mono">Pending Approval</span>
            </div>
          </div>

          {/* Account Approval Status Panel */}
          <div className="bg-amber-950/40 p-4 rounded-xl border border-amber-500/30 text-left space-y-2">
            <div className="flex items-center space-x-2 text-amber-400 font-bold text-xs">
              <Clock size={16} />
              <span>{isAmharic ? "የማጽደቅ ሂደት በማካሄድ ላይ (Awaiting Approval)" : "Awaiting Administrator Approval"}</span>
            </div>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              {isAmharic
                ? "መለያዎ በሲስተሙ አስተዳዳሪ (Super Admin / Head Office / HR) እስከሚፀድቅ ድረስ 'Pending' ደረጃ ላይ ይቆያል።"
                : "Your account will remain in 'Pending' state until it is reviewed and activated by an authorized Administrator."}
            </p>
          </div>

          <p className="text-xs text-slate-400 leading-relaxed font-sans">
            {isAmharic 
              ? "የመለያ ጥያቄዎ በተሳካ ሁኔታ ተመዝግቧል። የዋና መስሪያ ቤት አስተዳዳሪ ወይም የሰው ኃይል ኃላፊ የስራ ድርሻዎን ሲያፀድቁ የመተግበሪያው አገልግሎት ወዲያውኑ ይከፈታል።" 
              : "Your registration was successful. An Administrator or HR Manager must assign your system role before access to the ERP dashboard is granted."}
          </p>

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              onClick={handleRefreshProfile}
              className="flex-1 bg-red-600 hover:bg-red-500 text-white font-bold py-2.5 px-4 rounded-xl text-xs transition-all flex items-center justify-center space-x-2 cursor-pointer shadow-lg shadow-red-600/20"
            >
              <RefreshCw size={14} />
              <span>{isAmharic ? "ሁኔታውን አድስ" : "Check Status"}</span>
            </button>
            <button
              onClick={handleLogout}
              className="bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold py-2.5 px-4 rounded-xl text-xs transition-all flex items-center justify-center space-x-2 cursor-pointer border border-slate-700"
            >
              <Lock size={14} />
              <span>{isAmharic ? "ውጣ" : "Sign Out"}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (mfaGateRequired) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-slate-100 font-sans relative overflow-hidden p-6">
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#0f172a_1px,transparent_1px),linear-gradient(to_bottom,#0f172a_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,#000_70%,transparent_100%)] opacity-30" />

        <div className="relative z-10 max-w-md w-full bg-slate-900 border border-slate-800 rounded-2xl p-8 shadow-2xl space-y-5">
          <div className="flex items-center space-x-3">
            <div className="p-3 bg-red-600/15 border border-red-500/30 text-red-400 rounded-xl">
              <ShieldCheck size={28} />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-white tracking-tight">
                {isAmharic ? "ባለሁለት ደረጃ ማረጋገጫ (MFA)" : "Two-Factor Authentication Required"}
              </h2>
              <p className="text-xs text-slate-400">
                {isAmharic
                  ? `ለ "${currentUserRole}" የስራ ድርሻ TOTP ማረጋገጫ ያስፈልጋል።`
                  : `Role "${currentUserRole}" requires TOTP authenticator verification.`}
              </p>
            </div>
          </div>

          {mfaChecking ? (
            <div className="py-6 flex flex-col items-center space-y-3 text-slate-400 text-xs">
              <RefreshCw size={24} className="animate-spin text-red-500" />
              <span>{isAmharic ? "የMFA ሁኔታ በመፈተሽ ላይ..." : "Checking MFA enrollment status..."}</span>
            </div>
          ) : (
            <form onSubmit={handleSubmitAppMfa} className="space-y-4">
              {mfaEnrolled === false && mfaQrUri && (
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 flex flex-col items-center space-y-3 text-center">
                  <p className="text-xs font-semibold text-amber-300">
                    {isAmharic
                      ? "ይህን QR ኮድ በAuthenticator መተግበሪያዎ ስካን ያድርጉ"
                      : "Scan this QR code in your Authenticator app"}
                  </p>
                  <div className="bg-white p-3 rounded-xl">
                    <QRCodeSVG value={mfaQrUri} size={160} />
                  </div>
                  {mfaSecret && (
                    <div className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-[11px] font-mono text-slate-300 break-all">
                      Secret: {mfaSecret}
                    </div>
                  )}
                </div>
              )}

              {mfaEnrolled === true && (
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-300 leading-relaxed">
                  {isAmharic
                    ? 'ባለ 6 አሃዝ ኮዱ በAuthenticator መተግበሪያዎ (Google Authenticator / Microsoft Authenticator / Authy) ውስጥ በ "Digital Construction ERP" ስም ስር የሚገኝ ሲሆን በየ30 ሰከንዱ ይቀየራል።'
                    : 'Your 6-digit code is in your authenticator app (Google Authenticator / Microsoft Authenticator / Authy) under "Digital Construction ERP" and changes every 30 s.'}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  {isAmharic ? "ባለ 6 አሃዝ የማረጋገጫ ኮድ" : "6-Digit Authenticator Code"}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  required
                  value={mfaCodeInput}
                  onChange={(e) => setMfaCodeInput(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="000000"
                  className="w-full px-4 py-3 bg-slate-950 border border-slate-700 rounded-xl text-center text-lg font-mono tracking-[0.4em] text-white focus:outline-none focus:border-red-500"
                />
              </div>

              {mfaError && (
                <div className="p-3 bg-red-950/60 border border-red-500/40 rounded-xl text-xs text-red-300 font-semibold">
                  {mfaError}
                </div>
              )}

              <div className="flex gap-3">
                <button
                  type="submit"
                  disabled={mfaSubmitting || mfaCodeInput.length < 6}
                  className="flex-1 bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white font-bold py-2.5 px-4 rounded-xl text-xs transition-all cursor-pointer"
                >
                  {mfaSubmitting
                    ? (isAmharic ? "በማረጋገጥ ላይ..." : "Verifying...")
                    : (isAmharic ? "አረጋግጥ እና ክፈት" : "Verify & Continue")}
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold py-2.5 px-4 rounded-xl text-xs transition-all cursor-pointer border border-slate-700"
                >
                  {isAmharic ? "ውጣ" : "Sign Out"}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-slate-100 font-sans relative overflow-hidden">
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#0f172a_1px,transparent_1px),linear-gradient(to_bottom,#0f172a_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,#000_70%,transparent_100%)] opacity-30" />
        <div className="relative z-10 flex flex-col items-center space-y-6 max-w-md px-6 text-center">
          <div className="p-4 bg-red-600/10 border border-red-500/30 text-red-500 rounded-2xl shadow-xl shadow-red-600/10 animate-pulse">
            <RefreshCw size={40} className="animate-spin text-red-500" />
          </div>
          <div>
            <h2 className="text-xl font-bold tracking-tight text-white leading-tight">
              {isAmharic ? "መረጃ በመጫን ላይ..." : "Loading ERP Core Database..."}
            </h2>
            <p className="text-xs text-slate-400 mt-2 leading-relaxed font-mono">
              {isAmharic 
                ? "እባክዎ የደመና መረጃ ቋት እና የደህንነት መቆጣጠሪያ እስኪመሳሰሉ ድረስ ይጠብቁ።" 
                : "Synchronizing state registries with secure Digital Construction ERP construction telemetry database..."}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div 
      className="min-h-screen bg-slate-50 flex flex-col antialiased transition-[zoom] duration-150"
      style={{ zoom: `${zoomLevel}%` }}
    >
      {/* Live Floating Notification Toast */}
      <LiveNotificationToast
        onNavigateToTab={(tab) => setActiveTab(tab)}
        isAmharic={isAmharic}
        currentUserRole={currentUserRole}
        currentUserId={currentUserProfile?.uid}
        selectedProject={selectedProject || "ALL"}
      />
      
      {/* HEADER SECTION (No-print for tidy PDF generation) */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-40 no-print shadow-xs">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-2 min-h-14 flex items-center justify-between gap-2">
          
          {/* Left Side: Back Arrow + Logo & Responsive Titles */}
          <div className="flex items-center space-x-2 sm:space-x-3 shrink-0">
            {/* Quick Back Arrow Button in Header */}
            <button
              onClick={handleGoBack}
              className={`p-1.5 sm:px-2.5 sm:py-1.5 rounded-xl border flex items-center space-x-1 transition-all cursor-pointer text-xs font-black shadow-xs ${
                navigationHistory.length > 0 || activeTab !== "dashboard"
                  ? "bg-red-600 hover:bg-red-500 text-white border-red-600 shadow-red-600/20 active:scale-95"
                  : "bg-slate-100 hover:bg-slate-200 text-slate-600 border-slate-200"
              }`}
              title={isAmharic ? "ወደ ቀዳሚው ክፍል ተመለስ (Back)" : "Go Back to Previous Section (Back)"}
            >
              <ArrowLeft size={16} />
              <span className="hidden sm:inline">{isAmharic ? "ተመለስ" : "Back"}</span>
            </button>

            <div className="p-1.5 sm:p-2 bg-red-600 text-white rounded-xl flex items-center justify-center shrink-0 shadow-xs">
              <Building2 size={18} className="sm:w-5 sm:h-5" />
            </div>

            <div className="leading-tight">
              <span className="text-[10px] sm:text-xs uppercase tracking-wider font-black text-red-600 block">
                {isAmharic ? "ኮንስትራክሽን ERP" : "DIGITAL ERP"}
              </span>
              <h1 className="text-xs sm:text-sm font-extrabold text-slate-900 tracking-tight hidden sm:block truncate max-w-[220px] md:max-w-none">
                Digital Construction ERP System
              </h1>
            </div>
          </div>

          {/* Right Side: Zoom Controls + Profile + Settings + Notifications + Sync + Logout */}
          <div className="flex items-center space-x-1.5 sm:space-x-2.5 shrink-0">
            
            {/* Interactive Zoom Controls (A- / A+) */}
            <div className="flex items-center space-x-0.5 sm:space-x-1 bg-slate-100 border border-slate-200 rounded-xl p-0.5 sm:p-1 text-slate-700 shadow-2xs">
              <button
                onClick={handleZoomOut}
                className="px-1.5 py-1 hover:bg-white rounded-lg text-slate-700 hover:text-red-600 transition-colors cursor-pointer text-[10px] font-black flex items-center gap-0.5 active:scale-95"
                title={isAmharic ? "የፅሁፍ መጠን ቀንስ (Zoom Out)" : "Decrease Text Size (Zoom Out)"}
              >
                <ZoomOut size={12} />
                <span className="font-mono">A-</span>
              </button>
              
              <button
                onClick={handleResetZoom}
                className="px-1.5 py-0.5 text-[9px] sm:text-[10px] font-mono font-black bg-white rounded shadow-2xs hover:bg-slate-50 border border-slate-200 text-slate-800"
                title={isAmharic ? "ወደ 100% መልስ (Reset)" : "Reset Zoom"}
              >
                {zoomLevel}%
              </button>

              <button
                onClick={handleZoomIn}
                className="px-1.5 py-1 hover:bg-white rounded-lg text-slate-700 hover:text-emerald-600 transition-colors cursor-pointer text-[10px] font-black flex items-center gap-0.5 active:scale-95"
                title={isAmharic ? "የፅሁፍ መጠን ጨምር (Zoom In)" : "Increase Text Size (Zoom In)"}
              >
                <ZoomIn size={12} />
                <span className="font-mono">A+</span>
              </button>
            </div>

            {/* In-App PWA Install Prompt (hidden inside standalone / WebView APK) */}
            <PWAInstallButton isAmharic={isAmharic} />

            {/* Settings ⚙️ Quick Access Button */}
            {hasAccess("securitySettings") && (
              <button
                onClick={() => navigateToTab("securitySettings")}
                className={`p-1.5 sm:px-2.5 sm:py-1.5 rounded-xl border text-xs font-bold transition-colors flex items-center space-x-1 cursor-pointer ${
                  activeTab === "securitySettings"
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-200"
                }`}
                title={isAmharic ? "ቅንጅቶች (Settings ⚙️)" : "Settings ⚙️"}
              >
                <Settings size={14} className={activeTab === "securitySettings" ? "text-red-400" : "text-slate-700"} />
                <span className="hidden md:inline">{isAmharic ? "Settings ⚙️" : "Settings ⚙️"}</span>
              </button>
            )}

            {/* Locked Duty Profile Badge (Responsive) */}
            <div className="flex items-center space-x-1.5 bg-slate-100 p-1 sm:p-1.5 rounded-xl border border-slate-200 max-w-[140px] sm:max-w-[220px]">
              <div className="relative shrink-0">
                <UserCheck size={14} className="text-red-600 ml-0.5" />
                <div className="absolute -bottom-1 -right-1 bg-red-600 text-white rounded-full p-[1px] border border-white">
                  <Lock size={6} />
                </div>
              </div>
              <div className="text-left leading-none truncate pr-1">
                <span className="text-[8px] text-slate-400 uppercase font-bold tracking-wider hidden sm:block">
                  {isAmharic ? "መለያ" : "Profile"}
                </span>
                <div className="text-[10px] sm:text-xs font-bold text-slate-700 truncate">
                  {currentUserProfile?.displayName || currentUserRole}
                </div>
              </div>
            </div>

            {/* Enhanced Connection & Durable Sync Status Badge */}
            <div className={`flex items-center space-x-1 sm:space-x-1.5 px-2 py-1 sm:py-1.5 rounded-xl border text-[10px] sm:text-[11px] font-bold transition-all shadow-xs ${
              !isOnline
                ? "bg-amber-50 text-amber-800 border-amber-300 animate-pulse"
                : syncStats.isSyncing
                ? "bg-blue-50 text-blue-700 border-blue-200"
                : syncStats.pendingCount > 0
                ? "bg-orange-50 text-orange-700 border-orange-200"
                : "bg-emerald-50 text-emerald-700 border-emerald-100"
            }`}>
              <span className={`w-2 h-2 rounded-full shrink-0 ${
                !isOnline 
                  ? "bg-amber-500 animate-ping" 
                  : syncStats.isSyncing 
                  ? "bg-blue-500 animate-spin" 
                  : syncStats.pendingCount > 0 
                  ? "bg-orange-500" 
                  : "bg-emerald-500"
              }`}></span>
              
              <span className="hidden lg:inline">
                {!isOnline 
                  ? (isAmharic ? "ከመስመር ውጭ" : "Offline") 
                  : syncStats.isSyncing
                  ? (isAmharic ? "በማመሳሰል ላይ..." : "Syncing...")
                  : (isAmharic ? "መስመር ላይ" : "Online")
                }
              </span>

              {syncStats.pendingCount > 0 && (
                <span className="bg-orange-200/80 text-orange-900 px-1 py-0.2 rounded-full text-[9px] font-black font-mono">
                  {syncStats.pendingCount}
                </span>
              )}

              {isOnline && syncStats.pendingCount > 0 && (
                <button
                  onClick={() => {
                    import("./services/offlineSyncService").then(({ offlineSyncService }) => {
                      offlineSyncService.processQueue().catch(() => {});
                    });
                  }}
                  className="ml-1 p-0.5 hover:bg-orange-200 rounded text-orange-800 transition-colors cursor-pointer"
                  title={isAmharic ? "አሁን አመሳስል" : "Sync Now"}
                >
                  <RefreshCw size={10} className={syncStats.isSyncing ? "animate-spin" : ""} />
                </button>
              )}
            </div>

            {/* Enterprise Notification Bell Dropdown */}
            <NotificationBellDropdown
              currentUserRole={currentUserRole}
              currentUserId={currentUserProfile?.uid}
              selectedProject={selectedProject || "ALL"}
              onNavigateToHub={() => navigateToTab("notificationCenter")}
              onNavigateToTab={(tabName) => navigateToTab(tabName)}
              systemNotifications={notifications}
              onMarkAsRead={handleMarkAsReadNotification}
              onMarkAllAsRead={handleMarkAllAsReadNotifications}
              isAmharic={isAmharic}
            />

            {/* Language toggle widget */}
            <button
              onClick={() => setIsAmharic(!isAmharic)}
              className="p-1.5 sm:p-2 hover:bg-slate-100 rounded-full text-slate-600 flex items-center space-x-1 transition-colors cursor-pointer shrink-0"
              title="Toggle Language / ቋንቋ ቀይር"
            >
              <Languages size={16} />
              <span className="text-[10px] sm:text-xs font-bold font-mono">{isAmharic ? "EN" : "አማ"}</span>
            </button>

            {/* Manual Logout Button */}
            <button
              onClick={handleLogout}
              className="px-2 sm:px-2.5 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 border border-red-100 text-[10px] sm:text-xs font-black transition-all flex items-center space-x-1 cursor-pointer shrink-0"
              title="Logout"
            >
              <Lock size={11} />
              <span className="hidden sm:inline">{isAmharic ? "ውጣ" : "Logout"}</span>
            </button>
          </div>
        </div>
      </header>

      {/* CORE NAVIGATION BAR (No-print) */}
      <div className="bg-slate-900 text-slate-300 no-print shadow-md">
        <div className="max-w-7xl mx-auto px-2 sm:px-6 lg:px-8">
          <div className="flex items-center space-x-1 overflow-x-auto py-1 scrollbar-none whitespace-nowrap text-xs font-semibold">
            
            {/* Primary Back Arrow in Navigation Bar */}
            <button
              onClick={handleGoBack}
              className={`px-3 py-1.5 rounded-lg flex items-center space-x-1.5 transition-all cursor-pointer font-black shrink-0 my-1 border ${
                navigationHistory.length > 0 || activeTab !== "dashboard"
                  ? "bg-red-600 hover:bg-red-500 text-white border-red-500 shadow-md shadow-red-950/40"
                  : "bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-750"
              }`}
              title={isAmharic ? "ወደ ቀዳሚው ክፍል ተመለስ (Back)" : "Go Back to Previous Section (Back)"}
            >
              <ArrowLeft size={14} className="text-white" />
              <span>{isAmharic ? "⬅️ ተመለስ" : "⬅️ Back"}</span>
            </button>

            {/* Left Sidebar Toggle Button */}
            <button
              onClick={() => setIsSidebarOpen(prev => !prev)}
              className={`px-3 py-1.5 rounded-lg flex items-center space-x-1.5 transition-all cursor-pointer font-bold shrink-0 my-1 border ${
                isSidebarOpen 
                  ? "bg-slate-800 text-red-400 border-slate-700 hover:bg-slate-750" 
                  : "bg-slate-800 text-slate-200 border-slate-700 hover:bg-slate-700"
              }`}
              title={isAmharic ? "የግራ ሳይድባር ማውጫ ክፈት/ዝጋ" : "Toggle Left Navigation Sidebar"}
            >
              <Grid size={14} className="text-red-400" />
              <span>{isAmharic ? (isSidebarOpen ? "ሳይድባር ደብቅ" : "ማውጫ (1-30)") : (isSidebarOpen ? "Hide Menu" : "Menu (1-30)")}</span>
            </button>

            {/* Quick Modules Menu Modal Launcher */}
            <button
              onClick={() => setShowModulesMenu(true)}
              className="px-3 py-1.5 bg-red-600 hover:bg-red-500 text-white rounded-lg flex items-center space-x-1.5 transition-all cursor-pointer font-black shrink-0 my-1 shadow-sm shadow-red-600/30 border border-red-400/40"
            >
              <Grid size={14} className="animate-pulse" />
              <span>{isAmharic ? "ሁሉንም ክፍሎች (All Modules)" : "All Modules"}</span>
            </button>

            {/* Dashboard Tab */}
            {hasAccess("dashboard") && (
              <button
                onClick={() => navigateToTab("dashboard")}
                className={`px-4 py-3 flex items-center space-x-1.5 transition-colors cursor-pointer border-b-2 ${
                  activeTab === "dashboard" ? "text-white border-red-500 bg-slate-800" : "border-transparent hover:text-white hover:bg-slate-800"
                }`}
              >
                <Activity size={15} />
                <span>{t("Dashboard")}</span>
              </button>
            )}

            {/* Task Management & Multi-Field Search Tab */}
            {hasAccess("taskManagement") && (
              <button
                onClick={() => navigateToTab("taskManagement")}
                className={`px-4 py-3 flex items-center space-x-1.5 transition-colors cursor-pointer border-b-2 ${
                  activeTab === "taskManagement" ? "text-white border-red-500 bg-slate-800 font-bold" : "border-transparent hover:text-white hover:bg-slate-800"
                }`}
              >
                <CheckCircle2 size={15} className="text-red-500 animate-pulse" />
                <span>{isAmharic ? "ተግባራት & ፍለጋ (Tasks)" : "Task Management & Search"}</span>
              </button>
            )}

            {/* Firestore Data Explorer Tab (Admin/Authorized Only) */}
            {hasAccess("firestoreExplorer") && (
              <button
                onClick={() => navigateToTab("firestoreExplorer")}
                className={`px-4 py-3 flex items-center space-x-1.5 transition-colors cursor-pointer border-b-2 ${
                  activeTab === "firestoreExplorer" ? "text-white border-emerald-500 bg-slate-800 font-bold" : "border-transparent hover:text-white hover:bg-slate-800"
                }`}
              >
                <Database size={15} className="text-emerald-400 animate-pulse" />
                <span>{isAmharic ? "ዳታቤዝ መርማሪ (Data Explorer)" : "Firestore Data Explorer"}</span>
              </button>
            )}

            {/* Enterprise Notification Center Tab */}
            {hasAccess("notificationCenter") && (
              <button
                id="tab-btn-notification-center"
                onClick={() => navigateToTab("notificationCenter")}
                className={`px-4 py-3 flex items-center space-x-1.5 transition-colors cursor-pointer border-b-2 ${
                  activeTab === "notificationCenter" ? "text-white border-amber-500 bg-slate-800 font-bold" : "border-transparent hover:text-white hover:bg-slate-800"
                }`}
              >
                <Bell size={15} className="text-amber-400" />
                <span className="flex items-center gap-1.5">
                  <span>{isAmharic ? "ማስታወቂያዎች Center" : "Notifications Center"}</span>
                  <span className="px-1.5 py-0.2 rounded-full bg-amber-500 text-slate-950 font-black text-[10px]">
                    {NotificationService.getUnreadCount(currentUserRole, selectedProject, currentUserProfile?.uid)}
                  </span>
                </span>
              </button>
            )}

            {/* Custom Data Input Hub Tab */}
            {hasAccess("customInputHub") && (
              <button
                onClick={() => navigateToTab("customInputHub")}
                className={`px-4 py-3 flex items-center space-x-1.5 transition-colors cursor-pointer border-b-2 ${
                  activeTab === "customInputHub" ? "text-white border-emerald-500 bg-slate-800 font-bold" : "border-transparent hover:text-white hover:bg-slate-800"
                }`}
              >
                <PlusCircle size={15} className="text-emerald-400" />
                <span>{isAmharic ? "የመረጃ ግብአት ማዕከል" : "Data Input Hub"}</span>
              </button>
            )}

            {/* Worker Profiles Tab */}
            {hasAccess("workerProfiles") && (
              <button
                onClick={() => navigateToTab("workerProfiles")}
                className={`px-4 py-3 flex items-center space-x-1.5 transition-colors cursor-pointer border-b-2 ${
                  activeTab === "workerProfiles" ? "text-white border-red-500 bg-slate-800 font-bold" : "border-transparent hover:text-white hover:bg-slate-800"
                }`}
              >
                <Users size={15} className="text-red-500" />
                <span>{isAmharic ? "የሰራተኞች መገለጫዎች" : "Worker Profiles"}</span>
              </button>
            )}

            {/* Enterprise ERP Suite Tab */}
            {hasAccess("enterpriseErp") && (
              <button
                onClick={() => navigateToTab("enterpriseErp")}
                className={`px-4 py-3 flex items-center space-x-1.5 transition-colors cursor-pointer border-b-2 ${
                  activeTab === "enterpriseErp" ? "text-white border-red-500 bg-slate-800 font-bold" : "border-transparent hover:text-white hover:bg-slate-800"
                }`}
              >
                <Cpu size={15} className="text-red-500 animate-pulse" />
                <span className="flex items-center gap-1">
                  {t("Enterprise ERP Suite")}
                  <span className="w-1.5 h-1.5 rounded-full bg-red-500"></span>
                </span>
              </button>
            )}

            {/* Procurement Governance Tab */}
            {hasAccess("procurementWorkflow") && (
              <button
                onClick={() => navigateToTab("procurementWorkflow")}
                className={`px-4 py-3 flex items-center space-x-1.5 transition-colors cursor-pointer border-b-2 ${
                  activeTab === "procurementWorkflow" ? "text-white border-red-500 bg-slate-800 font-bold" : "border-transparent hover:text-white hover:bg-slate-800"
                }`}
              >
                <ShoppingCart size={15} className="text-cyan-400" />
                <span>{isAmharic ? "የግዢ ቁጥጥር (Procurement)" : "Procurement Governance"}</span>
              </button>
            )}

            {/* Finance ERP Hub Tab */}
            {hasAccess("financeErp") && (
              <button
                onClick={() => navigateToTab("financeErp")}
                className={`px-4 py-3 flex items-center space-x-1.5 transition-colors cursor-pointer border-b-2 ${
                  activeTab === "financeErp" ? "text-white border-red-500 bg-slate-800 font-bold" : "border-transparent hover:text-white hover:bg-slate-800"
                }`}
              >
                <DollarSign size={15} className="text-red-500 animate-pulse" />
                <span className="flex items-center gap-1">
                  {t("Finance ERP Hub")}
                  <span className="w-1.5 h-1.5 rounded-full bg-red-500"></span>
                </span>
              </button>
            )}

            {/* Enterprise HRM & Payroll Tab */}
            {hasAccess("hrmEnterprise") && (
              <button
                onClick={() => navigateToTab("hrmEnterprise")}
                className={`px-4 py-3 flex items-center space-x-1.5 transition-colors cursor-pointer border-b-2 ${
                  activeTab === "hrmEnterprise" ? "text-white border-red-500 bg-slate-800 font-bold" : "border-transparent hover:text-white hover:bg-slate-800"
                }`}
              >
                <Users size={15} className="text-emerald-400" />
                <span>{isAmharic ? "የሰው ኃይል እና ደመወዝ (HRM)" : "HRM & Payroll"}</span>
              </button>
            )}

            {/* HRM → Employee Biometric Mapping Shortcut */}
            {hasAccess("hrmBiometricMapping") && (
              <button
                onClick={() => navigateToTab("hrmBiometricMapping")}
                className={`px-4 py-3 flex items-center space-x-1.5 transition-colors cursor-pointer border-b-2 ${
                  activeTab === "hrmBiometricMapping" ? "text-white border-red-500 bg-slate-800 font-bold" : "border-transparent hover:text-white hover:bg-slate-800"
                }`}
              >
                <Fingerprint size={15} className="text-cyan-400" />
                <span>{isAmharic ? "HRM → የባዮሜትሪክ መለያ ትስስር" : "HRM → Biometric Mapping"}</span>
              </button>
            )}

            {/* Projects & Documents Tab */}
            {hasAccess("projectDocs") && (
              <button
                onClick={() => navigateToTab("projectDocs")}
                className={`px-4 py-3 flex items-center space-x-1.5 transition-colors cursor-pointer border-b-2 ${
                  activeTab === "projectDocs" ? "text-white border-red-500 bg-slate-800" : "border-transparent hover:text-white hover:bg-slate-800"
                }`}
              >
                <Building2 size={15} className="text-red-500 animate-pulse" />
                <span>{t("Projects & Docs")}</span>
              </button>
            )}

            {/* Site Layout Tab */}
            {hasAccess("siteLayout") && (
              <button
                onClick={() => navigateToTab("siteLayout")}
                className={`px-4 py-3 flex items-center space-x-1.5 transition-colors cursor-pointer border-b-2 ${
                  activeTab === "siteLayout" ? "text-white border-red-500 bg-slate-800" : "border-transparent hover:text-white hover:bg-slate-800"
                }`}
              >
                <Compass size={15} className="text-red-500" />
                <span>{t("Site Layout")}</span>
              </button>
            )}

            {/* CAD Drawings & Photos Tab */}
            {hasAccess("cadDrawing") && (
              <button
                onClick={() => navigateToTab("cadDrawing")}
                className={`px-4 py-3 flex items-center space-x-1.5 transition-colors cursor-pointer border-b-2 ${
                  activeTab === "cadDrawing" ? "text-white border-red-500 bg-slate-800" : "border-transparent hover:text-white hover:bg-slate-800"
                }`}
              >
                <FileText size={15} className="text-red-500" />
                <span>{t("CAD Drawings & Photos")}</span>
              </button>
            )}

            {/* Surveying & Concrete Tab */}
            {hasAccess("surveying") && (
              <button
                onClick={() => navigateToTab("surveying")}
                className={`px-4 py-3 flex items-center space-x-1.5 transition-colors cursor-pointer border-b-2 ${
                  activeTab === "surveying" ? "text-white border-red-500 bg-slate-800" : "border-transparent hover:text-white hover:bg-slate-800"
                }`}
              >
                <Compass size={15} className="text-red-500 animate-pulse" />
                <span>{t("Surveying & Concrete")}</span>
              </button>
            )}

            {/* Attendance Tab */}
            {hasAccess("attendance") && (
              <button
                onClick={() => navigateToTab("attendance")}
                className={`px-4 py-3 flex items-center space-x-1.5 transition-colors cursor-pointer border-b-2 ${
                  activeTab === "attendance" ? "text-white border-red-500 bg-slate-800" : "border-transparent hover:text-white hover:bg-slate-800"
                }`}
              >
                <Users size={15} />
                <span>{t("Attendance")}</span>
              </button>
            )}

            {/* Biometric Attendance Board Tab */}
            {hasAccess("biometricBoard") && (
              <button
                onClick={() => navigateToTab("biometricBoard")}
                className={`px-4 py-3 flex items-center space-x-1.5 transition-colors cursor-pointer border-b-2 ${
                  activeTab === "biometricBoard" ? "text-white border-red-500 bg-slate-800" : "border-transparent hover:text-white hover:bg-slate-800"
                }`}
              >
                <Fingerprint size={15} className="text-red-400" />
                <span>{t("Biometric Board")}</span>
              </button>
            )}

            {/* Fingerprint Attendance Board Tab */}
            {hasAccess("fingerprintBoard") && (
              <button
                onClick={() => navigateToTab("fingerprintBoard")}
                className={`px-4 py-3 flex items-center space-x-1.5 transition-colors cursor-pointer border-b-2 ${
                  activeTab === "fingerprintBoard" ? "text-white border-red-500 bg-slate-800" : "border-transparent hover:text-white hover:bg-slate-800"
                }`}
              >
                <Fingerprint size={15} className="text-red-500 animate-pulse" />
                <span>{isAmharic ? "የስልክ እና ባዮሜትሪክ መገኘት ጣቢያ" : "Mobile & Biometric Station"}</span>
              </button>
            )}

            {/* Real-Time Cloud Sync Tab */}
            {hasAccess("headOfficeSync") && (
              <button
                onClick={() => navigateToTab("headOfficeSync")}
                className={`px-4 py-3 flex items-center space-x-1.5 transition-colors cursor-pointer border-b-2 ${
                  activeTab === "headOfficeSync" ? "text-white border-red-500 bg-slate-800" : "border-transparent hover:text-white hover:bg-slate-800"
                }`}
              >
                <Database size={15} className="text-red-500 animate-pulse" />
                <span>{t("Real-Time Cloud Sync")}</span>
              </button>
            )}

            {/* Biometric Kiosk Tab */}
            {hasAccess("biometricKiosk") && (
              <button
                onClick={() => navigateToTab("biometricKiosk")}
                className={`px-4 py-3 flex items-center space-x-1.5 transition-colors cursor-pointer border-b-2 ${
                  activeTab === "biometricKiosk" ? "text-white border-red-500 bg-slate-800" : "border-transparent hover:text-white hover:bg-slate-800"
                }`}
              >
                <ScanLine size={15} className="text-red-500" />
                <span>{t("Biometric Kiosk")}</span>
              </button>
            )}

            {/* Planning & Gantt Scheduler */}
            {hasAccess("planning") && (
              <button
                onClick={() => navigateToTab("planning")}
                className={`px-4 py-3 flex items-center space-x-1.5 transition-colors cursor-pointer border-b-2 ${
                  activeTab === "planning" ? "text-white border-red-500 bg-slate-800" : "border-transparent hover:text-white hover:bg-slate-800"
                }`}
              >
                <Calendar size={15} />
                <span>{t("Planning")}</span>
              </button>
            )}

            {/* Daily progress logging */}
            {hasAccess("progress") && (
              <button
                onClick={() => navigateToTab("progress")}
                className={`px-4 py-3 flex items-center space-x-1.5 transition-colors cursor-pointer border-b-2 ${
                  activeTab === "progress" ? "text-white border-red-500 bg-slate-800" : "border-transparent hover:text-white hover:bg-slate-800"
                }`}
              >
                <Layers size={15} />
                <span>{t("Daily Logs")}</span>
              </button>
            )}

            {/* Aluminum Formwork Management Tab */}
            {hasAccess("formworkManagement") && (
              <button
                onClick={() => navigateToTab("formworkManagement")}
                className={`px-4 py-3 flex items-center space-x-1.5 transition-colors cursor-pointer border-b-2 ${
                  activeTab === "formworkManagement" ? "text-white border-red-500 bg-slate-800 font-bold" : "border-transparent hover:text-white hover:bg-slate-800"
                }`}
              >
                <Grid size={15} className="text-red-500 animate-pulse" />
                <span>{isAmharic ? "አሉሚኒየም ፎርምወርክ" : "Formwork Assets"}</span>
              </button>
            )}

            {/* Performance Rankings Tab */}
            {hasAccess("performance") && (
              <button
                onClick={() => navigateToTab("performance")}
                className={`px-4 py-3 flex items-center space-x-1.5 transition-colors cursor-pointer border-b-2 ${
                  activeTab === "performance" ? "text-white border-red-500 bg-slate-800" : "border-transparent hover:text-white hover:bg-slate-800"
                }`}
              >
                <UserCheck size={15} />
                <span>{t("Evaluation")}</span>
              </button>
            )}

            {/* Safety and Quality Checks */}
            {hasAccess("safetyQuality") && (
              <button
                onClick={() => navigateToTab("safetyQuality")}
                className={`px-4 py-3 flex items-center space-x-1.5 transition-colors cursor-pointer border-b-2 ${
                  activeTab === "safetyQuality" ? "text-white border-red-500 bg-slate-800" : "border-transparent hover:text-white hover:bg-slate-800"
                }`}
              >
                <ShieldAlert size={15} />
                <span>{t("Safety & Quality")}</span>
              </button>
            )}

            {/* AI Site Photo & Concrete Readiness Inspection Tab */}
            {hasAccess("aiInspection") && (
              <button
                onClick={() => navigateToTab("aiInspection")}
                className={`px-4 py-3 flex items-center space-x-1.5 text-red-400 transition-colors cursor-pointer border-b-2 ${
                  activeTab === "aiInspection" ? "text-white border-red-500 bg-slate-800" : "border-transparent hover:text-white hover:bg-slate-800"
                }`}
              >
                <Camera size={15} />
                <span>{isAmharic ? "አይአይ ፎቶ ቁጥጥር" : "AI Photo Inspection"}</span>
              </button>
            )}

            {/* AI Predictive Analytics */}
            {hasAccess("predictions") && (
              <button
                onClick={() => navigateToTab("predictions")}
                className={`px-4 py-3 flex items-center space-x-1.5 text-rose-400 transition-colors cursor-pointer border-b-2 ${
                  activeTab === "predictions" ? "text-white border-red-500 bg-slate-800" : "border-transparent hover:text-white hover:bg-slate-800"
                }`}
              >
                <Sparkles size={15} />
                <span>{t("AI Predictions")}</span>
              </button>
            )}

            {/* Admin Setup Tab */}
            {hasAccess("admin") && (
              <button
                onClick={() => navigateToTab("admin")}
                className={`px-4 py-3 flex items-center space-x-1.5 transition-colors cursor-pointer border-b-2 ${
                  activeTab === "admin" ? "text-white border-red-500 bg-slate-800" : "border-transparent hover:text-white hover:bg-slate-800"
                }`}
              >
                <Settings size={15} />
                <span>{t("Admin")}</span>
              </button>
            )}

            {/* Audit Log Tab */}
            {hasAccess("auditLog") && (
              <button
                onClick={() => navigateToTab("auditLog")}
                className={`px-4 py-3 flex items-center space-x-1.5 text-emerald-400 transition-colors cursor-pointer border-b-2 ${
                  activeTab === "auditLog" ? "text-white border-red-500 bg-slate-800" : "border-transparent hover:text-white hover:bg-slate-800"
                }`}
              >
                <ShieldCheck size={15} />
                <span>{isAmharic ? "ኦዲት መዝገብ (Audit Log)" : "Audit Log"}</span>
              </button>
            )}

            {/* Mobile Apps Tab */}
            {hasAccess("mobileApps") && (
              <button
                onClick={() => navigateToTab("mobileApps")}
                className={`px-4 py-3 flex items-center space-x-1.5 text-indigo-400 transition-colors cursor-pointer border-b-2 ${
                  activeTab === "mobileApps" ? "text-white border-red-500 bg-slate-800" : "border-transparent hover:text-white hover:bg-slate-800"
                }`}
              >
                <Smartphone size={15} />
                <span>{t("Mobile Apps")}</span>
              </button>
            )}

            {/* Launch Readiness Tab */}
            {hasAccess("launchReadiness") && (
              <button
                onClick={() => navigateToTab("launchReadiness")}
                className={`px-4 py-3 flex items-center space-x-1.5 text-orange-400 transition-colors cursor-pointer border-b-2 ${
                  activeTab === "launchReadiness" ? "text-white border-red-500 bg-slate-800" : "border-transparent hover:text-white hover:bg-slate-800"
                }`}
              >
                <Rocket size={15} />
                <span>{t("Launch Readiness")}</span>
              </button>
            )}

            {/* Subcontractor Portal Tab */}
            {hasAccess("subcontractorPortal") && (
              <button
                onClick={() => navigateToTab("subcontractorPortal")}
                className={`px-4 py-3 flex items-center space-x-1.5 text-amber-500 transition-colors cursor-pointer border-b-2 ${
                  activeTab === "subcontractorPortal" ? "text-white border-red-500 bg-slate-800 font-bold" : "border-transparent hover:text-white hover:bg-slate-800"
                }`}
              >
                <Briefcase size={15} className="text-red-500 animate-pulse" />
                <span>{isAmharic ? "ንዑስ ተቋራጭ ፖርታል" : "Subcontractor Portal"}</span>
              </button>
            )}

            {/* Unified Warehouse & Site Store Hub Tab */}
            {hasAccess("warehouseSiteStore") && (
              <button
                onClick={() => navigateToTab("warehouseSiteStore")}
                className={`px-4 py-3 flex items-center space-x-1.5 text-emerald-400 transition-colors cursor-pointer border-b-2 ${
                  activeTab === "warehouseSiteStore" ? "text-white border-emerald-500 bg-slate-800 font-bold" : "border-transparent hover:text-white hover:bg-slate-800"
                }`}
              >
                <Building2 size={15} className="text-emerald-400" />
                <span>{isAmharic ? "መጋዘን እና ሳይት ስቶር" : "Warehouse & Site Store"}</span>
              </button>
            )}

            {/* Separate Site Store App Tab (Store Owner / Store Manager / Director / Super Admin / Head Office) */}
            {hasAccess("storeOwnerApp") && (
              <button
                onClick={() => navigateToTab("storeOwnerApp")}
                className={`px-4 py-3 flex items-center space-x-1.5 text-teal-400 transition-colors cursor-pointer border-b-2 ${
                  activeTab === "storeOwnerApp" ? "text-white border-teal-500 bg-slate-800 font-bold" : "border-transparent hover:text-white hover:bg-slate-800"
                }`}
              >
                <Store size={15} className="text-teal-400" />
                <span>{isAmharic ? "የሳይት ስቶር መተግበሪያ" : "Site Store App"}</span>
              </button>
            )}

            {/* Site Store Material Movement & Requisitions Hub */}
            {hasAccess("siteStoreMovement") && (
              <button
                onClick={() => navigateToTab("siteStoreMovement")}
                className={`px-4 py-3 flex items-center space-x-1.5 text-cyan-400 transition-colors cursor-pointer border-b-2 ${
                  activeTab === "siteStoreMovement" ? "text-white border-cyan-500 bg-slate-800 font-bold" : "border-transparent hover:text-white hover:bg-slate-800"
                }`}
              >
                <ArrowRightLeft size={15} className="text-cyan-400" />
                <span>{isAmharic ? "የዕቃ እንቅስቃሴ እና ጥያቄ" : "Site Store Movement"}</span>
              </button>
            )}

            {/* Panel Traceability Module Tab */}
            {hasAccess("panelTraceability") && (
              <button
                onClick={() => navigateToTab("panelTraceability")}
                className={`px-4 py-3 flex items-center space-x-1.5 text-red-400 transition-colors cursor-pointer border-b-2 ${
                  activeTab === "panelTraceability" ? "text-white border-red-500 bg-slate-800 font-bold" : "border-transparent hover:text-white hover:bg-slate-800"
                }`}
              >
                <QrCode size={15} className="text-red-400 animate-pulse" />
                <span>{isAmharic ? "የፓነል ዱካ መከታተያ" : "Panel Traceability"}</span>
              </button>
            )}

            {/* Security & Settings Tab */}
            {hasAccess("securitySettings") && (
              <button
                onClick={() => navigateToTab("securitySettings")}
                className={`px-4 py-3 flex items-center space-x-1.5 text-red-500 transition-colors cursor-pointer border-b-2 ${
                  activeTab === "securitySettings" ? "text-white border-red-500 bg-slate-800" : "border-transparent hover:text-white hover:bg-slate-800"
                }`}
              >
                <Shield size={15} />
                <span>{isAmharic ? "ደህንነት እና ምርጫዎች (Security)" : "Security & Settings"}</span>
              </button>
            )}

          </div>
        </div>
      </div>

      {/* PRIMARY VIEWS LAYOUT CONTAINER WITH LEFT NAVIGATION SIDEBAR */}
      <div className="flex flex-grow w-full max-w-[1700px] mx-auto relative">
        
        {/* LEFT NAVIGATION SIDEBAR (Lists all 30 Modules clearly in Amharic & English) */}
        {isSidebarOpen && (
          <>
            {/* Mobile backdrop */}
            <div 
              className="fixed inset-0 bg-black/60 z-40 lg:hidden backdrop-blur-xs transition-opacity"
              onClick={() => setIsSidebarOpen(false)}
            />
            <aside className="fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] lg:relative lg:z-auto bg-slate-900 border-r border-slate-800 text-slate-200 shrink-0 flex flex-col no-print shadow-2xl lg:shadow-xl max-h-screen overflow-y-auto scrollbar-thin scrollbar-thumb-slate-700">
              {/* Sidebar Header */}
              <div className="p-3 border-b border-slate-800 flex items-center justify-between bg-slate-950/80 sticky top-0 z-10 backdrop-blur-md">
                <div className="flex items-center space-x-2">
                  <Grid size={16} className="text-red-500 animate-pulse" />
                  <span className="font-extrabold text-xs text-white uppercase tracking-wider">
                    {isAmharic ? "የሲስተም ክፍሎች (30 ERP Modules)" : "ERP Modules (1-30)"}
                  </span>
                </div>
                <button
                  onClick={() => setIsSidebarOpen(false)}
                  className="p-1 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white rounded-lg transition-colors cursor-pointer text-xs border border-slate-700"
                  title={isAmharic ? "ሳይድባሩን ደብቅ" : "Collapse Sidebar"}
                >
                  <X size={14} />
                </button>
              </div>

              {/* Sidebar Content: 5 Sections containing all 30 Modules */}
              <div className="p-2.5 space-y-4 text-xs">
                
                {/* Section 1: Core Administration & HR (1-6) */}
                <div>
                  <h4 className="text-[10px] sm:text-[11px] font-black uppercase tracking-wider text-red-400 mb-1.5 flex items-center gap-1.5 border-b border-slate-800 pb-1">
                    <ShieldCheck size={12} />
                    <span>{isAmharic ? "1. ዋና አስተዳደር & HR (ክፍል 1-6)" : "Core Admin & HR (1-6)"}</span>
                  </h4>
                  <div className="space-y-0.5">
                    {[
                      { id: "dashboard", num: 1, nameEn: "Dashboard", nameAm: "1. ዳሽቦርድ (Dashboard)", icon: Activity },
                      { id: "taskManagement", num: "1T", nameEn: "Task Management & Search", nameAm: "1.1 የስራ ትዕዛዞች ፍለጋ (Task Search)", icon: CheckCircle2 },
                      { id: "firestoreExplorer", num: "1D", nameEn: "Firestore Data Explorer", nameAm: "1.2 ዳታቤዝ መርማሪ (Data Explorer)", icon: Database },
                      { id: "workerProfiles", num: 2, nameEn: "Worker Profiles", nameAm: "2. የሰራተኞች መገለጫዎች (Worker Profiles)", icon: Users },
                      { id: "customInputHub", num: 3, nameEn: "Data Input Hub", nameAm: "3. የመረጃ ግብአት ማዕከል (Data Input Hub)", icon: PlusCircle },
                      { id: "notificationCenter", num: 4, nameEn: "Notifications Center", nameAm: "4. የማስታወቂያዎች ማዕከል (Notifications)", icon: Bell },
                      { id: "admin", num: 5, nameEn: "Admin Role Approval", nameAm: "5. የአድሚን ማፅደቂያ (Admin Approval)", icon: Settings },
                      { id: "securitySettings", num: 6, nameEn: "Security & Settings", nameAm: "6. ደህንነት እና ምርጫዎች (Security)", icon: Shield },
                    ].filter(item => hasAccess(item.id)).map(item => {
                      const Icon = item.icon;
                      const isActive = activeTab === item.id;
                      return (
                        <button
                          key={item.id}
                          onClick={() => navigateToTab(item.id)}
                          className={`w-full text-left px-2 py-1.5 rounded-lg transition-all flex items-center space-x-2 cursor-pointer font-semibold ${
                            isActive 
                              ? "bg-red-600 text-white shadow-md shadow-red-950/50" 
                              : "hover:bg-slate-800/80 text-slate-300 hover:text-white"
                          }`}
                        >
                          <span className={`px-1 py-0.2 rounded text-[9px] font-mono shrink-0 ${
                            isActive ? "bg-red-700 text-white" : "bg-slate-800 text-slate-400"
                          }`}>
                            #{item.num}
                          </span>
                          <Icon size={13} className={isActive ? "text-white" : "text-red-400"} />
                          <span className="truncate text-[11px] sm:text-xs">{isAmharic ? item.nameAm : `${item.num}. ${item.nameEn}`}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Section 2: Warehouse, Store & Enterprise ERP (7-12) */}
                <div>
                  <h4 className="text-[10px] sm:text-[11px] font-black uppercase tracking-wider text-amber-400 mb-1.5 flex items-center gap-1.5 border-b border-slate-800 pb-1">
                    <Store size={12} />
                    <span>{isAmharic ? "2. መጋዘን & ERP (ክፍል 7-12)" : "Warehouse & ERP (7-12)"}</span>
                  </h4>
                  <div className="space-y-0.5">
                    {[
                      { id: "warehouseSiteStore", num: 7, nameEn: "Warehouse & Site Store", nameAm: "7. መጋዘን እና ሳይት ስቶር", icon: Building2 },
                      { id: "storeOwnerApp", num: 8, nameEn: "Site Store App", nameAm: "8. የሳይት ስቶር መተግበሪያ", icon: Store },
                      { id: "enterpriseErp", num: 9, nameEn: "Enterprise ERP Suite", nameAm: "9. ኢንተርፕራይዝ ERP (Enterprise ERP)", icon: Cpu },
                      { id: "procurementWorkflow", num: "9.1", nameEn: "Procurement Governance", nameAm: "9.1 የግዢ ሥርዓት እና ቁጥጥር", icon: ShoppingCart },
                      { id: "financeErp", num: 10, nameEn: "Finance ERP Hub", nameAm: "10. የፋይናንስ ERP (Finance ERP Hub)", icon: DollarSign },
                      { id: "headOfficeSync", num: 11, nameEn: "Real-Time Cloud Sync", nameAm: "11. የደመና መረጃ ሲንክ (Cloud Sync)", icon: Database },
                      { id: "auditLog", num: 12, nameEn: "Audit Log", nameAm: "12. ኦዲት መዝገብ (Audit Log)", icon: ShieldCheck },
                    ].filter(item => hasAccess(item.id)).map(item => {
                      const Icon = item.icon;
                      const isActive = activeTab === item.id;
                      return (
                        <button
                          key={item.id}
                          onClick={() => navigateToTab(item.id)}
                          className={`w-full text-left px-2 py-1.5 rounded-lg transition-all flex items-center space-x-2 cursor-pointer font-semibold ${
                            isActive 
                              ? "bg-amber-600 text-white shadow-md shadow-amber-950/50" 
                              : "hover:bg-slate-800/80 text-slate-300 hover:text-white"
                          }`}
                        >
                          <span className={`px-1 py-0.2 rounded text-[9px] font-mono shrink-0 ${
                            isActive ? "bg-amber-700 text-white" : "bg-slate-800 text-slate-400"
                          }`}>
                            #{item.num}
                          </span>
                          <Icon size={13} className={isActive ? "text-white" : "text-amber-400"} />
                          <span className="truncate text-[11px] sm:text-xs">{isAmharic ? item.nameAm : `${item.num}. ${item.nameEn}`}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Section 3: Site Operations & Engineering (13-18) */}
                <div>
                  <h4 className="text-[10px] sm:text-[11px] font-black uppercase tracking-wider text-blue-400 mb-1.5 flex items-center gap-1.5 border-b border-slate-800 pb-1">
                    <Building2 size={12} />
                    <span>{isAmharic ? "3. የግንባታ & ንድፎች (ክፍል 13-18)" : "Engineering & Site (13-18)"}</span>
                  </h4>
                  <div className="space-y-0.5">
                    {[
                      { id: "formworkManagement", num: 13, nameEn: "Formwork Management", nameAm: "13. አሉሚኒየም ፎርምወርክ (Formwork)", icon: Grid },
                      { id: "panelTraceability", num: "13T", nameEn: "Panel Traceability", nameAm: "13.1 የፓነል ዱካ መከታተያ (Traceability)", icon: QrCode },
                      { id: "projectDocs", num: 14, nameEn: "Project Docs & CAD", nameAm: "14. የፕሮጀክት ሰነዶች & CAD (Docs & CAD)", icon: FileText },
                      { id: "cadDrawing", num: 15, nameEn: "CAD Drawings & Photos", nameAm: "15. የካድ ንድፎች (CAD Drawings)", icon: FileText },
                      { id: "siteLayout", num: 16, nameEn: "Site Layout", nameAm: "16. የሳይት ሌይአውት (Site Layout)", icon: Compass },
                      { id: "surveying", num: 17, nameEn: "Surveying & Concrete", nameAm: "17. ሰርቬይንግ & ኮንክሪት (Surveying)", icon: Compass },
                      { id: "subcontractorPortal", num: 18, nameEn: "Subcontractor Portal", nameAm: "18. ንዑስ ተቋራጭ ፖርታል (Subcontractor)", icon: Briefcase },
                    ].filter(item => hasAccess(item.id)).map(item => {
                      const Icon = item.icon;
                      const isActive = activeTab === item.id;
                      return (
                        <button
                          key={item.id}
                          onClick={() => navigateToTab(item.id)}
                          className={`w-full text-left px-2 py-1.5 rounded-lg transition-all flex items-center space-x-2 cursor-pointer font-semibold ${
                            isActive 
                              ? "bg-blue-600 text-white shadow-md shadow-blue-950/50" 
                              : "hover:bg-slate-800/80 text-slate-300 hover:text-white"
                          }`}
                        >
                          <span className={`px-1 py-0.2 rounded text-[9px] font-mono shrink-0 ${
                            isActive ? "bg-blue-700 text-white" : "bg-slate-800 text-slate-400"
                          }`}>
                            #{item.num}
                          </span>
                          <Icon size={13} className={isActive ? "text-white" : "text-blue-400"} />
                          <span className="truncate text-[11px] sm:text-xs">{isAmharic ? item.nameAm : `${item.num}. ${item.nameEn}`}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Section 4: Field Operations & Attendance (19-24) */}
                <div>
                  <h4 className="text-[10px] sm:text-[11px] font-black uppercase tracking-wider text-purple-400 mb-1.5 flex items-center gap-1.5 border-b border-slate-800 pb-1">
                    <Fingerprint size={12} />
                    <span>{isAmharic ? "4. የመገኘት & ባዮሜትሪክስ (ክፍል 19-24)" : "Attendance & Field (19-24)"}</span>
                  </h4>
                  <div className="space-y-0.5">
                    {[
                      { id: "attendance", num: 19, nameEn: "Attendance & Clock-In", nameAm: "19. የመገኘት መዝገብ (Attendance)", icon: Fingerprint },
                      { id: "biometricKiosk", num: 20, nameEn: "Biometric Kiosk Scanner", nameAm: "20. ባዮሜትሪክ ኪዮስክ (Biometric Kiosk)", icon: ScanLine },
                      { id: "fingerprintBoard", num: 21, nameEn: "Mobile & Biometric Attendance Station", nameAm: "21. የስልክ & ባዮሜትሪክ ጣቢያ (Biometric Station)", icon: Smartphone },
                      { id: "biometricBoard", num: 22, nameEn: "Biometric Board", nameAm: "22. ባዮሜትሪክ ቦርድ (Biometric Board)", icon: Fingerprint },
                      { id: "planning", num: 23, nameEn: "Planning & Gantt", nameAm: "23. የግንባታ እቅድ & Gantt (Planning)", icon: Calendar },
                      { id: "progress", num: 24, nameEn: "Daily Progress Logs", nameAm: "24. ዕለታዊ የዕድገት መዝገብ (Progress)", icon: Layers },
                    ].filter(item => hasAccess(item.id)).map(item => {
                      const Icon = item.icon;
                      const isActive = activeTab === item.id;
                      return (
                        <button
                          key={item.id}
                          onClick={() => navigateToTab(item.id)}
                          className={`w-full text-left px-2 py-1.5 rounded-lg transition-all flex items-center space-x-2 cursor-pointer font-semibold ${
                            isActive 
                              ? "bg-purple-600 text-white shadow-md shadow-purple-950/50" 
                              : "hover:bg-slate-800/80 text-slate-300 hover:text-white"
                          }`}
                        >
                          <span className={`px-1 py-0.2 rounded text-[9px] font-mono shrink-0 ${
                            isActive ? "bg-purple-700 text-white" : "bg-slate-800 text-slate-400"
                          }`}>
                            #{item.num}
                          </span>
                          <Icon size={13} className={isActive ? "text-white" : "text-purple-400"} />
                          <span className="truncate text-[11px] sm:text-xs">{isAmharic ? item.nameAm : `${item.num}. ${item.nameEn}`}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Section 5: AI Inspection, Analytics & Mobile Apps (25-30) */}
                <div>
                  <h4 className="text-[10px] sm:text-[11px] font-black uppercase tracking-wider text-rose-400 mb-1.5 flex items-center gap-1.5 border-b border-slate-800 pb-1">
                    <Sparkles size={12} />
                    <span>{isAmharic ? "5. አይአይ & ሞባይል (ክፍል 25-30)" : "AI & Mobile Apps (25-30)"}</span>
                  </h4>
                  <div className="space-y-0.5">
                    {[
                      { id: "aiInspection", num: 25, nameEn: "AI Photo Inspection", nameAm: "25. አይአይ ፎቶ ቁጥጥር (AI Inspection)", icon: Camera },
                      { id: "predictions", num: 26, nameEn: "AI Predictive Analytics", nameAm: "26. አይአይ ትንበያዎች (AI Predictions)", icon: Sparkles },
                      { id: "performance", num: 27, nameEn: "Performance Evaluation", nameAm: "27. የሰራተኞች ግምገማ (Evaluation)", icon: UserCheck },
                      { id: "safetyQuality", num: 28, nameEn: "Safety & Quality", nameAm: "28. ደህንነት & ጥራት (Safety & Quality)", icon: ShieldAlert },
                      { id: "mobileApps", num: 29, nameEn: "Mobile Apps Suite", nameAm: "29. የሞባይል መተግበሪያዎች (Mobile Apps)", icon: Smartphone },
                      { id: "launchReadiness", num: 30, nameEn: "Launch Readiness", nameAm: "30. ማስጀመሪያ ዝግጁነት (Launch Ready)", icon: Rocket },
                    ].filter(item => hasAccess(item.id)).map(item => {
                      const Icon = item.icon;
                      const isActive = activeTab === item.id;
                      return (
                        <button
                          key={item.id}
                          onClick={() => navigateToTab(item.id)}
                          className={`w-full text-left px-2 py-1.5 rounded-lg transition-all flex items-center space-x-2 cursor-pointer font-semibold ${
                            isActive 
                              ? "bg-rose-600 text-white shadow-md shadow-rose-950/50" 
                              : "hover:bg-slate-800/80 text-slate-300 hover:text-white"
                          }`}
                        >
                          <span className={`px-1 py-0.2 rounded text-[9px] font-mono shrink-0 ${
                            isActive ? "bg-rose-700 text-white" : "bg-slate-800 text-slate-400"
                          }`}>
                            #{item.num}
                          </span>
                          <Icon size={13} className={isActive ? "text-white" : "text-rose-400"} />
                          <span className="truncate text-[11px] sm:text-xs">{isAmharic ? item.nameAm : `${item.num}. ${item.nameEn}`}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

              </div>
            </aside>
          </>
        )}

        {/* MAIN VIEW CONTENT CONTAINER */}
        <main className="px-2.5 sm:px-6 lg:px-8 py-4 sm:py-6 flex-grow w-full overflow-x-hidden">
          
          {/* Top Back Arrow & Module Breadcrumb Bar */}
          {activeTab !== "dashboard" && (
            <div className="mb-4 flex items-center justify-between bg-white border border-slate-200 rounded-2xl p-2 sm:px-4 shadow-xs">
              <button
                onClick={handleGoBack}
                className="px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-600 rounded-xl text-xs font-black flex items-center space-x-1.5 transition-all cursor-pointer border border-red-200 active:scale-95 shadow-2xs"
                title={isAmharic ? "ወደ ቀዳሚው ክፍል ተመለስ (Back)" : "Back to previous section (Back)"}
              >
                <ArrowLeft size={15} className="text-red-600" />
                <span>{isAmharic ? "⬅️ ተመለስ (Back)" : "⬅️ Back"}</span>
              </button>

              <div className="flex items-center space-x-1.5 text-xs font-mono text-slate-500">
                <button 
                  onClick={() => navigateToTab("dashboard")} 
                  className="hover:text-red-600 cursor-pointer font-bold transition-colors"
                >
                  {isAmharic ? "ዳሽቦርድ" : "Dashboard"}
                </button>
                <span>/</span>
                <span className="text-slate-900 font-extrabold truncate max-w-[140px] sm:max-w-none">
                  {getTabTitle(activeTab, isAmharic)}
                </span>
              </div>
            </div>
          )}
        {deniedRouteBanner && (
          <div className="mb-6 bg-rose-950 border-2 border-rose-500 text-white rounded-2xl p-4 shadow-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs font-black uppercase tracking-widest text-rose-300 flex items-center gap-2">
                <ShieldAlert size={16} className="text-rose-400" />
                <span>ACCESS DENIED — ROUTE PROTECTION ENFORCED</span>
              </div>
              <p className="text-xs text-rose-100 font-mono">
                {deniedRouteBanner.reason} (Blocked: <span className="font-bold">{deniedRouteBanner.attemptedRoute}</span> → Redirected to: <span className="font-bold text-emerald-300">{deniedRouteBanner.redirectedTo}</span>)
              </p>
            </div>
            <button
              onClick={() => setDeniedRouteBanner(null)}
              className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-black uppercase cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}
        {activeTab === "dashboard" && (
          <Dashboard 
            workers={workers} 
            teams={teams} 
            zones={zones} 
            attendance={attendance} 
            isAmharic={isAmharic}
            t={t}
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            onNavigateToTab={navigateToTab}
            currentUserRole={currentUserRole}
            currentUserProfile={currentUserProfile}
            evaluations={evaluations}
            formworkPanels={formworkPanels}
            panelMovementLogs={panelMovementLogs}
            onAddAttendance={handleAddAttendance}
            hasAccess={hasAccess}
            tabTitle={getTabTitle}
          />
        )}

        {activeTab === "taskManagement" && (
          <TaskManagementSearchHub
            currentUserRole={currentUserRole}
            currentUserProfile={currentUserProfile}
            zones={zones}
            workers={workers}
            isAmharic={isAmharic}
            onLogAction={(action, details) => logAction(action, details)}
          />
        )}

        {activeTab === "firestoreExplorer" && (
          <FirestoreDataExplorer
            currentUserRole={currentUserRole}
            currentUserProfile={currentUserProfile}
            isAmharic={isAmharic}
            onLogAction={(action, details) => logAction(action, details)}
          />
        )}

        {activeTab === "workerProfiles" && (
          <WorkerProfiles
            workers={workers}
            zones={zones}
            onAddWorker={handleAddWorker}
            onUpdateWorker={handleUpdateWorker}
            onDeleteWorker={handleDeleteWorker}
            isAmharic={isAmharic}
            currentUserRole={currentUserRole}
            onLogAction={(action, details) => logAction(action, details)}
          />
        )}

        {activeTab === "enterpriseErp" && (
          <EnterpriseErpHub 
            isAmharic={isAmharic}
            currentUserRole={currentUserRole}
            currentUserProfile={currentUserProfile}
            onLogAction={(action, details) => logAction(action, details)}
          />
        )}

        {activeTab === "procurementWorkflow" && (
          <ProcurementWorkflowHub
            isAmharic={isAmharic}
            currentUserRole={currentUserRole}
            currentUserProfile={currentUserProfile}
            projects={zones.map((z) => ({ id: z.id, name: z.name }))}
            onLogAction={(action, details) => logAction(action, details)}
          />
        )}

        {activeTab === "financeErp" && hasAccess("financeErp") && (
          <FinanceErpHub 
            isAmharic={isAmharic}
            currentUserRole={currentUserRole}
            currentUserName={currentUserProfile?.displayName || currentUserProfile?.name || currentUserRole}
            currentUserProfile={currentUserProfile}
            workers={workers}
            attendance={attendance}
            teams={teams}
            zones={zones}
            onLogAction={(action, details) => logAction(action, details)}
            onSwitchRole={(newRole) => setCurrentUserRole(newRole)}
          />
        )}

        {(activeTab === "hrmEnterprise" || activeTab === "hrmBiometricMapping") && (
          <HrmEnterpriseModule
            isAmharic={isAmharic}
            currentUserRole={currentUserRole}
            currentUserProfile={currentUserProfile}
            workers={workers}
            attendance={attendance}
            onAddWorker={handleAddWorker}
            onUpdateWorker={handleUpdateWorker}
            onAddAttendance={handleAddAttendance}
            onNavigateToTab={navigateToTab}
            onLogAction={(action, details) => logAction(action, details)}
            initialSubTab={activeTab === "hrmBiometricMapping" ? "biometric-mapping" : hrmInitialSubTab}
          />
        )}

        {activeTab === "projectDocs" && hasAccess("projectDocs") && (
          <div className="space-y-6">
            <div className="bg-white p-2.5 rounded-xl border border-slate-200/80 shadow-xs flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Building2 size={16} className="text-red-500 animate-pulse" />
                <span className="text-xs font-black uppercase tracking-wider text-slate-800">
                  {isAmharic ? "ፕሮጀክት ምዝገባ እና ሰነዶች መጋዘን" : "Projects & Document Hub"}
                </span>
              </div>
              
              <div className="flex space-x-1">
                <button
                  onClick={() => setProjectDocsSubTab("newModule")}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                    projectDocsSubTab === "newModule"
                      ? "bg-slate-900 text-white shadow-xs"
                      : "text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {isAmharic ? "አዲስ ሳይት ምዝገባና የዕለት ተግባር" : "Site Registration & Daily Activity"}
                </button>
                <button
                  onClick={() => setProjectDocsSubTab("vault")}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                    projectDocsSubTab === "vault"
                      ? "bg-slate-900 text-white shadow-xs"
                      : "text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {isAmharic ? "ባህላዊ የሰነዶች ማከማቻ (Vault)" : "Traditional Document Vault"}
                </button>
              </div>
            </div>

            {projectDocsSubTab === "newModule" ? (
              <SiteRegistrationAndActivity
                workers={workers}
                teams={teams}
                attendance={attendance}
                isAmharic={isAmharic}
                currentUserRole={currentUserRole}
                onLogAction={(action, details) => logAction(action, details)}
              />
            ) : (
              <ProjectDocumentManager
                workers={workers}
                teams={teams}
                attendance={attendance}
                isAmharic={isAmharic}
                currentUserRole={currentUserRole}
                onLogAction={(action, details) => logAction(action, details)}
              />
            )}
          </div>
        )}

        {activeTab === "siteLayout" && hasAccess("siteLayout") && (
          <SiteLayout
            workers={workers}
            teams={teams}
            attendance={attendance}
            zones={zones}
            isAmharic={isAmharic}
            progressLogs={progressLogs}
          />
        )}

        {activeTab === "cadDrawing" && hasAccess("cadDrawing") && (
          <CadDrawingModule
            workers={workers}
            teams={teams}
            attendance={attendance}
            isAmharic={isAmharic}
            currentUserRole={currentUserRole}
            currentUserProfile={currentUserProfile}
            onLogAction={(action, details) => logAction(action, details)}
          />
        )}

        {activeTab === "surveying" && (
          <SurveyingInstrumentModule
            isAmharic={isAmharic}
            currentUserRole={currentUserRole}
            formworkPanels={formworkPanels}
            onLogAction={(action, details) => logAction(action, details)}
          />
        )}

        {activeTab === "attendance" && (
          <Attendance 
            workers={workers} 
            attendance={attendance} 
            onAddAttendance={handleAddAttendance} 
            isAmharic={isAmharic}
            t={t}
            currentUserRole={currentUserRole}
            onAddWorker={handleAddWorker}
            onDeleteWorker={handleDeleteWorker}
            evaluations={evaluations}
            onAddEvaluation={handleAddEvaluation}
            auditLogs={auditLogs}
            onLogAction={(action, details) => logAction(action, details)}
            teams={teams}
            onSwitchRole={(newRole) => setCurrentUserRole(newRole)}
            onUpdateWorker={handleUpdateWorker}
          />
        )}

        {activeTab === "biometricBoard" && hasAccess("biometricBoard") && (
          <BiometricAttendanceBoard 
            workers={workers} 
            attendance={attendance} 
            onAddAttendance={handleAddAttendance} 
            onUpdateWorker={handleUpdateWorker}
            isAmharic={isAmharic}
            currentUserRole={currentUserRole}
            onLogAction={(action, details) => logAction(action, details)}
            biometricDevices={biometricDevices}
            biometricMappings={biometricDeviceMappings}
          />
        )}

        {activeTab === "fingerprintBoard" && hasAccess("fingerprintBoard") && (
          <FingerprintAttendanceBoard 
            workers={workers} 
            attendance={attendance} 
            onAddAttendance={handleAddAttendance} 
            onUpdateWorker={handleUpdateWorker}
            isAmharic={isAmharic}
            currentUserRole={currentUserRole}
            onLogAction={(action, details) => logAction(action, details)}
          />
        )}

        {activeTab === "headOfficeSync" && hasAccess("headOfficeSync") && (
          <HeadOfficeSyncModule
            workers={workers}
            teams={teams}
            attendance={attendance}
            onAddAttendance={handleAddAttendance}
            isAmharic={isAmharic}
            currentUserRole={currentUserRole}
            onLogAction={(action, details) => logAction(action, details)}
            systemNotifications={notifications}
          />
        )}

        {activeTab === "biometricKiosk" && hasAccess("biometricKiosk") && (
          <BiometricEnrollmentKiosk 
            workers={workers} 
            attendance={attendance} 
            onAddAttendance={handleAddAttendance} 
            onEnrollWorker={handleAddWorker}
            onUpdateWorker={handleUpdateWorker}
            isAmharic={isAmharic}
            currentUserRole={currentUserRole}
            onLogAction={(action, details) => logAction(action, details)}
          />
        )}

        {activeTab === "planning" && hasAccess("planning") && (
          <PlanningScheduler 
            zones={zones} 
            onUpdateZone={handleUpdateZone} 
            onAddZone={handleAddZone} 
            isAmharic={isAmharic}
            t={t}
            currentUserRole={currentUserRole}
            workers={workers}
            progressLogs={progressLogs}
          />
        )}

        {activeTab === "progress" && (
          <DailyProgress 
            logs={progressLogs} 
            onAddLog={handleAddLog} 
            isAmharic={isAmharic}
            t={t}
          />
        )}

        {activeTab === "formworkManagement" && (
          <FormworkManagement
            isAmharic={isAmharic}
            currentUserRole={currentUserRole}
            currentUserName={currentUserProfile?.displayName || `${currentUserRole} User`}
          />
        )}

        {activeTab === "performance" && (
          <Performance 
            workers={workers} 
            teams={teams} 
            evaluations={evaluations} 
            onAddEvaluation={handleAddEvaluation} 
            isAmharic={isAmharic}
            t={t}
          />
        )}

        {activeTab === "safetyQuality" && (
          <SafetyQuality 
            safetyLogs={safetyLogs} 
            qualitySnags={qualitySnags} 
            qualityLogs={qualityLogs} 
            onAddSafetyLog={handleAddSafetyLog} 
            onAddSnag={handleAddSnag} 
            onResolveSnag={handleResolveSnag} 
            isAmharic={isAmharic}
            t={t}
          />
        )}

        {activeTab === "predictions" && (
          <AIPredictions 
            zones={zones} 
            teams={teams} 
            workers={workers} 
            evaluations={evaluations} 
            progressLogs={progressLogs} 
            safetyLogs={safetyLogs} 
            qualitySnags={qualitySnags} 
            isAmharic={isAmharic}
            t={t}
          />
        )}

        {activeTab === "aiInspection" && hasAccess("aiInspection") && (
          <AiPhotoInspection 
            isAmharic={isAmharic}
            currentUserRole={currentUserRole}
            zones={zones}
            onUpdateZone={handleUpdateZone}
            onLogAction={(action, details) => logAction(action, details)}
            workers={workers}
            progressLogs={progressLogs}
          />
        )}

        {activeTab === "customInputHub" && (
          <CustomInputGovernanceHub 
            isAmharic={isAmharic}
            currentUserRole={currentUserRole}
            onLogAction={(action, details) => logAction(action, details)}
          />
        )}

        {activeTab === "admin" && (
          <AdminPanel 
            workers={workers} 
            teams={teams} 
            currentUserRole={currentUserRole}
            onChangeUserRole={setCurrentUserRole}
            onAddWorker={handleAddWorker}
            onDeleteWorker={handleDeleteWorker}
            onAddTeam={handleAddTeam}
            isAmharic={isAmharic}
            t={t}
          />
        )}

        {activeTab === "auditLog" && (
          <AuditLogView 
            logs={auditLogs} 
            isAmharic={isAmharic}
            t={t}
          />
        )}

        {activeTab === "mobileApps" && (
          <MobileAppsHub 
            isAmharic={isAmharic}
            currentUserRole={currentUserRole}
            onLogAction={(action, details) => logAction(action, details)}
            workers={workers}
            teams={teams}
            onAddSnag={(newSnag) => setQualitySnags(prev => [newSnag, ...prev])}
            onNavigateToTab={(tab) => setActiveTab(tab)}
          />
        )}

        {activeTab === "launchReadiness" && hasAccess("launchReadiness") && (
          <LaunchReadinessHub 
            isAmharic={isAmharic}
            currentUserRole={currentUserRole}
            onLogAction={(action, details) => logAction(action, details)}
          />
        )}

        {activeTab === "subcontractorPortal" && hasAccess("subcontractorPortal") && (
          <SubcontractorPortal 
            workers={workers}
            zones={zones}
            attendance={attendance}
            qualitySnags={qualitySnags}
            progressLogs={progressLogs}
            isAmharic={isAmharic}
            currentUserRole={currentUserRole}
            onAddLog={handleAddLog}
            onAddSnag={handleAddSnag}
            onUpdateZone={handleUpdateZone}
            onLogAction={(action, details) => logAction(action, details)}
          />
        )}

        {activeTab === "notificationCenter" && (
          <EnterpriseNotificationCenter
            currentUserRole={currentUserRole}
            currentUserId={currentUserProfile?.uid}
            selectedProject={selectedProject || "ALL"}
            onNavigateToTab={(tabName) => setActiveTab(tabName)}
            onLogAudit={(action, details) => logAction(action, details)}
            systemNotifications={notifications}
            onMarkAsRead={handleMarkAsReadNotification}
            onMarkAllAsRead={handleMarkAllAsReadNotifications}
            isAmharic={isAmharic}
          />
        )}

        {activeTab === "securitySettings" && (
          <SecuritySettingsHub 
            isAmharic={isAmharic}
            currentUserRole={currentUserRole}
            currentUserProfile={currentUserProfile}
            selectedProject={selectedProject}
            onToggleLanguage={() => setIsAmharic(!isAmharic)}
            onLogout={handleLogout}
            onLogAction={(action, details) => logAction(action, details)}
            auditLogs={auditLogs}
            sessionTimeoutMinutes={sessionTimeoutMinutes}
            onChangeSessionTimeout={(mins) => setSessionTimeoutMinutes(mins)}
          />
        )}

        {activeTab === "warehouseSiteStore" && (
          <WarehouseSiteStoreModule
            currentUserRole={currentUserRole}
            currentUserProfile={currentUserProfile}
            isAmharic={isAmharic}
            onToggleLanguage={() => setIsAmharic(!isAmharic)}
            workers={workers}
            initialSection={warehouseInitialSection}
            onLogAction={(action, details) => logAction(action, details)}
            onCreateNotification={handleCreateNotification}
          />
        )}

        {activeTab === "storeOwnerApp" && hasAccess("storeOwnerApp") && (
          <StoreOwnerApp
            mode="siteStore"
            initialMode="store_owner"
            isAmharic={isAmharic}
            currentUserRole={currentUserRole}
            currentUserProfile={currentUserProfile}
            workers={workers}
            onLogAction={(action, details) => logAction(action, details)}
            onCreateNotification={handleCreateNotification}
          />
        )}

        {activeTab === "siteStoreMovement" && (
          <SiteStoreMaterialMovementHub
            isAmharic={isAmharic}
            currentUserRole={currentUserRole}
            currentUserName={currentUserProfile?.displayName || "Authorized ERP User"}
            currentUserUid={currentUserProfile?.uid || auth?.currentUser?.uid || "USER-SYSTEM"}
            currentUserProfile={currentUserProfile}
            onNavigateToTab={(tab) => setActiveTab(tab)}
          />
        )}

        {activeTab === "panelTraceability" && (
          <PanelTraceabilityModule
            isAmharic={isAmharic}
            currentUserRole={currentUserRole}
            currentUserId={currentUserProfile?.uid || auth?.currentUser?.uid || "USER-CURRENT"}
            currentUserName={currentUserProfile?.displayName || `${currentUserRole} User`}
          />
        )}
      </main>
      </div>

      {/* FOOTER SECTION */}
      <footer className="bg-white border-t border-slate-200 py-6 text-center text-xs text-slate-400 no-print">
        <div className="max-w-7xl mx-auto px-4 space-y-1">
          <p>© {new Date().getFullYear()} Digital Construction ERP System. All rights reserved. Aluminum Formwork Productivity Command Hub.</p>
          <p className="font-mono text-[10px]">Secure offline local-sync enabled | Digital Construction ERP Enterprise Platform</p>
        </div>
      </footer>

      {/* FLOATING SYSTEM TOAST NOTIFICATIONS (CROSS-APP TRANSMISSIONS) */}
      <div className="fixed bottom-6 right-6 z-50 flex flex-col gap-3.5 max-w-sm w-full px-4 sm:px-0 pointer-events-none no-print">
        <AnimatePresence>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 30, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -20, scale: 0.95 }}
              transition={{ type: "spring", stiffness: 260, damping: 21 }}
              className="pointer-events-auto bg-slate-900/95 backdrop-blur-md text-white rounded-2xl shadow-2xl border border-slate-800/85 p-4 overflow-hidden relative flex flex-col gap-2.5"
            >
              {/* Top bar with system category */}
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <span className="text-[10px] uppercase font-black tracking-widest text-red-500 bg-red-950/75 px-2 py-0.5 rounded-md flex items-center gap-1.5 font-sans">
                  <Cpu size={10} className="animate-pulse" />
                  {isAmharic ? "የመተግበሪያ መረጃ ማስተላለፊያ" : "Cross-App Data Telemetry"}
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-mono text-slate-500">{toast.timestamp}</span>
                  <button
                    onClick={() => setToasts(prev => prev.filter(t => t.id !== toast.id))}
                    className="text-slate-400 hover:text-white p-0.5 rounded-lg hover:bg-slate-800 transition-colors"
                  >
                    <X size={14} />
                  </button>
                </div>
              </div>

              {/* Sender & Receiver visual bridge */}
              <div className="bg-slate-950/80 p-2 rounded-xl border border-slate-800/60 flex items-center justify-between gap-1 text-[10px] font-semibold text-slate-300 font-mono">
                <div className="flex flex-col">
                  <span className="text-[8px] text-slate-500 uppercase font-black">{isAmharic ? "መነሻ አፕ" : "From App"}</span>
                  <span className="truncate max-w-[120px] text-red-400 font-bold">{isAmharic ? toast.senderAppAm : toast.senderApp}</span>
                </div>
                
                <div className="flex items-center justify-center flex-grow px-1 overflow-hidden relative">
                  <div className="absolute inset-x-0 h-[1.5px] bg-slate-800"></div>
                  {/* Floating dot to simulate data movement */}
                  <motion.div 
                    animate={{ x: [-40, 40] }}
                    transition={{ repeat: Infinity, duration: 1.5, ease: "linear" }}
                    className="w-1.5 h-1.5 rounded-full bg-red-500 absolute"
                  />
                  <ArrowRight size={12} className="text-red-500 relative z-10" />
                </div>

                <div className="flex flex-col text-right">
                  <span className="text-[8px] text-slate-500 uppercase font-black">{isAmharic ? "መድረሻ አፕ" : "To App"}</span>
                  <span className="truncate max-w-[120px] text-emerald-400 font-bold">{isAmharic ? toast.receiverAppAm : toast.receiverApp}</span>
                </div>
              </div>

              {/* Icon, Title, and Description */}
              <div className="flex items-start gap-3">
                <div className={`p-2.5 rounded-xl shrink-0 ${
                  toast.type === "sync" ? "bg-red-500/15 text-red-400 border border-red-500/20" :
                  toast.type === "success" ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/20" :
                  toast.type === "warning" ? "bg-amber-500/15 text-amber-400 border border-amber-500/20" :
                  "bg-blue-500/15 text-blue-400 border border-blue-500/20"
                }`}>
                  {toast.type === "sync" ? <RefreshCw size={18} className="animate-spin" /> :
                   toast.type === "success" ? <CheckCircle2 size={18} className="animate-bounce" /> :
                   toast.type === "warning" ? <ShieldAlert size={18} /> :
                   <Wifi size={18} />}
                </div>

                <div className="flex-grow space-y-0.5">
                  <h4 className="font-bold text-xs text-white leading-tight">
                    {isAmharic ? toast.titleAm : toast.titleEn}
                  </h4>
                  <p className="text-[11px] text-slate-300 leading-normal font-sans">
                    {isAmharic ? toast.descAm : toast.descEn}
                  </p>
                </div>
              </div>

              {/* Progress Bar timer animation */}
              <div className="absolute bottom-0 left-0 right-0 h-1 bg-slate-800">
                <motion.div
                  initial={{ width: "100%" }}
                  animate={{ width: "0%" }}
                  transition={{ duration: 6, ease: "linear" }}
                  className={`h-full ${
                    toast.type === "sync" ? "bg-red-500" :
                    toast.type === "success" ? "bg-emerald-500" :
                    toast.type === "warning" ? "bg-amber-500" :
                    "bg-blue-500"
                  }`}
                />
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* SYSTEM MODULES GRID NAVIGATION MODAL / DRAWER */}
      <AnimatePresence>
        {showModulesMenu && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden text-slate-100"
            >
              {/* Modal Header */}
              <div className="p-5 border-b border-slate-800 flex items-center justify-between bg-slate-900/90 sticky top-0 z-10">
                <div className="flex items-center space-x-3">
                  <div className="p-2.5 bg-red-600/20 border border-red-500/30 text-red-500 rounded-xl">
                    <Grid size={22} />
                  </div>
                  <div>
                    <h3 className="text-base font-extrabold text-white tracking-tight">
                      {isAmharic ? "የሲስተሙ ክፍሎች እና መተግበሪያዎች ማውጫ" : "Digital Construction ERP System Modules"}
                    </h3>
                    <p className="text-xs text-slate-400 font-sans">
                      {isAmharic 
                        ? "ለመግባት የሚፈልጉትን የሲስተም ክፍል ይምረጡ (የአሁኑ የስራ ድርሻ: " + currentUserRole + ")" 
                        : "Select any system module to access immediately (Active Role: " + currentUserRole + ")"}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowModulesMenu(false)}
                  className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-xl transition-colors cursor-pointer border border-slate-700"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Modules Grid Container */}
              <div className="p-6 overflow-y-auto space-y-6 scrollbar-thin scrollbar-thumb-slate-700">
                
                {/* Section 1: Core Administration, HR & Security (1-6) */}
                <div>
                  <h4 className="text-xs font-black uppercase tracking-wider text-red-500 mb-3 flex items-center gap-1.5 border-b border-slate-800 pb-2">
                    <ShieldCheck size={14} />
                    <span>{isAmharic ? "1. ዋና አስተዳደር፣ የሰው ኃይል እና ደህንነት (ክፍል 1-6)" : "Core Administration & HR (1-6)"}</span>
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    
                    {hasAccess("dashboard") && (
                      <button
                        onClick={() => { navigateToTab("dashboard"); setShowModulesMenu(false); }}
                        className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between group ${
                          activeTab === "dashboard" ? "bg-red-950/40 border-red-500 shadow-md shadow-red-900/20" : "bg-slate-850/60 hover:bg-slate-800 border-slate-800 hover:border-slate-700"
                        }`}
                      >
                        <div className="flex items-center space-x-3 mb-2">
                          <div className="p-2 bg-red-500/10 text-red-400 rounded-lg group-hover:scale-110 transition-transform">
                            <Activity size={18} />
                          </div>
                          <span className="font-extrabold text-sm text-white">{isAmharic ? "1. ዳሽቦርድ" : "1. Dashboard"}</span>
                        </div>
                        <p className="text-xs text-slate-400 leading-normal">
                          {isAmharic ? "የአሉሚኒየም ፎርምወርክ እና አጠቃላይ የሳይት ሁኔታ ማጠቃለያ" : "Formwork status, attendance, and site KPIs"}
                        </p>
                      </button>
                    )}

                    {hasAccess("taskManagement") && (
                      <button
                        onClick={() => { navigateToTab("taskManagement"); setShowModulesMenu(false); }}
                        className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between group ${
                          activeTab === "taskManagement" ? "bg-red-950/40 border-red-500 shadow-md shadow-red-900/20" : "bg-slate-850/60 hover:bg-slate-800 border-slate-800 hover:border-slate-700"
                        }`}
                      >
                        <div className="flex items-center space-x-3 mb-2">
                          <div className="p-2 bg-red-500/10 text-red-400 rounded-lg group-hover:scale-110 transition-transform">
                            <CheckCircle2 size={18} />
                          </div>
                          <span className="font-extrabold text-sm text-white">{isAmharic ? "1.1 የስራ ትዕዛዞች ፍለጋ" : "1.1 Task Management & Search"}</span>
                        </div>
                        <p className="text-xs text-slate-400 leading-normal">
                          {isAmharic ? "የግንባታ ስራዎች ፍለጋ፣ ማጣሪያ፣ ምደባና ቁጥጥር" : "Task search, multi-field filtering & execution audits"}
                        </p>
                      </button>
                    )}

                    {hasAccess("firestoreExplorer") && (
                      <button
                        onClick={() => { navigateToTab("firestoreExplorer"); setShowModulesMenu(false); }}
                        className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between group ${
                          activeTab === "firestoreExplorer" ? "bg-emerald-950/40 border-emerald-500 shadow-md shadow-emerald-900/20" : "bg-slate-850/60 hover:bg-slate-800 border-slate-800 hover:border-slate-700"
                        }`}
                      >
                        <div className="flex items-center space-x-3 mb-2">
                          <div className="p-2 bg-emerald-500/10 text-emerald-400 rounded-lg group-hover:scale-110 transition-transform">
                            <Database size={18} />
                          </div>
                          <span className="font-extrabold text-sm text-white">{isAmharic ? "1.2 ዳታቤዝ መርማሪ" : "1.2 Firestore Data Explorer"}</span>
                        </div>
                        <p className="text-xs text-slate-400 leading-normal">
                          {isAmharic ? "የዳታቤዝ ሰነዶች፣ መረጃዎችና መስኮች ፍተሻ" : "Inspect 30+ collections, raw JSON data & safe schemas"}
                        </p>
                      </button>
                    )}

                    {hasAccess("workerProfiles") && (
                      <button
                        onClick={() => { navigateToTab("workerProfiles"); setShowModulesMenu(false); }}
                        className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between group ${
                          activeTab === "workerProfiles" ? "bg-red-950/40 border-red-500 shadow-md shadow-red-900/20" : "bg-slate-850/60 hover:bg-slate-800 border-slate-800 hover:border-slate-700"
                        }`}
                      >
                        <div className="flex items-center space-x-3 mb-2">
                          <div className="p-2 bg-red-500/10 text-red-400 rounded-lg group-hover:scale-110 transition-transform">
                            <Users size={18} />
                          </div>
                          <span className="font-extrabold text-sm text-white">{isAmharic ? "2. የሰራተኞች መገለጫዎች" : "2. Worker Profiles"}</span>
                        </div>
                        <p className="text-xs text-slate-400 leading-normal">
                          {isAmharic ? "የሰራተኞች መረጃ፣ ምዝገባ እና የሰው ኃይል (HR) ማኔጅመንት" : "Staff Directory, IDs, trades, and HR operations"}
                        </p>
                      </button>
                    )}

                    {hasAccess("customInputHub") && (
                      <button
                        onClick={() => { navigateToTab("customInputHub"); setShowModulesMenu(false); }}
                        className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between group ${
                          activeTab === "customInputHub" ? "bg-emerald-950/40 border-emerald-500 shadow-md shadow-emerald-900/20" : "bg-slate-850/60 hover:bg-slate-800 border-slate-800 hover:border-slate-700"
                        }`}
                      >
                        <div className="flex items-center space-x-3 mb-2">
                          <div className="p-2 bg-emerald-500/10 text-emerald-400 rounded-lg group-hover:scale-110 transition-transform">
                            <PlusCircle size={18} />
                          </div>
                          <span className="font-extrabold text-sm text-white">{isAmharic ? "3. የመረጃ ግብአት ማዕከል" : "3. Data Input Hub"}</span>
                        </div>
                        <p className="text-xs text-slate-400 leading-normal">
                          {isAmharic ? "አዳዲስ መረጃዎችን፣ ዕቃዎችንና ሪፖርቶችን ማስገቢያ" : "Custom input forms for quick data entry"}
                        </p>
                      </button>
                    )}

                    {hasAccess("notificationCenter") && (
                      <button
                        onClick={() => { navigateToTab("notificationCenter"); setShowModulesMenu(false); }}
                        className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between group ${
                          activeTab === "notificationCenter" ? "bg-amber-950/40 border-amber-500 shadow-md shadow-amber-900/20" : "bg-slate-850/60 hover:bg-slate-800 border-slate-800 hover:border-slate-700"
                        }`}
                      >
                        <div className="flex items-center space-x-3 mb-2">
                          <div className="p-2 bg-amber-500/10 text-amber-400 rounded-lg group-hover:scale-110 transition-transform">
                            <Bell size={18} />
                          </div>
                          <span className="font-extrabold text-sm text-white">{isAmharic ? "4. ማስታወቂያዎች ማዕከል" : "4. Notifications Center"}</span>
                        </div>
                        <p className="text-xs text-slate-400 leading-normal">
                          {isAmharic ? "የሲስተም መልእክቶች፣ ጥያቄዎችና ማስጠንቀቂያዎች" : "System notifications, alerts & task messages"}
                        </p>
                      </button>
                    )}

                    {hasAccess("admin") && (
                      <button
                        onClick={() => { navigateToTab("admin"); setShowModulesMenu(false); }}
                        className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between group ${
                          activeTab === "admin" ? "bg-red-950/40 border-red-500 shadow-md shadow-red-900/20" : "bg-slate-850/60 hover:bg-slate-800 border-slate-800 hover:border-slate-700"
                        }`}
                      >
                        <div className="flex items-center space-x-3 mb-2">
                          <div className="p-2 bg-amber-500/10 text-amber-400 rounded-lg group-hover:scale-110 transition-transform">
                            <Settings size={18} />
                          </div>
                          <span className="font-extrabold text-sm text-white">{isAmharic ? "5. የአድሚን ማፅደቂያ ቦርድ" : "5. Admin Role Approval"}</span>
                        </div>
                        <p className="text-xs text-slate-400 leading-normal">
                          {isAmharic ? "የአዲስ ተመዝጋቢዎች ድርሻ ማፅደቅ እና የደህንነት ቅንብሮች" : "User role approvals, permissions & security hub"}
                        </p>
                      </button>
                    )}

                    {hasAccess("securitySettings") && (
                      <button
                        onClick={() => { navigateToTab("securitySettings"); setShowModulesMenu(false); }}
                        className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between group ${
                          activeTab === "securitySettings" ? "bg-red-950/40 border-red-500 shadow-md shadow-red-900/20" : "bg-slate-850/60 hover:bg-slate-800 border-slate-800 hover:border-slate-700"
                        }`}
                      >
                        <div className="flex items-center space-x-3 mb-2">
                          <div className="p-2 bg-red-500/10 text-red-400 rounded-lg group-hover:scale-110 transition-transform">
                            <Shield size={18} />
                          </div>
                          <span className="font-extrabold text-sm text-white">{isAmharic ? "6. ደህንነት እና ምርጫዎች" : "6. Security & Settings"}</span>
                        </div>
                        <p className="text-xs text-slate-400 leading-normal">
                          {isAmharic ? "የሲስተም ደህንነት፣ ፓስወርድና ፍቃዶች" : "Security policies, PIN codes & app preferences"}
                        </p>
                      </button>
                    )}

                  </div>
                </div>

                {/* Section 2: Store, Inventory & Enterprise ERP (7-12) */}
                <div>
                  <h4 className="text-xs font-black uppercase tracking-wider text-amber-400 mb-3 flex items-center gap-1.5 border-b border-slate-800 pb-2">
                    <Store size={14} />
                    <span>{isAmharic ? "2. መጋዘን፣ ስቶር እና የኢንተርፕራይዝ ERP (ክፍል 7-12)" : "Warehouse, Store & Enterprise ERP (7-12)"}</span>
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    
                    {hasAccess("warehouseSiteStore") && (
                      <button
                        onClick={() => { navigateToTab("warehouseSiteStore"); setShowModulesMenu(false); }}
                        className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between group ${
                          activeTab === "warehouseSiteStore" ? "bg-emerald-950/40 border-emerald-500 shadow-md shadow-emerald-900/20" : "bg-slate-850/60 hover:bg-slate-800 border-slate-800 hover:border-slate-700"
                        }`}
                      >
                        <div className="flex items-center space-x-3 mb-2">
                          <div className="p-2 bg-emerald-500/10 text-emerald-400 rounded-lg group-hover:scale-110 transition-transform">
                            <Building2 size={18} />
                          </div>
                          <span className="font-extrabold text-sm text-white">{isAmharic ? "7. መጋዘን እና ሳይት ስቶር" : "7. Warehouse & Site Store"}</span>
                        </div>
                        <p className="text-xs text-slate-400 leading-normal">
                          {isAmharic ? "የመጋዘን፣ የሳይት ስቶር፣ GRV፣ GIV፣ ፎርምወርክ እና ሪፖርቶች አንድ ወጥ ERP" : "Unified Warehouse Operations, Master Data, Catalog Governance, GRV, Plans, GIV, FATOV/FATIV, Quarantine, QR Gate Pass & Reports"}
                        </p>
                      </button>
                    )}

                    {hasAccess("storeOwnerApp") && (
                      <button
                        onClick={() => { navigateToTab("storeOwnerApp"); setShowModulesMenu(false); }}
                        className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between group ${
                          activeTab === "storeOwnerApp" ? "bg-teal-950/40 border-teal-500 shadow-md shadow-teal-900/20" : "bg-slate-850/60 hover:bg-slate-800 border-slate-800 hover:border-slate-700"
                        }`}
                      >
                        <div className="flex items-center space-x-3 mb-2">
                          <div className="p-2 bg-teal-500/10 text-teal-400 rounded-lg group-hover:scale-110 transition-transform">
                            <Store size={18} />
                          </div>
                          <span className="font-extrabold text-sm text-white">{isAmharic ? "8. የሳይት ስቶር መተግበሪያ" : "8. Site Store App"}</span>
                        </div>
                        <p className="text-xs text-slate-400 leading-normal">
                          {isAmharic ? "የሳይት ስቶር ክምችት፣ የቡድን/ጋንግ እቃ ወጪ፣ ተመላሽ እና የእለት ሪፖርት" : "Dedicated Store Owner / Site Store field stock, crew requisitions, returns & site count"}
                        </p>
                      </button>
                    )}

                    {hasAccess("siteStoreMovement") && (
                      <button
                        onClick={() => { navigateToTab("siteStoreMovement"); setShowModulesMenu(false); }}
                        className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between group ${
                          activeTab === "siteStoreMovement" ? "bg-cyan-950/40 border-cyan-500 shadow-md shadow-cyan-900/20" : "bg-slate-850/60 hover:bg-slate-800 border-slate-800 hover:border-slate-700"
                        }`}
                      >
                        <div className="flex items-center space-x-3 mb-2">
                          <div className="p-2 bg-cyan-500/10 text-cyan-400 rounded-lg group-hover:scale-110 transition-transform">
                            <ArrowRightLeft size={18} />
                          </div>
                          <span className="font-extrabold text-sm text-white">{isAmharic ? "8.1 የዕቃ እንቅስቃሴና ጥያቄ" : "8.1 Site Store Movement & Requests"}</span>
                        </div>
                        <p className="text-xs text-slate-400 leading-normal">
                          {isAmharic ? "ዕለታዊ የዕቃ ወጪ፣ ገቢ፣ የጥያቄ ማጽደቅና አውቶማቲክ ሪፖርት" : "Daily material issuance, returns, requisition approvals & auto alerts"}
                        </p>
                      </button>
                    )}

                    {hasAccess("enterpriseErp") && (
                      <button
                        onClick={() => { navigateToTab("enterpriseErp"); setShowModulesMenu(false); }}
                        className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between group ${
                          activeTab === "enterpriseErp" ? "bg-red-950/40 border-red-500 shadow-md shadow-red-900/20" : "bg-slate-850/60 hover:bg-slate-800 border-slate-800 hover:border-slate-700"
                        }`}
                      >
                        <div className="flex items-center space-x-3 mb-2">
                          <div className="p-2 bg-red-500/10 text-red-400 rounded-lg group-hover:scale-110 transition-transform">
                            <Cpu size={18} />
                          </div>
                          <span className="font-extrabold text-sm text-white">{isAmharic ? "9. ኢንተርፕራይዝ ERP Suite" : "9. Enterprise ERP Suite"}</span>
                        </div>
                        <p className="text-xs text-slate-400 leading-normal">
                          {isAmharic ? "የዋና መስሪያ ቤት አጠቃላይ የኢንተርፕራይዝ ሲስተም" : "Centralized corporate executive suite"}
                        </p>
                      </button>
                    )}

                    {hasAccess("procurementWorkflow") && (
                      <button
                        onClick={() => { navigateToTab("procurementWorkflow"); setShowModulesMenu(false); }}
                        className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between group ${
                          activeTab === "procurementWorkflow" ? "bg-cyan-950/40 border-cyan-500 shadow-md shadow-cyan-900/20" : "bg-slate-850/60 hover:bg-slate-800 border-slate-800 hover:border-slate-700"
                        }`}
                      >
                        <div className="flex items-center space-x-3 mb-2">
                          <div className="p-2 bg-cyan-500/10 text-cyan-400 rounded-lg group-hover:scale-110 transition-transform">
                            <ShoppingCart size={18} />
                          </div>
                          <span className="font-extrabold text-sm text-white">{isAmharic ? "9.1 የግዢ ቁጥጥር (Procurement)" : "9.1 Procurement Governance"}</span>
                        </div>
                        <p className="text-xs text-slate-400 leading-normal">
                          {isAmharic ? "የግዢ ኦፊሰር፣ የግምገማ ኮሚቴ እና የዳይሬክተር በጀት ፈቃድ" : "Procurement Officer PRs, Committee evaluation & Director budget/PO approvals"}
                        </p>
                      </button>
                    )}

                    {hasAccess("financeErp") && (
                      <button
                        onClick={() => { navigateToTab("financeErp"); setShowModulesMenu(false); }}
                        className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between group ${
                          activeTab === "financeErp" ? "bg-emerald-950/40 border-emerald-500 shadow-md shadow-emerald-900/20" : "bg-slate-850/60 hover:bg-slate-800 border-slate-800 hover:border-slate-700"
                        }`}
                      >
                        <div className="flex items-center space-x-3 mb-2">
                          <div className="p-2 bg-emerald-500/10 text-emerald-400 rounded-lg group-hover:scale-110 transition-transform">
                            <DollarSign size={18} />
                          </div>
                          <span className="font-extrabold text-sm text-white">{isAmharic ? "10. የፋይናንስ ERP Hub" : "10. Finance ERP Hub"}</span>
                        </div>
                        <p className="text-xs text-slate-400 leading-normal">
                          {isAmharic ? "የደመወዝ ክፍያ (Payroll)፣ በጀትና የገንዘብ ወጪዎች" : "Payroll processing, budgets & expense management"}
                        </p>
                      </button>
                    )}

                    {hasAccess("hrmEnterprise") && (
                      <button
                        onClick={() => { navigateToTab("hrmEnterprise"); setShowModulesMenu(false); }}
                        className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between group ${
                          activeTab === "hrmEnterprise" ? "bg-emerald-950/40 border-emerald-500 shadow-md shadow-emerald-900/20" : "bg-slate-850/60 hover:bg-slate-800 border-slate-800 hover:border-slate-700"
                        }`}
                      >
                        <div className="flex items-center space-x-3 mb-2">
                          <div className="p-2 bg-emerald-500/10 text-emerald-400 rounded-lg group-hover:scale-110 transition-transform">
                            <Users size={18} />
                          </div>
                          <span className="font-extrabold text-sm text-white">{isAmharic ? "10.1 የሰው ኃይል እና ደመወዝ (HRM)" : "10.1 Human Resource & Payroll (HRM)"}</span>
                        </div>
                        <p className="text-xs text-slate-400 leading-normal">
                          {isAmharic ? "ቅጥር፣ የሰው ኃይል ዕቅድ፣ መገኘት፣ ፈቃድ፣ የትርፍ ሰዓት እና የኢትዮጵያ ደመወዝ" : "Manpower recruitment, Fayda ID, biometric attendance, leave, OT & Ethiopian payroll"}
                        </p>
                      </button>
                    )}

                    {hasAccess("hrmBiometricMapping") && (
                      <button
                        onClick={() => { navigateToTab("hrmBiometricMapping"); setShowModulesMenu(false); }}
                        className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between group ${
                          activeTab === "hrmBiometricMapping" ? "bg-cyan-950/40 border-cyan-500 shadow-md shadow-cyan-900/20" : "bg-slate-850/60 hover:bg-slate-800 border-slate-800 hover:border-slate-700"
                        }`}
                      >
                        <div className="flex items-center space-x-3 mb-2">
                          <div className="p-2 bg-cyan-500/10 text-cyan-400 rounded-lg group-hover:scale-110 transition-transform">
                            <Fingerprint size={18} />
                          </div>
                          <span className="font-extrabold text-sm text-white">{isAmharic ? "10.2 HRM → የባዮሜትሪክ መለያ ትስስር" : "10.2 HRM → Employee Biometric Mapping"}</span>
                        </div>
                        <p className="text-xs text-slate-400 leading-normal">
                          {isAmharic ? "ሰራተኞችን ከተመዘገቡ የባዮሜትሪክ መሣሪያዎችና መለያ ቁጥሮች ጋር ማገናኘት" : "Link ERP employees to registered biometric devices, User IDs & attendance resolution"}
                        </p>
                      </button>
                    )}

                    {hasAccess("headOfficeSync") && (
                      <button
                        onClick={() => { navigateToTab("headOfficeSync"); setShowModulesMenu(false); }}
                        className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between group ${
                          activeTab === "headOfficeSync" ? "bg-cyan-950/40 border-cyan-500 shadow-md shadow-cyan-900/20" : "bg-slate-850/60 hover:bg-slate-800 border-slate-800 hover:border-slate-700"
                        }`}
                      >
                        <div className="flex items-center space-x-3 mb-2">
                          <div className="p-2 bg-cyan-500/10 text-cyan-400 rounded-lg group-hover:scale-110 transition-transform">
                            <Database size={18} />
                          </div>
                          <span className="font-extrabold text-sm text-white">{isAmharic ? "11. የደመና መረጃ ሲንክ" : "11. Real-Time Cloud Sync"}</span>
                        </div>
                        <p className="text-xs text-slate-400 leading-normal">
                          {isAmharic ? "የዋና መስሪያ ቤትና የሳይቶች አውቶማቲክ መረጃ ማመሳሰያ" : "Real-time cross-site cloud synchronization"}
                        </p>
                      </button>
                    )}

                    {hasAccess("auditLog") && (
                      <button
                        onClick={() => { navigateToTab("auditLog"); setShowModulesMenu(false); }}
                        className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between group ${
                          activeTab === "auditLog" ? "bg-emerald-950/40 border-emerald-500 shadow-md shadow-emerald-900/20" : "bg-slate-850/60 hover:bg-slate-800 border-slate-800 hover:border-slate-700"
                        }`}
                      >
                        <div className="flex items-center space-x-3 mb-2">
                          <div className="p-2 bg-emerald-500/10 text-emerald-400 rounded-lg group-hover:scale-110 transition-transform">
                            <ShieldCheck size={18} />
                          </div>
                          <span className="font-extrabold text-sm text-white">{isAmharic ? "12. ኦዲት መዝገብ (Audit Log)" : "12. Audit Log"}</span>
                        </div>
                        <p className="text-xs text-slate-400 leading-normal">
                          {isAmharic ? "የተከናወኑ ስራዎች፣ ለውጦችና የደህንነት ኦዲት መዝገብ" : "System changes, security logs & action history"}
                        </p>
                      </button>
                    )}

                  </div>
                </div>

                {/* Section 3: Site Construction, Formwork & Engineering (13-18) */}
                <div>
                  <h4 className="text-xs font-black uppercase tracking-wider text-blue-400 mb-3 flex items-center gap-1.5 border-b border-slate-800 pb-2">
                    <Building2 size={14} />
                    <span>{isAmharic ? "3. የግንባታ፣ ፎርምወርክ እና ንድፎች (ክፍል 13-18)" : "Site Operations & Engineering (13-18)"}</span>
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    
                    {hasAccess("formworkManagement") && (
                      <button
                        onClick={() => { navigateToTab("formworkManagement"); setShowModulesMenu(false); }}
                        className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between group ${
                          activeTab === "formworkManagement" ? "bg-blue-950/40 border-blue-500 shadow-md shadow-blue-900/20" : "bg-slate-850/60 hover:bg-slate-800 border-slate-800 hover:border-slate-700"
                        }`}
                      >
                        <div className="flex items-center space-x-3 mb-2">
                          <div className="p-2 bg-blue-500/10 text-blue-400 rounded-lg group-hover:scale-110 transition-transform">
                            <Grid size={18} />
                          </div>
                          <span className="font-extrabold text-sm text-white">{isAmharic ? "13. አሉሚኒየም ፎርምወርክ" : "13. Formwork Management"}</span>
                        </div>
                        <p className="text-xs text-slate-400 leading-normal">
                          {isAmharic ? "የፓነሎች ገጠማ፣ ማንሳት (Stripping) እና የቦታዎች ቁጥጥር" : "Panel tracking, erection, stripping & maintenance"}
                        </p>
                      </button>
                    )}

                    {hasAccess("projectDocs") && (
                      <button
                        onClick={() => { navigateToTab("projectDocs"); setShowModulesMenu(false); }}
                        className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between group ${
                          activeTab === "projectDocs" ? "bg-blue-950/40 border-blue-500 shadow-md shadow-blue-900/20" : "bg-slate-850/60 hover:bg-slate-800 border-slate-800 hover:border-slate-700"
                        }`}
                      >
                        <div className="flex items-center space-x-3 mb-2">
                          <div className="p-2 bg-blue-500/10 text-blue-400 rounded-lg group-hover:scale-110 transition-transform">
                            <FileText size={18} />
                          </div>
                          <span className="font-extrabold text-sm text-white">{isAmharic ? "14. የፕሮጀክት ሰነዶች & CAD" : "14. Project Docs & CAD"}</span>
                        </div>
                        <p className="text-xs text-slate-400 leading-normal">
                          {isAmharic ? "የህንፃ ንድፎች (Blueprints)፣ ሰነዶችና ኮንትራቶች" : "CAD drawings, architectural files & contract vault"}
                        </p>
                      </button>
                    )}

                    {hasAccess("cadDrawing") && (
                      <button
                        onClick={() => { navigateToTab("cadDrawing"); setShowModulesMenu(false); }}
                        className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between group ${
                          activeTab === "cadDrawing" ? "bg-indigo-950/40 border-indigo-500 shadow-md shadow-indigo-900/20" : "bg-slate-850/60 hover:bg-slate-800 border-slate-800 hover:border-slate-700"
                        }`}
                      >
                        <div className="flex items-center space-x-3 mb-2">
                          <div className="p-2 bg-indigo-500/10 text-indigo-400 rounded-lg group-hover:scale-110 transition-transform">
                            <FileText size={18} />
                          </div>
                          <span className="font-extrabold text-sm text-white">{isAmharic ? "15. የካድ ንድፎች እና ፎቶዎች" : "15. CAD Drawings & Photos"}</span>
                        </div>
                        <p className="text-xs text-slate-400 leading-normal">
                          {isAmharic ? "የካድ ንድፎች፣ ዲዛይኖችና የሳይት ፎቶዎች" : "Architectural CAD plans & daily site photos"}
                        </p>
                      </button>
                    )}

                    {hasAccess("siteLayout") && (
                      <button
                        onClick={() => { navigateToTab("siteLayout"); setShowModulesMenu(false); }}
                        className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between group ${
                          activeTab === "siteLayout" ? "bg-blue-950/40 border-blue-500 shadow-md shadow-blue-900/20" : "bg-slate-850/60 hover:bg-slate-800 border-slate-800 hover:border-slate-700"
                        }`}
                      >
                        <div className="flex items-center space-x-3 mb-2">
                          <div className="p-2 bg-blue-500/10 text-blue-400 rounded-lg group-hover:scale-110 transition-transform">
                            <Compass size={18} />
                          </div>
                          <span className="font-extrabold text-sm text-white">{isAmharic ? "16. የሳይት ሌይአውት (Site Layout)" : "16. Site Layout"}</span>
                        </div>
                        <p className="text-xs text-slate-400 leading-normal">
                          {isAmharic ? "የህንፃዎች፣ ብሎኮችና ዞኖች አቀማመጥ ንድፍ" : "Interactive building 3D/2D zone layout map"}
                        </p>
                      </button>
                    )}

                    {hasAccess("surveying") && (
                      <button
                        onClick={() => { navigateToTab("surveying"); setShowModulesMenu(false); }}
                        className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between group ${
                          activeTab === "surveying" ? "bg-cyan-950/40 border-cyan-500 shadow-md shadow-cyan-900/20" : "bg-slate-850/60 hover:bg-slate-800 border-slate-800 hover:border-slate-700"
                        }`}
                      >
                        <div className="flex items-center space-x-3 mb-2">
                          <div className="p-2 bg-cyan-500/10 text-cyan-400 rounded-lg group-hover:scale-110 transition-transform">
                            <Compass size={18} />
                          </div>
                          <span className="font-extrabold text-sm text-white">{isAmharic ? "17. ሰርቬይንግ እና ኮንክሪት" : "17. Surveying & Concrete"}</span>
                        </div>
                        <p className="text-xs text-slate-400 leading-normal">
                          {isAmharic ? "የሰርቬይንግ ልኬቶችና የኮንክሪት ሙሌት ዝግጁነት" : "Surveying coordinates, levels & concrete pouring checks"}
                        </p>
                      </button>
                    )}

                    {hasAccess("subcontractorPortal") && (
                      <button
                        onClick={() => { navigateToTab("subcontractorPortal"); setShowModulesMenu(false); }}
                        className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between group ${
                          activeTab === "subcontractorPortal" ? "bg-indigo-950/40 border-indigo-500 shadow-md shadow-indigo-900/20" : "bg-slate-850/60 hover:bg-slate-800 border-slate-800 hover:border-slate-700"
                        }`}
                      >
                        <div className="flex items-center space-x-3 mb-2">
                          <div className="p-2 bg-indigo-500/10 text-indigo-400 rounded-lg group-hover:scale-110 transition-transform">
                            <Briefcase size={18} />
                          </div>
                          <span className="font-extrabold text-sm text-white">{isAmharic ? "18. ንዑስ ተቋራጭ ፖርታል" : "18. Subcontractor Portal"}</span>
                        </div>
                        <p className="text-xs text-slate-400 leading-normal">
                          {isAmharic ? "የንዑስ ተቋራጮች ስራዎች፣ ክፍያዎችና ውሎች" : "Subcontractor task tracking & progress claims"}
                        </p>
                      </button>
                    )}

                  </div>
                </div>

                {/* Section 4: Field Operations, Attendance & Planning (19-24) */}
                <div>
                  <h4 className="text-xs font-black uppercase tracking-wider text-purple-400 mb-3 flex items-center gap-1.5 border-b border-slate-800 pb-2">
                    <Fingerprint size={14} />
                    <span>{isAmharic ? "4. የመገኘት፣ ባዮሜትሪክስ እና እቅድ (ክፍል 19-24)" : "Field Operations & Attendance (19-24)"}</span>
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    
                    {hasAccess("attendance") && (
                      <button
                        onClick={() => { navigateToTab("attendance"); setShowModulesMenu(false); }}
                        className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between group ${
                          activeTab === "attendance" ? "bg-purple-950/40 border-purple-500 shadow-md shadow-purple-900/20" : "bg-slate-850/60 hover:bg-slate-800 border-slate-800 hover:border-slate-700"
                        }`}
                      >
                        <div className="flex items-center space-x-3 mb-2">
                          <div className="p-2 bg-purple-500/10 text-purple-400 rounded-lg group-hover:scale-110 transition-transform">
                            <Fingerprint size={18} />
                          </div>
                          <span className="font-extrabold text-sm text-white">{isAmharic ? "19. የመገኘት መዝገብ" : "19. Attendance & Clock-In"}</span>
                        </div>
                        <p className="text-xs text-slate-400 leading-normal">
                          {isAmharic ? "የሰራተኞች እለታዊ የመግቢያና መውጫ ሰዓት መቆጣጠሪያ" : "Clock in/out logs, biometric scans & timesheets"}
                        </p>
                      </button>
                    )}

                    {hasAccess("biometricKiosk") && (
                      <button
                        onClick={() => { navigateToTab("biometricKiosk"); setShowModulesMenu(false); }}
                        className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between group ${
                          activeTab === "biometricKiosk" ? "bg-purple-950/40 border-purple-500 shadow-md shadow-purple-900/20" : "bg-slate-850/60 hover:bg-slate-800 border-slate-800 hover:border-slate-700"
                        }`}
                      >
                        <div className="flex items-center space-x-3 mb-2">
                          <div className="p-2 bg-purple-500/10 text-purple-400 rounded-lg group-hover:scale-110 transition-transform">
                            <ScanLine size={18} />
                          </div>
                          <span className="font-extrabold text-sm text-white">{isAmharic ? "20. ባዮሜትሪክ ኪዮስክ" : "20. Biometric Kiosk Scanner"}</span>
                        </div>
                        <p className="text-xs text-slate-400 leading-normal">
                          {isAmharic ? "ለሳይት በር ፈጣን የሰራተኞች ባዮሜትሪክ መመዝገቢያ" : "High-speed site entrance biometric terminal"}
                        </p>
                      </button>
                    )}

                    {hasAccess("fingerprintBoard") && (
                      <button
                        onClick={() => { navigateToTab("fingerprintBoard"); setShowModulesMenu(false); }}
                        className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between group ${
                          activeTab === "fingerprintBoard" ? "bg-purple-950/40 border-purple-500 shadow-md shadow-purple-900/20" : "bg-slate-850/60 hover:bg-slate-800 border-slate-800 hover:border-slate-700"
                        }`}
                      >
                        <div className="flex items-center space-x-3 mb-2">
                          <div className="p-2 bg-purple-500/10 text-purple-400 rounded-lg group-hover:scale-110 transition-transform">
                            <Smartphone size={18} />
                          </div>
                          <span className="font-extrabold text-sm text-white">{isAmharic ? "21. የስልክ እና ባዮሜትሪክ መገኘት ጣቢያ" : "21. Mobile & Biometric Attendance Station"}</span>
                        </div>
                        <p className="text-xs text-slate-400 leading-normal">
                          {isAmharic ? "በስልክ ካሜራ ፊት መለያ፣ በQR ባጅ እና በግል ስልክ መገኘት መቆጣጠሪያ" : "Camera Face Recognition, QR Badge Geofencing & Personal Mobile Self Check-in"}
                        </p>
                      </button>
                    )}

                    {hasAccess("biometricBoard") && (
                      <button
                        onClick={() => { navigateToTab("biometricBoard"); setShowModulesMenu(false); }}
                        className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between group ${
                          activeTab === "biometricBoard" ? "bg-purple-950/40 border-purple-500 shadow-md shadow-purple-900/20" : "bg-slate-850/60 hover:bg-slate-800 border-slate-800 hover:border-slate-700"
                        }`}
                      >
                        <div className="flex items-center space-x-3 mb-2">
                          <div className="p-2 bg-purple-500/10 text-purple-400 rounded-lg group-hover:scale-110 transition-transform">
                            <Fingerprint size={18} />
                          </div>
                          <span className="font-extrabold text-sm text-white">{isAmharic ? "22. ባዮሜትሪክ ቦርድ" : "22. Biometric Board"}</span>
                        </div>
                        <p className="text-xs text-slate-400 leading-normal">
                          {isAmharic ? "የፊትና የጣት አሻራ መረጃዎች ማእከላዊ መከታተያ" : "Biometric profile logs & attendance verification"}
                        </p>
                      </button>
                    )}

                    {hasAccess("planning") && (
                      <button
                        onClick={() => { navigateToTab("planning"); setShowModulesMenu(false); }}
                        className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between group ${
                          activeTab === "planning" ? "bg-blue-950/40 border-blue-500 shadow-md shadow-blue-900/20" : "bg-slate-850/60 hover:bg-slate-800 border-slate-800 hover:border-slate-700"
                        }`}
                      >
                        <div className="flex items-center space-x-3 mb-2">
                          <div className="p-2 bg-blue-500/10 text-blue-400 rounded-lg group-hover:scale-110 transition-transform">
                            <Calendar size={18} />
                          </div>
                          <span className="font-extrabold text-sm text-white">{isAmharic ? "23. የግንባታ እቅድ & Gantt" : "23. Planning & Gantt Scheduler"}</span>
                        </div>
                        <p className="text-xs text-slate-400 leading-normal">
                          {isAmharic ? "የግንባታ ጊዜ ሰሌዳ፣ ፕሮጀክት እቅድና ጋንት ቻርት" : "Construction milestone scheduling & Gantt charts"}
                        </p>
                      </button>
                    )}

                    {hasAccess("progress") && (
                      <button
                        onClick={() => { navigateToTab("progress"); setShowModulesMenu(false); }}
                        className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between group ${
                          activeTab === "progress" ? "bg-blue-950/40 border-blue-500 shadow-md shadow-blue-900/20" : "bg-slate-850/60 hover:bg-slate-800 border-slate-800 hover:border-slate-700"
                        }`}
                      >
                        <div className="flex items-center space-x-3 mb-2">
                          <div className="p-2 bg-blue-500/10 text-blue-400 rounded-lg group-hover:scale-110 transition-transform">
                            <Layers size={18} />
                          </div>
                          <span className="font-extrabold text-sm text-white">{isAmharic ? "24. ዕለታዊ የዕድገት መዝገብ" : "24. Daily Progress Logs"}</span>
                        </div>
                        <p className="text-xs text-slate-400 leading-normal">
                          {isAmharic ? "ዕለታዊ የተከናወኑ የፎርምወርክና የህንፃ ስራዎች" : "Daily site activity reporting & progress metrics"}
                        </p>
                      </button>
                    )}

                  </div>
                </div>

                {/* Section 5: AI Inspection, Analytics & Mobile Apps (25-30) */}
                <div>
                  <h4 className="text-xs font-black uppercase tracking-wider text-rose-400 mb-3 flex items-center gap-1.5 border-b border-slate-800 pb-2">
                    <Sparkles size={14} />
                    <span>{isAmharic ? "5. አይአይ ቁጥጥር፣ ትንበያ እና ሞባይል (ክፍል 25-30)" : "AI Inspection, Analytics & Mobile Apps (25-30)"}</span>
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    
                    {hasAccess("aiInspection") && (
                      <button
                        onClick={() => { navigateToTab("aiInspection"); setShowModulesMenu(false); }}
                        className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between group ${
                          activeTab === "aiInspection" ? "bg-rose-950/40 border-rose-500 shadow-md shadow-rose-900/20" : "bg-slate-850/60 hover:bg-slate-800 border-slate-800 hover:border-slate-700"
                        }`}
                      >
                        <div className="flex items-center space-x-3 mb-2">
                          <div className="p-2 bg-rose-500/10 text-rose-400 rounded-lg group-hover:scale-110 transition-transform">
                            <Camera size={18} />
                          </div>
                          <span className="font-extrabold text-sm text-white">{isAmharic ? "25. አይአይ ፎቶ ቁጥጥር" : "25. AI Photo Inspection"}</span>
                        </div>
                        <p className="text-xs text-slate-400 leading-normal">
                          {isAmharic ? "በፎቶግራፍ የፎርምወርክ ጥራትና የኮንክሪት ሙሌት በምስል ማረጋገጫ" : "AI site image analysis & automated quality audits"}
                        </p>
                      </button>
                    )}

                    {hasAccess("predictions") && (
                      <button
                        onClick={() => { navigateToTab("predictions"); setShowModulesMenu(false); }}
                        className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between group ${
                          activeTab === "predictions" ? "bg-rose-950/40 border-rose-500 shadow-md shadow-rose-900/20" : "bg-slate-850/60 hover:bg-slate-800 border-slate-800 hover:border-slate-700"
                        }`}
                      >
                        <div className="flex items-center space-x-3 mb-2">
                          <div className="p-2 bg-rose-500/10 text-rose-400 rounded-lg group-hover:scale-110 transition-transform">
                            <Sparkles size={18} />
                          </div>
                          <span className="font-extrabold text-sm text-white">{isAmharic ? "26. አይአይ ትንበያዎች" : "26. AI Predictive Analytics"}</span>
                        </div>
                        <p className="text-xs text-slate-400 leading-normal">
                          {isAmharic ? "የግንባታ ጊዜና የወጪ አይአይ ትንበያዎች" : "AI risk forecasts, delay predictions & productivity models"}
                        </p>
                      </button>
                    )}

                    {hasAccess("performance") && (
                      <button
                        onClick={() => { navigateToTab("performance"); setShowModulesMenu(false); }}
                        className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between group ${
                          activeTab === "performance" ? "bg-emerald-950/40 border-emerald-500 shadow-md shadow-emerald-900/20" : "bg-slate-850/60 hover:bg-slate-800 border-slate-800 hover:border-slate-700"
                        }`}
                      >
                        <div className="flex items-center space-x-3 mb-2">
                          <div className="p-2 bg-emerald-500/10 text-emerald-400 rounded-lg group-hover:scale-110 transition-transform">
                            <UserCheck size={18} />
                          </div>
                          <span className="font-extrabold text-sm text-white">{isAmharic ? "27. የሰራተኞች ግምገማ" : "27. Performance Evaluation"}</span>
                        </div>
                        <p className="text-xs text-slate-400 leading-normal">
                          {isAmharic ? "የሰራተኞችና የቡድኖች ውጤታማነት ደረጃ" : "Worker KPIs, productivity leaderboards & evaluations"}
                        </p>
                      </button>
                    )}

                    {hasAccess("safetyQuality") && (
                      <button
                        onClick={() => { navigateToTab("safetyQuality"); setShowModulesMenu(false); }}
                        className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between group ${
                          activeTab === "safetyQuality" ? "bg-amber-950/40 border-amber-500 shadow-md shadow-amber-900/20" : "bg-slate-850/60 hover:bg-slate-800 border-slate-800 hover:border-slate-700"
                        }`}
                      >
                        <div className="flex items-center space-x-3 mb-2">
                          <div className="p-2 bg-amber-500/10 text-amber-400 rounded-lg group-hover:scale-110 transition-transform">
                            <ShieldAlert size={18} />
                          </div>
                          <span className="font-extrabold text-sm text-white">{isAmharic ? "28. ደህንነት እና ጥራት" : "28. Safety & Quality"}</span>
                        </div>
                        <p className="text-xs text-slate-400 leading-normal">
                          {isAmharic ? "የደህንነት አደጋዎችና የጥራት ጉድለቶች መዝገብ" : "Safety incidents, snag lists & HSE compliance"}
                        </p>
                      </button>
                    )}

                    {hasAccess("mobileApps") && (
                      <button
                        onClick={() => { navigateToTab("mobileApps"); setShowModulesMenu(false); }}
                        className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between group ${
                          activeTab === "mobileApps" ? "bg-indigo-950/40 border-indigo-500 shadow-md shadow-indigo-900/20" : "bg-slate-850/60 hover:bg-slate-800 border-slate-800 hover:border-slate-700"
                        }`}
                      >
                        <div className="flex items-center space-x-3 mb-2">
                          <div className="p-2 bg-indigo-500/10 text-indigo-400 rounded-lg group-hover:scale-110 transition-transform">
                            <Smartphone size={18} />
                          </div>
                          <span className="font-extrabold text-sm text-white">{isAmharic ? "29. የሞባይል መተግበሪያዎች" : "29. Mobile Apps Suite"}</span>
                        </div>
                        <p className="text-xs text-slate-400 leading-normal">
                          {isAmharic ? "የስልክ መተግበሪያዎች ለሳይት ሰራተኞችና ማናጀሮች" : "Field apps, QR scanners & mobile access hubs"}
                        </p>
                      </button>
                    )}

                    {hasAccess("launchReadiness") && (
                      <button
                        onClick={() => { navigateToTab("launchReadiness"); setShowModulesMenu(false); }}
                        className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between group ${
                          activeTab === "launchReadiness" ? "bg-orange-950/40 border-orange-500 shadow-md shadow-orange-900/20" : "bg-slate-850/60 hover:bg-slate-800 border-slate-800 hover:border-slate-700"
                        }`}
                      >
                        <div className="flex items-center space-x-3 mb-2">
                          <div className="p-2 bg-orange-500/10 text-orange-400 rounded-lg group-hover:scale-110 transition-transform">
                            <Rocket size={18} />
                          </div>
                          <span className="font-extrabold text-sm text-white">{isAmharic ? "30. ማስጀመሪያ ዝግጁነት" : "30. Launch Readiness"}</span>
                        </div>
                        <p className="text-xs text-slate-400 leading-normal">
                          {isAmharic ? "የሲስተም ዝግጁነትና የቀጥታ ስራ ማስጀመሪያ መፈተሻ" : "Deployment checks, production readiness & system diagnostics"}
                        </p>
                      </button>
                    )}

                  </div>
                </div>

              </div>

              {/* Modal Footer */}
              <div className="p-4 border-t border-slate-800 bg-slate-950 flex justify-between items-center text-xs text-slate-400">
                <span>Digital Construction ERP v4.0 - All Modules Enabled</span>
                <button
                  onClick={() => setShowModulesMenu(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl font-bold transition-colors cursor-pointer"
                >
                  {isAmharic ? "ዝጋ" : "Close"}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <OfflineIndicator isAmharic={isAmharic} />

      {exitHint && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[9999] bg-slate-900/95 text-white text-xs sm:text-sm font-semibold px-4 py-2 rounded-full shadow-lg border border-slate-700/80 pointer-events-none whitespace-nowrap"
        >
          {isAmharic ? "ለመውጣት እንደገና 'ተመለስ' ይጫኑ" : "Press back again to exit"}
        </div>
      )}

    </div>
  );
}

import { RegisteredSite, UserRole } from "../types";

export const PROJECT_REGISTER_ALLOWED_ROLES: readonly UserRole[] = [
  UserRole.SUPER_ADMIN,
  UserRole.DIRECTOR,
  UserRole.HEAD_OFFICE,
];

/**
 * Checks whether the given role can register/manage master projects
 * (Super Admin, Director, and Head Office).
 */
export function canRegisterProject(role: UserRole | string | null | undefined): boolean {
  const clean = String(role || "").trim().toLowerCase();
  if (!clean) return false;
  return (
    clean === UserRole.SUPER_ADMIN.toLowerCase() ||
    clean === UserRole.DIRECTOR.toLowerCase() ||
    clean === UserRole.HEAD_OFFICE.toLowerCase() ||
    clean === "directory" ||
    clean === "admin" ||
    clean === "head_office"
  );
}

/**
 * Checks whether the given role can register site records inside
 * SiteRegistrationAndActivity (preserves Supervisor access alongside
 * Super Admin, Director, and Head Office).
 */
export function canRegisterSiteRecord(role: UserRole | string | null | undefined): boolean {
  const clean = String(role || "").trim().toLowerCase();
  if (!clean) return false;
  return canRegisterProject(clean) || clean === UserRole.SUPERVISOR.toLowerCase();
}

export interface QuickProjectInput {
  projectName: string;
  clientName?: string;
  contractorName?: string;
  region?: string;
  cityWoreda?: string;
  buildingsCount?: number;
  floorsCount?: number;
  zonesPerFloor?: number;
  siteManager?: string;
  supervisor?: string;
  status?: RegisteredSite["status"];
}

export function buildRegisteredSiteFromInput(input: QuickProjectInput): RegisteredSite {
  const projectName = String(input.projectName || "").trim();
  if (!projectName) {
    throw new Error("Project name is required. / የፕሮጀክት ስም መሞላት አለበት።");
  }

  const clampInt = (value: number | undefined, fallback: number, min: number, max: number) => {
    const parsed = Math.floor(Number(value));
    if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
    return Math.min(max, Math.max(min, parsed));
  };

  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  const id = `SITE-${Date.now()}-${rand}`;
  const today = new Date().toISOString().split("T")[0];

  return {
    id,
    projectName,
    clientName: String(input.clientName || "").trim() || "Owner / Internal",
    contractorName: String(input.contractorName || "").trim() || "Internal Construction",
    region: String(input.region || "").trim() || "Addis Ababa",
    cityWoreda: String(input.cityWoreda || "").trim() || "Addis Ababa",
    gpsLocation: "",
    googleMapsCoords: "",
    startDate: today,
    plannedCompletionDate: "",
    buildingsCount: clampInt(input.buildingsCount, 1, 1, 20),
    floorsCount: clampInt(input.floorsCount, 5, 1, 30),
    zonesPerFloor: clampInt(input.zonesPerFloor, 2, 1, 10),
    siteManager: String(input.siteManager || "").trim() || "Project Manager",
    supervisor: String(input.supervisor || "").trim() || "Site Supervisor",
    teamLeaders: [],
    gangChiefs: [],
    timeKeepers: [],
    status: input.status || "Active",
    documents: [],
  };
}

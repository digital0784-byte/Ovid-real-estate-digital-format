import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  buildRegisteredSiteFromInput,
  canRegisterProject,
  canRegisterSiteRecord,
  PROJECT_REGISTER_ALLOWED_ROLES,
} from "../services/projectRegistrationService";
import { UserRole } from "../types";

describe("Project registration permissions for Super Admin and Director", () => {
  it("allows Super Admin, Director, and Head Office to register projects", () => {
    expect(PROJECT_REGISTER_ALLOWED_ROLES).toContain(UserRole.SUPER_ADMIN);
    expect(PROJECT_REGISTER_ALLOWED_ROLES).toContain(UserRole.DIRECTOR);
    expect(PROJECT_REGISTER_ALLOWED_ROLES).toContain(UserRole.HEAD_OFFICE);

    expect(canRegisterProject(UserRole.SUPER_ADMIN)).toBe(true);
    expect(canRegisterProject(UserRole.DIRECTOR)).toBe(true);
    expect(canRegisterProject(UserRole.HEAD_OFFICE)).toBe(true);
    expect(canRegisterProject("Directory")).toBe(true);
  });

  it("denies project registration for unauthorized roles", () => {
    expect(canRegisterProject(UserRole.SITE_ENGINEER)).toBe(false);
    expect(canRegisterProject(UserRole.SUPERVISOR)).toBe(false);
    expect(canRegisterProject(UserRole.QR_CODE_SCANNER)).toBe(false);
    expect(canRegisterProject(UserRole.WAREHOUSE_MANAGER)).toBe(false);
    expect(canRegisterProject(UserRole.FINANCE_MANAGER)).toBe(false);
    expect(canRegisterProject(UserRole.EMPLOYEE)).toBe(false);
    expect(canRegisterProject("")).toBe(false);
    expect(canRegisterProject(undefined)).toBe(false);
  });

  it("keeps Supervisor allowed in SiteRegistrationAndActivity alongside Super Admin, Director, and Head Office", () => {
    expect(canRegisterSiteRecord(UserRole.SUPER_ADMIN)).toBe(true);
    expect(canRegisterSiteRecord(UserRole.DIRECTOR)).toBe(true);
    expect(canRegisterSiteRecord(UserRole.HEAD_OFFICE)).toBe(true);
    expect(canRegisterSiteRecord(UserRole.SUPERVISOR)).toBe(true);
    expect(canRegisterSiteRecord(UserRole.QR_CODE_SCANNER)).toBe(false);
    expect(canRegisterSiteRecord(UserRole.EMPLOYEE)).toBe(false);
  });

  it("builds a validated RegisteredSite record and rejects empty project names", () => {
    expect(() => buildRegisteredSiteFromInput({ projectName: "   " })).toThrow(
      /project name/i
    );

    const site = buildRegisteredSiteFromInput({
      projectName: "  Bole Tower Phase 2  ",
      clientName: "Ovid Real Estate",
      region: "Addis Ababa",
      cityWoreda: "Bole Woreda 03",
      buildingsCount: 50, // clamped to 20
      floorsCount: 0, // default 5
      zonesPerFloor: 15, // clamped to 10
    });

    expect(site.id).toMatch(/^SITE-/);
    expect(site.projectName).toBe("Bole Tower Phase 2");
    expect(site.clientName).toBe("Ovid Real Estate");
    expect(site.buildingsCount).toBe(20);
    expect(site.floorsCount).toBe(5);
    expect(site.zonesPerFloor).toBe(10);
    expect(site.status).toBe("Active");
  });

  it("grants isDirectorOrAdmin() write access on projects, sites, registeredSites, and registeredProjects in firestore.rules", () => {
    const rules = fs.readFileSync(
      path.resolve(process.cwd(), "firestore.rules"),
      "utf-8"
    );

    for (const col of [
      "match /projects/{projectId}",
      "match /sites/{siteId}",
      "match /registeredSites/{siteId}",
      "match /registeredProjects/{projectId}",
    ]) {
      const idx = rules.indexOf(col);
      expect(idx, `Missing ${col} in firestore.rules`).toBeGreaterThan(-1);
      const block = rules.slice(idx, idx + 300);
      expect(block).toContain("isDirectorOrAdmin()");
    }
  });
});

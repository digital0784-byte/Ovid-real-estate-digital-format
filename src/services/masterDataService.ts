import {
  PanelMasterCatalogItem,
  AccessoryMasterCatalogItem,
  AccessoryCategoryType,
  MasterProjectRecord,
  MasterSiteStoreRecord,
  MasterStorageLocationRecord,
  RegisteredWarehouse,
  RegisteredSite,
  PanelCategoryType,
  MasterManufacturerRecord,
  MasterPanelTypeRecord,
  MasterPanelDimensionRecord,
  StockTransactionRecord,
  StairPanelConfig
} from "../types";
import { DbService } from "./db";

// Local storage keys for resilient persistence
const STORAGE_CATALOG = "digital_construction_panel_catalog";
const STORAGE_PROJECTS = "digital_construction_master_projects";
const STORAGE_SITE_STORES = "digital_construction_master_site_stores";
const STORAGE_LOCATIONS = "digital_construction_master_locations";
const STORAGE_RECENT_SELECTIONS = "digital_construction_recent_master_selections";

// ============================================================================
// CENTRALIZED MANUFACTURERS & FORMWORK SYSTEMS CATALOG
// ============================================================================
export const INITIAL_MANUFACTURERS: MasterManufacturerRecord[] = [];

// ============================================================================
// CENTRALIZED PANEL TYPES CATALOG
// ============================================================================
export const INITIAL_PANEL_TYPES: MasterPanelTypeRecord[] = [];

// ============================================================================
// CENTRALIZED ALUMINUM FORMWORK MASTER CATALOG (EMPTY BY DEFAULT — USER MANAGED)
// ============================================================================
export const INITIAL_PANEL_CATALOG: PanelMasterCatalogItem[] = [];

export const INITIAL_MASTER_PROJECTS: MasterProjectRecord[] = [];

export const INITIAL_MASTER_SITE_STORES: MasterSiteStoreRecord[] = [];

export const INITIAL_MASTER_LOCATIONS: MasterStorageLocationRecord[] = [];

// Helper: Calculate Levenshtein distance for fuzzy matching
function levenshteinDistance(a: string, b: string): number {
  const an = a ? a.length : 0;
  const bn = b ? b.length : 0;
  if (an === 0) return bn;
  if (bn === 0) return an;
  const matrix: number[][] = [];
  for (let i = 0; i <= bn; i++) matrix[i] = [i];
  for (let j = 0; j <= an; j++) matrix[0][j] = j;
  for (let i = 1; i <= bn; i++) {
    for (let j = 1; j <= an; j++) {
      if (b.charAt(i - 1) === a.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1, // substitution
          matrix[i][j - 1] + 1,     // insertion
          matrix[i - 1][j] + 1      // deletion
        );
      }
    }
  }
  return matrix[bn][an];
}

// ============================================================================
// CENTRALIZED ACCESSORIES MASTER CATALOG (EMPTY BY DEFAULT — USER MANAGED)
// ============================================================================
export const INITIAL_ACCESSORY_CATALOG: AccessoryMasterCatalogItem[] = [];

// Master Data Service Implementation
export class MasterDataService {
  // --- 1. GLOBAL ALUMINUM FORMWORK PANEL MASTER CATALOG ---

  static async getPanelCatalog(filters?: {
    category?: string;
    manufacturer?: string;
    searchTerm?: string;
    activeOnly?: boolean;
  }): Promise<PanelMasterCatalogItem[]> {
    try {
      const items = await DbService.fetchCollection<PanelMasterCatalogItem>(
        "panelMasterCatalog",
        INITIAL_PANEL_CATALOG
      );

      return items.filter(item => {
        if (filters?.activeOnly && item.isActive === false) return false;
        if (filters?.category && filters.category !== "ALL" && item.panelCategory !== filters.category) return false;
        if (filters?.manufacturer && filters.manufacturer !== "ALL" && item.manufacturer !== filters.manufacturer) return false;
        if (filters?.searchTerm && filters.searchTerm.trim()) {
          const q = filters.searchTerm.toLowerCase().trim();
          const matchCode = (item.panelCode || "").toLowerCase().includes(q);
          const matchType = (item.panelType || "").toLowerCase().includes(q);
          const matchCat = (item.panelCategory || "").toLowerCase().includes(q);
          const matchMfr = (item.manufacturer || "").toLowerCase().includes(q);
          const matchDim = (item.standardDimension || "").toLowerCase().includes(q);
          if (!matchCode && !matchType && !matchCat && !matchMfr && !matchDim) return false;
        }
        return true;
      });
    } catch (e) {
      console.warn("[MasterDataService.getPanelCatalog] Falling back to initial catalog", e);
      return [];
    }
  }

  static async addOrUpdateCatalogItem(item: PanelMasterCatalogItem): Promise<void> {
    const enriched: PanelMasterCatalogItem = {
      ...item,
      updatedAt: new Date().toISOString()
    };
    await DbService.writeDocument<PanelMasterCatalogItem>(
      "panelMasterCatalog",
      enriched,
      INITIAL_PANEL_CATALOG
    );
  }

  // Cascading Selection Level 1: Get distinct Panel Types
  static async getAvailablePanelTypes(filters?: {
    category?: string;
    manufacturer?: string;
    searchTerm?: string;
  }): Promise<string[]> {
    const catalog = await this.getPanelCatalog({ ...filters, activeOnly: true });
    const types = Array.from(new Set(catalog.map(c => c.panelType).filter(Boolean)));
    return types.sort();
  }

  // Cascading Selection Level 2: Get standard dimensions for a selected Panel Type
  static async getDimensionsForPanelType(panelTypeName: string): Promise<Array<{
    standardDimension: string;
    length: number;
    width: number;
    thickness: number;
    unit: "mm" | "m";
    isVerifiedStandard: boolean;
  }>> {
    if (!panelTypeName) return [];
    const catalog = await this.getPanelCatalog({ activeOnly: true });
    const matches = catalog.filter(c => c.panelType.toLowerCase() === panelTypeName.toLowerCase());

    const dimMap = new Map<string, {
      standardDimension: string;
      length: number;
      width: number;
      thickness: number;
      unit: "mm" | "m";
      isVerifiedStandard: boolean;
    }>();

    for (const m of matches) {
      const key = `${m.width}x${m.length}x${m.thickness}${m.unit}`;
      if (!dimMap.has(key)) {
        dimMap.set(key, {
          standardDimension: m.standardDimension || `${m.width} × ${m.length} ${m.unit}`,
          length: m.length,
          width: m.width,
          thickness: m.thickness || 65,
          unit: (m.unit as "mm" | "m") || "mm",
          isVerifiedStandard: !!m.isVerifiedStandard
        });
      }
    }

    return Array.from(dimMap.values()).sort((a, b) => b.width - a.width || b.length - a.length);
  }

  // Cascading Selection Level 3: Get corresponding Panel Code for Panel Type + Dimension
  static async getCodesForTypeAndDimension(
    panelTypeName: string,
    width: number,
    length: number
  ): Promise<Array<{
    panelCode: string;
    catalogId: string;
    manufacturer: string;
    weightKg?: number;
    description: string;
    category: string;
  }>> {
    const catalog = await this.getPanelCatalog({ activeOnly: true });
    const matches = catalog.filter(
      c =>
        c.panelType.toLowerCase() === panelTypeName.toLowerCase() &&
        Number(c.width) === Number(width) &&
        Number(c.length) === Number(length)
    );

    return matches.map(m => ({
      panelCode: m.panelCode,
      catalogId: m.id,
      manufacturer: m.manufacturer,
      weightKg: m.weightKg,
      description: m.description,
      category: m.panelCategory
    }));
  }

  // --- 1.1 EXACT CASCADING HIERARCHICAL METHODS (PROMPT 2 & 3) ---

  // Level 1: Get Categories
  static async getCategories(): Promise<string[]> {
    const catalog = await this.getPanelCatalog({ activeOnly: true });
    const set = new Set<string>();
    catalog.forEach(c => {
      if (c.panelCategory) set.add(c.panelCategory);
    });
    return Array.from(set).sort();
  }

  // Level 2: Get Panel Types for Category
  static async getPanelTypesForCategory(category: string): Promise<string[]> {
    const catalog = await this.getPanelCatalog({ activeOnly: true });
    const set = new Set<string>();
    catalog.filter(c => !category || category === "ALL" || c.panelCategory === category).forEach(c => {
      if (c.panelType) set.add(c.panelType);
    });
    return Array.from(set).sort();
  }

  // Level 3: Get Panel Names for Category & Panel Type
  static async getPanelNamesForType(category: string, panelType: string): Promise<string[]> {
    const catalog = await this.getPanelCatalog({ activeOnly: true });
    const set = new Set<string>();
    catalog
      .filter(c => (!category || category === "ALL" || c.panelCategory === category) &&
                   (!panelType || panelType === "ALL" || c.panelType === panelType))
      .forEach(c => {
        if (c.panelName) set.add(c.panelName);
      });
    if (set.size === 0 && panelType && panelType !== "ALL") {
      set.add(`${panelType} Standard`);
    }
    return Array.from(set).sort();
  }

  // Level 4: Get Manufacturers and Formwork Systems for selected Panel
  static async getManufacturersForPanel(
    category: string,
    panelType: string,
    panelName?: string
  ): Promise<Array<{ manufacturer: string; formworkSystem?: string }>> {
    const catalog = await this.getPanelCatalog({ activeOnly: true });
    const matches = catalog.filter(c => {
      if (category && category !== "ALL" && c.panelCategory !== category) return false;
      if (panelType && panelType !== "ALL" && c.panelType !== panelType) return false;
      if (panelName && panelName !== "ALL" && c.panelName && c.panelName !== panelName) return false;
      return true;
    });

    const mfrMap = new Map<string, { manufacturer: string; formworkSystem?: string }>();
    matches.forEach(m => {
      const key = `${m.manufacturer}||${m.formworkSystem || ""}`;
      if (!mfrMap.has(key)) {
        mfrMap.set(key, { manufacturer: m.manufacturer, formworkSystem: m.formworkSystem });
      }
    });

    return Array.from(mfrMap.values());
  }

  // Level 5: Get Dimensions for Selection
  static async getDimensionsForSelection(
    category: string,
    panelType: string,
    panelName?: string,
    manufacturer?: string,
    formworkSystem?: string
  ): Promise<Array<{
    standardDimension: string;
    length: number;
    width: number;
    thickness: number;
    height?: number;
    unit: string;
    weightKg?: number;
    isVerifiedStandard: boolean;
  }>> {
    const catalog = await this.getPanelCatalog({ activeOnly: true });
    const matches = catalog.filter(c => {
      if (category && category !== "ALL" && c.panelCategory !== category) return false;
      if (panelType && panelType !== "ALL" && c.panelType !== panelType) return false;
      if (panelName && panelName !== "ALL" && c.panelName && c.panelName !== panelName) return false;
      if (manufacturer && manufacturer !== "ALL" && c.manufacturer !== manufacturer) return false;
      if (formworkSystem && formworkSystem !== "ALL" && c.formworkSystem && c.formworkSystem !== formworkSystem) return false;
      return true;
    });

    const dimMap = new Map<string, {
      standardDimension: string;
      length: number;
      width: number;
      thickness: number;
      height?: number;
      unit: string;
      weightKg?: number;
      isVerifiedStandard: boolean;
    }>();

    matches.forEach(m => {
      const key = m.standardDimension || `${m.length} × ${m.width} × ${m.thickness} ${m.unit}`;
      if (!dimMap.has(key)) {
        dimMap.set(key, {
          standardDimension: key,
          length: m.length,
          width: m.width,
          thickness: m.thickness,
          height: m.height,
          unit: m.unit || "mm",
          weightKg: m.weightKg,
          isVerifiedStandard: !!m.isVerifiedStandard
        });
      }
    });

    return Array.from(dimMap.values()).sort((a, b) => b.width - a.width || b.length - a.length);
  }

  // Level 6: Get Panel Codes and Complete Master Records
  static async getCodesForSelection(
    category: string,
    panelType: string,
    panelName?: string,
    manufacturer?: string,
    dimensionStr?: string,
    formworkSystem?: string
  ): Promise<PanelMasterCatalogItem[]> {
    const catalog = await this.getPanelCatalog({ activeOnly: true });
    return catalog.filter(c => {
      if (category && category !== "ALL" && c.panelCategory !== category) return false;
      if (panelType && panelType !== "ALL" && c.panelType !== panelType) return false;
      if (panelName && panelName !== "ALL" && c.panelName && c.panelName !== panelName) return false;
      if (manufacturer && manufacturer !== "ALL" && c.manufacturer !== manufacturer) return false;
      if (formworkSystem && formworkSystem !== "ALL" && c.formworkSystem && c.formworkSystem !== formworkSystem) return false;
      if (dimensionStr && dimensionStr !== "ALL" && c.standardDimension !== dimensionStr) return false;
      return true;
    });
  }

  // Level 7: Get Compatible Accessories based on panelCode, panelType, and manufacturer
  static async getCompatibleAccessoriesForPanel(
    panelCode: string,
    panelType?: string,
    manufacturer?: string
  ): Promise<AccessoryMasterCatalogItem[]> {
    const accCatalog = await this.getAccessoryCatalog({ activeOnly: true });
    const panelCatalog = await this.getPanelCatalog();
    const panel = panelCatalog.find(p => p.panelCode === panelCode);

    if (panel && panel.compatibleAccessories && panel.compatibleAccessories.length > 0) {
      const explicitCodes = new Set(panel.compatibleAccessories.map(c => c.toUpperCase().trim()));
      const matches = accCatalog.filter(a => explicitCodes.has(a.accessoryCode.toUpperCase().trim()));
      if (matches.length > 0) return matches;
    }

    return this.getCompatibleAccessories(panelType || (panel ? panel.panelType : ""), panelCode);
  }

  // --- 1.1.2 MASTER DATA MANAGEMENT & DUPLICATE CHECKS (PROMPT 12 & 13) ---
  static async checkDuplicatePanelCode(
    panelCode: string,
    manufacturer: string,
    formworkSystem?: string,
    excludeId?: string
  ): Promise<boolean> {
    const catalog = await this.getPanelCatalog();
    const targetCode = panelCode.trim().toUpperCase();
    const targetMfr = manufacturer.trim().toLowerCase();
    const targetSys = (formworkSystem || "").trim().toLowerCase();

    return catalog.some(item => {
      if (excludeId && item.id === excludeId) return false;
      const matchCode = item.panelCode.trim().toUpperCase() === targetCode;
      const matchMfr = item.manufacturer.trim().toLowerCase() === targetMfr;
      const matchSys = !targetSys || !item.formworkSystem || item.formworkSystem.trim().toLowerCase() === targetSys;
      return matchCode && matchMfr && matchSys;
    });
  }

  static async findSimilarPanels(
    panelType: string,
    length: number,
    width: number,
    manufacturer?: string
  ): Promise<PanelMasterCatalogItem[]> {
    const catalog = await this.getPanelCatalog();
    return catalog.filter(item => {
      const typeMatch = item.panelType.toLowerCase() === panelType.toLowerCase();
      const lengthMatch = Math.abs(item.length - length) <= 100;
      const widthMatch = Math.abs(item.width - width) <= 50;
      const mfrMatch = !manufacturer || item.manufacturer.toLowerCase() === manufacturer.toLowerCase();
      return typeMatch && lengthMatch && widthMatch && mfrMatch;
    });
  }

  static async addPanelType(name: string, category: string, description?: string): Promise<void> {
    const newType: MasterPanelTypeRecord = {
      id: `PT-CUSTOM-${Date.now().toString().slice(-6)}`,
      name: name.trim(),
      category: category.trim(),
      description: description?.trim() || `Configurable panel type for ${name.trim()}`,
      isActive: true,
      createdAt: new Date().toISOString()
    };
    await DbService.writeDocument<MasterPanelTypeRecord>("panelTypes", newType, INITIAL_PANEL_TYPES);
  }

  static async addManufacturer(name: string, formworkSystems: string[], country = "Global", contactInfo?: string): Promise<void> {
    const newMfr: MasterManufacturerRecord = {
      id: `MFR-${name.replace(/[^A-Za-z0-9]/g, "-").toUpperCase()}-${Date.now().toString().slice(-4)}`,
      name: name.trim(),
      formworkSystems: formworkSystems.length ? formworkSystems : [`${name.trim()} Standard System`],
      country: country.trim(),
      contactInfo: contactInfo?.trim() || "",
      isActive: true,
      createdAt: new Date().toISOString()
    };
    await DbService.writeDocument<MasterManufacturerRecord>("manufacturers", newMfr, INITIAL_MANUFACTURERS);
  }

  static async addDimension(
    panelType: string,
    manufacturer: string,
    length: number,
    width: number,
    thickness: number,
    unit = "mm",
    formworkSystem?: string
  ): Promise<void> {
    const newDim: MasterPanelDimensionRecord = {
      id: `DIM-${Date.now().toString().slice(-6)}`,
      panelType,
      manufacturer,
      formworkSystem,
      length,
      width,
      thickness,
      unit,
      formatted: `${length} × ${width} × ${thickness} ${unit}`,
      isActive: true
    };
    await DbService.writeDocument<MasterPanelDimensionRecord>("panelDimensions", newDim, []);
  }

  // Transaction-based inventory recording (Prompt 14)
  static async recordStockTransaction(tx: StockTransactionRecord): Promise<void> {
    const fullTx: StockTransactionRecord = {
      ...tx,
      id: tx.id || `TX-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: tx.timestamp || new Date().toISOString()
    };
    await DbService.writeDocument<StockTransactionRecord>("stockTransactions", fullTx, []);
    try {
      await DbService.addAuditLog({
        id: `LOG-TX-${Date.now().toString().slice(-6)}`,
        action: `Inventory ${tx.transactionType}: ${tx.panelCode}`,
        userId: tx.performedBy || "System User",
        userName: tx.performedBy || "System User",
        userRole: (tx.performedByRole as any) || "Warehouse Manager",
        timestamp: new Date().toISOString(),
        details: `${tx.transactionType} ${tx.quantity} units of ${tx.panelCode} (${tx.panelType}) at ${tx.warehouseName || tx.fromLocation} -> ${tx.toLocation}.`,
        severity: tx.transactionType === "DAMAGE" ? "Warning" : "Info",
        category: "Material / Store"
      });
    } catch (e) {
      console.warn("Audit log notice:", e);
    }
  }

  static async getStockTransactions(filters?: {
    panelCode?: string;
    warehouseId?: string;
    transactionType?: string;
  }): Promise<StockTransactionRecord[]> {
    const all = await DbService.fetchCollection<StockTransactionRecord>("stockTransactions", []);
    return all.filter(t => {
      if (filters?.panelCode && t.panelCode !== filters.panelCode) return false;
      if (filters?.warehouseId && t.warehouseId !== filters.warehouseId) return false;
      if (filters?.transactionType && t.transactionType !== filters.transactionType) return false;
      return true;
    });
  }

  // --- 1.2 CENTRALIZED ACCESSORIES MASTER CATALOG ---

  static async getAccessoryCatalog(filters?: {
    category?: string;
    manufacturer?: string;
    searchTerm?: string;
    activeOnly?: boolean;
  }): Promise<AccessoryMasterCatalogItem[]> {
    try {
      const items = await DbService.fetchCollection<AccessoryMasterCatalogItem>(
        "accessoryMasterCatalog",
        INITIAL_ACCESSORY_CATALOG
      );

      return items.filter(item => {
        if (filters?.activeOnly && item.isActive === false) return false;
        if (filters?.category && filters.category !== "ALL" && item.accessoryCategory !== filters.category) return false;
        if (filters?.manufacturer && filters.manufacturer !== "ALL" && item.manufacturer !== filters.manufacturer) return false;
        if (filters?.searchTerm && filters.searchTerm.trim()) {
          const q = filters.searchTerm.toLowerCase().trim();
          const matchName = (item.accessoryName || "").toLowerCase().includes(q);
          const matchCode = (item.accessoryCode || "").toLowerCase().includes(q);
          const matchType = (item.accessoryType || "").toLowerCase().includes(q);
          const matchCat = (item.accessoryCategory || "").toLowerCase().includes(q);
          const matchDim = (item.standardDimension || "").toLowerCase().includes(q);
          const matchMfr = (item.manufacturer || "").toLowerCase().includes(q);
          if (!matchName && !matchCode && !matchType && !matchCat && !matchDim && !matchMfr) return false;
        }
        return true;
      });
    } catch (e) {
      console.warn("[MasterDataService.getAccessoryCatalog] Falling back to initial catalog", e);
      return [];
    }
  }

  static async saveAccessoryItem(item: AccessoryMasterCatalogItem): Promise<void> {
    const enriched: AccessoryMasterCatalogItem = {
      ...item,
      updatedAt: new Date().toISOString()
    };
    await DbService.writeDocument<AccessoryMasterCatalogItem>(
      "accessoryMasterCatalog",
      enriched,
      INITIAL_ACCESSORY_CATALOG
    );
  }

  static async deleteAccessoryItem(id: string): Promise<void> {
    try {
      await DbService.removeDocument<AccessoryMasterCatalogItem>(
        "accessoryMasterCatalog",
        id,
        INITIAL_ACCESSORY_CATALOG
      );
    } catch (e) {
      console.warn("[MasterDataService.deleteAccessoryItem] Error deleting:", e);
    }
  }

  /**
   * Panel -> Accessory Compatibility Filter:
   * When user selects Panel Type (e.g. Wall Panel, WP-600-2400),
   * automatically display compatible accessories.
   * If showAll is true, returns all active accessories.
   */
  static async getCompatibleAccessories(
    panelTypeName: string,
    panelCode?: string,
    showAll = false
  ): Promise<AccessoryMasterCatalogItem[]> {
    const catalog = await this.getAccessoryCatalog({ activeOnly: true });
    if (showAll || !panelTypeName) {
      return catalog;
    }

    const normPanel = panelTypeName.toLowerCase().trim();

    return catalog.filter(acc => {
      // 1. Check panel types
      const types = (acc.compatiblePanelTypes || []).map(t => t.toLowerCase().trim());
      if (types.includes("all")) return true;

      const directTypeMatch = types.some(t => {
        return normPanel.includes(t) || t.includes(normPanel) || (normPanel.includes("wall") && t.includes("wall"));
      });

      if (!directTypeMatch) return false;

      // 2. Check panel code if specified
      if (panelCode && acc.compatiblePanelCodes && acc.compatiblePanelCodes.length > 0) {
        const codes = acc.compatiblePanelCodes.map(c => c.toUpperCase().trim());
        if (codes.includes("ALL")) return true;
        const normCode = panelCode.toUpperCase().trim();
        return codes.includes(normCode);
      }

      return true;
    });
  }

  /**
   * Cascading Selection:
   * Level 1 -> Distinct Accessory Names for the selected compatible set
   */
  static getDistinctAccessoryNames(compatibleItems: AccessoryMasterCatalogItem[]): string[] {
    const set = new Set<string>();
    for (const item of compatibleItems) {
      if (item.accessoryName) set.add(item.accessoryName);
    }
    return Array.from(set).sort();
  }

  /**
   * Level 2 -> Accessory Types for selected Accessory Name
   */
  static getAccessoryTypesForName(
    accessoryName: string,
    compatibleItems: AccessoryMasterCatalogItem[]
  ): string[] {
    const set = new Set<string>();
    for (const item of compatibleItems) {
      if (item.accessoryName.toLowerCase() === accessoryName.toLowerCase() && item.accessoryType) {
        set.add(item.accessoryType);
      }
    }
    return Array.from(set).sort();
  }

  /**
   * Level 3 -> Standard Dimensions for selected Accessory Name & Type
   */
  static getAccessoryDimensionsForNameAndType(
    accessoryName: string,
    accessoryType?: string,
    compatibleItems: AccessoryMasterCatalogItem[] = []
  ): string[] {
    const set = new Set<string>();
    for (const item of compatibleItems) {
      const matchName = item.accessoryName.toLowerCase() === accessoryName.toLowerCase();
      const matchType = !accessoryType || item.accessoryType.toLowerCase() === accessoryType.toLowerCase();
      if (matchName && matchType && item.standardDimension) {
        set.add(item.standardDimension);
      }
    }
    return Array.from(set);
  }

  /**
   * Level 4 -> Accessory Code & Complete Item for selected Name, Dimension, and Type
   */
  static getAccessoryCodesForSelection(
    accessoryName: string,
    dimension: string,
    accessoryType?: string,
    compatibleItems: AccessoryMasterCatalogItem[] = []
  ): AccessoryMasterCatalogItem[] {
    return compatibleItems.filter(item => {
      const matchName = item.accessoryName.toLowerCase() === accessoryName.toLowerCase();
      const matchDim = (item.standardDimension || "").toLowerCase() === (dimension || "").toLowerCase();
      const matchType = !accessoryType || item.accessoryType.toLowerCase() === accessoryType.toLowerCase();
      return matchName && matchDim && matchType;
    });
  }

  static getAccessoryBySelection(
    accessoryName: string,
    dimension: string,
    code?: string,
    compatibleItems: AccessoryMasterCatalogItem[] = []
  ): AccessoryMasterCatalogItem | undefined {
    return compatibleItems.find(item => {
      const matchName = item.accessoryName.toLowerCase() === accessoryName.toLowerCase();
      const matchDim = (item.standardDimension || "").toLowerCase() === (dimension || "").toLowerCase();
      const matchCode = !code || item.accessoryCode.toLowerCase() === code.toLowerCase();
      return matchName && matchDim && matchCode;
    });
  }

  // --- 2. MASTER PROJECTS & SITES ---

  static async getMasterProjects(): Promise<MasterProjectRecord[]> {
    return DbService.fetchCollection<MasterProjectRecord>(
      "registeredProjects",
      INITIAL_MASTER_PROJECTS
    );
  }

  static async getSitesForProject(projectIdOrName: string): Promise<RegisteredSite[]> {
    const allSites = await DbService.getRegisteredSites();
    if (!projectIdOrName || projectIdOrName === "ALL") return allSites;

    const lowerTarget = projectIdOrName.toLowerCase();
    return allSites.filter(s => {
      return (
        s.id.toLowerCase() === lowerTarget ||
        s.projectName.toLowerCase() === lowerTarget ||
        s.projectName.toLowerCase().includes(lowerTarget)
      );
    });
  }

  // --- WAREHOUSES MASTER DATA ---
  static async getWarehouses(): Promise<RegisteredWarehouse[]> {
    return DbService.getWarehouses();
  }

  // --- 3. MASTER SITE STORES ---

  static async getSiteStoresForSite(siteIdOrName: string): Promise<MasterSiteStoreRecord[]> {
    const allStores = await DbService.fetchCollection<MasterSiteStoreRecord>(
      "siteStores",
      INITIAL_MASTER_SITE_STORES
    );
    if (!siteIdOrName || siteIdOrName === "ALL") return allStores;

    const lowerTarget = siteIdOrName.toLowerCase();
    return allStores.filter(store => {
      return (
        store.siteId.toLowerCase() === lowerTarget ||
        store.siteName.toLowerCase() === lowerTarget ||
        store.siteName.toLowerCase().includes(lowerTarget) ||
        store.projectId.toLowerCase() === lowerTarget ||
        store.projectName.toLowerCase().includes(lowerTarget)
      );
    });
  }

  static async addSiteStore(store: MasterSiteStoreRecord): Promise<void> {
    await DbService.writeDocument<MasterSiteStoreRecord>(
      "siteStores",
      store,
      INITIAL_MASTER_SITE_STORES
    );
  }

  // --- 4. MASTER STORAGE LOCATIONS & SIMILARITY CHECK ---

  static async getStorageLocations(targetWarehouseOrStoreId?: string): Promise<MasterStorageLocationRecord[]> {
    const allLocations = await DbService.fetchCollection<MasterStorageLocationRecord>(
      "storageLocations",
      INITIAL_MASTER_LOCATIONS
    );

    if (!targetWarehouseOrStoreId || targetWarehouseOrStoreId === "ALL") {
      return allLocations;
    }

    const lower = targetWarehouseOrStoreId.toLowerCase();
    return allLocations.filter(loc => {
      return (
        (loc.warehouseId && loc.warehouseId.toLowerCase() === lower) ||
        (loc.warehouseName && loc.warehouseName.toLowerCase().includes(lower)) ||
        (loc.siteStoreId && loc.siteStoreId.toLowerCase() === lower) ||
        (loc.siteStoreName && loc.siteStoreName.toLowerCase().includes(lower))
      );
    });
  }

  static async saveStorageLocation(location: MasterStorageLocationRecord): Promise<void> {
    await DbService.writeDocument<MasterStorageLocationRecord>(
      "storageLocations",
      location,
      INITIAL_MASTER_LOCATIONS
    );
  }

  /**
   * Similarity Engine for duplicate location prevention:
   * When user enters a new location e.g. "Warehouse A — Section B — Rack 03",
   * checks existing locations like "Warehouse A — Section B — Rack 02"
   * and flags similar entries to avoid accidental duplicates.
   */
  static async findSimilarLocations(
    newLoc: {
      warehouseId?: string;
      warehouseName?: string;
      siteStoreId?: string;
      section: string;
      rack?: string;
      row?: string;
      bay?: string;
      stack?: string;
      bin?: string;
    },
    thresholdDistance = 4
  ): Promise<Array<{ location: MasterStorageLocationRecord; distance: number; reason: string }>> {
    const existing = await this.getStorageLocations(newLoc.warehouseId || newLoc.siteStoreId);
    const newFormatted = [
      newLoc.section,
      newLoc.rack ? `Rack ${newLoc.rack.replace(/^rack\s*/i, "")}` : "",
      newLoc.bay ? `Bay ${newLoc.bay.replace(/^bay\s*/i, "")}` : "",
      newLoc.row ? `Row ${newLoc.row.replace(/^row\s*/i, "")}` : "",
      newLoc.bin ? `Bin ${newLoc.bin.replace(/^bin\s*/i, "")}` : ""
    ].filter(Boolean).join(" — ").toLowerCase();

    const matches: Array<{ location: MasterStorageLocationRecord; distance: number; reason: string }> = [];

    for (const ex of existing) {
      const exFormatted = (ex.formattedLocation || "").toLowerCase();
      
      // Exact match
      if (exFormatted === newFormatted) {
        matches.push({
          location: ex,
          distance: 0,
          reason: "Exact duplicate found"
        });
        continue;
      }

      // Check section and rack alignment
      const sameSection = ex.section.toLowerCase().trim() === newLoc.section.toLowerCase().trim();
      const dist = levenshteinDistance(exFormatted, newFormatted);

      if (sameSection && dist <= thresholdDistance) {
        matches.push({
          location: ex,
          distance: dist,
          reason: `Similar section/rack structure in same facility (Distance: ${dist})`
        });
      } else if (dist <= 3) {
        matches.push({
          location: ex,
          distance: dist,
          reason: `High string similarity (Distance: ${dist})`
        });
      }
    }

    return matches.sort((a, b) => a.distance - b.distance);
  }

  // --- 5. RECENT SELECTIONS PERSISTENCE ---

  static recordRecentSelection(categoryKey: string, value: string): void {
    if (typeof window === "undefined" || !value) return;
    try {
      const raw = localStorage.getItem(STORAGE_RECENT_SELECTIONS);
      const dict: Record<string, string[]> = raw ? JSON.parse(raw) : {};
      const currentList = dict[categoryKey] || [];
      const updated = [value, ...currentList.filter(v => v !== value)].slice(0, 10);
      dict[categoryKey] = updated;
      localStorage.setItem(STORAGE_RECENT_SELECTIONS, JSON.stringify(dict));
    } catch (e) {
      console.warn("Error recording recent selection:", e);
    }
  }

  static getRecentSelections(categoryKey: string): string[] {
    if (typeof window === "undefined") return [];
    try {
      const raw = localStorage.getItem(STORAGE_RECENT_SELECTIONS);
      if (!raw) return [];
      const dict: Record<string, string[]> = JSON.parse(raw);
      return dict[categoryKey] || [];
    } catch (e) {
      return [];
    }
  }
}

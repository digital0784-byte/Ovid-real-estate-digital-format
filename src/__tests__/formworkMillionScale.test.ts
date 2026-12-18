import { describe, it, expect, beforeEach } from 'vitest';
import {
  buildPanelAndMovementLog,
  generateCollisionSafePanelId,
} from '../services/panelScanRegistrationService';
import {
  capOfflineCacheList,
  DbService,
  MAX_FORMWORK_REALTIME_LIMIT,
  MAX_OFFLINE_CACHE_ITEMS,
} from '../services/db';
import { AluminumFormworkPanel, PanelStatus, PanelType } from '../types';

const makePanel = (idx: number, overrides: Partial<AluminumFormworkPanel> = {}): AluminumFormworkPanel => ({
  id: `AFP-TEST-${idx}`,
  serialNumber: `SN-MILLION-${idx}`,
  bundleNumber: `BDL-${idx % 20}`,
  size: '600x2400 mm',
  type: idx % 2 === 0 ? PanelType.WALL : PanelType.SLAB,
  quantity: 1,
  location: idx % 3 === 0 ? 'Bole Site' : 'Saris Site',
  zone: 'Zone A',
  status:
    idx % 5 === 0
      ? PanelStatus.MISSING
      : idx % 4 === 0
        ? PanelStatus.DAMAGED
        : idx % 2 === 0
          ? PanelStatus.IN_USE
          : PanelStatus.ACTIVE,
  usageCount: 0,
  castingCyclesCount: 0,
  remainingUsefulLifePercent: 100,
  maintenanceCount: 0,
  totalRepairCost: 0,
  createdAt: `2026-07-01T00:00:${String(idx % 60).padStart(2, '0')}Z`,
  ...overrides,
});

describe('1,000,000-Panel Database Scalability', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  describe('generateCollisionSafePanelId & unique ID strategy', () => {
    it('generates 2,000 unique Firestore-valid IDs without collisions', () => {
      const seen = new Set<string>();
      for (let i = 0; i < 2000; i++) {
        const id = generateCollisionSafePanelId(`SN-${i}`);
        expect(id).toMatch(/^[a-zA-Z0-9_-]{4,128}$/);
        expect(id.startsWith('AFP-')).toBe(true);
        expect(seen.has(id)).toBe(false);
        seen.add(id);
      }
      expect(seen.size).toBe(2000);
    });

    it('uses preferredId if unused and falls back to collision-safe ID when already taken', () => {
      const used = new Set(['AFP-MST-0001']);
      expect(generateCollisionSafePanelId('SN-1', 'afp-mst-0001')).toBe('AFP-MST-0001');
      const fallback = generateCollisionSafePanelId('SN-1', 'AFP-MST-0001', used);
      expect(fallback).not.toBe('AFP-MST-0001');
      expect(fallback.startsWith('AFP-')).toBe(true);
    });

    it('builds panels with globally unique IDs when idStrategy is "unique"', () => {
      const { panel } = buildPanelAndMovementLog({
        serialNumber: 'sn-unique-900',
        type: PanelType.WALL,
        location: 'Bole Site',
        building: 'Block A',
        zone: 'Zone A',
        currentUserName: 'Scanner Op',
        existingPanels: [makePanel(1)],
        lifeSettings: { defaultCycles: 200, perType: {} },
        idStrategy: 'unique',
      });
      expect(panel.id).not.toBe('AFP-1002');
      expect(panel.id).toMatch(/^AFP-[A-Z0-9_-]+$/);
    });
  });

  describe('capOfflineCacheList', () => {
    it('bounds large cached arrays to MAX_OFFLINE_CACHE_ITEMS to prevent localStorage overflow', () => {
      const oversized = Array.from({ length: 1500 }, (_, i) => makePanel(i));
      const capped = capOfflineCacheList(oversized);
      expect(capped.length).toBe(MAX_OFFLINE_CACHE_ITEMS);
      expect(MAX_OFFLINE_CACHE_ITEMS).toBe(500);
      expect(MAX_FORMWORK_REALTIME_LIMIT).toBe(100);
    });
  });

  describe('DbService scalable pagination, counts, and lookup', () => {
    it('paginates, filters, aggregates counts, and finds panels by serial or id', async () => {
      const sample = Array.from({ length: 35 }, (_, i) => makePanel(i + 1));
      localStorage.setItem('digital_construction_db_formworkPanels', JSON.stringify(sample));

      const page = await DbService.queryFormworkPanelsPage({
        pageSize: 15,
        typeFilter: PanelType.WALL,
      });
      expect(page.items.length).toBe(15);
      expect(page.items.every((p) => p.type === PanelType.WALL)).toBe(true);
      expect(page.hasMore).toBe(true);

      const searchPage = await DbService.queryFormworkPanelsPage({
        pageSize: 15,
        searchQuery: 'SN-MILLION-27',
      });
      expect(searchPage.items.map((p) => p.id)).toContain('AFP-TEST-27');

      const counts = await DbService.getFormworkPanelCounts();
      expect(counts.total).toBe(35);
      expect(counts.missing).toBe(sample.filter((p) => p.status === PanelStatus.MISSING).length);

      const bySerial = await DbService.findFormworkPanelBySerialOrId('sn-million-19');
      expect(bySerial?.id).toBe('AFP-TEST-19');

      const byId = await DbService.findFormworkPanelBySerialOrId('UNKNOWN', 'afp-test-22');
      expect(byId?.serialNumber).toBe('SN-MILLION-22');
    });
  });
});

import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, act, screen } from '@testing-library/react';
import {
  normalizeScannedPanelCode,
  extractPanelSpecsFromQr,
  findDuplicatePanel,
  buildPanelAndMovementLog,
  canRegisterFormworkByScan,
} from '../services/panelScanRegistrationService';
import { hasTabAccess } from '../config/navigationAccess';
import {
  createHardwareScannerStateMachine,
  useHardwareScanner,
} from '../hooks/useHardwareScanner';
import { AluminumFormworkPanel, PanelStatus, PanelType, UserRole } from '../types';

const makePanel = (overrides: Partial<AluminumFormworkPanel> = {}): AluminumFormworkPanel => ({
  id: 'AFP-1001',
  serialNumber: 'SN-WALL-001',
  bundleNumber: 'B-01',
  size: '1200x600 mm',
  type: PanelType.WALL,
  quantity: 1,
  location: 'Digital Bole Heights',
  zone: 'Floor 4 Zone A',
  status: PanelStatus.ACTIVE,
  usageCount: 0,
  castingCyclesCount: 0,
  remainingUsefulLifePercent: 100,
  maintenanceCount: 0,
  totalRepairCost: 0,
  createdAt: '2026-01-01T00:00:00.000Z',
  weight: 14.5,
  floor: 4,
  building: 'Block A',
  photo: 'https://example.com/panel.jpg',
  ...overrides,
});

describe('panelScanRegistrationService', () => {
  describe('normalizeScannedPanelCode', () => {
    it('trims and uppercases plain-text serials', () => {
      const result = normalizeScannedPanelCode('  sn-afp-9001 \n');
      expect(result.serialNumber).toBe('SN-AFP-9001');
      expect(result.idCandidate).toBe('SN-AFP-9001');
      expect(result.parsed).toBeNull();
    });

    it('extracts serialNumber, id, or code from JSON QR payloads and uppercases them', () => {
      const fromSerial = normalizeScannedPanelCode(
        JSON.stringify({ serialNumber: '  ov-wall-42 ', id: 'afp-1042', type: 'Wall Panel' })
      );
      expect(fromSerial.serialNumber).toBe('OV-WALL-42');
      expect(fromSerial.idCandidate).toBe('AFP-1042');
      expect(fromSerial.parsed).toEqual({
        serialNumber: '  ov-wall-42 ',
        id: 'afp-1042',
        type: 'Wall Panel',
      });

      const fromIdOnly = normalizeScannedPanelCode(JSON.stringify({ id: 'afp-2055' }));
      expect(fromIdOnly.serialNumber).toBe('AFP-2055');
      expect(fromIdOnly.idCandidate).toBe('AFP-2055');

      const fromCodeOnly = normalizeScannedPanelCode(JSON.stringify({ code: '  pnl-77b ' }));
      expect(fromCodeOnly.serialNumber).toBe('PNL-77B');
      expect(fromCodeOnly.idCandidate).toBe('PNL-77B');
    });

    it('handles empty input and malformed JSON safely', () => {
      expect(normalizeScannedPanelCode('   ')).toEqual({
        raw: '',
        serialNumber: '',
        idCandidate: '',
        parsed: null,
      });

      const malformed = normalizeScannedPanelCode('{bad-json-code');
      expect(malformed.serialNumber).toBe('{BAD-JSON-CODE');
      expect(malformed.parsed).toBeNull();
    });
  });

  describe('findDuplicatePanel', () => {
    const existing = [
      makePanel({ id: 'AFP-1001', serialNumber: 'SN-WALL-001' }),
      makePanel({ id: 'AFP-1002', serialNumber: 'SN-DECK-002' }),
    ];

    it('detects duplicates by serialNumber or id regardless of case', () => {
      expect(
        findDuplicatePanel(existing, normalizeScannedPanelCode('sn-wall-001'))?.id
      ).toBe('AFP-1001');

      expect(
        findDuplicatePanel(
          existing,
          normalizeScannedPanelCode(JSON.stringify({ id: 'afp-1002', serialNumber: 'other' }))
        )?.id
      ).toBe('AFP-1002');
    });

    it('returns undefined when no existing panel matches', () => {
      expect(
        findDuplicatePanel(existing, normalizeScannedPanelCode('SN-NEW-999'))
      ).toBeUndefined();
    });
  });

  describe('buildPanelAndMovementLog & role checks', () => {
    it('creates a new panel with zero cycles, 100% life, createdAt, and an initial movement log', () => {
      const { panel, log } = buildPanelAndMovementLog({
        serialNumber: 'sn-scan-101',
        type: PanelType.DECK,
        size: '900x600 mm',
        location: 'Bole Site',
        building: 'Tower B',
        floor: 2,
        zone: 'Zone C',
        bundleNumber: 'BND-12',
        status: PanelStatus.ACTIVE,
        currentUserName: 'Abebe Warehouse',
        movementNotes: 'Registered by scan',
        existingPanels: [makePanel()],
        lifeSettings: { defaultCycles: 200, perType: {} },
      });

      expect(panel.id).toBe('AFP-1002');
      expect(panel.serialNumber).toBe('SN-SCAN-101');
      expect(panel.castingCyclesCount).toBe(0);
      expect(panel.remainingUsefulLifePercent).toBe(100);
      expect(panel.createdAt).toBeTruthy();
      expect(log.panelId).toBe(panel.id);
      expect(log.movedBy).toBe('Abebe Warehouse');
      expect(log.notes).toBe('Registered by scan');
    });

    it('allows registration for Super Admin, Head Office, Warehouse Manager, Director, and QR Code Scanner', () => {
      expect(canRegisterFormworkByScan(UserRole.SUPER_ADMIN)).toBe(true);
      expect(canRegisterFormworkByScan(UserRole.HEAD_OFFICE)).toBe(true);
      expect(canRegisterFormworkByScan(UserRole.WAREHOUSE_MANAGER)).toBe(true);
      expect(canRegisterFormworkByScan(UserRole.DIRECTOR)).toBe(true);
      expect(canRegisterFormworkByScan(UserRole.QR_CODE_SCANNER)).toBe(true);
      expect(hasTabAccess(UserRole.QR_CODE_SCANNER, 'formworkManagement')).toBe(true);
      expect(hasTabAccess(UserRole.QR_CODE_SCANNER, 'panelTraceability')).toBe(true);
      expect(hasTabAccess(UserRole.QR_CODE_SCANNER, 'financeErp')).toBe(false);

      expect(canRegisterFormworkByScan(UserRole.SITE_ENGINEER)).toBe(false);
      expect(canRegisterFormworkByScan(UserRole.STORE_MANAGER)).toBe(false);
      expect(canRegisterFormworkByScan(UserRole.EMPLOYEE)).toBe(false);
    });
  });

  describe('extractPanelSpecsFromQr', () => {
    it('extracts panelName, type, size, weight, and bundle automatically from JSON QR payload', () => {
      const specs = extractPanelSpecsFromQr(
        JSON.stringify({
          serialNumber: 'sn-ext-440',
          panelName: 'External Wall Panel 600x2400 mm',
          panelType: 'Wall Panel',
          widthMm: 600,
          heightMm: 2400,
          weightKg: 28.5,
          bundleNumber: 'BDL-09',
        })
      );
      expect(specs.valid).toBe(true);
      expect(specs.serialNumber).toBe('SN-EXT-440');
      expect(specs.panelName).toBe('External Wall Panel 600x2400 mm');
      expect(specs.type).toBe(PanelType.WALL);
      expect(specs.size).toBe('600x2400 mm');
      expect(specs.weight).toBe(28.5);
      expect(specs.bundleNumber).toBe('BDL-09');
      expect(specs.source).toBe('json');
    });

    it('extracts specs automatically from Master Panel QR URL, delimited text, and structured panel codes', () => {
      const fixtureMaster = [
        {
          panelId: 'AFP-MST-0001',
          panelCode: 'WP-600x2400',
          panelName: 'Standard Wall Panel 600x2400 mm',
          panelType: 'Wall Panel',
          category: 'Wall Panel',
          description: 'Fixture wall panel for QR lookup test',
          manufacturer: 'Test Mfr',
          widthMm: 600,
          heightMm: 2400,
          thicknessMm: 65,
          areaM2: 1.44,
          weightKg: 28.5,
          material: 'Aluminum Alloy 6061-T6',
          surfaceFinish: 'Mill Finish',
          compatibleAccessories: 'Pins, Wedges',
          bundleQuantity: 10,
          bundleWeightKg: 285,
          barcode: '890123000001',
          serialNumber: 'SN-FIX-0001',
          status: 'Active',
          notes: '',
          qrCode: 'https://erp.construction.local/qr/panel/AFP-MST-0001',
        },
      ];

      const withoutFixture = extractPanelSpecsFromQr('https://erp.construction.local/qr/panel/AFP-MST-0001');
      expect(withoutFixture.valid).toBe(false);

      const masterSpecs = extractPanelSpecsFromQr(
        'https://erp.construction.local/qr/panel/AFP-MST-0001',
        fixtureMaster
      );
      expect(masterSpecs.valid).toBe(true);
      expect(masterSpecs.preferredId).toBe('AFP-MST-0001');
      expect(masterSpecs.panelName).toBe('Standard Wall Panel 600x2400 mm');
      expect(masterSpecs.type).toBe(PanelType.WALL);
      expect(masterSpecs.source).toBe('master_db');

      const delimitedSpecs = extractPanelSpecsFromQr(
        'serial=SN-SLB-77;name=Slab Deck Panel 600x1200;type=Slab Panel;size=600x1200 mm;weight=14.2'
      );
      expect(delimitedSpecs.valid).toBe(true);
      expect(delimitedSpecs.serialNumber).toBe('SN-SLB-77');
      expect(delimitedSpecs.panelName).toBe('Slab Deck Panel 600x1200');
      expect(delimitedSpecs.type).toBe(PanelType.SLAB);
      expect(delimitedSpecs.size).toBe('600x1200 mm');
      expect(delimitedSpecs.weight).toBe(14.2);

      const codeSpecs = extractPanelSpecsFromQr('SP-600x1200-012');
      expect(codeSpecs.valid).toBe(true);
      expect(codeSpecs.type).toBe(PanelType.SLAB);
      expect(codeSpecs.size).toBe('600x1200 mm');
      expect(codeSpecs.panelName).toContain('600x1200 mm');
      expect(codeSpecs.source).toBe('code_pattern');
    });

    it('rejects QR codes that lack panel type and name metadata', () => {
      const missingSpecs = extractPanelSpecsFromQr('RANDOM-TEXT-WITHOUT-SPECS');
      expect(missingSpecs.valid).toBe(false);
      expect(missingSpecs.reasonEn).toContain('panel type & name');
    });
  });
});

describe('useHardwareScanner & timing state machine', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-01T10:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('accepts fast key sequences (<50ms gap, >=4 chars) followed by Enter or Tab', () => {
    const onScan = vi.fn();
    const machine = createHardwareScannerStateMachine({
      onScan,
      terminator: 'Both',
      maxInterKeyGapMs: 50,
      minLength: 4,
    });

    const chars = ['A', 'F', 'P', '-', '9', '0', '1'];
    let t = 1000;
    for (const ch of chars) {
      machine.handleKey({ key: ch }, t);
      t += 12; // 12ms per character (typical HID scanner)
    }
    const result = machine.handleKey({ key: 'Enter', preventDefault: vi.fn() }, t);

    expect(result).toBe('AFP-901');
    expect(onScan).toHaveBeenCalledTimes(1);
    expect(onScan).toHaveBeenCalledWith('AFP-901');

    // Also accepts Tab terminator
    let t2 = 2000;
    for (const ch of ['P', 'N', 'L', '5']) {
      machine.handleKey({ key: ch }, t2);
      t2 += 20;
    }
    const tabResult = machine.handleKey({ key: 'Tab', preventDefault: vi.fn() }, t2);
    expect(tabResult).toBe('PNL5');
    expect(onScan).toHaveBeenCalledTimes(2);
  });

  it('ignores slow human typing (>=50ms gap) and short bursts (<4 chars)', () => {
    const onScan = vi.fn();
    const machine = createHardwareScannerStateMachine({
      onScan,
      terminator: 'Enter',
      maxInterKeyGapMs: 50,
      minLength: 4,
    });

    let t = 1000;
    for (const ch of ['A', 'F', 'P', '-', '1', '2', '3']) {
      machine.handleKey({ key: ch }, t);
      t += 85; // normal human typing speed
    }
    expect(machine.handleKey({ key: 'Enter' }, t)).toBeNull();
    expect(onScan).not.toHaveBeenCalled();

    // Short fast sequence (3 chars)
    let tShort = 3000;
    for (const ch of ['A', 'B', 'C']) {
      machine.handleKey({ key: ch }, tShort);
      tShort += 10;
    }
    expect(machine.handleKey({ key: 'Enter' }, tShort)).toBeNull();
    expect(onScan).not.toHaveBeenCalled();
  });

  it('strips configured prefix/suffix and ignores normal text inputs unless data-scanner-target="true"', () => {
    const onScan = vi.fn();
    const machine = createHardwareScannerStateMachine({
      onScan,
      prefixToStrip: 'OVID:',
      suffixToStrip: ';END',
    });

    // Normal input should be ignored
    const normalInputTarget = {
      tagName: 'INPUT',
      type: 'text',
      getAttribute: () => null,
    };
    let t = 1000;
    for (const ch of ['O', 'V', 'I', 'D', ':', '1', '2', '3', '4']) {
      machine.handleKey({ key: ch, target: normalInputTarget }, t);
      t += 10;
    }
    expect(machine.handleKey({ key: 'Enter', target: normalInputTarget }, t)).toBeNull();
    expect(onScan).not.toHaveBeenCalled();

    // Dedicated scanner target input is accepted and stripped
    const scannerInputTarget = {
      tagName: 'INPUT',
      type: 'text',
      getAttribute: (name: string) => (name === 'data-scanner-target' ? 'true' : null),
    };
    let t2 = 2000;
    for (const ch of 'OVID:SN-8800;END'.split('')) {
      machine.handleKey({ key: ch, target: scannerInputTarget }, t2);
      t2 += 10;
    }
    const res = machine.handleKey({ key: 'Enter', target: scannerInputTarget }, t2);
    expect(res).toBe('SN-8800');
    expect(onScan).toHaveBeenCalledWith('SN-8800');
  });

  it('attaches and cleans up window keydown listeners in useHardwareScanner hook', () => {
    const addSpy = vi.spyOn(window, 'addEventListener');
    const removeSpy = vi.spyOn(window, 'removeEventListener');
    const onScan = vi.fn();

    const Harness: React.FC<{ enabled: boolean }> = ({ enabled }) => {
      const { lastScan } = useHardwareScanner({ enabled, onScan });
      return (
        <div>
          <input aria-label="normal" />
          <input aria-label="scanner-target" data-scanner-target="true" />
          <span data-testid="last-scan">{lastScan || ''}</span>
        </div>
      );
    };

    const { unmount } = render(<Harness enabled={true} />);
    expect(addSpy).toHaveBeenCalledWith('keydown', expect.any(Function));

    const scannerInput = screen.getByLabelText('scanner-target') as HTMLInputElement;
    scannerInput.focus();

    act(() => {
      for (const ch of ['S', 'C', 'N', '-', '4', '4']) {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: ch, bubbles: true }));
        vi.advanceTimersByTime(10);
      }
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });

    expect(onScan).toHaveBeenCalledWith('SCN-44');
    expect(screen.getByTestId('last-scan')).toHaveTextContent('SCN-44');

    unmount();
    expect(removeSpy).toHaveBeenCalledWith('keydown', expect.any(Function));
  });
});

import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  simulationsEnabled,
  blockedAsSimulation,
  SIMULATION_ONLY_TABS,
  TEMPORARILY_DISABLED_TABS,
  isTemporarilyDisabled,
} from '../config/features';

describe('features configuration & simulation gating', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('keeps biometric, fingerprint, and kiosk tabs enabled in production builds', () => {
    expect(SIMULATION_ONLY_TABS.has('biometricBoard')).toBe(false);
    expect(SIMULATION_ONLY_TABS.has('fingerprintBoard')).toBe(false);
    expect(SIMULATION_ONLY_TABS.has('biometricKiosk')).toBe(false);
  });

  it('disables simulations in production unless VITE_ENABLE_SIMULATIONS is "true"', () => {
    expect(simulationsEnabled({ PROD: true })).toBe(false);
    expect(simulationsEnabled({ PROD: true, VITE_ENABLE_SIMULATIONS: 'false' })).toBe(false);
    expect(simulationsEnabled({ PROD: true, VITE_ENABLE_SIMULATIONS: 'true' })).toBe(true);
    expect(simulationsEnabled({ PROD: false })).toBe(true);
  });

  it('blockedAsSimulation alerts once and returns true when disabled', () => {
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});
    const blocked = blockedAsSimulation('x', false);
    expect(blocked).toBe(true);
    expect(alertSpy).toHaveBeenCalledTimes(1);
    expect(alertSpy.mock.calls[0]?.[0]).toContain('x:');
  });

  it('blockedAsSimulation does not alert and returns false when enabled', () => {
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});
    const blocked = blockedAsSimulation('x', true);
    expect(blocked).toBe(false);
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('temporarily closes the 6 specified modules for all roles while keeping dashboard open', () => {
    const expectedClosed = [
      'aiInspection',
      'cadDrawing',
      'planning',
      'projectDocs',
      'siteLayout',
      'subcontractorPortal',
    ];
    expect(Array.from(TEMPORARILY_DISABLED_TABS).sort()).toEqual(expectedClosed);
    for (const tab of expectedClosed) {
      expect(isTemporarilyDisabled(tab)).toBe(true);
    }
    expect(isTemporarilyDisabled('dashboard')).toBe(false);
  });
});

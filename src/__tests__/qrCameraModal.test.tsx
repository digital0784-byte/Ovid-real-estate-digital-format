import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import {
  CAMERA_PREFERENCE_STORAGE_KEY,
  computeQrBox,
  pickOppositeCamera,
  pickPreferredCamera,
  rankRearCamera,
  sortCamerasRearFirst,
} from "../utils/qrCameraHelpers";

// Track all Html5Qrcode lifecycle calls across instances
const callOrder: string[] = [];
const startMock = vi.fn();
const stopMock = vi.fn();
const clearMock = vi.fn();
const getCamerasMock = vi.fn();
const getRunningTrackCapabilitiesMock = vi.fn();
const getRunningTrackSettingsMock = vi.fn();
const applyVideoConstraintsMock = vi.fn();

vi.mock("html5-qrcode", () => {
  class MockHtml5Qrcode {
    static getCameras = (...args: any[]) => getCamerasMock(...args);
    constructor(_elementId: string, _config?: any) {}
    start = (...args: any[]) => {
      callOrder.push("start");
      return startMock(...args);
    };
    stop = (...args: any[]) => {
      callOrder.push("stop");
      return stopMock(...args);
    };
    clear = (...args: any[]) => {
      callOrder.push("clear");
      return clearMock(...args);
    };
    getRunningTrackCapabilities = () => getRunningTrackCapabilitiesMock();
    getRunningTrackSettings = () => getRunningTrackSettingsMock();
    applyVideoConstraints = (...args: any[]) => applyVideoConstraintsMock(...args);
    scanFile = vi.fn();
  }

  return {
    Html5Qrcode: MockHtml5Qrcode,
    Html5QrcodeSupportedFormats: {
      QR_CODE: 0,
      CODE_128: 5,
      CODE_39: 3,
      EAN_13: 9,
      UPC_A: 14,
    },
  };
});

import { QrScannerModal } from "../components/QrScannerModal";

describe("qrCameraHelpers & QrScannerModal rear camera selection", () => {
  const originalMediaDevices = navigator.mediaDevices;
  const originalIsSecureContext = window.isSecureContext;

  beforeEach(() => {
    vi.clearAllMocks();
    callOrder.length = 0;
    window.localStorage.clear();

    Object.defineProperty(window, "isSecureContext", {
      configurable: true,
      value: true,
    });

    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [] }),
        enumerateDevices: vi.fn().mockResolvedValue([]),
      },
    });

    startMock.mockResolvedValue(undefined);
    stopMock.mockResolvedValue(undefined);
    clearMock.mockResolvedValue(undefined);
    getCamerasMock.mockResolvedValue([]);
    getRunningTrackCapabilitiesMock.mockReturnValue({});
    getRunningTrackSettingsMock.mockReturnValue({});
    applyVideoConstraintsMock.mockResolvedValue(undefined);
  });

  afterEach(() => {
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: originalMediaDevices,
    });
    Object.defineProperty(window, "isSecureContext", {
      configurable: true,
      value: originalIsSecureContext,
    });
  });

  it("ranks primary rear camera ahead of ultra-wide, blank labels, and front cameras", () => {
    const devices = [
      { id: "front-1", label: "Front Selfie Camera" },
      { id: "ultra-1", label: "Back Ultra Wide Camera" },
      { id: "unknown-1", label: "Camera 2" },
      { id: "main-am", label: "የጀርባ ካሜራ main" },
      { id: "back-0", label: "camera2 0, facing back" },
    ];

    const sorted = sortCamerasRearFirst(devices);
    expect(rankRearCamera(sorted[0].label)).toBe(0);
    expect(["back-0", "main-am"]).toContain(sorted[0].id);
    expect(sorted[sorted.length - 1].id).toBe("front-1");

    expect(pickPreferredCamera(devices, null)?.id).toBe(sorted[0].id);
    expect(pickPreferredCamera(devices, "front-1")?.id).toBe("front-1");
    expect(pickOppositeCamera(devices, "back-0")?.id).toBe("front-1");
    expect(pickOppositeCamera(devices, "front-1")?.id).not.toBe("front-1");
  });

  it("computes adaptive qrbox (~70% of shorter edge, min 200px when viewport allows)", () => {
    expect(computeQrBox(400, 600)).toEqual({ width: 280, height: 280 });
    expect(computeQrBox(240, 320)).toEqual({ width: 200, height: 200 });
    expect(computeQrBox(180, 300)).toEqual({ width: 153, height: 153 });
  });

  it("uses { facingMode: { exact: 'environment' } } first when camera labels are empty, and falls back to { facingMode: 'environment' }", async () => {
    (navigator.mediaDevices.enumerateDevices as any).mockResolvedValue([
      { kind: "videoinput", deviceId: "cam-a", label: "" },
      { kind: "videoinput", deviceId: "cam-b", label: "" },
    ]);

    // Reject exact: environment twice, succeed on ideal environment
    startMock
      .mockRejectedValueOnce(new Error("OverconstrainedError"))
      .mockRejectedValueOnce(new Error("OverconstrainedError"))
      .mockResolvedValueOnce(undefined);

    render(
      <QrScannerModal
        isOpen={true}
        onClose={vi.fn()}
        onScanSuccess={vi.fn()}
      />
    );

    await waitFor(
      () => {
        expect(startMock).toHaveBeenCalledTimes(3);
      },
      { timeout: 4000 }
    );

    expect(startMock.mock.calls[0][0]).toEqual({
      facingMode: { exact: "environment" },
      width: { ideal: 1280 },
      height: { ideal: 720 },
    });
    expect(startMock.mock.calls[1][0]).toEqual({
      facingMode: { exact: "environment" },
    });
    expect(startMock.mock.calls[2][0]).toEqual({
      facingMode: "environment",
      width: { ideal: 1280 },
      height: { ideal: 720 },
    });
  });

  it("stops and clears the old stream before starting the new camera when Switch camera is tapped, and remembers the choice", async () => {
    (navigator.mediaDevices.enumerateDevices as any).mockResolvedValue([
      { kind: "videoinput", deviceId: "rear-0", label: "camera2 0, facing back" },
      { kind: "videoinput", deviceId: "front-1", label: "camera2 1, facing front" },
    ]);
    getRunningTrackSettingsMock
      .mockReturnValueOnce({ deviceId: "rear-0", facingMode: "environment" })
      .mockReturnValueOnce({ deviceId: "front-1", facingMode: "user" });

    render(
      <QrScannerModal
        isOpen={true}
        onClose={vi.fn()}
        onScanSuccess={vi.fn()}
      />
    );

    // Wait for initial rear stream start
    await waitFor(
      () => {
        expect(startMock).toHaveBeenCalledTimes(1);
      },
      { timeout: 3000 }
    );

    // Initial rear camera saved
    await waitFor(() => {
      expect(window.localStorage.getItem(CAMERA_PREFERENCE_STORAGE_KEY)).toBe("rear-0");
    });

    const switchBtn = await screen.findByRole("button", { name: /switch camera/i });
    await waitFor(() => expect(switchBtn).not.toBeDisabled(), { timeout: 2000 });

    // Clear order log before clicking Switch camera
    callOrder.length = 0;
    fireEvent.click(switchBtn);

    await waitFor(
      () => {
        expect(startMock).toHaveBeenCalledTimes(2);
      },
      { timeout: 4000 }
    );

    // Strict ordering: old stream stop() -> clear() -> new stream start()
    expect(callOrder.indexOf("stop")).toBeGreaterThanOrEqual(0);
    expect(callOrder.indexOf("clear")).toBeGreaterThan(callOrder.indexOf("stop"));
    expect(callOrder.indexOf("start")).toBeGreaterThan(callOrder.indexOf("clear"));

    // New choice remembered in localStorage
    expect(window.localStorage.getItem(CAMERA_PREFERENCE_STORAGE_KEY)).toBe("front-1");
    // Second start explicitly targets front-1
    expect(startMock.mock.calls[1][0]).toEqual({
      deviceId: { exact: "front-1" },
      width: { ideal: 1280 },
      height: { ideal: 720 },
    });
  });

  it("loads the remembered camera choice from localStorage on next open and shows the bilingual distance hint", async () => {
    window.localStorage.setItem(CAMERA_PREFERENCE_STORAGE_KEY, "saved-rear-9");
    (navigator.mediaDevices.enumerateDevices as any).mockResolvedValue([
      { kind: "videoinput", deviceId: "saved-rear-9", label: "Back Main Camera" },
    ]);
    getRunningTrackSettingsMock.mockReturnValue({
      deviceId: "saved-rear-9",
      facingMode: "environment",
    });

    render(
      <QrScannerModal
        isOpen={true}
        onClose={vi.fn()}
        onScanSuccess={vi.fn()}
        stickyBanner="Scanning into: Alpha Tower / Block A / Zone A"
      />
    );

    await waitFor(
      () => {
        expect(startMock).toHaveBeenCalledTimes(1);
      },
      { timeout: 3000 }
    );

    expect(startMock.mock.calls[0][0]).toEqual({
      deviceId: { exact: "saved-rear-9" },
      width: { ideal: 1280 },
      height: { ideal: 720 },
    });
    expect(screen.getByText(/15–30 cm/i)).toBeInTheDocument();
    expect(screen.getByText(/Scanning into: Alpha Tower/i)).toBeInTheDocument();
  });
});

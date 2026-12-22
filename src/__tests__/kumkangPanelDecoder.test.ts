import { describe, it, expect } from "vitest";
import {
  KUMKANG_MANUFACTURER_NAME,
  normalizeManufacturerName,
  parseKumkangPanelCode,
} from "../services/kumkangPanelDecoder";
import { extractPanelSpecsFromQr } from "../services/panelScanRegistrationService";
import { PanelType } from "../types";

describe("Kumkang Kind (K-Al Form) full panel QR decoder", () => {
  it("normalizes Kumkang manufacturer tokens to 'Kumkang Kind' while keeping other manufacturers intact", () => {
    expect(normalizeManufacturerName("Kumkang")).toBe(KUMKANG_MANUFACTURER_NAME);
    expect(normalizeManufacturerName("KUMKANG KIND Co., Ltd.")).toBe(KUMKANG_MANUFACTURER_NAME);
    expect(normalizeManufacturerName("KK")).toBe(KUMKANG_MANUFACTURER_NAME);
    expect(normalizeManufacturerName("K-Al Form")).toBe(KUMKANG_MANUFACTURER_NAME);
    expect(normalizeManufacturerName("금강공업")).toBe(KUMKANG_MANUFACTURER_NAME);
    expect(normalizeManufacturerName("Other Vendor")).toBe("Other Vendor");
  });

  it("decodes every major Kumkang panel category from structured QR codes", () => {
    const cases: Array<[string, PanelType, string]> = [
      // Wall
      ["W-400x2450", PanelType.WALL, "400x2450 mm"],
      ["W400x2450", PanelType.WALL, "400x2450 mm"],
      ["KK-W 600 x 2450-001", PanelType.WALL, "600x2450 mm"],
      ["KUMKANG-IWP-600x2400-012", PanelType.WALL, "600x2400 mm"],
      ["EWP 450×2700", PanelType.WALL, "450x2700 mm"],
      ["SW-500x2450", PanelType.WALL, "500x2450 mm"],
      // Slab / Deck / Soffit
      ["S-600x1200", PanelType.SLAB, "600x1200 mm"],
      ["SL 600*1200", PanelType.SLAB, "600x1200 mm"],
      ["SD-600x1200-SN04", PanelType.DECK, "600x1200 mm"],
      ["DP-450x1200", PanelType.DECK, "450x1200 mm"],
      ["SO-600x1200", PanelType.SOFFIT, "600x1200 mm"],
      // Beam (2D and 1D fixed profiles)
      ["B-300x1200", PanelType.BEAM, "300x1200 mm"],
      ["BS 250x1200", PanelType.BEAM, "250x1200 mm"],
      ["BB-300x1200", PanelType.BEAM, "300x1200 mm"],
      ["MB-1200", PanelType.BEAM, "1200 mm"],
      ["EB-900", PanelType.BEAM, "900 mm"],
      ["KDB-1500", PanelType.BEAM, "1500 mm"],
      ["BC-600", PanelType.BEAM, "600 mm"],
      ["DB-1200", PanelType.BEAM, "1200 mm"],
      // Column
      ["C-600x2450", PanelType.COLUMN, "600x2450 mm"],
      ["CP-450x2450", PanelType.COLUMN, "450x2450 mm"],
      // Corners (2D, 3D, Slab Corner)
      ["IC-150x2450", PanelType.CORNER, "150x2450 mm"],
      ["IC-100x100x2450", PanelType.CORNER, "100x100x2450 mm"],
      ["OC-100x2450", PanelType.CORNER, "100x2450 mm"],
      ["EC-150x150x2400", PanelType.CORNER, "150x150x2400 mm"],
      ["SC-150Hx1200", PanelType.CORNER, "150x1200 mm"],
      ["KK-SC-1200", PanelType.CORNER, "1200 mm"],
      // Kicker, Rocker, Closure, Filler, Heads, Stair, Lift, Openings
      ["KP-600", PanelType.SPECIAL, "600 mm"],
      ["KC-150x150", PanelType.SPECIAL, "150x150 mm"],
      ["RK-600x150", PanelType.SPECIAL, "600x150 mm"],
      ["CL-150x2450", PanelType.SPECIAL, "150x2450 mm"],
      ["FP-100x1200", PanelType.SPECIAL, "100x1200 mm"],
      ["DH-200", PanelType.SPECIAL, "200 mm"],
      ["PH-150", PanelType.SPECIAL, "150 mm"],
      ["ST-1200", PanelType.SPECIAL, "1200 mm"],
      ["STF-900x1200", PanelType.SPECIAL, "900x1200 mm"],
      ["LS-600x2450", PanelType.SPECIAL, "600x2450 mm"],
      ["BH-200x1200", PanelType.SPECIAL, "200x1200 mm"],
      ["EP-150x1200", PanelType.SPECIAL, "150x1200 mm"],
      ["DR-900x2100", PanelType.SPECIAL, "900x2100 mm"],
      ["WN-1200x1200", PanelType.SPECIAL, "1200x1200 mm"],
      ["JB-150x2100", PanelType.SPECIAL, "150x2100 mm"],
      ["LNT-1200x300", PanelType.SPECIAL, "1200x300 mm"],
      // Props / Walers / Accessories
      ["PRP-3200", PanelType.PROP, "3200 mm"],
      ["WLR-1800", PanelType.WALER, "1800 mm"],
      ["ACC-150", PanelType.ACCESSORY, "150 mm"],
    ];

    for (const [rawCode, expectedType, expectedSize] of cases) {
      const specs = extractPanelSpecsFromQr(rawCode);
      expect(specs.valid, `Expected valid for "${rawCode}"`).toBe(true);
      expect(specs.type, `Wrong type for "${rawCode}"`).toBe(expectedType);
      expect(specs.size, `Wrong size for "${rawCode}"`).toBe(expectedSize);
      expect(specs.panelName, `Missing panelName for "${rawCode}"`).toBeTruthy();
      expect(specs.panelCode, `Missing panelCode for "${rawCode}"`).toBeTruthy();
      expect(specs.weight && specs.weight > 0, `Missing weight for "${rawCode}"`).toBe(true);
      expect(specs.surfaceArea && specs.surfaceArea > 0, `Missing area for "${rawCode}"`).toBe(true);
    }
  });

  it("sets manufacturerName to 'Kumkang Kind' when QR carries KK/Kumkang/K-Al markers", () => {
    const kk = extractPanelSpecsFromQr("KK-SD-600x1200-008");
    expect(kk.valid).toBe(true);
    expect(kk.manufacturerName).toBe(KUMKANG_MANUFACTURER_NAME);
    expect(kk.type).toBe(PanelType.DECK);

    const kumkang = extractPanelSpecsFromQr("KUMKANG_IC_150x2450_SN19");
    expect(kumkang.valid).toBe(true);
    expect(kumkang.manufacturerName).toBe(KUMKANG_MANUFACTURER_NAME);
    expect(kumkang.type).toBe(PanelType.CORNER);
  });

  it("parses multiline Kumkang sticker labels with colon key-values", () => {
    const sticker = [
      "KUMKANG KIND",
      "CODE: W 400x2450",
      "SN: KK2026-00412",
      "WT: 19.4 kg",
    ].join("\n");

    const specs = extractPanelSpecsFromQr(sticker);
    expect(specs.valid).toBe(true);
    expect(specs.serialNumber).toBe("KK2026-00412");
    expect(specs.panelCode).toBe("W 400x2450");
    expect(specs.type).toBe(PanelType.WALL);
    expect(specs.size).toBe("400x2450 mm");
    expect(specs.weight).toBe(19.4);
    expect(specs.manufacturerName).toBe(KUMKANG_MANUFACTURER_NAME);
  });

  it("parses JSON payloads containing only panelCode (no explicit type/name) and normalizes mfr alias", () => {
    const jsonQr = JSON.stringify({
      sn: "KK-9901",
      panel_code: "SC-150x1200",
      mfr: "Kumkang",
      project: "Old Factory Project",
    });

    const specs = extractPanelSpecsFromQr(jsonQr);
    expect(specs.valid).toBe(true);
    expect(specs.serialNumber).toBe("KK-9901");
    expect(specs.type).toBe(PanelType.CORNER);
    expect(specs.size).toBe("150x1200 mm");
    expect(specs.manufacturerName).toBe(KUMKANG_MANUFACTURER_NAME);
    // Project from QR stays informational only
    expect(specs.qrProjectName).toBe("Old Factory Project");
  });

  it("parses exact Kumkang Kind factory sticker QR strings (from site screenshot) and keeps QR project informational only", () => {
    const label1 = "V1250500021847 AL-WALL RK 600*2450 KUMKANG KIND(EUMSEONG) KINGS TOWER";
    const specs1 = extractPanelSpecsFromQr(label1);
    expect(specs1.valid).toBe(true);
    expect(specs1.serialNumber).toBe("V1250500021847");
    expect(specs1.panelCode).toBe("RK-600x2450");
    expect(specs1.panelName).toBe("AL-WALL RK (Rocker Panel) 600x2450 mm");
    expect(specs1.type).toBe(PanelType.WALL);
    expect(specs1.category).toBe("Rocker Panels");
    expect(specs1.size).toBe("600x2450 mm");
    expect(specs1.manufacturerName).toBe(KUMKANG_MANUFACTURER_NAME);
    expect(specs1.qrProjectName).toBe("KINGS TOWER");
    expect(specs1.weight && specs1.weight > 0).toBe(true);
    expect(specs1.surfaceArea).toBe(1.47);

    const label2 = "V1250500027144 AL-WALL RK 600*2450 KUMKANG KIND(EUMSEONG) KINGS TOWER";
    const specs2 = extractPanelSpecsFromQr(label2);
    expect(specs2.valid).toBe(true);
    expect(specs2.serialNumber).toBe("V1250500027144");
    expect(specs2.serialNumber).not.toBe(specs1.serialNumber);

    // Other real factory label shapes
    const deck = extractPanelSpecsFromQr(
      "V1250500010012 AL-DECK SD 600x1200 KUMKANG KIND(JINCHEON) BOLE HEIGHTS"
    );
    expect(deck.valid).toBe(true);
    expect(deck.serialNumber).toBe("V1250500010012");
    expect(deck.type).toBe(PanelType.DECK);
    expect(deck.size).toBe("600x1200 mm");
    expect(deck.qrProjectName).toBe("BOLE HEIGHTS");

    const corner = extractPanelSpecsFromQr(
      "V1250500010099 IC 100*100*2450 KUMKANG KIND(EUMSEONG) KINGS TOWER"
    );
    expect(corner.valid).toBe(true);
    expect(corner.serialNumber).toBe("V1250500010099");
    expect(corner.type).toBe(PanelType.CORNER);
    expect(corner.size).toBe("100x100x2450 mm");

    const noSubCode = extractPanelSpecsFromQr(
      "V1250500055511 AL-WALL 600*2450 KUMKANG KIND(EUMSEONG)"
    );
    expect(noSubCode.valid).toBe(true);
    expect(noSubCode.serialNumber).toBe("V1250500055511");
    expect(noSubCode.type).toBe(PanelType.WALL);
    expect(noSubCode.qrProjectName).toBeUndefined();

    const oneDimBeam = extractPanelSpecsFromQr(
      "V1250500088812 MB 1200 KUMKANG KIND(EUMSEONG) KINGS TOWER"
    );
    expect(oneDimBeam.valid).toBe(true);
    expect(oneDimBeam.serialNumber).toBe("V1250500088812");
    expect(oneDimBeam.type).toBe(PanelType.BEAM);
    expect(oneDimBeam.size).toBe("1200 mm");
  });

  it("does not false-match random non-panel strings or internal IDs", () => {
    expect(parseKumkangPanelCode("RANDOM-TEXT-WITHOUT-SPECS")).toBeNull();
    expect(parseKumkangPanelCode("AFP-1001")).toBeNull();
    expect(parseKumkangPanelCode("SN-2026-001")).toBeNull();
    expect(parseKumkangPanelCode("PRJ-001")).toBeNull();
    expect(parseKumkangPanelCode("W-1234")).toBeNull(); // single-letter requires 2 dims unless Kumkang-marked
    expect(extractPanelSpecsFromQr("RANDOM-TEXT-WITHOUT-SPECS").valid).toBe(false);
  });
});

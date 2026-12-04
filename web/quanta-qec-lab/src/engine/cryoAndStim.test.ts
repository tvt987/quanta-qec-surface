import { describe, expect, it } from "vitest";
import { computeCryoThermalBudget } from "./cryoEngine";
import { exportStimCircuit } from "./stimExporter";
import { SUPPORTED_DISTANCES } from "./qecEngine";
import { TRANSLATIONS } from "../i18n/translations";

describe("15mK Dilution Cryostat Thermal Budget Engine", () => {
  it("reports NOMINAL across all 3 stages at 100 physical qubits", () => {
    const res = computeCryoThermalBudget({
      physicalQubits: 100,
      codeDistance: 5,
      readoutMux: 8,
      cryoArchitecture: "standard_coax",
    });
    expect(res.equilibriumMxcTempMk).toBe(15.0);
    expect(res.cryostatModulesRequired).toBe(1);
    expect(res.logicalQubitCapacity).toBe(2);
    expect(res.stages.every((s) => s.status === "NOMINAL")).toBe(true);
  });

  it("triggers 15mK THERMAL_OVERLOAD and temperature rise at 10,000 physical qubits", () => {
    const res = computeCryoThermalBudget({
      physicalQubits: 10000,
      codeDistance: 7,
      readoutMux: 8,
      cryoArchitecture: "standard_coax",
    });
    const mxc = res.stages[2];
    expect(mxc.stage).toBe("15mK");
    expect(mxc.status).toBe("THERMAL_OVERLOAD");
    expect(res.equilibriumMxcTempMk).toBeGreaterThan(15.0);
    expect(res.cryostatModulesRequired).toBeGreaterThan(1);
    expect(res.bottleneckStage).toBe("15mK");
  });

  it("scales monotonically from 100 to 10,000 physical qubits", () => {
    const res = computeCryoThermalBudget({ physicalQubits: 1200, codeDistance: 5 });
    const curve = res.scalingCurve;
    expect(curve[0].physicalQubits).toBe(100);
    expect(curve[curve.length - 1].physicalQubits).toBe(10000);
    for (let i = 1; i < curve.length; i++) {
      expect(curve[i].physicalQubits).toBeGreaterThan(curve[i - 1].physicalQubits);
      expect(curve[i].load15mkUw).toBeGreaterThan(curve[i - 1].load15mkUw);
      expect(curve[i].load800mkUw).toBeGreaterThan(curve[i - 1].load800mkUw);
      expect(curve[i].load4kUw).toBeGreaterThan(curve[i - 1].load4kUw);
    }
  });

  it("orders 15mK heat load as photonic_link < cryo_cmos_mux < standard_coax", () => {
    const coax = computeCryoThermalBudget({ physicalQubits: 2000, cryoArchitecture: "standard_coax" });
    const cmos = computeCryoThermalBudget({ physicalQubits: 2000, cryoArchitecture: "cryo_cmos_mux" });
    const photo = computeCryoThermalBudget({ physicalQubits: 2000, cryoArchitecture: "photonic_link" });

    expect(photo.stages[2].heatLoadUw).toBeLessThan(cmos.stages[2].heatLoadUw);
    expect(cmos.stages[2].heatLoadUw).toBeLessThan(coax.stages[2].heatLoadUw);
    expect(photo.maxSingleCryostatQubits).toBeGreaterThan(cmos.maxSingleCryostatQubits);
    expect(cmos.maxSingleCryostatQubits).toBeGreaterThan(coax.maxSingleCryostatQubits);
  });

  it("reduces 4K and 15mK loads with higher readout multiplexing ratio", () => {
    const mux4 = computeCryoThermalBudget({ physicalQubits: 1000, readoutMux: 4 });
    const mux16 = computeCryoThermalBudget({ physicalQubits: 1000, readoutMux: 16 });
    expect(mux16.stages[0].heatLoadUw).toBeLessThan(mux4.stages[0].heatLoadUw);
    expect(mux16.stages[2].heatLoadUw).toBeLessThan(mux4.stages[2].heatLoadUw);
  });

  it("rejects out-of-range qubit counts and invalid MUX values", () => {
    expect(() => computeCryoThermalBudget({ physicalQubits: 50 })).toThrow();
    expect(() => computeCryoThermalBudget({ physicalQubits: 15000 })).toThrow();
    expect(() =>
      computeCryoThermalBudget({ physicalQubits: 500, readoutMux: 12 as 8 })
    ).toThrow();
  });
});

describe("Google Stim Circuit Exporter", () => {
  it.each(SUPPORTED_DISTANCES)("exports valid Z-basis .stim circuit for d=%i", (d) => {
    const res = exportStimCircuit({ distance: d, rounds: 3, physicalErrorRate: 0.004, basis: "Z" });
    expect(res.metrics.dataQubits).toBe(d * d);
    expect(res.metrics.ancillaQubits).toBe(d * d - 1);
    expect(res.metrics.totalQubits).toBe(2 * d * d - 1);
    expect(res.stimCircuit).toContain("QUBIT_COORDS(0, 0) 0");
    expect(res.stimCircuit).toContain("DEPOLARIZE2(0.004)");
    expect(res.stimCircuit).toContain("DETECTOR(");
    expect(res.stimCircuit).toContain("OBSERVABLE_INCLUDE(0)");
  });

  it("exports X-basis memory circuit using RX, MX, and Z_ERROR", () => {
    const res = exportStimCircuit({ distance: 5, rounds: 2, physicalErrorRate: 0.003, basis: "X" });
    expect(res.stimCircuit).toContain("\nRX ");
    expect(res.stimCircuit).toContain("\nMX ");
    expect(res.stimCircuit).toContain("Z_ERROR(0.003)");
  });

  it("omits noise channels when physicalErrorRate is 0", () => {
    const res = exportStimCircuit({ distance: 3, rounds: 2, physicalErrorRate: 0, basis: "Z" });
    expect(res.stimCircuit).not.toContain("DEPOLARIZE1");
    expect(res.stimCircuit).not.toContain("DEPOLARIZE2");
    expect(res.stimCircuit).not.toContain("X_ERROR");
  });

  it("validates round count and noise bounds", () => {
    expect(() => exportStimCircuit({ distance: 5, rounds: 0 })).toThrow();
    expect(() => exportStimCircuit({ distance: 5, rounds: 3, physicalErrorRate: 0.5 })).toThrow();
  });
});

describe("Bilingual EN/VI Dictionary & Zero-Emoji Integrity", () => {
  const collectStrings = (obj: unknown): string[] => {
    if (typeof obj === "string") return [obj];
    if (obj && typeof obj === "object") {
      return Object.values(obj).flatMap(collectStrings);
    }
    return [];
  };

  it("contains identical translation keys in EN and VI with zero empty values", () => {
    const enKeys = Object.keys(TRANSLATIONS.en).sort();
    const viKeys = Object.keys(TRANSLATIONS.vi).sort();
    expect(enKeys).toEqual(viKeys);
    for (const s of [...collectStrings(TRANSLATIONS.en), ...collectStrings(TRANSLATIONS.vi)]) {
      expect(s.trim().length).toBeGreaterThan(0);
    }
  });

  it("contains strictly zero emojis across all EN and VI UI strings", () => {
    const emojiPattern = /\p{Extended_Pictographic}/u;
    for (const s of [...collectStrings(TRANSLATIONS.en), ...collectStrings(TRANSLATIONS.vi)]) {
      expect(emojiPattern.test(s)).toBe(false);
    }
  });
});

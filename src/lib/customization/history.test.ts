import { describe, expect, it } from "vitest";
import type { DesignConfig } from "@/types";
import { UNDO_LIMIT, historyReducer, startHistory, typingField } from "./history";

const cfg = (n: number, extra: Partial<DesignConfig> = {}): DesignConfig => ({
  productType: "ring",
  materialId: `m${n}`,
  finishId: "f",
  gemstoneId: "g",
  cutId: "c",
  stoneQuantity: 1,
  sizeId: "s",
  ...extra,
});

describe("customizer undo (D-59, M5)", () => {
  it("undoes each change in order and stops at the start", () => {
    let h = startHistory(cfg(0));
    h = historyReducer(h, { type: "set", config: cfg(1) });
    h = historyReducer(h, { type: "set", config: cfg(2) });
    h = historyReducer(h, { type: "undo" });
    expect(h.present.materialId).toBe("m1");
    h = historyReducer(h, { type: "undo" });
    h = historyReducer(h, { type: "undo" });
    expect(h.present.materialId).toBe("m0");
    expect(h.past).toHaveLength(0);
  });

  it(`keeps at least 20 steps (${UNDO_LIMIT}) and drops the oldest after that`, () => {
    expect(UNDO_LIMIT).toBeGreaterThanOrEqual(20);
    let h = startHistory(cfg(0));
    for (let i = 1; i <= UNDO_LIMIT + 5; i++) h = historyReducer(h, { type: "set", config: cfg(i) });
    expect(h.past).toHaveLength(UNDO_LIMIT);
    expect(h.past[0].materialId).toBe("m5");
  });

  it("restores the whole design across a piece-type change", () => {
    const ring = cfg(1, { choices: { style: "halo" } });
    let h = startHistory(ring);
    h = historyReducer(h, { type: "set", config: cfg(2, { productType: "necklace", chainStyleId: "rope" }) });
    h = historyReducer(h, { type: "undo" });
    expect(h.present).toEqual(ring);
  });

  it("counts typing in one field as one step, and start-over can be undone", () => {
    let h = startHistory(cfg(0));
    for (const name of ["M", "Ma", "Mar"]) h = historyReducer(h, { type: "set", config: cfg(0, { nameText: name }), typing: "nameText" });
    expect(h.past).toHaveLength(1);
    h = historyReducer(h, { type: "set", config: cfg(5) });
    h = historyReducer(h, { type: "reset", config: cfg(0) });
    h = historyReducer(h, { type: "undo" });
    expect(h.present.materialId).toBe("m5");
    // picking a zodiac sign replaces the text: each pick is its own step
    let z = startHistory(cfg(0));
    for (const sign of ["Aries", "Leo"]) z = historyReducer(z, { type: "set", config: cfg(0, { styleText: sign }), typing: "styleText" });
    expect(z.past).toHaveLength(2);
    expect(typingField({ nameText: "x" })).toBe("nameText");
    expect(typingField({ materialId: "x" })).toBeUndefined();
  });
});

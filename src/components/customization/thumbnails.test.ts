import { describe, expect, it } from "vitest";
import type { DesignConfig } from "@/types";
import { thumbKey, thumbs } from "./thumbnails";

const base: DesignConfig = {
  productType: "ring",
  materialId: "mat-18k",
  finishId: "fin-yellow",
  gemstoneId: "gem-diamond",
  cutId: "cut-round",
  stoneQuantity: 1,
  sizeId: "size-ring-us7",
  choices: { style: "a", setting: "b" },
};

describe("option pictures (D-32)", () => {
  it("makes one picture per look: the engraving and notes don't change it", () => {
    expect(thumbKey({ ...base, engravingText: "CLARK", notes: "rush" })).toBe(thumbKey(base));
  });

  it("does not depend on the order the choices were made in", () => {
    expect(thumbKey({ ...base, choices: { setting: "b", style: "a" } })).toBe(thumbKey(base));
  });

  it("makes a new picture when the metal, colour or style changes", () => {
    expect(thumbKey({ ...base, finishId: "fin-rose" })).not.toBe(thumbKey(base));
    expect(thumbKey({ ...base, choices: { style: "c", setting: "b" } })).not.toBe(thumbKey(base));
  });

  it("queues each picture once and hands them out in the order asked", () => {
    const a = { key: "test-a", config: base };
    const b = { key: "test-b", config: { ...base, finishId: "fin-white" } };
    thumbs.request(a);
    thumbs.request(b);
    thumbs.request(a);
    expect(thumbs.next()?.key).toBe("test-a");
    thumbs.finish("test-a", "data:image/webp;base64,xx");
    expect(thumbs.get("test-a")).toMatch(/^data:image/);
    thumbs.request(a); // already made: not queued again
    expect(thumbs.next()?.key).toBe("test-b");
    thumbs.cancel("test-b");
    expect(thumbs.next()).toBeNull();
  });
});

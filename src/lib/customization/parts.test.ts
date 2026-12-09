import { describe, expect, it } from "vitest";
import { PART_IDS, PART_OFFSET, partInfo, partSpecs, separateUnavailableReason, sortParts } from "./parts";

const labels = {
  material: "18K Gold",
  finish: "Yellow",
  size: "US 7",
  gemstone: "Diamond × 1",
  cut: "Round",
  setting: "Prong",
  profile: "Comfort (court)",
  style: "Solitaire",
};

describe("part guide (FR-05, D-31)", () => {
  it("gives every part a title, another name, an explanation and an estimate line", () => {
    for (const id of PART_IDS) {
      const info = partInfo(id, { style: "solitaire", setting: "prong" });
      expect(info.title.length).toBeGreaterThan(2);
      expect(info.aka.length).toBeGreaterThan(2);
      expect(info.text.length).toBeGreaterThan(30);
      expect(["metal", "stones", "design"]).toContain(info.line);
    }
  });

  it("uses calm wording: no exclamation marks and never the internal project name", () => {
    const styles = [undefined, "solitaire", "halo", "cluster", "cocktail", "eternity", "toi_et_moi", "three_stone"];
    const settings = [undefined, "prong", "bezel", "basket", "cathedral", "channel", "tension", "pave"];
    for (const style of styles)
      for (const setting of settings)
        for (const id of PART_IDS) {
          const { title, aka, text } = partInfo(id, { style, setting });
          for (const s of [title, aka, text]) {
            expect(s).not.toContain("!");
            expect(s.toUpperCase()).not.toContain("AURELIUS");
          }
        }
  });

  it("counts metal parts in the Metal line and the center stone in the Stones line", () => {
    expect(partInfo("band").line).toBe("metal");
    expect(partInfo("setting").line).toBe("metal");
    expect(partInfo("prongs").line).toBe("metal");
    expect(partInfo("center").line).toBe("stones");
  });

  it("names the setting after its kind", () => {
    expect(partInfo("setting", { setting: "bezel" }).title).toBe("Bezel");
    expect(partInfo("setting", { setting: "basket" }).title).toBe("Basket");
    expect(partInfo("setting", { setting: "prong" }).title).toBe("Head");
    expect(partInfo("setting", { style: "eternity", setting: "channel" }).title).toBe("Channel walls");
  });

  it("puts halo and pavé accents in Design options, and eternity stones in Stones", () => {
    expect(partInfo("side", { style: "halo" }).line).toBe("design");
    expect(partInfo("side", { setting: "pave" }).line).toBe("design");
    expect(partInfo("side", { style: "eternity" }).line).toBe("stones");
    expect(partInfo("side", { style: "three_stone" }).line).toBe("stones");
  });

  it("explains a toe ring's band for a toe", () => {
    expect(partInfo("band", { toe: true }).text).toContain("toe");
  });

  it("sorts parts from the band up and drops duplicates", () => {
    expect(sortParts(["side", "center", "band", "center", "prongs"])).toEqual(["band", "prongs", "center", "side"]);
  });

  it("disables separating for one-piece rings and other pieces, with a reason", () => {
    expect(separateUnavailableReason(["band"], true)).toMatch(/one piece/);
    expect(separateUnavailableReason([], false)).toMatch(/rings/);
    expect(separateUnavailableReason(["band", "center"], true)).toBeNull();
  });

  it("moves the stone furthest and keeps the band in place", () => {
    expect(PART_OFFSET.band).toBe(0);
    expect(PART_OFFSET.center).toBeGreaterThan(PART_OFFSET.prongs);
    expect(PART_OFFSET.prongs).toBeGreaterThan(PART_OFFSET.setting);
  });

  it("shows only the specs that have a value", () => {
    expect(partSpecs("center", labels)).toEqual([
      ["Stone", "Diamond × 1"],
      ["Cut", "Round"],
    ]);
    expect(partSpecs("band", { ...labels, profile: null })).toEqual([
      ["Metal", "18K Gold"],
      ["Color", "Yellow"],
      ["Size", "US 7"],
    ]);
  });
});

import { describe, expect, it } from "vitest";
import { seedOptions } from "@/lib/data/seed/options";
import { applyChange, optionsFor } from "@/lib/pricing/design";
import { normalizeConfig } from "@/lib/pricing/normalize";
import { NAME_MAX, nameProblem } from "@/lib/pricing/name";
import { PRODUCT_TYPES, type CustomizationOptions, type DesignConfig, type ProductType } from "@/types";
import { anchorFor, cardName, targetLabel, trayFor, type TrayGroupId } from "./tray";

const opts = seedOptions();
const start = (productType: ProductType, extra: Partial<DesignConfig> = {}) => normalizeConfig({ productType, ...extra }, opts).config;
const ids = (c: DesignConfig, o: CustomizationOptions = opts) => trayFor(c, o).map((g) => g.id);
const group = (c: DesignConfig, id: TrayGroupId, o: CustomizationOptions = opts) => trayFor(c, o).find((g) => g.id === id);

describe("part tray (D-59)", () => {
  it("has groups for all 8 piece types, and exactly one card on the piece in each group that has a value", () => {
    for (const t of PRODUCT_TYPES) {
      const c = start(t);
      const tray = trayFor(c, opts);
      expect(tray.length, t).toBeGreaterThan(1);
      expect(ids(c)).toEqual(expect.arrayContaining(["material", "finish"]));
      for (const g of tray) {
        expect(g.cards.filter((x) => x.isCurrent).length, `${t} ${g.id}`).toBeLessThanOrEqual(1);
      }
      expect(tray.find((g) => g.id === "material")!.cards.filter((x) => x.isCurrent)).toHaveLength(1);
    }
  });

  it("gives every card a patch that goes through change() without error and lands on its value", () => {
    for (const t of PRODUCT_TYPES) {
      const c = start(t);
      for (const g of trayFor(c, opts)) {
        for (const card of g.cards) {
          if (card.unavailableReason) continue;
          const next = normalizeConfig(applyChange(c, card.patch, opts), opts).config;
          const after = trayFor(next, opts).find((x) => x.id === g.id);
          // the design now shows this card as on the piece (unless the change moved to another group set)
          if (after) expect(after.cards.find((x) => x.id === card.id)?.isCurrent, `${t} ${g.id} ${card.id}`).toBe(true);
        }
      }
    }
  });

  it("shows finishes the metal isn't made in as unavailable, with the reason", () => {
    const c = start("ring");
    const material = opts.materials.find((m) => m.id === c.materialId)!;
    const off = group(c, "finish")!.cards.filter((x) => !material.finishIds.includes(x.id));
    expect(off.length).toBeGreaterThan(0);
    for (const card of off) {
      expect(card.unavailableReason).toBe(`Not made in ${material.label}.`);
      expect(cardName(card)).toContain("Unavailable");
    }
  });

  it("needs a stone before the setting and cut can be placed; None is always listed first", () => {
    const plain = start("ring", { gemstoneId: "gem-none" });
    expect(plain.gemstoneId).toBe("gem-none");
    {
      expect(group(plain, "setting")?.cards.every((x) => x.unavailableReason)).toBe(true);
      expect(group(plain, "cut")?.cards.every((x) => x.unavailableReason === "Choose a gemstone first.")).toBe(true);
    }
    const gems = group(start("ring"), "gemstone")!.cards;
    expect(opts.gemstones.find((g) => g.id === gems[0].id)?.isNone).toBe(true);
  });

  it("allows a stone on a style with no stones: applyChange switches the style (M4)", () => {
    const band = optionsFor(opts, "ring", "style").find((o) => o.stones?.max === 0)!;
    expect(band).toBeDefined();
    const c = start("ring", { choices: { style: band.id }, gemstoneId: "gem-none" });
    const diamond = group(c, "gemstone")?.cards.find((x) => x.id === "gem-diamond");
    expect(diamond?.unavailableReason).toBeUndefined();
    const next = normalizeConfig(applyChange(c, diamond!.patch, opts), opts).config;
    expect(next.gemstoneId).toBe("gem-diamond");
    expect(next.choices?.style).not.toBe(band.id);
  });

  it("on a pearl-only style, only pearls can be placed and cuts are off", () => {
    const pearl = (opts.designOptions ?? []).find((o) => o.group === "style" && o.requiresSurface === "pearl")!;
    expect(pearl).toBeDefined();
    const c = start(pearl.productTypes[0], { choices: { style: pearl.id } });
    const gems = group(c, "gemstone")!;
    expect(gems.label).toBe("Pearls");
    for (const card of gems.cards) {
      const g = opts.gemstones.find((x) => x.id === card.id)!;
      expect(Boolean(card.unavailableReason), card.id).toBe(g.surface !== "pearl");
    }
    expect(group(c, "cut")?.cards.every((x) => x.unavailableReason === "Pearls are not cut.")).toBe(true);
  });

  it("leaves out options the owner turned off, and groups left empty", () => {
    const o: CustomizationOptions = structuredClone(opts);
    o.cuts.forEach((c) => (c.active = false));
    o.materials[1].active = false;
    const c = start("ring");
    expect(ids(c, o)).not.toContain("cut");
    expect(group(c, "material", o)!.cards.map((x) => x.id)).not.toContain(o.materials[1].id);
  });

  it("name pendant: no gemstone group, a font group whose sample is the name (Ñ, accents, &, empty, full length)", () => {
    for (const name of ["Ñiño", "José & Ana", "", "Maximilian".slice(0, NAME_MAX)]) {
      const c = start("name_pendant", { nameText: name });
      expect(ids(c)).not.toContain("gemstone");
      const fonts = group(c, "font")!;
      expect(fonts.cards.length).toBeGreaterThan(0);
      if (fonts.cards[0].visual.kind === "font") expect(fonts.cards[0].visual.sample).toBe(name.trim() || "Maria");
    }
    expect(nameProblem("Maximilian".slice(0, NAME_MAX))).toBeNull();
  });

  it("chain and clasp groups appear only on pieces that use a chain", () => {
    expect(ids(start("necklace"))).toEqual(expect.arrayContaining(["chain", "clasp"]));
    expect(ids(start("ring"))).not.toContain("chain");
  });

  it("repairs a stale draft with an option id that no longer exists, then builds the tray", () => {
    const r = normalizeConfig({ productType: "ring", materialId: "mat-gone", choices: { style: "dopt-gone" } }, opts);
    expect(r.notices.length).toBeGreaterThan(0);
    expect(() => trayFor(r.config, opts)).not.toThrow();
  });

  it("puts the drop marker on the stone, chain or band, with a plain label", () => {
    expect(anchorFor("ring", "gemstone")).toBe("stone");
    expect(anchorFor("ring", "finish")).toBe("bottom");
    expect(anchorFor("necklace", "clasp")).toBe("top");
    expect(anchorFor("pendant", "finish")).toBe("center");
    expect(targetLabel("ring", "cut")).toBe("Place on the stone");
    expect(targetLabel("ring", "texture")).toBe("Place on the band");
    expect(targetLabel("name_pendant", "font")).toBe("Place on the name");
    expect(targetLabel("bracelet", "chain")).toBe("Place on the chain");
  });
});

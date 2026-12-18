// Drag-and-drop part tray (D-59). Pure: no React, no three.
//
// The tray is a second way to make the same choices as the options list. Every card carries the exact
// patch the matching OptionsPanel button sends, and the page applies it through the same change()
// handler (applyChange, then normalizeConfig). Nothing here prices, saves or decides anything new:
// the rules below are the ones OptionsPanel uses to hide or show an option, turned into a reason.

import { GROUP_LABEL, optionsFor, stoneRule, styleOf, usesChain } from "@/lib/pricing/design";
import type { CustomizationOptions, DesignConfig, OptionGroup, ProductType } from "@/types";

export type TrayGroupId = OptionGroup | "material" | "finish" | "gemstone" | "cut" | "chain" | "clasp" | "font";

/** How a card shows what it is. Colour appears only on metal and stone swatches (DESIGN.md, D-39). */
export type CardVisual =
  | { kind: "picture" }
  | { kind: "metal"; hex: string }
  | { kind: "gem"; hex: string; none: boolean }
  | { kind: "font"; family: string; sample: string }
  | { kind: "text" };

export interface TrayCard {
  group: TrayGroupId;
  id: string;
  label: string;
  sublabel?: string;
  /** exactly what the matching OptionsPanel button sends to change() */
  patch: Partial<DesignConfig>;
  isCurrent: boolean;
  /** set when the current design can't take this card; shown as text and in the accessible name */
  unavailableReason?: string;
  visual: CardVisual;
}

export interface TrayGroup {
  id: TrayGroupId;
  label: string;
  cards: TrayCard[];
}

const active = <T extends { active?: boolean }>(list: T[] | undefined): T[] => (list ?? []).filter((o) => o.active !== false);

/** The tray for the current design: groups in the same order as the options list, empty groups left out. */
export function trayFor(config: DesignConfig, options: CustomizationOptions): TrayGroup[] {
  const type = options.productTypes.find((p) => p.type === config.productType);
  const material = options.materials.find((m) => m.id === config.materialId);
  const gem = options.gemstones.find((g) => g.id === config.gemstoneId);
  const hasStone = Boolean(gem && !gem.isNone);
  const style = styleOf(config, options);
  const rule = stoneRule(config, options);
  const styles = active(optionsFor(options, config.productType, "style"));
  const pearlOnly = style?.requiresSurface === "pearl";
  const isName = config.productType === "name_pendant";
  const fonts = active(options.fonts);
  const choice = (group: OptionGroup) => (id: string) => ({ choices: { ...config.choices, [group]: id } });
  const groups: TrayGroup[] = [];
  const add = (id: TrayGroupId, label: string, cards: TrayCard[]) => {
    if (cards.length > 0) groups.push({ id, label, cards });
  };

  const designGroup = (group: OptionGroup, reason?: string) =>
    add(
      group,
      GROUP_LABEL[group],
      active(optionsFor(options, config.productType, group)).map((o) => ({
        group,
        id: o.id,
        label: o.label,
        sublabel: o.description,
        patch: choice(group)(o.id),
        isCurrent: config.choices?.[group] === o.id,
        unavailableReason: reason,
        visual: { kind: "picture" },
      })),
    );

  designGroup("style");
  // The setting holds the stone, so the list hides it on a piece with no stone.
  designGroup("setting", hasStone ? undefined : "Needs a gemstone. Choose a stone first.");
  designGroup("profile");
  designGroup("shank");
  designGroup("texture");

  add(
    "material",
    "Material",
    active(options.materials).map((m) => ({
      group: "material",
      id: m.id,
      label: m.label,
      patch: { materialId: m.id },
      isCurrent: m.id === config.materialId,
      visual: { kind: "text" },
    })),
  );

  add(
    "finish",
    "Color or finish",
    active(options.finishes).map((f) => ({
      group: "finish",
      id: f.id,
      label: f.label,
      patch: { finishId: f.id },
      isCurrent: f.id === config.finishId,
      unavailableReason: material?.finishIds.includes(f.id) ? undefined : `Not made in ${material?.label ?? "this material"}.`,
      visual: { kind: "metal", hex: f.colorHex },
    })),
  );

  // Same conditions as the options list's gemstone section.
  const gemSection = !isName && (rule.max > 0 || styles.length === 0 || (type?.maxStones ?? 0) > 0);
  const gemList = gemSection && !(rule.max === 0 && styles.length === 0);
  if (gemList) {
    add(
      "gemstone",
      pearlOnly ? "Pearls" : "Gemstone",
      [...active(options.gemstones)]
        .sort((a, b) => Number(Boolean(b.isNone)) - Number(Boolean(a.isNone)))
        .map((g) => ({
          group: "gemstone",
          id: g.id,
          label: g.label,
          patch: { gemstoneId: g.id },
          isCurrent: g.id === config.gemstoneId,
          // A stone on a style with no stones is allowed: applyChange switches to a style that holds one.
          unavailableReason:
            pearlOnly && g.surface !== "pearl"
              ? `The ${style?.label ?? "chosen"} style holds pearls only.`
              : !pearlOnly && g.isNone && rule.min > 0
                ? `The ${style?.label ?? "chosen"} style needs at least ${rule.min} ${rule.min === 1 ? "stone" : "stones"}.`
                : undefined,
          visual: { kind: "gem", hex: g.colorHex, none: Boolean(g.isNone) },
        })),
    );
    add(
      "cut",
      "Cut",
      active(options.cuts).map((c) => ({
        group: "cut",
        id: c.id,
        label: c.label,
        patch: { cutId: c.id },
        isCurrent: c.id === config.cutId,
        unavailableReason: pearlOnly ? "Pearls are not cut." : hasStone ? undefined : "Choose a gemstone first.",
        visual: { kind: "text" },
      })),
    );
  }

  if (usesChain(config, options)) {
    add(
      "chain",
      "Chain style",
      active(options.chainStyles).map((c) => ({
        group: "chain",
        id: c.id,
        label: c.label,
        sublabel: c.description,
        patch: { chainStyleId: c.id },
        isCurrent: c.id === config.chainStyleId,
        visual: { kind: "picture" },
      })),
    );
    add(
      "clasp",
      "Clasp",
      active(options.clasps).map((c) => ({
        group: "clasp",
        id: c.id,
        label: c.label,
        sublabel: c.description,
        patch: { claspId: c.id },
        isCurrent: c.id === config.claspId,
        visual: { kind: "text" },
      })),
    );
  }

  // Fonts: the name pendant, and styles with short text other than the zodiac sign.
  const textFonts = Boolean(style?.textMax) && style?.key !== "zodiac";
  if ((isName || textFonts) && fonts.length > 0) {
    const sample = ((isName ? config.nameText : config.styleText) ?? "").trim() || (isName ? "Maria" : "AB");
    const current = isName ? config.fontId : (config.fontId ?? fonts[0].id);
    add(
      "font",
      "Font",
      fonts.map((f) => ({
        group: "font",
        id: f.id,
        label: f.label,
        patch: { fontId: f.id },
        isCurrent: f.id === current,
        visual: { kind: "font", family: f.cssFamily, sample },
      })),
    );
  }

  return groups;
}

/** Where on the piece the drop marker sits, in the piece's own box (S1). */
export type Anchor = "stone" | "top" | "bottom" | "center";

const isRingType = (t: ProductType) => t === "ring" || t === "toe_ring";

export function anchorFor(productType: ProductType, group: TrayGroupId): Anchor {
  if (group === "gemstone" || group === "cut" || group === "setting") return "stone";
  if (group === "chain" || group === "clasp") return "top";
  if (isRingType(productType) && (group === "material" || group === "finish" || group === "profile" || group === "shank" || group === "texture"))
    return "bottom";
  return "center";
}

/** The drop marker's accessible name, e.g. "Place on the stone". */
export function targetLabel(productType: ProductType, group: TrayGroupId): string {
  const anchor = anchorFor(productType, group);
  if (anchor === "stone") return "Place on the stone";
  if (group === "chain") return "Place on the chain";
  if (group === "clasp") return "Place on the clasp";
  if (anchor === "bottom") return "Place on the band";
  if (group === "font") return productType === "name_pendant" ? "Place on the name" : "Place on the letters";
  return "Place on the piece";
}

/** The accessible name of a card: its label, its state, and the reason it can't be placed. */
export function cardName(card: TrayCard): string {
  if (card.unavailableReason) return `${card.label}. Unavailable: ${card.unavailableReason}`;
  return card.isCurrent ? `${card.label}. On piece` : card.label;
}

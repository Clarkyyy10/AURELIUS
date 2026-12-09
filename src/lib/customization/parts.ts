// Part guide for the 3D ring viewer (FR-05, D-31): what each part of a ring is called, a plain
// explanation, the specs shown for it, and which line of the estimate it belongs to (FR-06).
// Pure data, so the wording is tested and the same text can feed the chatbot later.

import type { CustomizationOptions, DesignConfig, DesignLabels } from "@/types";
import { chosenOption } from "@/lib/pricing/design";

export const PART_IDS = ["band", "setting", "prongs", "center", "side"] as const;
export type PartId = (typeof PART_IDS)[number];

/** The estimate line a part's cost is counted in. Parts never get a price of their own: prices come only from owner-set rates (FR-47). */
export type EstimateLineKey = "metal" | "stones" | "design";

export interface PartContext {
  /** design option keys, e.g. style "halo", setting "bezel" */
  style?: string;
  setting?: string;
  toe?: boolean;
}

/** The style and setting that decide the guide's wording (a ring without a stone has no setting). */
export function partContext(config: DesignConfig, options: CustomizationOptions): PartContext {
  const stones = config.stoneQuantity > 0 && options.gemstones.some((g) => g.id === config.gemstoneId && !g.isNone);
  const style = chosenOption(config, options, "style")?.key;
  return {
    style,
    // a signet's small stone always sits in a bezel on the flat top (rings.tsx)
    setting: !stones ? undefined : style === "signet" ? "bezel" : (chosenOption(config, options, "setting")?.key ?? "prong"),
    toe: config.productType === "toe_ring",
  };
}

export interface PartInfo {
  id: PartId;
  title: string;
  /** another name people use for it */
  aka: string;
  text: string;
  line: EstimateLineKey;
}

/** How far each part moves out when the ring is separated, in scene units along its own "up". */
export const PART_OFFSET: Record<PartId, number> = { band: 0, setting: 0.32, prongs: 0.66, center: 1.05, side: 0.34 };

/** Parts in the order the guide lists them (from the finger up, then the extra stones). */
export function sortParts(ids: Iterable<PartId>): PartId[] {
  const set = new Set(ids);
  return PART_IDS.filter((id) => set.has(id));
}

/** Why "Separate the parts" is unavailable, or null when it can be used. */
export function separateUnavailableReason(parts: PartId[], isRing: boolean): string | null {
  if (!isRing) return "Separating the parts works for rings and toe rings for now.";
  if (parts.length <= 1) return "This ring is one piece of metal, so there is nothing to separate. Add a stone to see its parts.";
  return null;
}

function settingInfo(setting?: string, style?: string): Pick<PartInfo, "title" | "aka" | "text"> {
  if (style === "eternity" && setting === "channel")
    return {
      title: "Channel walls",
      aka: "Channel setting",
      text: "Two thin walls of metal run around the band and hold the stones between them. Nothing sticks out, so it does not catch on clothes.",
    };
  if (setting === "bezel")
    return {
      title: "Bezel",
      aka: "A metal rim",
      text: "A smooth rim of metal wraps around the edge of the stone. It is the most secure way to hold a stone and protects its edge from knocks.",
    };
  if (setting === "channel")
    return { title: "Channel", aka: "Channel setting", text: "Two metal walls hold the stone at its sides, so the top of the ring stays smooth." };
  if (setting === "basket")
    return {
      title: "Basket",
      aka: "Also called the gallery",
      text: "Metal rails under the stone join the prongs into a little basket. It lifts the stone so light can enter from the sides.",
    };
  if (setting === "cathedral")
    return {
      title: "Head and arches",
      aka: "Cathedral setting",
      text: "Metal arches rise from the band to hold the stone up high, like the arches of a church. It makes the stone look taller.",
    };
  if (style === "halo" || style === "cluster" || style === "cocktail")
    return {
      title: "Mount",
      aka: "The plate under the stones",
      text: "A shaped piece of metal under the stones holds the small stones around the center one.",
    };
  return {
    title: "Head",
    aka: "Also called the gallery",
    text: "The metal cup under the stone. It lifts the stone above the band so light can enter from the sides and make it sparkle.",
  };
}

function sideInfo(style?: string, setting?: string): Pick<PartInfo, "title" | "aka" | "text" | "line"> {
  if (style === "halo")
    return {
      title: "Halo stones",
      aka: "Halo setting",
      text: "A ring of small stones around the center stone. It makes the center stone look bigger and adds sparkle.",
      line: "design",
    };
  if (style === "cluster")
    return {
      title: "Cluster stones",
      aka: "Cluster setting",
      text: "Small stones grouped together so they read as one larger, flower-like stone.",
      line: "design",
    };
  if (style === "cocktail")
    return { title: "Accent stones", aka: "Around the big stone", text: "Small stones around the large center stone of a cocktail ring.", line: "design" };
  if (style === "eternity")
    return {
      title: "Eternity stones",
      aka: "A full circle of stones",
      text: "Stones of the same size set all the way around the band. They are the main stones of this ring.",
      line: "stones",
    };
  if (setting === "pave")
    return {
      title: "Pavé stones",
      aka: "Pavé setting",
      text: "Tiny stones set close together along the shoulders of the band, so the band sparkles without hiding the center stone.",
      line: "design",
    };
  return {
    title: "Side stones",
    aka: "Next to the center stone",
    text: "Smaller stones beside the center stone. They add width and sparkle to the top of the ring.",
    line: "stones",
  };
}

export function partInfo(id: PartId, ctx: PartContext = {}): PartInfo {
  switch (id) {
    case "band":
      return {
        id,
        title: "Band",
        aka: "Also called the shank",
        text: ctx.toe
          ? "The circle of metal that goes around your toe. Open toe rings can be adjusted to fit."
          : "The circle of metal that goes around your finger. Its width, thickness and shape decide how comfortable and strong the ring is.",
        line: "metal",
      };
    case "setting":
      return { id, ...settingInfo(ctx.setting, ctx.style), line: "metal" };
    case "prongs":
      return {
        id,
        title: "Prongs",
        aka: "Also called claws",
        text:
          ctx.style === "eternity"
            ? "Small beads of metal between the stones. Each one holds the edges of two stones."
            : "Small claws of metal that grip the stone at its edge. They show more of the stone than a rim does, so more light gets in.",
        line: "metal",
      };
    case "center":
      return {
        id,
        title: ctx.style === "toi_et_moi" ? "Main stones" : "Center stone",
        aka: ctx.style === "toi_et_moi" ? "Toi et moi, two stones side by side" : "The main stone",
        text: "The main gem of the ring. Its cut, the shape of its many flat faces (facets), decides how light bounces back out of the top as sparkle.",
        line: "stones",
      };
    case "side":
      return { id, ...sideInfo(ctx.style, ctx.setting) };
  }
}

/** Short specs for the part card. `labels` are the customizer's readable option names. */
export function partSpecs(
  id: PartId,
  labels: Pick<DesignLabels, "material" | "finish" | "size" | "gemstone" | "cut" | "setting" | "profile" | "style">,
): [string, string][] {
  const rows: [string, string | null | undefined][] = [];
  switch (id) {
    case "band":
      rows.push(["Metal", labels.material], ["Color", labels.finish], ["Size", labels.size], ["Band shape", labels.profile]);
      break;
    case "setting":
    case "prongs":
      rows.push(["Metal", labels.material], ["Setting", labels.setting], ["Style", labels.style]);
      break;
    case "center":
      rows.push(["Stone", labels.gemstone], ["Cut", labels.cut]);
      break;
    case "side":
      rows.push(["Style", labels.style], ["Setting", labels.setting]);
      break;
  }
  return rows.filter((r): r is [string, string] => Boolean(r[1]) && r[1] !== "—");
}

export const ESTIMATE_LINE_LABEL: Record<EstimateLineKey, string> = { metal: "Metal", stones: "Stones", design: "Design options" };

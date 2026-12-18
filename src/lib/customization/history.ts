// Undo for the customizer (D-59, M5). Pure reducer over whole DesignConfig snapshots, so undo also
// restores a piece-type change and everything that followed it.

import type { DesignConfig } from "@/types";

export const UNDO_LIMIT = 30;

export interface History {
  past: DesignConfig[];
  present: DesignConfig;
  /** the text field the last step typed into; more typing in it extends that step instead of adding one */
  typing?: string;
}

export type HistoryAction = { type: "set"; config: DesignConfig; typing?: string } | { type: "undo" } | { type: "reset"; config: DesignConfig };

export const startHistory = (config: DesignConfig): History => ({ past: [], present: config });

export function historyReducer(h: History, a: HistoryAction): History {
  switch (a.type) {
    case "set": {
      // a choice that changes nothing (choosing what is already chosen) is not a step
      if (a.config === h.present || JSON.stringify(a.config) === JSON.stringify(h.present)) return h;
      // Typing a name letter by letter is one undo step, not ten.
      // (Only real typing: one text grows or shrinks from the other. Zodiac buttons replace it.)
      if (a.typing && a.typing === h.typing && isTyping(textOf(h.present, a.typing), textOf(a.config, a.typing))) return { ...h, present: a.config };
      return { past: [...h.past, h.present].slice(-UNDO_LIMIT), present: a.config, typing: a.typing };
    }
    case "undo": {
      if (h.past.length === 0) return h;
      return { past: h.past.slice(0, -1), present: h.past[h.past.length - 1] };
    }
    case "reset":
      return { past: [...h.past, h.present].slice(-UNDO_LIMIT), present: a.config };
  }
}

const TEXT_FIELDS = ["nameText", "styleText", "engravingText", "notes"] as const;

/** The text field a patch types into, if it only changes one (so typing groups into one undo step). */
export function typingField(patch: Partial<DesignConfig>): string | undefined {
  const keys = Object.keys(patch);
  return keys.length === 1 && (TEXT_FIELDS as readonly string[]).includes(keys[0]) ? keys[0] : undefined;
}

const textOf = (c: DesignConfig, field: string) => String((c as unknown as Record<string, unknown>)[field] ?? "");
const isTyping = (before: string, after: string) => before.startsWith(after) || after.startsWith(before);

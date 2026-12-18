import { useRef, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { seedOptions } from "@/lib/data/seed/options";
import { GROUP_LABEL } from "@/lib/pricing/design";
import { normalizeConfig } from "@/lib/pricing/normalize";
import { trayFor, type TrayCard, type TrayGroupId } from "@/lib/customization/tray";
import { PRODUCT_TYPES, type DesignConfig, type ProductType } from "@/types";
import { OptionsPanel } from "./OptionsPanel";
import { PartsTray } from "./PartsTray";

vi.mock("./webgl", () => ({ useWebGL: () => false, usePrefersReducedMotion: () => true, hasWebGL: () => false }));

const opts = seedOptions();
afterEach(cleanup);
const start = (productType: ProductType, extra: Partial<DesignConfig> = {}) => normalizeConfig({ productType, ...extra }, opts).config;

function Harness({ config, onPlace }: { config: DesignConfig; onPlace: (c: TrayCard) => void }) {
  const [picked, setPicked] = useState<TrayCard | null>(null);
  const drop = useRef<HTMLDivElement>(null);
  return (
    <>
      <div ref={drop} />
      <PartsTray
        groups={trayFor(config, opts)}
        config={config}
        options={opts}
        picked={picked}
        onPick={setPicked}
        onPlace={(c) => {
          setPicked(null);
          onPlace(c);
        }}
        onMiss={() => {}}
        dropRef={drop}
        onDrag={() => {}}
      />
    </>
  );
}

describe("PartsTray: tap and keyboard (D-59, WCAG 2.5.7)", () => {
  it("tap a card, then Place it, places that card", async () => {
    const user = userEvent.setup();
    const onPlace = vi.fn();
    render(<Harness config={start("ring")} onPlace={onPlace} />);
    await user.click(screen.getByRole("tab", { name: "Material" }));
    const card = trayFor(start("ring"), opts)
      .find((g) => g.id === "material")!
      .cards.find((c) => !c.isCurrent)!;
    await user.click(screen.getByRole("button", { name: card.label }));
    expect(screen.getByRole("button", { name: card.label })).toHaveAttribute("aria-pressed", "true");
    await user.click(screen.getByRole("button", { name: "Place it" }));
    expect(onPlace).toHaveBeenCalledWith(expect.objectContaining({ id: card.id, patch: card.patch }));
  });

  it("works from the keyboard alone: Enter on a card, then Enter on Place it; Esc puts it back", async () => {
    const user = userEvent.setup();
    const onPlace = vi.fn();
    render(<Harness config={start("ring")} onPlace={onPlace} />);
    const tab = screen.getByRole("tab", { name: "Material" });
    tab.focus();
    await user.keyboard("{Enter}");
    const card = trayFor(start("ring"), opts)
      .find((g) => g.id === "material")!
      .cards.find((c) => !c.isCurrent)!;
    screen.getByRole("button", { name: card.label }).focus();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(screen.getByRole("button", { name: "Place it" })).toHaveFocus());
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("button", { name: "Place it" })).toBeNull();
    screen.getByRole("button", { name: card.label }).focus();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(screen.getByRole("button", { name: "Place it" })).toHaveFocus());
    await user.keyboard("{Enter}");
    expect(onPlace).toHaveBeenCalledWith(expect.objectContaining({ id: card.id }));
  });

  it("shows unavailable cards with their reason, as text and in the name, and they can't be picked", async () => {
    const user = userEvent.setup();
    const onPlace = vi.fn();
    const config = start("ring");
    render(<Harness config={config} onPlace={onPlace} />);
    await user.click(screen.getByRole("tab", { name: "Color or finish" }));
    const off = trayFor(config, opts)
      .find((g) => g.id === "finish")!
      .cards.find((c) => c.unavailableReason)!;
    const btn = screen.getByRole("button", { name: `${off.label}. Unavailable: ${off.unavailableReason}` });
    expect(btn).toHaveAttribute("aria-disabled", "true");
    expect(within(btn).getByText(off.unavailableReason!)).toBeVisible();
    await user.click(btn);
    expect(screen.queryByRole("button", { name: "Place it" })).toBeNull();
  });

  it("marks the card that is already on the piece in words, not only by its border", () => {
    render(<Harness config={start("ring")} onPlace={() => {}} />);
    expect(screen.getAllByText("On piece").length).toBeGreaterThan(0);
  });
});

// Acceptance criterion 1: a card sends exactly the patch the matching options-list button sends.
const PANEL_GROUP: Record<TrayGroupId, string> = {
  ...GROUP_LABEL,
  material: "Material",
  finish: "Color or finish",
  gemstone: "Gemstone type",
  cut: "Cut",
  chain: "Chain style",
  clasp: "Clasp",
  font: "Font",
};

describe("tray cards match the options list (criterion 1)", () => {
  const designs: [string, DesignConfig][] = [
    ...PRODUCT_TYPES.map((t) => [t, start(t)] as [string, DesignConfig]),
    ["name pendant with a name", start("name_pendant", { nameText: "José & Ñ" })],
  ];
  it.each(designs)("%s", (_, config) => {
    const onChange = vi.fn();
    const { unmount } = render(<OptionsPanel config={config} options={opts} onChange={onChange} />);
    for (const group of trayFor(config, opts)) {
      const available = group.cards.filter((c) => !c.unavailableReason);
      if (available.length === 0) continue;
      const panelGroup = screen.getByRole("radiogroup", { name: PANEL_GROUP[group.id] });
      for (const card of group.cards) {
        const radio = within(panelGroup).queryByRole("radio", { name: card.label });
        if (card.unavailableReason) {
          // the list hides what the tray marks unavailable
          expect(radio, `${group.id} ${card.id}`).toBeNull();
          continue;
        }
        expect(radio, `${group.id} ${card.id}`).not.toBeNull();
        onChange.mockClear();
        radio!.click();
        expect(onChange, `${group.id} ${card.id}`).toHaveBeenCalledWith(card.patch);
        expect(radio).toHaveAttribute("aria-checked", String(card.isCurrent));
      }
    }
    unmount();
  });
});

describe("PartsTray: focus and tabs (review fixes)", () => {
  it("sends focus back to the card after Cancel, and arrow keys move between group tabs", async () => {
    const user = userEvent.setup();
    render(<Harness config={start("ring")} onPlace={() => {}} />);
    const first = screen.getAllByRole("tab")[0];
    first.focus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getAllByRole("tab")[1]).toHaveFocus();
    expect(screen.getAllByRole("tab")[1]).toHaveAttribute("aria-selected", "true");
    await user.click(screen.getByRole("tab", { name: "Material" }));
    const card = trayFor(start("ring"), opts)
      .find((g) => g.id === "material")!
      .cards.find((c) => !c.isCurrent)!;
    await user.click(screen.getByRole("button", { name: card.label }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.getByRole("button", { name: card.label })).toHaveFocus());
  });

  it("removes its window listeners when it leaves the page mid-drag", () => {
    const remove = vi.spyOn(window, "removeEventListener");
    const { unmount } = render(<Harness config={start("ring")} onPlace={() => {}} />);
    const btn = screen.getAllByRole("button", { name: /On piece/ })[0];
    btn.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0, pointerId: 1, clientX: 5, clientY: 5 }));
    unmount();
    expect(remove.mock.calls.map((c) => c[0])).toEqual(expect.arrayContaining(["pointermove", "pointerup", "pointercancel"]));
    remove.mockRestore();
  });
});

"use client";

// Drag-and-drop part tray (D-59, FR-01 to FR-05). A second way to make the same choices as the
// options list: drag a card onto the 3D piece, or tap it and press "Place it" (WCAG 2.5.7).
// Mouse: a 6 px move starts a drag. Touch: a mostly upward or downward move of over 10 px starts it;
// sideways still scrolls the row, because the row only claims vertical gestures (touch-action: pan-x).

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Hand } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { applyChange } from "@/lib/pricing/design";
import { normalizeConfig } from "@/lib/pricing/normalize";
import { cardName, type TrayCard, type TrayGroup, type TrayGroupId } from "@/lib/customization/tray";
import type { CustomizationOptions, DesignConfig } from "@/types";
import { OptionPicture } from "./OptionsPanel";

export interface PartsTrayProps {
  groups: TrayGroup[];
  config: DesignConfig;
  options: CustomizationOptions;
  /** the card picked by a tap (tap-to-place), or null */
  picked: TrayCard | null;
  onPick: (card: TrayCard | null) => void;
  /** drop over the viewer, or "Place it" */
  onPlace: (card: TrayCard) => void;
  /** a drag ended away from the piece */
  onMiss: () => void;
  /** the area that accepts drops (the 3D viewer) */
  dropRef: React.RefObject<HTMLElement | null>;
  /** the card being dragged and whether it is over the piece, for the viewer's highlight and marker */
  onDrag: (drag: { card: TrayCard; over: boolean } | null) => void;
}

type Gesture = {
  id: number;
  touch: boolean;
  x: number;
  y: number;
  card: TrayCard;
  dragging: boolean;
  over: boolean;
  /** where the pointer is now, for scrolling at the screen edge */
  nowX: number;
  nowY: number;
  frame: number;
};

const MOUSE_START = 6;
const TOUCH_START = 10;
/** how close to the top or bottom of the screen a dragged card scrolls the page (phones: the piece is above) */
const EDGE = 96;

function CardVisual({ card, config, options }: { card: TrayCard; config: DesignConfig; options: CustomizationOptions }) {
  const v = card.visual;
  if (v.kind === "picture") return <OptionPicture config={normalizeConfig(applyChange(config, card.patch, options), options).config} />;
  return (
    <span className="flex aspect-[4/3] w-full items-center justify-center bg-grey-100" aria-hidden>
      {v.kind === "metal" && (
        <span
          className="size-12 rounded-full border border-black/10 shadow-inner"
          style={{ background: `radial-gradient(circle at 35% 30%, #fff 0%, ${v.hex} 45%, ${v.hex} 100%)` }}
        />
      )}
      {v.kind === "gem" &&
        (v.none ? (
          <span className="size-10 rounded-full border border-dashed border-grey-500" />
        ) : (
          <span className="size-10 rotate-45 rounded-[4px] border border-black/10" style={{ background: `linear-gradient(135deg, #fff, ${v.hex})` }} />
        ))}
      {v.kind === "font" && (
        <span className="max-w-full truncate px-2 text-2xl leading-tight text-ink" style={{ fontFamily: v.family }}>
          {v.sample}
        </span>
      )}
      {v.kind === "text" && <span className="px-2 text-center font-heading text-xl leading-tight text-ink">{card.label}</span>}
    </span>
  );
}

export function PartsTray({ groups, config, options, picked, onPick, onPlace, onMiss, dropRef, onDrag }: PartsTrayProps) {
  const [tab, setTab] = useState<TrayGroupId | null>(null);
  const group = groups.find((g) => g.id === tab) ?? groups[0];
  const gesture = useRef<Gesture | null>(null);
  const suppressClick = useRef(false);
  const ghost = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ card: TrayCard; x: number; y: number } | null>(null);
  const dragCard = drag?.card ?? null;
  const placeRef = useRef<HTMLButtonElement>(null);
  const cardEls = useRef(new Map<string, HTMLButtonElement>());
  // The window listeners of the gesture in progress, and the latest callbacks: a drag outlives the
  // render that started it, so it must always reach the current page state (and be removed on unmount).
  const detach = useRef<(() => void) | null>(null);
  const latest = useRef({ onPick, onPlace, onMiss, onDrag });
  useEffect(() => {
    latest.current = { onPick, onPlace, onMiss, onDrag };
  });
  useEffect(
    () => () => {
      detach.current?.();
      if (gesture.current) cancelAnimationFrame(gesture.current.frame);
    },
    [],
  );

  /** Focus goes back to the card after Place it, Cancel or Esc, so keyboard users keep their place. */
  const returnFocus = (card: TrayCard) => requestAnimationFrame(() => cardEls.current.get(`${card.group}:${card.id}`)?.focus({ preventScroll: true }));

  // Esc puts a picked card back.
  useEffect(() => {
    if (!picked) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      onPick(null);
      requestAnimationFrame(() => cardEls.current.get(`${picked.group}:${picked.id}`)?.focus({ preventScroll: true }));
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [picked, onPick]);

  if (!group) return null;

  const overViewer = (x: number, y: number) => {
    const r = dropRef.current?.getBoundingClientRect();
    return Boolean(r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom);
  };
  const moveGhost = (x: number, y: number) => {
    if (ghost.current) ghost.current.style.transform = `translate(${x - 56}px, ${y - 48}px)`;
  };

  // The gesture is followed on the window, so a fast flick that leaves the card at once still counts.
  const onPointerMove = (e: PointerEvent) => {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    if (!g.dragging) {
      const dx = Math.abs(e.clientX - g.x);
      const dy = Math.abs(e.clientY - g.y);
      if (g.touch) {
        if (dx > TOUCH_START && dx > dy) return stop(); // a sideways swipe: the row scrolls
        if (dy <= TOUCH_START || dy < dx * 1.2) return;
      } else if (Math.hypot(dx, dy) <= MOUSE_START) return;
      g.dragging = true;
      g.frame = requestAnimationFrame(edgeScroll);
      setDrag({ card: g.card, x: e.clientX, y: e.clientY });
      latest.current.onPick(null);
      latest.current.onDrag({ card: g.card, over: false });
    }
    g.nowX = e.clientX;
    g.nowY = e.clientY;
    moveGhost(e.clientX, e.clientY);
    checkOver(g);
  };
  const checkOver = (g: Gesture) => {
    const over = overViewer(g.nowX, g.nowY);
    if (over !== g.over) {
      g.over = over;
      latest.current.onDrag({ card: g.card, over });
    }
  };
  // Held near the top or bottom edge, the page scrolls, so the piece comes into view under the card.
  const edgeScroll = () => {
    const g = gesture.current;
    if (!g?.dragging) return;
    const y = g.nowY;
    const step = y < EDGE ? -(EDGE - y) / 5 : y > window.innerHeight - EDGE ? (y - (window.innerHeight - EDGE)) / 5 : 0;
    if (step) {
      window.scrollBy(0, step);
      checkOver(g);
    }
    g.frame = requestAnimationFrame(edgeScroll);
  };
  const onPointerUp = (e: PointerEvent) => {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    if (g.dragging) {
      // the click that may follow a drag is not a tap
      suppressClick.current = true;
      setTimeout(() => (suppressClick.current = false), 0);
      if (overViewer(e.clientX, e.clientY)) latest.current.onPlace(g.card);
      else latest.current.onMiss();
    }
    stop();
  };
  const stop = () => {
    detach.current?.();
    detach.current = null;
    const wasDragging = gesture.current?.dragging;
    if (gesture.current) cancelAnimationFrame(gesture.current.frame);
    gesture.current = null;
    if (wasDragging) {
      setDrag(null);
      latest.current.onDrag(null);
    }
  };
  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>, card: TrayCard) => {
    if (e.button !== 0 || card.unavailableReason) return;
    stop();
    gesture.current = {
      id: e.pointerId,
      touch: e.pointerType === "touch",
      x: e.clientX,
      y: e.clientY,
      card,
      dragging: false,
      over: false,
      nowX: e.clientX,
      nowY: e.clientY,
      frame: 0,
    };
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", stop);
    detach.current = () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", stop);
    };
  };
  // Tabs follow the ARIA pattern: arrow keys, Home and End move between groups.
  const onTabKey = (e: React.KeyboardEvent) => {
    const i = groups.findIndex((g) => g.id === group.id);
    const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: groups.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const next = groups[(to + groups.length) % groups.length];
    setTab(next.id);
    document.getElementById(`tray-tab-${next.id}`)?.focus();
  };
  const onClick = (card: TrayCard) => {
    if (suppressClick.current) {
      suppressClick.current = false;
      return;
    }
    if (card.unavailableReason) return;
    const next = picked?.id === card.id && picked.group === card.group ? null : card;
    onPick(next);
    // Focus moves to "Place it", so Enter, then Enter again places the card from the keyboard.
    if (next)
      requestAnimationFrame(() => {
        placeRef.current?.focus({ preventScroll: true });
        placeRef.current?.scrollIntoView?.({ block: "nearest" });
      });
  };

  return (
    <section aria-labelledby="tray-title">
      <h2 id="tray-title" className="font-sans text-[17px] leading-6 font-semibold">
        Drag a part onto the piece
      </h2>
      <p className="mt-1 text-sm text-grey-700">Or tap a card, then press Place it. Esc puts it back.</p>

      <div role="tablist" aria-label="Part groups" onKeyDown={onTabKey} className="mt-4 flex gap-1 overflow-x-auto pb-1">
        {groups.map((g) => {
          const on = g.id === group.id;
          return (
            <button
              key={g.id}
              type="button"
              role="tab"
              id={`tray-tab-${g.id}`}
              aria-selected={on}
              tabIndex={on ? 0 : -1}
              aria-controls="tray-panel"
              onClick={() => setTab(g.id)}
              className={cn(
                "shrink-0 border-b-2 px-3 py-2 text-sm whitespace-nowrap",
                on ? "border-black font-semibold text-black" : "border-transparent text-grey-700 hover:text-black",
              )}
            >
              {g.label}
            </button>
          );
        })}
      </div>

      <div id="tray-panel" role="tabpanel" aria-labelledby={`tray-tab-${group.id}`} className="mt-3">
        <ul className="flex snap-x gap-2 overflow-x-auto pb-2" style={{ touchAction: "pan-x" }}>
          {group.cards.map((card) => {
            const isPicked = picked?.id === card.id && picked.group === card.group;
            const off = Boolean(card.unavailableReason);
            return (
              <li key={card.id} className="w-[8.5rem] shrink-0 snap-start">
                <button
                  type="button"
                  ref={(el) => {
                    const key = `${card.group}:${card.id}`;
                    if (el) cardEls.current.set(key, el);
                    else cardEls.current.delete(key);
                  }}
                  aria-label={cardName(card)}
                  aria-pressed={off ? undefined : isPicked}
                  aria-disabled={off || undefined}
                  onPointerDown={(e) => onPointerDown(e, card)}
                  // the picture is an <img>: stop the browser's own image drag, which would cancel this one
                  onDragStart={(e) => e.preventDefault()}
                  onClick={() => onClick(card)}
                  style={{ touchAction: "pan-x" }}
                  className={cn(
                    "relative flex h-full w-full flex-col overflow-hidden border bg-white text-left text-sm select-none",
                    off ? "cursor-not-allowed border-dashed border-grey-300 text-grey-500" : "cursor-grab hover:bg-grey-50 active:cursor-grabbing",
                    !off && (isPicked || card.isCurrent ? "border-black shadow-[inset_0_0_0_1px_#000]" : "border-grey-500"),
                    dragCard?.id === card.id && "opacity-40",
                  )}
                >
                  <span className={cn(off && "opacity-50")}>
                    <CardVisual card={card} config={config} options={options} />
                  </span>
                  <span className="block px-2.5 pt-2 pb-2.5">
                    <span className="block leading-snug font-medium">{card.label}</span>
                    {off ? (
                      <span className="mt-0.5 block text-xs leading-snug">{card.unavailableReason}</span>
                    ) : isPicked ? (
                      <span className="mt-0.5 flex items-center gap-1 text-xs font-semibold">
                        <Hand className="size-3" aria-hidden /> Picked
                      </span>
                    ) : card.isCurrent ? (
                      <span className="mt-0.5 flex items-center gap-1 text-xs font-semibold">
                        <Check className="size-3" strokeWidth={2.5} aria-hidden /> On piece
                      </span>
                    ) : card.sublabel ? (
                      <span className="mt-0.5 line-clamp-2 block text-xs leading-snug text-grey-700">{card.sublabel}</span>
                    ) : null}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {picked && (
        <div className="mt-2 flex flex-wrap items-center gap-2 border border-black px-3 py-2" role="status">
          <p className="mr-auto text-sm">
            <span className="font-semibold">{picked.label}</span> picked. Place it, or tap the marker on the piece.
          </p>
          <Button
            ref={placeRef}
            type="button"
            size="sm"
            className="rounded-none"
            onClick={() => {
              onPlace(picked);
              returnFocus(picked);
            }}
          >
            Place it
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="rounded-none"
            onClick={() => {
              onPick(null);
              returnFocus(picked);
            }}
          >
            Cancel
          </Button>
        </div>
      )}

      {dragCard &&
        createPortal(
          <div
            ref={ghost}
            aria-hidden
            className="pointer-events-none fixed top-0 left-0 z-50 w-28 border border-black bg-white shadow-lg"
            style={{ transform: `translate(${drag!.x - 56}px, ${drag!.y - 48}px)` }}
          >
            <CardVisual card={dragCard} config={config} options={options} />
            <span className="block truncate px-2 py-1 text-xs font-medium">{dragCard.label}</span>
          </div>,
          document.body,
        )}
    </section>
  );
}

"use client";

// Exploded view and part guide in the 3D scene (FR-05, D-31): the Part wrapper, the selected part's
// glow, part-name label positions and the separation animation. State lives in ./studioStore.

import { createContext, useContext, useEffect, useLayoutEffect, useRef } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { PART_OFFSET, type PartId } from "@/lib/customization/parts";
import type { StudioStore } from "./studioStore";

export { createStudioStore, useStudio, type StudioState, type StudioStore } from "./studioStore";

/** The store for the scene (only the customizer provides one). */
export const StudioContext = createContext<StudioStore | null>(null);
/** Set by models whose parts can be separated (rings and toe rings for now). */
export const PartsScope = createContext(false);

export const easeInOut = (t: number) => t * t * (3 - 2 * t);

const UP = new THREE.Vector3(0, 1, 0);

/**
 * A group that is one part of the ring. It moves out along `dir` when the ring is separated,
 * glows when selected, and selects itself when tapped. Outside the customizer it is a plain group.
 */
export function Part({ id, dir = UP, children }: { id: PartId; dir?: THREE.Vector3; children: React.ReactNode }) {
  const store = useContext(StudioContext);
  const enabled = useContext(PartsScope) && Boolean(store);
  const ref = useRef<THREE.Group>(null);

  useLayoutEffect(() => {
    if (!enabled || !store || !ref.current) return;
    return store.register(id, ref.current);
  }, [enabled, store, id]);

  useFrame(() => {
    const g = ref.current;
    if (!enabled || !store || !g) return;
    const d = PART_OFFSET[id] * store.shown.value;
    g.position.set(dir.x * d, dir.y * d, dir.z * d);
  });

  if (!enabled) return <group>{children}</group>;
  return (
    <group
      ref={ref}
      userData={{ partId: id }}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        if (e.delta > 6) return; // a drag that ended here, not a tap
        e.stopPropagation();
        store!.set({ selected: store!.get().selected === id ? null : id });
      }}
      onPointerOver={(e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation();
        (e.nativeEvent.target as HTMLElement | null)?.style.setProperty("cursor", "pointer");
      }}
      onPointerOut={(e: ThreeEvent<PointerEvent>) => {
        (e.nativeEvent.target as HTMLElement | null)?.style.removeProperty("cursor");
      }}
    >
      {children}
    </group>
  );
}

/** Highlights the selected part with a soft white glow (neutral, never a brand colour — DESIGN.md §11). */
export function PartGlow({ store, reduced }: { store: StudioStore; reduced: boolean }) {
  const lit = useRef(new Set<THREE.Material>());
  useFrame(({ clock }) => {
    const sel = store.get().selected;
    const next = new Set<THREE.Material>();
    if (sel)
      store.objects.get(sel)?.forEach((o) =>
        o.traverse((m) => {
          if (!(m instanceof THREE.Mesh)) return;
          (Array.isArray(m.material) ? m.material : [m.material]).forEach((mat) => mat instanceof THREE.MeshStandardMaterial && next.add(mat));
        }),
      );
    const level = reduced ? 0.22 : 0.16 + 0.1 * Math.sin(clock.elapsedTime * 4);
    next.forEach((mat) => {
      const m = mat as THREE.MeshStandardMaterial;
      m.emissive.setRGB(1, 1, 1);
      // a clear stone turns milky under a strong glow, so stones get a much fainter one
      const see = (m as THREE.MeshPhysicalMaterial).transmission ?? 0;
      m.emissiveIntensity = see > 0 ? level * 0.25 : level;
    });
    lit.current.forEach((mat) => {
      if (next.has(mat)) return;
      const m = mat as THREE.MeshStandardMaterial;
      m.emissive.setRGB(0, 0, 0);
      m.emissiveIntensity = 0;
    });
    lit.current = next;
  });
  return null;
}

/** World-space box of one part (all of its groups). */
export function partBox(store: StudioStore, id: PartId, box = new THREE.Box3()): THREE.Box3 {
  box.makeEmpty();
  store.objects.get(id)?.forEach((o) => box.expandByObject(o));
  return box;
}

const corner = new THREE.Vector3();
const view = new THREE.Box3();
const p = new THREE.Vector3();

/**
 * Positions the part-name labels (DOM buttons in the page) over the canvas by projecting each
 * part's box into the camera's view — not drei <Html>, so labels stay plain, accessible buttons.
 */
export function LabelProjector({ store }: { store: StudioStore }) {
  const box = useRef(new THREE.Box3());
  useFrame(({ camera, size }) => {
    const { labels, parts } = store.get();
    for (const id of parts) {
      const el = store.labelEls.get(id);
      if (!el) continue;
      partBox(store, id, box.current);
      if (!labels || box.current.isEmpty()) {
        el.style.visibility = "hidden";
        continue;
      }
      // the part's box as the camera sees it (x right, y up, z toward the camera)
      view.makeEmpty();
      const { min, max } = box.current;
      for (let i = 0; i < 8; i++) {
        corner.set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z).applyMatrix4(camera.matrixWorldInverse);
        view.expandByPoint(corner);
      }
      const cx = (view.min.x + view.max.x) / 2;
      const cy = (view.min.y + view.max.y) / 2;
      const z = view.max.z;
      // where each label sits: the stone's above it, prongs to the right, head to the left, band below
      const spot = {
        center: { x: cx, y: view.max.y, align: "above" },
        prongs: { x: view.max.x, y: cy, align: "right" },
        setting: { x: view.min.x, y: cy, align: "left" },
        side: { x: view.max.x, y: view.min.y, align: "right" },
        band: { x: cx, y: view.min.y, align: "below" },
      }[id];
      const align = spot.align;
      p.set(spot.x, spot.y, z);
      p.applyMatrix4(camera.projectionMatrix);
      if (p.z > 1) {
        el.style.visibility = "hidden";
        continue;
      }
      const x = (p.x * 0.5 + 0.5) * size.width;
      const y = (-p.y * 0.5 + 0.5) * size.height;
      const shift =
        align === "above"
          ? "translate(-50%, calc(-100% - 6px))"
          : align === "below"
            ? "translate(-50%, 6px)"
            : align === "right"
              ? "translate(8px, -50%)"
              : "translate(calc(-100% - 8px), -50%)";
      el.style.transform = `translate(${x}px, ${y}px) ${shift}`;
      el.style.visibility = x < -40 || y < -40 || x > size.width + 40 || y > size.height + 40 ? "hidden" : "visible";
    }
  });
  return null;
}

/** Keeps `store.shown` moving toward the chosen separation: 400 ms for the button, instant for the slider or reduced motion. */
export function ExplodeDriver({ store, reduced, onChange }: { store: StudioStore; reduced: boolean; onChange?: () => void }) {
  const tween = useRef<{ from: number; to: number; t0: number } | null>(null);
  const raw = useRef(0);
  const frames = useRef(0);
  useEffect(() => () => store.setShown(0), [store]);
  useFrame(() => {
    frames.current += 1;
    if (frames.current % 20 === 0) store.refresh();
    const { explode, animate } = store.get();
    if (!animate || reduced) {
      tween.current = null;
      raw.current = explode;
    } else if (!tween.current || tween.current.to !== explode) {
      tween.current = { from: raw.current, to: explode, t0: performance.now() };
    }
    if (tween.current) {
      const k = Math.min(1, (performance.now() - tween.current.t0) / 400);
      raw.current = tween.current.from + (tween.current.to - tween.current.from) * k;
      if (k >= 1) tween.current = null;
    }
    const next = easeInOut(raw.current);
    const changed = Math.abs(next - store.shown.value) > 1e-4;
    store.setShown(next);
    if (changed) onChange?.();
  });
  return null;
}

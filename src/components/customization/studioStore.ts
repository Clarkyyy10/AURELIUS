"use client";

// Exploded view and part guide state (FR-05, D-31), shared by the page (buttons, part list, part card)
// and the 3D scene. The scene reads it every frame without re-rendering React; the page subscribes
// with useSyncExternalStore. This file loads no 3D code, so the page stays light until the viewer loads.

import { useSyncExternalStore } from "react";
import type { Object3D } from "three";
import { sortParts, type PartId } from "@/lib/customization/parts";

export interface StudioState {
  /** 0 = assembled, 1 = fully separated (the slider's value) */
  explode: number;
  /** animate toward `explode` (the Separate button) instead of jumping (the slider) */
  animate: boolean;
  selected: PartId | null;
  labels: boolean;
  /** parts present in the current piece, in guide order */
  parts: PartId[];
}

export interface StudioStore {
  get(): StudioState;
  set(patch: Partial<StudioState>): void;
  subscribe(listener: () => void): () => void;
  /** scene objects that make up each part (for picking, glow, framing and labels) */
  objects: Map<PartId, Set<Object3D>>;
  register(id: PartId, obj: Object3D): () => void;
  /** re-check which parts have something to draw (an option change can empty a part) */
  refresh(): void;
  /** the eased separation currently drawn (0–1), written by the scene every frame */
  shown: { value: number };
  setShown(value: number): void;
  /** label elements in the page, positioned by the scene */
  labelEls: Map<PartId, HTMLElement>;
}

export function createStudioStore(): StudioStore {
  let state: StudioState = { explode: 0, animate: false, selected: null, labels: true, parts: [] };
  const listeners = new Set<() => void>();
  const objects = new Map<PartId, Set<Object3D>>();
  const emit = () => listeners.forEach((l) => l());
  let pending = 0;
  const shown = { value: 0 };
  const hasMesh = (o: Object3D) => {
    let found = false;
    o.traverse((c) => {
      if ((c as Object3D & { isMesh?: boolean }).isMesh) found = true;
    });
    return found;
  };
  const refresh = () => {
    // a part counts only when it has something to draw (an empty "setting" group on a plain band does not)
    const parts = sortParts([...objects].filter(([, s]) => [...s].some(hasMesh)).map(([id]) => id));
    if (parts.join() !== state.parts.join()) {
      state = { ...state, parts, selected: state.selected && parts.includes(state.selected) ? state.selected : null };
      emit();
    }
  };
  const syncParts = () => {
    // registrations arrive in bursts while the model mounts; publish once per frame
    if (pending) return;
    pending = requestAnimationFrame(() => {
      pending = 0;
      refresh();
    });
  };
  return {
    get: () => state,
    set(patch) {
      state = { ...state, ...patch };
      emit();
    },
    subscribe(l) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    objects,
    register(id, obj) {
      if (!objects.has(id)) objects.set(id, new Set());
      objects.get(id)!.add(obj);
      syncParts();
      return () => {
        objects.get(id)?.delete(obj);
        syncParts();
      };
    },
    refresh,
    shown,
    setShown(value) {
      shown.value = value;
    },
    labelEls: new Map(),
  };
}

export function useStudio(store: StudioStore): StudioState {
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

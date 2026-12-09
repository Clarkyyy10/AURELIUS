"use client";

// Option pictures (FR-01 to FR-05, D-32): each style, setting, band shape, shank, texture and chain
// tile shows a small still picture of the design with that option, drawn by the same 3D engine in the
// customer's current metal and stone. Pictures are made one at a time by a hidden canvas
// (ThumbnailRenderer) in the order tiles come on screen, and kept in memory. No 3D code is loaded here.

import { useEffect, useRef, useSyncExternalStore } from "react";
import type { DesignConfig } from "@/types";
import { useWebGL } from "./webgl";

export interface ThumbJob {
  key: string;
  config: DesignConfig;
}

/** What makes two pictures different. The engraving and notes don't show at this size, so they are left out. */
export function thumbKey(config: DesignConfig): string {
  const { engravingText: _e, notes: _n, ...rest } = config;
  void _e;
  void _n;
  const choices = rest.choices ? Object.fromEntries(Object.entries(rest.choices).sort(([a], [b]) => a.localeCompare(b))) : undefined;
  return JSON.stringify({ ...rest, choices });
}

const MAX = 240;
const done = new Map<string, string | null>();
const queue: ThumbJob[] = [];
const listeners = new Set<() => void>();
let version = 0;
const emit = () => {
  version++;
  listeners.forEach((l) => l());
};

export const thumbs = {
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  version: () => version,
  /** undefined = not made yet, null = could not be made, string = picture (data URL) */
  get: (key: string) => done.get(key),
  request(job: ThumbJob) {
    if (done.has(job.key) || queue.some((j) => j.key === job.key)) return;
    queue.push(job);
    emit();
  },
  /** a tile left the screen before its picture was made: skip it for now */
  cancel(key: string) {
    const i = queue.findIndex((j) => j.key === key);
    if (i >= 0) queue.splice(i, 1);
  },
  next: (): ThumbJob | null => queue[0] ?? null,
  finish(key: string, url: string | null) {
    const i = queue.findIndex((j) => j.key === key);
    if (i >= 0) queue.splice(i, 1);
    done.set(key, url);
    // keep memory bounded: forget the oldest pictures first
    while (done.size > MAX) done.delete(done.keys().next().value as string);
    emit();
  },
};

/**
 * The picture for one option tile. Returns `undefined` while it is being made, `null` when there is
 * none (no WebGL, or it failed), and a data URL when ready. It is only requested while the tile is on screen.
 */
export function useThumbnail<T extends HTMLElement>(config: DesignConfig | null) {
  const ref = useRef<T>(null);
  const webgl = useWebGL();
  const key = config ? thumbKey(config) : null;
  useSyncExternalStore(thumbs.subscribe, thumbs.version, thumbs.version);
  const url = key ? thumbs.get(key) : null;

  useEffect(() => {
    const el = ref.current;
    if (!webgl || !key || !config || !el || thumbs.get(key) !== undefined) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) thumbs.request({ key, config });
        else thumbs.cancel(key);
      },
      { rootMargin: "200px 0px" },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      thumbs.cancel(key);
    };
    // `config` is described exactly by `key`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [webgl, key]);

  return { ref, url: webgl === false ? null : url, enabled: webgl !== false };
}

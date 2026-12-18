"use client";

// FR-05 — 3D viewer that updates whenever an option changes.
// React Three Fiber canvas, limited OrbitControls, gentle auto-rotate that stops on interaction,
// Reset view, fullscreen, studio lighting built from Lightformers (no network download).

import { useEffect, useRef, useState } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { Check, Hand, Maximize2, Minimize2, Minus, Plus, RotateCcw, RotateCw, Tag, UnfoldVertical, Undo2 } from "lucide-react";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { partContext, partInfo, separateUnavailableReason } from "@/lib/customization/parts";
import type { CustomizationOptions, DesignConfig } from "@/types";
import { JewelryScene } from "./JewelryScene";
import type { Anchor } from "@/lib/customization/tray";
import { useStudio, type StudioState, type StudioStore } from "./studioStore";
import { usePrefersReducedMotion, useWebGL } from "./webgl";

export type CaptureFn = () => string | null;

/** Exposes captureSnapshot() through a ref: PNG/JPEG data URL of the current view. */
function SnapshotBridge({ captureRef }: { captureRef?: React.RefObject<CaptureFn | null> }) {
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    if (!captureRef) return;
    captureRef.current = () => {
      try {
        gl.render(scene, camera);
        const src = gl.domElement;
        const max = 640;
        const scale = Math.min(1, max / Math.max(src.width, src.height));
        const c = document.createElement("canvas");
        c.width = Math.round(src.width * scale);
        c.height = Math.round(src.height * scale);
        const ctx = c.getContext("2d")!;
        ctx.fillStyle = "#f5f5f5";
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(src, 0, 0, c.width, c.height);
        return c.toDataURL("image/jpeg", 0.86);
      } catch {
        return null;
      }
    };
    return () => {
      captureRef.current = null;
    };
  }, [gl, scene, camera, captureRef]);
  return null;
}

export interface ViewApi {
  zoom: (f: number) => void;
  turn: (a: number) => void;
  tilt: (a: number) => void;
}

/** Camera moves for the buttons and keys under the viewer: zoom, turn left/right, tilt up/down. */
function ViewBridge({ viewRef }: { viewRef: React.RefObject<ViewApi | null> }) {
  const get = useThree((s) => s.get);
  useEffect(() => {
    viewRef.current = {
      zoom: (factor) => {
        const { camera, controls } = get();
        const c = controls as OrbitControlsImpl | null;
        if (!c) return;
        const offset = camera.position.clone().sub(c.target);
        const d = THREE.MathUtils.clamp(offset.length() * factor, c.minDistance, c.maxDistance);
        camera.position.copy(c.target).add(offset.setLength(d));
        c.update();
      },
      turn: (angle) => {
        const { camera, controls } = get();
        const c = controls as OrbitControlsImpl | null;
        if (!c) return;
        const offset = camera.position
          .clone()
          .sub(c.target)
          .applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
        camera.position.copy(c.target).add(offset);
        c.update();
      },
      tilt: (angle) => {
        const { camera, controls } = get();
        const c = controls as OrbitControlsImpl | null;
        if (!c) return;
        const offset = camera.position.clone().sub(c.target);
        const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), offset).normalize();
        camera.position.copy(c.target).add(offset.applyAxisAngle(right, angle));
        c.update(); // keeps the angle within the allowed range
      },
    };
    return () => {
      viewRef.current = null;
    };
  }, [get, viewRef]);
  return null;
}

export interface JewelryViewerProps {
  /** "below": square buttons under the view (storefront customizer); "overlay": small buttons on the view. */
  controlsPlacement?: "overlay" | "below";
  config: DesignConfig;
  options: CustomizationOptions;
  captureRef?: React.RefObject<CaptureFn | null>;
  autoRotate?: boolean;
  showControls?: boolean;
  className?: string;
  label?: string;
  /** exploded view and part guide state (customizer, "below" placement only) */
  studio?: StudioStore;
  /** drawn over the 3D view from `lg` up (the part card) */
  overlay?: React.ReactNode;
  /** part tray (D-59): a marker on the piece where the picked part goes; tapping it places the part */
  marker?: ViewerMarker | null;
  /** part tray (D-59): changes when a part is placed, for a short scale pop */
  pulseKey?: number;
}

export interface ViewerMarker {
  label: string;
  anchor: Anchor;
  /** set when the part was picked by a tap: the marker is a button that places it */
  onPlace?: () => void;
}

/** One slow turn at most, once (DESIGN.md: the viewer's first rotation never loops). */
const ONE_TURN_MS = (60 / 1.2) * 1000;

export function JewelryViewer({
  config,
  options,
  captureRef,
  autoRotate = true,
  showControls = true,
  controlsPlacement = "overlay",
  className,
  label = "3D preview of your design",
  studio,
  overlay,
  marker,
  pulseKey,
}: JewelryViewerProps) {
  const webgl = useWebGL();
  const reduced = usePrefersReducedMotion();
  const fitRef = useRef<(() => void) | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [interacted, setInteracted] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [spun, setSpun] = useState(false);
  const viewRef = useRef<ViewApi | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setSpun(true), ONE_TURN_MS);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const on = () => setFullscreen(document.fullscreenElement === wrap.current);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);

  if (webgl === false) return <NoWebGL className={className} />;

  if (controlsPlacement === "below") {
    return (
      <StudioViewer
        config={config}
        options={options}
        captureRef={captureRef}
        rotate={autoRotate && !reduced && !interacted && !spun}
        onInteract={() => setInteracted(true)}
        onReset={() => setInteracted(false)}
        fitRef={fitRef}
        viewRef={viewRef}
        wrap={wrap}
        reduced={reduced}
        webgl={Boolean(webgl)}
        showControls={showControls}
        className={className}
        label={label}
        studio={studio}
        overlay={overlay}
        marker={marker ?? null}
        pulseKey={pulseKey ?? 0}
      />
    );
  }

  return (
    <div ref={wrap} className={cn("relative overflow-hidden rounded-none bg-grey-100", className)} role="img" aria-label={label}>
      {webgl && (
        <Canvas dpr={[1, 2]} gl={{ preserveDrawingBuffer: true, antialias: true, toneMapping: THREE.ACESFilmicToneMapping }} shadows={false}>
          <JewelryScene
            config={config}
            options={options}
            autoRotate={autoRotate && !reduced && !interacted && !spun}
            onInteract={() => setInteracted(true)}
            fitRef={fitRef}
          />
          <SnapshotBridge captureRef={captureRef} />
        </Canvas>
      )}
      {showControls && webgl && (
        <div className="absolute right-3 bottom-3 flex gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="bg-paper/90"
            onClick={() => {
              fitRef.current?.();
              setInteracted(false);
            }}
          >
            <RotateCcw className="size-4" /> Reset view
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            className="bg-paper/90"
            aria-label={fullscreen ? "Exit full screen" : "View full screen"}
            onClick={() => (document.fullscreenElement ? void document.exitFullscreen() : void wrap.current?.requestFullscreen?.())}
          >
            {fullscreen ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
          </Button>
        </div>
      )}
      {showControls && webgl && (
        <p className="pointer-events-none absolute top-3 left-3 rounded-sm bg-paper/80 px-2.5 py-1 text-xs text-muted-foreground">
          Drag to rotate · scroll or pinch to zoom
        </p>
      )}
    </div>
  );
}

/** Rough check for phones and tablets that can't afford fire (dispersion) at a smooth frame rate. */
function canAffordFire(): boolean {
  if (typeof navigator === "undefined") return false;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  const cores = navigator.hardwareConcurrency ?? 8;
  return memory > 4 && cores > 4;
}

const isCoarse = () => typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches === true;

const square =
  "flex size-11 items-center justify-center border border-black bg-white text-black hover:bg-grey-100 disabled:border-dashed disabled:border-grey-300 disabled:text-grey-400";
const toggle = (on: boolean) =>
  cn(
    "inline-flex min-h-11 items-center gap-2 border bg-white px-3 text-[15px] font-medium text-black hover:bg-grey-50 disabled:border-dashed disabled:border-grey-300 disabled:text-grey-400 disabled:hover:bg-white",
    on ? "border-black shadow-[inset_0_0_0_1px_#000]" : "border-grey-500",
  );

/**
 * The customizer's viewer (FR-05, D-31): a neutral dark studio, square view buttons under it,
 * the exploded view ("Separate the parts"), part names over the piece, and the parts list —
 * the keyboard and screen-reader way to do what tapping the piece does.
 */
function StudioViewer({
  config,
  options,
  captureRef,
  rotate,
  onInteract,
  onReset,
  fitRef,
  viewRef,
  wrap,
  reduced,
  webgl,
  showControls,
  className,
  label,
  studio,
  overlay,
  marker,
  pulseKey,
}: {
  config: DesignConfig;
  options: CustomizationOptions;
  captureRef?: React.RefObject<CaptureFn | null>;
  rotate: boolean;
  onInteract: () => void;
  onReset: () => void;
  fitRef: React.RefObject<(() => void) | null>;
  viewRef: React.RefObject<ViewApi | null>;
  wrap: React.RefObject<HTMLDivElement | null>;
  reduced: boolean;
  webgl: boolean;
  showControls: boolean;
  className?: string;
  label: string;
  studio?: StudioStore;
  overlay?: React.ReactNode;
  marker: ViewerMarker | null;
  pulseKey: number;
}) {
  const store = studio ?? null;
  const markerEl = useRef<HTMLButtonElement>(null);
  const state = useStudio(store ?? EMPTY_STORE);
  const [coarse] = useState(isCoarse);
  const [fire] = useState(() => canAffordFire() && !reduced);
  const [touchRotate, setTouchRotate] = useState(false);
  const down = useRef<{ x: number; y: number } | null>(null);
  const ctx = partContext(config, options);
  const isRing = config.productType === "ring" || config.productType === "toe_ring";
  const reason = separateUnavailableReason(state.parts, isRing);
  const separated = state.explode > 0.5;
  const controlsEnabled = !coarse || touchRotate;

  const view = (move: keyof ViewApi, amount: number) => {
    onInteract();
    viewRef.current?.[move](amount);
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    const v = viewRef.current;
    if (!v) return;
    const keys: Record<string, () => void> = {
      ArrowLeft: () => v.turn(-Math.PI / 16),
      ArrowRight: () => v.turn(Math.PI / 16),
      ArrowUp: () => v.tilt(-Math.PI / 24),
      ArrowDown: () => v.tilt(Math.PI / 24),
      "+": () => v.zoom(0.85),
      "=": () => v.zoom(0.85),
      "-": () => v.zoom(1.18),
      "0": () => {
        fitRef.current?.();
        onReset();
      },
      Escape: () => store?.set({ selected: null }),
    };
    const fn = keys[e.key];
    if (!fn) return;
    e.preventDefault();
    onInteract();
    fn();
  };

  return (
    <div>
      <div
        ref={wrap}
        className={cn("relative overflow-hidden rounded-none bg-[#202020] focus-visible:outline-offset-2", className)}
        role="region"
        aria-label={`${label}. Arrow keys turn it, plus and minus zoom, 0 resets the view.`}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onPointerDown={(e) => (down.current = { x: e.clientX, y: e.clientY })}
      >
        {webgl && (
          <Canvas
            dpr={[1, 2]}
            gl={{ preserveDrawingBuffer: true, antialias: true, toneMapping: THREE.ACESFilmicToneMapping }}
            shadows={false}
            onPointerMissed={(e) => {
              // tapping empty space clears the selected part (a drag that ends there does not)
              const d = down.current;
              if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) return;
              store?.set({ selected: null });
            }}
          >
            <JewelryScene
              config={config}
              options={options}
              autoRotate={rotate}
              onInteract={onInteract}
              fitRef={fitRef}
              background="#202020"
              studio={store ?? undefined}
              fire={fire}
              reducedMotion={reduced}
              controlsEnabled={controlsEnabled}
              marker={marker ? { getEl: () => markerEl.current, anchor: marker.anchor } : null}
              pulseKey={pulseKey}
            />
            <SnapshotBridge captureRef={captureRef} />
            <ViewBridge viewRef={viewRef} />
          </Canvas>
        )}
        {store && !reason && (
          // Part names over the piece. Positioned every frame by the scene (LabelProjector).
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            {state.parts.map((id) => (
              <button
                key={id}
                type="button"
                tabIndex={-1}
                ref={(el) => {
                  if (el) store.labelEls.set(id, el);
                  else store.labelEls.delete(id);
                }}
                style={{ visibility: "hidden" }}
                onClick={() => store.set({ selected: state.selected === id ? null : id })}
                aria-pressed={state.selected === id}
                className={cn(
                  "pointer-events-auto absolute top-0 left-0 flex items-center gap-1 border bg-white px-2 py-1 text-xs leading-4 font-medium whitespace-nowrap text-black",
                  state.selected === id ? "border-black shadow-[inset_0_0_0_1px_#000]" : "border-grey-500",
                )}
              >
                {partInfo(id, ctx).title}
                {state.selected === id && <Check className="size-3" aria-hidden />}
              </button>
            ))}
          </div>
        )}
        {marker && (
          // Where the picked part goes (D-59 S1). Positioned every frame by the scene (MarkerProjector).
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            <button
              ref={markerEl}
              type="button"
              aria-label={marker.label}
              disabled={!marker.onPlace}
              onClick={marker.onPlace}
              style={{ visibility: "hidden" }}
              className={cn(
                "absolute top-0 left-0 flex size-11 items-center justify-center rounded-full border-2 border-black bg-white/90 text-black",
                marker.onPlace ? "pointer-events-auto" : "pointer-events-none",
              )}
            >
              <Plus className="size-5" strokeWidth={2.5} aria-hidden />
              <span className="absolute top-full mt-1 border border-black bg-white px-1.5 py-0.5 text-[11px] leading-4 font-medium whitespace-nowrap">
                {marker.label}
              </span>
            </button>
          </div>
        )}
        {overlay && <div className="absolute top-3 right-3 hidden max-h-[calc(100%-1.5rem)] w-72 overflow-y-auto lg:block">{overlay}</div>}
      </div>

      {showControls && webgl && (
        <>
          <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="3D view controls">
            <button type="button" className={square} aria-label="Zoom in" onClick={() => view("zoom", 0.8)}>
              <Plus className="size-5" aria-hidden />
            </button>
            <button type="button" className={square} aria-label="Zoom out" onClick={() => view("zoom", 1.25)}>
              <Minus className="size-5" aria-hidden />
            </button>
            <button type="button" className={square} aria-label="Turn left" onClick={() => view("turn", -Math.PI / 8)}>
              <RotateCcw className="size-5" aria-hidden />
            </button>
            <button type="button" className={square} aria-label="Turn right" onClick={() => view("turn", Math.PI / 8)}>
              <RotateCw className="size-5" aria-hidden />
            </button>
            <button
              type="button"
              className="ml-2 flex min-h-11 items-center gap-2 px-2 text-[17px] text-black hover:underline"
              onClick={() => {
                store?.set({ selected: null });
                fitRef.current?.();
                onReset();
              }}
            >
              <Undo2 className="size-4" aria-hidden /> Reset view
            </button>
          </div>

          {store && (
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2" role="group" aria-label="Ring parts">
              <button
                type="button"
                className={toggle(separated)}
                aria-pressed={separated}
                disabled={Boolean(reason)}
                onClick={() => store.set({ explode: separated ? 0 : 1, animate: true })}
              >
                <UnfoldVertical className="size-4" aria-hidden />
                {separated ? "Put the parts back" : "Separate the parts"}
              </button>
              <label className="flex min-h-11 items-center gap-2 text-[15px] text-grey-700">
                <span className="sr-only">How far apart</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={Math.round(state.explode * 100)}
                  disabled={Boolean(reason)}
                  onChange={(e) => store.set({ explode: Number(e.target.value) / 100, animate: false })}
                  className="w-28 accent-black disabled:opacity-40"
                  aria-valuetext={`${Math.round(state.explode * 100)}% apart`}
                />
                <span className="w-10 text-right tabular-nums" aria-hidden>
                  {Math.round(state.explode * 100)}%
                </span>
              </label>
              <button
                type="button"
                className={toggle(state.labels)}
                aria-pressed={state.labels}
                disabled={Boolean(reason)}
                onClick={() => store.set({ labels: !state.labels })}
              >
                <Tag className="size-4" aria-hidden /> Part names
              </button>
              {coarse && (
                <button type="button" className={toggle(touchRotate)} aria-pressed={touchRotate} onClick={() => setTouchRotate((v) => !v)}>
                  <Hand className="size-4" aria-hidden /> Rotate
                </button>
              )}
            </div>
          )}
          {store && reason && <p className="mt-2 text-[15px] text-grey-700">{reason}</p>}

          {store && !reason && state.parts.length > 0 && (
            <div className="mt-4">
              <p className="text-[15px] font-semibold" id="ring-parts-title">
                Parts of this ring
              </p>
              <div className="mt-2 flex flex-wrap gap-2" role="group" aria-labelledby="ring-parts-title">
                {state.parts.map((id) => (
                  <button
                    key={id}
                    type="button"
                    className={cn(toggle(state.selected === id), "relative", state.selected === id && "pr-8")}
                    aria-pressed={state.selected === id}
                    onClick={() => store.set({ selected: state.selected === id ? null : id })}
                  >
                    {partInfo(id, ctx).title}
                    {state.selected === id && <Check className="absolute top-1/2 right-2.5 size-4 -translate-y-1/2" aria-hidden />}
                  </button>
                ))}
              </div>
            </div>
          )}

          <p className="mt-3 text-[15px] text-grey-700">
            {coarse && !touchRotate
              ? "Tap a part to learn about it. Tap Rotate to turn the piece with your finger."
              : store && !reason
                ? "Drag to rotate. Scroll or pinch to zoom. Tap a part to learn about it."
                : "Drag to rotate. Scroll or pinch to zoom."}
          </p>
        </>
      )}
    </div>
  );
}

const EMPTY_STATE: StudioState = { explode: 0, animate: false, selected: null, labels: false, parts: [] };
const EMPTY_STORE: StudioStore = {
  get: () => EMPTY_STATE,
  set: () => undefined,
  subscribe: () => () => undefined,
  objects: new Map(),
  register: () => () => undefined,
  refresh: () => undefined,
  shown: { value: 0 },
  setShown: () => undefined,
  labelEls: new Map(),
};

/** NFR compatibility: clear message instead of a blank viewer. */
export function NoWebGL({ className }: { className?: string }) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-3 rounded-lg border border-line bg-paper p-6 text-center", className)} role="status">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/placeholders/no-webgl.svg" alt="Illustration of a ring" className="w-40 max-w-full rounded-xl" />
      <p className="max-w-sm text-sm text-muted-foreground">
        3D preview isn&apos;t supported on this device or browser. You can still choose your options and submit your design.
      </p>
    </div>
  );
}

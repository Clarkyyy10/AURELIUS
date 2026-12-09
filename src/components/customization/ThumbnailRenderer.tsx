"use client";

// Makes the option pictures (D-32): one small hidden canvas keeps a single 3D scene and swaps in each
// tile's design in turn, waits until the piece has finished drawing, then saves a still image.

import { useRef, useSyncExternalStore } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { CustomizationOptions } from "@/types";
import { JewelryScene } from "./JewelryScene";
import { thumbs, type ThumbJob } from "./thumbnails";

const W = 240;
const H = 180;

/** Waits for the piece to settle (fonts and models load, the camera frames it), then captures. */
function Capture({ job }: { job: ThumbJob }) {
  const state = useRef({ key: "", frames: 0, meshes: -1, stable: 0 });
  useFrame(({ gl, scene, camera }) => {
    const s = state.current;
    if (s.key !== job.key) Object.assign(s, { key: job.key, frames: 0, meshes: -1, stable: 0 });
    s.frames++;
    let meshes = 0;
    scene.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && (o.name === "metal" || o.name === "stone")) meshes++;
    });
    s.stable = meshes > 0 && meshes === s.meshes ? s.stable + 1 : 0;
    s.meshes = meshes;
    const ready = s.frames >= 10 && s.stable >= 4;
    if (!ready && s.frames < 240) return;
    try {
      gl.render(scene, camera);
      const url = ready ? gl.domElement.toDataURL("image/webp", 0.85) : null;
      thumbs.finish(job.key, url && url.startsWith("data:image") ? url : null);
    } catch {
      thumbs.finish(job.key, null);
    }
  });
  return null;
}

export function ThumbnailRenderer({ options }: { options: CustomizationOptions }) {
  const job = useSyncExternalStore(thumbs.subscribe, thumbs.next, () => null);
  return (
    <div aria-hidden style={{ position: "fixed", left: -10000, top: 0, width: W, height: H, pointerEvents: "none" }}>
      <Canvas
        frameloop={job ? "always" : "never"}
        dpr={1}
        style={{ width: W, height: H }}
        gl={{ preserveDrawingBuffer: true, antialias: true, toneMapping: THREE.ACESFilmicToneMapping }}
      >
        {job && (
          <>
            <JewelryScene config={job.config} options={options} autoRotate={false} enableRotate={false} enableZoom={false} background="#f5f5f5" thumbnail />
            <Capture job={job} />
          </>
        )}
      </Canvas>
    </div>
  );
}

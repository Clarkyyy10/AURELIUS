"use client";

// The 3D side of the part tray (D-59): the drop marker that shows where a picked part goes (S1), and
// a short scale pop when a part is placed (S2). Both read the piece already drawn: no new geometry.

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { Anchor } from "@/lib/customization/tray";

const box = new THREE.Box3();
const stones = new THREE.Box3();
const p = new THREE.Vector3();

/** Moves the marker (an HTML button over the canvas) to the anchor point on the piece, every frame. */
export function MarkerProjector({
  getEl,
  anchor,
  piece,
  isRing,
}: {
  getEl: () => HTMLElement | null;
  anchor: Anchor;
  piece: React.RefObject<THREE.Group | null>;
  isRing: boolean;
}) {
  const point = useRef(new THREE.Vector3());
  const frame = useRef(0);
  const found = useRef(false);
  useFrame(({ camera, size }) => {
    const node = getEl();
    const group = piece.current;
    if (!node || !group) return;
    // the piece's box is measured every few frames (parts move when separated), projected every frame
    if (frame.current++ % 8 === 0) {
      box.makeEmpty();
      stones.makeEmpty();
      group.updateWorldMatrix(true, true);
      group.traverse((o) => {
        if (!(o as THREE.Mesh).isMesh) return;
        if (o.name === "stone") stones.expandByObject(o);
        else if (o.name === "metal") box.expandByObject(o);
      });
      if (box.isEmpty()) box.copy(stones);
      found.current = !box.isEmpty();
      if (found.current) {
        const useStone = (anchor === "stone" || anchor === "center") && !stones.isEmpty();
        const b = useStone ? stones : box;
        b.getCenter(point.current);
        if (!useStone && (anchor === "top" || (anchor === "center" && isRing))) point.current.y = b.max.y;
        if (!useStone && anchor === "bottom") point.current.y = b.min.y;
      }
    }
    if (!found.current) {
      node.style.visibility = "hidden";
      return;
    }
    p.copy(point.current).project(camera);
    if (p.z > 1) {
      node.style.visibility = "hidden";
      return;
    }
    const x = (p.x * 0.5 + 0.5) * size.width;
    const y = (-p.y * 0.5 + 0.5) * size.height;
    node.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
    node.style.visibility = "visible";
  });
  return null;
}

/** A short scale pop of the piece each time `pulseKey` changes (S2). Off under reduced motion. */
export function PiecePulse({ piece, pulseKey, reduced }: { piece: React.RefObject<THREE.Group | null>; pulseKey: number; reduced: boolean }) {
  const last = useRef(pulseKey);
  const t = useRef(-1);
  useFrame((_, dt) => {
    const g = piece.current;
    if (!g) return;
    if (last.current !== pulseKey) {
      last.current = pulseKey;
      if (!reduced) t.current = 0;
    }
    if (t.current < 0) return;
    t.current += dt;
    const k = Math.min(t.current / 0.28, 1);
    g.scale.setScalar(1 + 0.07 * Math.sin(Math.PI * k));
    if (k >= 1) {
      g.scale.setScalar(1);
      t.current = -1;
    }
  });
  return null;
}

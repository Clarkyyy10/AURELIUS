"use client";

// Gemstones for every cut (D-25). Each cut is built from its real outline (seen from above): a faceted
// crown with a flat table on top, and a pavilion that tapers to a point (culet) underneath.
// Table faces +Y. `r` is the girdle "radius" (half the stone's width).

import { createContext, useContext, useMemo } from "react";
import * as THREE from "three";
import type { CutOption, GemstoneOption } from "@/types";

/** The outline of each cut, as points around the girdle (unit size: width ≈ 2 along x). */
export function outline(cut: string): THREE.Vector2[] {
  const pts: THREE.Vector2[] = [];
  const ring = (n: number, fx: (a: number) => number, fy: (a: number) => number) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      pts.push(new THREE.Vector2(fx(a), fy(a)));
    }
  };
  const cutCorners = (w: number, h: number, c: number) =>
    [
      [w, h - c],
      [w - c, h],
      [-w + c, h],
      [-w, h - c],
      [-w, -h + c],
      [-w + c, -h],
      [w - c, -h],
      [w, -h + c],
    ].forEach(([x, y]) => pts.push(new THREE.Vector2(x, y)));
  switch (cut) {
    case "oval":
      ring(
        24,
        (a) => 1.3 * Math.cos(a),
        (a) => 0.9 * Math.sin(a),
      );
      break;
    case "princess":
      [
        [1, 1],
        [-1, 1],
        [-1, -1],
        [1, -1],
      ].forEach(([x, y]) => pts.push(new THREE.Vector2(x * 0.85, y * 0.85)));
      break;
    case "cushion":
      // a square with softly rounded corners
      ring(
        32,
        (a) => Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.55,
        (a) => Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.55,
      );
      pts.forEach((p) => p.multiplyScalar(0.92));
      break;
    case "emerald":
      cutCorners(1.2, 0.85, 0.28);
      break;
    case "asscher":
      cutCorners(0.9, 0.9, 0.32);
      break;
    case "radiant":
      cutCorners(1.1, 0.85, 0.2);
      break;
    case "baguette":
      cutCorners(1.35, 0.55, 0.04);
      break;
    case "marquise":
      // two arcs meeting in points at each end
      for (let i = 0; i <= 12; i++) {
        const t = -1 + (i / 12) * 2;
        pts.push(new THREE.Vector2(1.45 * t, 0.7 * (1 - t * t)));
      }
      for (let i = 11; i > 0; i--) {
        const t = -1 + (i / 12) * 2;
        pts.push(new THREE.Vector2(1.45 * t, -0.7 * (1 - t * t)));
      }
      break;
    case "pear":
      // round at one end, pointed at the other
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const x = Math.cos(a);
        const taper = x > 0 ? 1 - 0.65 * x * x : 1;
        pts.push(new THREE.Vector2(x * (x > 0 ? 1.45 : 1), Math.sin(a) * taper));
      }
      break;
    case "heart":
      for (let i = 0; i < 32; i++) {
        const t = (i / 32) * Math.PI * 2;
        // classic heart curve, point toward −y
        const x = 16 * Math.sin(t) ** 3;
        const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
        pts.push(new THREE.Vector2(x / 16, y / 16 + 0.1));
      }
      break;
    default: // round brilliant
      ring(16, Math.cos, Math.sin);
  }
  return pts;
}

const STEP_CUTS = ["emerald", "asscher", "baguette"];

/**
 * Faceted stone geometry, built from the cut's outline (FR-05, D-31).
 * Brilliant-style cuts (round, oval, princess, cushion, pear, marquise, heart, radiant): table, star
 * facets, kite-shaped bezel facets, upper girdle facets, a thin girdle, lower girdle facets and
 * pavilion mains meeting at the culet — the facet pattern of a real round brilliant, stretched to
 * the outline. Step cuts (emerald, asscher, baguette): rows of long facets parallel to the edge.
 */
export function stoneGeometry(cutKey: string, r: number): THREE.BufferGeometry {
  const pts = outline(cutKey);
  const n = pts.length;
  const step = STEP_CUTS.includes(cutKey);
  const crownH = r * (step ? 0.22 : 0.3);
  const pavilionD = r * (step ? 0.7 : 0.85);
  const girdle = r * 0.025;
  const pos: number[] = [];
  const P = (p: THREE.Vector2, y: number, s = 1) => new THREE.Vector3(p.x * r * s, y, -p.y * r * s);
  const mid = (i: number) =>
    pts[i]
      .clone()
      .add(pts[(i + 1) % n])
      .multiplyScalar(0.5);
  const centre = new THREE.Vector3(0, (crownH - pavilionD) * 0.3, 0);
  const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    // wind every facet so it faces away from the stone's middle (flat-shaded, so no shared normals)
    const nrm = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
    const out = new THREE.Vector3().add(a).add(b).add(c).divideScalar(3).sub(centre);
    if (nrm.dot(out) < 0) pos.push(a.x, a.y, a.z, c.x, c.y, c.z, b.x, b.y, b.z);
    else pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  };
  const quad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) => {
    tri(a, b, c);
    tri(a, c, d);
  };
  const ringQuads = (A: THREE.Vector3[], B: THREE.Vector3[]) => {
    for (let i = 0; i < n; i++) quad(A[i], A[(i + 1) % n], B[(i + 1) % n], B[i]);
  };
  const G = pts.map((p) => P(p, girdle));
  const Gb = pts.map((p) => P(p, -girdle));
  ringQuads(G, Gb); // the girdle, a thin band around the widest part

  if (step) {
    const s1 = pts.map((p) => P(p, crownH * 0.55, 0.86));
    const table = pts.map((p) => P(p, crownH, 0.72));
    ringQuads(G, s1);
    ringQuads(s1, table);
    const tc = new THREE.Vector3(0, crownH, 0);
    for (let i = 0; i < n; i++) tri(tc, table[i], table[(i + 1) % n]);
    const p1 = pts.map((p) => P(p, -pavilionD * 0.45, 0.66));
    const p2 = pts.map((p) => P(p, -pavilionD * 0.8, 0.3));
    ringQuads(Gb, p1);
    ringQuads(p1, p2);
    const keel = new THREE.Vector3(0, -pavilionD, 0);
    for (let i = 0; i < n; i++) tri(p2[i], p2[(i + 1) % n], keel);
  } else {
    const T = pts.map((p) => P(p, crownH, 0.57));
    const M = pts.map((_, i) => P(mid(i), crownH * 0.52, 0.84));
    const L = pts.map((_, i) => P(mid(i), -pavilionD * 0.55, 0.47));
    const table = new THREE.Vector3(0, crownH, 0);
    const culet = new THREE.Vector3(0, -pavilionD, 0);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const h = (i + n - 1) % n;
      tri(table, T[i], T[j]); // table
      tri(T[i], T[j], M[i]); // star facet
      quad(T[i], M[h], G[i], M[i]); // bezel facet (kite)
      tri(M[i], G[i], G[j]); // upper girdle facet
      tri(Gb[i], Gb[j], L[i]); // lower girdle facet
      quad(Gb[i], L[h], culet, L[i]); // pavilion main
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** Fire (rainbow flashes from dispersion) is drawn only on devices that can afford it. */
export const FireContext = createContext(false);

export function cutKeyOf(cut: CutOption | null | undefined): string {
  return (cut?.label ?? "round").toLowerCase();
}

/** Accent stones in halos, clusters and pavé are white (like small diamonds / CZ). */
export const ACCENT_GEM: GemstoneOption = { id: "accent", label: "Accent", basePrice: 0, colorHex: "#FFFFFF", ior: 2.4, active: true };

export function GemMaterial({ gem }: { gem: GemstoneOption }) {
  if (gem.surface === "pearl") {
    return (
      <meshPhysicalMaterial
        color={gem.colorHex}
        roughness={0.25}
        metalness={0}
        sheen={1}
        sheenColor="#ffe8f0"
        sheenRoughness={0.4}
        clearcoat={1}
        clearcoatRoughness={0.15}
        iridescence={0.5}
        envMapIntensity={1.2}
      />
    );
  }
  if (gem.surface === "opal") {
    return (
      <meshPhysicalMaterial
        color={gem.colorHex}
        roughness={0.15}
        metalness={0}
        transmission={0.25}
        thickness={0.5}
        iridescence={1}
        iridescenceIOR={1.6}
        clearcoat={1}
        envMapIntensity={1.6}
      />
    );
  }
  // Partly transparent with strong reflections and flat facets, so stones read as cut gems
  // (fully transparent glass looks empty against a light background).
  const clear = gem.colorHex.toLowerCase() === "#ffffff" || gem.colorHex.toLowerCase() === "#f4f6fa";
  return <TransparentGem gem={gem} clear={clear} />;
}

function TransparentGem({ gem, clear }: { gem: GemstoneOption; clear: boolean }) {
  const fire = useContext(FireContext);
  return (
    <meshPhysicalMaterial
      color={gem.colorHex}
      metalness={clear ? 0.25 : 0.1}
      roughness={0}
      transmission={clear ? 0.55 : 0.4}
      thickness={0.6}
      ior={gem.ior}
      attenuationColor={gem.colorHex}
      attenuationDistance={0.4}
      specularIntensity={1}
      clearcoat={1}
      clearcoatRoughness={0}
      envMapIntensity={clear ? 3.5 : 2.5}
      iridescence={clear ? 0.35 : 0}
      // fire: white light split into colours by the stone (diamond-like stones show the most)
      dispersion={fire ? (clear ? 5 : 1) : 0}
      flatShading
    />
  );
}

/** A single stone with its table facing +Y. Pearls are smooth spheres; long cuts point along +X. */
export function Stone({ gem, cut, r }: { gem: GemstoneOption; cut: CutOption | null; r: number }) {
  const key = cutKeyOf(cut);
  const geometry = useMemo(() => (gem.surface === "pearl" ? new THREE.SphereGeometry(r * 0.95, 32, 24) : stoneGeometry(key, r)), [gem.surface, key, r]);
  return (
    <mesh geometry={geometry} name="stone">
      <GemMaterial gem={gem} />
    </mesh>
  );
}

// ---------------------------------------------------------------- metal surface texture

/** Metal texture chosen for the whole piece (polished, satin, brushed, hammered…). */
export const TextureContext = createContext<string | undefined>(undefined);
export const useTextureKey = () => useContext(TextureContext);

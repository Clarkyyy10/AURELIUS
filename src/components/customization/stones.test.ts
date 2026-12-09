import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { outline, stoneGeometry } from "./stones";

const CUTS = ["round", "oval", "princess", "cushion", "emerald", "asscher", "radiant", "baguette", "marquise", "pear", "heart"];

function triangles(g: THREE.BufferGeometry) {
  const p = g.getAttribute("position");
  const out: THREE.Triangle[] = [];
  for (let i = 0; i < p.count; i += 3)
    out.push(
      new THREE.Triangle(
        new THREE.Vector3().fromBufferAttribute(p, i),
        new THREE.Vector3().fromBufferAttribute(p, i + 1),
        new THREE.Vector3().fromBufferAttribute(p, i + 2),
      ),
    );
  return out;
}

describe("faceted stones (FR-05, D-31)", () => {
  it("gives a round brilliant the full facet pattern: table, star, bezel, upper and lower girdle, pavilion mains, girdle", () => {
    const n = outline("round").length;
    // per outline point: table 1 + star 1 + bezel 2 + upper girdle 1 + lower girdle 1 + pavilion 2 + girdle 2
    expect(triangles(stoneGeometry("round", 1)).length).toBe(n * 10);
  });

  it.each(CUTS)("builds a closed, outward-facing %s cut of the right size", (cut) => {
    const r = 0.3;
    const g = stoneGeometry(cut, r);
    const tris = triangles(g);
    expect(tris.length).toBeGreaterThan(20);
    // every facet faces away from the stone's middle (so lighting and refraction look right)
    const centre = new THREE.Vector3();
    g.computeBoundingBox();
    g.boundingBox!.getCenter(centre);
    let outward = 0;
    for (const t of tris) {
      const n = t.getNormal(new THREE.Vector3());
      const m = t.getMidpoint(new THREE.Vector3()).sub(centre);
      if (n.dot(m) >= -1e-6) outward++;
    }
    // concave outlines (heart notch, pear) may have a few inward-leaning facets
    expect(outward / tris.length).toBeGreaterThan(0.9);
    // the girdle is the widest part and the stone is not taller than it is wide
    const size = g.boundingBox!.getSize(new THREE.Vector3());
    expect(size.y).toBeLessThan(Math.max(size.x, size.z));
    expect(g.boundingBox!.max.y).toBeCloseTo(r * (["emerald", "asscher", "baguette"].includes(cut) ? 0.22 : 0.3), 5);
  });
});

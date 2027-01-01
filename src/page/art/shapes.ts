import * as THREE from "three";
import { SEABED } from "../../match/tuning.js";
import { bedAt, type Cone } from "./land.js";

/** World positions as texture coordinates, so that neighboring pieces of ground match. */
function flatten(g: THREE.BufferGeometry, x = 0, z = 0) { const p = g.attributes.position!, uv = g.attributes.uv!; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) + x, -(p.getZ(i) + z)); }

/** One cone of ground. Points close to its edge keep the flat parts flat under the light. */
export function coneMesh(c: Cone, m: THREE.Material, sink = 0.02, soft = 0.7): THREE.Mesh {
    const at = (r: number) => c.high + (c.low - c.high) * (r - c.top) / (c.foot - c.top), steps = 6, line: [number, number][] = [[c.foot, c.low - 0.3]];
    for (let i = 0; i < steps; i++) { const r = c.foot - 0.4 - (c.foot - c.top - 0.4 - soft) * (i / (steps - 1)); line.push([r, at(r)]); }
    line.push([c.top, c.high], [c.top - soft, c.high], [0.01, c.high]);
    const g = new THREE.LatheGeometry(line.map(([x, y]) => new THREE.Vector2(x, y - sink)), 96); flatten(g, c.x, c.z);
    const o = new THREE.Mesh(g, m); o.position.set(c.x, 0, c.z); o.receiveShadow = true; o.renderOrder = -20; o.updateMatrix(); o.matrixAutoUpdate = false; return o;
}
/** The seabed between and around the islands. */
export function seabed(m: THREE.Material): THREE.Mesh {
    const g = new THREE.CircleGeometry(3000, 64).rotateX(-Math.PI / 2); flatten(g);
    const o = new THREE.Mesh(g, m); o.position.y = SEABED - 0.05; o.receiveShadow = true; o.renderOrder = -21; o.updateMatrix(); o.matrixAutoUpdate = false; return o;
}
/** A path that lies on the ground, up and down slopes too. */
export function trail(points: readonly (readonly [number, number])[], wide: number, m: THREE.Material, lift = 0.02, order = -16): THREE.Mesh {
    const line: [number, number][] = [], pos: number[] = [], uv: number[] = [], idx: number[] = [], across = 6;
    points.forEach(([x, z], i) => { if (!i) { line.push([x, z]); return; } const [a, b] = points[i - 1]!, n = Math.max(1, Math.ceil(Math.hypot(x - a, z - b) / 0.5)); for (let k = 1; k <= n; k++) line.push([a + (x - a) * k / n, b + (z - b) * k / n]); });
    line.forEach(([x, z], i) => {
        const [a, b] = line[Math.max(0, i - 1)]!, [c, d] = line[Math.min(line.length - 1, i + 1)]!, l = Math.hypot(c - a, d - b) || 1, sx = -(d - b) / l, sz = (c - a) / l;
        for (let k = 0; k <= across; k++) { const s = (k / across - 0.5) * wide * (1 + 0.05 * Math.sin(i * 0.33 + k)), px = x + sx * s, pz = z + sz * s; pos.push(px, bedAt(px, pz) + lift, pz); uv.push(px, -pz); }
        if (i) for (let k = 0; k < across; k++) { const q = i * (across + 1) + k, p = q - across - 1; idx.push(p, p + 1, q + 1, p, q + 1, q); }
    });
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    // Whichever way the line runs, the upper side is the one to see
    if (g.attributes.normal!.getY(0) < 0) { for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1]!, idx[i]!]; g.setIndex(idx); g.computeVertexNormals(); }
    const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.renderOrder = order; o.matrixAutoUpdate = false; return o;
}
/** Small lamps that glow by themselves. */
export function lamps(at: readonly (readonly [number, number, number])[], r: number, color: THREE.Color): THREE.InstancedMesh {
    const o = new THREE.InstancedMesh(new THREE.SphereGeometry(r, 10, 8), new THREE.MeshBasicMaterial({ color }), at.length), m = new THREE.Matrix4();
    at.forEach(([x, y, z], i) => o.setMatrixAt(i, m.makeTranslation(x, y, z))); o.frustumCulled = false; return o;
}

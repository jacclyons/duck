import * as THREE from "three";
import { ISLAND, SEABED, SEABED_R } from "../../match/tuning.js";

/** The ground as the match built it: cut-off cones, each with a radius and a height at its top and at its foot. */
export interface Cone { x: number; z: number; top: number; high: number; foot: number; low: number }
export interface Plank { at: THREE.Vector3; turn: THREE.Quaternion; wide: number; long: number }

const MOST = 8;
let cones: readonly Cone[] = [{ x: 0, z: 0, top: ISLAND, high: 0, foot: SEABED_R, low: SEABED }];
/** The islands for the shaders: the middle, the shore's radius and the radius at the seabed. */
export const isles = { list: { value: Array.from({ length: MOST }, () => new THREE.Vector4(1e5, 1e5, 1, 2)) }, count: { value: 1 } };
/** The map on the screen. */
export const shown = { map: -1 };
/** Shared by everything that leans in the wind. */
export const wind = { value: 0 };

export function setLand(list: readonly Cone[]) {
    cones = list; const shores = shoresOf(list);
    isles.list.value.forEach((v, i) => { const c = shores[i]; if (c) v.set(c.x, c.z, c.top, c.foot); else v.set(1e5, 1e5, 1, 2); }); isles.count.value = Math.min(MOST, shores.length);
}
export const shoresOf = (list: readonly Cone[] = cones): Cone[] => list.filter((c) => c.low <= SEABED);

/** How high the ground is, small hills aside: on the islands and their mountains, and on the slopes down to the seabed. */
export function bedAt(x: number, z: number): number {
    let best = SEABED;
    for (const c of cones) { const d = Math.hypot(x - c.x, z - c.z); if (d < c.foot) best = Math.max(best, d <= c.top ? c.high : c.high + (c.low - c.high) * (d - c.top) / (c.foot - c.top)); }
    return best;
}

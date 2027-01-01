import * as THREE from "three";
import { ISLAND } from "../../match/tuning.js";
import { caustics } from "../underwater.js";
import { Flat, surfaces } from "./ground.js";
import { Kit, random, Tile } from "./kit.js";
import { bedAt, type Cone, shoresOf } from "./land.js";
import { coneMesh, lamps, seabed, trail } from "./shapes.js";

/** The frozen lake, where Peak.build puts it. */
export const LAKE = { x: 0, z: 92, r: 24 };

/** The ground of Mount Waddle: snow on everything above the beach, trodden paths, and ice. */
export function makeSnow(scene: THREE.Object3D, facade: THREE.Material, cones: readonly Cone[]) {
    const snow = surfaces.snow(), packed = surfaces.packed(), shore = surfaces.sand().clone(); shore.color.set("#c3cde4"); caustics(shore);
    scene.add(seabed(shore)); for (const c of shoresOf(cones)) scene.add(coneMesh(c, shore));
    scene.add(new Flat(0).ring(0, 0, 0, ISLAND - 5, 160, 0.018).mesh(snow, -19));

    // The mountain. Its slopes are a little bluer than its terraces
    const steep = snow.clone(); steep.vertexColors = true; steep.polygonOffset = false;
    for (const c of cones.filter((q) => q.low > -1)) {
        const o = coneMesh(c, steep, 0.005, 1.1), p = o.geometry.attributes.position!, col = new Float32Array(p.count * 3), white = new THREE.Color("#ffffff"), blue = new THREE.Color("#b3c6ee"), v = new THREE.Color();
        for (let i = 0; i < p.count; i++) { const d = Math.hypot(p.getX(i), p.getZ(i)), part = Math.max(0, Math.min(1, (d - c.top) / (c.foot - c.top))), a = Math.atan2(p.getX(i), p.getZ(i)); v.lerpColors(white, blue, part > 0 ? Math.sin(part * Math.PI) * (0.55 + 0.3 * Math.sin(a * 9 + c.top)) : 0).toArray(col, i * 3); }
        o.geometry.setAttribute("color", new THREE.BufferAttribute(col, 3)); o.castShadow = true; o.renderOrder = -18; scene.add(o);
    }

    // Paths: around the lake, through both halves of the town, to the lodges, and up to the top
    scene.add(new Flat(0.006).ring(LAKE.x, LAKE.z, LAKE.r + 0.2, LAKE.r + 5.4, 72).ring(0, 134, 0, 8.5, 40).mesh(packed, -17));
    const terrace = cones.find((c) => c.low > -1)!; scene.add(new Flat(terrace.high + 0.008).ring(terrace.x, terrace.z, 46.4, 49, 110).mesh(packed, -15));
    for (const s of [-1, 1]) scene.add(trail([[s * 28, 95.5], [s * 92.5, 95.5]], 9.5, packed), trail([[s * 92.5, 110], [s * 92.5, 54], [s * 111.5, 36], [s * 111.5, -60]], 6, packed, 0.016));
    scene.add(trail([[0, 128], [0, 120]], 7, packed), trail([[0, 66], [0, -24]], 5.4, packed, 0.03, -14));

    const ice = new Flat(0.036).ring(LAKE.x, LAKE.z, 0, LAKE.r, 80).mesh(surfaces.ice(), -13); scene.add(ice);
    const k = new Kit(), r = random(19), lights: [number, number, number][] = []; k.use(Tile.Plain);
    for (let i = 0; i < 74; i++) { const a = (i / 74) * Math.PI * 2, d = LAKE.r + 0.35 + r() * 0.3; k.color(i % 3 ? "#f4f8ff" : "#dde8fa").at(LAKE.x + Math.sin(a) * d, 0.02, LAKE.z + Math.cos(a) * d, (q) => q.ball(0.75 + r() * 0.5, 9, 6, 0.28), 0, r() * 6); }
    // Poles with lanterns beside the way up
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const x = s * 3.7, z = 60 - i * 9.3, y = bedAt(x, z); k.color("#8a5a3a").at(x, y + 0.8, z, (q) => q.cyl(0.07, 0.08, 1.7, 7)); k.color("#ff5a5f").at(x, y + 1.25, z, (q) => q.cyl(0.085, 0.085, 0.28, 8)); lights.push([x, y + 1.78, z]); }
    const still = new THREE.Mesh(k.geometry(), facade); still.castShadow = still.receiveShadow = true; scene.add(still);
    scene.add(lamps(lights, 0.16, new THREE.Color(3.4, 1.9, 0.7)));
}

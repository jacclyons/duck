import * as THREE from "three";
import { WATER_Y } from "../../match/tuning.js";
import { Flat, growFlowers, growGrass, surfaces } from "./ground.js";
import { Kit, random, Tile } from "./kit.js";
import { bedAt, type Cone, type Plank, shoresOf } from "./land.js";
import { coneMesh, lamps, seabed, trail } from "./shapes.js";

/** How each island of Sunset Keys looks, in the order the match makes them: how far its grass reaches, and where its paths meet. */
const LOOKS = [
    { grass: 43, hub: [0, -7], r: 15.5, paved: "plaza" }, { grass: 30, hub: [0, -118], r: 9, paved: "paver" }, { grass: 11, hub: [116, -18], r: 7, paved: "boards" },
    { grass: 25, hub: [66, 92], r: 10.5, paved: "trail" }, { grass: 12, hub: [-78, 92], r: 6, paved: "trail" }, { grass: 32, hub: [-122, -22], r: 9, paved: "paver" }, { grass: 9, hub: [94, -114], r: 3, paved: "trail" }, { grass: 8, hub: [-94, -114], r: 3, paved: "trail" },
] as const;

/** The ground of Sunset Keys: islands of sand and grass, with plank bridges between them. */
export function makeIsles(scene: THREE.Object3D, facade: THREE.Material, cones: readonly Cone[], planks: readonly Plank[]) {
    const sand = surfaces.sand(), path = surfaces.trail(), r = random(41), shores = shoresOf(cones), ends: { isle: number; x: number; z: number }[] = [];
    scene.add(seabed(sand)); for (const c of shores) scene.add(coneMesh(c, sand));
    const tip = new THREE.Vector3();
    for (const p of planks) for (const s of [-1, 1]) { tip.set(0, 0, s * p.long / 2).applyQuaternion(p.turn).add(p.at); shores.forEach((c, isle) => { if (Math.hypot(tip.x - c.x, tip.z - c.z) < c.top - 1.5) ends.push({ isle, x: tip.x, z: tip.z }); }); }

    const lawn = new Flat(0.002), spots: [number, number][] = [], petals: [number, number, number][] = [];
    shores.forEach((c, i) => {
        const look = LOOKS[i]; if (!look) return;
        const [hx, hz] = look.hub, mine = ends.filter((e) => e.isle === i);
        lawn.ring(c.x, c.z, 0, look.grass, 90, 0.07);
        for (const e of mine) scene.add(trail([[e.x, e.z], [hx + (e.x - hx) * 0.12, hz + (e.z - hz) * 0.12]], 4.2, path, 0.007, -18));
        scene.add(new Flat(0.011).ring(hx, hz, 0, look.r, 56).mesh(surfaces[look.paved](), -17));
        const clear = (x: number, z: number) => Math.hypot(x - hx, z - hz) > look.r + 0.3 && mine.every((e) => { const dx = e.x - hx, dz = e.z - hz, t = Math.max(0, Math.min(1, ((x - hx) * dx + (z - hz) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - hx - dx * t, z - hz - dz * t) > 2.5; });
        const some = (n: number, add: (x: number, z: number) => void) => { for (let k = 0; k < n; k++) { const a = r() * 6.2832, d = Math.sqrt(r()) * look.grass * 0.95, x = c.x + Math.sin(a) * d, z = c.z + Math.cos(a) * d; if (clear(x, z)) add(x, z); } };
        some(look.grass * look.grass * 2.3, (x, z) => spots.push([x, z]));
        some(look.grass * 0.4, (x, z) => { const hue = Math.floor(r() * 5); for (let k = 0; k < 15; k++) { const a = r() * 6.28, d = Math.sqrt(r()) * 1.5, px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d; if (clear(px, pz)) petals.push([px, pz, hue]); } });
    });
    scene.add(lawn.mesh(surfaces.grass(), -19)); growGrass(scene, spots, r, () => 0); growFlowers(scene, petals, r, () => 0);
    // A drying yard of boards between the boats and the shed
    scene.add(new Flat(0.008).rounded(94, -34.5, 111, -1.5, 2).mesh(surfaces.boards(), -18));

    // The giant duck's stand, and the bridges
    const k = new Kit(), lights: [number, number, number][] = [], e = new THREE.Euler(); k.use(Tile.Plain);
    k.color("#f3e3cf").at(0, 0, -7, (q) => q.lathe([[3.7, 0], [3.7, 0.3], [3.6, 0.38], [3.6, 1.06], [3.48, 1.2], [0, 1.2]], 44)); k.color("#ff7d5c").at(0, 0, -7, (q) => q.lathe([[3.64, 0.62], [3.64, 0.86]], 44));
    planks.forEach((p, n) => {
        e.setFromQuaternion(p.turn, "YXZ"); k.push(p.at.x, p.at.y, p.at.z, 0, e.y, 0).push(0, 0, 0, e.x, 0, 0);
        const boards = Math.round(p.long / 0.72), step = p.long / boards, side = p.wide / 2 - 0.12;
        k.use(Tile.Planks); for (let i = 0; i < boards; i++) k.color((i + n) % 3 ? "#e9ad6c" : "#d99a58").at(0, 0.07, -p.long / 2 + (i + 0.5) * step, (q) => q.soft(p.wide + (i % 2) * 0.12, 0.16, step - 0.05, 0.04));
        k.use(Tile.Plain);
        for (const s of [-1, 1]) {
            k.color("#a86a3c").bar([s * side, -0.12, -p.long / 2], [s * side, -0.12, p.long / 2], 0.13, 6); k.color("#c98d4e").bar([s * side, 0.1, 0], [s * side, 1.2, 0], 0.09, 7);
            k.color("#fff0d2").bar([s * side, 1, -p.long / 2], [s * side, 1, p.long / 2], 0.045, 5).bar([s * side, 0.58, -p.long / 2], [s * side, 0.58, p.long / 2], 0.035, 5);
        }
        k.pop().pop();
        for (const s of [-1, 1]) {
            const x = p.at.x + Math.cos(e.y) * s * side, z = p.at.z - Math.sin(e.y) * s * side, bed = bedAt(x, z);
            if (n % 2 === 0) lights.push([x, p.at.y + 1.33, z]);
            if (n % 2 === 0 && bed < WATER_Y) k.color("#9a6238").at(x, (p.at.y + bed) / 2 - 0.1, z, (q) => q.cyl(0.2, 0.24, p.at.y - bed, 9));
        }
    });
    const still = new THREE.Mesh(k.geometry(), facade); still.castShadow = still.receiveShadow = true; scene.add(still);
    if (lights.length) scene.add(lamps(lights, 0.15, new THREE.Color(3.2, 1.7, 0.55)));
}

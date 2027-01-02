import * as THREE from "three";
import type { Simulation } from "@purrnet/three";
import { StoryStatics } from "../../game/game.js";
import type { Duck } from "../../match/duck.js";
import { FixtureE, MachineE, PaneE, TankE, TubeE } from "../../match/entities.js";
import { Pane } from "../../match/glass.js";
import { Part } from "../../match/lab.js";
import { MapId } from "../../match/land.js";
import { HALL_N, HALL_S, HALL_X, MACHINE_HP, MACHINE_Y, MACHINE_Z, ROOF, SEATED, TANK_FLOOR, TANK_HP, TANK_R, TANK_TOP, WING_N, WING_X } from "../../match/tuning.js";
import { COLORS, DRAWN, type DuckView } from "../ducks.js";
import type { Solid } from "../feel.js";
import type { Mats } from "./buildings.js";
import { Flat, growFlowers, growGrass, surfaces } from "./ground.js";
import { Kit, random, Tile } from "./kit.js";
import { type Cone, shown } from "./land.js";
import { coneMesh, seabed, trail } from "./shapes.js";
import { NECK } from "./vinyl.js";

const TALL = TANK_TOP - TANK_FLOOR;
/** True over the lab's floor and its outer walls. */
const indoors = (x: number, z: number) => (Math.abs(x) < HALL_X + 4 && z > HALL_N - 4 && z < HALL_S + 4) || (Math.abs(x) < WING_X + 4 && z > WING_N - 4 && z < HALL_N);

/** The lab's island: sand, a lawn, the floors of the two rooms, and Duck City across the water. */
export function makeLab(scene: THREE.Object3D, cones: readonly Cone[]) {
    const sand = surfaces.sand(), r = random(61);
    scene.add(seabed(sand)); for (const c of cones) scene.add(coneMesh(c, sand));
    scene.add(new Flat(0.002).ring(0, -4, 0, 60, 120, 0.05).mesh(surfaces.grass(), -19));
    scene.add(trail([[0, WING_N - 3], [0, -62], [-8, -80]], 5, surfaces.trail(), 0.007, -18));
    const floor = new Flat(0.012).rect(-HALL_X - 1.5, HALL_N - 1.5, HALL_X + 1.5, HALL_S + 1.5).rect(-WING_X - 1.5, WING_N - 1.5, WING_X + 1.5, HALL_N - 1.5);
    scene.add(floor.mesh(surfaces.lab(), -17));
    const paint = (color: string, flat: Flat) => scene.add(flat.mesh(new THREE.MeshStandardMaterial({ color, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -30 }), -15));
    // Where the things to throw go, and how close to the machine is too close
    paint("#28a8f0", new Flat(0.016).ring(0, 0, 9.6, 9.9, 72).ring(0, 0, 0, 0.5, 24));
    paint("#ffbe00", new Flat(0.016).ring(0, MACHINE_Z, 5, 5.35, 64));
    const spots: [number, number][] = [], petals: [number, number, number][] = [];
    for (let i = 0; i < 9000; i++) { const a = r() * 6.2832, d = Math.sqrt(r()) * 57, x = Math.sin(a) * d, z = -4 + Math.cos(a) * d; if (indoors(x, z) || (Math.abs(x) < 4 && z < WING_N)) continue; if (i % 60) spots.push([x, z]); else for (let k = 0; k < 12; k++) petals.push([x + r() * 2 - 1, z + r() * 2 - 1, i % 5]); }
    growGrass(scene, spots, r, () => 0); growFlowers(scene, petals.filter(([x, z]) => !indoors(x, z)), r, () => 0);
    scene.add(skyline());
}

/** Duck City, from the far side of the bay. */
function skyline(): THREE.Object3D {
    const r = random(7), n = 90, o = new THREE.Group(), box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), m = new THREE.Matrix4(), c = new THREE.Color();
    const towers = new THREE.InstancedMesh(box, new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.15 }), n), hues = ["#bfe6fa", "#ffffff", "#a8dcf7", "#ffd9e6", "#e9f6fb", "#ffe7ad"];
    for (let i = 0; i < n; i++) {
        const a = r() * 6.2832, d = Math.sqrt(r()) * 130, x = Math.cos(a) * d, z = Math.sin(a) * d * 0.7, near = 1 - d / 150, high = 8 + near * near * 78 * (0.4 + r() * 0.8);
        towers.setMatrixAt(i, m.makeScale(10 + r() * 8, high, 10 + r() * 8).setPosition(x, 1, z)); towers.setColorAt(i, c.set(hues[i % hues.length]!));
    }
    towers.frustumCulled = false;
    const isle = new THREE.Mesh(new THREE.CylinderGeometry(150, 168, 4, 64), new THREE.MeshStandardMaterial({ color: "#8fd04a", roughness: 0.9 })); isle.position.y = -1;
    const shore = new THREE.Mesh(new THREE.CylinderGeometry(168, 190, 3, 64), new THREE.MeshStandardMaterial({ color: "#f6e3b0", roughness: 0.9 })); shore.position.y = -2;
    o.add(shore, isle, towers); o.position.set(-60, 0, -560); return o;
}

/** SUBJECT 1 to SUBJECT 8, each on its own tank, and what the machine is called. */
function plates(): THREE.MeshStandardMaterial {
    const c = document.createElement("canvas"); c.width = 512; c.height = 1152; const x = c.getContext("2d")!;
    for (let i = 0; i < 9; i++) {
        x.fillStyle = i < 8 ? "#ffffff" : "#ffbe00"; x.fillRect(0, i * 128, 512, 128); x.fillStyle = i < 8 ? COLORS[i]! : "#4a3200"; if (i < 8) { x.fillRect(0, i * 128 + 104, 512, 24); x.fillStyle = "#31404f"; }
        x.font = "800 70px 'M PLUS Rounded 1c', sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(i < 8 ? `SUBJECT ${i + 1}` : "DAMPENER", 256, i * 128 + (i < 8 ? 56 : 68), 480);
    }
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.45 });
}
function plate(row: number, wide: number, high: number): THREE.BufferGeometry { const g = new THREE.PlaneGeometry(wide, high), uv = g.attributes.uv!; for (let i = 0; i < 4; i++) uv.setY(i, 1 - (row + 1 - uv.getY(i)) / 9); return g; }

/** The glass around a tank, with a crack pattern on each of its panes. */
function crackedTube(): THREE.BufferGeometry {
    const pos: number[] = [], uv: number[] = [], nor: number[] = [], idx: number[] = [], around = 6, rows = 2, steps = 8, R = TANK_R + 0.06;
    for (let p = 0; p < around; p++) for (let y = 0; y < rows; y++) {
        const n = (p * 5 + y * 3) % 4, u0 = (n % 2) * 0.5, v0 = (n >> 1) * 0.5, first = pos.length / 3;
        for (let s = 0; s <= steps; s++) for (let t = 0; t < 2; t++) { const a = ((p + s / steps) / around) * 6.2832; pos.push(Math.sin(a) * R, (y + t - rows / 2) * (TALL / rows), Math.cos(a) * R); nor.push(Math.sin(a), 0, Math.cos(a)); uv.push(u0 + (s / steps) * 0.5, v0 + t * 0.5); }
        for (let s = 0; s < steps; s++) { const a = first + s * 2; idx.push(a, a + 2, a + 3, a, a + 3, a + 1); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(pos.length).fill(1), 3)); g.setIndex(idx); return g;
}

/** How far from its middle a duck's neck is, in the model's own meters. */
function neckOf(duck: THREE.BufferGeometry): number { const p = duck.attributes.position!; let r = 0; for (let i = 0; i < p.count; i++) if (Math.abs(p.getY(i) - NECK) < 0.05) r = Math.max(r, Math.abs(p.getX(i))); return r || 0.4; }

/** Everything the lab has besides its walls and its loose things: tanks, glass, steel, the Dampener and the collars. */
export class LabView {
    private readonly group = new THREE.Group(); private built = false;
    private readonly tubes: THREE.InstancedMesh; private readonly cracked: THREE.InstancedMesh; private readonly panes: THREE.InstancedMesh; private readonly roof: THREE.InstancedMesh;
    private readonly machine = new THREE.Group(); private readonly rings: THREE.Object3D[] = []; private readonly core: THREE.MeshBasicMaterial;
    private readonly collars: THREE.InstancedMesh; private readonly leds: THREE.InstancedMesh; private readonly led = new THREE.MeshBasicMaterial();
    private readonly m = new THREE.Matrix4(); private readonly m2 = new THREE.Matrix4(); private readonly p = new THREE.Vector3(); private readonly s = new THREE.Vector3(); private readonly q = new THREE.Quaternion();
    private hit = 0; private was = MACHINE_HP;
    constructor(scene: THREE.Object3D, private readonly mats: Mats, duck: THREE.BufferGeometry) {
        const many = (g: THREE.BufferGeometry, m: THREE.Material, n: number, order = 0) => { const o = new THREE.InstancedMesh(g, m, n); o.count = 0; o.frustumCulled = false; o.renderOrder = order; this.group.add(o); return o; };
        const glass = new THREE.MeshStandardMaterial({ color: "#bdefff", metalness: 0.1, roughness: 0.03, envMapIntensity: 1.5, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide });
        const sky = glass.clone(); sky.opacity = 0.13; const crack = (mats.crack as THREE.MeshStandardMaterial).clone(); crack.side = THREE.DoubleSide;
        this.tubes = many(new THREE.CylinderGeometry(TANK_R + 0.04, TANK_R + 0.04, TALL, 48, 1, true), glass, 8, 4); this.cracked = many(crackedTube(), crack, 8, 5);
        const box = new THREE.BoxGeometry(1, 1, 1); this.panes = many(box, glass, 24, 3); this.roof = many(box, sky, 100, 3);
        const neck = neckOf(duck) * DRAWN, ring = new Kit(); ring.use(Tile.Plain).color("#3d4d5c").torus(neck + 0.03, 0.055, 22, 8).color("#8fa6b6").at(0, 0, -neck - 0.08, (k) => k.soft(0.17, 0.14, 0.09, 0.03));
        this.collars = many(ring.geometry(), mats.facade, 8); this.collars.castShadow = true; this.leds = many(new THREE.SphereGeometry(0.04, 8, 6).translate(0, 0, -neck - 0.13), this.led, 8);
        this.core = new THREE.MeshBasicMaterial(); this.group.add(this.machine); this.assemble(); this.group.visible = false; scene.add(this.group);
    }

    /** The Dampener, around the middle of its box. */
    private assemble() {
        const k = new Kit(), H = 3.5; k.use(Tile.Plain);
        k.color("#31404f").at(0, -H + 0.5, 0, (q) => q.cyl(1.98, 1.8, 1, 24, 0.08)).at(0, H - 0.4, 0, (q) => q.cyl(1.5, 1.9, 0.8, 24, 0.08));
        for (let i = 0; i < 4; i++) { const a = i * 1.5708 + 0.7854, x = Math.sin(a) * 1.6, z = Math.cos(a) * 1.6; k.color("#f4f8fa").bar([x, -H + 0.6, z], [x, H - 0.6, z], 0.17, 10); k.use(Tile.Hazard).color("#ffffff").at(x, -H + 1.35, z, (q) => q.cyl(0.2, 0.2, 0.5, 10)).use(Tile.Plain); }
        k.color("#8fa6b6").bar([0, H, 0], [0, ROOF - MACHINE_Y - H + 0.1, 0], 0.5, 14);
        for (const [x, z] of [[1, 0], [-1, 0], [0, -1]] as const) k.color("#5b7186").bar([x * 1.2, H - 0.3, z * 1.2], [x * 3.4, ROOF - MACHINE_Y - H + 0.1, z * 3.4], 0.16, 10);
        const body = new THREE.Mesh(k.geometry(), this.mats.facade); body.castShadow = body.receiveShadow = true;
        const core = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, H * 2 - 1.6, 24), this.core);
        this.machine.add(body, core); this.machine.position.set(0, MACHINE_Y + H, MACHINE_Z);
        for (let i = 0; i < 3; i++) { const g = new Kit(); g.use(Tile.Plain).color("#ffbe00").torus(1.2, 0.13, 28, 8); for (let n = 0; n < 6; n++) { const a = n * 1.0472; g.color("#31404f").at(Math.sin(a) * 1.2, 0, Math.cos(a) * 1.2, (q) => q.soft(0.34, 0.34, 0.34, 0.05), 0, a); } const o = new THREE.Mesh(g.geometry(), this.mats.facade); o.castShadow = true; o.position.y = -1.6 + i * 1.6; this.rings.push(o); this.machine.add(o); }
        const name = new THREE.Mesh(plate(8, 3, 0.75), plates()); name.position.set(0, -H + 0.52, 2.02); this.machine.add(name);
    }

    /** The steel, the floors and the lids, which are the same for as long as the lab stands. */
    private build(sim: Simulation) {
        const fixtures = sim.entities(FixtureE), tanks = sim.entities(TankE); if (!fixtures.length || tanks.length < 8) return;
        this.built = true; const k = new Kit(), signs = plates();
        for (const { fixture: f } of fixtures) {
            const a = f.position, z = f.size; k.use(f.look === Part.Stand ? Tile.Hazard : Tile.Plain).color(f.look === Part.Stand ? "#ffffff" : "#dfe8ee");
            if (f.look === Part.Stand) { k.at(a.x, a.y - 0.08, a.z, (q) => q.box(z.x, z.y - 0.16, z.z, "ud")); k.use(Tile.Plain).color("#5b7186").at(a.x, a.y + z.y / 2 - 0.08, a.z, (q) => q.soft(z.x + 0.06, 0.16, z.z + 0.06, 0.04)); }
            else k.at(a.x, a.y, a.z, (q) => q.soft(z.x, z.y, z.z, 0.06));
        }
        // Thin bars between the skylights, across the beams
        k.use(Tile.Plain).color("#eef4f7");
        for (let x = -24; x < 27; x += 6) k.at(x + 3, ROOF + 0.24, (HALL_N + HALL_S) / 2, (q) => q.box(0.14, 0.26, HALL_S - HALL_N)); for (let x = -12; x < 18; x += 6) k.at(x, ROOF + 0.24, (WING_N + HALL_N - 3) / 2, (q) => q.box(0.14, 0.26, HALL_N - 3 - WING_N));
        for (const { tank: t } of tanks) {
            const a = t.position, turn = Math.atan2(a.x, a.z), color = COLORS[t.seat]!;
            k.push(a.x, 0, a.z, 0, turn);
            k.use(Tile.Plain).color("#eef4f7").lathe([[TANK_R + 1.1, 0], [TANK_R + 0.35, TANK_FLOOR], [TANK_R + 0.16, TANK_FLOOR]], 44); k.color(color).lathe([[TANK_R + 0.16, TANK_FLOOR], [TANK_R + 0.16, TANK_FLOOR + 0.16], [TANK_R - 0.1, TANK_FLOOR + 0.16], [TANK_R - 0.1, TANK_FLOOR]], 44, Math.PI * 2, false);
            k.color("#c6d5de").lathe([[TANK_R - 0.1, TANK_FLOOR + 0.004], [0, TANK_FLOOR + 0.004]], 44);
            k.color("#eef4f7").lathe([[0, TANK_TOP], [TANK_R + 0.35, TANK_TOP], [TANK_R + 0.35, TANK_TOP + 0.9], [TANK_R - 0.5, TANK_TOP + 1.5], [0.9, TANK_TOP + 1.7]], 44, Math.PI * 2, false); k.color(color).lathe([[TANK_R + 0.37, TANK_TOP + 0.05], [TANK_R + 0.37, TANK_TOP + 0.2]], 44);
            k.color("#8fa6b6").bar([0, TANK_TOP + 1.4, 0], [0, ROOF, 0], 0.75, 16); for (const s of [-1, 1]) k.color("#5b7186").bar([s * 1.7, TANK_TOP + 1.2, 0.9], [s * 1.7, ROOF, 0.9], 0.16, 8);
            k.pop();
            const sign = new THREE.Mesh(plate(t.seat, 2.5, 0.62), signs); sign.position.set(a.x - Math.sin(turn) * (TANK_R + 0.39), TANK_TOP + 0.53, a.z - Math.cos(turn) * (TANK_R + 0.39)); sign.rotation.y = turn + Math.PI; this.group.add(sign);
        }
        const o = new THREE.Mesh(k.geometry(), this.mats.facade); o.castShadow = o.receiveShadow = true; this.group.add(o);
    }

    private put(o: THREE.InstancedMesh, i: number, m: THREE.Matrix4) { if (i < o.instanceMatrix.count) o.setMatrixAt(i, m); }
    private done(o: THREE.InstancedMesh, n: number) { o.count = Math.min(n, o.instanceMatrix.count); o.visible = n > 0; o.instanceMatrix.needsUpdate = true; }

    /** Draws it, and adds what the camera stops at. hidden is the duck whose eyes we look through. */
    show(sim: Simulation, list: readonly Duck[], ducks: DuckView, hidden: number, solids: Solid[], t: number, dt: number, smoke: (at: THREE.Vector3) => void) {
        this.group.visible = shown.map === MapId.Lab; if (!this.group.visible) return;
        if (!this.built) this.build(sim);
        for (const { fixture: f } of sim.entities(FixtureE)) if (f.look !== Part.Beam) solids.push({ x: f.position.x, y: f.position.y, z: f.position.z, w: f.size.x, h: f.size.y, d: f.size.z });
        for (const { tank: k } of sim.entities(TankE)) solids.push({ x: k.position.x, y: TANK_TOP + 0.5, z: k.position.z, w: TANK_R * 1.9, h: 1, d: TANK_R * 1.9 });
        let n = 0, c = 0; for (const { glass: g } of sim.entities(TubeE)) { this.m.makeTranslation(g.position.x, g.position.y, g.position.z); this.put(this.tubes, n++, this.m); if (g.hp < TANK_HP) this.put(this.cracked, c++, this.m); }
        this.done(this.tubes, n); this.done(this.cracked, c);
        n = c = 0; for (const { glass: g } of sim.entities(PaneE)) { this.m.compose(this.p.set(g.position.x, g.position.y, g.position.z), this.q.identity(), this.s.set(g.size.x, g.size.y, g.size.z)); if (g.look === Pane.Skylight) this.put(this.roof, n++, this.m); else this.put(this.panes, c++, this.m); }
        this.done(this.roof, n); this.done(this.panes, c);

        const box = sim.entities(MachineE)[0]?.machine; this.machine.visible = !!box;
        if (box) {
            solids.push({ x: box.position.x, y: box.position.y, z: box.position.z, w: 3.4, h: box.size.y, d: 3.4 });
            if (box.hp < this.was) this.hit = 1; this.was = box.hp; this.hit = Math.max(0, this.hit - dt * 2.5);
            const hurt = 1 - box.hp / MACHINE_HP, beat = 1 + Math.sin(t * (3 + hurt * 16)) * (0.15 + hurt * 0.3) + this.hit;
            this.core.color.setRGB((0.25 + hurt * 2.6) * beat, (1.5 - hurt * 0.9) * beat, (2.4 - hurt * 2.1) * beat);
            this.rings.forEach((o, i) => { o.rotation.y = t * (i % 2 ? -1 : 1) * (0.8 + hurt * 3); o.rotation.z = Math.sin(t * 9 + i) * hurt * 0.12; });
            this.machine.position.x = Math.sin(t * 70) * this.hit * 0.09; this.machine.rotation.z = Math.sin(t * 50) * this.hit * 0.02;
            if (hurt > 0.45 && Math.random() < dt * 22 * hurt) smoke(this.p.set((Math.random() - 0.5) * 3, MACHINE_Y + 2 + Math.random() * 4.5, MACHINE_Z + (Math.random() - 0.5) * 3));
        }

        // Every experiment wears a collar until the machine is gone
        n = 0; if (sim.single(StoryStatics)?.damped) for (const d of list) {
            const r = ducks.rigs.get(d.id); if (!r || (d.npc && d.flock !== 0) || d.id === hidden || d.state === SEATED) continue;
            this.m2.makeTranslation(0, (NECK - 0.02) * DRAWN, 0); this.m.compose(r.at, r.rot, this.s.setScalar(1)).multiply(this.m2); this.put(this.collars, n, this.m); this.put(this.leds, n++, this.m);
        }
        this.done(this.collars, n); this.done(this.leds, n); this.led.color.setRGB(Math.sin(t * 6) > 0 ? 3 : 0.5, 0.1, 0.1);
    }
}

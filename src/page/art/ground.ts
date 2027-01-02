import * as THREE from "three";
import { ISLAND, SEABED, SEABED_R } from "../../match/tuning.js";
import { caustics } from "../underwater.js";
import { Kit, random, Tile } from "./kit.js";
import { bedAt, wind } from "./land.js";
import { makeWater } from "./sky.js";

export const POND = { x: -63, z: 63, r: 16.5 };
/** The park's mounds, as City.hill builds them: a radius and a height for each. */
export const HILLS = [{ x: -38, z: 36, r: 10, h: 2.3 }, { x: -89, z: 40, r: 11, h: 2.8 }];
const MOUND: [number, number][] = [[1, 0], [0.74, 0.46], [0.42, 0.83], [0.12, 1], [0, 1]];
/** How high the lawn is. */
export function lawnAt(x: number, z: number): number {
    for (const k of HILLS) {
        const d = Math.hypot(x - k.x, z - k.z) / k.r;
        if (d < 1) for (let i = 1; i < MOUND.length; i++) { const a = MOUND[i - 1]!, b = MOUND[i]!; if (d >= b[0]) return k.h * (b[1] + (a[1] - b[1]) * (d - b[0]) / Math.max(0.01, a[0] - b[0])); }
    }
    return 0;
}
const ROADS = [-105, -63, -21, 21, 63, 105];

type Draw = (c: CanvasRenderingContext2D, h: CanvasRenderingContext2D, s: number, r: () => number) => void;
/** A repeating ground texture and its bumps, in world meters. */
function surface(size: number, meters: number, seed: number, draw: Draw, aniso: number, rough: number, bump: number, layer: number): THREE.MeshStandardMaterial {
    const make = () => { const c = document.createElement("canvas"); c.width = c.height = size; return [c, c.getContext("2d")!] as const; };
    const [cc, c] = make(), [hc, h] = make();
    h.fillStyle = "#808080"; h.fillRect(0, 0, size, size);
    draw(c, h, size, random(seed));
    const tex = (canvas: HTMLCanvasElement, color: boolean) => { const t = new THREE.CanvasTexture(canvas); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.setScalar(1 / meters); t.anisotropy = aniso; if (color) t.colorSpace = THREE.SRGBColorSpace; return t; };
    return new THREE.MeshStandardMaterial({ map: tex(cc, true), bumpMap: tex(hc, false), bumpScale: bump, roughness: rough, polygonOffset: layer > 0, polygonOffsetFactor: -layer, polygonOffsetUnits: -layer * 6, envMapIntensity: 0.55 });
}
const wrap = (x: number, y: number, r: number, s: number, f: (x: number, y: number) => void) => { for (const a of [-s, 0, s]) for (const b of [-s, 0, s]) if (x + a > -r && x + a < s + r && y + b > -r && y + b < s + r) f(x + a, y + b); };

/** Flat shapes at one height, with world positions as UVs. */
export class Flat {
    private pos: number[] = []; private uv: number[] = []; private idx: number[] = [];
    constructor(private readonly y: number) {}
    /** Nothing goes farther south than this. */
    south = 1e9;
    private v(x: number, z: number) { z = Math.min(z, this.south); this.pos.push(x, this.y, z); this.uv.push(x, -z); return this.pos.length / 3 - 1; }
    rect(x0: number, z0: number, x1: number, z1: number): this { const a = this.v(x0, z1), b = this.v(x1, z1), c = this.v(x1, z0), d = this.v(x0, z0); this.idx.push(a, b, c, a, c, d); return this; }
    /** A ring, or a disc with r0 = 0. */
    ring(x: number, z: number, r0: number, r1: number, n = 48, wobble = 0): this {
        const a: number[] = [], b: number[] = [];
        for (let i = 0; i <= n; i++) { const t = (i / n) * Math.PI * 2, w = 1 + wobble * (Math.sin(t * 3 + 1) * 0.5 + Math.sin(t * 7 + 2) * 0.3 + Math.sin(t * 13) * 0.2); a.push(this.v(x + Math.sin(t) * r0, z + Math.cos(t) * r0)); b.push(this.v(x + Math.sin(t) * r1 * w, z + Math.cos(t) * r1 * w)); }
        for (let i = 0; i < n; i++) this.idx.push(a[i]!, b[i]!, b[i + 1]!, a[i]!, b[i + 1]!, a[i + 1]!);
        return this;
    }
    /** A rectangle with rounded corners. */
    rounded(x0: number, z0: number, x1: number, z1: number, r: number): this {
        const mid = this.v((x0 + x1) / 2, (z0 + z1) / 2), ring: number[] = [];
        for (const [cx, cz, a] of [[x1 - r, z1 - r, 0], [x1 - r, z0 + r, 1], [x0 + r, z0 + r, 2], [x0 + r, z1 - r, 3]] as const) for (let i = 0; i <= 5; i++) { const t = (a + i / 5) * Math.PI / 2; ring.push(this.v(cx + Math.sin(t) * r, cz + Math.cos(t) * r)); }
        ring.forEach((p, i) => this.idx.push(mid, p, ring[(i + 1) % ring.length]!));
        return this;
    }
    mesh(m: THREE.Material, order: number): THREE.Mesh {
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(this.pos), 3));
        g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(this.uv), 2));
        g.setIndex(this.idx); 
        g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(this.pos.map((_, i) => (i % 3 === 1 ? 1 : 0))), 3));
        const mesh = new THREE.Mesh(g, m);
        mesh.receiveShadow = true; mesh.renderOrder = order; mesh.matrixAutoUpdate = false;
        return mesh;
    }
}
/** Every ground texture, made when a map first needs it. */
let aniso = 4;
export const setAniso = (n: number) => { aniso = n; };
const once = <T>(make: () => T) => { let v: T | undefined; return () => (v ??= make()); };
export const surfaces = {
    /** The lab's floor: big pale tiles with thin joints. */
    lab: once(() => surface(1024, 6, 11, (c, h, s, r) => {
        c.fillStyle = "#b4c4cf"; c.fillRect(0, 0, s, s); h.fillStyle = "#505050"; h.fillRect(0, 0, s, s); const n = 4, q = s / n;
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const v = 222 + r() * 14; c.fillStyle = `rgb(${v},${v + 7},${v + 11})`; c.fillRect(x * q + 2, y * q + 2, q - 4, q - 4); const t = 120 + r() * 14; h.fillStyle = `rgb(${t},${t},${t})`; h.fillRect(x * q + 3, y * q + 3, q - 6, q - 6); }
        for (let i = 0; i < 5000; i++) { c.fillStyle = `rgba(${150 + r() * 70},${170 + r() * 60},${190 + r() * 50},.28)`; c.fillRect(r() * s, r() * s, 2, 2); }
    }, aniso, 0.32, 1, 4)),
    sand: once(() => { const m = surface(512, 6, 1, (c, h, s, r) => { c.fillStyle = "#f9e6b4"; c.fillRect(0, 0, s, s); for (let i = 0; i < 9000; i++) { const v = r(); c.fillStyle = `rgba(${225 + v * 30},${196 + v * 45},${130 + v * 75},.5)`; c.fillRect(r() * s, r() * s, 1.6, 1.6); } for (let y = 0; y < 12; y++) { h.strokeStyle = "rgba(200,200,200,.35)"; h.lineWidth = 9; h.beginPath(); for (let x = 0; x <= s; x += 8) h.lineTo(x, y * s / 12 + 8 + Math.sin((x / s) * Math.PI * 4 + y) * 6); h.stroke(); } }, aniso, 0.95, 2, 0); caustics(m); return m; }),
    trail: once(() => surface(512, 5, 9, (c, h, s, r) => { c.fillStyle = "#f6e3b8"; c.fillRect(0, 0, s, s); for (let i = 0; i < 9000; i++) { const v = r(); c.fillStyle = `rgba(${222 + v * 33},${196 + v * 44},${146 + v * 70},.6)`; c.beginPath(); c.arc(r() * s, r() * s, 1 + r() * 2.2, 0, 7); c.fill(); h.fillStyle = `rgba(${v * 255},${v * 255},${v * 255},.4)`; h.beginPath(); h.arc(r() * s, r() * s, 1 + r() * 2.2, 0, 7); h.fill(); } }, aniso, 0.9, 1.5, 2)),
    grass: once(() => surface(1024, 9, 2, (c, h, s, r) => {
        c.fillStyle = "#79c52c"; c.fillRect(0, 0, s, s);
        for (let i = 0; i < 90; i++) { const x = r() * s, y = r() * s, q = 50 + r() * 110, warm = r() > 0.5; wrap(x, y, q, s, (a, b) => { const g = c.createRadialGradient(a, b, 0, a, b, q); g.addColorStop(0, warm ? "rgba(168,226,62,.34)" : "rgba(74,166,34,.34)"); g.addColorStop(1, "rgba(120,200,44,0)"); c.fillStyle = g; c.fillRect(a - q, b - q, q * 2, q * 2); }); }
        for (let i = 0; i < 26000; i++) { const x = r() * s, y = r() * s, l = 5 + r() * 9, v = r(); c.strokeStyle = `rgba(${86 + v * 110},${176 + v * 64},${30 + v * 50},.55)`; h.strokeStyle = `rgba(${v * 255},${v * 255},${v * 255},.5)`; for (const k of [c, h]) { k.lineWidth = 1.5; k.beginPath(); k.moveTo(x, y); k.lineTo(x + (r() - 0.5) * 7, y - l); k.stroke(); } }
        for (let i = 0; i < 46; i++) { const x = r() * s, y = r() * s; c.fillStyle = "#ffffff"; for (let p = 0; p < 5; p++) { c.beginPath(); c.arc(x + Math.cos(p * 1.257) * 3.4, y + Math.sin(p * 1.257) * 3.4, 2.5, 0, 7); c.fill(); } c.fillStyle = "#ffbe00"; c.beginPath(); c.arc(x, y, 2, 0, 7); c.fill(); }
    }, aniso, 0.9, 3, 1)),
    asphalt: once(() => surface(512, 5, 3, (c, h, s, r) => { c.fillStyle = "#8b9bab"; c.fillRect(0, 0, s, s); for (let i = 0; i < 16000; i++) { const v = 110 + r() * 80; c.fillStyle = `rgba(${v},${v + 12},${v + 24},.45)`; c.fillRect(r() * s, r() * s, 1.8, 1.8); const k = r() * 255; h.fillStyle = `rgba(${k},${k},${k},.5)`; h.fillRect(r() * s, r() * s, 2, 2); } }, aniso, 0.82, 1.5, 2)),
    paver: once(() => surface(512, 4, 4, (c, h, s, r) => {
        c.fillStyle = "#c3ced8"; c.fillRect(0, 0, s, s); h.fillStyle = "#404040"; h.fillRect(0, 0, s, s); const n = 8, q = s / n;
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const v = 0.93 + r() * 0.07, t = r(); c.fillStyle = t > 0.9 ? `rgb(${255 * v},${226 * v},${190 * v})` : `rgb(${243 * v},${246 * v},${248 * v})`; c.beginPath(); c.roundRect(x * q + 1.5, y * q + 1.5, q - 3, q - 3, 5); c.fill(); const k = Math.floor(165 + r() * 30); h.fillStyle = `rgb(${k},${k},${k})`; h.beginPath(); h.roundRect(x * q + 1.5, y * q + 1.5, q - 3, q - 3, 5); h.fill(); }
    }, aniso, 0.62, 2, 3)),
    plaza: once(() => surface(1024, 8, 5, (c, h, s, r) => {
        c.fillStyle = "#b9c6d0"; c.fillRect(0, 0, s, s); h.fillStyle = "#404040"; h.fillRect(0, 0, s, s); const n = 8, q = s / n, hues = ["#ffffff", "#f6f4ec", "#dff3fb", "#ffe9ae"];
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let k = 0; k < 2; k++) { c.fillStyle = hues[(x + y * 3 + k) % 7 === 0 ? 3 : (x + y) % 2 ? 2 : r() > 0.5 ? 0 : 1]!; const g = 2; for (const t of [c, h]) { if (t === h) h.fillStyle = `rgb(180,180,180)`; t.beginPath(); if (k) { t.moveTo(x * q + g * 2, y * q + g); t.lineTo(x * q + q - g, y * q + g); t.lineTo(x * q + q - g, y * q + q - g * 2); } else { t.moveTo(x * q + g, y * q + g * 2); t.lineTo(x * q + q - g * 2, y * q + q - g); t.lineTo(x * q + g, y * q + q - g); } t.fill(); } }
    }, aniso, 0.34, 1.5, 4)),
    boards: once(() => surface(512, 4, 6, (c, h, s, r) => { const n = 12, q = s / n; h.fillStyle = "#303030"; h.fillRect(0, 0, s, s); for (let y = 0; y < n; y++) { const v = 0.86 + r() * 0.14; c.fillStyle = `rgb(${236 * v},${196 * v},${142 * v})`; c.fillRect(0, y * q, s, q); c.fillStyle = "rgba(95,58,22,.6)"; c.fillRect(0, y * q, s, 3); for (let i = 0; i < 9; i++) { c.fillStyle = "rgba(130,84,36,.16)"; c.fillRect(0, y * q + 4 + r() * (q - 7), s, 1.6); } h.fillStyle = "#b4b4b4"; h.fillRect(0, y * q + 3, s, q - 3); } }, aniso, 0.7, 2.5, 3)),
    snow: once(() => surface(1024, 9, 12, (c, h, s, r) => {
        c.fillStyle = "#f2f7ff"; c.fillRect(0, 0, s, s);
        for (let i = 0; i < 70; i++) { const x = r() * s, y = r() * s, q = 60 + r() * 130, cold = r() > 0.5; wrap(x, y, q, s, (a, b) => { for (const [k, l] of [[c, cold ? "rgba(214,228,252,.3)" : "rgba(255,255,255,.5)"], [h, cold ? "rgba(70,70,70,.3)" : "rgba(210,210,210,.3)"]] as const) { const g = k.createRadialGradient(a, b, 0, a, b, q); g.addColorStop(0, l); g.addColorStop(1, "rgba(160,170,190,0)"); k.fillStyle = g; k.fillRect(a - q, b - q, q * 2, q * 2); } }); }
        for (let i = 0; i < 5000; i++) { const v = r(); c.fillStyle = v > 0.5 ? "rgba(255,255,255,.9)" : "rgba(190,208,240,.35)"; c.fillRect(r() * s, r() * s, 1.6, 1.6); }
    }, aniso, 0.72, 4, 1)),
    /** Snow that many feet have walked on. */
    packed: once(() => surface(512, 6, 13, (c, h, s, r) => {
        c.fillStyle = "#cfdbee"; c.fillRect(0, 0, s, s);
        for (let i = 0; i < 260; i++) { const x = r() * s, y = r() * s, a = r() * 6.3; for (const [k, l] of [[c, "rgba(150,172,208,.42)"], [h, "rgba(50,50,50,.5)"]] as const) { k.fillStyle = l; for (const t of [-0.5, 0, 0.5]) { k.beginPath(); k.ellipse(x + Math.cos(a + t) * 8, y + Math.sin(a + t) * 8, 8, 2.6, a + t, 0, 7); k.fill(); } } }
        for (let i = 0; i < 4000; i++) { c.fillStyle = `rgba(255,255,255,${r() * 0.6})`; c.fillRect(r() * s, r() * s, 2, 2); }
    }, aniso, 0.8, 3, 2)),
    ice: once(() => {
        const m = surface(1024, 16, 14, (c, h, s, r) => {
            c.fillStyle = "#a5d3ee"; c.fillRect(0, 0, s, s);
            for (let i = 0; i < 40; i++) { const x = r() * s, y = r() * s, q = 60 + r() * 120; wrap(x, y, q, s, (a, b) => { const g = c.createRadialGradient(a, b, 0, a, b, q); g.addColorStop(0, r() > 0.5 ? "rgba(214,240,255,.5)" : "rgba(104,168,212,.5)"); g.addColorStop(1, "rgba(165,211,238,0)"); c.fillStyle = g; c.fillRect(a - q, b - q, q * 2, q * 2); }); }
            for (let i = 0; i < 34; i++) { let x = r() * s, y = r() * s, a = r() * 6.3; for (const k of [c, h]) { k.strokeStyle = k === c ? "rgba(255,255,255,.75)" : "rgba(40,40,40,.6)"; k.lineWidth = 1 + r() * 1.8; k.beginPath(); k.moveTo(x, y); } for (let n = 0; n < 12; n++) { a += (r() - 0.5) * 0.9; x += Math.cos(a) * 26; y += Math.sin(a) * 26; c.lineTo(x, y); h.lineTo(x, y); } c.stroke(); h.stroke(); }
        }, aniso, 0.07, 0.6, 3);
        m.metalness = 0.25; m.envMapIntensity = 1.5; return m;
    }),
};

export const inPark = (x: number, z: number) => x > -101 && x < -25 && z > 25 && z < 101;
const roadFar = (r: number) => Math.sqrt(Math.max(0, 142 * 142 - r * r));

/** Tufts of grass that lean in the wind. */
export function growGrass(scene: THREE.Object3D, spots: readonly (readonly [number, number])[], r: () => number, high = lawnAt) {
    const blade = new THREE.BufferGeometry(), bp: number[] = [], bc: number[] = [], bn: number[] = [];
    for (let i = 0; i < 6; i++) { const a = i * 2.4, q = 0.09 + (i % 3) * 0.07, x = Math.sin(a) * q, z = Math.cos(a) * q, h2 = 0.15 + (i % 4) * 0.045, w = 0.02; bp.push(x - w * Math.cos(a), 0, z + w * Math.sin(a), x + w * Math.cos(a), 0, z - w * Math.sin(a), x * 1.9, h2, z * 1.9); bc.push(0.17, 0.52, 0.018, 0.17, 0.52, 0.018, 0.42, 0.80, 0.07); for (let j = 0; j < 3; j++) bn.push(0, 1, 0); }
    blade.setAttribute("position", new THREE.Float32BufferAttribute(bp, 3)); blade.setAttribute("color", new THREE.Float32BufferAttribute(bc, 3)); blade.setAttribute("normal", new THREE.Float32BufferAttribute(bn, 3));
    const bm = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9, envMapIntensity: 0.5 });
    bm.onBeforeCompile = (s) => { s.uniforms.uWind = wind; s.vertexShader = "uniform float uWind;\n" + s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
        vec3 root = instanceMatrix[3].xyz; float bend = position.y*position.y; transformed.x += bend*(0.5*sin(uWind*1.7 + root.x*0.22 + root.z*0.13) + 0.25*sin(uWind*4.1 + root.x)); transformed.z += bend*0.3*cos(uWind*1.3 + root.z*0.2);`).replace("#include <beginnormal_vertex>", "vec3 objectNormal = vec3(0.0,1.0,0.0);"); };
    const tufts = new THREE.InstancedMesh(blade, bm, spots.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    spots.forEach(([x, z], i) => { const s = 0.8 + r() * 1.1; tufts.setMatrixAt(i, m.compose(new THREE.Vector3(x, high(x, z), z), q.setFromAxisAngle(up, r() * 6), new THREE.Vector3(s, s * (0.8 + r() * 0.5), s))); });
    tufts.receiveShadow = true; tufts.frustumCulled = false; scene.add(tufts);
}
/** Flowers of five colors. */
export function growFlowers(scene: THREE.Object3D, petals: readonly (readonly [number, number, number])[], r: () => number, high = lawnAt) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    const fk = new Kit(); fk.color("#4fae2a").at(0, 0.17, 0, (k) => k.cyl(0.014, 0.018, 0.34, 5, 0));
    for (let i = 0; i < 6; i++) fk.color("#ffffff", 1).at(Math.sin(i * 1.047) * 0.085, 0.36, Math.cos(i * 1.047) * 0.085, (k) => k.ball(0.062, 6, 4, 0.4), 0, i * 1.047, 0);
    fk.color("#ffbe00").at(0, 0.38, 0, (k) => k.ball(0.05, 6, 4, 0.7));
    const fg = fk.geometry(), fm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, envMapIntensity: 0.6 });
    fm.onBeforeCompile = (s) => { s.uniforms.uWind = wind; s.vertexShader = "uniform float uWind; attribute float tint; attribute vec3 aColor;\n" + s.vertexShader.replace("#include <color_vertex>", "#include <color_vertex>\n vColor.rgb = mix(vColor.rgb, vColor.rgb*aColor, step(0.5, tint));").replace("#include <begin_vertex>", `#include <begin_vertex>
        vec3 root = instanceMatrix[3].xyz; transformed.x += position.y*position.y*(0.5*sin(uWind*1.7 + root.x*0.22 + root.z*0.13) + 0.2*sin(uWind*3.7 + root.x*3.0));`); };
    const fc = ["#ff5fa2", "#ffffff", "#ffbe00", "#ff8a1f", "#b07bff"].map((c) => new THREE.Color(c)), hue = new Float32Array(petals.length * 3);
    const flowers = new THREE.InstancedMesh(fg, fm, petals.length);
    petals.forEach(([x, z, c], i) => { const s = 1 + r() * 0.8; flowers.setMatrixAt(i, m.compose(new THREE.Vector3(x, high(x, z), z), q.setFromAxisAngle(up, r() * 6), new THREE.Vector3(s, s, s))); fc[c]!.toArray(hue, i * 3); });
    fg.setAttribute("aColor", new THREE.InstancedBufferAttribute(hue, 3)); flowers.receiveShadow = true; flowers.frustumCulled = false; scene.add(flowers);
}

/** The ground of the first map. */
export function makeGround(scene: THREE.Object3D, facade: THREE.Material): (t: number) => void {
    const sand = surfaces.sand(), trail = surfaces.trail(), grass = surfaces.grass(), asphalt = surfaces.asphalt(), paver = surfaces.paver(), plaza = surfaces.plaza(), boards = surfaces.boards();
    const paint = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -40 });
    const curbM = new THREE.MeshStandardMaterial({ color: "#eef3f6", roughness: 0.6 });

    // The island: flat to the shore, then sloping under the water to the seabed, as City.build makes it
    const prof: [number, number][] = [[3000, SEABED], [600, SEABED], [SEABED_R + 2, SEABED], [SEABED_R - 2, bedAt(SEABED_R - 2, 0)], [210, bedAt(210, 0)], [ISLAND + 1, bedAt(ISLAND + 1, 0) - 0.02], [ISLAND, -0.02]];
    const island = new THREE.LatheGeometry([...prof, [ISLAND - 0.5, -0.02], [0.01, -0.02]].map(([x, y]) => new THREE.Vector2(x, y)), 96);
    const ip = island.attributes.position!, iu = island.attributes.uv!;
    for (let i = 0; i < ip.count; i++) iu.setXY(i, ip.getX(i), -ip.getZ(i));
    const isle = new THREE.Mesh(island, sand); isle.receiveShadow = true; isle.renderOrder = -20; isle.matrixAutoUpdate = false;
    scene.add(isle);

    const lawn = new Flat(0.002); lawn.south = 111.5; lawn.ring(0, -4, 0, 149, 160, 0.016);
    const road = new Flat(0.006), walk = new Flat(0.012), lines = new Flat(0.014);
    const spans = (r: number, vertical: boolean) => { // the parts of a road that exist: none cross the park or the beach
        const far = roadFar(r), lo = -far, hi = vertical ? Math.min(far, 110) : far;
        if (r !== (vertical ? -63 : 63)) return [[lo, hi]];
        return vertical ? [[lo, 21]] : [[lo, -105], [-21, hi]].filter(([a, b]) => b! > a!);
    };
    for (const r of ROADS) for (const vertical of [false, true]) for (const [a, b] of spans(r, vertical)) {
        if (vertical) road.rect(r - 5, a!, r + 5, b!); else road.rect(a!, r - 5, b!, r + 5);
        for (let s = Math.ceil(a! / 3) * 3; s < b! - 1.5; s += 3) { const near = ROADS.some((q) => Math.abs(s + 0.8 - q) < 8.5); if (near) continue; if (vertical) lines.rect(r - 0.1, s, r + 0.1, s + 1.6); else lines.rect(s, r - 0.1, s + 1.6, r + 0.1); }
        for (const q of ROADS) for (const side of [-1, 1]) { // crossings
            const c = q + side * 6.9; if (c < a! + 2 || c > b! - 2) continue;
            for (let i = -3; i <= 3; i++) { if (vertical) lines.rect(r + i * 1.25 - 0.36, c - 1, r + i * 1.25 + 0.36, c + 1); else lines.rect(c - 1, r + i * 1.25 - 0.36, c + 1, r + i * 1.25 + 0.36); }
        }
    }
    const curbs = new Kit();
    for (let bx = -3; bx <= 3; bx++) for (let bz = -3; bz <= 2; bz++) {
        const x = bx * 42, z = bz * 42, d = Math.hypot(x, z), park = bx < 0 && bx > -3 && bz > 0;
        if (d > 138 || park || (bx === 0 && bz === 0)) continue;
        walk.rounded(x - 16, z - 16, x + 16, z + 16, 2.5);
        curbs.at(x, 0.015, z, (k) => { for (const [a, b, w, l] of [[0, -16, 27, 0.3], [0, 16, 27, 0.3], [-16, 0, 0.3, 27], [16, 0, 0.3, 27]] as const) k.at(a, 0.02, b, (q) => q.soft(w, 0.08, l, 0.03)); });
    }
    const shop = new Flat(0.016).ring(0, 0, 0, 16.5, 64); // the plaza
    for (const [a, b] of [[-16, -16], [16, -16], [-16, 16], [16, 16]] as const) void a, b;
    const plazaWalk = new Flat(0.010).rounded(-16, -16, 16, 16, 2.5);
    // The park: a path round the pond, and two across it
    const path = new Flat(0.006).ring(POND.x, POND.z, POND.r + 1.6, POND.r + 5.2, 64).rect(-102, 61, -84.5, 65).rect(-41.5, 61, -24, 65).rect(-65, 24, -61, 41.5).rect(-65, 84.5, -61, 102);
    const board = new Flat(0.011).rect(-96, 111, 96, 117);
    scene.add(lawn.mesh(grass, -19), road.mesh(asphalt, -18), walk.mesh(paver, -17), plazaWalk.mesh(paver, -17), shop.mesh(plaza, -16), path.mesh(trail, -17), board.mesh(boards, -17), lines.mesh(paint, -15));
    const cm = new THREE.Mesh(curbs.geometry(), curbM); cm.receiveShadow = true; scene.add(cm);

    // The pier, which the match also has
    const pier = new Kit();
    pier.use(Tile.Planks).color("#f0c890");
    const deck = (x: number, z: number, w: number, l: number) => { for (let i = 0; i < l / 0.8; i++) pier.color(i % 3 ? "#f0c890" : "#e4b677").at(x, 0.0, z - l / 2 + 0.4 + i * 0.8, (k) => k.box(w, 0.2, 0.74, "d")); };
    deck(0, 184, 8, 40); deck(0, 206, 22, 14);
    pier.use(Tile.Plain);
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { pier.color("#c98d4e").at(s * 3.9, -2.5, 166 + i * 4.3, (k) => k.cyl(0.28, 0.24, 7.2, 10)); pier.color("#ffffff").at(s * 3.9, 1.12, 166 + i * 4.3, (k) => k.ball(0.3, 8, 6)); }
    for (const s of [-1, 1]) pier.color("#fff3d6").bar([s * 3.9, 0.82, 166], [s * 3.9, 0.82, 199], 0.05, 6);
    const pm = new THREE.Mesh(pier.geometry(), facade); pm.receiveShadow = pm.castShadow = true; scene.add(pm);

    // Water
    const pond = makeWater(new THREE.CircleGeometry(POND.r + 0.2, 64).rotateX(-Math.PI / 2), new THREE.Vector3(POND.x, POND.z, POND.r), 11, 0.55);
    pond.mesh.position.set(POND.x, 0.03, POND.z); pond.mesh.renderOrder = 1; Object.assign(pond.mesh.material, { polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -80 });
    const rim = new Kit(); rim.use(Tile.Plain);
    const rr = random(4);
    for (let i = 0; i < 58; i++) { const a = (i / 58) * Math.PI * 2; rim.color(["#eef3f5", "#dfe8ec", "#f6f2e8"][i % 3]!).at(POND.x + Math.sin(a) * (POND.r + 0.5), 0.1, POND.z + Math.cos(a) * (POND.r + 0.5), (k) => k.ball(0.62 + rr() * 0.4, 7, 5, 0.5), 0, rr() * 6); }
    for (let i = 0; i < 16; i++) { const a = rr() * 6.28, d = 4 + rr() * 10; rim.color("#4fae2a").at(POND.x + Math.sin(a) * d, 0.07, POND.z + Math.cos(a) * d, (k) => k.lathe([[0.55 + rr() * 0.3, 0], [0, 0.03]], 12, 5.7, false), 0, rr() * 6); if (i % 2) rim.color("#ff8fc2").at(POND.x + Math.sin(a) * d, 0.2, POND.z + Math.cos(a) * d, (k) => k.lathe([[0.02, -0.1], [0.24, 0.06], [0.12, 0.16], [0, 0.1]], 8)); }
    const rimM = new THREE.Mesh(rim.geometry(), facade); rimM.receiveShadow = true;
    scene.add(pond.mesh, rimM);

    for (const k of HILLS) {
        const g = new THREE.LatheGeometry([...MOUND].reverse().map(([a, b]) => new THREE.Vector2(a * k.r * 1.012, b * k.h + (a === 1 ? 0 : 0.03))), 40), at = g.attributes.position!, uv = g.attributes.uv!;
        for (let i = 0; i < at.count; i++) uv.setXY(i, at.getX(i) + k.x, -(at.getZ(i) + k.z));
        const turf = grass.clone(); turf.side = THREE.DoubleSide; turf.polygonOffset = false;
        const hill = new THREE.Mesh(g, turf); hill.position.set(k.x, 0, k.z); hill.receiveShadow = true; scene.add(hill);
    }
    // Grass on the lawns only
    const r = random(11), spots: [number, number][] = [];
    while (spots.length < 17000) {
        const park = r() < 0.62, x = park ? -101 + r() * 76 : (r() - 0.5) * 290, z = park ? 25 + r() * 76 : (r() - 0.5) * 290;
        if (Math.hypot(x, z) > 143 || z > 110) continue;
        if (Math.hypot(x - POND.x, z - POND.z) < POND.r + 5.6) continue;
        if (park ? Math.abs(x - POND.x) < 2.4 || Math.abs(z - POND.z) < 2.4 : ROADS.some((q) => Math.abs(x - q) < 5.4 || Math.abs(z - q) < 5.4) || (Math.hypot(Math.round(x / 42) * 42, Math.round(z / 42) * 42) < 138)) continue;
        spots.push([x, z]);
    }
    growGrass(scene, spots, r);
    // Flowers, in drifts
    const petals: [number, number, number][] = [], drift = (x: number, z: number, wide: number, n: number, c: number) => { for (let i = 0; i < n; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * wide; petals.push([x + Math.sin(a) * d, z + Math.cos(a) * d, c < 0 ? Math.floor(r() * 5) : c]); } };
    drift(-38, 36, 7.5, 150, -1); drift(-89, 40, 8.5, 190, -1);
    for (let i = 0; i < 26; i++) { const x = -98 + r() * 70, z = 28 + r() * 70; if (Math.hypot(x - POND.x, z - POND.z) < POND.r + 8 || Math.abs(x - POND.x) < 5 || Math.abs(z - POND.z) < 5) continue; drift(x, z, 1.3 + r() * 1.6, 24, i % 5); }
    for (const [x, z] of [[-15, -15], [15, -15], [-15, 15], [15, 15]] as const) drift(x, z, 0.001, 0, 0);
    growFlowers(scene, petals, r);
    return (t) => pond.tick(t);
}

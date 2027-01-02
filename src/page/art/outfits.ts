import * as THREE from "three";
import { Kit } from "./kit.js";

/** What a surface is made of. The kit keeps it in each vertex's tint. */
const enum Of { Plastic, Metal, Glow, Cloth, Gloss }
/** How a part moves by itself: a propeller, a cape in the wind, a balloon on its string, wings, a halo. */
export type Move = "spin" | "sway" | "float" | "flap-left" | "flap-right" | "bob";
/** One piece of an outfit. It follows the head, the body, or the neck between them. A moving one turns around its pivot. */
export interface Part { on: "head" | "neck" | "body"; g: THREE.BufferGeometry; move?: Move; pivot: THREE.Vector3 }

type P3 = readonly [number, number, number]; type P2 = readonly [number, number];
/** The middle of the head, which is a ball 0.53 wide. The whole duck is 2.4 high around 0 and faces -z, its eyes are at (0.33, 0.1, -0.44) from here, and its bill is under them. The body is a ball 0.77 wide at -0.45. */
const HEAD: P3 = [0, 0.68, -0.08];
const TAU = Math.PI * 2;

function geometry(draw: (k: Kit) => void): THREE.BufferGeometry { const k = new Kit(); draw(k); const g = k.geometry(); g.deleteAttribute("uv"); return g; }
const part = (on: Part["on"], draw: (k: Kit) => void, move?: Move, pivot: P3 = [0, 0, 0]): Part => ({ on, g: geometry(draw), pivot: new THREE.Vector3(...pivot), ...(move ? { move } : {}) });
/** A piece on the head, drawn around the middle of the head. */
const onHead = (draw: (k: Kit) => void): Part => part("head", (k) => k.at(...HEAD, draw));

/** A flat shape as thick as d, from the corners around it. Every corner has to be in sight of its middle. */
function plate(k: Kit, corners: readonly P2[], d = 0.05, mid?: P2) {
    const turn = corners.reduce((a, [x, y], i) => { const [u, v] = corners[(i + 1) % corners.length]!; return a + x * v - u * y; }, 0), pts = turn < 0 ? [...corners].reverse() : corners;
    const n = pts.length, c = mid ?? [pts.reduce((a, p) => a + p[0], 0) / n, pts.reduce((a, p) => a + p[1], 0) / n] as const, z = d / 2;
    for (const s of [1, -1]) { const m = k.vert(c[0], c[1], s * z, 0, 0, s), ring = pts.map(([x, y]) => k.vert(x, y, s * z, 0, 0, s)); for (let i = 0; i < n; i++) { const a = ring[i]!, b = ring[(i + 1) % n]!; if (s > 0) k.tri(m, a, b); else k.tri(m, b, a); } }
    for (let i = 0; i < n; i++) { const [ax, ay] = pts[i]!, [bx, by] = pts[(i + 1) % n]!, nx = by - ay, ny = ax - bx; k.face(k.vert(ax, ay, -z, nx, ny, 0), k.vert(bx, by, -z, nx, ny, 0), k.vert(bx, by, z, nx, ny, 0), k.vert(ax, ay, z, nx, ny, 0)); }
}
const around = (n: number, at: (a: number, i: number) => P2): P2[] => Array.from({ length: n }, (_, i) => at((i / n) * TAU, i));
const star = (r: number, arms = 5): P2[] => around(arms * 2, (a, i) => [-Math.sin(a) * r * (i % 2 ? 0.5 : 1), Math.cos(a) * r * (i % 2 ? 0.5 : 1)]);
const oval = (w: number, h: number, n = 14): P2[] => around(n, (a) => [Math.cos(a) * w, Math.sin(a) * h]);
const heart = (r: number): P2[] => around(22, (a) => [-r * Math.sin(a) ** 3, (r * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))) / 16]);
/** A round bar along a smooth line, as thick as r says from 0 to 1. */
function tube(k: Kit, pts: readonly P3[], r: (f: number) => number, steps = 16, sides = 8) {
    const line = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), at = line.getSpacedPoints(steps), { normals, binormals } = line.computeFrenetFrames(steps);
    let last: number[] = [];
    at.forEach((p, i) => {
        const w = r(i / steps), row: number[] = [];
        for (let j = 0; j <= sides; j++) { const a = (j / sides) * TAU, c = Math.cos(a), s = Math.sin(a), n = normals[i]!, b = binormals[i]!, x = n.x * c + b.x * s, y = n.y * c + b.y * s, z = n.z * c + b.z * s; row.push(k.vert(p.x + x * w, p.y + y * w, p.z + z * w, x, y, z)); }
        if (i) for (let j = 0; j < sides; j++) k.face(last[j]!, last[j + 1]!, row[j + 1]!, row[j]!);
        last = row;
    });
}
/** A strip of cloth, as wide as w says, that lies along x. */
function strap(k: Kit, pts: readonly P3[], w: (f: number) => number, steps = 12) {
    const at = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))).getSpacedPoints(steps);
    let last: [number, number] | null = null;
    at.forEach((p, i) => {
        const a = at[Math.max(0, i - 1)]!, b = at[Math.min(steps, i + 1)]!, dy = b.y - a.y, dz = b.z - a.z, h = w(i / steps) / 2, row: [number, number] = [k.vert(p.x - h, p.y, p.z, 0, dz, -dy), k.vert(p.x + h, p.y, p.z, 0, dz, -dy)];
        if (last) k.face(last[0], last[1], row[1], row[0]); last = row;
    });
}
/** A part of a ring around y that is in the middle of the front, or of the back. */
const arc = (k: Kit, line: readonly P2[], wide: number, back = false, seg = 24) => k.push(0, 0, 0, 0, (back ? 0 : Math.PI) - wide / 2).lathe(line, seg, wide).pop();
const mirrored = (draw: (side: 1 | -1) => void) => { draw(1); draw(-1); };
/** Draws in front of an eye, with z pointing out of it. */
const lens = (k: Kit, side: number, draw: (k: Kit) => void, out = 1) => k.at(side * 0.345 * out, 0.11, -0.49 * out, draw, 0, Math.atan2(side * 0.5, -0.86));
const arms = (k: Kit) => mirrored((s) => tube(k, [[s * 0.5, 0.14, -0.4], [s * 0.56, 0.16, -0.15], [s * 0.53, 0.1, 0.08]], () => 0.022, 8, 6));
const bridge = (k: Kit) => tube(k, [[-0.21, 0.14, -0.575], [0, 0.17, -0.61], [0.21, 0.14, -0.575]], () => 0.022, 8, 6);
/** How wide the body is at a height. */
const onBody = (y: number): number => Math.sqrt(Math.max(0, 0.5975 - (y + 0.45) ** 2));
/** A rounder outline through the same corners. */
const smooth = (pts: readonly P2[], n = 34): P2[] => new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0)), true).getSpacedPoints(n).slice(0, n).map((p) => [p.x, p.y]);
const RAINBOW = ["#ff4d5e", "#ff9a2e", "#ffdc3d", "#5fd35a", "#3fa9ff", "#a566ff"];

/** A banknote with a duck's head in the middle. */
export function bill(k: Kit, s = 1) {
    k.push(0, 0, 0, 0, 0, 0, s).color("#3da64a", Of.Cloth); plate(k, [[-0.5, -0.27], [0.5, -0.27], [0.5, 0.27], [-0.5, 0.27]], 0.03);
    k.color("#a9e6a0", Of.Cloth); plate(k, [[-0.44, -0.21], [0.44, -0.21], [0.44, 0.21], [-0.44, 0.21]], 0.04); k.color("#3da64a", Of.Cloth); plate(k, oval(0.2, 0.2), 0.05);
    k.color("#ffc400", Of.Cloth); plate(k, oval(0.14, 0.14), 0.06); k.color("#ff7a1f", Of.Cloth); plate(k, oval(0.085, 0.045).map(([x, y]) => [x, y - 0.04] as const), 0.07); k.pop();
}

const MAKE: Record<number, () => Part[]> = {
    // Hats
    1: () => [onHead((k) => { k.push(0, 0.43, 0, 0, 0, -0.14); const C = ["#ff5fa2", "#ffe14d", "#36c5f0", "#ffe14d", "#ff5fa2"]; C.forEach((c, i) => { const at = (j: number): P2 => [0.3 * (1 - j / 5) + 0.012, j * 0.13]; k.color(c, Of.Gloss).lathe([at(i), at(i + 1)], 22); }); k.color("#ffffff", Of.Cloth).at(0, 0.67, 0, (q) => q.ball(0.085, 10, 7)); k.pop(); })],
    2: () => [onHead((k) => { k.color("#ff6a13").at(0, 0.5, 0, (q) => q.soft(0.8, 0.07, 0.8, 0.03)); const at = (y: number): P2 => [0.3 - y * 0.36, 0.53 + y]; for (const [a, b, c] of [[0, 0.16, "#ff6a13"], [0.16, 0.32, "#ffffff"], [0.32, 0.46, "#ff6a13"], [0.46, 0.58, "#ffffff"], [0.58, 0.7, "#ff6a13"]] as const) k.color(c).lathe([at(a), at(b)], 22); k.lathe([[0.048, 1.23], [0, 1.235]], 22); })],
    3: () => [onHead((k) => { k.color("#e0384f", Of.Cloth).lathe([[0.535, 0.2], [0.52, 0.32], [0.42, 0.47], [0.24, 0.57], [0, 0.6]], 26); k.color("#ffffff", Of.Cloth).at(0, 0.26, 0, (q) => q.torus(0.5, 0.085, 28, 9)); k.at(0, 0.69, 0, (q) => q.ball(0.15, 14, 9)); })],
    4: () => [onHead((k) => { k.color("#2f7de0", Of.Cloth).lathe([[0.505, 0.2], [0.51, 0.3], [0.44, 0.45], [0.27, 0.56], [0, 0.6]], 26); k.at(0, 0.61, 0, (q) => q.ball(0.045, 8, 5)); k.color("#ffffff", Of.Cloth).push(0, 0.4, -0.475, -0.42); plate(k, star(0.13), 0.04); k.pop(); k.color("#1f5fb5", Of.Cloth).push(0, 0.235, -0.4, -Math.PI / 2 - 0.16); plate(k, around(20, (a) => [Math.cos(a) * 0.42, Math.sin(a) > 0 ? Math.sin(a) * 0.5 : Math.sin(a) * 0.12]), 0.045); k.pop(); })],
    5: () => [onHead((k) => { k.color("#ffffff", Of.Cloth).lathe([[0.43, 0.27], [0.42, 0.56]], 26); for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; k.at(Math.sin(a) * 0.29, 0.68, Math.cos(a) * 0.29, (q) => q.ball(0.235, 12, 8)); } k.at(0, 0.78, 0, (q) => q.ball(0.3, 14, 9)); })],
    6: () => [onHead((k) => { k.color("#a8672f", Of.Cloth); const rows: number[][] = []; // the brim curls up at the sides
        for (const [r, lift] of [[0.38, 0], [0.56, 0], [0.74, 0.06], [0.88, 0.2]] as const) { const row: number[] = []; for (let j = 0; j <= 32; j++) { const a = (j / 32) * TAU, s = Math.sin(a), c = Math.cos(a); row.push(k.vert(s * r, 0.3 + lift * s * s - (r > 0.6 ? 0.05 * c * c : 0), c * r * 0.96, -s * lift * 2, 1, 0)); } rows.push(row); }
        for (let i = 1; i < rows.length; i++) for (let j = 0; j < 32; j++) k.face(rows[i - 1]![j]!, rows[i]![j]!, rows[i]![j + 1]!, rows[i - 1]![j + 1]!);
        k.lathe([[0.45, 0.29], [0.42, 0.52], [0.36, 0.72], [0.24, 0.78], [0, 0.7]], 24); k.color("#5d3414", Of.Cloth).lathe([[0.455, 0.31], [0.445, 0.42]], 24); k.color("#ffcc33", Of.Metal).push(0, 0.37, -0.45); plate(k, star(0.09), 0.05); k.pop(); })],
    7: () => [onHead((k) => { for (let i = 0; i < 6; i++) k.push(0, 0, 0, 0, (i / 6) * TAU).color(RAINBOW[i]!, Of.Cloth).lathe([[0.505, 0.2], [0.51, 0.3], [0.44, 0.45], [0.27, 0.56], [0, 0.6]], 5, TAU / 6).pop(); k.color("#ffcc33", Of.Metal).at(0, 0.68, 0, (q) => q.cyl(0.03, 0.03, 0.2, 8)); }),
        part("head", (k) => { k.color("#ffcc33", Of.Metal).ball(0.055, 8, 6); mirrored((s) => k.color(s > 0 ? "#ff4d5e" : "#3fa9ff").at(s * 0.24, 0, 0, (q) => q.soft(0.42, 0.03, 0.13, 0.014), s * 0.35)); }, "spin", [0, 0.68 + 0.79, -0.08])],
    8: () => [onHead((k) => { k.color("#20242c", Of.Cloth).lathe([[0.47, 0.24], [0.45, 0.42], [0.3, 0.6], [0, 0.66]], 24);
        const edge: P2[] = [[-0.8, 0.3], [-0.86, 0.42], [-0.6, 0.62], [-0.3, 0.86], [0, 0.95], [0.3, 0.86], [0.6, 0.62], [0.86, 0.42], [0.8, 0.3], [0.4, 0.25], [0, 0.22], [-0.4, 0.25]];
        for (const z of [-0.44, 0.4]) { k.push(0, 0, z, z < 0 ? 0.16 : -0.16); plate(k, edge, 0.05, [0, 0.5]); k.pop(); }
        k.color("#ffcc33", Of.Metal); tube(k, edge.slice(1, 8).map(([x, y]) => [x, y, -0.43 + (y - 0.25) * 0.16] as const), () => 0.025, 24, 6);
        k.color("#ffffff").push(0, 0.56, -0.43, 0.16); k.at(0, 0.03, 0, (q) => q.ball(0.12, 12, 8)).at(0, -0.09, -0.02, (q) => q.soft(0.13, 0.1, 0.14, 0.03)); mirrored((s) => { k.at(s * 0.11, -0.17, -0.02, (q) => q.bar([-0.16, -0.05 * s, 0], [0.16, 0.05 * s, 0], 0.025)); }); k.color("#20242c"); mirrored((s) => k.at(s * 0.048, 0.03, -0.1, (q) => q.ball(0.036, 8, 6))); k.pop(); })],
    9: () => [onHead((k) => { k.color("#b9c3cc", Of.Metal).lathe([[0.55, 0.2], [0.53, 0.34], [0.42, 0.48], [0.24, 0.58], [0, 0.62]], 26); k.color("#ffcc33", Of.Metal).lathe([[0.55, 0.18], [0.575, 0.2], [0.565, 0.3], [0.54, 0.31]], 26); k.push(0, 0.02, 0, Math.PI / 2).push(0, 0, 0, 0, 0, Math.PI / 2); arc(k, [[0.53, -0.05], [0.6, -0.05], [0.6, 0.05], [0.53, 0.05]], 2.3); k.pop().pop();
        for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; k.at(Math.sin(a) * 0.57, 0.25, Math.cos(a) * 0.57, (q) => q.ball(0.032, 6, 5)); }
        mirrored((s) => { k.color("#f7ecd2"); tube(k, [[s * 0.44, 0.34, 0], [s * 0.72, 0.4, 0], [s * 0.88, 0.62, -0.02], [s * 0.82, 0.92, -0.05]], (f) => 0.115 * (1 - f) + 0.008, 16, 10); k.color("#8a5a2b").at(s * 0.52, 0.355, 0, (q) => q.torus(0.1, 0.035, 14, 6), 0, 0, 1.4); }); })],
    10: () => [onHead((k) => { k.push(0, 0, 0, 0, 0, -0.08).color("#22252e", Of.Gloss).lathe([[0.37, 0.33], [0.68, 0.33], [0.72, 0.36], [0.68, 0.385], [0.4, 0.385]], 30); k.lathe([[0.4, 0.38], [0.39, 0.7], [0.44, 1.0], [0.42, 1.02], [0, 1.02]], 30); k.color("#e0384f", Of.Cloth).lathe([[0.412, 0.385], [0.406, 0.53]], 30); k.pop(); })],
    11: () => [onHead((k) => { k.color("#5a35b8", Of.Cloth).lathe([[0.38, 0.28], [0.82, 0.24], [0.84, 0.27], [0.4, 0.33]], 30); tube(k, [[0, 0.26, 0], [0, 0.6, 0.01], [0.03, 0.95, 0.06], [0.16, 1.2, 0.14], [0.36, 1.25, 0.2]], (f) => 0.46 * (1 - f) ** 1.15 + 0.012, 22, 22); k.color("#ffcc33", Of.Cloth).lathe([[0.462, 0.31], [0.42, 0.42]], 26);
        k.color("#ffe14d", Of.Glow); for (const [a, y, r, s] of [[3.1, 0.6, 0.315, 0.1], [3.9, 0.8, 0.235, 0.07], [2.3, 0.78, 0.25, 0.07], [5.2, 0.58, 0.34, 0.09], [1, 0.6, 0.33, 0.08]] as const) { k.push(Math.sin(a) * r, y, Math.cos(a) * r, 0, a).push(0, 0, 0, -0.5); plate(k, star(s), 0.03); k.pop().pop(); } k.at(0.38, 1.25, 0.21, (q) => q.ball(0.055, 8, 6)); })],
    12: () => [onHead((k) => { k.push(0, 0.7, 0.02).color("#ffdb3d").ball(0.25, 16, 11, 0.85); k.at(0, 0.28, -0.05, (q) => q.ball(0.175, 16, 11)); k.at(0, 0.03, 0.24, (q) => q.ball(0.08, 8, 6)); k.color("#ff7a1f").at(0, 0.25, -0.23, (q) => q.soft(0.14, 0.045, 0.12, 0.02)); k.color("#171b24", Of.Gloss); mirrored((s) => k.at(s * 0.085, 0.32, -0.19, (q) => q.ball(0.032, 8, 6))); k.color("#ffcf1f"); mirrored((s) => k.at(s * 0.23, 0.0, 0.02, (q) => q.ball(0.11, 10, 7, 0.7))); k.pop(); })],
    13: () => [part("head", (k) => k.color("#ffe27a", Of.Glow).torus(0.36, 0.05, 36, 10), "bob", [0, 1.52, -0.05])],
    14: () => [onHead((k) => { k.color("#ffc53a", Of.Metal).lathe([[0.43, 0.27], [0.46, 0.27], [0.47, 0.31], [0.45, 0.34], [0.475, 0.5]], 32); k.lathe([[0.455, 0.5], [0.42, 0.27]], 32);
        for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; k.push(0, 0, 0, 0, a).push(0, 0.5, 0.465, 0.1); plate(k, [[-0.175, -0.03], [0.175, -0.03], [0, 0.29]], 0.03); k.at(0, 0.31, 0, (q) => q.ball(0.048, 8, 6)); k.pop().pop(); }
        for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * TAU; k.color(["#e0214b", "#2f8cff", "#22c46b"][i % 3]!, Of.Gloss).at(Math.sin(a) * 0.465, 0.41, Math.cos(a) * 0.465, (q) => q.ball(0.055, 10, 7)); k.color("#ffc53a", Of.Metal); } k.color("#b3122f", Of.Cloth).lathe([[0.44, 0.36], [0.36, 0.5], [0.18, 0.57], [0, 0.58]], 24); })],
    // Faces
    20: () => [onHead((k) => { k.color("#ffc53a", Of.Metal); mirrored((s) => lens(k, s, (q) => q.at(0, 0, 0.07, (w) => w.torus(0.155, 0.024, 26, 8), Math.PI / 2))); bridge(k); arms(k); })],
    21: () => [onHead((k) => { k.color("#4a2a14", Of.Cloth); mirrored((s) => tube(k, [[s * 0.02, -0.06, -0.58], [s * 0.16, -0.1, -0.58], [s * 0.34, -0.15, -0.52], [s * 0.5, -0.08, -0.45], [s * 0.53, 0.0, -0.42]], (f) => 0.085 * Math.sin(Math.min(1, f * 1.9 + 0.35) * Math.PI * 0.5) * (1 - f ** 3) + 0.006, 18, 10)); })],
    22: () => [onHead((k) => { k.color("#20242c", Of.Cloth); lens(k, 1, (q) => { q.push(0, 0, 0.1); plate(q, around(16, (a) => [Math.cos(a) * 0.17, Math.sin(a) * (Math.sin(a) < 0 ? 0.2 : 0.13)]), 0.05); q.pop(); }); k.push(0, 0.2, 0, 0.12, 0, 0.32).torus(0.535, 0.026, 40, 6).pop(); })],
    23: () => [onHead((k) => { k.color("#14171f", Of.Gloss); mirrored((s) => lens(k, s, (q) => { q.push(0, 0, 0.12); plate(q, around(20, (a) => { const c = Math.cos(a), t = Math.sin(a); return [Math.sign(c) * Math.abs(c) ** 0.6 * 0.215, Math.sign(t) * Math.abs(t) ** (t > 0 ? 0.35 : 0.75) * (t > 0 ? 0.1 : 0.17)]; }), 0.045); q.pop(); })); k.push(0, 0.06, -0.06); bridge(k); k.pop(); arms(k); })],
    24: () => [onHead((k) => { mirrored((s) => lens(k, s, (q) => { q.color("#ffffff", Of.Cloth).at(0, 0.01, 0.1, (w) => w.soft(0.44, 0.32, 0.03, 0.012)); q.color(s > 0 ? "#ff2f45" : "#19b9f0", Of.Gloss).at(0, 0.01, 0.112, (w) => w.soft(0.31, 0.2, 0.03, 0.01)); })); k.color("#ffffff", Of.Cloth).at(0, 0.17, -0.63, (q) => q.soft(0.3, 0.09, 0.03, 0.012)); mirrored((s) => k.at(s * 0.555, 0.13, -0.18, (q) => q.soft(0.02, 0.08, 0.52, 0.008), 0, -s * 0.06)); })],
    25: () => [onHead((k) => { mirrored((s) => lens(k, s, (q) => { q.push(0, 0.01, 0.1); q.color("#ffffff"); plate(q, star(0.27), 0.035); q.color("#ff4fa0", Of.Gloss); plate(q, star(0.215), 0.055); q.pop(); })); k.color("#ffffff"); k.push(0, 0.02, -0.04); bridge(k); k.pop(); arms(k); })],
    26: () => [onHead((k) => { k.color("#ffc53a", Of.Metal); lens(k, 1, (q) => q.at(0, 0, 0.08, (w) => w.torus(0.16, 0.03, 28, 8), Math.PI / 2)); tube(k, [[0.44, 0.0, -0.46], [0.53, -0.16, -0.4], [0.56, -0.34, -0.3], [0.5, -0.46, -0.14]], () => 0.014, 20, 5); })],
    27: () => [onHead((k) => { k.color("#16323f", Of.Plastic); arc(k, [[0.5, -0.06], [0.7, -0.05], [0.7, 0.29], [0.5, 0.3]], 2.3); k.color("#8fe6ff", Of.Gloss); arc(k, [[0.706, -0.01], [0.715, 0.12], [0.706, 0.25]], 2.05); k.color("#16323f", Of.Cloth).at(0, 0.12, 0, (q) => q.torus(0.535, 0.035, 36, 6)); k.color("#ff7a1f"); tube(k, [[0.2, -0.32, -0.5], [0.46, -0.3, -0.34], [0.64, -0.05, -0.1], [0.66, 0.4, -0.02], [0.63, 0.85, 0.02]], () => 0.052, 26, 10); k.color("#ffe14d").at(0.628, 0.84, 0.02, (q) => q.cyl(0.064, 0.064, 0.12, 12)); })],
    28: () => [onHead((k) => { k.color("#20242c", Of.Gloss); arc(k, [[0.52, 0.0], [0.69, 0.0], [0.69, 0.22], [0.52, 0.22]], 2.7); k.color("#ff1f3d", Of.Glow); arc(k, [[0.696, 0.07], [0.702, 0.11], [0.696, 0.15]], 2.3); mirrored((s) => k.color("#b9c3cc", Of.Metal).at(s * 0.56, 0.11, 0.06, (q) => q.cyl(0.1, 0.1, 0.08, 14), 0, 0, Math.PI / 2)); })],
    // Necks. The neck is 0.42 wide at 0.2
    40: () => [part("neck", (k) => { k.color("#e0384f", Of.Cloth).push(0, 0.17, -0.53, -0.25); mirrored((s) => { k.push(s * 0.17, 0, 0, 0, s * 0.35); plate(k, s > 0 ? [[-0.15, -0.05], [0.16, -0.15], [0.16, 0.15], [-0.15, 0.05]] : [[-0.16, -0.15], [0.15, -0.05], [0.15, 0.05], [-0.16, 0.15]], 0.08); k.pop(); }); k.color("#b3203a", Of.Cloth).at(0, 0, -0.02, (q) => q.soft(0.1, 0.13, 0.12, 0.03)); k.pop(); k.at(0, 0.21, 0, (q) => q.torus(0.43, 0.026, 30, 6)); })],
    41: () => [part("neck", (k) => { k.color("#2f6bd6", Of.Cloth); strap(k, [[0, 0.13, -0.58], [0, -0.05, -0.7], [0, -0.3, -0.79], [0, -0.55, -0.79], [0, -0.72, -0.74]], (f) => (f < 0.82 ? 0.13 + f * 0.19 : (1 - f) * 1.6)); k.color("#ffe14d", Of.Cloth); for (const [y, z] of [[-0.1, -0.733], [-0.27, -0.79], [-0.45, -0.808]] as const) { k.push(0, y, z, 0.3 + y * 0.5); k.bar([-0.075 + y * 0.03, -0.05, 0], [0.075 - y * 0.03, 0.05, 0], 0.016, 5); k.pop(); } k.color("#2557b0", Of.Cloth).at(0, 0.18, -0.52, (q) => q.soft(0.14, 0.13, 0.12, 0.04), -0.5); k.color("#ffffff", Of.Cloth).at(0, 0.23, 0, (q) => q.torus(0.43, 0.045, 32, 8)); })],
    42: () => [part("neck", (k) => { for (let i = 0; i < 12; i++) k.push(0, 0.2, 0, 0, (i / 12) * TAU).color(i % 2 ? "#ffffff" : "#e0384f", Of.Cloth).torus(0.47, 0.125, 4, 9, TAU / 12).pop(); }), part("neck", (k) => { for (let i = 0; i < 6; i++) k.color(i % 2 ? "#ffffff" : "#e0384f", Of.Cloth).at(0.02 * i, -0.07 - i * 0.125, 0.06 + Math.sin(i * 0.9) * 0.02 + i * 0.045, (q) => q.soft(0.25, 0.135, 0.07, 0.025), 0.28); }, "sway", [0.3, 0.16, 0.5])],
    43: () => [part("neck", (k) => { const C = ["#ff5fa2", "#ffe14d", "#ff8a1f", "#ffffff", "#a566ff"]; for (let i = 0; i < 15; i++) { const a = (i / 15) * TAU, r = 0.6; k.push(Math.sin(a) * r, 0.06 + Math.cos(a) * 0.08, Math.cos(a) * r, 0, a).push(0, 0, 0, -0.7); k.color(C[i % 5]!, Of.Cloth); for (let j = 0; j < 5; j++) { const b = (j / 5) * TAU; k.at(Math.sin(b) * 0.075, Math.cos(b) * 0.075, 0, (q) => q.ball(0.065, 6, 4)); } k.color(i % 5 === 1 ? "#ff8a1f" : "#ffe14d", Of.Cloth).at(0, 0, 0.05, (q) => q.ball(0.045, 6, 4)); k.pop().pop(); } })],
    44: () => [part("neck", (k) => { mirrored((s) => { k.color(s > 0 ? "#2f7de0" : "#e0384f", Of.Cloth); strap(k, [[s * 0.4, 0.14, -0.33], [s * 0.3, 0.0, -0.6], [s * 0.14, -0.16, -0.735], [s * 0.03, -0.29, -0.785]], () => 0.11); }); k.color("#2f7de0", Of.Cloth).at(0, 0.17, 0, (q) => q.torus(0.462, 0.036, 32, 6)); k.color("#ffc53a", Of.Metal).push(0, -0.42, -0.8, Math.PI / 2 + 0.03).cyl(0.17, 0.17, 0.06, 26, 0.02).pop(); k.color("#fff0b0", Of.Metal).push(0, -0.42, -0.835); plate(k, star(0.1), 0.03); k.pop(); })],
    45: () => [part("neck", (k) => { k.color("#ffc53a", Of.Metal); for (let i = 0; i < 34; i++) { const a = (i / 34) * TAU, front = (1 - Math.cos(a)) / 2, y = 0.17 - front ** 2 * 0.4, r = onBody(y) + 0.035; k.push(Math.sin(a) * r, y, Math.cos(a) * r, 0, a).push(0, 0, 0, i % 2 ? Math.PI / 2 : 0.5, 0, Math.PI / 2).torus(0.062, 0.022, 10, 6).pop().pop(); } k.push(0, -0.36, -0.8, Math.PI / 2).cyl(0.19, 0.19, 0.06, 28, 0.02).pop(); k.color("#e79a10", Of.Metal).push(0, -0.36, -0.835, 0, Math.PI); tube(k, [[-0.05, -0.1, 0], [-0.05, 0, 0], [-0.05, 0.1, 0]], () => 0.022, 4, 6); tube(k, [[-0.05, 0.1, 0], [0.04, 0.08, 0], [0.09, 0, 0], [0.04, -0.08, 0], [-0.05, -0.1, 0]], () => 0.022, 16, 6); k.pop(); })],
    // Backs. The tail sticks out at -0.45
    60: () => [part("body", (k) => { k.color("#ff8a1f", Of.Cloth).at(0, -0.1, 0.84, (q) => q.soft(0.78, 0.84, 0.42, 0.14)); k.color("#e0670a", Of.Cloth).at(0, -0.24, 1.07, (q) => q.soft(0.54, 0.4, 0.14, 0.06)); k.color("#33414f", Of.Cloth).at(0, 0.34, 0.82, (q) => q.torus(0.09, 0.025, 14, 6), Math.PI / 2); k.color("#ffe14d", Of.Metal).at(0, -0.1, 1.15, (q) => q.soft(0.07, 0.04, 0.02, 0.008)); k.color("#33414f", Of.Cloth); mirrored((s) => tube(k, [[s * 0.28, 0.16, 0.62], [s * 0.42, 0.17, 0.3], [s * 0.52, 0.1, -0.22], [s * 0.58, -0.2, -0.52], [s * 0.68, -0.52, -0.38], [s * 0.79, -0.58, 0.05], [s * 0.6, -0.46, 0.54], [s * 0.34, -0.4, 0.74]], () => 0.045, 26, 7)); })],
    61: () => [part("body", (k) => { for (let i = 0; i < 8; i++) k.push(0, -0.42, 0, 0, (i / 8) * TAU).color(i % 2 ? "#ffffff" : "#ff4d5e", Of.Gloss).torus(0.93, 0.21, 6, 12, TAU / 8).pop(); })],
    62: () => [part("body", (k) => { k.color("#ffffff", Of.Cloth); tube(k, [[0, 0, 0], [0.05, 0.5, 0.04], [0.02, 1.0, 0], [0, 1.45, 0]], () => 0.011, 14, 4); k.color("#ff3f5f", Of.Gloss).at(0, 1.92, 0, (q) => q.ball(0.4, 22, 16, 1.18)).at(0, 1.43, 0, (q) => q.cyl(0.07, 0.02, 0.07, 10)); }, "float", [0.52, 0, 0.42])],
    63: () => [part("neck", (k) => { k.color("#ffc53a", Of.Metal).at(0, 0.2, 0, (q) => q.torus(0.455, 0.045, 36, 8)); k.at(0, 0.16, -0.5, (q) => q.ball(0.085, 12, 8)); }), part("body", (k) => { k.color("#d9203f", Of.Cloth).push(0, -0.16, -0.12); arc(k, [[0.47, 0.2], [0.7, -0.02], [0.92, -0.32], [1.06, -0.7], [1.14, -0.98]], 3.3, true, 30); k.color("#ffc53a", Of.Cloth); arc(k, [[1.143, -0.98], [1.165, -1.05]], 3.3, true, 30); k.pop(); }, "sway", [0, 0.2, 0.1])],
    64: () => [part("body", (k) => { k.push(0, -0.3, 0.42, Math.PI / 2).color("#4d9a3a", Of.Gloss).lathe([[0.68, 0], [0.64, 0.24], [0.5, 0.46], [0.28, 0.6], [0, 0.65]], 28); k.color("#f2dfa4").at(0, 0.01, 0, (q) => q.torus(0.68, 0.09, 34, 8)); k.color("#2f6f2a", Of.Gloss); const six = around(6, (a) => [Math.cos(a) * 0.17, Math.sin(a) * 0.17]); k.push(0, 0.64, 0, -Math.PI / 2); plate(k, six, 0.05); k.pop(); for (let i = 0; i < 6; i++) { k.push(0, 0, 0, 0, (i / 6) * TAU).push(0, 0.43, 0.505, -0.72); plate(k, six, 0.05); k.pop().pop(); } k.pop(); })],
    65: () => [1, -1].map((s) => part("body", (k) => { const up: P2[] = [[0, 0.1], [0.25, 0.55], [0.7, 0.85], [1.05, 0.8], [1.1, 0.45], [0.8, 0.08], [0.2, -0.05]], low: P2[] = [[0.02, 0], [0.5, -0.04], [0.82, -0.28], [0.78, -0.62], [0.45, -0.68], [0.16, -0.36]], at = (l: readonly P2[], f: number): P2[] => { const c = [l.reduce((a, p) => a + p[0], 0) / l.length, l.reduce((a, p) => a + p[1], 0) / l.length] as const; return smooth(l.map(([x, y]): P2 => [(c[0] + (x - c[0]) * f) * s, c[1] + (y - c[1]) * f])); };
        for (const [l, a, b] of [[up, "#ff8a1f", "#ffd23f"], [low, "#ff5f8a", "#ffb3cf"]] as const) { k.color("#20242c", Of.Gloss); plate(k, at(l, 1), 0.03); k.color(a, Of.Gloss); plate(k, at(l, 0.8), 0.045); k.color(b, Of.Gloss); plate(k, at(l, 0.42), 0.06); } }, s > 0 ? "flap-right" : "flap-left", [s * 0.1, -0.1, 0.74])),
    66: () => [1, -1].map((s) => part("body", (k) => { [[9, 1.25, 0.0, "#ffffff"], [7, 0.85, 0.04, "#f1f6fb"], [5, 0.5, 0.08, "#ffffff"]].forEach(([n, long, z, c]) => { const many = n as number, l = long as number; for (let i = 0; i < many; i++) { const f = i / (many - 1), a = 1.15 - f * 1.75, len = l * (1 - f * 0.45), x = 0.05 + f * 0.1; k.color(c as string, Of.Cloth).push(s * (x + Math.cos(a) * len * 0.5), 0.12 + Math.sin(a) * len * 0.5, (z as number) + i * 0.004, 0, 0, s > 0 ? a : Math.PI - a); plate(k, oval(len * 0.54, 0.105, 12), 0.025); k.pop(); } }); }, s > 0 ? "flap-right" : "flap-left", [s * 0.12, -0.08, 0.72])),
    67: () => [part("body", (k) => { mirrored((s) => { k.push(s * 0.29, -0.2, 0.92).color("#dfe6ec", Of.Metal).cyl(0.22, 0.22, 0.74, 20, 0.04); k.color("#ff4d5e", Of.Gloss).at(0, 0.5, 0, (q) => q.lathe([[0.22, -0.13], [0.19, 0.03], [0.1, 0.15], [0, 0.19]], 20)); k.color("#33414f", Of.Metal).at(0, -0.46, 0, (q) => q.cyl(0.2, 0.12, 0.2, 18, 0.02)); k.color("#ffb02e", Of.Glow).at(0, -0.565, 0, (q) => q.cyl(0.14, 0.14, 0.02, 16, 0.004)); k.pop(); }); k.color("#33414f", Of.Metal).at(0, -0.1, 0.84, (q) => q.soft(0.5, 0.4, 0.2, 0.05)); k.color("#33414f", Of.Cloth); mirrored((s) => tube(k, [[s * 0.3, 0.14, 0.7], [s * 0.42, 0.17, 0.3], [s * 0.52, 0.1, -0.22], [s * 0.58, -0.2, -0.52], [s * 0.68, -0.52, -0.38], [s * 0.79, -0.58, 0.05], [s * 0.6, -0.46, 0.54], [s * 0.34, -0.4, 0.74]], () => 0.045, 26, 7)); })],
    // Trails and knockouts aren't worn. These are their pictures in the shop
    100: () => [part("body", (k) => { k.color("#bfeaff", Of.Gloss); for (const [x, y, r] of [[-0.2, -0.1, 0.42], [0.42, 0.3, 0.26], [0.3, -0.48, 0.17], [-0.42, 0.55, 0.14]] as const) k.at(x, y, 0, (q) => q.ball(r, 22, 16)); })],
    101: () => [part("body", (k) => { for (const [x, y, a, c] of [[-0.25, 0.1, 0.7, "#ffffff"], [0.3, -0.05, 1.4, "#ffe9a8"], [0.05, -0.45, 2.4, "#ffffff"]] as const) { k.color(c, Of.Cloth).push(x, y, 0, 0, 0, a); plate(k, around(18, (t) => [Math.cos(t) * 0.5, Math.sin(t) * 0.15 * (1 - Math.cos(t) * 0.35)]), 0.03); k.color("#d8cfae", Of.Cloth).bar([-0.62, 0, 0], [0.36, 0, 0], 0.022, 5); k.pop(); } })],
    102: () => [part("body", (k) => { for (const [x, y, r, a] of [[-0.15, -0.1, 0.42, 0.15], [0.42, 0.35, 0.24, -0.25], [0.4, -0.45, 0.17, 0.2]] as const) { k.color("#ff4f7d", Of.Gloss).push(x, y, 0, 0, 0, a); plate(k, heart(r), 0.12, [0, 0]); k.pop(); } })],
    103: () => [part("body", (k) => { for (const [x, y, r, c] of [[-0.15, -0.05, 0.45, "#ffd84d"], [0.45, 0.4, 0.24, "#9fe3ff"], [0.42, -0.42, 0.18, "#ffb3ef"]] as const) { k.color(c, Of.Gloss).push(x, y, 0, 0, 0, 0.2); plate(k, star(r), 0.1); k.pop(); } })],
    104: () => [part("body", (k) => { const fire = (s: number): P2[] => ([[0, -0.6], [0.36, -0.42], [0.44, -0.08], [0.3, 0.2], [0.24, 0.02], [0.12, 0.42], [-0.04, 0.72], [-0.12, 0.3], [-0.3, 0.12], [-0.44, -0.16], [-0.34, -0.44]] as P2[]).map(([x, y]) => [x * s, -0.6 + (y + 0.6) * s] as const); k.color("#ff4a1a", Of.Glow); plate(k, fire(1), 0.06, [0, -0.3]); k.color("#ff9a1f", Of.Glow); plate(k, fire(0.7), 0.09, [0, -0.35]); k.color("#ffe36b", Of.Glow); plate(k, fire(0.42), 0.12, [0, -0.45]); })],
    105: () => [part("body", (k) => { k.push(0, -0.4, 0, Math.PI / 2, 0, 0); RAINBOW.forEach((c, i) => k.color(c, Of.Gloss).push(0, 0, 0, 0, Math.PI / 2).torus(0.82 - i * 0.1, 0.055, 28, 8, Math.PI).pop()); k.pop(); })],
    106: () => [part("body", (k) => { for (const [x, y, z, a] of [[-0.12, 0.28, -0.1, 0.3], [0.14, -0.02, 0, -0.2], [-0.08, -0.34, 0.1, 0.12]] as const) { k.push(x, y, z, 0, 0, a); bill(k, 0.98); k.pop(); } })],
    120: () => [part("body", (k) => { for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 0.16 * Math.sqrt(i); k.color(RAINBOW[i % 6]!, Of.Gloss).at(Math.cos(a) * r, Math.sin(a) * r, 0, (q) => q.soft(0.17, 0.1, 0.02, 0.008), a * 0.7, a, a * 1.9); } })],
    121: () => [part("body", (k) => { k.color("#eaf4ff", Of.Cloth).push(0, -0.2, 0, 0, 0, 0.15).soft(1.05, 0.66, 0.34, 0.16).pop(); for (const [x, y, a] of [[-0.35, 0.45, 0.6], [0.1, 0.6, 1.5], [0.48, 0.42, 2.3]] as const) { k.color("#ffffff", Of.Cloth).push(x, y, 0.1, 0, 0, a); plate(k, oval(0.27, 0.08), 0.03); k.pop(); } })],
    122: () => [part("body", (k) => { for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; k.color(i % 2 ? "#ff8fb3" : "#ff3f6e", Of.Gloss).push(Math.sin(a) * 0.52, Math.cos(a) * 0.52, 0, 0, 0, -a); plate(k, heart(0.17), 0.08, [0, 0]); k.pop(); } k.color("#ff3f6e", Of.Gloss); plate(k, heart(0.32), 0.16, [0, 0]); })],
    123: () => [part("body", (k) => { for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, c = RAINBOW[i % 6]!; k.color(c, Of.Glow); tube(k, [[Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0], [Math.cos(a) * 0.42, Math.sin(a) * 0.42, 0], [Math.cos(a) * 0.66, Math.sin(a) * 0.66, 0]], (f) => 0.012 + f * 0.022, 6, 6); k.at(Math.cos(a) * 0.72, Math.sin(a) * 0.72, 0, (q) => q.ball(0.045, 8, 6)); } })],
    124: () => [part("body", (k) => { for (let i = 0; i < 7; i++) { const a = i * 2.4, r = 0.24 * Math.sqrt(i); k.push(Math.cos(a) * r, Math.sin(a) * r, i * 0.05, 0.3 * Math.sin(i), 0.4 * Math.cos(i * 2), a * 0.5); bill(k, 0.62); k.pop(); } })],
};

const made = new Map<number, Part[]>();
/** The pieces of an item, made the first time somebody wears it. Nothing for paint, which has no shape. */
export function partsOf(id: number): readonly Part[] { let p = made.get(id); if (!p) made.set(id, (p = MAKE[id]?.() ?? [])); return p; }
const rises = new Map<number, number>();
/** How far a hat rises above the duck's head, so that the name can stay clear of it. */
export function riseOf(hat: number): number { let r = rises.get(hat); if (r === undefined) rises.set(hat, (r = Math.max(0, ...partsOf(hat).map((p) => { p.g.computeBoundingBox(); return p.g.boundingBox!.max.y + p.pivot.y - 1.2; })))); return r; }

/** One material for everything that is worn. Each vertex says what it's made of. */
export function cloth(): THREE.MeshPhysicalMaterial {
    const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.38, clearcoat: 0.8, clearcoatRoughness: 0.12, side: THREE.DoubleSide });
    m.onBeforeCompile = (s) => {
        s.vertexShader = "attribute float tint; varying float vOf;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvOf = tint;");
        s.fragmentShader = "varying float vOf;\n" + s.fragmentShader
            .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nint of = int(vOf + 0.5); if (of == 1) { metalnessFactor = 1.0; roughnessFactor = 0.22; } else if (of == 3) roughnessFactor = 0.92; else if (of == 4) roughnessFactor = 0.12;")
            .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\nif (of == 2) totalEmissiveRadiance += diffuseColor.rgb*1.3;")
            .replace("#include <lights_physical_fragment>", "#include <lights_physical_fragment>\nif (of == 3) material.clearcoat = 0.0;");
    };
    m.customProgramCacheKey = () => "cloth";
    return m;
}

import * as THREE from "three";
import { type Along, even, type Hull, mix, pow, skin, step, tube, V } from "./cars.js";
import { Kit, Tile } from "./kit.js";

// The bus, the scooter and the bicycle, in the style of the cars: glass, gel and chrome, with waves and bubbles on the paint.
// They face +z, their left is +x, and y is 0 in the middle of their collider. match/rides.ts has their wheels, boxes and seats at the same places.

/** What comes after the four cars of art/cars.ts, in the order of Car.look() in the match. */
export const enum Ride { Bus = 4, Scooter, Bike }
const CHROME = "#dfe8ee", CREAM = "#fff3da", DARK = "#33414f", LAMP = "#fffbe6", PEARL = "#f8fdff", LIME = "#b4ee3a", AQUA = "#8fe6ff", TINTED = "#1d4a63";
type Spot = (x: number, z: number) => number;

// ---- The shell of the bus: slices that lie flat, one above the other, so that bands of glass and paint run all the way around it
const WIDE = 1.19, LONG = 3.68, TOP = 1.38, LOW = -1.06, WAIST = -0.28, AXLES = [2.3, -2.2] as const, HUB = -0.94, ARCH = 0.57;
/** The outline at its widest, in steps of the same length. */
const OUTLINE = (() => {
    const many = 4000, n = 5.2, at = (i: number) => { const a = (i / many) * Math.PI * 2; return new THREE.Vector2(WIDE * pow(Math.cos(a), 2 / n), LONG * pow(Math.sin(a), 2 / n)); };
    const far = [0]; for (let i = 1; i <= many; i++) far.push(far[i - 1]! + at(i).distanceTo(at(i - 1)));
    const count = 136, out: THREE.Vector2[] = []; for (let k = 0, i = 0; k < count; k++) { const want = (far[many]! * k) / count; while (far[i + 1]! < want) i++; out.push(at(i).lerp(at(i + 1), (want - far[i]!) / (far[i + 1]! - far[i]! || 1))); }
    return out;
})();
const around = (u: number, out = new THREE.Vector2()) => { const n = OUTLINE.length, k = ((u % n) + n) % n, i = Math.floor(k); return out.lerpVectors(OUTLINE[i]!, OUTLINE[(i + 1) % n]!, k - i); };
/** The shell at a place on the outline and a height. It gets narrower toward the roof, and its nose leans back. */
function shell(u: number, y: number, out = new THREE.Vector3()): THREE.Vector3 {
    const o = around(u), t = Math.min(1, y > WAIST ? (y - WAIST) / (TOP - WAIST) : (WAIST - y) / (WAIST - LOW)), m = y > WAIST ? 3.4 : 5, s = (1 - t ** m) ** (1 / m), z = (o.y * (LONG - (1 - s) * WIDE)) / LONG;
    return out.set(o.x * s, y, z - 0.34 * step(-0.1, TOP, y) * step(1.9, LONG, o.y));
}
function facing(u: number, y: number): THREE.Vector3 {
    if (y > TOP - 0.004) return new THREE.Vector3(0, 1, 0); if (y < LOW + 0.004) return new THREE.Vector3(0, -1, 0);
    const d = 0.25, e = Math.min(0.012, (TOP - y) * 0.5, (y - LOW) * 0.5), n = shell(u, y + e).sub(shell(u, y - e)).cross(shell(u + d, y).sub(shell(u - d, y))); return n.normalize();
}
/** A band of the shell between two lines. Inside out, it is the wall that the riders see. */
function band(k: Kit, from: Spot, to: Spot, rows: number, o: { grow?: number; inside?: boolean; keep?: (x: number, z: number) => boolean; shade?: (y: number) => number; ease?: number } = {}) {
    const n = OUTLINE.length, grow = o.grow ?? 0, way = o.inside ? -1 : 1, all: { id: number[]; cut: boolean[] }[] = [];
    for (let j = 0; j <= rows; j++) {
        const id: number[] = [], cut: boolean[] = [], f = 1 - (1 - j / rows) ** (o.ease ?? 1);
        for (let i = 0; i <= n; i++) {
            const a = around(i), y = mix(from(a.x, a.y), to(a.x, a.y), f), p = shell(i, y), q = facing(i, y); p.addScaledVector(q, grow); let gone = false;
            // What would be in front of a wheel moves to the edge of its arch
            if (Math.abs(p.x) > 0.72) for (const w of AXLES) {
                const dz = p.z - w, dy = p.y - HUB, d = Math.hypot(dz, dy); if (dy < 0 ? Math.abs(dz) >= ARCH : d >= ARCH) continue;
                gone = true; if (dy < 0) p.z = w + (dz < 0 ? -ARCH : ARCH); else { p.z = w + (dz / (d || 1)) * ARCH; p.y = HUB + (dy / (d || 1)) * ARCH; }
            }
            id.push(k.vert(p.x, p.y, p.z, q.x * way, q.y * way, q.z * way, 0.5, 0.5, o.shade ? o.shade(y) : 1)); cut.push(gone);
        }
        all.push({ id, cut });
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) {
        const A = all[j]!, B = all[j + 1]!; if (A.cut[i] && A.cut[i + 1] && B.cut[i] && B.cut[i + 1]) continue;
        if (o.keep) { const a = around(i + 0.5); if (!o.keep(a.x, a.y)) continue; }
        if (o.inside) k.face(A.id[i]!, A.id[i + 1]!, B.id[i + 1]!, B.id[i]!); else k.face(A.id[i + 1]!, A.id[i]!, B.id[i]!, B.id[i + 1]!);
    }
}
/** The place on the outline where the nose, the tail (way -1) or a side is. */
function find(way: "nose" | "tail" | "side", x: number, z: number): number {
    const n = OUTLINE.length; let best = 0, near = 9e9;
    for (let i = 0; i < n * 8; i++) { const a = around(i / 8), d = way === "side" ? (Math.sign(a.x) === Math.sign(x) ? Math.abs(a.y - z) : 9e8) : (way === "nose" ? a.y > 2.6 : a.y < -2.6) ? Math.abs(a.x - x) + Math.abs(Math.abs(a.y) - LONG) * 0.02 : 9e8; if (d < near) { near = d; best = i / 8; } }
    return best;
}
/** Draws something on the shell, turned so that its +z looks out of it. */
function mount(k: Kit, u: number, y: number, draw: (k: Kit) => void, out = 0) {
    const p = shell(u, y), n = facing(u, y), r = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(n, new THREE.Vector3(), new THREE.Vector3(0, 1, 0))));
    k.at(p.x + n.x * out, p.y + n.y * out, p.z + n.z * out, draw, r.x, r.y, r.z);
}
/** A line that follows the shell. */
const trace = (line: Spot, grow: number): THREE.Vector3[] => OUTLINE.map((a, i) => { const y = line(a.x, a.y); return shell(i, y).addScaledVector(facing(i, y), grow); });

/** The lower edge of the glass: it dives beside the driver like a wave, and rises toward the back. */
const SILL: Spot = (_, z) => 0.03 - 0.44 * Math.exp(-(((z - 2.55) / 0.62) ** 2)) - 0.12 * step(3, 3.6, z) + 0.26 * step(-1.5, -3.5, z);
/** Where the color ends, and the two ribbons above it. */
const WAVE: Spot = (_, z) => mix(-0.16, -0.76, step(-3.7, 2.4, z)) + 0.05 * Math.sin(z * 2.1), CREST: Spot = (x, z) => WAVE(x, z) + 0.05, FOAM: Spot = (x, z) => CREST(x, z) + 0.075 + 0.045 * Math.sin(z * 1.3 + 0.8);
const HEAD: Spot = (_, z) => 1.0 - 0.03 * step(3, 3.6, z), flat = (y: number): Spot => () => y;
/** Slim posts between the windows. They lean forward like those of a fast train. */
const POSTS = [1.72, 0.25, -1.22, -2.6] as const;
const PIXELS: Record<string, readonly string[]> = { Q: ["01110", "10001", "10101", "10010", "01101"], U: ["10001", "10001", "10001", "10001", "01110"], A: ["01110", "10001", "11111", "10001", "10001"], C: ["01111", "10000", "10000", "10000", "01111"], K: ["10001", "10010", "11100", "10010", "10001"] };

/** A round gel lamp in a chrome ring. Small ones need fewer sides. */
function gel(k: Kit, r: number, color: string, shine: string, ring = 0.2) {
    const n = r > 0.15 ? 22 : r > 0.06 ? 16 : 10, half = Math.round(n * 0.3);
    k.color(CHROME).at(0, 0, 0.01, (q) => q.torus(r, r * ring, n, half), Math.PI / 2); k.color(color).at(0, 0, 0, (q) => q.ball(r * 0.97, n, half + 1, 0.55), Math.PI / 2); if (r > 0.05) k.color(shine).at(0, r * 0.3, r * 0.42, (q) => q.ball(r * 0.46, Math.round(n * 0.6), 4, 0.24), Math.PI / 2);
}
/** A bubble on the paint, with a bright edge and a highlight. */
function bubble(k: Kit, r: number, color: string) { const n = r > 0.08 ? 16 : 12; k.color(color).at(0, 0, 0, (q) => q.ball(r, n, 3, 0.07), Math.PI / 2); k.color("#ffffff").at(0, 0, 0.004, (q) => q.torus(r, r * 0.07 + 0.004, n, 4), Math.PI / 2).at(-r * 0.32, r * 0.36, r * 0.05, (q) => q.ball(r * 0.24, 7, 3, 0.12), Math.PI / 2); }
/** A leaf that lies flat, with its stem at the bottom. */
function leaf(k: Kit, long: number, wide: number, turn: number, color: string) {
    k.color(color).push(0, 0, 0, 0, 0, turn); const m = k.vert(0, long * 0.5, 0.02, 0, 0, 1), ring: number[] = []; for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2, t = (1 - Math.cos(a)) / 2; ring.push(k.vert(Math.sin(a) * wide * (1.25 - t * 0.75), t * long, 0, Math.sin(a) * 0.5, 0, 1)); }
    for (let i = 0; i < 18; i++) k.tri(ring[(i + 1) % 18]!, ring[i]!, m); k.color("#f4ffe0").bar([0, 0.01, 0.012], [0, long * 0.84, 0.014], 0.006, 4).pop();
}

function bus(): Kit {
    const k = new Kit(); k.use(Tile.Plain);
    const gloss = (y: number) => mix(0.66, 1, step(LOW, WAIST, y));
    k.color("#ffffff", 1); band(k, flat(LOW), flat(LOW + 0.06), 3, { shade: gloss }); band(k, flat(LOW + 0.06), WAVE, 7, { shade: gloss });
    k.color("#ffffff"); band(k, WAVE, CREST, 1); k.color(LIME); band(k, CREST, FOAM, 1); k.color(PEARL); band(k, FOAM, SILL, 4); band(k, HEAD, flat(1.1), 1);
    // The roof: two strips of glass along its edges, and pearl between them
    band(k, flat(1.27), flat(TOP), 7, { ease: 2.4 }); band(k, flat(1.1), flat(1.27), 2, { keep: (x, z) => Math.abs(x) < WIDE * 0.86 || z > 2.5 || z < -2.9 || POSTS.some((p) => Math.abs(z - p + 0.18) < 0.1) });
    // The dark edge where the glass is glued on, and chrome under it
    k.color(TINTED); band(k, SILL, (x, z) => SILL(x, z) + 0.045, 1, { grow: 0.004 }); band(k, (x, z) => HEAD(x, z) - 0.05, HEAD, 1, { grow: 0.004 }); k.color(CHROME); tube(k, trace(SILL, 0.006), 0.017, true, 5);
    for (const s of [-1, 1]) for (const p of POSTS) { const a = find("side", s, p), b = find("side", s, p - 0.2), lean = (t: number) => shell(mix(a, b, t), mix(SILL(0, p), 1.0, t)).addScaledVector(facing(mix(a, b, t), mix(SILL(0, p), 1.0, t)), 0.002); k.color(PEARL); tube(k, Array.from({ length: 7 }, (_, i) => lean(i / 6)), 0.045, false, 6); }
    // Inside: a light floor, walls, and a seat for everyone
    k.use(Tile.WoodFloor).color("#ffe9c4"); for (const [wide, from, to] of [[1.38, -3.3, 3.2], [2.2, -1.6, 1.7], [1.9, 2.9, 3.2], [1.9, -3.3, -2.8]] as const) k.at(0, wide > 1.4 ? -0.622 : -0.62, (from + to) / 2, (q) => q.box(wide, 0.06, to - from)); k.use(Tile.Plain).color("#dff4fb"); band(k, flat(-0.6), SILL, 3, { grow: -0.045, inside: true }); k.color("#f4fcff"); band(k, flat(1.27), flat(TOP), 4, { grow: -0.03, inside: true, ease: 2 });
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
        const z = 2.35 - i * 1.45; k.color(i % 2 ? "#3ec9ee" : "#9bdc2c").at(s * 0.62, -0.42, z, (q) => q.soft(0.82, 0.2, 0.66, 0.09)).at(s * 0.62, -0.08, z - 0.38, (q) => q.soft(0.8, 0.76, 0.16, 0.07), -0.1); k.color("#ffffff").at(s * 0.62, 0.3, z - 0.42, (q) => q.soft(0.56, 0.14, 0.17, 0.06), -0.1);
        k.color(CHROME).at(s * 0.62, -0.55, z, (q) => q.cyl(0.07, 0.12, 0.14, 12)); if (i) k.bar([s * 0.2, -0.6, z - 0.42], [s * 0.2, 1.25, z - 0.42], 0.022, 7);
    }
    k.color(PEARL).at(0, -0.3, 3.16, (q) => q.soft(1.9, 0.42, 0.34, 0.14)); k.color(DARK).at(0.62, 0.0, 2.92, (q) => { q.torus(0.22, 0.026, 24, 6); q.cyl(0.06, 0.06, 0.03, 10); q.bar([0, 0, 0], [0, -0.26, 0.16], 0.025, 6); }, -0.9);
    // What is under it, and the dark of the arches
    k.color("#232c35").at(0, -0.84, 0, (q) => q.soft(1.46, 0.3, 6.9, 0.05));
    for (const w of AXLES) for (const s of [-1, 1]) {
        // Dark from below, and from inside a box over the wheel
        const n = 14, x0 = s * 0.69, x1 = s * 1.17;
        for (const way of [-1, 1]) {
            const R = ARCH + (way > 0 ? 0.03 : 0.01); let last: number[] = []; k.color(way > 0 ? "#dff4fb" : "#232c35");
            for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI, y = Math.sin(a), z = Math.cos(a), row = [x0, way > 0 ? s * 1.13 : x1].map((x) => k.vert(x, HUB + y * R, w + z * R, 0, y * way, z * way)); if (i) { const f = [last[0]!, last[1]!, row[1]!, row[0]!] as const; if (s * way < 0) k.face(f[3], f[2], f[1], f[0]); else k.face(...f); } last = row; }
        }
        const u = find("side", s, w); k.color(CHROME); tube(k, Array.from({ length: 19 }, (_, i) => { const a = (i / 18) * Math.PI, y = HUB + Math.sin(a) * ARCH, z = w + Math.cos(a) * ARCH, p = shell(u, y); return V(p.x + s * 0.004, y, z); }), 0.03, false, 6);
    }
    // A face: round eyes, a smile and a chrome bumper, and round red lights behind
    const nose = (x: number) => find("nose", x, 0), tail = (x: number) => find("tail", x, 0);
    for (const s of [-1, 1]) {
        mount(k, nose(s * 0.74), -0.43, (q) => gel(q, 0.2, LAMP, "#bfe9ff"), 0.01); mount(k, nose(s * 0.42), -0.5, (q) => gel(q, 0.085, "#ffb02e", "#fff0c0"), 0.01);
        for (const [y, c, h] of [[-0.3, "#ff2f45", "#ffc4b8"], [-0.58, "#ffa51f", "#fff0c0"]] as const) mount(k, tail(s * 0.86), y, (q) => gel(q, 0.12, c, h), 0.01);
        k.color(CHROME); tube(k, [V(s * 1.1, 0.72, 3.02), V(s * 1.36, 0.8, 3.26), V(s * 1.42, 0.62, 3.32)], 0.022, false, 6); k.color("#ffffff", 1).at(s * 1.42, 0.44, 3.32, (q) => q.soft(0.17, 0.42, 0.13, 0.06)); k.color("#bfe9ff").at(s * 1.42, 0.44, 3.25, (q) => q.soft(0.13, 0.36, 0.02, 0.008));
    }
    const across = (on: (x: number) => number, y: (x: number) => number, wide: number, out: number, n = 22) => Array.from({ length: n + 1 }, (_, i) => { const x = ((i / n) * 2 - 1) * wide, u = on(x); return shell(u, y(x)).addScaledVector(facing(u, y(x)), out); });
    k.color(DARK); tube(k, across(nose, (x) => -0.7 + x * x * 0.7, 0.36, 0.004), 0.04); k.color(CHROME); tube(k, across(nose, (x) => -0.66 + x * x * 0.7, 0.39, 0.016), 0.016);
    for (const on of [nose, tail]) { k.color(CHROME); tube(k, across(on, () => -0.9, 1.0, 0.05, 26), 0.075, false, 8); mount(k, on(0), -0.88, (q) => { q.color("#ffffff").soft(0.5, 0.17, 0.03, 0.012); q.color("#1a8ce8"); for (let i = 0; i < 5; i++) q.at(-0.17 + i * 0.085, 0, 0.016, (r) => r.soft(0.05, 0.08, 0.012, 0.005)); }, 0.14); }
    // Where it goes, in lights
    k.at(0, 1.31, 3.1, (q) => {
        q.color("#12303f").soft(1.3, 0.28, 0.16, 0.06); q.color("#9dfbff"); const word = "QUACK", s = 0.036;
        [...word].forEach((c, n) => PIXELS[c]!.forEach((row, y) => [...row].forEach((on, x) => { if (on === "1") q.quad((n * 6 + x - (word.length * 6 - 2) / 2) * s, (2 - y) * s, 0.084, s * 0.42, 0, 0, 0, s * 0.42, 0); })));
    }, -0.12);
    // Bubbles rise from the wave, and leaves grow at the back
    for (const s of [-1, 1]) {
        for (const [z, y, r, c] of [[1.35, -0.3, 0.1, AQUA], [1.02, -0.14, 0.055, LIME], [0.62, -0.3, 0.075, "#ffffff"], [0.35, -0.08, 0.05, AQUA], [0.05, -0.26, 0.11, LIME], [-0.38, -0.06, 0.07, AQUA], [-0.72, -0.19, 0.05, "#ffffff"]] as const) mount(k, find("side", s, z), y, (q) => bubble(q, r, c), 0.004);
        mount(k, find("side", s, -3.02), 0.02, (q) => { leaf(q, 0.34, 0.085, 0.5, "#57b81c"); leaf(q, 0.4, 0.1, -0.35, "#8fdb2f"); }, 0.012);
        // The seams of the doors
        k.color(TINTED); for (const z of s < 0 ? [3.02, 2.55, 2.08] : [2.94, 2.12]) { const u = find("side", s, z), low = z > 2.9 || z < 2.2 ? -0.5 : -0.38; tube(k, Array.from({ length: 6 }, (_, i) => { const y = mix(low, SILL(0, z), i / 5); return shell(u, y).addScaledVector(facing(u, y), -0.002); }), 0.009, false, 4); }
        k.color(CHROME); mount(k, find("side", s, s < 0 ? 2.42 : 2.2), -0.46, (q) => q.soft(0.16, 0.035, 0.03, 0.014), 0.014);
    }
    // On the roof: rims for two domes, and panels that drink the sun
    for (const z of [1.55, 0.15]) k.color(CHROME).at(0, TOP - 0.01, z, (q) => q.torus(0.5, 0.045, 30, 8));
    for (const z of [-1.1, -2.05]) { k.color(PEARL).at(0, TOP + 0.025, z, (q) => q.soft(1.36, 0.09, 0.86, 0.04)); k.use(Tile.Solar).color("#ffffff").quad(0, TOP + 0.075, z, 0.62, 0, 0, 0, 0, -0.37).use(Tile.Plain); }
    return k;
}
function busGlass(): Kit {
    const k = new Kit(); k.use(Tile.Plain).color("#ffffff"); band(k, SILL, HEAD, 6); band(k, flat(1.1), flat(1.27), 2, { keep: (x, z) => Math.abs(x) >= WIDE * 0.86 && z <= 2.5 && z >= -2.9 });
    for (const z of [1.55, 0.15]) k.at(0, TOP - 0.02, z, (q) => q.lathe(Array.from({ length: 8 }, (_, i) => { const a = (i / 7) * Math.PI * 0.5; return [Math.cos(a) * 0.5 + 1e-4, Math.sin(a) * 0.3] as const; }), 28));
    return k;
}

// ---- Two wheels. What turns with the handlebar is a model of its own
/** Where the handlebar turns, and how far its post leans back. */
export const STEER: Record<number, { y: number; z: number; lean: number }> = { [Ride.Scooter]: { y: 0.22, z: 0.47, lean: 0.34 }, [Ride.Bike]: { y: 0.28, z: 0.42, lean: 0.3 } };
/** Their wheels: how far to the front and the back, how high at rest, and how big. */
export const WHEELS: Record<number, { front: number; rear: number; radius: number }> = { [Ride.Scooter]: { front: 0.64, rear: -0.58, radius: 0.26 }, [Ride.Bike]: { front: 0.57, rear: -0.57, radius: 0.33 } };
export const CRANK = { y: -0.25, z: -0.03 } as const;
const curve = (points: readonly (readonly [number, number, number])[], n: number) => new THREE.CatmullRomCurve3(points.map((p) => V(...p)), false, "centripetal").getPoints(n);
/** A strip of sheet metal around a wheel, rounded across. Angles go from the front over the top. */
function fender(k: Kit, y: number, z: number, r: number, from: number, to: number, wide: number, n = 20) {
    for (const way of [1, -1]) {
        const rows: number[][] = [], m = 6; for (let i = 0; i <= n; i++) { const a = mix(from, to, i / n), t = Math.sin(Math.min(1, Math.min(i, n - i) / 2.5) * Math.PI * 0.5), row: number[] = []; for (let j = 0; j <= m; j++) { const b = (j / m - 0.5) * Math.PI * 0.9, R = r - (1 - Math.cos(b)) * wide * 0.5 + (way < 0 ? -0.008 : 0), x = Math.sin(b) * wide * 0.62 * (0.35 + 0.65 * t); row.push(k.vert(x, y + Math.sin(a) * R, z + Math.cos(a) * R, Math.sin(b) * way, Math.sin(a) * Math.cos(b) * way, Math.cos(a) * Math.cos(b) * way)); } rows.push(row); }
        for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = rows[i]!, b = rows[i + 1]!; if (way > 0) k.face(a[j]!, a[j + 1]!, b[j + 1]!, b[j]!); else k.face(b[j]!, b[j + 1]!, a[j + 1]!, a[j]!); }
    }
}
const pod = (at: number, long: number, wide: number | Along, low: number | Along, top: number | Along, n = 2.5, e = 2.3): Hull => { const f = (v: number | Along): Along => (typeof v === "number" ? even(v) : v), lo = f(low), hi = f(top); return { at, long, n, e, wide: f(wide), low: lo, top: hi, mid: (z) => (lo(z) + hi(z)) / 2 }; };
/** Part of a pod in another color: a stripe along both sides, between two angles up from its widest line. */
const stripe = (k: Kit, h: Hull, from: number, to: number, grow = 0.005) => skin(k, h, { around: 48, gap: 0.08, grow, keep: (_, a) => { const up = a < Math.PI ? Math.min(a, Math.PI - a) : -Math.min(a - Math.PI, Math.PI * 2 - a); return up > from && up < to; } });

function scooter(): Kit {
    const k = new Kit(); k.use(Tile.Plain);
    // One swoosh from the nose down to the floor and up over the back wheel
    const back = pod(-0.44, 0.53, (z) => mix(0.2, 0.235, step(-0.9, -0.5, z)), (z) => mix(-0.13, -0.36, step(-0.95, -0.35, z)), (z) => mix(0.1, 0.06, step(-0.9, -0.1, z)), 2.5, 2.4);
    k.color("#ffffff", 1); skin(k, back, { around: 24, gap: 0.09 }); for (const s of [-1, 1]) { const cheek = pod(0, 0.37, 0.1, -0.16, 0.13, 2.2, 2); k.color("#ffffff", 1).at(s * 0.18, -0.15, -0.5, (q) => { skin(q, cheek, { around: 20, gap: 0.08 }); q.color("#ffffff"); stripe(q, cheek, 0.35, 0.72); q.color(LIME); stripe(q, cheek, 0.1, 0.28); }); k.color(CHROME); tube(k, Array.from({ length: 15 }, (_, i) => { const a = mix(0.35, Math.PI - 0.35, i / 14); return V(s * 0.272, -0.17 - Math.sin(a) * 0.145, -0.5 + Math.cos(a) * 0.37); }), 0.013, false, 6); }
    k.color("#ffffff", 1); skin(k, pod(0.1, 0.46, 0.2, -0.42, -0.32, 3.4, 3), { around: 18, gap: 0.12 }); k.color(DARK); for (const x of [-0.09, -0.03, 0.03, 0.09]) k.at(x, -0.318, 0.14, (q) => q.soft(0.022, 0.014, 0.42, 0.006)); k.color(CHROME); for (const s of [-1, 1]) tube(k, curve([[s * 0.17, -0.37, -0.28], [s * 0.212, -0.38, 0.05], [s * 0.2, -0.36, 0.34], [s * 0.15, -0.28, 0.5]], 12), 0.016, false, 6);
    const shield = pod(0, 0.43, (z) => mix(0.235, 0.15, step(0, 0.43, z)), -0.085, 0.035, 2.5, 2.1); k.push(0, -0.03, 0.47, -(Math.PI / 2 + 0.3)); k.color("#ffffff", 1); skin(k, shield, { around: 28, gap: 0.08 }); k.color("#ffffff"); skin(k, shield, { around: 32, gap: 0.08, grow: 0.005, keep: (_, a) => a > Math.PI * 1.5 - 0.5 && a < Math.PI * 1.5 + 0.5 }); k.color(LIME); skin(k, shield, { around: 64, gap: 0.08, grow: 0.007, keep: (_, a) => Math.abs(a - Math.PI * 1.5) < 0.16 }); k.pop();
    for (const s of [-1, 1]) k.at(s * 0.14, 0.0, 0.535, (q) => gel(q, 0.034, "#ffb02e", "#fff0c0"), -0.25, s * 0.5);
    // A seat for two, with a step up to the second
    k.color(CREAM); const seat = pod(-0.43, 0.52, (z) => mix(0.13, 0.175, step(0.1, -0.35, z)), 0.02, (z) => 0.155 + 0.05 * step(-0.38, -0.55, z), 3, 2.6); skin(k, seat, { around: 20, gap: 0.07 }); k.color("#ffffff", 1); stripe(k, seat, -0.5, -0.1, 0.006);
    k.color(CHROME); tube(k, curve([[0.15, 0.08, -0.74], [0.16, 0.2, -0.94], [0.1, 0.25, -1.02], [0, 0.26, -1.04], [-0.1, 0.25, -1.02], [-0.16, 0.2, -0.94], [-0.15, 0.08, -0.74]], 22), 0.018, false, 7);
    k.at(0, -0.03, -0.955, (q) => gel(q, 0.075, "#ff2f45", "#ffc4b8"), 0, Math.PI); for (const s of [-1, 1]) k.at(s * 0.135, -0.05, -0.9, (q) => gel(q, 0.035, "#ffb02e", "#fff0c0"), 0, Math.PI - s * 0.5); k.color("#ffffff").at(0, -0.2, -0.95, (q) => q.soft(0.2, 0.11, 0.015, 0.006), 0.25);
    k.color(CHROME).at(-0.2, -0.42, -0.62, (q) => q.lathe([[0.01, -0.34], [0.03, -0.3], [0.05, -0.05], [0.055, 0.2], [0.045, 0.3], [0.03, 0.3]], 14), -Math.PI / 2 - 0.12); k.color(DARK).at(-0.2, -0.385, -0.915, (q) => q.ball(0.03, 8, 5)); k.color("#3b4854").at(0.0, -0.36, -0.48, (q) => q.soft(0.24, 0.2, 0.34, 0.08));
    return k;
}
function scooterFork(): Kit {
    const k = new Kit(), w = WHEELS[Ride.Scooter]!; k.use(Tile.Plain); k.color(CHROME).bar([0, -0.12, 0.56], [0, 0.42, 0.4], 0.032, 9); for (const s of [-1, 1]) tube(k, curve([[s * 0.05, -0.08, 0.56], [s * 0.115, -0.18, 0.6], [s * 0.118, -0.39, w.front]], 8), 0.022, false, 7);
    k.color("#ffffff", 1); fender(k, -0.39, w.front, 0.315, 0.1, 2.5, 0.25); k.color("#ffffff"); fender(k, -0.39, w.front, 0.321, 0.3, 2.3, 0.06);
    const head = pod(0.43, 0.17, 0.16, 0.34, 0.55, 2.3, 2.1); k.color("#ffffff", 1); skin(k, head, { around: 20, gap: 0.06 }); k.at(0, 0.445, 0.56, (q) => gel(q, 0.115, LAMP, "#bfe9ff"), -0.08);
    k.color("#123c50").at(0, 0.56, 0.38, (q) => q.ball(0.075, 16, 6, 0.3), -0.5); k.color("#9dfbff").at(0, 0.578, 0.37, (q) => q.ball(0.05, 14, 5, 0.25), -0.5);
    const bar = curve([[0.38, 0.5, 0.24], [0.24, 0.53, 0.33], [0, 0.47, 0.42], [-0.24, 0.53, 0.33], [-0.38, 0.5, 0.24]], 22); k.color(CHROME); tube(k, bar, 0.018, false, 7);
    for (const s of [-1, 1]) {
        k.color(CREAM).bar([s * 0.27, 0.527, 0.315], [s * 0.39, 0.497, 0.233], 0.033, 10); k.color(CHROME); tube(k, curve([[s * 0.22, 0.53, 0.34], [s * 0.27, 0.66, 0.36], [s * 0.34, 0.74, 0.35]], 8), 0.01, false, 5);
        k.at(s * 0.37, 0.78, 0.345, (q) => { q.color("#ffffff", 1).at(0, 0, 0.01, (r) => r.ball(0.085, 16, 8, 0.5), Math.PI / 2); q.color(CHROME).at(0, 0, -0.015, (r) => r.torus(0.08, 0.012, 18, 6), Math.PI / 2); q.color("#c9efff").at(0, 0, -0.018, (r) => r.ball(0.076, 14, 5, 0.1), Math.PI / 2); });
    }
    return k;
}
/** A bubble of a windscreen. */
function scooterGlass(): Kit { const k = new Kit(), h = pod(0, 0.34, 0.27, -0.42, 0.42, 2, 2); k.use(Tile.Plain).color("#ffffff").at(0, 0.5, 0.33, (q) => { for (const g of [0, 0.014]) skin(q, h, { around: 40, gap: 0.045, grow: g, cuts: [0.06], keep: (z, a) => z > 0.06 && a < Math.PI }); }, -0.24); return k; }

function bike(): Kit {
    const k = new Kit(), { rear } = WHEELS[Ride.Bike]!, axle = -0.245; k.use(Tile.Plain);
    // The frame is one fat wave from the handlebar down to the pedals and up to the saddle
    const wave = curve([[0, 0.3, 0.41], [0, 0.12, 0.37], [0, -0.13, 0.2], [0, -0.235, -0.02], [0, -0.13, -0.2], [0, 0.1, -0.26], [0, 0.22, -0.28]], 34); k.color("#ffffff", 1); tube(k, wave, 0.052, false, 12); k.color("#ffffff"); for (const s of [-1, 1]) tube(k, wave.slice(3, 30).map((p) => V(s * 0.04, p.y, p.z)), 0.018, false, 6); k.color(LIME); for (const s of [-1, 1]) tube(k, wave.slice(8, 26).map((p) => V(s * 0.053, p.y, p.z)), 0.008, false, 5);
    k.color("#ffffff", 1); for (const s of [-1, 1]) { tube(k, curve([[s * 0.03, -0.235, -0.02], [s * 0.075, -0.27, -0.22], [s * 0.07, axle, rear]], 12), 0.02, false, 7); tube(k, curve([[s * 0.03, 0.07, -0.26], [s * 0.075, 0.06, -0.46], [s * 0.08, -0.06, -0.6], [s * 0.07, axle, rear]], 14), 0.017, false, 7); }
    k.color("#ffffff", 1); fender(k, axle, rear, 0.385, 0.35, 3.0, 0.13, 26); k.color(CHROME).at(0, 0.3, 0.41, (q) => q.cyl(0.055, 0.055, 0.03, 14), -0.3).at(0, axle, rear, (q) => q.cyl(0.028, 0.028, 0.19, 10), 0, 0, Math.PI / 2).bar([0, 0.2, -0.28], [0, 0.31, -0.3], 0.02, 8);
    // A saddle, and a cushion for a friend
    k.color(CREAM); skin(k, pod(-0.27, 0.2, (z) => mix(0.115, 0.04, step(-0.36, -0.1, z)), 0.29, (z) => 0.36 + 0.02 * step(-0.3, -0.45, z), 2.4, 2.3), { around: 20, gap: 0.035 }); k.color(CHROME); for (const s of [-1, 1]) { tube(k, curve([[s * 0.085, 0.165, -0.38], [s * 0.1, 0.17, -0.7], [s * 0.06, 0.17, -0.94], [0, 0.17, -0.97]], 14), 0.012, false, 6); k.bar([s * 0.095, 0.16, -0.68], [s * 0.075, axle + 0.02, rear], 0.01, 6); }
    k.color(LIME); skin(k, pod(-0.69, 0.25, 0.13, 0.17, 0.245, 3, 2.8), { around: 20, gap: 0.05 }); k.at(0, 0.1, -0.985, (q) => gel(q, 0.042, "#ff2f45", "#ffc4b8"), 0, Math.PI);
    // A round guard over the chain
    k.color("#ffffff", 1).at(-0.075, CRANK.y, CRANK.z, (q) => q.cyl(0.115, 0.115, 0.018, 24, 0.008), 0, 0, Math.PI / 2); k.color("#ffffff").at(-0.088, CRANK.y, CRANK.z, (q) => q.torus(0.075, 0.009, 22, 5), 0, 0, Math.PI / 2); k.color("#ffffff", 1); tube(k, [V(-0.075, CRANK.y + 0.06, CRANK.z), V(-0.085, axle + 0.05, rear + 0.05)], 0.03, false, 8);
    return k;
}
function bikeFork(): Kit {
    const k = new Kit(), { front } = WHEELS[Ride.Bike]!, axle = -0.245; k.use(Tile.Plain); k.color(CHROME).bar([0, 0.24, 0.43], [0, 0.47, 0.355], 0.022, 8);
    k.color("#ffffff", 1); for (const s of [-1, 1]) tube(k, curve([[s * 0.02, 0.2, 0.44], [s * 0.07, 0.11, 0.47], [s * 0.075, -0.05, 0.505], [s * 0.07, axle, front]], 14), 0.02, false, 7); fender(k, axle, front, 0.385, 0.45, 2.75, 0.13, 24); k.color(CHROME).at(0, axle, front, (q) => q.cyl(0.028, 0.028, 0.19, 10), 0, 0, Math.PI / 2);
    // A handlebar like a gull's wings, a bell, a lamp, and a basket of flowers
    k.color(CHROME); tube(k, curve([[0.33, 0.43, 0.13], [0.33, 0.49, 0.26], [0.2, 0.52, 0.36], [0, 0.47, 0.36], [-0.2, 0.52, 0.36], [-0.33, 0.49, 0.26], [-0.33, 0.43, 0.13]], 30), 0.015, false, 7); for (const s of [-1, 1]) k.color(CREAM).bar([s * 0.331, 0.418, 0.1], [s * 0.331, 0.478, 0.225], 0.026, 9);
    k.color(CHROME).at(0.15, 0.56, 0.35, (q) => q.lathe([[0.045, -0.01], [0.042, 0.015], [0.025, 0.035], [0, 0.04]], 14)).at(0, 0.185, 0.5, (q) => q.soft(0.05, 0.03, 0.14, 0.01)); k.at(0, 0.19, 0.6, (q) => gel(q, 0.07, LAMP, "#bfe9ff"));
    k.at(0, 0.37, 0.58, (q) => {
        q.color("#ffffff"); const ring = (y: number, r: number) => Array.from({ length: 20 }, (_, i) => { const a = (i / 20) * Math.PI * 2; return V(pow(Math.cos(a), 0.7) * r * 1.3, y, pow(Math.sin(a), 0.7) * r); });
        for (const [y, r, t] of [[-0.1, 0.1, 0.009], [-0.03, 0.112, 0.007], [0.035, 0.122, 0.007], [0.1, 0.133, 0.014]] as const) tube(q, ring(y, r), t, true, 5); const a = ring(-0.1, 0.1), b = ring(0.1, 0.133); a.forEach((p, i) => q.bar([p.x, p.y, p.z], [b[i]!.x, b[i]!.y, b[i]!.z], 0.006, 4)); q.color("#57b81c").at(0, -0.02, 0, (r) => r.ball(0.12, 12, 6, 0.75));
        for (const [x, y, z, r, c] of [[-0.09, 0.12, 0.03, 0.05, "#ffffff"], [0.07, 0.14, 0.04, 0.055, "#ff8fc2"], [0, 0.15, -0.05, 0.05, "#ffe14d"], [0.12, 0.11, -0.05, 0.042, "#ffffff"], [-0.1, 0.13, -0.06, 0.045, "#7fdcff"]] as const) { q.color(c); for (let i = 0; i < 5; i++) { const t = (i / 5) * Math.PI * 2; q.at(x + Math.sin(t) * r * 0.75, y, z + Math.cos(t) * r * 0.75, (p) => p.ball(r * 0.55, 6, 3, 0.5)); } q.color(c === "#ffe14d" ? "#ff8a1f" : "#ffd21f").at(x, y + r * 0.22, z, (p) => p.ball(r * 0.4, 7, 3, 0.7)); }
        for (const [t, l] of [[0.4, 0.15], [-0.7, 0.14], [1.2, 0.13]] as const) q.at(0, 0.08, 0.05, (p) => leaf(p, l, 0.035, t, "#8fdb2f"), 0.5);
    });
    return k;
}
/** The pedals, which turn. Their middle is at CRANK. */
function cranks(): Kit { const k = new Kit(); k.use(Tile.Plain); for (const s of [-1, 1]) { k.color(CHROME).bar([s * 0.07, 0, 0], [s * 0.1, s * 0.15, 0], 0.014, 6); k.color("#ffffff", 1).at(s * 0.15, s * 0.15, 0, (q) => q.soft(0.1, 0.028, 0.09, 0.012)); } k.color(CHROME).at(0, 0, 0, (q) => q.cyl(0.03, 0.03, 0.2, 10), 0, 0, Math.PI / 2); return k; }
/** What the bicycle stands on while nobody rides it. It turns around its top, which is at STAND. */
export const STAND = { x: 0.05, y: -0.27, z: -0.12 } as const;
export function stand(): Kit { const k = new Kit(); k.use(Tile.Plain).color(CHROME).bar([0, 0, 0], [0.11, -0.295, -0.04], 0.013, 6); return k; }
/** A cream tire on a rim in the bicycle's color, with a hub that three waves hold. Its axle is x. */
function bikeWheel(): Kit {
    const k = new Kit(); k.use(Tile.Plain).push(0, 0, 0, 0, 0, Math.PI / 2); k.color("#fff6e2").torus(0.299, 0.031, 36, 9); k.color("#2b3540").torus(0.314, 0.018, 36, 7); k.color("#ffffff", 1).torus(0.262, 0.017, 34, 7); k.color(CHROME).cyl(0.034, 0.034, 0.11, 12).pop();
    k.color("#ffffff", 1); for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2, at = (r: number, t: number): [number, number, number] => [0, Math.cos(a + t) * r, Math.sin(a + t) * r]; tube(k, curve([at(0.02, 0), at(0.11, 0.1), at(0.19, 0.36), at(0.258, 0.75)], 10), 0.013, false, 6); }
    return k;
}
/** The glass in that wheel. */
function disc(): Kit { const k = new Kit(); k.use(Tile.Plain).color("#ffffff").push(0, 0, 0, 0, 0, Math.PI / 2).lathe([[0, -0.03], [0.14, -0.024], [0.256, -0.006]], 28).lathe([[0.256, 0.006], [0.14, 0.024], [0, 0.03]], 28).pop(); return k; }

export const rideBody = (look: Ride): Kit => (look === Ride.Bus ? bus() : look === Ride.Scooter ? scooter() : bike());
/** The glass: of the body, of what turns with the scooter's handlebar, or of each of the bicycle's wheels. */
export const rideGlass = (look: Ride): Kit => (look === Ride.Bus ? busGlass() : look === Ride.Scooter ? scooterGlass() : disc());
export const rideFork = (look: Ride): Kit => (look === Ride.Scooter ? scooterFork() : bikeFork());
export { bikeWheel, cranks };

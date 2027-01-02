import * as THREE from "three";
import { Kit, Tile } from "./kit.js";

// Cars as they looked in 2007: blown up like a balloon, in candy colors, with a lot of chrome and glass.
// A car faces +z, its left is +x, and its middle is 0.75 above the road. match/entities.ts has its wheels and its boxes at the same places.

/** The four bodies, in the order of Car.look() in the match. */
export const enum Look { Bubble, Egg, Roadster, Pickup }
export const LOOKS = 4;
const CHROME = "#dfe8ee", CREAM = "#fff3da", RUBBER = "#2b3540", DARK = "#33414f", LAMP = "#fffbe6";
/** Where the wheels are in the body, and how round their arches are. */
const AXLES = [1.3, -1.25] as const, AXLE_Y = -0.37, ARCH = 0.45;

export type Along = (z: number) => number;
/** A balloon around z: how wide and how high it is along its length, how square its ends are (n) and how square it is across (e). */
export interface Hull { at: number; long: number; n: number; e: number; wide: Along; mid: Along; top: Along; low: Along; flare?: number }

export const mix = (a: number, b: number, t: number) => a + (b - a) * t, step = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const pow = (v: number, p: number) => Math.sign(v) * Math.abs(v) ** p;
const taper = (h: Hull, z: number) => Math.max(0, 1 - Math.min(1, Math.abs((z - h.at) / h.long)) ** h.n) ** (1 / h.n);
/** How far the fenders stand out around the wheels. */
const fender = (h: Hull, y: number, z: number) => h.flare ? AXLES.reduce((s, a) => s + h.flare! * Math.exp(-((Math.max(0, Math.hypot(z - a, y - AXLE_Y) - ARCH) / 0.26) ** 2)), 0) : 0;
/** And how far they rise over the hood. */
const hump = (h: Hull, x: number, z: number) => h.flare ? AXLES.reduce((s, a) => s + 0.13 * Math.exp(-(((z - a) / 0.44) ** 2)), 0) * step(0.3, 0.72, Math.abs(x)) : 0;
/** The place on the hull at z, at an angle around it: 0 is its left side and a quarter turn is its top. */
function on(h: Hull, z: number, a: number, out = new THREE.Vector3()): THREE.Vector3 {
    const c = taper(h, z), s = Math.sin(a), y = h.mid(z) + (s > 0 ? h.top(z) - h.mid(z) : h.mid(z) - h.low(z)) * c * pow(s, 2 / h.e), side = pow(Math.cos(a), 2 / h.e);
    const x = h.wide(z) * c * side; return out.set(x + Math.sign(side) * fender(h, y, z) * Math.min(1, Math.abs(side) * 1.3) * c, y + (s > 0 ? hump(h, x, z) * Math.min(1, s * 1.6) : 0), z);
}
function normal(h: Hull, z: number, a: number): THREE.Vector3 {
    const d = 0.012, lim = h.long * 0.998, z0 = Math.max(h.at - lim, z - d), z1 = Math.min(h.at + lim, z + d), u = on(h, z1, a).sub(on(h, z0, a)), v = on(h, z, a + d).sub(on(h, z, a - d)), n = v.cross(u);
    if (n.lengthSq() < 1e-14) return new THREE.Vector3(0, 0, Math.sign(z - h.at));
    return n.normalize();
}
/** Below 1 inside the hull. */
function inside(h: Hull, x: number, y: number, z: number): number { const c = taper(h, z); if (c <= 0) return 9; const m = h.mid(z), t = y > m ? h.top(z) - m : m - h.low(z); return (Math.abs(x) / (h.wide(z) * c)) ** h.e + (Math.abs(y - m) / (t * c)) ** h.e; }
function edge(f: (v: number) => number, lo: number, hi: number): number { for (let i = 0; i < 26; i++) { const m = (lo + hi) / 2; if (f(m) < 1) lo = m; else hi = m; } return lo; }
const topAt = (h: Hull, x: number, z: number) => edge((y) => inside(h, x, y, z), h.mid(z), h.top(z) + 0.2) + hump(h, x, z);
const sideAt = (h: Hull, y: number, z: number) => edge((x) => inside(h, x, y, z), 0, 1.4) + fender(h, y, z);
const endAt = (h: Hull, x: number, y: number, way: number) => edge((z) => inside(h, x, y, z), h.at, h.at + way * h.long);

/** Draws something on the nose or the tail, turned so that its +z looks out of the hull. */
function stick(k: Kit, h: Hull, x: number, y: number, way: 1 | -1, draw: (k: Kit) => void, out = 0, flat = 0.5) {
    const z = endAt(h, x, y, way), d = 0.02, g = (f: (e: number) => number) => f(d) - f(-d);
    const n = new THREE.Vector3(g((e) => inside(h, x + e, y, z)), g((e) => inside(h, x, y + e, z)), g((e) => inside(h, x, y, z + e))).normalize().lerp(new THREE.Vector3(0, 0, way), flat).normalize();
    const r = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(n, new THREE.Vector3(), new THREE.Vector3(0, 1, 0))));
    k.at(x + n.x * out, y + n.y * out, z + n.z * out, draw, r.x, r.y, r.z);
}

/** The hull's skin. keep says which part of it there is, by where it is along and around. */
export function skin(k: Kit, h: Hull, o: { around?: number; gap?: number; grow?: number; arches?: boolean; cuts?: readonly number[]; keep?: (z: number, a: number) => boolean } = {}) {
    const around = o.around ?? 32, gap = o.gap ?? 0.1, grow = o.grow ?? 0, zs: number[] = [], flat = h.long * 0.86;
    for (let z = -flat; z < flat - 1e-6; z += gap) zs.push(z);
    zs.push(flat); for (const f of [0.9, 0.935, 0.962, 0.981, 0.993, 0.9995]) { zs.push(h.long * f); zs.unshift(-h.long * f); }
    const list = [...new Set([...zs.map((z) => z + h.at), ...(o.cuts ?? [])])].sort((a, b) => a - b), rows: { id: number[]; cut: boolean[] }[] = [];
    for (const z of list) {
        const id: number[] = [], cut: boolean[] = [];
        for (let j = 0; j <= around; j++) {
            const a = (j / around) * Math.PI * 2, p = on(h, z, a), n = normal(h, z, a); p.addScaledVector(n, grow); let gone = false;
            // What would be in front of a wheel moves to the edge of its arch
            if (o.arches && Math.abs(p.x) > 0.42) for (const w of AXLES) {
                const dz = p.z - w, dy = p.y - AXLE_Y, d = Math.hypot(dz, dy);
                if (dy < 0 ? Math.abs(dz) >= ARCH : d >= ARCH) continue;
                gone = true;
                if (dy < 0) p.z = w + (dz < 0 ? -ARCH : ARCH); else { p.z = w + (dz / (d || 1)) * ARCH; p.y = AXLE_Y + (dy / (d || 1)) * ARCH; }
            }
            id.push(k.vert(p.x, p.y, p.z, n.x, n.y, n.z)); cut.push(gone);
        }
        rows.push({ id, cut });
    }
    for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < around; j++) {
        const A = rows[i]!, B = rows[i + 1]!; if (A.cut[j] && A.cut[j + 1] && B.cut[j] && B.cut[j + 1]) continue;
        if (o.keep && !o.keep((list[i]! + list[i + 1]!) / 2, ((j + 0.5) / around) * Math.PI * 2)) continue;
        k.face(A.id[j]!, A.id[j + 1]!, B.id[j + 1]!, B.id[j]!);
    }
}
/** A round bar along a line. */
export function tube(k: Kit, line: readonly THREE.Vector3[], r: number, closed = false, sides = 6) {
    const n = line.length, rows: number[][] = [], up = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
        const way = line[closed ? (i + 1) % n : Math.min(n - 1, i + 1)]!.clone().sub(line[closed ? (i + n - 1) % n : Math.max(0, i - 1)]!).normalize();
        up.set(0, 1, 0); if (Math.abs(way.y) > 0.9) up.set(0, 0, 1);
        const a = way.clone().cross(up).normalize(), b = a.clone().cross(way), p = line[i]!, row: number[] = [];
        for (let j = 0; j <= sides; j++) { const t = (j / sides) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), x = a.x * c + b.x * s, y = a.y * c + b.y * s, z = a.z * c + b.z * s; row.push(k.vert(p.x + x * r, p.y + y * r, p.z + z * r, x, y, z)); }
        rows.push(row);
    }
    for (let i = 0; i < (closed ? n : n - 1); i++) for (let j = 0; j < sides; j++) { const a = rows[i]!, b = rows[(i + 1) % n]!; k.face(a[j]!, b[j]!, b[j + 1]!, a[j + 1]!); }
    if (!closed) for (const e of [0, n - 1]) { const p = line[e]!; k.at(p.x, p.y, p.z, (q) => q.ball(r, sides, 4)); }
}
export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** The loop on the hull's top around an opening. */
const ring = (h: Hull, z: number, long: number, wide: number, lift: number, e = 2.8, n = 44): THREE.Vector3[] => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, x = wide * pow(Math.cos(a), 2 / e), at = z + long * pow(Math.sin(a), 2 / e); return V(x, topAt(h, x, at) + lift, at); });
/** Upholstery, or the floor of a truck, inside such a loop. Ducks sit in it. */
function lining(k: Kit, h: Hull, z: number, long: number, wide: number) {
    const outer = ring(h, z, long, wide, 0.014), m = k.vert(0, topAt(h, 0, z) + 0.014, z, 0, 1, 0, 0.5, 0.5); let last: number[] | null = null;
    for (const f of [0.4, 0.75, 1]) {
        const row = outer.map((p) => { const x = p.x * f, at = z + (p.z - z) * f; return k.vert(x, topAt(h, x, at) + 0.014, at, 0, 1, 0, 0.5 + x / 2, 0.5 + (at - z) / 3); });
        for (let i = 0; i < row.length; i++) { const j = (i + 1) % row.length; if (last) k.face(row[j]!, row[i]!, last[i]!, last[j]!); else k.tri(row[j]!, row[i]!, m); }
        last = row;
    }
}

export const even = (v: number): Along => () => v;
const BODY: Record<Look, Hull> = {
    [Look.Bubble]: { at: 0, long: 2.1, n: 2.9, e: 2.3, wide: even(0.9), mid: even(-0.12), top: (z) => mix(0.36, 0.32, step(0.4, 1.6, z)), low: even(-0.5), flare: 0.19 },
    [Look.Egg]: { at: 0, long: 2.1, n: 3.3, e: 2.6, wide: even(0.94), mid: even(-0.1), top: even(0.3), low: even(-0.5), flare: 0.13 },
    [Look.Roadster]: { at: 0, long: 2.14, n: 2.6, e: 2.2, wide: even(0.92), mid: even(-0.14), top: even(0.27), low: even(-0.48), flare: 0.21 },
    [Look.Pickup]: { at: 0, long: 2.08, n: 3.6, e: 2.9, wide: even(0.92), mid: even(-0.08), top: (z) => mix(0.34, 0.31, step(0.5, 1.5, z)), low: even(-0.48), flare: 0.15 },
};
const DOME: Record<Look, Hull | null> = {
    [Look.Bubble]: { at: -0.3, long: 1.24, n: 2.2, e: 2.3, wide: even(0.8), mid: even(0.18), top: even(1.13), low: even(0), },
    [Look.Egg]: { at: -0.1, long: 1.72, n: 2.5, e: 2.6, wide: even(0.84), mid: even(0.14), top: (z) => mix(1.15, 1.02, step(0.2, 1.5, z)), low: even(0) },
    [Look.Roadster]: null,
    [Look.Pickup]: { at: 0.22, long: 0.84, n: 2.6, e: 2.7, wide: even(0.8), mid: even(0.18), top: even(1.12), low: even(0) },
};
/** Where the roof is paint instead of glass, and the post beside the doors. */
const ROOF: Record<Look, { from: number; to: number; posts: readonly (readonly [number, number])[] } | null> = {
    [Look.Bubble]: { from: -1.08, to: 0.3, posts: [[-0.5, -0.4]] }, [Look.Egg]: { from: -1.3, to: 0.75, posts: [[-0.5, -0.4], [0.68, 0.75]] },
    [Look.Roadster]: null, [Look.Pickup]: { from: -0.45, to: 0.55, posts: [[-0.45, -0.34]] },
};
/** The seats, or the floor behind them: where, how long and how wide. */
const ROOM: Record<Look, readonly [number, number, number]> = { [Look.Bubble]: [-0.3, 1.08, 0.7], [Look.Egg]: [-0.1, 1.5, 0.74], [Look.Roadster]: [-0.36, 0.98, 0.7], [Look.Pickup]: [0.22, 0.72, 0.7] };

/** A car's body without its glass and its wheels. Tint 1 takes the paint. */
export function carBody(look: Look): Kit {
    const k = new Kit(), h = BODY[look], dome = DOME[look], roof = ROOF[look], [rz, rl, rw] = ROOM[look]; k.use(Tile.Plain);
    k.color("#ffffff", 1); skin(k, h, { arches: true });
    for (const w of AXLES) for (const s of [-1, 1]) {
        // The dark inside of an arch, and a lip around it
        const R = ARCH + 0.015, n = 16, x0 = s * 0.44, x1 = s * 0.9; k.color("#232c35"); let last: number[] = [];
        for (let i = 0; i <= n; i++) {
            const a = (i / n) * Math.PI, y = Math.sin(a), z = Math.cos(a), row = [k.vert(x0, AXLE_Y + y * R, w + z * R, 0, -y, -z), k.vert(x1, AXLE_Y + y * R, w + z * R, 0, -y, -z), k.vert(x0, AXLE_Y + y * R, w + z * R, s, 0, 0), k.vert(x0, AXLE_Y - 0.1, w + z * R, s, 0, 0)];
            if (i) for (const f of [[last[0]!, last[1]!, row[1]!, row[0]!], [last[2]!, row[2]!, row[3]!, last[3]!]] as const) { if (s > 0) k.face(f[3], f[2], f[1], f[0]); else k.face(f[0], f[1], f[2], f[3]); }
            last = row;
        }
        k.color("#ffffff", 1); tube(k, Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI, y = AXLE_Y + Math.sin(a) * ARCH, z = w + Math.cos(a) * ARCH; return V(s * (sideAt(h, y, z) - 0.005), y, z); }), 0.032, false, 5);
    }
    // Seats, and chrome where the glass meets the paint
    k.color(CREAM); lining(k, h, rz, rl, rw);
    if (dome) { k.color(CHROME); tube(k, ring(h, dome.at, dome.long * 0.985, dome.wide(0) * 0.985, 0.004, dome.n), 0.026, true); }
    if (dome && roof) {
        k.color(look === Look.Egg ? "#ffffff" : "#ffffff", look === Look.Egg ? 0 : 1); const lo = (48 / 180) * Math.PI, hi = Math.PI - lo;
        skin(k, dome, { around: 40, gap: 0.12, grow: 0.012, cuts: [roof.from, roof.to, ...roof.posts.flat()], keep: (z, a) => a < Math.PI && ((z > roof.from && z < roof.to && a > lo && a < hi) || (a > 0.1 && a < Math.PI - 0.1 && roof.posts.some(([p, q]) => z > p && z < q))) });
    }
    // The wheel, and the dashboard behind it
    const front = rz + rl; k.color(CREAM).at(0, topAt(h, 0, front - 0.14) + 0.06, front - 0.14, (q) => q.soft(rw * 1.5, 0.2, 0.2, 0.09)); k.color(DARK).at(0.36, topAt(h, 0.3, front - 0.3) + 0.24, front - 0.32, (q) => { q.torus(0.16, 0.022, 20, 6); q.cyl(0.05, 0.05, 0.03, 10); q.bar([0, 0, 0], [0, -0.22, 0.14], 0.02, 6); }, -1.0);

    // A face: round eyes, a smile, and round red lights behind
    const eye = look === Look.Egg ? 0.19 : look === Look.Pickup ? 0.18 : 0.2, ex = look === Look.Pickup ? 0.58 : 0.6, ey = look === Look.Egg ? -0.02 : 0.0;
    for (const s of [-1, 1]) {
        stick(k, h, s * ex, ey, 1, (q) => { q.color(CHROME).at(0, 0, 0.01, (r) => r.torus(eye, 0.042, 22, 8), Math.PI / 2); q.color(LAMP).at(0, 0, 0, (r) => r.ball(eye * 0.97, 20, 10, 0.55), Math.PI / 2); q.color("#bfe9ff").at(0, 0, eye * 0.48, (r) => r.ball(eye * 0.5, 14, 7, 0.28), Math.PI / 2); }, 0.005);
        stick(k, h, s * (look === Look.Egg ? 0.66 : 0.62), look === Look.Pickup ? -0.06 : 0.0, -1, (q) => { q.color(CHROME).at(0, 0, 0.005, (r) => r.torus(0.13, 0.03, 18, 7), Math.PI / 2); q.color("#ff2f45").at(0, 0, 0, (r) => r.ball(0.125, 16, 8, 0.6), Math.PI / 2); q.color("#ffb9a8").at(0, 0, 0.055, (r) => r.ball(0.05, 10, 5, 0.5), Math.PI / 2); }, 0.005);
        stick(k, h, s * 0.45, -0.24, 1, (q) => { q.color("#ffb02e").at(0, 0, 0, (r) => r.ball(0.055, 12, 6, 0.6), Math.PI / 2); }, 0.004);
    }
    const along = (way: 1 | -1, y: (x: number) => number, wide: number, out: number, n = 18) => Array.from({ length: n + 1 }, (_, i) => { const x = ((i / n) * 2 - 1) * wide; return V(x, y(x), endAt(h, x, y(x), way) + way * out); });
    k.color(DARK); tube(k, along(1, (x) => -0.19 + x * x * 0.55, 0.3, 0.004), 0.035); k.color(CHROME); tube(k, along(1, (x) => -0.155 + x * x * 0.55, 0.33, 0.016), 0.014);
    for (const way of [1, -1] as const) {
        k.color(CHROME); tube(k, along(way, () => -0.36, 0.74, 0.055, 22), 0.062, false, 8); for (const s of [-1, 1]) k.at(s * 0.3, -0.33, endAt(h, s * 0.3, -0.36, way) + way * 0.08, (q) => q.ball(0.075, 10, 7, 1.35));
        k.color("#ffffff").at(0, -0.34, endAt(h, 0, -0.36, way) + way * 0.125, (q) => q.soft(0.4, 0.14, 0.03, 0.012)); k.color("#1a8ce8").at(0, -0.34, endAt(h, 0, -0.36, way) + way * 0.139, (q) => { for (let i = 0; i < 4; i++) q.at(-0.12 + i * 0.08, 0, 0, (r) => r.soft(0.045, 0.07, 0.012, 0.005)); });
    }
    // Sides: a door, its handle, a step under it and a mirror
    for (const s of [-1, 1]) {
        k.color("#1f2a33", 0); const [a, b] = look === Look.Pickup ? [0.72, -0.42] : [0.72, -0.44];
        for (const z of [a, b]) tube(k, Array.from({ length: 9 }, (_, i) => { const y = mix(-0.4, topAt(h, rw + 0.06, z) - 0.02, i / 8), zz = z + (z === a ? 0 : Math.max(0, -0.1 - y) * 0.25); return V(s * (sideAt(h, y, zz) - 0.004), y, zz); }), 0.009, false, 4);
        k.color(CHROME).at(s * (sideAt(h, 0.02, -0.26) + 0.016), 0.02, -0.26, (q) => q.soft(0.035, 0.04, 0.2, 0.016));
        k.color(CHROME); tube(k, Array.from({ length: 9 }, (_, i) => { const z = mix(0.76, -0.7, i / 8); return V(s * (sideAt(h, -0.4, z) + 0.01), -0.4, z); }), 0.045, false, 7);
        const mx = s * (sideAt(h, 0.1, 0.62) - 0.02); k.bar([mx, 0.16, 0.62], [mx + s * 0.12, 0.3, 0.6], 0.018, 6).at(mx + s * 0.15, 0.34, 0.6, (q) => { q.color("#ffffff", 1).ball(0.1, 14, 8, 0.85); q.color("#bfe9ff").at(0, 0, -0.045, (r) => r.ball(0.075, 12, 6, 0.9)); });
    }
    if (look === Look.Roadster) {
        k.color(CREAM); tube(k, ring(h, rz, rl, rw, 0.02), 0.06, true, 8); // a padded edge
        k.color("#ffffff", 1); for (const s of [-1, 1]) k.at(s * 0.36, 0.2, -1.5, (q) => q.push(0, 0, 0, Math.PI / 2).lathe([[0.01, -0.46], [0.11, -0.34], [0.2, -0.08], [0.21, 0.06], [0.15, 0.17], [0.01, 0.2]], 18).pop());
        k.color("#ffffff"); for (const s of [-1, 1]) tube(k, Array.from({ length: 9 }, (_, i) => { const z = mix(1.85, 0.82, i / 8), x = s * 0.15; return V(x, topAt(h, x, z) - 0.006, z); }), 0.05, false, 6); // stripes over the hood
    }
    if (look === Look.Pickup) {
        k.use(Tile.Planks).color("#e0a662"); lining(k, h, -1.24, 0.6, 0.72); k.use(Tile.Plain).color("#ffffff", 1); tube(k, ring(h, -1.24, 0.62, 0.74, 0.03, 4), 0.065, true, 8);
        k.color(CHROME); const rail = ring(h, -1.24, 0.6, 0.73, 0.2, 4); tube(k, rail, 0.026, true); for (let i = 2; i < rail.length; i += 7) { const p = rail[i]!; k.bar([p.x, p.y, p.z], [p.x, p.y - 0.2, p.z], 0.02, 6); }
    }
    if (look === Look.Egg) { k.color(CHROME); tube(k, Array.from({ length: 15 }, (_, i) => { const a = mix(-0.55, 0.55, i / 14); return V(Math.sin(a) * 0.9, 0.06 - 0.02, 0); }).map((p) => V(p.x, 0.07, endAt(h, Math.max(-0.5, Math.min(0.5, p.x)), 0.07, 1) + 0.01)), 0.02); }
    if (look === Look.Bubble) for (const s of [-1, 1]) { k.color(CHROME).at(s * 0.2, -0.47, -2.0, (q) => q.cyl(0.045, 0.045, 0.24, 10, 0.01), Math.PI / 2); }
    k.color(DARK).bar([-0.62, topAt(h, 0.62, 0.82) - 0.02, 0.82], [-0.66, 0.95, 0.62], 0.009, 5); k.color("#ffffff", 1).at(-0.66, 0.97, 0.615, (q) => q.ball(0.05, 10, 7));
    return k;
}

/** The see-through part. The roadster has a windscreen. */
export function carGlass(look: Look): Kit {
    const k = new Kit(), dome = DOME[look], roof = ROOF[look]; k.use(Tile.Plain).color("#ffffff"); const lo = (48 / 180) * Math.PI;
    if (dome && roof) skin(k, dome, { around: 40, gap: 0.12, cuts: [roof.from, roof.to, ...roof.posts.flat()], keep: (z, a) => a < Math.PI && !(z > roof.from && z < roof.to && a > lo && a < Math.PI - lo) });
    else { const screen: Hull = { at: -0.34, long: 1.1, n: 2.2, e: 2.2, wide: even(0.82), mid: even(0.1), top: even(1.25), low: even(0) }; for (const way of [0, 0.02]) skin(k, screen, { around: 44, gap: 0.08, grow: way, cuts: [0.44], keep: (z, a) => z > 0.44 && a < Math.PI }); }
    return k;
}

/** A fat tire with a white wall and a hubcap in the car's color. Its axle is x. */
export function carWheel(): Kit {
    const k = new Kit(); k.use(Tile.Plain).push(0, 0, 0, 0, 0, Math.PI / 2);
    k.color(RUBBER).lathe([[0.27, -0.135], [0.345, -0.1], [0.36, 0], [0.345, 0.1], [0.27, 0.135]], 20);
    for (const s of [-1, 1]) {
        // Each side is a shallow dome from the white wall in to the hub
        const side = (from: readonly (readonly [number, number])[], n: number) => k.lathe(s > 0 ? from : [...from].reverse().map(([r, y]) => [r, -y] as const), n);
        k.color("#ffffff"); side([[0.285, 0.13], [0.262, 0.146], [0.235, 0.13]], 20); k.color("#ffffff", 1); side([[0.24, 0.12], [0.2, 0.145], [0.11, 0.165], [0, 0.17]], 20); k.color(CHROME); side([[0.085, 0.16], [0.06, 0.2], [0, 0.212]], 10);
        k.color(DARK); for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; k.at(Math.sin(a) * 0.158, s * 0.155, Math.cos(a) * 0.158, (q) => q.ball(0.034, 6, 4, 0.5)); }
    }
    return k.pop();
}
/** The hood of a wreck, standing open. It turns around its back edge. */
export function carHood(): Kit { const k = new Kit(); k.use(Tile.Plain).color("#ffffff", 1).at(0, 0.03, 0.56, (q) => q.soft(1.2, 0.1, 1.12, 0.05)); return k; }
/** What was under that hood, and what the lost door leaves. */
export function carWreck(): Kit {
    const k = new Kit(); k.use(Tile.Plain).color("#232c35").at(0, 0.19, 1.3, (q) => q.soft(1.12, 0.14, 1.0, 0.06)); k.color(CHROME).at(0, 0.28, 1.3, (q) => q.soft(0.5, 0.12, 0.6, 0.05)); k.color("#ff4f5e"); for (const s of [-1, 1]) k.at(s * 0.14, 0.36, 1.3, (q) => q.cyl(0.07, 0.07, 0.1, 10)); k.color("#ffbe00"); k.bar([-0.4, 0.28, 1.1], [0.4, 0.28, 1.5], 0.025, 6);
    k.color("#232c35").at(0.885, -0.08, 0.14, (q) => q.soft(0.06, 0.56, 1.08, 0.03)); return k;
}

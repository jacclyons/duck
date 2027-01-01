import * as THREE from "three";

/** Atlas tiles, 8 across and 8 down. art/atlas.ts draws them. */
export const enum Tile {
    Plain, Plaster, Mosaic, Planks, Concrete, WoodFloor, Stripes, Dots, Gravel, Turf, Carpet, OfficeFloor, Corrugated, Brick,
    Check, Leaves, Thatch, Books, Poster, Door, Grille, Screen, Solar, Shingle, Terrazzo, Fabric, Sand, Hazard, Signs,
}
const N = 8, PAD = 0.012;
export function tileUv(tile: number, u: number, v: number): [number, number] {
    const s = 1 / N, x = tile % N, y = Math.floor(tile / N);
    return [(x + PAD + u * (1 - 2 * PAD)) * s, 1 - (y + 1 - PAD - v * (1 - 2 * PAD)) * s];
}

const c0 = new THREE.Color();
const m0 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), e0 = new THREE.Euler(), p0 = new THREE.Vector3(), s0 = new THREE.Vector3();
type Colour = THREE.ColorRepresentation;

/** Collects triangles with normals, atlas UVs, colors and a tint amount, and turns them into one geometry. */
export class Kit {
    pos: number[] = [];
    nor: number[] = [];
    uv: number[] = [];
    col: number[] = [];
    tint: number[] = [];
    idx: number[] = [];
    private readonly stack: THREE.Matrix4[] = [];
    private m = new THREE.Matrix4();
    private r = 1; private g = 1; private b = 1;
    private t = 0;
    private tile = Tile.Plain as number;

    /** The color of what comes next. With tint 1, each object's own color multiplies it. */
    color(c: Colour, tint = 0): this { c0.set(c); this.r = c0.r; this.g = c0.g; this.b = c0.b; this.t = tint; return this; }
    use(tile: number): this { this.tile = tile; return this; }
    push(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1): this {
        this.stack.push(this.m.clone());
        this.m.multiply(m0.compose(p0.set(x, y, z), q0.setFromEuler(e0.set(rx, ry, rz)), s0.setScalar(s)));
        return this;
    }
    pop(): this { this.m = this.stack.pop()!; return this; }
    at(x: number, y: number, z: number, draw: (k: this) => void, rx = 0, ry = 0, rz = 0, s = 1): this {
        this.push(x, y, z, rx, ry, rz, s); draw(this); return this.pop();
    }

    vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, u = 0.5, v = 0.5, shade = 1): number {
        const e = this.m.elements;
        this.pos.push(e[0]! * x + e[4]! * y + e[8]! * z + e[12]!, e[1]! * x + e[5]! * y + e[9]! * z + e[13]!, e[2]! * x + e[6]! * y + e[10]! * z + e[14]!);
        let ax = e[0]! * nx + e[4]! * ny + e[8]! * nz, ay = e[1]! * nx + e[5]! * ny + e[9]! * nz, az = e[2]! * nx + e[6]! * ny + e[10]! * nz;
        const l = Math.hypot(ax, ay, az) || 1;
        this.nor.push(ax / l, ay / l, az / l);
        const [a, b] = tileUv(this.tile, Math.min(1, Math.max(0, u)), Math.min(1, Math.max(0, v)));
        this.uv.push(a, b);
        this.col.push(this.r * shade, this.g * shade, this.b * shade);
        this.tint.push(this.t);
        return this.tint.length - 1;
    }
    tri(a: number, b: number, c: number): this { this.idx.push(a, b, c); return this; }
    face(a: number, b: number, c: number, d: number): this { this.idx.push(a, b, c, a, c, d); return this; }

    /** A rectangle in the plane of two half axes around a center. The normal is u cross v. */
    quad(cx: number, cy: number, cz: number, ux: number, uy: number, uz: number, vx: number, vy: number, vz: number, su = 1, sv = 1, low = 1): this {
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const P = (a: number, b: number) => this.vert(cx + ux * a + vx * b, cy + uy * a + vy * b, cz + uz * a + vz * b, nx, ny, nz, (a * 0.5 + 0.5) * su, (b * 0.5 + 0.5) * sv, b < 0 ? low : 1);
        const a = P(-1, -1), b = P(1, -1), c = P(1, 1), d = P(-1, 1);
        return this.face(a, b, c, d);
    }

    /** A plain box. Skip has a letter for each side to leave out: l r d u b f. */
    box(w: number, h: number, d: number, skip = ""): this {
        const x = w / 2, y = h / 2, z = d / 2, big = Math.max(w, h, d, 0.001), f = (n: number) => Math.min(1, n / Math.min(big, 3.2));
        if (!skip.includes("f")) this.quad(0, 0, z, x, 0, 0, 0, y, 0, f(w), f(h));
        if (!skip.includes("b")) this.quad(0, 0, -z, -x, 0, 0, 0, y, 0, f(w), f(h));
        if (!skip.includes("r")) this.quad(x, 0, 0, 0, 0, -z, 0, y, 0, f(d), f(h));
        if (!skip.includes("l")) this.quad(-x, 0, 0, 0, 0, z, 0, y, 0, f(d), f(h));
        if (!skip.includes("u")) this.quad(0, y, 0, x, 0, 0, 0, 0, -z, f(w), f(d));
        if (!skip.includes("d")) this.quad(0, -y, 0, x, 0, 0, 0, 0, z, f(w), f(d));
        return this;
    }

    /** A box with beveled edges whose normals blend, so it looks molded. */
    soft(w: number, h: number, d: number, r = 0.06): this {
        const H = [w / 2, h / 2, d / 2], R = Math.min(r, H[0]! * 0.95, H[1]! * 0.95, H[2]! * 0.95);
        const ids: number[][] = [];
        for (let i = 0; i < 8; i++) {
            const s = [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1], row: number[] = [];
            for (let a = 0; a < 3; a++) {
                const p = [0, 1, 2].map((k) => s[k]! * (k === a ? H[k]! : H[k]! - R)), n = [0, 1, 2].map((k) => (k === a ? s[k]! : 0));
                const u = a === 0 ? p[2]! / d : p[0]! / w, v = a === 1 ? p[2]! / d : p[1]! / h;
                row.push(this.vert(p[0]!, p[1]!, p[2]!, n[0]!, n[1]!, n[2]!, u + 0.5, v + 0.5));
            }
            ids.push(row);
        }
        const P = this.pos, N = this.nor;
        /** True if a triangle's winding faces against its normals. */
        const against = (a: number, b: number, c: number) => {
            const A = a * 3, B = b * 3, C = c * 3, ux = P[B]! - P[A]!, uy = P[B + 1]! - P[A + 1]!, uz = P[B + 2]! - P[A + 2]!, vx = P[C]! - P[A]!, vy = P[C + 1]! - P[A + 1]!, vz = P[C + 2]! - P[A + 2]!;
            return (uy * vz - uz * vy) * (N[A]! + N[B]! + N[C]!) + (uz * vx - ux * vz) * (N[A + 1]! + N[B + 1]! + N[C + 1]!) + (ux * vy - uy * vx) * (N[A + 2]! + N[B + 2]! + N[C + 2]!) < 0;
        };
        const quad = (a: number, b: number, c: number, d2: number) => (against(a, b, c) ? this.face(d2, c, b, a) : this.face(a, b, c, d2));
        for (let a = 0; a < 3; a++) {
            const b = (a + 1) % 3, c = (a + 2) % 3, B = 1 << b, C = 1 << c, A = 1 << a;
            quad(ids[A]![a]!, ids[A | B]![a]!, ids[A | B | C]![a]!, ids[A | C]![a]!);
            quad(ids[0]![a]!, ids[B]![a]!, ids[B | C]![a]!, ids[C]![a]!);
            // The four edges along axis a join the faces of b and c
            for (let k = 0; k < 4; k++) {
                const i = (k & 1 ? B : 0) | (k & 2 ? C : 0);
                quad(ids[i]![b]!, ids[i | A]![b]!, ids[i | A]![c]!, ids[i]![c]!);
            }
        }
        for (let i = 0; i < 8; i++) {
            const [x, y, z] = ids[i] as [number, number, number];
            if (against(x, y, z)) this.tri(z, y, x); else this.tri(x, y, z);
        }
        return this;
    }

    /** A surface turned around y from [radius, height] points, going up. */
    lathe(points: readonly (readonly [number, number])[], segments = 16, arc = Math.PI * 2, smooth = true): this {
        const rows: number[][] = [], normals: [number, number][] = [];
        const seg: [number, number][] = [];
        for (let i = 0; i < points.length - 1; i++) {
            const dr = points[i + 1]![0] - points[i]![0], dy = points[i + 1]![1] - points[i]![1], l = Math.hypot(dr, dy) || 1;
            seg.push([dy / l, -dr / l]);
        }
        const ring = (p: readonly [number, number], n: [number, number], v: number) => {
            const row: number[] = [];
            for (let j = 0; j <= segments; j++) {
                const a = (j / segments) * arc, s = Math.sin(a), c = Math.cos(a);
                row.push(this.vert(p[0] * s, p[1], p[0] * c, n[0] * s, n[1], n[0] * c, j / segments, v));
            }
            return row;
        };
        const join = (a: number[], b: number[]) => { for (let j = 0; j < segments; j++) this.face(a[j]!, a[j + 1]!, b[j + 1]!, b[j]!); };
        if (smooth) {
            for (let i = 0; i < points.length; i++) {
                const a = seg[Math.max(0, i - 1)]!, b = seg[Math.min(seg.length - 1, i)]!;
                normals.push([a[0] + b[0], a[1] + b[1]]);
                rows.push(ring(points[i]!, normals[i]!, i / (points.length - 1)));
                if (i > 0) join(rows[i - 1]!, rows[i]!);
            }
        } else for (let i = 0; i < seg.length; i++) join(ring(points[i]!, seg[i]!, i / seg.length), ring(points[i + 1]!, seg[i]!, (i + 1) / seg.length));
        return this;
    }

    /** A cylinder or cone around y with a small bevel, centered on its height. */
    cyl(r0: number, r1: number, h: number, segments = 14, bevel = 0.02): this {
        const b = Math.min(bevel, h * 0.45), y = h / 2;
        this.lathe([[0, -y], [Math.max(0, r0 - b), -y]], segments, Math.PI * 2, false);
        this.lathe([[Math.max(0, r0 - b), -y], [r0, -y + b], [r1, y - b], [Math.max(0, r1 - b), y]], segments);
        return this.lathe([[Math.max(0, r1 - b), y], [0, y]], segments, Math.PI * 2, false);
    }
    ball(r: number, segments = 14, rings = 9, sy = 1): this {
        const pts: [number, number][] = [];
        for (let i = 0; i <= rings; i++) { const a = -Math.PI / 2 + (i / rings) * Math.PI; pts.push([Math.cos(a) * r + 1e-5, Math.sin(a) * r * sy]); }
        return this.lathe(pts, segments);
    }
    /** A ring around y. */
    torus(R: number, r: number, segments = 18, sides = 8, arc = Math.PI * 2): this {
        const pts: [number, number][] = [];
        for (let i = 0; i <= sides; i++) { const a = -Math.PI / 2 + (i / sides) * Math.PI * 2; pts.push([R + Math.cos(a) * r, Math.sin(a) * r]); }
        return this.lathe(pts, segments, arc);
    }
    /** A round bar from one point to another. */
    bar(a: readonly [number, number, number], b: readonly [number, number, number], r: number, segments = 8): this {
        const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b), way = to.clone().sub(from), l = way.length();
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.normalize());
        this.stack.push(this.m.clone());
        this.m.multiply(new THREE.Matrix4().compose(from.add(to).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
        this.cyl(r, r, l, segments, r * 0.3);
        return this.pop();
    }

    get count(): number { return this.tint.length; }

    geometry(): THREE.BufferGeometry {
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(this.pos), 3));
        g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(this.nor), 3));
        g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(this.uv), 2));
        g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(this.col), 3));
        g.setAttribute("tint", new THREE.BufferAttribute(new Float32Array(this.tint), 1));
        g.setIndex(this.count > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.idx), 1) : new THREE.BufferAttribute(new Uint16Array(this.idx), 1));
        g.computeBoundingSphere();
        return g;
    }
}

/** The same numbers every time for the same seed. */
export function random(seed: number): () => number {
    let s = (seed * 2654435761) >>> 0 || 1;
    return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

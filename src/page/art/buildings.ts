import * as THREE from "three";
import { Vec2 } from "@purrnet/cheetah";
import { Kit, Tile } from "./kit.js";
import { furniture, H, panel, roof, ROOMS, Style, W } from "./panels.js";

// Draws buildings from the match's damage bits. Nothing here remembers what an event said: a panel is hidden because
// its cell's bit says broken.

const WALLS = [
    ["#dff4fd", "#e9f6fb", "#cfeefb", "#e4f3ff"], ["#ffffff", "#f7fbfd", "#fff7ea", "#f1f7fb"],
    ["#ffd9e6", "#fff0c2", "#cfeffc", "#e3f7c6", "#ffe0c7", "#eadcff"], ["#9fe3f2", "#ffc3d8", "#c8ef9a", "#ffdf8a", "#b9d9ff"],
    ["#ffffff", "#bfeafb", "#ffe7ad", "#ffd1e0", "#d9f5b4"], ["#ffffff"], ["#ffffff"],
    ["#35302d"], ["#ffffff"],
];
const ACCENTS = ["#1a8ce8", "#ff5fa2", "#8cd600", "#ff8a1f", "#ffbe00", "#22c3c9", "#a66bff"];
const PAPERS = ["#ffd3e3", "#cdeffc", "#e2f5bd", "#ffeab0", "#e6dcff", "#ffdcc4"];

/** The match's hash, so that the page agrees with it on what is in which room. */
export const hash01 = (a: number, b: number) => (new Vec2(a, b).hash() % 65536) / 65536;
export const has = (bits: readonly number[], i: number) => bits.length > 0 && ((bits[i >> 5]! >> (i & 31)) & 1) !== 0;

export interface Shape { nx: number; ny: number; nz: number; style: number; seed: number; }
interface Look { wall: THREE.Color; accent: THREE.Color; paper: THREE.Color; floor: Tile; paperTile: Tile; }
export function lookOf(b: { style: number; seed: number }): Look {
    const walls = WALLS[b.style]!, lab = b.style === Style.Lab;
    return {
        wall: new THREE.Color(walls[b.seed % walls.length]!), accent: new THREE.Color(ACCENTS[(b.seed >> 3) % ACCENTS.length]!),
        paper: new THREE.Color(PAPERS[(b.seed >> 5) % PAPERS.length]!), floor: lab ? Tile.Concrete : [Tile.WoodFloor, Tile.OfficeFloor, Tile.Check][(b.seed >> 2) % 3]!,
        paperTile: [Tile.Stripes, Tile.Dots, Tile.Plaster][(b.seed >> 4) % 3]!,
    };
}

/** Grows typed arrays, and stamps finished pieces into them at quarter turns, which is much faster than building a Kit. */
export class Writer {
    pos = new Float32Array(3 * 4096); nor = new Float32Array(3 * 4096); uv = new Float32Array(2 * 4096); col = new Float32Array(3 * 4096);
    idx = new Uint32Array(6 * 4096);
    verts = 0; count = 0;
    private room(v: number, i: number) {
        if ((this.verts + v) * 3 > this.pos.length) {
            const n = Math.max(this.verts + v, (this.pos.length / 3) * 2), grow = (a: Float32Array<ArrayBuffer>, k: number) => { const b = new Float32Array(n * k); b.set(a); return b; };
            this.pos = grow(this.pos, 3); this.nor = grow(this.nor, 3); this.uv = grow(this.uv, 2); this.col = grow(this.col, 3);
        }
        if (this.count + i > this.idx.length) { const b = new Uint32Array(Math.max(this.count + i, this.idx.length * 2)); b.set(this.idx); this.idx = b; }
    }
    /** c and s are the cosine and sine of the turn around y. shade darkens it, and tilt bends its normals a little. */
    stamp(k: Kit, x: number, y: number, z: number, c: number, s: number, wall: THREE.Color | null, accent: THREE.Color | null, shade = 1, tiltX = 0, tiltY = 0) {
        const n = k.count;
        if (n === 0) return;
        this.room(n, k.idx.length);
        const { pos, nor, uv, col, tint, idx } = k, P = this.pos, N = this.nor, U = this.uv, C = this.col, v0 = this.verts;
        for (let i = 0; i < n; i++) {
            const a = i * 3, o = (v0 + i) * 3, px = pos[a]!, pz = pos[a + 2]!, nx = nor[a]! + tiltX, nz = nor[a + 2]!;
            P[o] = x + px * c + pz * s; P[o + 1] = y + pos[a + 1]!; P[o + 2] = z - px * s + pz * c;
            N[o] = nx * c + nz * s; N[o + 1] = nor[a + 1]! + tiltY; N[o + 2] = -nx * s + nz * c;
            U[(v0 + i) * 2] = uv[i * 2]!; U[(v0 + i) * 2 + 1] = uv[i * 2 + 1]!;
            const t = tint[i] === 1 ? wall : tint[i] === 2 ? accent : null;
            C[o] = col[a]! * (t ? t.r : 1) * shade; C[o + 1] = col[a + 1]! * (t ? t.g : 1) * shade; C[o + 2] = col[a + 2]! * (t ? t.b : 1) * shade;
        }
        const I = this.idx, j0 = this.count;
        for (let j = 0; j < idx.length; j++) I[j0 + j] = idx[j]! + v0;
        this.verts += n; this.count += idx.length;
    }
    geometry(): THREE.BufferGeometry {
        const g = new THREE.BufferGeometry(), v = this.verts;
        g.setAttribute("position", new THREE.BufferAttribute(this.pos.slice(0, v * 3), 3));
        g.setAttribute("normal", new THREE.BufferAttribute(this.nor.slice(0, v * 3), 3));
        g.setAttribute("uv", new THREE.BufferAttribute(this.uv.slice(0, v * 2), 2));
        g.setAttribute("color", new THREE.BufferAttribute(this.col.slice(0, v * 3), 3));
        g.setIndex(new THREE.BufferAttribute(this.idx.slice(0, this.count), 1));
        g.computeBoundingSphere();
        return g;
    }
}

const SIDES = [{ c: -1, s: 0, x: 0, z: -1 }, { c: 1, s: 0, x: 0, z: 1 }, { c: 0, s: -1, x: -1, z: 0 }, { c: 0, s: 1, x: 1, z: 0 }] as const;
function variantOf(b: Shape, x: number, y: number, z: number, side: number): number {
    const along = side < 2 ? x : z, n = side < 2 ? b.nx : b.nz;
    if (b.style === Style.Lab) return Math.floor(hash01(b.seed + along * 7 + side, y + 91) * 4);
    if (y === 0) return along === Math.floor(n / 2) ? 1 : 0;                      // the door
    if (b.style === Style.Glass) return (b.seed >> 1) % 3 === 0 && along === (b.seed >> 4) % n ? 3 : (y + along) % 3;
    if (b.style === Style.White) return (b.seed + along) % 3 === 0 ? 1 : (b.seed >> 2) % 2 ? 0 : 3;
    return Math.floor(hash01(b.seed + along * 7 + side, y + 91) * 3);
}
export function stampPanel(solid: Writer, glass: Writer, b: Shape, look: Look, x: number, y: number, z: number, side: number) {
    const s = SIDES[side]!, piece = panel(b.style, y === 0 ? 0 : 1, variantOf(b, x, y, z, side));
    const px = (x + 0.5 - b.nx / 2) * W + (s.x * W) / 2, pz = (z + 0.5 - b.nz / 2) * W + (s.z * W) / 2;
    const shade = y === 0 ? 0.94 : 1, i = x + b.nx * (z + b.nz * y) + side * 977;
    solid.stamp(piece.solid, px, y * H, pz, s.c, s.s, look.wall, look.accent, shade);
    // Each pane leans a little, so that reflections break up like real windows
    glass.stamp(piece.glass, px, y * H, pz, s.c, s.s, look.wall, look.accent, 0.9 + hash01(b.seed, i) * 0.14, (hash01(i, 3) - 0.5) * 0.035, (hash01(i, 5) - 0.5) * 0.05);
}
function stampRoof(w: Writer, b: Shape, look: Look, x: number, z: number) {
    const edges = (z === 0 ? 1 : 0) | (z === b.nz - 1 ? 2 : 0) | (x === 0 ? 4 : 0) | (x === b.nx - 1 ? 8 : 0);
    w.stamp(roof(b.style, edges), (x + 0.5 - b.nx / 2) * W, b.ny * H, (z + 0.5 - b.nz / 2) * W, 1, 0, look.wall, look.accent);
}

export interface Mats { facade: THREE.Material; glass: THREE.Material; clear: THREE.Material; crack: THREE.Material; }
interface Ranges { solid: Uint32Array; glass: Uint32Array; cell: Int32Array; n: number; }

export class BuildingView {
    readonly group = new THREE.Group();
    private readonly solid: THREE.Mesh;
    private readonly glass: THREE.Mesh;
    private readonly ranges: Ranges;
    private readonly solidIndex: Uint32Array;
    private readonly glassIndex: Uint32Array;
    private readonly look: Look;
    private wreck: THREE.Mesh | null = null;
    private cracks: THREE.Mesh | null = null;
    version = 0;

    constructor(readonly b: Shape, at: { x: number; y: number; z: number }, private readonly mats: Mats) {
        const look = (this.look = lookOf(b)), solid = new Writer(), glass = new Writer();
        const most = 2 * (b.nx + b.nz) * b.ny + b.nx * b.nz;
        const r: Ranges = (this.ranges = { solid: new Uint32Array(most * 2), glass: new Uint32Array(most * 2), cell: new Int32Array(most), n: 0 });
        const mark = (cell: number, draw: () => void) => {
            const a = solid.count, g = glass.count;
            draw();
            r.solid[r.n * 2] = a; r.solid[r.n * 2 + 1] = solid.count; r.glass[r.n * 2] = g; r.glass[r.n * 2 + 1] = glass.count; r.cell[r.n++] = cell;
        };
        for (let y = 0; y < b.ny; y++) for (let z = 0; z < b.nz; z++) for (let x = 0; x < b.nx; x++) {
            const cell = x + b.nx * (z + b.nz * y);
            if (z === 0) mark(cell, () => stampPanel(solid, glass, b, look, x, y, z, 0));
            if (z === b.nz - 1) mark(cell, () => stampPanel(solid, glass, b, look, x, y, z, 1));
            if (x === 0) mark(cell, () => stampPanel(solid, glass, b, look, x, y, z, 2));
            if (x === b.nx - 1) mark(cell, () => stampPanel(solid, glass, b, look, x, y, z, 3));
            if (y === b.ny - 1) mark(cell, () => stampRoof(solid, b, look, x, z));
        }
        this.solid = new THREE.Mesh(solid.geometry(), mats.facade);
        this.glass = new THREE.Mesh(glass.geometry(), b.style === Style.Dome ? mats.clear : mats.glass);
        this.solid.receiveShadow = this.glass.receiveShadow = true;
        this.solidIndex = (this.solid.geometry.index!.array as Uint32Array).slice();
        this.glassIndex = (this.glass.geometry.index!.array as Uint32Array).slice();
        this.group.add(this.solid, this.glass);
        this.group.position.set(at.x, at.y, at.z);
        for (const o of [this.group, this.solid, this.glass]) { o.updateMatrix(); o.matrixAutoUpdate = false; }
    }

    /** Draws it with the damage the match has now. */
    show(version: number, broken: readonly number[], cracked: readonly number[]) {
        if (version === this.version) return;
        this.version = version;
        const apply = (mesh: THREE.Mesh, whole: Uint32Array, ranges: Uint32Array) => {
            const index = mesh.geometry.index!, a = index.array as Uint32Array;
            a.set(whole);
            for (let i = 0; i < this.ranges.n; i++) if (has(broken, this.ranges.cell[i]!)) a.fill(0, ranges[i * 2]!, ranges[i * 2 + 1]!);
            index.needsUpdate = true;
        };
        apply(this.solid, this.solidIndex, this.ranges.solid);
        apply(this.glass, this.glassIndex, this.ranges.glass);
        for (const m of [this.wreck, this.cracks]) if (m) { this.group.remove(m); m.geometry.dispose(); }
        this.wreck = this.cracks = null;
        if (broken.length === 0) return;
        const w = new Writer();
        stampInside(w, this.b, this.look, broken);
        if (w.count) { this.wreck = new THREE.Mesh(w.geometry(), this.mats.facade); this.wreck.receiveShadow = true; this.group.add(this.wreck); }
        const c = new Writer();
        for (let i = 0; i < this.b.nx * this.b.ny * this.b.nz; i++) {
            if (!has(cracked, i) || has(broken, i)) continue;
            const layer = this.b.nx * this.b.nz, y = Math.floor(i / layer), z = Math.floor((i % layer) / this.b.nx), x = i % this.b.nx;
            const sides = [z === 0, z === this.b.nz - 1, x === 0, x === this.b.nx - 1];
            sides.forEach((on, side) => {
                if (!on) return;
                const s = SIDES[side]!;
                c.stamp(crackPiece((i * 7 + side) % 4), (x + 0.5 - this.b.nx / 2) * W + (s.x * W) / 2, y * H, (z + 0.5 - this.b.nz / 2) * W + (s.z * W) / 2, s.c, s.s, null, null);
            });
        }
        if (c.count) { this.cracks = new THREE.Mesh(c.geometry(), this.mats.crack); this.cracks.renderOrder = 2; this.group.add(this.cracks); }
    }
    dispose() { for (const m of [this.solid, this.glass, this.wreck, this.cracks]) m?.geometry.dispose(); }
}

/** A quad just off the wall. Its UVs pick one of four crack patterns, in a texture of their own. */
const crackPieces: Kit[] = [];
function crackPiece(n: number): Kit {
    if (!crackPieces[n]) {
        const k = new Kit();
        k.quad(0, H / 2, 0.06, W / 2, 0, 0, 0, H / 2, 0);
        const u = (n % 2) * 0.5, v = (n >> 1) * 0.5;
        k.uv = [u, v, u + 0.5, v, u + 0.5, v + 0.5, u, v + 0.5];
        crackPieces[n] = k;
    }
    return crackPieces[n]!;
}

// The pieces of an opened storey
const once = <T>(make: () => T) => { let v: T | undefined; return () => (v ??= make()); };
const floorTop = new Map<number, Kit>();
const floorOf = (tile: Tile) => { let k = floorTop.get(tile); if (!k) { k = new Kit(); k.use(tile).color("#ffffff").quad(0, 0.005, 0, W / 2, 0, 0, 0, 0, -W / 2); floorTop.set(tile, k); } return k; };
const ceiling = once(() => { const k = new Kit(); k.use(Tile.OfficeFloor).color("#f4f8fb").quad(0, -0.3, 0, W / 2, 0, 0, 0, 0, W / 2); k.use(Tile.Plain).color("#fff8dc").at(0, -0.33, 0, (q) => q.box(1, 0.05, 0.3, "u")); return k; });
const inner = new Map<number, Kit>();
/** The inside of an outer wall: wallpaper, a skirting board, and a bright window. */
const innerOf = (tile: Tile) => {
    let k = inner.get(tile);
    if (!k) {
        k = new Kit();
        k.use(tile).color("#ffffff", 1).quad(0, H / 2, -0.3, -W / 2, 0, 0, 0, H / 2, 0);
        k.use(Tile.Plain).color("#ffffff").at(0, 0.1, -0.33, (q) => q.box(W, 0.2, 0.05, "f"));
        k.color("#ffffff").at(0, 1.72, -0.33, (q) => q.box(1.5, 1.5, 0.05, "f")); k.color("#c9efff").quad(0, 1.72, -0.362, -0.66, 0, 0, 0, 0.66, 0);
        inner.set(tile, k);
    }
    return k;
};
/** The inside of a lab's wall: bare concrete and pipes. */
const bare = once(() => { const k = new Kit(); k.use(Tile.Concrete).color("#c9d4db").quad(0, H / 2, -0.3, -W / 2, 0, 0, 0, H / 2, 0); k.use(Tile.Plain); for (const [x, r, c] of [[-0.9, 0.09, "#ffbe00"], [-0.55, 0.06, "#28a8f0"], [0.8, 0.13, "#8fa6b6"]] as const) k.color(c).bar([x, 0, -0.42], [x, H, -0.42], r, 8); return k; });
const column = once(() => { const k = new Kit(); k.use(Tile.Concrete).color("#eef3f6").at(0, H / 2 - 0.15, 0, (q) => q.box(0.42, H - 0.3, 0.42, "ud")); return k; });
/** The torn edge of a slab: a row of concrete teeth with bent steel in it. */
const torn = [0, 1, 2].map((n) => once(() => {
    const k = new Kit();
    for (let i = 0; i < 6; i++) {
        const l = 0.12 + hash01(n * 9 + i, 21) * 0.5, x = -1.25 + i * 0.5;
        k.use(Tile.Concrete).color("#e3eaee").at(x, -0.15, l / 2, (q) => q.box(0.5, 0.28, l, "b"), 0, (hash01(i, n) - 0.5) * 0.3);
        if (i % 2 === n % 2) { const b = hash01(i + n, 8); k.use(Tile.Plain).color("#b5673c").bar([x, -0.15, l], [x + b * 0.2 - 0.1, -0.2, l + 0.4], 0.022, 5).bar([x + b * 0.2 - 0.1, -0.2, l + 0.4], [x + b * 0.5 - 0.2, -0.45 - b * 0.3, l + 0.62], 0.022, 5); }
    }
    return k;
}));

/** The rooms of every storey that has lost a cell: floors, ceilings, wallpaper, columns, furniture and torn edges. */
export function stampInside(w: Writer, b: Shape, look: Look, broken: readonly number[], only: (i: number) => boolean = () => true) {
    const layer = b.nx * b.nz, gone = (x: number, y: number, z: number) => { const i = x + b.nx * (z + b.nz * y); return has(broken, i) || !only(i); };
    const whole: boolean[] = [];
    for (let y = 0; y < b.ny; y++) { whole[y] = true; for (let i = 0; i < layer; i++) if (gone(i % b.nx, y, Math.floor(i / b.nx))) whole[y] = false; }
    const X = (x: number) => (x + 0.5 - b.nx / 2) * W, Z = (z: number) => (z + 0.5 - b.nz / 2) * W;
    for (let y = 0; y <= b.ny; y++) {
        // The slab between storey y - 1 and y, which the match makes solid in the same places
        const under = y > 0 && whole[y - 1]!, over = y < b.ny && whole[y]!;
        if (under && over) continue;
        if (y === b.ny && under) continue;
        for (let z = 0; z < b.nz; z++) for (let x = 0; x < b.nx; x++) {
            const on = y === 0 ? true : under || over || (y < b.ny ? !gone(x, y, z) : !gone(x, b.ny - 1, z));
            if (!on) continue;
            if (y > 0 && y < b.ny) w.stamp(floorOf(look.floor), X(x), y * H, Z(z), 1, 0, null, null, y < b.ny && gone(x, y, z) ? 0.88 : 1);
            else if (y === 0) w.stamp(floorOf(look.floor), X(x), 0.05, Z(z), 1, 0, null, null);
            if (y > 0 && !whole[y - 1]) w.stamp(ceiling(), X(x), y * H, Z(z), 1, 0, null, null);
            if (y === 0 || under || over) continue;
            const solid = (a: number, c: number) => a >= 0 && c >= 0 && a < b.nx && c < b.nz && (y < b.ny ? !gone(a, y, c) : !gone(a, b.ny - 1, c));
            SIDES.forEach((s, side) => {
                const a = x + s.x, c = z + s.z;
                if (solid(a, c) || ((a < 0 || c < 0 || a >= b.nx || c >= b.nz) && !gone(x, Math.min(y, b.ny - 1), z))) return;
                w.stamp(torn[(x + z + side + y) % 3]!(), X(x) + (s.x * W) / 2, y * H, Z(z) + (s.z * W) / 2, s.c, s.s, null, null);
            });
        }
        if (y === b.ny || whole[y]) continue;
        for (let z = 0; z < b.nz; z++) for (let x = 0; x < b.nx; x++) {
            if (gone(x, y, z)) continue;
            const edge = [z === 0, z === b.nz - 1, x === 0, x === b.nx - 1];
            if (b.style !== Style.Dome) edge.forEach((on, side) => { if (on) { const s = SIDES[side]!; w.stamp(b.style === Style.Lab ? bare() : innerOf(look.paperTile), X(x) + (s.x * W) / 2, y * H, Z(z) + (s.z * W) / 2, s.c, s.s, look.paper, null); } });
            if ((x + 1) % 2 === 0 && (z + 1) % 2 === 0) w.stamp(column(), X(x) + W / 2, y * H, Z(z) + W / 2, 1, 0, null, null);
            const i = x + b.nx * (z + b.nz * y), h = hash01(b.seed + i, 77);
            // The match spills some of the rooms at a hole's edge, and those are the ones under 0.45
            if (h < 0.45 || h > 0.9 || b.style === Style.Lab) continue;
            const turn = SIDES[Math.floor(hash01(i, 5) * 4)]!;
            w.stamp(furniture(Math.floor(hash01(b.seed + i, 13) * ROOMS)), X(x), y * H + 0.01, Z(z), turn.c, turn.s, null, null);
        }
    }
}

/** A falling part of a building, as one pair of meshes around its middle. */
export class SectionView {
    readonly group = new THREE.Group();
    constructor(b: Shape, mask: readonly number[], offset: { x: number; y: number; z: number }, mats: Mats) {
        const look = lookOf(b), solid = new Writer(), glass = new Writer(), inside = (i: number) => has(mask, i);
        for (let y = 0; y < b.ny; y++) for (let z = 0; z < b.nz; z++) for (let x = 0; x < b.nx; x++) {
            if (!inside(x + b.nx * (z + b.nz * y))) continue;
            if (z === 0) stampPanel(solid, glass, b, look, x, y, z, 0);
            if (z === b.nz - 1) stampPanel(solid, glass, b, look, x, y, z, 1);
            if (x === 0) stampPanel(solid, glass, b, look, x, y, z, 2);
            if (x === b.nx - 1) stampPanel(solid, glass, b, look, x, y, z, 3);
            if (y === b.ny - 1) stampRoof(solid, b, look, x, z);
            const lid = (dy: number, up: boolean) => solid.stamp(up ? floorOf(look.floor) : ceiling(), (x + 0.5 - b.nx / 2) * W, (y + dy) * H, (z + 0.5 - b.nz / 2) * W, 1, 0, null, null);
            if (y === 0 || !inside(x + b.nx * (z + b.nz * (y - 1)))) { lid(0, true); solid.stamp(slab(), (x + 0.5 - b.nx / 2) * W, y * H, (z + 0.5 - b.nz / 2) * W, 1, 0, null, null); }
            if (y < b.ny - 1 && !inside(x + b.nx * (z + b.nz * (y + 1)))) lid(1, false);
        }
        const a = new THREE.Mesh(solid.geometry(), mats.facade), g = new THREE.Mesh(glass.geometry(), b.style === Style.Dome ? mats.clear : mats.glass);
        a.castShadow = a.receiveShadow = true;
        for (const m of [a, g]) { m.position.set(offset.x, offset.y, offset.z); this.group.add(m); }
    }
    dispose() { for (const m of this.group.children) (m as THREE.Mesh).geometry.dispose(); }
}
const slab = once(() => { const k = new Kit(); k.use(Tile.Concrete).color("#e3eaee").at(0, -0.15, 0, (q) => q.box(W, 0.3, W, "u")); return k; });

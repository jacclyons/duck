import {
    Events, Match, noPlayer, on, simulate, Simulated, Vec3, View, type f32, type i32, type PlayerID,
} from "@purrnet/cheetah";
import { Calc } from "./calc.js";
import { Duck } from "./duck.js";
import { ChunkE, SectionE } from "./entities.js";
import { hooks } from "./hooks.js";
import { Kind } from "./kinds.js";
import { Prop } from "./prop.js";
import {
    BREAK_SPEED, CELL, COLLAPSE_DELAY, LAB, PAY_CELL, RUBBLE_PER_HIT, STOREY, THROW_MAX, WEAK_STOREY,
} from "./tuning.js";


/** One box of a building's collision. */
export class Chunk extends Simulated {
    building: Building | null = null;
}

/**
 * A building is a grid of cells, each CELL wide and deep and STOREY tall, with its walls on the outside. Damage is two
 * bits for each cell. Everything else, its collision and what is drawn, follows from those.
 */
export class Building extends Simulated {
    id: i32 = 0;
    style: i32 = 0;
    seed: i32 = 0;
    nx: i32 = 4;
    ny: i32 = 4;
    nz: i32 = 4;
    broken: i32[] = [];
    cracked: i32[] = [];
    /** Goes up with each change, so the page knows when to draw it again. */
    version: i32 = 0;
    collapseAt: i32 = 0;
    /** The side that was hit, which it leans toward. */
    lean = Vec3.zero;
    blame: PlayerID = noPlayer;
    /** How many times in a row its own falling parts have broken it. */
    chain: i32 = 0;

    @on(Events.Spawned) raise() { this.rebuild(); }

    cells(): i32 { return this.nx * this.ny * this.nz; }
    index(x: i32, y: i32, z: i32): i32 { return x + this.nx * (z + this.nz * y); }
    isBroken(i: i32): boolean { return this.broken.length > 0 && ((this.broken[i >> 5]! >> (i & 31)) & 1) !== 0; }

    centerOf(x: i32, y: i32, z: i32): Vec3 {
        return this.position.add(new Vec3((x + 0.5 - this.nx * 0.5) * CELL, (y + 0.5) * STOREY, (z + 0.5 - this.nz * 0.5) * CELL));
    }

    private prepare() {
        if (this.broken.length > 0) return;
        const words: i32 = Math.floor((this.cells() + 31) / 32);
        for (let i: i32 = 0; i < words; i++) {
            this.broken.push(0);
            this.cracked.push(0);
        }
    }

    /** Cracks the cells near a hit that was too slow to break any. */
    crack(at: Vec3, speed: f32) {
        this.prepare();
        const r = 2.5 + speed * 0.04;
        let any = false;
        for (let y: i32 = 0; y < this.ny; y++) {
            if (Math.abs(this.position.y + (y + 0.5) * STOREY - at.y) > r + STOREY) continue;
            for (let z: i32 = 0; z < this.nz; z++) for (let x: i32 = 0; x < this.nx; x++) {
                if (this.centerOf(x, y, z).distance(at) > r + 1) continue;
                const i = this.index(x, y, z);
                if (((this.cracked[i >> 5]! >> (i & 31)) & 1) !== 0) continue;
                this.cracked[i >> 5] = this.cracked[i >> 5]! | (1 << (i & 31));
                any = true;
            }
        }
        if (any) this.version += 1;
        const style = this.style;
        View(() => hooks.crack(at, speed, style));
    }

    /** Breaks the cells around a hit, and says how many broke. */
    smash(at: Vec3, way: Vec3, speed: f32, punch: f32, by: PlayerID): i32 {
        this.prepare();
        const r = (5 + Calc.clamp((speed - BREAK_SPEED) / (THROW_MAX - BREAK_SPEED), 0, 1) * 3) * punch;
        const core = at.add(way.scale(1.2));
        let count: i32 = 0, nearest: i32 = -1;
        let best: f32 = 10000;
        let sum = Vec3.zero;
        for (let y: i32 = 0; y < this.ny; y++) {
            if (Math.abs(this.position.y + (y + 0.5) * STOREY - at.y) > r + 3 + STOREY) continue;
            for (let z: i32 = 0; z < this.nz; z++) for (let x: i32 = 0; x < this.nx; x++) {
                const i = this.index(x, y, z);
                if (this.isBroken(i)) continue;
                const c = this.centerOf(x, y, z);
                const away = c.distance(core);
                if (away < best) { best = away; nearest = i; }
                // A ragged edge, the same on every machine
                const edge = r * (0.82 + Calc.hash01(this.seed + i, Match.tick) * 0.3);
                if (away < edge) {
                    this.broken[i >> 5] = this.broken[i >> 5]! | (1 << (i & 31));
                    sum = sum.add(c);
                    count += 1;
                } else if (away < r + 3.5) {
                    this.cracked[i >> 5] = this.cracked[i >> 5]! | (1 << (i & 31));
                }
            }
        }
        if (count === 0 && nearest >= 0) {
            this.broken[nearest >> 5] = this.broken[nearest >> 5]! | (1 << (nearest & 31));
            count = 1;
            sum = at;
        }
        if (count === 0) return 0;
        this.version += 1;
        this.blame = by;
        const side = at.sub(this.position);
        this.lean = new Vec3(side.x, 0, side.z).normalized();
        this.rebuild();

        // Rubble flies out from the hit, mostly the way the throw was going
        const middle = sum.scale(1 / count);
        const pieces: i32 = Math.min(RUBBLE_PER_HIT, 6 + count);
        for (let n: i32 = 0; n < pieces; n++) {
            const spot = middle.add(new Vec3(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).scale(r * 0.55));
            const out = spot.sub(at);
            const near = 1 - Calc.clamp(out.length() / r, 0, 0.8);
            const fly = out.normalized().scale(5 + 11 * near).add(way.scale(speed * (0.08 + Math.random() * 0.22)))
                .add(new Vec3(0, 3 + Math.random() * 6, 0));
            Prop.rubble(spot, fly, this.style, by);
        }
        if (this.style !== LAB) this.spill(core, r, by); // the lab's walls have no rooms in them

        const id = this.id, style = this.style;
        View(() => hooks.smash(id, at, way, speed, r, style));
        Duck.pay(by, count * PAY_CELL, at);
        if (this.collapseAt === 0 && this.unsupported().length > 0) {
            this.collapseAt = Match.tick + COLLAPSE_DELAY;
            View(() => hooks.groan(at, style));
        }
        return count;
    }

    /** Furniture from the rooms at the edge of the hole becomes loose. */
    private spill(at: Vec3, r: f32, by: PlayerID) {
        let left: i32 = 5;
        for (let y: i32 = 0; y < this.ny && left > 0; y++) {
            if (Math.abs(this.position.y + (y + 0.5) * STOREY - at.y) > r) continue;
            for (let z: i32 = 0; z < this.nz && left > 0; z++) for (let x: i32 = 0; x < this.nx && left > 0; x++) {
                const i = this.index(x, y, z);
                if (this.isBroken(i)) continue;
                const c = this.centerOf(x, y, z);
                const away = c.distance(at);
                if (away > r + 3 || Calc.hash01(this.seed + i, 77) > 0.45) continue;
                const pick: i32 = Math.floor(Calc.hash01(this.seed + i, 13) * 7);
                const kind: i32 = pick === 0 ? Kind.Desk : pick === 1 ? Kind.Sofa : pick === 2 ? Kind.Shelf
                    : pick === 3 ? Kind.Lamp : pick === 4 ? Kind.Television : pick === 5 ? Kind.Books : Kind.Chair;
                Prop.make(kind, new Vec3(c.x, c.y - STOREY * 0.5 + 0.05, c.z), Calc.hash01(i, 5) * 6.28, true);
                left -= 1;
            }
        }
    }

    /** Every cell that no longer reaches the ground, in order. */
    unsupported(): i32[] {
        const out: i32[] = [];
        const total = this.cells(), layer = this.nx * this.nz;
        // A storey that lost most of its outside drops everything above it
        let top: i32 = this.ny;
        for (let y: i32 = 0; y < this.ny && top === this.ny; y++) {
            let all: i32 = 0, left: i32 = 0;
            for (let z: i32 = 0; z < this.nz; z++) for (let x: i32 = 0; x < this.nx; x++) {
                if (x > 0 && z > 0 && x < this.nx - 1 && z < this.nz - 1) continue;
                all += 1;
                if (!this.isBroken(this.index(x, y, z))) left += 1;
            }
            if (left < all * WEAK_STOREY) top = y;
        }
        const seen: i32[] = [];
        for (let i: i32 = 0; i < this.broken.length; i++) seen.push(0);
        const todo: i32[] = [];
        if (top > 0) for (let i: i32 = 0; i < layer; i++) {
            if (this.isBroken(i)) continue;
            seen[i >> 5] = seen[i >> 5]! | (1 << (i & 31));
            todo.push(i);
        }
        while (todo.length > 0) {
            const i: i32 = todo.pop()!;
            const y: i32 = Math.floor(i / layer);
            const z: i32 = Math.floor((i - y * layer) / this.nx);
            const x: i32 = i - y * layer - z * this.nx;
            for (let side: i32 = 0; side < 6; side++) {
                const ax: i32 = x + (side === 0 ? 1 : side === 1 ? -1 : 0);
                const az: i32 = z + (side === 2 ? 1 : side === 3 ? -1 : 0);
                const ay: i32 = y + (side === 4 ? 1 : side === 5 ? -1 : 0);
                if (ax < 0 || ay < 0 || az < 0 || ax >= this.nx || ay >= top || az >= this.nz) continue;
                const n = this.index(ax, ay, az);
                if (this.isBroken(n) || ((seen[n >> 5]! >> (n & 31)) & 1) !== 0) continue;
                seen[n >> 5] = seen[n >> 5]! | (1 << (n & 31));
                todo.push(n);
            }
        }
        for (let i: i32 = 0; i < total; i++) {
            if (!this.isBroken(i) && ((seen[i >> 5]! >> (i & 31)) & 1) === 0) out.push(i);
        }
        return out;
    }

    @simulate settle() {
        if (this.collapseAt === 0 || Match.tick < this.collapseAt) return;
        this.collapseAt = 0;
        this.collapse();
    }

    /** Turns everything without support into up to six falling sections, and the rest into rubble. */
    private collapse() {
        const loose = this.unsupported();
        if (loose.length === 0) return;
        const layer = this.nx * this.nz;
        let low: i32 = this.ny, high: i32 = 0;
        for (const i of loose) {
            const y: i32 = Math.floor(i / layer);
            low = Math.min(low, y);
            high = Math.max(high, y);
        }
        const tall: i32 = high - low + 1;
        const slices: i32 = Math.min(6, Math.max(1, Math.ceil(tall / 6)));
        const each: i32 = Math.ceil(tall / slices);
        for (let s: i32 = 0; s < slices; s++) {
            const y0: i32 = low + s * each, y1: i32 = Math.min(high, y0 + each - 1);
            let x0: i32 = this.nx, x1: i32 = -1, z0: i32 = this.nz, z1: i32 = -1, count: i32 = 0;
            const mask: i32[] = [];
            for (let w: i32 = 0; w < this.broken.length; w++) mask.push(0);
            for (const i of loose) {
                const y: i32 = Math.floor(i / layer);
                if (y < y0 || y > y1) continue;
                const z: i32 = Math.floor((i - y * layer) / this.nx);
                const x: i32 = i - y * layer - z * this.nx;
                x0 = Math.min(x0, x); x1 = Math.max(x1, x);
                z0 = Math.min(z0, z); z1 = Math.max(z1, z);
                mask[i >> 5] = mask[i >> 5]! | (1 << (i & 31));
                count += 1;
            }
            if (count === 0) continue;
            const a = this.centerOf(x0, y0, z0), b = this.centerOf(x1, y1, z1);
            const mid = a.add(b).scale(0.5);
            const size = new Vec3((x1 - x0 + 1) * CELL - 0.3, (y1 - y0 + 1) * STOREY - 0.15, (z1 - z0 + 1) * CELL - 0.3);
            if (count < 5) {
                for (let n: i32 = 0; n < count * 2; n++) {
                    Prop.rubble(mid.add(new Vec3(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).mul(size.scale(0.5))),
                        new Vec3(Math.random() * 4 - 2, 1, Math.random() * 4 - 2), this.style, this.blame);
                }
                continue;
            }
            const lean = this.lean.scale(2.2 + s * 1.5);
            SectionE.spawn({
                position: mid,
                section: {
                    from: this, style: this.style, seed: this.seed, nx: this.nx, ny: this.ny, nz: this.nz,
                    offset: this.position.sub(mid), mask: mask, count: count, size: size, born: Match.tick,
                    credit: this.blame, creditTick: Match.tick,
                },
                body: {
                    mass: 20 + count * 2, velocity: lean.add(new Vec3(0, -1, 0)),
                    angularVelocity: Vec3.up.cross(this.lean).scale(0.28 + s * 0.06),
                },
                box: { size: size },
            });
        }
        for (const i of loose) this.broken[i >> 5] = this.broken[i >> 5]! | (1 << (i & 31));
        Duck.pay(this.blame, loose.length * PAY_CELL, this.position.add(new Vec3(0, (low + tall * 0.5) * STOREY, 0)));
        this.version += 1;
        this.rebuild();
    }

    /** Puts the building back as it was built. */
    repair() {
        this.collapseAt = 0;
        this.chain = 0;
        if (this.broken.length === 0) return;
        this.broken = [];
        this.cracked = [];
        this.version += 1;
        this.rebuild();
    }

    /**
     * Makes the collision again from the cells that are left. Runs of whole storeys are one box. A storey with a hole in it
     * is hollow: a floor and walls, in as few boxes as they merge into.
     */
    rebuild() {
        const at: Vec3[] = [], size: Vec3[] = [];
        const w = this.nx * CELL, d = this.nz * CELL, layer = this.nx * this.nz;
        const p = this.position;
        let y: i32 = 0;
        while (y < this.ny) {
            let top: i32 = y;
            while (top < this.ny && this.isWhole(top)) top++;
            if (top > y) {
                const h = (top - y) * STOREY;
                at.push(p.add(new Vec3(0, y * STOREY + h * 0.5, 0)));
                size.push(new Vec3(w, h, d));
                y = top;
                continue;
            }
            const floorY = y * STOREY;
            // Its floor, unless it stands on a whole storey or the ground, and the roof over the top storey
            for (let slab: i32 = 0; slab < 2; slab++) {
                if (slab === 0 ? y === 0 || this.isWhole(y - 1) : y !== this.ny - 1) continue;
                const height = slab === 0 ? floorY - 0.15 : floorY + STOREY - 0.15;
                const used: i32[] = [];
                for (let i: i32 = 0; i < layer; i++) used.push(this.isBroken(y * layer + i) ? 1 : 0);
                for (let z: i32 = 0; z < this.nz; z++) for (let x: i32 = 0; x < this.nx; x++) {
                    if (used[x + z * this.nx] !== 0) continue;
                    let x1: i32 = x;
                    while (x1 + 1 < this.nx && used[x1 + 1 + z * this.nx] === 0) x1++;
                    let z1: i32 = z;
                    let grows = true;
                    while (grows && z1 + 1 < this.nz) {
                        for (let n: i32 = x; n <= x1; n++) if (used[n + (z1 + 1) * this.nx] !== 0) grows = false;
                        if (grows) z1++;
                    }
                    for (let b: i32 = z; b <= z1; b++) for (let a: i32 = x; a <= x1; a++) used[a + b * this.nx] = 1;
                    const lx: i32 = x1 - x + 1, lz: i32 = z1 - z + 1;
                    at.push(p.add(new Vec3((x + lx * 0.5 - this.nx * 0.5) * CELL, height, (z + lz * 0.5 - this.nz * 0.5) * CELL)));
                    size.push(new Vec3(lx * CELL, 0.3, lz * CELL));
                }
            }
            for (let side: i32 = 0; side < 4; side++) {
                const along: i32 = side < 2 ? this.nx : this.nz;
                let run: i32 = 0;
                for (let n: i32 = 0; n <= along; n++) {
                    let solid = false;
                    if (n < along) {
                        const x: i32 = side < 2 ? n : side === 2 ? 0 : this.nx - 1;
                        const z: i32 = side >= 2 ? n : side === 0 ? 0 : this.nz - 1;
                        solid = !this.isBroken(x + this.nx * z + layer * y);
                    }
                    if (solid) { run += 1; continue; }
                    if (run === 0) continue;
                    const mid = (n - run * 0.5 - along * 0.5) * CELL;
                    const edge = (side === 0 || side === 2 ? -1 : 1) * ((side < 2 ? d : w) * 0.5 - 0.15);
                    at.push(p.add(side < 2 ? new Vec3(mid, floorY + STOREY * 0.5, edge) : new Vec3(edge, floorY + STOREY * 0.5, mid)));
                    size.push(side < 2 ? new Vec3(run * CELL, STOREY - 0.02, 0.3) : new Vec3(0.3, STOREY - 0.02, run * CELL));
                    run = 0;
                }
            }
            y += 1;
        }
        // Keep the boxes that haven't changed, so what rests on them stays asleep
        for (const old of ChunkE.findAll()) {
            if (old.chunk.building !== this) continue;
            let kept = false;
            const op = old.body.position, os = old.box.size;
            for (let i: i32 = 0; i < at.length; i++) {
                if (at[i]!.distance(op) > 0.01 || size[i]!.distance(os) > 0.01) continue;
                at.splice(i, 1);
                size.splice(i, 1);
                kept = true;
                break;
            }
            if (kept) continue;
            old.body.enabled = false; // gone in this tick's step, so a throw goes through the hole
            old.chunk.destroy();
        }
        for (let i: i32 = 0; i < at.length; i++) {
            ChunkE.spawn({ position: at[i]!, chunk: { building: this }, box: { size: size[i]! } });
        }
    }

    private isWhole(y: i32): boolean {
        if (this.broken.length === 0) return true;
        const first = y * this.nx * this.nz;
        for (let i: i32 = first; i < first + this.nx * this.nz; i++) if (this.isBroken(i)) return false;
        return true;
    }
}

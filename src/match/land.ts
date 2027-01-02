import { Quat, Simulated, Vec3, type f32, type i32 } from "@purrnet/cheetah";
import { Calc } from "./calc.js";
import { DeckE, IslandE, LandE } from "./entities.js";
import { SEABED } from "./tuning.js";

export const enum MapId { City, Keys, Peak, Lab, Count }
/** An isle stands on the seabed, and a mound on an isle. The page doesn't draw the hidden ones. */
export const enum Ground { Isle, Mound, Hidden }

/** A cut-off cone of ground. The page draws the ground from these, so the two always have the same shape. */
export class Land extends Simulated {
    map: i32 = 0;
    look: i32 = 0;
    top: f32 = 1;
    high: f32 = 0;
    foot: f32 = 2;
    low: f32 = 0;

    /** The map that is built now. */
    static now: i32 = 0;
    /** Every cone, seven numbers apiece: its look, its middle, and its radius and height at the top and at the foot. */
    static cones: f32[] = [];
    /** The frozen lake: its middle and its radius, which is 0 on maps without one. */
    static ice = Vec3.zero;

    static cone(look: i32, x: f32, z: f32, top: f32, high: f32, foot: f32, low: f32) {
        Land.cones.push(look); Land.cones.push(x); Land.cones.push(z); Land.cones.push(top); Land.cones.push(high); Land.cones.push(foot); Land.cones.push(low);
        // A hull has room for 22 sides, so three of them, each turned a third of a side, make a rounder one
        for (let n: i32 = 0; n < 3; n++) {
            const rim: Vec3[] = [];
            for (let i: i32 = 0; i < 22; i++) {
                const a = i * 0.2855993 + n * 0.0951998, s = Math.sin(a), c = Math.cos(a);
                rim.push(new Vec3(s * top, high, c * top));
                rim.push(new Vec3(s * foot, low, c * foot));
            }
            LandE.spawn({
                position: new Vec3(x, 0, z), hull: { vertices: rim },
                land: { map: Land.now, look: n === 0 ? look : Ground.Hidden, top: top, high: high, foot: foot, low: low },
            });
        }
    }

    /** How high the ground is at a place. Bridges, piers and small hills don't count. */
    static heightAt(x: f32, z: f32): f32 {
        let best: f32 = SEABED;
        for (let i: i32 = 0; i < Land.cones.length; i += 7) {
            const dx = x - Land.cones[i + 1]!, dz = z - Land.cones[i + 2]!, d = Math.sqrt(dx * dx + dz * dz);
            const top = Land.cones[i + 3]!, high = Land.cones[i + 4]!, foot = Land.cones[i + 5]!, low = Land.cones[i + 6]!;
            if (d < foot) best = Math.max(best, high + (low - high) * Calc.clamp((d - top) / (foot - top), 0, 1));
        }
        return best;
    }

    /** The way to the middle of the nearest island. Its y is how far it still is to the edge where the city's ducks turn around. */
    static inland(at: Vec3): Vec3 {
        let best = Vec3.zero;
        let most: f32 = -100000;
        for (let i: i32 = 0; i < Land.cones.length; i += 7) {
            if (Land.cones[i]! !== Ground.Isle) continue;
            const dx = Land.cones[i + 1]! - at.x, dz = Land.cones[i + 2]! - at.z, top = Land.cones[i + 3]!;
            const room = top - (top > 100 ? 22 : 5) - Math.sqrt(dx * dx + dz * dz);
            if (room > most) { most = room; best = new Vec3(dx, room, dz); }
        }
        return best;
    }

    static icy(at: Vec3): boolean {
        if (Land.ice.y <= 0 || at.y > 1.6) return false;
        const dx = at.x - Land.ice.x, dz = at.z - Land.ice.z;
        return dx * dx + dz * dz < Land.ice.y * Land.ice.y;
    }

    /** A lake that things slide on. */
    static lake(x: f32, z: f32, r: f32) {
        Land.ice = new Vec3(x, r, z);
        const rim: Vec3[] = [];
        for (let i: i32 = 0; i < 22; i++) {
            const a = i * 0.2855993;
            rim.push(new Vec3(Math.sin(a) * r, -0.5, Math.cos(a) * r));
            rim.push(new Vec3(Math.sin(a) * r, 0.03, Math.cos(a) * r));
        }
        IslandE.spawn({ position: new Vec3(x, 0, z), hull: { vertices: rim, friction: 0.01 } });
    }

    /** The corners of a piece of an arched bridge. Each end goes on for a meter just under the next piece, because feet trip over an edge between two. */
    static plank(wide: f32, long: f32, bend: f32): Vec3[] {
        const corners: Vec3[] = [], under = 0.12 - bend;
        for (let x: i32 = -1; x <= 1; x += 2) for (let z: i32 = -1; z <= 1; z += 2) {
            corners.push(new Vec3(x * wide / 2, 0.15, z * long / 2));
            corners.push(new Vec3(x * wide / 2, -0.15, z * long / 2));
            corners.push(new Vec3(x * wide / 2, under, z * (long / 2 + 1)));
        }
        return corners;
    }

    /** An arched bridge of planks between two places on the ground. */
    static bridge(ax: f32, az: f32, bx: f32, bz: f32, wide: f32, rise: f32) {
        const dx = bx - ax, dz = bz - az, far = Math.sqrt(dx * dx + dz * dz);
        const n: i32 = Math.max(3, Math.round(far / 4)), turn = Quat.euler(0, Math.atan2(dx, dz), 0);
        for (let i: i32 = 0; i < n; i++) {
            const t0 = i / n, t1 = (i + 1) / n, t = (t0 + t1) / 2;
            const y0 = rise * 4 * t0 * (1 - t0), y1 = rise * 4 * t1 * (1 - t1), run = far / n;
            const long = Math.sqrt(run * run + (y1 - y0) * (y1 - y0));
            DeckE.spawn({
                position: new Vec3(ax + dx * t, (y0 + y1) / 2 - 0.03, az + dz * t), rotation: turn.mul(Quat.euler(-Math.atan2(y1 - y0, run), 0, 0)),
                deck: { map: Land.now, wide: wide, long: long }, hull: { vertices: Land.plank(wide, long, 8 * rise / (n * far)) },
            });
        }
    }
}

/** A piece of a bridge. The page lays its planks on it. */
export class Deck extends Simulated {
    map: i32 = 0;
    wide: f32 = 4;
    long: f32 = 4;
}

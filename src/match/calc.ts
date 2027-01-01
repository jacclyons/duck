import { Simulated, Vec2, Vec3, type f32, type i32 } from "@purrnet/cheetah";

/** Sums the match shares. Simulated code can only call methods, so they live in a class. */
export class Calc extends Simulated {
    /** A number from 0 up to 1 that depends only on a and b. */
    static hash01(a: i32, b: i32): f32 {
        const h: i32 = new Vec2(a, b).hash() % 65536;
        return h / 65536;
    }

    static clamp(v: f32, low: f32, high: f32): f32 {
        return Math.min(high, Math.max(low, v));
    }

    static limit(v: Vec3, most: f32): Vec3 {
        const l = v.length();
        return l > most ? v.scale(most / l) : v;
    }

    /** The way a camera with this yaw and pitch looks. */
    static aimOf(yaw: f32, pitch: f32): Vec3 {
        const c = Math.cos(pitch);
        return new Vec3(-Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c);
    }

    /** How far along a ray it enters a box, or -1. */
    static rayBox(from: Vec3, way: Vec3, at: Vec3, half: Vec3): f32 {
        let near: f32 = 0;
        let far: f32 = 10000;
        const d = at.sub(from);
        const ix = Math.abs(way.x) < 0.00001 ? 100000 : 1 / way.x;
        const iy = Math.abs(way.y) < 0.00001 ? 100000 : 1 / way.y;
        const iz = Math.abs(way.z) < 0.00001 ? 100000 : 1 / way.z;
        const ax = (d.x - half.x) * ix, bx = (d.x + half.x) * ix;
        const ay = (d.y - half.y) * iy, by = (d.y + half.y) * iy;
        const az = (d.z - half.z) * iz, bz = (d.z + half.z) * iz;
        near = Math.max(near, Math.min(ax, bx));
        far = Math.min(far, Math.max(ax, bx));
        near = Math.max(near, Math.min(ay, by));
        far = Math.min(far, Math.max(ay, by));
        near = Math.max(near, Math.min(az, bz));
        far = Math.min(far, Math.max(az, bz));
        return near <= far ? near : -1;
    }
}

import * as THREE from "three";
import type { Car } from "../match/car.js";
import type { Duck } from "../match/duck.js";
import { FIRST_Y, FIRST_Z, PIVOT_Y, SEAT_BACK, SEAT_FRONT, SEAT_X, SEAT_Y, SEATED, THIRD_Y, THIRD_Z } from "../match/tuning.js";
import { bedAt } from "./art/land.js";

const FREEZE_EASE = 100;
/** Behind a car the camera is further away. */
const CAR_Y = 1.5, CAR_Z = 7.6;
/** Boxes the camera can't go through. */
export interface Solid { x: number; y: number; z: number; w: number; h: number; d: number }

/** How far along a ray the first box is, or the limit. */
export function rayTo(solids: readonly Solid[], o: THREE.Vector3, d: THREE.Vector3, limit: number, pad = 0): number {
    let best = limit;
    for (const s of solids) {
        let near = 0, far = best;
        for (let a = 0; a < 3 && near <= far; a++) {
            const c = a === 0 ? s.x : a === 1 ? s.y : s.z, half = (a === 0 ? s.w : a === 1 ? s.h : s.d) / 2 + pad, p = a === 0 ? o.x : a === 1 ? o.y : o.z, v = a === 0 ? d.x : a === 1 ? d.y : d.z;
            if (Math.abs(v) < 1e-7) { if (p < c - half || p > c + half) near = Infinity; continue; }
            let t0 = (c - half - p) / v, t1 = (c + half - p) / v; if (t0 > t1) [t0, t1] = [t1, t0];
            near = Math.max(near, t0); far = Math.min(far, t1);
        }
        if (near <= far && near < best) best = near;
    }
    return best;
}

const turned = new THREE.Quaternion();
/** Where a seat of a car is drawn, or a place above and in front of it. The same as Car.seat() in the match. */
export function seatOf(car: Car, place: number, out: THREE.Vector3, up = 0, ahead = 0): THREE.Vector3 {
    const o = car.rotation, p = car.position; out.set(place % 2 ? -SEAT_X : SEAT_X, SEAT_Y + up, (place < 2 ? SEAT_FRONT : SEAT_BACK) + ahead).applyQuaternion(turned.set(o.x, o.y, o.z, o.w));
    out.x += p.x; out.y += p.y; out.z += p.z; return out;
}

/** The camera, and everything that kicks it. None of this moves the aim. */
export class Feel {
    trauma = 0; private kick = 0; private run = 0;
    baseFov = 75; shakeAmount = 1; reduceFlash = false;
    private freezeUntil = 0; private readonly frozenCam = new THREE.Vector3(); private heldBack = THIRD_Z;
    private readonly ducks = new Map<number, THREE.Matrix4 | null>(); private prop: { near: THREE.Vector3; at: THREE.Vector3 | null } | null = null;
    private camHeld = false;
    private readonly turn = new THREE.Quaternion(); private readonly off = new THREE.Vector3(); private readonly way = new THREE.Vector3(); private readonly p = new THREE.Vector3(); private readonly q = new THREE.Vector3();

    hit(amount: number) { this.trauma = Math.min(1, this.trauma + amount); }
    fov(amount: number) { this.kick = Math.min(12, this.kick + amount); }
    freeze(ms: number, victim: number, at: THREE.Vector3) { this.freezeUntil = performance.now() + ms; this.ducks.clear(); this.ducks.set(victim, null); this.prop = { near: at.clone(), at: null }; this.camHeld = false; }
    /** 1 while the picture is held, then down to 0 as it catches up with the match. */
    private held(): number { const past = performance.now() - this.freezeUntil; return past < 0 ? 1 : past < FREEZE_EASE ? 1 - past / FREEZE_EASE : 0; }

    holdDuck = (id: number, m: THREE.Matrix4): void => {
        if (!this.ducks.has(id)) return;
        const h = this.held(); if (h === 0) { this.ducks.clear(); return; }
        let was = this.ducks.get(id); if (!was) this.ducks.set(id, (was = m.clone()));
        if (h === 1) { m.copy(was); return; }
        this.p.setFromMatrixPosition(was); this.q.setFromMatrixPosition(m); m.setPosition(this.q.lerp(this.p, h));
    };
    holdProp = (at: THREE.Vector3): void => {
        const k = this.prop; if (!k) return;
        const h = this.held(); if (h === 0) { this.prop = null; return; }
        if (!k.at) { if (at.distanceToSquared(k.near) > 9) return; k.at = at.clone(); k.near.copy(at); }
        else if (h === 1 && at.distanceToSquared(k.near) > 36) return;
        else if (h < 1 && at.distanceToSquared(k.at) > 400) return;
        k.near.copy(at); at.lerp(k.at, h);
    };

    private heading = NaN;
    /** In a car the view turns with it, and swings back behind it once the mouse has been still for a moment. idle is for how long it has, in seconds. */
    follow(me: Duck, look: { yaw: number; pitch: number }, third: boolean, idle: number, dt: number) {
        const car = me.state === SEATED ? me.car : null; if (!car) { this.heading = NaN; return; }
        const o = car.rotation, f = this.off.set(0, 0, 1).applyQuaternion(this.turn.set(o.x, o.y, o.z, o.w)); if (Math.hypot(f.x, f.z) < 0.3) return; // it stands on its nose
        const to = Math.atan2(-f.x, -f.z), near = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)); if (Number.isNaN(this.heading)) this.heading = to;
        const by = near(to - this.heading) * (1 - Math.exp(-dt * (third ? 7 : 40))); this.heading += by; look.yaw += by;
        if (idle < 1) return;
        const k = 1 - Math.exp(-dt * 3.5 * Math.min(1, idle - 0.9)); look.yaw += near(this.heading - look.yaw) * k; look.pitch += ((third ? -0.17 : -0.08) - look.pitch) * k;
    }

    place(camera: THREE.PerspectiveCamera, me: Duck, third: boolean, yaw: number, pitch: number, solids: readonly Solid[], dt: number, t: number) {
        camera.rotation.set(pitch, yaw, 0, "YXZ"); camera.quaternion.setFromEuler(camera.rotation);
        const at = this.p.set(me.position.x, me.position.y + PIVOT_Y, me.position.z), car = me.state === SEATED ? me.car : null, reach = car ? CAR_Z : THIRD_Z;
        if (car && third) at.set(car.position.x, car.position.y + CAR_Y, car.position.z);
        else if (car) { seatOf(car, me.place, at, 0.5, 0.05); }
        else at.add(this.off.set(0, third ? THIRD_Y : FIRST_Y, 0).applyQuaternion(camera.quaternion));
        // It comes closer at once, and moves away again slowly. It stays on the line of the aim
        let back = third ? reach : car ? 0 : FIRST_Z;
        if (third) {
            this.way.set(0, 0, 1).applyQuaternion(camera.quaternion);
            let room = Math.max(0.5, rayTo(solids, at, this.way, reach + 0.35, 0.12) - 0.35);
            // It stays above the ground, which slopes outside the island, so the second look is at the place the first one found
            if (this.way.y < 0) for (let i = 0, k = 0; i < 3; i++) { k = Math.max(0.5, (at.y - 0.3 - bedAt(at.x + this.way.x * k, at.z + this.way.z * k)) / -this.way.y); k = Math.min(k, room); if (i === 2) room = k; }
            this.heldBack = room < this.heldBack ? room : Math.min(room, this.heldBack + dt * 9); back = this.heldBack;
        } else this.heldBack = 0.6;
        at.add(this.off.set(0, 0, back).applyQuaternion(camera.quaternion));

        const h = this.held();
        if (h > 0) { if (!this.camHeld) { this.camHeld = true; this.frozenCam.copy(camera.position); } at.lerp(this.frozenCam, h); } else this.camHeld = false;
        camera.position.copy(at);

        this.trauma = Math.max(0, this.trauma - 1.6 * dt); this.kick = Math.max(0, this.kick - 6 * dt);
        this.run += ((car ? Math.min(12, Math.hypot(car.pre.x, car.pre.z) * 0.3) : me.sprinting && me.grounded ? 6 : me.sprinting ? 4 : 0) - this.run) * (1 - Math.exp(-dt * 8));
        const s = this.trauma * this.trauma * this.shakeAmount, n = (k: number) => Math.sin(t * 31 * k + k * 40) * 0.6 + Math.sin(t * 53 * k + k * 11) * 0.4;
        if (s > 0) { camera.position.add(this.off.set(n(1) * 0.25 * s, n(1.3) * 0.25 * s, 0).applyQuaternion(camera.quaternion)); camera.rotateZ(n(0.9) * 0.05 * s); }
        // A phone held upright would only show a narrow strip, so it looks further up and down
        const tall = camera.aspect < 1 ? Math.min(100, (Math.atan(Math.tan((27 * Math.PI) / 180) / camera.aspect) * 360) / Math.PI) : 0;
        const fov = Math.max(this.baseFov, tall) + Math.min(12, this.run + this.kick);
        if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
    }
}

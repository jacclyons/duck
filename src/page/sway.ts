import * as THREE from "three";
import type { Car } from "../match/car.js";
import { Kind, Kinds } from "../match/kinds.js";
import type { Ride } from "../match/ride.js";
import { Rides } from "../match/rides.js";
import { WHEELS } from "./art/rides.js";

/** How two wheels lean, lift and are pedaled. In the match they stand upright, so this only lives on this screen. */
interface Sway { lean: number; lift: number; pedal: number; bump: number }
const sways = new WeakMap<Ride, Sway>(), turned = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3();
const STILL: Sway = { lean: 0, lift: 0, pedal: 0, bump: 0 };
export const swayOf = (car: Ride): Sway => sways.get(car) ?? STILL;
/** On two wheels, where the riders sit in the open. */
export const narrow = (car: Ride): boolean => Rides.narrow(car.kind);

/** Every frame, before anything is drawn. speed is how fast it goes forward. */
export function sway(cars: readonly { car: Car; engine: { speed: number } }[], dt: number) {
    for (const { car, engine } of cars) {
        if (!narrow(car)) continue; let s = sways.get(car); if (!s) { if (!car.driven) continue; sways.set(car, (s = { ...STILL })); }
        const speed = car.driven ? engine.speed : 0, ease = (k: number) => 1 - Math.exp(-dt * k), up = car.driven ? 1 : 0;
        // As far as the turn pulls it, like a real one, and a little with the handlebar
        s.lean += (Math.max(-0.68, Math.min(0.68, -Math.atan((speed * car.spin.y) / 30) * 0.95 - car.turn * 0.05 * up)) - s.lean) * ease(car.driven ? 9 : 14);
        s.lift += ((car.driven && car.boost && car.gas > 0 ? 0.3 * Math.max(0, 1 - speed / 30) : 0) - s.lift) * ease(7);
        const slow = car.driven ? Math.max(0, 1 - Math.abs(speed) / 3) : 0; s.bump += dt; if (slow > 0) s.lean += Math.sin(s.bump * 3.1) * 0.05 * slow * dt * 9; // it wobbles at walking pace
        s.pedal += (car.kind === Kind.Bike && car.driven && car.gas > 0 ? 4 + speed * 0.75 : 0) * dt;
    }
}
/** Turns a place on a car into where its lean puts it. Two wheels lean around the line where they touch the road, and lift around the back one. */
export function swayed(car: Car, at: THREE.Vector3): THREE.Vector3 {
    const s = sways.get(car); if (!s) return at; const foot = Kinds.sizeOf(car.kind).y / 2, back = WHEELS[car.look()]?.rear ?? 0;
    at.y += foot; at.z -= back; at.applyQuaternion(turned.setFromEuler(e.set(-s.lift, 0, s.lean, "ZXY"))); at.y -= foot; at.z += back; return at;
}
/** And how it is turned by that. */
export function swayTurn(car: Car, out: THREE.Quaternion): THREE.Quaternion { const s = sways.get(car); return s ? out.setFromEuler(e.set(-s.lift, 0, s.lean, "ZXY")) : out.identity(); }

/** Where a seat is drawn, or a place above and in front of it. */
export function seatOf(car: Car, place: number, out: THREE.Vector3, up = 0, ahead = 0): THREE.Vector3 {
    const o = car.rotation, p = car.position, s = Rides.seat(car.kind, place); swayed(car, out.set(s.x, s.y + up, s.z + ahead)).applyQuaternion(turned.set(o.x, o.y, o.z, o.w));
    return out.add(v.set(p.x, p.y, p.z));
}

import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { mergeVertices, toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import type { Duck } from "../match/duck.js";
import { DUCK_HEIGHT, HELD, RAGDOLL, SEATED, WALKING, WATER_Y } from "../match/tuning.js";
import { MapId } from "../match/land.js";
import { POND } from "./art/ground.js";
import { shown } from "./art/land.js";
import { Crowd, NECK, paintTime, vinyl } from "./art/vinyl.js";
import { type Going, Outfits, paintOf } from "./outfits.js";
import { narrow, seatOf, swayTurn } from "./sway.js";

export const COLORS = ["#FFC400", "#4FC0FB", "#96E021", "#FB5F7B", "#B679FF", "#FF8A1F", "#22D3B6", "#FF7AC8"];
export const PALETTE = COLORS.map((c) => new THREE.Color(c));

/** The model is 2.4 m tall, and everything that moves it here counts in its meters. This turns them into the match's. */
export const DRAWN = DUCK_HEIGHT / 2.4;
/** The user's model, turned upright, scaled to 2.4 m, with smooth shading and its yellow marked as tintable. */
export async function loadDuck(url: string): Promise<THREE.BufferGeometry> {
    const gltf = await new GLTFLoader().loadAsync(url);
    gltf.scene.updateMatrixWorld(true);
    let mesh: THREE.Mesh | null = null;
    gltf.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) mesh = o as THREE.Mesh; });
    const found = mesh! as THREE.Mesh;
    let g = found.geometry.clone().applyMatrix4(found.matrixWorld);
    for (const name of Object.keys(g.attributes)) if (name !== "position" && name !== "color") g.deleteAttribute(name);
    g.computeBoundingBox();
    const b = g.boundingBox!, s = 2.4 / (b.max.y - b.min.y);
    g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, 0).scale(s, s, s).translate(0, -1.2, 0);
    g.computeBoundingBox();
    // The body is round, so center it on the body and not on the bill and tail
    const p0 = g.attributes.position!; let lo = 9, hi = -9;
    for (let i = 0; i < p0.count; i++) if (Math.abs(p0.getX(i)) > 0.45 && p0.getY(i) < 0) { lo = Math.min(lo, p0.getZ(i)); hi = Math.max(hi, p0.getZ(i)); }
    g.translate(0, 0, -(lo + hi) / 2);
    const welded = mergeVertices(g, 1e-4);
    g = toCreasedNormals(welded, 0.9);
    const c = g.attributes.color!, n = c.count, col = new Float32Array(n * 3), tint = new Float32Array(n);
    for (let i = 0; i < n; i++) {
        const r = c.getX(i), gr = c.getY(i), bl = c.getZ(i), yellow = gr > 0.7 && bl < 0.4;
        tint[i] = yellow ? 1 : 0;
        const k = r < 0.4 ? [0.012, 0.016, 0.028] : gr < 0.43 ? [0.93, 0.19, 0.012] : [1, 0.255, 0.014];
        col.set(yellow ? [1, 1, 1] : k, i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.setAttribute("tint", new THREE.BufferAttribute(tint, 1));
    return g;
}

/** Ducks are drawn this much smaller in a car, or their heads would go through its roof. On two wheels they are a little smaller, or they would hide them. */
const SMALL = 0.74, OPEN = 0.78;
const WAVES = [1, 1.6, 0.9, 1.2, 0.5];
/** One duck's springs. They only live on this screen. */
class Rig {
    squash = 0; squashV = 0; lean = 0; roll = 0; step = 0; speed = 0;
    headYaw = 0; headPitch = 0; headYawV = 0; headPitchV = 0;
    last = new THREE.Vector3(); vel = new THREE.Vector3(); dip = 0; swim = 0; dive = 0; nose = 0; air = false; seen = false; turn = 0; small = 1;
    readonly at = new THREE.Vector3(); readonly rot = new THREE.Quaternion();
}

export class DuckView {
    private readonly crowd: Crowd;
    private readonly shadowOnly: Crowd;
    private readonly outfits: Outfits; private readonly go: Going = { forward: 0, side: 0, up: 0, grounded: true };
    readonly rigs = new Map<number, Rig>();
    private readonly m = new THREE.Matrix4(); private readonly q = new THREE.Quaternion(); private readonly q2 = new THREE.Quaternion(); private readonly e = new THREE.Euler();
    private readonly v = new THREE.Vector3(); private readonly s = new THREE.Vector3(); private readonly hq = new THREE.Quaternion();
    constructor(scene: THREE.Object3D, readonly geometry: THREE.BufferGeometry, map: THREE.Texture, bump: THREE.Texture) {
        const mat = vinyl(map, bump, true);
        this.crowd = new Crowd(geometry, mat, 48, true);
        this.shadowOnly = new Crowd(geometry, { material: new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), depth: mat.depth }, 1, true);
        scene.add(this.crowd.mesh, this.shadowOnly.mesh); this.outfits = new Outfits(scene);
    }

    /** glowing is the id of the duck that E would grab, and hidden is the one whose eyes we look through. */
    show(ducks: readonly Duck[], dt: number, time: number, tick: number, glowing: number, hidden: number, hold: (id: number, m: THREE.Matrix4) => void) {
        paintTime.value = time;
        for (const d of ducks) {
            let r = this.rigs.get(d.id);
            if (!r) this.rigs.set(d.id, (r = new Rig()));
            const p = d.position; this.v.set(p.x, p.y, p.z);
            if (!r.seen || r.last.distanceTo(this.v) > 12) { r.last.copy(this.v); r.seen = true; r.vel.set(0, 0, 0); r.turn = d.yaw; }
            const real = this.s.copy(this.v).sub(r.last).divideScalar(Math.max(dt, 0.004));
            const wasY = r.vel.y; r.vel.lerp(real, 1 - Math.exp(-dt * 22)); r.last.copy(this.v);
            const flat = Math.hypot(r.vel.x, r.vel.z);
            r.speed += (flat - r.speed) * (1 - Math.exp(-dt * 10));
            // Landing squashes it, and the air stretches it
            if (r.air && d.grounded) r.squashV -= Math.min(9, Math.max(0, -wasY) * 0.42);
            r.air = !d.grounded && !d.swimming;
            const rest = d.state === WALKING && r.air ? Math.min(0.16, Math.abs(r.vel.y) * 0.011) : 0;
            r.squashV += ((rest - r.squash) * 210 - r.squashV * 15) * dt; r.squash = Math.max(-0.42, Math.min(0.4, r.squash + r.squashV * dt));
            // The head lags behind the body like a bobblehead
            let wantYaw = 0, wantPitch = d.npc ? 0 : d.pitch * 0.55;
            if (d.state === HELD) { wantYaw = Math.sin(time * 17 + d.id) * 0.5; wantPitch = Math.sin(time * 23 + d.id) * 0.3; }
            else if (d.state === RAGDOLL) { wantPitch = -0.5; wantYaw = Math.sin(time * 6 + d.id) * 0.5; }
            else if (d.dazed > 0) { wantYaw = Math.sin(time * 30) * 0.55 * (d.dazed / 42); }
            else if (d.npc && d.paused) wantYaw = Math.sin(time * 0.9 + d.id * 1.7) * 0.7;
            if (d.away) wantPitch = -0.45;
            r.headYawV += ((wantYaw - r.headYaw) * 130 - r.headYawV * 12) * dt; r.headYaw += r.headYawV * dt;
            r.headPitchV += ((wantPitch - r.headPitch) * 130 - r.headPitchV * 12 - (real.y - r.vel.y) * 0.5) * dt; r.headPitch = Math.max(-0.9, Math.min(0.9, r.headPitch + r.headPitchV * dt));
            // Ducks turn toward where they go quickly, but not at once
            let away = d.yaw - r.turn; away = Math.atan2(Math.sin(away), Math.cos(away)); r.turn += away * (1 - Math.exp(-dt * (d.npc ? 7 : 24)));

            const walking = d.state === WALKING, swims = walking && d.swimming;
            r.step += dt * (swims ? 3 + r.vel.length() * 0.9 : walking && d.grounded ? 5 + r.speed * 1.05 : 0);
            const gait = walking && d.grounded && !swims ? Math.min(1, r.speed / 5) : 0;
            let y = 0, sy = 1 + r.squash, yaw = r.turn, x = 0, pitch = 0, roll = Math.sin(r.step) * 0.17 * gait, sx = 1 / Math.sqrt(Math.max(0.3, sy));
            y += Math.abs(Math.sin(r.step)) * 0.11 * gait;
            r.lean += ((walking && !swims ? (d.sprinting ? 0.27 : Math.min(0.12, r.speed * 0.011)) : 0) - r.lean) * (1 - Math.exp(-dt * 9)); pitch -= r.lean;
            if (d.sitting || d.away) { sy *= 0.86; sx *= 1.05; }
            const pond = shown.map === MapId.City && Math.hypot(p.x - POND.x, p.z - POND.z) < POND.r - 0.6 && d.grounded && walking && p.y < 1.6;
            r.dip += ((pond ? 1 : 0) - r.dip) * (1 - Math.exp(-dt * 7)); y -= r.dip * (0.62 + Math.sin(time * 2 + d.id) * 0.05); roll += r.dip * Math.sin(time * 1.6 + d.id) * 0.05;
            // It bobs and paddles at the surface, and under it its bill points the way it swims
            r.swim += ((swims ? 1 : 0) - r.swim) * (1 - Math.exp(-dt * 8)); r.dive += ((swims && p.y < WATER_Y - 0.9 ? 1 : 0) - r.dive) * (1 - Math.exp(-dt * 6));
            r.nose += (Math.max(-1.15, Math.min(1.15, Math.atan2(r.vel.y, flat + 0.6))) * Math.min(1, r.vel.length() / 3) - r.nose) * (1 - Math.exp(-dt * 7));
            if (r.swim > 0.01) {
                const go = Math.min(1, r.vel.length() / 6);
                y += r.swim * (1 - r.dive) * Math.sin(time * 2.1 + d.id) * 0.07; roll += r.swim * (Math.sin(time * 1.6 + d.id) * 0.06 + Math.sin(r.step) * 0.13 * go); yaw += r.swim * Math.sin(r.step + 1.2) * 0.12 * go;
                pitch += r.swim * (r.dive * r.nose + (1 - r.dive) * (0.05 + go * 0.1 + Math.sin(time * 1.9 + d.id * 2) * 0.04));
            }
            if (d.state === HELD) { roll = Math.sin(time * 19 + d.id) * 0.2; pitch = Math.sin(time * 14 + d.id * 2) * 0.16; }

            // Emotes, which play the same way for everyone
            const t = (tick - d.emoteTick) / 60, long = WAVES[d.emote - 1] ?? 0;
            if (d.emote > 0 && t < long && walking) {
                const f = t / long;
                if (d.emote === 1) { yaw += f * Math.PI * 2 * (2 - f); y += Math.sin(f * Math.PI) * 0.35; }
                else if (d.emote === 2) { roll += Math.sin(t * 14) * 0.35; yaw += Math.sin(t * 7) * 0.5; y += Math.abs(Math.sin(t * 14)) * 0.22; r.headPitch = Math.sin(t * 14) * 0.3; }
                else if (d.emote === 3) { pitch += f * Math.PI * 2; y += Math.sin(f * Math.PI) * 1.5; }
                else if (d.emote === 4) { pitch -= Math.sin(f * Math.PI) * 0.35; r.headPitch = Math.sin(f * Math.PI) * 0.35; }
                else { const k = Math.sin(f * Math.PI); sy *= 1 - 0.25 * k; sx *= 1 + 0.3 * k; r.headPitch = k * 0.4; }
            }

            r.at.set(p.x + x * DRAWN, p.y + y * DRAWN, p.z);
            if (d.state === RAGDOLL) { const o = d.rotation; r.rot.set(o.x, o.y, o.z, o.w).multiply(this.q2.setFromEuler(this.e.set(0, yaw, 0))); }
            else r.rot.setFromEuler(this.e.set(pitch, yaw, roll, "YXZ"));
            // Squash and tilt from the feet and not from the middle
            const foot = this.v.set(0, -1.2, 0).applyQuaternion(this.q.setFromEuler(this.e.set(d.state === WALKING && d.emote !== 3 ? pitch : 0, yaw, d.state === WALKING ? roll : 0, "YXZ")));
            if (walking && !swims && !(d.emote === 3 && t < long)) { r.at.x -= foot.x * DRAWN; r.at.z -= foot.z * DRAWN; r.at.y += (-1.2 - foot.y * sy) * DRAWN; }
            const car = d.state === SEATED ? d.car : null;
            r.small += ((car ? (narrow(car) ? OPEN : SMALL) : 1) - r.small) * (1 - Math.exp(-dt * 14));
            if (car) {
                // It sits in its seat, looks over the hood, and leans out of a turn
                const o = car.rotation, fast = Math.min(1, flat / 20); r.roll += ((d.place ? 0 : car.turn) * fast * 0.3 - r.roll) * (1 - Math.exp(-dt * 7));
                r.rot.set(o.x, o.y, o.z, o.w).multiply(swayTurn(car, this.q2)).multiply(this.q2.setFromEuler(this.e.set(0, Math.PI, narrow(car) ? 0 : r.roll, "YXZ"))); seatOf(car, d.place, r.at); r.headYaw = Math.max(-0.7, Math.min(0.7, r.headYaw + (d.place ? Math.sin(time * 0.8 + d.id) * 0.02 : car.turn * 0.03)));
            }
            this.m.compose(r.at, r.rot, this.s.set(sx, sy, sx).multiplyScalar(DRAWN * r.small));
            hold(d.id, this.m);
            this.hq.setFromEuler(this.e.set(r.headPitch, r.headYaw, r.headYaw * 0.15, "YXZ"));
            const paint = paintOf(d.paint), color = paint?.color ?? PALETTE[d.seat % 8]!, glow = d.id === glowing ? 1 : d.holder ? 0.75 : 0;
            (d.id === hidden ? this.shadowOnly : this.crowd).add(this.m, color, glow, this.hq, paint?.pattern);
            if (!(d.hat || d.face || d.neck || d.back)) continue;
            const sin = Math.sin(r.turn), cos = Math.cos(r.turn), go = this.go; go.forward = -r.vel.x * sin - r.vel.z * cos; go.side = r.vel.x * cos - r.vel.z * sin; go.up = r.vel.y; go.grounded = d.grounded || d.swimming;
            this.outfits.show(d.id, d, this.m, this.hq, go, dt, time, d.id === hidden);
        }
        this.outfits.finish(); this.crowd.finish(); this.shadowOnly.finish();
    }
    /** Where a duck's head is drawn, for the light ribbon and the name tag. */
    headOf(id: number, out: THREE.Vector3): boolean { const r = this.rigs.get(id); if (!r) return false; out.set(0, (NECK + 0.5) * DRAWN, 0).applyQuaternion(r.rot).add(r.at); return true; }
}

import * as THREE from "three";
import type { Duck } from "../match/duck.js";
import { CHARGE_TICKS } from "../match/tuning.js";
import { SKY_GLSL, SUN } from "./art/sky.js";
import { Particles, Ribbons, rnd } from "./particles.js";

const HOLDERS = 8, SPARKS = 34, CRUMBS = 16;
export const CYAN = new THREE.Color("#7DD3FC");
const UP = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1);

interface Hold { scale: number; speed: number; bend: THREE.Vector3; bendV: THREE.Vector3; full: boolean; pulse: number; seen: boolean; spin: number; last: THREE.Vector3 }
interface Streak { at: THREE.Vector3; v: THREE.Vector3; points: THREE.Vector3[]; age: number; wide: number; lost: number }
/** Something that can be held or thrown, as it is drawn. */
export interface Loose { x: number; y: number; z: number; r: number }

/** The bubble, the ring, the sparks, the ribbon of light and the crumbs around whatever is held, and the streak behind what is thrown. */
export class Telekinesis {
    private readonly holds = new Map<number, Hold>();
    private readonly streaks: Streak[] = [];
    private readonly bubbles: THREE.InstancedMesh; private readonly info: THREE.InstancedBufferAttribute; private readonly rings: THREE.InstancedMesh; private readonly sparks: THREE.InstancedMesh; private readonly crumbs: THREE.InstancedMesh;
    private readonly time = { value: 0 };
    private readonly m = new THREE.Matrix4(); private readonly q = new THREE.Quaternion(); private readonly q2 = new THREE.Quaternion(); private readonly p = new THREE.Vector3(); private readonly s = new THREE.Vector3(); private readonly e = new THREE.Euler(); private readonly a = new THREE.Vector3(); private readonly b = new THREE.Vector3();
    constructor(scene: THREE.Object3D, private readonly ribbons: Ribbons, private readonly glow: Particles, private readonly drops: Particles) {
        const bg = new THREE.SphereGeometry(1, 40, 28); this.info = new THREE.InstancedBufferAttribute(new Float32Array(HOLDERS * 2), 2); bg.setAttribute("aInfo", this.info);
        const bm = new THREE.ShaderMaterial({
            uniforms: { uTime: this.time, uSun: { value: SUN } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
            vertexShader: `attribute vec2 aInfo; uniform float uTime; varying vec3 vN, vW; varying vec2 vInfo;
                void main(){ vInfo = aInfo; vec3 n = position; float w = sin(n.x*4.0 + uTime*3.1) * sin(n.y*3.0 - uTime*2.3) + sin(n.z*5.0 + uTime*2.7)*0.6; vec3 p = position*(1.0 + w*(0.018 + aInfo.x*0.014));
                    vec4 c = modelMatrix*instanceMatrix*vec4(p,1.0); vW = c.xyz; vN = normalize(mat3(instanceMatrix)*n); gl_Position = projectionMatrix*viewMatrix*c; }`,
            fragmentShader: `uniform float uTime; uniform vec3 uSun; varying vec3 vN, vW; varying vec2 vInfo; ${SKY_GLSL}
                void main(){ vec3 v = normalize(cameraPosition - vW), n = normalize(vN); if (dot(n,v) < 0.0) n = -n; float f = pow(1.0 - clamp(dot(n,v),0.0,1.0), 2.6);
                    vec3 r = reflect(-v, n); vec3 sky = r.y > 0.0 ? skyBase(r, uSun) : mix(vec3(0.6,0.85,0.95), vec3(0.55,0.72,0.55), min(1.0,-r.y*2.0));
                    vec3 film = 0.5 + 0.5*cos(6.283*(f*1.7 + n.y*0.45 + uTime*0.12) + vec3(0.0, 2.1, 4.2));
                    vec3 c = mix(vec3(0.20,0.66,1.0), sky, 0.45) + film*vec3(0.30,0.20,0.30)*f; float shine = smoothstep(0.985, 0.998, dot(r, uSun)) + 0.55*smoothstep(0.93,0.99,dot(n, normalize(vec3(-0.45,0.75,0.3)+v*0.6)));
                    c += shine; float a = clamp(0.035 + f*0.74 + shine*0.7 + vInfo.x*0.05*(0.5+0.5*sin(uTime*30.0)) + vInfo.y*0.26, 0.0, 0.9);
                    c = mix(c, vec3(0.85,0.98,1.0), vInfo.y*0.6); gl_FragColor = vec4(c, a);
                    #include <tonemapping_fragment>
                    #include <colorspace_fragment>
                }`,
        });
        const make = (g: THREE.BufferGeometry, m: THREE.Material, n: number, order: number) => { const x = new THREE.InstancedMesh(g, m, n); x.frustumCulled = false; x.count = 0; x.renderOrder = order; x.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(x); return x; };
        this.bubbles = make(bg, bm, HOLDERS, 9);
        const light = (c: string, o: number) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, toneMapped: false });
        const ring = new THREE.TorusGeometry(1, 0.011, 6, 80); this.rings = make(ring, light("#9be4ff", 0.95), HOLDERS * 2, 8);
        this.sparks = make(new THREE.IcosahedronGeometry(1, 1), light("#c8f3ff", 1), HOLDERS * SPARKS, 8);
        this.crumbs = make(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: 0.6 }), HOLDERS * CRUMBS, 0);
        const hue = new THREE.InstancedBufferAttribute(new Float32Array(HOLDERS * CRUMBS * 3), 3), c = ["#dfe6ea", "#ff9cc6", "#ffffff", "#b9c6cf", "#a4e04a"].map((h) => new THREE.Color(h));
        for (let i = 0; i < HOLDERS * CRUMBS; i++) c[i % 5]!.toArray(hue.array as Float32Array, i * 3); this.crumbs.instanceColor = hue;
    }

    /** things lists everything loose, to follow what was thrown. */
    show(ducks: readonly Duck[], radius: (d: Duck) => number, where: (d: Duck, out: THREE.Vector3) => void, head: (d: Duck, out: THREE.Vector3) => void, things: () => Loose[], eye: THREE.Vector3, dt: number, t: number) {
        this.time.value = t;
        let n = 0, sparks = 0, crumbs = 0, rings = 0;
        for (const h of this.holds.values()) h.seen = false;
        for (const d of ducks) {
            if (d.npc || !d.hold || n >= HOLDERS) continue;
            where(d, this.p); const r = radius(d) * 1.12 + 0.18, part = Math.min(1, d.charge / CHARGE_TICKS);
            let h = this.holds.get(d.id);
            if (!h) { this.holds.set(d.id, (h = { scale: 0.2, speed: 0, bend: new THREE.Vector3(), bendV: new THREE.Vector3(), full: false, pulse: 0, seen: true, spin: 0, last: this.p.clone() })); head(d, this.a); h.bend.copy(this.a).lerp(this.p, 0.5); }
            h.seen = true; h.speed += ((1 - h.scale) * 190 - h.speed * 13) * dt; h.scale += h.speed * dt; h.last.copy(this.p);
            if (part >= 1 && !h.full) { h.full = true; h.pulse = 1; h.speed += 3.6; this.burst(this.p, r, 26, 7); } else if (part < 1) h.full = false;
            h.pulse = Math.max(0, h.pulse - dt * 2.6); h.spin += dt * (1.6 + part * part * 13);
            const z = r * h.scale;
            this.info.setXY(n, part, h.pulse); this.bubbles.setMatrixAt(n++, this.m.compose(this.p, this.q.identity(), this.s.setScalar(z)));
            // Two rings that tighten as it charges
            const wide = z * (1.34 - part * 0.24) + h.pulse * r * 0.5;
            for (const k of [0, 1]) { this.q.setFromEuler(this.e.set(Math.PI / 2 + (k ? 0.5 : -0.28) + Math.sin(t * 0.9 + k) * 0.12, Math.sin(t * 0.7 + k * 2) * 0.2, 0)); this.q.premultiply(this.q2.setFromAxisAngle(UP, h.spin * (k ? -0.6 : 1))); this.rings.setMatrixAt(rings++, this.m.compose(this.p, this.q, this.s.setScalar(wide * (k ? 0.93 : 1)))); }
            for (let i = 0; i < SPARKS; i++) {
                const a = i * 2.399 + h.spin * (1 + (i % 3) * 0.35), y = Math.sin(i * 1.7 + t * (1 + part * 3)) * 0.75, o = Math.sqrt(1 - y * y * 0.8) * wide * (0.96 + (i % 5) * 0.045);
                this.a.set(this.p.x + Math.sin(a) * o, this.p.y + y * z, this.p.z + Math.cos(a) * o); this.sparks.setMatrixAt(sparks++, this.m.compose(this.a, this.q.identity(), this.s.setScalar((0.014 + (i % 4) * 0.007) * (1 + part * 0.5) * Math.min(1.4, 0.7 + r * 0.2))));
            }
            // Pebbles, petals and paper that float up off the ground
            const low = Math.max(0.05, this.p.y - 8);
            for (let i = 0; i < CRUMBS; i++) {
                const f = (t * (0.13 + part * 0.25) + i * 0.618) % 1, a = i * 2.4 + t * 0.5, o = r * (0.55 + (i % 4) * 0.24) * (1.15 - f * 0.5);
                this.a.set(this.p.x + Math.sin(a) * o, low + (this.p.y - r * 0.8 - low) * f, this.p.z + Math.cos(a) * o); const k = Math.sin(f * Math.PI) * (0.035 + (i % 3) * 0.022), flat = i % 5 === 1 || i % 5 === 2;
                this.crumbs.setMatrixAt(crumbs++, this.m.compose(this.a, this.q.setFromEuler(this.e.set(t * 1.3 + i, t + i * 2, i)), this.s.set(k * (flat ? 1.8 : 1), k * (flat ? 0.15 : 1), k * (flat ? 1.4 : 1))));
            }
            // The ribbon from its head. The middle lags behind, so it bends when the thing does
            head(d, this.a); this.b.copy(this.a).lerp(this.p, 0.5); this.b.y += 0.35 + this.a.distanceTo(this.p) * 0.05;
            this.s.copy(this.b).sub(h.bend).multiplyScalar(55).addScaledVector(h.bendV, -8); h.bendV.addScaledVector(this.s, dt); h.bend.addScaledVector(h.bendV, dt);
            if (h.bend.distanceTo(this.b) > 14) { h.bend.copy(this.b); h.bendV.set(0, 0, 0); }
            const line: THREE.Vector3[] = [], end = this.b.copy(this.p).addScaledVector(this.s.copy(this.p).sub(h.bend).normalize(), -z * 0.96);
            for (let i = 0; i <= 18; i++) { const f = i / 18, g = 1 - f; line.push(new THREE.Vector3().addScaledVector(this.a, g * g).addScaledVector(h.bend, 2 * g * f).addScaledVector(end, f * f)); }
            this.ribbons.strip(line, eye, (f) => 0.04 + f * 0.17 + part * 0.06, (f) => Math.min(1, f * 6) * (0.8 + part * 0.2));
        }
        for (const [id, h] of this.holds) if (!h.seen) this.holds.delete(id);
        for (const [x, c] of [[this.bubbles, n], [this.rings, rings], [this.sparks, sparks], [this.crumbs, crumbs]] as const) { x.count = c; x.visible = c > 0; x.instanceMatrix.needsUpdate = true; }
        this.info.needsUpdate = true;
        this.follow(things, eye, dt);
    }
    /** The bubble bursts into drops, and a streak follows what flies out of it. */
    release(at: THREE.Vector3, thrown: boolean, charge: number) {
        let r = 1.2; for (const h of this.holds.values()) if (h.last.distanceTo(at) < 4) { at = h.last; r = h.scale * 1.3; }
        for (let i = 0; i < (thrown ? 46 : 26); i++) { this.a.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(); this.drops.add({ at: this.p.copy(at).addScaledVector(this.a, r), v: this.a.multiplyScalar(2 + rnd() * 5), color: CYAN, size: 0.05 + rnd() * 0.12, grow: -0.3, life: 0.45 + rnd() * 0.5, drag: 2, fall: 13, alpha: 0.95 }); }
        if (thrown) { this.streaks.push({ at: at.clone(), v: new THREE.Vector3(), points: [at.clone()], age: 0, wide: 0.5 + charge * 0.7, lost: 0 }); this.burst(at, r, 16, 9); }
    }
    burst(at: THREE.Vector3, r: number, n: number, speed: number) { for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; this.a.set(Math.sin(a), (rnd() - 0.5) * 0.3, Math.cos(a)); this.glow.add({ at: this.b.copy(at).addScaledVector(this.a, r), v: this.a.multiplyScalar(speed * (0.8 + rnd() * 0.4)), color: CYAN, size: 0.3 + rnd() * 0.2, grow: 0, life: 0.45, drag: 5, fall: 0, alpha: 0.9 }); } }
    private follow(things: () => Loose[], eye: THREE.Vector3, dt: number) {
        if (!this.streaks.length) return;
        const all = things();
        for (const s of this.streaks) {
            s.age += dt; this.a.copy(s.at).addScaledVector(s.v, dt);
            let best: Loose | null = null, d = s.points.length < 3 ? 64 : 16 + s.v.length() * 0.3; for (const x of all) { const k = (x.x - this.a.x) ** 2 + (x.y - this.a.y) ** 2 + (x.z - this.a.z) ** 2; if (k < d) { d = k; best = x; } }
            if (best && s.lost === 0) { this.b.set(best.x, best.y, best.z); s.v.copy(this.b).sub(s.at).divideScalar(Math.max(dt, 0.004)); s.at.copy(this.b); s.points.unshift(this.b.clone()); if (s.v.length() < 9 && s.age > 0.15) s.lost = 0.001; } else s.lost += dt;
            if (s.lost > 0) s.lost += dt;
            while (s.points.length > 22 || (s.lost > 0 && s.points.length > 1 && s.points.length > 22 - s.lost * 70)) s.points.pop();
            this.ribbons.strip(s.points, eye, (f) => s.wide * (1 - f) * 0.62 + 0.02, (f) => (1 - f) * (1 - f) * 0.6 * Math.min(1, s.age * 12), 0);
        }
        for (let i = this.streaks.length - 1; i >= 0; i--) if (this.streaks[i]!.lost > 0.4 || this.streaks[i]!.age > 4) this.streaks.splice(i, 1);
        void ONE;
    }
}

import * as THREE from "three";
import { type Particles, type Ribbons, rnd, Shape } from "./particles.js";

const C = (...h: string[]) => h.map((x) => new THREE.Color(x));
const PARTY = C("#ff4d5e", "#ff9a2e", "#ffdc3d", "#5fd35a", "#3fa9ff", "#a566ff", "#ff7ac8"), HEARTS = C("#ff3f6e", "#ff6f9a", "#ff2f57"), DOWN = C("#ffffff", "#f4f1e6", "#ffe9a8"), DUSTY = C("#ffd84d", "#9fe3ff", "#ffb3ef", "#fff3b0"), NOTES = C("#3da64a", "#48b457"), WHITE = C("#ffffff");
const pick = <T>(l: readonly T[]): T => l[Math.floor(rnd() * l.length)]!;
type At = { x: number; y: number; z: number };
/** How long a rainbow stays behind a duck. */
const LASTS = 0.85;

/** What the trails and knockouts of the shop look like: in the match, and in the shop's preview. */
export class Flair {
    private readonly a = new THREE.Vector3(); private readonly v = new THREE.Vector3(); private now = 0;
    private readonly paths = new Map<number, { at: THREE.Vector3; born: number }[]>();
    constructor(private readonly shapes: Particles, private readonly fire: Particles, private readonly glow: Particles, private readonly ribbons: Ribbons) {}
    private one(shape: Shape, at: At, v: THREE.Vector3, color: THREE.Color, size: number, life: number, drag: number, fall: number, delay = 0) { this.shapes.add({ at: this.a.set(at.x, at.y, at.z), v, color, size, grow: 0, life, drag, fall, alpha: 1, shape }, delay); }
    private any(speed: number, up = 0): THREE.Vector3 { return this.v.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(speed * (0.35 + rnd() * 0.65)).setY(this.v.y + up); }

    /** One step of a trail, about 14 times a second while the duck moves. at is the middle of the duck. */
    trail(item: number, at: At, speed: At) {
        const s = Math.hypot(speed.x, speed.y, speed.z); if (s < 2.5) return;
        const spot = { x: at.x - (speed.x / s) * 0.6 + (rnd() - 0.5) * 0.7, y: at.y - 0.35 + (rnd() - 0.5) * 0.6, z: at.z - (speed.z / s) * 0.6 + (rnd() - 0.5) * 0.7 };
        switch (item) {
            case 100: this.one(Shape.Soap, spot, this.any(0.7, 0.5), pick(WHITE), 0.16 + rnd() * 0.3, 1.4 + rnd() * 1.2, 1, -0.7); break;
            case 101: if (rnd() < 0.7) this.one(Shape.Feather, spot, this.any(1.6, 1), pick(DOWN), 0.34 + rnd() * 0.2, 1.8 + rnd(), 2.2, 1.1); break;
            case 102: if (rnd() < 0.75) this.one(Shape.Heart, spot, this.any(0.8, 0.9), pick(HEARTS), 0.2 + rnd() * 0.22, 1.2 + rnd() * 0.6, 1.2, -0.8); break;
            case 103: for (let i = 0; i < 2; i++) this.one(Shape.Star, { ...spot, y: spot.y + (rnd() - 0.5) * 0.7 }, this.any(1.1, 0.3), pick(DUSTY), 0.1 + rnd() * 0.2, 0.8 + rnd() * 0.7, 1.4, 1.2); break;
            case 104: for (let i = 0; i < 2; i++) this.fire.add({ at: this.a.set(spot.x, spot.y - 0.2, spot.z), v: this.any(1, 0.8), color: WHITE[0]!, size: 0.55 + rnd() * 0.5, grow: 0.3, life: 0.4 + rnd() * 0.4, drag: 1.4, fall: -4, alpha: 0.95 }, i * 0.035); break;
            case 106: if (rnd() < 0.6) this.one(Shape.Bill, spot, this.any(1.8, 1.4), pick(NOTES), 0.42, 1.8 + rnd(), 2.2, 1.6); break;
        }
    }
    /** Draws the rainbows. Between begin and end of the ribbons, once a frame. */
    path(id: number, at: At, eye: THREE.Vector3) {
        let p = this.paths.get(id); if (!p) this.paths.set(id, (p = []));
        const last = p[p.length - 1], here = this.a.set(at.x, at.y - 0.2, at.z), gap = last ? last.at.distanceTo(here) : 1;
        if (gap > 12) p.length = 0;
        if (gap > 0.3) p.push({ at: here.clone(), born: this.now });
        while (p.length && this.now - p[0]!.born > LASTS) p.shift();
        if (p.length < 2) return;
        const points = [...p.map((x) => x.at), here.clone()], n = points.length - 1;
        // See-through close to the eye, so that it never covers the view of its own duck
        this.ribbons.strip(points, eye, (f) => 0.16 + f * 0.24, (f) => Math.min(1, f * 2.5) * 0.9 * Math.max(0, Math.min(1, points[Math.round(f * n)]!.distanceTo(eye) - 1.2)), 2);
    }
    /** What goes off where somebody is obliterated. */
    burst(item: number, at: At) {
        switch (item) {
            case 120: for (let i = 0; i < 90; i++) this.one(Shape.Confetti, at, this.any(13, 4), pick(PARTY), 0.16 + rnd() * 0.14, 1.8 + rnd() * 1.4, 2.4, 3.4); break;
            case 121: for (let i = 0; i < 60; i++) this.one(Shape.Feather, at, this.any(10, 2.5), pick(DOWN), 0.4 + rnd() * 0.4, 2 + rnd() * 1.6, 2.8, 1.2); break;
            case 122: for (let i = 0; i < 44; i++) this.one(Shape.Heart, at, this.any(9, 1.5), pick(HEARTS), 0.28 + rnd() * 0.5, 1.3 + rnd() * 1.1, 2.6, -1.4); break;
            case 123: for (let b = 0; b < 4; b++) {
                const c = PARTY[(b * 2 + Math.floor(rnd() * 2)) % PARTY.length]!, spot = { x: at.x + (b ? (rnd() - 0.5) * 6 : 0), y: at.y + b * 1.3, z: at.z + (b ? (rnd() - 0.5) * 6 : 0) };
                for (let i = 0; i < 46; i++) { this.v.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(9 + rnd() * 2); const star = i % 2; if (star) this.one(Shape.Star, spot, this.v, c, 0.24, 1.1 + rnd() * 0.3, 2.2, 3, b * 0.22); else this.glow.add({ at: this.a.set(spot.x, spot.y, spot.z), v: this.v, color: c, size: 0.7, grow: -0.5, life: 1 + rnd() * 0.3, drag: 2.2, fall: 3, alpha: 1 }, b * 0.22); }
            } break;
            case 124: for (let i = 0; i < 60; i++) this.one(Shape.Bill, at, this.any(11, 5), pick(NOTES), 0.5 + rnd() * 0.25, 2.2 + rnd() * 1.6, 2.4, 2.6); break;
        }
    }
    tick(t: number) { this.now = t; for (const [id, p] of this.paths) if (!p.length || t - p[p.length - 1]!.born > 3) this.paths.delete(id); }
}

import * as THREE from "three";
import { Style } from "../match/city.js";
import type { Car } from "../match/car.js";
import type { Duck } from "../match/duck.js";
import { hooks } from "../match/hooks.js";
import { Pane } from "../match/glass.js";
import { DUCK_HEIGHT, KO_SPEED, LAB, RAGDOLL, WATER_Y } from "../match/tuning.js";
import { lookOf } from "./art/buildings.js";
import { bedAt } from "./art/land.js";
import type { Audio } from "./audio.js";
import { rayTo, type Feel, type Solid } from "./feel.js";
import { Flair } from "./flair.js";
import { Bit, Debris, Look, Particles, Ribbons, rnd, Shape } from "./particles.js";
import { CYAN, Telekinesis } from "./telekinesis.js";

type At = { x: number; y: number; z: number };
/** What comes out of the lab's walls. */
const CONCRETE = ["#dbe5ec", "#c9d4db", "#eef4f7", "#aebcc6"].map((c) => new THREE.Color(c));
/** What the effects ask the HUD for. */
export interface Words { bonk(ko: boolean, at: THREE.Vector3): void; feed(by: string, victim: string, ko: boolean): void; reset(by: string): void; mark(ko: boolean): void; flash(): void; paid(amount: number, at: THREE.Vector3): void }

/** How far below its middle a duck's dust comes up. */
const FEET = DUCK_HEIGHT / 2 - 0.1;
const C = (h: string) => new THREE.Color(h);
const DUST = [C("#f3f7fa"), C("#ffffff"), C("#e4ecf1")], GLASS = [C("#bfeafb"), C("#dff6ff"), C("#9fdcf6")], WHITE = [C("#ffffff"), C("#dfe7ec"), C("#c9d5dd")], WOOD = [C("#d99a55"), C("#b87a3c"), C("#f0c890")], GREEN = [C("#5db81e"), C("#8fdb2f"), C("#3f8f14")], WATER = [C("#9be8f5"), C("#dffaff"), C("#5cc8f0")], GOLD = [C("#ffe38a"), C("#ffffff")], SMOKE = [C("#2c2a2b"), C("#3b3836"), C("#4d4946")], EMBER = [C("#ffb347"), C("#ff7a1f")], SOOT = [C("#2b2623"), C("#3d3530"), C("#5a4a3e")];
/** Where things come off a ride, by Car.look(): its back tires, its exhausts with the size of their flames, and what smokes once it's a wreck. */
interface Ends { tires: readonly number[]; low: number; axle: number; pipes: readonly number[]; pipe: number; end: number; fire: number; hot: readonly [number, number] }
const CAR: Ends = { tires: [-0.8, 0.8], low: -0.65, axle: -1.35, pipes: [-0.2, 0.2], pipe: -0.45, end: -2.2, fire: 0.55, hot: [0.35, 1.3] };
const ENDS: readonly Ends[] = [CAR, CAR, CAR, CAR,
    { tires: [-0.95, 0.95], low: -1.25, axle: -2.2, pipes: [-0.6, 0.6], pipe: -0.95, end: -3.95, fire: 0.8, hot: [-0.1, -3.7] },
    { tires: [0], low: -0.6, axle: -0.58, pipes: [-0.2], pipe: -0.38, end: -1, fire: 0.3, hot: [-0.1, -0.5] },
    { tires: [0], low: -0.52, axle: -0.57, pipes: [], pipe: -0.3, end: -0.8, fire: 0, hot: [0, 0] }];
const SOAP = [C("#ffffff"), C("#c8f4ff"), C("#e6ffd0"), C("#ffe3f4")];
const WHITE_SMOKE = [C("#ffffff"), C("#eef4f8"), C("#dfe9ef")];
const spot = new THREE.Vector3(), DOWN = new THREE.Vector3(0, -1, 0);
const pick = <T>(l: readonly T[]): T => l[Math.floor(rnd() * l.length)]!;

/** Everything the match's events show and play on this screen. */
export class Effects {
    readonly ribbons: Ribbons; readonly tele: Telekinesis; readonly flair: Flair;
    private readonly dust: Particles; private readonly glow: Particles; private readonly drops: Particles; private readonly stars: Particles; private readonly bubbles: Particles; private readonly fire: Particles; private readonly shapes: Particles; readonly debris: Debris;
    /** Places where something crashed and still burns, and until when. */
    private sites: { at: THREE.Vector3; wide: number; until: number; due: number }[] = []; private now = 0;
    private readonly a = new THREE.Vector3(); private readonly v = new THREE.Vector3();
    private readonly eye = new THREE.Vector3(); private readonly turn = new THREE.Quaternion();
    private heldBefore = false; private stepped = 0;
    /** How much small debris the quality setting allows. */
    budget = 1;
    constructor(scene: THREE.Object3D, glass: THREE.Material, private readonly feel: Feel, private readonly audio: Audio, private readonly words: Words, private readonly seedOf: (id: number) => number, private readonly nameOf: (id: number) => string, private readonly me: () => Duck | undefined, private readonly duckOf: (id: number) => Duck | undefined, private readonly earn: (amount: number) => void, private readonly heard: (what: "chip" | "window" | "skylight" | "crack" | "dent") => void = () => {}) {
        this.dust = new Particles(scene, 1400, Look.Dust); this.glow = new Particles(scene, 700, Look.Spark); this.drops = new Particles(scene, 900, Look.Drop); this.stars = new Particles(scene, 700, Look.Star); this.bubbles = new Particles(scene, 500, Look.Bubble); this.fire = new Particles(scene, 1100, Look.Fire); this.shapes = new Particles(scene, 900, Look.Shape);
        this.debris = new Debris(scene, 620, glass); this.ribbons = new Ribbons(scene); this.tele = new Telekinesis(scene, this.ribbons, this.glow, this.drops); this.flair = new Flair(this.shapes, this.fire, this.glow, this.ribbons);
        this.listen();
    }
    private near(at: At) { return Math.hypot(at.x - this.eye.x, at.y - this.eye.y, at.z - this.eye.z); }
    private puff(at: At, n: number, wide: number, speed: number, size: number, life: number, up = 0.5, colors: readonly THREE.Color[] = DUST, alpha = 0.85) {
        for (let i = 0; i < n * Math.min(1, this.budget + 0.25); i++) { this.v.set(rnd() - 0.5, (rnd() - 0.3) * up, rnd() - 0.5).normalize(); this.dust.add({ at: this.a.set(at.x, at.y, at.z).addScaledVector(this.v, wide * rnd()), v: this.v.multiplyScalar(speed * (0.4 + rnd() * 0.8)), color: pick(colors), size: size * (0.6 + rnd() * 0.8), grow: 1.3, life: life * (0.6 + rnd() * 0.7), drag: 3.2, fall: -0.35, alpha }, rnd() * 0.05); }
    }
    /** Dust that rolls out along the ground. */
    private roll(at: At, wide: number, n: number, speed: number, size: number, life: number) {
        for (let i = 0; i < n * Math.min(1, this.budget + 0.25); i++) { const a = rnd() * 6.283, s = speed * (0.5 + rnd() * 0.8); this.dust.add({ at: this.a.set(at.x + Math.sin(a) * wide * (0.4 + rnd() * 0.6), Math.max(0, bedAt(at.x, at.z)) + 0.5 + rnd() * size * 0.3, at.z + Math.cos(a) * wide * (0.4 + rnd() * 0.6)), v: this.v.set(Math.sin(a) * s, 0.5 + rnd() * 1.6, Math.cos(a) * s), color: pick(DUST), size: size * (0.6 + rnd() * 0.9), grow: 1.5, life: life * (0.6 + rnd() * 0.7), drag: 1.9, fall: -0.15, alpha: 0.8 }, rnd() * 0.12); }
    }
    /** One flame of something that burns, and one puff of the smoke above it. */
    flame(at: At, size: number, speed: At) { this.fire.add({ at: this.a.set(at.x, at.y, at.z), v: this.v.set(speed.x + (rnd() - 0.5) * 2, speed.y + rnd() * 2, speed.z + (rnd() - 0.5) * 2), color: WHITE[0]!, size, grow: 0.5, life: 0.45 + rnd() * 0.5, drag: 1.2, fall: -7, alpha: 0.95 }); }
    smoke(at: At, size: number, speed: At) { this.dust.add({ at: this.a.set(at.x, at.y, at.z), v: this.v.set(speed.x + (rnd() - 0.5) * 1.5, speed.y + 1 + rnd(), speed.z + (rnd() - 0.5) * 1.5), color: pick(SMOKE), size: size * (0.7 + rnd() * 0.6), grow: 2.2, life: 2.2 + rnd() * 2, drag: 1.1, fall: -1.1, alpha: 0.72 }); }
    private blaze(at: At, n: number, wide: number, speed: number, size: number, life: number) {
        for (let i = 0; i < n * Math.min(1, this.budget + 0.25); i++) { this.v.set(rnd() - 0.5, rnd() * 0.9 - 0.25, rnd() - 0.5).normalize(); this.fire.add({ at: this.a.set(at.x, at.y, at.z).addScaledVector(this.v, wide * rnd()), v: this.v.multiplyScalar(speed * (0.3 + rnd() * 0.9)), color: WHITE[0]!, size: size * (0.6 + rnd() * 0.8), grow: 1.1, life: life * (0.6 + rnd() * 0.8), drag: 2.6, fall: -6, alpha: 1 }, rnd() * 0.09); }
    }
    private embers(at: At, n: number, speed: number) { for (let i = 0; i < n * this.budget; i++) { this.v.set(rnd() - 0.5, rnd() - 0.15, rnd() - 0.5).normalize(); this.glow.add({ at: this.a.set(at.x, at.y, at.z), v: this.v.multiplyScalar(speed * (0.3 + rnd())), color: pick(EMBER), size: 0.25 + rnd() * 0.45, grow: 0, life: 0.8 + rnd() * 1.3, drag: 0.8, fall: 9, alpha: 1 }); } }
    private glitter(at: At, wide: number, n: number, life = 1.6, colors: readonly THREE.Color[] = [C("#ffffff"), C("#c8f0ff")]) { for (let i = 0; i < n * this.budget; i++) this.stars.add({ at: this.a.set(at.x + (rnd() - 0.5) * wide * 2, at.y + (rnd() - 0.5) * wide * 1.6, at.z + (rnd() - 0.5) * wide * 2), v: this.v.set((rnd() - 0.5) * 5, rnd() * 3, (rnd() - 0.5) * 5), color: pick(colors), size: 0.25 + rnd() * 0.5, grow: 0, life: life * (0.5 + rnd() * 0.8), drag: 0.6, fall: 7, alpha: 1 }, rnd() * 0.25); }
    private drip(at: At, n: number, speed: number, size: number, up: number) { for (let i = 0; i < n; i++) { const a = rnd() * 6.283, s = speed * rnd(); this.drops.add({ at: this.a.set(at.x + Math.sin(a) * 0.5, at.y, at.z + Math.cos(a) * 0.5), v: this.v.set(Math.sin(a) * s, up * (0.4 + rnd() * 0.7), Math.cos(a) * s), color: pick(WATER), size: size * (0.5 + rnd()), grow: -0.2, life: 0.7 + rnd() * 0.6, drag: 0.5, fall: 20, alpha: 0.9 }); } }
    private bubble(at: At, n: number, wide: number, speed: number) { for (let i = 0; i < n; i++) { this.v.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(); this.bubbles.add({ at: this.a.set(at.x, at.y, at.z).addScaledVector(this.v, wide * rnd()), v: this.v.multiplyScalar(speed * rnd()), color: WHITE[0]!, size: 0.05 + rnd() * rnd() * 0.2, grow: 0.3, life: 1.2 + rnd() * 2, drag: 2.2, fall: -1.6 - rnd() * 1.6, alpha: 0.9 }); } }
    private bits(kind: Bit, n: number, at: At, wide: number, way: At, speed: number, size: number, colors: readonly THREE.Color[]) {
        for (let i = 0; i < n; i++) {
            // Flat across the wall it came from, and outward from the middle. Some of it flies back at the thrower
            this.v.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(); const along = this.v.x * way.x + this.v.y * way.y + this.v.z * way.z; this.v.x -= along * way.x * 0.8; this.v.y -= along * way.y * 0.8; this.v.z -= along * way.z * 0.8;
            const d = Math.sqrt(rnd()) * wide, push = speed * (1.25 - d / wide) * (0.25 + rnd() * 0.75), back = rnd() < 0.42 ? -0.32 : 0.55; this.a.set(at.x + this.v.x * d, Math.max(0.3, at.y + this.v.y * d), at.z + this.v.z * d);
            this.v.multiplyScalar(speed * 0.3 * (0.4 + rnd())); this.v.x += way.x * push * back; this.v.y += way.y * push * back + 2 + rnd() * 5; this.v.z += way.z * push * back;
            this.debris.add(kind, this.a, this.v, size * (0.55 + rnd() * 0.9), pick(colors), rnd);
        }
    }

    private listen() {
        const { feel, audio, words } = this, h = hooks as { -readonly [K in keyof typeof hooks]: (typeof hooks)[K] };
        h.grab = (at, mine) => { audio.play("grab", mine ? {} : { at }); for (let i = 0; i < 14; i++) { this.v.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(); this.glow.add({ at: this.a.set(at.x, at.y, at.z).addScaledVector(this.v, 2.2), v: this.v.multiplyScalar(-6), color: CYAN, size: 0.22, grow: 0, life: 0.35, drag: 1, fall: 0, alpha: 0.9 }); } };
        h.drop = (at, mine) => { audio.play("drop", mine ? {} : { at }); this.tele.release(this.a.set(at.x, at.y, at.z).clone(), false, 0); };
        h.throwAway = (at, mine, npc, charge) => {
            audio.play("throw", { ...(mine ? {} : { at }), volume: 0.6 + charge * 0.5, rate: 0.9 + charge * 0.2 });
            if (npc) audio.play(rnd() < 0.5 ? "scream" : "scream2", { at });
            this.tele.release(new THREE.Vector3(at.x, at.y, at.z), true, charge);
            if (mine) { feel.hit(0.02 + charge * 0.04); feel.fov(5); }
        };
        h.jump = (at, mine) => { audio.play("jump", mine ? {} : { at }); this.puff({ x: at.x, y: at.y - FEET, z: at.z }, 4, 0.5, 2, 0.4, 0.45, 0.2, DUST, 0.5); };
        h.launch = (at, mine, charge) => {
            audio.play("jump", { ...(mine ? {} : { at }), rate: 0.75, volume: 1.2 }); const foot = { x: at.x, y: at.y - FEET, z: at.z };
            this.puff(foot, 6 + charge * 12, 0.8, 5 + charge * 6, 0.7, 0.8, 0.25); this.tele.burst(new THREE.Vector3(foot.x, foot.y + 0.1, foot.z), 0.9, 14 + Math.round(charge * 22), 6 + charge * 9);
            if (mine) { feel.fov(8 * (0.4 + charge * 0.6)); feel.hit(0.05 + charge * 0.12); }
        };
        h.land = (at, speed, mine) => { if (speed < 11) return; audio.play("land", { ...(mine ? {} : { at }), volume: Math.min(1.3, speed / 22) }); this.roll(at, 0.8, Math.min(16, speed * 0.5), 3 + speed * 0.12, 0.7, 0.7); if (mine && speed > 18) feel.hit(Math.min(0.4, speed * 0.012)); };
        h.impact = (at, speed, mass) => { const d = this.near(at); if (d > 130) return; audio.play("impact", { at, volume: Math.min(1.3, speed / 35), rate: 1.25 - Math.min(0.5, mass * 0.08) }); if (speed > 9) this.puff(at, Math.min(14, speed * 0.28), 0.4, 2 + speed * 0.07, 0.5 + mass * 0.08, 0.7); };
        h.crack = (at, speed, style) => {
            if (style === LAB) this.heard("crack"); audio.play(style === LAB ? "impact" : "glass", { at }); this.puff(at, 10, 1.6, 4, 1, 1);
            const look = lookOf({ style, seed: 1 }); this.bits(style === Style.Glass || style === Style.Dome ? Bit.Shard : Bit.Tile, Math.round(16 * this.budget), at, 2.6, { x: 0, y: 0, z: 0 }, speed * 0.16, 0.22, style === Style.Glass || style === Style.Dome ? GLASS : [look.wall, ...WHITE]);
            feel.hit(0.12 * Math.max(0, 1 - this.near(at) / 40));
        };
        h.smash = (id, at, way, speed, radius, style) => {
            const d = this.near(at), b = this.budget * (d > 120 ? 0.4 : 1), big = (radius - 4) / 5, look = lookOf({ style, seed: this.seedOf(id) }), wall = [look.wall, look.wall, look.wall.clone().multiplyScalar(0.85), WHITE[1]!], n = (k: number) => Math.round(k * b * (0.6 + big * 0.7));
            audio.play("shatter", { at, volume: 0.75 + big * 0.6, rate: 1.1 - big * 0.35 }); audio.play("glass", { at, volume: 0.7 });
            feel.hit(0.5 * Math.max(0, 1 - d / 75));
            this.puff(at, 18 + big * 10, radius * 0.8, 8 + speed * 0.08, 1.7, 1.15, 1, DUST, 0.62); this.puff(at, 9, 1.2, 22, 1.3, 0.32, 1, [C("#ffffff"), C("#fff6d8")], 0.9);
            this.roll({ x: at.x, y: 0, z: at.z }, radius * 0.9, 9, 5, 1.5, 1.5);
            if (style === Style.Glass) { this.bits(Bit.Shard, n(290), at, radius, way, speed * 0.34, 0.55, GLASS); this.bits(Bit.Brick, n(46), at, radius * 0.8, way, speed * 0.3, 0.3, WHITE); this.glitter(at, radius, 70, 2.1); }
            else if (style === Style.White) { this.bits(Bit.Brick, n(170), at, radius, way, speed * 0.3, 0.44, [look.wall, ...WHITE]); this.bits(Bit.Shard, n(90), at, radius, way, speed * 0.32, 0.4, GLASS); this.glitter(at, radius, 26); }
            else if (style === Style.Tile) { this.bits(Bit.Tile, n(230), at, radius, way, speed * 0.32, 0.34, wall); this.bits(Bit.Brick, n(50), at, radius * 0.8, way, speed * 0.3, 0.34, WHITE); this.bits(Bit.Shard, n(60), at, radius, way, speed * 0.3, 0.35, GLASS); this.glitter(at, radius, 20); }
            else if (style === LAB) { this.bits(Bit.Brick, n(230), at, radius, way, speed * 0.32, 0.5, CONCRETE); this.bits(Bit.Tile, n(90), at, radius, way, speed * 0.34, 0.42, WHITE); this.glitter(at, radius, 16); }
            else if (style === Style.Dome) { this.bits(Bit.Shard, n(260), at, radius, way, speed * 0.32, 0.55, GLASS); this.bits(Bit.Leaf, n(110), at, radius, way, speed * 0.22, 0.4, GREEN); this.glitter(at, radius, 70, 2.1); }
            else { this.bits(Bit.Splinter, n(150), at, radius, way, speed * 0.33, 0.5, [...wall, ...WOOD]); this.bits(Bit.Brick, n(80), at, radius, way, speed * 0.3, 0.36, wall); this.bits(Bit.Shard, n(60), at, radius, way, speed * 0.3, 0.35, GLASS); this.glitter(at, radius, 18); }
            this.bits(Bit.Paper, n(style === Style.Glass || style === Style.White ? 70 : 34), at, radius * 0.8, way, speed * 0.22, 0.32, [C("#ffffff"), C("#fdfdfd"), look.paper, look.accent]);
        };
        h.groan = (at, style) => { audio.play("collapse", { at, volume: 0.5, rate: 0.7 }); this.puff(at, 18, 7, 3, 2.2, 1.6); this.bits(style === Style.Tile ? Bit.Tile : Bit.Brick, Math.round(30 * this.budget), { x: at.x, y: at.y + 3, z: at.z }, 7, { x: 0, y: 0, z: 0 }, 5, 0.26, WHITE); feel.hit(0.16 * Math.max(0, 1 - this.near(at) / 80)); };
        h.crumble = (at, size, speed, style) => {
            const wide = Math.max(size.x, size.z) * 0.6, d = this.near(at), b = this.budget, look = lookOf({ style, seed: 1 }), glassy = style === Style.Glass || style === Style.Dome;
            audio.play("collapse", { at, volume: Math.min(1.4, 0.6 + size.y * 0.04) }); audio.play("shatter", { at, rate: 0.72, volume: 1.2 }); feel.hit(Math.min(0.7, 0.25 + speed * 0.014) * Math.max(0, 1 - d / 120));
            this.roll(at, wide, 80, 15 + speed * 0.25, 4.8, 3.2); this.puff({ x: at.x, y: Math.max(2, at.y), z: at.z }, 40, wide, 9, 4.4, 2.8, 1.2);
            this.bits(glassy ? Bit.Shard : style === Style.Tile ? Bit.Tile : Bit.Splinter, Math.round(190 * b), at, wide, { x: 0, y: 1, z: 0 }, 17, 0.5, glassy ? GLASS : [look.wall, ...WHITE]); this.bits(Bit.Brick, Math.round(150 * b), at, wide, { x: 0, y: 1, z: 0 }, 16, 0.5, [look.wall, ...WHITE]); this.bits(Bit.Paper, Math.round(60 * b), at, wide, { x: 0, y: 1, z: 0 }, 14, 0.3, [WHITE[0]!]); if (glassy) this.glitter(at, wide, 60, 2);
        };
        h.splat = (at) => { audio.play("land", { at, volume: 0.5, rate: 1.5 }); this.puff(at, 16, 0.5, 6, 0.55, 0.7, 0.6, WHITE); this.bits(Bit.Brick, Math.round(14 * this.budget), at, 0.5, { x: 0, y: 1, z: 0 }, 6, 0.2, WHITE); };
        h.splash = (at, mine) => { audio.play("splash", mine ? {} : { at }); this.drip(at, 60, 7, 0.3, 11); this.puff({ x: at.x, y: at.y + 0.3, z: at.z }, 10, 1, 4, 1.3, 0.8, 0.6, [C("#ffffff"), C("#e0faff")]); this.bubble({ x: at.x, y: Math.min(at.y, WATER_Y) - 1.2, z: at.z }, 46, 1.3, 5); if (mine) feel.hit(0.25); };
        h.struck = (at, speed, mine, npc) => {
            if (npc) audio.play("npc_hit", { at }); else if (mine && speed <= KO_SPEED) audio.play("hit", { volume: 0.4 + 0.6 * speed / KO_SPEED }); if (speed < 4) return; // a knockout has its own, in bonk
            for (let i = 0; i < Math.min(26, 6 + speed * 0.5); i++) { this.v.set(rnd() - 0.5, rnd() - 0.2, rnd() - 0.5).normalize(); this.stars.add({ at: this.a.set(at.x, at.y, at.z), v: this.v.multiplyScalar(4 + rnd() * speed * 0.35), color: pick(GOLD), size: 0.35 + rnd() * 0.6, grow: 0, life: 0.4 + rnd() * 0.4, drag: 2.4, fall: 5, alpha: 1 }); }
            this.puff(at, 7, 0.4, 5, 0.8, 0.5, 1, [C("#ffffff"), C("#fff0b8")]); if (mine) feel.hit(Math.min(0.6, speed * 0.02));
        };
        h.bonk = (by, victim, byName, victimName, ko, at, speed) => {
            const me = this.me(), mine = me?.id === by, hurt = me?.id === victim, spot = new THREE.Vector3(at.x, at.y + 1, at.z), name = victimName || this.nameOf(victim);
            words.bonk(ko, spot); words.feed(byName || this.nameOf(by), name, ko);
            if (ko) this.flair.burst(this.duckOf(by)?.burst ?? 0, at);
            if (ko && mine) audio.play("knockout"); if (ko && hurt) audio.play("knocked_out");
            if (mine) { words.mark(ko); feel.hit(ko ? 0.45 : 0.2); if (ko) { feel.freeze(90, victim, spot); words.flash(); } }
            if (hurt && ko) { feel.freeze(70, victim, spot); words.flash(); } void speed;
        };
        h.ignite = (at) => { audio.play("ignite", { at }); this.blaze(at, 26, 1, 9, 2.2, 0.6); this.embers(at, 30, 14); this.puff(at, 8, 1, 6, 1.6, 0.5, 1, [C("#ffffff"), C("#fff0b8")]); feel.hit(0.2 * Math.max(0, 1 - this.near(at) / 60)); };
        h.crash = (at, from, blimp, wet) => {
            const k = blimp ? 1 : 0.7, d = this.near(at), b = this.budget, middle = { x: (at.x + from.x) / 2, y: (at.y + from.y) / 2, z: (at.z + from.z) / 2 }, n = (x: number) => Math.round(x * k);
            for (const part of ["boom", "blast"] as const) audio.play(part, { at, volume: blimp ? 1.3 : 1, rate: blimp ? 0.78 : 1 }); feel.hit(0.9 * k * Math.max(0, 1 - d / 130));
            for (let i = 0; i < 3; i++) this.glow.add({ at: this.a.set(middle.x, middle.y, middle.z), v: this.v.set(0, 0, 0), color: C("#ffd9a0"), size: 34 * k, grow: 0.4, life: 0.28, drag: 1, fall: 0, alpha: 0.9 });
            this.blaze(middle, n(90), 6 * k, 19 * k, 6.5 * k, 1.05); this.blaze(at, n(40), 3 * k, 12, 4 * k, 0.9); this.embers(middle, n(110), 30);
            for (let i = 0; i < n(46) * Math.min(1, b + 0.3); i++) this.smoke({ x: middle.x + (rnd() - 0.5) * 12 * k, y: middle.y + (rnd() - 0.3) * 7 * k, z: middle.z + (rnd() - 0.5) * 12 * k }, 6.5 * k, { x: (rnd() - 0.5) * 9, y: 3 + rnd() * 7, z: (rnd() - 0.5) * 9 });
            this.bits(Bit.Splinter, Math.round(n(110) * b), middle, 7 * k, { x: 0, y: 1, z: 0 }, 20, 0.7, SOOT); this.bits(Bit.Paper, Math.round(n(80) * b), middle, 7 * k, { x: 0, y: 1, z: 0 }, 15, 0.7, blimp ? [...SOOT, C("#ffffff")] : [...SOOT, C("#ff8a1f")]);
            if (wet) { audio.play("splash", { at, volume: 1.4, rate: 0.75 }); this.drip(at, n(160), 15 * k, 0.5, 19 * k); this.puff({ x: at.x, y: at.y + 1, z: at.z }, n(40), 7 * k, 8, 4 * k, 2.6, 1, [C("#ffffff"), C("#eef6fa")], 0.7); this.bubble({ x: at.x, y: at.y - 2, z: at.z }, 70, 5 * k, 6); return; }
            this.roll(at, 6 * k, n(50), 17, 3.6 * k, 2.2); this.sites.push({ at: new THREE.Vector3(at.x, Math.max(at.y, bedAt(at.x, at.z)), at.z), wide: 4.5 * k, until: this.now + 9, due: 0 });
        };
        h.downed = (by, byName, blimp) => { words.feed(byName || this.nameOf(by), blimp ? "the blimp" : "a balloon", true); if (this.me()?.id === by) words.mark(true); };
        h.paid = (to, amount, at) => { if (this.me()?.id !== to) return; this.earn(amount); audio.play("coins", { volume: Math.min(1.5, 0.6 + amount / 120) }); words.paid(amount, new THREE.Vector3(at.x, at.y - 0.5, at.z)); }; // under the BONK!, which starts a meter above
        h.door = (at, mine, into, style) => { audio.door(at, into, style); if (mine) feel.hit(0.04); };
        h.honk = (at, look) => audio.honk(at, look);
        h.chip = (at, speed) => { this.heard("chip"); audio.play("glass", { at, volume: 1.2, rate: 0.8 }); audio.play("impact", { at, volume: 1, rate: 0.7 }); this.bits(Bit.Shard, Math.round(22 * this.budget), at, 0.8, { x: 0, y: 0, z: 0 }, 6 + speed * 0.1, 0.2, GLASS); this.glitter(at, 0.8, 10, 0.8); feel.hit(0.25 * Math.max(0, 1 - this.near(at) / 40)); };
        h.pane = (at, way, speed, size, look) => {
            const tank = look === Pane.Tank, b = this.budget, d = this.near(at), wide = tank ? 3 : 1.6; if (!tank) this.heard(look === Pane.Window ? "window" : "skylight");
            audio.play("shatter", { at, volume: tank ? 1.3 : 0.9, rate: tank ? 0.85 : 1.15 }); audio.play("glass", { at }); feel.hit((tank ? 0.55 : 0.3) * Math.max(0, 1 - d / 60));
            // A tank's glass stands in a ring, and falls where it stood
            if (tank) for (let i = 0; i < 12; i++) { const a = i * 0.5236, out = { x: Math.sin(a), y: 0.15, z: Math.cos(a) }; for (const y of [-2, 0, 2]) this.bits(Bit.Shard, Math.round(13 * b), { x: at.x + out.x * 3, y: at.y + y, z: at.z + out.z * 3 }, 1.1, out, 9, 0.5, GLASS); }
            else this.bits(Bit.Shard, Math.round(110 * b), at, Math.min(2.6, Math.max(size.x, size.z) * 0.45), way, 4 + speed * 0.3, 0.42, GLASS);
            this.glitter(at, wide, tank ? 90 : 34, 1.8); this.puff(at, tank ? 16 : 7, wide, 6, 1.2, 0.6, 1, [C("#ffffff"), C("#dff6ff")], 0.5);
        };
        h.dent = (at, speed, left) => { this.heard("dent"); audio.play("impact", { at, volume: 1.3, rate: 0.6 }); audio.play("ignite", { at, volume: 0.5, rate: 1.5 }); this.embers(at, 26 + speed * 0.5, 13); this.bits(Bit.Splinter, Math.round(14 * this.budget), at, 0.7, { x: 0, y: 1, z: 0 }, 9, 0.3, SOOT); this.puff(at, 8, 0.6, 5, 1, 0.6); if (left < 3) this.blaze(at, 9, 0.7, 5, 1.1, 0.5); feel.hit(0.35 * Math.max(0, 1 - this.near(at) / 60)); };
        h.worldReset = (name) => { this.sites = []; this.debris.clear(); words.reset(name); audio.play("city_reset"); };
    }

    /** What comes off a car somebody drives: dust where its tires slide, flames from the back in a boost, and smoke from a wreck. A bicycle has no engine, so it leaves soap bubbles. */
    private drive(c: Car, slip: number) {
        const o = c.rotation, back = (x: number, y: number, z: number) => { this.v.set(x, y, z).applyQuaternion(this.turn.set(o.x, o.y, o.z, o.w)); return { x: c.position.x + this.v.x, y: c.position.y + this.v.y, z: c.position.z + this.v.z }; }, speed = Math.hypot(c.pre.x, c.pre.z), b = Math.min(1, this.budget + 0.25);
        if (this.near(c.position) > 140) return;
        const from = ENDS[c.look()] ?? ENDS[0]!, fast = c.boost && c.gas > 0;
        if (slip > 0.28 && speed > 5) for (const s of from.tires) if (rnd() < b) this.puff(back(s, from.low, from.axle), 2, 0.25, 1.4, 0.75, 0.9, 0.4, WHITE_SMOKE, 0.6);
        if (fast && !from.pipes.length) for (let i = 0; i < 3; i++) if (rnd() < b) { const p = back((rnd() - 0.5) * 0.4, from.pipe + rnd() * 0.5, from.end); this.shapes.add({ at: this.a.set(p.x, p.y, p.z), v: this.v.set(c.pre.x * 0.35 + (rnd() - 0.5) * 2, 0.6 + rnd() * 1.6, c.pre.z * 0.35 + (rnd() - 0.5) * 2), color: pick(SOAP), size: 0.14 + rnd() * 0.3, grow: 0.15, life: 0.9 + rnd() * 1.1, drag: 1.6, fall: -0.5, alpha: 1, shape: Shape.Soap }); }
        if (fast) for (const s of from.pipes) if (rnd() < b) this.flame(back(s, from.pipe, from.end), from.fire + rnd() * 0.3, { x: c.pre.x * 0.75, y: 0, z: c.pre.z * 0.75 });
        if (fast && speed > 20 && rnd() < 0.6 * b) this.puff(back(0, from.low, from.end + 0.2), 1, 0.7, 1, 0.6, 0.6, 0.3, DUST, 0.5);
        if (c.wreck > 1 && rnd() < 0.5 * b) this.smoke(back(0, from.hot[0], from.hot[1]), 0.6, { x: c.pre.x * 0.3, y: 1.2, z: c.pre.z * 0.3 });
    }

    tick(dt: number, t: number, eye: THREE.Vector3, ducks: readonly Duck[], cars: readonly { car: Car; slip: number }[], city: { falling(): { x: number; y: number; z: number; wide: number; speed: number }[]; solids: readonly Solid[] }) {
        this.eye.copy(eye);
        const me = this.me(), held = !!me && me.holder !== 0;
        // Someone just threw this player
        if (me && this.heldBefore && !held && me.state === RAGDOLL) { this.feel.hit(0.5); this.feel.fov(8); }
        this.heldBefore = held;
        this.stepped += dt;
        if (this.stepped > 0.07) {
            this.stepped = 0;
            for (const d of ducks) { const speed = Math.hypot(d.pre.x, d.pre.z); if (d.grounded && d.sprinting && speed > 11 && rnd() < 0.5) this.puff({ x: d.position.x, y: d.position.y - FEET, z: d.position.z }, 1, 0.3, 1, 0.45, 0.5, 0.3, DUST, 0.4); if (d.state === RAGDOLL && speed > 12) this.puff({ x: d.position.x, y: d.position.y, z: d.position.z }, 1, 0.5, 0.6, 0.7, 0.6, 0.3, DUST, 0.5); }
            for (const { car, slip } of cars) this.drive(car, slip);
            for (const d of ducks) if (d.trail) this.flair.trail(d.trail, d.position, d.pre);
            for (const d of ducks) if (d.swimming && d.position.y < WATER_Y - 1) this.bubble({ x: d.position.x, y: d.position.y + 0.3, z: d.position.z }, Math.hypot(d.pre.x, d.pre.y, d.pre.z) > 4 ? 2 : rnd() < 0.2 ? 1 : 0, 0.7, 0.8);
            for (const f of city.falling()) if (f.speed > 3) { this.puff({ x: f.x, y: f.y, z: f.z }, 3, f.wide, 3, 2.6, 1.7, 1); if (rnd() < 0.5) this.bits(Bit.Brick, 2, f, f.wide, { x: 0, y: 0, z: 0 }, 5, 0.4, WHITE); this.glitter(f, f.wide, 3, 1.4); }
        }
        // What crashed burns lower and lower
        this.now = t; this.sites = this.sites.filter((s) => s.until > t);
        for (const s of this.sites) {
            // Down to what is left under it, since the crash may have broken a roof away
            s.at.y = Math.max(bedAt(s.at.x, s.at.z), s.at.y - Math.min(rayTo(city.solids, spot.set(s.at.x, s.at.y + 0.5, s.at.z), DOWN, 60) - 0.5, dt * 12));
            const left = Math.min(1, (s.until - t) / 6); s.due += dt * 60 * left * Math.min(1, this.budget + 0.25);
            for (; s.due >= 1; s.due--) { const a = rnd() * 6.283, d = Math.sqrt(rnd()) * s.wide * (0.5 + left * 0.5); spot.set(s.at.x + Math.sin(a) * d, s.at.y + 0.5, s.at.z + Math.cos(a) * d); if (rnd() < 0.78) this.flame(spot, (1 + rnd() * 1.6) * (0.5 + left * 0.6), { x: 0, y: 2, z: 0 }); else this.smoke({ x: spot.x, y: spot.y + 1.5, z: spot.z }, 2.6, { x: 0.8, y: 3, z: 0.3 }); }
        }
        this.flair.tick(t); for (const p of [this.dust, this.glow, this.drops, this.stars, this.bubbles, this.fire, this.shapes]) p.tick(t);
        this.debris.tick(dt, t);
    }
}

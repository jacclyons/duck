import * as THREE from "three";
import type { Aircraft } from "../match/aircraft.js";
import { Kit, Tile } from "./art/kit.js";

/** What the burning ones ask of the effects. */
export interface Fire { flame(at: THREE.Vector3, size: number, speed: THREE.Vector3): void; smoke(at: THREE.Vector3, size: number, speed: THREE.Vector3): void }

/** Seconds until the fire has eaten all of the skin. */
const EATEN = 4.6;
/** How big the frame is next to the skin around it. */
const INSIDE = 0.95;
const HUES = [["#ff5fa2", "#ffffff"], ["#28a8f0", "#ffbe00"], ["#8cd600", "#ffffff"], ["#ff8a1f", "#fff0b8"]] as const;
/** The outline of each envelope, as radius and height. The blimp's lies along z, with its nose toward -z. */
const BLIMP = [[0, -11], [1.5, -10.2], [3, -7.6], [3.9, -3.5], [4.1, 0.5], [3.7, 5], [2.5, 9], [1.1, 11.2], [0, 11.8]] as const;
const BALLOON = [[0.9, -6.4], [2.5, -4], [4.3, -0.6], [4.5, 1.6], [3.6, 4], [1.8, 5.4], [0, 5.8]] as const;

/** A skin that a fire eats from a hole outward, with a black edge that glows. */
function skin() {
    const burn = { value: 0 }, wound = { value: new THREE.Vector3() }, reach = { value: 10 };
    const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.1, side: THREE.DoubleSide });
    m.onBeforeCompile = (s) => {
        s.uniforms.uBurn = burn; s.uniforms.uWound = wound; s.uniforms.uReach = reach;
        s.vertexShader = "varying vec3 vSkin;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvSkin = position;");
        s.fragmentShader = `varying vec3 vSkin; uniform float uBurn, uReach; uniform vec3 uWound;
            float scorch(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7)))*43758.5453); }
            float rag(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
                return mix(mix(mix(scorch(i), scorch(i+vec3(1,0,0)), f.x), mix(scorch(i+vec3(0,1,0)), scorch(i+vec3(1,1,0)), f.x), f.y), mix(mix(scorch(i+vec3(0,0,1)), scorch(i+vec3(1,0,1)), f.x), mix(scorch(i+vec3(0,1,1)), scorch(i+vec3(1,1,1)), f.x), f.y), f.z); }\n`
            + s.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
                float left = 9.0;
                if (uBurn > 0.0) { left = distance(vSkin, uWound)/uReach + (rag(vSkin*0.6)*0.65 + rag(vSkin*2.1)*0.35 - 0.5)*0.5 - uBurn; if (left < 0.0) discard; diffuseColor.rgb *= mix(vec3(0.035, 0.028, 0.025), vec3(1.0), smoothstep(0.05, 0.36, left)); }`)
            .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(6.0, 1.7, 0.25)*(1.0 - smoothstep(0.0, 0.08, left));");
    };
    m.customProgramCacheKey = () => "skin";
    return { m, burn, wound, reach };
}

/** One of them on the screen. The frame inside only shows while it burns. */
class Model {
    readonly group = new THREE.Group(); private readonly skin = skin(); private readonly shell: THREE.BufferGeometry; private readonly frame: THREE.Mesh;
    private due = 0;
    constructor(scene: THREE.Object3D, readonly blimp: boolean, style: number, solid: THREE.Material, charred: THREE.Material) {
        const shell = new Kit(), rest = new Kit(), frame = new Kit(); for (const k of [shell, rest, frame]) k.use(Tile.Plain);
        const around = blimp ? Math.PI / 2 : 0, line = blimp ? BLIMP : BALLOON, bars = blimp ? 10 : 12;
        for (let i = 0; i < bars; i++) {
            const a = (i / bars) * Math.PI * 2, at = ([r, y]: readonly [number, number]): [number, number, number] => [Math.sin(a) * r, y, Math.cos(a) * r];
            frame.push(0, 0, 0, around, 0, 0, INSIDE); for (let j = 1; j < line.length; j++) frame.bar(at(line[j - 1]!), at(line[j]!), blimp ? 0.07 : 0.045, 4); frame.pop();
        }
        for (const [r, y] of line) if (r > 0) frame.at(0, blimp ? 0 : y * INSIDE, blimp ? y * INSIDE : 0, (q) => q.torus(r * INSIDE, blimp ? 0.1 : 0.05, 28, 4), around);
        if (blimp) {
            shell.color("#ffffff").at(0, 0, 0, (q) => q.lathe(line, 28), around);
            shell.color("#ffbe00").at(0, 0, 0, (q) => q.torus(4.03, 0.2, 40, 6), around);
            shell.color("#28a8f0"); for (let i = 0; i < 4; i++) shell.push(0, 0, 9.6, 0, 0, i * 1.5708).at(0, 2.5, 0, (q) => q.soft(0.24, 3.6, 2.8, 0.1)).pop();
            rest.color("#ff8a1f").at(0, -4.5, -0.6, (q) => q.soft(1.7, 1.2, 4.2, 0.4)); rest.color("#2c5c7c").at(0, -4.35, -0.6, (q) => q.soft(1.76, 0.5, 3.6, 0.1));
        } else {
            for (let i = 0; i < 12; i++) shell.push(0, 0, 0, 0, (i / 12) * Math.PI * 2).color(HUES[style % HUES.length]![i % 2]!).lathe(line, 4, Math.PI / 6).pop();
            rest.color("#dca15c").at(0, -9.9, 0, (q) => q.soft(2.4, 0.16, 2.4, 0.05));
            for (let i = 0; i < 4; i++) rest.push(0, 0, 0, 0, i * 1.5708).color("#c98d4e").at(0, -9.3, 1.12, (q) => q.soft(2.4, 1.2, 0.16, 0.06)).color("#9c6531").at(0, -8.7, 1.12, (q) => q.soft(2.5, 0.16, 0.26, 0.07)).pop();
            for (const x of [-1, 1]) for (const z of [-1, 1]) rest.color("#ffffff").bar([x * 1.08, -8.7, z * 1.08], [x * 0.64, -6.35, z * 0.64], 0.04, 4);
        }
        this.skin.reach.value = blimp ? 15 : 9;
        this.shell = shell.geometry(); this.frame = new THREE.Mesh(frame.geometry(), charred);
        const envelope = new THREE.Mesh(this.shell, this.skin.m), under = new THREE.Mesh(rest.geometry(), solid);
        for (const m of [envelope, under, this.frame]) { m.castShadow = true; this.group.add(m); }
        this.frame.visible = false; scene.add(this.group);
    }
    show(a: Aircraft, secs: number, dt: number, fire: Fire, thick: number) {
        const p = a.position, q = a.rotation, { burn, wound, reach } = this.skin; this.group.visible = true;
        this.group.position.set(p.x, p.y, p.z); this.group.quaternion.set(q.x, q.y, q.z, q.w);
        const burning = a.litAt > 0; this.frame.visible = burning; burn.value = burning ? 0.06 + (Math.max(0, secs) / EATEN) * 1.6 : 0;
        if (!burning) { this.due = 0; return; }
        wound.value.set(a.wound.x, a.wound.y, a.wound.z); this.group.updateMatrixWorld();
        // Flames come from the edge of the hole, and what is behind it smokes
        const size = this.blimp ? 1 : 0.72, at = this.shell.attributes.position!, index = this.shell.index!, n = index.count / 3;
        this.due = Math.min(12, this.due + dt * (this.blimp ? 190 : 120) * thick);
        for (let tries = 0; tries < 90 && this.due >= 1; tries++) {
            const t = Math.floor(Math.random() * n) * 3, u = Math.sqrt(Math.random()), v = Math.random(), [i, j, k] = [index.getX(t), index.getX(t + 1), index.getX(t + 2)];
            spot.set(0, 0, 0); for (const [c, w] of [[i, 1 - u], [j, u * (1 - v)], [k, u * v]] as const) spot.addScaledVector(corner.fromBufferAttribute(at, c), w);
            const past = burn.value - spot.distanceTo(wound.value) / reach.value; if (past < -0.16 || past > 0.5) continue;
            this.due--; spot.applyMatrix4(this.group.matrixWorld); way.set(a.speed.x * 0.5, a.speed.y * 0.35 + 2.5, a.speed.z * 0.5);
            if (Math.random() < 0.68) fire.flame(spot, size * (1.5 + Math.random() * 1.6), way); else fire.smoke(spot, 1.2 + size * 1.5, way.multiplyScalar(0.5));
        }
    }
}
const spot = new THREE.Vector3(), corner = new THREE.Vector3(), way = new THREE.Vector3();

/** Draws the blimp and the balloons where the match has them. */
export class Fleet {
    private readonly models: Model[] = [];
    constructor(scene: THREE.Object3D) {
        const solid = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.45, clearcoat: 0.6, clearcoatRoughness: 0.2 }), charred = new THREE.MeshStandardMaterial({ color: "#2b2320", roughness: 0.9 });
        this.models.push(new Model(scene, true, 0, solid, charred)); for (let i = 0; i < HUES.length; i++) this.models.push(new Model(scene, false, i, solid, charred));
    }
    /** Thick says how much fire and smoke the quality setting allows, from 0 to 1. */
    show(crafts: readonly Aircraft[], tick: number, dt: number, fire: Fire, thick: number) {
        for (const m of this.models) m.group.visible = false;
        for (const a of crafts) if (!a.gone) this.models[a.blimp ? 0 : 1 + (a.style % HUES.length)]!.show(a, (tick - a.litAt) / 60, dt, fire, thick);
    }
}

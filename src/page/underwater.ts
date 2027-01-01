import * as THREE from "three";
import { SEABED, WATER_Y } from "../match/tuning.js";
import { bedAt, isles, shoresOf } from "./art/land.js";
import { Kit, random, Tile } from "./art/kit.js";
import { SKY, SKY_GLSL, SUN } from "./art/sky.js";
import { type Theme, THEMES } from "./art/themes.js";

/** The color of the water just under the surface, and at the bottom. */
const HIGH = THEMES[0]!.high.clone(), LOW = THEMES[0]!.bottom.clone();
/** How far one sees: clear up to the first, and nothing but water from the second. */
export const MURK = [1, 82] as const;

/** Shared by everything that looks different under water. */
export const sea = { time: { value: 0 }, on: { value: 0 }, color: { value: HIGH.clone() } };

/** Moving nets of light on whatever is under the water. They only show while the camera is under it too. */
export function caustics(m: THREE.MeshStandardMaterial, sway = "") {
    m.onBeforeCompile = (s) => {
        s.uniforms.uSea = sea.time; s.uniforms.uUnder = sea.on;
        s.vertexShader = "varying vec3 vSea; uniform float uSea;\n" + s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>\n${sway}
            #ifdef USE_INSTANCING
            vSea = (modelMatrix*instanceMatrix*vec4(transformed, 1.0)).xyz;
            #else
            vSea = (modelMatrix*vec4(transformed, 1.0)).xyz;
            #endif`);
        s.fragmentShader = "varying vec3 vSea; uniform float uSea, uUnder;\n" + s.fragmentShader.replace("#include <opaque_fragment>", `
            if (uUnder > 0.5 && vSea.y < ${WATER_Y.toFixed(2)}) {
                vec2 p = mod(vSea.xz*0.62, 6.28318) - 250.0, i = p; float c = 1.0, t = uSea*0.55;
                for (int n = 0; n < 4; n++) { float a = t*(1.0 - 3.5/float(n + 1)); i = p + vec2(cos(a - i.x) + sin(a + i.y), sin(a - i.y) + cos(a + i.x)); c += 1.0/length(vec2(p.x/(sin(i.x + a)/0.005), p.y/(cos(i.y + a)/0.005))); }
                c = pow(abs(1.17 - pow(c/4.0, 1.4)), 8.0);
                outgoingLight += diffuseColor.rgb*vec3(0.75, 1.0, 0.95)*min(c, 1.6)*0.85*max(0.0, normalize((vec4(normal, 0.0)*viewMatrix).xyz).y)*smoothstep(${(SEABED - 12).toFixed(1)}, ${WATER_Y.toFixed(1)}, vSea.y);
            }
            #include <opaque_fragment>`);
    };
}

/** The sea from below: the surface, light that falls through it, bubbles, and what grows and swims down there. */
export class Underwater {
    private readonly all = new THREE.Group();
    private readonly top: THREE.Mesh;
    private readonly eye = { value: new THREE.Vector3() };
    private readonly lean = new THREE.Vector3();
    /** What grows and swims around the islands of this map. */
    private life = new THREE.Group();

    constructor(scene: THREE.Scene) {
        scene.add(this.all); this.all.visible = false;
        const water = { uTime: sea.time, uEye: this.eye, uColor: sea.color }, none = new THREE.Matrix4();
        const many = (g: THREE.BufferGeometry, m: THREE.Material, n: number) => { const o = new THREE.InstancedMesh(g, m, n); for (let i = 0; i < n; i++) o.setMatrixAt(i, none); o.frustumCulled = false; this.all.add(o); return o; };

        // The surface from below. Straight up it is a window to the sky, and past 49 degrees it is a mirror
        this.top = new THREE.Mesh(new THREE.CircleGeometry(1900, 96).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
            uniforms: { ...SKY, ...water, uSun: { value: SUN } }, side: THREE.BackSide,
            vertexShader: "varying vec3 vWorld; void main() { vec4 w = modelMatrix*vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }",
            fragmentShader: `uniform float uTime; uniform vec3 uSun, uColor; varying vec3 vWorld; ${SKY_GLSL}
                float wave(vec2 p) { return noise(p*0.30 + uTime*0.22)*0.55 + noise(p*0.85 - uTime*vec2(0.5, 0.33))*0.30 + noise(p*2.3 + uTime*vec2(0.7, -0.6))*0.12; }
                void main() {
                    vec2 p = vWorld.xz; vec3 d = vWorld - cameraPosition; float far = length(d); d /= far;
                    float calm = 0.85/(1.0 + far*0.02), e = 0.12 + far*0.004, h = wave(p);
                    vec3 n = normalize(vec3((h - wave(p + vec2(e, 0.0)))/e*calm, 1.0, (h - wave(p + vec2(0.0, e)))/e*calm));
                    float c = max(dot(d, n), 0.0), k = 1.0 - 1.7689*(1.0 - c*c);
                    vec3 deep = uColor*(0.62 + h*0.75) + vec3(0.02, 0.10, 0.10)*smoothstep(0.55, 0.9, h);
                    vec3 o = normalize(1.33*d - (1.33*c - sqrt(max(k, 0.0)))*n); o.y = abs(o.y);
                    vec3 sky = skyBase(o, uSun); vec4 w = clouds(o, uSun, uTime); sky = mix(sky, w.rgb, w.a*0.8); sky = min(sky, vec3(3.5))*vec3(0.80, 0.98, 1.0);
                    vec3 rim = vec3(0.45, 0.95, 0.95)*smoothstep(0.16, 0.0, abs(k - 0.05))*0.30;
                    vec3 o2 = mix(deep, sky, smoothstep(0.0, 0.16, k)) + rim;
                    gl_FragColor = vec4(mix(o2, uColor, smoothstep(${MURK[0].toFixed(1)}, ${MURK[1].toFixed(1)}, far)), 1.0);
                    #include <tonemapping_fragment>
                    #include <colorspace_fragment>
                }`,
        }));
        this.top.position.y = WATER_Y; this.top.frustumCulled = false; this.all.add(this.top);

        // Shafts of light lean the way the water bends the sun. They stand in a grid that moves with the camera
        const r = random(31), shafts = 34, sg = new THREE.PlaneGeometry(1, 1, 1, 10).translate(0, -0.5, 0), sa = new Float32Array(shafts * 4);
        for (let i = 0; i < shafts; i++) sa.set([r(), r(), r(), r()], i * 4);
        sg.setAttribute("aSeed", new THREE.InstancedBufferAttribute(sa, 4));
        many(sg, new THREE.ShaderMaterial({
            uniforms: { ...water, uLean: { value: this.lean }, uIsles: isles.list }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
            vertexShader: `attribute vec4 aSeed; uniform float uTime; uniform vec3 uEye, uLean; uniform vec4 uIsles[8]; varying vec2 vP; varying float vA;
                void main() {
                    vec2 box = vec2(74.0), q = mod(aSeed.xy*box + uTime*vec2(0.35, 0.2) - uEye.xz + box*0.5, box) - box*0.5;
                    vec3 top = vec3(uEye.x + q.x, ${WATER_Y.toFixed(2)}, uEye.z + q.y) - vec3(uLean.x, 0.0, uLean.z)*4.0; float tall = 20.0;
                    vec3 at = top - uLean*position.y*tall, side = normalize(cross(uLean, at - uEye)); float d = length(at - uEye);
                    at += side*position.x*(1.0 + aSeed.z*3.4)*(1.0 - position.y*0.35);
                    vP = vec2(position.x*2.0, -position.y); vA = smoothstep(2.0, 9.0, d)*(1.0 - smoothstep(24.0, 37.0, length(q)))*(0.35 + 0.65*pow(0.5 + 0.5*sin(uTime*(0.3 + aSeed.w*0.5) + aSeed.w*40.0), 1.5));
                    // It fades above the sand, or it would end there in a hard line
                    float bed = 1.0; for (int i = 0; i < 8; i++) { vec4 k = uIsles[i]; bed = min(bed, clamp((length(at.xz - k.xy) - k.z)/(k.w - k.z), 0.0, 1.0)); }
                    vA *= smoothstep(0.3, 4.5, at.y - bed*(${SEABED.toFixed(1)}));
                    gl_Position = projectionMatrix*viewMatrix*vec4(at, 1.0);
                }`,
            fragmentShader: `varying vec2 vP; varying float vA; void main() { float e = 1.0 - abs(vP.x); gl_FragColor = vec4(vec3(0.50, 0.95, 1.0)*e*e*(3.0 - 2.0*e)*smoothstep(0.0, 0.14, vP.y)*pow(1.0 - vP.y, 1.3)*vA*0.26, 1.0); }`,
        }), shafts).renderOrder = 7;

        // Specks that drift, and bubbles that rise
        const bits = 340, bg = new THREE.PlaneGeometry(1, 1), ba = new Float32Array(bits * 4);
        for (let i = 0; i < bits; i++) ba.set([r(), r(), r(), i < 250 ? 0 : 1], i * 4);
        bg.setAttribute("aSeed", new THREE.InstancedBufferAttribute(ba, 4));
        many(bg, new THREE.ShaderMaterial({
            uniforms: water, transparent: true, depthWrite: false,
            vertexShader: `attribute vec4 aSeed; uniform float uTime; uniform vec3 uEye; varying vec2 vUv; varying float vKind, vFade;
                void main() {
                    vec3 box = vec3(34.0, 20.0, 34.0), p = aSeed.xyz*box + uTime*vec3(0.25, aSeed.w > 0.5 ? 0.9 + aSeed.x*0.7 : 0.06, 0.15) + vec3(sin(uTime*0.7 + aSeed.y*50.0), 0.0, cos(uTime*0.6 + aSeed.x*50.0))*0.35;
                    p = mod(p - uEye + box*0.5, box) - box*0.5; vec3 w = p + uEye; float d = length(p); vUv = uv*2.0 - 1.0; vKind = aSeed.w;
                    vFade = smoothstep(0.8, 2.5, d)*(1.0 - smoothstep(9.0, 16.5, d))*step(w.y, ${(WATER_Y - 0.08).toFixed(2)}); float size = vKind > 0.5 ? 0.07 + aSeed.z*aSeed.z*0.16 : 0.035 + aSeed.z*0.035;
                    vec4 v = viewMatrix*vec4(w, 1.0); v.xy += position.xy*size; gl_Position = projectionMatrix*v;
                }`,
            fragmentShader: `varying vec2 vUv; varying float vKind, vFade; void main() { float d = length(vUv), a; if (d > 1.0) discard;
                if (vKind > 0.5) a = smoothstep(0.5, 0.92, d)*(1.0 - smoothstep(0.92, 1.0, d))*0.75 + smoothstep(0.3, 0.05, length(vUv - vec2(-0.35, 0.4)))*0.95 + 0.07; else a = smoothstep(1.0, 0.1, d)*0.5;
                gl_FragColor = vec4(0.86, 1.0, 1.0, a*vFade); if (gl_FragColor.a < 0.01) discard;
                #include <colorspace_fragment>
                }`,
        }), bits).renderOrder = 8;

    }

    /** Plants the sea of a map again, and takes its colors. */
    grow(t: Theme) {
        HIGH.copy(t.high); LOW.copy(t.bottom); this.lean.set(-SUN.x, 0, -SUN.z).normalize().multiplyScalar(0.564).setY(-0.826);
        this.all.remove(this.life); this.life.traverse((o) => { if (o instanceof THREE.InstancedMesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); o.dispose(); } });
        this.all.add((this.life = new THREE.Group())); this.garden(); this.fish();
    }

    /** Seaweed in groves, with coral and rocks between them. Most of it is near the shore, where ducks fall in. */
    private garden() {
        const r = random(52), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), s = new THREE.Vector3(), hue = new THREE.Color();
        const shores = shoresOf(), around = shores.reduce((n, c) => n + c.top, 0);
        /** A place in the water beside one of the islands, more often a large one. */
        const spot = (): readonly [number, number] => {
            for (let n = 0; ; n++) {
                let k = shores.length > 1 ? r() * around : 0; const c = shores.find((q) => (k -= q.top) < 0) ?? shores[0]!, run = c.foot - c.top;
                const a = r() * 6.2832, d = c.top + run * (0.2 + 1.5 * r() ** 1.8), x = c.x + Math.sin(a) * d, z = c.z + Math.cos(a) * d;
                if (n > 20 || bedAt(x, z) < WATER_Y - 1.6) return [x, z];
            }
        };
        const plant = (g: THREE.BufferGeometry, mat: THREE.Material, list: { x: number; z: number; w: number; h: number; c: string }[], sink = 0) => {
            const o = new THREE.InstancedMesh(g, mat, list.length);
            list.forEach((k, i) => { o.setMatrixAt(i, m.compose(p.set(k.x, bedAt(k.x, k.z) - sink * k.h, k.z), q.setFromAxisAngle(up, r() * 6.28), s.set(k.w, k.h, k.w))); o.setColorAt(i, hue.set(k.c).multiplyScalar(0.85 + r() * 0.3)); });
            o.receiveShadow = true; o.frustumCulled = false; this.life.add(o);
        };
        const pick = (l: readonly string[]) => l[Math.floor(r() * l.length)]!;

        // One plant is five ribbons that wave from the root
        const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [], rows = 18;
        for (let b = 0; b < 5; b++) {
            const a = b * 1.2566 + 0.3, x = Math.sin(a) * 0.32, z = Math.cos(a) * 0.32, tall = 0.62 + ((b * 7) % 5) * 0.095, c = Math.cos(a * 2.1), n = Math.sin(a * 2.1);
            for (let i = 0; i <= rows; i++) {
                const f = i / rows, w = 0.105 * Math.sin(Math.PI * Math.min(1, f * 0.84 + 0.16)) ** 0.8 * (1 + 0.22 * Math.sin(f * 24 + b)), lit = 0.45 + f * 0.75;
                for (const e of [-1, 1]) { pos.push(x + c * w * e, f * tall, z + n * w * e); nor.push(-n * 0.5, 0.75, c * 0.5); col.push(lit, lit, lit * (1 - f * 0.25)); }
                if (i) { const k = pos.length / 3 - 4; idx.push(k, k + 1, k + 3, k, k + 3, k + 2); }
            }
        }
        const weed = new THREE.BufferGeometry(); weed.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); weed.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); weed.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); weed.setIndex(idx);
        const leaf = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.55, envMapIntensity: 0.5 });
        caustics(leaf, `vec3 root = instanceMatrix[3].xyz; float f = position.y*position.y; transformed.x += f*(0.75*sin(uSea*0.9 + root.x*0.31 + position.y*3.2) + 0.25*sin(uSea*1.9 + root.z)); transformed.z += f*0.6*cos(uSea*0.75 + root.z*0.27 + position.y*2.6);`);
        const weeds: { x: number; z: number; w: number; h: number; c: string }[] = [];
        for (let grove = 0; grove < 84; grove++) {
            const [cx, cz] = spot(), n = 5 + Math.floor(r() * 9);
            for (let i = 0; i < n; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 6.5, x = cx + Math.sin(a) * d, z = cz + Math.cos(a) * d; if (bedAt(x, z) < WATER_Y - 1) weeds.push({ x, z, w: 1.1 + r() * 0.9, h: Math.min(2.2 + r() * 6.5, (WATER_Y - bedAt(x, z)) * 0.8), c: pick(["#3fae3a", "#6cc22e", "#2c9a5c", "#9bc832"]) }); }
        }
        plant(weed, leaf, weeds);

        const solid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, envMapIntensity: 0.6 }); caustics(solid);
        const branch = new Kit(); branch.use(Tile.Plain).color("#ffffff");
        const fork = (x: number, y: number, z: number, a: number, tilt: number, l: number, w: number, n: number) => {
            const tx = x + Math.sin(a) * Math.sin(tilt) * l, ty = y + Math.cos(tilt) * l, tz = z + Math.cos(a) * Math.sin(tilt) * l;
            branch.bar([x, y, z], [tx, ty, tz], w, 7).at(tx, ty, tz, (k) => k.ball(w * 1.12, 7, 5));
            if (n) for (let i = 0; i < 3; i++) fork(tx, ty, tz, a + i * 2.09 + r() * 0.6, 0.35 + r() * 0.4, l * 0.74, w * 0.76, n - 1);
        };
        for (let i = 0; i < 3; i++) fork(0, -0.1, 0, i * 2.09, 0.32, 0.52, 0.1, 2);
        const brain = new Kit(); brain.use(Tile.Plain).color("#ffffff").at(0, 0.1, 0, (k) => k.ball(0.62, 18, 11, 0.8)).color("#e2e2e2"); for (let i = 0; i < 26; i++) { const a = i * 2.4, y = i / 26; brain.at(Math.sin(a) * 0.6 * Math.sqrt(1 - y * y), 0.1 + y * 0.48, Math.cos(a) * 0.6 * Math.sqrt(1 - y * y), (k) => k.ball(0.1, 7, 5)); }
        const tubes = new Kit(); tubes.use(Tile.Plain).color("#ffffff"); for (let i = 0; i < 6; i++) { const a = i * 1.1, d = i ? 0.3 : 0, h = 0.9 - (i % 3) * 0.22; tubes.at(Math.sin(a) * d, 0, Math.cos(a) * d, (k) => k.lathe([[0.12, 0], [0.13, h * 0.6], [0.19, h], [0.15, h + 0.02], [0.1, h * 0.7]], 10), Math.cos(a) * 0.2, 0, -Math.sin(a) * 0.2); }
        const rock = new Kit(); rock.use(Tile.Plain).color("#ffffff").at(0, 0.1, 0, (k) => k.ball(0.8, 16, 9, 0.62)).color("#dcdcdc").at(0.62, 0, 0.3, (k) => k.ball(0.48, 14, 8, 0.7)).at(-0.45, 0, 0.5, (k) => k.ball(0.36, 12, 7, 0.75));
        const coral = ["#ff6f91", "#ff8a3d", "#ffc53d", "#ff5fa2", "#49d6c4", "#ff6b57"], stones = ["#a9c0c9", "#c7d2cf", "#8fa9b8"];
        const near = (n: number, lo: number, hi: number, colors: readonly string[]) => Array.from({ length: n }, (_, i) => { const g = weeds[(i * 37) % weeds.length]!, by = i % 3 > 0, [sx, sz] = spot(), w = lo + r() * (hi - lo); return { x: by ? g.x + (r() - 0.5) * 11 : sx, z: by ? g.z + (r() - 0.5) * 11 : sz, w, h: w * (0.85 + r() * 0.35), c: pick(colors) }; });
        plant(branch.geometry(), solid, near(190, 1, 2.6, coral)); plant(brain.geometry(), solid, near(130, 0.8, 2.4, coral), 0.12); plant(tubes.geometry(), solid, near(140, 0.9, 2.2, coral)); plant(rock.geometry(), solid, near(240, 0.7, 2.3, stones), 0.15);
    }

    /** Schools that swim around the islands, each fish a little beside its school's middle. */
    private fish() {
        const r = random(64), k = new Kit(); k.use(Tile.Plain).color("#ffffff").at(0, 0, 0, (q) => q.ball(0.34, 10, 8));
        const g = k.at(0, 0, 0.42, (q) => q.soft(0.05, 0.42, 0.3, 0.02)).at(0, 0.3, 0.02, (q) => q.soft(0.04, 0.2, 0.3, 0.015)).color("#102030").at(0.2, 0.07, -0.2, (q) => q.ball(0.06, 6, 5)).at(-0.2, 0.07, -0.2, (q) => q.ball(0.06, 6, 5)).geometry(); g.scale(0.55, 0.85, 1.5);
        const schools = 22, each = 13, n = schools * each, mid = new Float32Array(n * 2), at = new Float32Array(n * 4), off = new Float32Array(n * 4), hue = new Float32Array(n * 3), colors = ["#ff8a1f", "#ffd23d", "#ff5fa2", "#ffffff", "#ffb52e", "#57e0ff"].map((c) => new THREE.Color(c));
        const shores = shoresOf(), far = Math.max(...shores.map((c) => Math.hypot(c.x, c.z) + c.foot));
        /** The highest ground on a circle, and near it. */
        const highest = (x: number, z: number, d: number) => { let y = SEABED; for (let i = 0; i < 40; i++) for (const e of [-4, 4]) y = Math.max(y, bedAt(x + Math.sin(i * 0.157) * (d + e), z + Math.cos(i * 0.157) * (d + e))); return y; };
        const ways = Array.from({ length: schools }, (_, school) => {
            const q = random(900 + school);
            for (let k = 0; k < 12; k++) { const c = shores[(school + k) % shores.length]!, d = c.top + (c.foot - c.top) * (0.21 + 0.98 * q() ** 1.5), bed = highest(c.x, c.z, d); if (bed < WATER_Y - 2.2) return { x: c.x, z: c.z, d, bed }; }
            const d = far - 10 + q() * 30; return { x: 0, z: 0, d, bed: highest(0, 0, d) }; // around them all
        });
        for (let i = 0; i < n; i++) {
            const school = Math.floor(i / each), q = random(500 + school), { x, z, d, bed } = ways[school]!, a = q() * 6.28, high = bed + (WATER_Y - bed) * (0.25 + q() * 0.55), turn = q() < 0.5 ? -1 : 1, size = 0.7 + q() * 0.9;
            mid.set([x, z], i * 2); at.set([a, d, high, turn * (1.1 + q() * 1.3)], i * 4); off.set([(r() - 0.5) * 7, (r() - 0.5) * 2.2, (r() - 0.5) * 4, size * (0.8 + r() * 0.4)], i * 4); colors[school % colors.length]!.toArray(hue, i * 3);
        }
        g.setAttribute("aMid", new THREE.InstancedBufferAttribute(mid, 2)); g.setAttribute("aAt", new THREE.InstancedBufferAttribute(at, 4)); g.setAttribute("aOff", new THREE.InstancedBufferAttribute(off, 4)); g.setAttribute("aHue", new THREE.InstancedBufferAttribute(hue, 3));
        const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, envMapIntensity: 0.9 });
        m.onBeforeCompile = (s) => {
            s.uniforms.uSea = sea.time;
            // A fish looks along -z. Its school goes around the island at aAt.w meters a second
            const turn = "float way = sign(aAt.w), a = aAt.x + uSea*aAt.w/aAt.y + aOff.x/aAt.y, cs = cos(a), sn = sin(a);";
            s.vertexShader = "attribute vec4 aAt, aOff; attribute vec2 aMid; attribute vec3 aHue; uniform float uSea; varying vec3 vHue;\n" + s.vertexShader
                .replace("#include <beginnormal_vertex>", `${turn} vec3 objectNormal = vec3(way*(normal.x*sn - normal.z*cs), normal.y, way*(normal.x*cs + normal.z*sn));`)
                .replace("#include <begin_vertex>", `#include <begin_vertex>
                    vHue = aHue; vec3 o = position*aOff.w; o.x += sin(uSea*8.0 + position.z*3.6 + aOff.x*9.0)*0.10*(position.z + 0.6)*aOff.w;
                    float far = aAt.y + aOff.z + sin(uSea*0.5 + aAt.x*9.0)*2.5;
                    transformed = vec3(sn*far, aAt.z + aOff.y + sin(uSea*0.7 + aOff.x)*0.3 + o.y, cs*far) + way*(vec3(sn, 0.0, cs)*o.x - vec3(cs, 0.0, -sn)*o.z); transformed.xz += aMid;`);
            s.fragmentShader = "varying vec3 vHue;\n" + s.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\n diffuseColor.rgb *= vHue;");
        };
        const o = new THREE.InstancedMesh(g, m, n), none = new THREE.Matrix4(); for (let i = 0; i < n; i++) o.setMatrixAt(i, none); o.frustumCulled = false; this.life.add(o);
    }

    /** True while the camera is under the water. */
    tick(t: number, eye: THREE.Vector3): boolean {
        const under = eye.y < WATER_Y; this.all.visible = under; sea.on.value = under ? 1 : 0; sea.time.value = t;
        if (!under) return false;
        this.eye.value.copy(eye); this.top.position.x = eye.x; this.top.position.z = eye.z;
        sea.color.value.lerpColors(HIGH, LOW, Math.min(1, (WATER_Y - eye.y) / (WATER_Y - SEABED)) ** 0.8);
        return true;
    }
}

import * as THREE from "three";
import { random } from "./art/kit.js";
import { WATER_Y } from "../match/tuning.js";
import { bedAt } from "./art/land.js";
import { SUN } from "./art/sky.js";

/** What a puff looks like. */
export const enum Look { Dust, Spark, Drop, Star, Bubble, Fire, Shape }
/** What each puff of Look.Shape is cut out as. */
export const enum Shape { Heart, Feather, Bill, Confetti, Star, Soap }
export interface Puff { at: THREE.Vector3; v: THREE.Vector3; color: THREE.Color; size: number; grow: number; life: number; drag: number; fall: number; alpha: number; shape?: Shape }

/** Billboards that the graphics card moves by itself. Each is written once, when it is born. */
export class Particles {
    readonly mesh: THREE.InstancedMesh;
    private readonly birth: THREE.InstancedBufferAttribute; private readonly vel: THREE.InstancedBufferAttribute; private readonly hue: THREE.InstancedBufferAttribute; private readonly more: THREE.InstancedBufferAttribute;
    private readonly time = { value: 0 };
    private next = 0; private from = 0; private written = 0;
    constructor(scene: THREE.Object3D, readonly max: number, look: Look) {
        const g = new THREE.PlaneGeometry(1, 1), a = (n: number) => { const b = new THREE.InstancedBufferAttribute(new Float32Array(max * n), n); b.setUsage(THREE.DynamicDrawUsage); return b; };
        this.birth = a(4); this.vel = a(4); this.hue = a(4); this.more = a(4);
        for (let i = 0; i < max; i++) this.birth.setW(i, -999);
        g.setAttribute("aBirth", this.birth); g.setAttribute("aVel", this.vel); g.setAttribute("aHue", this.hue); g.setAttribute("aMore", this.more);
        const m = new THREE.ShaderMaterial({
            uniforms: { uTime: this.time, uSun: { value: SUN } }, transparent: true, depthWrite: false, side: look === Look.Shape ? THREE.DoubleSide : THREE.FrontSide, blending: look === Look.Spark || look === Look.Star ? THREE.AdditiveBlending : THREE.NormalBlending,
            vertexShader: `attribute vec4 aBirth, aVel, aHue, aMore; uniform float uTime; uniform vec3 uSun; varying vec2 vUv; varying vec4 vHue; varying float vAge, vSeed; varying vec3 vSun;
                void main(){ float t = uTime - aBirth.w, life = aMore.x; vAge = t/life; vUv = uv*2.0-1.0; vHue = aHue; vSeed = fract(sin(dot(aBirth.xyz + aVel.xyz, vec3(12.9,78.2,37.7)))*43758.5);
                    if (t < 0.0 || t >= life) { gl_Position = vec4(0.0,0.0,2.0,1.0); return; }
                    float k = max(aVel.w, 0.001); vec3 p = aBirth.xyz + aVel.xyz*(1.0-exp(-k*t))/k; p.y -= 0.5*aMore.w*t*t; ${look === Look.Bubble ? `if (p.y > ${(WATER_Y - 0.05).toFixed(2)}) { gl_Position = vec4(0.0,0.0,2.0,1.0); return; } p.xz += sin(t*5.0 + vSeed*40.0)*0.06;` : "p.y = max(p.y, 0.04);"}
                    float size = aMore.y*(1.0 + aMore.z*(1.0-exp(-3.0*vAge))); vec4 v = viewMatrix*vec4(p,1.0); vSun = normalize(mat3(viewMatrix)*uSun);
                    ${look === Look.Drop || look === Look.Star || look === Look.Bubble ? "" : "float r = vSeed*6.283 + (vSeed-0.5)*t*1.6; vec2 q = mat2(cos(r),-sin(r),sin(r),cos(r))*position.xy;"}
                    ${look === Look.Shape ? "float k2 = floor(vHue.a*0.5); if (k2 == 5.0) q = position.xy; else if (k2 == 0.0) { r = (vSeed - 0.5)*0.9 + sin(t*3.0 + vSeed*9.0)*0.2; q = mat2(cos(r),-sin(r),sin(r),cos(r))*position.xy; } else if (k2 < 3.5) { r = vSeed*6.283 + sin(t*2.2 + vSeed*20.0)*0.9; q = mat2(cos(r),-sin(r),sin(r),cos(r))*(position.xy*vec2(1.0, cos(t*(k2 == 3.0 ? 11.0 : 4.5) + vSeed*30.0))); }" : ""}
                    v.xy += ${look === Look.Drop || look === Look.Star || look === Look.Bubble ? "position.xy" : "q"}*size; gl_Position = projectionMatrix*v; }`,
            fragmentShader: `varying vec2 vUv; varying vec4 vHue; varying float vAge, vSeed; varying vec3 vSun;
                float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
                float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
                void main(){ float d = length(vUv), a; vec3 c = vHue.rgb; ${look === Look.Shape ? "" : "if (d > 1.0) discard;"}
                ${look === Look.Dust ? `float n = noise(vUv*2.3 + vSeed*40.0)*0.65 + noise(vUv*5.1 + vSeed*90.0)*0.35; float body = 1.0 - d*d;
                    a = smoothstep(0.10, 0.52, body*(0.55 + n*0.75) - vAge*0.34); vec3 nn = normalize(vec3(vUv*0.9 + (n-0.5)*0.9, sqrt(max(0.05, body))));
                    c *= mix(vec3(0.70,0.80,0.92), vec3(1.05,1.02,0.96), smoothstep(-0.35, 0.85, dot(nn, vSun))); a *= (1.0 - smoothstep(0.45, 1.0, vAge)) * smoothstep(0.0, 0.04, vAge);` : ""}
                ${look === Look.Fire ? `float n = noise(vUv*1.9 + vec2(vSeed*50.0, vAge*2.2))*0.6 + noise(vUv*4.4 + vec2(vSeed*80.0, vAge*4.0))*0.4, heat = 1.0 - d*1.25 + (n - 0.5)*1.5 - vAge*0.75; a = smoothstep(0.02, 0.16, heat)*(1.0 - smoothstep(0.8, 1.0, d));
                    c *= 1.5*mix(mix(vec3(0.62,0.07,0.01), vec3(1.0,0.36,0.03), smoothstep(0.04, 0.3, heat)), vec3(1.0,0.82,0.34), smoothstep(0.34, 0.8, heat));` : ""}
                ${look === Look.Spark ? `a = pow(max(1.0 - d, 0.0), 2.2)*2.0*(1.0 - vAge*vAge); c += pow(max(1.0-d, 0.0), 7.0)*0.9;` : ""}
                ${look === Look.Star ? `vec2 u = abs(vUv); float s = max(0.0, 1.0 - u.x*9.0*(0.15+u.y)) * (1.0-u.y) + max(0.0, 1.0 - u.y*9.0*(0.15+u.x))*(1.0-u.x); float tw = 0.5 + 0.5*sin(vAge*40.0 + vSeed*60.0); a = s*tw*(1.0-vAge); c += s*0.4;` : ""}
                ${look === Look.Bubble ? `a = smoothstep(0.5, 0.92, d)*(1.0 - smoothstep(0.92, 1.0, d))*0.8 + smoothstep(0.3, 0.05, length(vUv - vec2(-0.35, 0.4)))*0.95 + 0.10; a *= 1.0 - smoothstep(0.75, 1.0, vAge);` : ""}
                ${look === Look.Drop ? `float rim = smoothstep(0.45, 0.95, d); a = (0.42 + rim*0.5)*(1.0 - smoothstep(0.7, 1.0, vAge))*(1.0-smoothstep(0.94,1.0,d)); c = mix(c, vec3(1.0), smoothstep(0.34, 0.1, length(vUv - vec2(-0.3, 0.4)))); ` : ""}
                ${look === Look.Shape ? `float k = floor(vHue.a*0.5), al = vHue.a - 2.0*k; vec2 p = vUv; a = 0.0;
                    if (k == 0.0) { vec2 h = p*1.22 + vec2(0.0, 0.12); float f = h.x*h.x + h.y*h.y - 1.0; a = 1.0 - smoothstep(-0.03, 0.03, f*f*f - h.x*h.x*h.y*h.y*h.y); c += 0.35*smoothstep(0.34, 0.05, length(p - vec2(-0.36, 0.36))); }
                    else if (k == 1.0) { float w = 0.36*(1.0 - p.x*p.x)*(1.0 - p.x*0.45); a = 1.0 - smoothstep(w - 0.05, w, abs(p.y) + 0.03*sin(p.x*26.0 - abs(p.y)*12.0)); c *= 0.84 + 0.16*smoothstep(0.0, 0.09, abs(p.y)); }
                    else if (k == 2.0) { vec2 b = abs(p)/vec2(1.0, 0.56); float e = max(b.x, b.y); a = 1.0 - smoothstep(0.96, 1.0, e); float in1 = 1.0 - smoothstep(0.78, 0.83, max(b.x + 0.06, b.y)); c = mix(c, vec3(0.42, 0.82, 0.38), in1); c = mix(c, vHue.rgb, 1.0 - smoothstep(0.35, 0.38, d)); c = mix(c, vec3(1.0, 0.55, 0.0), 1.0 - smoothstep(0.23, 0.26, d)); }
                    else if (k == 3.0) a = step(abs(p.x), 0.5)*step(abs(p.y), 0.85);
                    else if (k == 4.0) { float m = abs(mod(atan(p.x, p.y) + 0.62832, 1.25664) - 0.62832), R = 0.5*0.5878/(sin(m) + 0.5*sin(0.62832 - m)); a = 1.0 - smoothstep(R - 0.05, R, d); c += 0.25*(1.0 - d); }
                    else { a = (smoothstep(0.55, 0.93, d)*0.75 + 0.14)*(1.0 - smoothstep(0.94, 1.0, d)) + smoothstep(0.26, 0.05, length(p - vec2(-0.38, 0.42))); c = mix(c, 0.6 + 0.4*cos(6.283*(p.y*0.5 + vSeed + vec3(0.0, 0.33, 0.67))), 0.55*smoothstep(0.4, 0.9, d)); }
                    a *= al*(1.0 - smoothstep(0.72, 1.0, vAge)); gl_FragColor = vec4(c, a);` : "gl_FragColor = vec4(c, a*vHue.a);"} if (gl_FragColor.a < 0.004) discard;
                #include <colorspace_fragment>
                }`,
        });
        this.mesh = new THREE.InstancedMesh(g, m, max); this.mesh.frustumCulled = false; this.mesh.renderOrder = look === Look.Dust ? 6 : 8; scene.add(this.mesh);
        const id = new THREE.Matrix4(); for (let i = 0; i < max; i++) this.mesh.setMatrixAt(i, id);
    }
    add(p: Puff, delay = 0) {
        const i = this.next; this.next = (i + 1) % this.max; this.written++;
        this.birth.setXYZW(i, p.at.x, p.at.y, p.at.z, this.time.value + delay); this.vel.setXYZW(i, p.v.x, p.v.y, p.v.z, p.drag);
        this.hue.setXYZW(i, p.color.r, p.color.g, p.color.b, p.alpha + (p.shape ?? 0) * 2); this.more.setXYZW(i, p.life, p.size, p.grow, p.fall);
    }
    tick(t: number) {
        this.time.value = t;
        if (!this.written) return;
        for (const a of [this.birth, this.vel, this.hue, this.more]) {
            a.clearUpdateRanges();
            if (this.written < this.max && this.from + this.written <= this.max) a.addUpdateRange(this.from * 4, this.written * 4);
            a.needsUpdate = true;
        }
        this.from = this.next; this.written = 0;
    }
}

/** The shapes that buildings fall apart into. */
export const enum Bit { Shard, Tile, Brick, Splinter, Paper, Leaf, Count }
const BOUNCE = [0.25, 0.3, 0.32, 0.25, 0, 0], GRAVITY = [26, 28, 30, 24, 3.2, 4.5], DRAG = [0.25, 0.25, 0.15, 0.4, 1.7, 1.5];

/** Thousands of small pieces that only this screen has. They fall, bounce once or twice, lie still, and shrink away. */
export class Debris {
    private readonly meshes: THREE.InstancedMesh[] = [];
    private readonly hue: THREE.InstancedBufferAttribute[] = [];
    private readonly pos: Float32Array; private readonly vel: Float32Array; private readonly spin: Float32Array; private readonly rot: Float32Array; private readonly size: Float32Array;
    private readonly life: Float32Array; private readonly rest: Uint8Array; private readonly next = new Int32Array(Bit.Count); private live = 0;
    private readonly e = new THREE.Euler(); private readonly q = new THREE.Quaternion(); private readonly p = new THREE.Vector3(); private readonly s = new THREE.Vector3(); private readonly m = new THREE.Matrix4();
    budget = 1;
    constructor(scene: THREE.Object3D, readonly each: number, glass: THREE.Material) {
        const tri = new THREE.BufferGeometry(); tri.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, -0.4, 0, 0.55, -0.2, 0.02, -0.1, 0.6, 0], 3)); tri.setAttribute("normal", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
        const shapes = [tri, new THREE.BoxGeometry(0.9, 0.9, 0.16), new THREE.BoxGeometry(1, 0.6, 0.6), new THREE.BoxGeometry(0.22, 2.2, 0.14), new THREE.PlaneGeometry(0.9, 1.2), new THREE.CircleGeometry(0.6, 6)];
        const solid = new THREE.MeshStandardMaterial({ roughness: 0.6, envMapIntensity: 0.8 }), flat = new THREE.MeshStandardMaterial({ roughness: 0.75, side: THREE.DoubleSide, envMapIntensity: 0.8 });
        const shiny = new THREE.MeshStandardMaterial({ roughness: 0.05, metalness: 0.75, side: THREE.DoubleSide, envMapIntensity: 2 }); void glass;
        for (let k = 0; k < Bit.Count; k++) {
            const mesh = new THREE.InstancedMesh(shapes[k]!, k === Bit.Shard ? shiny : k >= Bit.Paper ? flat : solid, each), hue = new THREE.InstancedBufferAttribute(new Float32Array(each * 3), 3);
            mesh.instanceColor = hue; mesh.frustumCulled = false; mesh.count = each; mesh.receiveShadow = true; mesh.castShadow = k === Bit.Brick || k === Bit.Splinter; mesh.visible = false;
            this.m.makeScale(0, 0, 0); for (let i = 0; i < each; i++) mesh.setMatrixAt(i, this.m);
            mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); hue.setUsage(THREE.DynamicDrawUsage); scene.add(mesh); this.meshes.push(mesh); this.hue.push(hue);
        }
        const n = each * Bit.Count; this.pos = new Float32Array(n * 3); this.vel = new Float32Array(n * 3); this.spin = new Float32Array(n * 3); this.rot = new Float32Array(n * 3); this.size = new Float32Array(n); this.life = new Float32Array(n); this.rest = new Uint8Array(n);
    }
    add(kind: Bit, at: THREE.Vector3, v: THREE.Vector3, size: number, color: THREE.Color, r: () => number) {
        const i = this.next[kind]!, n = kind * this.each + i; this.next[kind] = (i + 1) % this.each;
        if (this.life[n]! <= 0) this.live++;
        this.pos.set([at.x, at.y, at.z], n * 3); this.vel.set([v.x, v.y, v.z], n * 3); this.rot.set([r() * 6, r() * 6, r() * 6], n * 3); this.spin.set([(r() - 0.5) * 16, (r() - 0.5) * 16, (r() - 0.5) * 16], n * 3);
        this.size[n] = size; this.life[n] = 7.5 + r() * 4; this.rest[n] = 0; this.hue[kind]!.setXYZ(i, color.r, color.g, color.b); this.hue[kind]!.needsUpdate = true;
    }
    tick(dt: number, t: number) {
        if (!this.live) return;
        const { pos, vel, rot, spin } = this;
        for (let k = 0; k < Bit.Count; k++) {
            let any = false, moved = false;
            for (let i = 0, n = k * this.each; i < this.each; i++, n++) {
                let life = this.life[n]!; if (life <= 0) continue;
                any = true; this.life[n] = life -= dt; const j = n * 3;
                if (life <= 0) { this.live--; this.m.makeScale(0, 0, 0); this.meshes[k]!.setMatrixAt(i, this.m); moved = true; continue; }
                if (this.rest[n] && life > 0.6) continue;
                moved = true;
                if (!this.rest[n]) {
                    const d = Math.max(0, 1 - DRAG[k]! * dt); vel[j + 1]! -= GRAVITY[k]! * dt; vel[j]! *= d; vel[j + 1]! *= d; vel[j + 2]! *= d;
                    if (k >= Bit.Paper) { vel[j]! += Math.sin(t * 3 + n) * 2.4 * dt; vel[j + 2]! += Math.cos(t * 2.6 + n * 1.7) * 2.4 * dt; }
                    for (let a = 0; a < 3; a++) { pos[j + a]! += vel[j + a]! * dt; rot[j + a]! += spin[j + a]! * dt; }
                    const bed = bedAt(pos[j]!, pos[j + 2]!), wet = bed < WATER_Y, floor = (wet ? WATER_Y - 0.05 : bed + 0.03) + this.size[n]! * 0.08;
                    if (pos[j + 1]! < floor) {
                        pos[j + 1] = floor; const hit = -vel[j + 1]!;
                        if (wet || hit * BOUNCE[k]! < 1.1) { this.rest[n] = 1; rot[j] = k === Bit.Splinter || k === Bit.Shard || k >= Bit.Paper ? Math.PI / 2 : Math.round(rot[j]! / 1.5708) * 1.5708 + (k === Bit.Tile ? 1.5708 : 0); rot[j + 1] = 0; if (k === Bit.Tile) rot[j] = 1.5708; }
                        else { vel[j + 1] = hit * BOUNCE[k]!; vel[j]! *= 0.6; vel[j + 2]! *= 0.6; for (let a = 0; a < 3; a++) spin[j + a]! *= 0.55; }
                    }
                }
                const z = this.size[n]! * Math.min(1, life / 0.6); this.p.fromArray(pos, j);
                this.meshes[k]!.setMatrixAt(i, this.m.compose(this.p, this.q.setFromEuler(this.e.set(rot[j]!, rot[j + 1]!, rot[j + 2]!)), this.s.setScalar(z)));
            }
            this.meshes[k]!.visible = any; if (moved) this.meshes[k]!.instanceMatrix.needsUpdate = true;
        }
    }
    clear() { this.life.fill(0); this.live = 0; for (const m of this.meshes) { m.visible = false; this.m.makeScale(0, 0, 0); for (let i = 0; i < this.each; i++) m.setMatrixAt(i, this.m); m.instanceMatrix.needsUpdate = true; } }
}

/** Soft strips that always face the camera: the streaks behind throws, and the light between a duck and what it holds. */
export class Ribbons {
    private readonly pos: THREE.BufferAttribute; private readonly info: THREE.BufferAttribute; private readonly geo = new THREE.BufferGeometry();
    private n = 0; private k = 0; private readonly time = { value: 0 };
    private readonly a = new THREE.Vector3(); private readonly b = new THREE.Vector3(); private readonly c = new THREE.Vector3();
    constructor(scene: THREE.Object3D, readonly max = 1600) {
        this.pos = new THREE.BufferAttribute(new Float32Array(max * 6), 3); this.info = new THREE.BufferAttribute(new Float32Array(max * 8), 4);
        const idx: number[] = []; for (let i = 0; i < max - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
        this.geo.setAttribute("position", this.pos); this.geo.setAttribute("aInfo", this.info); this.geo.setIndex(idx); this.pos.setUsage(THREE.DynamicDrawUsage); this.info.setUsage(THREE.DynamicDrawUsage);
        const m = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({
            uniforms: { uTime: this.time }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
            vertexShader: "attribute vec4 aInfo; varying vec4 vInfo; void main(){ vInfo = aInfo; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.0); }",
            fragmentShader: `varying vec4 vInfo; uniform float uTime; void main(){ float e = 1.0 - abs(vInfo.x); float flow = 0.72 + 0.28*sin(vInfo.y*9.0 - uTime*11.0);
                // The edge of a triangle can come out a little below zero, and a power of that is black
                e = max(e, 0.0); vec3 c = mix(vec3(0.03,0.48,1.0), vec3(1.25,1.5,1.6), smoothstep(0.35, 0.85, e)); float a = smoothstep(0.0, 0.5, e)*vInfo.z*mix(1.0, flow, min(vInfo.w, 1.0));
                // A flow of 2 is a rainbow
                if (vInfo.w > 1.5) { float b = floor(clamp(vInfo.x*0.5 + 0.5, 0.0, 0.999)*6.0); c = b < 1.0 ? vec3(0.9,0.05,0.09) : b < 2.0 ? vec3(1.0,0.32,0.02) : b < 3.0 ? vec3(1.0,0.72,0.04) : b < 4.0 ? vec3(0.1,0.64,0.1) : b < 5.0 ? vec3(0.04,0.38,1.0) : vec3(0.38,0.12,1.0); a = vInfo.z*smoothstep(0.0, 0.06, e); }
                gl_FragColor = vec4(c, a);
                #include <colorspace_fragment>
                }`,
        }));
        m.frustumCulled = false; m.renderOrder = 7; scene.add(m);
    }
    begin(t: number) { this.time.value = t; this.n = this.k = 0; }
    /** points run from one end to the other. */
    strip(points: readonly THREE.Vector3[], eye: THREE.Vector3, width: (f: number) => number, alpha: (f: number) => number, flow = 1) {
        if (points.length < 2 || this.n + points.length + 2 > this.max) return;
        const put = (p: THREE.Vector3, side: THREE.Vector3, w: number, f: number, al: number) => { const i = this.n++; this.pos.setXYZ(i * 2, p.x + side.x * w, p.y + side.y * w, p.z + side.z * w); this.pos.setXYZ(i * 2 + 1, p.x - side.x * w, p.y - side.y * w, p.z - side.z * w); this.info.setXYZW(i * 2, 1, f, al, flow); this.info.setXYZW(i * 2 + 1, -1, f, al, flow); };
        points.forEach((p, i) => {
            const q = points[Math.min(points.length - 1, i + 1)]!, o = points[Math.max(0, i - 1)]!; this.a.copy(q).sub(o); this.b.copy(eye).sub(p); this.c.crossVectors(this.a, this.b); if (this.c.lengthSq() < 1e-9) this.c.set(1, 0, 0); this.c.normalize();
            const f = i / (points.length - 1), w = width(f);
            if (i === 0 && this.n) put(p, this.c, 0, f, 0); // a seam of no width joins this strip to the last one
            put(p, this.c, w, f, alpha(f));
            if (i === points.length - 1) put(p, this.c, 0, f, 0);
        });
    }
    end() { this.geo.setDrawRange(0, Math.max(0, this.n - 1) * 6); this.pos.needsUpdate = this.info.needsUpdate = true; void this.k; }
}
export const rnd = random(99);

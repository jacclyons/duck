import * as THREE from "three";
import { DUCK_RADIUS } from "../match/tuning.js";
import { SUN } from "./art/sky.js";

const FULL = "varying vec2 vUv; void main() { vUv = position.xy*0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }";
const DEPTH = `uniform highp sampler2D uDepth; uniform vec2 uRange;
    float far(vec2 uv) { float d = texture2D(uDepth, uv).x; return d >= 1.0 ? 1e5 : uRange.x*uRange.y/(uRange.y - d*(uRange.y - uRange.x)); }`;
type Uniforms = Record<string, THREE.IUniform>;

/**
 * Everything between the drawn scene and the screen: soft shading where surfaces meet, a glow around true
 * highlights, and a small lens flare toward the sun. The low setting skips it all and draws straight to the screen.
 */
export class Post {
    private readonly stage = new THREE.Scene(); private readonly flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    private readonly tri: THREE.Mesh; private main: THREE.WebGLRenderTarget | null = null;
    private ao: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget] | null = null; private glow: THREE.WebGLRenderTarget[] = [];
    private readonly range = { value: new THREE.Vector2() }; private readonly depth: THREE.IUniform = { value: null };
    private readonly shade; private readonly soften; private readonly down; private readonly up; private readonly out;
    private readonly size = new THREE.Vector2(); private readonly sun = new THREE.Vector3();
    on = true; private fine = false;

    constructor(private readonly r: THREE.WebGLRenderer) {
        const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
        this.tri = new THREE.Mesh(g); this.tri.frustumCulled = false; this.stage.add(this.tri);
        const make = (fragmentShader: string, uniforms: Uniforms, more: THREE.ShaderMaterialParameters = {}) => new THREE.ShaderMaterial({ vertexShader: FULL, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...more });
        this.shade = make(`precision highp float; varying vec2 vUv; ${DEPTH} uniform vec2 uView, uStep, uFade; uniform int uCount;
            // This runs at half the size, so a pixel's middle is the corner of four. Each sample goes to one's middle, or the place and its depth disagree and flat walls get stripes
            vec2 snap(vec2 uv) { return (floor(uv/uStep + 0.01) + 0.5)*uStep; }
            vec3 at(vec2 uv) { uv = snap(uv); float z = far(uv); return vec3((uv*2.0 - 1.0)*uView*z, -z); }
            void main() {
                float z = far(snap(vUv)); if (z > 140.0) { gl_FragColor = vec4(1.0, min(z, 900.0), 0.0, 1.0); return; }
                vec3 p = at(vUv), a = at(vUv + vec2(uStep.x, 0.0)) - p, b = p - at(vUv - vec2(uStep.x, 0.0)), c = at(vUv + vec2(0.0, uStep.y)) - p, d = p - at(vUv - vec2(0.0, uStep.y));
                vec3 n = normalize(cross(abs(a.z) < abs(b.z) ? a : b, abs(c.z) < abs(d.z) ? c : d));
                float turn = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))*6.2831, reach = 0.95, sum = 0.0;
                vec2 wide = min(vec2(reach)/(uView*z*2.0), vec2(0.12));
                for (int i = 0; i < uCount; i++) {
                    float f = (float(i) + 0.5)/float(uCount), t = turn + float(i)*2.39996; vec3 v = at(vUv + vec2(cos(t), sin(t))*sqrt(f)*wide) - p;
                    float l = length(v); sum += max(0.0, dot(n, v)/max(l, 1e-3) - 0.12 - z*0.0012)*smoothstep(reach*1.5, reach*0.25, l);
                }
                float k = 1.0 - min(1.0, sum/float(uCount)*2.1); gl_FragColor = vec4(mix(k, 1.0, smoothstep(uFade.x, uFade.y, z)), z, 0.0, 1.0);
            }`, { uDepth: this.depth, uRange: this.range, uView: { value: new THREE.Vector2() }, uStep: { value: new THREE.Vector2() }, uFade: { value: new THREE.Vector2(70, 140) }, uCount: { value: 8 } });
        this.soften = make(`varying vec2 vUv; uniform sampler2D uMap; uniform vec2 uStep; void main() {
                vec2 m = texture2D(uMap, vUv).xy; float sum = m.x, w = 1.0;
                for (int y = -2; y < 2; y++) for (int x = -2; x < 2; x++) { vec2 s = texture2D(uMap, vUv + (vec2(x, y) + 0.5)*uStep).xy; float k = max(0.0, 1.0 - abs(s.y - m.y)/(0.25 + m.y*0.03)); sum += s.x*k; w += k; }
                gl_FragColor = vec4(sum/w, m.y, 0.0, 1.0); }`, { uMap: { value: null }, uStep: { value: new THREE.Vector2() } });
        this.down = make(`varying vec2 vUv; uniform sampler2D uMap; uniform vec2 uStep; uniform float uFirst; vec3 tap(vec2 o) { return min(texture2D(uMap, vUv + o*uStep).rgb, vec3(12.0)); }
            void main() { vec3 c = tap(vec2(0.0))*0.5 + (tap(vec2(-1.0)) + tap(vec2(1.0)) + tap(vec2(1.0, -1.0)) + tap(vec2(-1.0, 1.0)))*0.125;
                if (uFirst > 0.5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(1.15, 2.6, l)*min(1.0, 5.0/l); } gl_FragColor = vec4(c, 1.0); }`, { uMap: { value: null }, uStep: { value: new THREE.Vector2() }, uFirst: { value: 0 } });
        this.up = make(`varying vec2 vUv; uniform sampler2D uMap; uniform vec2 uStep; vec3 tap(float x, float y) { return texture2D(uMap, vUv + vec2(x, y)*uStep).rgb; }
            void main() { gl_FragColor = vec4((tap(0.0, 0.0)*4.0 + (tap(1.0, 0.0) + tap(-1.0, 0.0) + tap(0.0, 1.0) + tap(0.0, -1.0))*2.0 + tap(1.0, 1.0) + tap(-1.0, 1.0) + tap(1.0, -1.0) + tap(-1.0, -1.0))/16.0, 1.0); }`, { uMap: { value: null }, uStep: { value: new THREE.Vector2() } }, { blending: THREE.AdditiveBlending, transparent: true });
        this.out = make(`varying vec2 vUv; varying float vSeen; uniform sampler2D uMap, uAo, uGlow; uniform vec3 uSun; uniform float uWide, uUnder, uTime;
            float disc(vec2 p, float at, float r, float soft) { vec2 s = uSun.xy*at; return smoothstep(r, r*soft, length((p - s)*vec2(uWide, 1.0))); }
            void main() {
                vec2 uv = vUv + uUnder*vec2(sin(vUv.y*17.0 + uTime*1.5), cos(vUv.x*13.0 + uTime*1.2))*0.0016; // water bends the light a little
                vec3 c = texture2D(uMap, uv).rgb; c *= mix(vec3(0.40, 0.50, 0.68), vec3(1.0), texture2D(uAo, uv).x); c += texture2D(uGlow, uv).rgb*0.34;
                if (vSeen > 0.001) {
                    vec2 p = vUv*2.0 - 1.0; float d = length((p - uSun.xy)*vec2(uWide, 1.0));
                    c += vec3(1.0, 0.86, 0.58)*vSeen*(0.34*exp(-d*3.4) + 0.05*exp(-d*1.1));
                    c += vSeen*(vec3(0.30, 0.75, 1.0)*disc(p, 0.45, 0.045, 0.7)*0.10 + vec3(1.0, 0.75, 0.3)*disc(p, 0.18, 0.085, 0.8)*0.06 + vec3(0.5, 1.0, 0.55)*disc(p, -0.24, 0.055, 0.6)*0.08 + vec3(0.65, 0.55, 1.0)*disc(p, -0.62, 0.15, 0.85)*0.055);
                }
                gl_FragColor = vec4(c, 1.0);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
            }`, { uMap: { value: null }, uAo: { value: null }, uGlow: { value: null }, uSun: { value: new THREE.Vector3() }, uWide: { value: 1 }, uUnder: { value: 0 }, uTime: { value: 0 }, uDepth: this.depth }, {
            toneMapped: true,
            vertexShader: `varying vec2 vUv; varying float vSeen; uniform highp sampler2D uDepth; uniform vec3 uSun; uniform float uWide; void main() { vUv = position.xy*0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0);
                float n = 0.0; for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { vec2 uv = uSun.xy*0.5 + 0.5 + vec2(float(x)/uWide, float(y))*0.006; n += step(1.0, texture2D(uDepth, clamp(uv, 0.001, 0.999)).x); }
                vec2 e = smoothstep(vec2(1.15), vec2(0.85), abs(uSun.xy)); vSeen = uSun.z*n/25.0*e.x*e.y; }`,
        });
        r.debug.checkShaderErrors = import.meta.env.DEV;
    }
    setQuality(on: boolean, fine: boolean) { this.on = on; this.fine = fine; this.shade.uniforms.uCount!.value = fine ? 14 : 8; this.resize(); }
    resize() {
        for (const t of [this.main, ...(this.ao ?? []), ...this.glow]) { t?.depthTexture?.dispose(); t?.dispose(); } this.main = null; this.ao = null; this.glow = [];
        if (!this.on) return;
        const { x: w, y: h } = this.r.getDrawingBufferSize(this.size), half = { type: THREE.HalfFloatType, depthBuffer: false } as const;
        if (!w || !h) return;
        this.main = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
        const aw = Math.ceil(w / 2), ah = Math.ceil(h / 2); this.ao = [0, 1].map(() => new THREE.WebGLRenderTarget(aw, ah, { ...half, format: THREE.RGFormat })) as unknown as [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
        for (let i = 1; i <= 6; i++) this.glow.push(new THREE.WebGLRenderTarget(Math.max(2, w >> i), Math.max(2, h >> i), half));
    }
    private pass(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null, clear = true) { this.tri.material = m; this.r.autoClear = clear; this.r.setRenderTarget(to); this.r.render(this.stage, this.flat); this.r.autoClear = true; }
    /** Shading fades out before the haze hides what it is on. */
    under(on: boolean, t: number) { const u = this.out.uniforms; u.uUnder!.value = on ? 1 : 0; u.uTime!.value = t; this.shade.uniforms.uFade!.value.set(on ? 8 : 70, on ? 40 : 140); }
    /** Makes what is drawn or compiled next go where the scene goes. */
    aim() { this.r.setRenderTarget(this.on ? this.main : null); }
    render(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
        const { main, ao, glow, r } = this; if (!this.on || !main || !ao) { r.setRenderTarget(null); r.render(scene, camera); return; }
        r.setRenderTarget(main); r.render(scene, camera);
        this.depth.value = main.depthTexture; this.range.value.set(camera.near, camera.far);
        const tall = Math.tan((camera.fov * Math.PI) / 360), step = (m: THREE.ShaderMaterial, t: THREE.WebGLRenderTarget) => m.uniforms.uStep!.value.set(1 / t.width, 1 / t.height);
        this.shade.uniforms.uView!.value.set(tall * camera.aspect, tall); step(this.shade, main); this.pass(this.shade, ao[0]);
        this.soften.uniforms.uMap!.value = ao[0].texture; step(this.soften, ao[0]); this.pass(this.soften, ao[1]);
        let from = main; this.down.uniforms.uFirst!.value = 1;
        for (const t of glow) { this.down.uniforms.uMap!.value = from.texture; step(this.down, from); this.pass(this.down, t); this.down.uniforms.uFirst!.value = 0; from = t; }
        for (let i = glow.length - 1; i > 0; i--) { this.up.uniforms.uMap!.value = glow[i]!.texture; step(this.up, glow[i]!); this.pass(this.up, glow[i - 1]!, false); }
        const u = this.out.uniforms, s = this.sun.copy(SUN).multiplyScalar(1500).add(camera.position), ahead = s.clone().sub(camera.position).dot(camera.getWorldDirection(new THREE.Vector3())) > 0; s.project(camera);
        u.uMap!.value = main.texture; u.uAo!.value = ao[1].texture; u.uGlow!.value = glow[0]!.texture; u.uWide!.value = camera.aspect; u.uSun!.value.set(s.x, s.y, ahead ? 1 : 0);
        this.pass(this.out, null);
    }
}

/** A soft dark patch under each duck, on whatever is beneath it. */
export class Patches {
    private readonly mesh: THREE.InstancedMesh; private readonly m = new THREE.Matrix4(); private readonly fade: THREE.InstancedBufferAttribute; private n = 0;
    constructor(scene: THREE.Object3D) {
        const g = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2); this.fade = new THREE.InstancedBufferAttribute(new Float32Array(48), 1); g.setAttribute("aFade", this.fade);
        this.mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6,
            vertexShader: "attribute float aFade; varying vec2 vP; varying float vFade; void main() { vP = position.xz; vFade = aFade; gl_Position = projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position, 1.0); }",
            fragmentShader: "varying vec2 vP; varying float vFade; void main() { float d = 1.0 - smoothstep(0.05, 1.0, length(vP)); gl_FragColor = vec4(0.02, 0.06, 0.14, d*d*vFade); }" }), 48);
        this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; scene.add(this.mesh);
    }
    begin() { this.n = 0; }
    add(x: number, y: number, z: number, above: number) { if (this.n >= 48 || above > 14) return; const r = DUCK_RADIUS * 1.6 + above * 0.05; this.m.makeScale(r, 1, r).setPosition(x, y + 0.025, z); this.mesh.setMatrixAt(this.n, this.m); this.fade.setX(this.n++, 0.62 / (1 + above * 0.5)); }
    end() { this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = true; this.fade.needsUpdate = true; }
}

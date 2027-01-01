import * as THREE from "three";
import { makeAtlas } from "./art/atlas.js";
import type { Mats } from "./art/buildings.js";
import { makeGround } from "./art/ground.js";
import { random } from "./art/kit.js";
import { makeSky, SUN } from "./art/sky.js";
import { Post } from "./post.js";
import { MURK, sea, Underwater } from "./underwater.js";

export type Quality = "low" | "medium" | "high";
const FAR = 2400;

/** Spiderwebs and flakes for cracked panels: four patterns in one texture. */
function crackTexture(): THREE.Texture {
    const c = document.createElement("canvas"); c.width = c.height = 1024; const x = c.getContext("2d")!, r = random(23);
    for (let n = 0; n < 4; n++) {
        x.save(); x.beginPath(); x.rect((n % 2) * 512, (n >> 1) * 512, 512, 512); x.clip(); x.translate((n % 2) * 512, (n >> 1) * 512);
        const cx = 190 + r() * 130, cy = 190 + r() * 130, arms = 13, ways: number[] = [];
        for (let i = 0; i < arms; i++) ways.push((i / arms) * 6.283 + (r() - 0.5) * 0.35);
        for (const pass of [0, 1]) {
            x.strokeStyle = pass ? "rgba(58,84,110,.95)" : "rgba(255,255,255,.9)"; x.lineWidth = pass ? 3 : 7; x.lineJoin = "round";
            const q = random(50 + n);
            for (const a of ways) { x.beginPath(); x.moveTo(cx, cy); let px = cx, py = cy, t = a; for (let i = 0; i < 7; i++) { t += (q() - 0.5) * 0.7; px += Math.cos(t) * (26 + q() * 26); py += Math.sin(t) * (26 + q() * 26); x.lineTo(px, py); } x.stroke(); }
            for (let k = 1; k < 5; k++) { x.beginPath(); ways.forEach((a, i) => { const d = k * 38 * (0.85 + q() * 0.3), px = cx + Math.cos(a) * d, py = cy + Math.sin(a) * d; if (i === 0 || q() < 0.24) x.moveTo(px, py); else x.lineTo(px, py); }); x.stroke(); }
        }
        // Places where the surface flaked off
        for (let i = 0; i < 7; i++) { const a = r() * 6.28, d = 40 + r() * 170, px = cx + Math.cos(a) * d, py = cy + Math.sin(a) * d; x.fillStyle = "rgba(150,168,182,.95)"; x.beginPath(); for (let k = 0; k < 7; k++) { const t = (k / 7) * 6.283, q = 9 + r() * 20; x.lineTo(px + Math.cos(t) * q, py + Math.sin(t) * q); } x.fill(); }
        x.restore();
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
}

/** The renderer, the light, the sky and the island. */
export class Stage {
    readonly renderer: THREE.WebGLRenderer;
    readonly post: Post;
    readonly scene = new THREE.Scene();
    readonly camera = new THREE.PerspectiveCamera(75, 1, 0.12, FAR);
    readonly sun = new THREE.DirectionalLight("#fff0cf", 3.5);
    readonly atlas: ReturnType<typeof makeAtlas>;
    readonly mats: Mats;
    readonly env: THREE.Texture;
    private readonly sky = makeSky();
    private readonly ground: ReturnType<typeof makeGround>;
    private readonly focus = new THREE.Vector3();
    private readonly haze = new THREE.Fog("#c9ecfb", 260, 1300);
    private readonly fill = new THREE.HemisphereLight("#b9dcff", "#d3dbd6", 0.78);
    private readonly water: Underwater;
    private under = false;
    quality: Quality = "medium";
    private reach = 85;

    constructor(readonly canvas: HTMLCanvasElement) {
        const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" }));
        r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 0.98;
        r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
        r.info.autoReset = false;
        this.post = new Post(r);
        const aniso = Math.min(8, r.capabilities.getMaxAnisotropy());
        this.env = this.sky.env(r);
        this.scene.environment = this.env; this.scene.environmentIntensity = 0.5;
        this.scene.fog = this.haze;
        this.scene.add(this.sky.mesh, this.sun, this.sun.target, this.fill);
        this.sun.castShadow = true; this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.06; this.sun.shadow.intensity = 0.8;
        this.atlas = makeAtlas(aniso);
        const { map, bump } = this.atlas;
        this.mats = {
            facade: new THREE.MeshStandardMaterial({ vertexColors: true, map, bumpMap: bump, bumpScale: 1.6, roughness: 0.62, envMapIntensity: 0.9 }),
            glass: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.82, roughness: 0.045, envMapIntensity: 1.75, side: THREE.DoubleSide }),
            clear: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.1, roughness: 0.03, envMapIntensity: 1.8, transparent: true, opacity: 0.34, depthWrite: false, side: THREE.DoubleSide }),
            crack: new THREE.MeshStandardMaterial({ map: crackTexture(), transparent: true, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
        };
        this.ground = makeGround(this.scene, this.mats.facade, aniso);
        this.water = new Underwater(this.scene);
        this.setQuality("medium");
        addEventListener("resize", () => this.resize());
        this.resize();
    }
    get wind() { return this.ground.wind; }

    setQuality(q: Quality) {
        this.quality = q;
        const size = q === "low" ? 1024 : q === "medium" ? 2048 : 4096, s = this.sun.shadow;
        this.reach = q === "low" ? 55 : q === "medium" ? 80 : 110;
        s.mapSize.set(size, size); s.map?.dispose(); s.map = null;
        const c = s.camera; c.left = c.bottom = -this.reach; c.right = c.top = this.reach; c.near = 1; c.far = 420; c.updateProjectionMatrix();
        this.resize(); this.post.setQuality(q !== "low", q === "high");
    }
    resize() {
        const w = innerWidth, h = innerHeight, cap = this.quality === "low" ? 0.85 : this.quality === "medium" ? 1.3 : 2;
        this.renderer.setPixelRatio(Math.min(devicePixelRatio, cap)); this.renderer.setSize(w, h, false); this.post.resize();
        this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    }
    /** The haze and the light change at the surface. */
    private dive(under: boolean) {
        this.under = under; [this.haze.near, this.haze.far] = under ? MURK : [260, 1300]; if (!under) this.haze.color.set("#c9ecfb");
        this.camera.far = under ? MURK[1] + 20 : FAR; this.camera.updateProjectionMatrix(); // the city behind the haze isn't drawn
        this.sun.color.set(under ? "#c8fff2" : "#fff0cf"); this.sun.intensity = under ? 2.5 : 3.5; this.scene.environmentIntensity = under ? 0.3 : 0.5;
        this.fill.color.set(under ? "#7fe0f2" : "#b9dcff"); this.fill.groundColor.set(under ? "#4f9fb8" : "#d3dbd6"); this.fill.intensity = under ? 1.15 : 0.78;
    }
    render() { this.post.render(this.scene, this.camera); }
    /** Draws everything once, hidden things and shadows too, so that no shader is built in the middle of play. */
    async warm() {
        const back: (() => void)[] = [], spare = new THREE.BoxGeometry(), n = spare.attributes.position!.count;
        spare.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
        // Nothing is cracked or falling yet, so those need something to be drawn on
        const samples = Object.values(this.mats).flatMap((m: THREE.Material) => [true, false].map((shadow) => { const o = new THREE.Mesh(spare, m); o.castShadow = shadow; o.receiveShadow = true; o.position.y = -60; return o; }));
        this.scene.add(...samples);
        this.scene.traverse((o) => { const { visible, frustumCulled } = o, many = o instanceof THREE.InstancedMesh ? o : null, n = many?.count ?? 0; back.push(() => { o.visible = visible; o.frustumCulled = frustumCulled; if (many) many.count = n; }); o.visible = true; o.frustumCulled = false; if (many && n === 0) many.count = 1; });
        this.post.aim(); await this.renderer.compileAsync(this.scene, this.camera); this.render(); for (const f of back) f(); this.scene.remove(...samples); spare.dispose();
    }
    /** Moves the shadows with the view, in whole texels so that their edges don't crawl. */
    frame(t: number, eye: THREE.Vector3, look: THREE.Vector3) {
        const under = this.water.tick(t, eye); this.sky.tick(t, under ? sea.color.value : null); this.ground.tick(t, eye); this.post.under(under, t);
        if (under !== this.under) this.dive(under);
        if (under) this.haze.color.copy(sea.color.value);
        const f = this.focus.copy(look).setY(0); if (f.lengthSq() > 0) f.normalize(); f.multiplyScalar(this.reach * 0.55).add(eye); f.y = Math.min(eye.y * 0.5, 30);
        const texel = (this.reach * 2) / this.sun.shadow.mapSize.x, m = new THREE.Matrix4().lookAt(SUN, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)), i = m.clone().invert();
        f.applyMatrix4(i); f.x = Math.round(f.x / texel) * texel; f.y = Math.round(f.y / texel) * texel; f.applyMatrix4(m);
        this.sun.target.position.copy(f); this.sun.position.copy(f).addScaledVector(SUN, 200); this.sun.target.updateMatrixWorld();
    }
}

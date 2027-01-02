import * as THREE from "three";
import { makeAtlas } from "./art/atlas.js";
import type { Mats } from "./art/buildings.js";
import { MapId } from "../match/land.js";
import { WATER_Y } from "../match/tuning.js";
import { makeGround, setAniso } from "./art/ground.js";
import { makeIsles } from "./art/isles.js";
import { random } from "./art/kit.js";
import { makeLab } from "./art/lab.js";
import { type Cone, type Plank, setLand, shown, wind } from "./art/land.js";
import { snowy } from "./art/panels.js";
import { makeSky, makeWater, setSky, SUN } from "./art/sky.js";
import { makeSnow } from "./art/snow.js";
import { type Theme, THEMES } from "./art/themes.js";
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

/** The renderer, the light, the sky and the islands. */
export class Stage {
    readonly renderer: THREE.WebGLRenderer;
    readonly post: Post;
    readonly scene = new THREE.Scene();
    readonly camera = new THREE.PerspectiveCamera(75, 1, 0.12, FAR);
    readonly sun = new THREE.DirectionalLight("#fff0cf", 3.5);
    readonly atlas: ReturnType<typeof makeAtlas>;
    readonly mats: Mats;
    private env: THREE.Texture | null = null;
    private readonly sky = makeSky();
    /** The ground of each map that was on the screen so far. */
    private readonly grounds = new Map<number, { group: THREE.Group; tick: ((t: number) => void) | undefined }>();
    private readonly surf = makeWater(new THREE.CircleGeometry(1900, 96).rotateX(-Math.PI / 2), null, 0);
    private theme: Theme = THEMES[0]!;
    private readonly lit = { value: 0 };
    private readonly focus = new THREE.Vector3();
    private readonly haze = new THREE.Fog("#c9ecfb", 260, 1300);
    private readonly fill = new THREE.HemisphereLight("#b9dcff", "#d3dbd6", 0.78);
    private readonly water: Underwater;
    /** The camera is under water. */
    under = false;
    quality: Quality = "medium";
    private reach = 85;

    constructor(readonly canvas: HTMLCanvasElement) {
        const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" }));
        r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 0.98;
        r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
        r.info.autoReset = false;
        this.post = new Post(r);
        const aniso = Math.min(8, r.capabilities.getMaxAnisotropy());
        this.scene.fog = this.haze;
        this.surf.mesh.position.y = WATER_Y; this.surf.mesh.renderOrder = 1;
        this.scene.add(this.sky.mesh, this.sun, this.sun.target, this.fill, this.surf.mesh);
        this.sun.castShadow = true; this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.06; this.sun.shadow.intensity = 0.8;
        this.atlas = makeAtlas(aniso);
        const { map, bump } = this.atlas;
        this.mats = {
            facade: new THREE.MeshStandardMaterial({ vertexColors: true, map, bumpMap: bump, bumpScale: 1.6, roughness: 0.62, envMapIntensity: 0.9 }),
            glass: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.82, roughness: 0.045, envMapIntensity: 1.75, side: THREE.DoubleSide }),
            clear: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.1, roughness: 0.03, envMapIntensity: 1.8, transparent: true, opacity: 0.34, depthWrite: false, side: THREE.DoubleSide }),
            crack: new THREE.MeshStandardMaterial({ map: crackTexture(), transparent: true, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
        };
        // In the evening some of the windows are lit
        this.mats.glass.onBeforeCompile = (s) => {
            s.uniforms.uLit = this.lit; s.vertexShader = "varying vec3 vRoom;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vRoom = vec3((position.xz + 300.0)/3.0, position.y/3.2);");
            s.fragmentShader = "uniform float uLit; varying vec3 vRoom;\n" + s.fragmentShader.replace("#include <opaque_fragment>", `
                if (uLit > 0.0) { vec3 room = floor(vRoom + 0.001); float on = fract(sin(dot(room, vec3(12.99, 78.23, 37.72)))*43758.5); outgoingLight = mix(outgoingLight, mix(vec3(1.0, 0.36, 0.05), vec3(1.0, 0.56, 0.16), fract(on*17.0))*(1.25 - 0.45*fract(vRoom.z)), step(0.55, on)*uLit); }
            #include <opaque_fragment>`);
        };
        setAniso(aniso);
        this.water = new Underwater(this.scene);
        this.setQuality("medium");
        addEventListener("resize", () => this.resize());
        addEventListener("orientationchange", () => setTimeout(() => this.resize(), 350)); // iOS says the old size until it has turned
        this.resize();
    }
    readonly wind = wind;

    /** Puts a map on the screen: its ground, its light, its air and its water. */
    show(map: number, cones: readonly Cone[], planks: readonly Plank[]) {
        const t = (this.theme = THEMES[map] ?? THEMES[0]!); shown.map = map; snowy.on = t.snow > 0;
        setLand(cones); setSky(t); this.env?.dispose(); this.scene.environment = this.env = this.sky.env(this.renderer);
        for (const g of this.grounds.values()) g.group.visible = false;
        let g = this.grounds.get(map);
        if (!g) {
            const group = new THREE.Group(), { facade } = this.mats;
            g = { group, tick: map === MapId.Keys ? void makeIsles(group, facade, cones, planks) : map === MapId.Peak ? void makeSnow(group, facade, cones) : map === MapId.Lab ? void makeLab(group, cones) : makeGround(group, facade) };
            this.grounds.set(map, g); this.scene.add(group);
        }
        g.group.visible = true; this.lit.value = t.lamps; this.water.grow(t); this.dive(this.under);
    }

    setQuality(q: Quality) {
        this.quality = q;
        const size = q === "low" ? 1024 : q === "medium" ? 2048 : 4096, s = this.sun.shadow;
        this.reach = q === "low" ? 55 : q === "medium" ? 80 : 110;
        s.mapSize.set(size, size); s.map?.dispose(); s.map = null;
        const c = s.camera; c.left = c.bottom = -this.reach; c.right = c.top = this.reach; c.near = 1; c.far = 420; c.updateProjectionMatrix();
        this.resize(); this.post.setQuality(q !== "low", q === "high");
    }
    resize() {
        // A phone has few points and many pixels to each, so it takes more of them for a sharp picture
        const w = innerWidth, h = innerHeight, phone = Math.min(w, h) < 600, cap = this.quality === "low" ? (phone ? 1.25 : 0.85) : this.quality === "medium" ? (phone ? 1.75 : 1.3) : phone ? 2.5 : 2;
        this.renderer.setPixelRatio(Math.min(devicePixelRatio, cap)); this.renderer.setSize(w, h, false); this.post.resize();
        this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    }
    /** The haze and the light change at the surface. */
    private dive(under: boolean) {
        const t = this.theme, dim = Math.min(1, t.power / 3.5); this.under = under; [this.haze.near, this.haze.far] = under ? MURK : [t.near, t.end]; if (!under) this.haze.color.set(t.haze);
        this.camera.far = under ? MURK[1] + 20 : FAR; this.camera.updateProjectionMatrix(); // the city behind the haze isn't drawn
        this.sun.color.set(under ? "#c8fff2" : t.light); this.sun.intensity = under ? 2.5 * dim : t.power; this.scene.environmentIntensity = under ? 0.3 : t.env;
        this.fill.color.set(under ? "#7fe0f2" : t.above); this.fill.groundColor.set(under ? "#4f9fb8" : t.below); this.fill.intensity = under ? 1.15 * dim : t.fill;
        this.sun.shadow.intensity = under && t.sun.y < 0.5 ? 0.3 : 0.8; // long evening shadows would be stripes on the seabed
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
        const under = this.water.tick(t, eye); this.sky.tick(t, under ? sea.color.value : null); this.surf.tick(t); this.surf.mesh.position.set(eye.x, WATER_Y, eye.z); wind.value = t; this.grounds.get(shown.map)?.tick?.(t); this.post.under(under, t);
        if (under !== this.under) this.dive(under);
        if (under) this.haze.color.copy(sea.color.value);
        const f = this.focus.copy(look).setY(0); if (f.lengthSq() > 0) f.normalize(); f.multiplyScalar(this.reach * 0.55).add(eye); f.y = Math.min(eye.y * 0.5, 30);
        const texel = (this.reach * 2) / this.sun.shadow.mapSize.x, m = new THREE.Matrix4().lookAt(SUN, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)), i = m.clone().invert();
        f.applyMatrix4(i); f.x = Math.round(f.x / texel) * texel; f.y = Math.round(f.y / texel) * texel; f.applyMatrix4(m);
        this.sun.target.position.copy(f); this.sun.position.copy(f).addScaledVector(SUN, 200); this.sun.target.updateMatrixWorld();
    }
}

import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { partsOf } from "./art/outfits.js";
import { Crowd, paintTime, vinyl } from "./art/vinyl.js";
import { BARE, type Item, type Look, RAINBOW, type Slot } from "./catalog.js";
import { DRAWN, PALETTE } from "./ducks.js";
import { Flair } from "./flair.js";
import { type Going, Outfits, paintOf } from "./outfits.js";
import { Look as Puffs, Particles, Ribbons } from "./particles.js";

/** The stage is this high up, because the particles stop at the sea and at the ground. */
const UP = 50, FEET = UP - 1.2 * DRAWN;
/** Which way the duck turns to show each part of an outfit. 0 faces the camera. */
const FACING: Record<Slot, number> = { hat: -0.45, face: -0.3, neck: -0.25, back: 2.5, paint: -0.6, trail: 0, burst: -0.35 };
const ROUND = 1.5, LAP = 5.2; // the circle a duck runs to show a trail, and its speed

/** Draws the player's duck for the shop and the menu, and a picture of each item. It has its own renderer and only works while somebody looks. */
export class Booth {
    readonly canvas = document.createElement("canvas");
    private readonly r: THREE.WebGLRenderer; private readonly scene = new THREE.Scene(); private readonly camera = new THREE.PerspectiveCamera(26, 1, 0.1, 60);
    private readonly shelf = new THREE.Scene(); private readonly env: THREE.Texture;
    private readonly crowd: Crowd; private readonly outfits: Outfits; private readonly flair: Flair; private readonly puffs: Particles[]; private readonly ribbons: Ribbons; private readonly patch: THREE.Mesh;
    private readonly m = new THREE.Matrix4(); private readonly q = new THREE.Quaternion(); private readonly hq = new THREE.Quaternion(); private readonly e = new THREE.Euler(); private readonly p = new THREE.Vector3(); private readonly s = new THREE.Vector3(); private readonly speed = new THREE.Vector3(); private readonly go: Going = { forward: 0, side: 0, up: 0, grounded: true };
    private readonly pictures = new Map<number, string>();
    /** What the duck on show wears, which may not be bought yet. */
    look: Look = { ...BARE }; slot: Slot = "hat"; seat = 0;
    private turn = FACING.hat; private spun = 0; private time = 0; private last = 0; private stepped = 0; private burstAt = 0; private hop = 0; private far = 6; private running = false;

    constructor(duck: THREE.BufferGeometry, map: THREE.Texture, bump: THREE.Texture) {
        this.r = new THREE.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: true }); this.r.toneMapping = THREE.NeutralToneMapping; this.r.setPixelRatio(1);
        const maker = new THREE.PMREMGenerator(this.r), room = new RoomEnvironment(); this.env = maker.fromScene(room, 0.03).texture; maker.dispose(); room.dispose();
        for (const s of [this.scene, this.shelf]) {
            const k = s === this.shelf ? 0.55 : 0.6; s.environment = this.env; s.environmentIntensity = 0.75 * k;
            const sun = new THREE.DirectionalLight("#fff6dc", 2.4 * k), rim = new THREE.DirectionalLight("#9fdcff", 1.3 * k); sun.position.set(-2.4, 4, 4); rim.position.set(4, 1, -2); s.add(sun, rim, new THREE.HemisphereLight("#dff3ff", "#ffe3a0", 0.9 * k));
        }
        this.crowd = new Crowd(duck, vinyl(map, bump, true), 1, true); this.crowd.mesh.castShadow = this.crowd.mesh.receiveShadow = false; this.scene.add(this.crowd.mesh); this.outfits = new Outfits(this.scene);
        const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d")!, f = g.createRadialGradient(32, 32, 4, 32, 32, 32); f.addColorStop(0, "#1b4f7380"); f.addColorStop(1, "#1b4f7300"); g.fillStyle = f; g.fillRect(0, 0, 64, 64);
        this.patch = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.3).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); this.scene.add(this.patch);
        const shapes = new Particles(this.scene, 300, Puffs.Shape), fire = new Particles(this.scene, 120, Puffs.Fire), glow = new Particles(this.scene, 200, Puffs.Spark); this.puffs = [shapes, fire, glow]; this.ribbons = new Ribbons(this.scene, 60); this.flair = new Flair(shapes, fire, glow, this.ribbons);
        let from = 0; this.canvas.addEventListener("pointerdown", (e) => { from = e.clientX; this.canvas.setPointerCapture(e.pointerId); });
        this.canvas.addEventListener("pointermove", (e) => { if (!this.canvas.hasPointerCapture(e.pointerId)) return; this.spun += (e.clientX - from) * 0.011; from = e.clientX; });
    }
    /** Turns to a part of the outfit, and forgets how the player turned the duck. */
    show(slot: Slot) { if (slot !== this.slot) this.spun = 0; this.slot = slot; this.burstAt = 0; }
    /** A hop, for something new. */
    cheer() { this.hop = 1; }

    private pose(dt: number) {
        const t = this.time, running = this.slot === "trail"; let x = 0, z = 0, lift = Math.sin(t * 2) * 0.012, lean = 0; paintTime.value = t;
        const goal = FACING[this.slot] + this.spun; this.turn += (goal - this.turn) * (1 - Math.exp(-dt * 7)); let yaw = this.turn + Math.sin(t * 0.7) * 0.12;
        this.speed.set(0, 0, 0);
        if (running) { const a = (t * LAP) / ROUND; x = Math.cos(a) * ROUND; z = Math.sin(a) * ROUND; this.speed.set(-Math.sin(a) * LAP, 0, Math.cos(a) * LAP); yaw = Math.atan2(this.speed.x, this.speed.z); lift = Math.abs(Math.sin(t * 9)) * 0.14; lean = 0.12; }
        if (this.hop > 0) { this.hop = Math.max(0, this.hop - dt * 1.9); lift += Math.sin(this.hop * Math.PI) * 0.4; yaw += this.hop * this.hop * Math.PI * 2; }
        const s = DRAWN, squash = 1 + Math.sin(t * 2) * 0.008; // the model faces -z, and the camera stands at +z
        this.p.set(x, UP + lift, z); this.m.compose(this.p, this.q.setFromEuler(this.e.set(-lean, yaw + Math.PI, 0, "YXZ")), this.s.set(s / Math.sqrt(squash), s * squash, s / Math.sqrt(squash)));
        this.hq.setFromEuler(this.e.set(Math.sin(t * 0.9) * 0.05, running ? 0 : Math.sin(t * 0.55) * 0.16, 0));
        this.patch.position.set(x, FEET + 0.01, z); (this.patch.material as THREE.MeshBasicMaterial).opacity = 1 - lift;
        const paint = paintOf(this.look.paint); this.crowd.add(this.m, paint?.color ?? PALETTE[this.seat % 8]!, 0, this.hq, paint?.pattern); this.crowd.finish();
        this.go.forward = running ? LAP : 0; this.outfits.show(1, this.look, this.m, this.hq, this.go, dt, t, false); this.outfits.finish();
    }
    private flairs(dt: number) {
        const t = this.time; this.stepped += dt; this.flair.tick(t);
        if (this.slot === "trail" && this.look.trail && this.stepped > 0.07) { this.stepped = 0; this.flair.trail(this.look.trail, this.p, this.speed); }
        if (this.slot === "burst" && this.look.burst && t > this.burstAt) { this.burstAt = t + 2.6; this.flair.burst(this.look.burst, this.s.set(0, UP + 0.5, 0)); }
        this.ribbons.begin(t); if (this.slot === "trail" && this.look.trail === RAINBOW) this.flair.path(1, this.p, this.camera.position); this.ribbons.end();
        for (const p of this.puffs) p.tick(t);
    }
    private frame(dt: number) {
        this.time += dt; this.pose(dt); const w = this.canvas.clientWidth, h = this.canvas.clientHeight; if (!w || !h) return;
        const scale = Math.min(2, devicePixelRatio), W = Math.round(w * scale), H = Math.round(h * scale); if (this.canvas.width !== W || this.canvas.height !== H) this.r.setSize(W, H, false);
        // Far enough to fit a tall hat, a pair of wings, or the whole circle
        const wide = this.slot === "trail" || this.slot === "burst", goal = (wide ? 9 : this.look.back === 62 ? 7.4 : this.slot === "back" ? 6.4 : 5.5) * Math.max(1, (wide ? 1.1 : 0.84) / (w / h)); this.far += (goal - this.far) * (1 - Math.exp(-dt * 6));
        this.camera.aspect = w / h; this.camera.position.set(0, UP + 0.5 + this.far * (wide ? 0.24 : 0.07), this.far); this.camera.lookAt(0, UP + (wide ? 0.1 : 0.26), 0); this.camera.updateProjectionMatrix(); this.camera.updateMatrixWorld();
        this.flairs(dt); this.r.render(this.scene, this.camera);
    }
    /** Draws for as long as the canvas is on the page. */
    start() {
        if (this.running) return; this.running = true; this.last = performance.now();
        const loop = () => { if (!this.canvas.isConnected) { this.running = false; return; } requestAnimationFrame(loop); const now = performance.now(), dt = Math.min(0.05, (now - this.last) / 1000); this.last = now; this.frame(dt); };
        requestAnimationFrame(loop);
    }
    private shot(size: number, scene: THREE.Scene, camera: THREE.Camera): string { this.r.setSize(size, size, false); this.r.render(scene, camera); return this.canvas.toDataURL("image/png"); }
    /** The player's duck as they dressed it, for the menu. */
    portrait(look: Look, size = 520, turn = 0.55): string {
        const was = [this.look, this.slot, this.turn, this.spun, this.hop] as const; [this.look, this.slot, this.turn, this.spun, this.hop] = [{ ...look }, "paint", turn, turn - FACING.paint, 0]; this.time = 0; this.pose(0);
        const c = new THREE.PerspectiveCamera(24, 1, 0.1, 60), tall = look.hat ? 0.3 : 0; c.position.set(0, UP + 0.26 + tall, look.hat || look.back ? 5.7 : 5); c.lookAt(0, UP - 0.02 + tall, 0); this.patch.visible = false;
        const url = this.shot(size, this.scene, c); this.patch.visible = true; [this.look, this.slot, this.turn, this.spun, this.hop] = was; return url;
    }
    /** A picture of one item. Paint is shown on a duck, and everything else by itself. */
    picture(item: Item): string {
        const old = this.pictures.get(item.id); if (old) return old; let url: string;
        if (item.slot === "paint") url = this.portrait({ ...BARE, paint: item.id }, 200);
        else {
            const all = new THREE.Group(), box = new THREE.Box3(), ball = new THREE.Sphere(); for (const p of partsOf(item.id)) { const o = new THREE.Mesh(p.g, this.outfits.solid); o.position.copy(p.pivot); all.add(o); } this.shelf.add(all); box.setFromObject(all).getBoundingSphere(ball);
            const from = item.slot === "trail" || item.slot === "burst" ? 0 : item.slot === "back" ? 0.6 : Math.PI - (item.slot === "face" ? 0.28 : 0.5), up = item.slot === "trail" || item.slot === "burst" ? 0 : 0.26, far = ball.radius / Math.sin((12 * Math.PI) / 180) * 0.92, c = new THREE.PerspectiveCamera(24, 1, 0.1, 60);
            // The lights stand in front of the camera's side, so the item turns and not the camera
            all.position.sub(ball.center); const turn = new THREE.Group(); turn.rotation.y = -from; this.shelf.remove(all); turn.add(all); this.shelf.add(turn); c.position.set(0, Math.sin(up) * far, Math.cos(up) * far); c.lookAt(0, 0, 0); url = this.shot(200, this.shelf, c); this.shelf.remove(turn);
        }
        this.pictures.set(item.id, url); return url;
    }
    /** Draws the duck again right after pictures were taken on the same canvas. */
    again() { if (this.running) this.frame(0); }
}

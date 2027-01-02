import * as THREE from "three";
import { Kind } from "../match/kinds.js";
import type { Car } from "../match/car.js";
import type { Ride as Parked } from "../match/ride.js";
import type { Prop } from "../match/prop.js";
import { CHARRED } from "../match/tuning.js";
import { carBody, carGlass, carHood, carWheel, carWreck, LOOKS } from "./art/cars.js";
import { Kit, Tile } from "./art/kit.js";
import { model, TINTS } from "./art/models.js";
import { bikeWheel, CRANK, cranks, Ride, rideFork, rideGlass, STAND, stand, STEER, WHEELS } from "./art/rides.js";
import { Crowd, vinyl } from "./art/vinyl.js";
import { swayOf } from "./sway.js";

/** Kinds small enough to leave out when they are far away, with the distance they go at. */
const FAR: Record<number, number> = { [Kind.Snowball]: 170, [Kind.Gift]: 130, [Kind.Sled]: 150, [Kind.Chest]: 190, [Kind.Cone]: 110, [Kind.Chair]: 130, [Kind.Books]: 70, [Kind.Lamp]: 110, [Kind.Hydrant]: 130, [Kind.Rubble]: 210, [Kind.Mailbox]: 160, [Kind.Trash]: 160, [Kind.Surfboard]: 170, [Kind.Television]: 110, [Kind.CafeTable]: 160, [Kind.Lounger]: 170, [Kind.Barrel]: 190, [Kind.Melon]: 100, [Kind.Gnome]: 120, [Kind.Cooler]: 120, [Kind.RubberRing]: 150, [Kind.Toilet]: 120, [Kind.ShopCart]: 130, [Kind.Bike]: 170, [Kind.Scooter]: 200, [Kind.Sandcastle]: 150 };
const WHITE = new THREE.Color("#ffffff"), SOOT = new THREE.Color("#35302d");

const SHOPS = ["BREAD", "GELATO", "NOODLES", "TOYS", "BOOKS", "POND MART", "FEATHERS", "FLOWERS", "PIZZA", "BIKES", "SURF SHOP", "TACOS", "HATS", "RECORDS", "CANDY", "THE NEST"];
const INK = ["#ff3f8e", "#1a8ce8", "#ff7a0f", "#5fae00", "#8a4dff"];
/** One plane for each sign, with the shop's name on it. */
function lettering(max: number): { mesh: THREE.InstancedMesh; shop: THREE.InstancedBufferAttribute } {
    const c = document.createElement("canvas"); c.width = 1024; c.height = 1024; const x = c.getContext("2d")!;
    SHOPS.forEach((t, i) => {
        const cx = (i % 2) * 512 + 256, cy = (i >> 1) * 128 + 64;
        x.font = "800 86px 'M PLUS Rounded 1c', 'Arial Rounded MT Bold', sans-serif"; x.textAlign = "center"; x.textBaseline = "middle";
        x.save(); x.translate(cx, cy + 5); const w = x.measureText(t).width; if (w > 470) x.scale(470 / w, 1);
        x.fillStyle = INK[i % INK.length]!; x.fillText(t, 0, 0); x.restore();
    });
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    const g = new THREE.PlaneGeometry(2.45, 0.62), shop = new THREE.InstancedBufferAttribute(new Float32Array(max), 1); g.setAttribute("aShop", shop);
    const m = new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    m.onBeforeCompile = (s) => { s.vertexShader = "attribute float aShop;\n" + s.vertexShader.replace("#include <uv_vertex>", "#include <uv_vertex>\n vMapUv = vec2(uv.x*0.5 + mod(aShop,2.0)*0.5, 1.0 - (floor(aShop*0.5) + 1.0 - uv.y)/8.0);"); };
    const mesh = new THREE.InstancedMesh(g, m, max); mesh.frustumCulled = false; mesh.count = 0;
    return { mesh, shop };
}

/** Draws every loose object, one instanced mesh for each kind. */
export class PropView {
    private readonly crowds: Crowd[] = [];
    private readonly tints: THREE.Color[][] = [];
    private readonly blades: Crowd;
    private readonly letters = lettering(90); private lettersN = 0;
    private readonly bodies: Crowd[] = []; private readonly glass: Crowd[] = []; private readonly wheels: Crowd; private readonly hood: Crowd; private readonly wreck: Crowd;
    private readonly forks: Record<number, Crowd> = {}; private readonly spokes: Crowd; private readonly cranks: Crowd; private readonly stands: Crowd; private readonly seen = new Map<Parked, CarView>();
    private readonly base = new THREE.Matrix4(); private readonly fork = new THREE.Matrix4(); private readonly back = new THREE.Quaternion(); private readonly e = new THREE.Euler();
    private readonly one = new THREE.Vector3(); private readonly frustum = new THREE.Frustum(); private readonly pm = new THREE.Matrix4(); private readonly ball = new THREE.Sphere();
    private readonly m = new THREE.Matrix4(); private readonly q = new THREE.Quaternion(); private readonly p = new THREE.Vector3(); private readonly s = new THREE.Vector3(); private readonly m2 = new THREE.Matrix4(); private readonly q2 = new THREE.Quaternion();
    constructor(scene: THREE.Object3D, duck: THREE.BufferGeometry, map: THREE.Texture, bump: THREE.Texture, wind: { value: number }) {
        const mat = vinyl(map, bump, false), leafy = vinyl(map, bump, false);
        leafy.material.clearcoat = 0.12; leafy.material.roughness = 0.8;
        const sway = leafy.material.onBeforeCompile;
        leafy.material.onBeforeCompile = (s, r) => { sway.call(leafy.material, s, r); s.uniforms.uWind = wind; s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float uWind;").replace("#include <begin_vertex>", "#include <begin_vertex>\nfloat top = max(0.0, position.y + 1.0); vec3 root = instanceMatrix[3].xyz; transformed.x += top*top*0.0045*sin(uWind*1.5 + root.x*0.1 + root.z*0.07); transformed.z += top*top*0.003*cos(uWind*1.2 + root.z*0.11);"); };
        leafy.material.customProgramCacheKey = () => "leafy"; mat.material.customProgramCacheKey = () => "vinyl";
        const many: Record<number, number> = { [Kind.Rubble]: 420, [Kind.Tree]: 180, [Kind.Pine]: 260, [Kind.Palm]: 200, [Kind.Streetlight]: 120, [Kind.Cone]: 200, [Kind.Chair]: 220, [Kind.Awning]: 220, [Kind.Crate]: 240, [Kind.GiantDuck]: 4, [Kind.Bus]: 20 };
        for (let k = 0; k < Kind.Count; k++) {
            let g: THREE.BufferGeometry;
            if (k === Kind.GiantDuck) { g = duck.clone().scale(2.75, 2.75, 2.75); g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(g.attributes.position!.count * 2).fill(0.06), 2)); }
            else g = model(k).geometry();
            const c = new Crowd(g, k === Kind.Tree || k === Kind.Palm || k === Kind.Pine || k === Kind.Hedge || k === Kind.PottedPalm ? leafy : mat, many[k] ?? 180);
            this.crowds.push(c); scene.add(c.mesh);
            this.tints.push((TINTS[k] ?? (k === Kind.GiantDuck ? ["#FFC400"] : ["#ffffff"])).map((h) => new THREE.Color(h)));
        }
        const b = new Kit(); b.use(Tile.Plain).color("#f7fbfd");
        for (let i = 0; i < 3; i++) b.push(0, 0, 0, 0, 0, (i * Math.PI * 2) / 3).at(0, 3.3, 0, (k) => k.soft(0.62, 6.2, 0.1, 0.045), 0, 0.3).pop();
        b.color("#dce6ec").at(0, 0, 0.1, (k) => k.ball(0.5, 14, 9));
        this.blades = new Crowd(b.geometry(), mat, 20); scene.add(this.blades.mesh);
        // Glass that shows who sits behind it
        const clear = vinyl(map, bump, false); clear.material.customProgramCacheKey = () => "vinyl"; Object.assign(clear.material, { transparent: true, opacity: 0.24, depthWrite: false, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.6 }); clear.material.color.set("#7ad6ff");
        for (let i = 0; i < LOOKS; i++) {
            this.bodies.push(i ? new Crowd(carBody(i).geometry(), mat, 70) : this.crowds[Kind.Car]!);
            const g = new Crowd(carGlass(i).geometry(), { material: clear.material }, 70); g.mesh.castShadow = false; g.mesh.renderOrder = 3; this.glass.push(g); scene.add(this.bodies[i]!.mesh, g.mesh);
        }
        this.wheels = new Crowd(carWheel().geometry(), mat, 400); this.hood = new Crowd(carHood().geometry(), mat, 70); this.wreck = new Crowd(carWreck().geometry(), mat, 70);
        // The bus, the scooter and the bicycle come after the four cars, in the order of Car.look()
        for (const [ride, kind] of [[Ride.Bus, Kind.Bus], [Ride.Scooter, Kind.Scooter], [Ride.Bike, Kind.Bike]] as const) {
            this.bodies.push(this.crowds[kind]!); const g = new Crowd(rideGlass(ride).geometry(), { material: clear.material }, ride === Ride.Bike ? 200 : 100); g.mesh.castShadow = false; g.mesh.renderOrder = 3; this.glass.push(g); scene.add(g.mesh);
            if (ride !== Ride.Bus) { this.forks[ride] = new Crowd(rideFork(ride).geometry(), mat, 100); scene.add(this.forks[ride]!.mesh); }
        }
        this.spokes = new Crowd(bikeWheel().geometry(), mat, 200); this.cranks = new Crowd(cranks().geometry(), mat, 100); this.stands = new Crowd(stand().geometry(), mat, 100);
        scene.add(this.wheels.mesh, this.hood.mesh, this.wreck.mesh, this.spokes.mesh, this.cranks.mesh, this.stands.mesh, this.letters.mesh);
    }
    show(props: readonly Prop[], cars: readonly CarView[], camera: THREE.Camera, aim: Prop | null, time: number, hold: (at: THREE.Vector3) => void, shakeOf: (holder: number) => number) {
        this.frustum.setFromProjectionMatrix(this.pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
        const eye = camera.position; this.seen.clear(); for (const c of cars) this.seen.set(c.car, c);
        for (const p of props) {
            const a = p.position, size = p.size, kind = p.kind, r = Math.max(size.x, size.y, size.z) * 0.75 + (kind === Kind.Turbine ? 8 : 0.5);
            const dx = a.x - eye.x, dy = a.y - eye.y, dz = a.z - eye.z, d2 = dx * dx + dy * dy + dz * dz, far = FAR[kind] ?? 420;
            if (d2 > far * far) continue;
            // Shadows reach into view from things just outside it
            this.ball.center.set(a.x, a.y, a.z); this.ball.radius = r + (d2 < 3600 ? size.y * 1.6 + 2 : 0);
            if (!this.frustum.intersectsSphere(this.ball)) continue;
            const o = p.rotation, f = p.fading > 0 && kind !== Kind.WaterTank && kind !== Kind.Snowball ? Math.max(0.001, 1 - p.fading / 30) : p.fading > 0 ? Math.max(0.001, 1 - p.fading / 5) : 1;
            this.q.set(o.x, o.y, o.z, o.w); this.p.set(a.x, a.y, a.z);
            if (p.moving) hold(this.p);
            const shake = p.holder ? shakeOf(p.holder) : 0;
            if (shake > 0) this.p.add(this.s.set(Math.sin(time * 91), Math.sin(time * 83 + 2), Math.sin(time * 97 + 4)).multiplyScalar(0.07 * shake * shake));
            if (kind === Kind.Rubble) this.s.set(size.x * f, size.y * f, size.z * f); else this.s.setScalar(f);
            this.m.compose(this.p, this.q, this.s);
            const tints = this.tints[kind]!, h = p.home, pick = p.style ? p.style : Math.abs(Math.floor(h.x * 7.3) + Math.floor(h.z * 3.7)), tint = kind === Kind.Rubble && p.style === CHARRED ? SOOT : tints[pick % tints.length] ?? WHITE;
            const glow = p === aim ? 1 : p.holder ? 0.6 : 0;
            if (kind === Kind.Car || kind === Kind.Bus) { this.car(p as Parked, tint, glow, f, d2); continue; }
            if (kind === Kind.Scooter || kind === Kind.Bike) { this.cycle(p as Parked, tint, glow); continue; }
            this.crowds[kind]!.add(this.m, tint, glow);
            if (kind === Kind.Sign && this.lettersN < 90 && d2 < 28900) {
                this.letters.shop.setX(this.lettersN, Math.abs(Math.floor(h.x * 1.7) * 3 + Math.floor(h.z * 2.3) * 5) % SHOPS.length);
                this.letters.mesh.setMatrixAt(this.lettersN++, this.m2.makeTranslation(0, 0, 0.145).premultiply(this.m));
            }
            if (kind === Kind.Turbine) { this.m2.makeRotationZ(p.rooted ? time * 0.9 + h.x : h.x).setPosition(0, 9.7, 1.05); this.blades.add(this.m2.premultiply(this.m), WHITE, glow); }
        }
        const l = this.letters; l.mesh.count = this.lettersN; l.mesh.visible = this.lettersN > 0; l.mesh.instanceMatrix.needsUpdate = l.shop.needsUpdate = true; this.lettersN = 0;
        for (const c of this.crowds) c.finish();
        for (const c of [this.blades, this.hood, this.wreck, this.wheels, ...this.bodies.slice(1, LOOKS), ...this.glass, ...Object.values(this.forks), this.spokes, this.cranks, this.stands]) c.finish(); // the other bodies are their kind's own crowds
    }
    /** A car or a bus at this.m: its body, its glass, its four wheels as the match turns them, and what a hard hit opened. A parked bus has none in the match. */
    private car(c: Parked, tint: THREE.Color, glow: number, scale: number, d2: number) {
        const look = c.look(), a = c.position; this.bodies[look]!.add(this.m, tint, glow); this.glass[look]!.add(this.m, WHITE, glow);
        if (c.wreck > 1 && look < LOOKS) { this.q2.setFromAxisAngle(X, -0.85); this.hood.add(this.m2.compose(this.s.set(0, 0.25, 0.74), this.q2, ONE).premultiply(this.m), tint, glow); this.wreck.add(this.m, WHITE, glow); }
        if (d2 >= 32400) return; const e = this.seen.get(c), big = look === Ride.Bus ? 1.28 : 1;
        if (!e) { if (look === Ride.Bus) for (const [x, z] of BUS_WHEELS) this.wheels.add(this.m2.makeScale(big, big, big).setPosition(x, 0.46 - c.size.y / 2, z).premultiply(this.m), tint, glow); return; }
        for (const w of [e.frontLeft, e.frontRight, e.rearLeft, e.rearRight]) {
            const { position: o, rotation: r } = w.worldPose(); this.q2.set(r.x, r.y, r.z, r.w);
            this.wheels.add(this.m2.compose(this.s.set(this.p.x + (o.x - a.x) * scale, this.p.y + (o.y - a.y) * scale, this.p.z + (o.z - a.z) * scale), this.q2, this.one.setScalar(scale * big)), tint, glow);
        }
    }
    /** A scooter or a bicycle at this.m. It leans into turns, and its front wheel turns with the handlebar. The match has two wheels side by side where this draws one. */
    private cycle(c: Parked, tint: THREE.Color, glow: number) {
        const look = c.look(), e = this.seen.get(c), w = WHEELS[look]!, post = STEER[look]!, s = swayOf(c), foot = -c.size.y / 2;
        // Around the line where its back wheel touches the road
        this.q2.setFromEuler(this.e.set(-s.lift, 0, s.lean, "ZXY")); this.base.makeTranslation(0, foot, w.rear).multiply(this.m2.makeRotationFromQuaternion(this.q2)).multiply(this.m2.makeTranslation(0, -foot, -w.rear)).premultiply(this.m);
        this.bodies[look]!.add(this.base, tint, glow); let steer = 0; const rolled = [0, 0], high = [foot + w.radius, foot + w.radius];
        if (e) { this.back.copy(this.q).invert(); [[e.frontLeft, e.frontRight], [e.rearLeft, e.rearRight]].forEach(([a, b], i) => {
            const A = a!.worldPose(), B = b!.worldPose(), at = c.position; high[i] = this.s.set((A.position.x + B.position.x) / 2 - at.x, (A.position.y + B.position.y) / 2 - at.y, (A.position.z + B.position.z) / 2 - at.z).applyQuaternion(this.back).y;
            this.q2.set(A.rotation.x, A.rotation.y, A.rotation.z, A.rotation.w).premultiply(this.back); this.one.set(1, 0, 0).applyQuaternion(this.q2); const turn = Math.atan2(-this.one.z, this.one.x); if (!i) steer = turn;
            this.q2.premultiply(TURNED.setFromAxisAngle(Y, -turn)); rolled[i] = 2 * Math.atan2(this.q2.x, this.q2.w);
        }); }
        this.q2.setFromAxisAngle(this.one.set(0, Math.cos(post.lean), -Math.sin(post.lean)), steer); this.fork.makeTranslation(0, post.y, post.z).multiply(this.m2.makeRotationFromQuaternion(this.q2)).multiply(this.m2.makeTranslation(0, -post.y, -post.z)).premultiply(this.base);
        this.forks[look]!.add(this.fork, tint, glow); if (look === Ride.Scooter) this.glass[look]!.add(this.fork, WHITE, glow);
        for (let i = 0; i < 2; i++) {
            this.m2.compose(this.s.set(0, high[i]!, i ? w.rear : w.front), this.q2.setFromAxisAngle(X, rolled[i]!), this.one.setScalar(look === Ride.Bike ? 1 : w.radius / 0.36)).premultiply(i ? this.base : this.fork);
            if (look === Ride.Bike) { this.spokes.add(this.m2, tint, glow); this.glass[look]!.add(this.m2, WHITE, glow); } else this.wheels.add(this.m2, tint, glow);
        }
        if (look !== Ride.Bike) return;
        this.cranks.add(this.m2.makeRotationX(s.pedal).setPosition(0, CRANK.y, CRANK.z).premultiply(this.base), tint, glow);
        this.stands.add(this.m2.makeRotationX(e?.car.driven ? 1.35 : 0).setPosition(STAND.x, STAND.y, STAND.z).premultiply(this.base), tint, glow);
    }
}
/** A car and its wheels, as the page reads them. */
interface Wheel { worldPose(): { position: { x: number; y: number; z: number }; rotation: { x: number; y: number; z: number; w: number } } }
interface CarView { readonly car: Car; readonly frontLeft: Wheel; readonly frontRight: Wheel; readonly rearLeft: Wheel; readonly rearRight: Wheel }
const BUS_WHEELS = [[0.95, 2.3], [-0.95, 2.3], [0.95, -2.2], [-0.95, -2.2]] as const;
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), TURNED = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1);

import * as THREE from "three";
import { Pattern } from "./art/vinyl.js";
import { cloth, type Part, partsOf } from "./art/outfits.js";
import { itemOf, type Look, type Slot } from "./catalog.js";

/** The color and the pattern of each paint. Without a color, the pattern has its own. */
const PAINTS: Record<number, { color: THREE.Color; pattern: Pattern }> = Object.fromEntries(([[80, "#f4f8fc", Pattern.Plain], [81, "#23262f", Pattern.Plain], [82, "#d3142f", Pattern.Plain], [83, "#ffffff", Pattern.Mallard], [84, "#ffffff", Pattern.Cow], [85, "#ffffff", Pattern.Tiger], [86, "#ffffff", Pattern.Camo], [87, "#ffffff", Pattern.Watermelon], [88, "#ffffff", Pattern.Sunset], [89, "#ffffff", Pattern.Galaxy], [90, "#ffffff", Pattern.Lava], [91, "#ffffff", Pattern.Chrome], [92, "#ffffff", Pattern.Rainbow], [93, "#ffffff", Pattern.Gold]] as const).map(([id, c, pattern]) => [id, { color: new THREE.Color(c), pattern }]));
/** What a duck is painted with, or nothing for the color of its place in the room. */
export const paintOf = (id: number) => PAINTS[id];

/** Where the head turns on the body: NECK in art/vinyl.ts. */
const TURNS = new THREE.Vector3(0, 0.2, 0);
type Worn = Pick<Look, "hat" | "face" | "neck" | "back">;
const WORN = ["hat", "face", "neck", "back"] as const satisfies readonly Slot[];
/** How a duck moves, for what swings on it: its speed forward, sideways and up, as it sees it. */
export interface Going { forward: number; side: number; up: number; grounded: boolean }
interface Dressed { key: string; meshes: { mesh: THREE.Mesh; part: Part }[]; shown: boolean; spin: number; back: number; lean: number }

/** Hats, glasses and capes on the ducks that wear them. Each piece is one mesh, and ducks that wear the same share its shape. */
export class Outfits {
    readonly solid = cloth(); private readonly ghost = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    private readonly ducks = new Map<number, Dressed>();
    private readonly head = new THREE.Matrix4(); private readonly neck = new THREE.Matrix4(); private readonly m = new THREE.Matrix4(); private readonly q = new THREE.Quaternion(); private readonly e = new THREE.Euler(); private readonly p = new THREE.Vector3(); private readonly one = new THREE.Vector3(1, 1, 1);
    constructor(private readonly scene: THREE.Object3D) {
        // Something hidden with this material, so that its shader is built while the page loads
        const g = new THREE.BufferGeometry(); for (const [name, n] of [["position", 3], ["normal", 3], ["color", 3], ["tint", 1]] as const) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(3 * n), n));
        for (const m of [this.solid, this.ghost]) { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; o.visible = false; scene.add(o); }
    }
    /** Turns a matrix around the neck, by all of the head's turn or a part of it. */
    private turned(out: THREE.Matrix4, duck: THREE.Matrix4, head: THREE.Quaternion, part: number) {
        this.q.identity().slerp(head, part); out.compose(this.p.copy(TURNS), this.q, this.one).multiply(this.m.makeTranslation(-TURNS.x, -TURNS.y, -TURNS.z)).premultiply(duck);
    }
    /** Dresses one duck where it is drawn now. The player's own is only there as a shadow while they look through its eyes. */
    show(id: number, worn: Worn, duck: THREE.Matrix4, head: THREE.Quaternion, go: Going, dt: number, time: number, unseen: boolean) {
        const key = `${worn.hat} ${worn.face} ${worn.neck} ${worn.back}`; let d = this.ducks.get(id);
        if (d?.key !== key) {
            if (d) for (const { mesh } of d.meshes) this.scene.remove(mesh);
            const meshes = WORN.filter((s) => itemOf(worn[s])?.slot === s).flatMap((s) => partsOf(worn[s])).map((part) => { const mesh = new THREE.Mesh(part.g, this.solid); mesh.matrixAutoUpdate = false; mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; this.scene.add(mesh); return { mesh, part }; });
            this.ducks.set(id, (d = { key, meshes, shown: true, spin: 0, back: 0, lean: 0 }));
        }
        d.shown = true; if (!d.meshes.length) return;
        this.turned(this.head, duck, head, 1); this.turned(this.neck, duck, head, 0.5);
        const fast = Math.min(1, Math.abs(go.forward) / 14), swift = 1 - Math.exp(-dt * 7);
        d.spin += dt * (4 + Math.hypot(go.forward, go.side, go.up) * 1.6); d.back += (Math.max(-0.5, Math.min(1, go.forward * 0.055)) - d.back) * swift; d.lean += (Math.max(-0.6, Math.min(0.6, go.side * 0.05)) - d.lean) * swift;
        const lift = Math.max(0, Math.min(1, -go.up / 14));
        for (const { mesh, part } of d.meshes) {
            let x = 0, y = 0, z = 0, rise = 0;
            switch (part.move) {
                case "spin": y = d.spin; break;
                case "sway": x = -Math.max(-0.06, d.back * 0.75 + lift * 0.9) + Math.sin(time * (3 + fast * 9) + id) * (0.025 + fast * 0.05); z = d.lean * 0.3; break;
                case "float": x = d.back * 0.95 + Math.sin(time * 1.3 + id) * 0.05; z = d.lean + Math.sin(time * 1.7 + id * 2) * 0.05; break;
                case "bob": rise = Math.sin(time * 2.2 + id) * 0.035; break;
                case "flap-left": case "flap-right": { const f = (go.grounded ? 0.28 + Math.sin(time * 2.4 + id) * 0.16 : 0.1 + Math.sin(time * 15) * 0.55) - fast * 0.1; y = part.move === "flap-left" ? f : -f; break; }
            }
            mesh.matrix.compose(this.p.copy(part.pivot).setY(part.pivot.y + rise), this.q.setFromEuler(this.e.set(x, y, z)), this.one).premultiply(part.on === "head" ? this.head : part.on === "neck" ? this.neck : duck);
            mesh.matrixWorldNeedsUpdate = true; mesh.visible = true; mesh.material = unseen ? this.ghost : this.solid;
        }
    }
    /** Puts away what belongs to ducks that weren't shown this time. */
    finish() { for (const [id, d] of this.ducks) { if (!d.shown) { for (const { mesh } of d.meshes) this.scene.remove(mesh); this.ducks.delete(id); } d.shown = false; } }
}

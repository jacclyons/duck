import * as THREE from "three";
import { Building } from "../match/building.js";
import { ChunkE, SectionE } from "../match/entities.js";
import type { Simulation } from "@purrnet/three";
import type { Solid } from "./feel.js";
import { BuildingView, SectionView, type Mats } from "./art/buildings.js";

/** Draws every building and falling section from the match's state. */
export class CityView {
    readonly views = new Map<number, BuildingView>();
    private readonly sections = new Map<string, { view: SectionView; seen: boolean }>();
    private readonly shades: THREE.InstancedMesh;
    private chunkCount = -1; private changed = 0;
    private readonly m = new THREE.Matrix4(); private readonly q = new THREE.Quaternion(); private readonly p = new THREE.Vector3(); private readonly s = new THREE.Vector3();
    constructor(private readonly scene: THREE.Object3D, private readonly mats: Mats) {
        // Buildings cast the shadows of their collision boxes, which always match the damage
        this.shades = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), 1400);
        this.shades.castShadow = true; this.shades.frustumCulled = false; scene.add(this.shades);
    }
    /** The boxes that the camera stops at. */
    readonly solids: Solid[] = []; private walls = 0;
    private readonly drops: { x: number; y: number; z: number; wide: number; speed: number }[] = [];
    falling() { return this.drops; }
    seedOf = (id: number): number => this.views.get(id)?.b.seed ?? 1;
    /** Forgets every building, for a new map counts its own from 1 again. */
    clear() {
        for (const v of this.views.values()) { this.scene.remove(v.group); v.dispose(); } this.views.clear();
        for (const s of this.sections.values()) { this.scene.remove(s.view.group); s.view.dispose(); } this.sections.clear(); this.chunkCount = -1; this.solids.length = this.walls = 0;
    }
    show(sim: Simulation) {
        this.solids.length = Math.min(this.solids.length, this.walls);
        let changed = false;
        for (const b of sim.entities(Building)) {
            let v = this.views.get(b.id);
            if (!v) { v = new BuildingView({ nx: b.nx, ny: b.ny, nz: b.nz, style: b.style, seed: b.seed }, b.position, this.mats); this.views.set(b.id, v); this.scene.add(v.group); changed = true; }
            if (v.version !== b.version) { v.show(b.version, [...b.broken], [...b.cracked]); changed = true; }
        }
        const chunks = sim.entities(ChunkE);
        if (changed || chunks.length !== this.chunkCount || this.changed > 0) {
            this.changed = changed ? 4 : this.changed - 1; this.chunkCount = chunks.length;
            let n = 0; this.solids.length = 0;
            for (const c of chunks) { if (n >= 1400) break; const a = c.body.position, z = c.box.size; this.solids.push({ x: a.x, y: a.y, z: a.z, w: z.x, h: z.y, d: z.z }); this.shades.setMatrixAt(n++, this.m.compose(this.p.set(a.x, a.y, a.z), this.q.identity(), this.s.set(z.x - 0.12, z.y - 0.02, z.z - 0.12))); }
            this.walls = this.solids.length; this.shades.count = n; this.shades.instanceMatrix.needsUpdate = true;
        }
        for (const s of this.sections.values()) s.seen = false;
        this.drops.length = 0;
        for (const { section: c } of sim.entities(SectionE)) {
            const key = `${c.seed}:${c.born}:${c.offset.y.toFixed(1)}:${c.count}`;
            let s = this.sections.get(key);
            if (!s) { s = { view: new SectionView({ nx: c.nx, ny: c.ny, nz: c.nz, style: c.style, seed: c.seed }, [...c.mask], c.offset, this.mats), seen: true }; this.sections.set(key, s); this.scene.add(s.view.group); }
            s.seen = true;
            const a = c.position, o = c.rotation; this.drops.push({ x: a.x, y: a.y, z: a.z, wide: Math.max(c.size.x, c.size.z) * 0.5, speed: Math.hypot(c.pre.x, c.pre.y, c.pre.z) }); s.view.group.position.set(a.x, a.y, a.z); s.view.group.quaternion.set(o.x, o.y, o.z, o.w);
        }
        for (const [key, s] of this.sections) if (!s.seen) { this.scene.remove(s.view.group); s.view.dispose(); this.sections.delete(key); }
    }
}

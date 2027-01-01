import { defineEntity, Physics3D, Vec3 } from "@purrnet/cheetah";
import { Chunk } from "./building.js";
import { Duck } from "./duck.js";
import { Deck, Land } from "./land.js";
import { Prop } from "./prop.js";
import { Section } from "./section.js";

// Layers are in tuning.ts: ground 1, building 2, prop 4, duck 8, section 16
export const DuckE = defineEntity({
    duck: Duck,
    body: new Physics3D.Body({ type: "dynamic", mass: 1.5, layer: 8, sleeping: false, lockRotationX: true, lockRotationY: true, lockRotationZ: true }),
    shape: new Physics3D.CapsuleCollider({ radius: 0.6, height: 2.4, friction: 0 }),
});
export const PropE = defineEntity({
    prop: Prop,
    body: new Physics3D.Body({ type: "dynamic", mass: 1, layer: 4 }),
    box: new Physics3D.BoxCollider({ size: new Vec3(1, 1, 1), friction: 0.6, bounce: 0.12 }),
});
export const BallE = defineEntity({
    prop: Prop,
    body: new Physics3D.Body({ type: "dynamic", mass: 0.6, layer: 4, angularDamping: 0.6 }),
    ball: new Physics3D.SphereCollider({ radius: 0.65, friction: 0.6, bounce: 0.75 }),
});
export const SectionE = defineEntity({
    section: Section,
    body: new Physics3D.Body({ type: "dynamic", mass: 40, layer: 16, sleeping: false }),
    box: new Physics3D.BoxCollider({ size: new Vec3(3, 3, 3), friction: 0.3 }),
});
export const ChunkE = defineEntity({
    chunk: Chunk,
    body: new Physics3D.Body({ type: "static", layer: 2 }),
    box: new Physics3D.BoxCollider({ size: new Vec3(3, 3, 3), friction: 0.6 }),
});
export const GroundE = defineEntity({
    body: new Physics3D.Body({ type: "static", layer: 1 }),
    box: new Physics3D.BoxCollider({ size: new Vec3(10, 2, 10), friction: 0.6 }),
});
/** An island, or a terrace of a mountain. */
export const LandE = defineEntity({
    land: Land,
    body: new Physics3D.Body({ type: "static", layer: 1 }),
    hull: new Physics3D.HullCollider({ friction: 0.6 }),
});
export const DeckE = defineEntity({
    deck: Deck,
    body: new Physics3D.Body({ type: "static", layer: 1 }),
    box: new Physics3D.BoxCollider({ size: new Vec3(5, 0.3, 4), friction: 0.6 }),
});
/** Small hills, drums and ice. */
export const IslandE = defineEntity({
    body: new Physics3D.Body({ type: "static", layer: 1 }),
    hull: new Physics3D.HullCollider({ friction: 0.6 }),
});

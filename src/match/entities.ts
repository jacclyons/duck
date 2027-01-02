import { defineEntity, Physics3D, Quat, Vec3 } from "@purrnet/cheetah";
import { Aircraft } from "./aircraft.js";
import { Chunk } from "./building.js";
import { Duck } from "./duck.js";
import { Deck, Land } from "./land.js";
import { Prop } from "./prop.js";
import { Section } from "./section.js";
import { DUCK_HEIGHT, DUCK_RADIUS } from "./tuning.js";

// Everything that can be thrown is a bullet. Without that, a fast one went through ducks between two ticks
// Layers are in tuning.ts: ground 1, building 2, prop 4, duck 8, section 16, air 32
export const DuckE = defineEntity({
    duck: Duck,
    body: new Physics3D.Body({ type: "dynamic", mass: 1.5, layer: 8, sleeping: false, bullet: true, lockRotationX: true, lockRotationY: true, lockRotationZ: true }),
    shape: new Physics3D.CapsuleCollider({ radius: DUCK_RADIUS, height: DUCK_HEIGHT, friction: 0 }),
});
export const PropE = defineEntity({
    prop: Prop,
    body: new Physics3D.Body({ type: "dynamic", mass: 1, layer: 4, bullet: true }),
    box: new Physics3D.BoxCollider({ size: new Vec3(1, 1, 1), friction: 0.6, bounce: 0.12 }),
});
export const BallE = defineEntity({
    prop: Prop,
    body: new Physics3D.Body({ type: "dynamic", mass: 0.6, layer: 4, bullet: true, angularDamping: 0.6 }),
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
    hull: new Physics3D.HullCollider({ friction: 0.6 }),
});
/** Small hills, drums and ice. */
export const IslandE = defineEntity({
    body: new Physics3D.Body({ type: "static", layer: 1 }),
    hull: new Physics3D.HullCollider({ friction: 0.6 }),
});
/** The blimp: its envelope lies along z with the nose toward -z, and the cabin hangs under it. */
export const BlimpE = defineEntity({
    craft: Aircraft,
    body: new Physics3D.Body({ type: "kinematic", mass: 40, layer: 32, sleeping: false }),
    envelope: new Physics3D.CapsuleCollider({ radius: 3.9, height: 22, offset: new Vec3(0, 0, 0.3), rotation: Quat.euler(1.5708, 0, 0), friction: 0.6 }),
    cabin: new Physics3D.BoxCollider({ size: new Vec3(1.8, 1.2, 4.2), offset: new Vec3(0, -4.5, -0.6), friction: 0.6 }),
});
/** A hot-air balloon. Its basket is open at the top, and a duck fits inside. */
export const BalloonE = defineEntity({
    craft: Aircraft,
    body: new Physics3D.Body({ type: "kinematic", mass: 15, layer: 32, sleeping: false }),
    envelope: new Physics3D.SphereCollider({ radius: 4.5, offset: new Vec3(0, 1.2, 0), friction: 0.6 }),
    throat: new Physics3D.SphereCollider({ radius: 2, offset: new Vec3(0, -4.2, 0), friction: 0.6 }),
    floor: new Physics3D.BoxCollider({ size: new Vec3(2.4, 0.16, 2.4), offset: new Vec3(0, -9.9, 0), friction: 0.6 }),
    front: new Physics3D.BoxCollider({ size: new Vec3(2.4, 1.2, 0.16), offset: new Vec3(0, -9.3, 1.12), friction: 0.6 }),
    back: new Physics3D.BoxCollider({ size: new Vec3(2.4, 1.2, 0.16), offset: new Vec3(0, -9.3, -1.12), friction: 0.6 }),
    left: new Physics3D.BoxCollider({ size: new Vec3(0.16, 1.2, 2.4), offset: new Vec3(-1.12, -9.3, 0), friction: 0.6 }),
    right: new Physics3D.BoxCollider({ size: new Vec3(0.16, 1.2, 2.4), offset: new Vec3(1.12, -9.3, 0), friction: 0.6 }),
});

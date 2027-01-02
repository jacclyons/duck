import { defineEntity, Physics3D, Quat, Vec3 } from "@purrnet/cheetah";
import { Aircraft } from "./aircraft.js";
import { Chunk } from "./building.js";
import { Duck } from "./duck.js";
import { Car } from "./car.js"; // after the duck, which needs the prop it extends
import { Glass } from "./glass.js";
import { Fixture, Tank } from "./lab.js";
import { Deck, Land } from "./land.js";
import { Machine } from "./machine.js";
import { Prop } from "./prop.js";
import { Ride } from "./ride.js";
import { Section } from "./section.js";
import { DUCK_HEIGHT, DUCK_RADIUS } from "./tuning.js";

// Everything that can be thrown is a bullet. Without that, a fast one went through ducks between two ticks
// Layers are in tuning.ts: ground 1, building 2, prop 4, duck 8, section 16, air 32, glass 64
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
/** A parked bus, scooter or bicycle. Rides.use gives it wheels. */
export const RideE = defineEntity({
    ride: Ride,
    body: new Physics3D.Body({ type: "dynamic", mass: 1, layer: 4, bullet: true }),
    box: new Physics3D.BoxCollider({ size: new Vec3(1, 1, 1), friction: 0.6, bounce: 0.12 }),
});
// A car weighs 6, so its springs and wheels are far lighter than those of a real one
const WHEEL = {
    radius: 0.36, suspensionDistance: 0.3, mass: 0.1, wheelDampingRate: 0.05, forceAppPointDistance: 0.25,
    suspensionSpring: { spring: 420, damper: 22, targetPosition: 0.5 },
};
/** A car. It faces +z and its left is +x. page/art/cars.ts draws it around the same places. Rides.build turns it into a bus, a scooter or a bicycle. */
export const CarE = defineEntity({
    car: Car,
    body: new Physics3D.Body({ type: "dynamic", mass: 6, layer: 4, bullet: true }),
    chassis: new Physics3D.BoxCollider({ size: new Vec3(1.9, 0.62, 4), offset: new Vec3(0, -0.16, 0), friction: 0.35, bounce: 0.12 }),
    /** Its cabin, or whoever rides on two wheels. */
    upper: new Physics3D.BoxCollider({ size: new Vec3(1.45, 0.8, 2), offset: new Vec3(0, 0.5, -0.25), friction: 0.5, bounce: 0.12, density: 0.1 }),
    engine: new Physics3D.Car({ topSpeed: 26, reverseSpeed: 12, acceleration: 15, brakeForce: 30, brake: 0.25, drive: "all", steerAngle: 34, steerAngleAtTopSpeed: 9, steerSpeed: 220, antiRoll: 0.6, downforce: 0.3 }),
    frontLeft: new Physics3D.WheelCollider({ ...WHEEL, center: new Vec3(0.8, -0.24, 1.3) }),
    frontRight: new Physics3D.WheelCollider({ ...WHEEL, center: new Vec3(-0.8, -0.24, 1.3) }),
    rearLeft: new Physics3D.WheelCollider({ ...WHEEL, center: new Vec3(0.8, -0.24, -1.25) }),
    rearRight: new Physics3D.WheelCollider({ ...WHEEL, center: new Vec3(-0.8, -0.24, -1.25) }),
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
/** Part of the lab's frame. */
export const FixtureE = defineEntity({
    fixture: Fixture,
    body: new Physics3D.Body({ type: "static", layer: 1 }),
    box: new Physics3D.BoxCollider({ size: new Vec3(1, 1, 1), friction: 0.6 }),
});
/** The floor and the lid of a tank in the lab. */
export const TankE = defineEntity({
    tank: Tank,
    body: new Physics3D.Body({ type: "static", layer: 1 }),
    base: new Physics3D.HullCollider({ friction: 0.6 }),
    lid: new Physics3D.HullCollider({ friction: 0.6 }),
});
/** A tank's glass: twelve panes around it, as wide as TANK_R and as tall as from TANK_FLOOR to TANK_TOP. */
export const TubeE = defineEntity({
    glass: Glass,
    body: new Physics3D.Body({ type: "static", layer: 64 }),
    p0: new Physics3D.BoxCollider({ size: new Vec3(1.668, 6.7, 0.16), offset: new Vec3(0, 0, 3), rotation: Quat.euler(0, 0, 0) }),
    p1: new Physics3D.BoxCollider({ size: new Vec3(1.668, 6.7, 0.16), offset: new Vec3(1.5, 0, 2.5981), rotation: Quat.euler(0, 0.5236, 0) }),
    p2: new Physics3D.BoxCollider({ size: new Vec3(1.668, 6.7, 0.16), offset: new Vec3(2.5981, 0, 1.5), rotation: Quat.euler(0, 1.0472, 0) }),
    p3: new Physics3D.BoxCollider({ size: new Vec3(1.668, 6.7, 0.16), offset: new Vec3(3, 0, 0), rotation: Quat.euler(0, 1.5708, 0) }),
    p4: new Physics3D.BoxCollider({ size: new Vec3(1.668, 6.7, 0.16), offset: new Vec3(2.5981, 0, -1.5), rotation: Quat.euler(0, 2.0944, 0) }),
    p5: new Physics3D.BoxCollider({ size: new Vec3(1.668, 6.7, 0.16), offset: new Vec3(1.5, 0, -2.5981), rotation: Quat.euler(0, 2.61799, 0) }),
    p6: new Physics3D.BoxCollider({ size: new Vec3(1.668, 6.7, 0.16), offset: new Vec3(0, 0, -3), rotation: Quat.euler(0, 3.14159, 0) }),
    p7: new Physics3D.BoxCollider({ size: new Vec3(1.668, 6.7, 0.16), offset: new Vec3(-1.5, 0, -2.5981), rotation: Quat.euler(0, 3.66519, 0) }),
    p8: new Physics3D.BoxCollider({ size: new Vec3(1.668, 6.7, 0.16), offset: new Vec3(-2.5981, 0, -1.5), rotation: Quat.euler(0, 4.18879, 0) }),
    p9: new Physics3D.BoxCollider({ size: new Vec3(1.668, 6.7, 0.16), offset: new Vec3(-3, 0, 0), rotation: Quat.euler(0, 4.71239, 0) }),
    p10: new Physics3D.BoxCollider({ size: new Vec3(1.668, 6.7, 0.16), offset: new Vec3(-2.5981, 0, 1.5), rotation: Quat.euler(0, 5.23599, 0) }),
    p11: new Physics3D.BoxCollider({ size: new Vec3(1.668, 6.7, 0.16), offset: new Vec3(-1.5, 0, 2.5981), rotation: Quat.euler(0, 5.75959, 0) }),
});
/** A window of the lab, or a skylight. */
export const PaneE = defineEntity({
    glass: Glass,
    body: new Physics3D.Body({ type: "static", layer: 64 }),
    box: new Physics3D.BoxCollider({ size: new Vec3(1, 1, 1), friction: 0.3 }),
});
/** The Dampener. */
export const MachineE = defineEntity({
    machine: Machine,
    body: new Physics3D.Body({ type: "static", layer: 1 }),
    box: new Physics3D.BoxCollider({ size: new Vec3(1, 1, 1), friction: 0.6 }),
});

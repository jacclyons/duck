import { Simulated, Vec3, type f32, type i32 } from "@purrnet/cheetah";
import { Building } from "./building.js";
import { City } from "./city.js";
import { FixtureE, MachineE, PaneE, TankE, TubeE } from "./entities.js";
import { Pane } from "./glass.js";
import { Kind } from "./kinds.js";
import { Ground, Land } from "./land.js";
import { Prop } from "./prop.js";
import {
    CELL, DUCK_HEIGHT, HALL_N, HALL_S, HALL_X, LAB, MACHINE_Y, MACHINE_Z, ROOF, SEABED, STOREY, TANK_FLOOR, TANK_HP, TANK_R, TANK_RING, TANK_TOP, WING_N, WING_X,
} from "./tuning.js";

/** What the lab is built with that never breaks. */
export const enum Part { Pillar, Beam, Stand }

/** A pillar, a beam or a stand. */
export class Fixture extends Simulated {
    look: i32 = 0;
    size = Vec3.one;
}

/** The floor and the lid of a tank. Its glass is a Glass with the same seat. */
export class Tank extends Simulated {
    /** Whose it is. Every color has one, so each player of a later co-op mode starts in their own. */
    seat: i32 = 0;
}

/**
 * The telekinesis lab, on an island of its own. The hall has eight tanks on an arc, and each faces the observation window
 * in the north wall. Behind that is the wing with the Dampener. Beyond the outer walls are the beach and the sea.
 */
export class Lab extends Simulated {
    /** Where a tank is on the arc, which is also the way its duck faces. The first two are in the middle, and the others next to them. */
    static angle(seat: i32): f32 {
        const pair: i32 = Math.floor(seat / 2);
        return (seat % 2 === 0 ? 1 : -1) * (0.17453 + 0.34907 * pair);
    }
    static tankAt(seat: i32): Vec3 {
        const a = Lab.angle(seat);
        return new Vec3(Math.sin(a) * TANK_RING, 0, Math.cos(a) * TANK_RING);
    }
    /** Where a duck starts in its tank: behind its test block. */
    static inTank(seat: i32): Vec3 {
        const a = Lab.angle(seat), r: f32 = TANK_RING + 0.9;
        return new Vec3(Math.sin(a) * r, TANK_FLOOR + DUCK_HEIGHT / 2 + 0.05, Math.cos(a) * r);
    }
    /** Where somebody who works here starts, in a ring around the Dampener. */
    static atWork(id: i32): Vec3 {
        const a = id * 2.4;
        return new Vec3(Math.sin(a) * (9 + (id % 3) * 2.5), DUCK_HEIGHT / 2 + 0.1, MACHINE_Z + 3 + Math.cos(a) * (6.5 + (id % 2) * 2));
    }
    /** True once a duck is past the outer walls, or on the roof. */
    static outside(at: Vec3): boolean {
        if (at.y > ROOF + 1) return true;
        if (Math.abs(at.x) < HALL_X + 3.4 && at.z > HALL_N - 3.4 && at.z < HALL_S + 3.4) return false;
        return Math.abs(at.x) > WING_X + 3.4 || at.z < WING_N - 3.4 || at.z > HALL_N;
    }

    static build() {
        Land.cone(Ground.Isle, 0, -4, 84, 0, 130, SEABED);
        Lab.walls();
        Lab.frame();
        Lab.glaze();
        for (let seat: i32 = 0; seat < 8; seat++) Lab.tank(seat);
        Lab.machine();
        Lab.hall();
        Lab.wing();
        Lab.beach();
    }

    private static walls() {
        City.building(0, HALL_S + 1.5, 20, 4, 1, LAB);
        for (let s: i32 = -1; s <= 1; s += 2) {
            City.building(s * (HALL_X + 1.5), 9, 1, 4, 14, LAB);
            City.building(s * 19.5, HALL_N - 1.5, 7, 4, 1, LAB);
            City.building(s * (WING_X + 1.5), -27, 1, 4, 8, LAB);
        }
        City.building(0, WING_N - 1.5, 14, 4, 1, LAB);
        // The wall over the observation window. Its lowest storey is off the ground, and holds all the same
        City.count += 1;
        Building.spawn({ position: new Vec3(0, STOREY * 2, HALL_N - 1.5), id: City.count, style: LAB, seed: 7, nx: 6, ny: 2, nz: 1 });
    }

    private static fixture(look: i32, at: Vec3, size: Vec3) {
        FixtureE.spawn({ position: at, box: { size: size }, fixture: { look: look, size: size } });
    }

    /** Pillars and beams of steel, which hold the roof up after the walls are gone. */
    private static frame() {
        const mid = ROOF / 2;
        for (let s: i32 = -1; s <= 1; s += 2) {
            for (let i: i32 = 0; i < 4; i++) {
                const z: f32 = i === 0 ? -11.5 : i === 1 ? 1.5 : i === 2 ? 19 : 29.5;
                Lab.fixture(Part.Pillar, new Vec3(s * 26.5, mid, z), new Vec3(1, ROOF, 1));
                City.claim(s * 26.5, z, 0.6, 0.6);
            }
            for (let i: i32 = 0; i < 3; i++) {
                Lab.fixture(Part.Pillar, new Vec3(s * 17.5, mid, -38.5 + i * 11.5), new Vec3(1, ROOF, 1));
                City.claim(s * 17.5, -38.5 + i * 11.5, 0.6, 0.6);
            }
        }
        for (let z: i32 = WING_N; z < HALL_N - 3; z += 6) Lab.fixture(Part.Beam, new Vec3(0, ROOF + 0.2, z), new Vec3(WING_X * 2 + 6, 0.4, 0.5));
        for (let z: i32 = HALL_N; z <= HALL_S; z += 6) Lab.fixture(Part.Beam, new Vec3(0, ROOF + 0.2, z), new Vec3(HALL_X * 2 + 6, 0.4, 0.5));
    }

    private static pane(look: i32, at: Vec3, size: Vec3) {
        PaneE.spawn({ position: at, box: { size: size }, glass: { look: look, size: size } });
    }

    /** The observation window and the skylights. */
    private static glaze() {
        // Each pane is as tall as the window, so that one throw makes a way through
        for (let x: i32 = 0; x < 6; x++) Lab.pane(Pane.Window, new Vec3((x - 2.5) * CELL, STOREY, HALL_N - 1.5), new Vec3(CELL - 0.06, STOREY * 2 - 0.06, 0.2));
        const size = new Vec3(5.94, 0.16, 5.44), y = ROOF + 0.2;
        for (let x: i32 = -4; x <= 4; x++) for (let z: i32 = 0; z < 7; z++) Lab.pane(Pane.Skylight, new Vec3(x * 6, y, HALL_N + 3 + z * 6), size);
        for (let x: i32 = 0; x < 6; x++) for (let z: i32 = 0; z < 4; z++) Lab.pane(Pane.Skylight, new Vec3(x * 6 - 15, y, WING_N + 3 + z * 6), size);
    }

    /** A ring of points at two heights, for a round floor or lid. */
    private static drum(top: f32, high: f32, foot: f32, low: f32): Vec3[] {
        const rim: Vec3[] = [];
        for (let i: i32 = 0; i < 22; i++) {
            const a = i * 0.2855993, s = Math.sin(a), c = Math.cos(a);
            rim.push(new Vec3(s * top, high, c * top));
            rim.push(new Vec3(s * foot, low, c * foot));
        }
        return rim;
    }

    private static tank(seat: i32) {
        const at = Lab.tankAt(seat), a = Lab.angle(seat), out = new Vec3(Math.sin(a), 0, Math.cos(a));
        City.claim(at.x, at.z, 4.2, 4.2);
        // Its floor slopes down at the edge, so that a duck can walk out and back in
        TankE.spawn({
            position: at, tank: { seat: seat },
            base: { vertices: Lab.drum(TANK_R + 0.35, TANK_FLOOR, TANK_R + 1.15, -0.1) }, lid: { vertices: Lab.drum(TANK_R + 0.35, TANK_TOP + 0.9, TANK_R + 0.35, TANK_TOP) },
        });
        const tall = TANK_TOP - TANK_FLOOR;
        TubeE.spawn({ position: new Vec3(at.x, TANK_FLOOR + tall / 2, at.z), glass: { look: Pane.Tank, seat: seat, size: new Vec3(TANK_R * 2, tall, TANK_R * 2), hp: TANK_HP } });
        Prop.make(Kind.Crate, at.sub(out.scale(1.4)).add(new Vec3(0, TANK_FLOOR, 0)), a, false);
    }

    private static machine() {
        const size = new Vec3(4, 7, 4);
        Lab.fixture(Part.Stand, new Vec3(0, MACHINE_Y / 2, MACHINE_Z), new Vec3(6, MACHINE_Y, 6));
        City.claim(0, MACHINE_Z, 3.4, 3.4);
        MachineE.spawn({ position: new Vec3(0, MACHINE_Y + size.y / 2, MACHINE_Z), box: { size: size }, machine: { size: size } });
    }

    /** A desk with a screen on it, and its chair. It faces the way of its turn. */
    private static desk(x: f32, z: f32, turn: f32) {
        if (!City.set(Kind.Desk, x, z, turn)) return;
        Prop.make(Kind.Television, new Vec3(x, 0.93, z), turn, false);
        City.set(Kind.Chair, x + Math.sin(turn) * 1.1, z + Math.cos(turn) * 1.1, turn + Math.PI);
    }

    /** Between the tanks and the window: what the lab throws at walls for science, in reach of every tank. */
    private static hall() {
        for (let s: i32 = -1; s <= 1; s += 2) {
            Lab.desk(s * 4, 11, 0);
            Lab.desk(s * 11, 6, 0);
            Lab.desk(s * 6, 1, Math.PI);
            City.set(Kind.Cart, s * 15, 1, 0.4 * s);
            City.set(Kind.Piano, s * 21, -3, 1.57 * s);
            City.set(Kind.Vending, s * 24, -10.8, 0);
            City.set(Kind.PottedPalm, s * 11, -10.8, 0);
            City.set(Kind.Shelf, s * 16, -11.3, 0);
            City.set(Kind.Shelf, s * 18, -11.3, 0);
            for (let i: i32 = 0; i < 3; i++) {
                City.set(Kind.Crate, s * (12 + i * 1.5), -6, 0.2 * i);
                City.set(Kind.Barrel, s * (2 + i * 2.2), -7.5, 0);
                City.set(Kind.Cone, s * (3.4 + i * 3), -10.4, 0);
            }
            Prop.make(Kind.Crate, new Vec3(s * 12.7, 1.24, -6), 0.5, false);
        }
        City.set(Kind.Bathtub, 0, 4, 1.2);
        City.set(Kind.Melon, 0.3, 7.5, 0);
    }

    /** Around the Dampener, where everyone works. */
    private static wing() {
        for (let s: i32 = -1; s <= 1; s += 2) {
            for (let i: i32 = 0; i < 3; i++) Lab.desk(s * 15, -35 + i * 5, -1.5708 * s);
            Lab.desk(s * 6, -19, Math.PI);
            City.set(Kind.Shelf, s * 5, -38.5, 0);
            City.set(Kind.Shelf, s * 7, -38.5, 0);
            City.set(Kind.Barrel, s * 11, -37, 0);
            City.set(Kind.Barrel, s * 12.2, -37.4, 0);
            City.set(Kind.Crate, s * 9, -24, 0.3);
        }
        City.set(Kind.Sofa, -12, -17, 0);
        City.set(Kind.Fridge, 16, -17, 0);
        City.set(Kind.Toilet, 12, -17, 0.5);
        City.set(Kind.CafeTable, 9.5, -33, 0);
    }

    /** What waits outside. */
    private static beach() {
        for (let i: i32 = 0; i < 34; i++) {
            const a = i * 0.1848 + City.range(-0.05, 0.05), r = City.range(56, 80), x = Math.sin(a) * r, z = -4 + Math.cos(a) * r;
            if (Math.abs(x) < 34 && z > -48 && z < 38) continue;
            if (i % 6 === 5) City.set(Kind.Boat, x, z, a);
            else if (i % 6 === 2) City.set(Kind.Crate, x, z, a);
            else City.plant(Kind.Palm, new Vec3(x, 0, z), a * 3);
        }
        for (let s: i32 = -1; s <= 1; s += 2) {
            City.set(Kind.Car, s * 27, -38, 0);
            City.set(Kind.Dumpster, s * 24, -25, 1.5708);
        }
    }
}

import { Match, Simulated, Vec3, type f32, type i32, type Quat } from "@purrnet/cheetah";
import type { Car } from "./car.js";
import { CarE, RideE } from "./entities.js";
import { Kind, Kinds } from "./kinds.js";
import type { Ride } from "./ride.js";
import {
    BIKE_ACCELERATION, BIKE_BOOST, BIKE_SPEED, BOOST_ACCELERATION, BOOST_SPEED, BUS_ACCELERATION, BUS_BOOST, BUS_RAM, BUS_SPEED, CAR_ACCELERATION, CAR_SPEED, EJECT_SPEED,
    RAM_SPEED, SCOOTER_ACCELERATION, SCOOTER_BOOST, SCOOTER_SPEED, SEAT_BACK, SEAT_FRONT, SEAT_X, SEAT_Y, SPILL_SPEED,
} from "./tuning.js";

/** What ducks can drive or ride, and how each of them differs from a car. They all face +z, and their left is +x. */
export class Rides extends Simulated {
    static is(kind: i32): boolean { return kind === Kind.Car || kind === Kind.Bus || Rides.narrow(kind); }
    /** On two wheels, with its riders in the open. */
    static narrow(kind: i32): boolean { return kind === Kind.Scooter || kind === Kind.Bike; }

    /** Ride.look() of one that starts at this place. */
    static look(kind: i32, home: Vec3): i32 {
        if (kind === Kind.Bus) return 4;
        if (kind === Kind.Scooter) return 5;
        if (kind === Kind.Bike) return 6;
        const n: i32 = Math.floor(Math.abs(home.x * 3.1 + home.z * 5.7));
        return n % 4;
    }

    static seats(kind: i32): i32 { return kind === Kind.Bus ? 8 : Rides.narrow(kind) ? 2 : 4; }

    /** Where a seat is from the middle. The first one drives. */
    static seat(kind: i32, place: i32): Vec3 {
        if (kind === Kind.Scooter) return new Vec3(0, place === 0 ? 0.77 : 0.82, place === 0 ? -0.16 : -0.72);
        if (kind === Kind.Bike) return new Vec3(0, place === 0 ? 0.84 : 0.74, place === 0 ? -0.2 : -0.76);
        const side: f32 = place % 2 === 0 ? 1 : -1;
        // Rows of two, and the door is across from the driver
        if (kind === Kind.Bus) return new Vec3(side * 0.62, 0.16, 2.35 - Math.floor(place / 2) * 1.45);
        return new Vec3(side * SEAT_X, SEAT_Y, place < 2 ? SEAT_FRONT : SEAT_BACK);
    }

    /** What its engine aims for, which its tires hold back a little. */
    static speed(kind: i32, boost: boolean): f32 {
        if (kind === Kind.Bus) return boost ? BUS_BOOST : BUS_SPEED;
        if (kind === Kind.Scooter) return boost ? SCOOTER_BOOST : SCOOTER_SPEED;
        if (kind === Kind.Bike) return boost ? BIKE_BOOST : BIKE_SPEED;
        return boost ? BOOST_SPEED : CAR_SPEED;
    }
    static acceleration(kind: i32, boost: boolean): f32 {
        const more: f32 = boost ? BOOST_ACCELERATION / CAR_ACCELERATION : 1;
        if (kind === Kind.Bus) return BUS_ACCELERATION * more;
        if (kind === Kind.Scooter) return SCOOTER_ACCELERATION * more;
        if (kind === Kind.Bike) return BIKE_ACCELERATION * more;
        return CAR_ACCELERATION * more;
    }

    /** From this speed on it goes through walls. Two wheels never do. */
    static ram(kind: i32): f32 { return kind === Kind.Bus ? BUS_RAM : Rides.narrow(kind) ? 1000 : RAM_SPEED; }
    /** A crash this hard throws everybody off. */
    static eject(kind: i32): f32 { return Rides.narrow(kind) ? SPILL_SPEED : EJECT_SPEED; }

    /** How high above its middle a duck stands on top of it. */
    static top(kind: i32): f32 { return Kinds.sizeOf(kind).y * 0.5 + 1.35; }

    /** Makes a parked bus, scooter or bicycle, which is a box. */
    static park(kind: i32, at: Vec3, turn: Quat, home: Vec3, homeTurn: Quat, extra: boolean, asleep: boolean): Ride {
        const size = Kinds.sizeOf(kind);
        return RideE.spawn({
            position: at, rotation: turn, body: { mass: Kinds.massOf(kind), asleep: asleep }, box: { size: size },
            ride: { kind: kind, size: size, home: home, homeTurn: homeTurn, extra: extra, born: Match.tick, punch: Kinds.punchOf(kind) },
        }).ride;
    }

    /** Somebody gets on a parked one: it gets its wheels. */
    static use(from: Ride): Car {
        for (const e of RideE.findAll()) if (e.ride === from) e.body.enabled = false; // or the two would push each other apart
        const car = Rides.build(from.kind, from.position, from.rotation, from.home, from.homeTurn, from.extra);
        Rides.same(from, car);
        return car;
    }

    /** Everybody left it: it is a box again. */
    static leave(from: Car) { Rides.same(from, Rides.park(from.kind, from.position, from.rotation, from.home, from.homeTurn, from.extra, true)); }

    private static same(from: Ride, to: Ride) {
        to.wreck = from.wreck;
        to.style = from.style;
        to.born = from.born;
        to.credit = from.credit;
        to.creditTick = from.creditTick;
        from.fading = 1; // it's there until the end of the tick, and a second duck mustn't get on it
        from.destroy();
    }

    /**
     * Makes one with wheels. They are all the same entity, so whatever holds for a car holds for the rest. The others get boxes, wheels and springs of their own:
     * springs in proportion to their mass, and for two wheels four that stand close together, of which the page draws two.
     */
    static build(kind: i32, at: Vec3, turn: Quat, home: Vec3, homeTurn: Quat, extra: boolean): Car {
        const size = Kinds.sizeOf(kind), mass = Kinds.massOf(kind), punch = Kinds.punchOf(kind), born = Match.tick;
        if (kind === Kind.Bus) {
            return CarE.spawn({
                position: at, rotation: turn, body: { mass: mass, asleep: !extra },
                chassis: { size: new Vec3(2.36, 1, 7.2), offset: new Vec3(0, -0.53, 0) }, upper: { size: new Vec3(2.24, 1.36, 6.9), offset: new Vec3(0, 0.66, 0), density: 0.05 },
                engine: { steerAngle: 42, steerAngleAtTopSpeed: 15, reverseSpeed: 9, steerSpeed: 150, antiRoll: 0.9 },
                frontLeft: { center: new Vec3(0.95, -0.79, 2.3), radius: 0.46, mass: 0.14, wheelDampingRate: 0.07, suspensionSpring: { spring: 560, damper: 30 } },
                frontRight: { center: new Vec3(-0.95, -0.79, 2.3), radius: 0.46, mass: 0.14, wheelDampingRate: 0.07, suspensionSpring: { spring: 560, damper: 30 } },
                rearLeft: { center: new Vec3(0.95, -0.79, -2.2), radius: 0.46, mass: 0.14, wheelDampingRate: 0.07, suspensionSpring: { spring: 560, damper: 30 } },
                rearRight: { center: new Vec3(-0.95, -0.79, -2.2), radius: 0.46, mass: 0.14, wheelDampingRate: 0.07, suspensionSpring: { spring: 560, damper: 30 } },
                car: { kind: kind, size: size, home: home, homeTurn: homeTurn, extra: extra, born: born, punch: punch },
            }).car;
        }
        if (kind === Kind.Scooter) {
            return CarE.spawn({
                position: at, rotation: turn, body: { mass: mass, asleep: !extra },
                chassis: { size: new Vec3(0.5, 0.72, 1.8), offset: new Vec3(0, -0.12, 0) }, upper: { size: new Vec3(0.7, 1.1, 0.8), offset: new Vec3(0, 0.8, -0.3), density: 0.02, enabled: false },
                engine: { steerAngle: 32, steerAngleAtTopSpeed: 4, reverseSpeed: 6, antiRoll: 0, downforce: 0.2 },
                frontLeft: { center: new Vec3(0.17, -0.31, 0.64), radius: 0.26, suspensionDistance: 0.16, mass: 0.033, wheelDampingRate: 0.008, suspensionSpring: { spring: 180, damper: 8 } },
                frontRight: { center: new Vec3(-0.17, -0.31, 0.64), radius: 0.26, suspensionDistance: 0.16, mass: 0.033, wheelDampingRate: 0.008, suspensionSpring: { spring: 180, damper: 8 } },
                rearLeft: { center: new Vec3(0.17, -0.31, -0.58), radius: 0.26, suspensionDistance: 0.16, mass: 0.033, wheelDampingRate: 0.008, suspensionSpring: { spring: 180, damper: 8 } },
                rearRight: { center: new Vec3(-0.17, -0.31, -0.58), radius: 0.26, suspensionDistance: 0.16, mass: 0.033, wheelDampingRate: 0.008, suspensionSpring: { spring: 180, damper: 8 } },
                car: { kind: kind, size: size, home: home, homeTurn: homeTurn, extra: extra, born: born, punch: punch },
            }).car;
        }
        if (kind === Kind.Bike) {
            return CarE.spawn({
                position: at, rotation: turn, body: { mass: mass, asleep: !extra },
                chassis: { size: new Vec3(0.42, 0.66, 1.7), offset: new Vec3(0, -0.06, 0) }, upper: { size: new Vec3(0.66, 1.1, 0.7), offset: new Vec3(0, 0.85, -0.3), density: 0.02, enabled: false },
                engine: { steerAngle: 34, steerAngleAtTopSpeed: 6, reverseSpeed: 4, antiRoll: 0, downforce: 0.2 },
                frontLeft: { center: new Vec3(0.17, -0.185, 0.57), radius: 0.33, suspensionDistance: 0.12, mass: 0.015, wheelDampingRate: 0.004, suspensionSpring: { spring: 90, damper: 4 } },
                frontRight: { center: new Vec3(-0.17, -0.185, 0.57), radius: 0.33, suspensionDistance: 0.12, mass: 0.015, wheelDampingRate: 0.004, suspensionSpring: { spring: 90, damper: 4 } },
                rearLeft: { center: new Vec3(0.17, -0.185, -0.57), radius: 0.33, suspensionDistance: 0.12, mass: 0.015, wheelDampingRate: 0.004, suspensionSpring: { spring: 90, damper: 4 } },
                rearRight: { center: new Vec3(-0.17, -0.185, -0.57), radius: 0.33, suspensionDistance: 0.12, mass: 0.015, wheelDampingRate: 0.004, suspensionSpring: { spring: 90, damper: 4 } },
                car: { kind: kind, size: size, home: home, homeTurn: homeTurn, extra: extra, born: born, punch: punch },
            }).car;
        }
        return CarE.spawn({
            position: at, rotation: turn, body: { mass: mass, asleep: !extra },
            car: { kind: kind, size: size, home: home, homeTurn: homeTurn, extra: extra, born: born, punch: punch },
        }).car;
    }
}

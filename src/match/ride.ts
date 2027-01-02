import { type f32, type i32, Vec3 } from "@purrnet/cheetah";
import { Prop } from "./prop.js";
import type { Car } from "./car.js";
import { Rides } from "./rides.js";

/**
 * Something ducks can get on or into. A parked bus, scooter or bicycle is only this, a box like any other loose thing, since a body with wheels
 * costs time on every tick, also asleep. It becomes a Car when somebody gets on, and is a box again once it stands still without them.
 */
export class Ride extends Prop {
    /** Which body it has on the page, and so how it sounds: one of the four cars in page/art/cars.ts, or 4 and up for the others. */
    look(): i32 { return Rides.look(this.kind, this.home); }

    /** The car it is once somebody gets on. */
    wheels(): Car { return Rides.use(this); }

    /** The first free seat, or -1. Nobody sits in a parked one. */
    freeSeat(): i32 { return 0; }

    /** Whether a duck may get in. */
    open(): boolean { return this.holder === 0 && this.wet === 0 && this.fading === 0; }

    /** How far a place is from its side, and 0 on it. */
    reach(to: Vec3): f32 {
        const at = this.rotation.inverse().rotate(to.sub(this.position)), half = this.size.scale(0.5);
        return new Vec3(Math.max(0, Math.abs(at.x) - half.x), Math.max(0, Math.abs(at.y) - half.y), Math.max(0, Math.abs(at.z) - half.z)).length();
    }
}

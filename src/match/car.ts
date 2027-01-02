import { before, Match, Physics3D, Quat, simulate, Vec2, Vec3, View, type f32, type i32, type PlayerID } from "@purrnet/cheetah";
import { Chunk } from "./building.js";
import { Calc } from "./calc.js";
import { Duck } from "./duck.js";
import { hooks } from "./hooks.js";
import { Kind, Kinds } from "./kinds.js";
import { Prop } from "./prop.js";
import { Rules } from "./rules.js";
import { Ride } from "./ride.js";
import { Rides } from "./rides.js";
import { BREAK_SPEED, HONK_TICKS, L_BUILDING, L_PROP, PICK_UP_TICKS, PLOW_SPEED, RAM_KEEP, RAM_PUNCH, RIGHT_TICKS, SLIDE_SPIN, STILL_TICKS } from "./tuning.js";

/** A car, or a bus, scooter or bicycle that somebody uses. It can be grabbed and thrown like any loose thing, and ducks can get in. The first of them drives. */
export class Car extends Ride {
    /** The pedals, as its driver holds them. */
    gas: f32 = 0;
    turn: f32 = 0;
    drift = false;
    boost = false;
    /** The last tick somebody was at the wheel. */
    drivenAt: i32 = -100;
    /** Somebody is at the wheel now. */
    driven = false;
    /** How fast it turns, which carries whoever stands on its roof. */
    spin = Vec3.zero;
    honkedAt: i32 = -100;
    /** How long it has lain on its side or its roof. */
    tipped: i32 = 0;
    /** How long it has stood still without a driver. */
    still: i32 = 0;

    /** Where a duck in one of its seats is. */
    seat(place: i32): Vec3 { return this.position.add(this.rotation.rotate(Rides.seat(this.kind, place))); }

    override wheels(): Car { return this; }

    /** The first free seat, or -1. */
    override freeSeat(): i32 {
        for (let place: i32 = 0; place < Rides.seats(this.kind); place++) {
            let taken = false;
            for (const d of Duck.findAll()) if (d.car === this && d.place === place) taken = true;
            if (!taken) return place;
        }
        return -1;
    }

    /** How fast the part of it at this place moves over the ground. */
    speedAt(at: Vec3): Vec3 {
        const arm = at.sub(this.position);
        return new Vec3(this.pre.x + this.spin.y * arm.z, 0, this.pre.z - this.spin.y * arm.x);
    }

    /** What its driver does this tick. */
    steer(stick: Vec2, drift: boolean, boost: boolean, honk: boolean, by: Duck) {
        this.gas = Calc.clamp(stick.y, -1, 1);
        this.turn = -Calc.clamp(stick.x, -1, 1); // a car's left is above 0
        this.drift = drift;
        this.boost = boost;
        this.drivenAt = Match.tick;
        if (!honk || Match.tick - this.honkedAt < HONK_TICKS) return;
        this.honkedAt = Match.tick;
        const at = this.position, style = this.look();
        View(() => hooks.honk(at, style));
        Rules.scare(at, by.id);
    }

    @simulate @before(() => Prop.prototype.step) drive(
        body: Physics3D.Body, engine: Physics3D.Car, upper: Physics3D.BoxCollider,
        frontLeft: Physics3D.WheelCollider, frontRight: Physics3D.WheelCollider, rearLeft: Physics3D.WheelCollider, rearRight: Physics3D.WheelCollider,
    ) {
        const driven = Match.tick - this.drivenAt <= 1 && this.holder === 0 && !this.goingHome && this.fading === 0;
        if (!driven) {
            if (this.driven) {
                // It rolls out by itself
                this.driven = false;
                this.boost = false;
                engine.throttle = 0;
                engine.steer = 0;
                engine.brake = 0.25;
                engine.handbrake = false;
                if (Rides.narrow(this.kind)) upper.enabled = false;
            }
            if (!body.asleep) this.spin = body.angularVelocity;
            if (this.kind === Kind.Car || !this.rested(body.asleep, body.velocity, body.angularVelocity)) return;
            // It is a box again. One that lies on its side only sleeps
            if (body.rotation.rotate(Vec3.up).y > 0.9) {
                body.enabled = false;
                Rides.leave(this);
            } else body.asleep = true;
            return;
        }
        if (this.wet > 0) {
            for (const d of Duck.findAll()) if (d.car === this) d.climbOut();
            return;
        }
        const narrow = Rides.narrow(this.kind);
        // On two wheels, this box is the rider. It's only there with one, so that they can be hit
        if (!this.driven && narrow) upper.enabled = true;
        this.driven = true;
        body.asleep = false;
        const fast = this.boost && this.gas > 0;
        engine.topSpeed = Rides.speed(this.kind, fast);
        engine.acceleration = Rides.acceleration(this.kind, fast);
        engine.throttle = this.gas;
        engine.steer = this.turn;
        engine.handbrake = this.drift;
        engine.brake = this.gas === 0 && !this.drift ? 0.12 : 0;

        let wheels: i32 = 0;
        if (frontLeft.isGrounded) wheels += 1;
        if (frontRight.isGrounded) wheels += 1;
        if (rearLeft.isGrounded) wheels += 1;
        if (rearRight.isGrounded) wheels += 1;
        const driver = this.driver();
        // Whoever threw it is to blame until it is back on its wheels
        if (driver !== null && wheels > 1) this.blame(driver.owner);
        if (wheels === 0) body.angularVelocity = this.level(body.rotation, body.angularVelocity);
        const up = body.rotation.rotate(Vec3.up);
        if (narrow && up.y > 0.55) body.angularVelocity = this.balance(body.rotation, body.angularVelocity);
        this.tipped = up.y < 0.55 && body.velocity.length() < 5 ? this.tipped + 1 : 0;
        if (this.tipped > (narrow ? PICK_UP_TICKS : RIGHT_TICKS)) {
            this.tipped = 0;
            const rise: f32 = narrow ? 5 : 9;
            // A hop that lasts as long as the turn back onto its wheels
            const angle = Math.acos(Calc.clamp(up.y, -1, 1));
            let axis = up.cross(Vec3.up);
            axis = axis.lengthSq() < 0.01 ? body.rotation.rotate(Vec3.forward) : axis.normalized();
            body.velocity = new Vec3(body.velocity.x * 0.3, rise, body.velocity.z * 0.3);
            body.angularVelocity = axis.scale(angle * 18 / rise);
        }
        if (!this.pushed) body.velocity = this.plow(body.velocity);
        this.spin = body.angularVelocity;
    }

    /** Whether it has now stood still long enough without anybody. */
    private rested(asleep: boolean, speed: Vec3, spin: Vec3): boolean {
        const still = this.open() && !this.goingHome && !this.pushed && (asleep || (speed.length() < 0.15 && spin.length() < 0.5));
        this.still = still ? this.still + 1 : 0;
        if (this.still <= STILL_TICKS) return false;
        this.still = 0;
        for (const d of Duck.findAll()) if (d.car === this) return false;
        return true;
    }

    driver(): Duck | null {
        for (const d of Duck.findAll()) if (d.car === this && d.place === 0) return d;
        return null;
    }

    /** In the air it turns its wheels toward the ground. */
    private level(turn: Quat, spin: Vec3): Vec3 {
        return spin.scale(0.975).add(turn.rotate(Vec3.up).cross(Vec3.up).scale(7 * Match.deltaTime));
    }

    /** A rider keeps two wheels upright, and catches a slide before it spins them around. The page leans them into a turn, and the match doesn't need to. */
    private balance(turn: Quat, spin: Vec3): Vec3 {
        const ahead = turn.rotate(Vec3.forward), tilt = turn.rotate(Vec3.right).y;
        const up = turn.rotate(Vec3.up), round = spin.dot(up), most: f32 = this.drift ? SLIDE_SPIN : 4;
        return spin.add(ahead.scale(-tilt * 12 - spin.dot(ahead))).add(up.scale(Calc.clamp(round, -most, most) - round));
    }

    /** It knocks trees and lamps out of its way, and at full speed it goes through walls. Gives the speed that leaves it. */
    private plow(v: Vec3): Vec3 {
        const speed = v.length(), by: PlayerID = this.culprit(), ram = Rides.ram(this.kind);
        if (speed < PLOW_SPEED || Rides.narrow(this.kind)) return v;
        const post = Physics3D.sweep(this, v.scale(Match.deltaTime * 2.3), { mask: L_PROP });
        if (post !== null && post.entity instanceof Prop && post.entity.rooted && !post.entity.pushed && (speed >= ram || Kinds.massOf(post.entity.kind) < 5)) {
            post.entity.shove(v.scale(0.85).add(new Vec3(0, 4, 0)));
            post.entity.blame(by);
            return v.scale(0.94);
        }
        if (speed < ram) return v;
        const hit = Physics3D.sweep(this, v.scale(Match.deltaTime * 1.6), { mask: L_BUILDING });
        if (hit === null || !(hit.entity instanceof Chunk) || Math.abs(hit.normal.y) > 0.5) return v;
        const building = hit.entity.building;
        if (building !== null) building.smash(hit.point, v.scale(1 / speed), BREAK_SPEED, RAM_PUNCH, by);
        this.wreck = Math.max(this.wreck, 1);
        return v.scale(RAM_KEEP);
    }

    override met(e: Physics3D.Hit, body: Physics3D.Body) {
        const other = e.other, speed = e.speed, at = e.point;
        // Ducks bounce off a driven car, and it goes on
        if (this.driven && other instanceof Duck) {
            body.velocity = this.pre.scale(0.97);
            if (speed > 7) View(() => hooks.impact(at, speed, 2));
            return;
        }
        super.met(e, body);
        if (speed < Rides.eject(this.kind)) return;
        // Small things in the way don't throw a rider off, unless somebody threw them
        if (Rides.narrow(this.kind) && other instanceof Prop && !other.rooted && Kinds.massOf(other.kind) < 2 && other.cameAt(this) < 9) return;
        const by: PlayerID = other instanceof Prop && other.culprit() !== this.culprit() ? other.culprit() : this.culprit();
        for (const d of Duck.findAll()) {
            if (d.car !== this) continue;
            d.blast(at, this.pre.scale(0.45).add(new Vec3(Math.random() * 6 - 3, 12 + Math.random() * 4, Math.random() * 6 - 3)), by);
        }
    }
}

import { before, Match, Physics3D, Quat, simulate, Vec2, Vec3, View, type f32, type i32, type PlayerID } from "@purrnet/cheetah";
import { Chunk } from "./building.js";
import { Calc } from "./calc.js";
import { Duck } from "./duck.js";
import { hooks } from "./hooks.js";
import { Kinds } from "./kinds.js";
import { Prop } from "./prop.js";
import { Rules } from "./rules.js";
import {
    BOOST_ACCELERATION, BOOST_SPEED, BREAK_SPEED, CAR_ACCELERATION, CAR_SEATS, CAR_SPEED, EJECT_SPEED, HONK_TICKS, L_BUILDING, L_PROP, PLOW_SPEED, RAM_KEEP, RAM_PUNCH, RAM_SPEED, RIGHT_TICKS, SEAT_BACK, SEAT_FRONT, SEAT_X, SEAT_Y,
} from "./tuning.js";

/** A car. It can be grabbed and thrown like any loose thing, and up to four ducks can get in. The first of them drives. */
export class Car extends Prop {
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

    /** Where a duck in one of its seats is. The first seat is the front left one, and +x is the left of a car. */
    seat(place: i32): Vec3 {
        const side: f32 = place % 2 === 0 ? SEAT_X : -SEAT_X, along: f32 = place < 2 ? SEAT_FRONT : SEAT_BACK;
        return this.position.add(this.rotation.rotate(new Vec3(side, SEAT_Y, along)));
    }

    /** The first free seat, or -1. */
    freeSeat(): i32 {
        for (let place: i32 = 0; place < CAR_SEATS; place++) {
            let taken = false;
            for (const d of Duck.findAll()) if (d.car === this && d.place === place) taken = true;
            if (!taken) return place;
        }
        return -1;
    }

    /** Whether a duck may get in. */
    open(): boolean { return this.holder === 0 && this.wet === 0 && this.fading === 0; }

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

    /** Which of the four bodies in page/art/cars.ts it has, and so how it sounds. */
    look(): i32 {
        const n: i32 = Math.floor(Math.abs(this.home.x * 3.1 + this.home.z * 5.7));
        return n % 4;
    }

    @simulate @before(() => Prop.prototype.step) drive(
        body: Physics3D.Body, engine: Physics3D.Car,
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
            }
            if (!body.asleep) this.spin = body.angularVelocity;
            return;
        }
        if (this.wet > 0) {
            for (const d of Duck.findAll()) if (d.car === this) d.climbOut();
            return;
        }
        this.driven = true;
        body.asleep = false;
        const fast = this.boost && this.gas > 0;
        engine.topSpeed = fast ? BOOST_SPEED : CAR_SPEED;
        engine.acceleration = fast ? BOOST_ACCELERATION : CAR_ACCELERATION;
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
        this.tipped = up.y < 0.55 && body.velocity.length() < 5 ? this.tipped + 1 : 0;
        if (this.tipped > RIGHT_TICKS) {
            this.tipped = 0;
            // A hop that lasts as long as the turn back onto its wheels
            const angle = Math.acos(Calc.clamp(up.y, -1, 1));
            let axis = up.cross(Vec3.up);
            axis = axis.lengthSq() < 0.01 ? body.rotation.rotate(Vec3.forward) : axis.normalized();
            body.velocity = new Vec3(body.velocity.x * 0.3, 9, body.velocity.z * 0.3);
            body.angularVelocity = axis.scale(angle / 0.5);
        }
        if (!this.pushed) body.velocity = this.plow(body.velocity);
        this.spin = body.angularVelocity;
    }

    driver(): Duck | null {
        for (const d of Duck.findAll()) if (d.car === this && d.place === 0) return d;
        return null;
    }

    /** In the air it turns its wheels toward the ground. */
    private level(turn: Quat, spin: Vec3): Vec3 {
        return spin.scale(0.975).add(turn.rotate(Vec3.up).cross(Vec3.up).scale(7 * Match.deltaTime));
    }

    /** It knocks trees and lamps out of its way, and at full speed it goes through walls. Gives the speed that leaves it. */
    private plow(v: Vec3): Vec3 {
        const speed = v.length(), by: PlayerID = this.culprit();
        if (speed < PLOW_SPEED) return v;
        const post = Physics3D.sweep(this, v.scale(Match.deltaTime * 2.3), { mask: L_PROP });
        if (post !== null && post.entity instanceof Prop && post.entity.rooted && !post.entity.pushed && (speed >= RAM_SPEED || Kinds.massOf(post.entity.kind) < 5)) {
            post.entity.shove(v.scale(0.85).add(new Vec3(0, 4, 0)));
            post.entity.blame(by);
            return v.scale(0.94);
        }
        if (speed < RAM_SPEED) return v;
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
        if (speed < EJECT_SPEED) return;
        const by: PlayerID = other instanceof Prop && other.culprit() !== this.culprit() ? other.culprit() : this.culprit();
        for (const d of Duck.findAll()) {
            if (d.car !== this) continue;
            d.blast(at, this.pre.scale(0.45).add(new Vec3(Math.random() * 6 - 3, 12 + Math.random() * 4, Math.random() * 6 - 3)), by);
        }
    }
}

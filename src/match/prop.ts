import {
    Match, on, Physics3D, Quat, simulate, Vec3, View, type f32, type i32, type PlayerID,
} from "@purrnet/cheetah";
import { Building, Chunk } from "./building.js";
import { Calc } from "./calc.js";
import { Duck } from "./duck.js";
import { BallE, CarE, PropE } from "./entities.js";
import { hooks } from "./hooks.js";
import { Kind, Kinds } from "./kinds.js";
import { Land } from "./land.js";
import { Thing } from "./thing.js";
import {
    BREAK_KEEP, BREAK_SPEED, CRACK_SPEED, HOLD_LOST, HOLD_LOST_TICKS, HOLD_MAX_SPEED, HOLD_RATE, L_BUILDING, L_PROP, PAY_ROOT, RUBBLE_CAP,
    SWEEP_SPEED, WATER_Y,
} from "./tuning.js";


/** A loose object: street furniture, cars, trees, what stands on roofs and in rooms, and rubble. */
export class Prop extends Thing {
    kind: i32 = 0;
    style: i32 = 0;
    size = Vec3.one;
    home = Vec3.zero;
    homeTurn = Quat.identity;
    /** Fixed in place until something grabs it or hits it hard, like a tree. */
    rooted = false;
    startsRooted = false;
    /** What it stands on or hangs from. When that goes, it falls. */
    base: Prop | null = null;
    base2: Prop | null = null;
    wall: Building | null = null;
    wallCell: i32 = -1;
    /** Rubble and furniture that the cap may remove. */
    extra = false;
    born: i32 = 0;
    /** Above 0 while it shrinks away. */
    fading: i32 = 0;
    wet: i32 = 0;
    /** How hard a car has been hit: 1 for a dent, 2 for a lost door and an open hood. */
    wreck: i32 = 0;
    /** Set to put it back where it started at its next step. */
    goingHome = false;
    busy = false;
    moving = false;

    static make(kind: i32, feet: Vec3, turn: f32, extra: boolean): Prop {
        const size = Kinds.sizeOf(kind), at = feet.add(new Vec3(0, size.y * 0.5 + 0.01, 0)), spin = Quat.euler(0, turn, 0);
        if (kind === Kind.BeachBall || kind === Kind.Snowball) {
            const snow = kind === Kind.Snowball;
            return BallE.spawn({
                position: at, rotation: spin, body: { mass: Kinds.massOf(kind), asleep: true }, ball: { bounce: snow ? 0.05 : 0.75 },
                prop: { kind: kind, size: size, home: at, homeTurn: spin, extra: extra, born: Match.tick, punch: snow ? 0.95 : 0.85 },
            }).prop;
        }
        if (kind === Kind.Car) {
            return CarE.spawn({
                position: at, rotation: spin, body: { mass: Kinds.massOf(kind), asleep: !extra },
                car: { kind: kind, size: size, home: at, homeTurn: spin, extra: extra, born: Match.tick, punch: Kinds.punchOf(kind) },
            }).car;
        }
        return PropE.spawn({
            position: at, rotation: spin, body: { mass: Kinds.massOf(kind), asleep: !extra }, box: { size: size },
            prop: { kind: kind, size: size, home: at, homeTurn: spin, extra: extra, born: Match.tick, punch: Kinds.punchOf(kind) },
        }).prop;
    }

    static root(kind: i32, feet: Vec3, turn: f32): Prop {
        const size = Kinds.sizeOf(kind), at = feet.add(new Vec3(0, size.y * 0.5, 0)), spin = Quat.euler(0, turn, 0);
        return PropE.spawn({
            position: at, rotation: spin,
            prop: { kind: kind, size: size, home: at, homeTurn: spin, rooted: true, startsRooted: true, punch: Kinds.punchOf(kind) },
            body: { mass: Kinds.massOf(kind), type: "static" }, box: { size: size },
        }).prop;
    }

    static rubble(at: Vec3, speed: Vec3, style: i32, by: PlayerID) {
        const size = new Vec3(0.5 + Math.random() * 1.1, 0.35 + Math.random() * 0.6, 0.4 + Math.random() * 0.9);
        PropE.spawn({
            position: new Vec3(at.x, Math.max(Math.max(0, Land.heightAt(at.x, at.z)) + 0.6, at.y), at.z),
            rotation: Quat.euler(Math.random() * 3, Math.random() * 3, Math.random() * 3),
            prop: {
                kind: Kind.Rubble, style: style, size: size, home: at, extra: true, born: Match.tick, credit: by,
                creditTick: Match.tick, punch: 0.9,
            },
            body: { mass: 1.2, velocity: speed, angularVelocity: new Vec3(Math.random() * 8 - 4, Math.random() * 8 - 4, Math.random() * 8 - 4) },
            box: { size: size },
        });
    }

    /** Keeps the extras under the cap: the oldest that rest, that nobody holds, and that no player is near or facing. */
    @simulate static tidy() {
        if (Match.tick % 20 !== 0) return;
        let count: i32 = 0;
        for (const p of Prop.findAll()) if (p.extra && p.fading === 0) count += 1;
        for (let n: i32 = 0; n < 12 && count > RUBBLE_CAP; n++) {
            let pick: Prop | null = null;
            let oldest: i32 = 2147483647;
            for (const p of Prop.findAll()) {
                if (!p.extra || p.fading > 0 || p.busy || p.born >= oldest) continue;
                // Well over the cap, it may take what somebody sees: it shrinks, and doesn't blink out
                if (count < RUBBLE_CAP + 40 && (p.moving || Duck.seenByAny(p.position))) continue;
                oldest = p.born;
                pick = p;
            }
            if (pick === null) return;
            pick.fading = 1;
            count -= 1;
        }
    }

    /** True once whatever it stands on or hangs from has gone. */
    private unheld(): boolean {
        if (this.holder !== 0 || this.pushed) return true;
        if (this.wallCell >= 0 && this.wall !== null) {
            const wall = this.wall;
            if (wall.version > 0 && wall.isBroken(this.wallCell)) return true;
        }
        if (this.base !== null && !this.base.rooted) return true;
        return this.base2 !== null && !this.base2.rooted;
    }

    @simulate step(body: Physics3D.Body) {
        // Nearly everything lies still, so that comes first, and writes nothing
        if (this.holder === 0 && !this.pushed && !this.goingHome && !this.busy && this.fading === 0) {
            if (this.rooted) {
                if (this.wallCell < 0 && this.base === null && this.base2 === null) return;
            } else if (!this.moving && body.asleep) return;
        }
        this.busy = this.holder !== 0 || this.wet > 0; // what rests on the seabed still has to go home
        if (this.goingHome) {
            this.goingHome = false;
            this.holder = 0;
            this.pushed = false;
            this.wet = 0;
            this.wreck = 0;
            this.fading = 0;
            this.pre = Vec3.zero;
            this.rooted = this.startsRooted;
            body.enabled = true; // a burst one was out of the way
            body.gravityScale = 1;
            body.linearDamping = 0;
            body.position = this.home;
            body.rotation = this.homeTurn;
            if (this.rooted) body.type = "static";
            else {
                body.velocity = Vec3.zero;
                body.angularVelocity = Vec3.zero;
            }
            this.snap();
            return;
        }
        if (this.fading > 0) {
            this.fading += 1;
            if (this.fading > 30) {
                // What the city was built with comes back with a reset, so it only goes out of the way
                if (this.extra) this.destroy();
                else if (this.fading < 33) { body.enabled = false; }
            }
            return;
        }
        if (this.rooted) {
            if (!this.unheld()) return;
            this.rooted = false;
            if (this.pushed) Duck.pay(this.culprit(), PAY_ROOT, body.position);
            body.type = "dynamic";
            body.asleep = false;
        }
        if (this.holder !== 0) {
            const holder = Duck.byId(this.holder);
            const off = this.want.sub(body.position);
            this.lost = off.length() > HOLD_LOST ? this.lost + 1 : 0;
            if (holder === null || this.lost > HOLD_LOST_TICKS) {
                this.holder = 0;
                body.gravityScale = 1;
                return;
            }
            body.asleep = false;
            body.gravityScale = 0;
            body.velocity = Calc.limit(off.scale(HOLD_RATE), HOLD_MAX_SPEED);
            body.angularVelocity = body.angularVelocity.scale(0.94).add(new Vec3(0, 0.03, 0.01));
            this.pre = body.velocity;
            return;
        }
        if (this.pushed) {
            this.pushed = false;
            this.lost = 0;
            body.asleep = false;
            body.gravityScale = 1;
            body.velocity = this.push;
        }
        const at = body.position;
        if (at.y < WATER_Y - 0.4) {
            if (this.wet === 0) {
                View(() => hooks.splash(at, false));
                body.velocity = body.velocity.scale(0.15);
            }
            this.wet += 1;
            body.gravityScale = 0.08;
            body.linearDamping = 1.5;
            // It lies on the seabed until nobody sees it go, or for a minute
            if (this.wet >= 300 && this.wet % 20 === 0 && (this.wet >= 3600 || !Duck.seenByAny(at))) {
                if (this.extra) this.destroy();
                else this.goingHome = true;
                return;
            }
        } else if (this.wet > 0) {
            this.wet = 0;
            body.gravityScale = 1;
            body.linearDamping = 0;
        }
        if (body.asleep) { this.pre = Vec3.zero; this.moving = false; return; }
        if (body.velocity.length() > SWEEP_SPEED) body.velocity = this.fly(body.velocity, at);
        this.pre = body.velocity;
        this.moving = this.pre.lengthSq() > 1;
    }

    /** Fast bodies look ahead, so a throw that will break a wall goes through it and doesn't bounce. */
    private fly(v: Vec3, at: Vec3): Vec3 {
        const speed = v.length();
        // It tears loose a tree or a streetlight in its way, and keeps going
        const post = Physics3D.sweep(this, v.scale(Match.deltaTime * 2.3), { mask: L_PROP });
        if (post !== null && post.entity instanceof Prop && post.entity.rooted && !post.entity.pushed) {
            post.entity.shove(v.scale(0.7).add(new Vec3(0, 3, 0)));
            post.entity.blame(this.culprit());
            return v.scale(0.8);
        }
        const hit = Physics3D.sweep(this, v.scale(Match.deltaTime * 1.3), { mask: L_BUILDING });
        if (hit === null || speed < BREAK_SPEED || !(hit.entity instanceof Chunk)) return v;
        const building = hit.entity.building;
        if (building !== null) building.smash(hit.point, v.scale(1 / speed), speed, this.punch, this.culprit());
        if (this.kind === Kind.WaterTank) this.burst(at);
        if (this.kind === Kind.Snowball) this.splat(at);
        if (this.kind === Kind.Car) this.wreck = 2;
        return v.scale(BREAK_KEEP);
    }

    /** A snowball that hits hard falls apart. */
    private splat(at: Vec3) {
        if (this.fading > 0) return;
        this.fading = 1;
        View(() => hooks.splat(at));
    }

    private burst(at: Vec3) {
        if (this.fading > 0) return;
        View(() => hooks.splash(at, false));
        for (const p of Thing.findAll()) {
            if (p === this || p.holder !== 0) continue;
            if (p instanceof Prop && p.rooted) continue;
            const away = p.position.sub(at), far = away.length();
            if (far > 9) continue;
            p.shove(away.normalized().scale(14 - far).add(new Vec3(0, 5, 0)));
        }
        this.fading = 1;
    }

    @on(Physics3D.Hit) met(e: Physics3D.Hit, body: Physics3D.Body) {
        const other = e.other, speed = e.speed, at = e.point;
        if (this.rooted) {
            if (speed > 12 && other instanceof Thing && other.pre.length() > 10) {
                this.shove(other.pre.scale(0.45).add(new Vec3(0, 2, 0)));
                this.blame(other.culprit());
            }
            return;
        }
        if (speed > 7) {
            const mass = Kinds.massOf(this.kind);
            View(() => hooks.impact(at, speed, mass));
        }
        if (this.kind === Kind.Car && speed > 16) this.wreck = Math.max(this.wreck, speed > 30 ? 2 : 1);
        if (this.kind === Kind.WaterTank && speed > 24) this.burst(body.position);
        if (this.kind === Kind.Snowball && speed > 20) this.splat(body.position);
        if (other instanceof Duck) {
            // A hit that knocks a duck away leaves the object slow
            if (this.holder === 0 && this.cameAt(other) >= 2) {
                body.velocity = this.pre.scale(other.npc ? 0.3 : 0.25);
            }
            return;
        }
        if (other instanceof Chunk && speed >= CRACK_SPEED && Match.tick - this.lastCrack > 20) {
            this.lastCrack = Match.tick;
            const building = other.building;
            if (building !== null) building.crack(at, Math.min(speed, 54));
        }
    }
}

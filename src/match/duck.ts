import {
    command, dev, Match, noPlayer, on, Physics3D, Quat, simulate, Vec2, Vec3, View, withOwnership, type f32, type i32, type PlayerID,
} from "@purrnet/cheetah";
import { Chunk } from "./building.js";
import { Calc } from "./calc.js";
import { Controls } from "./controls.js";
import { hooks } from "./hooks.js";
import { Prop } from "./prop.js";
import { Thing } from "./thing.js";
import {
    AWAY_TICKS, BREAK_KEEP, BREAK_SPEED, CHARGE_TICKS, CRACK_SPEED, FIRST_Y, FIRST_Z, GRAB_RANGE, HELD, HOLD_LOST, HOLD_LOST_TICKS, HOLD_MAX,
    HOLD_MAX_SPEED, HOLD_MIN, HOLD_RATE, HOLD_RISE, HOLD_RISE_PLAYER, ISLAND, JUMP, KO_SPEED, L_BUILDING, L_DUCK, L_GROUND, L_PROP,
    LAUNCH_DECAY, LAUNCH_LANDING, PITCH_LIMIT, PIVOT_Y, RAGDOLL, RAGDOLL_BOUNCE, RAGDOLL_DRAG, RAGDOLL_SLOW, RAGDOLL_TICKS, RESET_TICKS,
    SPRINT, SWEEP_SPEED, TELEJUMP_FORWARD, TELEJUMP_MAX, TELEJUMP_MIN, TELEJUMP_UP, THIRD_Y, THIRD_Z, THROW_CONVERGES, THROW_MAX,
    THROW_MIN, WALK, WALKING, WATER_Y, WHEEL_STEP,
} from "./tuning.js";
import { Rules } from "./rules.js";

/** A player's duck, or one of the city's. */
export class Duck extends Thing {
    id: i32 = 0;
    npc = false;
    seat: i32 = 0;
    tag = "Ducktag";
    state: i32 = WALKING;
    yaw = 0;
    pitch = 0;
    third = false;
    grounded = false;
    sprinting = false;
    /** The sideways speed a telekinetic jump or a shove gives, which fades. */
    launch = Vec3.zero;
    downTicks: i32 = 0;
    dazed: i32 = 0;
    fallSpeed: f32 = 0;
    wet: i32 = 0;
    lastHit: i32 = -100;
    /** Set to send it back to its start at its next step. */
    respawning = false;
    carried = false;
    warping = false;
    beat: i32 = 0;
    quiet: i32 = 0;
    /** Its player's machine has gone quiet: a lost connection, or a hidden tab. */
    away = false;
    warpTo = Vec3.zero;

    /** What E would grab now, and what it holds. */
    aim: Thing | null = null;
    hold: Thing | null = null;
    holdDistance: f32 = 6.5;
    holdHeight: f32 = 2;
    charge: i32 = 0;
    jumpCharge: i32 = 0;
    fired = false;
    resetTicks: i32 = 0;
    emote: i32 = 0;
    emoteTick: i32 = 0;

    // The city's ducks
    way = Vec3.forward;
    think: i32 = 0;
    pace: f32 = 3;
    paused = false;
    sitting = false;
    scared: i32 = 0;
    flock: i32 = 0;

    static byId(id: i32): Duck | null {
        for (const d of Duck.findAll()) if (d.id === id) return d;
        return null;
    }

    static ofPlayer(player: PlayerID): Duck | null {
        if (player === noPlayer) return null;
        for (const d of Duck.findAll()) if (d.owner === player) return d;
        return null;
    }

    /** True if a player is near this place, or faces it. */
    static seenByAny(at: Vec3): boolean {
        for (const d of Duck.findAll()) {
            if (d.npc) continue;
            const to = at.sub(d.position), far = to.length();
            if (far < 10 || (far < 120 && to.scale(1 / far).dot(Calc.aimOf(d.yaw, d.pitch)) > 0.5)) return true;
        }
        return false;
    }

    @command @withOwnership rename(name: string) {
        const text = name.trim();
        if (text.length === 0) return;
        this.tag = text.slice(0, 24);
    }

    /** For the tests and the console: puts this duck somewhere. */
    @dev @command @withOwnership warp(x: number, y: number, z: number) {
        this.warpTo = new Vec3(x, y, z);
        this.warping = true;
    }

    /** For the tests and the console: makes a thing of a kind and holds it. */
    @dev @command @withOwnership give(kind: i32) {
        const made = Prop.make(kind, this.position.add(new Vec3(-Math.sin(this.yaw) * 5, 0.5, -Math.cos(this.yaw) * 5)), 0, true);
        this.letGo(false);
        this.hold = made;
        this.holdDistance = 6;
        this.holdHeight = this.position.y + 3;
        made.holder = this.id;
        made.want = made.position;
    }

    /** Where its camera is, as the page places it. */
    eye(): Vec3 {
        const up = this.third ? THIRD_Y : FIRST_Y, back = this.third ? THIRD_Z : FIRST_Z;
        const sp = Math.sin(this.pitch);
        const rise = new Vec3(Math.sin(this.yaw) * sp, Math.cos(this.pitch), Math.cos(this.yaw) * sp);
        return this.position.add(new Vec3(0, PIVOT_Y, 0)).add(rise.scale(up)).sub(Calc.aimOf(this.yaw, this.pitch).scale(back));
    }

    @simulate control(input: Controls, body: Physics3D.Body) {
        if (this.owner === noPlayer) return;
        if (input.beat !== this.beat) {
            this.beat = input.beat;
            this.quiet = 0;
        } else this.quiet += 1;
        this.away = this.quiet > AWAY_TICKS;
        if (this.away) {
            this.letGo(false);
            this.aim = null;
            this.charge = 0;
            this.jumpCharge = 0;
            if (this.state === WALKING) {
                body.velocity = new Vec3(this.launch.x, body.velocity.y, this.launch.z);
                this.launch = this.launch.scale(0.92);
            }
            return;
        }
        this.yaw = input.yaw;
        this.pitch = Calc.clamp(input.pitch, -PITCH_LIMIT, PITCH_LIMIT);
        this.third = input.third;
        if (input.emote > 0 && input.emote < 6 && this.state === WALKING) {
            this.emote = input.emote;
            this.emoteTick = Match.tick;
        }

        // A tap of R sends this duck back. Holding it resets the world for everyone
        if (input.reset) {
            this.resetTicks += 1;
            if (this.resetTicks === RESET_TICKS) Rules.reset(this.tag);
        } else {
            if (this.resetTicks > 0 && this.resetTicks < RESET_TICKS) this.respawning = true;
            this.resetTicks = 0;
        }

        if (this.state !== WALKING) {
            this.letGo(false);
            this.aim = null;
            this.jumpCharge = 0;
            this.fired = input.fire;
            return;
        }
        this.telekinesis(input.grab, input.drop, input.fire, Calc.clamp(input.wheel, -10, 10));
        this.fired = input.fire;
        body.velocity = this.walk(input.move, input.sprint, input.jump, body.velocity.y);
    }

    /** The velocity its feet and its jumps give it. */
    private walk(stick: Vec2, sprint: boolean, jump: boolean, falling: f32): Vec3 {
        const f = new Vec3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)), r = new Vec3(-f.z, 0, f.x);
        let move = r.scale(Calc.clamp(stick.x, -1, 1)).add(f.scale(Calc.clamp(stick.y, -1, 1)));
        const moving = move.lengthSq() > 0.01;
        this.sprinting = sprint && moving;
        if (moving) move = move.normalized().scale(sprint ? SPRINT : WALK);
        let rise = falling;
        const at = this.position;
        if (jump && (sprint || this.jumpCharge > 0)) {
            this.jumpCharge = Math.min(CHARGE_TICKS, this.jumpCharge + 1);
        } else if (this.jumpCharge > 0) {
            const part = Math.min(1, this.jumpCharge / CHARGE_TICKS);
            const strength = TELEJUMP_MIN + part * (TELEJUMP_MAX - TELEJUMP_MIN);
            rise = strength * TELEJUMP_UP;
            this.launch = f.scale(strength * TELEJUMP_FORWARD);
            this.jumpCharge = 0;
            this.grounded = false;
            View(() => hooks.launch(at, this.isOwner, part));
        } else if (jump && this.grounded) {
            rise = JUMP;
            this.grounded = false;
            View(() => hooks.jump(at, this.isOwner));
        }
        const out = new Vec3(move.x + this.launch.x, rise, move.z + this.launch.z);
        this.launch = this.launch.scale(Math.max(0, 1 - LAUNCH_DECAY * Match.deltaTime));
        return out;
    }

    private telekinesis(grab: boolean, drop: boolean, fire: boolean, wheel: f32) {
        const way = Calc.aimOf(this.yaw, this.pitch);
        const from = this.eye().add(way.scale(this.third ? THIRD_Z : FIRST_Z));
        const held = this.hold;
        if (held !== null && held.holder !== this.id) this.hold = null; // it got lost, or somebody reset the world
        if (this.hold === null) {
            this.charge = 0;
            this.aim = this.look(from, way);
            if (grab && this.aim !== null) this.take(this.aim);
        } else {
            this.aim = null;
        }

        const now = this.hold;
        if (now === null) return;
        this.holdDistance = Calc.clamp(this.holdDistance + wheel * WHEEL_STEP, HOLD_MIN, HOLD_MAX);
        const flat = new Vec3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).scale(this.holdDistance);
        now.want = new Vec3(this.position.x + flat.x, this.holdHeight, this.position.z + flat.z);
        if (drop) this.letGo(true);
        else if (fire && (this.charge > 0 || !this.fired)) this.charge = Math.min(CHARGE_TICKS, this.charge + 1);
        else if (this.charge > 0) this.launchHeld(now, from, way);
    }

    /** What the crosshair is on. A player in the line of fire wins over an object in front of them. */
    private look(from: Vec3, way: Vec3): Thing | null {
        const to = from.add(way.scale(GRAB_RANGE));
        const wall = Physics3D.raycast(from, to, { ignore: this, mask: L_BUILDING | L_GROUND });
        const reach = wall === null ? GRAB_RANGE : wall.fraction * GRAB_RANGE;
        let best: Thing | null = null;
        let near: f32 = reach;
        for (const d of Duck.findAll()) {
            if (d.npc || d === this || d.carried) continue;
            const t = Calc.rayBox(from, way, d.position, new Vec3(1.2, 1.8, 1.2));
            if (t >= 0 && t < near) { near = t; best = d; }
        }
        if (best !== null) return best;
        for (const d of Duck.findAll()) {
            if (!d.npc || d.carried) continue;
            const t = Calc.rayBox(from, way, d.position, new Vec3(0.72, 1.2, 0.72));
            if (t >= 0 && t < near) { near = t; best = d; }
        }
        const end = from.add(way.scale(near));
        const hit = Physics3D.raycast(from, end, { ignore: this, mask: L_PROP });
        if (hit !== null && hit.entity instanceof Thing) {
            if (hit.entity.grabbable && hit.entity.holder === 0) return hit.entity;
        }
        if (best !== null) return best;
        // Near misses count, so a cone across the street isn't a pixel hunt
        const wide = Physics3D.cast(new Physics3D.SphereCollider({ radius: 0.45 }), from.add(way.scale(1)), end, { ignore: this, mask: L_PROP });
        if (wide !== null && wide.entity instanceof Thing) {
            if (wide.entity.grabbable && wide.entity.holder === 0) return wide.entity;
        }
        return null;
    }

    private take(what: Thing) {
        this.hold = what;
        this.aim = null;
        what.holder = this.id;
        what.lost = 0;
        what.blame(this.owner);
        const at = what.position;
        this.holdDistance = Calc.clamp(at.distance(this.position), HOLD_MIN, HOLD_MAX);
        let rise: f32 = HOLD_RISE;
        if (what instanceof Duck) {
            if (!what.npc) rise = HOLD_RISE_PLAYER;
            what.state = HELD;
            what.letGo(false);
        }
        this.holdHeight = at.y + rise;
        View(() => hooks.grab(at, this.isOwner));
    }

    /** Releases what it holds without throwing it. */
    letGo(asked: boolean) {
        const held = this.hold;
        this.hold = null;
        this.charge = 0;
        if (held === null || held.holder !== this.id) return;
        held.holder = 0;
        held.shove(Vec3.zero);
        if (asked) {
            const at = held.position;
            View(() => hooks.drop(at, this.isOwner));
        }
    }

    private launchHeld(what: Thing, from: Vec3, way: Vec3) {
        const part = Math.min(1, this.charge / CHARGE_TICKS);
        const speed = THROW_MIN + part * (THROW_MAX - THROW_MIN);
        let aim = way;
        if (THROW_CONVERGES) {
            let point = from.add(way.scale(200));
            for (const hit of Physics3D.raycastAll(from, point, { ignore: this })) {
                if (hit.entity === what) continue;
                point = hit.point;
                break;
            }
            // A target closer than the held thing would send it backward
            const to = point.sub(what.position);
            if (to.length() > 2 && to.normalized().dot(way) > 0.1) aim = to.normalized();
        }
        this.hold = null;
        this.charge = 0;
        what.holder = 0;
        what.blame(this.owner);
        what.shove(aim.scale(speed));
        let isNpc = false, isPlayer = false;
        if (what instanceof Duck) {
            isNpc = what.npc;
            isPlayer = !what.npc;
            what.fallOver();
            if (isNpc) Rules.scare(what.position, this.id);
        }
        const at = what.position;
        View(() => hooks.throwAway(at, this.isOwner, isNpc, isPlayer, part));
    }

    fallOver() {
        this.state = RAGDOLL;
        this.downTicks = 0;
        this.launch = Vec3.zero;
        this.emote = 0;
        this.sitting = false;
    }

    /** Runs after every duck's controls: what being held, thrown or hit does to this one. */
    @simulate follow(body: Physics3D.Body, shape: Physics3D.CapsuleCollider) {
        if (this.respawning) {
            this.respawning = false;
            this.letGo(false);
            this.holder = 0;
            this.pushed = false;
            this.state = WALKING;
            this.launch = Vec3.zero;
            this.wet = 0;
            this.jumpCharge = 0;
            this.fallSpeed = 0;
            body.velocity = Vec3.zero;
            body.position = this.npc ? Rules.npcSpot(this.id) : Rules.seatSpot(this.seat);
            this.snap();
        }
        if (this.warping) {
            this.warping = false;
            this.state = WALKING;
            this.launch = Vec3.zero;
            body.velocity = Vec3.zero;
            body.position = this.warpTo;
            this.snap();
        }
        this.carried = this.holder !== 0;
        this.feel(body.position, body.velocity.y);
        if (this.holder !== 0) {
            const off = this.want.sub(body.position);
            this.lost = off.length() > HOLD_LOST ? this.lost + 1 : 0;
            if (Duck.byId(this.holder) === null || this.lost > HOLD_LOST_TICKS) {
                this.holder = 0;
                this.fallOver();
            } else {
                this.state = HELD;
                body.velocity = Calc.limit(off.scale(HOLD_RATE), HOLD_MAX_SPEED);
            }
        } else if (this.state === HELD) {
            this.fallOver();
        }
        if (this.pushed) {
            this.pushed = false;
            body.velocity = this.push;
            if (this.state === RAGDOLL) {
                body.angularVelocity = Calc.limit(new Vec3(this.push.z, 0, -this.push.x).scale(0.12), 9);
            }
        }
        if (this.state === RAGDOLL) {
            body.velocity = this.tumble(body.velocity, body.position);
            if (this.isUp()) {
                body.velocity = Vec3.zero;
                body.position = body.position.add(new Vec3(0, 0.62, 0));
            }
        } else if (this.npc && this.state === WALKING) {
            body.velocity = this.wander(body.position, body.velocity.y);
        }
        if (this.dazed > 0) this.dazed -= 1;

        const down = this.state === RAGDOLL;
        body.gravityScale = this.state === HELD ? 0 : 1;
        body.lockRotationX = !down;
        body.lockRotationY = !down;
        body.lockRotationZ = !down;
        if (!down) {
            body.rotation = Quat.identity;
            body.angularVelocity = Vec3.zero;
        }
        shape.bounce = down ? RAGDOLL_BOUNCE : 0;
        shape.friction = down ? 0.5 : 0;

        if (body.position.y < WATER_Y - 0.6) {
            if (this.wet === 0) {
                const at = body.position;
                View(() => hooks.splash(at, this.isOwner));
            }
            this.wet += 1;
            body.velocity = body.velocity.scale(0.86);
            if (this.wet > 48) this.respawning = true;
        }
        this.pre = body.velocity;
    }

    private isUp(): boolean { return this.state === WALKING; }

    private feel(at: Vec3, falling: f32) {
        const under = Physics3D.cast(new Physics3D.SphereCollider({ radius: 0.5 }), at, at.sub(new Vec3(0, 0.8, 0)), { ignore: this });
        const was = this.grounded;
        this.grounded = under !== null && falling < 2;
        if (!this.grounded) this.fallSpeed = Math.min(this.fallSpeed, falling);
        else {
            if (!was) {
                this.launch = this.launch.scale(LAUNCH_LANDING);
                const fell = -this.fallSpeed;
                if (fell > 7) View(() => hooks.land(at, fell, this.isOwner));
            }
            this.fallSpeed = 0;
        }
    }

    /** The velocity of a duck that is thrown or knocked over, until it gets up. */
    private tumble(speedNow: Vec3, at: Vec3): Vec3 {
        this.downTicks += 1;
        let v = speedNow.scale(RAGDOLL_DRAG);
        const speed = v.length();
        if (speed > SWEEP_SPEED) {
            const hit = Physics3D.sweep(this, v.scale(Match.deltaTime * 1.3), { mask: L_BUILDING });
            if (hit !== null && speed >= BREAK_SPEED && hit.entity instanceof Chunk) {
                const building = hit.entity.building;
                if (building !== null) building.smash(hit.point, v.scale(1 / speed), speed, 1, this.culprit());
                v = v.scale(BREAK_KEEP);
            }
        }
        const under = Physics3D.cast(new Physics3D.SphereCollider({ radius: 0.5 }), at, at.sub(new Vec3(0, 1, 0)), { ignore: this });
        if ((this.downTicks > 12 && under !== null && speed < RAGDOLL_SLOW) || this.downTicks > RAGDOLL_TICKS) {
            this.state = WALKING;
            this.launch = Vec3.zero;
            this.dazed = 42;
            this.think = 60;
        }
        return v;
    }

    /** Cheap thinking for the city's ducks: waddle in flocks, sit, stop, and run from trouble. */
    private wander(at: Vec3, falling: f32): Vec3 {
        this.think -= 1;
        const trouble = at.distance(Rules.scareAt);
        if (Match.tick - Rules.scareTick < 20 && Rules.scareTick > 0 && trouble < 32) {
            this.scared = 150;
            this.sitting = false;
            this.paused = false;
            const from = at.sub(Rules.scareAt);
            this.way = new Vec3(from.x + Math.random() * 6 - 3, 0, from.z + Math.random() * 6 - 3).normalized();
        }
        if (this.scared > 0) this.scared -= 1;
        else if (this.think <= 0) {
            const roll = Math.random();
            this.paused = roll < 0.3;
            this.sitting = roll < 0.12;
            this.think = this.paused ? 60 + Math.floor(Math.random() * 120) : 90 + Math.floor(Math.random() * 210);
            this.pace = 2.5 + Math.random() * 2.5;
            const a = Math.random() * 6.2832;
            let way = new Vec3(Math.sin(a), 0, Math.cos(a));
            // Lean toward the flock's place, so each flock stays loosely together
            const home = Rules.flockHome(this.flock).sub(at);
            if (home.length() > 10) way = way.add(new Vec3(home.x, 0, home.z).normalized().scale(1.1));
            this.way = way.normalized();
        }
        if ((Match.tick + this.id * 5) % 12 === 0 && !this.paused) {
            const wall = Physics3D.raycast(at, at.add(this.way.scale(2.6)), { ignore: this, mask: L_BUILDING | L_PROP | L_GROUND });
            if (wall !== null) {
                const turn = Math.random() < 0.5 ? 1.9 : -1.9;
                this.way = Quat.euler(0, turn, 0).rotate(this.way);
            }
        }
        const shore = new Vec3(at.x, 0, at.z);
        if (shore.length() > ISLAND - 22) this.way = shore.scale(-1).normalized();
        const pace = this.scared > 0 ? 8.5 : this.paused ? 0 : this.pace;
        const out = new Vec3(this.way.x * pace + this.launch.x, falling, this.way.z * pace + this.launch.z);
        this.launch = this.launch.scale(0.92);
        this.yaw = Math.atan2(-this.way.x, -this.way.z);
        return out;
    }

    @on(Physics3D.Hit) struck(e: Physics3D.Hit, body: Physics3D.Body) {
        const other = e.other, at = e.point;
        if (other instanceof Chunk && e.speed >= CRACK_SPEED && Match.tick - this.lastCrack > 20) {
            this.lastCrack = Match.tick;
            const building = other.building;
            if (building !== null) building.crack(at, Math.min(e.speed, 54));
            return;
        }
        if (!(other instanceof Thing)) return;
        if (this.holder !== 0 || other.holder === this.id || Match.tick - this.lastHit < 12) return;
        let isDuck = false;
        let otherNpc = false;
        if (other instanceof Duck) {
            if (other.state !== RAGDOLL) return; // walking into each other is fine
            isDuck = true;
            otherNpc = other.npc;
        }
        const between = this.position.sub(other.position).normalized();
        const toward = other.pre.dot(between), speed = other.pre.length();
        const least: f32 = isDuck ? 5 : 2;
        if (toward < least || toward - this.pre.dot(between) < least) return;
        // A prop that rolls against a walking duck's feet isn't a hit
        if (!isDuck && speed < 5 && this.state === WALKING && this.pre.length() > speed) return;
        this.lastHit = Match.tick;
        let knock = Vec3.zero;
        let up: f32 = 0;
        if (this.npc) {
            knock = other.pre.scale(isDuck ? 0.6 : 0.53);
            up = isDuck ? 3 + 0.15 * speed : 4 + 0.2 * speed;
        } else {
            knock = other.pre.scale(isDuck ? 0.6 : 0.7);
            up = isDuck ? 5 + 0.2 * speed : 4 + 0.15 * speed;
        }
        knock = new Vec3(knock.x, Math.max(knock.y, up), knock.z);
        const hard = knock.length();
        const ko = hard > KO_SPEED;
        const by = other.culprit();
        if (ko || this.npc || this.state === RAGDOLL) {
            this.fallOver();
            this.letGo(false);
            this.shove(knock);
        } else {
            this.launch = this.launch.add(new Vec3(knock.x, 0, knock.z));
            body.velocity = new Vec3(body.velocity.x, knock.y, body.velocity.z);
            this.grounded = false;
        }
        if (by !== noPlayer) this.blame(by);
        if (isDuck && other instanceof Duck) other.shove(other.pre.scale(otherNpc && this.npc ? 0.4 : 0.35));
        const npc = this.npc;
        View(() => hooks.struck(at, hard, this.isOwner, npc));

        // Each pair counts once every 0.4 seconds
        const thrower = Duck.ofPlayer(by);
        if (thrower === null || thrower === this || speed < 5) return;
        if (!this.npc && !Rules.counts(thrower.seat, this.seat)) return;
        const victim: i32 = this.id, attacker: i32 = thrower.id;
        const byName = thrower.tag, name = this.npc ? "" : this.tag;
        View({ verified: true }, () => hooks.bonk(attacker, victim, byName, name, ko, at, hard));
    }
}

import {
    command, dev, Match, noPlayer, on, Physics3D, Quat, simulate, Vec2, Vec3, View, withOwnership, type f32, type i32, type PlayerID,
} from "@purrnet/cheetah";
import { Aircraft } from "./aircraft.js";
import { Chunk } from "./building.js";
import { Calc } from "./calc.js";
import { Controls } from "./controls.js";
import { hooks } from "./hooks.js";
import { Kinds } from "./kinds.js";
import { Land } from "./land.js";
import { Prop } from "./prop.js";
import { Car } from "./car.js";
import { Ride } from "./ride.js";
import { Rides } from "./rides.js";
import { Thing } from "./thing.js";
import {
    AIR_JUMP_TICKS, AWAY_TICKS, BAIL_SPEED, BREAK_KEEP, BREAK_SPEED, CAR_REACH, CHARGE_TICKS, COLLAR_MAX, COLLAR_RISE, CRACK_SPEED, DIVE_PITCH, DUCK_HEIGHT, DUCK_RADIUS, FIRST_Y, FIRST_Z, FLOAT, GRAB_RANGE, HELD,
    HOLD_LOST, HOLD_LOST_TICKS, HOLD_MAX, HOLD_MAX_SPEED, HOLD_MIN, HOLD_RATE, HOLD_RISE, HOLD_RISE_PLAYER, ICE_GRIP, JUMP, KNOCK_OVER, KO_SPEED, L_BUILDING, L_DUCK, L_GLASS, L_GROUND, L_PROP,
    LAUNCH_DECAY, LAUNCH_LANDING, PAY_AGAIN, PAY_NPC, PAY_PLAYER, PITCH_LIMIT, PIVOT_Y, RAGDOLL, RAGDOLL_BOUNCE, RAGDOLL_DRAG, RAGDOLL_SLOW, RAGDOLL_TICKS, RESET_TICKS,
    SEABED, SEATED, SPRINT, SWEEP_SPEED, SWIM, SWIM_GRIP, SWIM_HOP, SWIM_SPRINT, SWIM_UP, TELEJUMP_FORWARD, TELEJUMP_MAX, TELEJUMP_MIN, TELEJUMP_UP, THIRD_Y, THIRD_Z, THROW_CONVERGES, THROW_MAX,
    THROW_MIN, WALK, WALKING, WATER_Y, WHEEL_STEP,
} from "./tuning.js";
import { Rules } from "./rules.js";
import { Story } from "./story.js";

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
    /** How long it has tumbled through the air without touching anything. */
    airTicks: i32 = 0;
    /** In water too deep to stand in. */
    swimming = false;
    /** The sideways speed its swimming gives it. */
    glide = Vec3.zero;
    /** The sideways speed its feet give it, which on ice lasts after they stop. */
    skate = Vec3.zero;
    sliding = false;
    lastHit: i32 = -100;
    lastHard: f32 = 0;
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
    /** The speed of the blimp or balloon it stands on, which it keeps in a jump from there. */
    ride = Vec3.zero;
    /** What it wears from the shop, as ids of page/catalog.ts, or 0. It changes nothing but how the duck looks. */
    hat: i32 = 0;
    face: i32 = 0;
    neck: i32 = 0;
    back: i32 = 0;
    paint: i32 = 0;
    trail: i32 = 0;
    burst: i32 = 0;
    /** When obliterating it last paid somebody. */
    paidAt: i32 = -1000;

    /** The car it sits in, and its seat there, or the seat it would get in lift. The one in seat 0 drives. */
    car: Car | null = null;
    place: i32 = 0;
    /** The car it would get into now. */
    lift: Ride | null = null;
    /** Set to put it somewhere at its next step, out of a car. */
    leaving = false;
    outAt = Vec3.zero;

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

    /** Pays a player for what they did here. Their own page keeps the money, because it has to outlive the match. */
    static pay(to: PlayerID, amount: i32, at: Vec3) {
        const duck = Duck.ofPlayer(to);
        if (duck === null || amount <= 0) return;
        const id: i32 = duck.id;
        View({ verified: true }, () => hooks.paid(id, amount, at));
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

    /** Puts on what the player picked in the shop. */
    @command @withOwnership wear(hat: i32, face: i32, neck: i32, back: i32, paint: i32, trail: i32, burst: i32) {
        this.hat = hat;
        this.face = face;
        this.neck = neck;
        this.back = back;
        this.paint = paint;
        this.trail = trail;
        this.burst = burst;
    }

    /** For the tests and the console: puts this duck somewhere. */
    @dev @command @withOwnership warp(x: number, y: number, z: number) {
        this.warpTo = new Vec3(x, y, z);
        this.warping = true;
    }

    /** For the tests and the console: throws a duck, as letting go of it at this speed would. */
    @dev @command @withOwnership toss(who: i32, x: number, y: number, z: number) {
        const duck = Duck.byId(who);
        if (duck === null) return;
        duck.fallOver();
        duck.shove(new Vec3(x, y, z));
    }

    /** For the tests and the console: throws a new thing of a kind, with its foot at a place and nobody to blame. */
    @dev @command @withOwnership pelt(kind: i32, x: number, y: number, z: number, vx: number, vy: number, vz: number) {
        Prop.make(kind, new Vec3(x, y, z), 0, true).shove(new Vec3(vx, vy, vz));
    }

    /** For the tests and the console: puts a new car, or another ride, somewhere, turned and rolled, and this duck in it. */
    @dev @command @withOwnership park(x: number, y: number, z: number, turn: number, roll: number, kind: i32) {
        if (!Rides.is(kind)) return;
        // The last one would be in the way
        const last = this.car;
        if (last !== null && last.extra) last.destroy();
        const at = new Vec3(x, y + Kinds.sizeOf(kind).y * 0.5 + 0.01, z), spin = Quat.euler(0, turn, 0);
        this.standUp();
        this.climbIn(Rides.build(kind, at, roll === 0 ? spin : spin.mul(Quat.euler(0, 0, roll)), at, spin, true), Rides.look(kind, at));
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
            if (this.state === WALKING && this.swimming) body.velocity = this.paddle(Vec3.zero, this.buoyancy(body.position.y), body.velocity);
            else if (this.state === WALKING) {
                body.velocity = new Vec3(this.launch.x + this.ride.x, body.velocity.y, this.launch.z + this.ride.z);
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

        if (this.state === SEATED) {
            const car = this.car;
            if (input.use || car === null) this.climbOut();
            else if (this.place === 0) car.steer(input.move, input.jump, input.sprint, input.fire && !this.fired, this);
            this.fired = input.fire;
            return;
        }
        this.lift = this.state === WALKING ? this.carHere() : null;
        if (this.lift !== null) this.place = this.lift.freeSeat();
        if (input.use && this.lift !== null) {
            const style = this.lift.look();
            this.climbIn(this.lift.wheels(), style);
            this.fired = input.fire;
            return;
        }
        if (this.state !== WALKING) {
            this.letGo(false);
            this.aim = null;
            this.fired = input.fire;
            if (this.state === RAGDOLL && this.airTicks >= AIR_JUMP_TICKS) body.velocity = this.airJump(input.sprint, input.jump, body.velocity);
            else this.jumpCharge = 0;
            return;
        }
        this.telekinesis(input.grab, input.drop, input.fire, Calc.clamp(input.wheel, -10, 10));
        this.fired = input.fire;
        body.velocity = this.swimming
            ? this.swim(input.move, input.sprint, input.jump, body.position.y, body.velocity)
            : this.walk(input.move, input.sprint, input.jump, body.velocity.y);
    }

    /** The nearest car with a free seat, if its side is within reach. */
    private carHere(): Ride | null {
        let best: Ride | null = null;
        let near: f32 = CAR_REACH;
        for (const c of Ride.findAll()) {
            if (this.position.sub(c.position).lengthSq() > 45 || !c.open()) continue; // a bus reaches 4 m from its middle
            const far = c.reach(this.position);
            if (far >= near || c.freeSeat() < 0) continue;
            near = far;
            best = c;
        }
        return best;
    }

    /** The car may be new, and then nothing can be read from it until the next tick. */
    private climbIn(car: Car, style: i32) {
        const at = this.position;
        this.letGo(false);
        this.car = car;
        this.lift = null;
        this.aim = null;
        this.state = SEATED;
        this.launch = Vec3.zero;
        this.ride = Vec3.zero;
        this.skate = Vec3.zero;
        this.charge = 0;
        this.jumpCharge = 0;
        this.emote = 0;
        this.swimming = false;
        View(() => hooks.door(at, this.isOwner, true, style));
    }

    /** Gets out on the side it sits on, or wherever there is room. Out of a fast car it tumbles. */
    climbOut() {
        const car = this.car;
        if (car === null) { this.standUp(); return; }
        const side: f32 = this.place % 2 === 0 ? 1 : -1, along: f32 = Rides.seat(car.kind, this.place).z;
        let spot = car.position.add(new Vec3(0, Rides.top(car.kind), 0));
        for (let i: i32 = 0; i < 2; i++) {
            const way = car.rotation.rotate(new Vec3(i === 0 ? side : -side, 0, 0)), flat = new Vec3(way.x, 0, way.z);
            if (flat.lengthSq() < 0.3) continue; // it lies on its side
            const at = car.position.add(car.rotation.rotate(new Vec3(0, 0, along))).add(flat.normalized().scale(car.size.x * 0.5 + 0.65)).add(new Vec3(0, 1.1 - car.size.y * 0.5, 0));
            if (Physics3D.overlap(new Physics3D.SphereCollider({ radius: 0.42 }), at, { mask: L_BUILDING | L_PROP | L_GROUND }).length > 0) continue;
            spot = at;
            break;
        }
        const speed = car.pre, style = car.look();
        this.standUp();
        this.outAt = spot;
        this.leaving = true;
        if (speed.length() > BAIL_SPEED) {
            this.fallOver();
            this.shove(speed.scale(0.8).add(spot.sub(car.position).normalized().scale(4)).add(new Vec3(0, 4, 0)));
        } else this.launch = new Vec3(speed.x, 0, speed.z);
        View(() => hooks.door(spot, this.isOwner, false, style));
    }

    /** Not in a car any more, wherever it is. */
    standUp() {
        this.car = null;
        this.lift = null;
        if (this.state === SEATED) this.state = WALKING;
    }

    /** Charges a telekinetic jump while its keys are held. Gives its upward speed on the tick it goes off, and 0 on every other. */
    private bigJump(sprint: boolean, jump: boolean): f32 {
        if (Story.damped) this.jumpCharge = 0; // a collar allows an ordinary jump and no more
        if (jump && (sprint || this.jumpCharge > 0) && !Story.damped) {
            this.jumpCharge = Math.min(CHARGE_TICKS, this.jumpCharge + 1);
            return 0;
        }
        if (this.jumpCharge === 0) return 0;
        const part = Math.min(1, this.jumpCharge / CHARGE_TICKS), at = this.position;
        const strength = TELEJUMP_MIN + part * (TELEJUMP_MAX - TELEJUMP_MIN);
        this.launch = new Vec3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).scale(strength * TELEJUMP_FORWARD);
        this.jumpCharge = 0;
        this.grounded = false;
        View(() => hooks.launch(at, this.isOwner, part));
        return strength * TELEJUMP_UP;
    }

    /** Either jump, out of a long tumble through the air. It gets its balance back as it goes off, and not before. */
    private airJump(sprint: boolean, jump: boolean, now: Vec3): Vec3 {
        const at = this.position;
        let rise = this.bigJump(sprint, jump);
        if (rise === 0) {
            if (!jump || this.jumpCharge > 0) return now;
            rise = JUMP;
            this.launch = new Vec3(now.x, 0, now.z); // the way it flew, which fades
            View(() => hooks.jump(at, this.isOwner));
        }
        this.state = WALKING;
        this.airTicks = 0;
        return new Vec3(this.launch.x, rise, this.launch.z);
    }

    /** The velocity its feet and its jumps give it. */
    private walk(stick: Vec2, sprint: boolean, jump: boolean, falling: f32): Vec3 {
        const f = new Vec3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)), r = new Vec3(-f.z, 0, f.x);
        let move = r.scale(Calc.clamp(stick.x, -1, 1)).add(f.scale(Calc.clamp(stick.y, -1, 1)));
        const moving = move.lengthSq() > 0.01;
        this.sprinting = sprint && moving;
        if (moving) move = move.normalized().scale(sprint ? SPRINT : WALK);
        // On ice the feet only change its speed bit by bit, and so does the air after a jump from there
        this.sliding = Land.icy(this.position) && (this.grounded || this.sliding);
        if (this.sliding) move = this.skate.add(move.sub(this.skate).scale(ICE_GRIP * Match.deltaTime));
        this.skate = move;
        let rise = falling;
        const at = this.position;
        const big = this.bigJump(sprint, jump);
        if (big > 0) rise = big;
        else if (jump && this.jumpCharge === 0 && this.grounded) {
            rise = JUMP;
            this.grounded = false;
            View(() => hooks.jump(at, this.isOwner));
        }
        const out = new Vec3(move.x + this.launch.x + this.ride.x, rise, move.z + this.launch.z + this.ride.z);
        this.launch = this.launch.scale(Math.max(0, 1 - LAUNCH_DECAY * Match.deltaTime));
        return out;
    }

    /** The velocity of a player in deep water. They float, and under the surface they swim the way they look. */
    private swim(stick: Vec2, sprint: boolean, jump: boolean, y: f32, now: Vec3): Vec3 {
        const deep = WATER_Y - y, under = deep > 1;
        const flat = new Vec3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)), right = new Vec3(-flat.z, 0, flat.x);
        const sx = Calc.clamp(stick.x, -1, 1), sy = Calc.clamp(stick.y, -1, 1);
        const free = under || (sy > 0 && this.pitch < DIVE_PITCH);
        let way = right.scale(sx).add((free ? Calc.aimOf(this.yaw, this.pitch) : flat).scale(sy));
        const moving = way.lengthSq() > 0.01;
        this.sprinting = sprint && moving;
        if (moving) way = way.normalized().scale(sprint ? SWIM_SPRINT : SWIM);
        const at = this.position, big = this.bigJump(sprint, jump);
        if (big > 0) return this.leave(way, big);
        const up = jump && this.jumpCharge === 0;
        if (up && deep < 0.35) {
            View(() => hooks.jump(at, this.isOwner));
            return this.leave(way, SWIM_HOP);
        }
        let lift = this.buoyancy(y);
        if (up) lift = SWIM_UP;
        else if (free && moving) lift = way.y;
        if (y < SEABED + DUCK_HEIGHT / 2 + 0.1) lift = Math.max(0, lift); // far out there is nothing to stand on
        return this.paddle(new Vec3(way.x, 0, way.z), lift, now);
    }

    /** Jumps in the water, or out of it. */
    private leave(way: Vec3, rise: f32): Vec3 {
        this.glide = new Vec3(way.x, 0, way.z);
        return new Vec3(way.x + this.launch.x, rise, way.z + this.launch.z);
    }

    /** How fast a duck that does nothing rises to the surface, or bobs there. */
    private buoyancy(y: f32): f32 {
        const deep = WATER_Y - y;
        return Calc.clamp((deep + FLOAT) * 4, -4, deep > 1 ? 1.8 : 4);
    }

    /** Water changes a speed bit by bit: this one goes toward a sideways speed and an upward one. */
    private paddle(want: Vec3, lift: f32, now: Vec3): Vec3 {
        const grip = SWIM_GRIP * Match.deltaTime;
        this.glide = this.glide.add(want.sub(this.glide).scale(grip));
        const out = new Vec3(this.glide.x + this.launch.x, now.y + (lift - now.y) * grip, this.glide.z + this.launch.z);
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
        // Nothing is in reach behind glass, or nobody in a tank would need what is in it
        const wall = Physics3D.raycast(from, to, { ignore: this, mask: L_BUILDING | L_GROUND | L_GLASS });
        const reach = wall === null ? GRAB_RANGE : wall.fraction * GRAB_RANGE;
        // The boxes are bigger than the ducks, which makes them easy to grab
        let best: Thing | null = null;
        let near: f32 = reach;
        for (const d of Duck.findAll()) {
            if (d.npc || d === this || d.carried || d.state === SEATED) continue; // E grabs the whole car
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
        let rise: f32 = Story.damped ? COLLAR_RISE : HOLD_RISE;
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
        const speed = THROW_MIN + part * ((Story.damped ? COLLAR_MAX : THROW_MAX) - THROW_MIN);
        let aim = way;
        if (THROW_CONVERGES) {
            let point = from.add(way.scale(200));
            // Through the lab's glass, which a throw goes through too
            for (const hit of Physics3D.raycastAll(from, point, { ignore: this, mask: ~L_GLASS })) {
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
        let isNpc = false;
        if (what instanceof Duck) {
            isNpc = what.npc;
            what.fallOver();
            if (isNpc) Rules.scare(what.position, this.id);
        }
        const at = what.position;
        View(() => hooks.throwAway(at, this.isOwner, isNpc, part));
    }

    fallOver() {
        const car = this.car;
        if (car !== null && !car.alive) this.standUp();
        else if (car !== null) {
            this.outAt = car.position.add(new Vec3(0, Rides.top(car.kind), 0));
            this.leaving = true;
            this.standUp();
        }
        this.state = RAGDOLL;
        this.downTicks = 0;
        this.airTicks = 0;
        this.launch = Vec3.zero;
        this.emote = 0;
        this.sitting = false;
    }

    /** Runs after every duck's controls: what being held, thrown or hit does to this one. */
    @simulate follow(body: Physics3D.Body, shape: Physics3D.CapsuleCollider) {
        if (this.respawning) {
            this.respawning = false;
            this.letGo(false);
            this.standUp();
            this.leaving = false;
            this.holder = 0;
            this.pushed = false;
            this.state = WALKING;
            this.launch = Vec3.zero;
            this.skate = Vec3.zero;
            this.ride = Vec3.zero;
            this.swimming = false;
            this.jumpCharge = 0;
            this.fallSpeed = 0;
            body.velocity = Vec3.zero;
            body.position = this.npc ? Rules.npcSpot(this.id) : Rules.seatSpot(this.seat);
            this.snap();
        }
        if (this.warping) {
            this.warping = false;
            this.standUp();
            this.leaving = false;
            this.state = WALKING;
            this.swimming = false;
            this.launch = Vec3.zero;
            this.ride = Vec3.zero;
            body.velocity = Vec3.zero;
            body.position = this.warpTo;
            this.snap();
        }
        if (this.leaving) {
            this.leaving = false;
            body.position = this.outAt;
            body.velocity = Vec3.zero;
        }
        const sits = this.state === SEATED;
        if (shape.enabled === sits) shape.enabled = !sits;
        if (sits) {
            // It goes where its car goes
            const car = this.car;
            if (car === null) { this.standUp(); return; }
            body.gravityScale = 0;
            if (!car.alive) { // it's made in this very tick, and has no place yet
                body.velocity = Vec3.zero;
                return;
            }
            body.position = car.seat(this.place);
            body.velocity = car.pre;
            body.rotation = Quat.identity;
            body.angularVelocity = Vec3.zero;
            this.pre = car.pre;
            this.pushed = false;
            this.grounded = true;
            this.sprinting = false;
            this.fallSpeed = 0;
            return;
        }
        this.carried = this.holder !== 0;
        this.feel(body.position, body.velocity);
        this.soak(body.position, body.velocity);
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
            if (this.isUp() && !this.swimming) {
                body.velocity = Vec3.zero;
                body.position = body.position.add(new Vec3(0, DUCK_HEIGHT / 2 - DUCK_RADIUS + 0.02, 0));
            }
        } else if (this.npc && this.state === WALKING) {
            body.velocity = this.wander(body.position, body.velocity);
        }
        if (this.dazed > 0) this.dazed -= 1;

        const down = this.state === RAGDOLL;
        body.gravityScale = this.state === HELD || this.swimming ? 0 : 1;
        body.lockRotationX = !down;
        body.lockRotationY = !down;
        body.lockRotationZ = !down;
        if (!down) {
            body.rotation = Quat.identity;
            body.angularVelocity = Vec3.zero;
        }
        shape.bounce = down ? RAGDOLL_BOUNCE : 0;
        shape.friction = down ? 0.5 : 0;

        this.pre = body.velocity;
    }

    private isUp(): boolean { return this.state === WALKING; }

    /** Whether the water carries it. In the shallows it stands on the bottom, and a jump leaves the water. */
    private soak(at: Vec3, speed: Vec3) {
        const was = this.swimming, deep = WATER_Y - at.y;
        const rising: f32 = was ? 6 : 1;
        this.swimming = this.holder === 0 && (deep > 1 || (speed.y < rising && (deep > 0.1 || (deep > -DUCK_HEIGHT / 4 && !this.grounded))));
        if (!this.swimming) return;
        this.fallSpeed = 0;
        this.ride = Vec3.zero;
        if (was) return;
        this.glide = new Vec3(speed.x - this.launch.x, 0, speed.z - this.launch.z);
        if (speed.y < -5) View(() => hooks.splash(at, this.isOwner));
    }

    private feel(at: Vec3, speed: Vec3) {
        const falling = speed.y;
        const under = Physics3D.cast(new Physics3D.SphereCollider({ radius: DUCK_RADIUS - 0.1 }), at, at.sub(new Vec3(0, DUCK_HEIGHT / 2 - DUCK_RADIUS + 0.2, 0)), { ignore: this });
        const was = this.grounded;
        // Walking up a hill takes it up fast too, but along the ground and not away from it
        const uphill = was && under !== null && under.normal.y > 0.8 && speed.dot(under.normal) < 2;
        this.grounded = under !== null && (falling < 2 || uphill);
        if (this.grounded) this.ride = under === null ? Vec3.zero : under.entity instanceof Aircraft ? under.entity.speedAt(at) : under.entity instanceof Car ? under.entity.speedAt(at) : Vec3.zero;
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
        if (this.swimming) return this.sink(speedNow, at);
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
        const under = Physics3D.cast(new Physics3D.SphereCollider({ radius: DUCK_RADIUS - 0.1 }), at, at.sub(new Vec3(0, DUCK_HEIGHT / 2 - DUCK_RADIUS + 0.4, 0)), { ignore: this });
        this.airTicks = under === null ? this.airTicks + 1 : 0;
        if ((this.downTicks > 12 && under !== null && speed < RAGDOLL_SLOW) || this.downTicks > RAGDOLL_TICKS) {
            this.state = WALKING;
            this.launch = Vec3.zero;
            this.dazed = 42;
            this.think = 60;
        }
        return v;
    }

    /** The same in the water, which slows it until it can swim. */
    private sink(speedNow: Vec3, at: Vec3): Vec3 {
        this.airTicks = 0;
        this.launch = Vec3.zero;
        this.glide = new Vec3(speedNow.x, 0, speedNow.z);
        const v = this.paddle(Vec3.zero, this.buoyancy(at.y), speedNow);
        if (this.downTicks > 12 && v.length() < 6) {
            this.state = WALKING;
            this.dazed = 42;
            this.think = 60;
        }
        return v;
    }

    /** Cheap thinking for the city's ducks: waddle in flocks, sit, stop, and run from trouble. In the sea they swim home. */
    private wander(at: Vec3, now: Vec3): Vec3 {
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
        if (this.swimming) {
            this.paused = false;
            this.sitting = false;
            this.pace = 5;
        }
        const shore = Land.inland(at), inward = new Vec3(shore.x, 0, shore.z), atSea = shore.y < 0;
        if ((Match.tick + this.id * 5) % 12 === 0 && !this.paused) {
            // A longer look would take the slope of a hill for a wall
            const wall = Physics3D.raycast(at, at.add(this.way.scale(2)), { ignore: this, mask: L_BUILDING | L_PROP | L_GROUND | L_GLASS });
            if (wall !== null) {
                // It hops onto the pier, and goes around what stands there
                if (this.swimming) return this.leave(this.way.scale(this.pace), SWIM_HOP);
                const turn = atSea ? 1.2 : 1.9;
                this.way = Quat.euler(0, Math.random() < 0.5 ? turn : -turn, 0).rotate(this.way);
            }
        }
        if (atSea && this.way.dot(inward.normalized()) < 0.3) this.way = inward.normalized();
        const pace = this.scared > 0 ? 8.5 : this.paused ? 0 : this.pace;
        this.yaw = Math.atan2(-this.way.x, -this.way.z);
        if (this.swimming) return this.paddle(this.way.scale(pace), this.buoyancy(at.y), now);
        const out = new Vec3(this.way.x * pace + this.launch.x + this.ride.x, now.y, this.way.z * pace + this.launch.z + this.ride.z);
        this.launch = this.launch.scale(0.92);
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
        if (this.holder !== 0 || other.holder === this.id) return;
        let isDuck = false;
        let otherNpc = false;
        if (other instanceof Duck) {
            if (other.state !== RAGDOLL) return; // walking into each other is fine
            isDuck = true;
            otherNpc = other.npc;
        }
        const speed = other.pre.length();
        const least: f32 = isDuck ? 5 : 2;
        if (other.cameAt(this) < least) return;
        // A prop that rolls against a walking duck's feet isn't a hit
        if (!isDuck && speed < 5 && this.state === WALKING && this.pre.length() > speed) return;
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
        // One blow touches it several times. Only a much harder one counts so soon, so a light bump doesn't save it from a car
        if (Match.tick - this.lastHit < 12 && hard < this.lastHard * 1.5) return;
        this.lastHit = Match.tick;
        this.lastHard = hard;
        const by = other.culprit();
        if (hard > KNOCK_OVER || this.npc || this.state === RAGDOLL) {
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

        if (speed >= 5) this.tell(by, at, hard);
    }

    /** An explosion throws it away. */
    blast(at: Vec3, knock: Vec3, by: PlayerID) {
        if (this.holder !== 0) return;
        const npc = this.npc, hard = knock.length();
        this.lastHit = Match.tick;
        this.lastHard = hard;
        this.fallOver();
        this.letGo(false);
        this.shove(knock);
        if (by !== noPlayer) this.blame(by);
        View(() => hooks.struck(at, hard, this.isOwner, npc));
        this.tell(by, at, hard);
    }

    /** Tells everyone whose throw hit this duck. Each pair counts once every 0.4 seconds, unless a knockout follows a bonk. */
    private tell(by: PlayerID, at: Vec3, hard: f32) {
        const thrower = Duck.ofPlayer(by), ko = hard > KO_SPEED;
        if (thrower === null || thrower === this) return;
        if (!this.npc && !Rules.counts(thrower.seat, this.seat, ko)) return;
        if (ko && Match.tick - this.paidAt >= PAY_AGAIN) {
            this.paidAt = Match.tick;
            Duck.pay(by, this.npc ? PAY_NPC : PAY_PLAYER, at);
        }
        const victim: i32 = this.id, attacker: i32 = thrower.id;
        const byName = thrower.tag, name = this.npc ? "" : this.tag;
        View({ verified: true }, () => hooks.bonk(attacker, victim, byName, name, ko, at, hard));
    }
}

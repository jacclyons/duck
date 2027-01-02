import {
    Match, noPlayer, on, Physics3D, Quat, simulate, Simulated, Vec3, View, type f32, type i32, type PlayerID,
} from "@purrnet/cheetah";
import { Building, Chunk } from "./building.js";
import { Calc } from "./calc.js";
import { Duck } from "./duck.js";
import { BalloonE, BlimpE } from "./entities.js";
import { hooks } from "./hooks.js";
import { Land, MapId } from "./land.js";
import { Prop } from "./prop.js";
import { Rules } from "./rules.js";
import { Thing } from "./thing.js";
import { BURN_FALL, BURN_FALL_MAX, CELL, CHARRED, IGNITE_SPEED, L_BUILDING, L_DUCK, L_GROUND, PAY_BALLOON, PAY_BLIMP, RAGDOLL, STOREY, WATER_Y } from "./tuning.js";

/** The blimp or a hot-air balloon. It flies its round until something thrown hits it, and then comes down in flames. */
export class Aircraft extends Simulated {
    blimp = false;
    /** Which colors a balloon has. */
    style: i32 = 0;
    /** Its round: the middle, the radius, how far it goes each tick in radians, and where it began. */
    mid = Vec3.zero;
    round: f32 = 0;
    rate: f32 = 0;
    phase: f32 = 0;
    /** Its speed, which carries whoever stands on it. */
    speed = Vec3.zero;
    yaw: f32 = 0;
    /** The tick it caught fire, or 0. */
    litAt: i32 = 0;
    /** Where it was hit, as seen from its middle and turned with it. The fire spreads from there. */
    wound = Vec3.zero;
    drift = Vec3.zero;
    credit: PlayerID = noPlayer;
    /** It crashed, and stays away until somebody rebuilds the map. */
    gone = false;
    /** Set to put it back on its round at its next step. */
    returning = false;

    /** Starts the blimp, and the balloons on the maps without snow. Every round stays clear of the buildings and of the others, and within reach of a hard throw. */
    static launch() {
        if (Land.now === MapId.Peak) {
            Aircraft.airship(new Vec3(0, 46, 10), 84, 0.6);
        } else if (Land.now === MapId.Keys) {
            Aircraft.airship(new Vec3(0, 44, 0), 88, 1.4);
            Aircraft.balloon(new Vec3(-30, 40, 30), 0);
            Aircraft.balloon(new Vec3(112, 42, 40), 1);
            Aircraft.balloon(new Vec3(-70, 46, -100), 2);
            Aircraft.balloon(new Vec3(-30, 50, 130), 3);
        } else {
            Aircraft.airship(new Vec3(0, 46, 60), 80, 2.2); // just south of the towers
            Aircraft.balloon(new Vec3(-45, 42, 66), 0); // over the park
            Aircraft.balloon(new Vec3(-112, 44, -20), 1);
            Aircraft.balloon(new Vec3(118, 50, 6), 2);
            Aircraft.balloon(new Vec3(85, 62, -105), 3);
        }
    }

    private static airship(mid: Vec3, round: f32, phase: f32) {
        const rate: f32 = 0.0733 / round; // 4.4 m/s
        BlimpE.spawn({ position: Aircraft.onRound(mid, round, phase), rotation: Quat.euler(0, phase - 1.5708, 0), craft: { blimp: true, mid: mid, round: round, rate: rate, phase: phase } });
    }

    private static balloon(mid: Vec3, style: i32) {
        const phase: f32 = style * 1.9;
        BalloonE.spawn({ position: Aircraft.onRound(mid, 8, phase), rotation: Quat.euler(0, phase, 0), craft: { style: style, mid: mid, round: 8, rate: 0.0009, phase: phase } });
    }

    /** A place on a round. Balloons and blimps also rise and sink a little. */
    static onRound(mid: Vec3, round: f32, angle: f32): Vec3 {
        return new Vec3(mid.x + Math.sin(angle) * round, mid.y + Math.sin(angle * 5) * 2, mid.z + Math.cos(angle) * round);
    }

    /** How fast the part of it at this place moves. */
    speedAt(at: Vec3): Vec3 {
        const turn = this.litAt === 0 ? this.rate * 60 : 0, arm = at.sub(this.position);
        return new Vec3(this.speed.x + turn * arm.z, 0, this.speed.z - turn * arm.x);
    }

    @simulate fly(body: Physics3D.Body) {
        const angle = this.phase + Match.tick * this.rate;
        if (this.returning) {
            this.returning = false;
            this.gone = false;
            this.litAt = 0;
            this.credit = noPlayer;
            body.enabled = true;
            body.type = "kinematic";
            body.mask = -1;
            body.position = Aircraft.onRound(this.mid, this.round, angle);
            this.snap();
        }
        if (this.gone) return;
        if (this.litAt > 0) {
            const at = body.position, secs = (Match.tick - this.litAt) * Match.deltaTime;
            if (at.y < WATER_Y + (this.blimp ? 3 : 6) && Land.heightAt(at.x, at.z) < WATER_Y) this.crash(new Vec3(at.x, WATER_Y, at.z), null, true, at, body.rotation);
            else if (secs > 20) this.crash(at, null, false, at, body.rotation);
            body.enabled = !this.gone;
            body.rotation = this.sink(secs);
            body.velocity = this.speed;
            body.angularVelocity = Vec3.zero;
            return;
        }
        this.yaw = this.blimp ? angle - 1.5708 : angle;
        this.speed = Aircraft.onRound(this.mid, this.round, angle + this.rate).sub(body.position).scale(1 / Match.deltaTime);
        body.velocity = this.speed;
        body.rotation = Quat.euler(0, this.yaw, 0);
    }

    /** It falls faster and faster. The end of a blimp that was hit goes down first, and a balloon swings and turns. Gives the way it then lies. */
    private sink(secs: f32): Quat {
        const part = Math.min(1, secs / 2.5), lean = part * part * (3 - 2 * part);
        this.speed = new Vec3(this.drift.x * (1 + lean), -Math.min(BURN_FALL_MAX, BURN_FALL * secs), this.drift.z * (1 + lean));
        let pitch: f32 = 0, roll: f32 = 0;
        if (this.blimp) {
            pitch = Calc.clamp(this.wound.z / 6, -1, 1) * 0.5 * lean;
            roll = Math.sin(secs * 1.3) * 0.12 * lean;
        } else {
            this.yaw += 0.012 * lean;
            pitch = Math.sin(secs * 2.2) * 0.3 * lean;
            roll = 0.25 * lean;
        }
        return Quat.euler(0, this.yaw, 0).mul(Quat.euler(pitch, 0, roll));
    }

    @on(Physics3D.Hit) met(e: Physics3D.Hit, body: Physics3D.Body) {
        if (this.gone) return;
        const other = e.other;
        if (this.litAt > 0) {
            if (other instanceof Thing) return;
            this.crash(e.point, other instanceof Chunk ? other.building : null, false, body.position, body.rotation);
            body.enabled = false;
            return;
        }
        // A duck that lands on it is welcome. One that was thrown at it isn't
        if (!(other instanceof Thing) || other.pre.length() < IGNITE_SPEED) return;
        if (other instanceof Duck && other.state !== RAGDOLL) return;
        this.wound = body.rotation.inverse().rotate(e.point.sub(body.position));
        this.light(e.point, other.pre, other.culprit());
        body.type = "dynamic";
        body.gravityScale = 0;
        body.mask = L_GROUND | L_BUILDING | L_DUCK; // what was thrown falls past it, and whoever stands on it rides it down
    }

    private light(at: Vec3, way: Vec3, by: PlayerID) {
        this.litAt = Match.tick;
        this.credit = by;
        this.drift = this.speed.add(way.scale(this.blimp ? 0.02 : 0.06));
        View(() => hooks.ignite(at));
        const thrower = Duck.ofPlayer(by);
        if (thrower === null) return;
        const id: i32 = thrower.id, name = thrower.tag, blimp = this.blimp;
        View({ verified: true }, () => hooks.downed(id, name, blimp));
        Duck.pay(by, blimp ? PAY_BLIMP : PAY_BALLOON, at);
    }

    /** It blows up. What it fell on breaks, and everything around is thrown away from it. */
    private crash(at: Vec3, into: Building | null, wet: boolean, from: Vec3, turn: Quat) {
        this.gone = true;
        const by = this.credit, blimp = this.blimp;
        const reach: f32 = blimp ? 18 : 13, force: f32 = blimp ? 80 : 62;
        if (into !== null) into.smash(at, at.sub(from).normalized(), force, blimp ? 1.25 : 1, by);
        // One more that stands close enough
        let near: Building | null = null;
        let spot = at;
        let least: f32 = reach * 0.35;
        for (const b of Building.findAll()) {
            if (b === into) continue;
            const p = b.position, hx = b.nx * CELL * 0.5, hz = b.nz * CELL * 0.5;
            const side = new Vec3(Calc.clamp(at.x, p.x - hx, p.x + hx), Calc.clamp(at.y, p.y, p.y + b.ny * STOREY), Calc.clamp(at.z, p.z - hz, p.z + hz));
            const far = side.distance(at);
            if (far >= least) continue;
            least = far;
            near = b;
            spot = side;
        }
        if (near !== null) near.smash(spot, spot.sub(from).normalized(), 58, 0.9, by);

        for (const p of Thing.findAll()) {
            if (!(p instanceof Prop) || p.holder !== 0 || p.fading > 0) continue;
            const away = p.position.sub(at), far = away.length();
            if (far > reach || (p.rooted && far > reach * 0.5)) continue;
            p.blame(by);
            p.shove(away.normalized().scale((reach - far) * 1.5).add(new Vec3(0, 5 + Math.random() * 4, 0)));
        }
        for (const d of Duck.findAll()) {
            const away = d.position.sub(at), far = Math.min(away.length(), d.position.distance(from));
            if (far > reach || d.position.y < WATER_Y - 2) continue;
            d.blast(at, away.normalized().scale(14 + reach - far).add(new Vec3(0, 9, 0)), by);
        }
        Rules.scare(at, 0);

        const size = blimp ? new Vec3(5, 5, 20) : new Vec3(6, 9, 6), pieces: i32 = blimp ? 16 : 8;
        for (let n: i32 = 0; n < pieces; n++) {
            const off = turn.rotate(new Vec3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).mul(size));
            Prop.rubble(from.add(off), off.normalized().scale(4 + Math.random() * 10).add(new Vec3(0, 3 + Math.random() * 6, 0)), CHARRED, by);
        }
        View(() => hooks.crash(at, from, blimp, wet));
    }
}

import {
    Match, noPlayer, Physics3D, Simulated, Vec3, type f32, type i32, type PlayerID,
} from "@purrnet/cheetah";

/** Anything loose: ducks, props, rubble and falling sections. */
export class Thing extends Simulated {
    /** The duck holding it, as an id in Duck.id, or 0. */
    holder: i32 = 0;
    /** Where the holder wants it. */
    want = Vec3.zero;
    lost: i32 = 0;
    /** A speed it is given at its next step, by a throw or a hit. */
    pushed = false;
    push = Vec3.zero;
    /** How fast it went before the last physics step, which the solver hasn't changed yet. */
    pre = Vec3.zero;
    /** Who threw it last, and when. */
    credit: PlayerID = noPlayer;
    creditTick: i32 = 0;
    lastCrack: i32 = 0;
    grabbable = true;
    /** Scales how big a hole it makes: 0.85 for a cone, 1.25 for a car. */
    punch: f32 = 1;

    shove(speed: Vec3) {
        this.push = speed;
        this.pushed = true;
    }

    blame(player: PlayerID) {
        this.credit = player;
        this.creditTick = Match.tick;
    }

    /**
     * How fast it came at another thing in the last physics step. It looks from where both were before the step, because a
     * fast one can be past the other's middle by the end of it, and would seem to be leaving.
     */
    cameAt(other: Thing): f32 {
        const back = Match.deltaTime;
        const way = other.position.sub(other.pre.scale(back)).sub(this.position.sub(this.pre.scale(back))).normalized();
        return this.pre.dot(way) - Math.max(0, other.pre.dot(way));
    }

    /** Who to blame for what it does now. */
    culprit(): PlayerID {
        return Match.tick - this.creditTick < 420 ? this.credit : noPlayer;
    }
}

import { absolute, accumulate, Input, Vec2, type i32 } from "@purrnet/cheetah";

/** What a player sends each tick. The page fills it in (see page/input.ts). */
export class Controls extends Input {
    /** x is right and y is forward, from -1 to 1. */
    @absolute move = Vec2.zero;
    @absolute yaw = 0;
    @absolute pitch = 0;
    @absolute third = false;
    /** Goes up four times a second. When it stops, the player's machine has gone quiet. */
    @absolute beat: i32 = 0;
    @absolute sprint = false;
    @absolute jump = false;
    @absolute fire = false;
    @absolute reset = false;
    @accumulate grab = false;
    @accumulate drop = false;
    /** Gets into the car beside the duck, or out of the one it is in. */
    @accumulate use = false;
    /** Wheel notches. Up is positive, and moves the held thing away. */
    @accumulate wheel = 0;
    /** 1 to 5 for an emote this tick, or 0. */
    @accumulate emote: i32 = 0;
}

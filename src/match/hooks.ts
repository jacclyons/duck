// What the match asks this machine to show. The match only calls these inside View(...), so they never affect it.
// page/effects.ts replaces them.
import type { Vec3 } from "@purrnet/cheetah";

export const hooks = {
    grab(_at: Vec3, _mine: boolean): void {},
    drop(_at: Vec3, _mine: boolean): void {},
    throwAway(_at: Vec3, _mine: boolean, _npc: boolean, _charge: number): void {},
    thrown(_at: Vec3, _mine: boolean): void {},
    jump(_at: Vec3, _mine: boolean): void {},
    launch(_at: Vec3, _mine: boolean, _charge: number): void {},
    land(_at: Vec3, _speed: number, _mine: boolean): void {},
    impact(_at: Vec3, _speed: number, _mass: number): void {},
    crack(_at: Vec3, _speed: number, _style: number): void {},
    smash(_building: number, _at: Vec3, _way: Vec3, _speed: number, _radius: number, _style: number): void {},
    groan(_at: Vec3, _style: number): void {},
    crumble(_at: Vec3, _size: Vec3, _speed: number, _style: number): void {},
    splash(_at: Vec3, _mine: boolean): void {},
    splat(_at: Vec3): void {},
    /** The blimp or a balloon catches fire where it was hit. */
    ignite(_at: Vec3): void {},
    /** It blows up where it came down. Its middle is given too. */
    crash(_at: Vec3, _from: Vec3, _blimp: boolean, _wet: boolean): void {},
    /** Who brought it down. Confirmed only. */
    downed(_by: number, _byName: string, _blimp: boolean): void {},
    struck(_at: Vec3, _speed: number, _mine: boolean, _npc: boolean): void {},
    /** Confirmed only. */
    bonk(_by: number, _victim: number, _byName: string, _victimName: string, _ko: boolean, _at: Vec3, _speed: number): void {},
    /** A player earned DuckDollars for what happened here. Confirmed only, so that nobody is paid for a guess. */
    paid(_to: number, _amount: number, _at: Vec3): void {},
    /** A duck gets into a car, or out of it. The style is Car.look(). */
    door(_at: Vec3, _mine: boolean, _into: boolean, _style: number): void {},
    honk(_at: Vec3, _style: number): void {},
    worldReset(_name: string): void {},
    /** Something hits a tank in the lab, and its glass holds. */
    chip(_at: Vec3, _speed: number): void {},
    /** Glass in the lab breaks. The look is a Pane, and for a tank the place is its middle. */
    pane(_at: Vec3, _way: Vec3, _speed: number, _size: Vec3, _look: number): void {},
    /** The Dampener is hit, and can take this much more. */
    dent(_at: Vec3, _speed: number, _left: number): void {},
};

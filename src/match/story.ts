import { command, Match, simulate, Simulated, type i32, type Sender } from "@purrnet/cheetah";
import { Duck } from "./duck.js";
import { Lab } from "./lab.js";
import { Land, MapId } from "./land.js";
import { Rules } from "./rules.js";

/**
 * Story Mode. You are an experiment in a telekinesis lab, and the first level is the way out of it. What is here belongs to
 * the whole match, so that the co-op mode that comes later needs no more than other players in the other tanks.
 */
export class Story extends Simulated {
    /** The collars work. They belong to everybody, and so does the machine that powers them. */
    static damped = false;
    /** When somebody first did something, when the collars came off, and when everyone was out. 0 until then. */
    static startedAt: i32 = 0;
    static freedAt: i32 = 0;
    static doneAt: i32 = 0;
    /** What is broken so far. The page counts the walls itself, from their cells. */
    static panes: i32 = 0;
    static tanks: i32 = 0;
    /** How long everyone has been outside. */
    static out: i32 = 0;

    /** Starts the level again, or ends the story on the other maps. Runs after each map is built. */
    static begin() {
        Story.damped = Land.now === MapId.Lab;
        Story.startedAt = 0;
        Story.freedAt = 0;
        Story.doneAt = 0;
        Story.panes = 0;
        Story.tanks = 0;
        Story.out = 0;
        for (const d of Duck.findAll()) if (d.npc) Story.dress(d);
    }

    /** Whether one of the city's ducks is an experiment in the lab. Its tank is the one with its id, unless a player has that. */
    static isSubject(id: i32): boolean {
        if (Land.now !== MapId.Lab || id > 7) return false;
        for (const d of Duck.findAll()) if (!d.npc && d.seat === id) return false;
        return true;
    }

    /** Gives one of the city's ducks its part: an experiment in its own color, somebody in a white coat and glasses, or itself again. */
    static dress(d: Duck) {
        const lab = Land.now === MapId.Lab, subject = Story.isSubject(d.id);
        d.seat = subject ? d.id : lab ? 0 : ((d.id - 1) * 5 + 1) % 8;
        d.flock = subject ? 0 : lab ? 1 : (d.id - 1) % 5;
        d.paint = lab && !subject ? 80 : 0;
        d.face = lab && !subject ? 20 : 0;
    }

    /** A player took a seat. Whoever was in that tank gets a job instead. */
    static seated(seat: i32) {
        if (Land.now !== MapId.Lab) return;
        for (const d of Duck.findAll()) {
            if (!d.npc || d.id !== seat) continue;
            Story.dress(d);
            d.respawning = true;
        }
    }

    /** The machine that powers the collars is gone. */
    static free() {
        if (!Story.damped) return;
        Story.damped = false;
        Story.freedAt = Match.tick;
    }

    /** Starts the level over, for everyone. */
    @command static again(sender?: Sender) {
        if (Land.now === MapId.Lab && Duck.ofPlayer(sender!) !== null) Rules.rebuild();
    }

    @simulate static watch() {
        if (Land.now !== MapId.Lab || Rules.buildAt > 0 || Story.doneAt > 0) return;
        let players: i32 = 0, out: i32 = 0;
        for (const d of Duck.findAll()) {
            if (d.npc || d.away) continue;
            players += 1;
            if (Lab.outside(d.position)) out += 1;
            if (Story.startedAt === 0 && (d.hold !== null || d.sprinting)) Story.startedAt = Match.tick;
        }
        Story.out = players > 0 && out === players ? Story.out + 1 : 0;
        if (Story.out < 20) return;
        // Whoever finds another way out has earned it
        Story.free();
        Story.doneAt = Match.tick;
        if (Story.startedAt === 0) Story.startedAt = Match.tick;
    }
}

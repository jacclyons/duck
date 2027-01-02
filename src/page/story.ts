import type { Simulation } from "@purrnet/three";
import { StoryStatics } from "../game/game.js";
import { Building } from "../match/building.js";
import type { Duck } from "../match/duck.js";
import { MachineE, TankE, TubeE } from "../match/entities.js";
import { Story } from "../match/story.js";
import { MapId } from "../match/land.js";
import { MACHINE_HP } from "../match/tuning.js";
import { shown } from "./art/land.js";
import { el } from "./dom.js";
import type { PlayerInput } from "./input.js";

/** What the level's end card shows. */
export interface Score { seconds: number; rows: [string, string][]; total: string }

/** What each thing in the lab cost. */
const WALL = 4800, PANE = 950, TANK = 260000, MACHINE = 7500000;
const dollars = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const bitsIn = (words: readonly number[]) => words.reduce((n, w) => { let v = w >>> 0, k = 0; while (v) { v &= v - 1; k++; } return n + k; }, 0);

/** Experiments have numbers, and everyone else in the lab is a doctor. */
export const labName = (d: Duck, name: string): string => (d.flock === 0 ? `Subject ${d.seat + 1}` : `Dr. ${name}`);

/** Story Mode on the page: what to do next, what the lab says over the intercom, and the card at the end. */
export class StoryHud {
    private readonly box = el("div", { id: "story", hidden: true }); private readonly goal = el("strong"); private readonly how = el("span"); private readonly pips = el("i", { class: "pips" });
    private readonly voice = el("p", { id: "voice", role: "status", hidden: true }); private readonly who = el("b"); private readonly says = el("span");
    private goalText = ""; private left = -1; private since = 0; private until = 0; private seat = -1; private readonly told = new Set<string>(); private readonly queue: [string, string][] = [];
    private away = true; private tick = 0; private ended = false; private endAt = 0;
    constructor(hud: HTMLElement, private readonly input: PlayerInput, private readonly end: (score: Score) => void) { this.box.append(this.goal, this.how, this.pips); this.voice.append(this.who, this.says); hud.append(this.box, this.voice); }

    /** Says a line once in each run of the level. */
    private say(key: string, who: string, line: string) { if (this.told.has(key)) return; this.told.add(key); this.queue.push([who, line]); }
    private forget() { this.told.clear(); this.queue.length = 0; this.since = this.until = 0; this.away = true; this.voice.hidden = true; this.ended = false; this.endAt = 0; }
    /** Something in the lab broke or cracked, which somebody there has an opinion about. */
    heard(what: "chip" | "window" | "skylight" | "crack" | "dent") {
        if (shown.map !== MapId.Lab) return;
        if (what === "chip") this.say("chip", "Dr. Mallard", "That is the tank, Subject 1. The crate goes at the wall.");
        else if (what === "window") this.say("window", "Dr. Pintail", "We were told that window was duckproof.");
        else if (what === "skylight") this.say("skylight", "Dr. Pintail", "Please stop throwing things at the ceiling.");
        else if (what === "dent") this.say("dent", "Dr. Teal", "Get away from the Dampener! It runs every collar in the building!");
        else if (this.collared) this.say("crack", "Dr. Mallard", "You can't break a wall with the collar on. We checked.");
    }
    private collared = false;

    show(sim: Simulation, me: Duck | undefined, now: number) {
        const s = sim.single(StoryStatics), on = shown.map === MapId.Lab && !!me && !!s; this.box.hidden = !on; if (!on) { this.voice.hidden = true; if (shown.map !== MapId.Lab) this.forget(); return; }
        // It started over
        if (s.startedAt < this.tick) this.forget(); this.tick = s.startedAt; this.collared = s.damped;
        const tank = sim.entities(TankE).find((t) => t.tank.seat === me.seat)?.tank, inside = sim.entities(TubeE).some((t) => t.glass.seat === me.seat);
        // Whoever starts in a tank looks out of it, over the crate, which E would take
        if (tank) { const dx = me.position.x - tank.position.x, dz = me.position.z - tank.position.z, far = Math.hypot(dx, dz) > 3.5; if (!far && (this.away || this.seat !== me.seat)) { this.seat = me.seat; this.input.yaw = Math.atan2(tank.position.x, tank.position.z); this.input.pitch = -0.28; } this.away = far; }

        const left = sim.entities(MachineE)[0]?.machine.hp ?? 0;
        if (s.doneAt) this.aim("You got out", "The lab is yours to wreck");
        else if (!s.damped) this.aim("Get out of the building", "Your throws break walls again. Charge one all the way");
        else if (inside) this.aim("Break out of your tank", "Grab the crate and throw it at the glass");
        else this.aim("Wreck the Dampener", "It powers your collar. It's the machine behind the window", left);

        this.say("hello", "Dr. Mallard", "Good morning, Subject 1. Today we throw the crate at the wall again.");
        if (!inside) this.say("out", "Dr. Mallard", "Subject 1 is out of its tank! Nobody panic. It still has the collar on.");
        if (s.freedAt && !s.damped) this.say("freed", "Dr. Teal", "The collars are off. Everybody run!");
        if (s.doneAt) this.say("done", "Dr. Mallard", "Subject 1 has left the building. So has most of the wall.");
        if (this.queue.length && now > Math.min(this.until, this.since + 1600)) { const [who, line] = this.queue.shift()!; this.who.textContent = who; this.says.textContent = line; this.voice.hidden = false; this.since = now; this.until = now + 2200 + line.length * 45; } else if (now > this.until) this.voice.hidden = true;

        if (!s.doneAt || this.ended) return;
        this.endAt ||= now + 2600; if (now < this.endAt) return;
        this.ended = true; const walls = sim.entities(Building).reduce((n, b) => n + bitsIn([...b.broken]), 0);
        this.end({ seconds: (s.doneAt - s.startedAt) / 60, total: dollars(walls * WALL + s.panes * PANE + s.tanks * TANK + (left ? 0 : MACHINE)),
            rows: [["Time", clock((s.doneAt - s.startedAt) / 60)], ["Wall panels", `${walls}`], ["Windows", `${s.panes}`], ["Tanks", `${s.tanks} of 8`], ["Dampener", left ? "Still running" : "Gone"]] });
    }
    private aim(goal: string, how: string, left = 0) {
        if (goal !== this.goalText) { this.goalText = this.goal.textContent = goal; this.how.textContent = how; this.box.classList.remove("new"); void this.box.offsetWidth; this.box.classList.add("new"); }
        if (left !== this.left) { this.left = left; this.pips.hidden = !left; this.pips.replaceChildren(...(left ? Array.from({ length: MACHINE_HP }, (_, i) => el("u", { class: i < left ? "on" : "" })) : [])); this.pips.title = left ? `${left} of ${MACHINE_HP}` : ""; }
    }
    again() { Story.again(); }
}

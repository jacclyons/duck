// Only loaded by the dev server with ?test in the address. The published build doesn't have it.
import type { Simulation } from "@purrnet/three";
import { StoryStatics } from "../game/game.js";
import { Aircraft } from "../match/aircraft.js";
import { Building } from "../match/building.js";
import { Duck } from "../match/duck.js";
import { CarE, ChunkE, MachineE, PaneE, RideE, SectionE, TankE, TubeE } from "../match/entities.js";
import { Kind } from "../match/kinds.js";
import { Land } from "../match/land.js";
import { Prop } from "../match/prop.js";
import { Rules } from "../match/rules.js";
import { Story } from "../match/story.js";
import { FIRST_Y, PIVOT_Y } from "../match/tuning.js";
import { bedAt } from "./art/land.js";
import type { PlayerInput } from "./input.js";

export function installTestHooks(sim: Simulation, input: PlayerInput, times: number[], pick: (map: number) => void) {
    const mine = () => sim.entities(Duck).find((d) => d.isOwner && !d.npc);
    const worn = (d: Duck) => [d.hat, d.face, d.neck, d.back, d.paint, d.trail, d.burst];
    const v = (p: { x: number; y: number; z: number }) => [p.x, p.y, p.z] as const;
    Object.assign(window, {
        sim, input,
        mine: () => {
            const d = mine();
            return d && { id: d.id, at: v(d.position), state: d.state, grounded: d.grounded, swimming: d.swimming, airTicks: d.airTicks, hold: d.hold !== null, aim: d.aim !== null, charge: d.charge, tag: d.tag, seat: d.seat, pre: v(d.pre), holder: d.holder, emote: d.emote, holdDistance: d.holdDistance, worn: worn(d), place: d.car ? d.place : -1, lift: d.lift !== null };
        },
        ducks: () => sim.entities(Duck).map((d) => ({ id: d.id, npc: d.npc, seat: d.seat, at: v(d.position), state: d.state, swimming: d.swimming, holder: d.holder, tag: d.tag, worn: worn(d), mine: d.isOwner && !d.npc, pre: v(d.pre), hold: d.hold !== null })),
        props: () => sim.entities(Prop).map((p) => ({ kind: p.kind, at: v(p.position), home: v(p.home), rooted: p.rooted, extra: p.extra, size: v(p.size), turn: [p.rotation.x, p.rotation.y, p.rotation.z, p.rotation.w], holder: p.holder, pre: v(p.pre), moving: p.moving, fading: p.fading, ground: bedAt(p.position.x, p.position.z) })),
        buildings: () => sim.entities(Building).map((b) => ({ id: b.id, at: v(b.position), n: [b.nx, b.ny, b.nz], style: b.style, broken: [...b.broken], cracked: [...b.cracked], version: b.version })),
        counts: () => ({ chunks: sim.entities(ChunkE).length, sections: sim.entities(SectionE).length, props: sim.entities(Prop).length, extras: sim.entities(Prop).filter((p) => p.extra).length, awake: sim.entities(Prop).filter((p) => p.moving).length, buildings: sim.entities(Building).length }),
        crafts: () => sim.entities(Aircraft).map((a) => ({ blimp: a.blimp, style: a.style, at: v(a.position), speed: v(a.speed), turn: [a.rotation.x, a.rotation.y, a.rotation.z, a.rotation.w], litAt: a.litAt, gone: a.gone, mid: v(a.mid), round: a.round })),
        cars: () => [...sim.entities(CarE).map(({ car: c, frontLeft: a, frontRight: b, rearLeft: e, rearRight: f, engine, body }) => ({ kind: c.kind, size: v(c.size), at: v(c.position), home: v(c.home), turn: [c.rotation.x, c.rotation.y, c.rotation.z, c.rotation.w], speed: engine.speed, driven: c.driven, pre: v(c.pre), holder: c.holder, wreck: c.wreck, wet: c.wet, look: c.look(), asleep: body.asleep, ground: [a, b, e, f].map((w) => w.isGrounded), slip: [a, b, e, f].map((w) => w.groundHit()?.sidewaysSlip ?? 0), wheels: [a, b, e, f].map((w) => v(w.worldPose().position)) })),
            // The parked ones, which have no wheels in the match
            ...sim.entities(RideE).map(({ ride: c, body }) => ({ kind: c.kind, size: v(c.size), at: v(c.position), home: v(c.home), turn: [c.rotation.x, c.rotation.y, c.rotation.z, c.rotation.w], speed: 0, driven: false, pre: v(c.pre), holder: c.holder, wreck: c.wreck, wet: c.wet, look: c.look(), asleep: body.asleep, ground: [], slip: [], wheels: [] }))],
        chunks: () => sim.entities(ChunkE).map((c) => ({ at: v(c.body.position), size: v(c.box.size) })),
        warp: (x: number, y: number, z: number) => mine()!.warp(x, y, z),
        toss: (x: number, y: number, z: number, who = mine()!.id) => mine()!.toss(who, x, y, z),
        give: (kind: number) => mine()!.give(kind),
        /** Sits down at the wheel of a new car, or of another kind of ride. A turn of 0 faces +z and a quarter turn faces +x. */
        park: (x: number, y: number, z: number, turn = 0, roll = 0, kind: number = Kind.Car) => mine()!.park(x, y, z, turn, roll, kind),
        /** Throws a new thing of a kind from a place at a speed. */
        peltAt: (kind: number, x: number, y: number, z: number, vx: number, vy: number, vz: number) => mine()!.pelt(kind, x, y, z, vx, vy, vz),
        /** Turns to face a point, from the pivot its grab ray starts at. */
        face: (x: number, y: number, z: number) => {
            const p = mine()!.position;
            const dx = x - p.x, dy = y - (p.y + PIVOT_Y + FIRST_Y), dz = z - p.z;
            input.yaw = Math.atan2(-dx, -dz);
            input.pitch = Math.atan2(dy, Math.hypot(dx, dz));
        },
        /** The map the match has, or -1 while it is built. */
        map: () => sim.entities(Land)[0]?.map ?? -1,
        /** Story Mode: its state, and what still stands. */
        story: () => { const s = sim.single(StoryStatics)!; return { damped: s.damped, startedAt: s.startedAt, freedAt: s.freedAt, doneAt: s.doneAt, panes: s.panes, tanks: s.tanks, tubes: sim.entities(TubeE).map(({ glass: g }) => ({ seat: g.seat, hp: g.hp })), glass: sim.entities(PaneE).length, machine: sim.entities(MachineE)[0]?.machine.hp ?? 0, tankAt: sim.entities(TankE).map(({ tank: k }) => ({ seat: k.seat, at: v(k.position) })) }; },
        again: () => Story.again(),
        /** Picks a map as the menu does. */
        choose: (map: number) => { pick(map); Rules.choose(map); },
        takeTimes: () => times.splice(0),
    });
}

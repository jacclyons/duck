import { command, Events, Match, on, Physics3D, simulate, Simulated, Vec3, View, type i32, type Sender } from "@purrnet/cheetah";
import { Aircraft } from "./aircraft.js";
import { Building } from "./building.js";
import { City } from "./city.js";
import { Duck } from "./duck.js";
import { BallE, BalloonE, BlimpE, CarE, ChunkE, DeckE, DuckE, FixtureE, GroundE, IslandE, LandE, MachineE, PaneE, PropE, RideE, SectionE, TankE, TubeE } from "./entities.js";
import { hooks } from "./hooks.js";
import { Keys } from "./keys.js";
import { Lab } from "./lab.js";
import { Land, MapId } from "./land.js";
import { Peak } from "./peak.js";
import { Story } from "./story.js";
import { DUCK_HEIGHT, GRAVITY, MACHINE_Z, NPCS, SEABED } from "./tuning.js";

/** The rules of the whole match: who is in it, resets, and what scares the city's ducks. */
export class Rules extends Simulated {
    static nextId: i32 = 1;
    static scareAt = Vec3.zero;
    static scareTick: i32 = 0;
    static scaredBy: i32 = 0;
    /** When each pair of players last had a hit counted, by attacker * 8 + victim. */
    static pairs: i32[] = [];
    /** Whether that hit was a knockout. */
    static pairKos: boolean[] = [];
    /** The tick to build a map at, or 0. */
    static buildAt: i32 = 0;
    /** Anyone may join from the list of rooms. The match knows, so that whoever is left in the room can keep it there. */
    static listed = false;

    @on(Events.Started) static start() {
        Physics3D.gravity = new Vec3(0, -GRAVITY, 0);
        Physics3D.hitSpeed = 2;
        for (let i: i32 = 0; i < 64; i++) { Rules.pairs.push(-1000); Rules.pairKos.push(false); }
        Rules.build();
        for (let i: i32 = 0; i < NPCS; i++) {
            const id = Rules.nextId;
            Rules.nextId += 1;
            DuckE.spawn({ position: Rules.npcSpot(id), duck: { id: id, npc: true, seat: (i * 5 + 1) % 8, flock: i % 5, think: i * 11 } });
        }
    }

    /** Changes the map, which only somebody who is alone in the match may do. What was there goes first, and the new one is built a tick later. */
    @command static choose(map: i32, sender?: Sender) {
        if (map < 0 || map >= MapId.Count || map === Land.now || Rules.buildAt > 0 || Duck.ofPlayer(sender!) === null) return;
        let players: i32 = 0;
        for (const d of Duck.findAll()) if (!d.npc) players += 1;
        if (players > 1) return;
        Land.now = map;
        Rules.rebuild();
    }

    /** Clears away all there is, and builds the map a tick later. */
    static rebuild() {
        for (const d of Duck.findAll()) { d.letGo(false); d.aim = null; d.holder = 0; d.standUp(); }
        for (const e of SectionE.findAll()) { e.body.enabled = false; e.section.destroy(); }
        for (const e of ChunkE.findAll()) { e.body.enabled = false; e.chunk.destroy(); }
        for (const b of Building.findAll()) b.destroy();
        for (const e of PropE.findAll()) { e.body.enabled = false; e.prop.destroy(); }
        for (const e of BallE.findAll()) { e.body.enabled = false; e.prop.destroy(); }
        for (const e of CarE.findAll()) { e.body.enabled = false; e.car.destroy(); }
        for (const e of RideE.findAll()) { e.body.enabled = false; e.ride.destroy(); }
        for (const e of BlimpE.findAll()) { e.body.enabled = false; e.craft.destroy(); }
        for (const e of BalloonE.findAll()) { e.body.enabled = false; e.craft.destroy(); }
        for (const e of LandE.findAll()) { e.body.enabled = false; e.land.destroy(); }
        for (const e of DeckE.findAll()) { e.body.enabled = false; e.deck.destroy(); }
        for (const e of GroundE.findAll()) { e.body.enabled = false; e.destroy(); }
        for (const e of IslandE.findAll()) { e.body.enabled = false; e.destroy(); }
        for (const e of FixtureE.findAll()) { e.body.enabled = false; e.fixture.destroy(); }
        for (const e of TankE.findAll()) { e.body.enabled = false; e.tank.destroy(); }
        for (const e of TubeE.findAll()) { e.body.enabled = false; e.glass.destroy(); }
        for (const e of PaneE.findAll()) { e.body.enabled = false; e.glass.destroy(); }
        for (const e of MachineE.findAll()) { e.body.enabled = false; e.machine.destroy(); }
        Rules.scareTick = 0;
        Rules.buildAt = Match.tick + 1;
    }

    /** Puts the room in the list, before anyone else is in it. */
    @command static list(sender?: Sender) {
        if (Duck.ofPlayer(sender!) === null) return;
        let players: i32 = 0;
        for (const d of Duck.findAll()) if (!d.npc) players += 1;
        if (players === 1) Rules.listed = true;
    }

    @simulate static change() {
        if (Rules.buildAt === 0 || Match.tick < Rules.buildAt) return;
        Rules.buildAt = 0;
        Rules.build();
        for (const d of Duck.findAll()) d.respawning = true;
    }

    /** Builds the map, the same one every time. */
    static build() {
        City.begin();
        Land.cones = [];
        Land.ice = Vec3.zero;
        GroundE.spawn({ position: new Vec3(0, SEABED - 1, 0), box: { size: new Vec3(6000, 2, 6000) } });
        if (Land.now === MapId.Keys) Keys.build();
        else if (Land.now === MapId.Peak) Peak.build();
        else if (Land.now === MapId.Lab) Lab.build();
        else City.build();
        City.taken = [];
        if (Land.now !== MapId.Lab) Aircraft.launch();
        Story.begin();
    }

    @on(Events.PlayerJoined) static join(e: Events.PlayerJoined) {
        for (const d of Duck.findAll()) if (d.owner === e.player) return;
        // The first color nobody has
        let seat: i32 = 0;
        for (let s: i32 = 7; s >= 0; s--) {
            let taken = false;
            for (const d of Duck.findAll()) if (!d.npc && d.seat === s) taken = true;
            if (!taken) seat = s;
        }
        const id = Rules.nextId;
        Rules.nextId += 1;
        DuckE.spawn({ position: Rules.seatSpot(seat), owner: e.player, duck: { id: id, seat: seat } });
        Story.seated(seat);
    }

    @on(Events.PlayerLeft) static leave(e: Events.PlayerLeft) {
        for (const d of Duck.findAll()) {
            if (d.owner !== e.player) continue;
            d.letGo(false);
            d.destroy();
        }
    }

    /** Where a player starts. The first is in the middle, and the others stand beside them. */
    static seatSpot(seat: i32): Vec3 {
        if (Land.now === MapId.Lab) return Lab.inTank(seat);
        const step: i32 = Math.floor((seat + 1) / 2);
        return new Vec3((seat % 2 === 0 ? 1 : -1) * step * 2.4, 2, Land.now === MapId.Peak ? 134 : Land.now === MapId.Keys ? 20 : 18);
    }

    static flockHome(flock: i32): Vec3 {
        if (Land.now === MapId.Lab) return flock === 0 ? new Vec3(0, 1.2, 6) : new Vec3(0, 1.2, MACHINE_Z + 4);
        if (Land.now === MapId.Keys) {
            if (flock === 0) return new Vec3(0, 1.2, 9);
            if (flock === 1) return new Vec3(-122, 1.2, -22);
            if (flock === 2) return new Vec3(-78, 1.2, 92);
            if (flock === 3) return new Vec3(74, 1.2, 94);
            return new Vec3(106, 1.2, -16);
        }
        if (Land.now === MapId.Peak) {
            if (flock === 0) return new Vec3(0, 1.2, 92); // on the ice
            if (flock === 1) return new Vec3(-58, 1.2, 96);
            if (flock === 2) return new Vec3(58, 1.2, 96);
            if (flock === 3) return new Vec3(0, 11.6, 24);
            return new Vec3(108, 1.2, 50);
        }
        if (flock === 0) return new Vec3(-72, 1.2, 66);
        if (flock === 1) return new Vec3(-94, 1.2, 44);
        if (flock === 2) return new Vec3(-52, 1.2, 84);
        if (flock === 3) return new Vec3(0, 1.2, 0);
        return new Vec3(30, 1.2, 128);
    }

    static npcSpot(id: i32): Vec3 {
        if (Land.now === MapId.Lab) return Story.isSubject(id) ? Lab.inTank(id) : Lab.atWork(id);
        const home = Rules.flockHome((id - 1) % 5), a = id * 2.4;
        const r = 9 + (id % 4) * 2.2;
        const x = home.x + Math.sin(a) * r, z = home.z + Math.cos(a) * r;
        return new Vec3(x, Land.heightAt(x, z) + DUCK_HEIGHT / 2 + 0.1, z);
    }

    static scare(at: Vec3, by: i32) {
        Rules.scareAt = at;
        Rules.scareTick = Match.tick;
        Rules.scaredBy = by;
    }

    static counts(by: i32, victim: i32, ko: boolean): boolean {
        const i = by * 8 + victim;
        if (Match.tick - Rules.pairs[i]! < 24 && (!ko || Rules.pairKos[i]!)) return false;
        Rules.pairs[i] = Match.tick;
        Rules.pairKos[i] = ko;
        return true;
    }

    static reset(name: string) {
        if (Land.now === MapId.Lab) { Rules.rebuild(); View({ verified: true }, () => hooks.worldReset(name)); return; }
        for (const s of SectionE.findAll()) { s.body.enabled = false; s.section.destroy(); }
        for (const b of Building.findAll()) b.repair();
        for (const p of PropE.findAll()) {
            if (p.prop.extra) p.prop.destroy();
            else p.prop.goingHome = true;
        }
        for (const p of BallE.findAll()) p.prop.goingHome = true;
        for (const c of CarE.findAll()) {
            if (c.car.extra) c.car.destroy();
            else c.car.goingHome = true;
        }
        for (const r of RideE.findAll()) {
            if (r.ride.extra) r.ride.destroy();
            else r.ride.goingHome = true;
        }
        for (const a of Aircraft.findAll()) a.returning = true;
        for (const d of Duck.findAll()) d.respawning = true;
        View({ verified: true }, () => hooks.worldReset(name));
    }
}

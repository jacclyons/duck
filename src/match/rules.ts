import { Events, Match, on, Physics3D, Simulated, Vec3, View, type i32 } from "@purrnet/cheetah";
import { Building } from "./building.js";
import { City } from "./city.js";
import { Duck } from "./duck.js";
import { DuckE, PropE, BallE, SectionE } from "./entities.js";
import { hooks } from "./hooks.js";
import { GRAVITY, NPCS } from "./tuning.js";

/** The rules of the whole match: who is in it, resets, and what scares the city's ducks. */
export class Rules extends Simulated {
    static nextId: i32 = 1;
    static scareAt = Vec3.zero;
    static scareTick: i32 = 0;
    static scaredBy: i32 = 0;
    /** When each pair of players last had a hit counted, by attacker * 8 + victim. */
    static pairs: i32[] = [];

    @on(Events.Started) static start() {
        Physics3D.gravity = new Vec3(0, -GRAVITY, 0);
        Physics3D.hitSpeed = 2;
        for (let i: i32 = 0; i < 64; i++) Rules.pairs.push(-1000);
        City.build();
        for (let i: i32 = 0; i < NPCS; i++) {
            const id = Rules.nextId;
            Rules.nextId += 1;
            DuckE.spawn({ position: Rules.npcSpot(id), duck: { id: id, npc: true, seat: (i * 5 + 1) % 8, flock: i % 5, think: i * 11 } });
        }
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
    }

    @on(Events.PlayerLeft) static leave(e: Events.PlayerLeft) {
        for (const d of Duck.findAll()) {
            if (d.owner !== e.player) continue;
            d.letGo(false);
            d.destroy();
        }
    }

    /** Where a player starts. The first is at (0, 2, 18), and the others stand beside them. */
    static seatSpot(seat: i32): Vec3 {
        const step: i32 = Math.floor((seat + 1) / 2);
        return new Vec3((seat % 2 === 0 ? 1 : -1) * step * 2.4, 2, 18);
    }

    static flockHome(flock: i32): Vec3 {
        if (flock === 0) return new Vec3(-72, 1.2, 66);
        if (flock === 1) return new Vec3(-94, 1.2, 44);
        if (flock === 2) return new Vec3(-52, 1.2, 84);
        if (flock === 3) return new Vec3(0, 1.2, 0);
        return new Vec3(30, 1.2, 128);
    }

    static npcSpot(id: i32): Vec3 {
        const home = Rules.flockHome((id - 1) % 5), a = id * 2.4;
        const r = 9 + (id % 4) * 2.2;
        return home.add(new Vec3(Math.sin(a) * r, 0.1, Math.cos(a) * r));
    }

    static scare(at: Vec3, by: i32) {
        Rules.scareAt = at;
        Rules.scareTick = Match.tick;
        Rules.scaredBy = by;
    }

    static counts(by: i32, victim: i32): boolean {
        const i = by * 8 + victim;
        if (Match.tick - Rules.pairs[i]! < 24) return false;
        Rules.pairs[i] = Match.tick;
        return true;
    }

    static reset(name: string) {
        for (const s of SectionE.findAll()) { s.body.enabled = false; s.section.destroy(); }
        for (const b of Building.findAll()) b.repair();
        for (const p of PropE.findAll()) {
            if (p.prop.extra) p.prop.destroy();
            else p.prop.goingHome = true;
        }
        for (const p of BallE.findAll()) p.prop.goingHome = true;
        for (const d of Duck.findAll()) d.respawning = true;
        View({ verified: true }, () => hooks.worldReset(name));
    }
}

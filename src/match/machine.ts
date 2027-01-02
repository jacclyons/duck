import { Match, on, Physics3D, Simulated, Vec3, View, type i32, type PlayerID } from "@purrnet/cheetah";
import { Duck } from "./duck.js";
import { hooks } from "./hooks.js";
import { Prop } from "./prop.js";
import { Rules } from "./rules.js";
import { Story } from "./story.js";
import { Thing } from "./thing.js";
import { CHARRED, DENT_SPEED, HARD_SPEED, MACHINE_HP, PAY_MACHINE } from "./tuning.js";

/** The Dampener. It powers the collars of everyone in the lab, until enough has been thrown at it. */
export class Machine extends Simulated {
    hp: i32 = MACHINE_HP;
    size = Vec3.one;
    struckAt: i32 = -100;
    gone = false;

    @on(Physics3D.Hit) met(e: Physics3D.Hit, body: Physics3D.Body) {
        const other = e.other;
        if (this.gone || !(other instanceof Thing) || other.holder !== 0 || e.speed < DENT_SPEED || Match.tick - this.struckAt < 10) return;
        this.struckAt = Match.tick;
        this.hp -= e.speed >= HARD_SPEED ? 2 : 1;
        const at = e.point, speed = e.speed, left: i32 = Math.max(0, this.hp);
        Rules.scare(at, 0);
        View(() => hooks.dent(at, speed, left));
        if (this.hp > 0) return;
        this.gone = true;
        body.enabled = false;
        this.blow(other.culprit());
        this.destroy();
    }

    /** It blows up and throws away everything around it. */
    private blow(by: PlayerID) {
        const from = this.position, foot = new Vec3(from.x, from.y - this.size.y * 0.5, from.z), reach = 15;
        for (const p of Thing.findAll()) {
            if (!(p instanceof Prop) || p.holder !== 0 || p.fading > 0) continue;
            const away = p.position.sub(foot), far = away.length();
            if (far > reach) continue;
            p.blame(by);
            p.shove(away.normalized().scale((reach - far) * 1.6).add(new Vec3(0, 5 + Math.random() * 4, 0)));
        }
        for (const d of Duck.findAll()) {
            const away = d.position.sub(foot), far = away.length();
            if (far > reach) continue;
            d.blast(from, away.normalized().scale(12 + reach - far).add(new Vec3(0, 8, 0)), by);
        }
        for (let n: i32 = 0; n < 14; n++) {
            const off = new Vec3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).mul(this.size);
            Prop.rubble(from.add(off), off.normalized().scale(6 + Math.random() * 10).add(new Vec3(0, 4 + Math.random() * 6, 0)), CHARRED, by);
        }
        Duck.pay(by, PAY_MACHINE, from);
        Story.free();
        View(() => hooks.crash(foot, from, true, false));
    }
}

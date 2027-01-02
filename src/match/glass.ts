import { Match, on, Physics3D, Simulated, Vec3, View, type i32 } from "@purrnet/cheetah";
import { Duck } from "./duck.js";
import { hooks } from "./hooks.js";
import { Rules } from "./rules.js";
import { Story } from "./story.js";
import { Thing } from "./thing.js";
import { GLASS_DUCK, GLASS_SPEED, HARD_SPEED, PAY_GLASS, PAY_TANK, RAGDOLL } from "./tuning.js";

/** Where a piece of the lab's glass is. A tank's is one piece all the way around. */
export const enum Pane { Tank, Window, Skylight }

/** Glass in the lab. Anything thrown at it breaks it and flies on through. */
export class Glass extends Simulated {
    look: i32 = Pane.Window;
    /** Whose tank it is, as a seat, or -1. */
    seat: i32 = -1;
    size = Vec3.one;
    hp: i32 = 1;
    struckAt: i32 = -100;
    broken = false;

    @on(Physics3D.Hit) met(e: Physics3D.Hit, body: Physics3D.Body) {
        const other = e.other;
        if (this.broken || !(other instanceof Thing) || other.holder !== 0) return;
        const onFeet = other instanceof Duck && other.state !== RAGDOLL;
        if (e.speed < (onFeet ? GLASS_DUCK : GLASS_SPEED) || Match.tick - this.struckAt < 8) return;
        this.struckAt = Match.tick;
        this.hp -= e.speed >= HARD_SPEED ? 2 : 1;
        const at = e.point, speed = e.speed, by = other.culprit();
        if (this.hp > 0) {
            View(() => hooks.chip(at, speed));
            return;
        }
        this.broken = true;
        const way = other.pre.normalized(), look = this.look, size = this.size, middle = this.position;
        other.shove(other.pre.scale(0.85));
        if (look === Pane.Tank) Story.tanks += 1;
        else Story.panes += 1;
        Duck.pay(by, look === Pane.Tank ? PAY_TANK : PAY_GLASS, at);
        Rules.scare(at, 0);
        View(() => hooks.pane(look === Pane.Tank ? middle : at, way, speed, size, look));
        body.enabled = false; // gone in the next step, so that what broke it goes through
        this.destroy();
    }
}

import { Match, on, Physics3D, Quat, simulate, Vec3, View, type f32, type i32 } from "@purrnet/cheetah";
import { Aircraft } from "./aircraft.js";
import { Building, Chunk } from "./building.js";
import { hooks } from "./hooks.js";
import { Prop } from "./prop.js";
import { Thing } from "./thing.js";
import { CRACK_SPEED, RUBBLE_PER_HIT, WATER_Y } from "./tuning.js";

/** A part of a building that broke off and falls as one piece, drawn as all of its cells. */
export class Section extends Thing {
    from: Building | null = null;
    style: i32 = 0;
    seed: i32 = 0;
    nx: i32 = 0;
    ny: i32 = 0;
    nz: i32 = 0;
    /** From its middle to the foot of its building, before it moved. */
    offset = Vec3.zero;
    /** Which of the building's cells it has. */
    mask: i32[] = [];
    count: i32 = 0;
    size = Vec3.one;
    born: i32 = 0;
    struck = false;
    done = false;

    @simulate fall(body: Physics3D.Body) {
        this.grabbable = false;
        this.pre = body.velocity;
        const age = Match.tick - this.born;
        if (this.done) { body.enabled = false; return; }
        // It may come to rest on the stump of its building. It doesn't stay there
        if (age > 70 && this.pre.length() < 1.5) this.crumble(body.position, body.rotation, 12);
        else if (age > 600 || body.position.y < WATER_Y - 12) this.crumble(body.position, body.rotation, 20);
    }

    @on(Physics3D.Hit) met(e: Physics3D.Hit, body: Physics3D.Body) {
        if (this.done) return;
        const other = e.other, speed = this.pre.length();
        const age = Match.tick - this.born;
        if (other instanceof Section) return;
        if (other instanceof Chunk) {
            const building = other.building;
            if (building === null) return;
            if (building !== this.from) {
                if (speed >= CRACK_SPEED && !this.struck) {
                    this.struck = true;
                    building.smash(e.point, this.pre.normalized(), 62, 1.2, this.credit);
                    body.velocity = this.pre.scale(0.5);
                } else if (speed > 8) this.crumble(body.position, body.rotation, speed);
                return;
            }
            // It lands on what is left of its own building, and takes a bite of it at most twice
            if (age < 12 || speed < 9) return;
            if (building.chain < 2) {
                building.chain += 1;
                building.smash(e.point, new Vec3(0, -1, 0), 55 + speed * 0.4, 1, this.credit);
            }
            this.crumble(body.position, body.rotation, speed);
            return;
        }
        if (other instanceof Thing || other instanceof Aircraft) return;
        if (age > 6 && speed > 6) this.crumble(body.position, body.rotation, speed);
    }

    private crumble(at: Vec3, turn: Quat, speed: f32) {
        this.done = true;
        const size = this.size, style = this.style;
        const pieces: i32 = Math.min(RUBBLE_PER_HIT, 6 + Math.floor(this.count / 6));
        for (let n: i32 = 0; n < pieces; n++) {
            const spot = turn.rotate(new Vec3(Math.random() - 0.5, Math.random() * 0.8 - 0.5, Math.random() - 0.5).mul(size));
            Prop.rubble(at.add(spot), new Vec3(spot.x, 0, spot.z).normalized().scale(3 + Math.random() * 9)
                .add(this.pre.scale(0.25)).add(new Vec3(0, 2 + Math.random() * 5, 0)), style, this.credit);
        }
        View(() => hooks.crumble(at, size, speed, style));
        this.destroy();
    }
}

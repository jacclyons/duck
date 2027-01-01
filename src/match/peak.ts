import { Simulated, Vec3, type f32, type i32 } from "@purrnet/cheetah";
import { City, Style } from "./city.js";
import { Kind } from "./kinds.js";
import { Ground, Land } from "./land.js";
import { Prop } from "./prop.js";
import { ISLAND, SEABED, SEABED_R } from "./tuning.js";

/**
 * Mount Waddle: a snowy mountain with two terraces and a giant duck at its top. A town lies south of it on both sides of
 * a frozen lake, with lodges east and west, and pines everywhere else. No slope is steeper than a duck can walk.
 */
export class Peak extends Simulated {
    static build() {
        Land.cone(Ground.Isle, 0, 0, ISLAND, 0, SEABED_R, SEABED);
        Land.cone(Ground.Mound, 0, -30, 64, 10.4, 90, 0);
        Land.cone(Ground.Mound, 0, -30, 24, 19.2, 46, 10.4);
        Land.cone(Ground.Mound, 0, -30, 4, 23.8, 15.5, 19.2);
        Land.lake(0, 92, 24);
        City.claim(0, 92, 24, 24);
        City.claim(0, 134, 12, 5); // where the players start
        Prop.root(Kind.GiantDuck, new Vec3(0, 23.8, -30), Math.PI);
        Peak.terraces();
        for (let i: i32 = 0; i < 2; i++) Peak.town(i === 0 ? -1 : 1);
        for (let i: i32 = 0; i < 2; i++) Peak.lodges(i === 0 ? -1 : 1);
        City.building(0, -140, 6, 5, 4, Style.White); // the hotel behind the mountain
        City.roof(0, -140, 6, 5, 4, 3);
        Peak.shore();
        Peak.forest();
    }

    static terraces() {
        // Cabins all around the lower terrace, except in front, where the way up is
        for (let i: i32 = 1; i < 12; i++) {
            const a = i * 0.5236, x = Math.sin(a) * 55, z = -30 + Math.cos(a) * 55;
            const ny: i32 = 1 + City.pick(3);
            City.building(x, z, 4, ny, 3, i % 3 === 0 ? Style.Tile : Style.House);
            City.roof(x, z, 4, ny, 3, 1);
            const b = a + 0.2618, px = Math.sin(b), pz = Math.cos(b);
            City.plant(Kind.Pine, new Vec3(px * 60.5, Land.heightAt(px * 60.5, -30 + pz * 60.5), -30 + pz * 60.5), a);
            City.set(i % 2 === 0 ? Kind.Sled : Kind.Snowman, px * 53, -30 + pz * 53, b);
        }
        for (let i: i32 = 1; i < 6; i++) {
            const a = i * 1.0472, x = Math.sin(a) * 20, z = -30 + Math.cos(a) * 20;
            City.building(x, z, 2, 1, 2, Style.House);
            City.set(Kind.Gift, Math.sin(a + 0.5) * 20, -30 + Math.cos(a + 0.5) * 20, a);
        }
        // Snowballs at both edges, which roll when somebody nudges them
        for (let i: i32 = 0; i < 14; i++) { const a = i * 0.4488 + 0.2244; City.set(Kind.Snowball, Math.sin(a) * 22.9, -30 + Math.cos(a) * 22.9, 0); }
        for (let i: i32 = 0; i < 26; i++) { const a = i * 0.24166 + 0.1208; City.set(Kind.Snowball, Math.sin(a) * 62.8, -30 + Math.cos(a) * 62.8, 0); }
    }

    static town(s: f32) {
        // Two rows of shops face each other across a street, with houses at its end
        for (let i: i32 = 0; i < 3; i++) {
            City.shop(s * (41 + i * 13), 82, 1, 2 + City.pick(3));
            City.shop(s * (41 + i * 13), 109, -1, 2 + City.pick(3));
            City.plant(Kind.Streetlight, new Vec3(s * (34.5 + i * 13), 0, 90.5), 1.5708);
            City.plant(Kind.Streetlight, new Vec3(s * (34.5 + i * 13), 0, 100.5), -1.5708);
        }
        for (let i: i32 = 0; i < 2; i++) for (let n: i32 = 0; n < 3; n++) {
            const x = s * (85 + i * 15), z: f32 = n === 0 ? 62 : n === 1 ? 79 : 106, ny: i32 = 2 + City.pick(3);
            City.building(x, z, 3, ny, 3, City.pick(2) === 0 ? Style.House : Style.Tile);
            City.roof(x, z, 3, ny, 3, 1);
        }
        City.set(Kind.Bus, s * 74, 97.5, 1.5708);
        City.set(Kind.Car, s * 50, 93.5, 1.5708);
        City.set(Kind.Car, s * 62, 97.6, 1.5708);
        for (let i: i32 = 0; i < 16; i++) {
            const roll: i32 = City.pick(8), x = s * City.range(33, 78), z = City.range(90, 101);
            City.set(roll === 0 ? Kind.Crate : roll === 1 ? Kind.Trash : roll === 2 ? Kind.Mailbox : roll === 3 ? Kind.Sled : roll === 4 ? Kind.Hydrant
                : roll === 5 ? Kind.Snowman : roll === 6 ? Kind.Gift : Kind.Bench, x, z, City.pick(4) * 1.5708);
        }
    }

    static lodges(s: f32) {
        const tall: i32 = 8 + City.pick(5), low: i32 = 5 + City.pick(3);
        City.building(s * 122, -52, 4, tall, 4, Style.Glass);
        City.roof(s * 122, -52, 4, tall, 4, 3);
        City.building(s * 128, -20, 5, low, 4, Style.White);
        City.roof(s * 128, -20, 5, low, 4, 3);
        City.building(s * 124, 14, 4, 4, 4, Style.Tile);
        City.roof(s * 124, 14, 4, 4, 4, 2);
        City.building(s * 102, 30, 4, 2, 4, Style.Dome);
        City.plant(Kind.Turbine, new Vec3(s * 146, 0, -36), 0);
        for (let i: i32 = 0; i < 12; i++) City.stack(s * (106 + City.range(-2, 2)), -46 + i * 5.4);
        for (let i: i32 = 0; i < 4; i++) City.set(Kind.Car, s * 111.5, -38 + i * 13, 0);
        for (let i: i32 = 0; i < 10; i++) City.junk(s * City.range(98, 145), City.range(-64, 42));
    }

    /** Around the lake and where the players start. */
    static shore() {
        for (let i: i32 = 0; i < 14; i++) {
            const a = i * 0.4488 + 0.2244, x = Math.sin(a) * 27, z = 92 + Math.cos(a) * 27;
            if (i % 3 === 2) City.loose(Kind.Snowman, x, z, a + Math.PI);
            else City.loose(i % 3 === 0 ? Kind.Bench : Kind.Sled, x, z, a + Math.PI);
        }
        // Things to slide across the ice
        for (let i: i32 = 0; i < 8; i++) { const a = i * 0.7854, r: f32 = i % 2 === 0 ? 8 : 15; City.loose(i % 4 === 0 ? Kind.Snowball : i % 4 === 1 ? Kind.Barrel : i % 4 === 2 ? Kind.Gift : Kind.Crate, Math.sin(a) * r, 92 + Math.cos(a) * r, a); }
        for (let i: i32 = 0; i < 6; i++) City.set(Kind.Snowball, -15 + i * 6, 146 + (i % 2) * 2, 0);
        City.set(Kind.Gift, 15, 132, 0.4);
        City.set(Kind.Gift, -15, 133, 1);
        City.set(Kind.CafeTable, 17, 138, 0);
        City.set(Kind.Chair, 18.3, 138, -1.57);
        City.set(Kind.Chair, 15.7, 138, 1.57);
    }

    static forest() {
        for (let i: i32 = 0; i < 260; i++) {
            const a = City.rand() * 6.2832, r = Math.sqrt(City.range(0.25, 1)) * 161, x = Math.sin(a) * r, z = Math.cos(a) * r;
            const dz = z + 30;
            if (x * x + dz * dz < 92 * 92) continue;                       // the mountain
            if (Math.abs(x) < 82 && z > 88 && z < 103) continue;           // the streets
            if (Math.abs(x) < 20 && z > 54) continue;                      // the view from the start to the top
            if (i % 9 === 0) City.set(Kind.Snowball, x, z, 0);
            else if (i % 9 === 1) City.set(Kind.Snowman, x, z, a + Math.PI);
            else City.plant(Kind.Pine, new Vec3(x, 0, z), a * 3);
        }
    }
}

import { Simulated, Vec3, type f32, type i32 } from "@purrnet/cheetah";
import { City, Style } from "./city.js";
import { Kind } from "./kinds.js";
import { Ground, Land } from "./land.js";
import { Prop } from "./prop.js";
import { SEABED } from "./tuning.js";

/**
 * Sunset Keys: a market island with five others around it, joined by bridges, and two islets that one has to swim or
 * fly to. Hotels are north, the boatyard east, palms southeast, the beach southwest and a village west.
 */
export class Keys extends Simulated {
    static build() {
        Keys.isle(0, 0, 50);
        Keys.isle(0, -118, 38);
        Keys.isle(118, -20, 36);
        Keys.isle(74, 96, 30);
        Keys.isle(-78, 92, 34);
        Keys.isle(-122, -22, 38);
        Keys.isle(94, -114, 14);
        Keys.isle(-94, -114, 13);
        Keys.span(0, 0, 50, 0, -118, 38);
        Keys.span(0, 0, 50, 118, -20, 36);
        Keys.span(0, 0, 50, 74, 96, 30);
        Keys.span(0, 0, 50, -78, 92, 34);
        Keys.span(0, 0, 50, -122, -22, 38);
        Keys.span(118, -20, 36, 74, 96, 30);
        Keys.span(-122, -22, 38, -78, 92, 34);
        Keys.market();
        Keys.hotels();
        Keys.boatyard();
        Keys.grove();
        Keys.beach();
        Keys.village();
        Keys.islet(94, -114);
        Keys.islet(-94, -114);
    }

    static isle(x: f32, z: f32, r: f32) { Land.cone(Ground.Isle, x, z, r, 0, r + 44, SEABED); }

    /** A bridge from one island's shore to another's. Nothing may stand where it lands. */
    static span(ax: f32, az: f32, ar: f32, bx: f32, bz: f32, br: f32) {
        const way = new Vec3(bx - ax, 0, bz - az).normalized();
        const x0 = ax + way.x * (ar - 2.5), z0 = az + way.z * (ar - 2.5), x1 = bx - way.x * (br - 2.5), z1 = bz - way.z * (br - 2.5);
        Land.bridge(x0, z0, x1, z1, 5, 2.6);
        City.claim(x0 - way.x * 2, z0 - way.z * 2, 4, 4);
        City.claim(x1 + way.x * 2, z1 + way.z * 2, 4, 4);
    }

    /** Small things all over an island, by how many of each. */
    static strew(x: f32, z: f32, r: f32, n: i32, a: i32, b: i32, c: i32, d: i32) {
        for (let i: i32 = 0; i < n; i++) {
            const t = City.rand() * 6.2832, out = Math.sqrt(City.rand()) * (r - 3), roll: i32 = City.pick(4);
            City.set(roll === 0 ? a : roll === 1 ? b : roll === 2 ? c : d, x + Math.sin(t) * out, z + Math.cos(t) * out, City.rand() * 6);
        }
    }

    static palms(x: f32, z: f32, r: f32, n: i32) {
        for (let i: i32 = 0; i < n; i++) {
            const t = City.rand() * 6.2832, out = Math.sqrt(City.range(0.25, 1)) * (r - 3);
            City.plant(Kind.Palm, new Vec3(x + Math.sin(t) * out, 0, z + Math.cos(t) * out), City.rand() * 6);
        }
    }

    static market() {
        City.drum(0, -7, 3.6, 1.2);
        City.claim(0, -7, 4, 4);
        Prop.root(Kind.GiantDuck, new Vec3(0, 1.2, -7), Math.PI);
        City.claim(0, 20, 11, 3); // where the players start
        for (let i: i32 = 0; i < 2; i++) {
            const s: f32 = i === 0 ? -1 : 1;
            City.shop(s * 14, -34, 1, 3 + City.pick(3));
            City.shop(s * 28.5, -25, 1, 2 + City.pick(3));
            City.shop(s * 36, 12, -1, 2 + City.pick(3));
            City.shop(s * 12, 38, -1, 3 + City.pick(3));
        }
        for (let i: i32 = 0; i < 8; i++) {
            const a = i * 0.7854 + 0.39;
            City.set(i % 2 === 0 ? Kind.Bench : Kind.Cart, Math.sin(a) * 13, -7 + Math.cos(a) * 11, a + Math.PI);
        }
        for (let i: i32 = 0; i < 6; i++) City.stack(-24 + i * 9.6, 27 + City.range(-1, 1));
        City.set(Kind.Car, 16, 7, 0.6);
        City.set(Kind.Scooter, -17, 6, 0.9);
        Keys.palms(0, 0, 49, 16);
        Keys.strew(0, 0, 48, 46, Kind.Melon, Kind.Barrel, Kind.PottedPalm, Kind.Crate);
        Keys.strew(0, 0, 48, 30, Kind.ShopCart, Kind.Bike, Kind.Planter, Kind.Trash);
    }

    static hotels() {
        for (let i: i32 = 0; i < 2; i++) {
            const s: f32 = i === 0 ? -1 : 1;
            const tall: i32 = 11 + City.pick(5), low: i32 = 6 + City.pick(3);
            City.building(s * 13.5, -131, 4, tall, 4, Style.Glass);
            City.roof(s * 13.5, -131, 4, tall, 4, 3);
            City.building(s * 15.5, -108, 4, low, 4, Style.White);
            City.roof(s * 15.5, -108, 4, low, 4, 2);
            for (let n: i32 = 0; n < 4; n++) {
                City.set(Kind.Lounger, s * (5 + n * 1.8), -93 + n * 0.4, 0);
                if (n % 2 === 0) City.set(Kind.Umbrella, s * (6 + n * 1.8), -96.4, 0);
            }
        }
        City.set(Kind.Bus, 0, -119, 0);
        Keys.palms(0, -118, 37, 14);
        Keys.strew(0, -118, 36, 34, Kind.Planter, Kind.Cooler, Kind.Lounger, Kind.BeachBall);
    }

    static boatyard() {
        City.building(126, -22, 5, 2, 4, Style.House); // the big shed
        City.roof(126, -22, 5, 2, 4, 3);
        City.building(112, -42, 3, 1, 3, Style.Hut);
        City.building(110, 2, 3, 1, 3, Style.Hut);
        City.building(138, -2, 2, 1, 2, Style.Hut);
        for (let i: i32 = 0; i < 5; i++) City.set(Kind.Boat, 97 + i * 2.9, -31 + City.range(-1, 1), 0.1);
        for (let i: i32 = 0; i < 9; i++) City.stack(98 + (i % 3) * 3.4, -11 + Math.floor(i / 3) * 3.2);
        for (let i: i32 = 0; i < 6; i++) City.set(Kind.Barrel, 124 + (i % 3) * 1.1, -2 + Math.floor(i / 3) * 1.1, 0);
        Keys.palms(118, -20, 35, 9);
        Keys.strew(118, -20, 34, 40, Kind.Barrel, Kind.Crate, Kind.Boat, Kind.Dumpster);
    }

    static grove() {
        City.building(82, 104, 3, 1, 3, Style.Hut);
        for (let i: i32 = 0; i < 6; i++) {
            const a = i * 1.0472 + 0.5;
            City.set(Kind.Tiki, 66 + Math.sin(a) * 7.5, 92 + Math.cos(a) * 7.5, a + Math.PI);
        }
        City.set(Kind.Chest, 66, 92, 0.4);
        Keys.palms(74, 96, 29, 34);
        Keys.strew(74, 96, 28, 34, Kind.PicnicTable, Kind.Melon, Kind.Cooler, Kind.Gnome);
    }

    static beach() {
        City.building(-92, 84, 3, 1, 3, Style.Hut);
        City.building(-66, 106, 3, 2, 3, Style.Hut);
        City.building(-90, 108, 3, 1, 3, Style.Hut);
        City.building(-62, 80, 2, 1, 2, Style.Hut);
        for (let i: i32 = 0; i < 9; i++) {
            const a = 2.2 + i * 0.5, x = -78 + Math.sin(a) * 27, z = 92 + Math.cos(a) * 27;
            City.set(Kind.Umbrella, x, z, 0);
            City.set(Kind.Lounger, x + 2.1, z, 0);
            City.set(Kind.Lounger, x - 2.1, z, 0);
        }
        Keys.palms(-78, 92, 33, 12);
        Keys.strew(-78, 92, 32, 44, Kind.Surfboard, Kind.BeachBall, Kind.RubberRing, Kind.Sandcastle);
    }

    static village() {
        for (let i: i32 = 0; i < 6; i++) {
            const a = i * 1.0472 + 0.5236, x = -122 + Math.sin(a) * 22, z = -22 + Math.cos(a) * 22;
            const ny: i32 = 2 + City.pick(3);
            City.building(x, z, 3, ny, 3, i % 2 === 0 ? Style.House : Style.Tile);
            City.roof(x, z, 3, ny, 3, 1);
        }
        City.plant(Kind.Turbine, new Vec3(-122, 0, -52), 0);
        City.plant(Kind.Turbine, new Vec3(-151, 0, -22), 0);
        City.set(Kind.Piano, -122, -22, 0.5);
        Keys.palms(-122, -22, 37, 10);
        for (let i: i32 = 0; i < 14; i++) City.junk(-122 + City.range(-28, 28), -22 + City.range(-28, 28));
        Keys.strew(-122, -22, 36, 30, Kind.Planter, Kind.Hedge, Kind.Gnome, Kind.Chair);
    }

    /** Nobody built a bridge here, so there is treasure. */
    static islet(x: f32, z: f32) {
        City.set(Kind.Chest, x, z, 0.7);
        City.set(Kind.Chest, x + 2.4, z + 1.2, 2.1);
        for (let i: i32 = 0; i < 4; i++) { const a = i * 1.5708 + 0.8; City.set(Kind.Tiki, x + Math.sin(a) * 6, z + Math.cos(a) * 6, a + Math.PI); }
        City.set(Kind.Boat, x - 3, z + 8, 0.6);
        Keys.palms(x, z, 13, 6);
    }
}

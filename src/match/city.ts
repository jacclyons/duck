import { Quat, Simulated, Vec3, type f32, type i32 } from "@purrnet/cheetah";
import { Building } from "./building.js";
import { GroundE, IslandE } from "./entities.js";
import { Kind, Kinds } from "./kinds.js";
import { Ground, Land } from "./land.js";
import { Prop } from "./prop.js";
import { CELL, ISLAND, SEABED, SEABED_R, STOREY } from "./tuning.js";

/** What a building is made of, and how it is drawn. */
export const enum Style { Glass, White, Shop, Tile, House, Dome, Hut }

/**
 * The island, the same in every match. Blocks are 42 m apart with 10 m roads between them. North is -z.
 * Downtown is north, the park southwest, the eco campus east, and the beach south.
 */
export class City extends Simulated {
    static roll: i32 = 20070615;
    static count: i32 = 0;

    static rand(): f32 {
        City.roll = (City.roll * 1103515245 + 12345) & 2147483647;
        return ((City.roll >> 8) % 65536) / 65536;
    }
    static range(a: f32, b: f32): f32 { return a + (b - a) * City.rand(); }
    static pick(n: i32): i32 { return Math.min(n - 1, Math.floor(City.rand() * n)); }

    /** Starts the same row of random numbers, for whichever map is built next. */
    static begin() {
        City.roll = 20070615;
        City.count = 0;
        City.taken = [];
    }

    static build() {
        Land.cone(Ground.Isle, 0, 0, ISLAND, 0, SEABED_R, SEABED);
        // The pier
        GroundE.spawn({ position: new Vec3(0, -0.2, 184), box: { size: new Vec3(8, 0.6, 40) } });
        GroundE.spawn({ position: new Vec3(0, -0.2, 206), box: { size: new Vec3(22, 0.6, 14) } });

        for (let bx: i32 = -3; bx <= 3; bx++) for (let bz: i32 = -3; bz <= 3; bz++) City.block(bx, bz);
        City.plaza();
        City.park();
        City.beach();
        City.monorail();
        City.streets();
        City.clutter();
    }

    static block(bx: i32, bz: i32) {
        const x = bx * 42, z = bz * 42;
        if (Math.sqrt(x * x + z * z) > 138) return;
        if (bx === 0 && bz === 0) return;                                  // the plaza
        if (bx < 0 && bx > -3 && bz > 0 && bz < 3) return;                 // the park
        if (bz === 3) return;                                              // the beach
        if (bz < 0 && bx > -2 && bx < 2) { City.towers(x, z, bx, bz); return; }
        if (bx > 1 && bz > -1) { City.campus(x, z, bz); return; }
        if (bz === 0 || (bx === 1 && bz > 0) || (bx === 0 && bz > 0)) { City.shops(x, z); return; }
        City.homes(x, z);
    }

    /** The ground each thing stands on, four numbers apiece: its middle and half its size. Only used while building. */
    static taken: f32[] = [];
    /** Claims a rectangle of ground. False if something already stands there. */
    static claim(x: f32, z: f32, hx: f32, hz: f32): boolean {
        for (let i: i32 = 0; i < City.taken.length; i += 4)
            if (Math.abs(City.taken[i] - x) < City.taken[i + 2] + hx && Math.abs(City.taken[i + 1] - z) < City.taken[i + 3] + hz) return false;
        City.taken.push(x); City.taken.push(z); City.taken.push(hx); City.taken.push(hz);
        return true;
    }
    /** A loose thing, left out if it would stand inside another. What is off the ground doesn't count. */
    static put(kind: i32, feet: Vec3, turn: f32): boolean {
        if (feet.y < Land.heightAt(feet.x, feet.z) + 0.5) {
            const size = Kinds.sizeOf(kind), c = Math.abs(Math.cos(turn)), s = Math.abs(Math.sin(turn));
            if (!City.claim(feet.x, feet.z, (c * size.x + s * size.z) * 0.5 + 0.04, (s * size.x + c * size.z) * 0.5 + 0.04)) return false;
        }
        Prop.make(kind, feet, turn, false);
        return true;
    }
    /** A loose thing on the ground, however high that is. */
    static set(kind: i32, x: f32, z: f32, turn: f32): boolean { return City.put(kind, new Vec3(x, Land.heightAt(x, z), z), turn); }
    /** The same where the ground is already claimed, such as on the ice. */
    static loose(kind: i32, x: f32, z: f32, turn: f32) { Prop.make(kind, new Vec3(x, Land.heightAt(x, z) + 0.03, z), turn, false); }
    /** The same for something rooted. */
    static plant(kind: i32, feet: Vec3, turn: f32): boolean {
        const size = Kinds.sizeOf(kind);
        if (!City.claim(feet.x, feet.z, size.x * 0.5 + 0.1, size.z * 0.5 + 0.1)) return false;
        Prop.root(kind, feet, turn);
        return true;
    }

    static building(x: f32, z: f32, nx: i32, ny: i32, nz: i32, style: i32): Building {
        City.count += 1;
        City.claim(x, z, nx * CELL * 0.5, nz * CELL * 0.5);
        return Building.spawn({
            position: new Vec3(x, Land.heightAt(x, z), z), id: City.count, style: style, seed: City.pick(30000), nx: nx, ny: ny, nz: nz,
        });
    }

    static towers(x: f32, z: f32, bx: i32, bz: i32) {
        const n: i32 = bz === -3 ? 1 : 2;
        for (let i: i32 = 0; i < n; i++) {
            const wide: i32 = 4 + City.pick(2), deep: i32 = 5 + City.pick(2);
            const ny: i32 = 14 + City.pick(bz === -2 ? 16 : 10);
            const at = n === 1 ? x : x + (i === 0 ? -7.9 : 7.9), back = z + City.range(-4, 4);
            City.building(at, back, wide, ny, deep, City.pick(3) < 2 ? Style.Glass : Style.White);
            City.roof(at, back, wide, ny, deep, 3);
        }
        for (let i: i32 = 0; i < 4; i++) City.put(Kind.Planter, new Vec3(x + i * 8 - 12, 0, z + 14.6), 0);
    }

    static shops(x: f32, z: f32) {
        for (let row: i32 = 0; row < 2; row++) for (let i: i32 = 0; i < 3; i++) {
            const ny: i32 = 3 + City.pick(5), side: f32 = row === 0 ? -1 : 1;
            City.shop(x + (i - 1) * 10.6, z + side * 8.1, side, ny);
        }
    }

    /** One shop, with its front toward -z or +z. */
    static shop(px: f32, pz: f32, side: f32, ny: i32) {
        const b = City.building(px, pz, 3, ny, 3, City.pick(3) === 0 ? Style.Tile : Style.Shop);
        City.roof(px, pz, 3, ny, 3, 1);
        // Awnings and signs hang from the front, and fall with it
        const turn: f32 = side < 0 ? Math.PI : 0;
        const front: i32 = side < 0 ? 0 : 2;
        const awning = Prop.root(Kind.Awning, new Vec3(px, 2.35, pz + side * 5.16), turn);
        awning.wall = b;
        awning.wallCell = 1 + 3 * front;
        awning.style = b.seed % 6;
        const sign = Prop.root(Kind.Sign, new Vec3(px, 3.3, pz + side * 5.02), turn);
        sign.wall = b;
        sign.wallCell = 1 + 3 * (front + 3);
        sign.style = b.seed % 8;
        if (City.rand() < 0.6) {
            const cx = px + City.range(-2.5, 2.5), cz = pz + side * 6.9;
            City.put(Kind.CafeTable, new Vec3(cx, 0, cz), 0);
            City.put(Kind.Chair, new Vec3(cx - 1.15, 0, cz), 1.57);
            City.put(Kind.Chair, new Vec3(cx + 1.15, 0, cz), -1.57);
        } else {
            const roll: i32 = City.pick(5);
            City.put(roll === 0 ? Kind.Vending : roll === 1 ? Kind.PottedPalm : roll === 2 ? Kind.Donut : roll === 3 ? Kind.Bike : Kind.ShopCart, new Vec3(px + 3, 0, pz + side * 6.4), turn);
            if (roll === 2) City.put(Kind.Donut, new Vec3(px + 3.1, 0.78, pz + side * 6.4), turn);
        }
    }

    static homes(x: f32, z: f32) {
        for (let i: i32 = 0; i < 4; i++) {
            const px = x + (i % 2 === 0 ? -8.4 : 8.4), pz = z + (i < 2 ? -8.4 : 8.4);
            const small = City.rand() < 0.4;
            const nx: i32 = small ? 3 : 4, nz: i32 = small ? 3 : 4, ny: i32 = small ? 2 + City.pick(2) : 3 + City.pick(5);
            City.building(px, pz, nx, ny, nz, small ? Style.House : City.pick(2) === 0 ? Style.Tile : Style.White);
            City.roof(px, pz, nx, ny, nz, 1);
            if (City.rand() < 0.5) City.plant(Kind.Tree, new Vec3(x + City.range(-2, 2), 0, pz), City.rand() * 6);
            else City.put(Kind.Hedge, new Vec3(x, 0, pz), 1.57);
        }
        City.put(Kind.Trash, new Vec3(x + 1, 0, z + 1), 0);
        City.put(Kind.Scooter, new Vec3(x - 15, 0, z + 1), City.rand() * 3);
        // The alleys between the houses collect what nobody wants indoors
        for (let i: i32 = 0; i < 10; i++) {
            const along = City.range(-13, 13), out = City.range(-1.2, 1.2);
            City.junk(i % 2 === 0 ? x + along : x + out, i % 2 === 0 ? z + out : z + along);
        }
    }

    static campus(x: f32, z: f32, bz: i32) {
        City.building(x - 8, z - 8, 4, 2, 4, Style.Dome);
        City.building(x + 8, z + 8, 4, 2, 4, Style.Dome);
        City.building(x + 8, z - 8, 4, 3 + City.pick(3), 4, Style.White);
        City.building(x - 8, z + 8, 3, 2 + City.pick(2), 3, Style.Dome);
        City.plant(Kind.Turbine, new Vec3(x, 0, z + (bz === 0 ? 0 : 1)), 0);
        for (let i: i32 = 0; i < 4; i++) City.put(Kind.Solar, new Vec3(x + i * 3 - 4.5, 0, z - 15), 0);
        City.put(Kind.Barrel, new Vec3(x + 1.5, 0, z + 8), 0);
    }

    static junk(x: f32, z: f32) {
        const roll: i32 = City.pick(9);
        const at = new Vec3(x, 0, z), turn = City.pick(4) * 1.5708;
        City.put(roll === 0 ? Kind.Dumpster : roll === 1 ? Kind.Piano : roll === 2 ? Kind.Bathtub : roll === 3 ? Kind.Fridge : roll === 4 ? Kind.Toilet
            : roll === 5 ? Kind.Gnome : roll === 6 ? Kind.Bike : roll === 7 ? Kind.Sofa : Kind.Television, at, turn);
    }

    /** Things on the roof, which are loose. */
    static roof(x: f32, z: f32, nx: i32, ny: i32, nz: i32, n: i32) {
        const y = Land.heightAt(x, z) + ny * STOREY;
        for (let i: i32 = 0; i < n; i++) {
            const roll = City.rand();
            const kind: i32 = n > 1 && i === 0 ? Kind.WaterTank : roll < 0.4 ? Kind.AirCon : roll < 0.6 ? Kind.Solar
                : roll < 0.75 ? Kind.Dish : roll < 0.9 ? Kind.Planter : Kind.WaterTank;
            const s = Kinds.sizeOf(kind);
            const rx = (nx * CELL - s.x) * 0.5 - 0.5, rz = (nz * CELL - s.z) * 0.5 - 0.5;
            const part = n === 1 ? City.range(-0.6, 0.6) : (i - 1) * 0.85;
            Prop.make(kind, new Vec3(x + part * rx, y, z + City.range(-0.5, 0.5) * rz), 0, false);
        }
    }

    static plaza() {
        City.drum(0, -7, 5.2, 0.5);    // the fountain
        City.claim(0, -7, 5.2, 5.2);
        City.drum(0, -7, 2.5, 1.2);
        Prop.root(Kind.GiantDuck, new Vec3(0, 1.2, -7), Math.PI);
        for (let i: i32 = 0; i < 8; i++) {
            const a = i * 0.7854 + 0.39;
            City.put(Kind.Bench, new Vec3(Math.sin(a) * 13, 0, Math.cos(a) * 13), a + Math.PI);
        }
        for (let i: i32 = 0; i < 4; i++) {
            const sx: f32 = i % 2 === 0 ? -1 : 1, sz: f32 = i < 2 ? -1 : 1;
            City.plant(Kind.Tree, new Vec3(sx * 15, 0, sz * 15), i);
            City.put(Kind.Crate, new Vec3(sx * 9, 0, sz * 6 + 10), 0.3 * i);
            City.put(Kind.Crate, new Vec3(sx * 9, 1.22, sz * 6 + 10), 0.2 * i);
            City.put(Kind.PottedPalm, new Vec3(sx * 6, 0, sz * 17), 0);
        }
        City.building(-10.5, -10.5, 2, 1, 2, Style.Hut);
        City.building(10.5, -10.5, 2, 1, 2, Style.Hut);
        City.put(Kind.Cart, new Vec3(-12, 0, 4), 1.2);
        City.put(Kind.Car, new Vec3(13, 0, 9), 0.5);
        City.put(Kind.BeachBall, new Vec3(4, 0, 9), 0);
        City.put(Kind.BeachBall, new Vec3(-4, 0, 10), 0);
    }

    /** A low solid cylinder. */
    static drum(x: f32, z: f32, r: f32, h: f32) {
        const rim: Vec3[] = [];
        for (let i: i32 = 0; i < 18; i++) {
            const a = i * 0.3490659;
            rim.push(new Vec3(Math.sin(a) * r, 0, Math.cos(a) * r));
            rim.push(new Vec3(Math.sin(a) * r, h, Math.cos(a) * r));
        }
        IslandE.spawn({ position: new Vec3(x, 0, z), hull: { vertices: rim } });
    }

    /** A grassy mound. page/art/ground.ts draws the same rings. */
    static hill(x: f32, z: f32, r: f32, h: f32) {
        const points: Vec3[] = [];
        for (let ring: i32 = 0; ring < 4; ring++) {
            const n: i32 = ring === 0 ? 14 : ring === 1 ? 12 : ring === 2 ? 10 : 5;
            const out: f32 = ring === 0 ? 1 : ring === 1 ? 0.74 : ring === 2 ? 0.42 : 0.12;
            const up: f32 = ring === 0 ? 0 : ring === 1 ? 0.46 : ring === 2 ? 0.83 : 1;
            for (let i: i32 = 0; i < n; i++) {
                const a = i * 6.2831853 / n;
                points.push(new Vec3(Math.sin(a) * r * out, h * up, Math.cos(a) * r * out));
            }
        }
        IslandE.spawn({ position: new Vec3(x, 0, z), hull: { vertices: points } });
    }

    static park() {
        City.hill(-38, 36, 10, 2.3);
        City.hill(-89, 40, 11, 2.8);
        // The footbridge: an arch of nine planks over the middle of the pond
        for (let i: i32 = 0; i < 9; i++) {
            const z0 = -19 + i * 4.2222, z1 = z0 + 4.2222;
            const y0 = 2.9 * (1 - (z0 / 19) * (z0 / 19)), y1 = 2.9 * (1 - (z1 / 19) * (z1 / 19));
            const long = Math.sqrt((z1 - z0) * (z1 - z0) + (y1 - y0) * (y1 - y0));
            IslandE.spawn({
                position: new Vec3(-63, (y0 + y1) / 2 - 0.02, 63 + (z0 + z1) / 2), rotation: Quat.euler(-Math.atan2(y1 - y0, z1 - z0), 0, 0),
                hull: { vertices: Land.plank(3.6, long, 0.068) },
            });
        }
        for (let i: i32 = 0; i < 60; i++) {
            const x = City.range(-100, -26), z = City.range(26, 100);
            if (new Vec3(x + 63, 0, z - 63).length() < 24) continue;       // the pond
            if (new Vec3(x + 38, 0, z - 36).length() < 11.5 || new Vec3(x + 89, 0, z - 40).length() < 12.5) continue;
            if (Math.abs(x + 63) < 3.5 || Math.abs(z - 63) < 3.5) continue; // the paths
            if (z > 78 && (x < -80 || x > -46)) continue;                  // the cafe and the bandstand
            City.plant(City.rand() < 0.85 ? Kind.Tree : Kind.Palm, new Vec3(x, 0, z), City.rand() * 6);
        }
        for (let i: i32 = 0; i < 10; i++) {
            const a = i * 0.628 + 0.314;
            City.put(i % 3 === 2 ? Kind.Trash : Kind.Bench, new Vec3(-63 + Math.sin(a) * 21, 0, 63 + Math.cos(a) * 21), a);
        }
        City.building(-90, 90, 4, 2, 3, Style.House);   // the park cafe
        for (let i: i32 = 0; i < 3; i++) {
            City.put(Kind.CafeTable, new Vec3(-94 + i * 4, 0, 82), 0);
            City.put(Kind.Chair, new Vec3(-95.15 + i * 4, 0, 82), 1.57);
            City.put(Kind.Chair, new Vec3(-92.85 + i * 4, 0, 82), -1.57);
            City.put(Kind.Umbrella, new Vec3(-92 + i * 4, 0, 79), 0);
        }
        City.building(-36, 90, 3, 1, 3, Style.Dome);    // the bandstand
        for (let i: i32 = 0; i < 8; i++) City.put(Kind.Hedge, new Vec3(-98 + i * 10, 0, 101), 0);
        City.put(Kind.Cart, new Vec3(-30, 0, 56), 0.8);
        // Boats on the pond, and picnics around it
        for (let i: i32 = 0; i < 4; i++) City.put(Kind.Boat, new Vec3(-63 + (i % 2 === 0 ? -8 : 8), 0, 63 + (i < 2 ? -6 : 7)), i * 0.9);
        City.put(Kind.RubberRing, new Vec3(-58, 0, 58), 0);
        City.put(Kind.RubberRing, new Vec3(-69.5, 0, 69), 0);
        for (let i: i32 = 0; i < 46; i++) {
            const x = City.range(-100, -27), z = City.range(27, 100);
            if (new Vec3(x + 63, 0, z - 63).length() < 23.5 || Math.abs(x + 63) < 4.5 || Math.abs(z - 63) < 4.5) continue;
            if (new Vec3(x + 38, 0, z - 36).length() < 11.5 || new Vec3(x + 89, 0, z - 40).length() < 12.5) continue;
            const roll: i32 = City.pick(5), at = new Vec3(x, 0, z), turn = City.pick(4) * 1.5708;
            if (roll === 0) City.put(Kind.Gnome, at, turn);
            else if (roll === 1) City.put(Kind.Bike, at, turn);
            else if (City.put(Kind.PicnicTable, at, turn)) {
                City.put(Kind.Melon, new Vec3(x + 0.3, 0.92, z), turn);
                City.put(roll === 2 ? Kind.Cooler : Kind.BeachBall, new Vec3(x + 1.9, 0, z + 0.4), turn);
                if (roll === 4) City.put(Kind.Umbrella, new Vec3(x - 2.5, 0, z + 0.3), 0);
            }
        }
        City.put(Kind.BeachBall, new Vec3(-50, 0, 42), 0);
    }

    static beach() {
        for (let i: i32 = -3; i <= 3; i++) {
            if (i === 0) continue;
            const x = i * 21, z: f32 = 134 - Math.abs(i) * 3.5;
            City.building(x, z - 8, 3, 1 + (City.rand() < 0.4 ? 1 : 0), 3, Style.Hut);
            City.put(Kind.Umbrella, new Vec3(x - 4, 0, z + 9), 0);
            City.put(Kind.Lounger, new Vec3(x - 1.4, 0, z + 9), 0);
            City.put(Kind.Lounger, new Vec3(x + 0.6, 0, z + 9), 0);
            City.put(Kind.Surfboard, new Vec3(x + 5.4, 0, z - 6), 0.2);
            City.put(Kind.BeachBall, new Vec3(x + 5, 0, z + 11), 0);
            City.plant(Kind.Palm, new Vec3(x + 9, 0, z + 2), i);
        }
        // Everyone's things, all over the sand
        for (let i: i32 = 0; i < 96; i++) {
            const x = City.range(-88, 88);
            if (Math.abs(x) < 7) continue;
            const z = City.range(125, 158) - x * x * 0.0028, at = new Vec3(x, 0, z), turn = City.rand() * 6;
            const roll: i32 = City.pick(9);
            if (roll === 0) City.put(Kind.Sandcastle, at, 0);
            else if (roll === 1) City.put(Kind.Cooler, at, turn);
            else if (roll === 2) City.put(Kind.RubberRing, at, 0);
            else if (roll === 3) City.put(Kind.Melon, at, turn);
            else if (roll === 4) City.put(Kind.BeachBall, at, 0);
            else if (roll === 5) City.put(Kind.Surfboard, at, turn);
            else if (roll === 6) City.put(Kind.Boat, at, turn);
            else if (roll === 7) City.put(Kind.PicnicTable, at, 0);
            else if (City.put(Kind.Lounger, at, 0)) {
                City.put(Kind.Umbrella, new Vec3(x - 2, 0, z), 0);
                City.put(Kind.Cooler, new Vec3(x + 1.2, 0, z - 0.4), 0);
            }
        }
        City.building(0, 208, 3, 1, 2, Style.Hut);      // at the end of the pier
        for (let i: i32 = 0; i < 4; i++) City.put(Kind.Barrel, new Vec3(-9 + i * 6, 0.1, 201.5), 0);
        City.put(Kind.Crate, new Vec3(3, 0.1, 190), 0.3);
    }

    /** Streetlights, parked cars and the small things along the roads, which run halfway between blocks. */
    static streets() {
        // Buses at the curb, on the side without parked cars
        City.put(Kind.Bus, new Vec3(24.3, 0, -46), 0);
        City.put(Kind.Bus, new Vec3(-17.7, 0, 41), Math.PI);
        City.put(Kind.Bus, new Vec3(66.3, 0, 3), 0);
        City.put(Kind.Bus, new Vec3(-59.7, 0, -40), 0);
        City.put(Kind.Bus, new Vec3(45, 0, 24.3), 1.5708);
        City.put(Kind.Bus, new Vec3(-44, 0, -59.7), 1.5708);
        for (let r: i32 = -3; r < 3; r++) {
            const road = r * 42 + 21;
            const far = Math.sqrt(Math.max(0, 142 * 142 - road * road));
            for (let side: i32 = 0; side < 2; side++) for (let s = -126; s <= 126; s += 21) {
                if (Math.abs(s) > far) continue;
                const along = s + 5, x = side === 0 ? road : along, z = side === 0 ? along : road;
                if (x < -20 && z > 20 && x > -106 && z < 106 && (side === 0 ? road === -63 : road === 63)) continue; // no roads in the park
                if (side === 0 && z > 108) continue; // the beach
                const ox: f32 = side === 0 ? 5.7 : 0, oz: f32 = side === 0 ? 0 : 5.7;
                const turn: f32 = side === 0 ? 0 : 1.5708;
                const roll = City.rand();
                const nth: i32 = Math.floor((s + 126) / 21);
                if (nth % 2 === 0) City.plant(Kind.Streetlight, new Vec3(x + ox, 0, z + oz), turn);
                else if (roll < 0.5) City.put(Kind.Car, new Vec3(x - ox * 0.6, 0, z - oz * 0.6), turn);
                else if (roll < 0.62) City.put(Kind.Mailbox, new Vec3(x - ox, 0, z - oz), turn);
                else if (roll < 0.74) City.put(Kind.Hydrant, new Vec3(x - ox, 0, z - oz), turn);
                else if (roll < 0.88) City.put(Kind.Trash, new Vec3(x - ox, 0, z - oz), turn);
                else for (let c: i32 = 0; c < 3; c++) City.put(Kind.Cone, new Vec3(x + (side === 0 ? 0 : c * 1.6), 0, z + (side === 0 ? c * 1.6 : 0)), 0);
            }
        }
    }

    /** The small things along every sidewalk, and in the yards behind the shops. */
    static clutter() {
        for (let bx: i32 = -3; bx <= 3; bx++) for (let bz: i32 = -3; bz <= 2; bz++) {
            const x = bx * 42, z = bz * 42;
            if (Math.sqrt(x * x + z * z) > 138 || (bx === 0 && bz === 0) || (bx < 0 && bx > -3 && bz > 0)) continue;
            for (let side: i32 = 0; side < 4; side++) for (let n: i32 = 0; n < 3; n++) {
                const along = (n - 1) * 9.5 + City.range(-3.5, 3.5), out = 15.15;
                const px = x + (side === 0 ? along : side === 1 ? along : side === 2 ? -out : out);
                const pz = z + (side === 0 ? -out : side === 1 ? out : along);
                const turn: f32 = side === 0 ? Math.PI : side === 1 ? 0 : side === 2 ? -1.5708 : 1.5708;
                City.thing(px, pz, turn);
            }
            // A yard in the middle of the block
            if (bz === 0 || (bx > -1 && bx < 2 && bz > 0)) for (let n: i32 = 0; n < 5; n++) City.stack(x + n * 6 - 12 + City.range(-1.5, 1.5), z + City.range(-1.6, 1.6));
        }
    }

    static thing(x: f32, z: f32, turn: f32) {
        const roll: i32 = City.pick(18);
        const at = new Vec3(x, 0, z);
        if (roll === 0) City.put(Kind.Bench, at, turn);
        else if (roll === 1) City.put(Kind.Trash, at, turn);
        else if (roll === 2) City.put(Kind.Planter, at, turn);
        else if (roll === 3) City.put(Kind.Vending, at, turn);
        else if (roll === 4) City.put(Kind.Mailbox, at, turn);
        else if (roll === 5) City.put(Kind.Scooter, at, turn + 0.4);
        else if (roll === 6) City.put(Kind.PottedPalm, at, turn);
        else if (roll === 7) City.put(Kind.Hydrant, at, turn);
        else if (roll === 8) City.put(Kind.Barrel, at, turn);
        else if (roll === 9) City.stack(x, z);
        else if (roll === 10) City.put(Kind.Hedge, at, turn);
        else if (roll === 11) City.put(Kind.BeachBall, at, 0);
        else if (roll === 12) City.put(Kind.Bike, at, turn + 1.5708);
        else if (roll === 13) City.put(Kind.ShopCart, at, turn + 0.5);
        else if (roll === 14) City.put(Kind.Gnome, at, turn);
        else if (roll === 15) City.put(Kind.Fridge, at, turn);
        else if (roll === 16) City.put(Kind.Toilet, at, turn);
        else for (let c: i32 = 0; c < 3; c++) City.put(Kind.Cone, new Vec3(x + c * 0.9 - 0.9, 0, z), 0);
    }

    static stack(x: f32, z: f32) {
        const roll: i32 = City.pick(4);
        if (roll === 0) City.put(Kind.Barrel, new Vec3(x, 0, z), 0);
        else {
            if (!City.put(Kind.Crate, new Vec3(x, 0, z), City.rand())) return;
            if (roll > 1) City.put(Kind.Crate, new Vec3(x + 0.1, 1.21, z), City.rand());
            if (roll > 2) City.put(Kind.Crate, new Vec3(x + 1.4, 0, z + 0.2), City.rand());
        }
    }

    /** A track on pillars along the road north of the plaza. A beam falls when a pillar under it goes. */
    static monorail() {
        const z: f32 = -21;
        let last: Prop | null = null;
        for (let i: i32 = -8; i <= 8; i++) {
            const pillar = Prop.root(Kind.TrackPillar, new Vec3(i * 14 + 7, 0, z), 0);
            City.claim(i * 14 + 7, z, 0.6, 0.6);
            if (last !== null) {
                const beam = Prop.root(Kind.TrackBeam, new Vec3(i * 14, 7, z), 1.5708);
                beam.base = last;
                beam.base2 = pillar;
            }
            last = pillar;
        }
    }
}

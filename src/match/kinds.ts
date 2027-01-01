import { Simulated, Vec3, type f32, type i32 } from "@purrnet/cheetah";

/** Every kind of loose object. The page has a model for each (page/models.ts). */
export const enum Kind {
    Rubble, Crate, Cone, Trash, Mailbox, Vending, PottedPalm, CafeTable, Chair, BeachBall, Scooter, Car, Bench, Umbrella,
    Hydrant, Streetlight, Tree, Palm, AirCon, WaterTank, Solar, Dish, Planter, Desk, Sofa, Shelf, Lamp, Television,
    Barrel, Lounger, Surfboard, GiantDuck, TrackBeam, TrackPillar, Sign, Awning, Hedge, Cart, Turbine, Books,
    PicnicTable, Cooler, RubberRing, Sandcastle, Melon, Donut, Piano, Bathtub, Fridge, Bus, Dumpster, Boat, ShopCart, Gnome, Bike, Toilet,
    Pine, Snowman, Snowball, Sled, Gift, Tiki, Chest,
    Count,
}

export class Kinds extends Simulated {
    /** The size of a kind's collider: width, height and depth. */
    static sizeOf(kind: i32): Vec3 {
        switch (kind) {
            case Kind.Crate: return new Vec3(1.2, 1.2, 1.2);
            case Kind.Cone: return new Vec3(0.6, 0.8, 0.6);
            case Kind.Trash: return new Vec3(0.8, 1.2, 0.8);
            case Kind.Mailbox: return new Vec3(0.7, 1.3, 0.7);
            case Kind.Vending: return new Vec3(1.2, 2.1, 0.9);
            case Kind.PottedPalm: return new Vec3(0.9, 2.2, 0.9);
            case Kind.CafeTable: return new Vec3(1.2, 0.95, 1.2);
            case Kind.Chair: return new Vec3(0.65, 1.05, 0.65);
            case Kind.BeachBall: return new Vec3(1.3, 1.3, 1.3);
            case Kind.Scooter: return new Vec3(0.7, 1.3, 1.9);
            case Kind.Car: return new Vec3(2, 1.5, 4.2);
            case Kind.Bench: return new Vec3(2.2, 1, 0.8);
            case Kind.Umbrella: return new Vec3(2.6, 2.8, 2.6);
            case Kind.Hydrant: return new Vec3(0.6, 1, 0.6);
            case Kind.Streetlight: return new Vec3(0.4, 6, 0.4);
            case Kind.Tree: return new Vec3(1.1, 5.4, 1.1);
            case Kind.Palm: return new Vec3(0.8, 7, 0.8);
            case Kind.AirCon: return new Vec3(1.8, 1.3, 1.5);
            case Kind.WaterTank: return new Vec3(2.6, 3.6, 2.6);
            case Kind.Solar: return new Vec3(2.2, 0.9, 1.5);
            case Kind.Dish: return new Vec3(1.5, 1.7, 1.3);
            case Kind.Planter: return new Vec3(1.8, 1.1, 0.9);
            case Kind.Desk: return new Vec3(1.7, 0.9, 0.9);
            case Kind.Sofa: return new Vec3(2, 1, 1);
            case Kind.Shelf: return new Vec3(1.3, 2, 0.5);
            case Kind.Lamp: return new Vec3(0.5, 1.7, 0.5);
            case Kind.Television: return new Vec3(1.4, 1, 0.4);
            case Kind.Barrel: return new Vec3(0.9, 1.2, 0.9);
            case Kind.Lounger: return new Vec3(0.9, 0.8, 2);
            case Kind.Surfboard: return new Vec3(0.6, 2.4, 0.25);
            case Kind.GiantDuck: return new Vec3(4.4, 6.6, 4.8);
            case Kind.TrackBeam: return new Vec3(1.4, 1.1, 14);
            case Kind.TrackPillar: return new Vec3(1.1, 7, 1.1);
            case Kind.Sign: return new Vec3(2.8, 1, 0.3);
            case Kind.Awning: return new Vec3(8.9, 0.6, 1.3);
            case Kind.Hedge: return new Vec3(2.4, 1.1, 0.9);
            case Kind.Cart: return new Vec3(1.5, 2.2, 2.2);
            case Kind.Turbine: return new Vec3(1.4, 20, 1.4);
            case Kind.Books: return new Vec3(0.5, 0.4, 0.4);
            case Kind.PicnicTable: return new Vec3(2.1, 0.9, 1.7);
            case Kind.Cooler: return new Vec3(0.95, 0.65, 0.6);
            case Kind.RubberRing: return new Vec3(1.4, 0.42, 1.4);
            case Kind.Sandcastle: return new Vec3(1.5, 1.15, 1.5);
            case Kind.Melon: return new Vec3(0.75, 0.6, 0.6);
            case Kind.Donut: return new Vec3(2.2, 0.75, 2.2);
            case Kind.Piano: return new Vec3(1.6, 1.5, 2);
            case Kind.Bathtub: return new Vec3(1, 0.95, 2);
            case Kind.Fridge: return new Vec3(0.95, 2.05, 0.9);
            case Kind.Bus: return new Vec3(2.4, 2.8, 7.4);
            case Kind.Dumpster: return new Vec3(2.4, 1.5, 1.4);
            case Kind.Boat: return new Vec3(1.6, 0.75, 3.6);
            case Kind.ShopCart: return new Vec3(0.7, 1.1, 1.1);
            case Kind.Gnome: return new Vec3(0.55, 1.2, 0.55);
            case Kind.Bike: return new Vec3(0.5, 1.15, 1.8);
            case Kind.Toilet: return new Vec3(0.6, 1.05, 0.85);
            case Kind.Pine: return new Vec3(1.1, 6.6, 1.1);
            case Kind.Snowman: return new Vec3(1.2, 2.1, 1.2);
            case Kind.Snowball: return new Vec3(1.3, 1.3, 1.3);
            case Kind.Sled: return new Vec3(0.9, 0.55, 1.9);
            case Kind.Gift: return new Vec3(1, 1, 1);
            case Kind.Tiki: return new Vec3(1, 2.6, 1);
            case Kind.Chest: return new Vec3(1.5, 1.1, 1);
            default: return new Vec3(1, 0.7, 0.8);
        }
    }

    /** Mass, from 0.6 for a cone to 6 for a car. Big scenery weighs more. */
    static massOf(kind: i32): f32 {
        switch (kind) {
            case Kind.Cone: case Kind.BeachBall: case Kind.Chair: case Kind.Books: case Kind.Lamp:
            case Kind.RubberRing: case Kind.Gnome: case Kind.Melon: return 0.6;
            case Kind.Trash: case Kind.Surfboard: case Kind.Umbrella: case Kind.Awning: case Kind.Sign:
            case Kind.ShopCart: case Kind.Bike: case Kind.Cooler: return 0.9;
            case Kind.Vending: case Kind.AirCon: case Kind.Sofa: case Kind.Shelf:
            case Kind.Bathtub: case Kind.Fridge: case Kind.Tiki: case Kind.Chest: return 3;
            case Kind.Car: case Kind.Piano: return 6;
            case Kind.WaterTank: case Kind.Tree: case Kind.Palm: case Kind.Pine: case Kind.Streetlight: case Kind.Cart: case Kind.Dumpster: return 4;
            case Kind.GiantDuck: case Kind.TrackBeam: case Kind.TrackPillar: case Kind.Turbine: case Kind.Bus: return 8;
            case Kind.Scooter: case Kind.Planter: case Kind.Desk: case Kind.Solar: case Kind.Hedge:
            case Kind.PicnicTable: case Kind.Donut: case Kind.Boat: case Kind.Snowman: return 2;
            default: return 1.4;
        }
    }

    static punchOf(kind: i32): f32 {
        return Math.min(1.25, 0.8 + Kinds.massOf(kind) * 0.075);
    }
}

import * as THREE from "three";
import { Kit, random, Tile } from "./kit.js";

// The pieces buildings are made of. A panel is 3 m wide and 3.2 m tall, with its outer face at z = 0.
// Tint 1 is the building's wall color, and tint 2 its accent.
export const W = 3, H = 3.2;
/** As in match/city.ts. Lab is LAB in match/tuning.ts. */
export const enum Style { Glass, White, Shop, Tile, House, Dome, Hut, Lab = 8 }
export interface Piece { solid: Kit; glass: Kit; }
const WHITE = "#f7fbfd", GRAY = "#dce6ec", DARK = "#5b7186", PANE = "#9fdcf7", LEAF = "#5db81e", LIME = "#8fdb2f";

/** A wall with a rectangular hole, and the sides of the hole. */
function wall(k: Kit, x0: number, x1: number, y0: number, y1: number, deep = 0.22) {
    const u = (x: number) => x / W + 0.5, v = (y: number) => y / H;
    const part = (a: number, b: number, c: number, d: number) => {
        if (b - a < 0.005 || d - c < 0.005) return;
        const P = (x: number, y: number) => k.vert(x, y, 0, 0, 0, 1, u(x), v(y));
        k.face(P(a, c), P(b, c), P(b, d), P(a, d));
    };
    part(-W / 2, x0, 0, H); part(x1, W / 2, 0, H); part(x0, x1, 0, y0); part(x0, x1, y1, H);
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, hx = (x1 - x0) / 2, hy = (y1 - y0) / 2, z = -deep / 2;
    k.quad(mx, y0, z, hx, 0, 0, 0, 0, -deep / 2, 1, 0.1).quad(mx, y1, z, -hx, 0, 0, 0, 0, -deep / 2, 1, 0.1);
    k.quad(x0, my, z, 0, 0, -deep / 2, 0, hy, 0, 0.1, 1).quad(x1, my, z, 0, 0, deep / 2, 0, hy, 0, 0.1, 1);
}
const full = (k: Kit) => k.quad(0, H / 2, 0, W / 2, 0, 0, 0, H / 2, 0);
function pane(g: Kit, x0: number, x1: number, y0: number, y1: number, z: number, c: THREE.ColorRepresentation = PANE) {
    g.color(c).quad((x0 + x1) / 2, (y0 + y1) / 2, z, (x1 - x0) / 2, 0, 0, 0, (y1 - y0) / 2, 0);
}
/** A window with a molded frame and a bar across it. */
function window(p: Piece, x0: number, x1: number, y0: number, y1: number, frame: string, tint: number, cross: boolean, z = -0.14) {
    const k = p.solid, mx = (x0 + x1) / 2, my = (y0 + y1) / 2, w = x1 - x0, h = y1 - y0, t = 0.09;
    pane(p.glass, x0, x1, y0, y1, z);
    k.use(Tile.Plain).color(frame, tint);
    k.at(mx, y0 + t / 2, z + 0.05, (q) => q.box(w, t, 0.12, "b")).at(mx, y1 - t / 2, z + 0.05, (q) => q.box(w, t, 0.12, "b"));
    k.at(x0 + t / 2, my, z + 0.05, (q) => q.box(t, h, 0.12, "b")).at(x1 - t / 2, my, z + 0.05, (q) => q.box(t, h, 0.12, "b"));
    if (cross) k.at(mx, my, z + 0.03, (q) => q.box(0.06, h, 0.07, "b")).at(mx, y0 + h * 0.62, z + 0.03, (q) => q.box(w, 0.06, 0.07, "b"));
}
function flowers(k: Kit, x: number, y: number, z: number, w: number, seed: number) {
    const r = random(seed), hues = ["#ff5fa2", "#ffbe00", "#ffffff", "#ff8a1f", "#c084fc"];
    k.use(Tile.Plain).color("#c9784a").at(x, y, z, (q) => q.soft(w, 0.26, 0.3, 0.05));
    k.use(Tile.Leaves).color(LIME).at(x, y + 0.17, z, (q) => q.soft(w * 0.95, 0.2, 0.34, 0.09));
    k.use(Tile.Plain);
    for (let i = 0; i < 7; i++) k.color(hues[Math.floor(r() * 5)]!).at(x + (r() - 0.5) * w * 0.9, y + 0.3 + r() * 0.08, z + (r() - 0.3) * 0.24, (q) => q.ball(0.065, 5, 3));
}
function balcony(p: Piece, tint: number, plants: number) {
    const k = p.solid;
    k.use(Tile.Plain).color(WHITE).at(0, 0.07, 0.26, (q) => q.soft(2.7, 0.14, 0.56, 0.05));
    k.color(WHITE, tint).at(0, 1.05, 0.5, (q) => q.soft(2.7, 0.08, 0.08, 0.03));
    for (const x of [-1.31, 0, 1.31]) k.at(x, 0.55, 0.5, (q) => q.box(0.05, 0.95, 0.05));
    p.glass.color("#cdf1ff").quad(0, 0.56, 0.5, 1.3, 0, 0, 0, 0.42, 0);
    if (plants) { k.use(Tile.Leaves).color(LIME); for (const x of [-0.95, 0.9]) k.at(x, 0.42, 0.24, (q) => q.ball(0.27, 7, 5)); k.use(Tile.Plain).color("#ff8a1f"); for (const x of [-0.95, 0.9]) k.at(x, 0.2, 0.24, (q) => q.cyl(0.13, 0.18, 0.2, 8)); }
}

function make(style: Style, role: number, variant: number): Piece {
    const p: Piece = { solid: new Kit(), glass: new Kit() }, k = p.solid, ground = role === 0, seed = style * 31 + role * 7 + variant;
    if (style === Style.Glass) {
        if (ground) {
            pane(p.glass, -1.5, 1.5, 0.25, 2.75, -0.35, "#8fd3f2");
            k.use(Tile.Terrazzo).color("#ffffff").at(0, 0.125, -0.15, (q) => q.box(3, 0.25, 0.4, "b"));
            k.use(Tile.Plain).color(WHITE).at(0, 2.97, -0.12, (q) => q.box(3, 0.46, 0.46, "b"));
            k.color(WHITE, 2).at(0, 2.72, 0.16, (q) => q.soft(3, 0.12, 0.66, 0.04));
            for (const x of [-1.5, 1.5]) k.color(WHITE).at(x, 1.37, -0.1, (q) => q.cyl(0.17, 0.17, 2.75, 10));
            if (variant === 1) { k.color(WHITE, 2).at(0, 1.25, -0.28, (q) => q.box(1.6, 2.1, 0.06, "b")); pane(p.glass, -0.72, -0.04, 0.34, 2.2, -0.24, "#c9f0ff"); pane(p.glass, 0.04, 0.72, 0.34, 2.2, -0.24, "#c9f0ff"); k.color(DARK).bar([-0.1, 0.9, -0.18], [-0.1, 1.5, -0.18], 0.025, 6).bar([0.1, 0.9, -0.18], [0.1, 1.5, -0.18], 0.025, 6); }
            return p;
        }
        pane(p.glass, -1.5, 0, 0.72, 3.2, -0.06, variant % 2 ? "#8ed4f4" : "#a9e3fa");
        pane(p.glass, 0, 1.5, 0.72, 3.2, -0.06, variant === 2 ? "#c4f0ff" : "#9bdcf6");
        k.use(Tile.Plain).color(variant === 3 ? "#ffffff" : "#eaf6fc", variant === 3 ? 2 : 1).at(0, 0.36, -0.03, (q) => q.box(3, 0.72, 0.1, "bud"));
        k.color(WHITE).at(0, 0.74, 0.02, (q) => q.box(3, 0.07, 0.16, "b")).at(0, 0.02, 0.02, (q) => q.box(3, 0.05, 0.16, "b"));
        for (const x of [-1.5, 1.5]) k.at(x, 1.6, 0.05, (q) => q.box(0.11, 3.2, 0.24, "bud"));
        k.at(0, 1.96, 0, (q) => q.box(0.05, 2.48, 0.12, "bud"));
        return p;
    }
    if (style === Style.Dome) {
        const glassy = "#dff8ff";
        p.glass.color(glassy).quad(0, 1.6, -0.05, 1.45, 0, 0, 0, 1.55, 0);
        k.use(Tile.Plain).color(WHITE).at(0, 0.18, 0, (q) => q.box(3, 0.36, 0.3, "bd")).at(0, 3.12, 0, (q) => q.soft(3, 0.14, 0.2, 0.05)).at(0, 1.7, 0, (q) => q.box(3, 0.07, 0.12));
        for (const x of [-1.5, 1.5]) k.at(x, 1.6, 0.02, (q) => q.cyl(0.1, 0.1, 3.2, 8));
        k.at(-0.5, 1.7, 0, (q) => q.box(0.05, 2.9, 0.1, "ud")).at(0.5, 1.7, 0, (q) => q.box(0.05, 2.9, 0.1, "ud"));
        // What grows inside shows through
        const r = random(seed + 3);
        k.use(Tile.Leaves);
        if (ground) for (let i = 0; i < 4; i++) k.color(i % 2 ? LEAF : LIME).at(-1.1 + i * 0.72, 0.7 + r() * 0.5, -0.7 - r() * 0.3, (q) => q.ball(0.34 + r() * 0.2, 7, 5, 1.3));
        else k.color(LIME).at(0.3 - r(), 0.55, -0.7, (q) => q.ball(0.5, 7, 5, 0.8));
        if (ground && variant === 1) { k.use(Tile.Plain).color(WHITE, 2).at(0, 1.25, 0.04, (q) => q.soft(1.3, 2.3, 0.12, 0.05)); p.glass.color("#c9f0ff").quad(0, 1.3, 0.11, 0.5, 0, 0, 0, 0.95, 0); }
        return p;
    }
    if (style === Style.Lab) {
        // White panels with deep seams, which look the same from inside and outside. The lowest have a stripe and a dark foot
        k.use(Tile.Plaster).color("#dbe5ec").quad(0, H / 2, 0, W / 2, 0, 0, 0, H / 2, 0); k.use(Tile.Plain).color("#ffffff", 1);
        if (variant === 2) k.at(0, 0.82, 0.02, (q) => q.soft(2.94, 1.5, 0.08, 0.03)).at(0, 2.4, 0.02, (q) => q.soft(2.94, 1.5, 0.08, 0.03));
        else for (const x of [-0.75, 0.75]) k.at(x, 1.6, 0.02, (q) => q.soft(1.44, 3.1, 0.08, 0.03));
        if (variant === 3 && !ground) { k.use(Tile.Grille).color("#9fb3c1").at(0.75, 2.3, 0.07, (q) => q.soft(1, 0.8, 0.06, 0.02)); k.use(Tile.Plain); }
        if (ground) { k.color("#28a8f0").at(0, 1.3, 0.055, (q) => q.box(3, 0.24, 0.04, "b")); k.color(DARK).at(0, 0.15, 0.05, (q) => q.box(3, 0.3, 0.1, "bd")); }
        return p;
    }
    if (style === Style.Hut) {
        k.use(Tile.Plain);
        for (let i = 0; i < 6; i++) k.color("#ffffff", i % 2 ? 2 : 0).at(-1.25 + i * 0.5, 1.6, -0.04, (q) => q.box(0.49, 3.2, 0.1, "bud"));
        if (variant === 1 && ground) { k.use(Tile.Door).color("#ffffff").at(0, 1.12, 0.03, (q) => q.soft(1.1, 2.2, 0.1, 0.03)); k.use(Tile.Plain).color("#ffbe00").at(0.38, 1.1, 0.12, (q) => q.ball(0.06, 6, 4)); }
        else if (variant % 2 === 0) { window(p, -0.7, 0.7, 1.1, 2.3, WHITE, 0, true, 0.02); k.color("#ffffff", 2).at(0, 2.52, 0.3, (q) => q.soft(1.7, 0.07, 0.7, 0.03), 0.5); k.color(WHITE).at(0, 1.02, 0.14, (q) => q.soft(1.7, 0.08, 0.36, 0.03)); }
        k.use(Tile.Thatch).color("#ffffff").at(0, 3.18, 0.2, (q) => q.soft(3.1, 0.34, 0.95, 0.12), 0.35);
        return p;
    }
    const skin = style === Style.Tile ? Tile.Mosaic : style === Style.House ? Tile.Planks : style === Style.White ? (variant === 3 ? Tile.Concrete : Tile.Plaster) : variant === 2 ? Tile.Brick : Tile.Plaster;
    k.use(skin).color("#ffffff", 1);
    if (ground && style === Style.Shop) {
        k.use(Tile.Plaster);
        if (variant === 1) {
            wall(k, -0.62, 0.62, 0.02, 2.4); window(p, -0.62, 0.62, 0.02, 2.4, "#ffffff", 2, false, -0.16);
            k.color(DARK).bar([0.42, 0.9, -0.05], [0.42, 1.5, -0.05], 0.03, 6);
            k.color("#ffffff", 2).at(0, 0.02, 0.25, (q) => q.soft(1.5, 0.08, 0.5, 0.03));
        } else {
            wall(k, -1.3, 1.3, 0.62, 2.45); window(p, -1.3, 1.3, 0.62, 2.45, WHITE, 0, false, -0.16);
            k.use(Tile.Planks).color("#ffffff", 2).at(0, 0.31, 0.03, (q) => q.box(2.9, 0.6, 0.08, "bd"));
            const r = random(seed); k.use(Tile.Plain);
            for (let i = 0; i < 5; i++) k.color(["#ff5fa2", "#ffbe00", "#8cd600", "#7dd3fc", "#ff8a1f"][i]!).at(-1 + i * 0.5, 0.84, -0.09, (q) => q.soft(0.26, 0.22 + r() * 0.3, 0.1, 0.05));
        }
        k.use(Tile.Plain).color("#ffffff", 2).at(0, 2.92, 0.06, (q) => q.soft(3, 0.16, 0.24, 0.04));
        return p;
    }
    if (ground && variant === 1) {
        wall(k, -0.6, 0.6, 0.02, 2.35);
        k.use(Tile.Door).color("#ffffff", 2).quad(0, 1.18, -0.12, 0.6, 0, 0, 0, 1.17, 0);
        k.use(Tile.Plain).color("#ffbe00").at(0.44, 1.1, -0.08, (q) => q.ball(0.06, 6, 4));
        k.color(WHITE).at(0, 2.52, 0.3, (q) => q.soft(1.7, 0.14, 0.7, 0.05)).at(0, 0.05, 0.3, (q) => q.soft(1.6, 0.1, 0.6, 0.03));
        flowers(k, -1.08, 0.2, 0.24, 0.5, seed); flowers(k, 1.08, 0.2, 0.24, 0.5, seed + 1);
        return p;
    }
    if (style === Style.White) {
        if (variant === 1) { wall(k, -1.2, 1.2, 0.05, 2.6); window(p, -1.2, 1.2, 0.05, 2.6, WHITE, 0, true); balcony(p, 2, 1); }
        else if (variant === 3) { wall(k, -1.32, 1.32, 1.05, 2.5); window(p, -1.32, 1.32, 1.05, 2.5, DARK, 0, false); k.color("#ffffff", 2).at(0, 0.86, 0.05, (q) => q.soft(2.9, 0.16, 0.16, 0.05)); }
        else { wall(k, -0.95, 0.95, 0.75, 2.6); window(p, -0.95, 0.95, 0.75, 2.6, WHITE, 0, variant === 0); k.color(WHITE).at(0, 0.7, 0.08, (q) => q.soft(2.15, 0.1, 0.26, 0.04)); k.at(0, 2.7, 0.06, (q) => q.soft(2.15, 0.14, 0.2, 0.05)); }
        k.use(Tile.Plain).color(WHITE).at(0, 3.12, 0.04, (q) => q.soft(3, 0.14, 0.18, 0.05));
        return p;
    }
    if (style === Style.Tile) {
        if (variant === 2) {
            full(k);
            k.use(Tile.Plain).color(WHITE, 2).at(0, 1.7, 0.03, (q) => q.torus(0.8, 0.12, 16, 6), Math.PI / 2);
            p.glass.color(PANE).at(0, 1.7, 0.04, (q) => q.lathe([[0.78, 0], [0, 0]], 18, Math.PI * 2, false), Math.PI / 2);
            k.color(WHITE).at(0, 1.7, 0.07, (q) => q.box(1.5, 0.05, 0.05)).at(0, 1.7, 0.07, (q) => q.box(0.05, 1.5, 0.05));
        } else { wall(k, -0.85, 0.85, 0.8, 2.55); window(p, -0.85, 0.85, 0.8, 2.55, "#ffffff", 2, true); k.color(WHITE).at(0, 0.74, 0.09, (q) => q.soft(1.95, 0.1, 0.28, 0.04)); if (variant === 1) balcony(p, 2, 0); }
        k.use(Tile.Plain).color(WHITE).at(0, 3.14, 0.03, (q) => q.box(3, 0.1, 0.14, "b"));
        return p;
    }
    // Shops' upper floors, and houses
    wall(k, -0.62, 0.62, 0.85, 2.5); window(p, -0.62, 0.62, 0.85, 2.5, WHITE, 0, true);
    k.use(Tile.Grille).color("#ffffff", 2);
    for (const x of [-0.95, 0.95]) k.at(x, 1.68, 0.05, (q) => q.soft(0.52, 1.68, 0.08, 0.03));
    k.use(Tile.Plain).color(WHITE).at(0, 2.62, 0.07, (q) => q.soft(1.6, 0.16, 0.22, 0.05)).at(0, 0.8, 0.08, (q) => q.soft(1.5, 0.09, 0.26, 0.03));
    if (variant % 2 === 0) flowers(k, 0, 0.66, 0.26, 1.15, seed);
    k.use(Tile.Plain).color(WHITE).at(0, 3.12, 0.05, (q) => q.soft(3, 0.14, 0.2, 0.05));
    return p;
}

const cache = new Map<number, Piece>();
/** role is 0 for the ground floor and 1 above it. There are four variants. */
export function panel(style: Style, role: number, variant: number): Piece {
    const key = style * 100 + role * 10 + variant;
    let p = cache.get(key);
    if (!p) cache.set(key, (p = make(style, role, variant)));
    return p;
}

/** A 3 m square of roof. Edges is a bit for each side with a parapet: -z, +z, -x, +x. */
const roofs = new Map<number, Kit>();
/** True on a snowy map, where snow lies on the roofs. */
export const snowy = { on: false };
export function roof(style: Style, edges: number): Kit {
    const key = style * 16 + edges + (snowy.on ? 4096 : 0);
    let k = roofs.get(key);
    if (k) return k;
    k = new Kit();
    const green = style === Style.White || style === Style.House;
    if (style === Style.Lab) { k.use(Tile.Plain).color("#eef4f7").quad(0, 0.02, 0, 1.5, 0, 0, 0, 0, -1.5); roofs.set(key, k); return k; }
    if (style === Style.Hut) { k.use(Tile.Thatch).color("#ffffff").quad(0, 0.04, 0, 1.5, 0, 0, 0, 0, -1.5); }
    else if (style === Style.Dome) { k.use(Tile.Plain).color("#e9fbff").quad(0, 0.02, 0, 1.5, 0, 0, 0, 0, -1.5); for (const a of [-0.75, 0.75]) k.color(WHITE).at(a, 0.05, 0, (q) => q.box(0.08, 0.1, 3)).at(0, 0.05, a, (q) => q.box(3, 0.1, 0.08)); }
    else k.use(green ? Tile.Turf : Tile.Gravel).color(green ? "#ffffff" : style === Style.Glass ? "#dfeaf1" : "#f3ece2").quad(0, 0.02, 0, 1.5, 0, 0, 0, 0, -1.5);
    if (snowy.on && style !== Style.Dome) k.use(Tile.Plain).color("#f3f8ff").at(0, 0.13, 0, (q) => q.box(3, 0.24, 3, "d"));
    const tall = style === Style.Glass ? 1.1 : style === Style.Hut || style === Style.Dome ? 0.24 : 0.75, tint = style === Style.Glass || style === Style.Dome ? 0 : 1;
    for (let s = 0; s < 4; s++) {
        if (!(edges & (1 << s))) continue;
        k.push(0, 0, 0, 0, [Math.PI, 0, -Math.PI / 2, Math.PI / 2][s]!);
        k.use(Tile.Plaster).color("#ffffff", tint).at(0, tall / 2, 1.36, (q) => q.box(3, tall, 0.26, "d"));
        k.use(Tile.Plain).color(WHITE, style === Style.Glass ? 2 : 0).at(0, tall + 0.05, 1.36, (q) => q.soft(3.02, 0.13, 0.4, 0.05));
        if (snowy.on) k.use(Tile.Plain).color("#ffffff").at(0, tall + 0.17, 1.36, (q) => q.soft(3.02, 0.17, 0.44, 0.08));
        k.pop();
    }
    roofs.set(key, k);
    return k;
}

/** What is in a room. The match picks the same kinds when it spills them out. */
const rooms = new Map<number, Kit>();
export function furniture(pick: number): Kit {
    let k = rooms.get(pick);
    if (k) return k;
    k = new Kit();
    const hue = ["#ff8a1f", "#ff5fa2", "#8cd600", "#7dd3fc", "#ffbe00", "#c084fc", "#ffffff"][pick % 7]!;
    if (pick === 0) { k.use(Tile.WoodFloor).color("#ffffff").at(0, 0.78, 0, (q) => q.soft(1.7, 0.08, 0.85, 0.03)); k.use(Tile.Plain).color(WHITE); for (const x of [-0.75, 0.75]) k.at(x, 0.38, 0, (q) => q.box(0.07, 0.76, 0.7)); k.color(GRAY).at(0.1, 1.12, -0.15, (q) => q.soft(0.66, 0.44, 0.05, 0.02)); k.use(Tile.Screen).color("#ffffff").quad(0.1, 1.12, -0.12, 0.3, 0, 0, 0, 0.19, 0); k.use(Tile.Plain).color(hue).at(-0.5, 0.95, 0.1, (q) => q.cyl(0.05, 0.06, 0.2, 8)); k.color(hue).at(0, 0.5, 0.85, (q) => q.soft(0.55, 0.1, 0.55, 0.05)).at(0, 0.85, 1.1, (q) => q.soft(0.52, 0.6, 0.09, 0.05)).at(0, 0.24, 0.85, (q) => q.cyl(0.22, 0.05, 0.46, 8)); }
    else if (pick === 1) { k.use(Tile.Fabric).color(hue).at(0, 0.32, 0, (q) => q.soft(2, 0.42, 0.95, 0.12)).at(0, 0.75, -0.36, (q) => q.soft(2, 0.66, 0.28, 0.12)); for (const x of [-0.92, 0.92]) k.at(x, 0.52, 0, (q) => q.soft(0.24, 0.5, 0.95, 0.1)); k.color("#ffffff").at(-0.5, 0.72, -0.08, (q) => q.soft(0.42, 0.42, 0.16, 0.08), -0.3); }
    else if (pick === 2) { k.use(Tile.Books).color("#ffffff").at(0, 1, 0, (q) => q.box(1.3, 2, 0.4, "d")); k.use(Tile.WoodFloor).color("#ffffff").at(0, 2.02, 0, (q) => q.soft(1.4, 0.08, 0.48, 0.03)); }
    else if (pick === 3) { k.use(Tile.Plain).color(WHITE).at(0, 0.04, 0, (q) => q.cyl(0.25, 0.22, 0.08, 12)).bar([0, 0.05, 0], [0, 1.4, 0], 0.03, 6); k.color("#fff0b8").at(0, 1.5, 0, (q) => q.cyl(0.32, 0.18, 0.4, 12)); }
    else if (pick === 4) { k.use(Tile.WoodFloor).color("#ffffff").at(0, 0.25, 0, (q) => q.soft(1.6, 0.5, 0.45, 0.04)); k.use(Tile.Plain).color("#31404f").at(0, 0.98, 0, (q) => q.soft(1.4, 0.82, 0.1, 0.04)); k.use(Tile.Screen).color("#ffffff").quad(0, 0.98, 0.06, 0.62, 0, 0, 0, 0.34, 0); }
    else if (pick === 5) { k.use(Tile.Plain).color("#c9784a").at(0, 0.25, 0, (q) => q.cyl(0.24, 0.32, 0.5, 10)); k.use(Tile.Leaves).color(LIME).at(0, 0.95, 0, (q) => q.ball(0.5, 8, 6, 1.2)); }
    else { k.use(Tile.Plain).color(WHITE).at(0, 0.72, 0, (q) => q.cyl(0.6, 0.6, 0.07, 16)).at(0, 0.36, 0, (q) => q.cyl(0.3, 0.06, 0.7, 10)); k.color(hue).at(0.2, 0.84, 0.1, (q) => q.cyl(0.06, 0.09, 0.16, 8)); k.color("#ff5fa2"); for (const x of [-1, 1]) k.at(x, 0.44, 0, (q) => q.soft(0.46, 0.08, 0.46, 0.04)).at(x * 1.2, 0.74, 0, (q) => q.soft(0.07, 0.6, 0.44, 0.03)); }
    rooms.set(pick, k);
    return k;
}
export const ROOMS = 7;

import * as THREE from "three";
import { random, Tile } from "./kit.js";

const CELL = 256, N = 8;
type Ctx = CanvasRenderingContext2D;

/** Draws every surface pattern into one texture, and its height into another. Colors are near white, so that a tint works. */
export function makeAtlas(anisotropy: number): { map: THREE.Texture; bump: THREE.Texture } {
    const make = () => { const c = document.createElement("canvas"); c.width = c.height = CELL * N; const x = c.getContext("2d")!; return [c, x] as const; };
    const [cc, c] = make(), [hc, h] = make();
    c.fillStyle = "#fff"; c.fillRect(0, 0, cc.width, cc.height);
    h.fillStyle = "#808080"; h.fillRect(0, 0, hc.width, hc.height);
    const rnd = random(7), R = (a: number, b: number) => a + (b - a) * rnd();
    const cell = (tile: number, draw: (c: Ctx, h: Ctx) => void) => {
        for (const x of [c, h]) { x.save(); x.beginPath(); x.rect((tile % N) * CELL, Math.floor(tile / N) * CELL, CELL, CELL); x.clip(); x.translate((tile % N) * CELL, Math.floor(tile / N) * CELL); }
        draw(c, h); c.restore(); h.restore();
    };
    const fill = (x: Ctx, s: string) => { x.fillStyle = s; x.fillRect(0, 0, CELL, CELL); };
    const g = (v: number) => `rgb(${v},${v},${v})`;
    const speckle = (x: Ctx, n: number, low: number, high: number, size: number, alpha: number) => {
        for (let i = 0; i < n; i++) { const v = Math.floor(R(low, high)); x.fillStyle = `rgba(${v},${v},${v},${alpha})`; x.beginPath(); x.arc(R(0, CELL), R(0, CELL), R(0.3, 1) * size, 0, 7); x.fill(); }
    };
    cell(Tile.Plaster, (c, h) => { fill(c, "#fbfbfb"); speckle(c, 260, 225, 255, 14, 0.16); speckle(h, 1400, 90, 170, 2.2, 0.35); });
    cell(Tile.Mosaic, (c, h) => {
        fill(c, "#dfe6ea"); fill(h, g(70)); const n = 12, s = CELL / n;
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
            const v = Math.floor(R(228, 255)); c.fillStyle = g(v); c.beginPath(); c.roundRect(x * s + 1.3, y * s + 1.3, s - 2.6, s - 2.6, 3); c.fill();
            const gr = c.createLinearGradient(0, y * s, 0, y * s + s); gr.addColorStop(0, "rgba(255,255,255,.55)"); gr.addColorStop(0.5, "rgba(255,255,255,0)"); c.fillStyle = gr; c.fill();
            h.fillStyle = g(Math.floor(R(165, 190))); h.beginPath(); h.roundRect(x * s + 1.3, y * s + 1.3, s - 2.6, s - 2.6, 3); h.fill();
        }
    });
    cell(Tile.Planks, (c, h) => {
        const n = 9, s = CELL / n; fill(h, g(60));
        for (let y = 0; y < n; y++) { const v = Math.floor(R(236, 255)); c.fillStyle = g(v); c.fillRect(0, y * s, CELL, s); c.fillStyle = "rgba(60,80,110,.34)"; c.fillRect(0, y * s + s - 2.5, CELL, 2.5); c.fillStyle = "rgba(255,255,255,.6)"; c.fillRect(0, y * s, CELL, 1.6); const gr = h.createLinearGradient(0, y * s, 0, y * s + s); gr.addColorStop(0, g(110)); gr.addColorStop(0.9, g(200)); gr.addColorStop(1, g(50)); h.fillStyle = gr; h.fillRect(0, y * s, CELL, s); }
    });
    cell(Tile.Concrete, (c, h) => {
        fill(c, "#f4f6f7"); speckle(c, 300, 205, 255, 12, 0.13); speckle(h, 900, 90, 165, 2, 0.3);
        for (const x of [c, h]) { x.strokeStyle = x === c ? "rgba(70,95,120,.35)" : g(40); x.lineWidth = 3; x.strokeRect(1, 1, CELL - 2, CELL - 2); x.beginPath(); x.moveTo(0, CELL / 2); x.lineTo(CELL, CELL / 2); x.stroke(); x.fillStyle = x === c ? "rgba(80,100,125,.35)" : g(30); for (const a of [0.18, 0.82]) for (const b of [0.14, 0.36, 0.64, 0.86]) { x.beginPath(); x.arc(a * CELL, b * CELL, 4, 0, 7); x.fill(); } }
    });
    cell(Tile.WoodFloor, (c, h) => {
        const n = 8, s = CELL / n; fill(h, g(150));
        for (let x = 0; x < n; x++) { let y = -R(0, 80); while (y < CELL) { const l = R(70, 130), v = R(0.82, 1); c.fillStyle = `rgb(${232 * v},${178 * v},${112 * v})`; c.fillRect(x * s, y, s, l); c.fillStyle = "rgba(90,45,10,.4)"; c.fillRect(x * s, y, s, 1.5); c.fillRect(x * s, y, 1.5, l); h.fillStyle = g(60); h.fillRect(x * s, y, s, 2); h.fillRect(x * s, y, 2, l); for (let i = 0; i < 4; i++) { c.fillStyle = "rgba(120,70,20,.13)"; c.fillRect(x * s + R(2, s - 3), y, 1.4, l); } y += l; } }
    });
    cell(Tile.Stripes, (c) => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? "#ffffff" : "#d9e4ee"; c.fillRect(i * 32, 0, 32, CELL); } });
    cell(Tile.Dots, (c) => { fill(c, "#f2f6fa"); c.fillStyle = "#cfdcea"; for (let y = 0; y < 9; y++) for (let x = 0; x < 9; x++) { c.beginPath(); c.arc(x * 32 + (y % 2) * 16, y * 30 + 8, 7, 0, 7); c.fill(); } });
    cell(Tile.Gravel, (c, h) => { fill(c, "#e6e9ea"); speckle(c, 2600, 170, 255, 3.4, 0.7); speckle(h, 2600, 60, 220, 3.4, 0.7); });
    cell(Tile.Turf, (c, h) => { fill(c, "#8ac63e"); for (let i = 0; i < 5200; i++) { const v = R(0, 1); c.strokeStyle = `rgba(${90 + v * 110},${168 + v * 75},${36 + v * 60},.7)`; c.lineWidth = 1.4; const x = R(0, CELL), y = R(0, CELL); c.beginPath(); c.moveTo(x, y); c.lineTo(x + R(-3, 3), y - R(3, 9)); c.stroke(); } speckle(h, 2200, 60, 210, 2, 0.6); });
    cell(Tile.Carpet, (c, h) => { fill(c, "#f0f0f0"); speckle(c, 5000, 200, 255, 1.6, 0.5); speckle(h, 5000, 80, 190, 1.6, 0.7); });
    cell(Tile.OfficeFloor, (c, h) => { for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { c.fillStyle = (x + y) % 2 ? "#eef2f5" : "#dbe3ea"; c.fillRect(x * 64, y * 64, 64, 64); h.strokeStyle = g(50); h.strokeRect(x * 64, y * 64, 64, 64); } });
    cell(Tile.Corrugated, (c, h) => { for (let x = 0; x < CELL; x++) { const v = 0.5 + 0.5 * Math.sin((x / CELL) * Math.PI * 2 * 14); c.fillStyle = g(205 + v * 50); c.fillRect(x, 0, 1, CELL); h.fillStyle = g(50 + v * 160); h.fillRect(x, 0, 1, CELL); } });
    cell(Tile.Brick, (c, h) => {
        fill(c, "#e9e4de"); fill(h, g(60)); const rows = 14, s = CELL / rows;
        for (let y = 0; y < rows; y++) for (let x = -1; x < 6; x++) { const px = x * 48 + (y % 2) * 24, v = R(0.82, 1); c.fillStyle = `rgb(${250 * v},${244 * v},${238 * v})`; c.beginPath(); c.roundRect(px + 1.5, y * s + 1.5, 45, s - 3, 2); c.fill(); h.fillStyle = g(Math.floor(R(150, 200))); h.fillRect(px + 2, y * s + 2, 44, s - 4); }
    });
    cell(Tile.Check, (c) => { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { c.fillStyle = (x + y) % 2 ? "#ffffff" : "#c9d6e2"; c.fillRect(x * 32, y * 32, 32, 32); } });
    cell(Tile.Leaves, (c, h) => {
        fill(c, "#9a9a9a"); fill(h, g(40));
        for (let i = 0; i < 900; i++) { const v = i / 900, x = R(0, CELL), y = R(0, CELL), a = R(0, 7), s = R(6, 13), l = Math.floor(120 + v * 135); for (const [k, f] of [[c, g(l)], [h, g(Math.floor(40 + v * 200))]] as const) { k.save(); k.translate(x, y); k.rotate(a); k.fillStyle = f; k.beginPath(); k.ellipse(0, 0, s, s * 0.5, 0, 0, 7); k.fill(); k.restore(); } }
    });
    cell(Tile.Thatch, (c, h) => { fill(c, "#f2d79a"); for (let i = 0; i < 2600; i++) { const x = R(0, CELL), y = R(0, CELL), v = R(0.7, 1.05); c.strokeStyle = `rgba(${240 * v},${205 * v},${135 * v},.8)`; c.lineWidth = 1.6; c.beginPath(); c.moveTo(x, y); c.lineTo(x + R(-4, 4), y + R(14, 34)); c.stroke(); h.strokeStyle = g(Math.floor(R(60, 220))); h.beginPath(); h.moveTo(x, y); h.lineTo(x + R(-4, 4), y + R(14, 34)); h.stroke(); } });
    cell(Tile.Books, (c, h) => {
        fill(c, "#8a5a34"); fill(h, g(40)); const hues = ["#ff5fa2", "#7dd3fc", "#8cd600", "#ffbe00", "#c084fc", "#ffffff", "#ff8a1f", "#3b82f6"];
        for (let r = 0; r < 4; r++) { let x = 8; while (x < CELL - 14) { const w = R(7, 16), t = R(38, 52); c.fillStyle = hues[Math.floor(rnd() * hues.length)]!; c.fillRect(x, r * 64 + 60 - t, w, t); c.fillStyle = "rgba(255,255,255,.5)"; c.fillRect(x + 2, r * 64 + 60 - t + 7, w - 4, 3); h.fillStyle = g(200); h.fillRect(x, r * 64 + 60 - t, w - 1, t); x += w + 1; } }
    });
    cell(Tile.Poster, (c) => { const gr = c.createLinearGradient(0, 0, 0, CELL); gr.addColorStop(0, "#1a8ce8"); gr.addColorStop(0.62, "#d6f4ff"); gr.addColorStop(0.63, "#8fdb2f"); gr.addColorStop(1, "#5db81e"); c.fillStyle = gr; c.fillRect(0, 0, CELL, CELL); c.fillStyle = "#fff6dc"; c.beginPath(); c.arc(190, 62, 26, 0, 7); c.fill(); c.fillStyle = "rgba(255,255,255,.9)"; for (const [x, y, r] of [[60, 80, 22], [84, 70, 28], [112, 82, 20]] as const) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); } });
    cell(Tile.Door, (c, h) => { fill(c, "#ffffff"); for (const y of [20, 138]) for (const x of [28, 138]) { c.strokeStyle = "rgba(50,70,100,.35)"; c.lineWidth = 5; c.strokeRect(x, y, 90, 96); h.fillStyle = g(70); h.fillRect(x, y, 90, 96); h.fillStyle = g(150); h.fillRect(x + 8, y + 8, 74, 80); } });
    cell(Tile.Grille, (c, h) => { fill(c, "#e7edf1"); for (let y = 0; y < 16; y++) { c.fillStyle = "#6f8496"; c.fillRect(12, y * 16 + 3, CELL - 24, 8); h.fillStyle = g(20); h.fillRect(12, y * 16 + 3, CELL - 24, 8); } });
    cell(Tile.Screen, (c) => { const gr = c.createLinearGradient(0, 0, CELL, CELL); gr.addColorStop(0, "#9be7ff"); gr.addColorStop(1, "#1a8ce8"); c.fillStyle = gr; c.fillRect(0, 0, CELL, CELL); c.fillStyle = "rgba(255,255,255,.85)"; for (let i = 0; i < 5; i++) c.fillRect(30, 56 + i * 32, R(70, 190), 11); });
    cell(Tile.Solar, (c, h) => { fill(c, "#1c4f9c"); for (let y = 0; y < 6; y++) for (let x = 0; x < 8; x++) { const gr = c.createLinearGradient(x * 32, y * 43, x * 32 + 32, y * 43 + 43); gr.addColorStop(0, "#3f86dd"); gr.addColorStop(1, "#123a80"); c.fillStyle = gr; c.fillRect(x * 32 + 1.5, y * 43 + 1.5, 29, 39.5); } c.strokeStyle = "#dfeaf4"; c.lineWidth = 7; c.strokeRect(2, 2, CELL - 4, CELL - 4); h.strokeStyle = g(210); h.lineWidth = 7; h.strokeRect(2, 2, CELL - 4, CELL - 4); });
    cell(Tile.Shingle, (c, h) => { fill(c, "#d5d5d5"); const s = 32; for (let y = 8; y >= 0; y--) for (let x = -1; x < 9; x++) { const px = x * s + (y % 2) * 16, v = Math.floor(R(222, 255)); c.fillStyle = g(v); c.beginPath(); c.roundRect(px + 1, y * 28 - 6, s - 2, 36, [0, 0, 14, 14]); c.fill(); c.strokeStyle = "rgba(60,60,90,.28)"; c.lineWidth = 2; c.stroke(); h.fillStyle = g(Math.floor(110 + R(0, 90))); h.beginPath(); h.roundRect(px + 1, y * 28 - 6, s - 2, 36, [0, 0, 14, 14]); h.fill(); } });
    cell(Tile.Terrazzo, (c) => { fill(c, "#f7f7f4"); const hues = ["#ffc9df", "#bfeafb", "#dff3b0", "#ffe39a", "#d6dee6"]; for (let i = 0; i < 300; i++) { c.fillStyle = hues[i % 5]!; c.save(); c.translate(R(0, CELL), R(0, CELL)); c.rotate(R(0, 7)); c.fillRect(-4, -3, R(4, 10), R(3, 8)); c.restore(); } });
    cell(Tile.Fabric, (c, h) => { fill(c, "#f4f4f4"); for (let i = 0; i < CELL; i += 4) { c.fillStyle = "rgba(0,0,0,.05)"; c.fillRect(i, 0, 2, CELL); c.fillRect(0, i, CELL, 2); h.fillStyle = "rgba(255,255,255,.3)"; h.fillRect(i, 0, 2, CELL); h.fillRect(0, i, CELL, 2); } });
    cell(Tile.Hazard, (c) => { fill(c, "#ffbe00"); c.fillStyle = "#30353c"; for (let i = -4; i < 8; i++) { c.beginPath(); c.moveTo(i * 64, CELL); c.lineTo(i * 64 + 32, CELL); c.lineTo(i * 64 + 32 + CELL, 0); c.lineTo(i * 64 + CELL, 0); c.fill(); } });
    const tex = (canvas: HTMLCanvasElement, color: boolean) => { const t = new THREE.CanvasTexture(canvas); t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = anisotropy; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; };
    return { map: tex(cc, true), bump: tex(hc, false) };
}

import type { Quality } from "./stage.js";

/** What the player chose, kept in this browser. `auto`: a phone may lower the graphics by itself, until the player picks them. */
export interface Saved { name: string; sensitivity: number; fov: number; music: number; effects: number; shake: number; calm: boolean; quality: Quality; map: number; listed: boolean; auto: boolean }
const KEY = "duck", FIRST: Saved = { name: "Ducktag", sensitivity: 1, fov: 75, music: 0.35, effects: 0.7, shake: 1, calm: false, quality: "medium", map: 0, listed: true, auto: matchMedia("(hover: none) and (pointer: coarse)").matches };

function read(): Saved {
    try {
        const s = { ...FIRST, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Saved>) }, n = (v: unknown, lo: number, hi: number, d: number) => (typeof v === "number" && v >= lo && v <= hi ? v : d);
        return { name: String(s.name).slice(0, 24) || FIRST.name, sensitivity: n(s.sensitivity, 0.1, 3, 1), fov: n(s.fov, 60, 110, 75), music: n(s.music, 0, 1, 0.35), effects: n(s.effects, 0, 1, 0.7), shake: n(s.shake, 0, 1, 1), calm: s.calm === true, quality: ["low", "medium", "high"].includes(s.quality) ? s.quality : "medium", map: [0, 1, 2].includes(s.map) ? s.map : 0, listed: s.listed !== false, auto: s.auto === true };
    } catch { return { ...FIRST }; }
}
export const saved = read();
export function save() { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* private windows may refuse */ } }

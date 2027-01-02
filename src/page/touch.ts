import type { Duck } from "../match/duck.js";
import { SEATED } from "../match/tuning.js";
import type { PlayerInput } from "./input.js";
import { narrow } from "./sway.js";

/** How far the thumb goes from the middle of the stick, and how much of that is walking. Past it, the duck sprints. */
const REACH = 52, RUN = 0.92, DEAD = 0.2;
/** A finger has less room than a mouse, so the same way turns the duck further. */
const TURN = 1.5;
/** Directions of the stick. Each change goes to every player and may make them play ticks again, so a shaking thumb mustn't count. */
const WAYS = 24;
const ICONS = {
    pause: `<path d="M8 5v14M16 5v14"/>`,
    view: `<path d="M2 12c2-4 6-6.500 10-6.500s8 2.500 10 6.500c-2 4-6 6.500-10 6.500S4 16 2 12z"/><circle cx="12" cy="12" r="3"/>`,
    emotes: `<circle cx="12" cy="12" r="9"/><path d="M8 14c1.500 3 6.500 3 8 0M9 9v.5M15 9v.5"/>`,
    jump: `<path d="M5 13l7-7 7 7"/>`,
    big: `<path d="M5 12l7-7 7 7M5 19l7-7 7 7"/>`,
    grab: `<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>`,
    throw: `<path d="M4 12h15M13 5l7 7-7 7"/>`,
    drop: `<path d="M12 4v12M6 11l6 6 6-6M5 21h14"/>`,
    ride: `<path d="M3 15v-3l3-1 2.500-5h7l2.500 5 3 1v3M3 15h18M6 11h12"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>`,
    honk: `<path d="M4 10v4h3l5 4V6L7 10zM16 9c1.500 2 1.500 4 0 6M19 7c2.500 3.500 2.500 6.500 0 10"/>`,
    near: `<path d="M5 12h14"/>`, far: `<path d="M5 12h14M12 5v14"/>`,
};
const EMOTES = ["Spin", "Dance", "Flip", "Point", "Quack"];
type Finger = { kind: "stick" | "look" | "button"; x: number; y: number; button?: HTMLElement; lift?: () => void };

/** The controls on the screen of a phone or a tablet. They press the same keys as a keyboard, so the match can't tell them apart. */
export class TouchControls {
    private readonly root = document.createElement("div"); private readonly stick = document.createElement("div"); private readonly knob = document.createElement("i"); private readonly emotes = document.createElement("div");
    private readonly main: HTMLButtonElement; private readonly fingers = new Map<number, Finger>(); private readonly rider: HTMLButtonElement; private readonly jump: HTMLButtonElement; private seat = -1; private beside = false; /** On two wheels, or beside them. */ private open = false; private holding = false; private aiming = false; private on = false;

    constructor(private readonly input: PlayerInput, private readonly wake: () => void) {
        const r = this.root; r.id = "touch"; r.hidden = true; this.stick.id = "stick"; this.stick.append(this.knob);
        const top = document.createElement("div"); top.className = "top"; top.append(this.button("pause", "Pause"), this.button("view", "Change the camera"), this.button("emotes", "Emotes"));
        this.emotes.className = "emotes"; this.emotes.hidden = true; EMOTES.forEach((name, i) => { const b = document.createElement("button"); b.dataset.do = `emote${i + 1}`; b.textContent = name; this.emotes.append(b); });
        this.main = this.button("main", "Grab", true); this.rider = this.button("ride", "Drive", true); this.jump = this.button("jump", "Jump", true);
        r.append(this.stick, top, this.emotes, this.button("near", "Pull closer"), this.button("far", "Push away"), this.button("drop", "Drop", true), this.button("big", "Big jump", true), this.rider, this.jump, this.main);
        document.body.append(r); this.dress();
        r.addEventListener("pointerdown", (e) => this.down(e)); r.addEventListener("pointermove", (e) => this.move(e));
        for (const end of ["pointerup", "pointercancel", "lostpointercapture"] as const) r.addEventListener(end, (e) => this.up(e.pointerId));
        // Without this iOS zooms on a double tap, and shows its magnifier on a long one
        r.addEventListener("touchstart", (e) => e.preventDefault(), { passive: false });
        document.addEventListener("gesturestart", (e) => e.preventDefault());
        document.addEventListener("visibilitychange", () => { if (document.hidden) input.pause(); });
    }

    private button(name: string, label: string, written = false): HTMLButtonElement {
        const b = document.createElement("button"); b.dataset.do = name; b.tabIndex = -1; b.setAttribute("aria-label", label);
        b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name as keyof typeof ICONS] ?? ICONS.grab}</svg>${written ? `<span>${label}</span>` : ""}`; return b;
    }
    /** The main button grabs, and throws once something is held. */
    private dress() {
        this.root.classList.toggle("holding", this.holding); this.root.classList.toggle("aiming", this.aiming || this.holding);
        const sits = this.seat >= 0; this.root.classList.toggle("riding", sits); this.root.classList.toggle("passenger", this.seat > 0); this.root.classList.toggle("near-car", this.beside);
        this.name(this.main, sits ? "Honk" : this.holding ? "Throw" : "Grab", sits ? ICONS.honk : this.holding ? ICONS.throw : ICONS.grab); this.name(this.rider, sits ? (this.open ? "Get off" : "Get out") : this.open ? "Ride" : "Drive", ICONS.ride); this.name(this.jump, sits ? "Drift" : "Jump", ICONS.jump);
    }
    private name(b: HTMLButtonElement, label: string, icon: string) { if (b.getAttribute("aria-label") === label) return; b.setAttribute("aria-label", label); b.querySelector("span")!.textContent = label; b.querySelector("svg")!.innerHTML = icon; }
    /** Each frame: shows what the duck can do now, and nothing while a menu is open. */
    show(me: Duck | undefined, playing: boolean) {
        const on = playing && this.input.touch && this.input.enabled;
        if (on !== this.on) { this.on = on; this.root.hidden = !on; this.emotes.hidden = true; if (!on) for (const id of [...this.fingers.keys()]) this.up(id); }
        const holding = !!me?.hold, aiming = !!me?.aim, seat = me?.state === SEATED ? me.place : -1, car = me?.state === SEATED ? me.car : me?.lift, beside = !!me?.lift, open = !!car && narrow(car); if (holding === this.holding && aiming === this.aiming && seat === this.seat && beside === this.beside && open === this.open) return;
        this.seat = seat; this.open = open; this.beside = beside; this.holding = holding; this.aiming = aiming; this.dress();
    }

    private press(name: string): (() => void) | undefined {
        const i = this.input, hold = (...codes: string[]) => { for (const c of codes) i.press(c); return () => { for (const c of codes) i.lift(c); }; };
        if (name.startsWith("emote") && name !== "emotes") { i.press(`Digit${name.slice(5)}`); this.emotes.hidden = true; return () => i.lift(`Digit${name.slice(5)}`); }
        switch (name) {
            case "pause": i.pause(); return;
            case "view": return hold("KeyP");
            case "emotes": this.emotes.hidden = !this.emotes.hidden; return;
            case "jump": return hold("Space");
            case "big": return hold("ShiftLeft", "Space");
            case "main": return this.holding || this.seat >= 0 ? hold("Mouse0") : hold("KeyE");
            case "ride": return hold("KeyF");
            case "drop": i.letGo(); return;
            case "near": case "far": { const step = name === "far" ? 0.5 : -0.5, go = () => i.push(step); go(); const t = setInterval(go, 60); return () => clearInterval(t); }
        }
        return;
    }
    private down(e: PointerEvent) {
        if (e.pointerType === "mouse" && !this.input.touch) return;
        e.preventDefault(); this.wake();
        const button = (e.target as Element).closest<HTMLElement>("button") ?? undefined, f: Finger = { kind: "look", x: e.clientX, y: e.clientY };
        try { this.root.setPointerCapture(e.pointerId); } catch { /* it's gone already */ }
        if (button) { f.kind = "button"; f.button = button; button.classList.add("down"); this.fingers.set(e.pointerId, f); const lift = this.press(button.dataset.do!); if (lift) f.lift = lift; return; }
        this.emotes.hidden = true;
        if (e.clientX < innerWidth * 0.42 && ![...this.fingers.values()].some((x) => x.kind === "stick")) { f.kind = "stick"; this.stick.classList.add("down"); this.stick.style.left = `${e.clientX}px`; this.stick.style.top = `${e.clientY}px`; this.stick.style.bottom = "auto"; }
        this.fingers.set(e.pointerId, f);
    }
    private move(e: PointerEvent) {
        const f = this.fingers.get(e.pointerId); if (!f) return;
        const dx = e.clientX - f.x, dy = e.clientY - f.y;
        // A finger on a button aims too, so a throw can be aimed while it charges
        if (f.kind !== "stick") { f.x = e.clientX; f.y = e.clientY; this.input.turn(dx * TURN, dy * TURN); return; }
        const far = Math.hypot(dx, dy), part = far / REACH, a = (Math.round((Math.atan2(-dy, dx) / (Math.PI * 2)) * WAYS) / WAYS) * Math.PI * 2, run = part > RUN;
        this.knob.style.transform = `translate(${(dx * Math.min(1, REACH / (far || 1))).toFixed(1)}px, ${(dy * Math.min(1, REACH / (far || 1))).toFixed(1)}px)`; this.stick.classList.toggle("run", run);
        if (part < DEAD) this.input.steer(0, 0, false); else this.input.steer(Math.cos(a), Math.sin(a), run);
    }
    private up(id: number) {
        const f = this.fingers.get(id); if (!f) return; this.fingers.delete(id);
        f.lift?.(); f.button?.classList.remove("down");
        if (f.kind === "stick") { this.input.steer(0, 0, false); this.stick.classList.remove("down", "run"); this.stick.removeAttribute("style"); this.knob.removeAttribute("style"); }
    }
}
/** True when it was opened from the home screen, where it has the whole screen to itself. */
export const installed = (): boolean => matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches || (navigator as { standalone?: boolean }).standalone === true;
/** True in Safari on an iPhone or iPad, where only the home screen gives the game the whole screen. */
export const canInstall = (): boolean => "standalone" in navigator && navigator.maxTouchPoints > 1 && !installed();

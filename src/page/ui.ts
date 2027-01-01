import * as THREE from "three";
import type { Words } from "./effects.js";
import { save, saved } from "./settings.js";

/** A small element builder. Strings are always inserted as plain text. */
type Child = Node | string;
function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<Record<string, unknown>> = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) { if (k === "class") e.className = String(v); else if (k.startsWith("on")) e.addEventListener(k.slice(2), v as EventListener); else if (k in e) (e as unknown as Record<string, unknown>)[k] = v; else e.setAttribute(k, String(v)); }
    e.append(...kids); return e;
}
function svg(inner: string, box = "0 0 120 100"): SVGElement { const d = new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" aria-hidden="true">${inner}</svg>`, "image/svg+xml"); return document.importNode(d.documentElement, true) as unknown as SVGElement; }
const ICONS = {
    join: `<rect x="31" y="8" width="58" height="84" rx="9" fill="#28a8f0"/><rect x="39" y="16" width="42" height="76" rx="4" fill="#dff5ff"/><path d="M39 16l27 10v70l-27-4z" fill="#7dd3fc"/><circle cx="59" cy="58" r="4" fill="#ffbe00"/><path d="M31 92h58" stroke="#1a7fc4" stroke-width="5" stroke-linecap="round"/>`,
    offline: `<ellipse cx="60" cy="80" rx="52" ry="14" fill="#7fe9e4"/><path d="M18 78c8-17 24-24 42-24s34 7 42 24c-22 9-62 9-84 0z" fill="#ffe3a3"/><path d="M58 60c2-16 1-26-4-38" stroke="#b87a3c" stroke-width="7" stroke-linecap="round" fill="none"/><path d="M54 22c-12-13-27-9-32 3 11-3 21-3 32-3zm0 0c-3-16-20-20-30-13 12 2 21 6 30 13zm0 0c8-14 26-14 32-2-11-2-21-1-32 2zm0 0c12-3 24 6 23 19-6-10-13-15-23-19z" fill="#6fcb26"/>`,
    help: `<rect x="40" y="6" width="38" height="36" rx="8" fill="#ffbe00"/><rect x="0" y="50" width="38" height="36" rx="8" fill="#ffbe00" transform="translate(-1)"/><rect x="40" y="50" width="38" height="36" rx="8" fill="#ffbe00"/><rect x="81" y="50" width="38" height="36" rx="8" fill="#ffbe00"/><g fill="#7a4a00" font-family="M PLUS Rounded 1c" font-weight="800" font-size="24" text-anchor="middle"><text x="59" y="33">W</text><text x="18" y="77">A</text><text x="59" y="77">S</text><text x="100" y="77">D</text></g>`,
    settings: `<path fill="#8fa6b6" d="M52 6h16l3 12 9 4 11-6 11 11-6 11 4 9 12 3v16l-12 3-4 9 6 11-11 11-11-6-9 4-3 12H52l-3-12-9-4-11 6-11-11 6-11-4-9-12-3V50l12-3 4-9-6-11 11-11 11 6 9-4z" transform="translate(8 -2) scale(.87)"/><circle cx="60" cy="48" r="16" fill="#f2f7fa"/>`,
    back: `<path d="M14 5l-7 7 7 7"/>`,
};

export type Mode = "menu" | "play" | "pause";
/** What the menu asks the page to do. Results are a message to show, or nothing. */
export interface Actions {
    host(): Promise<{ room?: string; why?: string }>; join(code: string): Promise<string | undefined>; offline(): void; play(): void; leave(): void;
    rename(): void; settings(): void; click(): void; hover(): void; progress(): number;
}
const $ = <T extends Element>(q: string): T => document.querySelector<T>(q)!;
const KEYS: [string[], string][] = [
    [["W", "A", "S", "D"], "Walk, or swim where you look"], [["Shift"], "Sprint"], [["Space"], "Jump, or swim up"], [["Shift", "Space"], "Hold for a big jump"], [["E"], "Grab"], [["Click"], "Hold, then let go to throw"],
    [["Right click"], "Drop"], [["Wheel"], "Push or pull what you hold"], [["P"], "Change the camera"], [["1", "2", "3", "4", "5"], "Emotes"], [["R"], "Respawn"], [["R"], "Hold to rebuild the city"],
];

export class Ui implements Words {
    mode: Mode = "menu";
    private readonly menu = $<HTMLElement>("#menu"); private readonly hud = $<HTMLElement>("#hud");
    private readonly feedList = $<HTMLElement>("#feed"); private readonly words = $<HTMLElement>("#words"); private readonly flashBox = $<HTMLElement>("#flash"); private readonly hintBox = $<HTMLElement>("#hint"); private readonly chargeBox = $<HTMLElement>("#charge"); private readonly cross = $<HTMLElement>("#crosshair"); private readonly markBox = $<SVGElement>("#mark"); private readonly tagBox = $<HTMLElement>("#tags");
    private readonly floating: { e: HTMLElement; at: THREE.Vector3; born: number; tilt: number }[] = []; private readonly tags = new Map<number, { e: HTMLElement; text: string }>();
    private room = ""; private readonly v = new THREE.Vector3(); private hintText = "";
    duckPicture = "";
    constructor(private readonly act: Actions) {
        this.menu.addEventListener("pointerover", (e) => { const b = (e.target as Element).closest("button"); if (b && !b.contains(e.relatedTarget as Node | null)) act.hover(); });
        this.menu.addEventListener("click", (e) => { if ((e.target as Element).closest("button")) act.click(); });
    }

    // Screens
    private show(...kids: Node[]) { this.menu.hidden = false; this.hud.hidden = true; this.menu.classList.toggle("over", this.mode === "pause"); this.menu.replaceChildren(...kids); this.menu.querySelector<HTMLElement>("[autofocus]")?.focus(); }
    private mark0() { return el("div", { class: "wordmark", role: "img", "aria-label": "DUCK!" }, el("i")); }
    private card(title: string, back: (() => void) | null, wide: boolean, ...kids: Child[]) {
        const arrow = back ? [el("button", { class: "back", "aria-label": "Back", onclick: back }, svg(ICONS.back, "0 0 24 24"))] : [];
        return el("section", { class: wide ? "card wide" : "card" }, el("header", {}, ...arrow, el("h1", {}, title)), ...kids);
    }
    private nameField() {
        const input = el("input", { class: "field", id: "name", maxLength: 24, value: saved.name, autocomplete: "off", spellcheck: false });
        input.addEventListener("change", () => { saved.name = input.value.trim().slice(0, 24) || "Ducktag"; input.value = saved.name; save(); this.act.rename(); });
        input.addEventListener("keydown", (e) => { if (e.key === "Enter") input.blur(); });
        return el("label", { class: "name" }, "Name", input);
    }
    home(why = "") {
        this.mode = "menu"; this.tagBox.hidden = true;
        const tile = (text: string, icon: Node, go: () => void, big = false) => el("button", { class: big ? "tile big" : "tile", onclick: go }, icon, el("span", {}, text));
        this.show(this.mark0(), ...(why ? [el("p", { class: "why", role: "alert" }, why)] : []),
            el("div", { class: "tiles" }, tile("New Game", el("img", { src: this.duckPicture, alt: "" }), () => void this.newGame(), true), tile("Join", svg(ICONS.join), () => this.joinCard()), tile("Play Offline", svg(ICONS.offline), () => this.act.offline()),
                tile("How to Play", svg(ICONS.help), () => this.help()), tile("Settings", svg(ICONS.settings), () => this.settings())), this.nameField());
    }
    private async newGame() {
        this.show(this.mark0(), this.card("Opening a room", null, false, el("div", { class: "bar busy" }, el("i", { style: "width:60%" }))));
        const r = await this.act.host();
        if (r.why) { this.home(r.why); return; }
        this.invite("Your room", null, el("button", { class: "btn main", onclick: () => this.act.play() }, "Play"));
    }
    private invite(title: string, back: (() => void) | null, ...more: Node[]) {
        const copy = (label: string, text: () => string) => { const b = el("button", { class: "btn" }, label); b.addEventListener("click", () => void navigator.clipboard.writeText(text()).then(() => "Copied", () => "Couldn't copy").then((s) => { b.textContent = s; setTimeout(() => { b.textContent = label; }, 1400); })); return b; };
        this.show(this.mark0(), this.card(title, back, false, el("p", { class: "code" }, this.room), el("div", { class: "row" }, copy("Copy Code", () => this.room), copy("Copy Invite Link", () => `${location.origin}${location.pathname}?join=${this.room}`)), ...more));
    }
    joinCard(code = "", why = "") {
        const input = el("input", { class: "field code", "aria-label": "Room code", maxLength: 8, value: code, autocomplete: "off", spellcheck: false, autofocus: true }), go = el("button", { class: "btn main", type: "submit" }, "Join Game"), told = el("p", { class: "why", role: "alert", hidden: !why }, why);
        const form = el("form", { class: "stack" }, input, told, go);
        const ready = () => { go.disabled = input.value.trim().length < 4; }; ready();
        input.addEventListener("input", () => { ready(); told.hidden = true; });
        form.addEventListener("submit", (e) => { e.preventDefault(); this.act.click(); if (!go.disabled) void this.joining(input.value.trim().toUpperCase()); });
        this.show(this.mark0(), this.card("Join", () => this.home(), false, form)); input.focus();
    }
    async joining(code: string) {
        const fill = el("i"); this.show(this.mark0(), this.card("Joining", null, false, el("div", { class: "bar busy" }, fill)));
        const timer = setInterval(() => { fill.style.width = `${Math.max(8, this.act.progress() * 100)}%`; }, 100);
        const why = await this.act.join(code); clearInterval(timer);
        if (why) this.joinCard(code, why); else this.act.play();
    }
    private help(back = () => this.home()) { this.show(...(this.mode === "pause" ? [] : [this.mark0()]), this.card("How to Play", back, true, el("ul", { class: "keys" }, ...KEYS.map(([k, t]) => el("li", {}, t, el("span", {}, ...k.map((x) => el("kbd", {}, x)))))))); }
    private settings(back = () => this.home()) {
        const slide = (label: string, key: "sensitivity" | "fov" | "music" | "effects" | "shake", lo: number, hi: number, step: number, say: (v: number) => string) => {
            const out = el("output", {}, say(saved[key])), input = el("input", { type: "range", min: lo, max: hi, step, value: saved[key] }); input.value = String(saved[key]);
            const paint = () => input.style.setProperty("--at", `${((Number(input.value) - lo) / (hi - lo)) * 100}%`); paint();
            input.addEventListener("input", () => { saved[key] = Number(input.value); out.textContent = say(saved[key]); paint(); save(); this.act.settings(); });
            return el("label", {}, label, input, out);
        };
        const part = (v: number) => `${Math.round(v * 100)}%`, calm = el("input", { type: "checkbox", checked: saved.calm }), q = el("select", { class: "field" }, ...(["low", "medium", "high"] as const).map((x) => el("option", { value: x, selected: x === saved.quality }, x[0]!.toUpperCase() + x.slice(1))));
        calm.addEventListener("change", () => { saved.calm = calm.checked; save(); this.act.settings(); });
        q.addEventListener("change", () => { saved.quality = q.value as typeof saved.quality; save(); this.act.settings(); });
        this.show(...(this.mode === "pause" ? [] : [this.mark0()]), this.card("Settings", back, false, el("div", { class: "settings" }, slide("Mouse speed", "sensitivity", 0.1, 3, 0.05, (v) => `${v.toFixed(2)}×`), slide("Field of view", "fov", 60, 110, 1, (v) => `${v}°`), slide("Music", "music", 0, 1, 0.01, part), slide("Effects", "effects", 0, 1, 0.01, part), slide("Camera shake", "shake", 0, 1, 0.05, part), el("label", {}, "Reduce flashing", calm), el("label", {}, "Graphics", q))));
    }
    pause() {
        this.mode = "pause"; const back = () => this.pause();
        this.show(this.card("Paused", null, false, el("div", { class: "stack" }, el("button", { class: "btn main", autofocus: true, onclick: () => this.act.play() }, "Resume"), ...(this.room ? [el("button", { class: "btn", onclick: () => this.invite("Invite", back) }, "Invite")] : []), el("button", { class: "btn", onclick: () => this.help(back) }, "How to Play"), el("button", { class: "btn", onclick: () => this.settings(back) }, "Settings"), el("button", { class: "btn", onclick: () => this.act.leave() }, "Return to Menu"))));
    }
    lost(code: string, why: string) {
        this.mode = "menu"; this.tagBox.hidden = true;
        this.show(this.mark0(), this.card("Lost connection", null, false, el("p", {}, why), el("div", { class: "stack" }, el("button", { class: "btn main", onclick: () => void this.joining(code) }, "Rejoin"), el("button", { class: "btn", onclick: () => this.act.leave() }, "Return to Menu"))));
    }
    playing() { this.mode = "play"; this.menu.hidden = true; this.menu.replaceChildren(); this.hud.hidden = false; this.tagBox.hidden = false; }
    /** The browser wouldn't lock the pointer yet, so a click has to. */
    again(on: boolean) { $<HTMLElement>("#again").hidden = !on; }
    setRoom(code: string, count: number) { this.room = code; $<HTMLElement>("#room").hidden = !code; $("#room-code").textContent = code; const t = `${count}/8`, c = $("#room-count"); if (c.textContent !== t) c.textContent = t; }

    // HUD
    hint(key: string, text: string) { const k = key + text; if (k === this.hintText) return; this.hintText = k; this.hintBox.hidden = !text; this.hintBox.children[0]!.textContent = key; this.hintBox.children[1]!.textContent = text; }
    aim(on: boolean) { this.cross.classList.toggle("on", on); }
    charge(part: number, jump: boolean) { this.chargeBox.hidden = part <= 0.02; if (part > 0.02) { (this.chargeBox.firstElementChild as HTMLElement).style.width = `${part * 100}%`; this.chargeBox.classList.toggle("jump", jump); this.chargeBox.classList.toggle("full", part >= 1); } }
    private line(ko: boolean, ...kids: Child[]) { const li = el("li", { class: ko ? "ko" : "" }, ...kids); this.feedList.append(li); while (this.feedList.children.length > 5) this.feedList.firstElementChild!.remove(); setTimeout(() => { li.classList.add("gone"); setTimeout(() => li.remove(), 320); }, 4000); }
    feed(by: string, victim: string, ko: boolean) { this.line(ko, by, el("em", {}, ko ? "OBLITERATED" : "BONKED"), victim); }
    reset(by: string) { this.line(false, `${by} rebuilt the city`); }
    mark(ko: boolean) { const m = this.markBox; m.classList.remove("hit", "ko"); void (m as unknown as HTMLElement).getBoundingClientRect(); m.classList.add("hit"); if (ko) m.classList.add("ko"); }
    flash() { if (saved.calm) return; this.flashBox.animate([{ opacity: 0.5 }, { opacity: 0 }], { duration: 250, easing: "ease-out" }); }
    bonk(ko: boolean, at: THREE.Vector3) { if (this.floating.length > 7) this.floating.shift()!.e.remove(); const e = el("b", { class: ko ? "ko" : "" }, ko ? "OBLITERATED" : "BONK!"); this.words.append(e); this.floating.push({ e, at: at.clone(), born: performance.now(), tilt: (Math.random() - 0.5) * 16 }); }
    private place(e: HTMLElement, at: THREE.Vector3, camera: THREE.Camera, scale: number, tilt = 0): boolean {
        this.v.copy(at).project(camera); const seen = this.v.z < 1 && Math.abs(this.v.x) < 1.15 && Math.abs(this.v.y) < 1.15; e.style.visibility = seen ? "visible" : "hidden";
        if (seen) e.style.transform = `translate(${((this.v.x + 1) / 2) * innerWidth}px, ${((1 - this.v.y) / 2) * innerHeight}px) translate(-50%, -100%) scale(${scale.toFixed(3)}) rotate(${tilt}deg)`;
        return seen;
    }
    frame(camera: THREE.Camera, names: readonly { id: number; text: string; player: boolean; at: THREE.Vector3; seen: boolean; d: number }[]) {
        const now = performance.now();
        for (let i = this.floating.length - 1; i >= 0; i--) {
            const f = this.floating[i]!, a = (now - f.born) / 900; if (a >= 1) { f.e.remove(); this.floating.splice(i, 1); continue; }
            this.v.copy(f.at); const d = this.v.distanceTo(camera.position), pop = a < 0.12 ? 0.4 + (a / 0.12) * 0.85 : 1.25 - Math.min(1, (a - 0.12) / 0.1) * 0.25;
            const at = f.at.clone(); at.y += a * 1.8; this.place(f.e, at, camera, pop * Math.max(0.35, Math.min(1, 16 / (d + 4))), f.tilt); f.e.style.opacity = String(a > 0.6 ? (1 - a) / 0.4 : 1);
        }
        const left = new Set(this.tags.keys());
        for (const n of names) {
            left.delete(n.id); let t = this.tags.get(n.id);
            if (!t) { t = { e: el("span", { class: n.player ? "player" : "" }, n.text), text: n.text }; this.tags.set(n.id, t); this.tagBox.append(t.e); }
            if (t.text !== n.text) t.e.textContent = t.text = n.text;
            if (!n.seen) { t.e.style.visibility = "hidden"; continue; }
            this.place(t.e, n.at, camera, Math.max(0.62, Math.min(1, 15 / (n.d + 3))));
        }
        for (const id of left) { this.tags.get(id)!.e.remove(); this.tags.delete(id); }
    }
    stats(text: string | null) { const s = $<HTMLElement>("#stats"); s.hidden = text === null; if (text) s.textContent = text; }
}

/** A picture of the duck for the big tile. */
export function portrait(g: THREE.BufferGeometry, size = 520): string {
    const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); r.setSize(size, size); r.toneMapping = THREE.NeutralToneMapping;
    const s = new THREE.Scene(), c = new THREE.PerspectiveCamera(24, 1, 0.1, 50), at = g.clone(), col = at.attributes.color!, tint = at.attributes.tint!, yellow = new THREE.Color("#FFC400");
    for (let i = 0; i < col.count; i++) if (tint.getX(i) > 0.5) col.setXYZ(i, yellow.r, yellow.g, yellow.b);
    const m = new THREE.Mesh(at, new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.06 })); m.rotation.y = Math.PI - 0.55; s.add(m);
    const sun = new THREE.DirectionalLight("#fff6dc", 3); sun.position.set(-2.4, 4, 4); const rim = new THREE.DirectionalLight("#9fdcff", 1.6); rim.position.set(4, 1, -2); s.add(sun, rim, new THREE.HemisphereLight("#dff3ff", "#ffe3a0", 2.1));
    c.position.set(0, 0.35, 6.6); c.lookAt(0, -0.02, 0); r.render(s, c); const url = r.domElement.toDataURL("image/png"); r.dispose(); r.forceContextLoss(); at.dispose(); return url;
}

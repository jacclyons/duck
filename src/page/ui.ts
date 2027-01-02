import * as THREE from "three";
import type { Booth } from "./booth.js";
import { type Child, el, note, svg } from "./dom.js";
import type { Words } from "./effects.js";
import { listing, type OpenRoom } from "./rooms.js";
import { save, saved } from "./settings.js";
import { price, Shop } from "./shop.js";
import type { Score } from "./story.js";
import { canInstall } from "./touch.js";
import { money, wallet } from "./wallet.js";

const ICONS = {
    join: `<rect x="31" y="8" width="58" height="84" rx="9" fill="#28a8f0"/><rect x="39" y="16" width="42" height="76" rx="4" fill="#dff5ff"/><path d="M39 16l27 10v70l-27-4z" fill="#7dd3fc"/><circle cx="59" cy="58" r="4" fill="#ffbe00"/><path d="M31 92h58" stroke="#1a7fc4" stroke-width="5" stroke-linecap="round"/>`,
    offline: `<ellipse cx="60" cy="80" rx="52" ry="14" fill="#7fe9e4"/><path d="M18 78c8-17 24-24 42-24s34 7 42 24c-22 9-62 9-84 0z" fill="#ffe3a3"/><path d="M58 60c2-16 1-26-4-38" stroke="#b87a3c" stroke-width="7" stroke-linecap="round" fill="none"/><path d="M54 22c-12-13-27-9-32 3 11-3 21-3 32-3zm0 0c-3-16-20-20-30-13 12 2 21 6 30 13zm0 0c8-14 26-14 32-2-11-2-21-1-32 2zm0 0c12-3 24 6 23 19-6-10-13-15-23-19z" fill="#6fcb26"/>`,
    help: `<rect x="40" y="6" width="38" height="36" rx="8" fill="#ffbe00"/><rect x="0" y="50" width="38" height="36" rx="8" fill="#ffbe00" transform="translate(-1)"/><rect x="40" y="50" width="38" height="36" rx="8" fill="#ffbe00"/><rect x="81" y="50" width="38" height="36" rx="8" fill="#ffbe00"/><g fill="#7a4a00" font-family="M PLUS Rounded 1c" font-weight="800" font-size="24" text-anchor="middle"><text x="59" y="33">W</text><text x="18" y="77">A</text><text x="59" y="77">S</text><text x="100" y="77">D</text></g>`,
    thumbs: `<circle cx="42" cy="52" r="34" fill="#dff5ff" stroke="#28a8f0" stroke-width="6"/><circle cx="52" cy="42" r="17" fill="#28a8f0"/><circle cx="99" cy="66" r="17" fill="#ffbe00"/><circle cx="96" cy="25" r="11" fill="#ffbe00"/>`,
    settings: `<path fill="#8fa6b6" d="M52 6h16l3 12 9 4 11-6 11 11-6 11 4 9 12 3v16l-12 3-4 9 6 11-11 11-11-6-9 4-3 12H52l-3-12-9-4-11 6-11-11 6-11-4-9-12-3V50l12-3 4-9-6-11 11-11 11 6 9-4z" transform="translate(8 -2) scale(.87)"/><circle cx="60" cy="48" r="16" fill="#f2f7fa"/>`,
    story: `<rect x="26" y="4" width="68" height="14" rx="5" fill="#8fa6b6"/><rect x="31" y="18" width="58" height="62" fill="#c9f3ff"/><path d="M47 80V58c0-5-5-8-5-15a14 14 0 0 1 28 0c0 4-2 6-2 9 8 0 13 4 15 10 0 11-5 18-14 18z" fill="#ffc400"/><path d="M43 40l-13 4 12 6z" fill="#ff8a1f"/><circle cx="52" cy="39" r="2.800" fill="#2b2b33"/><path d="M45 56h22" stroke="#3d4d5c" stroke-width="5" stroke-linecap="round"/><circle cx="50" cy="57" r="2.400" fill="#ff4f4f"/><path d="M38 18h9L36 80h-5V56z" fill="#fff" opacity=".6"/><path d="M22 80h76l6 14H16z" fill="#5b7186"/><path d="M82 24l-8 12 8 6-6 13" fill="none" stroke="#1a7fc4" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`,
    shop: `<path d="M18 44h84v44a5 5 0 0 1-5 5H23a5 5 0 0 1-5-5z" fill="#fff3d0"/><rect x="28" y="54" width="36" height="26" rx="4" fill="#7dd3fc"/><path d="M72 93V58a4 4 0 0 1 4-4h14a4 4 0 0 1 4 4v35z" fill="#28a8f0"/><circle cx="78" cy="75" r="2.600" fill="#ffbe00"/><path d="M20 8h80l12 30H8z" fill="#ff5f7a"/><path d="M36 8h16l-3 30H25zM68 8h16l11 30H71z" fill="#ffd3da"/><path d="M8 38h17.300a8.700 9 0 0 1-17.300 0zm34.700 0H60a8.700 9 0 0 1-17.300 0zM77.300 38h17.400a8.700 9 0 0 1-17.400 0z" fill="#ff5f7a"/><path d="M25.300 38h17.400a8.700 9 0 0 1-17.400 0zM60 38h17.300a8.700 9 0 0 1-17.300 0zM94.700 38H112a8.700 9 0 0 1-17.300 0z" fill="#ffd3da"/>`,
    back: `<path d="M14 5l-7 7 7 7"/>`,
};

export type Mode = "menu" | "play" | "pause";
/** What the menu asks the page to do. Results are a message to show, or nothing. */
export interface Actions {
    host(): Promise<{ room?: string; why?: string }>; join(code: string, picked: boolean): Promise<string | undefined>; rooms(): Promise<OpenRoom[] | null>; offline(): void; play(): void; leave(): void;
    rename(): void; settings(): void; bought(): void;
    /** The color of the player's duck, as the number of its place in the room. */
    seat(): number;
    click(): void; hover(): void; progress(): number;
    /** Whether a finger plays. */
    touch(): boolean; respawn(everyone: boolean): void;
    /** Whether the island behind the menu, and the next game, is the story's. */
    story(on: boolean): void; again(): void;
}
const $ = <T extends Element>(q: string): T => document.querySelector<T>(q)!;
/** In the order of MapId in the match. */
const MAPS = [["Duck City", "Towers, a park and a beach"], ["Sunset Keys", "Islands joined by bridges"], ["Mount Waddle", "A peak and a frozen lake"]] as const;
const KEYS: [string[], string][] = [
    [["W", "A", "S", "D"], "Walk, or swim where you look"], [["Shift"], "Sprint"], [["Space"], "Jump, or swim up"], [["Shift", "Space"], "Hold for a big jump"], [["E"], "Grab"], [["Click"], "Hold, then let go to throw"], [["F"], "Drive a car, bus, scooter or bike"], [["Shift"], "Boost while you drive"], [["Space"], "Drift while you drive"],
    [["Right click"], "Drop"], [["Wheel"], "Push or pull what you hold"], [["P"], "Change the camera"], [["1", "2", "3", "4", "5"], "Emotes"], [["R"], "Respawn"], [["R"], "Hold to rebuild the island"],
];
/** The same for a touch screen. */
const TOUCHES: [string[], string][] = [
    [["Left thumb"], "Walk, or swim where you look"], [["To the edge"], "Sprint"], [["Drag"], "Look around"], [["Jump"], "Jump, or swim up"], [["Big jump"], "Hold, then let go"], [["Grab"], "Pick up what you look at"],
    [["Throw"], "Hold, drag to aim, let go"], [["Drop"], "Let go of it"], [["+", "-"], "Push or pull it"], [["Drive"], "Drive a car or bus"], [["Ride"], "Ride a scooter or bike"], [["Pause"], "Respawn, or rebuild"],
];

export class Ui implements Words {
    mode: Mode = "menu";
    private readonly menu = $<HTMLElement>("#menu"); private readonly hud = $<HTMLElement>("#hud");
    private readonly feedList = $<HTMLElement>("#feed"); private readonly words = $<HTMLElement>("#words"); private readonly flashBox = $<HTMLElement>("#flash"); private readonly hintBox = $<HTMLElement>("#hint"); private readonly chargeBox = $<HTMLElement>("#charge"); private readonly cross = $<HTMLElement>("#crosshair"); private readonly markBox = $<SVGElement>("#mark"); private readonly tagBox = $<HTMLElement>("#tags");
    private readonly floating: { e: HTMLElement; at: THREE.Vector3; born: number; tilt: number; paid?: number; since?: number }[] = []; private readonly tags = new Map<number, { e: HTMLElement; text: string }>();
    /** What holding R rebuilds. */
    rebuilds: "island" | "lab" = "island";
    private framed = 0; private room = ""; private readonly v = new THREE.Vector3(); private hintText = "";
    private readonly shop: Shop; private shown = wallet.dollars; private picture = { of: "", url: "" };
    constructor(private readonly act: Actions, private readonly booth: Booth) {
        this.shop = new Shop(booth, () => act.bought()); $("#wallet").prepend(note()); this.count(0);
        wallet.changed = () => { this.shop.refresh(); $(".tile .money")?.replaceWith(price(wallet.dollars)); };
        // A click can put a new button under a pointer that hasn't moved. That isn't a hover
        let x = -1, y = -1; this.menu.addEventListener("pointerdown", (e) => { x = e.clientX; y = e.clientY; });
        this.menu.addEventListener("pointerover", (e) => { if (e.pointerType === "touch" || (e.clientX === x && e.clientY === y)) return; const b = (e.target as Element).closest("button"); if (b && !b.contains(e.relatedTarget as Node | null)) act.hover(); });
        this.menu.addEventListener("click", (e) => { if ((e.target as Element).closest("button")) act.click(); });
    }

    // Screens
    private show(...kids: Node[]) { this.menu.hidden = false; this.hud.hidden = true; this.menu.classList.toggle("over", this.mode === "pause"); this.menu.replaceChildren(...kids); this.menu.querySelector<HTMLElement>("[autofocus]")?.focus(); }
    private mark0() { return el("div", { class: "wordmark", role: "img", "aria-label": "DUCK!" }, el("i")); }
    private card(title: string, back: (() => void) | null, wide: boolean | "shop", ...kids: Child[]) {
        const arrow = back ? [el("button", { class: "back", "aria-label": "Back", onclick: back }, svg(ICONS.back, "0 0 24 24"))] : [];
        return el("section", { class: wide === "shop" ? "card for-shop" : wide ? "card wide" : "card" }, el("header", {}, ...arrow, el("h1", {}, title)), ...kids);
    }
    private nameField() {
        const input = el("input", { class: "field", id: "name", maxLength: 24, value: saved.name, autocomplete: "off", spellcheck: false });
        input.addEventListener("change", () => { saved.name = input.value.trim().slice(0, 24) || "Ducktag"; input.value = saved.name; save(); this.act.rename(); });
        input.addEventListener("keydown", (e) => { if (e.key === "Enter") input.blur(); });
        return el("label", { class: "name" }, "Name", input);
    }
    home(why = "") {
        this.mode = "menu"; this.tagBox.hidden = true; this.act.story(false);
        const tile = (text: string, icon: Node, go: () => void, big = false) => el("button", { class: big ? "tile big" : "tile", onclick: go }, icon, el("span", {}, text));
        const shop = tile("Shop", svg(ICONS.shop), () => this.openShop()); shop.classList.add("tall"); shop.append(price(wallet.dollars));
        const story = tile("Story Mode", svg(ICONS.story), () => this.story()); story.classList.add("story");
        this.show(this.mark0(), ...(why ? [el("p", { class: "why", role: "alert" }, why)] : []),
            el("div", { class: "tiles" }, tile("New Game", el("img", { src: this.portrait(), alt: "" }), () => this.maps("New Game", "Open a Room", () => void this.newGame(), listing), true), story, shop, tile("Join", svg(ICONS.join), () => this.joinCard()), tile("Play Offline", svg(ICONS.offline), () => this.maps("Play Offline", "Play", () => this.act.offline())),
                tile("How to Play", svg(this.act.touch() ? ICONS.thumbs : ICONS.help), () => this.help()), tile("Settings", svg(ICONS.settings), () => this.settings())), this.nameField(), ...(canInstall() ? [el("p", { class: "tip" }, "For full screen, open the Share menu and add DUCK! to your Home Screen")] : []));
    }
    /** The player's duck in what it wears, drawn again only after that changed. */
    private portrait(): string { const of = JSON.stringify(wallet.worn); if (this.picture.of !== of) this.picture = { of, url: this.booth.portrait(wallet.worn) }; return this.picture.url; }
    private openShop(back = () => this.home()) { const [purse, body] = this.shop.enter(this.mode === "pause" ? this.act.seat() : 0), card = this.card("Shop", back, "shop", body); card.firstElementChild!.append(purse); this.show(...(this.mode === "pause" ? [] : [this.mark0()]), card); }
    /** Picks the map, which the island behind the menu turns into right away. */
    private maps(title: string, go: string, then: () => void, list = false) {
        const one = ([name, about]: readonly [string, string], i: number) => {
            const pick = el("input", { type: "radio", name: "map", value: i, checked: i === saved.map, autofocus: i === saved.map });
            pick.addEventListener("change", () => { saved.map = i; save(); this.act.click(); });
            return el("label", { class: "map" }, pick, el("img", { src: `/maps/${i}.jpg`, alt: "", width: 400, height: 250 }), el("strong", {}, name), el("span", {}, about));
        };
        const open = el("input", { type: "checkbox", checked: saved.listed }); open.addEventListener("change", () => { saved.listed = open.checked; save(); this.act.click(); });
        const form = el("form", { class: "stack" }, el("div", { class: "maps", role: "radiogroup", "aria-label": "Map" }, ...MAPS.map(one)), ...(list ? [el("label", { class: "open" }, open, "Anyone can join from the room list")] : []), el("button", { class: "btn main", type: "submit" }, go));
        form.addEventListener("submit", (e) => { e.preventDefault(); then(); });
        this.show(this.mark0(), this.card(title, () => this.home(), true, form));
    }
    /** The story's levels, of which there is one. The lab shows up behind the menu right away. */
    private story() {
        this.act.story(true);
        this.show(this.mark0(), this.card("Story Mode", () => this.home(), false, el("div", { class: "level" }, el("img", { src: "/maps/3.jpg", alt: "", width: 480, height: 300 }), el("h2", {}, "Containment Breach"), el("p", {}, "You are Subject 1. You live in a tank, and your collar keeps you from throwing anything through a wall. Get out of the lab.")), el("button", { class: "btn main", autofocus: true, onclick: () => this.act.offline() }, "Play")));
    }
    /** The end of a level. The game goes on behind it. */
    finished(score: Score) {
        this.mode = "pause";
        this.show(this.card("You got out", null, false, el("dl", { class: "score" }, ...score.rows.flatMap(([name, text]) => [el("dt", {}, name), el("dd", {}, text)]), el("dt", { class: "total" }, "Damage"), el("dd", { class: "total" }, score.total)),
            el("div", { class: "stack" }, el("button", { class: "btn main", autofocus: true, onclick: () => this.act.play() }, "Keep Wrecking"), el("div", { class: "pair" }, el("button", { class: "btn", onclick: () => this.act.again() }, "Play Again"), el("button", { class: "btn", onclick: () => this.act.leave() }, "Return to Menu")))));
    }
    private async newGame() {
        this.show(this.mark0(), this.card("Opening a room", null, false, el("div", { class: "bar busy" }, el("i", { style: "width:60%" }))));
        const r = await this.act.host();
        if (r.why) { this.home(r.why); return; }
        this.invite("Your room", null, el("button", { class: "btn main", onclick: () => this.act.play() }, "Play"));
    }
    private invite(title: string, back: (() => void) | null, ...more: Node[]) {
        const link = () => `${location.origin}${location.pathname}?join=${this.room}`;
        const copy = (label: string, text: () => string) => { const b = el("button", { class: "btn" }, label); b.addEventListener("click", () => void navigator.clipboard.writeText(text()).then(() => "Copied", () => "Couldn't copy").then((s) => { b.textContent = s; setTimeout(() => { b.textContent = label; }, 1400); })); return b; };
        this.show(this.mark0(), this.card(title, back, false, el("p", { class: "code" }, this.room), el("div", { class: "row" }, copy("Copy Code", () => this.room), this.act.touch() && "share" in navigator ? el("button", { class: "btn", onclick: () => void navigator.share({ title: "DUCK!", url: link() }).catch(() => {}) }, "Share Invite Link") : copy("Copy Invite Link", link)), ...more));
    }
    joinCard(code = "", why = "") {
        const input = el("input", { class: "field code", "aria-label": "Room code", maxLength: 8, value: code, autocomplete: "off", autocapitalize: "characters", spellcheck: false, autofocus: !this.act.touch() }), go = el("button", { class: "btn main", type: "submit" }, "Join Game"), told = el("p", { class: "why", role: "alert", hidden: !why }, why);
        const form = el("form", { class: listing ? "by-code" : "stack" }, input, ...(listing ? [] : [told]), go);
        const ready = () => { go.disabled = input.value.trim().length < 4; }; ready();
        input.addEventListener("input", () => { ready(); told.hidden = true; });
        form.addEventListener("submit", (e) => { e.preventDefault(); this.act.click(); if (!go.disabled) void this.joining(input.value.trim().toUpperCase()); });
        this.show(this.mark0(), this.card("Join", () => this.home(), listing, ...(listing ? [told, this.roomList(), el("h2", {}, "Or use a code")] : []), form));
    }
    /** The open rooms, looked up again every few seconds for as long as they're on the screen. */
    private roomList() {
        const list = el("ul", { class: "rooms", "aria-label": "Open rooms" }), none = el("p", { class: "none", role: "status" }, "Looking for rooms"), rows = new Map<string, { li: HTMLElement; text: string }>();
        const row = (r: OpenRoom) => el("li", {}, el("button", { class: "room", type: "button", disabled: r.players >= 8, onclick: () => void this.joining(r.code, true) }, el("img", { src: `/maps/${r.map}.jpg`, alt: "", width: 400, height: 250 }), el("strong", {}, `${r.name}'s room`), el("span", {}, MAPS[r.map]![0]), el("b", {}, r.players >= 8 ? "Full" : `${r.players}/8`)));
        const look = async () => {
            const rooms = await this.act.rooms(); if (!list.isConnected) return;
            none.textContent = rooms ? "No open rooms right now" : "Couldn't load the rooms"; none.hidden = !!rooms?.length; if (!rooms) return;
            // A row that didn't change stays as it is, so it keeps the focus
            for (const [code, old] of rows) if (!rooms.some((r) => r.code === code)) { old.li.remove(); rows.delete(code); }
            for (const r of rooms) { const text = JSON.stringify(r), old = rows.get(r.code); if (old?.text === text) continue; const li = row(r), held = old?.li.contains(document.activeElement); if (old) old.li.replaceWith(li); else list.append(li); if (held) li.querySelector("button")!.focus(); rows.set(r.code, { li, text }); }
        };
        const timer = setInterval(() => { if (list.isConnected) void look(); else clearInterval(timer); }, 4000); setTimeout(() => void look());
        return el("div", { class: "open-rooms" }, list, none);
    }
    async joining(code: string, picked = false) {
        const fill = el("i"); this.show(this.mark0(), this.card("Joining", null, false, el("div", { class: "bar busy" }, fill)));
        const timer = setInterval(() => { fill.style.width = `${Math.max(8, this.act.progress() * 100)}%`; }, 100);
        const why = await this.act.join(code, picked); clearInterval(timer);
        if (why) this.joinCard(picked ? "" : code, why); else this.act.play();
    }
    private help(back = () => this.home()) { this.show(...(this.mode === "pause" ? [] : [this.mark0()]), this.card("How to Play", back, true, el("ul", { class: "keys" }, ...(this.act.touch() ? TOUCHES : KEYS).map(([k, t]) => el("li", {}, t, el("span", {}, ...k.map((x) => el("kbd", {}, x)))))))); }
    private settings(back = () => this.home()) {
        const slide = (label: string, key: "sensitivity" | "fov" | "music" | "effects" | "shake", lo: number, hi: number, step: number, say: (v: number) => string) => {
            const out = el("output", {}, say(saved[key])), input = el("input", { type: "range", min: lo, max: hi, step, value: saved[key] }); input.value = String(saved[key]);
            const paint = () => input.style.setProperty("--at", `${((Number(input.value) - lo) / (hi - lo)) * 100}%`); paint();
            input.addEventListener("input", () => { saved[key] = Number(input.value); out.textContent = say(saved[key]); paint(); save(); this.act.settings(); });
            return el("label", {}, label, input, out);
        };
        const part = (v: number) => `${Math.round(v * 100)}%`, calm = el("input", { type: "checkbox", checked: saved.calm }), q = el("select", { class: "field" }, ...(["low", "medium", "high"] as const).map((x) => el("option", { value: x, selected: x === saved.quality }, x[0]!.toUpperCase() + x.slice(1))));
        calm.addEventListener("change", () => { saved.calm = calm.checked; save(); this.act.settings(); });
        q.addEventListener("change", () => { saved.quality = q.value as typeof saved.quality; saved.auto = false; save(); this.act.settings(); });
        this.show(...(this.mode === "pause" ? [] : [this.mark0()]), this.card("Settings", back, false, el("div", { class: "settings" }, slide(this.act.touch() ? "Look speed" : "Mouse speed", "sensitivity", 0.1, 3, 0.05, (v) => `${v.toFixed(2)}×`), slide("Field of view", "fov", 60, 110, 1, (v) => `${v}°`), slide("Music", "music", 0, 1, 0.01, part), slide("Effects", "effects", 0, 1, 0.01, part), slide("Camera shake", "shake", 0, 1, 0.05, part), el("label", {}, "Reduce flashing", calm), el("label", {}, "Graphics", q))));
    }
    pause() {
        this.mode = "pause"; const back = () => this.pause();
        this.show(this.card("Paused", null, false, el("div", { class: "stack pause" }, el("button", { class: "btn main", autofocus: true, onclick: () => this.act.play() }, "Resume"), el("button", { class: "btn", onclick: () => this.openShop(back) }, "Shop"), ...(this.room ? [el("button", { class: "btn", onclick: () => this.invite("Invite", back) }, "Invite")] : []), ...(this.act.touch() ? [el("button", { class: "btn", onclick: () => this.act.respawn(false) }, "Respawn"), ...(this.rebuilds === "lab" ? [] : [el("button", { class: "btn", onclick: () => this.act.respawn(true) }, "Rebuild the Island")])] : []), ...(this.rebuilds === "lab" ? [el("button", { class: "btn", onclick: () => this.act.again() }, "Start the Level Over")] : []), el("button", { class: "btn", onclick: () => this.help(back) }, "How to Play"), el("button", { class: "btn", onclick: () => this.settings(back) }, "Settings"), el("button", { class: "btn", onclick: () => this.act.leave() }, "Return to Menu"))));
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
    hint(key: string, text: string) { this.hints(text ? [[key, text]] : []); }
    /** Several keys and what they do. low puts them at the bottom, out of a driver's way. */
    hints(list: readonly (readonly [string, string])[], low = false) { const k = `${low}${list.join()}`; if (k === this.hintText) return; this.hintText = k; this.hintBox.hidden = !list.length; this.hintBox.classList.toggle("low", low); this.hintBox.replaceChildren(...list.flatMap(([key, text]) => [el("kbd", {}, key), el("span", {}, text)])); }
    aim(on: boolean) { this.cross.classList.toggle("on", on); }
    charge(part: number, jump: boolean) { this.chargeBox.hidden = part <= 0.02; if (part > 0.02) { (this.chargeBox.firstElementChild as HTMLElement).style.width = `${part * 100}%`; this.chargeBox.classList.toggle("jump", jump); this.chargeBox.classList.toggle("full", part >= 1); } }
    private line(ko: boolean, ...kids: Child[]) { const li = el("li", { class: ko ? "ko" : "" }, ...kids); this.feedList.append(li); while (this.feedList.children.length > 5) this.feedList.firstElementChild!.remove(); setTimeout(() => { li.classList.add("gone"); setTimeout(() => li.remove(), 320); }, 4000); }
    feed(by: string, victim: string, ko: boolean) { this.line(ko, by, el("em", {}, ko ? "OBLITERATED" : "BONKED"), victim); }
    reset(by: string) { this.line(false, `${by} rebuilt the ${this.rebuilds}`); }
    mark(ko: boolean) { const m = this.markBox; m.classList.remove("hit", "ko"); void (m as unknown as HTMLElement).getBoundingClientRect(); m.classList.add("hit"); if (ko) m.classList.add("ko"); }
    flash() { if (saved.calm) return; this.flashBox.animate([{ opacity: 0.5 }, { opacity: 0 }], { duration: 250, easing: "ease-out" }); }
    bonk(ko: boolean, at: THREE.Vector3) { if (this.floating.length > 7) this.floating.shift()!.e.remove(); const e = el("b", { class: ko ? "ko" : "" }, ko ? "OBLITERATED" : "BONK!"); this.words.append(e); this.floating.push({ e, at: at.clone(), born: performance.now(), tilt: (Math.random() - 0.5) * 16 }); }
    /** Money for this player. What comes in quick succession adds up in one number, because a falling tower pays many times. */
    paid(amount: number, at: THREE.Vector3) {
        const now = performance.now(), f = this.floating.find((x) => x.paid && now - x.since! < 700 && x.at.distanceTo(at) < 16);
        if (f) { f.paid! += amount; f.born = Math.max(f.born, now - 250); f.since = now; f.e.textContent = `+${money(f.paid!)}`; return; }
        const e = el("b", { class: "paid" }, `+${money(amount)}`); this.words.append(e); this.floating.push({ e, at: at.clone(), born: now, tilt: 0, paid: amount, since: now });
    }
    /** Counts the money on the HUD up to what is there. */
    private count(dt: number) {
        const to = wallet.dollars, text = $("#wallet b"); if (this.shown === to && text.textContent) return;
        this.shown = this.shown > to || to - this.shown < 1 ? to : this.shown + Math.max(1, (to - this.shown) * Math.min(1, dt * 7)); if (to - this.shown < 1) this.shown = to; text.textContent = money(Math.round(this.shown));
    }
    private place(e: HTMLElement, at: THREE.Vector3, camera: THREE.Camera, scale: number, tilt = 0): boolean {
        this.v.copy(at).project(camera); const seen = this.v.z < 1 && Math.abs(this.v.x) < 1.15 && Math.abs(this.v.y) < 1.15; e.style.visibility = seen ? "visible" : "hidden";
        if (seen) e.style.transform = `translate(${((this.v.x + 1) / 2) * innerWidth}px, ${((1 - this.v.y) / 2) * innerHeight}px) translate(-50%, -100%) scale(${scale.toFixed(3)}) rotate(${tilt}deg)`;
        return seen;
    }
    frame(camera: THREE.Camera, names: readonly { id: number; text: string; player: boolean; at: THREE.Vector3; seen: boolean; d: number }[]) {
        const now = performance.now(); this.count(Math.min(0.1, (now - this.framed) / 1000)); this.framed = now;
        for (let i = this.floating.length - 1; i >= 0; i--) {
            const f = this.floating[i]!, a = (now - f.born) / (f.paid ? 1300 : 900); if (a >= 1) { f.e.remove(); this.floating.splice(i, 1); continue; }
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

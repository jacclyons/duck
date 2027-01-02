import type { Booth } from "./booth.js";
import { type Item, ITEMS, itemOf, type Slot, SLOTS } from "./catalog.js";
import { el, note } from "./dom.js";
import { money, wallet } from "./wallet.js";

/** What the button says for something you have: to put it on, and to take it off. */
const VERBS: Record<Slot, readonly [string, string]> = { hat: ["Wear", "Take Off"], face: ["Wear", "Take Off"], neck: ["Wear", "Take Off"], back: ["Wear", "Take Off"], paint: ["Paint", "Wash Off"], trail: ["Turn On", "Turn Off"], burst: ["Turn On", "Turn Off"] };
/** What a shelf is for, while nothing on it is picked. */
const ABOUT: Record<Slot, string> = { hat: "Pick a hat to try it on", face: "Pick something to try it on", neck: "Pick something to try it on", back: "Pick something to try it on", paint: "Without paint, your color is the one your room gives you", trail: "A trail follows you when you move", burst: "A knockout goes off when you obliterate a duck" };

export const price = (n: number): HTMLElement => el("span", { class: "money", "aria-label": `${money(n)} DuckDollars` }, note(), money(n));

/** The shop's shelves, with the player's own duck to try everything on. */
export class Shop {
    private slot: Slot = "hat"; private picked: Item | undefined; private last: { item: Item; at: number } | undefined;
    private readonly cards = new Map<number, { e: HTMLButtonElement; say: HTMLElement; was: string }>(); private readonly tabs = new Map<Slot, HTMLButtonElement>();
    private readonly items = el("div", { class: "items" }); private readonly title = el("strong"); private readonly about = el("p"); private readonly buy = el("button", { class: "btn main", onclick: () => this.deal() }); private readonly purse = el("div", { class: "purse" });
    private readonly body: HTMLElement;
    constructor(private readonly booth: Booth, private readonly bought: () => void) {
        booth.canvas.setAttribute("role", "img"); booth.canvas.setAttribute("aria-label", "Your duck");
        for (const [slot, name] of SLOTS) this.tabs.set(slot, el("button", { class: "tab", type: "button", role: "tab", onclick: () => this.open(slot) }, name));
        this.body = el("div", { class: "shop" }, el("div", { class: "try" }, booth.canvas, el("div", { class: "deal", "aria-live": "polite" }, this.title, this.about), this.buy), el("div", { class: "shelves" }, el("div", { class: "tabs", role: "tablist" }, ...this.tabs.values()), this.items));
    }
    /** The balance for the card's header, and everything under it. */
    enter(seat: number): [HTMLElement, HTMLElement] { this.booth.seat = seat; requestAnimationFrame(() => { this.booth.start(); this.open(this.slot); }); return [this.purse, this.body]; }
    private open(slot: Slot) {
        this.slot = slot; this.picked = itemOf(wallet.worn[slot]); this.cards.clear();
        for (const [s, b] of this.tabs) b.setAttribute("aria-selected", String(s === slot));
        this.tabs.get(slot)!.scrollIntoView({ block: "nearest", inline: "nearest" });
        this.items.replaceChildren(...ITEMS.filter((i) => i.slot === slot).map((i) => { const say = el("span"), e = el("button", { class: "item", type: "button", onclick: () => this.pick(i) }, el("img", { src: this.booth.picture(i), alt: "", width: 200, height: 200 }), el("strong", {}, i.name), say); this.cards.set(i.id, { e, say, was: "" }); return e; }));
        this.items.scrollTop = 0; this.booth.show(slot); this.booth.again(); this.refresh();
    }
    private pick(i: Item) { this.picked = i; this.booth.show(i.slot); this.refresh(); }
    private deal() {
        const i = this.picked; if (!i || (this.last?.item === i && performance.now() - this.last.at < 600)) return; // the second click of a double one would take it off again
        if (!wallet.owns(i)) { if (wallet.buy(i)) { this.last = { item: i, at: performance.now() }; this.booth.cheer(); this.bought(); } } else { const on = wallet.worn[i.slot] === i.id; wallet.wear(i.slot, on ? 0 : i.id); if (on) this.picked = undefined; else this.booth.cheer(); }
        this.refresh();
    }
    /** Shows what changed: the money, what is owned, and what the duck has on. */
    refresh() {
        if (!this.body.isConnected) return;
        const i = this.picked, worn = wallet.worn; this.booth.look = { ...worn, ...(i ? { [i.slot]: i.id } : {}) }; this.purse.replaceChildren(price(wallet.dollars));
        for (const [id, c] of this.cards) {
            const item = itemOf(id)!, has = wallet.owns(item), on = worn[item.slot] === id, text = on ? "On" : has ? "Owned" : money(item.price);
            c.e.setAttribute("aria-pressed", String(i?.id === id)); c.e.classList.toggle("has", has); c.e.classList.toggle("poor", !has && item.price > wallet.dollars);
            if (c.was !== text) { c.was = text; c.say.replaceChildren(has ? text : price(item.price)); }
        }
        const has = !!i && wallet.owns(i), short = i && !has ? i.price - wallet.dollars : 0;
        this.title.textContent = i?.name ?? ""; this.title.hidden = !i; this.buy.hidden = !i; this.buy.disabled = short > 0;
        this.about.textContent = !i ? ABOUT[this.slot] : short > 0 ? `You need ${money(short)} more. Wreck buildings and obliterate ducks to earn it.` : has ? "Yours to keep" : "Trying it on";
        if (i) { const [on, off] = VERBS[i.slot]; this.buy.classList.toggle("main", !(has && worn[i.slot] === i.id)); this.buy.replaceChildren(...(has ? [worn[i.slot] === i.id ? off : on] : ["Buy for ", price(i.price)])); }
    }
}

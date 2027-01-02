import { BARE, type Item, itemOf, type Look, type Slot, SLOTS } from "./catalog.js";

/** A player's DuckDollars, what they bought, and what they wear. This browser keeps it, because nobody signs in. */
interface Kept { dollars: number; owned: number[]; worn: Look }
const KEY = "duck-wallet";
const fresh = (): Kept => ({ dollars: 0, owned: [], worn: { ...BARE } });

function read(): Kept | null {
    try {
        const text = localStorage.getItem(KEY); if (text === null) return fresh();
        const k = JSON.parse(text) as Partial<Kept>, owned = (Array.isArray(k.owned) ? k.owned : []).filter((id) => itemOf(id)), worn = { ...BARE };
        for (const [slot] of SLOTS) { const id = k.worn?.[slot] ?? 0; if (itemOf(id)?.slot === slot && owned.includes(id)) worn[slot] = id; }
        return { dollars: Number.isSafeInteger(k.dollars) && k.dollars! > 0 ? k.dollars! : 0, owned, worn };
    } catch { return null; }
}

class Wallet {
    private kept = read() ?? fresh();
    /** Called after every change, here or in another window of the game. */
    changed: () => void = () => {};
    constructor() { addEventListener("storage", (e) => { if (e.key === KEY || e.key === null) { this.kept = read() ?? this.kept; this.changed(); } }); }
    get dollars(): number { return this.kept.dollars; }
    get worn(): Readonly<Look> { return this.kept.worn; }
    owns(item: Item): boolean { return this.kept.owned.includes(item.id); }
    /** Starts from what is stored now, so that two open windows don't undo each other. */
    private change(edit: (k: Kept) => void) {
        const now = read() ?? this.kept; edit(now); this.kept = now;
        try { localStorage.setItem(KEY, JSON.stringify(now)); } catch { /* private windows may refuse, and then it lasts until the page closes */ }
        this.changed();
    }
    earn(amount: number) { this.change((k) => { k.dollars += amount; }); }
    /** Buys something and puts it on. False if there isn't enough money, or it's theirs already. */
    buy(item: Item): boolean {
        let done = false;
        this.change((k) => { if (k.owned.includes(item.id) || k.dollars < item.price) return; k.dollars -= item.price; k.owned.push(item.id); k.worn[item.slot] = item.id; done = true; });
        return done;
    }
    wear(slot: Slot, id: number) { this.change((k) => { if (id === 0 || k.owned.includes(id)) k.worn[slot] = id; }); }
}
export const wallet = new Wallet();
export const money = (n: number): string => n.toLocaleString("en-US");

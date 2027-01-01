import { saved } from "./settings.js";

/** A room anyone can join. */
export interface OpenRoom { code: string; name: string; map: number; players: number }
interface Answer { status: number; data: { id?: string; playerToken?: string; sessionToken?: string; lobbies?: { metadata?: Record<string, string> }[] } }

const KEY: string = import.meta.env.VITE_PURRNET_KEY || "", SITE = KEY ? "https://purrnet.dev" : location.origin, SAVED = "duck-player";
/** PurrNet keeps the list for a project. Without a project's key only `npm run dev` has one, of the rooms on this computer (tests/lobbies.ts). */
export const listing: boolean = KEY !== "" || import.meta.env.DEV;

/**
 * The list of open rooms, kept by PurrNet's lobby service (https://purrnet.dev/docs/services/backend/lobbies).
 * A listed room is a public lobby that holds the room's code. One player in the room keeps it, and it's gone when nobody does.
 */
export class RoomList {
    private session = ""; private device = ""; private lobby = ""; private token = ""; private code = ""; private told = "";
    private busy = false; private quietTill = 0; private makeAfter = 0;
    /** `build`: only players of the same build see each other's rooms, because nobody else could join them. */
    constructor(private readonly build: string) {
        try { const s = JSON.parse(localStorage.getItem(SAVED) ?? "{}") as { device?: string; session?: string }; this.device = s.device ?? ""; this.session = s.session ?? ""; } catch { /* starts as someone new */ }
        this.device ||= crypto.randomUUID();
    }

    private async ask(method: string, path: string, body?: object, last = false): Promise<Answer> {
        if (performance.now() < this.quietTill) return { status: 429, data: {} };
        const headers: Record<string, string> = { "X-Purr-Scope": import.meta.env.DEV ? "dev" : "production", "X-Purr-Lobby-Compatibility": this.build };
        if (KEY) headers.Authorization = `Bearer ${KEY}`;
        if (this.session) headers["X-Player-Session"] = this.session;
        if (this.token) headers["X-Player-Token"] = this.token;
        if (body) headers["Content-Type"] = "application/json";
        try {
            const r = await fetch(SITE + path, { method, headers, body: body ? JSON.stringify(body) : null, keepalive: last, signal: AbortSignal.timeout(8000) });
            if (r.status === 429) this.quietTill = performance.now() + Math.max(1, Number(r.headers.get("Retry-After")) || 5) * 1000;
            return { status: r.status, data: (await r.json().catch(() => ({}))) as Answer["data"] };
        } catch { return { status: 0, data: {} }; }
    }
    /** The service wants to know who asks. A random number in this browser is enough, so nobody has to sign in. */
    private async signIn(): Promise<boolean> {
        this.session = "";
        const r = await this.ask("POST", "/api/lobby/auth", { provider: "system-uuid", credentials: { deviceId: this.device } });
        this.session = r.data.sessionToken ?? "";
        if (this.session) try { localStorage.setItem(SAVED, JSON.stringify({ device: this.device, session: this.session })); } catch { /* private windows may refuse */ }
        return this.session !== "";
    }
    private async call(method: string, path: string, body?: object): Promise<Answer> {
        if (!this.session && !(await this.signIn())) return { status: 401, data: {} };
        const r = await this.ask(method, path, body);
        return r.status === 401 && (await this.signIn()) ? this.ask(method, path, body) : r;
    }

    /** The rooms with a free place first, or null when the list couldn't be read. Other players wrote it, so nothing in it is taken on trust. */
    async list(): Promise<OpenRoom[] | null> {
        const r = await this.call("GET", "/api/lobby"); if (r.status !== 200) return null;
        const rooms = new Map<string, OpenRoom>(), whole = (s: string | undefined, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.floor(Number(s)) || lo));
        for (const { metadata: m } of r.data.lobbies ?? []) {
            if (!m || !/^[A-HJ-NP-Z2-9]{6}$/.test(m.room ?? "") || rooms.has(m.room!)) continue;
            rooms.set(m.room!, { code: m.room!, name: String(m.name ?? "").trim().slice(0, 24) || "Ducktag", map: whole(m.map, 0, 2), players: whole(m.players, 1, 8) });
        }
        return [...rooms.values()].sort((a, b) => Number(a.players >= 8) - Number(b.players >= 8));
    }

    /** Keeps a room in the list, or with null takes this player's off it. It has to be called every few seconds: the service forgets a room after 30. */
    async keep(room: OpenRoom | null) {
        if (this.busy) return; this.busy = true;
        try {
            if (this.lobby && room?.code !== this.code) await this.drop();
            if (!room) return;
            const metadata = { room: room.code, name: room.name, map: String(room.map), players: String(room.players) }, text = JSON.stringify(metadata);
            if (!this.lobby) {
                if (performance.now() < this.makeAfter) return;
                const r = await this.call("POST", "/api/lobby", { name: room.name, maxPlayers: 8, visibility: "public", metadata });
                if (r.data.id && r.data.playerToken) { this.lobby = r.data.id; this.token = r.data.playerToken; this.code = room.code; this.told = text; } else this.makeAfter = performance.now() + 30000;
                return;
            }
            if (text !== this.told && (await this.call("PATCH", `/api/lobby/${this.lobby}/metadata`, { metadata })).status === 200) this.told = text;
            const { status } = await this.call("GET", `/api/lobby/${this.lobby}`);
            if (status === 403 || status === 404) this.forget(); // it ended, so the next call makes another
        } finally { this.busy = false; }
    }
    private forget() { this.lobby = this.token = this.code = this.told = ""; }
    /** Takes the room off the list at once. `last`: the page is closing. */
    async drop(last = false) { if (!this.lobby) return; const gone = this.ask("POST", `/api/lobby/${this.lobby}/leave`, undefined, last); this.forget(); await gone; }
}
/** Whether the player's next room goes in the list. */
export const wantsListing = (): boolean => listing && saved.listed;

// The part of PurrNet's lobby service that the room list uses, in memory, for `npm run dev` and the tests. It's only
// there without a project's key, and it only knows the rooms of this computer. Its rules are the ones in
// https://purrnet.dev/docs/services/backend/lobbies and .../lobbies/limits.
import type { Plugin } from "vite";

/** What is used of Node's request, whose types this project doesn't have. */
interface Asked { url?: string; method?: string; headers: Record<string, string | undefined>; on(event: string, then: (part?: unknown) => void): void }
interface Lobby { id: string; build: string; scope: string; visibility: string; metadata: Record<string, string>; host: string; token: string; seen: number }

export function lobbies(goneAfter = 30000): Plugin {
    const all = new Map<string, Lobby>(), sessions = new Map<string, string>(), id = () => crypto.randomUUID();
    return {
        name: "lobbies-on-this-computer", apply: "serve",
        configureServer(server) {
            server.middlewares.use("/api/lobby", (request, res) => {
                const req = request as unknown as Asked;
                const say = (status: number, data: object) => { res.statusCode = status; res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(data)); };
                const head = (name: string) => String(req.headers[name] ?? "");
                let text = ""; req.on("data", (part) => { text += String(part); });
                req.on("end", () => {
                    const body = JSON.parse(text || "{}") as { credentials?: { deviceId?: string }; visibility?: string; metadata?: Record<string, string> }, now = Date.now();
                    const [, name = "", act = ""] = (req.url ?? "/").split("?")[0]!.split("/"), did = `${req.method} ${name && name !== "auth" ? `ID${act && `/${act}`}` : name}`;
                    for (const l of all.values()) if (now - l.seen > goneAfter) all.delete(l.id);
                    if (did === "POST auth") { const device = body.credentials?.deviceId; if (!device) return say(400, { error: "Device id" }); const s = id(); sessions.set(s, device); return say(200, { sessionToken: s, playerId: device }); }
                    const player = sessions.get(head("x-player-session")); if (!player) return say(401, { error: "Sign in first", code: "invalid_player_session" });
                    if (did === "GET ") return say(200, { lobbies: [...all.values()].filter((l) => l.visibility === "public" && l.build === head("x-purr-lobby-compatibility") && l.scope === head("x-purr-scope")).map((l) => ({ id: l.id, playerCount: 1, metadata: l.metadata })) });
                    if (did === "POST ") {
                        for (const l of all.values()) if (l.host === player) all.delete(l.id); // a player is in one lobby at a time
                        const l: Lobby = { id: id(), build: head("x-purr-lobby-compatibility"), scope: head("x-purr-scope"), visibility: body.visibility ?? "private", metadata: body.metadata ?? {}, host: player, token: id(), seen: now };
                        all.set(l.id, l); return say(200, { id: l.id, playerToken: l.token });
                    }
                    const l = all.get(name); if (!l) return say(404, { error: "Lobby not found" });
                    if (l.token !== head("x-player-token")) return say(403, { error: "Invalid or missing player token" });
                    if (did === "GET ID") { l.seen = now; return say(200, { metadata: l.metadata }); }
                    if (did === "PATCH ID/metadata") { Object.assign(l.metadata, body.metadata); return say(200, { success: true }); }
                    if (did === "POST ID/leave") { all.delete(l.id); return say(200, { success: true }); }
                    return say(404, { error: "Not found" });
                });
            });
        },
    };
}

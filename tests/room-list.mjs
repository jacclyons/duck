// The list of open rooms, through the real menus with three players: it shows a room, joins it with a click, keeps it when its first player goes, and leaves out the ones that aren't for everyone.
import { launch, serve, wait } from "./lib.mjs";
const errors = [], results = [], server = await serve(4193), browsers = await Promise.all([launch(), launch(), launch()]), SHOTS = process.env.SHOTS;
const check = (n, ok, v) => results.push(`${ok ? "ok  " : "FAIL"} ${n}: ${JSON.stringify(v)}`);
try {
    const [a, b, c] = await Promise.all(browsers.map(async (x, i) => { const p = await x.newPage({ viewport: { width: 1280, height: 800 } }); p.on("pageerror", (e) => errors.push(`${"abc"[i]}: ${e.message}`)); await p.goto(server.url); await p.waitForSelector("#name"); await p.fill("#name", ["<b>Ann</b>", "Bob", "Cat"][i]); await p.press("#name", "Enter"); return p; }));
    const rows = (p) => p.evaluate(() => [...document.querySelectorAll(".room")].map((r) => [r.querySelector("strong").textContent, r.querySelector("span").textContent, r.querySelector("b").textContent, r.disabled].join("|")));
    const until = async (p, want, ms = 12000) => { const t = Date.now(); let r; do { r = await rows(p); if (want(r)) break; await wait(150); } while (Date.now() - t < ms); return r; };
    const openRoom = async (p, map) => { await p.click("text=New Game"); await p.click(`text=${map}`); await p.click("text=Open a Room"); await p.waitForSelector("p.code", { timeout: 20000 }); return p.textContent("p.code"); };
    await b.click("text=Join"); await b.waitForFunction(() => document.querySelector(".none")?.textContent === "No open rooms right now"); check("says when there are none", true, (await rows(b)).length);
    if (SHOTS) await b.screenshot({ path: `${SHOTS}/rooms-none.jpg`, type: "jpeg", quality: 85 });
    const code = await openRoom(a, "Mount Waddle"); let r = await until(b, (x) => x.length === 1); check("shows an open room", r.join() === "<b>Ann</b>'s room|Mount Waddle|1/8|false", r);
    await b.click(".room"); await b.waitForFunction(() => document.querySelector("#menu").hidden, null, { timeout: 20000 }); await wait(600);
    check("a click joins it", (await b.textContent("#room-code")) === code && (await b.evaluate(() => document.querySelector("#game").dataset.map)) === "2", await b.textContent("#room-code"));
    await c.click("text=Join"); r = await until(c, (x) => x[0]?.includes("2/8")); check("counts both players", r.join() === "<b>Ann</b>'s room|Mount Waddle|2/8|false", r);
    // The one who opened it goes, and the other keeps it in the list
    await a.click("button.main"); await wait(300); await a.evaluate(() => document.exitPointerLock()); await a.waitForSelector("text=Return to Menu"); await a.click("text=Return to Menu");
    r = await until(c, (x) => x[0]?.startsWith("Bob")); check("the next player keeps it there", r.join() === "Bob's room|Mount Waddle|1/8|false", r);
    await b.close(); r = await until(c, (x) => x.length === 0); check("it goes when the last one closes the page", r.length === 0, r);
    // A room that isn't for everyone
    await a.click("text=New Game"); await a.waitForSelector(".open"); if (SHOTS) { await wait(1200); await a.screenshot({ path: `${SHOTS}/rooms-new.jpg`, type: "jpeg", quality: 85 }); } await a.click(".open"); await a.click("text=Open a Room"); await a.waitForSelector("p.code", { timeout: 20000 }); await wait(5500);
    check("a room can stay out of it", (await rows(c)).length === 0, await rows(c));
    // What others write in the list: a full room, one that has closed, and nonsense
    await c.evaluate(async () => {
        const list = performance.getEntriesByType("resource").some((e) => e.name.endsWith("/api/lobby")), { game } = await import("/src/game/game.js");
        for (const [i, m] of [{ room: "FULLAA", name: "Dot", map: "1", players: "8" }, { room: "ZZZZZZ", name: "Eve", map: "0", players: "3" }, { room: "<i>", name: "x", map: "0", players: "1" }, { room: "NNNNNN", name: "", map: "99", players: "-4" }].entries()) {
            const h = { "X-Purr-Scope": "dev", "X-Purr-Lobby-Compatibility": i === 9 ? "" : game.simulation.slice(0, 32) }, s = await (await fetch("/api/lobby/auth", { method: "POST", headers: h, body: JSON.stringify({ credentials: { deviceId: `test-${i}` } }) })).json();
            await fetch("/api/lobby", { method: "POST", headers: { ...h, "X-Player-Session": s.sessionToken }, body: JSON.stringify({ visibility: "public", metadata: m }) });
        } return list;
    });
    r = await until(c, (x) => x.length === 3); check("full rooms come last and can't be picked, nonsense is left out", r.join() === "Eve's room|Duck City|3/8|false,Ducktag's room|Mount Waddle|1/8|false,Dot's room|Sunset Keys|Full|true", r);
    if (SHOTS) await c.screenshot({ path: `${SHOTS}/rooms.jpg`, type: "jpeg", quality: 85 });
    await c.click(".room"); await c.waitForSelector(".why:not([hidden])", { timeout: 20000 }); check("says when a room has closed", (await c.textContent(".why")) === "That room has closed.", await c.textContent(".why"));
    if (SHOTS) { await until(c, (x) => x.length === 3); await c.setViewportSize({ width: 420, height: 800 }); await wait(500); await c.screenshot({ path: `${SHOTS}/rooms-small.jpg`, type: "jpeg", quality: 85 }); }
} catch (e) { results.push("FAIL stopped: " + e.message.split("\n")[0]); } finally { console.log(results.join("\n")); if (errors.length) console.log([...new Set(errors)].slice(0, 4).join("\n").slice(0, 1500)); await Promise.all(browsers.map((x) => x.close())); await server.close(); process.exit(results.some((r) => r.startsWith("FAIL")) || errors.length ? 1 : 0); }

// DuckDollars and the shop: what pays and what doesn't, buying, what the browser keeps, and what other players see. The parts run side by side, each in its own browser.
import { launch, open, serve, wait } from "./lib.mjs";
const errors = [], results = [], server = await serve(4202), small = { width: 480, height: 300 }, only = process.argv[2];
const check = (n, ok, v) => results.push(`${ok ? "ok  " : "FAIL"} ${n}: ${JSON.stringify(v)}`);
async function part(name, run) { if (only && only !== name) return; const all = []; try { await run(async () => { const b = await launch(); all.push(b); return b; }); } catch (e) { check(name + " stopped", false, e.message.split("\n")[0].slice(0, 300)); } finally { await Promise.all(all.map((b) => b.close())); } }
/** Opens the match, and writes down every payment and every hit that the match confirms. */
async function enter(b, more = "", name = "page") {
    const p = await open(b, `${server.url}?test${more}`, errors, name, small);
    await p.evaluate(async () => {
        Object.defineProperty(window.input, "locked", { get: () => true }); window.input.enabled = true;
        const { hooks } = await import("/src/match/hooks.ts"), { paid, bonk } = hooks; window.pays = []; window.hits = [];
        hooks.paid = (to, amount, at) => { window.pays.push([to, amount]); paid(to, amount, at); }; hooks.bonk = (...a) => { window.hits.push({ by: a[0], victim: a[1], ko: a[4] }); bonk(...a); };
    }); await wait(500); return p;
}
const purse = (p) => p.evaluate(async () => (await import("/src/page/wallet.ts")).wallet.dollars), mine = (p) => p.evaluate(() => window.mine());
/** Gives money and buys things, as the shop does. */
const dress = (p, ids) => p.evaluate(async (ids) => { const { wallet } = await import("/src/page/wallet.ts"), { itemOf } = await import("/src/page/catalog.ts"); for (const id of ids) { wallet.earn(itemOf(id).price); wallet.buy(itemOf(id)); } return wallet.dollars; }, ids);
/** What is broken, and what still stands in the ground. */
const world = (p) => p.evaluate(() => ({ cells: window.buildings().reduce((n, b) => n + b.broken.reduce((m, w) => { for (let v = w >>> 0; v; v &= v - 1) m++; return m; }, 0), 0), rooted: window.props().filter((q) => q.rooted).length }));
/** Throws a thing at a point from where the player stands. */
async function throwAt(p, kind, at, ms) { await p.evaluate((k) => window.give(k), kind); await wait(450); await p.evaluate((a) => window.face(...a), at); await p.mouse.down(); await wait(ms); await p.evaluate((a) => window.face(...a), at); await wait(40); await p.mouse.up(); }
/** Throws at a duck from nearby until it is hit, hard enough to obliterate it or not. */
const tries = [];
async function hit(p, victim, hard, ready = async () => {}, off = hard ? 11 : 7) {
    for (let i = 0; i < 8; i++) {
        await ready();
        await p.evaluate(() => { window.pays.length = window.hits.length = 0; }); await p.evaluate(({ victim, off }) => { const d = window.ducks().find((x) => x.id === victim); window.warp(d.at[0] + off, d.at[1] + 0.5, d.at[2]); }, { victim, off }); await wait(300);
        await p.evaluate(() => window.give(1)); await wait(450); await p.mouse.down(); await wait(hard ? 1500 : 30);
        await p.evaluate((v) => { const d = window.ducks().find((x) => x.id === v), m = window.mine(), t = Math.hypot(d.at[0] - m.at[0], d.at[2] - m.at[2]) / 80; window.face(d.at[0] + d.pre[0] * t, d.at[1], d.at[2] + d.pre[2] * t); }, victim); await wait(40); await p.mouse.up(); await wait(1100);
        const h = (await p.evaluate(() => window.hits)).filter((x) => x.victim === victim); tries.push(h.map((x) => x.ko ? "ko" : "bonk").join("+") || "miss"); if (h.length && h.every((x) => x.ko === hard)) return h.length;
    }
    return 0;
}
/** Throws a crate from the ground so that it arrives where the blimp or a balloon will be. */
async function shoot(p, which, off = 50) {
    await p.evaluate(({ which, off }) => { const c = window.crafts()[which], a = Math.atan2(c.at[0], c.at[2]) + Math.PI; window.warp(c.at[0] + Math.sin(a) * off, 1.5, c.at[2] + Math.cos(a) * off); window.input.yaw = a; window.input.pitch = 0; }, { which, off });
    await wait(500); await p.evaluate(() => window.give(1)); await wait(700); await p.mouse.down(); await wait(1650);
    await p.evaluate((which) => {
        const c = window.crafts()[which], h = window.props().find((q) => q.holder === window.mine().id); let t = 1, d = [0, 0, 0];
        for (let i = 0; i < 20; i++) { d = [0, 1, 2].map((k) => c.at[k] + c.speed[k] * (t + 0.05) - h.at[k]); d[1] += 16 * t * t; t = Math.hypot(...d) / 85; }
        const l = Math.hypot(...d); window.face(...h.at.map((n, k) => n + d[k] / l * 200));
    }, which); await wait(60); await p.mouse.up();
}
async function sameWorld(pages) {
    const last = Math.max(...await Promise.all(pages.map((p) => p.evaluate(() => window.sim.travel.last)))) + 1;
    await Promise.all(pages.map((p) => p.waitForFunction((t) => window.sim.travel.last > t + 45, last, { timeout: 10000 })));
    return Promise.all(pages.map((p) => p.evaluate(async (t) => { window.sim.pause(); window.sim.showTick(t); let hash = "", shown = 0; for (let i = 0; i < 300; i++) { await new Promise((r) => requestAnimationFrame(r)); hash = window.sim.travel.hash; shown = window.sim.travel.shown; if (shown === t && /[1-9a-f]/.test(hash)) break; } window.sim.resume(); return `${shown}:${hash}`; }, last)));
}
await Promise.all([
    part("buying", async (browser) => {
        const c = await (await browser()).newContext({ viewport: { width: 1280, height: 720 } }), p = await c.newPage(); p.on("pageerror", (e) => errors.push(`buying: ${e.message}`));
        const has = () => p.evaluate(() => JSON.parse(localStorage.getItem("duck-wallet"))), at = (n) => p.click(`.item >> text="${n}"`), button = () => p.textContent(".try .btn"), money = () => p.textContent(".purse");
        await p.goto(server.url); await p.waitForSelector(".tile.tall", { timeout: 20000 }); check("everyone starts with nothing", (await p.textContent(".tile.tall .money")) === "0", await p.textContent(".tile.tall .money"));
        await p.evaluate(() => localStorage.setItem("duck-wallet", "{not json")); await p.reload(); await p.waitForSelector(".tile.tall", { timeout: 20000 }); check("a spoiled wallet doesn't stop the game", true, await p.textContent(".tile.tall .money"));
        await p.evaluate(() => localStorage.setItem("duck-wallet", JSON.stringify({ dollars: 700, owned: [], worn: { hat: 14 } }))); await p.reload(); await p.waitForSelector(".tile.tall", { timeout: 20000 }); await p.click(".tile.tall"); await p.waitForSelector(".item");
        check("nobody wears what they don't own", await p.isHidden(".try .btn"), await p.textContent(".deal"));
        const shelves = {}; for (const t of await p.$$eval(".tab", (l) => l.map((e) => e.textContent))) { await p.click(`.tab >> text="${t}"`); const pics = await p.$$eval(".item img", async (l) => { const s = []; for (const e of l) { await e.decode(); s.push(e.src); } return s; }); shelves[t] = [pics.length, new Set(pics).size]; } check("every item has its own picture", Object.keys(shelves).length === 7 && Object.values(shelves).every(([n, different]) => n > 4 && n === different), shelves);
        await p.click('.tab >> text="Hats"'); await at("Crown"); check("too dear: it says how much is missing", await p.isDisabled(".try .btn") && /You need 9,300 more/.test(await p.textContent(".deal")), await p.textContent(".deal"));
        await at("Party Hat"); const ask = await button(); await p.click(".try .btn"); let k = await has(); check("buying takes the money and puts it on", ask === "Buy for 200" && k.dollars === 500 && k.worn.hat === 1 && (await money()) === "500", { ask, ...k });
        await at("Ball Cap"); k = await has(); check("trying on isn't buying", k.worn.hat === 1 && k.dollars === 500, k.worn.hat); await p.dblclick(".try .btn"); k = await has(); check("a double click buys once, and leaves it on", k.dollars === 150 && k.owned.join() === "1,4" && k.worn.hat === 4, k); await wait(650);
        await at("Party Hat"); check("what is owned can be worn again", (await button()) === "Wear", await button()); await p.click(".try .btn"); const on = await has(); await p.click(".try .btn"); k = await has(); check("and taken off", on.worn.hat === 1 && k.worn.hat === 0 && k.dollars === 150, [on.worn.hat, k.worn.hat]); await at("Ball Cap"); await p.click(".try .btn"); 
        // A second window of the same browser
        const q = await c.newPage(); await q.goto(server.url); await q.waitForSelector(".tile.tall", { timeout: 20000 }); await q.evaluate(async () => (await import("/src/page/wallet.ts")).wallet.earn(1000)); await wait(300); check("another window's money shows here", (await money()) === "1,150", await money());
        await p.click('.tab >> text="Faces"'); await at("Sunglasses"); await p.click(".try .btn"); await q.evaluate(async () => (await import("/src/page/wallet.ts")).wallet.earn(50)); k = await has(); check("and neither undoes the other", k.dollars === 800 && k.owned.join() === "1,4,23", k); await q.close();
        await p.reload(); await p.waitForSelector(".tile.tall", { timeout: 20000 }); k = await has(); check("the browser keeps it all", k.dollars === 800 && k.worn.hat === 4 && k.worn.face === 23 && (await p.textContent(".tile.tall .money")) === "800", k.worn);
        await p.click("text=Play Offline"); await p.click("button.main"); await p.waitForSelector("#hud:not([hidden])"); await wait(1200); check("the money is on the screen while playing", (await p.textContent("#wallet")) === "800", await p.textContent("#wallet"));
        await p.evaluate(() => document.exitPointerLock()); await p.waitForSelector("text=Paused", { timeout: 5000 }); await p.click('.btn >> text="Shop"'); await p.waitForSelector(".item"); check("the pause menu has the shop too", await p.isVisible(".item"), true); await p.click(".back"); check("and it leads back", await p.isVisible("text=Paused"), true);
    }),
    part("wrecking", async (browser) => {
        const p = await enter(await browser()), before = await world(p), list = (await p.evaluate(() => window.buildings())).filter((b) => b.n[1] >= 5).sort((a, b) => Math.hypot(a.at[0], a.at[2]) - Math.hypot(b.at[0], b.at[2])), b = list[0], front = b.at[2] + b.n[2] * 1.5;
        for (let i = 0; i < 9; i++) { const x = b.at[0] + ((i % 5) - 2) * 3; await p.evaluate(([x, z]) => window.warp(x, 1.25, z), [b.at[0], front + 12]); await wait(150); await throwAt(p, 11, [x, 2, front], 1500); await wait(500); }
        await wait(5000); const after = await world(p), got = await p.evaluate(() => window.pays), kos = (await p.evaluate(() => window.hits)).filter((h) => h.ko).length, sum = got.reduce((n, [, a]) => n + a, 0), cells = after.cells - before.cells, roots = before.rooted - after.rooted, npc = got.filter(([, a]) => a === 25).length;
        // A tree that somebody else's rubble tears loose pays too, so what is left over has to be a few trees and ducks
        const rest = sum - cells; check("every broken cell pays one DuckDollar", cells > 60 && rest >= 0 && rest <= roots * 5 + kos * 25, { cells, paid: sum, trees: roots, ducks: kos, payments: got.length, biggest: Math.max(...got.map(([, a]) => a)), npc });
        check("all of it reaches the wallet", (await purse(p)) === sum, await purse(p)); await wait(1500); check("and the counter", (await p.textContent("#wallet")) === sum.toLocaleString("en-US"), await p.textContent("#wallet"));
    }),
    part("ducks", async (browser) => {
        const p = await enter(await browser()), far = async () => (await p.evaluate(() => window.ducks().filter((d) => d.npc && !d.swimming && Math.abs(d.at[1] - 1) < 1.5).sort((a, b) => Math.hypot(a.at[0], a.at[2] - 20) - Math.hypot(b.at[0], b.at[2] - 20))))[0].id;
        let n = await hit(p, await far(), true), pays = await p.evaluate(() => window.pays.map(([, a]) => a)); check("obliterating a duck of the city pays 25", n > 0 && pays.filter((a) => a === 25).length === 1, { hits: n, pays });
        n = await hit(p, await far(), false); pays = await p.evaluate(() => window.pays.map(([, a]) => a)); check("a bonk pays nothing", n > 0 && !pays.includes(25), { hits: n, pays });
        // A tree that is pulled out by hand
        await p.evaluate(() => { window.pays.length = 0; }); const tree = (await p.evaluate(() => window.props())).filter((q) => q.rooted && q.kind === 5 || q.rooted && q.size[1] > 3).sort((a, b) => Math.hypot(a.at[0], a.at[2] - 20) - Math.hypot(b.at[0], b.at[2] - 20))[0];
        await p.evaluate(([x, y, z]) => window.warp(x, 1.25, z + 6), tree.at); await wait(500); await p.evaluate((a) => window.face(a[0], 2, a[2]), tree.at); await wait(200); await p.keyboard.press("KeyE"); await wait(900); const held = (await mine(p)).hold, none = await p.evaluate(() => window.pays.length); check("pulling up a tree by hand pays nothing", held && none === 0, { held, none });
    }),
    part("aircraft", async (browser) => {
        const p = await enter(await browser()), got = {};
        for (const [which, amount] of [[0, 300], [1, 150]]) { for (let i = 0; i < 4 && !await p.evaluate((w) => window.crafts()[w].litAt > 0, which); i++) { await shoot(p, which); await wait(1500); } await wait(800); got[amount] = (await p.evaluate(() => window.pays)).filter(([, a]) => a === amount).length; }
        check("the blimp pays 300 and a balloon 150, once each", got[300] === 1 && got[150] === 1, got);
    }),
    part("together", async (browser) => {
        const a = await enter(await browser(), "&host", "first"); await a.waitForFunction(() => window.sim.status.room, null, { timeout: 15000 }); const code = await a.evaluate(() => window.sim.status.room), b = await enter(await browser(), `&join=${code}`, "second");
        await dress(a, [14, 23, 45, 66, 92, 105, 123]); await dress(b, [8, 22, 63]); await wait(1200); const worn = (p) => p.evaluate(() => window.ducks().filter((d) => !d.npc).sort((x, y) => x.seat - y.seat).map((d) => d.worn.join())), want = ["14,23,45,66,92,105,123", "8,22,0,63,0,0,0"].join("|");
        check("both see what the other wears", [await worn(a), await worn(b)].every((w) => w.join("|") === want), await worn(b));
        const late = await enter(await browser(), `&join=${code}`, "third"); await wait(800); check("so does somebody who joins later", (await worn(late)).slice(0, 2).join("|") === want, await worn(late));
        const ida = (await mine(a)).id, idb = (await mine(b)).id, was = [await purse(a), await purse(b), await purse(late)]; const stand = async () => { await b.waitForFunction(() => window.mine().state === 0, null, { timeout: 8000 }).catch(() => {}); await b.evaluate(() => window.warp(-5, 1.25, 19)); await wait(500); }; // in the open street, with nothing between the two
        const before = tries.length, n = await hit(a, idb, true, stand); await wait(600); const told = (await a.evaluate(() => window.pays)).filter(([, x]) => x === 100), now = [await purse(a), await purse(b), await purse(late)];
        check("obliterating a player pays 100, once, and only the one who did it", n > 0 && told.length === 1 && told[0][0] === ida && now[0] - was[0] >= 100 && now[1] === was[1] && now[2] === was[2], { tries: tries.slice(before), told, was, now });
        // A changed page can send any number. Nobody else may notice
        await b.evaluate(async () => { const { Duck } = await import("/src/match/duck.ts"); window.sim.entities(Duck).find((d) => d.isOwner && !d.npc).wear(999999, -7, 14, 2000000000, 124, -1, 80); }); await wait(250); check("wrong item numbers harm nobody", (await worn(a)).length === 3, await worn(a)); await wait(700);
        const hashes = await sameWorld([a, b, late]); check("all three have the same match", new Set(hashes).size === 1 && /[1-9a-f]/.test(hashes[0].split(":")[1]), hashes);
    }),
]);
console.log(results.join("\n")); if (errors.length) console.log("FAIL page errors:", [...new Set(errors)].slice(0, 4).join("\n").slice(0, 1500)); await server.close(); process.exit(results.some((r) => r.startsWith("FAIL")) || errors.length ? 1 : 0);

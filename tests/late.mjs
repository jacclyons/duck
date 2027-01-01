// Someone who joins after a wall was broken walks through the hole. A ninth player is told the game is full. The engine's desync check stays quiet.
import { key, launch, open, serve, wait } from "./lib.mjs";
const errors = [], results = [], server = await serve(4189 + 10);
const check = (n, ok, v) => results.push(`${ok ? "ok  " : "FAIL"} ${n}: ${JSON.stringify(v)}`);
const ready = (p) => p.evaluate(() => { Object.defineProperty(window.input, "locked", { get: () => true }); window.input.enabled = true; window.free.blind = true; });
const small = { width: 320, height: 180 };
async function part(name, run) { const browsers = []; try { await run(async () => { const b = await launch(); browsers.push(b); return b; }); } catch (e) { check(name + " stopped", false, e.message.split("\n")[0].slice(0, 300)); } finally { await Promise.all(browsers.map((b) => b.close())); } }
const host = async (b, more = "") => { const p = await open(b, server.url + "?test&host" + more, errors, "host", small); await ready(p); await p.waitForFunction(() => window.sim.status.room, null, { timeout: 15000 }); return [p, await p.evaluate(() => window.sim.status.room)]; };
async function smash(p, b, off = 0) {
    const front = b.at[2] + b.n[2] * 1.5; await p.evaluate(([x, z]) => window.warp(x, 1.25, z), [b.at[0], front + 12]); await wait(200);
    await p.evaluate(([x, y, z]) => window.face(x, y, z), [b.at[0] + off, 2, front]); await p.evaluate(() => window.give(11)); await wait(600); await p.mouse.down(); await wait(1700); await p.mouse.up(); await wait(1200);
}
await Promise.all([
    part("hole", async (browser) => {
        const [a, code] = await host(await browser()), b = (await a.evaluate(() => window.buildings())).find((x) => x.style === 0 && x.at[2] < -70 && x.at[2] > -95), front = b.at[2] + b.n[2] * 1.5;
        const into = async (p, x) => { await p.evaluate(([x, z]) => window.warp(x, 1.25, z), [x, front + 3]); await wait(300); await p.evaluate(([x, z]) => window.face(x, 1.9, z), [x, front - 6]); await key(p, "w", 900); return +(front - (await p.evaluate(() => window.mine().at[2]))).toFixed(1); };
        const whole = await into(a, b.at[0]); check("an unbroken wall stops a duck", whole < 0.5, { metersIn: whole });
        const state = () => a.evaluate((id) => window.buildings().find((x) => x.at.join() === id), b.at.join()); let now = await state();
        for (let i = 0; i < 3 && !now.broken.length; i++) { await smash(a, b); await wait(1500); now = await state(); }
        const gone = (x) => { const i = x + now.n[0] * (now.n[2] - 1); return now.broken.length > 0 && ((now.broken[i >> 5] >> (i & 31)) & 1) === 1; };
        const open0 = [...Array(now.n[0]).keys()].filter(gone), x = open0[Math.floor(open0.length / 2)]; check("the throw opens the ground floor", open0.length > 0, open0);
        const late = await open(await browser(), `${server.url}?test&join=${code}`, errors, "late", small); await late.waitForFunction(() => window.ducks().filter((d) => !d.npc).length === 2, null, { timeout: 20000 }); await ready(late);
        const inside = await into(late, b.at[0] + (x + 0.5 - now.n[0] / 2) * 3); check("a late joiner walks through the hole", inside > 1, { metersIn: inside });
    }),
    part("desync", async (browser) => {
        const [a, code] = await host(await browser(), "&desync"), b = await open(await browser(), `${server.url}?test&desync&join=${code}`, errors, "guest", small); await ready(b);
        const list = (await a.evaluate(() => window.buildings())).filter((x) => x.n[1] >= 5).sort((p, q) => Math.hypot(p.at[0], p.at[2]) - Math.hypot(q.at[0], q.at[2])), from = errors.length;
        for (let i = 0; i < 4; i++) await Promise.all([smash(a, list[i % 2], (i - 1.5) * 2), smash(b, list[2 + (i % 2)], (i - 1.5) * 2)]);
        const said = errors.slice(from).filter((e) => /desync|differ|PWB|twice/i.test(e)); check("every tick comes out the same when it runs twice", said.length === 0, said[0]?.slice(0, 300) ?? "nothing reported");
        check("there was something to check", (await a.evaluate(() => window.buildings().reduce((n, x) => n + x.broken.length, 0))) > 0, await a.evaluate(() => window.counts()));
    }),
]);
// Nine pages at once slow everything else down, so they come after
await part("full", async (browser) => {
        const one = await browser(), two = await browser(), [a, code] = await host(one);
        await Promise.all(Array.from({ length: 7 }, async (_, i) => { const p = await open(i % 2 ? one : two, `${server.url}?test&join=${code}`, errors, "p" + i, small); await ready(p); }));
        await a.waitForFunction(() => window.ducks().filter((d) => !d.npc).length === 8, null, { timeout: 25000 }); check("eight fit", true, 8);
        const ninth = await two.newPage(); await ninth.goto(`${server.url}?test&join=${code}`);
        if (process.env.RAW) { for (const c of [code, "ZZZZZZ"]) { await ninth.goto(`${server.url}?test&join=${c}`); const log = []; for (let i = 0; i < 60; i++) { const s = await ninth.evaluate(() => { const s = window.sim?.status; return s && [s.state, s.reason, s.message].join(" / "); }).catch(() => null); if (s && log.at(-1) !== s) log.push(s); await wait(150); } console.log(c === code ? "full room:" : "no such room:", log); } }
        await ninth.goto(`${server.url}?join=${code}`); await ninth.waitForSelector(".why", { timeout: 25000 }); const said = await ninth.textContent(".why"); check("the ninth is told why", /full/.test(said), said);
    });
console.log(results.join("\n")); const real = errors.filter((e) => /PurrError|RuntimeError|desync/i.test(e)); if (real.length) console.log([...new Set(real)].slice(0, 2).join("\n").slice(0, 900)); await server.close();

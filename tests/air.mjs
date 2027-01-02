// The blimp and the balloons: they fly clear of everything, carry whoever stands on them, catch fire when something thrown hits them, and crash, the same for every player. The parts run side by side, each in its own browser.
import { launch, open, serve, STAND, wait } from "./lib.mjs";
const errors = [], results = [], server = await serve(4201), small = { width: 480, height: 300 };
const check = (n, ok, v) => results.push(`${ok ? "ok  " : "FAIL"} ${n}: ${JSON.stringify(v)}`), round = (l) => l.map((n) => +n.toFixed(1));
const crafts = (p) => p.evaluate(() => window.crafts()), mine = (p) => p.evaluate(() => window.mine());
async function enter(b, more = "", name = "page") { const p = await open(b, `${server.url}?test${more}`, errors, name, small); await p.evaluate(() => { Object.defineProperty(window.input, "locked", { get: () => true }); window.input.enabled = true; }); await wait(600); return p; }
async function part(name, run) { const all = []; try { await run(async () => { const b = await launch(); all.push(b); return b; }); } catch (e) { check(name + " stopped", false, e.message.split("\n")[0].slice(0, 300)); } finally { await Promise.all(all.map((b) => b.close())); } }
/** Stands on the ground a way off from one of them, and throws a crate so that it arrives where the craft will be. */
async function shoot(p, which, off = 50) {
    await p.evaluate(({ which, off }) => { const c = window.crafts()[which], a = Math.atan2(c.at[0], c.at[2]) + Math.PI; window.warp(c.at[0] + Math.sin(a) * off, 1.5, c.at[2] + Math.cos(a) * off); window.input.yaw = a; window.input.pitch = 0; }, { which, off });
    await wait(500); await p.evaluate(() => window.give(1)); await wait(700); await p.mouse.down(); await wait(1650);
    await p.evaluate((which) => { // the throw goes to a point 200 m off, and then falls
        const c = window.crafts()[which], h = window.props().find((q) => q.holder === window.mine().id); let t = 1, d = [0, 0, 0];
        for (let i = 0; i < 20; i++) { d = [0, 1, 2].map((k) => c.at[k] + c.speed[k] * (t + 0.05) - h.at[k]); d[1] += 16 * t * t; t = Math.hypot(...d) / 85; }
        const l = Math.hypot(...d); window.face(...h.at.map((n, k) => n + d[k] / l * 200));
    }, which); await wait(60); await p.mouse.up();
}
/** Throws this player's own duck into one of them from beside it. */
const ram = (p, which) => p.evaluate((w) => { const c = window.crafts()[w]; window.warp(c.at[0], c.at[1] + 1, c.at[2] + 16); setTimeout(() => window.toss(0, 6, -50), 60); }, which);
/** Waits for one to burn and crash, and says how it went. */
async function fate(p, which) {
    if (!await p.waitForFunction((w) => window.crafts()[w].litAt > 0, which, { timeout: 5000 }).then(() => true, () => false)) return { lit: false };
    const t = Date.now(), path = []; while (Date.now() - t < 21000) { const c = (await crafts(p))[which]; if (c.gone) break; path.push(c.at[1]); await wait(80); }
    return { lit: true, secs: +((Date.now() - t) / 1000).toFixed(1), from: +path[0].toFixed(1), to: +path.at(-1).toFixed(1), falls: path.every((y, i) => i === 0 || y <= path[i - 1] + 0.05) };
}
async function sameWorld(pages) {
    const last = Math.max(...await Promise.all(pages.map((p) => p.evaluate(() => window.sim.travel.last)))) + 1;
    await Promise.all(pages.map((p) => p.waitForFunction((t) => window.sim.travel.last > t + 45, last, { timeout: 10000 })));
    return Promise.all(pages.map((p) => p.evaluate(async (t) => { window.sim.pause(); window.sim.showTick(t); let hash = "", shown = 0; for (let i = 0; i < 300; i++) { await new Promise((r) => requestAnimationFrame(r)); hash = window.sim.travel.hash; shown = window.sim.travel.shown; if (shown === t && /[1-9a-f]/.test(hash)) break; } window.sim.resume(); return `${shown}:${hash}`; }, last)));
}
await Promise.all([
    part("riding", async (browser) => {
        const p = await enter(await browser()), before = await crafts(p); await wait(3000); const after = await crafts(p), went = before.map((c, i) => Math.hypot(...c.at.map((n, k) => n - after[i].at[k])));
        check("they move by themselves", went.every((d) => d > 0.6 && d < 20), round(went));
        const rel = async () => { const [m, c] = [await mine(p), (await crafts(p))[0]]; return [Math.hypot(m.at[0] - c.at[0], m.at[2] - c.at[2]), m.at[1] - c.at[1], +m.grounded]; };
        await p.evaluate(() => { const c = window.crafts()[0]; window.warp(c.at[0], c.at[1] + 7, c.at[2]); }); await wait(1500); const r0 = await rel(); await wait(5000); const r1 = await rel();
        check("a duck rides the blimp", r0[2] === 1 && r1[2] === 1 && Math.abs(r1[0] - r0[0]) < 0.8 && r1[1] > 4, [round(r0), round(r1)]); check("and the blimp doesn't mind", (await crafts(p))[0].litAt === 0, true);
        await p.evaluate(() => { const c = window.crafts()[1]; window.warp(c.at[0], c.at[1] - 8.4, c.at[2]); }); await wait(2000);
        const m = await mine(p), c = (await crafts(p))[1]; check("a duck fits in a basket", m.grounded && Math.abs(m.at[1] - STAND - (c.at[1] - 9.82)) < 0.2, round([m.at[1], c.at[1]]));
    }),
    part("throws", async (browser) => {
        const p = await enter(await browser());
        for (const [which, name] of [[0, "the blimp"], [1, "a balloon"]]) {
            let end = { lit: false }, n = 0; await p.evaluate(() => window.takeTimes()); while (!end.lit && n++ < 4) { await shoot(p, which); end = await fate(p, which); }
            const slow = Math.max(...await p.evaluate(() => window.takeTimes()));
            check(`a thrown crate brings down ${name}`, end.lit && end.secs > 2 && end.secs < 12 && end.falls && end.to < end.from - 10, { ...end, throws: n, slowestFrameMs: +slow.toFixed(1) });
        }
        const feed = await p.evaluate(() => document.querySelector("#feed").textContent); check("the feed says so", /a balloon/.test(feed), feed);
        await wait(500); const [left, broken] = await p.evaluate(() => [window.props().filter((q) => q.kind === 0).length, window.buildings().filter((b) => b.broken.length).length]); check("they leave pieces", left > 6, { pieces: left, buildings: broken });
        await p.keyboard.down("KeyR"); await wait(1900); await p.keyboard.up("KeyR"); await wait(600);
        const back = await crafts(p); check("rebuilding the map brings them back", back.length === 5 && back.every((c) => !c.gone && c.litAt === 0 && c.at[1] > 35), back.map((c) => Math.round(c.at[1])));
    }),
    part("maps", async (browser) => {
        const p = await enter(await browser(), "&map=1"); await p.waitForFunction(() => window.map() === 1);
        await ram(p, 4); const sea = await fate(p, 4); await wait(300); check("a thrown duck does it too, and one crashes in the sea", sea.lit && sea.to < 9 && sea.to > 3, sea);
        for (const [map, n] of [[0, 5], [1, 5], [2, 1]]) {
            await p.evaluate((m) => window.choose(m), map); await p.waitForFunction((m) => window.map() === m, map); await wait(400);
            const [c, solid] = await p.evaluate(() => [window.crafts(), [...window.chunks().map((k) => ({ at: k.at, half: k.size.map((s) => s / 2) })), ...window.props().map((q) => ({ at: q.at, half: [0, 1, 2].map((i) => i === 1 ? q.size[1] / 2 : Math.max(q.size[0], q.size[2]) / 2) }))].filter((b) => b.at[1] + b.half[1] > 20)]);
            // Each as a few balls, at 240 places on its round and at the lowest and highest it gets
            const balls = (x, a, up) => { const at = [x.mid[0] + Math.sin(a) * x.round, x.mid[1] + up, x.mid[2] + Math.cos(a) * x.round]; return x.blimp ? [-8, -4, 0, 4, 8].map((l) => [at[0] - Math.cos(a) * l, at[1], at[2] + Math.sin(a) * l, 4.6]) : [[at[0], at[1] + 1.2, at[2], 4.6], [at[0], at[1] - 4, at[2], 2.6], [at[0], at[1] - 9.3, at[2], 1.8]]; };
            const room = (x) => { let least = 99; for (let i = 0; i < 240; i++) for (const up of [-2, 2]) for (const [bx, by, bz, r] of balls(x, i * 0.02618, up)) for (const s of solid) least = Math.min(least, Math.hypot(...[bx, by, bz].map((n, k) => Math.max(0, Math.abs(n - s.at[k]) - s.half[k]))) - r); return least; };
            const apart = Math.min(99, ...c.flatMap((x, i) => c.slice(i + 1).map((y) => { let least = 99; for (let a = 0; a < 60; a++) for (let b = 0; b < 24; b++) for (const [q, w, e, r] of balls(x, a * 0.1047, 0)) for (const [t, u, o, v] of balls(y, b * 0.2618, 0)) least = Math.min(least, Math.hypot(q - t, w - u, e - o) - r - v); return least; })));
            const free = c.map(room); check(`map ${map} has its own, clear of everything`, c.length === n && c.every((x) => !x.gone && x.litAt === 0) && Math.min(...free) > 1.5 && apart > 5, { room: round(free), apart: +apart.toFixed(1) });
        }
    }),
    part("together", async (browser) => {
        const host = await enter(await browser(), "&host", "host"); await host.waitForFunction(() => window.sim.status.room, null, { timeout: 15000 }); const code = await host.evaluate(() => window.sim.status.room);
        const guest = await enter(await browser(), `&join=${code}`, "guest"); await guest.waitForFunction(() => window.ducks().filter((d) => !d.npc).length === 2, null, { timeout: 15000 });
        // One rides the blimp while the other is thrown into it
        await host.evaluate(() => { const c = window.crafts()[0]; window.warp(c.at[0], c.at[1] + 6, c.at[2]); }); await wait(1200); await ram(guest, 0);
        await host.waitForFunction(() => window.crafts()[0].litAt > 0, null, { timeout: 6000 }); await wait(1600); const [m, c] = [await mine(host), (await crafts(host))[0]];
        check("whoever is on it rides it down", !c.gone && m.state === 0 && m.grounded && m.at[1] - c.at[1] > 3, { above: +(m.at[1] - c.at[1]).toFixed(1), falling: +c.speed[1].toFixed(1) });
        await host.waitForFunction(() => window.crafts()[0].gone, null, { timeout: 12000 }); await wait(150); const after = await mine(host); check("and is thrown off when it crashes", after.state === 1 && Math.hypot(...after.pre) > 8, { state: after.state, speed: +Math.hypot(...after.pre).toFixed(1) });
        await wait(3000); await ram(guest, 1); await guest.waitForFunction(() => window.crafts()[1].litAt > 0, null, { timeout: 6000 });
        const late = await enter(await browser(), `&join=${code}`, "late"); await late.waitForFunction(() => window.ducks().filter((d) => !d.npc).length === 3, null, { timeout: 20000 }); await wait(5000);
        const seen = await Promise.all([host, guest, late].map(async (p) => (await crafts(p)).map((x) => +x.gone).join(""))); check("everyone sees the same ones gone", new Set(seen).size === 1 && seen[0] === "11000", seen);
        const worlds = await sameWorld([host, guest, late]); check("and all three worlds have the same hash", new Set(worlds).size === 1, worlds);
    }),
]);
console.log(results.join("\n")); const real = errors.filter((e) => !e.includes("which camera")); if (real.length) console.log([...new Set(real)].slice(0, 5).join("\n").slice(0, 2400)); await server.close();
process.exit(results.some((r) => r.startsWith("FAIL")) || real.length ? 1 : 0);

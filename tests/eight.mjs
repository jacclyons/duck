// A full room of eight, all running, looking around, grabbing and throwing. One draws at 1080p and is measured; the rest play without drawing.
// Everyone wears something in every place the shop sells for. `node tests/eight.mjs plain` leaves them bare, to compare.
import { launch, open, serve, stats, wait } from "./lib.mjs";
const N = +(process.env.PLAYERS ?? 8), errors = [], server = await serve(4195), browsers = await Promise.all(Array.from({ length: N }, launch));
try {
    const host = await open(browsers[0], server.url + "?test&host", errors, "host", { width: 1920, height: 1080 }); await host.waitForFunction(() => window.sim.status.room, null, { timeout: 15000 });
    const code = await host.evaluate(() => window.sim.status.room);
    const rest = await Promise.all(browsers.slice(1).map(async (b, i) => { const p = await open(b, `${server.url}?test&join=${code}`, errors, "p" + i, { width: 160, height: 90 }); await p.evaluate(() => { window.free.blind = true; }); return p; }));
    await host.waitForFunction((n) => window.ducks().filter((d) => !d.npc).length === n, N, { timeout: 25000 }); console.log(N, "in the room, ping", await host.evaluate(() => Math.round(window.sim.status.ping)));
    const all = [host, ...rest]; await Promise.all(all.map((p) => p.evaluate(() => { Object.defineProperty(window.input, "locked", { get: () => true }); window.turn = 0; const f = () => { window.input.yaw += window.turn; requestAnimationFrame(f); }; f(); }))); // like a mouse, it moves every frame
    await host.evaluate(() => { window.gaps = []; let last = performance.now(); const f = () => { const n = performance.now(); window.gaps.push(n - last); last = n; requestAnimationFrame(f); }; f(); });
    // The engine's own counters: ticks run again a second, and how far ahead of the confirmed tick it guesses
    await host.evaluate(() => { window.net = []; const at = { verified: 16, predicted: 20, delay: 24, resyncs: 28, resends: 32, again: 388, ahead: 404 }; const f = () => { const b = window.sim.page?.host.status(); if (b) { const v = new DataView(b.buffer, b.byteOffset, b.byteLength); window.net.push({ predicted: v.getUint32(at.predicted, true), lead: v.getUint32(at.predicted, true) - v.getUint32(at.verified, true), delay: v.getUint32(at.delay, true), again: v.getUint32(at.again, true), resends: v.getUint32(at.resends, true), ping: window.sim.status.ping }); } requestAnimationFrame(f); }; f(); });
    const net = async () => { const n = await host.evaluate(() => window.net.splice(0)); const avg = (k) => +(n.reduce((a, b) => a + b[k], 0) / Math.max(1, n.length)).toFixed(1); return n.length ? `${((n.at(-1).again - n[0].again) / Math.max(1, n.at(-1).predicted - n[0].predicted)).toFixed(2)} ticks run again for each new one, lead ${avg("lead")} (max ${Math.max(...n.map((x) => x.lead))}) ticks, delay ${avg("delay")}, resends ${n.at(-1).resends}, ping ${avg("ping")}` : "no counters"; };
    if (!process.argv.includes("plain")) {
        await Promise.all(all.map((p, i) => p.evaluate(async (i) => { const { wallet } = await import("/src/page/wallet.ts"), { ITEMS, SLOTS } = await import("/src/page/catalog.ts"); for (const [slot] of SLOTS) { const of = ITEMS.filter((x) => x.slot === slot), it = of[(of.length - 1 - i + of.length * 8) % of.length]; wallet.earn(it.price); wallet.buy(it); } }, i)));
        await host.waitForFunction((n) => window.ducks().filter((d) => !d.npc && Object.values(d.worn).filter((x) => x > 0).length === 7).length === n, N, { timeout: 8000 }); console.log("ok   all of them are dressed");
    }
    const measure = async (name, run) => { await host.evaluate(() => { window.takeTimes(); window.gaps.length = 0; window.net.length = 0; }); await run(); const r = await host.evaluate(() => ({ t: window.takeTimes(), g: window.gaps.slice(1), c: window.counts() })); const t = stats(r.t), g = stats(r.g); console.log("  ", await net()); console.log(`${name}: match avg ${t.avg} p95 ${t.p95} max ${t.max} ms, ${(1000 / g.avg).toFixed(0)} fps, frame p95 ${g.p95} max ${g.max}, moving ${r.c.awake}`); };
    const roam = async (p, i, ms, wreck) => {
        const end = Date.now() + ms; let n = i; await p.evaluate(([i]) => window.warp(Math.sin(i) * 26, 1.3, 20 + Math.cos(i) * 14), [i]); await wait(100);
        while (Date.now() < end) {
            n += 1; await p.keyboard.down("w"); await p.evaluate((d) => { window.turn = d; }, Math.sin(n * 1.7) * 0.04); await wait(480); await p.evaluate(() => { window.turn = 0; }); await p.keyboard.up("w");
            if (wreck) { await p.evaluate((k) => { window.give(k); window.input.pitch = 0.1; }, [1, 11, 5][n % 3]); await wait(150); await p.mouse.down(); await wait(900); await p.mouse.up(); await wait(150); await p.evaluate(() => { window.input.pitch = 0; }); }
        }
    };
    await measure("standing", () => wait(2500));
    if (process.argv.includes("profile")) {
        const cdp = await host.context().newCDPSession(host); await cdp.send("Profiler.enable"); await cdp.send("Profiler.setSamplingInterval", { interval: 250 });
        for (const [name, run] of [["STANDING", () => wait(3000)], ["RUNNING", () => Promise.all(all.map((p, i) => roam(p, i, 3000, false)))]]) {
            const from = await host.evaluate(() => window.sim.travel.last); await cdp.send("Profiler.start"); await run(); const { profile } = await cdp.send("Profiler.stop"); const ticks = (await host.evaluate(() => window.sim.travel.last)) - from;
            const by = new Map(profile.nodes.map((n) => [n.id, n])), up = new Map(), total = new Map(); for (const n of profile.nodes) for (const c of n.children ?? []) up.set(c, n.id);
            profile.samples.forEach((id, i) => { const seen = new Set(); for (let k = id; k; k = up.get(k)) seen.add(by.get(k).callFrame.functionName); for (const n of seen) total.set(n, (total.get(n) ?? 0) + profile.timeDeltas[i] / 1000); });
            console.log(name, ticks, "ticks, ms per tick:\n" + [...total].filter(([n]) => /^(purr_|b3|work|run_some|commit|frame|render|memc|arena)/.test(n)).sort((a, b) => b[1] - a[1]).slice(0, 42).map(([n, t]) => `${(t / ticks).toFixed(2)} ${n}`).join("  "));
        }
        throw new Error("profiled");
    }
    await measure("running around", () => Promise.all(all.map((p, i) => roam(p, i, 4000, false))));
    await measure("wrecking the city", () => Promise.all(all.map((p, i) => roam(p, i, 6000, true))));
    const tick = Math.max(...await Promise.all(all.map((p) => p.evaluate(() => window.sim.travel.last)))); await wait(900);
    const t0 = tick - 20, hashes = await Promise.all(all.map((p) => p.evaluate((t) => { const s = window.sim; s.pause(); s.showTick(t); return `${s.travel.hash}`; }, t0).catch((e) => "no: " + e.message.slice(0, 60))));
    console.log(new Set(hashes).size === 1 ? "ok   all worlds are the same" : "FAIL worlds differ", [...new Set(hashes)].join(" "));
} catch (e) { console.log("FAIL stopped:", e.message.split("\n")[0]); } finally { const real = errors.filter((e) => !e.includes("which camera")); if (real.length) console.log([...new Set(real)].slice(0, 4).join("\n").slice(0, 1400)); await Promise.all(browsers.map((b) => b.close().catch(() => {}))); await server.close(); }

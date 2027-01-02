// Every map: choosing one, walking over its slopes and bridges, damage high up, ice, and a friend who joins. Name parts to run only those: switch, peak, keys, friend.
import { launch, open, serve, STAND, wait } from "./lib.mjs";
const parts = process.argv.slice(2).length ? process.argv.slice(2) : ["switch", "peak", "keys", "friend"];
const errors = [], results = [], server = await serve(4170 + ["switch", "peak", "keys", "friend"].indexOf(parts[0])), browser = await launch();
const check = (n, ok, v) => results.push(`${ok ? "ok  " : "FAIL"} ${n}: ${JSON.stringify(v)}`), one = (n) => +n.toFixed(1);
const page = async (map, more = "", b = browser) => { const p = await open(b, `${server.url}?test&map=${map}${more}`, errors, `map ${map}`, { width: 900, height: 560 }); await p.evaluate(() => { Object.defineProperty(window.input, "locked", { get: () => true }); window.input.enabled = true; }); await p.waitForFunction((m) => window.map() === m, map, { timeout: 8000 }); await wait(300); return p; };
/** Walks straight to each place in turn. The path is every position on the way. */
async function walk(p, from, stops, keys = ["KeyW"], limit = 30000) {
    await p.evaluate((a) => window.warp(...a), from); await wait(400); const path = []; for (const k of keys) await p.keyboard.down(k); const end = Date.now() + limit;
    for (const [x, z] of stops) while (Date.now() < end) { const m = await p.evaluate(([x, z]) => { const d = window.mine(); window.input.yaw = Math.atan2(d.at[0] - x, d.at[2] - z); window.input.pitch = 0; return [...d.at, d.swimming ? 1 : 0]; }, [x, z]); path.push(m); if (Math.hypot(m[0] - x, m[2] - z) < 1.6) break; await wait(30); }
    for (const k of keys) await p.keyboard.up(k); return path;
}
const near = (a, [x, z], far = 2.5) => Math.hypot(a[0] - x, a[2] - z) < far;
/** Throws a car at the middle of a building's front. */
async function crash(p, b) {
    const z = b.at[2] + b.n[2] * 1.5, y = b.at[1]; await p.evaluate((a) => window.warp(...a), [b.at[0], y + 1.25, z + 9]); await wait(300); await p.evaluate((a) => window.face(...a), [b.at[0], y + 1.8, z]); await wait(80); await p.evaluate(() => window.give(11)); await wait(450);
    await p.mouse.down(); await wait(1200); await p.mouse.up(); await wait(1200); return (await p.evaluate((id) => window.buildings().find((q) => q.id === id), b.id)).broken.length;
}
const PART = {
    async switch() {
        const p = await page(0), counts = () => p.evaluate(() => ({ ...window.counts(), ids: window.buildings().map((b) => b.id).join() })), city = await counts(); await p.evaluate(() => window.choose(2)); await p.waitForFunction(() => window.map() === 2, null, { timeout: 5000 }); await wait(600);
        const peak = await counts(), me = await p.evaluate(() => window.mine()); check("the snowy map replaces the city", peak.buildings > 30 && peak.buildings < city.buildings && Math.abs(me.at[2] - 134) < 1 && me.state === 0, { city: city.buildings, peak: peak.buildings, me: me.at.map(one) });
        await p.evaluate(() => window.choose(1)); await p.waitForFunction(() => window.map() === 1, null, { timeout: 5000 }); await wait(600); const keys = await counts(); await p.evaluate(() => window.choose(0)); await p.waitForFunction(() => window.map() === 0, null, { timeout: 5000 }); await wait(600);
        const back = await counts(); check("the city comes back the same", back.buildings === city.buildings && back.props === city.props && back.chunks === city.chunks && back.ids === city.ids, { keys: keys.buildings, props: [city.props, back.props], chunks: [city.chunks, back.chunks] });
        // Mid-action: holding something, with broken walls and falling pieces around
        await p.evaluate(() => { window.warp(0, 1.25, 20); window.give(5); }); await wait(400); await p.evaluate(() => window.choose(2)); await p.waitForFunction(() => window.map() === 2, null, { timeout: 5000 }); await wait(500);
        const m = await p.evaluate(() => ({ ...window.mine(), extras: window.counts().extras })); check("a switch while holding something is clean", !m.hold && m.state === 0 && m.extras === 0, { hold: m.hold, state: m.state, extras: m.extras });
    },
    async peak() {
        const p = await page(2); let w = await walk(p, [0, 1.25, 66], [[0, 20], [0, -20]]); check("walks up the mountain", w.at(-1)[1] > STAND + 20.8 && near(w.at(-1), [0, -20]), { end: w.at(-1).map(one) });
        await p.evaluate(() => window.warp(0, 1.25, 60)); await wait(400); await p.evaluate(() => { window.input.yaw = 0; }); await p.keyboard.down("KeyW"); await p.waitForFunction(() => window.mine().at[1] > 4, null, { timeout: 5000 });
        const feet = (await p.evaluate(() => window.mine())).grounded; await p.keyboard.down("Space"); let rose = 0; for (const end = Date.now() + 250; Date.now() < end; await wait(10)) rose = Math.max(rose, (await p.evaluate(() => window.mine())).pre[1]); await p.keyboard.up("Space"); await p.keyboard.up("KeyW"); check("jumps while walking uphill", feet && rose > 8, { feet, rose: one(rose) });
        w = await walk(p, [20, 20.6, -24], [[62, -20], [96, -20]]); check("walks down its side, between the cabins", w.at(-1)[1] < 1.6 && near(w.at(-1), [96, -20]), { end: w.at(-1).map(one) });
        // The same walk, then no keys: on the ice it glides on, and on snow it stops
        const slide = async (x, z) => { await walk(p, [x, 1.25, z], [[x, z - 12]], ["KeyW"], 4000); const a = (await p.evaluate(() => window.mine())).at; await wait(1000); const b = (await p.evaluate(() => window.mine())).at; return Math.hypot(a[0] - b[0], a[2] - b[2]); };
        const ice = await slide(4, 108), snow = await slide(14, 146); check("ice is slippery, and snow isn't", ice > 1.8 && snow < 0.6, { ice: +ice.toFixed(2), snow: +snow.toFixed(2) });
        const high = (await p.evaluate(() => window.buildings())).filter((b) => b.at[1] > 9 && b.at[1] < 12 && b.at[2] > -30).sort((a, b) => b.at[2] - a.at[2])[0], hole = await crash(p, high); check("a car breaks a house on the mountain", hole > 0, { house: high.at.map(one), panels: hole });
        const low = (await p.evaluate(() => window.props())).filter((q) => q.extra && q.kind === 0); check("rubble lies on the terrace, not in it", low.every((q) => q.at[1] > -0.2), { pieces: low.length, lowest: one(Math.min(...low.map((q) => q.at[1]), 99)) });
        // A snowball from beside the lake, thrown at a shop
        const balls = () => p.evaluate(() => window.props().filter((q) => q.kind === 58 && !q.fading).length), ball = (await p.evaluate(() => window.props())).filter((q) => q.kind === 58 && q.at[2] > 140)[0], n0 = await balls();
        await p.evaluate(([x, y, z]) => { window.warp(x, 1.25, z + 6); window.face(x, y, z); }, ball.at); await wait(500); await p.evaluate((a) => window.face(...a), ball.at); await wait(200); await p.keyboard.press("KeyE"); await wait(700); const held = (await p.evaluate(() => window.mine())).hold;
        const shop = (await p.evaluate(() => window.buildings())).filter((b) => b.at[1] < 1 && b.at[2] > 100).sort((a, b) => Math.hypot(a.at[0] - ball.at[0], a.at[2] - 150) - Math.hypot(b.at[0] - ball.at[0], b.at[2] - 150))[0]; await p.evaluate((a) => window.face(a[0], 5, a[2]), shop.at); await wait(500); await p.mouse.down(); await wait(1200); await p.mouse.up(); await wait(1800);
        const left = (await p.evaluate(() => window.props())).some((q) => q.kind === 58 && !q.fading && q.home.join() === ball.home.join()); check("a snowball bursts on a wall", held && !left, { held, left });
        await p.keyboard.down("KeyR"); await wait(3200); await p.keyboard.up("KeyR"); await wait(600); const fixed = await p.evaluate(() => ({ broken: window.buildings().filter((b) => b.broken.length).length, extras: window.counts().extras, me: window.mine().at[2] })); check("holding R repairs this map too", fixed.broken === 0 && fixed.extras === 0 && Math.abs(fixed.me - 134) < 2 && (await balls()) === n0, { ...fixed, snowballs: await balls() });
        const npcs = (await p.evaluate(() => window.ducks())).filter((d) => d.npc); check("its ducks are on land", npcs.length === 20 && npcs.every((d) => !d.swimming && d.at[1] > 0), { lowest: one(Math.min(...npcs.map((d) => d.at[1]))), n: npcs.length });
    },
    async keys() {
        const p = await page(1), I = [[0, 0], [0, -118], [118, -20], [74, 96], [-78, 92], [-122, -22]], R = [50, 38, 36, 30, 34, 38], over = async (a, b) => {
            const [ax, az] = I[a], [bx, bz] = I[b], l = Math.hypot(bx - ax, bz - az), x = (bx - ax) / l, z = (bz - az) / l, from = [ax + x * (R[a] - 5), 1.25, az + z * (R[a] - 5)], to = [bx - x * (R[b] - 5), bz - z * (R[b] - 5)];
            const w = await walk(p, from, [to], ["KeyW", "ShiftLeft"], 9000); return { way: `${a}-${b}`, ok: near(w.at(-1), to) && w.every((m) => !m[3]), top: one(Math.max(...w.map((m) => m[1]))) };
        };
        const all = []; for (const [a, b] of [[0, 1], [0, 2], [0, 3], [0, 4], [0, 5], [2, 3], [5, 4]]) all.push(await over(a, b)); check("walks over all seven bridges", all.every((q) => q.ok && q.top > 3), all);
        // From the middle of a channel to the sand
        await p.evaluate(() => { window.warp(20, 2, 70); }); await wait(900); const wet = (await p.evaluate(() => window.mine())).swimming, out = await walk(p, [20, 2, 70], [[10, 42]], ["KeyW"], 15000); check("swims from a channel to the beach", wet && !out.at(-1)[3] && out.at(-1)[1] > STAND - 0.3, { wet, end: out.at(-1).map(one) });
        await wait(6000); const npcs = (await p.evaluate(() => window.ducks())).filter((d) => d.npc), swim = npcs.filter((d) => d.swimming).length; check("its ducks stay on their islands", swim <= 1, { swimming: swim });
    },
    async friend() {
        const two = await launch(); try {
            const host = await page(1, "&host"); await host.waitForFunction(() => window.sim.status.room && window.map() === 1, null, { timeout: 15000 }); const code = await host.evaluate(() => window.sim.status.room);
            // The guest's own choice is another map, which must not count
            const guest = await open(two, `${server.url}?test&map=2&join=${code}`, errors, "guest", { width: 900, height: 560 }); await guest.waitForFunction(() => window.sim.status.state === "connected" && window.ducks().filter((d) => !d.npc).length === 2, null, { timeout: 15000 }); await wait(1500);
            check("a friend gets the room's map", (await guest.evaluate(() => window.map())) === 1 && (await host.evaluate(() => window.map())) === 1, { guest: await guest.evaluate(() => window.map()), waited: await guest.evaluate(() => window.waited) });
            await guest.evaluate(() => window.choose(2)); await host.evaluate(() => window.choose(0)); await wait(1200); const maps = await Promise.all([host, guest].map((q) => q.evaluate(() => window.map()))); check("nobody can change the map with two in the room", maps.join() === "1,1", maps);
            const last = Math.max(...await Promise.all([host, guest].map((q) => q.evaluate(() => window.sim.travel.last)))) + 1; await Promise.all([host, guest].map((q) => q.waitForFunction((t) => window.sim.travel.last > t + 45, last, { timeout: 10000 })));
            const hash = await Promise.all([host, guest].map((q) => q.evaluate(async (t) => { window.sim.pause(); window.sim.showTick(t); let h = "", s = 0; for (let i = 0; i < 300; i++) { await new Promise((r) => requestAnimationFrame(r)); h = window.sim.travel.hash; s = window.sim.travel.shown; if (s === t && /[1-9a-f]/.test(h)) break; } window.sim.resume(); return `${s}:${h}`; }, last))); check("both have the same world", hash[0] === hash[1], hash);
        } finally { await two.close(); }
    },
};
for (const n of parts) try { await PART[n](); } catch (e) { results.push(`FAIL ${n} stopped: ${e.message.split("\n")[0]}`); }
console.log(results.join("\n")); if (errors.length) console.log([...new Set(errors)].slice(0, 4).join("\n").slice(0, 1500)); await browser.close(); await server.close(); process.exitCode = results.some((r) => r.startsWith("FAIL")) ? 1 : 0;

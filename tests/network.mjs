// Two players wreck the city, a third joins late, and everyone must have the same world.
import { launch, open, serve, stats, wait } from "./lib.mjs";

const errors = [], results = [];
const check = (name, ok, got) => results.push(`${ok ? "ok  " : "FAIL"} ${name}: ${JSON.stringify(got)}`);
const server = await serve(4183);
const browsers = await Promise.all([launch(), launch(), launch()]);
const ready = async (page) => { await page.evaluate(() => { Object.defineProperty(window.input, "locked", { get: () => true }); window.input.enabled = true; }); return page; };
/** The world's hash on each page at one tick that all of them have confirmed. */
async function sameWorld(pages) {
    const last = Math.max(...await Promise.all(pages.map((p) => p.evaluate(() => window.sim.travel.last)))) + 1;
    await Promise.all(pages.map((p) => p.waitForFunction((t) => window.sim.travel.last > t + 45, last, { timeout: 10000 })));
    return Promise.all(pages.map((p) => p.evaluate(async (t) => {
        window.sim.pause(); window.sim.showTick(t);
        let hash = "", shown = 0;
        for (let i = 0; i < 300; i++) {
            await new Promise((r) => requestAnimationFrame(r));
            hash = window.sim.travel.hash; shown = window.sim.travel.shown;
            if (shown === t && /[1-9a-f]/.test(hash)) break;
        }
        window.sim.resume();
        return `${shown}:${hash}`;
    }, last)));
}
const damage = (p) => p.evaluate(() => JSON.stringify(window.buildings().filter((b) => b.broken.length).map((b) => [b.id, b.broken, b.cracked]).sort((a, b) => a[0] - b[0])));
async function wreck(page, seed, throws) {
    const list = (await page.evaluate(() => window.buildings())).filter((b) => Math.abs(b.at[0]) < 90 && Math.abs(b.at[2]) < 90);
    for (let i = 0; i < throws; i++) {
        const b = list[(seed * 7 + i * 13) % list.length], front = b.at[2] + b.n[2] * 1.5;
        await page.evaluate(([x, z]) => window.warp(x, 1.25, z), [b.at[0], front + 9]); await wait(220);
        await page.evaluate(([x, y, z]) => window.face(x, y, z), [b.at[0], 3 + (i % 3) * 3, front]); await wait(60);
        await page.evaluate((k) => window.give(k), [1, 11, 5][i % 3]); await wait(420);
        await page.mouse.down(); await wait(1200); await page.mouse.up(); await wait(250);
    }
}
try {
    const host = await ready(await open(browsers[0], server.url + "?test&host", errors, "host"));
    await host.waitForFunction(() => window.sim.status.room, null, { timeout: 15000 });
    const code = await host.evaluate(() => window.sim.status.room);
    let t = Date.now();
    const guest = await ready(await open(browsers[1], `${server.url}?test&join=${code}`, errors, "guest"));
    await guest.waitForFunction(() => window.sim.status.state === "connected" && window.ducks().filter((d) => !d.npc).length === 2, null, { timeout: 15000 });
    console.log("guest joined in", Date.now() - t, "ms");
    await Promise.all([host, guest].map((p) => p.evaluate(() => window.takeTimes())));
    await Promise.all([wreck(host, 1, 5), wreck(guest, 4, 5)]);
    const times = await Promise.all([host, guest].map((p) => p.evaluate(() => window.takeTimes())));
    console.log("while wrecking: host", JSON.stringify(stats(times[0])), "guest", JSON.stringify(stats(times[1])));
    await wait(1200);
    const [a, b] = await Promise.all([damage(host), damage(guest)]);
    check("ten throws leave the same damage", a === b && a.length > 20, { buildings: JSON.parse(a).length, same: a === b });
    // One falls into the sea and dives, and the other is thrown into it
    await Promise.all([guest.evaluate(() => { window.warp(5, 12, 228); window.input.yaw = 1; window.input.pitch = -0.7; }), host.evaluate(() => { window.warp(-8, 1.3, 150); })]); await wait(500);
    await host.evaluate(() => window.toss(0, 25, 45)); await guest.keyboard.down("KeyW"); await wait(3000); await guest.keyboard.up("KeyW");
    const wet = await host.evaluate(() => window.ducks().filter((d) => !d.npc).map((d) => [d.swimming, +d.at[1].toFixed(1)]));
    check("both are in the sea", wet.length === 2 && wet.every((d) => d[0]), wet);
    const two = await sameWorld([host, guest]);
    check("both worlds have the same hash", two[0] === two[1], two);

    t = Date.now();
    const late = await ready(await open(browsers[2], `${server.url}?test&join=${code}`, errors, "late"));
    await late.waitForFunction(() => window.sim.status.state === "connected" && window.ducks().filter((d) => !d.npc).length === 3, null, { timeout: 20000 });
    console.log("late joined in", Date.now() - t, "ms, ping", await late.evaluate(() => window.sim.status.ping));
    await wait(700);
    check("a late joiner sees the same damage", (await damage(late)) === (await damage(host)), true);
    const three = await sameWorld([host, guest, late]);
    check("all three worlds have the same hash", new Set(three).size === 1, three);
    const seats = await host.evaluate(() => window.ducks().filter((d) => !d.npc).map((d) => d.seat));
    check("each player has their own color", new Set(seats).size === 3, seats);

    // The guest grabs the host, sees them held on every screen, and then disappears
    await Promise.all([late.evaluate(() => window.warp(-30, 1.25, 20)), host.evaluate(() => window.warp(3, 1.25, 20)), guest.evaluate(() => window.warp(3, 1.25, 14))]); await wait(600);
    const hostId = await host.evaluate(() => window.mine().id);
    await guest.evaluate((id) => { const d = window.ducks().find((x) => x.id === id); window.face(...d.at); }, hostId); await wait(150);
    await guest.keyboard.press("KeyE"); await wait(900);
    const held = await host.evaluate(() => window.mine());
    check("a player can hold a player", held.state === 2 && held.holder > 0, held);
    await browsers[1].close();
    await host.waitForFunction(() => window.mine().holder === 0 && window.mine().state === 0, null, { timeout: 25000 }).then(() => check("the held player is let go when the holder disconnects", true, true), () => check("the held player is let go when the holder disconnects", false, "still held after 25 s"));
} catch (e) { results.push("FAIL stopped: " + e.message.split("\n")[0]); } finally {
    console.log(results.join("\n"));
    const real = errors.filter((e) => !e.includes("which camera"));
    if (real.length) console.log("errors:", real.length, [...new Set(real)].slice(0, 5).join("\n").slice(0, 1800));
    await Promise.all(browsers.map((b) => b.close().catch(() => {}))); await server.close();
}
process.exit(results.some((r) => r.startsWith("FAIL")) ? 1 : 0);

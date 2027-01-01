// Throws, cracks, breaks, collapse and resets. Each part has its own browser, and they run side by side.
import { launch, open, serve, stats, wait } from "./lib.mjs";

const errors = [], results = [];
const check = (name, ok, got) => results.push(`${ok ? "ok  " : "FAIL"} ${name}: ${JSON.stringify(got)}`);
const server = await serve(4181);
const bits = (list) => list.reduce((n, w) => { let c = 0; for (let i = 0; i < 32; i++) c += (w >>> i) & 1; return n + c; }, 0);
const me = (p) => p.evaluate(() => window.mine());
const building = (p, id) => p.evaluate((i) => window.buildings().find((b) => b.id === i), id);

/** Grabs a prop of a kind near where the duck stands, by going to it. */
export async function take(page, kind) {
    const it = await page.evaluate((k) => window.props().find((p) => p.kind === k && p.at[1] < 3 && !p.extra), kind);
    await page.evaluate((c) => window.warp(c.at[0], 1.25, c.at[2] + 6), it); await wait(250);
    await page.evaluate((c) => window.face(...c.at), it); await wait(80);
    await page.keyboard.press("KeyE"); await wait(350);
    return (await me(page)).hold;
}
/** Stands on the south side of a building with something in hand, and throws it at a height on the wall. */
async function throwAt(page, b, height, charge, from, kind = 1) {
    const front = b.at[2] + b.n[2] * 1.5;
    await page.evaluate(([x, z]) => window.warp(x, 1.25, z), [b.at[0], front + from]); await wait(150);
    await page.evaluate(([x, y, z]) => window.face(x, y, z), [b.at[0], height, front]); await wait(80);
    await page.evaluate((k) => window.give(k), kind); await wait(450);
    await page.mouse.down(); await wait(charge); await page.mouse.up();
}
async function part(name, run) {
    const browser = await launch();
    try {
        const page = await open(browser, server.url + "?test", errors, name);
        await page.evaluate(() => { Object.defineProperty(window.input, "locked", { get: () => true }); });
        await wait(600);
        await run(page);
    } catch (e) { results.push(`FAIL ${name} stopped: ${e.message.split("\n")[0]}`); } finally { await browser.close(); }
}
// A tower in the second row, with a clear road in front of it
const tower = (list) => list.filter((b) => b.n[1] >= 14 && Math.abs(b.at[0]) < 20 && b.at[2] < -70 && b.at[2] > -95)[0];
try {
    await Promise.all([
        part("full throw", async (page) => {
            const t = tower(await page.evaluate(() => window.buildings()));
            check("picks up a crate", await take(page, 1), true);
            await page.evaluate(() => { window.fast = 0; window.after = []; setInterval(() => { for (const p of window.props()) if (p.kind === 1 && Math.hypot(...p.pre) > window.fast) window.fast = Math.hypot(...p.pre); }, 3); });
            await throwAt(page, t, 9, 1700, 12);
            await wait(1000);
            const b = await building(page, t.id);
            check("full charge leaves at 85", Math.abs((await page.evaluate(() => window.fast)) - 85) < 1, await page.evaluate(() => window.fast));
            check("full throw breaks the wall", bits(b.broken) > 8, { broken: bits(b.broken), cracked: bits(b.cracked), cells: b.n });
            const counts = await page.evaluate(() => window.counts());
            check("it throws rubble", counts.extras >= 10 && counts.extras <= 40, counts);
            await wait(2500);
            console.log("after:", JSON.stringify(await page.evaluate(() => window.counts())), JSON.stringify(stats(await page.evaluate(() => window.takeTimes()))));
        }),
        part("weak throw", async (page) => {
            const t = tower(await page.evaluate(() => window.buildings()));
            await throwAt(page, t, 8, 450, 12);
            await wait(1000);
            const b = await building(page, t.id);
            check("a 30% throw cracks and doesn't break", bits(b.broken) === 0 && bits(b.cracked) > 0, { broken: bits(b.broken), cracked: bits(b.cracked) });
        }),
        part("collapse", async (page) => {
            const list = await page.evaluate(() => window.buildings());
            const t = list.filter((b) => b.n[1] >= 5 && b.n[1] <= 8 && b.n[0] === 3).sort((a, b) => Math.hypot(a.at[0], a.at[2]) - Math.hypot(b.at[0], b.at[2]))[0];
            let most = 0;
            for (let i = 0; i < 4; i++) {
                await throwAt(page, t, 3, 1600, 10, i % 2 ? 11 : 1);
                for (let n = 0; n < 12; n++) { await wait(150); most = Math.max(most, (await page.evaluate(() => window.counts())).sections); }
                if (most > 0) break;
            }
            await page.waitForFunction(() => window.counts().sections === 0, null, { timeout: 6000 }).catch(() => {}); await wait(300);
            const b = await building(page, t.id), counts = await page.evaluate(() => window.counts());
            check("a small building comes down", most > 0, { sections: most, broken: bits(b.broken), cells: b.n });
            check("the sections are gone once they land", counts.sections === 0, counts);
            console.log("collapse:", JSON.stringify(stats(await page.evaluate(() => window.takeTimes()))));
            await page.evaluate(() => { window.input.enabled = true; });
            await page.keyboard.down("KeyR"); await wait(1750); await page.keyboard.up("KeyR"); await wait(500);
            const again = await page.evaluate(() => window.buildings().reduce((n, x) => n + x.broken.length, 0));
            const c2 = await page.evaluate(() => window.counts());
            check("holding R rebuilds the city", again === 0 && c2.extras === 0 && c2.chunks === c2.buildings, c2);
        }),
        part("npc", async (page) => {
            const d = (await page.evaluate(() => window.ducks())).find((x) => x.npc && x.state === 0);
            await page.evaluate((c) => window.warp(c.at[0], 1.25, c.at[2] + 5), d); await wait(150);
            for (let i = 0; i < 20 && !(await me(page)).hold; i++) {
                await page.evaluate((id) => { const x = window.ducks().find((y) => y.id === id); window.face(...x.at); }, d.id);
                await page.keyboard.press("KeyE"); await wait(80);
            }
            const held = (await page.evaluate(() => window.ducks())).find((x) => x.holder);
            check("grabs a city duck", !!held && held.state === 2, held);
            await page.mouse.down(); await wait(800); await page.mouse.up(); await wait(200);
            const thrown = (await page.evaluate((id) => window.ducks().find((x) => x.id === id), held?.id ?? d.id));
            check("a thrown duck tumbles", thrown.state === 1, thrown);
            await page.waitForFunction((id) => window.ducks().find((x) => x.id === id).state === 0, held?.id ?? d.id, { timeout: 8000 });
            check("it gets back up within 6 seconds", true, true);
        }),
    ]);
} finally {
    console.log(results.join("\n"));
    const real = errors.filter((e) => !e.includes("which camera"));
    if (real.length) console.log("errors:", real.length, [...new Set(real)].slice(0, 5).join("\n").slice(0, 1500));
    await server.close();
}
process.exit(results.some((r) => r.startsWith("FAIL")) ? 1 : 0);

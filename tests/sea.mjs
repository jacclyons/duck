// The sea: falling in, floating, diving, getting out again, and jumping out of a long throw.
import { key, launch, open, serve, STAND, wait } from "./lib.mjs";
const errors = [], results = [], server = await serve(4192);
const check = (n, ok, v) => results.push(`${ok ? "ok  " : "FAIL"} ${n}: ${JSON.stringify(v)}`);
const me = (page) => page.evaluate(() => window.mine()), far = (m) => Math.hypot(m.at[0], m.at[2]), r1 = (v) => +v.toFixed(1);
/** Each part has its own browser, and they run side by side. */
async function part(name, run) {
    const browser = await launch();
    try {
        const page = await open(browser, server.url + "?test", errors, name);
        await page.evaluate(() => {
            Object.defineProperty(window.input, "locked", { get: () => true });
            window.path = []; setInterval(() => { const m = window.mine(); if (m) window.path.push({ at: m.at, v: m.pre, swimming: m.swimming, state: m.state, air: m.airTicks }); }, 8);
        });
        await wait(300); await run(page);
    } catch (e) { results.push(`FAIL ${name} stopped: ${e.message.split("\n")[0]}`); } finally { await browser.close(); }
}
const look = (page, yaw, pitch) => page.evaluate(([y, p]) => { window.input.yaw = y; window.input.pitch = p; window.path.length = 0; }, [yaw, pitch]);
const path = (page) => page.evaluate(() => window.path);
/** Throws the player as another duck would: a long way up, tumbling. */
const thrown = (page, v) => page.evaluate((v) => window.toss(...v), v);
try {
    await Promise.all([
        part("float and dive", async (page) => {
            await page.evaluate(() => window.warp(0, 14, 250)); await wait(7000);
            const m = await me(page); check("falls in, stays there and floats", m.swimming && far(m) > 245 && Math.abs(m.at[1] + 0.45) < 0.15, m.at.map(r1));
            check("sinks a few meters first", Math.min(...(await path(page)).map((p) => p.at[1])) < -3, r1(Math.min(...(await path(page)).map((p) => p.at[1]))));
            await look(page, Math.PI, -1); await key(page, "KeyW", 2600);
            const low = await me(page); check("dives where it looks", low.at[1] < -9 && low.swimming, low.at.map(r1));
            await look(page, Math.PI, -1.4); await key(page, "KeyW", 2500); check("the seabed stops it", (await me(page)).at[1] > STAND - 16.1, r1((await me(page)).at[1]));
            await look(page, Math.PI, 0); await key(page, "Space", 3400); await wait(600);
            const top = Math.max(...(await path(page)).map((p) => p.at[1])); check("Space swims up and hops out", top > 0.8, r1(top));
            await look(page, 0, 0); await page.keyboard.down("ShiftLeft"); await page.keyboard.down("KeyW"); await wait(1200); const fast = (await me(page)).v ?? (await path(page)).at(-1).v; check("sprints at 12 in the water", Math.abs(Math.hypot(fast[0], fast[2]) - 12) < 0.3, r1(Math.hypot(fast[0], fast[2])));
            await page.keyboard.up("KeyW"); await key(page, "Space", 1700); await wait(900); const up = Math.max(...(await path(page)).map((p) => p.at[1])); check("a telekinetic jump works from the water", up > 7, r1(up)); await page.keyboard.up("ShiftLeft");
        }),
        part("walk out", async (page) => {
            await page.evaluate(() => window.warp(185, 1, 0)); await wait(1800); await look(page, Math.PI / 2, 0); await key(page, "KeyW", 4200);
            const m = await me(page), p = await path(page); check("swims to the beach and walks out", far(m) < 168 && !m.swimming && m.grounded && m.at[1] > STAND - 0.1, { at: m.at.map(r1), swam: p.some((q) => q.swimming) });
            await page.evaluate(() => window.warp(6, 1.3, 201)); await wait(300); await look(page, -Math.PI / 2, 0); await key(page, "KeyW", 1500); await wait(2000);
            check("walks off the pier and stays in the sea", (await me(page)).swimming && (await me(page)).at[0] > 11, (await me(page)).at.map(r1));
            await look(page, Math.PI / 2, 0); await page.keyboard.down("KeyW"); await wait(300); await key(page, "Space", 900); await wait(300); await page.keyboard.up("KeyW"); await wait(500);
            const on = await me(page); check("hops back onto the pier", !on.swimming && on.grounded && on.at[1] > STAND, on.at.map(r1));
        }),
        part("jump", async (page) => {
            await thrown(page, [0, 60, 0]); await wait(1500); await key(page, "Space", 60); const early = await me(page); check("no jump in the first 2.5 seconds", early.state === 1, { state: early.state, air: early.airTicks });
            await page.waitForFunction(() => window.mine().airTicks >= 150, null, { timeout: 4000 }); const hint = await page.textContent("#hint"); await page.evaluate(() => { window.path.length = 0; }); await key(page, "Space", 60); await wait(120);
            const rose = Math.max(...(await path(page)).map((q) => q.v[1])), after = await me(page); check("then Space jumps out of it", after.state === 0 && rose > 7 && /Space.*Jump/.test(hint), { rose: r1(rose), state: after.state, hint });
        }),
        part("big jump", async (page) => {
            await thrown(page, [0, 74, 0]); await page.waitForFunction(() => window.mine().airTicks >= 150, null, { timeout: 5000 }); await page.evaluate(() => { window.path.length = 0; });
            await page.keyboard.down("ShiftLeft"); await key(page, "Space", 900); await wait(60); await page.keyboard.up("ShiftLeft"); await wait(200);
            const p = await path(page), rose = Math.max(...p.map((q) => q.v[1])), m = await me(page); check("and Shift + Space does a big one", m.state === 0 && rose > 16, { rose: r1(rose), sideways: r1(Math.max(...p.map((q) => Math.hypot(q.v[0], q.v[2])))) });
        }),
        part("sunk things", async (page) => {
            const car = () => page.evaluate(() => window.props().find((p) => p.extra && p.kind === 11));
            await page.evaluate(() => window.warp(0, 1.3, 211)); await wait(400); await look(page, Math.PI, -0.1); await page.evaluate(() => window.give(11)); await wait(500);
            for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, -200); await wait(40); } await wait(900); await page.mouse.click(640, 360, { button: "right" }); await wait(9000);
            const sunk = await car(); check("a car sinks to the seabed and lies there while somebody looks", !!sunk && sunk.at[1] < -6 && !sunk.moving, sunk?.at.map(r1));
            await page.evaluate(() => window.warp(0, 1.3, -60)); await look(page, 0, 0); await wait(1500); check("it goes once nobody does", !(await car()), (await car())?.at);
        }),
        part("city ducks", async (page) => {
            const id = await page.evaluate(() => window.ducks().filter((d) => d.npc).sort((a, b) => b.at[2] - a.at[2])[0].id); await page.evaluate((i) => window.toss(0, 28, 62, i), id); await wait(3500);
            const at = (await page.evaluate((i) => window.ducks().find((d) => d.id === i), id)); await wait(18000); const then = await page.evaluate((i) => window.ducks().find((d) => d.id === i), id);
            check("a city duck in the sea swims home", at.swimming && Math.hypot(at.at[0], at.at[2]) > 180 && !then.swimming && Math.hypot(then.at[0], then.at[2]) < 222, { from: at.at.map(r1), to: then.at.map(r1), swimming: then.swimming });
        }),
    ]);
} finally { console.log(results.join("\n")); if (errors.length) console.log("errors:", [...new Set(errors)].slice(0, 5).join("\n").slice(0, 3000)); await server.close(); }
process.exit(results.some((r) => r.startsWith("FAIL")) ? 1 : 0);

// Movement, telekinesis and impacts against the tuning tables.
import { key, launch, open, serve, STAND, stats, wait } from "./lib.mjs";

const errors = [], results = [];
const check = (name, ok, got) => results.push(`${ok ? "ok  " : "FAIL"} ${name}: ${JSON.stringify(got)}`);
const near = (a, b, by) => Math.abs(a - b) <= by;
const server = await serve(4180), browser = await launch();
try {
    const page = await open(browser, server.url + "?test", errors);
    console.log(JSON.stringify(await page.evaluate(() => window.counts())));
    await wait(1500);
    const start = await page.evaluate(() => window.mine());
    check("stands at the start on the ground", start.grounded && near(start.at[2], 18, 0.6) && near(start.at[1], STAND, 0.06), start.at);
    await page.evaluate(() => { const t = { top: -9, fast: 0, log: [] }; window.track = t; setInterval(() => { const m = window.mine(); if (!m) return; t.top = Math.max(t.top, m.at[1]); t.fast = Math.max(t.fast, Math.hypot(m.pre[0], m.pre[2])); }, 4); });
    const reset = () => page.evaluate(() => { window.track.top = -9; window.track.fast = 0; });
    const track = () => page.evaluate(() => ({ ...window.track }));

    await reset(); await key(page, "KeyD", 500);
    check("walks at 9.5", near((await track()).fast, 9.5, 0.05), (await track()).fast);
    await reset(); await page.keyboard.down("ShiftLeft"); await key(page, "KeyA", 400); await page.keyboard.up("ShiftLeft");
    check("sprints at 14.5", near((await track()).fast, 14.5, 0.05), (await track()).fast);
    await wait(300);
    const g = (await page.evaluate(() => window.mine())).at[1];
    await reset(); await key(page, "Space", 60); await wait(900);
    check("jumps about 1.3 m", near((await track()).top - g, 1.33, 0.15), (await track()).top - g);
    await reset(); await page.keyboard.down("ShiftLeft"); await key(page, "Space", 1700); await wait(200); await page.keyboard.up("ShiftLeft"); await wait(2600);
    check("full telekinetic jump about 11.6 m", near((await track()).top - g, 11.6, 0.7), (await track()).top - g);

    // Grab a crate, lift it, throw it at a wall
    await page.evaluate(() => window.warp(0, 1.25, 18)); await wait(500);
    const crate = await page.evaluate(() => window.props().filter((p) => p.kind === 1)[0]);
    await page.evaluate((c) => { window.warp(c.at[0], 1.25, c.at[2] + 7); }, crate); await wait(400);
    await page.evaluate((c) => window.face(...c.at), crate); await wait(120);
    const aim = await page.evaluate(() => window.mine());
    check("sees the crate", aim.aim, aim.aim);
    await page.keyboard.press("KeyE"); await wait(900);
    const held = await page.evaluate(() => ({ me: window.mine(), it: window.props().find((p) => p.holder) }));
    check("holds it 5 m above where it was", held.me.hold && held.it && near(held.it.at[1], crate.at[1] + 5, 0.4), held.it?.at);
    console.log(errors.slice(0, 6).join("\n"));
    console.log(JSON.stringify(stats(await page.evaluate(() => window.takeTimes()))));
} finally {
    console.log(results.join("\n"));
    if (errors.length) console.log("errors:", errors.length, errors.slice(0, 4).join("\n"));
    await browser.close(); await server.close();
}

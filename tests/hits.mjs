// Things thrown at the player: dead center, just grazing, and right after a light bump. Each has to knock them over, and only a weak one shoves.
import { launch, open, serve, wait } from "./lib.mjs";

const errors = [], results = [], server = await serve(4203), browser = await launch(), CRATE = 1, CONE = 2, MELON = 44;
/** What is thrown, how fast, how far off center, whether it knocks over, and what bumps into the player how long before. */
const throws = [
    ["a crate at 8 m/s only shoves", CRATE, 8, 0, false], ["a crate at 14 m/s", CRATE, 14, 0, true], ["a crate at 85 m/s", CRATE, 85, 0, true],
    // These went through the player, or counted as leaving, because they pass in one tick
    ["a cone at 60 m/s, off center", CONE, 60, 0.3, true], ["a cone at 85 m/s, grazing", CONE, 85, 0.6, true], ["a melon at 45 m/s, grazing", MELON, 45, 0.6, true], ["a crate at 60 m/s, grazing", CRATE, 60, 0.6, true],
    ["a crate just after a light bump", CRATE, 45, 0, true, 90], ["a faster one just after a light bump", CRATE, 85, 0, true, 140],
];
async function play(list, n) {
    const page = await open(browser, server.url + "?test", errors, `page ${n}`, { width: 480, height: 270 });
    await page.evaluate(() => { Object.defineProperty(window.input, "locked", { get: () => true }); });
    for (const [name, kind, speed, off, over, bump] of list) {
        const got = await page.evaluate(async ([kind, speed, off, bump]) => {
            const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); window.warp(0, 1.25, 27); await sleep(350);
            const a = window.mine().at, t = 5 / speed, y = a[1] - 0.6;
            if (bump) { window.peltAt(44, a[0] + 1.5, a[1], a[2], -7, 1.5, 0); await sleep(bump); }
            window.peltAt(kind, a[0] + 5, y, a[2] + off, -speed, 16 * t, 0);
            let down = false, moved = 0; for (const end = performance.now() + 900; performance.now() < end; await sleep(8)) { const m = window.mine(); down ||= m.state === 1; moved = Math.max(moved, Math.hypot(m.at[0] - a[0], m.at[2] - a[2])); }
            return { down, moved: +moved.toFixed(1) };
        }, [kind, speed, off, bump]);
        results.push(`${got.down === over && got.moved > 0.4 ? "ok  " : "FAIL"} ${name}: ${JSON.stringify(got)}`);
        // What lies around would be in the way of the next one
        await page.keyboard.down("KeyR"); await wait(1750); await page.keyboard.up("KeyR"); await wait(250);
    }
}
try { await Promise.all([0, 1, 2].map((n) => play(throws.filter((_, i) => i % 3 === n), n))); } finally {
    console.log(results.join("\n")); if (errors.length) console.log("FAIL errors:", errors.length, [...new Set(errors)].slice(0, 4).join("\n"));
    await browser.close(); await server.close();
}

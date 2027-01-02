// A player who holds another and then disappears: closing the tab, and a browser that just dies.
import { launch, open, serve, STAND, wait } from "./lib.mjs";

const errors = [], results = [];
const check = (name, ok, got) => results.push(`${ok ? "ok  " : "FAIL"} ${name}: ${JSON.stringify(got)}`);
const server = await serve(4184);
async function run(name, goodbye) {
    const browsers = await Promise.all([launch(), launch()]);
    try {
        const host = await open(browsers[0], server.url + "?test&host", errors, name + " host");
        await host.waitForFunction(() => window.sim.status.room, null, { timeout: 15000 });
        const code = await host.evaluate(() => window.sim.status.room);
        const guest = await open(browsers[1], `${server.url}?test&join=${code}`, errors, name + " guest");
        await guest.waitForFunction(() => window.sim.status.state === "connected" && window.ducks().filter((d) => !d.npc).length === 2, null, { timeout: 15000 });
        await Promise.all([host.evaluate(() => window.warp(3, 1.25, 20)), guest.evaluate(() => window.warp(3, 1.25, 14))]); await wait(700);
        const id = await host.evaluate(() => window.mine().id);
        await guest.evaluate((i) => { const d = window.ducks().find((x) => x.id === i); window.face(...d.at); }, id); await wait(150);
        await guest.keyboard.press("KeyE"); await wait(700);
        const held = await host.evaluate(() => window.mine());
        check(`${name}: held 2 m up`, held.state === 2 && Math.abs(held.at[1] - STAND - 2) < 0.3, held.at);
        const t = Date.now();
        await goodbye(guest, browsers[1]);
        const free = await host.waitForFunction(() => window.mine().holder === 0 && window.mine().state === 0, null, { timeout: 20000 }).then(() => true, () => false);
        check(`${name}: let go`, free, { ms: Date.now() - t, players: await host.evaluate(() => window.ducks().filter((d) => !d.npc).length) });
    } catch (e) { results.push(`FAIL ${name} stopped: ${e.message.split("\n")[0]}`); } finally { await Promise.all(browsers.map((b) => b.close().catch(() => {}))); }
}
try { await Promise.all([run("tab closed", (page) => page.close({ runBeforeUnload: true })), run("browser killed", (_, browser) => browser.close())]); } finally {
    console.log(results.join("\n"));
    const real = errors.filter((e) => !e.includes("which camera"));
    if (real.length) console.log("errors:", [...new Set(real)].slice(0, 5).join("\n").slice(0, 1500));
    await server.close();
}
process.exit(results.some((r) => r.startsWith("FAIL")) ? 1 : 0);

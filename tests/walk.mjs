// Walks over the footbridge, a hill and the fountain's edge, and off the end of the pier.
import { launch, open, serve, STAND, wait } from "./lib.mjs";
const errors = [], results = [], server = await serve(4189), browser = await launch();
const check = (n, ok, v) => results.push(`${ok ? "ok  " : "FAIL"} ${n}: ${JSON.stringify(v)}`);
async function part(run) { const page = await open(browser, server.url + "?test", errors); await page.evaluate(() => { Object.defineProperty(window.input, "locked", { get: () => true }); }); await wait(300); try { await run(page); } catch (e) { results.push("FAIL stopped: " + e.message.split("\n")[0]); } await page.close(); }
const walk = async (page, from, yaw, ms, keys = ["KeyW"]) => {
    await page.evaluate(([x, y, z, yaw]) => { window.warp(x, y, z); window.input.yaw = yaw; window.input.pitch = 0; window.path = []; }, [...from, yaw]); await wait(500);
    for (const k of keys) await page.keyboard.down(k); const end = Date.now() + ms, path = [];
    while (Date.now() < end) { const m = await page.evaluate(() => { const d = window.mine(); return [...d.at, d.state, d.grounded ? 1 : 0]; }); path.push(m); await wait(40); }
    for (const k of keys) await page.keyboard.up(k); return path;
};
try {
    await part(async (page) => { const p = await walk(page, [-63, 1.25, 86], 0, 4700), top = Math.max(...p.map((a) => a[1])), last = p.at(-1); check("walks over the footbridge", top > STAND + 2.7 && last[2] < 46 && last[1] < 1.6, { top: +top.toFixed(2), end: last.slice(0, 3).map((n) => +n.toFixed(1)) }); check("stays on its feet on the bridge", p.filter((a) => a[4]).length / p.length > 0.95, +(p.filter((a) => a[4]).length / p.length).toFixed(2)); });
    await part(async (page) => { const p = await walk(page, [-38, 1.25, 50], 0, 3000), top = Math.max(...p.map((a) => a[1])); check("walks over a hill", top > STAND + 1.9 && p.at(-1)[2] < 26, { top: +top.toFixed(2), end: +p.at(-1)[2].toFixed(1) }); });
    await part(async (page) => { const p = await walk(page, [6, 1.35, 201], -Math.PI / 2, 1700, ["KeyW", "ShiftLeft"]); await wait(1200); const at = (await page.evaluate(() => window.mine())).at; check("it stays in the sea", at[0] > 11 && Math.abs(at[1] + 0.45) < 0.4, { far: +Math.max(...p.map((a) => a[0])).toFixed(1), at: at.map((n) => +n.toFixed(1)) }); });
    await part(async (page) => { const p = await walk(page, [0, 1.25, 12], 0, 1500, ["KeyW"]); check("the fountain stops it", p.at(-1)[2] > -2.5, +p.at(-1)[2].toFixed(2)); });
} finally { console.log(results.join("\n")); if (errors.length) console.log([...new Set(errors)].slice(0, 4).join("\n").slice(0, 1500)); await browser.close(); await server.close(); }

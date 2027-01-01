// Screenshots of throws, holes, collapses and ducks. They are the moments the game is about.
import { mkdirSync } from "node:fs";
import { launch, open, serve, wait } from "./lib.mjs";
const OUT = process.env.SHOTS ?? "/private/tmp/claude-501/s/138362612119/scratchpad/shots";
mkdirSync(OUT, { recursive: true });
const errors = [], server = await serve(4186);
const only = process.argv.slice(2);
async function part(name, run) {
    if (only.length && !only.includes(name)) return;
    const browser = await launch();
    try {
        const page = await open(browser, server.url + "?test", errors, name, { width: 1920, height: 1080 });
        await page.evaluate(() => { Object.defineProperty(window.input, "locked", { get: () => true }); window.input.enabled = true; document.body.classList.add("playing"); });
        await wait(800); await run(page, (n) => page.screenshot({ path: `${OUT}/${n}.jpg`, type: "jpeg", quality: 82 }));
    } catch (e) { console.log(name, "stopped:", e.message.split("\n")[0]); } finally { await browser.close(); }
}
const look = (page, a, b) => page.evaluate(([a, b]) => { window.free.on = true; window.free.at.set(...a); window.free.to.set(...b); }, [a, b]);
const pick = (page, test) => page.evaluate((t) => window.buildings().filter((b) => new Function("b", "return " + t)(b))[0], test);
async function stand(page, b, from, height, kind) {
    const front = b.at[2] + b.n[2] * 1.5;
    await page.evaluate(([x, z]) => window.warp(x, 1.25, z), [b.at[0], front + from]); await wait(150);
    await page.evaluate(([x, y, z]) => window.face(x, y, z), [b.at[0], height, front]); await wait(80);
    await page.evaluate((k) => window.give(k), kind); await wait(600);
    return front;
}
const toss = async (page, ms = 1600) => { await page.mouse.down(); await wait(ms); await page.mouse.up(); };
try {
    await Promise.all([
        part("tower", async (page, shot) => {
            const b = await pick(page, "b.style === 0 && b.at[2] < -70 && b.at[2] > -95");
            const front = await stand(page, b, 12, 8, 11);
            await shot("hold-car"); await page.mouse.down(); await wait(1450); await shot("charged"); await wait(100); await page.mouse.up(); await wait(140); await shot("tower-hit"); await wait(260); await shot("tower-hit-2");
            await wait(1600); await look(page, [b.at[0] + 3, 9, front + 11], [b.at[0] - 0.5, 8, front - 4]); await wait(300); await shot("tower-hole");
        }),
        part("inside", async (page, shot) => {
            const b = await pick(page, "b.style === 2 && b.n[1] >= 5 && Math.abs(b.at[0]) < 60");
            const front = await stand(page, b, 9, 4, 1);
            await toss(page, 900); await wait(2000); await look(page, [b.at[0] + 2, 5.5, front + 6.5], [b.at[0], 4.6, front - 4]); await wait(300); await shot("shop-hole");
        }),
        part("collapse", async (page, shot) => {
            const b = await pick(page, "b.style === 1 && b.n[1] >= 14 && b.at[2] < -30");
            await look(page, await page.evaluate(([x, z]) => window.clearView(x, 18, z, 62, 30), [b.at[0], b.at[2]]), [b.at[0], 20, b.at[2]]);
            for (let i = 0; i < 9; i++) {
                await stand(page, b, 10, 3, 11); await page.evaluate((x) => { window.input.yaw += x; }, ((i % 3) - 1) * 0.42); await toss(page, 1550); await wait(300);
                let falling = 0;
                for (let n = 0; n < 9; n++) { falling = (await page.evaluate(() => window.counts())).sections; if (falling) break; await wait(70); }
                if (falling) { await wait(700); await shot("collapse-1"); await wait(900); await shot("collapse-2"); await wait(2500); await shot("collapse-3"); break; }
            }
        }),
        part("flock", async (page, shot) => {
            await page.evaluate(() => window.warp(3, 1.25, 14)); await page.evaluate(() => { window.input.third = true; }); await wait(500);
            for (let i = 0; i < 4; i++) {
                const d = await page.evaluate(() => { const me = window.mine().at; return window.ducks().filter((d) => d.npc && d.state === 0).sort((a, b) => Math.hypot(a.at[0] - me[0], a.at[2] - me[2]) - Math.hypot(b.at[0] - me[0], b.at[2] - me[2]))[0]; });
                await page.evaluate((a) => window.face(...a), d.at); await wait(60); await page.evaluate((a) => window.face(...a), d.at); await page.keyboard.press("e"); await wait(500); if ((await page.evaluate(() => window.mine())).hold) { await shot("hold-duck"); break; }
            }
            const o = await page.evaluate(() => window.ducks().filter((d) => d.npc && d.state === 0 && !d.holder).sort((a, b) => Math.hypot(a.at[0] - 3, a.at[2] - 14) - Math.hypot(b.at[0] - 3, b.at[2] - 14))[0]);
            await page.evaluate((a) => window.face(...a), o.at); await page.mouse.down(); await wait(800); await page.evaluate((id) => { const o = window.ducks().find((d) => d.id === id); window.face(...o.at); }, o.id); await wait(40); await page.mouse.up(); await wait(330); await shot("throw-duck");
        }),
        part("duck", async (page, shot) => {
            await page.evaluate(() => window.warp(3, 1.25, 12)); await page.evaluate(() => { window.input.third = true; window.input.yaw = 0.3; window.input.pitch = -0.05; }); await wait(900); await shot("third");
            const d = (await page.evaluate(() => window.mine())).at;
            await look(page, [d[0] - 1.9, 1.7, d[2] - 3.1], [d[0], 1.25, d[2]]); await wait(200); await shot("duck-front");
            await look(page, [d[0] + 3, 1.6, d[2] + 1.6], [d[0], 1.2, d[2]]); await wait(200); await shot("duck-side");
        }),
    ]);
} finally { if (errors.length) console.log([...new Set(errors)].slice(0, 6).join("\n").slice(0, 2500)); await server.close(); }

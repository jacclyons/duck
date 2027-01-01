// Screenshots at 1920 x 1080 from fixed places. node tests/shots.mjs [names...]
import { mkdirSync } from "node:fs";
import { launch, open, serve, wait } from "./lib.mjs";

const OUT = process.env.SHOTS ?? "/private/tmp/claude-501/s/138362612119/scratchpad/shots";
mkdirSync(OUT, { recursive: true });
export const VIEWS = {
    plaza: [[9, 4, 21], [-3, 2.5, -8]], downtown: [[4, 2.4, -18], [-4, 42, -75]], park: [[-32, 7, 92], [-68, 1, 56]], beach: [[40, 7, 150], [-10, 4, 118]],
    street: [[21, 3.2, 40], [22, 5, -40]], sky: [[-60, 70, 190], [10, 10, -20]], campus: [[62, 8, 64], [92, 3, 92]], shops: [[46, 3, 20], [36, 4, 34]], pier: [[10, 5, 168], [0, 1, 206]], bridge: [[-46, 4, 84], [-66, 1.5, 58]], fountain: [[5, 3.2, 3], [0, 2.4, -7]], top: [[0, 330, 120], [0, 0, 5]], sun: [[-20, 3, 60], [0, 0, 0]], roofs: [[-95, 30, 30], [-60, 8, -10]],
};
const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(VIEWS);
const errors = [], server = await serve(+(process.env.PORT ?? 4185)), browser = await launch();
try {
    const page = await open(browser, server.url + "?test", errors, "shots", { width: 1920, height: 1080 });
    await wait(1500);
    for (const n of names) {
        await page.evaluate(([a, b]) => { window.free.on = true; window.free.at.set(...a); window.free.to.set(...b); }, n === "sun" ? [VIEWS[n][0], await page.evaluate((a) => { const s = window.stage.sun.position.clone().sub(window.stage.sun.target.position).normalize(); return [a[0] + s.x + 0.18, a[1] + s.y * 0.72, a[2] + s.z]; }, VIEWS[n][0])] : VIEWS[n]);
        await wait(350);
        const info = await page.evaluate(() => ({ calls: window.renderer.info.render.calls, tris: window.renderer.info.render.triangles }));
        await page.screenshot({ path: `${OUT}/${n}.jpg`, type: "jpeg", quality: 82 });
        console.log(n, JSON.stringify(info));
    }
} finally { if (errors.length) console.log([...new Set(errors)].slice(0, 6).join("\n").slice(0, 2500)); await browser.close(); await server.close(); }

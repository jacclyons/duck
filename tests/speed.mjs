// Frame rate in a real window on the graphics card. node tests/speed.mjs
import { chromium } from "playwright";
import { serve, stats, wait } from "./lib.mjs";
const server = await serve(4188), size = { width: 1920, height: 1080 };
const browser = await chromium.launch({ channel: "chrome", headless: false, args: ["--mute-audio", "--window-size=1920,1167", "--window-position=0,0", ...(process.argv.includes("free") ? ["--disable-frame-rate-limit", "--disable-gpu-vsync"] : [])] });
try {
    const page = await browser.newPage({ viewport: size }); page.on("pageerror", (e) => console.log("error:", e.message));
    await page.goto(server.url + "?test"); await page.waitForFunction(() => window.mine?.(), null, { timeout: 15000 });
    await page.evaluate(() => { Object.defineProperty(window.input, "locked", { get: () => true }); window.log = []; window.gaps = []; let last = performance.now(); const f = () => { const n = performance.now(); window.gaps.push(n - last); last = n; window.log.push(window.renderer.info.render.calls); requestAnimationFrame(f); }; f(); });
    console.log("pixel ratio", await page.evaluate(() => window.renderer.getPixelRatio()), "quality", await page.evaluate(() => window.stage.quality), "screen", await page.evaluate(() => `${devicePixelRatio} ${screen.width}x${screen.height}`));
    const measure = async (name, ms) => { await page.evaluate(() => { window.gaps.length = 0; window.log.length = 0; window.takeTimes(); }); await wait(ms); const r = await page.evaluate(() => ({ g: window.gaps.slice(2), c: window.log, t: window.takeTimes(), k: window.renderer.info.render.triangles })); const g = stats(r.g), t = stats(r.t); console.log(name.padEnd(16), `${(1000 / g.avg).toFixed(0)} fps, p95 ${g.p95}, p99 ${g.p99}, max ${g.max} ms | match avg ${t.avg} p95 ${t.p95} max ${t.max} | calls ${Math.max(...r.c)}, ${(r.k / 1e6).toFixed(1)}M triangles`); };
    await wait(1500); await measure("plaza", 1500);
    await page.evaluate(() => { window.warp(-20, 1.25, 20); window.input.yaw = 0.2; }); await wait(600); await measure("street north", 1500);
    await page.evaluate(() => { window.free.on = true; window.free.at.set(-60, 70, 190); window.free.to.set(10, 10, -20); }); await wait(300); await measure("whole island", 1500); await page.evaluate(() => { window.free.on = false; });
    const b = await page.evaluate(() => window.buildings().find((b) => b.style === 1 && b.n[1] >= 14 && b.at[2] < -30)), front = b.at[2] + b.n[2] * 1.5;
    await page.evaluate(() => { window.takeTimes(); window.gaps.length = 0; window.log.length = 0; }); let fell = false;
    for (let i = 0; i < 9 && !fell; i++) {
        await page.evaluate(([x, z]) => window.warp(x, 1.25, z), [b.at[0], front + 10]); await wait(120); await page.evaluate(([x, z]) => { window.face(x, 3, z); }, [b.at[0], front]); await wait(60); await page.evaluate(() => window.give(11)); await wait(250); await page.evaluate((o) => { window.input.yaw += o; }, ((i % 3) - 1) * 0.42); await wait(250); await page.mouse.down(); await wait(1500); await page.mouse.up();
        for (let n = 0; n < 24 && !fell; n++) { fell = (await page.evaluate(() => window.counts())).sections > 0; await wait(70); }
    }
    const r = await page.evaluate(() => ({ g: window.gaps.slice(2), t: window.takeTimes() })); console.log("throwing cars".padEnd(16), JSON.stringify(stats(r.g)), "match", JSON.stringify(stats(r.t)));
    console.log("collapse:", fell); await measure("collapse", 4000); console.log(JSON.stringify(await page.evaluate(() => window.counts())));
} finally { await browser.close(); await server.close(); }

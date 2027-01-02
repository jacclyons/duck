// What every test shares: one dev server, browsers, and a few helpers.
import { chromium } from "playwright";
import { createServer } from "vite";

// A suite that prints a failure also ends with an error
const print = console.log;
console.log = (...what) => { if (what.some((w) => typeof w === "string" && /^FAIL/m.test(w))) process.exitCode = 1; print(...what); };

/** How high the middle of a duck is above what it stands on: half of DUCK_HEIGHT. */
export const STAND = 0.9;
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** PORT takes the place of the test's own port, for when something else has that one. */
export async function serve(usual = 4173) {
    const port = Number(process.env.PORT ?? usual);
    process.env.VITE_PURRNET_KEY = ""; // the rooms of a test never show in the real list
    const server = await createServer({ server: { port, strictPort: true, hmr: false, watch: null }, logLevel: "error" });
    await server.listen();
    return { url: `http://localhost:${port}/`, close: () => server.close() };
}
export const launch = (...more) => chromium.launch({ channel: "chrome", args: ["--use-angle=metal", "--enable-gpu", "--mute-audio", ...more] });
export async function open(browser, url, errors, name = "page", size = { width: 1280, height: 720 }) {
    const page = await browser.newPage({ viewport: size });
    let broke;
    const broken = new Promise((_, no) => { broke = no; });
    broken.catch(() => {});
    page.on("pageerror", (e) => { errors.push(`${name}: ${e.message}`); broke(new Error(`${name}: ${e.message}`)); });
    page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") errors.push(`${name}: ${m.text()}`); });
    await page.goto(url);
    await Promise.race([page.waitForFunction(() => window.mine?.(), null, { timeout: 15000 }), broken]);
    return page;
}
export const stats = (list) => {
    const s = [...list].sort((a, b) => a - b), at = (q) => +(s[Math.floor(q * (s.length - 1))] ?? 0).toFixed(2);
    return { frames: s.length, avg: +(s.reduce((a, b) => a + b, 0) / (s.length || 1)).toFixed(2), p95: at(0.95), p99: at(0.99), max: at(1) };
};
export const key = async (page, code, ms) => { await page.keyboard.down(code); await wait(ms); await page.keyboard.up(code); };

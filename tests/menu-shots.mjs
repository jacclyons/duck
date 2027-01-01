// Screenshots of the menu, the pause menu and the HUD, as a player sees them.
import { mkdirSync } from "node:fs";
import { launch, serve, wait } from "./lib.mjs";
const OUT = process.env.SHOTS ?? "/private/tmp/claude-501/s/138362612119/scratchpad/shots";
mkdirSync(OUT, { recursive: true });
const errors = [], server = await serve(4187), browser = await launch();
try {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } }), shot = (n) => page.screenshot({ path: `${OUT}/${n}.jpg`, type: "jpeg", quality: 82 });
    page.on("pageerror", (e) => errors.push(e.message)); page.on("console", (m) => { if (["error", "warning"].includes(m.type())) errors.push(m.text()); });
    const t0 = Date.now(); await page.goto(server.url); await page.waitForSelector(".tiles", { timeout: 20000 }); console.log("menu after", Date.now() - t0, "ms"); await wait(1400); await shot("menu");
    await page.click("text=Settings"); await wait(300); await shot("menu-settings"); await page.click(".back");
    await page.click("text=How to Play"); await wait(300); await shot("menu-help"); await page.click(".back");
    await page.click("text=Join"); await page.fill("input.code", "ZZZZZZ"); await page.click("text=Join Game"); await page.waitForSelector(".why:not([hidden])", { timeout: 20000 }); await shot("menu-join");
    await page.click(".back"); await page.click("text=New Game"); await wait(900); await shot("menu-maps"); await page.click("text=Sunset Keys"); await wait(1500); await shot("menu-maps-keys"); await page.click("text=Mount Waddle"); await wait(1500); await shot("menu-maps-peak"); await page.keyboard.press("Enter"); await page.waitForSelector("p.code, .why", { timeout: 20000 }); await wait(200); await shot("menu-room");
    await page.click("button.main"); await wait(1500); await shot("play");
    console.log("locked:", await page.evaluate(() => document.pointerLockElement?.id ?? "no"), "menu hidden:", await page.evaluate(() => document.querySelector("#menu").hidden));
    await page.evaluate(() => document.exitPointerLock()); await wait(500); await shot("pause");
    await page.click("text=Resume"); await wait(1800); console.log("resumed:", await page.evaluate(() => document.pointerLockElement?.id ?? "no"));
} catch (e) { console.log("stopped:", e.message.split("\n")[0]); } finally { if (errors.length) console.log([...new Set(errors)].slice(0, 8).join("\n").slice(0, 2500)); await browser.close(); await server.close(); }

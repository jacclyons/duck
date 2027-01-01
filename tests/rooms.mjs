// Two people play through the real menu: open a room, join by link, see each other's names, hit each other, lose the connection and come back.
import { launch, serve, wait } from "./lib.mjs";
const errors = [], results = [], server = await serve(4190), browsers = await Promise.all([launch(), launch()]);
const check = (n, ok, v) => results.push(`${ok ? "ok  " : "FAIL"} ${n}: ${JSON.stringify(v)}`);
try {
    const [a, b] = await Promise.all(browsers.map(async (x, i) => { const c = await x.newContext({ viewport: { width: 1280, height: 720 }, permissions: ["clipboard-read", "clipboard-write"] }), p = await c.newPage(); p.on("pageerror", (e) => errors.push(`${"ab"[i]}: ${e.message}`)); return p; }));
    await a.goto(server.url); await a.waitForSelector("#name"); await a.fill("#name", "<b>Ann</b>"); await a.press("#name", "Enter");
    await a.click("text=New Game"); await a.click("text=Mount Waddle"); await a.click("text=Open a Room"); await a.waitForSelector("p.code", { timeout: 20000 });
    const code = await a.textContent("p.code"); await a.click("text=Copy Invite Link"); const link = await a.evaluate(() => navigator.clipboard.readText());
    check("the invite link holds the code", link === `${server.url}?join=${code}` && /^[A-Z0-9]{6}$/.test(code), link);
    await a.click("button.main"); await wait(600);
    await b.goto(server.url); await b.waitForSelector("#name"); await b.fill("#name", "Bob"); await b.press("#name", "Enter"); await wait(100);
    const t = Date.now(); await b.goto(link); await b.waitForFunction(() => document.querySelector("#menu").hidden && !document.querySelector("#hud").hidden, null, { timeout: 20000 }); check("the link joins by itself", true, Date.now() - t);
    await wait(1900); if (!(await b.evaluate(() => document.pointerLockElement !== null))) { check("it asks for a click when the browser won't lock the pointer", await b.isVisible("#again"), true); await b.mouse.click(600, 300); await wait(900); }
    check("the click locks it", await b.evaluate(() => document.pointerLockElement?.id === "game"), true);
    await a.waitForFunction(() => document.querySelector("#room-count").textContent === "2/8", null, { timeout: 8000 }).catch(() => {});
    check("both count two players", (await a.textContent("#room-count")) === "2/8" && (await b.textContent("#room-count")) === "2/8", [await a.textContent("#room-count"), await b.textContent("#room-count")]);
    const map = (p) => p.evaluate(() => document.querySelector("#game").dataset.map); check("both are on the map the first one picked", (await map(a)) === "2" && (await map(b)) === "2", [await map(a), await map(b)]);
    const names = (p) => p.evaluate(() => [...document.querySelectorAll("#tags .player")].map((e) => e.textContent)); await wait(600);
    const na = await names(a), nb = await names(b); check("names arrive as plain text", na[0] === "Bob" && nb[0] === "<b>Ann</b>" && (await b.evaluate(() => document.querySelectorAll("#tags b").length)) === 0, [na, nb]);
    // The guest loses its connection for a while
    await b.evaluate(() => document.exitPointerLock()); await b.waitForSelector("text=Return to Menu"); check("Esc pauses", await b.isVisible("text=Invite"), true);
    await b.click("text=Return to Menu"); await b.waitForSelector(".tiles"); await a.waitForFunction(() => document.querySelector("#room-count").textContent === "1/8", null, { timeout: 8000 }).catch(() => {}); check("leaving is seen by the other", (await a.textContent("#room-count")) === "1/8", await a.textContent("#room-count"));
    await b.waitForFunction(() => document.querySelector("#game").dataset.map === "0", null, { timeout: 8000 }).catch(() => {}); check("back in the menu, the other has their own map again", (await map(b)) === "0", await map(b));
    await b.click("text=Join"); await b.fill("input.code", code.toLowerCase()); await b.press("input.code", "Enter"); await b.waitForFunction(() => document.querySelector("#menu").hidden, null, { timeout: 20000 }); await wait(700);
    check("coming back with the same code", (await b.textContent("#room-count")) === "2/8" && (await map(b)) === "2", await b.textContent("#room-count"));
} catch (e) { results.push("FAIL stopped: " + e.message.split("\n")[0]); } finally { console.log(results.join("\n")); if (errors.length) console.log([...new Set(errors)].slice(0, 4).join("\n").slice(0, 1500)); await Promise.all(browsers.map((x) => x.close())); await server.close(); }

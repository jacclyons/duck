// Plays on a phone's screen with fingers: the menus, every control, two fingers at once, pausing, and what the home screen needs.
import { launch, serve, wait } from "./lib.mjs";
const errors = [], results = [], server = await serve(4198), browser = await launch(), SHOTS = process.env.SHOTS;
const check = (n, ok, v) => results.push(`${ok ? "ok  " : "FAIL"} ${n}: ${JSON.stringify(v)}`);
const phone = async (width, height, query = "") => {
    const c = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }), p = await c.newPage(), cdp = await c.newCDPSession(p), on = new Map();
    p.on("pageerror", (e) => errors.push(e.message));
    // As Safari on an iPhone says it, so the line about the Home Screen shows too
    await p.addInitScript(() => { Object.defineProperty(navigator, "standalone", { value: false }); Object.defineProperty(navigator, "maxTouchPoints", { value: 5 }); }); await p.goto(server.url + query);
    const send = (type) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: [...on].map(([id, [x, y]]) => ({ id, x, y })) });
    return { p, shot: (n) => SHOTS && p.screenshot({ path: `${SHOTS}/phone-${n}.jpg`, type: "jpeg", quality: 82 }),
        at: async (name) => { const b = await p.locator(`#touch [data-do="${name}"]`).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; },
        down: async (id, at) => { on.set(id, at); await send("touchStart"); }, slide: async (id, to, steps = 6) => { const [x, y] = on.get(id); for (let i = 1; i <= steps; i++) { on.set(id, [x + ((to[0] - x) * i) / steps, y + ((to[1] - y) * i) / steps]); await send("touchMove"); await wait(16); } },
        up: async (id) => { on.delete(id); await send(on.size ? "touchMove" : "touchEnd"); } }; // an end is only for the last finger
};
async function menus() {
    const { p, shot, at, down, up } = await phone(844, 390); await p.waitForSelector(".tiles"); await wait(900); await shot("menu");
    const fits = async (q) => p.evaluate((q) => [...document.querySelectorAll(q)].every((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }), q);
    check("the menu fits", await fits(".tile, .name, .wordmark, .tip"), await p.evaluate(() => [innerWidth, innerHeight]));
    for (const [tile, name] of [["New Game", "new"], ["Shop", "shop"], ["Join", "join"], ["How to Play", "help"], ["Settings", "settings"]]) { await p.tap(`text=${tile}`); await wait(700); await shot(name); if (tile === "New Game") check("so does picking a map", await fits(".map, .btn.main"), true); if (tile === "Shop") { check("the shop fits", await fits(".try, .try canvas, .try .deal, .tab, .purse, .items"), true); await p.tap(".item >> nth=0"); await wait(200); check("and its button", await fits(".try .btn"), await p.textContent(".try .btn")); } if (tile === "Join") check("no keyboard pops up over the rooms", (await p.evaluate(() => document.activeElement.tagName)) !== "INPUT", true); await p.tap(".back"); }
    await p.tap("text=Play Offline"); await wait(200); await p.tap("text=Mount Waddle"); await p.tap("button.main"); await p.waitForSelector("#touch:not([hidden])"); await wait(1500); await shot("play"); check("a tap starts the game, with nothing to click first", await p.isHidden("#again"), true);
    await down(1, await at("pause")); await up(1); await p.waitForSelector("text=Paused"); await wait(200); await shot("pause"); check("the pause button pauses", await p.isHidden("#touch"), await fits(".stack.pause .btn"));
    await p.tap("text=Resume"); await p.waitForSelector("#touch:not([hidden])"); check("and a tap goes on", true, true);
    const m = await p.evaluate(async () => { const m = await (await fetch(document.querySelector("link[rel=manifest]").href)).json(), ok = async (u) => { const i = new Image(); i.src = u; await i.decode(); return i.width; }; return { display: m.display, icons: await Promise.all(m.icons.map((i) => ok(i.src))), apple: await ok(document.querySelector("link[rel=apple-touch-icon]").href), full: document.querySelector("meta[name=apple-mobile-web-app-capable]").content }; });
    check("has what the home screen needs", m.display === "standalone" && m.icons.join() === "192,512,512" && m.apple === 180 && m.full === "yes", m); await p.context().close();
}
async function play() {
    const { p, shot, at, down, slide, up } = await phone(844, 390, "?test"); await p.waitForFunction(() => window.mine?.()); await p.waitForSelector("#touch:not([hidden])"); await wait(500);
    const me = () => p.evaluate(() => { const d = window.mine(); return { at: d.at ?? [d.position.x, d.position.y, d.position.z], hold: !!d.hold, charge: d.charge, yaw: window.input.yaw, pitch: window.input.pitch }; }), far = (a, b) => Math.hypot(a.at[0] - b.at[0], a.at[2] - b.at[2]), walk = async (by) => {
        // The speed once it's going, from the same open place each time: the fountain is in the way further on
        await p.evaluate(() => window.warp(0, 1.25, 26)); await wait(500); await down(1, [150, 280]); await slide(1, [150, 280 - by]); await wait(250); const now = () => p.evaluate(() => [performance.now(), window.mine().at]), [t0, a] = await now(); await wait(350); const [t1, b] = await now(); await up(1); await wait(300); return (Math.hypot(a[0] - b[0], a[2] - b[2]) / (t1 - t0)) * 1000; };
    const slow = await walk(38), fast = await walk(75); check("the stick walks, and sprints at its edge (m/s)", slow > 2 && fast > slow * 1.3, [slow, fast].map((n) => +n.toFixed(1)));
    let a = await me(); await down(2, [520, 150]); await slide(2, [420, 190]); await up(2); let b = await me(); check("a drag looks around", b.yaw > a.yaw + 0.3 && b.pitch < a.pitch - 0.1, [b.yaw - a.yaw, b.pitch - a.pitch].map((n) => +n.toFixed(2)));
    a = await me(); await down(1, [150, 280]); await slide(1, [150, 230]); await down(2, [520, 150]); await slide(2, [480, 150]); await wait(400); b = await me(); await up(2); await up(1); check("both thumbs work at once", far(a, b) > 1.5 && b.yaw > a.yaw + 0.1, [+far(a, b).toFixed(1), +(b.yaw - a.yaw).toFixed(2)]);
    const high = async (name, ms) => { const y = (await me()).at[1]; await down(3, await at(name)); await wait(ms); await up(3); let top = y; for (let i = 0; i < 25; i++) { top = Math.max(top, (await me()).at[1]); await wait(40); } await wait(2200); return top - y; };
    await p.evaluate(() => window.warp(0, 1.25, 18)); await wait(400); const small = await high("jump", 90), big = await high("big", 900); check("both jumps", small > 0.5 && big > small * 2, [small, big].map((n) => +n.toFixed(1)));
    // Grab the nearest loose thing, aim the throw with the same finger, and let go
    const thing = (await p.evaluate(() => window.props())).filter((q) => q.kind === 0 || q.kind === 1 || q.kind === 2).sort((x, y) => Math.hypot(x.at[0], x.at[2] - 30) - Math.hypot(y.at[0], y.at[2] - 30))[0];
    await p.evaluate(([x, y, z]) => window.warp(x, y + 1, z + 6), thing.at); await wait(500); await p.evaluate((t) => window.face(...t), thing.at); await wait(300); await shot("aim");
    await down(3, await at("main")); await up(3); await wait(600); a = await me(); check("Grab picks it up, and becomes Throw", a.hold && (await p.textContent('#touch [data-do="main"]')) === "Throw", a.hold);
    const gap = () => p.evaluate(() => window.mine().holdDistance ?? null), g0 = await gap(); await down(3, await at("far")); await wait(300); await up(3); const g1 = await gap(); check("+ pushes it away", g1 > g0 + 0.5, [g0, g1]);
    await down(3, await at("main")); await wait(500); const spot = await at("main"); await slide(3, [spot[0] - 60, spot[1] - 30]); await wait(200); b = await me(); await shot("throw"); check("a throw can be aimed while it charges", b.charge > 10 && b.yaw > a.yaw + 0.1, { charge: b.charge, turned: +(b.yaw - a.yaw).toFixed(2) });
    await up(3); await wait(400); check("letting go throws it", !(await me()).hold, true);
    await down(3, await at("emotes")); await up(3); await wait(100); await shot("emotes"); check("the emotes open", await p.isVisible('#touch [data-do="emote2"]'), true); await down(3, await at("emote2")); await up(3); await wait(300); const dance = (await p.evaluate(() => window.mine())).emote; check("and one plays", dance === 2 && (await p.isHidden('#touch [data-do="emote2"]')), dance);
    const third = await p.evaluate(() => window.input.third); await down(3, await at("view")); await up(3); await wait(200); check("the camera button switches the view", (await p.evaluate(() => window.input.third)) !== third, !third); await wait(500); await shot("third"); await p.context().close();
}
async function upright() {
    const { p, shot, at, down, up } = await phone(390, 844); await p.waitForSelector(".tiles"); await wait(1500); await shot("up-menu"); const sizes = []; for (const [w, h] of [[390, 844], [393, 793], [393, 695], [375, 667]]) { await p.setViewportSize({ width: w, height: h }); await wait(250); if (h === 695) await shot("up-safari"); if (!(await p.evaluate(() => [...document.querySelectorAll(".tile, .name, .wordmark, .tip")].every((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight; })))) sizes.push(`${w}x${h}`); }
    check("upright, the menu fits every iPhone", !sizes.length, sizes); await p.setViewportSize({ width: 390, height: 844 }); await wait(250); await p.tap("text=New Game"); await wait(900); await shot("up-new"); await p.tap(".back");
    await p.tap(".tile.tall"); await p.waitForSelector(".item"); await p.tap(".item >> nth=2"); await wait(700); await shot("up-shop"); const shop = await p.evaluate(() => [...document.querySelectorAll(".try canvas, .try .btn, .tabs, .items, .item:nth-child(3), .purse")].filter((e) => { const r = e.getBoundingClientRect(); return r.width < 40 || r.height < 20 || r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight; }).map((e) => e.className)); check("upright, the shop fits", !shop.length, shop); await p.tap(".back");
    await p.tap("text=Play Offline"); await p.tap("button.main"); await p.waitForSelector("#touch:not([hidden])"); await wait(1500); await shot("up-play");
    const boxes = await p.evaluate(() => [...document.querySelectorAll("#touch button")].filter((e) => e.offsetWidth).map((e) => { const r = e.getBoundingClientRect(); return [e.dataset.do, r.left, r.top, r.right, r.bottom]; })), hit = boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => a[1] < b[3] && b[1] < a[3] && a[2] < b[4] && b[2] < a[4]).map((b) => `${a[0]}+${b[0]}`));
    check("upright, the buttons are on the screen and apart", hit.length === 0 && boxes.every((b) => b[1] >= 0 && b[3] <= 390 && b[4] <= 844), hit);
    await down(1, await at("pause")); await up(1); await p.waitForSelector("text=Paused"); await p.tap("text=Rebuild the Island"); const told = await p.waitForFunction(() => /rebuilt/.test(document.querySelector("#feed").textContent), null, { timeout: 8000 }).then(() => true, () => false); check("the pause menu rebuilds the island", told, told); await p.context().close();
}
/** Safari on an iPhone on its side leaves 329 px, and shows the line about the Home Screen. */
async function short() {
    const { p, shot } = await phone(852, 329); await p.waitForSelector(".tiles"); await wait(1500); await shot("short-menu");
    const off = (q) => p.evaluate((q) => [...document.querySelectorAll(q)].filter((e) => { const r = e.getBoundingClientRect(); return r.top < 0 || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth; }).map((e) => e.className || e.dataset.do || e.textContent), q);
    let out = await off(".tile, .name, .wordmark, .tip"); check("in Safari's bars, the menu fits with its line about the Home Screen", !out.length && (await p.isVisible(".tip")), out); await p.tap("text=New Game"); await wait(700); await shot("short-new"); out = await off(".map, .btn.main"); check("so does a new game", !out.length, out);
    await p.tap(".back"); await p.tap("text=Play Offline"); await p.tap("button.main"); await p.waitForSelector("#touch:not([hidden])"); await p.evaluate(() => document.querySelector("#touch").classList.add("holding")); await wait(300); await shot("short-play"); out = await off("#touch button, #stick"); check("and every control", !out.length, out); await p.context().close();
}
/** A computer opens a room, and a phone joins it. */
async function friend() {
    const pc = await (await browser.newContext({ viewport: { width: 1000, height: 600 } })).newPage(); pc.on("pageerror", (e) => errors.push(`pc: ${e.message}`)); await pc.goto(server.url); await pc.click("text=New Game"); await pc.click("text=Open a Room"); await pc.waitForSelector("p.code", { timeout: 20000 }); const code = await pc.textContent("p.code"); await pc.click("button.main");
    const { p, shot, at, down, slide, up } = await phone(844, 390, `?test&join=${code}`); await p.waitForFunction(() => window.mine?.() && window.ducks().filter((d) => !d.npc).length === 2, null, { timeout: 20000 }); await p.waitForSelector("#touch:not([hidden])"); await wait(1500);
    const there = () => p.evaluate(() => window.mine().at), a = await there(); await down(1, [150, 280]); await slide(1, [150, 205]); await wait(900); await up(1); await wait(200); await down(3, await at("jump")); await wait(90); await up(3); await wait(1500); const b = await there(); await shot("friend");
    check("a phone plays in a computer's room", Math.hypot(a[0] - b[0], a[2] - b[2]) > 3 && (await pc.textContent("#room-count")) === "2/8", [+Math.hypot(a[0] - b[0], a[2] - b[2]).toFixed(1), await pc.textContent("#room-count")]);
    await p.context().close(); await pc.context().close();
}
for (const part of [menus, play, upright, short, friend]) if (!process.argv[2] || process.argv[2] === part.name) await part().catch((e) => results.push(`FAIL ${part.name} stopped: ${e.message.split("\n")[0]}`));
console.log(results.join("\n")); if (errors.length) console.log([...new Set(errors)].slice(0, 4).join("\n").slice(0, 1200)); await browser.close(); await server.close(); process.exit(results.some((r) => r.startsWith("FAIL")) || errors.length ? 1 : 0);

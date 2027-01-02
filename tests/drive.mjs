// Cars: getting in and out, how fast they go, what they run into, the sea, lying on the roof, and a second player beside the driver.
import { launch, open, serve, wait } from "./lib.mjs";

const errors = [], results = [], server = await serve(4231), browser = await launch(), EAST = Math.PI / 2;
/** The long road north of the plaza, clear of the cars at its curb. */
const ROAD = [-100, 0.1, -19.4, EAST, 0];
const check = (name, ok, got) => results.push(`${ok ? "ok  " : "FAIL"} ${name}: ${JSON.stringify(got)}`);
const shots = process.env.SHOTS, shot = async (page, name) => { if (shots) await page.screenshot({ path: `${shots}/drive-${name}.png` }); };
async function start(name, more = "") {
    const page = await open(browser, `${server.url}?test${more}`, errors, name, { width: 800, height: 450 });
    await page.evaluate(() => {
        Object.defineProperty(window.input, "locked", { get: () => true }); window.input.enabled = true;
        /** The car this duck sits in, or the one nearest to it. */
        window.car = () => { const m = window.mine().at; return window.cars().sort((a, b) => Math.hypot(a.at[0] - m[0], a.at[1] - m[1], a.at[2] - m[2]) - Math.hypot(b.at[0] - m[0], b.at[1] - m[1], b.at[2] - m[2]))[0]; };
        window.upright = () => { const [x, , z] = window.car().turn; return 1 - 2 * (x * x + z * z); };
    });
    return page;
}
const car = (page) => page.evaluate(() => window.car()), me = (page) => page.evaluate(() => window.mine());
const down = async (page, ...keys) => { for (const k of keys) await page.keyboard.down(k); }, up = async (page, ...keys) => { for (const k of keys) await page.keyboard.up(k); };
const park = async (page, ...where) => { await page.evaluate((w) => window.park(...w), where); await wait(350); };
/** The most of something while a few seconds go by. */
const most = (page, what, ms) => page.evaluate(async ([what, ms]) => { const f = new Function(`return ${what}`); let top = -1e9; for (const end = performance.now() + ms; performance.now() < end; await new Promise((r) => setTimeout(r, 15))) top = Math.max(top, f()); return +top.toFixed(2); }, [what, ms]);
const flat = (v) => Math.hypot(v[0], v[2]);

async function doors() {
    const page = await start("doors"), c = (await page.evaluate(() => window.cars()))[0], [, y, , w] = c.turn, a = 2 * Math.atan2(y, w), left = [Math.cos(a), -Math.sin(a)];
    await page.evaluate(([x, z]) => window.warp(x, 1.3, z), [c.at[0] + left[0] * 1.9, c.at[2] + left[1] * 1.9]); await wait(600);
    check("beside a parked car a prompt offers to drive", (await me(page)).lift && (await page.textContent("#hint")).includes("Drive"), await page.textContent("#hint"));
    await page.keyboard.press("KeyF"); await wait(500); let m = await me(page);
    check("F gets in, at the wheel, seen from behind", m.state === 3 && m.place === 0 && await page.evaluate(() => window.input.third), m.state); await shot(page, "in");
    await page.keyboard.press("KeyF"); await wait(700); m = await me(page);
    check("F gets out, onto the ground beside it", m.state === 0 && m.grounded && m.at[1] < 1.3 && Math.hypot(m.at[0] - c.at[0], m.at[2] - c.at[2]) < 2.6 && !(await page.evaluate(() => window.input.third)), m.at);
    await page.evaluate((c) => { window.warp(c[0] + 4, 1.3, c[2] + 4); }, c.at); await wait(400); await page.evaluate((c) => window.face(...c), c.at); await wait(200); await page.keyboard.press("KeyE"); await wait(900);
    check("a parked car can still be picked up", (await me(page)).hold, (await car(page)).at[1]);
    await page.mouse.down(); await wait(1500); await page.mouse.up(); await wait(400); check("and thrown", flat((await car(page)).pre) > 5 || (await page.evaluate((c) => Math.min(...window.cars().map((k) => Math.hypot(k.home[0] - c[0], k.home[2] - c[2]) < 0.1 ? 1 / Math.hypot(k.at[0] - c[0], k.at[2] - c[2], 0.01) : 9)), c.at)) < 0.2, true);
    await park(page, 21, 0.3, 40, 0, Math.PI); const before = await page.evaluate(() => window.upright()); await wait(2200);
    check("a car on its roof gets back onto its wheels", before < -0.8 && (await page.evaluate(() => window.upright())) > 0.9, [before, await page.evaluate(() => window.upright())].map((n) => +n.toFixed(2)));
    await page.evaluate(() => window.input.press("KeyR")); await wait(1800); await page.evaluate(() => window.input.lift("KeyR")); await wait(600); m = await me(page);
    check("rebuilding the island takes the duck out of its car", m.state === 0 && m.place === -1, m.state);
    await page.evaluate(() => { const c = window.cars()[0].at; window.park(c[0], 0.1, c[2] + 8, 0, 0); }); await wait(300); await page.evaluate(() => window.choose(1)); await page.waitForFunction(() => window.map() === 1, null, { timeout: 8000 }); await wait(900); m = await me(page);
    check("so does another map", m.state === 0 && m.place === -1 && (await page.evaluate(() => window.cars().length)) === 1, [m.state, m.at.map(Math.round)]);
    await page.close();
}
async function road() {
    const page = await start("road"); await park(page, ...ROAD);
    await down(page, "KeyW"); const speed = await most(page, "window.car().speed", 2600); check("it reaches 23 m/s", speed > 21.5 && speed < 26, speed); await up(page, "KeyW"); await shot(page, "road");
    await park(page, ...ROAD); await down(page, "KeyW", "ShiftLeft"); const fast = await most(page, "window.car().speed", 1900); check("and 35 with a boost", fast > 31 && fast < 39, fast); await shot(page, "boost");
    await page.keyboard.press("KeyF"); await up(page, "KeyW", "ShiftLeft"); await wait(120); const m = await me(page); check("getting out at that speed is a tumble", m.state === 1 && flat(m.pre) > 15, [m.state, flat(m.pre)]);
    check("and it gets up again", await page.waitForFunction(() => window.mine().state === 0, null, { timeout: 7000 }).then(() => true, () => false), (await me(page)).state);
    await park(page, ...ROAD); await down(page, "KeyW"); await wait(700); const was = await car(page); await down(page, "KeyD"); await wait(450); const now = await car(page); await up(page, "KeyD", "KeyW");
    const head = ([x, y, z, w]) => Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y)); check("D turns it right", Math.sin(head(now.turn) - head(was.turn)) < -0.25 && now.at[2] > was.at[2], +(head(now.turn) - head(was.turn)).toFixed(2));
    await park(page, ...ROAD); await down(page, "KeyS"); const back = await most(page, "-window.car().speed", 1300); await up(page, "KeyS"); check("S backs up", back > 7 && back < 14, back);
    await page.close();
}
async function crash() {
    const page = await start("crash");
    // Drives at something, as a player would, until done says so
    await page.evaluate(() => { window.chase = async (at, done, boost, ms) => {
        const i = window.input, keys = ["KeyW", "KeyA", "KeyD", "ShiftLeft"], end = performance.now() + ms; i.press("KeyW"); if (boost) i.press("ShiftLeft"); let ok = false, top = 0;
        while (performance.now() < end && !(ok = done())) {
            const c = window.car(), t = at(), [x, y, z, w] = c.turn, h = Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y)), to = Math.atan2(t[0] - c.at[0], t[2] - c.at[2]), off = Math.atan2(Math.sin(to - h), Math.cos(to - h)); top = Math.max(top, c.speed);
            for (const [k, on] of [["KeyA", off > 0.05], ["KeyD", off < -0.05]]) if (on) i.press(k); else i.lift(k);
            await new Promise((r) => setTimeout(r, 12));
        }
        for (const k of keys) i.lift(k); return { ok, top: +top.toFixed(1), now: +window.car().speed.toFixed(1) };
    }; });
    // One of the city's ducks, thrown from the plaza onto the road beside it. It wanders off again, so it may take another try
    let hit = { ok: false };
    for (let i = 0; i < 3 && !hit.ok; i++) {
        const id = await page.evaluate(() => { const d = window.ducks().filter((d) => d.npc && d.state === 0 && Math.abs(d.at[0]) < 30 && Math.abs(d.at[2]) < 25).sort((a, b) => a.at[2] - b.at[2])[0]; window.toss(0, 9, (-19.4 - d.at[2]) * 1.5, d.id); return d.id; });
        await wait(700); await page.waitForFunction((id) => window.ducks().find((d) => d.id === id).state === 0, id, { timeout: 7000 });
        await page.evaluate((id) => { const d = window.ducks().find((d) => d.id === id); window.park(d.at[0] - 17, 0.1, d.at[2], Math.PI / 2, 0); }, id); await wait(300);
        hit = await page.evaluate((id) => { const find = () => window.ducks().find((d) => d.id === id); return window.chase(() => find().at, () => find().state === 1, false, 4000); }, id);
    }
    check("running into a city duck knocks it over, and the car goes on", hit.ok && hit.now > 5, hit); await shot(page, "hit");
    // Along the road, and then into the front of a building beside it
    await park(page, ...ROAD); const wall = await page.evaluate(() => { const sum = () => window.buildings().reduce((n, b) => n + b.broken.length, 0), whole = sum(); return window.chase(() => { const x = window.car().at[0]; return x < -66 ? [x + 20, 0, -19.4] : [-42, 0, -8]; }, () => sum() > whole, true, 6000); });
    await wait(250); await shot(page, "wall"); check("at full speed it goes through a wall", wall.ok && wall.top > 30, { ...wall, wreck: (await car(page)).wreck });
    await park(page, 0, 0.2, 168, 0, 0); await down(page, "KeyW", "ShiftLeft"); await wait(5200); await up(page, "KeyW", "ShiftLeft"); await shot(page, "sea"); const m = await me(page);
    check("driving into the sea ends in a swim", m.swimming && m.place === -1, [m.state, m.at.map(Math.round)]);
    await page.close();
}
/** The world's hash on each page at one tick that all of them have confirmed, as in network.mjs. */
async function sameWorld(pages) {
    const last = Math.max(...await Promise.all(pages.map((p) => p.evaluate(() => window.sim.travel.last)))) + 1;
    await Promise.all(pages.map((p) => p.waitForFunction((t) => window.sim.travel.last > t + 45, last, { timeout: 10000 })));
    return Promise.all(pages.map((p) => p.evaluate(async (t) => { window.sim.pause(); window.sim.showTick(t); let hash = "", shown = 0; for (let i = 0; i < 300; i++) { await new Promise((r) => requestAnimationFrame(r)); hash = window.sim.travel.hash; shown = window.sim.travel.shown; if (shown === t && /[1-9a-f]/.test(hash)) break; } window.sim.resume(); return `${shown}:${hash}`; }, last)));
}
async function together() {
    const other = await launch();
    try {
        const host = await start("host", "&host"); await host.waitForFunction(() => window.sim.status.room, null, { timeout: 15000 }); const code = await host.evaluate(() => window.sim.status.room);
        const guest = await open(other, `${server.url}?test&join=${code}`, errors, "guest", { width: 800, height: 450 }); await guest.evaluate(() => { Object.defineProperty(window.input, "locked", { get: () => true }); window.input.enabled = true; }); await guest.waitForFunction(() => window.ducks().filter((d) => !d.npc).length === 2, null, { timeout: 15000 });
        await park(host, ...ROAD); await guest.evaluate(() => window.warp(-100, 1.3, -17.3)); await wait(900);
        check("a second duck is offered a ride", (await guest.textContent("#hint")).includes("Ride along"), await guest.textContent("#hint"));
        await guest.keyboard.press("KeyF"); await wait(700); check("and gets the seat beside the driver", (await me(guest)).place === 1, (await me(guest)).place);
        await down(host, "KeyW"); await wait(1500); await down(host, "KeyA"); await wait(300); await up(host, "KeyA"); const [a, b] = await Promise.all([me(host), me(guest)]); await shot(guest, "ride");
        check("both go where the car goes", b.at[0] > -90 && Math.hypot(a.at[0] - b.at[0], a.at[2] - b.at[2]) < 4 && b.place === 1, [a.at, b.at].map((v) => v.map(Math.round))); await wait(700); await up(host, "KeyW");
        const two = await sameWorld([host, guest]); check("both worlds have the same hash", two[0] === two[1], two);
        await guest.keyboard.press("KeyF"); await wait(900); check("a passenger can get out, and the driver stays", (await me(guest)).place === -1 && (await me(host)).place === 0, [(await me(guest)).state, (await me(host)).state]);
        // The passenger picks the car up, driver and all, and throws it
        await host.evaluate(() => window.park(-100, 0.1, -19.4, Math.PI / 2, 0)); await guest.evaluate(() => window.warp(-94, 1.3, -19.4)); await wait(700); await guest.evaluate(() => window.face(-100, 0.9, -19.4)); await wait(250); await guest.keyboard.press("KeyE"); await wait(1100); let m = await me(host);
        check("a car can be picked up with its driver in it", m.place === 0 && m.at[1] > 3, m.at.map((n) => +n.toFixed(1))); await shot(host, "lifted");
        await guest.evaluate(() => { window.input.pitch = 0.35; }); await guest.mouse.down(); await wait(1100); await guest.mouse.up(); await wait(2600); m = await me(host); const last = await sameWorld([host, guest]);
        check("and thrown, and both worlds still have the same hash", Math.hypot(m.at[0] + 100, m.at[2] + 19.4) > 8 && last[0] === last[1], [m.state, m.at.map(Math.round), ...last]);
    } finally { await other.close(); }
}
const parts = { doors, road, crash, together }, only = process.argv.slice(2);
try { await Promise.all(Object.entries(parts).filter(([n]) => !only.length || only.includes(n)).map(([n, f]) => f().catch((e) => results.push(`FAIL ${n} stopped: ${e.message.split("\n")[0]}`)))); } finally {
    console.log(results.join("\n")); const real = errors.filter((e) => !e.includes("which camera")); if (real.length) console.log("FAIL errors:", real.length, [...new Set(real)].slice(0, 4).join("\n").slice(0, 1800));
    await browser.close(); await server.close();
}

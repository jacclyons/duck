// Cars: getting in and out, how fast they go, what they run into, the sea, lying on the roof, and a second player beside the driver. Then the bus, the scooter and the bicycle.
import { launch, open, serve, wait } from "./lib.mjs";

const errors = [], results = [], server = await serve(4231), browser = await launch(), EAST = Math.PI / 2;
/** The long road north of the plaza, clear of the cars at its curb. */
const ROAD = [-100, 0.1, -19.4, EAST, 0];
/** Another long road, as wide as a bus, and a run of 42 m that ends at a wall. */
const LANE = [-90, 0.1, 20.5, EAST, 0], WALL = [-57, 0.1, 78, EAST, 0], KINDS = { bus: 49, scooter: 10, bike: 54 };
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
    const page = await start("doors"), c = (await page.evaluate(() => window.cars())).find((k) => k.kind === 11), [, y, , w] = c.turn, a = 2 * Math.atan2(y, w), left = [Math.cos(a), -Math.sin(a)];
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
    await page.evaluate(() => { const c = window.cars().find((k) => k.kind === 11).at; window.park(c[0], 0.1, c[2] + 8, 0, 0); }); await wait(300); await page.evaluate(() => window.choose(1)); await page.waitForFunction(() => window.map() === 1, null, { timeout: 8000 }); await wait(900); m = await me(page);
    check("so does another map", m.state === 0 && m.place === -1 && (await page.evaluate(() => window.cars().filter((k) => k.kind === 11).length)) === 1, [m.state, m.at.map(Math.round)]);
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
/** What else can be driven: the way onto it, how fast it goes, whether it stays upright, and what a wall does to it. */
const ride = (name, words, speeds, boosts) => async () => {
    const page = await start(name), kind = KINDS[name]; await wait(1500); const all = await page.evaluate((k) => window.cars().filter((c) => c.kind === k), kind); let hint = "", c;
    for (c of all.slice(0, 8)) { const [x, y, z, w] = c.turn, a = Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y)), out = c.size[0] / 2 + 0.8; await page.evaluate(([x, y, z]) => window.warp(x, y, z), [c.at[0] + Math.cos(a) * out, 1.3, c.at[2] - Math.sin(a) * out]); await wait(450); hint = await page.textContent("#hint"); if (hint.includes(words[0])) break; }
    check(`${name}: a parked one stands upright and offers a ride`, hint.includes(words[0]) && Math.abs(1 - 2 * (c.turn[0] ** 2 + c.turn[2] ** 2)) > 0.99 && c.asleep, [all.length, hint, c.asleep]);
    const count = () => page.evaluate((k) => window.cars().filter((c) => c.kind === k).length, kind), were = await count();
    await page.evaluate(() => { const from = window.mine().at; window.strayed = 0; const look = () => { const m = window.mine().at; window.strayed = Math.max(window.strayed, Math.hypot(m[0] - from[0], m[2] - from[2])); window.watching = requestAnimationFrame(look); }; look(); });
    await page.keyboard.press("KeyF"); await wait(500); const strayed = await page.evaluate(() => { cancelAnimationFrame(window.watching); return window.strayed; }); check(`${name}: the duck goes straight to its seat`, strayed < 5, strayed);
    let m = await me(page); hint = await page.textContent("#hint"); check(`${name}: F gets on, in front`, m.state === 3 && m.place === 0 && hint.includes(words[1]), [m.state, hint]); await shot(page, `${name}-on`);
    // A parked one is a box. It gets its wheels when somebody gets on, and is a box again after they leave it
    let it = await car(page); const moved = Math.hypot(...it.at.map((v, i) => v - c.at[i])); check(`${name}: it got its wheels where it stood`, it.kind === kind && it.wheels.length === 4 && moved < 0.25 && (await count()) === were, [it.wheels.length, +moved.toFixed(3), were, await count()]);
    await page.keyboard.press("KeyF"); await wait(2200); it = await page.evaluate(([x, z, k]) => window.cars().filter((c) => c.kind === k).sort((a, b) => Math.hypot(a.at[0] - x, a.at[2] - z) - Math.hypot(b.at[0] - x, b.at[2] - z))[0], [c.at[0], c.at[2], kind]);
    check(`${name}: left alone it is a parked one again`, it.wheels.length === 0 && it.asleep && Math.hypot(...it.at.map((v, i) => v - c.at[i])) < 0.4 && it.home.every((v, i) => Math.abs(v - c.home[i]) < 0.01) && (await count()) === were, [it.wheels.length, it.asleep, it.at, c.at, await count()]); await shot(page, `${name}-left`);
    await park(page, ...LANE, kind); await down(page, "KeyW"); let top = await most(page, "window.car().speed", 2600); await shot(page, `${name}-road`); check(`${name}: its speed`, top > speeds[0] && top < speeds[1], top);
    await down(page, "KeyD"); const low = -(await most(page, "-window.upright()", 500)); await shot(page, `${name}-turn`); await up(page, "KeyD", "KeyW"); check(`${name}: it stays upright in a turn`, low > 0.93, low);
    await park(page, ...LANE, kind); await down(page, "KeyW", "ShiftLeft"); top = await most(page, "window.car().speed", 2000); await shot(page, `${name}-boost`); check(`${name}: with a boost`, top > boosts[0] && top < boosts[1], top); await up(page, "KeyW", "ShiftLeft");
    await park(page, 21, 0.3, 40, 0, Math.PI / 2, kind); await wait(2400); const stands = await page.evaluate(() => window.upright()); check(`${name}: lying on its side it gets up again`, stands > 0.95, +stands.toFixed(2));
    await page.keyboard.press("KeyF"); await wait(700); m = await me(page); check(`${name}: F gets off, onto the ground`, m.state === 0 && m.grounded && m.place === -1, m.at);
    // A bus at full speed goes through a wall like a car does, and a wall throws a rider off
    // A duck may walk in the way, so it may take another try
    let broken = 0;
    for (let i = 0; i < 3; i++) {
        const sum = () => page.evaluate(() => window.buildings().reduce((n, b) => n + b.broken.length, 0)), before = await sum(); await park(page, ...WALL, kind); await down(page, "KeyW", "ShiftLeft"); await wait(name === "bike" ? 3000 : 2600); await shot(page, `${name}-wall`); await up(page, "KeyW", "ShiftLeft");
        broken = (await sum()) - before; m = await me(page); if (name === "bus" ? broken > 1 : m.place === -1) break; await page.waitForFunction(() => window.mine().state !== 1, null, { timeout: 7000 });
    }
    check(name === "bus" ? "bus: it goes through a wall with its driver" : `${name}: a wall throws its rider off`, name === "bus" ? broken > 1 && m.place === 0 : m.place === -1, [broken, m.state, m.place, m.at.map(Math.round)]);
    await page.close();
};
/** Two on a scooter and two in a bus, over the network. */
async function pillion() {
    const other = await launch();
    try {
        const host = await start("host2", "&host"); await host.waitForFunction(() => window.sim.status.room, null, { timeout: 15000 }); const code = await host.evaluate(() => window.sim.status.room);
        const guest = await open(other, `${server.url}?test&join=${code}`, errors, "guest2", { width: 800, height: 450 }); await guest.evaluate(() => { Object.defineProperty(window.input, "locked", { get: () => true }); window.input.enabled = true; }); await guest.waitForFunction(() => window.ducks().filter((d) => !d.npc).length === 2, null, { timeout: 15000 });
        for (const [name, off, ms] of [["scooter", 1.2, 800], ["bike", 1.2, 1100], ["bus", 2, 1500]]) {
            await park(host, ...LANE, KINDS[name]); await guest.evaluate((o) => window.warp(-90, 1.3, 20.5 + o), off); await wait(900); await guest.keyboard.press("KeyF"); await wait(700); const place = (await me(guest)).place;
            await down(host, "KeyW"); await wait(ms); await down(host, "KeyA"); await wait(200); await shot(guest, `${name}-two`); await up(host, "KeyA"); const [a, b] = await Promise.all([me(host), me(guest)]); await up(host, "KeyW");
            const two = await sameWorld([host, guest]); check(`${name}: two ducks ride it, and both worlds have the same hash`, place === 1 && b.at[0] > -86 && Math.hypot(a.at[0] - b.at[0], a.at[2] - b.at[2]) < 4 && two[0] === two[1], [place, a.at.map(Math.round), b.at.map(Math.round), ...two]);
            await guest.keyboard.press("KeyF"); await wait(700); check(`${name}: the one behind can get off`, (await me(guest)).place === -1 && (await me(host)).place === 0, [(await me(guest)).state, (await me(host)).state]);
        }
    } finally { await other.close(); }
}
const parts = { doors, road, crash, together, bus: ride("bus", ["Drive", "Get out"], [17, 21], [26, 31]), scooter: ride("scooter", ["Ride", "Get off"], [23, 27], [31, 37]), bike: ride("bike", ["Ride", "Get off"], [16, 20], [22, 27]), pillion }, only = process.argv.slice(2);
// Four at a time, so that a slow machine still runs each at full speed
const run = async (list) => Promise.all(list.map(([n, f]) => f().catch((e) => results.push(`FAIL ${n} stopped: ${e.message.split("\n")[0]}`)))), chosen = Object.entries(parts).filter(([n]) => !only.length || only.includes(n));
try { for (let i = 0; i < chosen.length; i += 4) await run(chosen.slice(i, i + 4)); } finally {
    console.log(results.join("\n")); const real = errors.filter((e) => !e.includes("which camera")); if (real.length) console.log("FAIL errors:", real.length, [...new Set(real)].slice(0, 4).join("\n").slice(0, 1800));
    await browser.close(); await server.close();
}

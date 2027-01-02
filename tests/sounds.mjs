// Which sounds the page starts, at what pitch, and how loud the mix gets. Each part has its own browser, and two run at a time. With all of them at once, a Mac got too busy and the pages timed out.
import { key, launch, open, serve, wait } from "./lib.mjs";

const errors = [], results = [];
const check = (name, ok, got) => results.push(`${ok ? "ok  " : "FAIL"} ${name}: ${JSON.stringify(got)}`);
/** Writes down each sound as it starts, and the loudest sample before and after the limiter. */
const record = () => {
    const urls = new WeakMap(), names = new WeakMap(), log = (window.heard = []), loud = (window.loud = { before: 0, after: 0 });
    const bytes = Response.prototype.arrayBuffer; Response.prototype.arrayBuffer = async function () { const b = await bytes.call(this); urls.set(b, this.url); return b; };
    const decode = BaseAudioContext.prototype.decodeAudioData; BaseAudioContext.prototype.decodeAudioData = async function (b) { const url = urls.get(b) ?? "", out = await decode.call(this, b); names.set(out, url.slice(url.lastIndexOf("/") + 1).replace(/\.\w+(\?.*)?$/, "")); return out; };
    const start = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (when = 0, from = 0) { log.push({ name: names.get(this.buffer), rate: this.playbackRate.value, from, loop: this.loop ? [this.loopStart, this.loopEnd] : null, t: performance.now(), node: this }); return start.call(this, when, from); };
    const connect = AudioNode.prototype.connect; AudioNode.prototype.connect = function (to, ...more) {
        const side = to instanceof DynamicsCompressorNode ? "before" : to === this.context.destination && this instanceof DynamicsCompressorNode ? "after" : null;
        if (side) { const meter = this.context.createScriptProcessor(2048, 2, 2); meter.onaudioprocess = (e) => { for (let i = 0; i < 2; i++) for (const v of e.inputBuffer.getChannelData(i)) loud[side] = Math.max(loud[side], Math.abs(v)); }; connect.call(this, meter); connect.call(meter, this.context.destination); }
        return connect.call(this, to, ...more);
    };
};
const heard = (page, name) => page.evaluate((n) => window.heard.filter((h) => !n || h.name?.startsWith(n)).map(({ node, ...h }) => h), name);
const round = (v) => +v.toFixed(2), tally = (list) => list.reduce((n, h) => ({ ...n, [h.name]: (n[h.name] ?? 0) + 1 }), {});
const apart = (list) => Math.min(...list.slice(1).map((h, i) => Math.abs(Math.log(h.rate / list[i].rate))));

const server = await serve(4191);
const waiting = []; let busyParts = 0;
async function part(name, run) {
    if (process.argv[2] && !process.argv.slice(2).includes(name)) return; // node tests/sounds.mjs menu sea
    if (busyParts >= 2) await new Promise((go) => waiting.push(go)); else busyParts++; // one that ends hands its place to the next
    try { const browser = await launch(); try { await run(browser); } finally { await browser.close(); } } catch (e) { results.push(`FAIL ${name} stopped: ${e.message.split("\n")[0]}`); } finally { const next = waiting.shift(); if (next) next(); else busyParts--; }
}
/** A game alone, with its sound on. */
async function play(browser, name) {
    const page = await open({ newPage: async (o) => { const p = await browser.newPage(o); await p.addInitScript(record); return p; } }, server.url + "?test", errors, name);
    await page.evaluate(() => { Object.defineProperty(window.input, "locked", { get: () => true }); });
    await page.mouse.click(640, 360); await page.evaluate(() => window.effects.audio.start()); await wait(1500);
    return page;
}
try {
    await Promise.all([
        part("menu", async (browser) => {
            const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
            page.on("pageerror", (e) => errors.push(e.message)); page.on("console", (m) => { if (["error", "warning"].includes(m.type())) errors.push(m.text()); });
            await page.addInitScript(record); await page.goto(server.url); await page.waitForSelector(".tiles", { timeout: 20000 }); await page.waitForSelector("#loading", { state: "detached", timeout: 20000 });
            await page.click("text=Settings"); await wait(1200); await page.click(".back"); await wait(600);
            const before = (await heard(page)).length; let times = 0;
            for (let i = 0; i < 10; i++) for (const t of ["text=How to Play", "text=Settings"]) { await page.hover(t); times++; await wait(180); }
            const hovers = tally((await heard(page)).slice(before));
            check("one hover sound for each button reached", Object.keys(hovers).length === 1 && Object.entries(hovers)[0][0].startsWith("hover") && Object.values(hovers)[0] === times, { times, hovers });
            const clicks = {}; let under = 0;
            for (const t of ["Settings", "How to Play", "Shop", "New Game"]) {
                await page.hover(`.tile >> text="${t}"`); await wait(400); const n = (await heard(page)).length, box = await page.locator(".tile", { hasText: t }).boundingBox(), at = [box.x + box.width / 2, box.y + box.height / 2];
                await page.mouse.move(...at); await page.mouse.down(); await page.mouse.up(); await wait(900); clicks[t] = tally((await heard(page)).slice(n)); under += await page.evaluate((at) => document.elementFromPoint(...at)?.closest("button") ? 1 : 0, at); await page.click(".back"); await wait(500);
            }
            check("a click is silent, and so is a new button under a still pointer", under > 0 && Object.values(clicks).every((c) => !Object.keys(c).length), { under, clicks });
        }),
        part("first", async () => {
            // Chrome lets a site play right away once somebody has played there often, and keeps a new one silent. A test browser does either, so both are asked for
            const [free, strict] = await Promise.all(["no-user-gesture-required", "document-user-activation-required"].map((p) => launch(`--autoplay-policy=${p}`)));
            // To Chrome, a test that looks into a page is a person who touched it. So these pages tell about themselves, and the mouse goes by place
            const tell = () => {
                let ctx, tune; window.AudioContext = class extends AudioContext { constructor(...o) { super(...o); ctx = this; } }; const play = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { tune = this; return play.call(this); };
                setInterval(() => { const spots = {}; for (const b of document.querySelectorAll(".tile")) { const r = b.getBoundingClientRect(); spots[b.textContent] = [r.x + r.width / 2, r.y + r.height / 2]; } console.log("@" + JSON.stringify({ ready: !!document.body && !document.querySelector("#loading"), menu: !document.querySelector("#menu")?.hidden, touched: navigator.userActivation.hasBeenActive, sound: ctx?.state ?? "none", music: tune && !tune.paused ? tune.currentTime : 0, heard: window.heard.map((h) => h.name), spots })); }, 100);
            };
            const visit = async (b, query = "") => {
                const page = await b.newPage({ viewport: { width: 1280, height: 720 } }); let now = {}; page.on("pageerror", (e) => errors.push(`first: ${e.message}`)); page.on("console", (m) => { if (m.text().startsWith("@")) now = JSON.parse(m.text().slice(1)); });
                await page.addInitScript(record); await page.addInitScript(tell); await page.goto(server.url + query);
                const until = async (ok) => { for (let i = 0; i < 200 && !ok(now); i++) await wait(100); if (!ok(now)) throw new Error(`never ready: ${JSON.stringify(now)}`); }; await until((n) => n.ready); await wait(1200);
                const reach = async () => { for (const t of ["How to Play", "Settings"]) { const spot = Object.entries(now.spots).find(([k]) => k.includes(t))[1]; await page.mouse.move(...spot); await wait(250); } return { touched: now.touched, heard: now.heard.join() }; };
                return { page, until, reach, now: () => now };
            };
            try {
                await Promise.all([
                    (async () => {
                        const menu = await visit(free), got = await menu.reach(); check("where the browser allows it, sound plays before any click", !got.touched && got.heard === "hover,hover", got); await menu.page.close();
                        const { page: host } = await visit(free); await host.click("text=New Game"); await host.click("text=Open a Room"); await host.waitForSelector("p.code", { timeout: 20000 });
                        const guest = await visit(strict, `?join=${await host.textContent("p.code")}`); await guest.until((n) => !n.menu); await wait(500); const before = guest.now(); await guest.page.mouse.click(640, 360); await wait(1500); const a = guest.now(); await wait(1000); const b = guest.now();
                        check("somebody who joins by link hears the music from the first click", !before.touched && !before.music && b.music > a.music + 0.5 && b.sound === "running", [before, a, b].map((n) => ({ touched: n.touched, sound: n.sound, music: round(n.music) })));
                    })(),
                    (async () => {
                        for (const [what, act] of [["a click beside the buttons", (p) => p.mouse.click(8, 8)], ["a key", (p) => p.keyboard.press("KeyA")]]) {
                            const menu = await visit(strict), before = await menu.reach(); await act(menu.page); await wait(500); const after = await menu.reach();
                            check(`where it doesn't, ${what} is enough`, !before.touched && !before.heard && after.heard === "hover,hover", { before, after }); await menu.page.close();
                        }
                    })(),
                ]);
            } finally { await Promise.all([free.close(), strict.close()]); }
        }),
        part("car", async (browser) => {
            const page = await play(browser, "car"), on = () => page.evaluate(() => window.effects.audio.motors.running.size), loudest = async (ms) => { await page.evaluate(() => { window.loud.before = 0; }); await wait(ms); return page.evaluate(() => +window.loud.before.toFixed(3)); };
            await page.evaluate(() => window.effects.audio.volumes(0.7, 0)); await wait(300); const quiet = await loudest(500), none = await on(); await page.evaluate(() => window.park(-100, 0.1, -19.4, Math.PI / 2, 0)); await wait(500); const idle = await loudest(500), one = await on();
            await page.keyboard.down("KeyW"); await page.keyboard.down("ShiftLeft"); await wait(500); const fast = await loudest(900); await page.keyboard.up("ShiftLeft"); await page.keyboard.up("KeyW");
            check("an engine runs while somebody drives, louder the harder it works", none === 0 && one === 1 && idle > quiet + 0.01 && fast > idle && fast < 1, { quiet, idle, fast });
            await page.evaluate(() => { window.park(-100, 0.1, 19.4, Math.PI / 2, 0); }); await wait(600); const before = await loudest(400); await page.mouse.down(); const horn = await loudest(500); await page.mouse.up(); check("a click honks, over the engine", horn > before * 1.3 && horn < 1, { before, horn });
            await page.keyboard.press("KeyF"); await wait(600); check("and the engine stops when the driver gets out", (await on()) === 0, await on());
        }),
        part("blimp", async (browser) => {
            const page = await play(browser, "blimp"), quiet = (await heard(page)).length;
            await page.evaluate(() => { const c = window.crafts()[0]; window.warp(c.at[0], c.at[1] + 1, c.at[2] + 16); setTimeout(() => window.toss(0, 6, -50), 60); });
            await page.waitForFunction(() => window.crafts()[0].litAt > 0, null, { timeout: 5000 }); await wait(400);
            const lit = (await heard(page)).slice(quiet); check("the blimp catches fire with one sound", lit.filter((h) => h.name.startsWith("ignite")).length === 1 && !lit.some((h) => h.name.startsWith("boom")), tally(lit));
            await page.waitForFunction(() => window.crafts()[0].gone, null, { timeout: 12000 }); await wait(800); const end = tally((await heard(page)).slice(quiet)), n = (k) => end[Object.keys(end).find((x) => x.startsWith(k))] ?? 0;
            check("and blows up with a boom and a crunch", n("boom") === 1 && n("blast") === 1, end); check("without clipping", (await page.evaluate(() => window.loud.after)) <= 1, await page.evaluate(() => window.loud));
        }),
        part("charge and jump", async (browser) => {
            const page = await play(browser, "charge and jump");
            await key(page, "Space", 60); await wait(900);
            const jumps = await heard(page, "jump"); check("a jump", jumps.length === 1, jumps.map((h) => round(h.rate)));
            await page.evaluate(() => window.give(1)); await wait(450); await page.mouse.click(640, 360, { button: "right" }); await wait(500);
            check("letting go", (await heard(page, "drop")).length === 1, await heard(page, "drop"));
            await page.keyboard.down("ShiftLeft"); await key(page, "Space", 1700); await wait(200); await page.keyboard.up("ShiftLeft"); await wait(2600);
            const landings = await heard(page, "land"); check("a hard landing", landings.length > 0, landings.map((h) => h.name));
            await page.evaluate(() => { window.heard.length = 0; }); // the jump hummed too
            // Holds the charge longer than it takes to fill
            await page.evaluate(() => window.give(1)); await wait(450); await page.mouse.down(); await wait(3200);
            const top = await page.evaluate(() => window.heard.find((h) => h.name === "charge")?.node.playbackRate.value ?? 0); await page.mouse.up(); await wait(200);
            const hum = await heard(page, "charge"); check("one hum for a long charge, held in its loud part", hum.length === 1 && hum[0].loop?.[0] === 1.21 && top > 1.5, { hums: hum.length, loop: hum[0]?.loop, top: round(top) });
        }),
        part("sea", async (browser) => {
            const page = await play(browser, "sea");
            for (let i = 0; i < 6; i++) { await page.evaluate((x) => window.warp(x, 6, 0), 210); await wait(2600); }
            await page.evaluate(() => window.warp(0, 1.25, 18)); await wait(500);
            // The knockouts are told to the page as the match tells it
            await page.evaluate(async () => { const { hooks } = await import("/src/match/hooks.ts"), me = window.mine(), duck = window.ducks().find((d) => d.npc), at = { x: 0, y: 1, z: 10 }; hooks.bonk(me.id, duck.id, "", "", true, at, 40); hooks.bonk(duck.id, me.id, "", me.tag, true, at, 40); });
            await key(page, "KeyR", 4500); await wait(500);
            const told = (await heard(page)).map((h) => h.name).filter((n) => n?.startsWith("oxygen-") || n === "punch"); check("knocking out, being knocked out, and a new city", told.join() === "oxygen-outcome-success,punch,oxygen-trash-empty", told);
            const splashes = await heard(page, "splash"); check("a splash for each fall into the sea", splashes.length === 6 && splashes.every((h) => h.from > 0.1), splashes.map((h) => `${h.name} ${round(h.rate)} from ${round(h.from)}`));
            // What comes out of the music's filter: how much treble (2 to 8 kHz) and how much bass (60 to 400 Hz), in decibels
            await page.evaluate(() => { const a = window.effects.audio, m = (window.meter = new AnalyserNode(a.ctx, { fftSize: 4096, smoothingTimeConstant: 0 })); a.water.connect(m); a.playMusic(true); });
            const tone = (ms) => page.evaluate(async (ms) => {
                const m = window.meter, bins = new Float32Array(m.frequencyBinCount), hz = m.context.sampleRate / m.fftSize, sum = [0, 0]; let n = 0;
                for (const end = performance.now() + ms; performance.now() < end; n++) { m.getFloatFrequencyData(bins); [[2000, 8000], [60, 400]].forEach(([a, b], i) => { for (let k = Math.ceil(a / hz); k * hz < b; k++) sum[i] += 10 ** (bins[k] / 10); }); await new Promise((r) => setTimeout(r, 40)); }
                return sum.map((s) => Math.round(10 * Math.log10(s / n)));
            }, ms), speed = () => page.evaluate(async () => { const t = window.effects.audio.tune, a = t.currentTime, b = performance.now(); await new Promise((r) => setTimeout(r, 2000)); return +((t.currentTime - a) / (performance.now() - b) * 1000).toFixed(2); });
            await wait(1000); const dry = await tone(2500), full = await speed(); await page.evaluate(() => window.warp(240, -11, 0)); await wait(800); const [wet, slow] = await Promise.all([tone(2500), speed()]), deep = await page.evaluate(() => window.stage.under);
            await page.evaluate(() => window.warp(0, 1.25, 18)); await wait(900); const [again, back] = await Promise.all([tone(2500), speed()]);
            check("the music is muffled under water, and clear again above it", deep && dry[0] - wet[0] > 12 && dry[1] - wet[1] < 8 && Math.abs(again[0] - dry[0]) < 8, { treble: [dry[0], wet[0], again[0]], bass: [dry[1], wet[1], again[1]] });
            check("and it plays slower there", Math.abs(full - 1) < 0.04 && Math.abs(slow - 0.85) < 0.04 && Math.abs(back - 1) < 0.04, [full, slow, back]);
        }),
        part("room", async (browser) => {
            const other = await launch();
            try {
                const [host, guest] = await Promise.all([browser, other].map(async (b, i) => { const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); p.on("pageerror", (e) => errors.push(`room ${i}: ${e.message}`)); await p.addInitScript(record); await p.goto(server.url); await p.waitForSelector(".tiles", { timeout: 20000 }); await p.waitForSelector("#loading", { state: "detached", timeout: 20000 }); await p.click("text=Settings"); await wait(1200); await p.click(".back"); return p; }));
                const tunes = async (p) => (await heard(p, "oxygen-")).filter((h) => h.name !== "oxygen-message-contact-in"), names = async (p) => (await tunes(p)).map((h) => h.name), until = (p, name) => p.waitForFunction((n) => window.heard.some((h) => h.name === n), name, { timeout: 15000 }).catch(() => {});
                await host.click("text=New Game"); await host.click("text=Open a Room"); await host.waitForSelector("p.code", { timeout: 20000 }); await until(host, "oxygen-desktop-login-short"); const code = await host.textContent("p.code");
                check("a room opens with the startup sound", (await names(host)).join() === "oxygen-desktop-login-short", await names(host));
                await guest.click("text=Join"); await guest.fill("input.code", "ZZZZZZ"); await guest.press("input.code", "Enter"); await until(guest, "oxygen-message-connectivity-error-serious"); await guest.waitForSelector(".why:not([hidden])", { timeout: 15000 });
                check("a wrong code", (await names(guest)).join() === "oxygen-message-connectivity-error-serious", await names(guest));
                await host.click("button.main"); await wait(600);
                await guest.fill("input.code", code); await guest.press("input.code", "Enter"); await guest.waitForFunction(() => document.querySelector("#menu").hidden, null, { timeout: 20000 }); await until(host, "oxygen-device-added"); await wait(1500);
                check("the host hears a friend join, once", (await names(host)).join() === "oxygen-desktop-login-short,oxygen-device-added", await names(host)); check("the friend doesn't hear their own arrival", (await names(guest)).join() === "oxygen-message-connectivity-error-serious", await names(guest));
                await guest.evaluate(() => document.exitPointerLock()); if (!(await guest.isVisible("text=Return to Menu"))) { await guest.mouse.click(600, 300); await wait(900); await guest.evaluate(() => document.exitPointerLock()); }
                await guest.click("text=Return to Menu"); await until(guest, "oxygen-desktop-logout"); await until(host, "oxygen-service-logout"); await wait(500);
                check("the friend leaves, and the host hears it", (await names(host)).join() === "oxygen-desktop-login-short,oxygen-device-added,oxygen-service-logout" && (await names(guest)).join() === "oxygen-message-connectivity-error-serious,oxygen-desktop-logout", [await names(host), await names(guest)]);
                check("those keep their own pitch", (await tunes(host)).every((h) => h.rate === 1), (await tunes(host)).map((h) => h.rate));
            } finally { await other.close(); }
        }),
        part("tower", async (browser) => {
            const page = await play(browser, "tower");
            const t = (await page.evaluate(() => window.buildings())).filter((b) => b.n[1] >= 14 && Math.abs(b.at[0]) < 20 && b.at[2] < -70 && b.at[2] > -95)[0], front = t.at[2] + t.n[2] * 1.5;
            for (const side of [0, -5, 5, 0, -3, 3, -6, 6]) {
                await page.evaluate(([x, z]) => window.warp(x, 1.25, z), [t.at[0], front + 14]); await wait(150);
                await page.evaluate(([x, y, z]) => window.face(x, y, z), [t.at[0] + side, 3, front]); await wait(80);
                await page.evaluate(() => window.give(1)); await wait(450); await page.mouse.down(); await wait(1700); await page.mouse.up(); await wait(300);
            }
            await wait(5000);
            const all = await heard(page), hits = all.filter((h) => h.name?.startsWith("impact")), falls = all.filter((h) => h.name === "building-collapse"), loud = await page.evaluate(() => window.loud);
            let busy = 0; for (const h of hits) busy = Math.max(busy, hits.filter((o) => o.t >= h.t && o.t < h.t + 1000).length);
            check("both impacts play", hits.some((h) => h.name === "impact-1") && hits.some((h) => h.name === "impact-2"), tally(hits));
            check("no two impacts share a pitch", new Set(hits.map((h) => h.rate)).size === hits.length, hits.slice(0, 12).map((h) => round(h.rate)));
            check("impacts skip the quiet start", hits.every((h) => h.from > 0.05), [...new Set(hits.map((h) => `${h.name} from ${h.from.toFixed(3)}`))]);
            // 14 to 22 in nine runs, and 186 when they weren't kept apart
            check("impacts don't pile up", busy > 0 && busy <= 26, { inOneSecond: busy });
            const glass = all.filter((h) => h.name?.startsWith("glass")); check("glass breaks with the walls", glass.length > 0, tally(glass));
            check("the building comes down", falls.length > 0, falls.map((h) => round(h.rate)));
            check("the mix doesn't clip", loud.after > 0.05 && loud.after < 1, { before: round(loud.before), after: round(loud.after) });
            console.log("tower:", JSON.stringify(tally(all)));
        }),
        part("duck", async (browser) => {
            const page = await play(browser, "duck");
            // More than half of the throws miss, because the ducks walk on
            for (let i = 0; i < 20 && !(await heard(page, "hit-other-duck")).length; i++) {
                const d = (await page.evaluate(() => window.ducks())).filter((x) => x.npc && x.at[1] < 2)[i % 6];
                await page.evaluate(([x, z]) => window.warp(x, 1.25, z), [d.at[0], d.at[2] + 7]); await wait(200); await page.evaluate(() => window.give(1)); await wait(450);
                const now = (await page.evaluate((id) => window.ducks().find((x) => x.id === id), d.id)).at; await page.evaluate((p) => window.face(...p), now); await wait(50);
                await page.mouse.down(); await wait(500); await page.mouse.up(); await wait(900);
            }
            const struck = await heard(page, "hit-other-duck"); check("a wandering duck is struck", struck.length > 0 && struck[0].from > 0.3, struck.slice(0, 2).map((h) => ({ rate: round(h.rate), from: round(h.from) })));
        }),
        part("hurt", async (browser) => {
            // Ducks thrown at the player, gently and hard. KO_SPEED is 15
            const page = await play(browser, "hurt");
            await page.evaluate(async () => {
                const { hooks } = await import("/src/match/hooks.ts"), audio = window.effects.audio, struck = hooks.struck, play = audio.play.bind(audio), log = (window.hits = []); let now = null;
                audio.play = (name, o = {}) => { if (now && name === "hit") now.played.push(o.volume); play(name, o); };
                hooks.struck = (at, speed, mine, npc) => { now = { speed, played: [] }; if (mine && !npc) log.push(now); struck(at, speed, mine, npc); now = null; };
            });
            for (const fast of [9, 11, 13, 15, 35, 40]) {
                const d = (await page.evaluate(() => window.ducks())).filter((x) => x.npc && x.at[1] < 1.5 && Math.hypot(x.at[0], x.at[2] - 20) < 60)[0], n = await page.evaluate(() => window.hits.length);
                for (let i = 0; i < 3 && (await page.evaluate(() => window.hits.length)) === n; i++) {
                    await page.evaluate(([x, z]) => window.warp(x, 1.25, z), [d.at[0], d.at[2] + 4]); await wait(350);
                    await page.evaluate(([id, fast]) => { const a = window.ducks().find((x) => x.id === id).at, b = window.mine().at, l = Math.hypot(b[0] - a[0], b[2] - a[2]); window.toss((b[0] - a[0]) / l * fast, 2, (b[2] - a[2]) / l * fast, id); }, [d.id, fast]); await wait(900);
                    d.at = (await page.evaluate((id) => window.ducks().find((x) => x.id === id), d.id)).at;
                }
                await wait(900);
            }
            const hits = (await page.evaluate(() => window.hits)).map((h) => ({ speed: round(h.speed), played: h.played.map(round) })).sort((a, b) => a.speed - b.speed), weak = hits.filter((h) => h.speed <= 15), hard = hits.filter((h) => h.speed > 15);
            check("a weak hit on the player is a soft punch, louder the harder it is", weak.length > 1 && weak.every((h, i) => h.played.length === 1 && h.played[0] <= 1 && (!i || h.played[0] >= weak[i - 1].played[0])), weak);
            check("and one that knocks out isn't", hard.length > 0 && hard.every((h) => !h.played.length), hard); check("the punch is what plays", (await heard(page, "punch")).length === weak.length, (await heard(page, "punch")).map((h) => round(h.rate)));
        }),
    ]);
} finally {
    console.log(results.join("\n"));
    const real = errors.filter((e) => !e.includes("ScriptProcessorNode") && !e.includes("AudioContext was not allowed to start")); // the meter above, and Chrome before the first click
    if (real.length) console.log("errors:", real.length, [...new Set(real)].slice(0, 6).join("\n"));
    await server.close();
}

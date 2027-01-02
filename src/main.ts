import "./match/entities.js"; // first: the classes name each other, and these definitions need them all
import * as THREE from "three";
import { Session } from "@purrnet/cheetah";
import { Simulation } from "@purrnet/three";
import { game, RulesStatics } from "./game/game.js";
import { Aircraft } from "./match/aircraft.js";
import { Duck } from "./match/duck.js";
import { CarE, DeckE } from "./match/entities.js";
import { Kind } from "./match/kinds.js";
import { Ground, Land, MapId } from "./match/land.js";
import { Prop } from "./match/prop.js";
import { Rules } from "./match/rules.js";
import { Section } from "./match/section.js";
import { AIR_JUMP_TICKS, CHARGE_TICKS, DUCK_HEIGHT, HELD, RAGDOLL, RESET_TICKS, SEATED, WALKING } from "./match/tuning.js";
import { bedAt, shown } from "./page/art/land.js";
import { riseOf } from "./page/art/outfits.js";
import { Audio } from "./page/audio.js";
import { Booth } from "./page/booth.js";
import { RAINBOW, SLOTS } from "./page/catalog.js";
import { CityView } from "./page/city.js";
import { LabView } from "./page/art/lab.js";
import { DRAWN, DuckView, loadDuck } from "./page/ducks.js";
import { Effects } from "./page/effects.js";
import { Feel, rayTo } from "./page/feel.js";
import { Fleet } from "./page/fleet.js";
import { Life } from "./page/life.js";
import { PlayerInput } from "./page/input.js";
import { Patches } from "./page/post.js";
import { PropView } from "./page/props.js";
import { listing, RoomList, wantsListing, type OpenRoom } from "./page/rooms.js";
import { save, saved } from "./page/settings.js";
import { labName, StoryHud } from "./page/story.js";
import { Stage } from "./page/stage.js";
import { narrow, sway } from "./page/sway.js";
import type { Loose } from "./page/telekinesis.js";
import { installed, TouchControls } from "./page/touch.js";
import { Ui } from "./page/ui.js";
import { wallet } from "./page/wallet.js";

const NAMES = ["Waddles", "Puddles", "Biscuit", "Nugget", "Pickle", "Gravy", "Sir Honks", "Noodle", "Crouton", "Beans", "Mildred", "Gary", "Peaches", "Tater", "Flapjack", "Doris", "Kevin", "Mustard", "Big Tony", "Pudding"];
const params = new URLSearchParams(location.search), testing = import.meta.env.DEV && params.has("test");
const loaded = (part: number) => { document.querySelector<HTMLElement>("#loading .bar i")!.style.width = `${part * 100}%`; };
const breathe = () => new Promise((r) => setTimeout(r, 0));

const canvas = document.querySelector<HTMLCanvasElement>("#game")!;
await document.fonts.load("800 20px 'M PLUS Rounded 1c'").catch(() => []); loaded(0.15);
const stage = new Stage(canvas), { scene, camera, renderer } = stage; loaded(0.4); await breathe();
const actors = new THREE.Group(); scene.add(actors);
// Every input carries the camera named here to every player, and each change makes them all play some ticks again.
// The match never reads it, so it gets one that never moves, and not the one the page draws with
const still = new THREE.PerspectiveCamera(); still.updateMatrixWorld();
// A join in the address joins by itself. Everyone else starts alone, on the island behind the menu
const [sim, duckShape] = await Promise.all([
    Simulation.load(game, { scene: new THREE.Group(), canvas, camera: still, start: true, timeTravel: { keepSeconds: testing ? 10 : 2 }, desyncCheck: params.has("desync"), projectKey: import.meta.env.VITE_PURRNET_KEY || "" }),
    loadDuck("/duck-model.glb"),
]);
loaded(0.75); await breathe();

const input = new PlayerInput(canvas), audio = new Audio(), feel = new Feel(), touch = new TouchControls(input, () => audio.start());
const all = (): readonly Duck[] => sim.entities(Duck), mine = () => all().find((d) => d.isOwner && !d.npc), duckOf = (id: number) => all().find((d) => d.id === id);
const nameOf = (d: Duck): string => (d.npc ? (shown.map === MapId.Lab ? labName(d, NAMES[d.id % NAMES.length]!) : NAMES[d.id % NAMES.length]!) : d.tag);
const city = new CityView(actors, stage.mats), ducks = new DuckView(actors, duckShape, stage.atlas.map, stage.atlas.bump), props = new PropView(actors, duckShape, stage.atlas.map, stage.atlas.bump, stage.wind), life = new Life(scene, stage.mats.facade), fleet = new Fleet(actors), lab = new LabView(scene, stage.mats, duckShape), patches = new Patches(scene), DOWN = new THREE.Vector3(0, -1, 0);

// The menu, and rooms
let room = "", lastRoom = "", leaving = false, crowd = 0, askedAt = -1000;
/** True while the map is this player's to pick: alone, and in a new room until it has the map. A room is always a new match, so it needs the map again. */
let own = !params.has("join");
const WHY: Record<string, string> = { full: "That game is full. It holds eight ducks.", "wrong-build": "Your copy of DUCK! is different from your friend's. Reload both pages, then try again.", "timed-out": "The game didn't answer. Check your connection and try again.", failed: "No game has that code. Check it and try again.", ended: "That game has ended.", closed: "That game isn't taking new players." };
const rename = () => { const d = mine(); if (d && d.tag !== saved.name) d.rename(saved.name); };
/** Puts on in the match what the player wears in the shop, so that everybody sees it. */
let dressedAt = 0;
const dress = (d: Duck, now: number) => { const w = wallet.worn; if (now - dressedAt < 300 || SLOTS.every(([s]) => d[s] === w[s])) return; dressedAt = now; d.wear(w.hat, w.face, w.neck, w.back, w.paint, w.trail, w.burst); };
/** The map this player picked. */
let picked = testing ? Number(params.get("map") ?? 0) : -1; // tests pick one without the menu
/** The next game is Story Mode, whose map nobody picks from the list. */
let story = false;
const wanted = (): number => (story ? MapId.Lab : picked < 0 ? saved.map : picked);
/** Puts the match's map on the screen, and asks the match for the one the player picked. False while there is nothing right to draw. */
function mapReady(): boolean {
    const lands = sim.entities(Land), now = lands[0]?.map; if (now === undefined) return false;
    if (now !== wanted() && own) { if (performance.now() - askedAt > 250 && mine()) { askedAt = performance.now(); Rules.choose(wanted()); } return false; }
    if (now !== shown.map) {
        const planks = sim.entities(DeckE).map(({ deck: d }) => ({ at: new THREE.Vector3(d.position.x, d.position.y, d.position.z), turn: new THREE.Quaternion(d.rotation.x, d.rotation.y, d.rotation.z, d.rotation.w), wide: d.wide, long: d.long }));
        stage.show(now, lands.filter((l) => l.look !== Ground.Hidden).map((l) => ({ x: l.position.x, z: l.position.z, top: l.top, high: l.high, foot: l.foot, low: l.low })), planks);
        city.clear(); life.show(now); canvas.dataset.map = String(now);
    }
    return true;
}
/** Waits until the match has the picked map, but never for long. */
async function settle() { for (let i = 0; i < 200 && sim.entities(Land)[0]?.map !== wanted(); i++) await new Promise((r) => setTimeout(r, 20)); }
/** Says in the match that this room is for everyone. Only somebody who is alone in it can, so it comes before the code is shown. */
async function announce() { for (let i = 0; i < 200 && !sim.single(RulesStatics)?.listed; i++) { if (i % 12 === 0 && mine()) Rules.list(); await new Promise((r) => setTimeout(r, 20)); } }
/** Opens a room with the picked map. Nobody has its code before the map is there. */
async function open() { own = true; const r = await Session.open(); if (r.ok) { await settle(); if (wantsListing()) await announce(); own = false; } return r; }
async function join(code: string) { own = false; const r = await Session.join(code); if (!r.ok) own = true; return r; }
async function play() {
    playedAt = performance.now(); ui.playing(); input.enabled = true; audio.start(); audio.hush("room_open"); audio.hush("leave"); audio.playMusic(true); ui.again(false);
    // Android gives a page the whole screen when it asks. iOS only does from the home screen
    const turn = screen.orientation as ScreenOrientation & { lock?: (way: string) => Promise<void> };
    if (input.touch && !installed() && turn?.lock && !document.fullscreenElement) void document.documentElement.requestFullscreen({ navigationUI: "hide" }).then(() => turn.lock!("landscape")).catch(() => {});
    for (let i = 0; i < 6; i++) { if (await input.lock()) return; await new Promise((r) => setTimeout(r, 260)); if (ui.mode !== "play") return; }
    ui.again(true);
}
/** The relay says "failed" both for a code nobody uses and for a room without a free place. Only its sentence tells them apart. */
function whyNot(reason: string, message: string, picked: boolean): string {
    if (picked && reason === "failed" && /^no room/i.test(message)) return "That room has closed.";
    if (reason === "failed" && /may be full/i.test(message)) return "That game is full, or it has ended. A game holds eight ducks.";
    if (reason === "failed" && !/^no room/i.test(message)) return message;
    return WHY[reason] ?? message;
}
const rooms = new RoomList(game.simulation!.slice(0, 32));
/** The room, when it's this player's to keep in the list: of those who are there, the one who came first does it for all. */
function toList(): OpenRoom | null {
    if (!room || !sim.single(RulesStatics)?.listed) return null;
    const players = all().filter((d) => !d.npc), there = players.filter((d) => !d.away), first = (there.length ? there : players).sort((a, b) => a.id - b.id)[0];
    return first?.isOwner ? { code: room, name: saved.name, map: shown.map, players: players.length } : null;
}
if (listing) { setInterval(() => void rooms.keep(toList()), 4000); addEventListener("pagehide", () => void rooms.drop(true)); }
const ui: Ui = new Ui({
    async host() { const r = await open(); audio.play(r.ok ? "room_open" : "problem"); if (!r.ok) { if (sim.status.state === "offline") void Session.start(); return { why: r.message }; } room = lastRoom = r.room; ui.setRoom(room, 1); if (listing) void rooms.keep(toList()); return { room }; },
    async join(code, picked) { const r = await join(code); if (!r.ok) { audio.play("problem"); if (sim.status.state === "offline") void Session.start(); return whyNot(r.reason, r.message, picked); } room = lastRoom = r.room || code; return undefined; },
    offline() { void settle().then(play); }, play() { void play(); },
    leave() { leaving = true; input.release(); audio.playMusic(false); audio.play("leave"); room = ""; void rooms.drop(); Session.leave(); own = true; void Session.start(); ui.setRoom("", 1); history.replaceState(null, "", location.pathname); ui.home(); setTimeout(() => { leaving = false; }, 500); },
    rename, settings: apply, bought() { audio.play("purchase"); }, seat: () => mine()?.seat ?? 0, click() { audio.start(); }, hover() { audio.play("hover"); }, progress: () => sim.status.joinProgress, rooms: () => rooms.list(), touch: () => input.touch,
    story(on) { story = on; }, again() { storyHud.again(); void play(); },
    /** A touch screen has no R key. Held for a moment, it rebuilds the island. */
    respawn(everyone) { void play(); setTimeout(() => input.press("KeyR"), 150); setTimeout(() => input.lift("KeyR"), everyone ? 2100 : 260); },
}, new Booth(duckShape, stage.atlas.map, stage.atlas.bump));
/** The card at the end of a level. The mode changes first, or letting go of the pointer would pause the game. */
const storyHud = new StoryHud(document.querySelector<HTMLElement>("#hud")!, input, (score) => { if (ui.mode !== "play") return; ui.finished(score); input.release(); audio.charge(-1); });
const effects = new Effects(scene, stage.mats.glass, feel, audio, ui, city.seedOf, (id) => { const d = duckOf(id); return d ? nameOf(d) : ""; }, mine, duckOf, (amount) => wallet.earn(amount), (what) => storyHud.heard(what));
function apply() { input.sensitivity = saved.sensitivity; feel.baseFov = saved.fov; feel.shakeAmount = saved.shake; audio.volumes(saved.effects, saved.music); if (stage.quality !== saved.quality) stage.setQuality(saved.quality); effects.budget = saved.quality === "low" ? 0.35 : saved.quality === "medium" ? 0.75 : 1; }
save(); apply();
Session.onDisconnected(({ reason, message }) => {
    if (leaving || reason === "left" || !room) return;
    const code = lastRoom; room = ""; own = true; input.release(); audio.playMusic(false); audio.play("problem"); void Session.start(); ui.setRoom("", 1);
    ui.lost(code, reason === "ended" ? WHY.ended! : message || "The game stopped answering.");
});
input.onLock = (locked) => { if (!locked && ui.mode === "play") { input.release(); audio.charge(-1); audio.playMusic(false); ui.pause(); } else if (locked) ui.again(false); };
canvas.addEventListener("click", () => { if (ui.mode === "play" && !input.locked) void input.lock().then((ok) => ui.again(!ok)); });
input.tick = () => sim.travel.last;
let showStats = false; input.onKey = (code) => { if (code === "KeyI" && ui.mode === "play") { showStats = !showStats; if (!showStats) ui.stats(null); } };

// Each frame
/** Where the menu looks from on each map: how far out, how high, and the height it looks at. */
const VIEWS: Record<number, readonly [number, number, number]> = { [MapId.City]: [205, 50, 20], [MapId.Keys]: [212, 58, 4], [MapId.Peak]: [205, 52, 16], [MapId.Lab]: [128, 50, 2] };
const times: number[] = [], frames: number[] = [], free = { on: false, blind: false, at: new THREE.Vector3(), to: new THREE.Vector3() };
const look = new THREE.Vector3(), spot = new THREE.Vector3(), way = new THREE.Vector3(), start = performance.now();
let satAt = 0;
let last = start, statsAt = 0, paceAt = 0, playedAt = 0;
const sizeOf = (d: Duck): number => { const h = d.hold; if (h instanceof Prop) return Math.hypot(h.size.x, h.size.y, h.size.z) / 2; if (h instanceof Section) return Math.hypot(h.size.x, h.size.y, h.size.z) / 2; return DUCK_HEIGHT * 0.56; };
const loose = (): Loose[] => { const l: Loose[] = []; for (const p of sim.entities(Prop)) if (p.moving) l.push({ x: p.position.x, y: p.position.y, z: p.position.z, r: 1 }); for (const d of all()) if (d.state !== WALKING && d.state !== SEATED) l.push({ x: d.position.x, y: d.position.y, z: d.position.z, r: 1 }); return l; };
function hints(me: Duck) {
    const hold = me.hold !== null, aim = me.aim, key = (k: string) => (input.touch ? "" : k);
    ui.aim(aim !== null); ui.charge(hold ? me.charge / CHARGE_TICKS : me.jumpCharge / CHARGE_TICKS, !hold);
    if (me.resetTicks > 20) { ui.hint(key("R"), `Rebuilding the ${ui.rebuilds} ${Math.min(100, Math.round((me.resetTicks / RESET_TICKS) * 100))}%`); return; }
    if (me.state === SEATED) { const off = me.car && narrow(me.car) ? "Get off" : "Get out"; ui.hints(performance.now() - satAt > 7000 ? [] : input.touch ? [["", me.place ? "Riding along" : "Push the stick to its edge to boost"]] : me.place ? [["F", off]] : [["Shift", "Boost"], ["Space", "Drift"], ["Click", me.car?.kind === Kind.Bike ? "Ring" : "Honk"], ["F", off]], true); return; }
    if (me.lift && !hold) { const ride: [string, string] = [key("F"), input.touch ? "" : me.place !== 0 ? "Ride along" : narrow(me.lift) ? "Ride" : "Drive"]; if (ride[1]) { ui.hints(aim ? [ride, [key("E"), aim instanceof Duck ? `Grab ${nameOf(aim)}` : "Grab"]] : [ride]); return; } }
    if (me.state === HELD) ui.hint("", "A duck is holding you"); else if (me.state === RAGDOLL && me.airTicks >= AIR_JUMP_TICKS) ui.hint(key("Space"), input.touch ? "Tap Jump to get up" : "Jump"); else if (hold) ui.hint(me.charge > 0 ? "" : key("Click"), me.charge > 0 ? "" : input.touch ? "" : "Hold to charge a throw");
    else if (aim) ui.hint(key("E"), aim instanceof Duck ? `Grab ${nameOf(aim)}` : input.touch ? "" : "Grab"); else ui.hint("", "");
}
function frame() {
    requestAnimationFrame(frame);
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000), t = (now - start) / 1000; frames.push(now - last); if (frames.length > 240) frames.shift(); last = now;
    sim.setInput(input.read());
    sim.frame();
    times.push(performance.now() - now); if (!testing && times.length > 240) times.shift();
    if (!mapReady()) return; // the last picture stays until the new map is there
    const list = all(), me = list.find((d) => d.isOwner && !d.npc), playing = ui.mode !== "menu";
    const people = room && me ? list.reduce((n, d) => n + (d.npc ? 0 : 1), 0) : 0; if (crowd && people && people !== crowd) audio.play(people > crowd ? "player_in" : "player_out"); crowd = people;
    input.shared = list.some((d) => !d.npc && !d.isOwner);
    city.show(sim);
    for (const p of sim.entities(Prop)) if (p.kind === Kind.GiantDuck) city.solids.push({ x: p.position.x, y: p.position.y, z: p.position.z, w: p.size.x * 0.75, h: p.size.y * 0.9, d: p.size.z * 0.75 });
    ui.rebuilds = shown.map === MapId.Lab ? "lab" : "island"; storyHud.show(sim, playing ? me : undefined, now);
    if (me && playing && me.tag !== saved.name && !testing) rename();
    if (me) dress(me, now);
    document.body.classList.toggle("touch", input.touch); touch.show(me, ui.mode === "play");
    // A phone that can't keep up gets simpler graphics, once
    if (saved.auto && playing && saved.quality !== "low" && frames.length === 240 && now > paceAt) { paceAt = now + 5000; if (now - playedAt > 6000 && frames.reduce((a, b) => a + b, 0) / 240 > 22) { saved.quality = "low"; save(); apply(); } }
    const cars = sim.entities(CarE), rolling = cars.filter((e) => e.car.driven).map((e) => ({ car: e.car, speed: e.engine.speed, slip: Math.max(...[e.frontLeft, e.frontRight, e.rearLeft, e.rearRight].map((w) => { const h = w.groundHit(); return h ? Math.max(Math.abs(h.sidewaysSlip), e.car.drift ? 0.4 : 0) : 0; })) }));
    sway(cars, dt); const sits = me?.state === SEATED; if (sits && !input.seated) satAt = now; input.seat(sits); document.body.classList.toggle("driving", sits);
    if (me && playing) { feel.follow(me, input, input.third, input.idle, dt); }
    if (me && playing && !free.on) feel.place(camera, me, input.third, input.yaw, input.pitch, city.solids, dt, t);
    else if (!free.on) { const a = t * 0.03 - 0.75, [far, high, to] = VIEWS[shown.map] ?? VIEWS[0]!; camera.position.set(Math.sin(a) * far, high + Math.sin(t * 0.11) * 8, Math.cos(a) * far); camera.lookAt(0, to, 0); if (camera.fov !== 50) { camera.fov = 50; camera.updateProjectionMatrix(); } }
    if (free.on) { camera.position.copy(free.at); camera.lookAt(free.to); if (camera.fov !== 75) { camera.fov = 75; camera.updateProjectionMatrix(); } }
    camera.updateMatrixWorld(); camera.getWorldDirection(look);
    stage.frame(t, camera.position, look); life.tick(t, camera.position);
    const first = playing && !input.third && !free.on, aim = playing ? (me?.aim ?? null) : null;
    ducks.show(list, dt, t, sim.travel.last, aim instanceof Duck ? aim.id : 0, me && first ? me.id : 0, feel.holdDuck);
    lab.show(sim, list, ducks, me && first ? me.id : 0, city.solids, t, dt, (at) => effects.smoke(at, 1.6, { x: 0, y: 2, z: 0 }));
    patches.begin();
    for (const d of list) { if (d.state === SEATED) continue; const p = d.position, feet = DUCK_HEIGHT / 2, under = d.grounded ? feet : Math.min(rayTo(city.solids, spot.set(p.x, p.y, p.z), DOWN, 40), Math.max(feet, p.y - bedAt(p.x, p.z))); patches.add(p.x, p.y - under, p.z, under - feet); }
    patches.end();
    props.show(sim.entities(Prop), cars, camera, aim instanceof Prop ? aim : null, t, feel.holdProp, (id) => { const h = list.find((d) => d.id === id); return h ? Math.min(1, h.charge / CHARGE_TICKS) : 0; });
    fleet.show(sim.entities(Aircraft), sim.travel.last, dt, effects, Math.min(1, effects.budget + 0.25));
    effects.ribbons.begin(t);
    effects.tele.show(list, sizeOf, (d, out) => { const h = d.hold!; out.set(h.position.x, h.position.y, h.position.z); }, (d, out) => { if (d === me && first) { out.set(0.34, -0.42, -0.9).applyQuaternion(camera.quaternion).add(camera.position); } else ducks.headOf(d.id, out); }, loose, camera.position, dt, t);
    for (const d of list) if (d.trail === RAINBOW) effects.flair.path(d.id, d.position, camera.position);
    effects.ribbons.end();
    effects.tick(dt, t, camera.position, list, rolling, city);
    audio.listen(camera); audio.engines(playing ? rolling.map(({ car, speed, slip }) => ({ id: car, at: car.position, look: car.look(), speed, gas: car.gas, boost: car.boost && car.gas > 0, slip, mine: !!sits && me?.car === car })) : []); audio.muffle(stage.under, dt);
    if (playing && me) {
        hints(me); ui.setRoom(room || sim.status.room, list.reduce((n, d) => n + (d.npc ? 0 : 1), 0)); audio.charge(input.enabled ? Math.max(me.hold ? me.charge / CHARGE_TICKS : me.jumpCharge / CHARGE_TICKS, 0) || -1 : -1);
        ui.frame(camera, list.filter((d) => d !== me).map((d) => { spot.set(d.position.x, d.position.y + DUCK_HEIGHT / 2 + 0.4 + riseOf(d.hat) * DRAWN, d.position.z); way.copy(spot).sub(camera.position); const far = way.length(); way.divideScalar(far); return { id: d.id, text: nameOf(d), player: !d.npc, at: spot.clone(), seen: far < (d.npc ? (shown.map === MapId.Lab ? 26 : 42) : 150) && rayTo(city.solids, camera.position, way, far) >= far - 0.01, d: far }; }));
    }
    renderer.info.reset();
    if (!free.blind) stage.render();
    if (showStats && now - statsAt > 400) { statsAt = now; const s = [...frames].sort((a, b) => a - b), q = [...times].slice(-240).sort((a, b) => a - b), f = (l: number[], p: number) => l[Math.floor(l.length * p)]!.toFixed(1); ui.stats(`${(1000 / (frames.reduce((a, b) => a + b, 0) / frames.length)).toFixed(0)} fps\nframe ${f(s, 0.95)} ms at worst\nmatch ${f(q, 0.5)} ms, ${f(q, 0.95)} at worst\n${renderer.info.render.calls} draw calls\nping ${Math.round(sim.status.ping)} ms`); }
}

if (testing) {
    (await import("./page/test-hooks.js")).installTestHooks(sim, input, times, (map) => { picked = map; });
    Object.assign(window, { Session, free, renderer, stage, ui, frames, feel, effects, clearView: (x: number, y: number, z: number, far: number, high: number) => { const from = new THREE.Vector3(x, y, z); let best = [x + far, high, z], most = 0; for (let a = 0; a < 6.28; a += 0.2) { const to = new THREE.Vector3(x + Math.sin(a) * far, high, z + Math.cos(a) * far), d = to.clone().sub(from), l = d.length(), o = from.clone().addScaledVector(d.normalize(), 13), c = rayTo(city.solids, o, d, l - 13, 1.5); if (c > most) { most = c; best = [to.x, to.y, to.z]; } } return best; } }); input.enabled = true; ui.playing();
} else {
    const code = params.get("join");
    if (code) { ui.mode = "menu"; void ui.joining(code.toUpperCase()); } else ui.home();
}
let waited = 0; while (!mapReady() && waited++ < 400) { sim.frame(); await new Promise((r) => setTimeout(r, 10)); } if (testing) Object.assign(window, { waited });
city.show(sim); loaded(0.9); await breathe();
// Every shader is ready before the first throw, so none of them stalls the game later
await stage.warm();
frame(); loaded(1); if (!testing) audio.begin();
requestAnimationFrame(() => requestAnimationFrame(() => { const l = document.querySelector("#loading")!; l.classList.add("done"); setTimeout(() => l.remove(), 600); }));

import "./match/entities.js"; // first: the classes name each other, and these definitions need them all
import * as THREE from "three";
import { Session } from "@purrnet/cheetah";
import { Simulation } from "@purrnet/three";
import { game } from "./game/game.js";
import "./match/rules.js";
import { Duck } from "./match/duck.js";
import { Kind } from "./match/kinds.js";
import { Prop } from "./match/prop.js";
import { Section } from "./match/section.js";
import { AIR_JUMP_TICKS, CHARGE_TICKS, HELD, RAGDOLL, RESET_TICKS, WALKING } from "./match/tuning.js";
import { bedAt } from "./page/art/ground.js";
import { Audio } from "./page/audio.js";
import { CityView } from "./page/city.js";
import { DuckView, loadDuck } from "./page/ducks.js";
import { Effects } from "./page/effects.js";
import { Feel, rayTo } from "./page/feel.js";
import { Life } from "./page/life.js";
import { PlayerInput } from "./page/input.js";
import { Patches } from "./page/post.js";
import { PropView } from "./page/props.js";
import { save, saved } from "./page/settings.js";
import { Stage } from "./page/stage.js";
import type { Loose } from "./page/telekinesis.js";
import { portrait, Ui } from "./page/ui.js";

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

const input = new PlayerInput(canvas), audio = new Audio(), feel = new Feel();
const all = (): readonly Duck[] => sim.entities(Duck), mine = () => all().find((d) => d.isOwner && !d.npc);
const nameOf = (d: Duck): string => (d.npc ? NAMES[d.id % NAMES.length]! : d.tag);
const city = new CityView(actors, stage.mats), ducks = new DuckView(actors, duckShape, stage.atlas.map, stage.atlas.bump), props = new PropView(actors, duckShape, stage.atlas.map, stage.atlas.bump, stage.wind), life = new Life(scene, stage.mats.facade), patches = new Patches(scene), DOWN = new THREE.Vector3(0, -1, 0);

// The menu, and rooms
let room = "", lastRoom = "", leaving = false, crowd = 0;
const WHY: Record<string, string> = { full: "That game is full. It holds eight ducks.", "wrong-build": "Your copy of DUCK! is different from your friend's. Reload both pages, then try again.", "timed-out": "The game didn't answer. Check your connection and try again.", failed: "No game has that code. Check it and try again.", ended: "That game has ended.", closed: "That game isn't taking new players." };
const rename = () => { const d = mine(); if (d && d.tag !== saved.name) d.rename(saved.name); };
async function play() {
    ui.playing(); input.enabled = true; audio.start(); audio.hush("room_open"); audio.hush("leave"); audio.playMusic(true); ui.again(false);
    for (let i = 0; i < 6; i++) { if (await input.lock()) return; await new Promise((r) => setTimeout(r, 260)); if (ui.mode !== "play") return; }
    ui.again(true);
}
/** The relay says "failed" both for a code nobody uses and for a room without a free place. Only its sentence tells them apart. */
function whyNot(reason: string, message: string): string {
    if (reason === "failed" && /may be full/i.test(message)) return "That game is full, or it has ended. A game holds eight ducks.";
    if (reason === "failed" && !/^no room/i.test(message)) return message;
    return WHY[reason] ?? message;
}
const ui: Ui = new Ui({
    async host() { const r = await Session.open(); audio.play(r.ok ? "room_open" : "problem"); if (!r.ok) { if (sim.status.state === "offline") void Session.start(); return { why: r.message }; } room = lastRoom = r.room; ui.setRoom(room, 1); return { room }; },
    async join(code) { const r = await Session.join(code); if (!r.ok) { audio.play("problem"); if (sim.status.state === "offline") void Session.start(); return whyNot(r.reason, r.message); } room = lastRoom = r.room || code; return undefined; },
    offline() { void play(); }, play() { void play(); },
    leave() { leaving = true; input.release(); audio.playMusic(false); audio.play("leave"); room = ""; Session.leave(); void Session.start(); ui.setRoom("", 1); history.replaceState(null, "", location.pathname); ui.home(); setTimeout(() => { leaving = false; }, 500); },
    rename, settings: apply, click() { audio.start(); audio.play("menu"); }, hover() { audio.play("menu"); }, progress: () => sim.status.joinProgress,
});
const effects = new Effects(scene, stage.mats.glass, feel, audio, ui, city.seedOf, (id) => { const d = all().find((x) => x.id === id); return d ? nameOf(d) : ""; }, mine);
function apply() { input.sensitivity = saved.sensitivity; feel.baseFov = saved.fov; feel.shakeAmount = saved.shake; audio.volumes(saved.effects, saved.music); if (stage.quality !== saved.quality) stage.setQuality(saved.quality); effects.budget = saved.quality === "low" ? 0.35 : saved.quality === "medium" ? 0.75 : 1; }
save(); apply();
Session.onDisconnected(({ reason, message }) => {
    if (leaving || reason === "left" || !room) return;
    const code = lastRoom; room = ""; input.release(); audio.playMusic(false); audio.play("problem"); void Session.start(); ui.setRoom("", 1);
    ui.lost(code, reason === "ended" ? WHY.ended! : message || "The game stopped answering.");
});
input.onLock = (locked) => { if (!locked && ui.mode === "play") { input.release(); audio.charge(-1); audio.playMusic(false); ui.pause(); } else if (locked) ui.again(false); };
canvas.addEventListener("click", () => { if (ui.mode === "play" && !input.locked) void input.lock().then((ok) => ui.again(!ok)); });
input.tick = () => sim.travel.last;
let showStats = false; input.onKey = (code) => { if (code === "KeyI" && ui.mode === "play") { showStats = !showStats; if (!showStats) ui.stats(null); } };

// Each frame
const times: number[] = [], frames: number[] = [], free = { on: false, blind: false, at: new THREE.Vector3(), to: new THREE.Vector3() };
const look = new THREE.Vector3(), spot = new THREE.Vector3(), way = new THREE.Vector3(), start = performance.now();
let last = start, statsAt = 0;
const sizeOf = (d: Duck): number => { const h = d.hold; if (h instanceof Prop) return Math.hypot(h.size.x, h.size.y, h.size.z) / 2; if (h instanceof Section) return Math.hypot(h.size.x, h.size.y, h.size.z) / 2; return 1.35; };
const loose = (): Loose[] => { const l: Loose[] = []; for (const p of sim.entities(Prop)) if (p.moving) l.push({ x: p.position.x, y: p.position.y, z: p.position.z, r: 1 }); for (const d of all()) if (d.state !== WALKING) l.push({ x: d.position.x, y: d.position.y, z: d.position.z, r: 1.3 }); return l; };
function hints(me: Duck) {
    const hold = me.hold !== null, aim = me.aim;
    ui.aim(aim !== null); ui.charge(hold ? me.charge / CHARGE_TICKS : me.jumpCharge / CHARGE_TICKS, !hold);
    if (me.resetTicks > 20) { ui.hint("R", `Rebuilding the city ${Math.min(100, Math.round((me.resetTicks / RESET_TICKS) * 100))}%`); return; }
    if (me.state === HELD) ui.hint("", "A duck is holding you"); else if (me.state === RAGDOLL && me.airTicks >= AIR_JUMP_TICKS) ui.hint("Space", "Jump"); else if (hold) ui.hint(me.charge > 0 ? "" : "Click", me.charge > 0 ? "" : "Hold to charge a throw");
    else if (aim) ui.hint("E", aim instanceof Duck ? `Grab ${nameOf(aim)}` : "Grab"); else ui.hint("", "");
}
function frame() {
    requestAnimationFrame(frame);
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000), t = (now - start) / 1000; frames.push(now - last); if (frames.length > 240) frames.shift(); last = now;
    sim.setInput(input.read());
    sim.frame();
    times.push(performance.now() - now); if (!testing && times.length > 240) times.shift();
    const list = all(), me = list.find((d) => d.isOwner && !d.npc), playing = ui.mode !== "menu", third = input.third;
    const people = room && me ? list.reduce((n, d) => n + (d.npc ? 0 : 1), 0) : 0; if (crowd && people && people !== crowd) audio.play(people > crowd ? "player_in" : "player_out"); crowd = people;
    input.shared = list.some((d) => !d.npc && !d.isOwner);
    city.show(sim);
    for (const p of sim.entities(Prop)) if (p.kind === Kind.GiantDuck) city.solids.push({ x: p.position.x, y: p.position.y, z: p.position.z, w: p.size.x * 0.75, h: p.size.y * 0.9, d: p.size.z * 0.75 });
    if (me && playing && me.tag !== saved.name && !testing) rename();
    if (me && playing && !free.on) feel.place(camera, me, third, input.yaw, input.pitch, city.solids, dt, t);
    else if (!free.on) { const a = t * 0.03 - 0.75; camera.position.set(Math.sin(a) * 205, 50 + Math.sin(t * 0.11) * 8, Math.cos(a) * 205); camera.lookAt(0, 20, 0); if (camera.fov !== 50) { camera.fov = 50; camera.updateProjectionMatrix(); } }
    if (free.on) { camera.position.copy(free.at); camera.lookAt(free.to); if (camera.fov !== 75) { camera.fov = 75; camera.updateProjectionMatrix(); } }
    camera.updateMatrixWorld(); camera.getWorldDirection(look);
    stage.frame(t, camera.position, look); life.tick(t, camera.position);
    const first = playing && !third && !free.on, aim = playing ? (me?.aim ?? null) : null;
    ducks.show(list, dt, t, sim.travel.last, aim instanceof Duck ? aim.id : 0, me && first ? me.id : 0, feel.holdDuck);
    patches.begin();
    for (const d of list) { const p = d.position, under = d.grounded ? 1.2 : Math.min(rayTo(city.solids, spot.set(p.x, p.y, p.z), DOWN, 40), Math.max(1.2, p.y - bedAt(p.x, p.z))); patches.add(p.x, p.y - under, p.z, under - 1.2); }
    patches.end();
    props.show(sim.entities(Prop), camera, aim instanceof Prop ? aim : null, t, feel.holdProp, (id) => { const h = list.find((d) => d.id === id); return h ? Math.min(1, h.charge / CHARGE_TICKS) : 0; });
    effects.ribbons.begin(t);
    effects.tele.show(list, sizeOf, (d, out) => { const h = d.hold!; out.set(h.position.x, h.position.y, h.position.z); }, (d, out) => { if (d === me && first) { out.set(0.34, -0.42, -0.9).applyQuaternion(camera.quaternion).add(camera.position); } else ducks.headOf(d.id, out); }, loose, camera.position, dt, t);
    effects.ribbons.end();
    effects.tick(dt, t, camera.position, list, city);
    audio.listen(camera);
    if (playing && me) {
        hints(me); ui.setRoom(room || sim.status.room, list.reduce((n, d) => n + (d.npc ? 0 : 1), 0)); audio.charge(input.enabled ? Math.max(me.hold ? me.charge / CHARGE_TICKS : me.jumpCharge / CHARGE_TICKS, 0) || -1 : -1);
        ui.frame(camera, list.filter((d) => d !== me).map((d) => { spot.set(d.position.x, d.position.y + 1.62, d.position.z); way.copy(spot).sub(camera.position); const far = way.length(); way.divideScalar(far); return { id: d.id, text: nameOf(d), player: !d.npc, at: spot.clone(), seen: far < (d.npc ? 42 : 150) && rayTo(city.solids, camera.position, way, far) >= far - 0.01, d: far }; }));
    }
    renderer.info.reset();
    if (!free.blind) stage.render();
    if (showStats && now - statsAt > 400) { statsAt = now; const s = [...frames].sort((a, b) => a - b), q = [...times].slice(-240).sort((a, b) => a - b), f = (l: number[], p: number) => l[Math.floor(l.length * p)]!.toFixed(1); ui.stats(`${(1000 / (frames.reduce((a, b) => a + b, 0) / frames.length)).toFixed(0)} fps\nframe ${f(s, 0.95)} ms at worst\nmatch ${f(q, 0.5)} ms, ${f(q, 0.95)} at worst\n${renderer.info.render.calls} draw calls\nping ${Math.round(sim.status.ping)} ms`); }
}

if (testing) {
    (await import("./page/test-hooks.js")).installTestHooks(sim, input, times);
    Object.assign(window, { free, renderer, stage, ui, frames, feel, effects, clearView: (x: number, y: number, z: number, far: number, high: number) => { const from = new THREE.Vector3(x, y, z); let best = [x + far, high, z], most = 0; for (let a = 0; a < 6.28; a += 0.2) { const to = new THREE.Vector3(x + Math.sin(a) * far, high, z + Math.cos(a) * far), d = to.clone().sub(from), l = d.length(), o = from.clone().addScaledVector(d.normalize(), 13), c = rayTo(city.solids, o, d, l - 13, 1.5); if (c > most) { most = c; best = [to.x, to.y, to.z]; } } return best; } }); input.enabled = true; ui.playing();
} else {
    ui.duckPicture = portrait(duckShape);
    const code = params.get("join");
    if (code) { ui.mode = "menu"; void ui.joining(code.toUpperCase()); } else ui.home();
}
city.show(sim); loaded(0.9); await breathe();
// Every shader is ready before the first throw, so none of them stalls the game later
await stage.warm();
frame(); loaded(1);
requestAnimationFrame(() => requestAnimationFrame(() => { const l = document.querySelector("#loading")!; l.classList.add("done"); setTimeout(() => l.remove(), 600); }));

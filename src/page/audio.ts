import type * as THREE from "three";
import { Motors, type Running } from "./motor.js";

/** Every sound in src/sfx. A new file there starts to play as soon as its name matches one below. */
const FILES = import.meta.glob<string>("../sfx/*.{mp3,wav,ogg,m4a}", { eager: true, query: "?url", import: "default" });
const file = (name: string): string | undefined => Object.entries(FILES).find(([p]) => p.slice(p.lastIndexOf("/") + 1).replace(/\.\w+$/, "") === name)?.[1];

interface Entry {
    volume: number; copies: number;
    /** The files it plays, one at random each time, and how loud each is next to the others. Without this, the file has the entry's name. */
    files?: Record<string, number>;
    /** The lowest and highest pitch it plays at, where 1 is the file's own. Without this it varies by 6%. */
    pitch?: [number, number];
    /** Starts where the file gets loud, for a hit that would sound late after the file's quiet start. */
    prompt?: boolean;
    /** Seconds before it may start again, unless the new one is twice as loud. A falling tower makes up to 186 impacts a second. */
    gap?: number;
    /** The seconds of the file that repeat. */
    loop?: [number, number];
}
/** Every sound of the game. One without a file in src/sfx is silent. */
export const MANIFEST = {
    grab: { volume: 0.6, copies: 3 }, throw: { volume: 0.7, copies: 4 }, scream: { volume: 0.75, copies: 3 }, scream2: { volume: 0.75, copies: 3 }, shatter: { volume: 0.8, copies: 5 },
    impact: { volume: 0.5, copies: 5, files: { "impact-1": 1.7, "impact-2": 1 }, pitch: [0.8, 1.25], prompt: true, gap: 0.07 }, // something loose hits something hard
    collapse: { volume: 0.65, copies: 3, files: { "building-collapse": 1 } },           // a building comes down
    npc_hit: { volume: 0.7, copies: 3, files: { "hit-other-duck": 1 }, prompt: true },  // a wandering duck is struck
    hit: { volume: 0.75, copies: 2, files: { punch: 1 }, pitch: [0.85, 0.95] },         // something hits you, but not hard enough to knock you out
    knocked_out: { volume: 1.3, copies: 1, files: { punch: 1 }, pitch: [0.82, 0.92] },  // a duck knocks you out
    jump: { volume: 0.35, copies: 2 },
    charge: { volume: 0.35, copies: 1, loop: [1.21, 1.46] }, // swells while a throw or a jump charges, then holds. It pulses, and both ends of the loop are in the quiet between two pulses
    land: { volume: 0.5, copies: 3, files: { "land-1": 1, "land-2": 1 } },              // a hard landing
    glass: { volume: 0.5, copies: 4, files: { "glass-1": 1, "glass-2": 1.3, "glass-3": 1 }, pitch: [0.88, 1.14] }, // glass cracks, or falls after a break
    splash: { volume: 0.5, copies: 3, files: { "splash-1": 1, "splash-2": 0.7 }, pitch: [0.9, 1.12], prompt: true, gap: 0.1 }, // something or somebody falls into the sea
    ignite: { volume: 1.6, copies: 3, prompt: true },     // the blimp or a balloon catches fire
    boom: { volume: 1.1, copies: 3 },        // and blows up: the deep part,
    blast: { volume: 0.5, copies: 3 },       // and the sharp one
    drop: { volume: 0.25, copies: 2 },       // letting go
    coins: { volume: 0.5, copies: 3, pitch: [0.95, 1.2], gap: 0.16 }, // you earn DuckDollars
    purchase: { volume: 0.6, copies: 1, pitch: [1, 1] },              // and spend them
    hover: { volume: 0.9, copies: 2, gap: 0.1 },  // the pointer reaches a button in a menu. A click is silent
    // KDE's Oxygen system sounds from 2008, at their own pitch. They are open source: see src/sfx/CREDITS.md
    room_open: { volume: 0.55, copies: 1, files: { "oxygen-desktop-login-short": 1 }, pitch: [1, 1] },          // a room of your own is ready
    leave: { volume: 0.5, copies: 1, files: { "oxygen-desktop-logout": 1 }, pitch: [1, 1] },                    // back to the menu
    player_in: { volume: 0.8, copies: 2, files: { "oxygen-device-added": 1 }, pitch: [1, 1] },                  // somebody joins the room
    player_out: { volume: 1.1, copies: 2, files: { "oxygen-service-logout": 1 }, pitch: [1, 1] },               // somebody leaves it
    knockout: { volume: 1.15, copies: 1, files: { "oxygen-outcome-success": 1 }, pitch: [1, 1], gap: 2 },       // you knock a duck out
    problem: { volume: 1.1, copies: 1, files: { "oxygen-message-connectivity-error-serious": 1 }, pitch: [1, 1] }, // a wrong code, a full room or a lost connection
    city_reset: { volume: 1, copies: 1, files: { "oxygen-trash-empty": 1 }, pitch: [1, 1] },                    // the city is rebuilt
} satisfies Record<string, Entry>;
export type Sound = keyof typeof MANIFEST;

/** A sound is at full volume up to NEAR meters away, and then fades at this rate. */
const NEAR = 9, FADE = 1.1;
/** Under water only the music below this many hertz comes through. Any lower, and a phone's speaker would play almost nothing of it. */
const MUFFLED = 500;
/** How fast it plays there. It sinks in pitch with the speed, as a tape does. */
const SLOWED = 0.85;
/** One file of a sound, ready to play. */
interface Take { buffer: AudioBuffer; volume: number; from: number }
/** The second where a file first reaches a tenth of its peak, less a moment for the attack. */
function loudFrom(b: AudioBuffer): number {
    const sides = Array.from({ length: b.numberOfChannels }, (_, i) => b.getChannelData(i));
    let top = 0; for (const s of sides) for (const v of s) top = Math.max(top, Math.abs(v));
    for (let i = 0; i < b.length; i++) if (sides.some((s) => Math.abs(s[i]!) > top / 10)) return Math.max(0, i / b.sampleRate - 0.01);
    return 0;
}

export class Audio {
    private ctx: AudioContext | null = null;
    private effects!: GainNode; private music!: GainNode; private water!: BiquadFilterNode;
    private readonly takes = new Map<Sound, Take[]>();
    private readonly playing = new Map<Sound, { source: AudioBufferSourceNode; gain: GainNode }[]>();
    private readonly pitches = new Map<Sound, number>();
    private readonly latest = new Map<Sound, { at: number; loud: number }>();
    private readonly ear = { x: 0, y: 0, z: 0 };
    private tune: HTMLAudioElement | null = null; private wantMusic = false; private under = false; private pace = 1;
    private loop: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
    effectsVolume = 0.7; musicVolume = 0.35;
    private motors: Motors | null = null;

    /** Starts the sound without waiting for a click. A browser that doesn't allow that yet does from the first click, tap or key, anywhere on the page. */
    begin() {
        this.start();
        for (const type of ["pointerdown", "pointerup", "touchend", "keydown"]) addEventListener(type, () => this.start(), { capture: true, passive: true });
    }
    start() {
        if (this.ctx) {
            if (this.ctx.state !== "running") void this.ctx.resume().catch(() => {});
            if (this.wantMusic && this.tune?.paused) void this.tune.play().catch(() => {}); // the browser refused it before
            return;
        }
        const c = (this.ctx = new AudioContext());
        this.effects = c.createGain(); this.music = c.createGain();
        const limit = c.createDynamicsCompressor(); limit.threshold.value = -9; limit.ratio.value = 8; limit.connect(c.destination);
        this.water = new BiquadFilterNode(c, { type: "lowpass", frequency: this.under ? MUFFLED : c.sampleRate / 2 });
        this.motors = new Motors(c, this.effects, NEAR, FADE);
        this.effects.connect(limit); this.music.connect(this.water).connect(limit); this.volumes(this.effectsVolume, this.musicVolume);
        for (const name of Object.keys(MANIFEST) as Sound[]) {
            const entry: Entry = MANIFEST[name], takes: Take[] = []; this.takes.set(name, takes);
            for (const [from, volume] of Object.entries(entry.files ?? { [name]: 1 })) {
                const url = file(from);
                if (url) void fetch(url).then((r) => r.arrayBuffer()).then((b) => c.decodeAudioData(b)).then((buffer) => takes.push({ buffer, volume, from: entry.prompt ? loudFrom(buffer) : 0 })).catch(() => console.warn(`The sound ${from} could not be read.`));
            }
        }
        const url = file("duckBGM");
        if (url) { this.tune = new window.Audio(url); this.tune.loop = true; this.tune.preservesPitch = false; this.tune.preload = "auto"; c.createMediaElementSource(this.tune).connect(this.music); if (this.wantMusic) void this.tune.play().catch(() => {}); }
    }
    volumes(effects: number, music: number) {
        this.effectsVolume = effects; this.musicVolume = music;
        if (this.ctx) { this.effects.gain.setTargetAtTime(effects * effects * 1.4, this.ctx.currentTime, 0.03); this.music.gain.setTargetAtTime(music * music * 1.4, this.ctx.currentTime, 0.03); }
    }
    playMusic(on: boolean) { this.wantMusic = on; if (!this.tune) return; if (on) void this.tune.play().catch(() => {}); else this.tune.pause(); }

    /** The music sounds dull and slow while the camera is under water. Call it each frame, because the speed glides there. */
    muffle(on: boolean, dt: number) {
        this.pace += Math.max(-dt * 0.3, Math.min(dt * 0.3, (on ? SLOWED : 1) - this.pace));
        const pace = Math.round(this.pace * 100) / 100; if (this.tune && this.tune.playbackRate !== pace) this.tune.playbackRate = pace;
        if (on === this.under) return;
        // Half the sample rate lets all of it through
        this.under = on; if (this.ctx) this.water.frequency.setTargetAtTime(on ? MUFFLED : this.ctx.sampleRate / 2, this.ctx.currentTime, 0.08);
    }

    /** A new pitch for a sound, at least a quarter of its range away from the last one, so two in a row never sound the same. */
    private pitch(name: Sound, [low, high]: [number, number] = [0.94, 1.06]): number {
        const part = ((this.pitches.get(name) ?? Math.random()) + 0.25 + Math.random() * 0.5) % 1; this.pitches.set(name, part);
        return low * (high / low) ** part;
    }
    /** Fades out first, because a long sound that stops dead clicks. */
    private fade(one: { source: AudioBufferSourceNode; gain: GainNode }, slow: number) { const now = this.ctx!.currentTime; one.gain.gain.setTargetAtTime(0, now, slow); one.source.stop(now + slow * 6); }
    /** Ends a sound early. */
    hush(name: Sound) { for (const one of this.playing.get(name)?.splice(0) ?? []) this.fade(one, 0.15); }
    /** With a place, it comes from there. Without one it is the player's own, and plays flat. */
    play(name: Sound, o: { at?: { x: number; y: number; z: number }; volume?: number; rate?: number } = {}) {
        const c = this.ctx, takes = this.takes.get(name), entry: Entry = MANIFEST[name];
        if (!c || !takes?.length || c.state !== "running") return;
        const volume = entry.volume * (o.volume ?? 1), far = o.at ? Math.hypot(o.at.x - this.ear.x, o.at.y - this.ear.y, o.at.z - this.ear.z) : 0, loud = volume * NEAR / (NEAR + FADE * Math.max(0, far - NEAR)), before = this.latest.get(name);
        if (entry.gap && before && c.currentTime - before.at < entry.gap && loud < before.loud * 2) return;
        this.latest.set(name, { at: c.currentTime, loud });
        const list = this.playing.get(name) ?? []; this.playing.set(name, list);
        if (list.length >= entry.copies) this.fade(list.shift()!, 0.02); // the oldest makes room
        const take = takes[Math.floor(Math.random() * takes.length)]!, source = c.createBufferSource(), gain = c.createGain(), one = { source, gain }; source.buffer = take.buffer;
        source.playbackRate.value = (o.rate ?? 1) * this.pitch(name, entry.pitch); gain.gain.value = volume * take.volume;
        source.connect(gain);
        if (o.at) { const p = new PannerNode(c, { panningModel: "equalpower", distanceModel: "inverse", refDistance: NEAR, rolloffFactor: FADE, positionX: o.at.x, positionY: o.at.y, positionZ: o.at.z }); gain.connect(p).connect(this.effects); } else gain.connect(this.effects);
        list.push(one); source.onended = () => { const i = list.indexOf(one); if (i >= 0) list.splice(i, 1); gain.disconnect(); };
        source.start(0, take.from);
    }
    /** The rising hum of a charge, from 0 to 1. Less than 0 stops it. The file swells by itself, so only the pitch follows the charge. */
    charge(part: number) {
        const c = this.ctx, buffer = this.takes.get("charge")?.[0]?.buffer, { volume, loop: [from, to] } = MANIFEST.charge;
        if (!c || !buffer) return;
        if (part < 0) { if (this.loop) { this.loop.gain.gain.setTargetAtTime(0, c.currentTime, 0.04); this.loop.source.stop(c.currentTime + 0.2); this.loop = null; } return; }
        if (!this.loop) { const source = c.createBufferSource(), gain = c.createGain(); source.buffer = buffer; source.loop = true; source.loopStart = from; source.loopEnd = to; gain.gain.value = volume; source.connect(gain).connect(this.effects); source.start(); this.loop = { source, gain }; }
        this.loop.source.playbackRate.setTargetAtTime(0.8 + part * 0.8, c.currentTime, 0.05);
    }
    /** The engines of the cars somebody drives now. */
    engines(cars: readonly Running[]) { if (this.ctx?.state === "running") this.motors?.show(cars, this.ear); }
    honk(at: { x: number; y: number; z: number }, look: number) { if (this.ctx?.state === "running") this.motors?.honk(at, look); }
    door(at: { x: number; y: number; z: number }, into: boolean, look: number) { if (this.ctx?.state === "running") this.motors?.door(at, into, look); }
    listen(camera: THREE.Camera) {
        const c = this.ctx; if (!c) return;
        const l = c.listener, e = camera.matrixWorld.elements; this.ear.x = e[12]!; this.ear.y = e[13]!; this.ear.z = e[14]!;
        if (l.positionX) { l.positionX.value = e[12]!; l.positionY.value = e[13]!; l.positionZ.value = e[14]!; l.forwardX.value = -e[8]!; l.forwardY.value = -e[9]!; l.forwardZ.value = -e[10]!; l.upX.value = e[4]!; l.upY.value = e[5]!; l.upZ.value = e[6]!; }
        else { l.setPosition(e[12]!, e[13]!, e[14]!); l.setOrientation(-e[8]!, -e[9]!, -e[10]!, e[4]!, e[5]!, e[6]!); } // Firefox
    }
}

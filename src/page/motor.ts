/** What a car sounds like now. */
export interface Running { /** The same object for the same car. */ id: object; at: { x: number; y: number; z: number }; look: number; speed: number; gas: number; boost: boolean; slip: number; mine: boolean }
/** One voice for each body in art/cars.ts: how deep it idles, how much it putters, and the two notes of its horn. */
const VOICES = [
    { idle: 46, putter: 0.75, bright: 520, horn: [392, 494] }, // a bubble car putters
    { idle: 58, putter: 0.5, bright: 640, horn: [523, 659] },  // a small van hums
    { idle: 38, putter: 0.35, bright: 900, horn: [349, 440] }, // a roadster growls
    { idle: 32, putter: 0.6, bright: 480, horn: [262, 330] },  // a truck rumbles
] as const;
/** How many run at once: the nearest ones. */
const MOST = 4;
interface Motor { voice: (typeof VOICES)[number]; low: OscillatorNode; high: OscillatorNode; putt: OscillatorNode; depth: GainNode; tone: BiquadFilterNode; gain: GainNode; tires: GainNode; place: PannerNode; stop: () => void }

/** Engines, tires and horns. They are made here and not read from files, since an engine's pitch has to follow its car all the time. */
export class Motors {
    private readonly running = new Map<object, Motor>(); private readonly noise: AudioBuffer;
    constructor(private readonly c: AudioContext, private readonly out: AudioNode, private readonly near: number, private readonly fade: number) {
        this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    private at(p: { x: number; y: number; z: number }) { return new PannerNode(this.c, { panningModel: "equalpower", distanceModel: "inverse", refDistance: this.near, rolloffFactor: this.fade * 1.4, positionX: p.x, positionY: p.y, positionZ: p.z }); }
    private start(r: Running): Motor {
        const c = this.c, voice = VOICES[r.look] ?? VOICES[0], place = this.at(r.at), gain = new GainNode(c, { gain: 0 }), tone = new BiquadFilterNode(c, { type: "lowpass", frequency: voice.bright, Q: 2 }), beat = new GainNode(c, { gain: 0.7 }), depth = new GainNode(c, { gain: 0.3 });
        const low = new OscillatorNode(c, { type: "sawtooth", frequency: voice.idle }), high = new OscillatorNode(c, { type: "square", frequency: voice.idle * 2.01 }), half = new GainNode(c, { gain: 0.35 }), putt = new OscillatorNode(c, { type: "sine", frequency: 11 });
        low.connect(beat); high.connect(half).connect(beat); putt.connect(depth).connect(beat.gain); beat.connect(tone).connect(gain).connect(place);
        const hiss = new AudioBufferSourceNode(c, { buffer: this.noise, loop: true }), squeal = new BiquadFilterNode(c, { type: "bandpass", frequency: 1150, Q: 7 }), tires = new GainNode(c, { gain: 0 }); hiss.connect(squeal).connect(tires).connect(place);
        place.connect(this.out); for (const s of [low, high, putt, hiss]) s.start();
        return { voice, low, high, putt, depth, tone, gain, tires, place, stop: () => { const t = c.currentTime; for (const g of [gain, tires]) g.gain.setTargetAtTime(0, t, 0.12); for (const s of [low, high, putt, hiss]) s.stop(t + 0.8); low.onended = () => place.disconnect(); } };
    }
    /** Every frame, with each car somebody drives. */
    show(cars: readonly Running[], ear: { x: number; y: number; z: number }) {
        const t = this.c.currentTime, far = (r: Running) => (r.mine ? 0 : Math.hypot(r.at.x - ear.x, r.at.y - ear.y, r.at.z - ear.z)), list = cars.filter((r) => far(r) < 120).sort((a, b) => far(a) - far(b)).slice(0, MOST);
        for (const [id, m] of this.running) if (!list.some((r) => r.id === id)) { m.stop(); this.running.delete(id); }
        for (const r of list) {
            let m = this.running.get(r.id); if (!m) this.running.set(r.id, (m = this.start(r)));
            // It changes gear: the pitch climbs, and drops back at each one
            const v = Math.abs(r.speed), gear = Math.min(3, Math.floor(v / 9)), rev = 1 + Math.min(1.5, (v - gear * 9) / 9) * 0.85 + gear * 0.28 + Math.abs(r.gas) * 0.12 + (r.boost ? 0.3 : 0), hz = m.voice.idle * rev;
            m.low.frequency.setTargetAtTime(hz, t, 0.06); m.high.frequency.setTargetAtTime(hz * 2.01, t, 0.06); m.putt.frequency.setTargetAtTime(hz / 4, t, 0.06); m.depth.gain.setTargetAtTime(m.voice.putter * 0.5 / rev, t, 0.1);
            m.tone.frequency.setTargetAtTime(m.voice.bright * (0.8 + rev * 0.5) * (r.boost ? 1.5 : 1), t, 0.08); m.gain.gain.setTargetAtTime(0.075 + Math.abs(r.gas) * 0.055 + (r.boost ? 0.03 : 0), t, 0.08);
            m.tires.gain.setTargetAtTime(v > 4 ? Math.min(0.5, Math.max(0, r.slip - 0.18) * 0.7) : 0, t, 0.05);
            m.place.positionX.value = r.at.x; m.place.positionY.value = r.at.y; m.place.positionZ.value = r.at.z;
        }
    }
    /** Two short toots. */
    honk(at: { x: number; y: number; z: number }, look: number) {
        const c = this.c, t = c.currentTime, place = this.at(at), tone = new BiquadFilterNode(c, { type: "bandpass", frequency: 1300, Q: 0.8 }), gain = new GainNode(c, { gain: 0 }); tone.connect(gain).connect(place).connect(this.out);
        for (const [from, to] of [[0, 0.09], [0.14, 0.34]] as const) { gain.gain.setTargetAtTime(0.3, t + from, 0.008); gain.gain.setTargetAtTime(0, t + to, 0.02); }
        const notes = (VOICES[look] ?? VOICES[0]).horn.map((hz) => { const o = new OscillatorNode(c, { type: "sawtooth", frequency: hz }); o.connect(tone); o.start(t); o.stop(t + 0.6); return o; }); notes[0]!.onended = () => place.disconnect();
    }
    /** A car door: a soft thud and the click of its lock. */
    door(at: { x: number; y: number; z: number }, into: boolean) {
        const c = this.c, t = c.currentTime, place = this.at(at); place.connect(this.out);
        const thud = new OscillatorNode(c, { type: "sine", frequency: into ? 120 : 150 }), a = new GainNode(c, { gain: 0.6 }); thud.frequency.setTargetAtTime(48, t, 0.05); a.gain.setTargetAtTime(0, t + 0.03, 0.05); thud.connect(a).connect(place); thud.start(t); thud.stop(t + 0.5);
        const click = new AudioBufferSourceNode(c, { buffer: this.noise }), f = new BiquadFilterNode(c, { type: "highpass", frequency: 1800 }), b = new GainNode(c, { gain: 0.16 }); b.gain.setTargetAtTime(0, t + 0.01, 0.018); click.connect(f).connect(b).connect(place); click.start(t, Math.random() * 0.5, 0.2);
        thud.onended = () => place.disconnect();
    }
}

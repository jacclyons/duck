import { Vec2 } from "@purrnet/cheetah";
import { Controls } from "../match/controls.js";
import { PITCH_LIMIT, SENSITIVITY } from "../match/tuning.js";

/**
 * How often the look is sent, in ticks. A mouse moves all the time, and each move that reaches another machine contradicts
 * what it guessed and makes it play some ticks again.
 */
const LOOK_TICKS = 3;

/** Turns the keyboard and mouse, or the controls on a touch screen, into the match's Controls. */
export class PlayerInput {
    readonly controls = new Controls();
    yaw = 0;
    pitch = 0;
    third = false;
    /** In a car, where the match doesn't need the look, and which has a camera setting of its own. */
    seated = false;
    private other = true;
    private turnedAt = 0;
    /** From the settings: 1 is the normal speed. */
    sensitivity = 1;
    /** Nothing but the aim is sent while a menu is open. */
    enabled = false;
    /** A finger plays. It has no pointer to lock, and the buttons of page/touch.ts press the keys. */
    touch = matchMedia("(hover: none) and (pointer: coarse)").matches;
    private playing = false;
    private readonly stick = { x: 0, y: 0, run: false };
    /** The match's tick, for what is sent only every few of them. The beat changes together with a look. */
    tick: () => number = () => 0;
    onLock: (locked: boolean) => void = () => {};
    onKey: (code: string) => void = () => {};
    private readonly held = new Set<string>();
    private grab = false;
    private drop = false;
    private use = false;
    private wheel = 0;
    private emote = 0;
    private wheelRest = 0;
    private lookSlot = -1;
    private buttons = "";
    /** True while another player is here. Alone, every tick gets the exact look. */
    shared = false;

    constructor(private readonly canvas: HTMLElement) {
        addEventListener("keydown", (e) => {
            if (e.target instanceof HTMLInputElement) return;
            if (this.enabled && ["Space", "Tab", "ArrowUp", "ArrowDown"].includes(e.code)) e.preventDefault();
            if (!e.repeat) this.onKey(e.code);
            if (e.repeat || !this.enabled || e.metaKey || e.ctrlKey) return;
            this.press(e.code);
        });
        addEventListener("keyup", (e) => this.held.delete(e.code));
        addEventListener("blur", () => this.held.clear());
        addEventListener("mousedown", (e) => {
            if (!this.enabled || this.touch || !this.locked) return;
            if (e.button === 0) this.held.add("Mouse0");
            if (e.button === 2) this.drop = true;
        });
        addEventListener("mouseup", (e) => { if (e.button === 0) this.held.delete("Mouse0"); });
        addEventListener("contextmenu", (e) => e.preventDefault());
        addEventListener("mousemove", (e) => {
            if (!this.enabled || this.touch || !this.locked) return;
            // Some browsers report one huge jump just after the pointer locks
            if (Math.abs(e.movementX) > 600 || Math.abs(e.movementY) > 600) return;
            this.turn(e.movementX, e.movementY);
        });
        addEventListener("wheel", (e) => {
            if (!this.enabled || !this.locked) return;
            // A mouse wheel gives big steps, and a trackpad many small ones: 100 pixels are one notch
            const pixels = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
            this.wheelRest -= Math.max(-200, Math.min(200, pixels)) / 100;
            const whole = Math.trunc(this.wheelRest * 4) / 4;
            this.wheelRest -= whole;
            this.wheel += whole;
        }, { passive: true });
        document.addEventListener("pointerlockchange", () => { if (!this.touch) this.onLock(this.locked); });
        // A laptop with a touch screen has both, so the last one used decides
        addEventListener("pointerdown", (e) => { if (!this.enabled) this.touch = e.pointerType !== "mouse"; }, true);
    }

    press(code: string) {
        this.held.add(code);
        if (code === "KeyE") this.grab = true;
        if (code === "KeyF") this.use = true;
        if (code === "KeyP") this.third = !this.third;
        if (/^Digit[1-5]$/.test(code)) this.emote = Number(code.slice(5));
    }
    lift(code: string) { this.held.delete(code); }
    /** Getting into a car shows it from behind, and getting out goes back to the view from before. */
    seat(on: boolean) {
        if (on === this.seated) return;
        this.seated = on;
        [this.third, this.other] = [this.other, this.third];
        this.turnedAt = 0;
    }
    /** For how many seconds the view hasn't been turned. */
    get idle(): number { return (performance.now() - this.turnedAt) / 1000; }
    letGo() { this.drop = true; }
    push(notches: number) { this.wheel += notches; }
    /** Turns the view by so many pixels of a mouse. */
    turn(x: number, y: number) {
        this.turnedAt = performance.now();
        this.yaw -= x * SENSITIVITY * this.sensitivity;
        this.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, this.pitch - y * SENSITIVITY * this.sensitivity));
    }
    /** The stick on the screen: x is right and y is forward. */
    steer(x: number, y: number, run: boolean) { Object.assign(this.stick, { x, y, run }); }

    get locked(): boolean { return this.touch ? this.playing : document.pointerLockElement === this.canvas; }

    /** Resolves to false when the browser refuses, as it does for a second after Esc. */
    async lock(): Promise<boolean> {
        if (this.touch) { this.playing = true; return true; }
        try {
            await (this.canvas.requestPointerLock() as unknown as Promise<void> | undefined);
            return true;
        } catch { return false; }
    }

    release() {
        this.enabled = false;
        this.held.clear();
        this.steer(0, 0, false);
        this.playing = false;
        if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    }
    /** What Esc does with a mouse. */
    pause() { if (this.touch && this.playing) { this.playing = false; this.onLock(false); } }

    /** True while charging a throw, for the local effects. */
    down(code: string): boolean { return this.held.has(code); }

    read(): Controls {
        const c = this.controls, on = this.enabled, k = (code: string) => on && this.held.has(code);
        c.beat = Math.floor(this.tick() / 42);
        c.third = this.third;
        const s = this.stick, clamp = (n: number) => Math.max(-1, Math.min(1, n));
        c.move = new Vec2(clamp((k("KeyD") ? 1 : 0) - (k("KeyA") ? 1 : 0) + (on ? s.x : 0)), clamp((k("KeyW") ? 1 : 0) - (k("KeyS") ? 1 : 0) + (on ? s.y : 0)));
        // Sprint and jump together are a big jump, which has a button of its own on a touch screen
        c.sprint = k("ShiftLeft") || k("ShiftRight") || (on && s.run && !k("Space"));
        c.jump = k("Space");
        c.fire = k("Mouse0");
        c.reset = k("KeyR");
        c.grab = this.grab;
        c.drop = this.drop;
        c.use = this.use;
        c.wheel = this.wheel;
        c.emote = this.emote;
        // A throw, a grab or a turn of the keys goes out with the exact look of its moment
        const slot = Math.floor(this.tick() / (this.shared ? LOOK_TICKS : 1)), buttons = [c.move.x, c.move.y, c.sprint, c.jump, c.fire, c.reset, c.grab, c.drop, c.use, c.wheel, c.emote, c.third].join();
        if (!this.seated && (slot !== this.lookSlot || buttons !== this.buttons)) { c.yaw = this.yaw; c.pitch = this.pitch; }
        this.lookSlot = slot;
        this.buttons = buttons;
        this.grab = this.drop = this.use = false;
        this.wheel = this.emote = 0;
        return c;
    }
}

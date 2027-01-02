import * as THREE from "three";
import { MapId } from "../../match/land.js";

/** The light, the air and the water of a map. Colors with three numbers are linear. */
export interface Theme {
    sun: THREE.Vector3; top: THREE.Color; mid: THREE.Color; low: THREE.Color; glow: THREE.Color;
    /** A color at the horizon on the sun's side, and how much of it there is. */
    warm: THREE.Vector4;
    cloud: THREE.Color; cloudDark: THREE.Color; night: number; town: THREE.Color;
    deep: THREE.Color; water: THREE.Color; shallow: THREE.Color; far: THREE.Color; high: THREE.Color; bottom: THREE.Color;
    haze: string; near: number; end: number; light: string; power: number; above: string; below: string; fill: number; env: number;
    /** How much the lit windows outshine what they reflect. */
    lamps: number; snow: number;
}
const c = (r: number, g: number, b: number) => new THREE.Color(r, g, b);

export const THEMES: Record<number, Theme> = {
    [MapId.City]: {
        sun: new THREE.Vector3(0.52, 0.66, 0.54).normalize(), top: c(0.010, 0.262, 0.800), mid: c(0.107, 0.546, 0.930), low: c(0.672, 0.905, 1), glow: c(1, 0.93, 0.72), warm: new THREE.Vector4(0, 0, 0, 0),
        cloud: c(1, 0.995, 0.97), cloudDark: c(0.56, 0.74, 0.93), night: 0, town: c(1, 1, 1),
        deep: c(0.004, 0.345, 0.680), water: c(0.018, 0.560, 0.735), shallow: c(0.285, 0.845, 0.790), far: c(0.62, 0.875, 0.985), high: c(0.030, 0.520, 0.690), bottom: c(0.006, 0.270, 0.520),
        haze: "#c9ecfb", near: 260, end: 1300, light: "#fff0cf", power: 3.5, above: "#b9dcff", below: "#d3dbd6", fill: 0.78, env: 0.5, lamps: 0, snow: 0,
    },
    [MapId.Keys]: {
        sun: new THREE.Vector3(-0.78, 0.27, -0.56).normalize(), top: c(0.070, 0.130, 0.440), mid: c(0.520, 0.260, 0.520), low: c(1, 0.500, 0.270), glow: c(1, 0.66, 0.30), warm: new THREE.Vector4(1, 0.58, 0.16, 0.75),
        cloud: c(1, 0.62, 0.46), cloudDark: c(0.42, 0.24, 0.46), night: 0, town: c(0.8, 0.55, 0.5),
        deep: c(0.030, 0.140, 0.380), water: c(0.060, 0.330, 0.520), shallow: c(0.340, 0.700, 0.620), far: c(0.96, 0.52, 0.34), high: c(0.045, 0.360, 0.500), bottom: c(0.018, 0.140, 0.340),
        haze: "#f7b98d", near: 220, end: 1200, light: "#ffb066", power: 3.6, above: "#c9a4e0", below: "#d79a78", fill: 1.05, env: 0.55, lamps: 0.6, snow: 0,
    },
    [MapId.Peak]: {
        sun: new THREE.Vector3(0.62, 0.42, 0.56).normalize(), top: c(0.012, 0.028, 0.150), mid: c(0.075, 0.110, 0.360), low: c(0.560, 0.330, 0.520), glow: c(0.75, 0.82, 1), warm: new THREE.Vector4(0, 0, 0, 0),
        cloud: c(0.40, 0.38, 0.62), cloudDark: c(0.12, 0.14, 0.34), night: 1, town: c(0.35, 0.36, 0.55),
        deep: c(0.008, 0.075, 0.210), water: c(0.020, 0.170, 0.320), shallow: c(0.150, 0.440, 0.540), far: c(0.44, 0.30, 0.50), high: c(0.020, 0.230, 0.380), bottom: c(0.006, 0.090, 0.240),
        haze: "#b3a3d0", near: 240, end: 1200, light: "#ffe2d2", power: 3.9, above: "#aebffb", below: "#9aa5d6", fill: 1.3, env: 0.5, lamps: 0.9, snow: 1,
    },
    [MapId.Lab]: {
        sun: new THREE.Vector3(-0.38, 0.8, 0.34).normalize(), top: c(0.012, 0.240, 0.740), mid: c(0.120, 0.530, 0.900), low: c(0.700, 0.905, 1), glow: c(1, 0.93, 0.74), warm: new THREE.Vector4(0, 0, 0, 0),
        cloud: c(1, 0.995, 0.97), cloudDark: c(0.56, 0.74, 0.93), night: 0, town: c(1, 1, 1),
        deep: c(0.004, 0.345, 0.680), water: c(0.018, 0.560, 0.735), shallow: c(0.285, 0.845, 0.790), far: c(0.62, 0.875, 0.985), high: c(0.030, 0.520, 0.690), bottom: c(0.006, 0.270, 0.520),
        haze: "#c9ecfb", near: 260, end: 1500, light: "#fff3da", power: 3.3, above: "#cfe6ff", below: "#dfe8ec", fill: 1.05, env: 0.55, lamps: 0, snow: 0,
    },
};

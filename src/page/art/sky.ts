import * as THREE from "three";
import { isles } from "./land.js";
import { type Theme, THEMES } from "./themes.js";

/** The way to the sun. It changes with the map, in place. */
export const SUN = THEMES[0]!.sun.clone();
/** The colors of the sky and the water, for every shader that shows them. */
export const SKY = {
    uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uLow: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uWarm: { value: new THREE.Vector4() },
    uCloud: { value: new THREE.Color() }, uCloudDark: { value: new THREE.Color() }, uNight: { value: 0 }, uTown: { value: new THREE.Color() },
};
const WATER = { uDeep: { value: new THREE.Color() }, uBlue: { value: new THREE.Color() }, uShallow: { value: new THREE.Color() }, uFar: { value: new THREE.Color() } };
export function setSky(t: Theme) {
    SUN.copy(t.sun); SKY.uTop.value.copy(t.top); SKY.uMid.value.copy(t.mid); SKY.uLow.value.copy(t.low); SKY.uGlow.value.copy(t.glow); SKY.uWarm.value.copy(t.warm); SKY.uCloud.value.copy(t.cloud); SKY.uCloudDark.value.copy(t.cloudDark); SKY.uNight.value = t.night; SKY.uTown.value.copy(t.town);
    WATER.uDeep.value.copy(t.deep); WATER.uBlue.value.copy(t.water); WATER.uShallow.value.copy(t.shallow); WATER.uFar.value.copy(t.far);
}
setSky(THEMES[0]!);
const NOISE = /* glsl */ `
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float s=0.0, a=0.5; for(int i=0;i<5;i++){ s+=a*noise(p); p=p*2.03+17.1; a*=0.5; } return s; }`;
/** The sky in any direction, shared by the dome, the reflections and the water. It needs SKY's uniforms, and uTime before it. */
export const SKY_GLSL = /* glsl */ `uniform vec3 uTop, uMid, uLow, uGlow, uCloud, uCloudDark, uTown; uniform vec4 uWarm; uniform float uNight; ${NOISE}
// Curtains of light that hang in bands across the sky
vec3 aurora(vec3 d){
    if (d.y < 0.05) return vec3(0.0);
    vec2 p = d.xz / (d.y + 0.30) * 1.5; float bend = noise(p*0.55 + uTime*0.018)*4.2, band = sin(p.y*1.5 + bend + p.x*0.4);
    float ray = 0.45 + 0.55*noise(vec2(p.x*7.0 + bend*2.5, uTime*0.22)), a = pow(max(band, 0.0), 4.0) * ray * smoothstep(0.05, 0.30, d.y) * (1.0 - smoothstep(0.72, 0.98, d.y));
    return mix(vec3(0.04, 0.80, 0.42), vec3(0.34, 0.20, 0.90), smoothstep(0.22, 0.70, d.y + (1.0 - ray)*0.2)) * a * 0.85;
}
vec3 skyBase(vec3 d, vec3 sun){
    float h = clamp(d.y, 0.0, 1.0);
    vec3 c = mix(uLow, uMid, smoothstep(0.0, 0.30, h)); c = mix(c, uTop, smoothstep(0.24, 0.95, h));
    if (uWarm.w > 0.0) c = mix(c, uWarm.rgb, uWarm.w * pow(max(dot(normalize(d.xz + 1e-4), normalize(sun.xz)), 0.0), 2.5) * (1.0 - smoothstep(0.0, 0.42, h)));
    if (uNight > 0.0) c += aurora(d) * uNight;
    float s = max(dot(d, sun), 0.0);
    c += uGlow * (pow(s, 900.0)*9.0 + pow(s, 60.0)*0.22 + pow(s, 7.0)*0.10);
    return c;
}
vec4 clouds(vec3 d, vec3 sun, float time){
    if (d.y < 0.015) return vec4(0.0);
    vec2 p = d.xz / (d.y + 0.16) * 1.15 + time * vec2(0.0045, 0.0018);
    float big = noise(p*0.55 + 3.7);
    float n = fbm(p*1.25) + big*0.34 - 0.10;
    float a = smoothstep(0.545, 0.665, n + (noise(p*9.0)-0.5)*0.035);
    float lit = fbm((p + sun.xz*0.16)*1.25) + big*0.34 - 0.10;
    float shade = clamp(0.86 + (n - lit)*2.6, 0.55, 1.12);
    vec3 c = mix(uCloudDark, uCloud, clamp(shade,0.0,1.0)) * (0.98 + 0.25*max(shade-1.0,0.0));
    return vec4(c, a * smoothstep(0.015, 0.14, d.y));
}`;

export function makeSky(): { mesh: THREE.Mesh; tick: (t: number, water?: THREE.Color | null) => void; env: (r: THREE.WebGLRenderer) => THREE.Texture } {
    const uniforms = { ...SKY, uTime: { value: 0 }, uSun: { value: SUN }, uEnv: { value: 0 }, uWater: { value: new THREE.Color() }, uUnder: { value: 0 } };
    const material = new THREE.ShaderMaterial({
        uniforms, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: true,
        vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }`,
        fragmentShader: `uniform float uTime, uEnv, uUnder; uniform vec3 uSun, uWater; varying vec3 vDir; ${SKY_GLSL}
            void main(){ vec3 d = normalize(vDir); vec3 c = skyBase(d, uSun);
                if (uNight > 0.0 && d.y > 0.0) { vec2 p = vec2(atan(d.z, d.x)*52.0, d.y*88.0), i = floor(p); float r = hash(i); c += uNight * step(0.955, r) * smoothstep(0.30, 0.02, length(fract(p) - 0.3 - 0.4*vec2(hash(i + 7.0), hash(i + 3.0)))) * (0.6 + 0.4*sin(uTime*(1.0 + r*3.0) + r*90.0)) * smoothstep(0.02, 0.25, d.y) * 1.5; }
                vec4 k = clouds(d, uSun, uTime); c = mix(c, k.rgb, k.a);
                if (uEnv > 0.5) {
                    float a = atan(d.z, d.x) * 9.0, block = floor(a), tall = 0.03 + 0.20*hash(vec2(block, 3.0))*hash(vec2(block, 8.0));
                    vec3 face = mix(vec3(0.72,0.86,0.94), vec3(0.95,0.93,0.90), hash(vec2(block, 5.0)));
                    face *= 0.82 + 0.18*step(0.35, fract(d.y*46.0)) * step(0.3, fract(a*5.0));
                    if (d.y < tall) c = mix(face, c, 0.25);
                    c = mix(c, vec3(0.66,0.74,0.80), smoothstep(0.01, -0.06, d.y)); c = mix(c, vec3(0.60,0.70,0.66), smoothstep(-0.2, -0.9, d.y)*0.6); if (d.y < tall) c *= uTown;
                }
                gl_FragColor = vec4(uUnder > 0.5 ? uWater : c, 1.0);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
            }`,
    });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), material);
    mesh.frustumCulled = false; mesh.renderOrder = -100;
    return {
        mesh, tick: (t, water) => { uniforms.uTime.value = t; uniforms.uUnder.value = water ? 1 : 0; if (water) uniforms.uWater.value.copy(water); },
        env: (renderer) => {
            const pmrem = new THREE.PMREMGenerator(renderer), scene = new THREE.Scene(), home = mesh.parent;
            uniforms.uEnv.value = 1; scene.add(mesh);
            const t = pmrem.fromScene(scene, 0.008, 0.1, 100).texture;
            scene.remove(mesh); home?.add(mesh); uniforms.uEnv.value = 0; pmrem.dispose();
            return t;
        },
    };
}

/** Glossy water. Shape (x, z, radius) is a pond, and without one it is the sea around every island. */
export function makeWater(geometry: THREE.BufferGeometry, shape: THREE.Vector3 | null, depth: number, waves = 1): { mesh: THREE.Mesh; tick: (t: number) => void } {
    const uniforms = { ...SKY, ...WATER, uIsles: isles.list, uCount: isles.count, uTime: { value: 0 }, uSun: { value: SUN }, uShape: { value: shape ?? new THREE.Vector3() }, uDepth: { value: depth }, uWaves: { value: waves } };
    const material = new THREE.ShaderMaterial({
        uniforms, transparent: true,
        vertexShader: `varying vec3 vWorld; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: `uniform float uTime, uDepth, uWaves; uniform vec3 uSun, uShape, uDeep, uBlue, uShallow, uFar; uniform vec4 uIsles[8]; uniform int uCount; varying vec3 vWorld; ${SKY_GLSL}
            float wave(vec2 p){ return noise(p*0.16 + uTime*0.16)*0.60 + noise(p*0.42 - uTime*vec2(0.34,0.21))*0.27 + noise(p*1.35 + uTime*vec2(0.5,-0.42))*0.10; }
            void main(){
                vec2 p = vWorld.xz; vec3 toEye = cameraPosition - vWorld; float dist = length(toEye); vec3 v = toEye / dist;
                float calm = uWaves / (1.0 + dist*0.011);
                float e = 0.22 + dist*0.004; float h = wave(p);
                vec3 n = normalize(vec3((h - wave(p+vec2(e,0.0)))/e*calm*1.15, 1.0, (h - wave(p+vec2(0.0,e)))/e*calm*1.15));
                // Meters out from the shore, and how deep it is there
                ${shape ? "float shore = uShape.z - length(p - uShape.xy), d = clamp(shore / uDepth, 0.0, 1.0);" : `float shore = 1e5, d = 1.0;
                for (int i = 0; i < 8; i++) { if (i >= uCount) break; vec4 k = uIsles[i]; float run = k.w - k.z, s = length(p - k.xy) - k.z - run*0.0256; shore = min(shore, s); d = min(d, clamp(s / (run*0.535), 0.0, 1.0)); }`}
                vec3 deep = uDeep, mid = uBlue, shallow = uShallow;
                vec3 body = mix(shallow, mid, smoothstep(0.0,0.42,d)); body = mix(body, deep, smoothstep(0.34,1.0,d));
                float caustic = pow(1.0 - abs(noise(p*0.75 + uTime*0.35) - noise(p*0.75 - uTime*0.3 + 9.0)), 7.0);
                body += caustic * 0.20 * (1.0-d) * (1.0 - smoothstep(20.0, 110.0, dist));
                body *= 0.90 + h*0.26;
                float f = 0.03 + 0.97*pow(1.0 - max(dot(n, v), 0.0), 5.0);
                vec3 r = reflect(-v, n); r.y = abs(r.y);
                vec3 sky = skyBase(r, uSun); vec4 k = clouds(r, uSun, uTime); sky = mix(sky, k.rgb, k.a*0.85);
                vec3 c = mix(body, min(sky, vec3(1.15)), clamp(f*0.92, 0.0, 0.85));
                float s = max(dot(r, uSun), 0.0);
                float spark = step(0.72, noise(p*3.3 + uTime*1.3)) ;
                c += uGlow * (pow(s, 420.0)*3.0 + pow(s, 50.0)*spark*0.9);
                // Foam rolls in and breaks up
                float roll = sin(shore*1.05 - uTime*1.25 + noise(p*0.16)*5.0);
                float foam = smoothstep(0.72, 1.0, roll) * (1.0 - smoothstep(0.0, 8.5, shore)) * smoothstep(0.34, 0.62, noise(p*1.5 + uTime*0.2));
                foam = max(foam, 1.0 - smoothstep(0.1, 0.9 + 0.55*noise(p*0.8 + uTime*0.5), shore));
                c = mix(c, mix(vec3(0.97,1.0,1.0), uCloud, 0.35 + 0.35*uNight), clamp(foam,0.0,1.0)*0.88);
                float alpha = mix(0.62, 0.97, smoothstep(0.0, 0.34, d)); alpha = max(max(alpha, f), foam);
                // Far water fades into the haze at the horizon
                c = mix(c, uFar, smoothstep(500.0, 1500.0, dist)*0.85);
                gl_FragColor = vec4(c, alpha);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
            }`,
    });
    return { mesh: new THREE.Mesh(geometry, material), tick: (t) => { uniforms.uTime.value = t; } };
}

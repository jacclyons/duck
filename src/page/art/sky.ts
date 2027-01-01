import * as THREE from "three";

export const SUN = new THREE.Vector3(0.52, 0.66, 0.54).normalize();
const NOISE = /* glsl */ `
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float s=0.0, a=0.5; for(int i=0;i<5;i++){ s+=a*noise(p); p=p*2.03+17.1; a*=0.5; } return s; }`;
/** The sky in any direction, shared by the dome, the reflections and the water. */
export const SKY_GLSL = /* glsl */ `${NOISE}
vec3 skyBase(vec3 d, vec3 sun){
    float h = clamp(d.y, 0.0, 1.0);
    vec3 top = vec3(0.010, 0.262, 0.800), mid = vec3(0.107, 0.546, 0.930), low = vec3(0.672, 0.905, 1.0);
    vec3 c = mix(low, mid, smoothstep(0.0, 0.30, h)); c = mix(c, top, smoothstep(0.24, 0.95, h));
    float s = max(dot(d, sun), 0.0);
    c += vec3(1.0, 0.93, 0.72) * (pow(s, 900.0)*9.0 + pow(s, 60.0)*0.22 + pow(s, 7.0)*0.10);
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
    vec3 c = mix(vec3(0.56,0.74,0.93), vec3(1.0,0.995,0.97), clamp(shade,0.0,1.0)) * (0.98 + 0.25*max(shade-1.0,0.0));
    return vec4(c, a * smoothstep(0.015, 0.14, d.y));
}`;

export function makeSky(): { mesh: THREE.Mesh; tick: (t: number, water?: THREE.Color | null) => void; env: (r: THREE.WebGLRenderer) => THREE.Texture } {
    const uniforms = { uTime: { value: 0 }, uSun: { value: SUN }, uEnv: { value: 0 }, uWater: { value: new THREE.Color() }, uUnder: { value: 0 } };
    const material = new THREE.ShaderMaterial({
        uniforms, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: true,
        vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }`,
        fragmentShader: `uniform float uTime, uEnv, uUnder; uniform vec3 uSun, uWater; varying vec3 vDir; ${SKY_GLSL}
            void main(){ vec3 d = normalize(vDir); vec3 c = skyBase(d, uSun); vec4 k = clouds(d, uSun, uTime); c = mix(c, k.rgb, k.a);
                if (uEnv > 0.5) {
                    float a = atan(d.z, d.x) * 9.0, block = floor(a), tall = 0.03 + 0.20*hash(vec2(block, 3.0))*hash(vec2(block, 8.0));
                    vec3 face = mix(vec3(0.72,0.86,0.94), vec3(0.95,0.93,0.90), hash(vec2(block, 5.0)));
                    face *= 0.82 + 0.18*step(0.35, fract(d.y*46.0)) * step(0.3, fract(a*5.0));
                    if (d.y < tall) c = mix(face, c, 0.25);
                    c = mix(c, vec3(0.66,0.74,0.80), smoothstep(0.01, -0.06, d.y)); c = mix(c, vec3(0.60,0.70,0.66), smoothstep(-0.2, -0.9, d.y)*0.6);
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
            const pmrem = new THREE.PMREMGenerator(renderer), scene = new THREE.Scene();
            uniforms.uEnv.value = 1; scene.add(mesh);
            const t = pmrem.fromScene(scene, 0.008, 0.1, 100).texture;
            scene.remove(mesh); uniforms.uEnv.value = 0; pmrem.dispose();
            return t;
        },
    };
}

/** Glossy water. Shape (x, z, radius, side): the shore is a circle, with the water outside it (1) or inside it (-1). */
export function makeWater(geometry: THREE.BufferGeometry, shape: THREE.Vector4, depth: number, waves = 1): { mesh: THREE.Mesh; tick: (t: number) => void } {
    const uniforms = { uTime: { value: 0 }, uSun: { value: SUN }, uShape: { value: shape }, uDepth: { value: depth }, uWaves: { value: waves } };
    const material = new THREE.ShaderMaterial({
        uniforms, transparent: true,
        vertexShader: `varying vec3 vWorld; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: `uniform float uTime, uDepth, uWaves; uniform vec3 uSun; uniform vec4 uShape; varying vec3 vWorld; ${SKY_GLSL}
            float wave(vec2 p){ return noise(p*0.16 + uTime*0.16)*0.60 + noise(p*0.42 - uTime*vec2(0.34,0.21))*0.27 + noise(p*1.35 + uTime*vec2(0.5,-0.42))*0.10; }
            void main(){
                vec2 p = vWorld.xz; vec3 toEye = cameraPosition - vWorld; float dist = length(toEye); vec3 v = toEye / dist;
                float calm = uWaves / (1.0 + dist*0.011);
                float e = 0.22 + dist*0.004; float h = wave(p);
                vec3 n = normalize(vec3((h - wave(p+vec2(e,0.0)))/e*calm*1.15, 1.0, (h - wave(p+vec2(0.0,e)))/e*calm*1.15));
                float ang = atan(p.y - uShape.y, p.x - uShape.x);
                float shore = (length(p - uShape.xy) - uShape.z) * uShape.w;             // meters out from the shore
                float d = clamp(shore / uDepth, 0.0, 1.0);
                vec3 deep = vec3(0.004,0.345,0.680), mid = vec3(0.018,0.560,0.735), shallow = vec3(0.285,0.845,0.790);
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
                c += vec3(1.0,0.95,0.80) * (pow(s, 420.0)*3.0 + pow(s, 50.0)*spark*0.9);
                // Foam rolls in and breaks up
                float roll = sin(shore*1.05 - uTime*1.25 + noise(p*0.16)*5.0);
                float foam = smoothstep(0.72, 1.0, roll) * (1.0 - smoothstep(0.0, 8.5, shore)) * smoothstep(0.34, 0.62, noise(p*1.5 + uTime*0.2));
                foam = max(foam, 1.0 - smoothstep(0.1, 0.9 + 0.55*noise(p*0.8 + uTime*0.5), shore));
                c = mix(c, vec3(0.97,1.0,1.0), clamp(foam,0.0,1.0)*0.88);
                float alpha = mix(0.62, 0.97, smoothstep(0.0, 0.34, d)); alpha = max(max(alpha, f), foam);
                // Far water fades into the haze at the horizon
                c = mix(c, vec3(0.62,0.875,0.985), smoothstep(500.0, 1500.0, dist)*0.85);
                gl_FragColor = vec4(c, alpha);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
            }`,
    });
    return { mesh: new THREE.Mesh(geometry, material), tick: (t) => { uniforms.uTime.value = t; } };
}

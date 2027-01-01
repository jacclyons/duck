import * as THREE from "three";
import { MapId } from "../match/land.js";
import { WATER_Y } from "../match/tuning.js";
import { Kit, random, Tile } from "./art/kit.js";
import { POND } from "./art/ground.js";
import { shoresOf } from "./art/land.js";
import { makeWater } from "./art/sky.js";

/** What moves without the match knowing: the city's fountain, the blimp, balloons, fish, seeds, bubbles and snow. And the city's footbridge, which doesn't. */
export class Life {
    private readonly time = { value: 0 };
    private readonly blimp = new THREE.Group();
    private readonly balloons: { mesh: THREE.Mesh; x: number; y: number; z: number; p: number }[] = [];
    private readonly pool: ReturnType<typeof makeWater>;
    private readonly eye = { value: new THREE.Vector3() };
    /** What only the first map has, what only the snowy one has, and what flies on the others. */
    private readonly city = new THREE.Group(); private readonly snow = new THREE.Group(); private readonly air = new THREE.Group();
    private readonly shoal: THREE.InstancedBufferAttribute; private readonly inPond = { value: 0 };
    constructor(scene: THREE.Scene, facade: THREE.Material) {
        scene.add(this.city, this.snow, this.air);
        this.pool = makeWater(new THREE.CircleGeometry(4.75, 40).rotateX(-Math.PI / 2), new THREE.Vector3(0, -7, 4.75), 3.4, 0.7);
        this.pool.mesh.position.set(0, 0.42, -7); this.pool.mesh.renderOrder = 2; this.city.add(this.pool.mesh);

        const k = new Kit(); k.use(Tile.Plain);
        // The fountain: a round basin, and the giant duck's stand
        k.color("#d5e6ef").at(0, 0, -7, (q) => { q.lathe([[5.3, 0], [5.3, 0.44], [5.22, 0.54], [4.84, 0.54], [4.76, 0.44], [4.76, 0.1]], 48); });
        k.color("#6fd6dc").at(0, 0.06, -7, (q) => q.lathe([[4.78, 0], [0, 0.01]], 40));
        k.color("#e6eff4").at(0, 0, -7, (q) => q.lathe([[2.5, 0], [2.5, 1.02], [2.4, 1.2], [0, 1.2]], 40));
        k.color("#28a8f0").at(0, 0, -7, (q) => q.lathe([[2.54, 0.74], [2.54, 0.9]], 40));
        for (let i = 0; i < 8; i++) { const a = i * 0.7854; k.color("#ffbe00").at(Math.sin(a) * 2.5, 0.62, -7 + Math.cos(a) * 2.5, (q) => q.ball(0.15, 10, 7)); }
        // The footbridge over the pond, as City.park builds it
        const arch = (z: number) => 0.12 + 2.9 * (1 - (z / 19) * (z / 19));
        k.use(Tile.Planks);
        for (let i = 0; i < 46; i++) { const z = -19 + (i + 0.5) * (38 / 46), t = Math.atan2(arch(z + 0.1) - arch(z - 0.1), 0.2); k.color(i % 3 ? "#f0b56c" : "#e3a356").at(POND.x, arch(z) - 0.05, POND.z + z, (q) => q.soft(3.7, 0.13, 0.78, 0.04), -t); }
        k.use(Tile.Plain);
        for (const s of [-1, 1]) for (let i = 0; i < 20; i++) {
            const a = -19 + i * 1.9, b = a + 1.9, x = POND.x + s * 1.78;
            k.color("#ff6b57").bar([x, arch(a) + 0.95, POND.z + a], [x, arch(b) + 0.95, POND.z + b], 0.075, 8);
            k.color("#e9523f").bar([x, arch(a) - 0.16, POND.z + a], [x, arch(b) - 0.16, POND.z + b], 0.11, 6);
            if (i % 2 === 0) { k.color("#ff6b57").bar([x, arch(a) - 0.1, POND.z + a], [x, arch(a) + 1.05, POND.z + a], 0.06, 6); k.color("#ffbe00").at(x, arch(a) + 1.1, POND.z + a, (q) => q.ball(0.11, 8, 6)); }
        }
        const still = new THREE.Mesh(k.geometry(), facade); still.castShadow = still.receiveShadow = true; this.city.add(still);

        // Water jets, as drops that each follow an arc
        const drops = 12 * 46, dg = new THREE.IcosahedronGeometry(0.05, 1), phase = new Float32Array(drops * 2), r0 = random(8);
        for (let i = 0; i < drops; i++) { phase[i * 2] = ((i % 12) / 12) * 6.2832; phase[i * 2 + 1] = Math.floor(i / 12) / 46 + (i % 12) * 0.013 + r0() * 0.012; }
        dg.setAttribute("aJet", new THREE.InstancedBufferAttribute(phase, 2));
        const dm = new THREE.MeshStandardMaterial({ color: "#d8f7ff", roughness: 0.05, metalness: 0.1, envMapIntensity: 2, transparent: true, opacity: 0.85 });
        dm.onBeforeCompile = (s) => { s.uniforms.uTime = this.time; s.vertexShader = "attribute vec2 aJet; uniform float uTime;\n" + s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
            float f = fract(uTime*0.95 + aJet.y), reach = mix(4.3, 2.75, f); transformed *= (1.3 - f*0.5) * vec3(1.0, 1.7, 1.0);
            transformed += vec3(sin(aJet.x)*reach, 0.5 + 7.2*f*(1.0-f), -7.0 + cos(aJet.x)*reach);`); };
        const jets = new THREE.InstancedMesh(dg, dm, drops), id = new THREE.Matrix4(); for (let i = 0; i < drops; i++) jets.setMatrixAt(i, id);
        jets.frustumCulled = false; this.city.add(jets);

        // The blimp
        const shiny = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.1 });
        const b = new Kit(); b.use(Tile.Plain);
        b.color("#ffffff").at(0, 0, 0, (q) => q.lathe([[0, -11], [1.5, -10.2], [3, -7.6], [3.9, -3.5], [4.1, 0.5], [3.7, 5], [2.5, 9], [1.1, 11.2], [0, 11.8]], 28), Math.PI / 2);
        b.color("#ffbe00").at(0, 0, 0, (q) => q.torus(4.03, 0.2, 40, 6), 0, 0, 0);
        b.color("#28a8f0"); for (let i = 0; i < 4; i++) b.push(0, 0, 9.6, 0, 0, i * 1.5708).at(0, 2.5, 0, (q) => q.soft(0.24, 3.6, 2.8, 0.1)).pop();
        b.color("#ff8a1f").at(0, -4.5, -0.6, (q) => q.soft(1.7, 1.2, 4.2, 0.4)); b.color("#2c5c7c").at(0, -4.35, -0.6, (q) => q.soft(1.76, 0.5, 3.6, 0.1));
        this.blimp.add(new THREE.Mesh(b.geometry(), shiny)); scene.add(this.blimp);

        // Hot-air balloons
        const r = random(77), hues = [["#ff5fa2", "#ffffff"], ["#28a8f0", "#ffbe00"], ["#8cd600", "#ffffff"], ["#ff8a1f", "#fff0b8"]] as const;
        hues.forEach((h, n) => {
            const g = new Kit(); g.use(Tile.Plain);
            for (let i = 0; i < 12; i++) g.push(0, 0, 0, 0, (i / 12) * Math.PI * 2).color(h[i % 2]!).lathe([[0.9, -6.4], [2.5, -4], [4.3, -0.6], [4.5, 1.6], [3.6, 4], [1.8, 5.4], [0, 5.8]], 4, Math.PI / 6).pop();
            g.color("#c98d4e").at(0, -9, 0, (q) => q.soft(1.5, 1.2, 1.5, 0.2)); for (const x of [-0.6, 0.6]) for (const z of [-0.6, 0.6]) g.color("#ffffff").bar([x, -8.5, z], [x * 1.3, -6.3, z * 1.3], 0.04, 4);
            const a = 0.7 + n * 1.62, d = 190 + r() * 90, mesh = new THREE.Mesh(g.geometry(), shiny); this.air.add(mesh);
            this.balloons.push({ mesh, x: Math.sin(a) * d, y: 62 + n * 15, z: Math.cos(a) * d, p: r() * 6 });
        });

        // Fish that circle in the shallows
        const fg = new Kit(); fg.use(Tile.Plain).color("#ffffff", 1).at(0, 0, 0, (q) => q.ball(0.34, 9, 7)); const fish = fg.at(0, 0, 0.4, (q) => q.soft(0.05, 0.34, 0.3, 0.02)).geometry();
        fish.scale(0.55, 0.75, 1.5); const n = 70, info = new Float32Array(n * 4), hue = new Float32Array(n * 3);
        const fc = ["#ff8a1f", "#ffbe00", "#ff5fa2", "#ffffff"].map((c) => new THREE.Color(c));
        for (let i = 0; i < n; i++) fc[i % 4]!.toArray(hue, i * 3);
        fish.setAttribute("aFish", (this.shoal = new THREE.InstancedBufferAttribute(info, 4))); fish.setAttribute("aHue", new THREE.InstancedBufferAttribute(hue, 3));
        const fm = new THREE.MeshStandardMaterial({ roughness: 0.4 });
        fm.onBeforeCompile = (s) => {
            s.uniforms.uTime = this.time; s.uniforms.uPond = this.inPond;
            s.vertexShader = "attribute vec4 aFish; attribute vec3 aHue; varying vec3 vHue; uniform float uTime, uPond;\n" + s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
                vHue = aHue; float way = mod(float(gl_InstanceID), 2.0)*2.0 - 1.0, a = aFish.w + way*uTime*1.3/aFish.z; transformed.x += sin(uTime*9.0 + position.z*4.0 + aFish.w)*0.09*(position.z+0.5);
                float t = way > 0.0 ? a + 3.14159 : a; float cs = cos(t), sn = sin(t); transformed.xz = vec2(cs*transformed.x + sn*transformed.z, -sn*transformed.x + cs*transformed.z);
                transformed += vec3(aFish.x + cos(a)*aFish.z, float(gl_InstanceID) < uPond ? 0.01 : ${(WATER_Y - 0.28).toFixed(2)}, aFish.y - sin(a)*aFish.z);`);
            s.fragmentShader = "varying vec3 vHue;\n" + s.fragmentShader.replace("#include <color_fragment>", "diffuseColor.rgb *= vHue;");
        };
        const school = new THREE.InstancedMesh(fish, fm, n); for (let i = 0; i < n; i++) school.setMatrixAt(i, id); school.frustumCulled = false; scene.add(school);

        // Seeds and soap bubbles that drift around the camera
        const m = 260, pg = new THREE.PlaneGeometry(1, 1), seed = new Float32Array(m * 4); for (let i = 0; i < m; i++) seed.set([r(), r(), r(), i < 190 ? 0 : 1], i * 4);
        pg.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seed, 4));
        const pm = new THREE.ShaderMaterial({
            uniforms: { uTime: this.time, uEye: this.eye }, transparent: true, depthWrite: false,
            vertexShader: `attribute vec4 aSeed; uniform float uTime; uniform vec3 uEye; varying vec2 vUv; varying float vKind, vFade;
                void main(){ vec3 box = vec3(56.0, 22.0, 56.0); vec3 p = aSeed.xyz*box + uTime*vec3(0.9, aSeed.w > 0.5 ? 0.45 : 0.16, 0.5) + vec3(sin(uTime*0.6 + aSeed.x*40.0), sin(uTime*0.9 + aSeed.y*30.0)*0.6, cos(uTime*0.5 + aSeed.z*50.0));
                    p = mod(p - uEye + box*0.5, box) - box*0.5; vec3 w = p + uEye; float d = length(p); vUv = uv*2.0-1.0; vKind = aSeed.w;
                    vFade = smoothstep(1.5, 4.0, d) * (1.0 - smoothstep(18.0, 27.0, d)) * smoothstep(0.1, 0.9, w.y); float size = vKind > 0.5 ? 0.12 + aSeed.x*0.22 : 0.13;
                    vec4 v = viewMatrix*vec4(w,1.0); v.xy += position.xy*size; gl_Position = projectionMatrix*v; }`,
            fragmentShader: `varying vec2 vUv; varying float vKind, vFade; void main(){ float d = length(vUv), a; vec3 c;
                if (vKind > 0.5) { float rim = smoothstep(0.55, 0.96, d)*(1.0-smoothstep(0.96,1.0,d)); c = mix(vec3(0.75,0.95,1.0), vec3(1.0,0.72,0.92), 0.5+0.5*sin(atan(vUv.y,vUv.x)*2.0+d*5.0)); a = rim*0.6 + smoothstep(0.24,0.0,length(vUv-vec2(-0.38,0.42)))*0.9; }
                else { float ray = pow(abs(cos(atan(vUv.y,vUv.x)*5.0)), 14.0)*(1.0-smoothstep(0.55,1.0,d)); c = vec3(1.0); a = max(ray*0.75, smoothstep(0.2,0.05,d)); }
                gl_FragColor = vec4(c, a*vFade*0.85); if (gl_FragColor.a < 0.01) discard;
                #include <colorspace_fragment>
                }`,
        });
        const air = new THREE.InstancedMesh(pg, pm, m); for (let i = 0; i < m; i++) air.setMatrixAt(i, id); air.frustumCulled = false; air.renderOrder = 5; this.air.add(air);

        // Snow that falls around the camera
        const f = 1500, fs = new Float32Array(f * 4), sg = new THREE.PlaneGeometry(1, 1); for (let i = 0; i < f; i++) fs.set([r(), r(), r(), r()], i * 4);
        sg.setAttribute("aSeed", new THREE.InstancedBufferAttribute(fs, 4));
        const flakes = new THREE.InstancedMesh(sg, new THREE.ShaderMaterial({
            uniforms: { uTime: this.time, uEye: this.eye }, transparent: true, depthWrite: false,
            vertexShader: `attribute vec4 aSeed; uniform float uTime; uniform vec3 uEye; varying vec2 vUv; varying float vFade;
                void main(){ vec3 box = vec3(64.0, 30.0, 64.0), p = aSeed.xyz*box + uTime*vec3(0.9, -1.5 - aSeed.w*0.9, 0.5) + vec3(sin(uTime*0.8 + aSeed.w*40.0), 0.0, cos(uTime*0.7 + aSeed.y*50.0))*0.7;
                    p = mod(p - uEye + box*0.5, box) - box*0.5; vec3 w = p + uEye; float d = length(p); vUv = uv*2.0 - 1.0;
                    vFade = smoothstep(0.8, 3.0, d)*(1.0 - smoothstep(20.0, 31.0, d))*step(${WATER_Y.toFixed(2)}, w.y); vec4 v = viewMatrix*vec4(w, 1.0); v.xy += position.xy*(0.055 + aSeed.w*0.075); gl_Position = projectionMatrix*v; }`,
            fragmentShader: `varying vec2 vUv; varying float vFade; void main(){ float a = smoothstep(1.0, 0.25, length(vUv))*vFade*0.85; if (a < 0.01) discard; gl_FragColor = vec4(0.93, 0.95, 1.0, a);
                #include <colorspace_fragment>
                }`,
        }), f); for (let i = 0; i < f; i++) flakes.setMatrixAt(i, id); flakes.frustumCulled = false; flakes.renderOrder = 5; this.snow.add(flakes);
    }
    /** What this map has of it all. */
    show(map: number) {
        const city = map === MapId.City, r = random(78), shores = shoresOf(), a = this.shoal.array as Float32Array; this.city.visible = city; this.snow.visible = map === MapId.Peak; this.air.visible = map !== MapId.Peak; this.inPond.value = city ? 16 : 0;
        for (let i = 0; i < a.length / 4; i++) {
            const pond = city && i < 16, c = shores[i % shores.length]!, t = r() * 6.28, d = pond ? 2 + r() * 10 : c.top + 7 + r() * 9;
            a.set([pond ? POND.x : c.x + Math.sin(t) * d, pond ? POND.z : c.z + Math.cos(t) * d, pond ? d : 2 + r() * 3.5, r() * 6.28], i * 4);
        }
        this.shoal.needsUpdate = true;
    }
    tick(t: number, eye: THREE.Vector3) {
        this.time.value = t; this.eye.value.copy(eye); this.pool.tick(t);
        const a = t * 0.022 + 1.2; this.blimp.position.set(Math.sin(a) * 150, 104 + Math.sin(t * 0.3) * 2, Math.cos(a) * 150); this.blimp.rotation.set(Math.sin(t * 0.25) * 0.03, a - Math.PI / 2, Math.sin(t * 0.4) * 0.03);
        for (const b of this.balloons) { b.mesh.position.set(b.x + Math.sin(t * 0.05 + b.p) * 14, b.y + Math.sin(t * 0.2 + b.p) * 4, b.z + Math.cos(t * 0.04 + b.p) * 14); b.mesh.rotation.y = t * 0.05 + b.p; }
    }
}

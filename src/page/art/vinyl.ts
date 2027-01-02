import * as THREE from "three";

/** The patterns a duck can be painted with. 0 is plain. */
export const enum Pattern { Plain, Mallard, Cow, Tiger, Camo, Watermelon, Sunset, Galaxy, Lava, Chrome, Rainbow, Gold }
/** Moves the patterns that move. */
export const paintTime = { value: 0 };
/** Paints the tinted parts of a duck from where they are on it. The model is 2.4 m tall around 0, faces -z, and its neck is at 0.25. */
const PAINT = `
    uniform float uPaintTime; varying float vPaint, vTinted; varying vec3 vOn;
    float ph(vec3 p){ p = fract(p*vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y)*p.z); }
    float pn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0 - 2.0*f);
        return mix(mix(mix(ph(i), ph(i+vec3(1,0,0)), f.x), mix(ph(i+vec3(0,1,0)), ph(i+vec3(1,1,0)), f.x), f.y), mix(mix(ph(i+vec3(0,0,1)), ph(i+vec3(1,0,1)), f.x), mix(ph(i+vec3(0,1,1)), ph(i+vec3(1,1,1)), f.x), f.y), f.z); }
    vec3 hue(float h){ return 0.5 + 0.5*cos(6.2832*(h + vec3(0.0, 0.67, 0.33))); }
    float pMetal = 0.0, pRough = 0.0; vec3 pGlow = vec3(0.0);
    void paint(inout vec3 c){
        int k = int(vPaint + 0.5); if (k == 0 || vTinted < 0.5) return; vec3 p = vOn; float n;
        if (k == ${Pattern.Mallard}) {
            float back = smoothstep(-0.1, 0.35, p.z + pn(p*5.0)*0.2); c = mix(vec3(0.13, 0.045, 0.02), vec3(0.42, 0.40, 0.36)*(0.8 + 0.3*pn(p*vec3(6.0, 30.0, 6.0))), back);
            c = mix(c, vec3(0.9), smoothstep(0.10, 0.13, p.y)); if (p.y > 0.24) { c = mix(vec3(0.0, 0.11, 0.035), vec3(0.01, 0.07, 0.16), pn(p*4.0)); pRough = 0.22; pMetal = 0.45; }
        } else if (k == ${Pattern.Cow}) { n = pn(p*2.7 + 4.2); c = mix(vec3(0.94, 0.93, 0.9), vec3(0.018), smoothstep(0.55, 0.575, n));
        } else if (k == ${Pattern.Tiger}) { n = sin(p.y*17.0 + pn(p*3.1)*6.0 + abs(p.x)*2.0); c = mix(vec3(1.0, 0.27, 0.015), vec3(0.95, 0.8, 0.6), smoothstep(0.35, 0.7, -p.z)*step(p.y, 0.2)); c = mix(c, vec3(0.015), smoothstep(0.5, 0.62, n - smoothstep(0.35, 0.75, -p.z)*0.55));
        } else if (k == ${Pattern.Camo}) { c = vec3(0.13, 0.19, 0.045); c = mix(c, vec3(0.34, 0.29, 0.11), step(0.55, pn(p*3.2 + 1.7))); c = mix(c, vec3(0.035, 0.065, 0.02), step(0.6, pn(p*3.9 + 9.0))); c = mix(c, vec3(0.09, 0.045, 0.02), step(0.66, pn(p*4.3 + 20.0)));
        } else if (k == ${Pattern.Watermelon}) { float a = atan(p.x, -p.z); n = sin(a*9.0 + (pn(vec3(a*3.0, p.y*9.0, 2.0)) - 0.5)*3.6); c = mix(vec3(0.19, 0.52, 0.06), vec3(0.012, 0.115, 0.02), smoothstep(-0.15, 0.25, n));
            if (p.y > 0.24) { c = vec3(0.86, 0.035, 0.05); c = mix(c, vec3(0.86, 0.95, 0.7), 1.0 - smoothstep(0.27, 0.31, p.y)); vec2 g = vec2(a*3.4, p.y*7.5); g.x += 0.5*mod(floor(g.y), 2.0); vec2 f = (fract(g) - 0.5)*vec2(1.0, 0.62); if (p.y > 0.4 && p.y < 1.08) c = mix(c, vec3(0.012), 1.0 - smoothstep(0.09, 0.12, length(f))); }
        } else if (k == ${Pattern.Sunset}) { float h = (p.y + 1.2)/2.4; c = mix(mix(vec3(0.16, 0.04, 0.42), vec3(0.95, 0.07, 0.3), smoothstep(0.05, 0.5, h)), mix(vec3(1.0, 0.27, 0.04), vec3(1.0, 0.72, 0.12), smoothstep(0.7, 1.0, h)), smoothstep(0.4, 0.75, h));
        } else if (k == ${Pattern.Galaxy}) { n = pn(p*1.8 + vec3(0.0, uPaintTime*0.05, 0.0))*0.6 + pn(p*4.5 + 7.0)*0.4; c = mix(vec3(0.008, 0.008, 0.05), vec3(0.16, 0.02, 0.3), smoothstep(0.35, 0.6, n)); c = mix(c, vec3(0.02, 0.2, 0.5), smoothstep(0.55, 0.78, pn(p*2.6 + 13.0))); pGlow = c*0.45;
            vec3 g = p*9.0, i = floor(g); float s = ph(i + 3.0); vec3 o = vec3(ph(i + 11.0), ph(i + 17.0), ph(i + 23.0))*0.6 + 0.2; pGlow += vec3(1.0, 0.95, 0.85)*step(0.72, s)*smoothstep(0.16, 0.02, length(fract(g) - o))*(0.9 + 0.7*sin(uPaintTime*2.5 + s*90.0)); pRough = 0.2;
        } else if (k == ${Pattern.Lava}) { n = abs(pn(p*3.3 + vec3(0.0, -uPaintTime*0.12, 0.0)) - 0.5) + abs(pn(p*6.7 + vec3(0.0, uPaintTime*0.1, 5.0)) - 0.5)*0.45; float hot = 1.0 - smoothstep(0.02, 0.13, n); c = mix(vec3(0.03, 0.022, 0.02), vec3(0.2, 0.03, 0.01), hot); pGlow = mix(vec3(0.9, 0.06, 0.0), vec3(1.9, 0.75, 0.1), smoothstep(0.55, 1.0, hot))*hot*(0.95 + 0.25*sin(uPaintTime*2.0 + p.y*4.0)); pRough = 0.7;
        } else if (k == ${Pattern.Chrome}) { c = vec3(0.86, 0.9, 0.94); pMetal = 1.0; pRough = 0.07;
        } else if (k == ${Pattern.Rainbow}) { c = pow(hue(p.y*0.42 - uPaintTime*0.22), vec3(1.7));
        } else if (k == ${Pattern.Gold}) { c = vec3(1.0, 0.66, 0.16); pMetal = 1.0; pRough = 0.16; }
    }`;

/** Shiny toy plastic. Each instance has its own color for the tinted parts, and a cyan glow for telekinesis. Ducks can also have a pattern. */
export function vinyl(map: THREE.Texture, bump: THREE.Texture, head: boolean): { material: THREE.MeshPhysicalMaterial; depth: THREE.MeshDepthMaterial } {
    const material = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: head ? 0.34 : 0.42, clearcoat: head ? 1 : 0.75, clearcoatRoughness: head ? 0.07 : 0.14, envMapIntensity: 1.05, shadowSide: THREE.FrontSide });
    if (!head) { material.map = map; material.bumpMap = bump; material.bumpScale = 1; }
    const bend = (s: string) => (head ? s.replace("#include <common>", `#include <common>
        attribute vec4 aHead; uniform float uNeck;
        vec3 turn(vec4 q, vec3 v){ return v + 2.0*cross(q.xyz, cross(q.xyz, v) + q.w*v); }`) : s);
    material.onBeforeCompile = (s) => {
        s.uniforms.uNeck = { value: NECK }; s.uniforms.uPaintTime = paintTime;
        s.vertexShader = bend(s.vertexShader).replace("#include <common>", `#include <common>
            ${head ? "attribute float aPaint; varying float vPaint, vTinted; varying vec3 vOn;" : ""} attribute float tint; attribute vec3 aColor; attribute float aGlow; varying float vGlow;`)
            .replace("#include <color_vertex>", `#include <color_vertex>
            vColor.rgb = mix(vColor.rgb, ${head ? "aColor" : "vColor.rgb*aColor"}, step(0.5, tint)); vGlow = aGlow;`)
            .replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>
            ${head ? "float hw = smoothstep(uNeck-0.16, uNeck+0.16, position.y); objectNormal = normalize(mix(objectNormal, turn(aHead, objectNormal), hw));" : ""}`)
            .replace("#include <begin_vertex>", `#include <begin_vertex>
            ${head ? "vOn = position; vPaint = aPaint; vTinted = tint; transformed = mix(transformed, vec3(0.0,uNeck,0.0) + turn(aHead, transformed - vec3(0.0,uNeck,0.0)), hw);" : ""}`);
        if (head) s.fragmentShader = s.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\npaint(diffuseColor.rgb);").replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += pGlow;")
            .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor = max(metalnessFactor, pMetal); if (pRough > 0.0) roughnessFactor = pRough;");
        s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying float vGlow;${head ? PAINT : ""}`)
            .replace("#include <opaque_fragment>", `
            float rim = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0);
            outgoingLight += diffuseColor.rgb * ${head ? "vec3(0.20,0.17,0.13) * (1.0 - pMetal)" : "vec3(0.05)"};
            outgoingLight += vec3(0.52,0.78,1.0) * rim * 0.30 * clearcoat;
            outgoingLight += vec3(0.10,0.66,1.0) * (rim*2.2 + 0.05) * vGlow;
            #include <opaque_fragment>`);
    };
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    depth.onBeforeCompile = (s) => {
        if (!head) return;
        s.uniforms.uNeck = { value: NECK };
        s.vertexShader = bend(s.vertexShader).replace("#include <begin_vertex>", `#include <begin_vertex>
            float hw = smoothstep(uNeck-0.16, uNeck+0.16, position.y); transformed = mix(transformed, vec3(0.0,uNeck,0.0) + turn(aHead, transformed - vec3(0.0,uNeck,0.0)), hw);`);
    };
    return { material, depth };
}
/** Where the duck's head meets its body, from the middle of its hitbox. */
export const NECK = 0.2;

/** An instanced mesh whose instances carry a color and a glow. Fill it from 0 each frame, then finish(). */
export class Crowd {
    readonly mesh: THREE.InstancedMesh;
    readonly color: THREE.InstancedBufferAttribute;
    readonly glow: THREE.InstancedBufferAttribute;
    readonly head: THREE.InstancedBufferAttribute | null;
    /** Each duck's pattern. */
    readonly paint: THREE.InstancedBufferAttribute | null;
    n = 0;
    constructor(geometry: THREE.BufferGeometry, m: { material: THREE.Material; depth?: THREE.Material }, readonly max: number, head = false) {
        const g = geometry.clone();
        this.color = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3); this.glow = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
        g.setAttribute("aColor", this.color); g.setAttribute("aGlow", this.glow);
        this.head = head ? new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4) : null;
        this.paint = head ? new THREE.InstancedBufferAttribute(new Float32Array(max), 1) : null;
        if (this.head) g.setAttribute("aHead", this.head); if (this.paint) g.setAttribute("aPaint", this.paint);
        this.mesh = new THREE.InstancedMesh(g, m.material, max);
        if (m.depth) this.mesh.customDepthMaterial = m.depth;
        this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.count = 0;
        for (const a of [this.mesh.instanceMatrix, this.color, this.glow, this.head, this.paint]) a?.setUsage(THREE.DynamicDrawUsage);
    }
    add(m: THREE.Matrix4, c: THREE.Color, glow = 0, head?: THREE.Quaternion, pattern = 0) {
        if (this.n >= this.max) return;
        const i = this.n++;
        m.toArray(this.mesh.instanceMatrix.array as Float32Array, i * 16);
        this.color.setXYZ(i, c.r, c.g, c.b); this.glow.setX(i, glow); this.paint?.setX(i, pattern);
        if (this.head) { if (head) this.head.setXYZW(i, head.x, head.y, head.z, head.w); else this.head.setXYZW(i, 0, 0, 0, 1); }
    }
    finish() {
        this.mesh.count = this.n; this.mesh.visible = this.n > 0;
        if (this.n) for (const a of [this.mesh.instanceMatrix, this.color, this.glow, this.head, this.paint]) if (a) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; }
        this.n = 0;
    }
}

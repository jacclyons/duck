import * as THREE from "three";

/** Shiny toy plastic. Each instance has its own color for the tinted parts, and a cyan glow for telekinesis. */
export function vinyl(map: THREE.Texture, bump: THREE.Texture, head: boolean): { material: THREE.MeshPhysicalMaterial; depth: THREE.MeshDepthMaterial } {
    const material = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: head ? 0.34 : 0.42, clearcoat: head ? 1 : 0.75, clearcoatRoughness: head ? 0.07 : 0.14, envMapIntensity: 1.05, shadowSide: THREE.FrontSide });
    if (!head) { material.map = map; material.bumpMap = bump; material.bumpScale = 1; }
    const bend = (s: string) => (head ? s.replace("#include <common>", `#include <common>
        attribute vec4 aHead; uniform float uNeck;
        vec3 turn(vec4 q, vec3 v){ return v + 2.0*cross(q.xyz, cross(q.xyz, v) + q.w*v); }`) : s);
    material.onBeforeCompile = (s) => {
        s.uniforms.uNeck = { value: NECK };
        s.vertexShader = bend(s.vertexShader).replace("#include <common>", `#include <common>
            attribute float tint; attribute vec3 aColor; attribute float aGlow; varying float vGlow;`)
            .replace("#include <color_vertex>", `#include <color_vertex>
            vColor.rgb = mix(vColor.rgb, ${head ? "aColor" : "vColor.rgb*aColor"}, step(0.5, tint)); vGlow = aGlow;`)
            .replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>
            ${head ? "float hw = smoothstep(uNeck-0.16, uNeck+0.16, position.y); objectNormal = normalize(mix(objectNormal, turn(aHead, objectNormal), hw));" : ""}`)
            .replace("#include <begin_vertex>", `#include <begin_vertex>
            ${head ? "transformed = mix(transformed, vec3(0.0,uNeck,0.0) + turn(aHead, transformed - vec3(0.0,uNeck,0.0)), hw);" : ""}`);
        s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vGlow;")
            .replace("#include <opaque_fragment>", `
            float rim = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0);
            outgoingLight += diffuseColor.rgb * ${head ? "vec3(0.20,0.17,0.13)" : "vec3(0.05)"};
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
    n = 0;
    constructor(geometry: THREE.BufferGeometry, m: { material: THREE.Material; depth?: THREE.Material }, readonly max: number, head = false) {
        const g = geometry.clone();
        this.color = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3); this.glow = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
        g.setAttribute("aColor", this.color); g.setAttribute("aGlow", this.glow);
        this.head = head ? new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4) : null;
        if (this.head) g.setAttribute("aHead", this.head);
        this.mesh = new THREE.InstancedMesh(g, m.material, max);
        if (m.depth) this.mesh.customDepthMaterial = m.depth;
        this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.count = 0;
        for (const a of [this.mesh.instanceMatrix, this.color, this.glow, this.head]) a?.setUsage(THREE.DynamicDrawUsage);
    }
    add(m: THREE.Matrix4, c: THREE.Color, glow = 0, head?: THREE.Quaternion) {
        if (this.n >= this.max) return;
        const i = this.n++;
        m.toArray(this.mesh.instanceMatrix.array as Float32Array, i * 16);
        this.color.setXYZ(i, c.r, c.g, c.b); this.glow.setX(i, glow);
        if (this.head) { if (head) this.head.setXYZW(i, head.x, head.y, head.z, head.w); else this.head.setXYZW(i, 0, 0, 0, 1); }
    }
    finish() {
        this.mesh.count = this.n; this.mesh.visible = this.n > 0;
        if (this.n) for (const a of [this.mesh.instanceMatrix, this.color, this.glow, this.head]) if (a) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; }
        this.n = 0;
    }
}

import * as THREE from 'three';

/**
 * 刃形刀光。外缘一条亮芯，向内收暗，两端收尖。
 * 躺在 XY 平面上，弧心朝 +Y，和原来的 RingGeometry 同一朝向，旧的旋转还能用。
 */
export function makeBladeArc(inner, outer, arc, segs = 22) {
  const positions = [];
  const colors = [];
  const uvs = [];
  const index = [];
  for (let i = 0; i <= segs; i += 1) {
    const u = i / segs;
    const ang = (u - 0.5) * arc;
    const taper = Math.sin(u * Math.PI);
    const inn = THREE.MathUtils.lerp(outer, inner, 0.35 + taper * 0.65);
    const out = THREE.MathUtils.lerp(inner, outer, 0.55 + taper * 0.45);
    const s = Math.sin(ang);
    const c = Math.cos(ang);
    positions.push(s * inn, c * inn, 0, s * out, c * out, 0);
    uvs.push(u, 0.12, u, 1);
    const edge = 0.45 + 0.55 * taper;
    colors.push(0.22, 0.16, 0.08, edge, edge * 0.95, edge * 0.72);
  }
  for (let i = 0; i < segs; i += 1) {
    const a = i * 2;
    index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(index);
  return geo;
}

/** 刀光材质。uHead 是亮芯扫到弧上的位置，创建时就定好，运行时只改这个数。 */
export function createBladeMaterial(color) {
  const material = new THREE.MeshBasicMaterial({
    color,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  material.userData.blade = { head: 0, fade: 1 };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uHead = { value: 0 };
    shader.uniforms.uFade = { value: 1 };
    material.userData.shader = shader;
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'varying vec2 vBladeUv;\nvoid main() {')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vBladeUv = uv;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        'void main() {',
        'uniform float uHead;\nuniform float uFade;\nvarying vec2 vBladeUv;\nvoid main() {',
      )
      .replace(
        'vec4 diffuseColor = vec4( diffuse, opacity );',
        [
          'float along = vBladeUv.x;',
          'float across = vBladeUv.y;',
          'float head = clamp(uHead, 0.0, 1.0);',
          'float trail = smoothstep(head - 0.42, head, along) * (1.0 - smoothstep(head, head + 0.06, along));',
          'float edge = smoothstep(0.45, 1.0, across);',
          'float n = fract(sin(dot(vec2(along * 17.0, across * 5.0), vec2(12.9898, 78.233))) * 43758.5453);',
          'float stripe = smoothstep(0.42, 0.8, n);',
          'vec3 col = mix(diffuse * (0.35 + stripe * 0.25), vec3(1.0), edge * trail);',
          'float alpha = opacity * uFade * trail * (0.28 + 0.72 * edge) * (0.65 + 0.35 * stripe);',
          'vec4 diffuseColor = vec4(col, alpha);',
        ].join('\n'),
      );
  };
  return material;
}

export function driveBlade(material, head, fade) {
  const shader = material?.userData?.shader;
  if (!shader) return;
  shader.uniforms.uHead.value = head;
  shader.uniforms.uFade.value = fade;
}

/** 前刺的扁刃，沿 +Y，根暗尖亮。 */
export function makeThrustBlade(length = 2.2, width = 0.16) {
  const positions = [];
  const colors = [];
  const uvs = [];
  const index = [];
  const segs = 8;
  for (let i = 0; i <= segs; i += 1) {
    const u = i / segs;
    const y = u * length;
    const w = width * (1 - u) * (0.35 + 0.65 * Math.sin(u * Math.PI));
    positions.push(-w, y, 0, w, y, 0);
    uvs.push(u, 0.2, u, 1);
    const hot = 0.25 + 0.75 * u;
    colors.push(0.3, 0.28, 0.22, hot, hot, hot * 0.9);
  }
  for (let i = 0; i < segs; i += 1) {
    const a = i * 2;
    index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(index);
  return geo;
}

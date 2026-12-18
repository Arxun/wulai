import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, DataTexture, DoubleSide,
  DynamicDrawUsage, Group, LinearFilter, Mesh, MeshBasicMaterial, PlaneGeometry, Scene,
  ShaderMaterial, SRGBColorSpace, Vector3,
} from 'three';
import { releaseFxLight, requestFxLight } from '../game/fx/fxLightStore';
import { makeFxBatch } from '../game/skills/fx/fxBatch';

// Coordinates match weaponModels.js (meters from the grip, +Y toward the point).
const ELEMENTS = {
  frost: { base: .68, tip: .956, x: 0, tint: '#25aee9', hot: '#d8fcff', light: '#8de8ff', mote: '#57dcff',
    count: 22, radius: .12, speed: .62, linger: .22, power: 1.6 },
  ember: { base: .79, tip: 1.15, x: 0, tint: '#f14d0b', hot: '#ffed91', light: '#ff8033', mote: '#ff8019',
    count: 27, radius: .10, speed: 1.3, linger: .26, power: 2.2 },
  storm: { base: .18, tip: .94, x: .105, tint: '#3e54fa', hot: '#e5faff', light: '#a2b9ff', mote: '#6aaaff',
    count: 21, radius: .095, speed: 1.8, linger: .19, power: 2.4 },
  blood: { base: .19, tip: 1.06, x: -.028, tint: '#d00044', hot: '#ffd0ea', light: '#ff2868', mote: '#ff3372',
    count: 36, radius: .14, speed: 1.13, linger: .44, power: 3.4 },
};

// 木杖和短戟没有元素，出招时仍要有刃光、火星和一道照在刃上的光。
const PLAIN = {
  wood: { base: .2, tip: 1.12, x: 0, tint: '#ffe2a4', hot: '#fff6d8', light: '#ffd48a', mote: '#ffe0a0',
    count: 18, radius: .07, speed: 1.4, linger: .2, power: 1.35, swingOnly: true },
  iron: { base: .16, tip: .92, x: 0, tint: '#d5e4f2', hot: '#f4fbff', light: '#c5d8ea', mote: '#e7f2ff',
    count: 16, radius: .06, speed: 1.6, linger: .16, power: 1.2, swingOnly: true },
};

const SWEEP_START = .06;
const BURST = .42;
const SWEEP_END = .94;
const HISTORY = 32;
const MAX_MOTES = 64;
// Full blood slash: 32 blade quads + 62 history quads + up to 48 shock quads.
const TRIANGLES = 288;
const TAU = Math.PI * 2;
const clamp = (x) => Math.min(1, Math.max(0, x));
const lerp = (a, b, t) => a + (b - a) * t;
const fract = (x) => x - Math.floor(x);
const noise = (n) => fract(Math.sin(n * 78.233 + 2.45) * 43758.5453);

function moteTexture() {
  const size = 32;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x + .5) * 2 / size - 1, v = (y + .5) * 2 / size - 1;
      const r = Math.hypot(u, v), k = (y * size + x) * 4;
      data[k] = data[k + 1] = data[k + 2] = 255;
      const soft = clamp(1 - r) ** 2.25;
      const glint = clamp(1 - (Math.abs(u) + Math.abs(v)) * 1.8) ** 1.3;
      data[k + 3] = Math.round(255 * Math.max(soft, glint));
    }
  }
  const texture = new DataTexture(data, size, size);
  texture.colorSpace = SRGBColorSpace;
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// All colored blade filaments, arcs, and world-space trails share one dynamic
// buffer. A feathered fringe keeps color on pale backgrounds as well as dark ones.
function makeFilaments() {
  const geometry = new BufferGeometry();
  const attr = (size) => new BufferAttribute(new Float32Array(TRIANGLES * 3 * size), size).setUsage(DynamicDrawUsage);
  const position = attr(3), profile = attr(2), tint = attr(3);
  geometry.setAttribute('position', position);
  geometry.setAttribute('aProfile', profile);
  geometry.setAttribute('aTint', tint);
  const buffers = [position, profile, tint];
  const material = new ShaderMaterial({
    side: DoubleSide, forceSinglePass: true, transparent: true, depthWrite: false, toneMapped: false,
    uniforms: { uHot: { value: new Color() } },
    vertexShader: `
      attribute vec2 aProfile;
      attribute vec3 aTint;
      varying vec2 vProfile;
      varying vec3 vTint;
      void main() {
        vProfile = aProfile;
        vTint = aTint;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform vec3 uHot;
      varying vec2 vProfile;
      varying vec3 vTint;
      void main() {
        float edge = abs(vProfile.x);
        float fringe = 1. - smoothstep(.16, 1., edge);
        float core = 1. - smoothstep(.025, .32, edge);
        gl_FragColor = vec4(mix(vTint, uHot, core * .9), vProfile.y * fringe);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = 'PreviewWeaponFilaments';
  mesh.frustumCulled = false;
  mesh.renderOrder = 20;
  let count = 0;
  function vertex(x, y, z, edge, alpha, color) {
    position.setXYZ(count, x, y, z);
    profile.setXY(count, edge, alpha);
    tint.setXYZ(count++, color.r, color.g, color.b);
  }
  function quad(a, b, c, d, fadeA, fadeB, color, skew = 0) {
    if (count + 6 > position.count) return;
    vertex(a.x, a.y, a.z, -1, fadeA, color);
    vertex(b.x, b.y, b.z, 1 - skew, fadeA, color);
    vertex(c.x, c.y, c.z, -1, fadeB, color);
    vertex(b.x, b.y, b.z, 1 - skew, fadeA, color);
    vertex(d.x, d.y, d.z, 1 - skew, fadeB, color);
    vertex(c.x, c.y, c.z, -1, fadeB, color);
  }
  function sync() {
    geometry.setDrawRange(0, count);
    for (const buffer of buffers) {
      buffer.clearUpdateRanges();
      if (count) buffer.addUpdateRange(0, count * buffer.itemSize);
      buffer.needsUpdate = count > 0;
    }
  }
  return { mesh, quad, sync, reset: () => { count = 0; } };
}

export function makeWeaponPreviewFx(lightKey) {
  const texture = moteTexture();
  const particles = makeFxBatch(new PlaneGeometry(), new MeshBasicMaterial({
    map: texture, blending: AdditiveBlending, transparent: true,
    depthWrite: false, fog: false, toneMapped: false,
  }), Array(MAX_MOTES).fill('white'), { opacity: 0 });
  particles.mesh.name = 'PreviewWeaponMotes';
  particles.mesh.renderOrder = 21;
  const lines = makeFilaments();
  const root = new Group();
  root.name = 'PreviewWeaponFx';
  root.add(particles.mesh, lines.mesh);
  root.visible = false;

  const palette = new Color(), mote = new Color(), light = new Color(), dark = new Color('#750022');
  const cam = new Vector3(), head = new Vector3(), heel = new Vector3(), lastHead = new Vector3();
  const side = new Vector3(), direction = new Vector3(), towards = new Vector3();
  const p = new Vector3(), q = new Vector3(), a = new Vector3(), b = new Vector3(), c = new Vector3(), d = new Vector3();
  const burstAt = new Vector3(), burstX = new Vector3(), burstY = new Vector3();
  const history = Array.from({ length: HISTORY }, () => ({ a: new Vector3(), b: new Vector3(), time: 0 }));
  const seeds = Array.from({ length: MAX_MOTES }, (_, i) => [noise(i * 3), noise(i * 3 + 1), noise(i * 3 + 2)]);
  let id = '', cfg, prop, ready = false, previousPhase = -1, age = 0, burstAge = Infinity;
  let start = 0, stored = 0, lastSample = -1;

  function equip(next, mesh) {
    if (id === next && prop === mesh) return;
    id = next;
    prop = mesh;
    cfg = Object.hasOwn(ELEMENTS, id)
      ? ELEMENTS[id]
      : Object.hasOwn(PLAIN, id)
        ? PLAIN[id]
        : null;
    ready = !!cfg && !!prop;
    // 没有元素的武器平时不画，出招才亮
    root.visible = ready && !cfg.swingOnly;
    previousPhase = -1;
    age = 0;
    burstAge = Infinity;
    start = 0;
    stored = 0;
    lastSample = -1;
    releaseFxLight(lightKey);
    if (!ready) return;
    palette.set(cfg.tint);
    mote.set(cfg.mote);
    light.set(cfg.light);
    lines.mesh.material.uniforms.uHot.value.set(cfg.hot);
    for (let i = 0; i < MAX_MOTES; i++) {
      particles.mesh.setColorAt(i, i % 4 === 0 ? lines.mesh.material.uniforms.uHot.value : mote);
    }
    particles.mesh.instanceColor.needsUpdate = true;
  }

  function segment(from, to, w1, w2, alpha1, alpha2 = alpha1, tint = palette) {
    direction.subVectors(to, from);
    towards.subVectors(cam, from);
    side.crossVectors(direction, towards).normalize();
    a.copy(from).addScaledVector(side, -w1);
    b.copy(from).addScaledVector(side, w1);
    c.copy(to).addScaledVector(side, -w2);
    d.copy(to).addScaledVector(side, w2);
    lines.quad(a, b, c, d, alpha1, alpha2, tint);
  }

  function local(out, x, y, z) {
    return out.set(x, y, z).applyMatrix4(prop.matrixWorld);
  }

  function bladeLines(charge, compact) {
    const storm = id === 'storm', blood = id === 'blood', fire = id === 'ember';
    const count = storm ? 3 : blood ? 4 : 3;
    const pieces = compact ? 6 : 8;
    for (let j = 0; j < count; j++) {
      const seed = j * 57 + (storm ? Math.floor(age * 19) * 123 : 0);
      const orbit = age * (fire ? 7 : blood ? -4 : 2.6) + TAU * j / count;
      for (let i = 0; i <= pieces; i++) {
        const f = i / pieces;
        const y = lerp(cfg.base, cfg.tip, f);
        const theta = orbit + f * (fire ? 5 : 4.2);
        const center = cfg.x * (storm ? f ** 1.6 : f);
        const taper = Math.sin(Math.PI * (.12 + .85 * f));
        const r = (storm ? .049 : blood ? .079 : fire ? .060 : .076) * taper;
        const offset = storm ? (noise(seed + i) - .5) * .10 : 0;
        local(q, center + Math.cos(theta) * r + offset, y, Math.sin(theta) * r + offset * .4);
        if (i) {
          const pulse = .68 + .32 * Math.sin(age * 5 + f * 13 + j * 2);
          const alpha = clamp((storm ? .79 : .56) * taper * pulse + charge * .38);
          const w = (blood ? .025 : storm ? .018 : .019) * (1 + charge * .5);
          segment(p, q, i === 1 ? 0 : w, i === pieces ? 0 : w, alpha, alpha * (i === pieces ? .2 : 1));
        }
        p.copy(q);
      }
    }
  }

  function sweep(phase, compact) {
    if (phase < previousPhase) {
      stored = 0; lastSample = -1; burstAge = Infinity;
    }
    if (phase >= SWEEP_START && phase <= SWEEP_END && age - lastSample >= 1 / 90) {
      const entry = history[(start + stored) % HISTORY];
      entry.a.copy(heel); entry.b.copy(head); entry.time = age;
      if (stored === HISTORY) start = (start + 1) % HISTORY;
      else stored++;
      lastSample = age;
    }
    if (previousPhase >= 0 && previousPhase < BURST && phase >= BURST && phase <= SWEEP_END) {
      burstAge = 0;
      burstAt.lerpVectors(heel, head, .8);
      burstY.subVectors(head, heel).normalize();
      burstX.subVectors(head, lastHead).addScaledVector(burstY, -towards.subVectors(head, lastHead).dot(burstY));
      if (burstX.lengthSq() < 1e-5) {
        if (Math.abs(burstY.z) < .9) burstX.set(0, 0, 1).addScaledVector(burstY, -burstY.z);
        else burstX.set(1, 0, 0).addScaledVector(burstY, -burstY.x);
      }
      burstX.normalize();
    }
    previousPhase = phase;
    lastHead.copy(head);
    while (stored && age - history[start].time >= cfg.linger) {
      start = (start + 1) % HISTORY;
      stored--;
    }
    for (let i = 1; i < stored; i++) {
      const old = history[(start + i - 1) % HISTORY], next = history[(start + i) % HISTORY];
      a.lerpVectors(old.b, old.a, id === 'blood' ? .85 : .49);
      b.lerpVectors(old.a, old.b, 1.045);
      c.lerpVectors(next.b, next.a, id === 'blood' ? .85 : .49);
      d.lerpVectors(next.a, next.b, 1.045);
      const strength = id === 'blood' ? .94 : .62;
      const f1 = (1 - (age - old.time) / cfg.linger) ** 1.7 * strength;
      const f2 = (1 - (age - next.time) / cfg.linger) ** 1.7 * strength;
      lines.quad(a, b, c, d, f1, f2, palette, 1.34);
      if (id === 'blood' && !compact) segment(old.b, next.b, .053, .053, f1, f2);
    }
  }

  function shockRing(compact) {
    if (burstAge >= .49) return;
    const f = burstAge / .49;
    const radius = .14 + 1.03 * (1 - (1 - f) ** 2);
    const steps = compact ? 16 : 24;
    for (let j = 0; j < 2; j++) {
      for (let i = 0; i <= steps; i++) {
        const angle = TAU * i / steps + j * .24;
        const jagged = radius * (.86 + .24 * noise((i % steps) + j * 71)) * (j ? .68 : 1);
        q.copy(burstAt).addScaledVector(burstX, Math.cos(angle) * jagged)
          .addScaledVector(burstY, Math.sin(angle) * jagged * .68);
        if (i && (j === 0 || i % 5 !== 0)) {
          const alpha = (1 - f) ** 1.55 * (j ? .67 : .92);
          const w = (j ? .079 : .061) * (1 - .52 * f);
          segment(p, q, w, w * (i % 3 ? 1 : .44), alpha, alpha * .9, j ? dark : palette);
        }
        p.copy(q);
      }
    }
  }

  function motes(camera, charge, compact) {
    if (cfg.swingOnly && charge < 0.05) {
      particles.mesh.count = 0;
      return;
    }
    const ambient = compact ? Math.ceil(cfg.count * .62) : cfg.count;
    const burst = burstAge < (id === 'blood' ? .63 : .32) ? (id === 'blood' ? (compact ? 17 : 28) : (compact ? 8 : 14)) : 0;
    const moteCount = ambient + burst;
    particles.mesh.count = moteCount;
    for (let i = 0; i < moteCount; i++) {
      const [r, s, u] = seeds[i];
      const item = particles.items[i];
      const fire = id === 'ember', frost = id === 'frost', storm = id === 'storm';
      item.quaternion.copy(camera.quaternion);
      if (i >= ambient) {
        const f = burstAge / (.43 + r * .20);
        const theta = TAU * s;
        const spread = (.30 + u * 1.04) * Math.min(f, 1);
        item.position.copy(burstAt).addScaledVector(burstX, Math.cos(theta) * spread)
          .addScaledVector(burstY, Math.sin(theta) * spread);
        item.position.y -= .35 * f * f;
        item.rotateZ(theta);
        item.scale.set(.043 + s * .044, .16 + r * .21, 1).multiplyScalar(1 - clamp(f) * .56);
        item.opacity = (1 - clamp(f)) * .96;
      } else {
        const t = fract(age * cfg.speed * (.74 + s * .9) + u);
        const y = lerp(cfg.base, cfg.tip, fire ? .20 + .80 * t : r);
        const theta = TAU * u + age * (frost ? 1.6 : fire ? -4.2 : storm ? 8 : -3.1);
        const radius = cfg.radius * (.39 + .98 * t) * (i < 3 ? .28 : 1);
        local(item.position, cfg.x * r + Math.cos(theta) * radius, y, Math.sin(theta) * radius);
        // Motes around the flame rise in world space even when the spear is held flat.
        item.position.y += t * (fire ? .25 : frost ? -.11 : .04);
        item.rotateZ(theta);
        const scale = i < 3 ? .31 + .12 * s : (frost ? .068 : .075) * (.58 + u);
        item.scale.set(scale * (fire || storm ? .60 : 1), scale * (fire || storm ? 1.9 : 1.22), 1);
        item.opacity = Math.sin(Math.PI * t) * (i < 3 ? .33 : .86 + charge * .14);
      }
    }
    particles.sync();
  }

  function update(dt, camera, slashPhase, compact = false) {
    if (!ready) return;
    if (cfg.swingOnly && slashPhase < 0) {
      // 收招：两个批次都不画，也不占动态光的名额
      if (root.visible) {
        root.visible = false;
        releaseFxLight(lightKey);
        stored = 0; previousPhase = -1; burstAge = Infinity; lastSample = -1;
      }
      return;
    }
    root.visible = true;
    age += dt;
    burstAge += dt;
    prop.updateWorldMatrix(true, false);
    cam.setFromMatrixPosition(camera.matrixWorld);
    local(head, cfg.x, cfg.tip, 0);
    local(heel, 0, cfg.base, 0);
    const charge = slashPhase >= 0 ? clamp(1 - Math.abs(slashPhase - .46) * 7) : 0;
    lines.reset();
    if (slashPhase >= 0) sweep(slashPhase, compact);
    else { stored = 0; previousPhase = -1; burstAge = Infinity; lastSample = -1; }
    bladeLines(charge, compact);
    shockRing(compact);
    lines.sync();
    motes(camera, charge, compact);
    p.lerpVectors(heel, head, .70);
    requestFxLight(lightKey, p.x, p.y, p.z, light,
      cfg.power * (.86 + .14 * Math.sin(age * 9)) + charge * 1.4 + (burstAge < .49 ? 4 * (1 - burstAge / .49) : 0),
      id === 'blood' ? 2.7 : 1.7, 2);
  }

  function warm(renderer, camera) {
    const warmScene = new Scene();
    // Both batches are prepared once, before the first equipped frame. Every
    // weapon uses the same programs and only changes data/instance count.
    renderer.initTexture(texture);
    warmScene.add(root);
    try { renderer.compile(warmScene, camera); }
    finally { root.removeFromParent(); }
  }

  function dispose() {
    releaseFxLight(lightKey);
    root.removeFromParent();
    particles.mesh.dispose();
    particles.mesh.geometry.dispose();
    particles.mesh.material.dispose();
    lines.mesh.geometry.dispose();
    lines.mesh.material.dispose();
    texture.dispose();
  }

  return { root, equip, update, warm, dispose, get ready() { return ready; } };
}

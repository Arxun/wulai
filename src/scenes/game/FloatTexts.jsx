import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { floats, world, FLOAT_MAX_ACTIVE, newestFloats } from './stores/combatStore';

/**
 * 头顶飘字。用一张小 canvas 做成 sprite，冒出来先胀一下再往上飘、淡出。
 *
 * 按来源分样式（style）：
 *   enemy  玩家普攻怪物（默认，数值颜色跟招式走）
 *   skill  技能命中，字号大一号，数字上方带招式名小标
 *   crit   暴击，金色渐变大字 + 背后放射星芒 + 更长的停留和抖动
 *   dot    持续灼烧，小字、飘得矮、消失快
 *   taken  怪物打到玩家，红字、带「受击 / 格挡」小标、左右震颤并在原地多停一会
 */

const POOL = FLOAT_MAX_ACTIVE;
/** 纹理缓存上限：伤害数字几乎不重复，不封顶会一直涨显存；须大于 POOL，保证在用的不被淘汰 */
const TEX_CACHE_MAX = 96;

/** 每种来源的字号倍率、上升高度、停留比例、画面抖动 */
const STYLES = {
  enemy: { scale: 1, rise: 1.3, pop: 1, hold: 0.48 },
  skill: { scale: 1.16, rise: 1.42, pop: 1.1, hold: 0.54 },
  crit: { scale: 1.52, rise: 1.7, pop: 1.28, hold: 0.66, wobble: 0.075 },
  dot: { scale: 0.82, rise: 0.9, pop: 0.9, hold: 0.4 },
  taken: { scale: 1.22, rise: 0.72, pop: 1.14, hold: 0.56, wobble: 0.04, shake: 0.055 },
};

const FONT = '"Avenir Next", "PingFang SC", "Microsoft YaHei", sans-serif';

/** LRU：命中时挪到队尾，超出上限淘汰最久没用的并释放显存 */
function getTex(cache, f) {
  const key = `${f.style}|${f.text}|${f.color}|${f.label || ''}`;
  let tex = cache.get(key);
  if (tex) {
    cache.delete(key);
  } else {
    tex = makeTex(f.text, f.color, f.style, f.label);
    if (cache.size >= TEX_CACHE_MAX) {
      for (const [oldKey, oldTex] of cache) {
        if (floats.some((x) => x.tex === oldTex)) continue;
        cache.delete(oldKey);
        oldTex.dispose();
        break;
      }
    }
  }
  cache.set(key, tex);
  return tex;
}

function drawLabel(ctx, label, y, tone) {
  if (!label) return;
  ctx.font = `700 ${label.length > 5 ? 23 : 27}px ${FONT}`;
  ctx.lineWidth = 9;
  ctx.strokeStyle = 'rgba(10, 7, 6, 0.9)';
  ctx.strokeText(label, 128, y);
  ctx.fillStyle = tone;
  ctx.fillText(label, 128, y);
}

function drawCritBurst(ctx) {
  ctx.save();
  ctx.translate(128, 70);
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 14; i += 1) {
    const a = (i / 14) * Math.PI * 2;
    const long = i % 2 === 0;
    const r0 = long ? 52 : 56;
    const r1 = long ? 118 : 94;
    const w = long ? 0.075 : 0.05;
    const g = ctx.createLinearGradient(
      Math.cos(a) * r0,
      Math.sin(a) * r0,
      Math.cos(a) * r1,
      Math.sin(a) * r1,
    );
    g.addColorStop(0, 'rgba(255, 226, 130, 0.72)');
    g.addColorStop(1, 'rgba(255, 140, 50, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a - w) * r0, Math.sin(a - w) * r0);
    ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
    ctx.lineTo(Math.cos(a + w) * r0, Math.sin(a + w) * r0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function makeTex(text, color, style, label) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 128);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';

  if (style === 'crit') drawCritBurst(ctx);

  const labelTone = style === 'crit' ? '#fff0b8' : style === 'taken' ? '#ffd9c8' : '#f5f1e2';
  if (label) drawLabel(ctx, label, 25, style === 'taken' && label === '格挡' ? '#ffe49a' : labelTone);

  const numY = label ? 77 : 68;
  const size = style === 'crit' ? 92 : style === 'taken' ? 80 : style === 'dot' ? 68 : label ? 70 : 78;
  ctx.font = `800 ${size}px ${FONT}`;
  ctx.lineWidth = style === 'crit' ? 16 : 14;
  ctx.strokeStyle = style === 'crit' ? 'rgba(96, 20, 6, 0.95)' : 'rgba(12, 8, 6, 0.88)';
  ctx.strokeText(text, 128, numY);

  if (style === 'crit') {
    const g = ctx.createLinearGradient(0, numY - size / 2, 0, numY + size / 2);
    g.addColorStop(0, '#fffbe0');
    g.addColorStop(0.45, '#ffe072');
    g.addColorStop(1, '#ff9a2e');
    ctx.fillStyle = g;
  } else if (style === 'taken') {
    if (color === '#ffc45a') {
      ctx.fillStyle = color;
    } else {
      const g = ctx.createLinearGradient(0, numY - size / 2, 0, numY + size / 2);
      g.addColorStop(0, '#ffb09a');
      g.addColorStop(0.5, '#ff5a44');
      g.addColorStop(1, '#e02018');
      ctx.fillStyle = g;
    }
  } else {
    ctx.fillStyle = color;
  }
  ctx.fillText(text, 128, numY);

  // 受击多加一道下划红线，和打怪的数字一眼区分
  if (style === 'taken') {
    ctx.fillStyle = color === '#ffc45a' ? 'rgba(255, 220, 140, 0.8)' : 'rgba(255, 96, 72, 0.85)';
    ctx.fillRect(72, 113, 112, 3);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export default function FloatTexts() {
  const refs = useRef([]);
  const cache = useMemo(() => new Map(), []);

  useFrame((_, dtRaw) => {
    if (world.paused || floats.length === 0) return;
    const dt = Math.min(dtRaw, 0.05);
    for (let i = floats.length - 1; i >= 0; i--) {
      floats[i].age += dt;
      if (floats[i].age >= floats[i].life) floats.splice(i, 1);
    }
    // 优先渲染最新的一批（从末尾往前数满 POOL 个），绝不让新伤害排在旧飘字后面被挤出渲染池
    const visible = newestFloats(floats, POOL);
    for (let i = 0; i < POOL; i++) {
      const spr = refs.current[i];
      if (!spr) continue;
      const f = visible[i];
      if (!f) {
        spr.visible = false;
        continue;
      }
      if (!f.tex) f.tex = getTex(cache, f);
      // floats 过期会整体前移，同一个 sprite 下一帧可能对应另一条飘字
      if (spr.material.map !== f.tex) {
        spr.material.map = f.tex;
        spr.material.needsUpdate = true;
      }
      const st = STYLES[f.style] || STYLES.enemy;
      const t = f.age / f.life;
      const grow = t < 0.16 ? 0.55 + (t / 0.16) * 0.85 : 1.28 - (t - 0.16) * 0.35;
      const pop = 1 + (grow - 1) * st.pop;
      const fade = t < 0.1 ? t / 0.1 : Math.max(0, 1 - (t - st.hold) / (1 - st.hold));
      const rise = st.rise * (1 - (1 - Math.min(1, t)) ** 2.2);
      const shake = st.shake ? Math.sin(t * 52) * st.shake * (1 - t) : 0;
      const ox = f.ox ?? f.jx ?? 0;
      const oz = f.oz ?? 0;
      spr.visible = true;
      // 扇形偏移 ox/oz 从出生第一帧就生效（原先乘 t 导致刚出生 t≈0 时三道雷数字叠在同一点）
      spr.position.set(
        f.x + ox + shake,
        f.y + (f.oy ?? 0) + rise,
        f.z + oz,
      );
      spr.scale.setScalar(0.58 * pop * st.scale * f.scale);
      spr.material.rotation = st.wobble ? Math.sin(t * 27) * st.wobble * (1 - t) : 0;
      spr.material.opacity = fade;
    }
  });

  return (
    <group>
      {Array.from({ length: POOL }, (_, i) => (
        <sprite key={i} ref={(el) => { refs.current[i] = el; }} visible={false}>
          <spriteMaterial transparent depthTest={false} depthWrite={false} toneMapped={false} />
        </sprite>
      ))}
    </group>
  );
}

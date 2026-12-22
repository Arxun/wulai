import { describe, expect, it } from 'vitest';
import { buildStreamGeometry } from '../maps/kit/Stream';
import { gridAxis, makeChannel, makeDeck, overEdge, smoothPath } from '../maps/kit/terrain';
import { LINKS } from '../maps/links';
import * as road from '../maps/yudao/heightfield';
import * as song from '../maps/songjie/heightfield';
import { roadMonsters } from '../maps/yudao/spawns';
import { songMonsters } from '../maps/songjie/spawns';
import { getDress as roadDress } from '../maps/yudao/dress';
import { getDress as songDress } from '../maps/songjie/dress';

const ACROSS = 7;

/** 把水面按截面读出来：中线水位、中线水深、落差。 */
function readStream(map) {
  const geo = buildStreamGeometry({ points: map.CREEK, heightAt: map.groundHeight, step: 1.25 });
  const pos = geo.attributes.position;
  const depth = geo.attributes.aDepth;
  const rows = [];
  for (let k = 0; k < pos.count / ACROSS; k++) {
    const mid = k * ACROSS + 3;
    rows.push({ x: pos.getX(mid), y: pos.getY(mid), z: pos.getZ(mid), depth: depth.getX(mid), left: depth.getX(k * ACROSS), right: depth.getX(k * ACROSS + 6) });
  }
  return { rows, segments: rows.length - 1 };
}

describe('地形公用件 maps/kit/terrain', () => {
  it('溪床只往下游降，溪床外面的地面一点不动', () => {
    // 中间鼓一个包：不处理的话水得往上爬
    const base = (x) => 2 - x * 0.05 + Math.exp(-((x - 10) * (x - 10)) / 8) * 0.6;
    const pts = smoothPath([[0, 0, 1], [10, 0, 1], [20, 0, 1]], 2);
    const bed = makeChannel(pts, { bank: 1, depth: 0.8, base });
    let last = Infinity;
    for (let x = 0; x <= 20; x += 0.5) {
      const y = bed.carve(x, 0, base(x, 0));
      expect(y).toBeLessThanOrEqual(last + 1e-9);
      last = y;
    }
    // 折线的每个点上，床底至少比原地面低 depth（点和点之间是直线，不逐点比）
    for (const [x, z] of pts) expect(bed.carve(x, z, base(x, z))).toBeLessThanOrEqual(base(x, z) - 0.8 + 1e-9);
    // 包的下游：床底被上游压住，比「原地面 - depth」更低
    expect(bed.carve(8, 0, base(8, 0))).toBeLessThan(base(8, 0) - 0.8 - 0.05);
    expect(bed.carve(10, 2.01, 5)).toBe(5);
    expect(bed.wet(10, 0.5)).toBe(1);
    expect(bed.wet(10, 1.5)).toBeGreaterThan(0);
    expect(bed.wet(10, 1.5)).toBeLessThan(1);
    expect(bed.clear(10, 4)).toBeCloseTo(2, 5);
    expect(bed.clear(10, 0)).toBeLessThan(0);
  });

  it('网格轴首尾对得上、一路递增；桥面两头和朝向对得上', () => {
    const axis = gridAxis([[-20, 5], [-10, 1], [10, 5], [20]]);
    expect(axis[0]).toBe(-20);
    expect(axis[axis.length - 1]).toBe(20);
    expect(axis).toHaveLength(2 + 20 + 2 + 1);
    for (let i = 1; i < axis.length; i++) expect(axis[i]).toBeGreaterThan(axis[i - 1]);
    const deck = makeDeck({ x: 5, z: 3, yaw: 0, length: 4, width: 2 });
    expect(deck.on(6.9, 3.9)).toBe(true);
    expect(deck.on(7.1, 3)).toBe(false);
    expect(deck.on(5, 4.1)).toBe(false);
    expect(deck.along(3, 3)).toBeCloseTo(0);
    expect(deck.along(7, 3)).toBeCloseTo(1);
    expect(deck.ends).toEqual([[3, 3], [7, 3]]);
    // 转四分之一圈：+X 头转到 -Z，和 three 的 rotation.y 一致
    const turned = makeDeck({ x: 0, z: 0, yaw: Math.PI / 2, length: 4, width: 2 });
    expect(turned.on(0, -1.9)).toBe(true);
    expect(turned.on(1.9, 0)).toBe(false);
    expect(turned.ends[1][1]).toBeCloseTo(-2);
    expect(overEdge(10, 0, 12)).toBe(0);
    expect(overEdge(15, 0, 12)).toBeCloseTo(3);
  });
});

describe.each([
  ['门前山道', 'yudao', road, roadMonsters, roadDress, 3.4],
  ['松间石阶', 'songjie', song, songMonsters, songDress, 2.8],
])('%s的溪和桥', (_label, id, map, monsters, dress, roadHalf) => {
  it('溪床不啃路面，路上的高度和没挖溪时一样平顺', () => {
    for (let z = -map.HALF; z <= map.HALF; z += 0.5) {
      const cx = map.roadCenterX(z);
      for (const off of [-roadHalf, -1, 0, 1, roadHalf]) expect(map.CREEK_BED.wet(cx + off, z), `z=${z}`).toBe(0);
    }
  });

  it('水一路往下流，整条都有水，段数不超过上限', () => {
    const { rows, segments } = readStream(map);
    expect(segments).toBeLessThanOrEqual(122);
    for (let k = 1; k < rows.length; k++) expect(rows[k].y).toBeLessThanOrEqual(rows[k - 1].y + 1e-6);
    for (let k = 1; k < rows.length - 1; k++) {
      expect(rows[k].depth, `第 ${k} 段没水`).toBeGreaterThan(0.2);
      expect(rows[k].depth).toBeLessThan(0.45);
      // 水带最外一圈不露水，岸线落在水带里面
      expect(rows[k].left).toBeLessThanOrEqual(0);
      expect(rows[k].right).toBeLessThanOrEqual(0);
    }
    // 泉眼和尽头都收在地面以下，不是一刀切
    expect(rows[0].depth).toBeLessThanOrEqual(0);
    expect(rows[rows.length - 1].depth).toBeLessThanOrEqual(0);
  });

  it('桥面能走：两头贴着岸，桥面高过水面，桥下还是溪床', () => {
    const deck = map.BRIDGE;
    const [y0, y1] = map.bridgeEnds();
    const { rows } = readStream(map);
    const under = rows.reduce((a, b) => (Math.hypot(a.x - deck.x, a.z - deck.z) < Math.hypot(b.x - deck.x, b.z - deck.z) ? a : b));
    expect(Math.hypot(under.x - deck.x, under.z - deck.z)).toBeLessThan(1.5);
    // 桥板厚 0.22，底面也得在水面之上
    expect(Math.min(y0, y1) - 0.22).toBeGreaterThan(under.y + 0.1);
    expect(map.terrainHeight(deck.x, deck.z)).toBeCloseTo((y0 + y1) / 2, 5);
    expect(map.groundHeight(deck.x, deck.z)).toBeLessThan(under.y);
    // 从桥上一步步走过去，脚下没有台阶；两头接着岸
    let last = map.terrainHeight(deck.ends[0][0] - 0.3, deck.ends[0][1]);
    for (let t = -0.02; t <= 1.05; t += 0.02) {
      const x = deck.ends[0][0] + (deck.ends[1][0] - deck.ends[0][0]) * t;
      const z = deck.ends[0][1] + (deck.ends[1][1] - deck.ends[0][1]) * t;
      const y = map.terrainHeight(x, z);
      expect(Math.abs(y - last), `t=${t.toFixed(2)}`).toBeLessThan(0.12);
      last = y;
    }
    // 桥面盖住整条溪床，桥头落在岸上
    for (const [x, z] of deck.ends) expect(map.CREEK_BED.wet(x, z)).toBe(0);
    // 桥边一步之外是溪床，比桥面低
    expect(map.terrainHeight(deck.x, deck.z + deck.width / 2 + 0.1)).toBeLessThan(map.terrainHeight(deck.x, deck.z) - 0.5);
  });

  it('怪、牌子、落点都不在水里；牌子和落点跟前没有挡路的东西', () => {
    for (const m of monsters()) expect(map.CREEK_BED.clear(m.x, m.z), `${m.kind} ${m.x},${m.z}`).toBeGreaterThan(0.5);
    const blocks = dress().grid.list;
    const spots = [...LINKS[id].leave, ...Object.values(LINKS[id].land)];
    for (const s of spots) {
      expect(map.CREEK_BED.clear(s.x, s.z)).toBeGreaterThan(1);
      expect(Math.max(Math.abs(s.x), Math.abs(s.z))).toBeLessThan(map.HALF - 5);
      for (const b of blocks) expect(Math.hypot(b.x - s.x, b.z - s.z), `${s.x},${s.z}`).toBeGreaterThan(b.r + 0.6);
    }
  });

  it('外圈抬成山壁，网格铺到外圈尽头，路口的豁口比两侧低', () => {
    const edge = map.HALF + map.BORDER_OUT;
    expect(map.GRID_X[0]).toBe(-edge);
    expect(map.GRID_X[map.GRID_X.length - 1]).toBe(edge);
    expect(map.GRID_Z[0]).toBe(-edge);
    expect(map.GRID_Z[map.GRID_Z.length - 1]).toBe(edge);
    for (const t of [-0.7, -0.35, 0.35, 0.7]) {
      const s = t * map.HALF;
      for (const [x, z] of [[edge, s], [-edge, s], [s, edge], [s, -edge]]) {
        expect(map.groundHeight(x, z) - map.groundHeight(0, 0), `${x},${z}`).toBeGreaterThan(8);
      }
    }
    // 人走得到的范围里（HALF - 5）没有山壁
    for (let s = -map.HALF + 5; s <= map.HALF - 5; s += 2) {
      expect(overEdge(map.HALF - 5, s, map.HALF - 2)).toBe(0);
      expect(overEdge(s, map.HALF - 5, map.HALF - 2)).toBe(0);
    }
    expect(map.groundHeight(0, edge)).toBeLessThan(map.groundHeight(30, edge) - 5);
  });
});

describe('两张图各自的硬约束', () => {
  it('门前山道：四块牌子在新位置，岔路两头对着牌子，老周和残影脚下没被溪和山壁改动', () => {
    const at = (to) => LINKS.yudao.leave.find((l) => l.to === to);
    expect([at('banshan').z, at('songjie').z, at('yudao-east').x, at('yudao-west').x]).toEqual([41.6, -41.6, 41.4, -41.4]);
    expect(road.trailZ(41.4)).toBeCloseTo(2, 5);
    expect(road.trailZ(-41.4)).toBeCloseTo(2, 5);
    expect(road.trailZ(38.4)).toBeCloseTo(2, 5);
    expect(road.HALF).toBe(48);
    // 扩图之前的那套公式，旧图范围里路两侧十米内应当一模一样
    const old = (x, z) => {
      const dx = Math.abs(x - road.roadCenterX(z));
      const bank = Math.max(0, dx - 3.4);
      return -z * 0.035 + Math.sin(z * 0.16 + 0.7) * 0.18 + Math.cos(x * 0.21 - 0.4) * 0.08 + Math.min(2.2, bank * 0.07) + Math.sin(x * 0.33 + z * 0.17) * Math.min(0.32, bank * 0.02);
    };
    for (const [x, z] of [[6.0, 4.7], [0.2, -15.5], [0, 14], [3.6, 11], [2.9, -6], [-3.8, 12], [-7.2, 9], [7.4, 1.5], [-6.8, -5]]) {
      expect(road.terrainHeight(x, z), `${x},${z}`).toBeCloseTo(old(x, z), 9);
    }
  });

  it('松间石阶：写死的热点脚下高度没变，深雾那一段石阶没被溪谷碰到', () => {
    const old = (x, z) => {
      const idx = Math.round((66 - z) / song.STEP);
      let along = Math.max(0, Math.min(idx, Math.round(132 / song.STEP))) * song.RISE;
      along *= 1 - 0.7 * Math.exp(-((z + 16) * (z + 16)) / 260);
      if (z < -48) along -= (-48 - z) * 0.045;
      const dx = song.pathDist(x, z);
      if (dx < 2.8) return along;
      const bank = Math.max(0, dx - 4.4);
      return along + Math.min(2.6, bank * 0.06) + Math.sin(x * 0.3 + z * 0.19) * Math.min(0.35, bank * 0.025);
    };
    const fixed = [[-3.4, 44], [-6.2, 16], [0.2, -16], [3.4, -40], [8.55, 29.75], [0, -60], [4.8, 10], [-5.8, 26], [-4.85, 43.6], [0, 58], [0, 76], [0, -76], [0, -72], [-8.6, -34], [0.8, 6], [0.4, 34], [2.2, 18]];
    for (const [x, z] of fixed) expect(song.terrainHeight(x, z), `${x},${z}`).toBeCloseTo(old(x, z), 9);
    for (let z = -79; z <= 79; z += 1) {
      const cx = song.roadCenterX(z);
      for (const off of [-2.7, 0, 2.7]) expect(song.terrainHeight(cx + off, z)).toBeCloseTo(old(cx + off, z), 9);
    }
    let xmin = 99;
    let xmax = -99;
    for (let z = -70; z <= 70; z += 2) {
      const cx = song.roadCenterX(z);
      xmin = Math.min(xmin, cx);
      xmax = Math.max(xmax, cx);
    }
    expect(xmax - xmin).toBeGreaterThan(12);
    expect(song.FORKS.length).toBeGreaterThanOrEqual(4);
    expect(song.mainPathDist(0, 58)).toBeLessThan(1.2);
    expect(song.mainPathDist(0.2, -16)).toBeLessThan(1.2);
    expect(song.pathDist(-6.2, 16)).toBeLessThan(2.4);
    expect(song.pathDist(6.2, 2)).toBeLessThan(2.6);
    // 冷泉还在原处，现在是溪的源头：站进去脚下比石阶低，水没过脚面
    expect(song.CREEK[0].slice(0, 2)).toEqual([6.2, 2]);
    expect(song.terrainHeight(6.2, 2)).toBeLessThan(old(6.2, 2) - 0.5);
    expect(song.HALF).toBe(84);
  });
});

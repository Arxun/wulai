import { describe, expect, it } from 'vitest';
import { buildDetail } from '../maps/kit/groundDetail';
import { MEADOW_STRIDE } from '../maps/kit/place';
import { makeGlade, pushInside, ringPins } from '../maps/kit/terrain';
import { LINKS } from '../maps/links';

describe('不规则空地', () => {
  const glade = makeGlade({ radius: 10, stretch: 1.2, waves: [[3, 1, 0.5]] });

  it('边线上的点 over 为 0，往外为正、往里为负', () => {
    for (let a = 0; a < 6.28; a += 0.4) {
      const [x, z] = glade.edge(a);
      expect(Math.abs(glade.over(x, z))).toBeLessThan(1e-6);
      const [ox, oz] = glade.edge(a, 2);
      expect(glade.over(ox, oz)).toBeCloseTo(2, 5);
      const [ix, iz] = glade.edge(a, -2);
      expect(glade.over(ix, iz)).toBeCloseTo(-2, 5);
    }
    expect(glade.over(0, 0)).toBeLessThan(0);
  });

  it('pushInside：在里面原样返回，在外面推回边线以内', () => {
    const at = { x: 1, z: 1, nx: 0, nz: 0, hit: false };
    expect(pushInside(glade.over, at, 0.3)).toBe(at);
    const out = pushInside(glade.over, { x: 0, z: 12, nx: 0, nz: 0, hit: false }, 0.3);
    expect(out.hit).toBe(true);
    expect(glade.over(out.x, out.z)).toBeLessThan(0.35);
    expect(out.nz).toBeLessThan(0);
  });

  it('ringPins 固定种子，两次一样，skip 的位置不摆', () => {
    const a = ringPins(glade, { kind: 'boulder', count: 12, seed: 5 });
    const b = ringPins(glade, { kind: 'boulder', count: 12, seed: 5 });
    expect(a).toEqual(b);
    expect(a).toHaveLength(12);
    for (const p of a) expect(glade.over(p.x, p.z)).toBeGreaterThan(0.5);
    const west = ringPins(glade, { kind: 'boulder', count: 12, seed: 5, skip: (x) => x > 0 });
    expect(west.length).toBeLessThan(12);
    for (const p of west) expect(p.x).toBeLessThanOrEqual(0);
  });
});

describe('地面细节贴图', () => {
  it('两次算出来一样，明暗在 0..1，lift 把平均亮度提回 1', () => {
    const a = buildDetail(32);
    const b = buildDetail(32);
    expect(Array.from(a.tone)).toEqual(Array.from(b.tone));
    let sum = 0;
    for (const v of a.tone) {
      expect(v).toBeGreaterThan(0.3);
      expect(v).toBeLessThanOrEqual(1);
      sum += v;
    }
    expect((sum / a.tone.length) * a.lift).toBeCloseTo(1, 5);
  });
});

const SIDES = [
  { id: 'yudao-east', herb: [3.2, 0.6], spot: [-2.2, 3.4], mouth: -1 },
  { id: 'yudao-west', herb: [-3.2, 0.6], spot: [2.4, -2.2], mouth: 1 },
];

describe.each(SIDES)('$id 扩图', ({ id, herb, spot, mouth }) => {
  const load = async () => ({
    hf: await import(`../maps/${id}/heightfield.js`),
    dress: await import(`../maps/${id}/dress.js`),
    layout: await import(`../maps/${id}/layout.js`),
    ob: await import(`../maps/${id}/obstacles.js`),
  });
  const gate = LINKS[id].leave[0];
  const land = Object.values(LINKS[id].land)[0];

  it('药和热点没挪，都在空地里的平地上', async () => {
    const { hf, layout } = await load();
    expect([layout.HERB.x, layout.HERB.z]).toEqual(herb);
    const other = layout.NEEDLE || layout.MOSS;
    expect([other.x, other.z]).toEqual(spot);
    for (const [x, z] of [herb, spot]) {
      expect(hf.edgeOver(x, z)).toBeLessThan(-3);
      expect(Math.abs(hf.terrainHeight(x, z))).toBeLessThan(0.25);
    }
  });

  it('木牌和落点在豁口的岔路上，落点在木牌里侧', async () => {
    const { hf } = await load();
    expect(hf.HALF).toBeGreaterThanOrEqual(18);
    expect(hf.HALF).toBeLessThanOrEqual(22);
    expect(hf.SPAWN).toEqual([land.x, land.z]);
    for (const p of [gate, land]) {
      expect(Math.abs(p.x)).toBeLessThan(hf.HALF - 5);
      expect(Math.abs(p.z - hf.trailZ(p.x))).toBeLessThan(0.3);
      expect(hf.edgeOver(p.x, p.z)).toBeLessThan(-1.5);
    }
    expect(Math.sign(gate.x)).toBe(mouth);
    expect(Math.abs(gate.x) - Math.abs(land.x)).toBeGreaterThan(2);
    expect(gate.hotspot.id).toBe(mouth < 0 ? 'backEast' : 'backWest');
  });

  it('边线不是方的，外面一圈是石坎和山壁', async () => {
    const { hf } = await load();
    let min = 99;
    let max = 0;
    for (let a = 0; a < 6.28; a += 0.1) {
      const [x, z] = hf.GLADE.edge(a);
      const r = Math.hypot(x, z);
      min = Math.min(min, r);
      max = Math.max(max, r);
      // 人最多走到 HALF - 5，边线得在这以内，不然会撞上看不见的方框
      expect(Math.max(Math.abs(x), Math.abs(z))).toBeLessThan(hf.HALF - 5);
      const [bx, bz] = hf.GLADE.edge(a, 1.5);
      const [wx, wz] = hf.GLADE.edge(a, 8);
      if (hf.edgeOver(bx, bz) < 1) continue; // 豁口
      const [ix, iz] = hf.GLADE.edge(a, -0.5);
      expect(hf.terrainHeight(bx, bz) - hf.terrainHeight(ix, iz)).toBeGreaterThan(0.6);
      // 豁口两边的山壁是斜着切下来的，离路远了才到顶
      if (hf.edgeOver(wx, wz) > 6) expect(hf.terrainHeight(wx, wz) - hf.terrainHeight(ix, iz)).toBeGreaterThan(3);
    }
    expect(max - min).toBeGreaterThan(3);
  });

  it('往外走停在石坎脚下，沿岔路从落点走到药不撞东西', async () => {
    const { hf, ob } = await load();
    for (let a = 0; a < 6.28; a += 0.3) {
      const [x, z] = hf.GLADE.edge(a, 0.8);
      if (hf.edgeOver(x, z) < 0.5) continue;
      const r = ob.resolvePlayerObstacles(x, z);
      expect(r.hit).toBe(true);
      expect(hf.edgeOver(r.x, r.z)).toBeLessThan(0.45);
    }
    const from = Math.min(land.x, herb[0]);
    const to = Math.max(land.x, herb[0]);
    for (let x = from; x <= to; x += 0.25) {
      for (const off of [-1, 0, 1]) expect(ob.resolvePlayerObstacles(x, hf.trailZ(x) + off).hit).toBe(false);
    }
  });

  it('怪在空地里，不压着药、热点、落点和挡人的东西', async () => {
    const { hf, dress, layout } = await load();
    const blocks = dress.getDress().grid.list;
    expect(layout.SPOTS).toHaveLength(4);
    for (const [, x, z] of layout.SPOTS) {
      expect(hf.edgeOver(x, z)).toBeLessThan(-3);
      for (const [px, pz] of [herb, spot, [land.x, land.z]]) expect(Math.hypot(x - px, z - pz)).toBeGreaterThan(1.5);
      for (const b of blocks) expect(Math.hypot(x - b.x, z - b.z)).toBeGreaterThan(b.r);
    }
    for (const b of blocks) {
      for (const [px, pz] of [herb, spot, [land.x, land.z], [gate.x, gate.z]]) {
        expect(Math.hypot(px - b.x, pz - b.z)).toBeGreaterThan(b.r + 0.4);
      }
    }
  });

  it('草不长在岔路上，也不盖住药', async () => {
    const { hf, dress } = await load();
    const pts = dress.getMeadow();
    expect(pts.length / MEADOW_STRIDE).toBeGreaterThan(800);
    for (let o = 0; o < pts.length; o += MEADOW_STRIDE) {
      const x = pts[o];
      const z = pts[o + 2];
      expect(Math.abs(z - hf.trailZ(x))).toBeGreaterThan(1.6);
      expect(Math.hypot(x - herb[0], z - herb[1])).toBeGreaterThan(0.9);
      expect(pts[o + 1]).toBeCloseTo(hf.terrainHeight(x, z), 5);
    }
  });
});

describe('大图的草地', () => {
  it('门前山道：不长在山道、岔路和溪里', async () => {
    const hf = await import('../maps/yudao/heightfield.js');
    const { getMeadow } = await import('../maps/yudao/dress.js');
    const pts = getMeadow();
    expect(pts.length / MEADOW_STRIDE).toBeGreaterThan(2500);
    for (let o = 0; o < pts.length; o += MEADOW_STRIDE) {
      const x = pts[o];
      const z = pts[o + 2];
      expect(Math.abs(x - hf.roadCenterX(z))).toBeGreaterThan(2.6);
      expect(Math.abs(z - hf.trailZ(x))).toBeGreaterThan(1.7);
      expect(hf.CREEK_BED.clear(x, z)).toBeGreaterThan(0);
    }
  });

  it('松间石阶：不长在石阶和溪里', async () => {
    const hf = await import('../maps/songjie/heightfield.js');
    const { getMeadow } = await import('../maps/songjie/dress.js');
    const pts = getMeadow();
    expect(pts.length / MEADOW_STRIDE).toBeGreaterThan(2500);
    for (let o = 0; o < pts.length; o += MEADOW_STRIDE) {
      const x = pts[o];
      const z = pts[o + 2];
      expect(Math.abs(x - hf.roadCenterX(z))).toBeGreaterThan(4.4);
      expect(hf.CREEK_BED.clear(x, z)).toBeGreaterThan(0);
    }
  });
});

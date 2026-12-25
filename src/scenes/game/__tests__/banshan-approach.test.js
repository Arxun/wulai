import { describe, expect, it } from 'vitest';
import { LINKS } from '../maps/links';
import { gateInside } from '../maps/MapGate';

describe('半山居新建模与院外过渡山路', () => {
  it('半山居建筑、屋顶、自发光层各自合并为单网格，顶点与顶点色完整有限', async () => {
    const { buildInnGeometry, roofSurfaceY } = await import('../maps/banshan/buildInn');
    const geo = buildInnGeometry();
    expect(Object.keys(geo).sort()).toEqual(['gatehouse', 'glow', 'roof', 'solid', 'upperE', 'upperN', 'upperS', 'upperW']);
    for (const [key, g] of Object.entries(geo)) {
      const pos = g.attributes.position;
      const col = g.attributes.color;
      expect(pos.count, key).toBeGreaterThan(100);
      expect(col.count, key).toBe(pos.count);
      for (let i = 0; i < pos.array.length; i++) expect(Number.isFinite(pos.array[i]), `${key}[${i}]`).toBe(true);
    }
    // 合批确实装进了 ROOM 家具（方桌桌面 y∈[0.72,0.78] 附近有顶点），不是空壳墙
    const arr = geo.solid.attributes.position.array;
    let hasTable = false;
    for (let i = 0; i < arr.length; i += 3) {
      if (Math.abs(arr[i] - 3.35) < 0.6 && Math.abs(arr[i + 2] - 3.15) < 0.6 && arr[i + 1] > 0.7 && arr[i + 1] < 0.8) {
        hasTable = true;
        break;
      }
    }
    expect(hasTable).toBe(true);
    // 屋顶曲面高度：室内中心 5.25，屋外无穷小（cutaway 判定）
    expect(roofSurfaceY(0, 0.65)).toBeCloseTo(5.25);
    expect(roofSurfaceY(30, 0.65)).toBe(-Infinity);
  });

  it('室内墙体与院门碰撞面严格贴合可见边界：放行前后行为与碰撞盒一致', async () => {
    const { chapter } = await import('../story/chapter1');
    const { canLeaveInn } = await import('../story/chapter1');
    const { resolvePlayerObstacles: R } = await import('../maps/banshan/obstacles');

    chapter.beat = 'start';
    expect(canLeaveInn()).toBe(false);
    const closed = R(0, 8.15);
    expect(Math.hypot(closed.x - 0, closed.z - 8.15)).toBeGreaterThan(0.5);

    chapter.beat = 'road';
    expect(canLeaveInn()).toBe(true);
    // 放行后出门通道 (0, 6.8)~(0, 7.6) 畅通；两侧墙照常挡人
    for (const z of [6.3, 6.8, 7.4]) {
      const r = R(0, z);
      expect(Math.hypot(r.x, r.z - z)).toBeLessThan(0.05);
    }
    // 模拟玩家在屋里往两侧墙走（中心坐标 x=±5.6 逼近墙内面 ±5.72），会被挡在 ±5.38（墙内面±玩家半径）
    expect(R(5.6, 0).x).toBeCloseTo(5.38, 2);
    expect(R(-5.6, 0).x).toBeCloseTo(-5.38, 2);
    expect(R(3.5, -4.5).z).toBeCloseTo(-4.33, 2); // 北墙裸墙内面 -4.67 + 半径 0.34
    expect(R(0, -4.5).z).toBeCloseTo(-4.28, 2); // x=0 处有 ROOM 内门模型碰撞（z=-4.62 前沿 + 半径 0.34）
    // 南门两侧段仍在 z=6.15 挡人，门洞 x=0 可过
    expect(R(3.0, 6.15).z).toBeLessThan(5.98);
    const doorPass = R(0, 6.15);
    expect(Math.hypot(doorPass.x, doorPass.z - 6.15)).toBeLessThan(0.05);
  });

  it('半山居外观与院门全部在 yudao 玩家可达边界（z≤43）之外，过渡装饰无浮空无巨型碰撞', async () => {
    const { buildApproachGeometry, APPROACH_OBSTACLES } = await import('../maps/yudao/buildApproach');
    const { resolvePlayerObstacles: R } = await import('../maps/yudao/obstacles');
    const { HALF } = await import('../maps/yudao/heightfield');
    const limit = HALF - 5;
    expect(limit).toBe(43);
    const geo = buildApproachGeometry();
    const arr = geo.solid.attributes.position.array;
    let exteriorVerts = 0;
    for (let i = 0; i < arr.length; i += 3) {
      expect(Number.isFinite(arr[i + 1])).toBe(true);
      if (arr[i + 2] > limit + 1.4) {
        exteriorVerts += 1;
        expect(arr[i + 2], `外观顶点越界 z=${arr[i + 2]}`).toBeGreaterThan(limit + 1.4);
      }
    }
    expect(exteriorVerts).toBeGreaterThan(500);

    // 石灯笼碰撞盒：盒心必被推出（可见实体挡人，不是空气也不是无碰撞纸片）
    for (const b of APPROACH_OBSTACLES) {
      const r = R(b.x, b.z);
      expect(Math.hypot(r.x - b.x, r.z - b.z)).toBeGreaterThan(0.4);
    }
  });

  it('yudao.land.south 落点安全、不回弹木牌、远离怪物；过渡小路多车道畅通约 20 米后才接敌', async () => {
    const { roadCenterX, CREEK_BED, HALF } = await import('../maps/yudao/heightfield');
    const { resolvePlayerObstacles: R } = await import('../maps/yudao/obstacles');
    const { roadMonsters } = await import('../maps/yudao/spawns');

    const land = LINKS.yudao.land.south;
    expect(land).toBeTruthy();
    expect(Math.abs(land.z)).toBeLessThan(HALF - 5);
    for (const g of LINKS.yudao.leave) {
      expect(gateInside(g.kind, g.x, g.z, g.halfW, g.halfD, land.x, land.z), `落点压在去 ${g.to} 的木牌`).toBe(false);
    }
    const r0 = R(land.x, land.z);
    expect(Math.hypot(r0.x - land.x, r0.z - land.z)).toBeLessThan(0.05);
    expect(CREEK_BED.clear(land.x, land.z)).toBeGreaterThan(1);

    const pack = roadMonsters();
    const minMonsterDist = Math.min(...pack.map((m) => Math.hypot(m.x - land.x, m.z - land.z)));
    expect(minMonsterDist, '出门落点离最近的怪太近').toBeGreaterThan(24);

    // 沿山道多车道从落点往北模拟走到 z=17.5（约 20m 过渡段）不被地形装饰封死
    for (const lane of [-1.5, -0.8, 0, 0.8, 1.5]) {
      let x = land.x + lane;
      let z = land.z;
      for (let i = 0; i < 400 && z > 17.5; i++) {
        z -= 0.1;
        const targetX = roadCenterX(z) + lane * 0.6;
        x += (targetX - x) * 0.15;
        const r = R(x, z);
        x = r.x;
      }
      expect(z, `车道 ${lane} 未能走完过渡段`).toBeLessThanOrEqual(17.5);
    }
    // 第一只苔缠在 (-1.4, 8.2)、仇恨半径 7：玩家走到 z≈15.5 才进仇恨圈
    const first = pack.reduce((a, b) => (b.z > a.z ? b : a));
    expect(land.z - first.z).toBeGreaterThan(24);
    expect(first.z + 7).toBeLessThan(16.5);
  });

  it('leaveInn 改落南口 land.south，仍能正常进门前山道', async () => {
    const { resetStory } = await import('../story/storyStore');
    const { chapter, leaveInn } = await import('../story/chapter1');
    const { getMapId, takePlaceRequest } = await import('../maps/registry');
    resetStory();
    chapter.started = true;
    chapter.where = 'banshan';
    chapter.beat = 'road';
    chapter.fork = 'together';
    await leaveInn();
    expect(getMapId()).toBe('yudao');
    expect(takePlaceRequest()).toBe('south');
    expect(takePlaceRequest()).toBe(false);
  });

  it('剧本脚本校验零错误：失踪统一十天口径、动机与残魂交代齐备、第一章 inn/road 无禁词、marks 全命中', async () => {
    const { checkScript } = await import('../story/script');
    expect(checkScript()).toEqual([]);

    const { default: ch1 } = await import('../story/lines/ch1.json');
    const { default: ch2 } = await import('../story/lines/ch2.json');
    const { CAST } = await import('../story/cast');

    const by1 = new Map(ch1.lines.map((l) => [l.id, l]));
    expect(by1.get('inn-sister-1').text).toContain('十天');
    expect(by1.get('inn-sister-2b').text).toContain('十天');
    expect(by1.get('inn-sister-ask-temple-2').text).toContain('十天');
    expect(by1.get('inn-sister-2e1').text).toContain('五日');
    expect(ch2.lines.find((l) => l.id === 'qin-1f').text).toContain('十来天');
    const wan = CAST.find((c) => c.id === 'wanning');
    expect(wan.lines.some((l) => l.text.includes('十天'))).toBe(true);

    for (const l of [...ch1.lines, ...ch2.lines]) {
      for (const s of ['三天之前', '去了三天', '三天未归', '三天没消息']) {
        expect(l.text.includes(s), `${l.id} 残留旧口径 ${s}`).toBe(false);
      }
      for (const m of l.marks || []) expect(l.text).toContain(m.text);
    }

    // 两条出门链都把怪物来历与五十年旧雾/残影交代清楚，并接到战斗教学句
    const walk = (start) => {
      const out = [];
      let cur = start;
      while (cur && by1.has(cur) && !out.includes(cur)) {
        out.push(cur);
        cur = by1.get(cur).next;
      }
      return out;
    };
    const tChain = walk('road-together-0');
    const aChain = walk('road-alone-0');
    expect(tChain).toContain('road-together-5');
    expect(aChain).toContain('road-alone-3');
    const tText = tChain.map((id) => by1.get(id).text).join('');
    const aText = aChain.map((id) => by1.get(id).text).join('');
    expect(tText).toContain('五十年');
    expect(tText).toContain('雨绊魂');
    expect(aText).toContain('五十年');

    // 第一章设定不透支铁律：inn/road 场不出现后续真相名词
    const forbidden = ['献祭', '旧约', '守门', '来城', '不见村', '青芜', '山神'];
    for (const l of ch1.lines) {
      if (l.scene !== 'inn' && l.scene !== 'road') continue;
      for (const w of forbidden) expect(l.text.includes(w), `${l.id} 剧透禁词 ${w}`).toBe(false);
    }
  });
});

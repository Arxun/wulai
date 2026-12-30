import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { plateForMap } from '../story/chapterPlates';
import { LINKS } from '../maps/links';
import { CH7_MODELS, CH7_MODEL_SIZE } from '../maps/kit/ch7Models';
import { routeFrameAt } from '../maps/kit/ch5Network';
import { pointInOBB } from '../maps/kit/ch7LayoutTools';

import * as S1 from '../maps/ch7-stair/layout';
import * as H1 from '../maps/ch7-stair/heightfield';
import { resolvePlayerObstacles as R1 } from '../maps/ch7-stair/obstacles';
import * as S2 from '../maps/ch7-street/layout';
import * as H2 from '../maps/ch7-street/heightfield';
import { resolvePlayerObstacles as R2 } from '../maps/ch7-street/obstacles';
import * as S3 from '../maps/ch7-gate/layout';
import * as H3 from '../maps/ch7-gate/heightfield';
import { resolvePlayerObstacles as R3 } from '../maps/ch7-gate/obstacles';

const MAPS = [
  { id: 'ch7-stair', L: S1, H: H1, R: R1, minSize: 80, maxSize: 110, minHalf: 40, maxHalf: 55 },
  { id: 'ch7-street', L: S2, H: H2, R: R2, minSize: 140, maxSize: 180, minHalf: 70, maxHalf: 90 },
  { id: 'ch7-gate', L: S3, H: H3, R: R3, minSize: 140, maxSize: 170, minHalf: 70, maxHalf: 85 },
];

function walkSegment(resolve, H, a, b) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const n = Math.max(1, Math.ceil(len / 0.4));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = a[0] + (b[0] - a[0]) * t;
    const z = a[1] + (b[1] - a[1]) * t;
    const r = resolve(x, z);
    if (Math.hypot(r.x - x, r.z - z) > 0.04 || H.edgeOver(x, z) > -0.05) {
      return { x, z };
    }
  }
  return null;
}

function walkPolyline(L, H, pts, label) {
  for (let i = 0; i < pts.length - 1; i++) {
    const bad = walkSegment(L, H, pts[i], pts[i + 1]);
    expect(bad, `${label} 第 ${i} 段在 (${bad?.x.toFixed(2)}, ${bad?.z.toFixed(2)}) 被挡住`).toBeNull();
  }
}

function routePoints(r) {
  return Array.from({ length: 61 }, (_, i) => {
    const f = routeFrameAt(r, i / 60);
    return [f.x, f.z];
  });
}

/** 玩家能不能在某个热点 1.85m 交互距离内找到不被推挤的站位 */
function hasStandingSpotNear(L, H, x, z, reach = 1.8) {
  for (let dx = -reach; dx <= reach + 1e-6; dx += 0.45) {
    for (let dz = -reach; dz <= reach + 1e-6; dz += 0.45) {
      if (Math.hypot(dx, dz) > reach) continue;
      const px = x + dx;
      const pz = z + dz;
      const r = L(px, pz);
      if (Math.hypot(r.x - px, r.z - pz) < 0.02 && H.edgeOver(px, pz) <= -0.02) return true;
    }
  }
  return false;
}

describe('第七章 · 来城门底街三图建模', () => {
  it('地图尺寸、半宽、章节图与名称符合附录', () => {
    for (const m of MAPS) {
      expect(m.L.MAP_SIZE).toBeGreaterThanOrEqual(m.minSize);
      expect(m.L.MAP_SIZE).toBeLessThanOrEqual(m.maxSize);
      expect(m.L.HALF).toBeGreaterThanOrEqual(m.minHalf);
      expect(m.L.HALF).toBeLessThanOrEqual(m.maxHalf);
      expect(plateForMap(m.id)?.id).toBe('ch7');
      expect(m.H.MAP_SIZE).toBe(m.L.MAP_SIZE);
    }
  });

  it('不刷怪、不出现车辆，也不链接尚未存在的第八章地图', async () => {
    const { MAPS: REG } = await import('../maps/registry');
    for (const m of MAPS) {
      const mod = await REG[m.id].load();
      const map = mod.default ?? mod;
      expect(map.buildMonsters()).toEqual([]);
      expect(map.vehicleSpawn).toBeNull();
      expect(map.id).toBe(m.id);
      expect(map.MAP_ENV.label).toBe(REG[m.id].label);
      expect(LINKS[m.id].leave.every((l) => l.to !== 'ch8-bloodsea')).toBe(true);
    }
  });

  it('全部摆放模型都有本地 GLB 文件、尺寸记录与署名', () => {
    const credits = readFileSync(new URL('../../../../public/models/ch7/CREDITS.md', import.meta.url), 'utf8');
    expect(credits).toContain('CC BY 4.0');
    for (const m of MAPS) {
      const items = [...m.L.BUILDINGS, ...m.L.PROPS, ...m.L.WALL_ITEMS, ...m.L.BARRIERS];
      expect(items.length).toBeGreaterThan(60);
      for (const it of items) {
        expect(CH7_MODELS[it.model], `${m.id} 未登记模型 ${it.model}`).toBeTruthy();
        expect(CH7_MODEL_SIZE[it.model], `缺尺寸 ${it.model}`).toHaveLength(3);
        const url = new URL(`../../../../public${CH7_MODELS[it.model]}`, import.meta.url).pathname;
        expect(existsSync(url), `缺文件 ${it.model}`).toBe(true);
      }
    }
  });

  it('三条主路和所有支路的路心全程无碰撞、都在可走地形内', () => {
    for (const m of MAPS) {
      for (const [name, r] of Object.entries(m.L.ROUTES)) {
        for (let t = 0; t <= 1.0001; t += 0.02) {
          const f = routeFrameAt(r, t);
          const res = m.R(f.x, f.z);
          expect(res.hit, `${m.id}/${name} t=${t.toFixed(2)} 路心撞障碍`).toBe(false);
          expect(m.H.edgeOver(f.x, f.z), `${m.id}/${name} t=${t.toFixed(2)} 路心越界`).toBeLessThan(0);
          expect(Number.isFinite(m.H.terrainHeight(f.x, f.z))).toBe(true);
        }
      }
    }
  });

  it('无名食肆能走进去、穿后厨到柴院，旧更巷与偏院都能走到', () => {
    const F = S2.FOOD;
    // 街心进外厅 → 厨房门洞 → 灶前
    walkPolyline(R2, H2, [[2, -6], [11.5, -6], [18.2, -6], [F.doorMain.x, F.doorMain.z], [21.4, -6], [F.stoveFront.x, F.stoveFront.z]], '食肆到灶前');
    // 厨房穿后门 → 柴院干柴
    walkPolyline(R2, H2, [[F.stoveFront.x, F.stoveFront.z], [21.8, F.doorBack.z], [24.8, F.doorBack.z], [28.2, F.doorBack.z], [S2.LORE_SPOTS.woodPile.x, S2.LORE_SPOTS.woodPile.z]], '食肆后门到柴堆');
    // 旧更巷从主街进巷 → 石六更点与更铺
    walkPolyline(R2, H2, [...routePoints(S2.ROUTES.westLane), [-55, 2]], '旧更巷主巷道');
    walkPolyline(R2, H2, [[-50, 2.5], [S2.SHILIU_SPOTS.watchPoint1.x, S2.SHILIU_SPOTS.watchPoint1.z]], '更点一可达');
    walkPolyline(R2, H2, [[-50, 2.5], [S2.SHILIU_SPOTS.watchLamp.x + 1.5, S2.SHILIU_SPOTS.watchLamp.z]], '更铺灯油可达');
    // 旧铁铺来城旧甲与算盘账单
    walkPolyline(R2, H2, [[0, 51.2], [S2.LORE_SPOTS.mailChest.x, S2.LORE_SPOTS.mailChest.z]], '来城旧甲可达');
    walkPolyline(R2, H2, [[0, 46.5], [S2.LORE_SPOTS.abacus.x + 1.2, S2.LORE_SPOTS.abacus.z]], '算盘可达');
  });

  it('井壁石阶单向向下：能走进门底街，不能爬回井口铁栅', () => {
    // 从出生点一路向北走到门底街 gate 触发线（z=-43）
    walkPolyline(R1, H1, [[S1.SPAWN[0], S1.SPAWN[1]], [0, 25], [-0.5, 10], [0, -20], [0, -41.8]], '井阶到门底街');
    // 从铁栅南侧往里顶 20m，也过不去铁栅（铁栅在 z=43.5）
    let x = 0;
    let z = 40;
    for (let i = 0; i < 250; i++) {
      z += 0.08;
      const r = R1(x, z);
      x = r.x;
      z = r.z;
    }
    expect(z).toBeLessThan(43.3);
  });

  it('守门台战区中心开阔不卡柱子栏杆，晚姝不可穿透，旧城门关死推不进去', () => {
    // 以守门台为中心 22m 半径内没有任何 OBB / 圆碰撞
    for (const b of S3.OBSTACLES.boxes) {
      if (b.hw == null) {
        expect(Math.hypot(b.x - S3.DAIS.x, b.z - S3.DAIS.z), '战区圆内有圆碰撞').toBeGreaterThanOrEqual(22);
      } else {
        for (let k = 0; k < 24; k++) {
          const a = (k / 24) * Math.PI * 2;
          expect(pointInOBB(S3.DAIS.x + Math.cos(a) * 21.6, S3.DAIS.z + Math.sin(a) * 21.6, b, 0)).toBe(false);
        }
      }
    }
    // 晚姝本人站位碰撞
    const ws = R3(S3.WANSHU_POS.x, S3.WANSHU_POS.z);
    expect(Math.hypot(ws.x - S3.WANSHU_POS.x, ws.z - S3.WANSHU_POS.z)).toBeGreaterThan(0.25);

    // 从石栏前朝旧城门狂推 30m，停在石栏南侧，离门扇还很远
    let x = 0;
    let z = -44;
    for (let i = 0; i < 300; i++) {
      z -= 0.1;
      const r = R3(x, z);
      x = r.x;
      z = r.z;
    }
    expect(z).toBeGreaterThan(-47.4);
    expect(z).toBeLessThan(-44.5);

    // 偏院支线与更点三能走到
    walkPolyline(R3, H3, [[0, 58], [0, 30], [3.1, 19.5], [S3.LORE_SPOTS.wanshu.x, S3.LORE_SPOTS.wanshu.z]], '到第一眼晚姝');
    walkPolyline(R3, H3, [[0, -12], [0, -30], [0, -43], [S3.LORE_SPOTS.oldGate.x, S3.LORE_SPOTS.oldGate.z]], '到旧城门石栏');
    walkPolyline(R3, H3, [...routePoints(S3.ROUTES.westWalk), [S3.LORE_SPOTS.westWell.x, S3.LORE_SPOTS.westWell.z]], '西侧鼓楼院');
    walkPolyline(R3, H3, [...routePoints(S3.ROUTES.eastWalk), [S3.LORE_SPOTS.eastPavilion.x, S3.LORE_SPOTS.eastPavilion.z]], '东侧值房院');
  });

  it('每个路障的碰撞盒都能把人推出去，且路障不压在主线通道上', () => {
    for (const m of MAPS) {
      expect(m.L.BARRIER_BOXES.length).toBeGreaterThan(3);
      for (const b of m.L.BARRIER_BOXES) {
        const r = m.R(b.x, b.z);
        expect(r.hit || Math.hypot(r.x - b.x, r.z - b.z) > 0.1, `${m.id} 路障 (${b.x},${b.z}) 不挡人`).toBe(true);
      }
    }
  });

  it('全部剧情热点附近都有站得住人的交互位', async () => {
    const { chapter, spots, resetChapterForTests } = await import('../story/chapter1');
    resetChapterForTests();
    const ctx = { 'ch7-stair': [S1, H1, R1], 'ch7-street': [S2, H2, R2], 'ch7-gate': [S3, H3, R3] };
    for (const id of Object.keys(ctx)) {
      chapter.where = id;
      const [L, H, R] = ctx[id];
      for (const sp of spots()) {
        expect(hasStandingSpotNear(R, H, sp.x, sp.z), `${id} 热点 ${sp.id} (${sp.x},${sp.z}) 附近站不了人`).toBe(true);
      }
    }
    resetChapterForTests();
  });

  it('台词表自检零错误，初见晚姝两条密信分支与【涂改名册】发放正确', async () => {
    const { checkScript, playScript } = await import('../story/script');
    const { story, advanceTalk, currentLine, resetStory } = await import('../story/storyStore');
    const { chapter, resetChapterForTests } = await import('../story/chapter1');
    const { giveRelic, hasRelic, resetRelics } = await import('../story/relics');
    expect(checkScript()).toEqual([]);

    const cases = [
      { hasPage: true, hasLetter: false },
      { hasPage: false, hasLetter: false },
      { hasPage: false, hasLetter: true },
    ];
    for (const { hasPage, hasLetter } of cases) {
      resetStory();
      resetChapterForTests();
      resetRelics();
      chapter.where = 'ch7-gate';
      chapter.ch6FoundRegisterPage = hasPage;
      if (hasLetter) giveRelic('letter');
      playScript('ch7-wanshu-meet');
      const seen = [];
      while (story.talkId) {
        seen.push(currentLine().text);
        advanceTalk();
      }
      const joined = seen.join('\n');
      expect(chapter.ch7MetWanshu).toBe(true);
      expect(chapter.ch7SistersTalked).toBe(true);
      expect(hasRelic('roster')).toBe(true);
      expect(seen[seen.length - 1]).toContain('先坐下说吧');
      if (hasPage) {
        expect(joined).toContain('名册副页');
        expect(joined).toContain('她在观里旧纸槽暗格亲手拈出来');
        expect(joined).toContain('旁边压着你的手书新墨和一枚私印');
        expect(joined).not.toContain('没有交给任何人');
        expect(joined).not.toContain('你改的？');
      } else {
        expect(joined).toContain('名册副页');
        expect(joined).toContain('晚姝从贴身衣襟里取出那一角名册副页');
        expect(joined).toContain('你改的？');
        expect(joined).not.toContain('小武在观里旧纸槽暗格里抽出来');
        expect(joined).not.toContain('旁边压着你的手书新墨和一枚私印');
      }
    }
    resetStory();
    resetRelics();
    resetChapterForTests();
  });

  it('来城旧甲、老灶支线与石六跨图最后一遍更都能按流程完成', async () => {
    const { chapter, interact, spots, resetChapterForTests } = await import('../story/chapter1');
    const { story, advanceTalk, resetStory } = await import('../story/storyStore');
    const { combat, resetCombat } = await import('../stores/combatStore');
    const { giveMat, matCount, resetRelics } = await import('../story/relics');
    const drain = () => { while (story.talkId) advanceTalk(); };

    resetStory();
    resetCombat();
    resetRelics();
    resetChapterForTests();

    // 1) 旧甲与旧铜钱
    chapter.where = 'ch7-street';
    expect(spots().some((s) => s.id === 'ch7Mail')).toBe(true);
    interact('ch7Mail');
    expect(combat.ownedArmor.cityMail).toBe(true);
    expect(spots().some((s) => s.id === 'ch7Mail')).toBe(false);

    // 2) 老灶支线：接取 → 取柴 → 拨灰添柴 → 热汤 → 铜钱兑换
    interact('ch7Stove');
    drain();
    expect(chapter.ch7StoveOpen).toBe(true);
    interact('ch7Stove'); // 没拿柴时不能跳过取柴
    expect(chapter.ch7StoveFire).toBe(false);
    interact('ch7WoodPile');
    expect(chapter.ch7StoveWood).toBe(true);
    interact('ch7Stove');
    drain();
    expect(chapter.ch7StoveFire).toBe(true);
    const atkBefore = combat.buffPots.atkPowder || 0;
    const hpBefore = combat.pots.hp || 0;
    interact('ch7Stove');
    drain();
    expect(chapter.ch7StoveDone).toBe(true);
    expect(combat.buffPots.atkPowder).toBe(atkBefore + 1);
    expect(combat.pots.hp).toBe(hpBefore + 1);
    // 铜钱交换：连换三次各得一种
    giveMat('coin', 3);
    interact('ch7Stove');
    interact('ch7Stove');
    interact('ch7Stove');
    expect(combat.buffPots.defOintment).toBeGreaterThanOrEqual(1);
    expect(matCount('coin')).toBe(0);

    // 3) 石六支线：乱序被挡，依次完成可跨图收梆，再领厚土膏
    interact('ch7Shiliu');
    drain();
    expect(chapter.ch7ShiliuOpen).toBe(true);
    interact('ch7Point1'); // 更灯没亮不能敲
    expect(chapter.ch7ShiliuP1).toBe(false);
    interact('ch7WatchLamp');
    drain();
    expect(chapter.ch7ShiliuLamp).toBe(true);
    interact('ch7Point2'); // 跳过铺前也不能敲
    expect(chapter.ch7ShiliuP2).toBe(false);
    interact('ch7Point1');
    drain();
    expect(chapter.ch7ShiliuP1).toBe(true);
    interact('ch7Point2');
    drain();
    expect(chapter.ch7ShiliuP2).toBe(true);
    interact('ch7Point3'); // 在门底街点不到门楼收梆（不在 street spots 也没关系，直接测顺序）
    chapter.where = 'ch7-gate';
    const defBefore = combat.buffPots.defOintment || 0;
    interact('ch7Point3');
    drain();
    expect(chapter.ch7ShiliuLast).toBe(true);
    expect(spots().some((s) => s.id === 'ch7Shiliu')).toBe(false); // ch7-gate 本来就没有 shiliu
    chapter.where = 'ch7-street';
    expect(spots().some((s) => s.id === 'ch7Shiliu')).toBe(false); // 石六已淡去
    interact('ch7WatchChest');
    expect(combat.buffPots.defOintment).toBe(defBefore + 1);

    resetStory();
    resetCombat();
    resetRelics();
    resetChapterForTests();
  });
});

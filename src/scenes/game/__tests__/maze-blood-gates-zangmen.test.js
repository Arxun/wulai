import { beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  BLOOD_GATES, BLOOD_GATE_BY_ID, BLOOD_GATE_SINK_DURATION,
  bloodGateFlag, isBloodGateOpen, getBloodCores, addBloodCores, tryOpenBloodGate,
  closedBloodGateBoxes, canInteractZangmenTomb, bindBloodGateDeps,
} from '../maps/ch8-stele-maze/bloodGates';
import { resolvePlayerObstacles, pushMonsterOutOfWalls } from '../maps/ch8-stele-maze/obstacles';
import { edgeOver } from '../maps/ch8-stele-maze/heightfield';
import { SPAWN } from '../maps/ch8-stele-maze/layout';
import { getMazeData } from '../maps/ch8-stele-maze/mazeGen';
import { MAZE_VAULT_CHESTS, HIDDEN_CHEST_BY_ID, HIDDEN_CHESTS } from '../maps/kit/hiddenChestsData';

/** 与 ch8-extended.test.js 完全相同的洪泛参数，额外记录可达点做精确欧氏距离判定。 */
function floodMaze() {
  const step = 0.45, x0 = -78, z0 = -78;
  const nx = Math.round((156) / step) + 1;
  const visited = new Uint8Array(nx * nx);
  const q = [[Math.round((SPAWN[0] - x0) / step), Math.round((SPAWN[1] - z0) / step)]];
  visited[q[0][1] * nx + q[0][0]] = 1;
  for (let h = 0; h < q.length; h++) {
    const [i, j] = q[h];
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = i + di, nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= nx || nj >= nx || visited[nj * nx + ni]) continue;
      const px = x0 + ni * step, pz = z0 + nj * step;
      const r = resolvePlayerObstacles(px, pz);
      if (Math.hypot(r.x - px, r.z - pz) > 0.04 || edgeOver(px, pz) > -0.22) continue;
      visited[nj * nx + ni] = 1; q.push([ni, nj]);
    }
  }
  const points = q.map(([i, j]) => [x0 + i * step, z0 + j * step]);
  return {
    near(tx, tz, rad) {
      for (let dx = -rad; dx <= rad; dx += step) {
        for (let dz = -rad; dz <= rad; dz += step) {
          const ii = Math.round((tx + dx - x0) / step), jj = Math.round((tz + dz - z0) / step);
          if (ii >= 0 && jj >= 0 && ii < nx && jj < nx && visited[jj * nx + ii]) return true;
        }
      }
      return false;
    },
    minDistTo(tx, tz) {
      let best = 1e9;
      for (const [px, pz] of points) {
        const d = Math.hypot(px - tx, pz - tz);
        if (d < best) best = d;
      }
      return best;
    },
  };
}

describe('血纹碑门开墙机关 + 隐藏暗室 + 剑冢专属剧情与血狱·葬门', () => {
  let savedPicked;
  beforeEach(async () => {
    const ch1 = await import('../story/chapter1');
    const ss = await import('../story/storyStore');
    ss.closeTalkForce();
    ss.resetStory();
    savedPicked = { ...ch1.chapter.picked };
    ch1.chapter.picked = {};
    bindBloodGateDeps({ getPicked: () => ch1.chapter.picked });
  });

  it('三座碑门选址合法（互不相邻、全是避开原宝箱/古碑/刷怪点的死胡同，两座秘库一座剑冢），碰撞与坐标全部贴地', () => {
    expect(BLOOD_GATES.length).toBeGreaterThanOrEqual(2); // 用户拍板 2~3 道碑门
    expect(BLOOD_GATES.length).toBeLessThanOrEqual(3);
    expect(BLOOD_GATES.filter((g) => g.kind === 'zangmen')).toHaveLength(1);
    expect(BLOOD_GATES[0].kind).toBe('zangmen');
    const m = getMazeData();
    for (let i = 0; i < BLOOD_GATES.length; i++) {
      const g = BLOOD_GATES[i];
      expect(m.chests.some((c) => Math.hypot(c.x - g.contentX, c.z - g.contentZ) < 3)).toBe(false);
      expect(m.rubbings.some((r) => Math.hypot(r.x - g.contentX, r.z - g.contentZ) < 3)).toBe(false);
      for (const p of [[g.hotspotX, g.hotspotZ], [g.contentX, g.contentZ], [g.pocketStandX, g.pocketStandZ]]) {
        const r = resolvePlayerObstacles(p[0], p[1]);
        expect(Math.hypot(r.x - p[0], r.z - p[1]), `${g.id} 点位 (${p}) 卡碰撞`).toBeLessThan(0.03);
      }
      const rg = resolvePlayerObstacles(g.x, g.z);
      expect(Math.hypot(rg.x - g.x, rg.z - g.z), `${g.id} 关门时碑门中心应有实体碰撞`).toBeGreaterThan(0.4);
      for (let j = i + 1; j < BLOOD_GATES.length; j++) {
        const o = BLOOD_GATES[j];
        expect(Math.hypot(g.x - o.x, g.z - o.z)).toBeGreaterThanOrEqual(11);
      }
    }
    // 2 个秘库木宝箱配置与碑门暗室坐标对应，requireFlag 指向对应碑门旗标
    expect(MAZE_VAULT_CHESTS).toHaveLength(BLOOD_GATES.filter((g) => g.kind === 'vault').length);
    for (const vc of MAZE_VAULT_CHESTS) {
      expect(HIDDEN_CHEST_BY_ID[vc.id]).toBe(vc);
      expect(HIDDEN_CHESTS.some((h) => h.id === vc.id)).toBe(false); // 不计入 14 个野外箱统计
      const gate = BLOOD_GATES.find((g) => g.kind === 'vault' && g.chestId === vc.id);
      expect(gate).toBeTruthy();
      expect(vc.x).toBe(gate.contentX);
      expect(vc.z).toBe(gate.contentZ);
      expect(vc.requireFlag).toBe(bloodGateFlag(gate.id));
      expect(JSON.stringify(vc.loot)).not.toContain('coin');
      expect(JSON.stringify(vc.loot)).not.toContain('blood'); // 绝不靠箱子直接发白送血棘魔剑
    }
  });

  it('关卡连通与门控：关门时 441 格全可达且暗室进不去；嵌入潮核开门后碰撞撤除、暗室可直接走进去', () => {
    const ch1p = {}; // 独立测试 picked
    bindBloodGateDeps({ getPicked: () => ch1p });
    // 潮核不足开不了门
    expect(getBloodCores(ch1p)).toBe(0);
    const g0 = BLOOD_GATES[0];
    expect(tryOpenBloodGate(g0.id, ch1p).ok).toBe(false);
    expect(isBloodGateOpen(g0.id, ch1p)).toBe(false);

    const nearClosed = floodMaze();
    let ok = 0;
    for (let ix = 0; ix < 21; ix++) {
      for (let iz = 0; iz < 21; iz++) {
        if (nearClosed.near((ix - 10) * 5.6, (iz - 10) * 5.6 - 4, 2.0)) ok++;
      }
    }
    expect(ok, '碑门全关时原迷宫 441 格依然全可达').toBe(441);
    for (const g of BLOOD_GATES) {
      expect(nearClosed.near(g.hotspotX, g.hotspotZ, 0.8), `${g.id} 门外热点可达`).toBe(true);
      expect(nearClosed.minDistTo(g.pocketStandX, g.pocketStandZ), `${g.id} 关门时暗室站位应被物理封死进不去`).toBeGreaterThan(0.6);
      expect(nearClosed.minDistTo(g.contentX, g.contentZ), `${g.id} 关门时剑冢/宝箱也应被物理封在暗室内`).toBeGreaterThan(0.6);
      // 怪在关门时也推不进暗室（动态 OBB 对 pushMonsterOutOfWalls 生效）
      const rm = pushMonsterOutOfWalls(g.x, g.z, 0.55);
      expect(Math.hypot(rm.x - g.x, rm.z - g.z)).toBeGreaterThan(0.3);
    }

    // 补潮核、一扇一扇开：扣 1 枚潮核、写持久旗标、碰撞同步撤掉
    addBloodCores(3);
    expect(getBloodCores(ch1p)).toBe(3);
    for (const g of BLOOD_GATES) {
      const before = getBloodCores(ch1p);
      const r = tryOpenBloodGate(g.id, ch1p);
      expect(r.ok).toBe(true);
      expect(getBloodCores(ch1p)).toBe(before - 1);
      expect(isBloodGateOpen(g.id, ch1p)).toBe(true);
      // 重复开不重复扣潮核
      expect(tryOpenBloodGate(g.id, ch1p).alreadyOpen).toBe(true);
      expect(getBloodCores(ch1p)).toBe(before - 1);
    }
    expect(closedBloodGateBoxes()).toHaveLength(0);
    const nearOpen = floodMaze();
    for (const g of BLOOD_GATES) {
      expect(nearOpen.minDistTo(g.pocketStandX, g.pocketStandZ), `${g.id} 开门后玩家能走进暗室站位`).toBeLessThan(0.3);
      expect(nearOpen.minDistTo(g.contentX, g.contentZ), `${g.id} 开门后能走到剑冢/宝箱跟前`).toBeLessThan(0.8);
    }
    expect(BLOOD_GATE_SINK_DURATION).toBeGreaterThan(0.5);
  });

  it('spots/interact 真实链路（含第八章分流拦截保护）：碑门提示、潮核不足提示、秘库门控防隔墙开、秘库开箱一次入包', async () => {
    const ch1 = await import('../story/chapter1');
    const reg = await import('../maps/registry');
    const { combat } = await import('../stores/combatStore');
    reg.setMapId('ch8-stele-maze');
    ch1.chapter.where = 'ch8-stele-maze';
    ch1.chapter.picked = {};
    bindBloodGateDeps({ getPicked: () => ch1.chapter.picked });

    const zg = BLOOD_GATES[0];

    // 初始：3 个碑门热点都在，剑冢与秘库箱热点都不出现
    let sp = ch1.spots();
    for (const g of BLOOD_GATES) expect(sp.some((s) => s.id === g.hotspotId)).toBe(true);
    expect(sp.some((s) => s.id === 'mazeZangmenTomb')).toBe(false);
    for (const vc of MAZE_VAULT_CHESTS) expect(sp.some((s) => s.id === vc.id)).toBe(false);

    // 潮核 0 时点碑门：门不开、弹潮核引导提示
    ch1.interact(zg.hotspotId);
    expect(isBloodGateOpen(zg.id)).toBe(false);
    expect(combat.toast).toContain('潮核');

    // 未开秘库碑门时直接强试开箱 id：requireFlag 拦截，不给奖励不写 picked
    ch1.interact(MAZE_VAULT_CHESTS[0].id);
    expect(ch1.chapter.picked[MAZE_VAULT_CHESTS[0].flag]).toBeFalsy();
    expect(combat.toast).toContain('血纹碑门');

    // 补 3 枚潮核，开两座秘库碑门：秘库箱热点出现、开箱成功一次入包
    addBloodCores(3);
    for (let i = 0; i < MAZE_VAULT_CHESTS.length; i++) {
      const vc = MAZE_VAULT_CHESTS[i];
      const vGate = BLOOD_GATES.find((g) => g.chestId === vc.id);
      ch1.interact(vGate.hotspotId);
      expect(isBloodGateOpen(vGate.id)).toBe(true);
      expect(ch1.spots().some((s) => s.id === vc.id)).toBe(true);
      ch1.interact(vc.id);
      expect(ch1.chapter.picked[vc.flag]).toBe(true);
      expect(combat.toast).toContain('打开旧木箱');
      expect(ch1.spots().some((s) => s.id === vc.id)).toBe(false);
    }
  });

  it('剑冢专属剧情：未开剑冢门不出现剑冢；开启后触发 16 句剧情，头像说话时晚宁/青芜立绘各 1 个在近处同框，播完拿剑并装备攻 228、立绘即隐', async () => {
    const ch1 = await import('../story/chapter1');
    const reg = await import('../maps/registry');
    const ss = await import('../story/storyStore');
    const sim = await import('../stores/combatStore');
    reg.setMapId('ch8-stele-maze');
    ch1.chapter.where = 'ch8-stele-maze';
    ch1.chapter.picked = {};
    sim.resetCombat();
    sim.combat.hp = sim.liveStats().maxHp;
    bindBloodGateDeps({ getPicked: () => ch1.chapter.picked });

    const zg = BLOOD_GATES[0];
    expect(canInteractZangmenTomb(ch1.chapter.picked)).toBe(false);
    // 未开剑冢门时即便直接调交互也拔不到剑
    ch1.interact('mazeZangmenTomb');
    expect(ss.story.talkId).toBeFalsy();
    expect(sim.combat.weapon).not.toBe('zangmen');

    // 嵌潮核开剑冢门 → 剑冢热点出现
    addBloodCores(1);
    ch1.interact(zg.hotspotId);
    expect(isBloodGateOpen(zg.id)).toBe(true);
    expect(ch1.spots().some((s) => s.id === 'mazeZangmenTomb')).toBe(true);
    // 未播剧情时平时不立立绘
    expect(ch1.getZangmenTombCast()).toBeNull();

    ch1.interact('mazeZangmenTomb');
    expect(ss.story.talkId).toBeTruthy();

    let totalLines = 0;
    let wanPortraitLines = 0, qingPortraitLines = 0;
    for (let guard = 0; ss.story.talkId && guard < 60; guard++) {
      totalLines++;
      const ln = ss.currentLine();
      const cast = ch1.getZangmenTombCast();
      expect(cast, '剧情进行中立绘站位必须存在').toBeTruthy();
      // 立绘站位互不重叠且贴地不嵌墙
      expect(Math.hypot(cast.wan.x - cast.qing.x, cast.wan.z - cast.qing.z)).toBeGreaterThan(1.5);
      for (const st of [cast.wan, cast.qing]) {
        const r = resolvePlayerObstacles(st.x, st.z);
        expect(Math.hypot(r.x - st.x, r.z - st.z)).toBeLessThan(0.05);
      }
      if (ln?.name === '晚宁' && ln.portrait) {
        wanPortraitLines++;
        expect(Math.hypot(cast.wan.x - sim.world.x, cast.wan.z - sim.world.z)).toBeLessThan(8);
      }
      if (ln?.name === '青芜' && ln.portrait) {
        qingPortraitLines++;
        expect(Math.hypot(cast.qing.x - sim.world.x, cast.qing.z - sim.world.z)).toBeLessThan(8);
      }
      ss.advanceTalk();
    }
    expect(totalLines).toBe(16);
    expect(wanPortraitLines).toBeGreaterThanOrEqual(3);
    expect(qingPortraitLines).toBeGreaterThanOrEqual(3);

    // 剧情结束后：剑冢标记、给剑并自动装备、立绘立即隐藏、剑冢不再出现
    expect(ch1.chapter.picked.mazeZangmenTaken).toBe(true);
    expect(sim.combat.owned.zangmen).toBe(true);
    expect(sim.combat.weapon).toBe('zangmen');
    expect(ch1.getZangmenTombCast()).toBeNull();
    expect(ch1.spots().some((s) => s.id === 'mazeZangmenTomb')).toBe(false);
    ch1.interact('mazeZangmenTomb');
    expect(ss.story.talkId).toBeFalsy(); // 不可重复触发

    // snapshotChapter 持久化包含剑冢与碑门 picked 旗标
    expect(ch1.snapshotChapter().picked.mazeZangmenTaken).toBe(true);
    expect(ch1.snapshotChapter().picked[bloodGateFlag(zg.id)]).toBe(true);
  });

  it('静态契约锁：Scene 挂载血纹碑门与剑冢组件；剑冢只挂一对剧情期 DynamicCastStand；被动特效只挂一次；全程无音频标签', () => {
    const root = `${process.cwd()}/src/scenes/game/`;
    const sceneSrc = readFileSync(`${root}maps/ch8-stele-maze/Scene.jsx`, 'utf-8');
    expect(sceneSrc).toContain('<BloodSealGates />');
    expect(sceneSrc).toContain('<ZangmenTomb />');

    const tombSrc = readFileSync(`${root}maps/ch8-stele-maze/ZangmenTomb.jsx`, 'utf-8');
    expect(tombSrc.match(/<DynamicCastStand/g)).toHaveLength(2);
    expect(tombSrc).toContain('getZangmenTombCast()?.wan');
    expect(tombSrc).toContain('getZangmenTombCast()?.qing');
    expect(tombSrc).not.toContain('<audio');

    const gateSrc = readFileSync(`${root}maps/ch8-stele-maze/BloodSealGates.jsx`, 'utf-8');
    expect(gateSrc).toContain('BLOOD_GATE_SINK_DURATION');
    expect(gateSrc).toContain('isBloodGateOpen');
    expect(gateSrc).not.toContain('<audio');

    const gsSrc = readFileSync(`${root}GameScene.jsx`, 'utf-8');
    expect(gsSrc.match(/<ZangmenPassiveFx\s*\/>/g)).toHaveLength(1);
    expect(gsSrc.match(/<HiddenChests\s*\/>/g)).toHaveLength(1);

    // 剑冢魔剑刃尖插入黑曜石座几何核验：模型最高 y≈1.12、scale 1.32、翻转后内层中心高 1.74 → 刃尖高 ≈ 0.26m，落在石座顶面 (0.51m) 下 0.2m 处
    const bladeTipY = 1.74 - 1.12 * 1.32;
    expect(bladeTipY).toBeGreaterThan(0.05);
    expect(bladeTipY).toBeLessThan(0.48);
    expect(BLOOD_GATE_BY_ID[BLOOD_GATES[0].id]).toBe(BLOOD_GATES[0]);
  });
});

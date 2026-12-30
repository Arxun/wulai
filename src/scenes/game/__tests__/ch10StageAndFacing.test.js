import { describe, expect, it } from 'vitest';
import { buildRouteGroups, buildOpeningGroups } from '../story/chapter10Data';
import { GATE_OBSTACLES, WELL_OBSTACLES, CH10_MODELS, CH10_MODEL_SIZE, ch10BridgeDeckY, ch10StageGroundY } from '../maps/ch10SceneData';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { LINKS } from '../maps/links';
import { enterMap } from '../maps/registry';
import { yawFacingAway } from '../maps/place';
import { world } from '../stores/combatStore';
import * as m10 from '../story/chapter10';

function overlapCircle(obs, x, z) {
  return obs.circles.filter((c) => Math.hypot(x - c.x, z - c.z) < c.r + 0.15);
}

describe('第十章新场景：模型、碰撞、落点与小武朝向契约', () => {
  it('所有模型文件落盘且尺寸表齐全', () => {
    for (const [key, rel] of Object.entries(CH10_MODELS)) {
      expect(CH10_MODEL_SIZE[key], key).toBeTruthy();
      expect(existsSync(join(process.cwd(), 'public', rel)), rel).toBe(true);
    }
  });

  it('四路线全部 NPC 剧情站位都不压建筑/古碑/石灯碰撞圆；引魂桥站位踩在真实桥面上', () => {
    for (const route of ['ending1', 'ending2', 'ending3', 'ending4']) {
      const groups = [...buildOpeningGroups({ choiceVia: 'chosen', earringHeld: true }), ...buildRouteGroups(route, { choiceVia: 'chosen', earringHeld: true })];
      let curMap = 'ch10-gate';
      for (const g of groups) {
        if (g.map) curMap = g.map;
        if (g.phaseAfter?.fx?.pos) {
          // phaseAfter 只换位置
        }
        const posList = [g.fx?.pos, g.phaseAfter?.fx?.pos].filter(Boolean);
        for (const pos of posList) {
          for (const [role, arr] of Object.entries(pos)) {
      if (!Array.isArray(arr)) continue; // pos 为 null 表示该角色本步离场隐藏
            const targetMap = arr[2] || curMap;
            const obs = targetMap === 'ch10-well' ? WELL_OBSTACLES : GATE_OBSTACLES;
            const [x, z] = arr;
            const hits = overlapCircle(obs, x, z);
            expect(hits, `${route}/${g.cp} ${role}(${x},${z}) 压碰撞圆`).toEqual([]);
            // 引魂桥上的晚宁高度与桥面一致
            if (targetMap === 'ch10-gate' && z < -20.5 && Math.abs(x - 2) < 2.6) {
              const gy = ch10StageGroundY(x, z, () => -3.2);
              expect(gy).toBeCloseTo(ch10BridgeDeckY(z), 5);
            }
          }
        }
      }
    }
  });

  it('两图落点 land 与切镜门牌 leave 不被碰撞推开，且在图内', async () => {
    for (const id of ['ch10-gate', 'ch10-well']) {
      const map = await enterMap(id);
      for (const [pname, land] of Object.entries(LINKS[id].land)) {
        const r = map.resolvePlayerObstacles(land.x, land.z);
        expect(Math.hypot(r.x - land.x, r.z - land.z), `${id}.${pname} 落点被碰撞推开`).toBeLessThan(0.03);
        expect(Math.abs(land.x)).toBeLessThan(map.HALF);
        expect(Math.abs(land.z)).toBeLessThan(map.HALF);
      }
      for (const leave of LINKS[id].leave) {
        const r = map.resolvePlayerObstacles(leave.x, leave.z);
        expect(Math.hypot(r.x - leave.x, r.z - leave.z), `${id} leave 被推开`).toBeLessThan(0.03);
      }
    }
  });

  it('land.yaw 是镜头方位角：小武身体朝向（yawFacingAway）面向主舞台而非背对', () => {
    // opening: camYaw=0 → body yaw=PI → forward=(0,-1) 面北望向魔门/古桥
    const open = LINKS['ch10-gate'].land.opening;
    const yaw = yawFacingAway(open.yaw);
    expect(Math.sin(yaw)).toBeCloseTo(0, 5);
    expect(Math.cos(yaw)).toBeCloseTo(-1, 5); // -Z 北，不是朝南背对！
    // well: 同样面北看向祖井 (0,-4)
    const well = LINKS['ch10-well'].land.well;
    const wy = yawFacingAway(well.yaw);
    const dx = 0 - well.x, dz = -4 - well.z;
    const len = Math.hypot(dx, dz);
    expect(Math.sin(wy) * (dx / len) + Math.cos(wy) * (dz / len)).toBeGreaterThan(0.95);
  });

  it('poseCh10Player 与 jumpCh10QaCp：小武朝向对准说话人，跳组直接到位并同步立绘目标', async () => {
    await enterMap('ch10-gate');
    m10.resetCh10Session();
    m10.poseCh10Player(0, -5, 2, -12, { movePos: true, snapCam: true });
    const want = Math.atan2(2 - 0, -12 - (-5));
    expect(Math.atan2(Math.sin(world.yaw - want), Math.cos(world.yaw - want))).toBeCloseTo(0, 3);
    // camYaw 与身体朝向相差 PI（镜头在身后）
    expect(Math.abs(Math.sin(world.camYaw - world.yaw))).toBeLessThan(1e-3);
    expect(Math.cos(world.camYaw - world.yaw)).toBeCloseTo(-1, 3);

    expect(m10.jumpCh10QaCp('e1_2b', 'ending1')).toBe(true);
    expect(m10.ch10State.activeStep?.cp).toBe('e1_2b');
    m10.jumpCh10QaCp('e3_4', 'ending3');
    expect(m10.ch10State.activeStep?.cp).toBe('e3_4');
    // 小武应面向晚宁横剑位置附近而非背对
    const wn = { x: 1.6, z: -14 };
    const s = { x: world.x, z: world.z };
    const bodyToWanning = Math.sin(world.yaw) * (wn.x - s.x) + Math.cos(world.yaw) * (wn.z - s.z);
    expect(bodyToWanning).toBeGreaterThan(0);
  });

  it('读档/跳组舞台历史重放：直接跳到撕裂后或结局后段时，金锁、裂隙、血潮、青芜透明度均恢复到该阶段正确状态', async () => {
    const { ch10Rt } = await import('../story/ch10RuntimeData');
    await enterMap('ch10-gate');
    m10.resetCh10Session();
    expect(m10.jumpCh10QaCp('e3_5', 'ending3')).toBe(true);
    expect(ch10Rt.sealChains).toBe(ch10Rt.sealChainsTarget);
    expect(ch10Rt.sealChains).toBeLessThan(0.5);
    expect(ch10Rt.gateRift).toBe(ch10Rt.gateRiftTarget);
    expect(ch10Rt.gateRift).toBeGreaterThan(0.7);
    expect(ch10Rt.bloodTideY).toBeGreaterThan(-1.5);

    m10.jumpCh10QaCp('e1_3', 'ending1');
    expect(ch10Rt.qingwuTargetOpacity).toBe(0);
    expect(ch10Rt.qingwuOpacity).toBe(0);

    expect(ch10BridgeDeckY(-20.5)).toBeCloseTo(0, 3);
    expect(ch10BridgeDeckY(-32.2)).toBeCloseTo(-0.55, 3);
    const midZ = (-20.5 + -32.2) * 0.5;
    expect(ch10BridgeDeckY(midZ)).toBeCloseTo(0.245, 2); // 拱顶 = 基线 -0.275 + 拱高 0.52 = 0.245m，高于栏口 0
  });
});

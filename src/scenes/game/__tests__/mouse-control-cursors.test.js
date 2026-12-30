import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  LIGHT_CLICK_SLOP,
  cancelMouseAuto,
  classifySpotCursor,
  createMouseAutoState,
  isMonsterAliveTarget,
  monsterAttackRange,
  pickGroundPickupOnRay,
  startLootApproach,
  startMonsterChase,
  startSpotApproach,
  startSupplyApproach,
  stepMouseAuto,
  worldDirToCameraInput,
} from '../hero/mouseAutoControl';
import { MONSTER_KINDS } from '../monsters/kinds';
import { WORLD_EXTRA_NPCS } from '../maps/worldExtraNpcData';
import { CH5_PORTRAIT_ASSETS } from '../maps/ch5NpcData';

function baseCtx(overrides = {}) {
  return {
    px: 0,
    pz: 0,
    camYaw: 0,
    mapId: 'map-a',
    dt: 0.05,
    keyboardActive: false,
    menuOrTalkBlocked: false,
    hardBlocked: false,
    swingBusy: false,
    monsterPack: [],
    lootList: [],
    findSpot: () => null,
    isSupplyPicked: () => false,
    ...overrides,
  };
}

/** 按 Player 帧循环的 want = fwd*iy + right*ix 把返回的相机系 (ix,iy) 还原成世界方向并积分位移 */
function integrateMove(pos, r, camYaw, dt) {
  const s = Math.sin(camYaw), c = Math.cos(camYaw);
  const wx = -s * r.iy + c * r.ix;
  const wz = -c * r.iy - s * r.ix;
  const len = Math.hypot(wx, wz);
  if (len > 1e-5) {
    pos.x += (wx / len) * 6 * dt; // 模拟 6m/s 移动
    pos.z += (wz / len) * 6 * dt;
  }
}

describe('PC 红剑/对话气泡/小手光标分类与点击寻路、移动端轻点操作契约', () => {
  it('光标分类：可对话 NPC 为 talk（对话气泡），宝箱/草药/门牌绝不误判为 talk（统一 hand 小手）', () => {
    const extraId = WORLD_EXTRA_NPCS[0].spotId;
    expect(classifySpotCursor({ id: extraId, label: WORLD_EXTRA_NPCS[0].label })).toBe('talk');
    for (const k of Object.keys(CH5_PORTRAIT_ASSETS)) {
      expect(classifySpotCursor({ id: k, label: k })).toBe('talk');
    }
    for (const id of ['wanning', 'zhou', 'xie', 'qingwu', 'ch6Luchen', 'ch7Wanshu']) {
      expect(classifySpotCursor({ id, label: '某人' })).toBe('talk');
    }
    expect(classifySpotCursor({ id: 'custom', label: '巡院师兄（问观里规矩）' })).toBe('talk');
    expect(classifySpotCursor({ id: 'custom2', label: '内院茶寮老道' })).toBe('talk');

    // 宝箱 / 门牌 / 药材 / 路标必须是 hand（小手），不能变成对话气泡
    expect(classifySpotCursor({ id: 'eastChest', label: '宝箱' })).toBe('hand');
    expect(classifySpotCursor({ id: 'msChest_ch6-outer_1', label: '路边补给箱' })).toBe('hand');
    expect(classifySpotCursor({ id: 'backInn', label: '回半山居' })).toBe('hand');
    expect(classifySpotCursor({ id: 'toEast', label: '往山道东' })).toBe('hand');
    expect(classifySpotCursor({ id: 'plantain', label: '车前草' })).toBe('hand');
    expect(classifySpotCursor({ id: 'roadPine', label: '松针' })).toBe('hand');
    expect(classifySpotCursor({ id: 'stele', label: '断碑' })).toBe('hand');
  });

  it('世界方向转相机系输入公式正确（闭环积分能真实走近怪物进入出刀圈）', () => {
    // camYaw = 0 时镜头朝 -Z 看，右方是 +X
    const fwd = worldDirToCameraInput(0, -10, 0);
    expect(fwd.y).toBeCloseTo(1, 5);
    expect(fwd.x).toBeCloseTo(0, 5);
    const right = worldDirToCameraInput(10, 0, 0);
    expect(right.x).toBeCloseTo(1, 5);
    expect(right.y).toBeCloseTo(0, 5);

    const kind = Object.keys(MONSTER_KINDS)[0];
    const m = { kind, x: 12, z: -16, hp: 80, dead: false };
    const auto = createMouseAutoState();
    startMonsterChase(auto, m, 'map-a');
    expect(isMonsterAliveTarget(m, [m])).toBe(true);

    const pos = { x: 0, z: 0 };
    let attackCount = 0;
    let sawApproachInput = false;
    for (let i = 0; i < 120; i++) {
      const r = stepMouseAuto(auto, baseCtx({ px: pos.x, pz: pos.z, camYaw: 0, dt: 0.05, monsterPack: [m] }));
      if (r.ix !== 0 || r.iy !== 0) sawApproachInput = true;
      integrateMove(pos, r, 0, 0.05);
      if (r.attack) {
        attackCount++;
        expect(r.faceYaw).toBeCloseTo(Math.atan2(m.x - pos.x, m.z - pos.z), 1);
      }
    }
    expect(sawApproachInput).toBe(true); // 远处先跑近，不是原地空挥
    expect(attackCount).toBeGreaterThan(5); // 进入攻击圈后连续普攻
    expect(Math.hypot(pos.x - m.x, pos.z - m.z)).toBeLessThanOrEqual(monsterAttackRange(m) + 0.4);

    // 怪死后自动取消目标
    m.dead = true;
    const rAfter = stepMouseAuto(auto, baseCtx({ px: pos.x, pz: pos.z, monsterPack: [m] }));
    expect(rAfter.cancel).toBe(true);
    expect(auto.target).toBe(null);
  });

  it('键盘/摇杆走位、跳跃闪避、打开菜单对话、切图都会立刻打断自动追击', () => {
    const kind = Object.keys(MONSTER_KINDS)[0];
    for (const patch of [
      { keyboardActive: true },
      { menuOrTalkBlocked: true },
      { mapId: 'other-map' },
    ]) {
      const m = { kind, x: 15, z: 0, hp: 50, dead: false };
      const auto = createMouseAutoState();
      startMonsterChase(auto, m, 'map-a');
      const r = stepMouseAuto(auto, baseCtx({ ...patch, monsterPack: [m] }));
      expect(r.cancel).toBe(true);
      expect(r.ix).toBe(0);
      expect(r.iy).toBe(0);
      expect(auto.target).toBe(null);
    }
  });

  it('攻击硬直时原地停手但不丢追击目标，硬直结束后继续追', () => {
    const kind = Object.keys(MONSTER_KINDS)[0];
    const m = { kind, x: 12, z: 0, hp: 50, dead: false };
    const auto = createMouseAutoState();
    startMonsterChase(auto, m, 'map-a');
    const r1 = stepMouseAuto(auto, baseCtx({ hardBlocked: true, monsterPack: [m] }));
    expect(r1.attack).toBe(false);
    expect(r1.ix).toBe(0);
    expect(auto.target).not.toBe(null);
    const r2 = stepMouseAuto(auto, baseCtx({ hardBlocked: false, monsterPack: [m] }));
    expect(r2.ix !== 0 || r2.iy !== 0).toBe(true); // 继续追
  });

  it('点远处宝箱/NPC：自动朝目标走去，进入交互距离触发 interactSpotId（不再只提示走近一点）', () => {
    const spot = { id: 'chest-1', label: '宝箱', x: 20, z: 0, reach: 2.4 };
    const findSpot = (id) => (id === 'chest-1' ? spot : null);
    const auto = createMouseAutoState();
    startSpotApproach(auto, 'chest-1', 'map-a');

    const far = stepMouseAuto(auto, baseCtx({ px: 0, pz: 0, findSpot }));
    expect(far.interactSpotId).toBe(null);
    expect(far.ix).toBeGreaterThan(0.9); // camYaw=0 时 +X 对应 ix>0 向右前方走

    // 走到热点自身 reach（2.4m）附近：px=18 时距离 2.0m ≤ 2.4m 触发交互；px=17 时距离 3.0m 还在走近
    const stillFar = stepMouseAuto(auto, baseCtx({ px: 17.0, pz: 0, findSpot }));
    expect(stillFar.interactSpotId).toBe(null);
    const near = stepMouseAuto(auto, baseCtx({ px: 18.0, pz: 0, findSpot }));
    expect(near.interactSpotId).toBe('chest-1');
    expect(auto.target).toBe(null); // 交互完成即结束自动移动，开完箱子站定

    // 热点已消失（比如已开掉的宝箱）自动取消不报错
    const auto2 = createMouseAutoState();
    startSpotApproach(auto2, 'gone-chest', 'map-a');
    expect(stepMouseAuto(auto2, baseCtx({ findSpot: () => null })).cancel).toBe(true);
  });

  it('点地面掉落物与补给药：自动走近，被原系统自动拾取后立即停下', () => {
    const drop = { uid: 77, id: 'hp', x: 8, z: 0 };
    let bagLoot = [drop];
    const auto = createMouseAutoState();
    startLootApproach(auto, drop, 'map-a');
    const rFar = stepMouseAuto(auto, baseCtx({ px: 0, pz: 0, lootList: bagLoot }));
    expect(rFar.ix).toBeGreaterThan(0.9);

    // 模拟走进 1.6m 后游戏原有 tryPickup 把它从 loot 移除
    bagLoot = [];
    const rPicked = stepMouseAuto(auto, baseCtx({ px: 6.8, pz: 0, lootList: bagLoot }));
    expect(rPicked.cancel).toBe(true);
    expect(auto.target).toBe(null);

    // 补给药：用 uid 无关的 flag 拾取状态判断，且 groundYAt 高度参数生效
    const supply = { flag: 'msG_1', item: 'hp', x: 6, z: 0 };
    let picked = false;
    const auto2 = createMouseAutoState();
    startSupplyApproach(auto2, supply, 'map-a');
    expect(stepMouseAuto(auto2, baseCtx({ px: 0, pz: 0, isSupplyPicked: () => picked })).ix).toBeGreaterThan(0.9);
    picked = true;
    expect(stepMouseAuto(auto2, baseCtx({ px: 4.6, pz: 0, isSupplyPicked: () => picked })).cancel).toBe(true);
  });

  it('卡墙 1.5 秒或超时 25 秒自动放弃自动移动（不会一直顶墙鬼畜）', () => {
    const spot = { id: 'far-spot', x: 40, z: 0, reach: 2.4 };
    const auto = createMouseAutoState();
    startSpotApproach(auto, 'far-spot', 'map-a');
    let cancelled = false;
    let toast = null;
    for (let i = 0; i < 60; i++) {
      // 玩家位置始终不动（模拟卡在墙后原地顶）
      const r = stepMouseAuto(auto, baseCtx({ px: 0, pz: 0, dt: 0.1, findSpot: () => spot }));
      if (r.cancel) { cancelled = true; toast = r.toast; break; }
    }
    expect(cancelled).toBe(true);
    expect(toast).toBeTruthy();
    expect(auto.target).toBe(null);
  });

  it('射线拾取地面掉落与补给药：只拾取射线附近且在镜头前方的物品，后方/偏离不拾取', () => {
    const lootList = [{ uid: 1, id: 'hp', x: 0, z: -10 }];
    const supplyList = [{ flag: 'g1', item: 'mp', x: 4, z: -10 }];
    const groundY = () => 0;
    // 射线朝 -Z 稍微向下倾
    const d = (() => {
      const vx = 0, vy = 0.35 - 2, vz = -10;
      const l = Math.hypot(vx, vy, vz);
      return { x: vx / l, y: vy / l, z: vz / l };
    })();
    const hitLoot = pickGroundPickupOnRay(0, 2, 0, d.x, d.y, d.z, lootList, supplyList, groundY);
    expect(hitLoot?.kind).toBe('loot');
    expect(hitLoot?.item.uid).toBe(1);

    // 偏离很大的射线不命中
    expect(pickGroundPickupOnRay(30, 2, 0, 0, 0, -1, lootList, supplyList, groundY)).toBe(null);
    // 背后的物品不命中
    expect(pickGroundPickupOnRay(0, 2, -20, 0, 0, -1, lootList, [], groundY)).toBe(null);
  });

  it('源码与样式契约：三类光标常态生效（不再退成手指），左键点空地不普攻不移动，支持触屏轻点', () => {
    const css = fs.readFileSync('src/App.css', 'utf8');
    expect(css).toContain('canvas.talk-cursor');
    expect(css).toContain('canvas.hotspot-cursor');
    expect(css).toContain('canvas.sword-cursor');
    // 红剑常态与按住都用 SVG url，不再用 pointer 顶替
    expect(css).toMatch(/canvas\.sword-cursor,\s*\.frame\.wide canvas\.sword-cursor:active\s*\{\s*cursor:\s*url\("data:image\/svg\+xml/);
    expect(css).toMatch(/canvas\.talk-cursor,\s*\.frame\.wide canvas\.talk-cursor:active\s*\{\s*cursor:\s*url\("data:image\/svg\+xml/);

    const pl = fs.readFileSync('src/scenes/game/hero/Player.jsx', 'utf8');
    // 左键点空地不再 keys.press('MouseLeft') 空挥
    expect(pl).not.toContain("keys.press?.(normalizeKeyCode('MouseLeft'))");
    // 按下点在怪身上不直接 performLightAttack 并 return（改为轻点才追击，按住可拖镜头）
    expect(pl).not.toContain('指到怪时左键改走普攻');
    // 三类 class 同步切换
    expect(pl).toContain("el.classList.toggle('talk-cursor', kind === 'talk');");
    expect(pl).toContain("el.classList.toggle('sword-cursor', kind === 'sword');");
    expect(pl).toContain("el.classList.toggle('hotspot-cursor', kind === 'hand');");
    // 支持触屏（不限制只 mouse 才设目标）与 pointercancel 取消手势不误触
    expect(pl).toContain("el.addEventListener('pointercancel', loseDrag);");
    expect(pl).toContain('classifySpotCursor(hs)');
    // 锁定环放在玩家根 group 外面（世界坐标独立定位）
    expect(pl.indexOf('ref={lockRingRef}')).toBeLessThan(pl.indexOf('ref={group}>'));

    // 习得技能提示必须在 GameHud 旋转容器内用 absolute 定位（禁止 portal 到 body，否则手机横屏不跟着旋转）
    const toastSrc = fs.readFileSync('src/scenes/game/ui/SkillLearnToast.jsx', 'utf8');
    expect(toastSrc).not.toContain('createPortal');
    expect(toastSrc).not.toContain('createPortal(');
    expect(toastSrc).not.toContain('appendChild(');
    const toastCss = fs.readFileSync('src/scenes/game/ui/skillLearnToast.css', 'utf8');
    expect(toastCss).toMatch(/\.skill-learn-banner\s*\{\s*position:\s*absolute/);
    expect(toastCss).not.toContain('position: fixed');

    expect(LIGHT_CLICK_SLOP).toBe(8);
    const auto = createMouseAutoState();
    cancelMouseAuto(auto);
    expect(auto.target).toBe(null);
  });
});

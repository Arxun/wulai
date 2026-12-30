import { describe, expect, it } from 'vitest';
import { Raycaster, Vector3 } from 'three';
import { WEAPONS, WEAPON_ORDER, grantWeapon, equipWeapon, combat, resetCombat } from '../stores/combatStore';
import { makeWeaponMesh } from '../equipment/weaponModels';
import { WEAPON_DEFS } from '../equipment/weaponDefs';
import { createZangmenPassive, ZANGMEN_PASSIVE } from '../equipment/zangmenPassive';

describe('终极魔剑「血狱·葬门」（攻 228 + 血煞狂潮被动）', () => {
  it('登记为攻 228、名称与图标齐备；WEAPON_ORDER 仍保持原 6 把（铁铺封顶血剑与 6 剪影测试不破）', () => {
    expect(WEAPONS.zangmen).toBeTruthy();
    expect(WEAPONS.zangmen.name).toBe('血狱·葬门');
    expect(WEAPONS.zangmen.atk).toBe(228);
    expect(WEAPONS.zangmen.atk).toBeGreaterThan(WEAPONS.blood.atk);
    expect(WEAPON_ORDER).toEqual(['wood', 'iron', 'frost', 'ember', 'storm', 'blood']);
    expect(WEAPON_DEFS.zangmen).toBeTruthy();

    resetCombat();
    grantWeapon('zangmen');
    expect(combat.owned.zangmen).toBe(true);
    expect(equipWeapon('zangmen')).toBe(true);
    expect(combat.weapon).toBe('zangmen');
    resetCombat();
  });

  it('3D 模型符合游戏单网格模型契约（面数 <700、不透明顶点色、握点射线双槽位命中、轮廓与血剑不同）', () => {
    const mesh = makeWeaponMesh('zangmen');
    try {
      const { geometry, material } = mesh;
      const { position, normal, color } = geometry.attributes;
      expect(mesh.name).toBe('Weapon_zangmen');
      expect(geometry.groups).toHaveLength(0);
      expect(position.count / 3).toBeLessThan(700);
      expect(normal.count).toBe(position.count);
      expect(color.count).toBe(position.count);
      expect([position, normal, color].every(({ array }) => array.every(Number.isFinite))).toBe(true);
      expect(material.vertexColors).toBe(true);
      expect(material.transparent).toBe(false);
      expect(mesh.castShadow).toBe(true);

      geometry.computeBoundingBox();
      expect(geometry.boundingBox.min.y).toBeLessThan(-0.1);
      expect(geometry.boundingBox.max.y).toBeGreaterThan(0.8);
      for (const y of [0, WEAPON_DEFS.zangmen.offHand[1]]) {
        const ray = new Raycaster(new Vector3(0.1, y, 0), new Vector3(-1, 0, 0));
        const hit = ray.intersectObject(mesh)[0];
        expect(hit, `y=${y} 未命中握柄`).toBeTruthy();
        expect(hit.point.x).toBeGreaterThan(0.016);
        expect(hit.point.x).toBeLessThan(0.023);
      }
    } finally {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    // 未知 id 仍回退木杖（不把 __proto__ 当设计名）
    const a = makeWeaponMesh('wood').geometry;
    const b = makeWeaponMesh('__proto__').geometry;
    a.computeBoundingBox(); b.computeBoundingBox();
    expect(a.boundingBox.max.y).toBeCloseTo(b.boundingBox.max.y, 5);
  });

  it('血煞狂潮·连击叠层：每层 +6% 最多 5 层，同一刀横扫多目标只叠 1 层，4 秒断档清零', () => {
    const p = createZangmenPassive();
    let r = p.boostMainDamage(100, 10.0); // 第 1 刀 1 层
    expect(r.stacks).toBe(1);
    expect(r.dmg).toBe(106);
    // 同一刀 0.05s 后扫到第二个怪：不叠新层
    r = p.boostMainDamage(100, 10.05);
    expect(r.stacks).toBe(1);
    expect(r.dmg).toBe(106);
    // 下一刀（隔 0.5s）叠到 5 层
    let t = 10.5;
    for (let k = 2; k <= 5; k++) { r = p.boostMainDamage(100, t); t += 0.5; }
    expect(r.stacks).toBe(5);
    expect(r.dmg).toBe(130);
    // 第 6 刀不突破 5 层
    r = p.boostMainDamage(100, t + 0.5);
    expect(r.stacks).toBe(5);
    expect(r.dmg).toBe(130);
    expect(p.getStacks(t + 0.5)).toBe(5);
    // 断档 4 秒：getStacks 返回 0，下一刀回到 1 层
    expect(p.getStacks(t + 0.5 + 4.1)).toBe(0);
    r = p.boostMainDamage(100, t + 0.5 + 4.2);
    expect(r.stacks).toBe(1);
    expect(r.dmg).toBe(106);
  });

  it('血煞狂潮·吸血：按实际伤害 3% 回血，单次挥砍总回血不超过最大生命 3.5% 且不超过血条缺口', () => {
    const p = createZangmenPassive();
    p.boostMainDamage(100, 1);
    let r = p.settleHit({ target: { x: 0, z: 0 }, dealtDmg: 1000, crit: false, nowSec: 1, currentHp: 500, maxHp: 1000 });
    // 3% of 1000 = 30，但本次挥砍上限是 35、且血条缺口只有 500 → 回 30
    expect(r.heal).toBe(30);
    // 同一次挥砍窗口内再扫中 5 只各 1000 伤害：每只理论 30，但本刀累计上限 35（已回 30，只剩 5 额度）
    let total = r.heal;
    for (let k = 0; k < 5; k++) {
      const s = p.settleHit({ target: { x: 0, z: 0 }, dealtDmg: 1000, crit: false, nowSec: 1.05, currentHp: 500, maxHp: 1000 });
      total += s.heal;
    }
    expect(total).toBeLessThanOrEqual(maxHpCap(ZANGMEN_PASSIVE.maxHealPerSwingRatio, 1000));
    expect(total).toBe(35);
    // 满血不溢出
    p.boostMainDamage(100, 5);
    r = p.settleHit({ target: { x: 0, z: 0 }, dealtDmg: 500, crit: false, nowSec: 5, currentHp: 1000, maxHp: 1000 });
    expect(r.heal).toBe(0);
  });

  it('血煞狂潮·暴击爆血刺：暴击引爆周围 3.6m 敌人（主目标不重复吃溅射、死怪跳过、尊重 hpLock），每次挥砍最多爆一次', () => {
    const p = createZangmenPassive();
    p.boostMainDamage(200, 2.0);
    const main = { x: 0, z: 0, hp: 500, y: 0 };
    const near1 = { x: 2, z: 0, hp: 500, y: 0 };
    const nearLock = { x: -2, z: 0, hp: 100, hpLock: 90, y: 0 };
    const farAway = { x: 9, z: 0, hp: 500, y: 0 };
    const dead = { x: 1, z: 1, hp: 0, dead: true, y: 0 };
    const pack = [main, near1, nearLock, farAway, dead];
    const r1 = p.settleHit({ target: main, candidates: pack, dealtDmg: 200, crit: true, nowSec: 2.0, currentHp: 800, maxHp: 1000 });
    expect(r1.burstPos).toBeTruthy();
    expect(r1.splashes).toContainEqual({ target: near1, dmg: 110 }); // 200 * 0.55
    expect(r1.splashes.find((s) => s.target === nearLock)?.dmg).toBe(10); // 100 -> hpLock 90，只扣 10
    expect(r1.splashes.some((s) => s.target === farAway || s.target === dead || s.target === main)).toBe(false);
    expect(r1.heal).toBe(6); // 200 * 3% = 6

    // 同一刀横扫又暴击了第二个主目标：不重复引爆第二波血刺
    const other = { x: 1.5, z: 0, hp: 500, y: 0 };
    p.boostMainDamage(200, 2.05);
    const r2 = p.settleHit({ target: other, candidates: pack, dealtDmg: 200, crit: true, nowSec: 2.05, currentHp: 806, maxHp: 1000 });
    expect(r2.burstPos).toBeNull();
    expect(r2.splashes).toHaveLength(0);
    // drainBursts 取走一次后清空
    expect(p.drainBursts()).toHaveLength(1);
    expect(p.drainBursts()).toHaveLength(0);
  });
});

function maxHpCap(r, maxHp) { return maxHp * r; }

describe('用户新拍板：直接进背包 + 墙后不放大人物 + 遮罩透明度 20%', () => {
  it('正式版契约：开局绝不免费送葬门（已移除 ZangmenBagDrop），新档无葬门、初始武器不变，只走第八章剑冢认主正常获取', async () => {
    const { readFileSync } = await import('node:fs');
    const gs = readFileSync(`${process.cwd()}/src/scenes/game/GameScene.jsx`, 'utf-8');
    expect(gs).not.toContain('ZangmenBagDrop');
    expect(gs).not.toContain('owned.zangmen = true');
    expect(gs).not.toContain('zangmenBagEquipOnce');
    resetCombat();
    expect(combat.owned.zangmen).toBeFalsy();
    expect(combat.weapon).not.toBe('zangmen');
    // 正常获取渠道仍接在第八章剑冢交互上（完整 15 句认主流程由 zzfixCoreRuntime / maze-blood-gates-zangmen 行为测试锁定）
    const ch1 = readFileSync(`${process.cwd()}/src/scenes/game/story/chapter1.js`, 'utf-8');
    expect(ch1).toContain("grantWeapon('zangmen')");
  });

  it('墙后透视遮罩透明程度锁为 20%（只透 20% 点阵像素、不再全挖穿），保留缓存键与几何纯函数契约', async () => {
    const { readFileSync } = await import('node:fs');
    const { SIGHT_CUT_TRANSPARENCY } = await import('../hero/sightCutout');
    expect(SIGHT_CUT_TRANSPARENCY).toBe(0.2);
    const sc = readFileSync(`${process.cwd()}/src/scenes/game/hero/sightCutout.js`, 'utf-8');
    expect(sc).toContain('scFade * 0.2');
    expect(sc).toContain('wulai-sight-cut-v1');
    expect(sc).not.toContain('scGrain < scFade)'); // 旧的 100% 挖穿条件已替换
  });

  it('残碑迷宫内相机不被碑墙拉镜推近（杜绝人物忽大忽小），人物网格缩放恒为 1，其它地图防穿墙保留', async () => {
    const { readFileSync } = await import('node:fs');
    const p = readFileSync(`${process.cwd()}/src/scenes/game/hero/Player.jsx`, 'utf-8');
    expect(p).toContain("getMapId() === 'ch8-stele-maze'");
    expect(p).toContain('!isSteleMazeCam && camObbs.length');
    expect(p).toContain('cameraSegmentSafeT'); // 其它地图仍保留防穿墙函数
    expect(p).toContain('cameraObstacles()');
    expect(p).toContain('group.current.scale.setScalar(1)'); // 人物模型本身从不缩放放大
    // 背包里也能看到 3D 预览发光特效组件
    const wjsx = readFileSync(`${process.cwd()}/src/scenes/game/equipment/weapons.jsx`, 'utf-8');
    expect(wjsx).toContain('zangmen: ZangmenSwordFX');
  });
});

describe('上场骨骼小武武器特效引擎中的血狱·葬门档位全面压过血棘魔剑', () => {
  it('weaponPreviewFx 的 zangmen 预设火星数、光强、半径/亮度全面高于 blood，且 pool 灯只申请 1 盏', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync(`${process.cwd()}/src/scenes/lowpoly/weaponPreviewFx.js`, 'utf-8');
    expect(src).toContain('zangmen:');
    // 预设数值直比（正则读取表里两行数值字段）
    const pickNum = (id, key) => {
      const block = src.slice(src.indexOf(`  ${id}: {`), src.indexOf('},', src.indexOf(`  ${id}: {`)));
      const m = new RegExp(`${key}: ([\\d.]+)`).exec(block);
      return m ? Number(m[1]) : NaN;
    };
    expect(pickNum('zangmen', 'count')).toBeGreaterThan(pickNum('blood', 'count'));
    expect(pickNum('zangmen', 'power')).toBeGreaterThan(pickNum('blood', 'power'));
    expect(pickNum('zangmen', 'radius')).toBeGreaterThan(pickNum('blood', 'radius'));
    expect(pickNum('zangmen', 'linger')).toBeGreaterThan(pickNum('blood', 'linger'));

    // 实际驱动一批次与池光验证可用且只占 1 盏灯
    const { makeWeaponPreviewFx: makeFx } = await import('../../lowpoly/weaponPreviewFx');
    const { resetFxLights, pickFxLights } = await import('../fx/fxLightStore');
    resetFxLights();
    const fx = makeFx('test-zangmen-boss');
    const { Object3D, PerspectiveCamera } = await import('three');
    const prop = new Object3D();
    const camera = new PerspectiveCamera();
    camera.position.set(0, 2, 4);
    camera.updateMatrixWorld();
    fx.equip('zangmen', prop);
    fx.update(0.016, camera, -1);
    const motes = fx.root.getObjectByName('PreviewWeaponMotes');
    expect(fx.root.visible).toBe(true);
    expect(motes.count).toBeGreaterThan(36); // 多于 blood 的 36
    expect(pickFxLights(0, 0, 0)).toHaveLength(1);
    // 挥砍扫击阶段触发爆发火星 + 冲击环，仍在缓冲容量内不越界
    fx.update(0.03, camera, 0.05);
    fx.update(0.03, camera, 0.45);
    fx.update(0.03, camera, 0.5);
    const lines = fx.root.getObjectByName('PreviewWeaponFilaments');
    expect(lines.geometry.drawRange.count).toBeLessThanOrEqual(lines.geometry.attributes.position.count);
    fx.dispose();
    resetFxLights();
  });
});

describe('血狱·葬门刀光 Catmull-Rom 平滑曲线细分', () => {
  it('Catmull-Rom 精确穿过采样端点，并将尖折角的法向跳变磨圆（相邻弦夹角小于原始 90° 硬折角）', async () => {
    const { catmullRomScalar } = await import('../../lowpoly/weaponPreviewFx');
    const pts = [[0, 0], [0.1, 0.95], [1.0, 1.0], [1.9, 0.2]]; // 尖角折线（中间近似 90° 折角）
    // 端点性质
    expect(catmullRomScalar(pts[0][1], pts[1][1], pts[2][1], pts[3][1], 0)).toBeCloseTo(pts[1][1], 8);
    expect(catmullRomScalar(pts[0][1], pts[1][1], pts[2][1], pts[3][1], 1)).toBeCloseTo(pts[2][1], 8);
    // 在 P1->P2 段密采样，计算相邻弦向量夹角最大值
    const dense = [];
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      dense.push([
        catmullRomScalar(pts[0][0], pts[1][0], pts[2][0], pts[3][0], t),
        catmullRomScalar(pts[0][1], pts[1][1], pts[2][1], pts[3][1], t),
      ]);
    }
    const angleBetween = (ax, ay, bx, by) => Math.acos(Math.max(-1, Math.min(1, (ax * bx + ay * by) / (Math.hypot(ax, ay) * Math.hypot(bx, by)))));
    let maxTurn = 0;
    for (let i = 1; i < dense.length - 1; i++) {
      const ax = dense[i][0] - dense[i - 1][0], ay = dense[i][1] - dense[i - 1][1];
      const bx = dense[i + 1][0] - dense[i][0], by = dense[i + 1][1] - dense[i][1];
      if (Math.hypot(ax, ay) > 1e-4 && Math.hypot(bx, by) > 1e-4) maxTurn = Math.max(maxTurn, angleBetween(ax, ay, bx, by));
    }
    // 原始折线在 P2 处的方向突变约 75°(1.3rad)，平滑曲线单步最大转向应远小于它
    expect(maxTurn).toBeLessThan(0.35);
  });
});

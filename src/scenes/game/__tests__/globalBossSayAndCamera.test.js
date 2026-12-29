import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Ch9BossHudView } from '../maps/Ch9BossBattle';
import BloodseaHud from '../story/BloodseaHud';
import { registerCh8Module } from '../story/ch8Bridge';
import { setMapId } from '../maps/registry';
import ControlsGuideScreen from '../ui/ControlsGuideScreen';
import { getSightCutoutEnabled, setSightCutoutEnabled } from '../hero/sightCutout';
import { buildMixedCameraObbs, buildWallAndBuildingCameraObbs } from '../maps/kit/cameraObbs';

const prevMapIdRef = { id: null };

afterEach(() => {
  registerCh8Module({ readCh8HudView: () => null });
  if (prevMapIdRef.id) { setMapId(prevMapIdRef.id); prevMapIdRef.id = null; }
  setSightCutoutEnabled(true);
});

describe('Ch9 双 Boss：助战台词改走 BattleSay，旧左下气泡与常挂预告彻底从血条移出', () => {
  it('即使传入非空 assistBubbles / transientAssist / assistHint，Ch9BossHudView 也不渲染旧气泡或预告文本', () => {
    const hud = {
      active: true, index: 1, stage: 'fight', hpPct: 0.7, hp: 25000, maxHp: 36000,
      name: '幽都之主', subtitle: '主事魔界此局', phase: 1,
      skillName: '', castProgress: 0, castText: '', isUlt: false, interruptible: false,
      pinShield: false, pins: [], freezeT: 0, staggerT: 0, interruptFlashT: 0, moveLabel: '',
      weakenT: 0, ultFlashT: 0,
      assistBubbles: [{ id: 1, who: '谢孤鸿', skill: '借风一剑', line: '腰挺直，剑递出去！老谢借你一剑！', color: '#9ff0c8' }],
      transientAssist: '当前血量 70% · 轻助战预告：降到 70% 谢孤鸿飞剑削血助战',
      assistHint: '当前血量 70% · 轻助战预告：降到 70% 谢孤鸿飞剑削血助战',
    };
    const html = renderToStaticMarkup(React.createElement(Ch9BossHudView, { hud, posMode: 'absolute' }));
    expect(html).toContain('幽都之主');
    expect(html).toContain('height:8px');
    expect(html).toContain('width:min(500px, 54%)');
    expect(html).not.toContain('侠义助战');
    expect(html).not.toContain('腰挺直');
    expect(html).not.toContain('轻助战预告');
    expect(html).not.toContain('当前血量 70%');

    // 源码确认：assist 事件里调用 battleSay 推送 who+line，且 Boss 战卸载时 clearBattleSay
    const src = fs.readFileSync('src/scenes/game/maps/Ch9BossBattle.jsx', 'utf8');
    expect(src).toContain("battleSay(data.who || '', data.line");
    expect(src).toContain('clearBattleSay()');
    expect(src).not.toContain('侠义助战 · {b.who}');
  });
});

describe('Ch7 韩戍：细血条去掉常驻「注意地面预警」，二阶段与开战提醒改走 BattleSay', () => {
  it('血条保留 8px 与容器内挂载契约，无常驻提示行；开战 7s 长 toast 已移除', () => {
    const src = fs.readFileSync('src/scenes/game/story/Ch7HanshuBoss.jsx', 'utf8');
    expect(src).toContain("document.querySelector('.mobile-game-frame')");
    expect(src).toContain("height: 8, background: '#1a1418'");
    expect(src).not.toContain('注意地面预警');
    expect(src).toContain("battleSay('', '韩戍旧军令暴走");

    const ch1 = fs.readFileSync('src/scenes/game/story/chapter1.js', 'utf8');
    expect(ch1).not.toContain("ch7Toast('镇门校尉·韩戍现身——亲手打倒他才能推开门隙！躲开地面红圈与青色追魂火；打不过点右上角撤退去刷怪练级（怪掉兵器）。', 7.0)");
    expect(ch1).toContain("key: 'ch7-hanshu-open-tip'");
  });
});

describe('Ch8 血海：顶部改为单列堆叠不互压，view.sub 战斗台词改走 BattleSay', () => {
  it('同时激活 Boss 条、回返确认、撤离倒计时、阶段标签时：DOM 中只有一条堆叠流、无旧 top:62/80 压叠偏移，台词不在顶部渲染', () => {
    prevMapIdRef.id = 'banshan';
    setMapId('ch8-bloodsea');
    registerCh8Module({
      readCh8HudView: () => ({
        on: true,
        confirm: 1200,
        phase: 1,
        pact: false,
        phaseLabel: '潮声渐近 · 阶段标签',
        hint: '跟紧剑势别抢拍',
        sub: '我不会停在这里的——测试台词句',
        speaker: '晚宁',
        cover: 0,
        escape: { on: true, timeLeft: 75, gap: 18 },
        boss: { barOn: true, name: '血海魔主', hpPct: 0.62, phase: 2, stage: 'fight', moveWarn: '' },
      }),
    });

    const html = renderToStaticMarkup(React.createElement(BloodseaHud, { mobile: true }));
    expect(html).toContain('width:min(480px, 52%)');
    expect(html).toContain('height:8px');
    expect(html).toContain('回返确认');
    expect(html).toContain('撤离倒计时');
    expect(html).toContain('潮声渐近 · 阶段标签');
    expect(html).toContain('flex-direction:column');
    expect(html).toContain('top:54px'); // 堆叠流在 Boss 条下方顺延
    expect(html).not.toContain('top:62px');
    expect(html).not.toContain('top:80px');
    expect(html).not.toContain('top:58px');
    expect(html).not.toContain('测试台词句'); // view.sub 已移交 battleSay，不再画在顶部压卡

    const src = fs.readFileSync('src/scenes/game/story/BloodseaHud.jsx', 'utf8');
    expect(src).toContain('battleSay(view.speaker ||');
    expect(src).not.toContain('{view.sub ? (');
  });
});

describe('系统设置透视窗开关：内存即时生效 + 设置页开关按钮同步', () => {
  it('setSightCutoutEnabled 即时改变 getSightCutoutEnabled 且 ControlsGuideScreen 渲染对应 aria-checked', () => {
    setSightCutoutEnabled(false);
    expect(getSightCutoutEnabled()).toBe(false);
    let html = renderToStaticMarkup(React.createElement(ControlsGuideScreen));
    expect(html).toContain('建筑遮挡透视窗开关');
    expect(html).toContain('aria-checked="false"');
    expect(html).toContain('已关闭');

    setSightCutoutEnabled(true);
    expect(getSightCutoutEnabled()).toBe(true);
    html = renderToStaticMarkup(React.createElement(ControlsGuideScreen));
    expect(html).toContain('aria-checked="true"');
    expect(html).toContain('已开启');
  });
});

describe('相机防穿墙构建器筛选规则与多图覆盖', () => {
  it('构建器跳过矮栏(h<2.3)、圆盒树木、黑名单小件 tag，保留真实高度墙与房体', () => {
    const boxes = [
      { x: 0, z: -5, yaw: 0, hw: 4, hd: 0.2, h: 1.05 }, // 矮栏，跳过
      { x: 0, z: -8, r: 0.5 }, // 圆树干，跳过
      { x: 3, z: 0, yaw: 0, hw: 0.7, hd: 0.3, tag: 'table' }, // 桌子 tag，跳过
      { x: 0, z: -10, yaw: 0, hw: 4, hd: 0.2, tag: 'wall' }, // 长墙，收
      { x: 10, z: 0, yaw: 0.2, hw: 3, hd: 3, tag: 'house' }, // 房体，收
    ];
    const out = buildMixedCameraObbs(boxes, { groundYAt: () => 2, wallHeight: 4.0, buildingHeight: 5.5 });
    expect(out).toHaveLength(2);
    expect(out.every((b) => b.y0 === 2 && b.y1 > b.y0)).toBe(true);
    expect(out.some((b) => Math.abs(b.y1 - (2 + 4.0)) < 1e-6)).toBe(true);

    // 显式分类：ch9-well 的 2.65m 真实院墙高度被保留，1.05m 矮墙跳过
    const exp = buildWallAndBuildingCameraObbs({
      walls: [{ x: 0, z: 0, hw: 3, hd: 0.4, h: 2.65 }, { x: 5, z: 0, hw: 3, hd: 0.2, h: 1.05 }],
      groundYAt: () => 10,
      wallHeight: 2.7,
    });
    expect(exp).toHaveLength(1);
    expect(exp[0].y1 - exp[0].y0).toBeCloseTo(2.65, 6);
  });

  it('新增 11 张主要地图全部导出缓存复用的 cameraObstacles，且精确排除小物件不封死门洞', async () => {
    const mapIds = ['banshan', 'bujian', 'ch6-outer', 'ch6-inner', 'ch7-stair', 'ch7-street', 'ch7-gate', 'ch8-stele-maze', 'ch9-well', 'ch10-gate', 'ch10-well'];
    const mods = await Promise.all(mapIds.map((id) => import(/* @vite-ignore */ `../maps/${id}/obstacles.js`)));
    for (let i = 0; i < mapIds.length; i++) {
      const fn = mods[i].cameraObstacles;
      expect(typeof fn, mapIds[i]).toBe('function');
      const list = fn();
      expect(Array.isArray(list), mapIds[i]).toBe(true);
      if (mapIds[i].startsWith('ch10-')) {
        // 第十章碰撞以圆与外圈边界为主，boxes 无实体墙盒时允许空数组（不伪造盒），但同样返回缓存引用
        expect(fn()).toBe(list);
        continue;
      }
      expect(list.length, mapIds[i]).toBeGreaterThan(0);
      expect(fn(), mapIds[i]).toBe(list); // 模块级缓存同一引用
      for (const b of list) {
        expect(b.hw).toBeGreaterThan(0);
        expect(b.hd).toBeGreaterThan(0);
        expect(b.y1).toBeGreaterThan(b.y0);
      }
    }

    // 不见村只收 4 栋民宅 + 祠堂 + 2 栋额外建筑 = 7 个房体盒（缝补摊/托盘/香炉等杂物被排除）
    const bujianList = mods[1].cameraObstacles();
    expect(bujianList).toHaveLength(7);

    // 半山居门洞中心不被实心外墙封死（门洞处只允许门板盒出现）
    const banshanList = mods[0].cameraObstacles();
    for (const b of banshanList) {
      const dx = 0 - b.x, dz = 8.15 - b.z;
      const c = Math.cos(b.yaw || 0), s = Math.sin(b.yaw || 0);
      const lx = dx * c - dz * s, lz = dx * s + dz * c;
      const inside = Math.abs(lx) < b.hw && Math.abs(lz) < b.hd;
      if (inside) expect(b.hw).toBeLessThanOrEqual(1.2); // 若门板关闭则只有门板 hw=1.15
    }

    // ch7 街/阶/门 的相机盒数应明显少于未过滤总盒数（排除 NPC 圆、树木、招牌、路障）
    for (const idx of [4, 5, 6]) {
      const m = await import(/* @vite-ignore */ `../maps/${mapIds[idx]}/layout.js`);
      expect(mods[idx].cameraObstacles().length).toBeLessThan(m.OBSTACLES.boxes.length);
    }
  });
});

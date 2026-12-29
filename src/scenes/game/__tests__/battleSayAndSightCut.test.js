import { beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as THREE from 'three';
import {
  BATTLE_SAY_LIMITS,
  battleSay,
  battleSayState,
  battleSayView,
  clearBattleSay,
  defaultSayDuration,
  pushBattleSay,
  tickBattleSay,
} from '../stores/battleSayStore';
import { BATTLE_SAY_MOBILE_MAX_WIDTH_PCT, gameToastClassName, gameToastText } from '../ui/hudTextSlots';
import {
  SIGHT_CUT_SPEC,
  attachSightCutout,
  createSightCutoutUniforms,
  isSightCutoutMaterial,
  isSightCutoutMesh,
  projectBodySegToDepth,
  sightCorridorFade,
} from '../hero/sightCutout';
import { cameraSegmentSafeT, segmentObbEntryT } from '../hero/cameraBlockers';
import { pushCircleOBBs } from '../maps/push';
import Ch5EventHud from '../story/Ch5EventHud';
import { cameraObstacles as camObsA } from '../maps/ch5-market-a/obstacles';
import { cameraObstacles as camObsB } from '../maps/ch5-market-b/obstacles';
import { cameraObstacles as camObsN } from '../maps/ch5-nightroad/obstacles';
import { BUILDINGS as BUILDINGS_B } from '../maps/ch5-market-b/layout';

beforeEach(() => {
  clearBattleSay();
});

describe('BattleSay 非阻塞喊话状态机：不占 Dock、暂停不烧时长、恢复不跳句', () => {
  it('默认时长随字数伸缩并夹在安全区间内；普通喊话到时自动消隐', () => {
    expect(defaultSayDuration('短句')).toBeGreaterThanOrEqual(1.8);
    expect(defaultSayDuration('这是一条'.repeat(40))).toBeLessThanOrEqual(5.2);

    battleSay('晚宁', '先砍小妖！', { duration: 2 });
    expect(battleSayView().current.text).toBe('先砍小妖！');
    expect(battleSayView().hidden).toBe(false);
    tickBattleSay(1.0);
    expect(battleSayView().current.remaining).toBeCloseTo(1.0, 6);
    tickBattleSay(1.05);
    expect(battleSayView().current).toBeNull();
  });

  it('正式对话打开时隐藏字幕让出 Dock 且剩余秒数原样冻结；关闭对话后从剩余时长继续绝不跳句', () => {
    battleSay('晚宁', '链不断，影子倒不了！', { duration: 4 });
    tickBattleSay(1.0);
    expect(battleSayState.current.remaining).toBeCloseTo(3.0, 6);

    // 对话中推进 20 秒：字幕隐藏、剩余时长一丝不少、不往队列跳下一句
    battleSay('贪寿客', '对话前已在队列', { priority: 1 });
    // 上面 push 时未 blocked 会入队，接下来 tick 模拟进入对话
    tickBattleSay(5.0, { dialogueOpen: true });
    tickBattleSay(15.0, { dialogueOpen: true });
    expect(battleSayView().hidden).toBe(true);
    expect(battleSayState.current.text).toBe('链不断，影子倒不了！');
    expect(battleSayState.current.remaining).toBeCloseTo(3.0, 6);

    // 对话结束恢复：还是原来那句、剩余 3 秒继续扣（参考仓库那种恢复 250ms 切下一句的 bug 在这里不存在）
    tickBattleSay(0.05, { dialogueOpen: false });
    expect(battleSayView().hidden).toBe(false);
    expect(battleSayState.current.text).toBe('链不断，影子倒不了！');
    tickBattleSay(2.9);
    expect(battleSayState.current).toBeTruthy();
    tickBattleSay(0.15); // 剩余的播完后才轮到队列里的「对话前已在队列」
    expect(battleSayState.current?.text).toBe('对话前已在队列');
  });

  it('系统菜单 paused 整表冻结且不隐藏；对话期间新推喊话直接丢弃不事后补喊', () => {
    battleSay('晚宁', '第一句', { duration: 3 });
    tickBattleSay(1, { paused: true }); // 菜单暂停时冻结：既不扣时长也不往下一句跳
    expect(battleSayState.current.remaining).toBeCloseTo(3, 6);
    expect(battleSayView().hidden).toBe(false);

    tickBattleSay(2, { paused: false }); // 菜单关闭恢复计时：正常扣 2 秒剩 1 秒
    expect(battleSayState.current.remaining).toBeCloseTo(1, 6);

    tickBattleSay(0.05, { dialogueOpen: true }); // 进入正式对话：额外隐藏让出 Dock 且剩余不变
    expect(battleSayView().hidden).toBe(true);
    expect(battleSayState.current.remaining).toBeCloseTo(1, 6);
    expect(pushBattleSay({ speaker: '晚宁', text: '过时提醒' })).toBe(false);
    expect(battleSayState.queue).toHaveLength(0);
  });

  it('对话刚关闭缓存尚未刷新时，blocked:false 的新喊话不会被缓存 blocked 吞掉（正确进入当前或队列）', () => {
    tickBattleSay(0.05, { dialogueOpen: true });
    expect(battleSayState.blocked).toBe(true);
    // 空状态下模拟缓存仍为 blocked，但实时对话已关 -> 传 blocked:false 立即成为 current
    clearBattleSay();
    tickBattleSay(0.05, { dialogueOpen: true });
    battleSayState.current = null;
    const ok = pushBattleSay({ speaker: '晚宁', text: '开场第一句！', blocked: false });
    expect(ok).toBe(true);
    expect(battleSayState.current.text).toBe('开场第一句！');
  });

  it('高优先级抢占当前低优句且清理过时低优队列；低优先级不抢占高优句，队列最多 maxQueue 条', () => {
    battleSay('贪寿客', '呓语普通句', { priority: 1, duration: 4 });
    battleSay('贪寿客', '呓语排队1', { priority: 1, duration: 4, key: 'k-q1' });
    battleSay('晚宁', '紧急机制提示', { priority: 2 });
    expect(battleSayState.current.text).toBe('紧急机制提示'); // p2 抢占 p1
    expect(battleSayState.queue).toHaveLength(0); // 低优 p1 排队句被清理不翻旧账

    battleSay('晚宁', '更急暴雨', { priority: 3 });
    battleSay('晚宁', '普通排1', { priority: 1, key: 'q-a' });
    battleSay('晚宁', '普通排2', { priority: 1, key: 'q-b' });
    battleSay('晚宁', '普通排3', { priority: 1, key: 'q-c' });
    expect(battleSayState.queue).toHaveLength(BATTLE_SAY_LIMITS.maxQueue);
    expect(pushBattleSay({ speaker: '晚宁', text: '溢出第四条', key: 'q-d' })).toBe(false);
  });

  it('同句去重：正在播时续满时长不换 id，播完后 4.5 秒窗口内不重刷；显式 key 也按窗口去重', () => {
    pushBattleSay({ speaker: '晚宁', text: '断了一道！', duration: 2, nowMs: 1000 });
    const id0 = battleSayState.current.id;
    pushBattleSay({ speaker: '晚宁', text: '断了一道！', duration: 2, nowMs: 1500 });
    expect(battleSayState.current.id).toBe(id0); // 不重开 DOM 节点

    tickBattleSay(3); // 播完
    expect(battleSayState.current).toBeNull();
    expect(pushBattleSay({ speaker: '晚宁', text: '断了一道！', duration: 2, nowMs: 3000 })).toBe(false); // 窗口内不重刷
    expect(pushBattleSay({ speaker: '晚宁', text: '断了一道！', duration: 2, nowMs: 6000 })).toBe(true); // 超过 4.5s 可再播

    clearBattleSay();
    expect(pushBattleSay({ key: 'quake', speaker: '晚宁', text: '暴雨要砸了！', nowMs: 10000 })).toBe(true);
    tickBattleSay(5); // 播完当前，但 nowMs=10000 的显式 key 仍在窗口内（5秒后虚拟时间戳 11000 距 10000 仅 1s）
    expect(pushBattleSay({ key: 'quake', speaker: '晚宁', text: '暴雨又来了！', nowMs: 11000 })).toBe(false);
  });
});

describe('HUD 文字槽位互斥：toast 单节点合并、机制条下方槽位、CSS 让位契约', () => {
  it('gameToastText 把系统 toast 与祈请共鸣合并成一条，gameToastClassName 在机制战激活时挂下移类', () => {
    expect(gameToastText({ toast: '蓝不够', riteOn: false })).toBe('蓝不够');
    expect(gameToastText({ toast: '', riteOn: true, riteValue: 33.4 })).toBe('祈请共鸣 33%');
    expect(gameToastText({ toast: '蓝不够', riteOn: true, riteValue: 50 })).toBe('蓝不够 · 共鸣 50%');
    expect(gameToastText({ toast: '', riteOn: false })).toBe('');

    expect(gameToastClassName({ mobileActive: true, ch5EventOn: true })).toBe('game-toast game-toast--mobile game-toast--below-event');
    expect(gameToastClassName({ mobileActive: false, ch5EventOn: false })).toBe('game-toast');
    expect(BATTLE_SAY_MOBILE_MAX_WIDTH_PCT).toBeLessThanOrEqual(32);
  });

  it('CSS 与组件契约：toast 让开 Boss 条、对话期隐藏 toast、battleSay 点击穿透且宽度限制在安全走廊，Ch5EventHud 不再常驻 callout 框', () => {
    const css = fs.readFileSync('src/App.css', 'utf8');
    expect(css).toContain('.game-toast--below-event');
    expect(css).toMatch(/html\.talk-open\s+\.game-toast\s*\{\s*display:\s*none\s*!important;/);
    expect(css).toMatch(/\.battle-say\s*\{[\s\S]*pointer-events:\s*none;/);
    expect(css).toMatch(/\.battle-say--mobile\s*\{[\s\S]*max-width:\s*min\(300px,\s*32%\);/);

    // Ch5EventHud 默认非机制战不渲染；源码层面确认底部额外 callout 框与常驻教程行已移除
    expect(renderToStaticMarkup(React.createElement(Ch5EventHud, { mobile: true }))).toBe('');
    const hudSrc = fs.readFileSync('src/scenes/game/story/Ch5EventHud.jsx', 'utf8');
    expect(hudSrc).not.toContain('{s.callout');
    expect(hudSrc).not.toContain('岁街街口与巷口有小妖，散了不锁主线');
    expect(hudSrc).toContain('top: 8');
  });
});

describe('建筑遮挡点阵透视：身体胶囊走廊与地面免疫数学、立牌/人物/透明材质零误伤', () => {
  // 用真实 THREE.PerspectiveCamera 生成视空间矩阵，把世界点变换成与渲染完全一致的视空间坐标
  function makeViewSetup(pitch, dist) {
    const cam = new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 500);
    const feet = new THREE.Vector3(0, 0, 0);
    cam.position.set(0, 1.3 + dist * Math.sin(pitch), -dist * Math.cos(pitch));
    cam.lookAt(0, 1.1, 0); // 类似 Player 镜头看胸口
    cam.updateMatrixWorld(true);
    const viewMat = cam.matrixWorldInverse;
    const toView = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(viewMat);
    const vLow = toView(0, SIGHT_CUT_SPEC.bodyLowLift, 0);
    const vHigh = toView(0, SIGHT_CUT_SPEC.bodyHighLift, 0);
    const heroDepth = -toView(0, 0, 0).z;
    const seg = projectBodySegToDepth(vLow, vHigh, heroDepth);
    return { toView, heroDepth, seg };
  }

  it('地面任意点（正下方、靠近镜头、身后、左右侧）在各种俯仰角与机位距离下挖洞比例恒为 0', () => {
    let maxGroundFade = 0;
    for (const pitch of [0, 0.15, 0.3, 0.55, 0.75]) {
      for (const dist of [3.2, 5.2, 7.5]) {
        const { toView, heroDepth, seg } = makeViewSetup(pitch, dist);
        const groundPts = [
          [0, 0, 0], [0, 0, -0.3], [0, 0, -0.6], [0, 0, -2.0], [0, 0, 1.5], [0.4, 0, 0], [-0.4, 0, -0.2],
        ];
        for (const [x, y, z] of groundPts) {
          const v = toView(x, y, z);
          maxGroundFade = Math.max(maxGroundFade, sightCorridorFade(v, heroDepth, seg, y)); // y = 离地高度（主角脚底在 y=0）
        }
      }
    }
    expect(maxGroundFade).toBe(0);
  });

  it('屏幕方向上挡住头/胸/腿的近处或远处遮挡片元 100% 实心挖穿，身后墙、两侧远偏、贴镜头近端与主角贴身前不挖', () => {
    const { toView, heroDepth, seg } = makeViewSetup(0.3, 5.2);
    // 同一像素射线上不同深度的片元（视空间坐标等比缩放保持 NDC 不变），其屏幕投影落回同一个身体部位点
    for (const ratio of [0.35, 0.7, 0.85]) { // 距离主角越近/越远不同深度处
      for (const targetY of [1.62, 1.0, 0.5]) {
        const bv = toView(0, targetY, 0);
        const vp = { x: bv.x * ratio, y: bv.y * ratio, z: bv.z * ratio };
        const hWorld = 0.6;
        expect(sightCorridorFade(vp, heroDepth, seg, hWorld)).toBeCloseTo(1, 5);
      }
    }

    // 主角身后更远处（沿脚底射线放大 1.3 倍 -> 深度比主角远）
    const bv = toView(0, 1.0, 0);
    expect(sightCorridorFade({ x: bv.x * 1.3, y: bv.y * 1.3, z: bv.z * 1.3 }, heroDepth, seg)).toBe(0);
    // 侧向偏移 1.5m（离胶囊超出 outerR 0.82m 外径）
    expect(sightCorridorFade({ x: bv.x * 0.6 + 1.5, y: bv.y * 0.6, z: bv.z * 0.6 }, heroDepth, seg)).toBe(0);
    // 贴镜头 0.05m 处（z=-0.05）
    expect(sightCorridorFade({ x: 0, y: 0, z: -0.05 }, heroDepth, seg)).toBe(0);
    // 紧贴主角身前 0.05m（z = -(heroDepth - 0.05)）被 0.22m 余量排除
    expect(sightCorridorFade({ x: 0, y: seg.ay, z: -(heroDepth - 0.05) }, heroDepth, seg)).toBe(0);
  });

  it('立牌材质（transparent / alphaTest）/蒙皮/renderOrder>=2 字图全部排除；普通建筑 Standard 与不透明整块招牌牌面入选', () => {
    expect(isSightCutoutMaterial(new THREE.MeshStandardMaterial({ color: '#888' }))).toBe(true);
    expect(isSightCutoutMaterial(new THREE.MeshLambertMaterial({ color: '#888' }))).toBe(true);
    // SignPlane 整块木牌（木纹+字）画在一张不透明贴图上（renderOrder 0），允许整块随遮挡透视挖开
    expect(isSightCutoutMaterial(new THREE.MeshBasicMaterial({ map: new THREE.Texture() }))).toBe(true);
    expect(isSightCutoutMaterial(new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.5 }))).toBe(false);
    expect(isSightCutoutMaterial(new THREE.MeshStandardMaterial({ alphaTest: 0.5 }))).toBe(false);
    expect(isSightCutoutMaterial(new THREE.MeshBasicMaterial({ alphaTest: 0.5 }))).toBe(false);

    const geo = new THREE.PlaneGeometry(1, 2);
    const standMat = new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.25 });
    const standMesh = new THREE.InstancedMesh(geo, standMat, 3);
    expect(isSightCutoutMesh(standMesh)).toBe(false);

    const skinned = new THREE.SkinnedMesh(geo, new THREE.MeshStandardMaterial());
    expect(isSightCutoutMesh(skinned)).toBe(false);

    // TextAtlasBatch 的木牌面（renderOrder=2 但不透明）应允许随摊棚一起挖穿，不留悬浮木牌
    const boardBatch = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: new THREE.Texture() }));
    boardBatch.renderOrder = 2;
    expect(isSightCutoutMesh(boardBatch)).toBe(true);

    // 特殊超高浮层（renderOrder>=10）仍排除
    const overlay = new THREE.Mesh(geo, new THREE.MeshStandardMaterial());
    overlay.renderOrder = 20;
    expect(isSightCutoutMesh(overlay)).toBe(false);

    const exempt = new THREE.Mesh(geo, new THREE.MeshStandardMaterial());
    exempt.userData.noSightCut = true;
    expect(isSightCutoutMesh(exempt)).toBe(false);
  });

  it('材质克隆注入：不污染共享原材质、注入视空间坐标与裁剪代码、共享 uniform，restore 完整还原', () => {
    const sharedOrig = new THREE.MeshStandardMaterial({ color: '#abc' });
    const origCompileRef = sharedOrig.onBeforeCompile;
    const origKey = sharedOrig.customProgramCacheKey();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), sharedOrig);
    const uniforms = createSightCutoutUniforms();

    const restore = attachSightCutout(mesh, uniforms);
    expect(typeof restore).toBe('function');
    expect(mesh.material).not.toBe(sharedOrig);
    expect(sharedOrig.onBeforeCompile).toBe(origCompileRef);
    expect(attachSightCutout(mesh, uniforms)).toBeNull();

    const shader = {
      uniforms: {},
      vertexShader: THREE.ShaderLib.standard.vertexShader,
      fragmentShader: THREE.ShaderLib.standard.fragmentShader,
    };
    mesh.material.onBeforeCompile(shader, null);
    expect(shader.uniforms.uSightHero).toBe(uniforms.uSightHero);
    expect(shader.uniforms.uSightSeg).toBe(uniforms.uSightSeg);
    expect(shader.uniforms.uSightUp).toBe(uniforms.uSightUp);
    expect(shader.vertexShader).toContain('vSightView = mvPosition.xyz');
    expect(THREE.ShaderChunk.project_vertex).toContain('USE_INSTANCING'); // 投影坐标继承 project_vertex 含实例矩阵
    expect(shader.fragmentShader).toContain('uSightSeg');
    expect(shader.fragmentShader).toContain('discard');
    expect(mesh.material.customProgramCacheKey()).not.toBe(origKey);
    expect(mesh.material.customProgramCacheKey()).toContain('wulai-sight-cut-v1');

    restore();
    expect(mesh.material).toBe(sharedOrig);
    expect(mesh.userData.sightCutCloned).toBeUndefined();
  });
});

describe('相机防穿墙 OBB 数学与第五章实心碰撞盒', () => {
  it('线段进盒参数精确、高过墙顶不拦、起点在盒内忽略不误吸', () => {
    const box = { x: 0, z: -5, yaw: 0, hw: 1, hd: 1, y0: 0, y1: 4 };
    expect(segmentObbEntryT(0, 1.5, 0, 0, 1.5, -10, box)).toBeCloseTo(0.4, 6); // 前表面 z=-4 处
    expect(segmentObbEntryT(0, 5, 0, 0, 5, -10, box)).toBeNull(); // y=5 高于盒顶 y1=4
    expect(segmentObbEntryT(0, 1.5, -5, 0, 1.5, -10, box)).toBeNull(); // 起点已在盒内
  });

  it('OBB 局部坐标与玩家碰撞 pushCircleOBBs 同一旋转约定（yaw 非零交叉验证）', () => {
    const box = { x: 10, z: 20, yaw: 0.7, hw: 1.2, hd: 3.5, y0: 0, y1: 5 };
    // 沿盒局部 X 轴取两个盒外点连线穿过盒心，转成世界坐标
    const c = Math.cos(box.yaw), s = Math.sin(box.yaw);
    const toWorld = (lx, lz) => {
      // pushCircleOBBs 逆变换：lx' = dx*c - dz*s, lz' = dx*s + dz*c -> dx = lx*c + lz*s, dz = -lx*s + lz*c
      return { x: box.x + lx * c + lz * s, z: box.z - lx * s + lz * c };
    };
    const a = toWorld(-6, 0);
    const b = toWorld(6, 0);
    const t = segmentObbEntryT(a.x, 2, a.z, b.x, 2, b.z, box);
    expect(t).toBeGreaterThan(0);
    // 命中点必须能被 pushCircleOBBs 判定在盒内（半径 0 的点推挤 hit=true）
    const hx = a.x + (b.x - a.x) * (t + 0.02);
    const hz = a.z + (b.z - a.z) * (t + 0.02);
    expect(pushCircleOBBs(hx, hz, 0.02, [box]).hit).toBe(true);

    // 绕开盒子的平行偏移线段不命中
    const a2 = toWorld(-6, 4.5), b2 = toWorld(6, 4.5); // lz=4.5 超出 hd=3.5
    expect(segmentObbEntryT(a2.x, 2, a2.z, b2.x, 2, b2.z, box)).toBeNull();
  });

  it('cameraSegmentSafeT 留 0.34m 墙距余量且返回 (0,1]；第五章三图相机实心盒缓存复用且排除开放茶寮/井架', () => {
    const boxes = [{ x: 0, z: -4, yaw: 0, hw: 3, hd: 0.5, y0: 0, y1: 4 }];
    const origin = { x: 0, y: 1.3, z: 0 };
    expect(cameraSegmentSafeT(origin, { x: 0, y: 3, z: -10 }, [])).toBe(1);
    const safeT = cameraSegmentSafeT(origin, { x: 0, y: 1.3, z: -6 }, boxes);
    // 盒近面 z=-3.5，距人 3.5m，扣 0.34 余量 -> 允许 3.16m / 6m
    expect(safeT * 6).toBeCloseTo(3.16, 2);
    expect(safeT).toBeGreaterThan(0);

    const listA = camObsA();
    expect(listA.length).toBeGreaterThan(5);
    expect(camObsA()).toBe(listA); // 模块级缓存同一引用，零每帧分配
    expect(camObsB().length).toBeGreaterThan(3);
    expect(camObsN().length).toBeGreaterThan(3);
    for (const b of [...listA, ...camObsB(), ...camObsN()]) {
      expect(b.hw).toBeGreaterThan(0);
      expect(b.hd).toBeGreaterThan(0);
      expect(b.y1).toBeGreaterThan(b.y0);
    }
    // ch5-market-b 的 openFrontTeahouse 与 windlassWell 不生成阻挡相机的实心盒
    for (const b of BUILDINGS_B) {
      if (b.id !== 'openFrontTeahouse' && b.id !== 'windlassWell') continue;
      for (const obb of camObsB()) {
        expect(Math.hypot(obb.x - b.x, obb.z - b.z)).toBeGreaterThan(0.5);
      }
    }
  });
});

describe('第二批静态接线契约', () => {
  it('GameScene / Player / GameHud / ch5Events 已接入透视、防穿墙、BattleSay 与清场', () => {
    const sceneSrc = fs.readFileSync('src/scenes/game/GameScene.jsx', 'utf8');
    expect(sceneSrc).toContain('<SightCutout');
    expect(sceneSrc).toContain("from './hero/SightCutoutLayer'");
    expect(sceneSrc).toContain('clearBattleSay()');
    expect(sceneSrc).toContain('ref={sceneryRef}');

    const playerSrc = fs.readFileSync('src/scenes/game/hero/Player.jsx', 'utf8');
    expect(playerSrc).toContain('cameraSegmentSafeT');
    expect(playerSrc).toContain('cameraObstacles()');

    const hudSrc = fs.readFileSync('src/scenes/game/GameHud.jsx', 'utf8');
    expect(hudSrc).toContain('<BattleSay mobile={mobileActive} />');
    expect(hudSrc).toContain('gameToastText');
    expect(hudSrc).not.toContain('{v.riteOn ? <div className={`game-toast');

    const ch5Src = fs.readFileSync('src/scenes/game/story/ch5Events.js', 'utf8');
    expect(ch5Src).toContain('battleSay(speaker, text');
    expect(ch5Src).toContain("saySpeaker('晚宁'");
    expect(ch5Src).toContain("saySpeaker('贪寿客'");
  });
});

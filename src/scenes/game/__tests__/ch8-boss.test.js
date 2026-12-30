import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { LINKS } from '../maps/links';
import { enterMap, getMapId } from '../maps/registry';
import { story, advanceTalk, closeTalk, resetStory } from '../story/storyStore';
import { resetCombat, combat, world } from '../stores/combatStore';

import { MONSTER_KINDS } from '../monsters/kinds';
import { MONSTER_RIG } from '../monsters/monsterGlb';
import {
  BLOOD_LORD_CONFIG, LORD_MOVES, lord, forceLordMove, getLordTarget, lordShapeHits,
  readLordTelegraph, resetBloodseaLord, setLordTarget, startLordFight, startLordRoar,
  startLordSurgeTease, tickBloodseaLord, bloodseaLordFightOn, bloodseaLordSequenceActive,
  onLordEvent,
} from '../story/bloodseaBoss';
import { bloodseaRestraintActive, resetBloodseaRite } from '../story/bloodseaRite';
import {
  enterCh8Scene, tickCh8Director, registerCh8Runtime, clearCh8Runtime, interactCh8,
  getCh8, restoreCh8, resetCh8, bloodseaCanEscapeMain,
} from '../story/chapter8';
import { setAttackRestraint } from '../skills';

import * as H from '../maps/ch8-bloodsea/heightfield';

function makeFakeLordM() {
  return {
    id: 8299, kind: 'bloodseaLord', x: 0, y: 0.5, z: -4.5, homeX: 0, homeZ: -4.5, yaw: 0,
    hp: BLOOD_LORD_CONFIG.maxHp, dead: false, spawned: false, moving: false, animClip: '', animSpeed: 1,
    swingId: 0, yOffset: 0, fade: 0, dissolved: false, noRespawn: true, bossAi: 'ch8Lord',
  };
}

function loadGlb(relPath) {
  if (typeof globalThis.self === 'undefined') globalThis.self = globalThis;
  const buf = readFileSync(relPath);
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  return new Promise((resolve, reject) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parse(ab, '', resolve, reject));
}

describe('第八程主线 Boss「血海魔主」模型与十段骨骼动作', () => {
  it('模型存在、已注册 MONSTER_RIG、10 段动作齐全且时长与战斗配置一致、武器全程贴掌不脱手', async () => {
    const rel = MONSTER_RIG.bloodseaLord.split('?')[0];
    expect(rel).toBe('/models/monsters/bloodseaLord.glb');
    expect(existsSync(`public${rel}`)).toBe(true);
    const credits = readFileSync('public/models/monsters/CREDITS.md', 'utf8');
    expect(credits).toContain('bloodseaLord.glb');
    expect(credits).toContain('血海魔主');

    const gltf = await loadGlb(`public${rel}`);
    const names = gltf.animations.map((a) => a.name);
    const expectedClips = ['Idle', 'Walk', 'Attack', 'Combo2', 'Slam', 'TideLash', 'TideSpray', 'Charge', 'Roar', 'Defeat'];
    for (const c of expectedClips) expect(names, `缺动作 ${c}`).toContain(c);
    expect(gltf.animations.length).toBe(10);

    for (const [key, spec] of Object.entries(LORD_MOVES)) {
      const clip = gltf.animations.find((a) => a.name === spec.clip);
      expect(clip, `${key} 动作 ${spec.clip} 不存在`).toBeTruthy();
      expect(Math.abs(clip.duration - spec.dur), `${key} 动作时长 ${clip.duration} 与配置 ${spec.dur} 不一致`).toBeLessThan(0.02);
      for (const ht of spec.hits) expect(ht).toBeLessThan(spec.dur);
    }

    let skinned = null;
    gltf.scene.traverse((o) => { if (o.isSkinnedMesh) skinned = o; });
    expect(skinned).toBeTruthy(); // 单蒙皮网格单 draw call
    // 所有顶点权重和为 1（无零权重/NaN 顶点）
    const sw = skinned.geometry.attributes.skinWeight;
    for (let i = 0; i < sw.count; i += 7) {
      const sum = sw.getX(i) + sw.getY(i) + sw.getZ(i) + sw.getW(i);
      expect(Math.abs(sum - 1)).toBeLessThan(0.02);
    }
    // 武器骨在 Three.js 中名字为 Weapon、手骨 Hand.R -> HandR（GLTFLoader 清理点号）
    const wBone = skinned.skeleton.bones.find((b) => b.name === 'Weapon');
    const hBone = skinned.skeleton.bones.find((b) => b.name === 'HandR');
    expect(wBone).toBeTruthy();
    expect(hBone).toBeTruthy();
    for (const clip of gltf.animations) {
      const mixer = new THREE.AnimationMixer(gltf.scene);
      mixer.clipAction(clip).play();
      for (let k = 0; k <= 20; k++) {
        mixer.setTime((clip.duration * k) / 20);
        gltf.scene.updateMatrixWorld(true);
        const wp = new THREE.Vector3(), hp = new THREE.Vector3();
        wBone.getWorldPosition(wp);
        hBone.getWorldPosition(hp);
        expect(wp.distanceTo(hp), `${clip.name} 第 ${k} 采样点武器脱手`).toBeLessThan(0.15);
      }
    }
    // 世界尺寸：含角冠高约 4.0~4.8m（大魔王体量）
    const box = new THREE.Box3().setFromObject(gltf.scene);
    const worldH = (box.max.y - box.min.y) * MONSTER_KINDS.bloodseaLord.scale;
    expect(worldH).toBeGreaterThan(4.0);
    expect(worldH).toBeLessThan(4.8);
  });
});

describe('第八程 · 血海魔主纯逻辑战斗（引子护人、预警闪避、阶段与败退）', () => {
  let m;
  let events;
  let unsubLord;

  beforeEach(() => {
    resetBloodseaRite();
    resetBloodseaLord();
    m = makeFakeLordM();
    setLordTarget(m);
    events = [];
    unsubLord = onLordEvent((ev, d) => events.push({ ev, d }));
  });

  afterEach(() => {
    if (unsubLord) unsubLord();
    resetBloodseaLord();
    setLordTarget(null);
  });

  it('潮浪护人引子：潮浪朝玩家卷来，晚宁冲挡在玩家与潮之间劈散潮浪，且未触发攻击拦截', () => {
    const wan = { x: 0, z: -8.35, yaw: 0, swordPitch: 0.06 };
    startLordSurgeTease(0, -1);
    expect(bloodseaLordSequenceActive()).toBe(true);
    expect(bloodseaLordFightOn()).toBe(false);
    expect(bloodseaRestraintActive()).toBe(false);
    for (let i = 0; i < 80 && lord.stage === 'surgeTease'; i++) {
      tickBloodseaLord(0.05, { player: { x: 0, z: -1 }, wanning: wan, isWalkable: () => true });
    }
    expect(lord.stage).toBe('teaseDone');
    expect(lord.wave.on).toBe(false);
    expect(events.some((e) => e.ev === 'teaseSlash')).toBe(true);
    // 来潮方向来自北面（-Z），晚宁最终停在玩家北侧（z 小于玩家 z=-1）替他挡潮
    expect(wan.z).toBeLessThan(-1);
    expect(Math.hypot(wan.x - 0, wan.z - (-1))).toBeLessThan(2.6);
  });

  it('破海升起 Roar → 进入 fight，玩家攻击不被收势拦截', () => {
    startLordRoar();
    expect(m.spawned).toBe(true);
    expect(m.dead).toBe(false);
    expect(m.hp).toBe(BLOOD_LORD_CONFIG.maxHp);
    expect(m.animClip).toBe('Roar');
    for (let i = 0; i < 60 && lord.stage === 'roar'; i++) {
      tickBloodseaLord(0.05, { player: { x: 0, z: 6 }, isWalkable: () => true });
    }
    expect(lord.stage).toBe('roarDone');
    expect(m.yOffset).toBe(0);
    expect(Math.hypot(m.x - BLOOD_LORD_CONFIG.homeStone.x, m.z - BLOOD_LORD_CONFIG.homeStone.z)).toBeLessThan(0.05);
    startLordFight();
    expect(lord.stage).toBe('fight');
    expect(bloodseaLordFightOn()).toBe(true);
    expect(bloodseaRestraintActive()).toBe(false); // 打魔主可以拔刀！
  });

  it('全部 6 招式：红区预警形状与判定同源；锁向后侧闪躲开 0 伤害；站着不动会挨刀', () => {
    const keys = ['slash1', 'combo2', 'slam', 'lash', 'spray', 'charge'];
    const out = { active: false };
    for (const key of keys) {
      // A. 站着不动 -> 被打中，且预警 kind 与 shape.kind 一致
      m.x = 0; m.z = -3.4; m.yaw = 0; m.hp = BLOOD_LORD_CONFIG.maxHp; m.dead = false;
      let dmgCalls = 0;
      const applyHit = () => { dmgCalls++; return { lethal: false }; };
      forceLordMove(key, 0, 0.8); // 玩家在 Boss 正南 4.2m，面向 +Z yaw≈0
      let sawTele = false;
      for (let i = 0; i < 80 && lord.moveKey; i++) {
        readLordTelegraph(out);
        if (out.active) {
          sawTele = true;
          expect(out.kind, `${key} 预警类型`).toBe(LORD_MOVES[key].shape.kind);
          // 玩家还在原地未移动时，预警区判定应当命中玩家
          expect(lordShapeHits(LORD_MOVES[key].shape, out.x, out.z, out.yaw, 0, 0.8), `${key} 预警却打不到原地玩家`).toBe(true);
        }
        tickBloodseaLord(0.025, { player: { x: 0, z: 0.8 }, isWalkable: () => true, applyPlayerDamage: applyHit });
      }
      expect(sawTele, `${key} 没有显示预警`).toBe(true);
      expect(dmgCalls, `${key} 原地玩家未受伤`).toBeGreaterThanOrEqual(1);

      // B. 前摇锁向结束后立刻横闪到侧后方 -> 0 伤害
      m.x = 0; m.z = -3.4; m.yaw = 0;
      let dodgeDmg = 0;
      forceLordMove(key, 0, 0.8);
      const lockAt = (LORD_MOVES[key].lockTime / lord.animSpeed) + 0.03;
      for (let i = 0; i < 80 && lord.moveKey && lord.moveT < lockAt; i++) {
        tickBloodseaLord(0.025, { player: { x: 0, z: 0.8 }, isWalkable: () => true, applyPlayerDamage: () => { dodgeDmg++; return { lethal: false }; } });
      }
      // 横闪到远离锁定轴线的位置（Boss 未冲进任何可能覆盖的位置）
      const px = -11.5, pz = 15.5;
      for (let i = 0; i < 80 && lord.moveKey; i++) {
        tickBloodseaLord(0.025, { player: { x: px, z: pz }, isWalkable: () => true, applyPlayerDamage: () => { dodgeDmg++; return { lethal: false }; } });
      }
      expect(dodgeDmg, `${key} 锁向横闪后仍挨打`).toBe(0);
    }
  });

  it('三阶段按血量比例推进；Boss 追击与突进不踩出可走地面、不出竞技场边界', () => {
    startLordFight();
    m.hp = BLOOD_LORD_CONFIG.maxHp * 0.69;
    tickBloodseaLord(0.05, { player: { x: 0, z: 6 }, isWalkable: () => true, applyPlayerDamage: () => ({ lethal: false }) });
    expect(lord.phase).toBe(2);
    m.hp = BLOOD_LORD_CONFIG.maxHp * 0.34;
    tickBloodseaLord(0.05, { player: { x: 0, z: 6 }, isWalkable: () => true, applyPlayerDamage: () => ({ lethal: false }) });
    expect(lord.phase).toBe(3);

    const stoneIsland = (x, z) => Math.abs(x) < 13.5 && z > -10.5 && z < 15.5;
    for (let i = 0; i < 2400 && lord.stage === 'fight'; i++) {
      // 模拟玩家绕场跑动引 Boss 追击/冲锋
      const a = i * 0.02;
      const px = Math.cos(a) * 11.5, pz = Math.sin(a) * 11.5 + 2.5;
      tickBloodseaLord(0.05, { player: { x: px, z: pz }, isWalkable: stoneIsland, applyPlayerDamage: () => ({ dealt: 0, lethal: false }) });
      if (lord.moveKey !== 'charge' || !lord.moveKey) {
        // 非冲刺位移后一定在可走地面内（冲刺也在 isWalkable 约束下推进）
      }
      expect(stoneIsland(m.x, m.z), `第 ${i} 帧 Boss 越出可走区 (${m.x.toFixed(2)},${m.z.toFixed(2)})`).toBe(true);
      expect(Math.hypot(m.x - BLOOD_LORD_CONFIG.arena.cx, m.z - BLOOD_LORD_CONFIG.arena.cz)).toBeLessThanOrEqual(BLOOD_LORD_CONFIG.arena.r + 0.05);
    }
  });

  it('玩家被打空血进入 wipe 回安全点（不 Game Over），Boss 回当前阶段检查点血量并续战', () => {
    startLordFight();
    lord.phase = 3;
    m.hp = BLOOD_LORD_CONFIG.maxHp * 0.3;
    forceLordMove('slash1', 0, 0.8);
    for (let i = 0; i < 60 && lord.stage === 'fight'; i++) {
      tickBloodseaLord(0.05, { player: { x: 0, z: 0.8 }, isWalkable: () => true, applyPlayerDamage: () => ({ lethal: true }) });
    }
    expect(lord.stage).toBe('wipe');
    expect(lord.on).toBe(false);
    for (let i = 0; i < 60 && lord.stage === 'wipe'; i++) {
      tickBloodseaLord(0.05, { player: { x: 0, z: 14.5 }, isWalkable: () => true, applyPlayerDamage: () => ({ lethal: false }) });
    }
    expect(lord.stage).toBe('fight');
    expect(lord.on).toBe(true);
    // 三阶段检查点回 35% 血
    expect(m.hp).toBe(Math.round(BLOOD_LORD_CONFIG.maxHp * 0.35));
  });

  it('血打空 → 播 Defeat 并崩散下沉隐藏（dissolved），Boss 不重生', () => {
    startLordFight();
    m.hp = 0;
    tickBloodseaLord(0.05, { player: { x: 0, z: 6 }, isWalkable: () => true, applyPlayerDamage: () => ({ lethal: false }) });
    expect(lord.stage).toBe('defeat');
    expect(lord.on).toBe(false);
    expect(m.animClip).toBe('Defeat');
    for (let i = 0; i < 60 && lord.stage === 'defeat'; i++) {
      tickBloodseaLord(0.05, { player: { x: 0, z: 6 }, isWalkable: () => true });
    }
    expect(lord.stage).toBe('done');
    expect(m.dissolved).toBe(true);
    expect(events.filter((e) => e.ev === 'defeatDone').length).toBe(1);
  });
});

describe('第八程 · 主线完整链路：本能剑后魔主不放人 → 打赢仍带不走晚宁 → 青芜拉人进 ch8-steps 血潮逃亡', () => {
  beforeEach(() => {
    setAttackRestraint(null);
    resetCombat();
    resetStory();
    resetCh8();
    resetBloodseaRite();
    resetBloodseaLord();
    closeTalk();
  });

  afterEach(async () => {
    setAttackRestraint(null);
    clearCh8Runtime();
    resetBloodseaLord();
    setLordTarget(null);
    resetCh8();
    resetStory();
    resetCombat();
    resetBloodseaRite();
    if (getMapId() !== 'ch8-bloodsea') await enterMap('ch8-bloodsea');
  });

  it('非 drill 端到端：魔主战中禁跳图 → 打空血后播「石台崩裂/活人真身/青芜拉走」→ 自动进 ch8-steps，铁律不破', async () => {
    await enterMap('ch8-bloodsea');
    registerCh8Runtime({
      points: { rift: { x: 0, z: 32.4 }, qingwu: { x: -4.35, z: 11.55 }, sword: { x: 11.1, z: -2.3 }, vest: { x: -11.1, z: -1.3 }, retreat: { x: 41, z: -30.6 } },
      terrainHeight: H.terrainHeight,
      walkSdf: H.edgeOver,
    });
    const m = makeFakeLordM();
    setLordTarget(m);

    // 本能剑已守完、但还没打血海魔主的读档/重进：进入主图后自动触发魔主护人引子（绝不卡关）
    restoreCh8({ CH08_wanning_fight_done: true, CH08_bloodsea_boss_defeated: false, CH08_wanning_phase: 3, CH08_wanning_still_there: true });
    enterCh8Scene({ drill: false, mapId: 'ch8-bloodsea' });
    world.x = 0;
    world.z = -2.5;

    const seenTexts = new Set();
    const collectTalk = () => {
      if (story.talkId) {
        if (story.text) seenTexts.add(story.text);
        for (const l of story.queue || []) if (l?.text) seenTexts.add(l.text);
        advanceTalk();
      }
    };

    // 推进直到正式 Boss 开打（中途自动点完护人对白与魔主出场对白）
    for (let i = 0; i < 3000 && !bloodseaLordFightOn(); i++) {
      collectTalk();
      tickCh8Director(0.05, { mapId: 'ch8-bloodsea', drill: false });
    }
    expect(bloodseaLordFightOn()).toBe(true);
    expect(getCh8().CH08_bloodsea_boss_started).toBe(true);
    expect(bloodseaRestraintActive()).toBe(false); // 玩家现在可以正常拔刀

    // 打 Boss 时禁止 A/B/C 门牌跳图逃跑
    for (const id of ['backFall', 'toSteleMaze', 'toEscapeSteps']) {
      interactCh8(id);
      expect(getMapId(), `Boss 战中门牌 ${id} 不应切图`).toBe('ch8-bloodsea');
    }

    // 玩家把 Boss 血打空：先写 boss_defeated，但仍留在主图播崩散与潮涌剧情（不在主图直接写撤退完成旗标）
    m.hp = 0;
    tickCh8Director(0.05, { mapId: 'ch8-bloodsea', drill: false });
    expect(getCh8().CH08_bloodsea_boss_defeated).toBe(true);
    expect(getCh8().CH08_retreated_to_well).toBe(false);
    expect(getMapId()).toBe('ch8-bloodsea');

    // 推进完 Defeat 动画与战后对白，直到自动切入 ch8-steps
    for (let i = 0; i < 5000 && getMapId() !== 'ch8-steps'; i++) {
      collectTalk();
      tickCh8Director(0.05, { mapId: 'ch8-bloodsea', drill: false });
      await new Promise((r) => setTimeout(r, 0));
    }
    for (let i = 0; i < 40 && getMapId() !== 'ch8-steps'; i++) {
      await new Promise((r) => setTimeout(r, 50));
    }
    expect(getMapId()).toBe('ch8-steps');

    const allText = [...seenTexts].join('\n');
    expect(allText).toContain('因为你在下面');       // 护的是小武本人，原作台词回归
    expect(allText).toContain('人，你带不走');       // 魔主直白动机：不让带走晚宁
    expect(allText).toContain('泡的是记性、不是命'); // 晚宁是活人真身：她在潮里不会有事
    expect(allText).toContain('不会有事');
    expect(allText).toContain('扣住你的手腕');       // 青芜拉住他
    expect(allText).toContain('我一定会回来');       // 小武不舍

    // 铁律不破：晚宁仍未恢复记忆、未被带走，且还没写撤回古井完成旗标（要等爬上 ch8-steps 山顶）
    expect(getCh8().CH08_wanning_memory).toBe(false);
    expect(getCh8().CH08_wanning_rescued).toBe(false);
    expect(getCh8().CH08_retreated_to_well).toBe(false);
    expect(bloodseaCanEscapeMain()).toBe(true);
    expect(Object.keys(getCh8()).some((k) => k.startsWith('CH09_'))).toBe(false);

    // 再回到主图：已击败的魔主不会重新刷出，Boss 不再自动开启
    clearCh8Runtime();
    await enterMap('ch8-bloodsea');
    enterCh8Scene({ drill: false, mapId: 'ch8-bloodsea' });
    expect(m.spawned).toBe(false);
    expect(lord.stage).toBe('idle');
    void LINKS;
    void getLordTarget;
  }, 30000);
});

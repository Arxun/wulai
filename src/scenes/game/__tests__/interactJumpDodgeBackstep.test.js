import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup, renderToString } from 'react-dom/server';
import {
  BACKSTEP_SPEC,
  backstepState,
  canGroundAoeDodge,
  canJumpDodgeGroundSkill,
  computeBackstepDir,
  isPlayerInvulnerable,
  resetBackstep,
  tickBackstep,
  tryStartBackstep,
} from '../stores/dodgeStore';
import { combat, takeHit, world } from '../stores/combatStore';
import { bindExtraKey, setInnerBuffKeyCode, setEteruKeyCode, resetExtraKeys } from '../skills/keybinds';
import Dialogue from '../story/Dialogue';
import { playLines, closeTalkForce, story } from '../story/storyStore';
import MobileSkillDock from '../mobile/MobileSkillDock';
import { giveRelic, resetRelics } from '../story/relics';
import { hanshu, tickHanshuBoss, abortHanshuBossRuntime } from '../story/ch7BossRuntime';
import { forceLordMove, setLordTarget, tickBloodseaLord, abortBloodseaLord } from '../story/bloodseaBoss';

let savedHp = 100;
let savedDead = false;
let savedWx = 0;
let savedWz = 0;

beforeEach(() => {
  savedHp = combat.hp;
  savedDead = combat.dead;
  savedWx = world.x;
  savedWz = world.z;
  resetBackstep();
  combat.dead = false;
  combat.hp = 800;
  closeTalkForce();
});

afterEach(() => {
  resetBackstep();
  combat.hp = savedHp;
  combat.dead = savedDead;
  world.x = savedWx;
  world.z = savedWz;
  resetExtraKeys();
  try { abortHanshuBossRuntime(); } catch { /* ignore */ }
  try { abortBloodseaLord(); } catch { /* ignore */ }
  closeTalkForce();
  story.promptId = '';
});

describe('交互统一：F / 鼠标点击交互，空格回归纯跳跃', () => {
  it('后撤步键 KeyL 在技能额外键、内功键、术法键三处均为保留键不可抢绑', () => {
    expect(bindExtraKey('attack', 'KeyL').ok).toBe(false);
    expect(setInnerBuffKeyCode(0, 'KeyL').ok).toBe(false);
    expect(setEteruKeyCode(0, 'KeyL').ok).toBe(false);
  });

  it('Dialogue 桌面提示改为「点击或按 F」，提示不含空格；手机保留轻点继续契约；交互按钮文案同步', () => {
    playLines([{ id: 't1', name: '测试', portrait: '', text: '一句测试台词' }]);
    const htmlDesk = renderToStaticMarkup(React.createElement(Dialogue, { mobile: false }));
    expect(htmlDesk).toContain('点击或按 F 继续 ›');
    expect(htmlDesk).not.toContain('空格');
    expect(htmlDesk).not.toContain('轻点继续 ›');

    const htmlMob = renderToStaticMarkup(React.createElement(Dialogue, { mobile: true }));
    expect(htmlMob).toContain('轻点继续 ›');

    closeTalkForce();
    story.promptId = 'chest1';
    story.promptLabel = '开箱子';
    const htmlPrompt = renderToStaticMarkup(React.createElement(Dialogue, { mobile: false }));
    expect(htmlPrompt).toContain('开箱子');
    expect(htmlPrompt).toContain('点击或按 F');
    expect(htmlPrompt).not.toContain('空格');
  });

  it('源码契约：Player / 过场组件不再用 Space 做交互或翻字幕；F 统一走 interact / advanceTalk', () => {
    const p = fs.readFileSync('src/scenes/game/hero/Player.jsx', 'utf8');
    expect(p).not.toContain('skipJump');
    expect(p).not.toContain('靠近 SU7 后再按 F');
    expect(p).toContain("if (code === 'KeyF' || code === 'Enter') advanceTalk();");
    expect(p).toContain('interact(story.promptId);');
    expect(p).toContain('tryStartBackstep(dir.x, dir.z)');
    expect(p).toContain('backstepState.playerAirHeight =');
    expect(p).toContain('startSpotApproach(auto, target.ref.id, getMapId())'); // 鼠标/触屏点场景热点：走近后 interact 交互
    expect(p).toContain('if (r.interactSpotId) interact(r.interactSpotId);');

    for (const rel of ['story/Cutscene.jsx', 'story/Ch7Cinema.jsx', 'story/EscortFlightOverlay.jsx']) {
      const src = fs.readFileSync(`src/scenes/game/${rel}`, 'utf8');
      expect(src, rel).not.toContain("e.code === 'Space'");
      expect(src, rel).toContain("e.code === 'KeyF'");
    }
  });
});

describe('跳跃躲 Boss 地面范围技能 + 后撤步无敌帧', () => {
  it('跳跃离地阈值判定与后撤无敌合并规则正确', () => {
    backstepState.playerAirHeight = 0;
    expect(canJumpDodgeGroundSkill()).toBe(false);
    expect(canGroundAoeDodge()).toBe(false);
    backstepState.playerAirHeight = 0.37;
    expect(canJumpDodgeGroundSkill()).toBe(false);
    backstepState.playerAirHeight = 0.38;
    expect(canJumpDodgeGroundSkill()).toBe(true);
    backstepState.playerAirHeight = 0;
    backstepState.invuln = 0.2;
    expect(canGroundAoeDodge()).toBe(true);
  });

  it('后撤步无敌帧期间 takeHit 完全免伤且无受击红屏，结束后恢复正常掉血', () => {
    backstepState.invuln = 0.3;
    const hurt0 = combat.hurt;
    takeHit(80, { x: 1, z: 1 });
    expect(combat.hp).toBe(800);
    expect(combat.hurt).toBe(hurt0);

    backstepState.invuln = 0;
    takeHit(20, { x: 1, z: 1 });
    expect(combat.hp).toBeLessThan(800);
  });

  it('韩戍阴火地面范围圈：玩家在圈内地面时掉血，跳起离地达标或后撤无敌时圈爆开但不掉血（真实 tickHanshuBoss）', () => {
    const runZone = (airH, invuln = 0) => {
      abortHanshuBossRuntime();
      resetBackstep();
      backstepState.playerAirHeight = airH;
      backstepState.invuln = invuln;
      hanshu.stage = 'fight';
      const px = 120 + airH * 0, pz = 120; // 固定空地测试点（避开地图怪群）
      world.x = px; world.z = pz;
      combat.hp = 800;
      hanshu.followZones = [{ x: px, z: pz, r: 2.85, delay: 0.01, t: 0, dmg: 60, fired: false }];
      // 持续推进几帧，若未炸到玩家也不让其他 Boss 招式干扰（清空 attackCooldown）
      for (let i = 0; i < 3 && hanshu.followZones.length; i++) {
        hanshu.attackCooldown = 5;
        hanshu.moveId = '';
        tickHanshuBoss(0.05);
      }
      return 800 - combat.hp;
    };
    expect(runZone(0)).toBeGreaterThan(0);   // 站地面被鬼火圈炸中
    expect(runZone(0.9)).toBe(0);            // 跳起 0.9m 越过地面火圈
    expect(runZone(0, 0.3)).toBe(0);         // 地面后撤无敌帧免炸
  });

  it('血海魔主潮震重砸（circle 范围红圈）：跳跃离地够高时命中伤害为 0，地面时命中扣血（官方 forceLordMove 驱动）', () => {
    const runSlam = (airH, invuln = 0) => {
      abortBloodseaLord();
      resetBackstep();
      backstepState.playerAirHeight = airH;
      backstepState.invuln = invuln;
      const boss = { x: 300, z: 300, yaw: 0, hp: 20000, maxHp: 20000, dead: false };
      setLordTarget(boss);
      forceLordMove('slam', 301, 300);
      let taken = 0;
      for (let i = 0; i < 40; i++) {
        tickBloodseaLord(0.05, {
          player: { x: 301, z: 300 }, // 玩家站在 Boss 重砸大圆红区正中央
          isWalkable: () => true,
          applyPlayerDamage: (dmg) => { taken += dmg; return { dealt: dmg, lethal: false }; },
        });
      }
      return taken;
    };
    expect(runSlam(0)).toBeGreaterThan(0);          // 站圈里被砸中
    expect(runSlam(0.85)).toBe(0);                  // 跳起来越过潮震范围圈
    expect(runSlam(0, 0.3)).toBe(0);                // 后撤步无敌帧内不掉血
  });
});

describe('后撤步（瞬移闪避）计时、距离、方向与冷却契约', () => {
  it('无方向输入朝身后后撤，有方向输入归一化朝输入方向', () => {
    expect(computeBackstepDir(0, 0, 0)).toEqual({ x: 0, z: -1 });
    expect(computeBackstepDir(0, 0, Math.PI / 2).x).toBeCloseTo(-1, 6);
    const d = computeBackstepDir(3, 4, 0);
    expect(d.x).toBeCloseTo(0.6, 6);
    expect(d.z).toBeCloseTo(0.8, 6);
  });

  it('0.2s 位移窗口走满 5.2m（不多不少），0.32s 无敌窗口准确结束，1.1s 冷却期间不可连发', () => {
    expect(tryStartBackstep(0, -1)).toBe(true);
    expect(tryStartBackstep(0, -1)).toBe(false); // 位移中不可重入
    let totalDist = 0;
    let steps = 0;
    while (backstepState.active && steps < 20) {
      totalDist += tickBackstep(0.05);
      steps++;
    }
    expect(totalDist).toBeCloseTo(BACKSTEP_SPEC.distance, 5);
    expect(backstepState.active).toBe(false);

    // 已推进 0.2s：无敌剩余 0.32 - 0.2 = 0.12s -> 再推进 0.05s 无敌仍在，再推进 0.1s 后无敌消失
    tickBackstep(0.05);
    expect(isPlayerInvulnerable()).toBe(true);
    tickBackstep(0.1);
    expect(isPlayerInvulnerable()).toBe(false);
    expect(tryStartBackstep(1, 0)).toBe(false); // cd 仍在（1.1 - 0.35 ≈ 0.75s）
    for (let i = 0; i < 12; i++) tickBackstep(0.1); // tickBackstep 单帧夹紧 0.1s 防后台跳变，按帧走 1.2s 清空冷却
    expect(backstepState.cd).toBe(0);
    expect(tryStartBackstep(1, 0)).toBe(true);
  });

  it('手机「闪」圆钮渲染与药瓶结构保留；1-4/5-8 切页首屏 4 槽未习得低调占位、习得后原位点亮；桌面闪按钮挂载于 GameHud', () => {
    const oldLv = combat.level;
    try {
      resetRelics();
      combat.level = 1;
      const lockedHtml = renderToString(React.createElement(MobileSkillDock));
      expect(lockedHtml).toContain('mobile-backstep-btn');
      expect(lockedHtml).toContain('aria-label="闪避"');
      expect(lockedHtml).toContain('>闪</span>');
      // 恢复老版 1-4 / 5-8 切页：首屏只显示技能 1～4（暗色低调占位，不刷「未」字），5～8 切到第 2 页显示
      expect(lockedHtml).toMatch(/<button[^>]*data-slot="0"[^>]*data-learned="false"/);
      expect(lockedHtml).not.toContain('data-slot="7"');
      expect(lockedHtml).toContain('data-testid="mobile-skill-switch"');
      expect(lockedHtml).toContain('dock-arc-pot__btn');

      combat.level = 5;
      giveRelic('skillBeng');
      const html = renderToString(React.createElement(MobileSkillDock));
      expect(html).toMatch(/<button[^>]*data-slot="0"[^>]*data-learned="true"/); // 崩击学会后原位点亮
      expect(html).toContain('data-slot="3"');
    } finally {
      combat.level = oldLv;
      resetRelics();
    }

    const hudSrc = fs.readFileSync('src/scenes/game/GameHud.jsx', 'utf8');
    expect(hudSrc).toContain('<BackstepDesktop />');
  });
});

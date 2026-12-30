import { describe, expect, it, afterEach } from 'vitest';
import { chapter } from '../story/chapter1';
import {
  METEOR_LIFE_LIMIT,
  bindMeteorQflags,
  getMeteorLifeLeft,
  getMeteorLifeUsed,
  giveMat,
  giveRelic,
  applyRelics,
} from '../story/relics';
import { ETERU_SKILL_BY_KEY } from '../skills/eteru/eteruSkillDefs';
import { requestEteruSkill, clearAllEteruRuntime } from '../skills/eteru/eteruSkillRuntime';
import { combat } from '../stores/combatStore';

describe('陨石天降：一生限 10 次（持久计数+每次提示剩余+描述写明），第 5 章地图内参悟', () => {
  afterEach(() => {
    // 恢复绑定到真实存档 qflags 并清测试计数，避免污染同进程其它测试
    bindMeteorQflags(() => chapter.qflags);
    if (chapter.qflags) delete chapter.qflags.meteorLifeUsed;
    applyRelics({});
    clearAllEteruRuntime();
    combat.toast = '';
    combat.toastAge = 0;
  });

  it('参数与描述：上限 10 次、冷却 60 秒、技能描述写明太耗费功力一生只可用 10 次', () => {
    const d = ETERU_SKILL_BY_KEY['6'];
    expect(METEOR_LIFE_LIMIT).toBe(10);
    expect(d.cd).toBe(60);
    expect(d.desc).toContain('太耗费功力，一生只可用 10 次');
  });

  it('连放 10 次每次提示「还能施展 X 次」，第 11 次被终身上限拦截且计数持久化在 qflags（读档不重置）', () => {
    const qflags = {};
    bindMeteorQflags(() => qflags);
    applyRelics({ skillYinxing: 1 });
    giveRelic('skillYinxing');
    giveMat('meteorToken', 20); // 备足令牌（消耗媒介），验证终身次数才是真正的总闸

    for (let n = 1; n <= 10; n++) {
      clearAllEteruRuntime(); // 清冷却模拟间隔 60 秒后的下一次施展（冷却本身已另测为 60s）
      combat.toast = '';
      const r = requestEteruSkill('6', { skipVisuals: true, checkRestraint: false, env: { mp: 9999, cd: 0, paused: false, talkActive: false, dead: false, inCar: false } });
      expect(r.ok, `第 ${n} 次应成功`).toBe(true);
      expect(getMeteorLifeUsed()).toBe(n);
      expect(getMeteorLifeLeft()).toBe(10 - n);
      expect(combat.toast).toContain(`还能施展 ${10 - n} 次`);
    }
    expect(qflags.meteorLifeUsed).toBe(10);

    // 第 11 次：放不出来并明确告知一生十次已尽
    clearAllEteruRuntime();
    combat.toast = '';
    const r11 = requestEteruSkill('6', { skipVisuals: true, checkRestraint: false, env: { mp: 9999, cd: 0, paused: false, talkActive: false, dead: false, inCar: false } });
    expect(r11.ok).toBe(false);
    expect(r11.lifeExhausted).toBe(true);
    expect(combat.toast).toContain('一生十次已尽');
  });
});

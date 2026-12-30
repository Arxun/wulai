import { describe, expect, it } from 'vitest';
import { ACCESSORIES, ACCESSORY_ORDER } from '../stores/itemDefs';
import { RELICS, RELIC_ORDER, RECIPES } from '../story/relics';
import { checkScript } from '../story/script';

const EXPECTED_ACCESSORY_LOCK = {
  zhouKnot: { name: '老周的平安结', plate: '/props/ui/acc-knot.png', nums: { maxHp: 10 } },
  asangKit: { name: '阿桑的旧针线包', plate: '/props/ui/acc-kit.png', nums: { healBoost: 0.1 } },
  xiaomanSpool: { name: '纸鸢线轴', plate: '/props/ui/acc-spool.png', nums: { slowResist: 0.2 } },
  oldDreamLamp: { name: '旧梦灯', plate: '/props/ui/acc-lamp.png', nums: { fogBoost: 0.1 } },
  xuanyiLeaf: { name: '井边旧叶书签', plate: '/props/ui/acc-leaf.png', nums: { maxMp: 10 } },
  pineAmulet: { name: '松纹护身坠', plate: '/props/ui/acc-pineAmulet.png', nums: { atk: 8, maxHp: 28 } },
  windIronToken: { name: '听风铁令', plate: '/props/ui/acc-windIronToken.png', nums: { atk: 14, def: 4, maxHp: 30 } },
  nightTwinBell: { name: '夜市双铃', plate: '/props/ui/acc-nightTwinBell.png', nums: { atk: 12, maxMp: 20, healBoost: 0.12 } },
  guardCopperPendant: { name: '镇岳铜佩', plate: '/props/ui/acc-guardCopperPendant.png', nums: { atk: 20, def: 7, maxHp: 36 } },
  wardenIronSeal: { name: '镇门将令', plate: '/props/ui/acc-wardenIronSeal.png', nums: { atk: 28, def: 10, maxHp: 48, healBoost: 0.1 } },
  bloodSoulPendant: { name: '血纹镇魂坠', plate: '/props/ui/acc-bloodSoulPendant.png', nums: { atk: 36, def: 13, maxHp: 64, maxMp: 20, lifesteal: 0.02, critChance: 0.05 } },
};

describe('信物与配饰文案精修回归锁', () => {
  it('剧本 checkScript 全通过，信物 id 集合与顺序不变', () => {
    expect(checkScript()).toEqual([]);
    expect(Object.keys(RELICS)).toHaveLength(30);
    expect(RELIC_ORDER).toHaveLength(30);
  });

  it('配饰名字、plate 与全部数值字段与改前完全一致', () => {
    expect(ACCESSORY_ORDER).toEqual([
      'zhouKnot', 'asangKit', 'xiaomanSpool', 'oldDreamLamp', 'xuanyiLeaf',
      'pineAmulet', 'windIronToken', 'nightTwinBell', 'guardCopperPendant', 'wardenIronSeal', 'bloodSoulPendant',
    ]);
    expect(ACCESSORY_ORDER).toHaveLength(11);
    for (const id of ACCESSORY_ORDER) {
      const spec = ACCESSORIES[id];
      const lock = EXPECTED_ACCESSORY_LOCK[id];
      expect(spec.name, id).toBe(lock.name);
      expect(spec.plate, id).toBe(lock.plate);
      const nums = {};
      for (const [k, v] of Object.entries(spec)) if (typeof v === 'number') nums[k] = v;
      expect(nums, id).toEqual(lock.nums);
    }
  });

  it('旧梦灯、阿桑针线、小满线轴口径自洽且与信物区分', () => {
    expect(ACCESSORIES.oldDreamLamp.name).toBe('旧梦灯');
    expect(RELICS.dreamLamp.name).toBe('掌灯婆婆的旧梦灯');
    expect(ACCESSORIES.oldDreamLamp.desc).toContain('灯芯');
    expect(ACCESSORIES.oldDreamLamp.desc).toContain('灯还留在门龛里');
    expect(ACCESSORIES.oldDreamLamp.desc).not.toMatch(/第.+程/);
    expect(ACCESSORIES.asangKit.desc).toContain('另找布头');
    expect(ACCESSORIES.asangKit.hint).toContain('轻便针线囊');
    expect(ACCESSORIES.xiaomanSpool.desc).toContain('下回再来帮我放');
    expect(ACCESSORIES.xiaomanSpool.desc).not.toContain('青芜');
  });

  it('六件实战配饰 hint 去攻略味，保留古风出处短句', () => {
    const six = ['pineAmulet', 'windIronToken', 'nightTwinBell', 'guardCopperPendant', 'wardenIronSeal', 'bloodSoulPendant'];
    for (const id of six) {
      expect(ACCESSORIES[id].hint).not.toMatch(/保底|掉落|第\s*\d+\s*章|来源/);
      expect(ACCESSORIES[id].hint.length).toBeGreaterThan(8);
    }
  });

  it('口诀与手抄册去剧透改名，名册/密信/玉片/固魂丹口径准确，纪念 keepsake 完好', () => {
    expect(RELICS.creed.name).toBe('未名拳理口诀');
    expect(RELICS.wulaiManual.name).toBe('拳理手抄册');
    expect(RELICS.creed.name).not.toContain('武来');
    expect(RELICS.wulaiManual.name).not.toContain('武来');
    expect(RELICS.wulaiManual.desc).not.toContain('武来');
    expect(RELICS.wulaiManual.desc).not.toContain('请山台');
    expect(RELICS.wulaiManual.desc).toContain('尚未给它起名');

    expect(RELICS.roster.name).toContain('涂改名册');
    expect(RELICS.roster.desc).toContain('晚宁');
    expect(RELICS.roster.desc).toContain('晚姝');
    expect(RELICS.roster.desc).toContain('私印');
    expect(RELICS.roster.desc).not.toContain('看不清');
    expect(RELICS.page.desc).toContain('纸槽');

    expect(RELICS.letter.desc).toContain('脚夫');
    expect(RELICS.letter.desc).toContain('核档');
    expect(RELICS.letter.desc).toContain('灶缝');
    expect(RELICS.earring.desc).toContain('木匣');
    expect(RELICS.jade.desc).toContain('小武');
    expect(RELICS.jade.desc).toContain('散符');
    expect(RELICS.soulPill.desc).toContain('只固不补');
    expect(RELICS.soulPill.desc).toContain('不可沿路乱服');

    for (const id of ['gleam', 'wulaiManual', 'hunger', 'rubbing', 'mark', 'score', 'roster', 'oldSewingKit', 'soulPill']) {
      expect(RELICS[id].keepsake).toBeTruthy();
      expect(RELICS[id].keepsake).not.toMatch(/第[一二三四五六七八九十]+程/);
    }
  });

  it('合成配方数据与真实表一致（供传闻核对）', () => {
    // 防稀疏数组回归：拼接错误多打孤立逗号会制造 undefined 空洞，进游戏遍历 canCraft 会直接白屏报错
    for (const r of RECIPES) expect(r && typeof r === 'object' && typeof r.id === 'string', 'RECIPES 存在空位/非法项').toBe(true);
    expect(new Set(RECIPES.map((r) => r.id)).size).toBe(RECIPES.length);
    const byId = Object.fromEntries(RECIPES.map((r) => [r.id, r]));
    expect(byId['mist-herb'].detail).toBe('车前草 + 雨蘑菇');
    expect(byId['mist-mite'].detail).toBe('虱囊 + 雨蘑菇');
    expect(byId['moss-water'].detail).toContain('湿苔 + 清水');
    expect(byId['ration'].detail).toContain('旧布片 + 半片干粮');
    expect(byId['mp-dew'].detail).toContain('松针 + 清水');
    expect(byId['meteor-token'].detail).toContain('陨星残铁');
  });
});

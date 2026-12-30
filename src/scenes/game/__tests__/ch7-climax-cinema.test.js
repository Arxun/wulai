import { afterEach, describe, expect, it } from 'vitest';
import { liveStats as __liveStats } from '../stores/combatStore';
function liveMaxHp() { return __liveStats().maxHp; }

const cleanAll = async () => {
  const ss = await import('../story/storyStore');
  ss.closeTalkForce();
  ss.resetStory();
  ss.setDialogueInputGuard(null);
  const cine = await import('../story/ch7CinemaStore');
  if (cine.ch7Cinema.active) cine.finishCh7Cinema({ skipped: true });
  const boss = await import('../story/ch7BossRuntime');
  boss.abortHanshuBossRuntime();
  const { unbindMonsterPack } = await import('../monsters/pack');
  unbindMonsterPack();
  const { resetCombat } = await import('../stores/combatStore');
  resetCombat();
  const { resetChapterForTests } = await import('../story/chapter1');
  resetChapterForTests();
};
afterEach(cleanAll);

describe('第四章半魂与第六七章名册一致性', () => {
  it('全剧本 checkScript 零错误', async () => {
    const { checkScript } = await import('../story/script');
    expect(checkScript()).toEqual([]);
  });

  it('姐妹重逢：争执与和解在递纸之前，三条物证分支都无冲突且最后和解信物落袋', async () => {
    const { playScript, checkScript } = await import('../story/script');
    const ss = await import('../story/storyStore');
    const { chapter, resetChapterForTests } = await import('../story/chapter1');
    const { giveRelic, hasRelic, resetRelics } = await import('../story/relics');
    expect(checkScript()).toEqual([]);

    for (const [hasLetter, hasPage] of [[true, false], [false, true], [false, false], [true, true]]) {
      ss.closeTalkForce(); ss.resetStory(); resetRelics(); resetChapterForTests();
      chapter.where = 'ch7-gate';
      chapter.ch6FoundRegisterPage = hasPage;
      if (hasLetter) giveRelic('letter');
      playScript('ch7-wanshu-meet');
      const texts = [];
      for (let g = 0; ss.story.talkId && g++ < 100; g++) {
        texts.push(ss.currentLine().text);
        ss.advanceTalk();
      }
      const joined = texts.join('\n');
      // 争执核心原句在递纸前
      expect(joined).toContain('我宁愿和你一起想办法');
      expect(joined).toContain('别再替我决定');
      expect(joined).toContain('手一直在抖');
      expect(chapter.ch7MetWanshu).toBe(true);
      expect(chapter.ch7SistersTalked).toBe(true);
      expect(hasRelic('roster')).toBe(true);
      expect(texts.some((t) => t.includes('名册副页'))).toBe(true);
      expect(texts.some((t) => t.includes('你改的？'))).toBe(!hasPage);
      expect(texts.some((t) => t.includes('她在观里旧纸槽暗格亲手拈出来'))).toBe(hasPage);
      expect(texts[texts.length - 1]).toContain('先坐下说吧');
      // 校验顺序：「我宁愿和你一起想办法」必须出现在收纸对质交接之前（对白在递纸/收纸前）
      const iArg = joined.indexOf('我宁愿和你一起想办法');
      const iMerge = joined.indexOf('交到小武手里让他收作凭据');
      expect(iArg).toBeGreaterThan(0);
      expect(iMerge).toBeGreaterThan(iArg);
    }
  });
});

describe('第五程精简主线与 7 日交割坐实设定', () => {
  it('道人接引台词包含七日封关定局仙印坐实规则，且保留御剑与灯市关键词', async () => {
    const { chapter, leaveTingfengToNightroad } = await import('../story/chapter1');
    const ss = await import('../story/storyStore');
    ss.resetStory(); ss.closeTalkForce();
    chapter.where = 'ch4-tingfeng'; chapter.askDown = true; chapter.CH05_escort_met = false;
    await leaveTingfengToNightroad();
    const parts = [];
    for (let g = 0; ss.story.talkId && g++ < 40; g++) { parts.push(ss.currentLine()?.text || ''); ss.advanceTalk(); }
    const all = parts.join('\n');
    expect(all).toContain('御');
    expect(all).toContain('灯市');
    expect(all).toContain('定局仙印');
    expect(all).toContain('坐实不可更易');
    expect(all).toContain('封关');
    expect(chapter.CH05_escort_met).toBe(true);
  });

});

describe('护魂灯芯支线 + 守门台实时 3D 过场动画与七→八接通', () => {
  it('护魂灯芯提前补魂调用 restoreHalfSoul（收固魂丹、落旗标）', async () => {
    const ch1 = await import('../story/chapter1');
    const ss = await import('../story/storyStore');
    const reg = await import('../maps/registry');
    const { grantRelicForTest } = {};
    void grantRelicForTest;
    ss.closeTalkForce(); ss.resetStory();
    // 模拟五章已服固魂丹
    ch1.grantSoulPill();
    ch1.chapter.askCost = true; ch1.chapter.CH07_soul_restored = false;
    expect(ch1.hasSoulPillProtection()).toBe(true);

    ch1.chapter.where = 'ch7-street';
    await reg.enterMap('ch7-street', { place: 'south' });
    ch1.chapter.where = 'ch7-street';
    ch1.interact('ch7Wick');
    for (let g = 0; ss.story.talkId && g++ < 20;) ss.advanceTalk();
    expect(ch1.chapter.picked.ch7Wick).toBe(true);

    ch1.chapter.where = 'ch7-gate';
    await reg.enterMap('ch7-gate', { place: 'south' });
    ch1.chapter.where = 'ch7-gate';
    ch1.interact('ch7SoulLamp');
    for (let g = 0; ss.story.talkId && g++ < 40;) ss.advanceTalk();
    expect(ch1.chapter.CH07_soul_restored).toBe(true);
    expect(ch1.isHalfSoulMissing()).toBe(false);
    expect(ch1.hasSoulPillProtection()).toBe(false);
    // 固魂丹被收回
    const { hasRelic } = await import('../story/relics');
    expect(hasRelic('soulPill')).toBe(false);
  });


  it('韩戍高细节 3D 建模：多关节玄甲部件与长戈齐全，身高约 2.8 米压迫感实体', async () => {
    const { buildHanshuModel } = await import('../story/Ch7HanshuBoss');
    const THREE = await import('three');
    const m = buildHanshuModel();
    let meshCount = 0;
    m.root.traverse((o) => { if (o.isMesh) meshCount += 1; });
    expect(meshCount).toBeGreaterThanOrEqual(70);
    const box = new THREE.Box3().setFromObject(m.root);
    const height = box.max.y - box.min.y;
    expect(height).toBeGreaterThan(2.5);
    expect(height).toBeLessThan(3.5);
    expect(m.spear).toBeTruthy();
    expect(m.armR).toBeTruthy();
    expect(m.forearmR).toBeTruthy();
    expect(m.legL).toBeTruthy();
    expect(m.legR).toBeTruthy();
    expect(m.skirtPlates.length).toBe(8);
    // 长戈模型几何长度（含 3.1m 长杆与刃尖）超过 3 米
    const sb = new THREE.Box3().setFromObject(m.spear);
    expect(sb.max.z - sb.min.z).toBeGreaterThan(3.0);
  });

  it('主线铁律：韩戍必须玩家亲手打死（真实近战扣血至 0）才触发坠血海过场，点主线绝不直接动画代过', async () => {
    const ch1 = await import('../story/chapter1');
    const ss = await import('../story/storyStore');
    const reg = await import('../maps/registry');
    const cine = await import('../story/ch7CinemaStore');
    const boss = await import('../story/ch7BossRuntime');
    const { bindMonsterPack, makeMonsterState } = await import('../monsters/pack');
    const { tickMonster } = await import('../monsters/sim');
    const { world, combat } = await import('../stores/combatStore');
    const { MONSTER_KINDS } = await import('../monsters/kinds');

    ch1.chapter.where = 'ch7-gate';
    ch1.chapter.ch7MetWanshu = true; ch1.chapter.ch7SistersTalked = true;
    ch1.chapter.CH07_soul_restored = false;
    ch1.chapter.picked.ch7HanshuDefeated = false;
    ch1.chapter.picked.ch7HoldDone = false;
    const { grantWeapon, equipWeapon, liveStats } = await import('../stores/combatStore');
    combat.level = 25;
    grantWeapon('storm'); equipWeapon('storm');
    const stInit = liveStats();
    combat.hp = stInit.maxHp; combat.mp = stInit.maxMp;
    await reg.enterMap('ch7-gate', { place: 'south' });
    ch1.chapter.where = 'ch7-gate';

    // 模拟浏览器开启 Boss 时 Monters 订阅 bump 后重建怪表：搭一个跟真实 pack 一样的怪表容器
    const rawBoss = boss.makeHanshuEntity();
    const pack = [rawBoss];
    bindMonsterPack(pack);

    ch1.interact('ch7RiftSurge');
    // 未补魂时先播短引魂对话（不是 cinema 直接过场！），对话过程中韩戍尚未开打
    expect(cine.ch7Cinema.active).toBe(false);
    expect(ss.story.talkId).toBeTruthy();
    for (let g = 0; ss.story.talkId && g < 40; g++) { g++; ss.advanceTalk(); }
    expect(ch1.chapter.CH07_soul_restored).toBe(true);
    // 对话完进入真 Boss 战而非过场
    expect(boss.isCh7HanshuFightActiveFlag()).toBe(true);
    expect(cine.ch7Cinema.active).toBe(false);
    expect(boss.hanshu.stage).toBe('intro');

    // intro 2s 结束进 fight
    for (let i = 0; i < 50 && boss.hanshu.stage === 'intro'; i++) boss.tickHanshuBoss(0.05);
    expect(boss.hanshu.stage).toBe('fight');
    expect(rawBoss.spawned).toBe(true);

    // 测试 Boss 招式命中玩家会真实扣血（站进 slam 红圈不走）
    world.paused = false;
    ss.closeTalkForce();
    const hp0 = combat.hp;
    combat.hp = liveMaxHp();
    world.x = boss.hanshu.x; world.z = boss.hanshu.z;
    boss.hanshu.moveId = 'slam';
    boss.hanshu.moveDur = 2.85;
    boss.hanshu.moveT = 2.85 * 0.61;
    boss.hanshu.warnYaw = 0;
    boss.hanshu._hitFired = {};
    boss.tickHanshuBoss(0.016);
    expect(combat.hp).toBeLessThan(hp0);
    expect(combat.dead).toBe(false);

    // 把玩家放到韩戍正前方 2 米，模拟连续真实近战劈砍（走 sim.js 公共受击扣血段，不直接改 boss.hp）
    const hpBeforeMelee = boss.hanshu.hp;
    for (let swing = 0; swing < 800 && boss.hanshu.stage === 'fight'; swing++) {
      // 玩家保持距离近身持续输出，血量低时补满专注验证击杀链（另单测战败保护）
      combat.hp = liveMaxHp(); // 本用例专测击杀链；玩家生存与战败保护在下一用例专项测
      world.x = boss.hanshu.x;
      world.z = boss.hanshu.z + 1.8;
      world.yaw = Math.atan2(boss.hanshu.x - world.x, boss.hanshu.z - world.z);
      world.move = 'skill';
      world.striking = true;
      rawBoss.hitLock = 0;
      tickMonster(rawBoss, {}, { dt: 0.016, dtRaw: 0.016, camera: null, frame: swing + 1 });
      boss.tickHanshuBoss(0.016);
      if (rawBoss.hp < boss.hanshu.maxHp * 0.999 && boss.hanshu.hp === boss.hanshu.maxHp) {
        throw new Error('sim 扣了实体血但未同步到 hanshu.hp');
      }
    }
    world.striking = false;
    expect(boss.hanshu.hp).toBeLessThan(hpBeforeMelee); // 真被玩家砍死/砍伤
    expect(rawBoss.hp).toBeLessThanOrEqual(0);
    expect(boss.hanshu.hp).toBeLessThanOrEqual(0); // hanshu.hp 必须与实体同步归零
    expect(rawBoss.dead).toBe(true);

    // 再 tick 一帧让 Boss 状态机感知 hp<=0 进入 victory（或上面循环已进 victory）
    boss.tickHanshuBoss(0.05);
    expect(boss.hanshu.stage).toBe('victory');
    expect(ch1.chapter.picked.ch7HanshuDefeated).toBe(true);

    // victory 动画 ~2.7s 后自动接「晚宁推青芜坠血海」后段过场（中间无对话时）
    for (let i = 0; i < 60 && !cine.ch7Cinema.active; i++) boss.tickHanshuBoss(0.05);
    expect(cine.ch7Cinema.active).toBe(true);
    const ids = cine.ch7Cinema.shots.map((s) => s.id);
    expect(ids).toEqual(['ambush', 'pushFall', 'sisterAnchored', 'stairOpen']); // 不含韩戍假打斗镜头

    // 一路按空格/点击点完所有过场字幕 → 全部点完落 ch8-fall，半魂归体、旗标齐全
    const totalLines = cine.ch7Cinema.shots.reduce((sum, s) => sum + s.lines.length, 0);
    let steps = 0;
    const visited = new Set();
    while (cine.ch7Cinema.active && steps < 200) {
      const shot = cine.ch7Cinema.shots[cine.ch7Cinema.shotIndex];
      const before = `${cine.ch7Cinema.shotIndex}:${cine.ch7CinemaLineIndex()}`;
      visited.add(`${shot.id}:${cine.ch7CinemaLineIndex()}`);
      cine.advanceCh7Cinema();
      if (cine.ch7Cinema.active) {
        const after = `${cine.ch7Cinema.shotIndex}:${cine.ch7CinemaLineIndex()}`;
        expect(after !== before).toBe(true);
      }
      steps++;
    }
    expect(visited.size).toBe(totalLines);
    expect(cine.ch7Cinema.active).toBe(false);
    for (let i = 0; i < 50 && reg.getMapId() !== 'ch8-fall'; i++) {
      await new Promise((r) => setTimeout(r, 20));
    }
    expect(reg.getMapId()).toBe('ch8-fall');
    expect(ch1.chapter.CH07_soul_restored).toBe(true);
    expect(ch1.chapter.picked.ch7FallLiveDone).toBe(true);
    void MONSTER_KINDS;
  });

  it('韩戍 Boss 战败保护：打输绝不进坏结局也不扣经验装备，可「先撤去练级」或「原地再战」，之后可再次挑战', async () => {
    const ch1 = await import('../story/chapter1');
    const ss = await import('../story/storyStore');
    const reg = await import('../maps/registry');
    const boss = await import('../story/ch7BossRuntime');
    const { bindMonsterPack } = await import('../monsters/pack');
    const { combat, world, grantWeapon, equipWeapon } = await import('../stores/combatStore');
    grantWeapon('storm'); equipWeapon('storm'); // 本用例测 Boss 战败面板，提前备好武器跳过木杖赠杖对话

    ch1.chapter.where = 'ch7-gate';
    ch1.chapter.ch7MetWanshu = true; ch1.chapter.ch7SistersTalked = true;
    ch1.chapter.CH07_soul_restored = true;
    ch1.chapter.picked.ch7HanshuDefeated = false;
    await reg.enterMap('ch7-gate', { place: 'south' });
    ch1.chapter.where = 'ch7-gate';

    const rawBoss = boss.makeHanshuEntity();
    bindMonsterPack([rawBoss]);

    ch1.interact('ch7RiftSurge');
    expect(boss.isCh7HanshuFightActiveFlag()).toBe(true); // 已补魂直接开打，不弹过场
    for (let i = 0; i < 50 && boss.hanshu.stage === 'intro'; i++) boss.tickHanshuBoss(0.05);

    // 战期间 hotspots 清空，门牌 leaveGateToStreet 被拦截
    expect(ch1.spots().length).toBe(0);
    await ch1.leaveGateToStreet();
    expect(reg.getMapId()).toBe('ch7-gate');

    // 模拟玩家被打空血（如 1 血站在顿戈圈内被扫中）
    combat.hp = 2;
    world.x = boss.hanshu.x; world.z = boss.hanshu.z;
    boss.hanshu.moveId = 'slam'; boss.hanshu.moveDur = 2.85; boss.hanshu.moveT = 2.85 * 0.62;
    boss.hanshu._hitFired = {}; boss.hanshu.warnYaw = 0;
    boss.tickHanshuBoss(0.016);
    expect(boss.hanshu.stage).toBe('wipe');
    expect(combat.dead).toBe(false);
    expect(combat.hp).toBeGreaterThan(0);
    expect(ch1.chapter.picked.ch7HanshuDefeated).toBeFalsy(); // 没打死韩戍不算过关
    expect(ch1.chapter.picked.ch7HoldDone).toBeFalsy();
    // 绝不被送去 ch8-fall 或 ch9 结局
    expect(reg.getMapId()).toBe('ch7-gate');

    // 1) 选原地满状态再战
    const lvBefore = combat.level;
    expect(boss.chooseHanshuWipe('retry')).toBe(true);
    expect(boss.hanshu.stage).toBe('fight');
    const maxHp = liveMaxHp();
    expect(combat.hp).toBe(maxHp);
    expect(rawBoss.hp).toBeGreaterThan(0);

    // 2) 再次被打进 wipe 后选撤退去练级
    combat.hp = 1;
    world.x = boss.hanshu.x; world.z = boss.hanshu.z;
    boss.hanshu.moveId = 'slam'; boss.hanshu.moveDur = 2.85; boss.hanshu.moveT = 2.85 * 0.62;
    boss.hanshu._hitFired = {}; boss.hanshu.warnYaw = 0;
    boss.tickHanshuBoss(0.016);
    expect(boss.hanshu.stage).toBe('wipe');
    expect(boss.chooseHanshuWipe('retreat')).toBe(true);
    expect(boss.isCh7HanshuFightActiveFlag()).toBe(false);
    expect(combat.level).toBe(lvBefore); // 经验等级分文不扣
    expect(ch1.chapter.picked.ch7HanshuDefeated).toBeFalsy();
    expect(ch1.spots().some((s) => s.id === 'ch7RiftSurge')).toBe(true); // 主线热点回来，随时可再挑战
    ss.closeTalkForce();
  });

  it('晚宁坠血海后段过场：更详细的血海描述文案 + 大血坑浮块/后仰回头/衣角滑脱动作曲线正确，跳过也补魂进八章', async () => {
    const ch1 = await import('../story/chapter1');
    const reg = await import('../maps/registry');
    const cine = await import('../story/ch7CinemaStore');

    ch1.chapter.where = 'ch7-gate';
    ch1.chapter.ch7SistersTalked = true;
    ch1.chapter.CH07_soul_restored = false;
    ch1.chapter.picked.ch7HoldDone = false;
    await reg.enterMap('ch7-gate', { place: 'south' });
    ch1.chapter.where = 'ch7-gate';

    // 直接触发后段过场入口（韩戍已死后调用的同一个函数）
    expect(ch1.startFallCinemaFlow()).toBe(true);
    const shotIds = cine.ch7Cinema.shots.map((s) => s.id);
    expect(shotIds).toEqual(['ambush', 'pushFall', 'sisterAnchored', 'stairOpen']);
    // 出发点在旧城门门庭（z 为负值、靠近 z=-56 旧城门），不在 z=+15 的南边广场
    expect(cine.GATE_TRI.wanshu.z).toBeLessThan(-30);
    expect(cine.BLOOD_PIT_POS.z).toBeLessThan(-38);

    // 详细血海文案校验：8 句以上，包含血海感官描写、浮石崩起、衣角滑脱、血雨红雨等细节，篇幅大幅加长
    const pf = cine.ch7Cinema.shots.find((s) => s.id === 'pushFall');
    expect(pf.lines.length).toBeGreaterThanOrEqual(8);
    const allText = pf.lines.map((l) => l.text).join('\n');
    expect(allText.length).toBeGreaterThan(420);
    expect(allText).toContain('血海');
    expect(allText).toContain('衣角');
    expect(allText).toContain('滑脱');
    expect(allText).toContain('石');

    const goShot = (id, tSec) => {
      const idx = cine.ch7Cinema.shots.findIndex((s) => s.id === id);
      cine.ch7Cinema.shotIndex = idx;
      cine.ch7Cinema.shotT = tSec;
      cine.tickCh7Cinema(0.001);
      return cine.cinemaPose;
    };

    let p = goShot('pushFall', 0.9);
    expect(p.qingwu.x).toBeLessThan(-2.5); // 青芜被推出扑线

    p = goShot('pushFall', 5.0);
    expect(p.bloodPit).toBeGreaterThan(0.3); // 大血坑张开
    expect(p.rocksUp).toBeGreaterThan(0.3); // 大浮块崩起悬浮

    p = goShot('pushFall', 11.2);
    expect(p.bloodPit).toBeGreaterThan(0.9);
    expect(p.rocksUp).toBeGreaterThan(0.85);
    expect(Math.abs(p.wanning.tiltX)).toBeGreaterThan(0.25); // 晚宁明显倾倒
    expect(p.wanning.y).toBeLessThan(0); // 正在下坠

    p = goShot('pushFall', 13.5);
    expect(p.cloth.visible).toBe(true); // 小武抓住衣角
    expect(p.wanning.visible).toBe(true); // 晚宁悬在血面上可见
    expect(p.player.z).toBeGreaterThan(cine.BLOOD_PIT_POS.z + 2.0); // 小武扑到血坑南岸边缘
    expect(p.player.z).toBeLessThan(cine.BLOOD_PIT_POS.z + 3.8); // 没踩进血池中心

    p = goShot('pushFall', 21.8);
    expect(p.wanning.y).toBeLessThan(-1.4); // 沉入血池液面以下
    expect(p.bloodErupt).toBeGreaterThan(1.4); // 血浪吞没爆发高峰

    p = goShot('pushFall', 23.2);
    expect(p.wanning.visible).toBe(false); // 完全沉入血池关闭渲染
    expect(p.rocksUp).toBeGreaterThan(0.95); // 大石浮块仍留在血坑上方漂浮

    // 晚姝金链拽跪
    p = goShot('sisterAnchored', 0.25);
    const lx = p.wanshu.x;
    p = goShot('sisterAnchored', 1.4);
    expect(p.wanshu.x).toBeGreaterThan(lx);
    expect(p.wanshu.y).toBeLessThan(0);
    expect(p.wanshu.tiltX).toBeGreaterThan(0.45);

    // 旧门阶升起
    p = goShot('stairOpen', 4.0);
    expect(p.stairOpen).toBeGreaterThan(0.3);

    // 跳过也补魂、落 ch8-fall
    cine.skipCh7Cinema();
    expect(cine.ch7Cinema.active).toBe(false);
    expect(ch1.chapter.CH07_soul_restored).toBe(true);
    expect(ch1.chapter.picked.ch7FallLiveDone).toBe(true);
    for (let i = 0; i < 50 && reg.getMapId() !== 'ch8-fall'; i++) {
      await new Promise((r) => setTimeout(r, 20));
    }
    expect(reg.getMapId()).toBe('ch8-fall');
  });

  it('装备铁律：第 8 章之前刷的怪不掉血棘魔剑；铁铺三点不用铜钱免费升当前武器一档，封顶血棘魔剑；木杖赠雷纹刀可去铁铺升血棘魔剑、不覆盖好武器', async () => {
    const ch1 = await import('../story/chapter1');
    const ss = await import('../story/storyStore');
    const reg = await import('../maps/registry');
    const boss = await import('../story/ch7BossRuntime');
    const { MONSTER_KINDS } = await import('../monsters/kinds');
    const { MAPS } = await import('../maps/registry');
    const { combat, resetCombat, grantWeapon, equipWeapon } = await import('../stores/combatStore');
    const { resetRelics, matCount } = await import('../story/relics');

    // 1) 遍历第八章之前所有地图的 buildMonsters，没有任何怪掉落血棘魔剑
    const lateMaps = new Set(['ch8-fall', 'ch8-bloodsea', 'ch8-stele-maze', 'ch8-steps', 'ch9-well', 'ch9-night', 'ch9-pine']);
    for (const [id, entry] of Object.entries(MAPS)) {
      if (lateMaps.has(id)) continue;
      const mod = await entry.load();
      const map = mod.default || mod;
      for (const m of map.buildMonsters()) {
        const spec = MONSTER_KINDS[m.kind];
        expect(spec?.drop?.blood || 0, `${id} 的怪 ${m.kind} 在第 8 章前掉了血棘魔剑`).toBe(0);
      }
    }

    // 2) 铁铺三点免费升一档：0 铜钱也能连升，依次 wood->iron->frost->ember->storm->blood 封顶
    resetCombat(); resetRelics();
    ch1.chapter.where = 'ch7-street';
    await reg.enterMap('ch7-street', { place: 'south' });
    ch1.chapter.where = 'ch7-street';

    expect(combat.weapon).toBe('wood');
    const spots0 = ch1.spots().filter((s) => ['ch7SmithLow', 'ch7SmithHigh', 'ch7SmithRare'].includes(s.id));
    expect(spots0.length).toBe(3); // 保留铁铺 3 个点位

    ch1.interact('ch7SmithLow');
    expect(combat.weapon).toBe('iron');
    ch1.interact('ch7SmithHigh');
    expect(combat.weapon).toBe('frost');
    ch1.interact('ch7SmithRare');
    expect(combat.weapon).toBe('ember');
    ch1.interact('ch7SmithLow');
    expect(combat.weapon).toBe('storm');
    ch1.interact('ch7SmithHigh');
    expect(combat.weapon).toBe('blood');
    expect(combat.owned.blood).toBe(true);
    expect(matCount('coin')).toBe(0); // 全程没花一枚铜钱

    // 满档再升不变化、返回 false
    expect(ch1.upgradeCh7WeaponFree()).toBe(false);
    expect(combat.weapon).toBe('blood');
    expect(ch1.spots().find((s) => s.id === 'ch7SmithLow').label).toContain('已满档');
    void grantWeapon; void equipWeapon;

    // 1.5) 非线性铁铺：雷纹刀在 Boss 战外随时可免费升血棘魔剑（非必经前置）
    resetCombat();
    grantWeapon('storm'); equipWeapon('storm');
    expect(ch1.upgradeCh7WeaponFree()).toBe(true);
    expect(combat.weapon).toBe('blood');

    // 2) 玩家拿木杖：点主线播赠雷纹刀保底对话，播完装备雷纹刀并【直接开打】韩戍（雷纹刀即保底，不强制去铁铺）
    resetCombat();
    boss.abortHanshuBossRuntime();
    expect(combat.weapon).toBe('wood');
    ch1.chapter.where = 'ch7-gate';
    ch1.chapter.ch7MetWanshu = true; ch1.chapter.ch7SistersTalked = true;
    ch1.chapter.CH07_soul_restored = true;
    ch1.chapter.picked.ch7HanshuDefeated = false;
    ch1.chapter.picked.ch7HoldDone = false;
    await reg.enterMap('ch7-gate', { place: 'south' });
    ch1.chapter.where = 'ch7-gate';

    ch1.interact('ch7RiftSurge');
    expect(ss.story.talkId).toBeTruthy(); // 有晚姝立绘在场的赠雷纹刀对话
    const texts = [];
    for (let g = 0; ss.story.talkId && g++ < 20;) { texts.push(ss.currentLine()?.text || ''); ss.advanceTalk(); }
    expect(texts.join('').includes('雷纹刀')).toBe(true);
    expect(texts.join('').includes('血棘魔剑')).toBe(true);
    expect(combat.weapon).toBe('storm');
    expect(combat.owned.storm).toBe(true);
    expect(boss.isCh7HanshuFightActiveFlag()).toBe(true); // 雷纹刀保底，播完直接开打

    boss.retreatHanshuBoss();
    ss.closeTalkForce();

    // 3) 玩家已经有雷纹刀：不重复赠刀、不覆盖玩家自己的武器，直接开打
    resetCombat();
    grantWeapon('storm'); equipWeapon('storm');
    ch1.interact('ch7RiftSurge');
    expect(ss.story.talkId).toBe(''); // 无需赠杖对话
    expect(combat.weapon).toBe('storm');
    expect(boss.isCh7HanshuFightActiveFlag()).toBe(true);
  });

});

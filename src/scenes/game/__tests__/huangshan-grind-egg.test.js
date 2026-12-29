import { afterEach, describe, expect, it } from 'vitest';

const clean = async () => {
  const ss = await import('../story/storyStore');
  ss.closeTalkForce();
  ss.resetStory();
  const { resetChapterForTests } = await import('../story/chapter1');
  resetChapterForTests();
  const { resetCombat } = await import('../stores/combatStore');
  resetCombat();
};
afterEach(clean);

describe('黄山步道练级图与血棘魔剑彩蛋', () => {
  it('黄山怪表：普通怪成群（均衡后补到 34 上限）+ 玄甲天魁与赤鳞魇龙双小 Boss，无怪掉血剑', async () => {
    const { buildMonsters } = await import('../maps/huangshan/pack');
    const { balanceMonsterPack } = await import('../monsters/wildBalance');
    const { MONSTER_KINDS } = await import('../monsters/kinds');
    const mapMod = await import('../maps/huangshan/map');
    const map = mapMod.default || mapMod;

    const raw = buildMonsters();
    const rawCommons = raw.filter((m) => !MONSTER_KINDS[m.kind]?.boss);
    const rawBosses = raw.filter((m) => MONSTER_KINDS[m.kind]?.boss);
    expect(rawCommons.length).toBeGreaterThanOrEqual(18);
    expect(rawBosses.map((b) => b.kind).sort()).toEqual(['titan', 'wyrm']);

    const balanced = balanceMonsterPack(raw, 'huangshan', map);
    const bCommons = balanced.filter((m) => !MONSTER_KINDS[m.kind]?.boss);
    const bBosses = balanced.filter((m) => MONSTER_KINDS[m.kind]?.boss);
    expect(bCommons.length).toBeGreaterThan(rawCommons.length);
    expect(bCommons.length).toBeLessThanOrEqual(34);
    expect(bCommons.length).toBeGreaterThanOrEqual(28); // 怪比较多、适合练级
    expect(bBosses.length).toBe(2); // 小 Boss 不被克隆
    for (const m of balanced) expect(MONSTER_KINDS[m.kind].drop?.blood || 0).toBe(0);
  });

  it('去下一程（乱石坡）的出入口挪到地图与路线的最底端尽头，不再卡在半路', async () => {
    const { LINKS } = await import('../maps/links');
    const ch1 = await import('../story/chapter1');
    const reg = await import('../maps/registry');
    const ss = await import('../story/storyStore');

    const gNext = LINKS.huangshan.leave.find((g) => g.to === 'ch4-luanshi');
    expect(gNext).toBeTruthy();
    // 路线 PATH 最末端为 (4,-120)，门牌必须在路线底端 z<-112 且贴近路线末端，不能在半路 z≈-42
    expect(gNext.z).toBeLessThan(-112);
    expect(Math.hypot(gNext.x - 4, gNext.z - (-120))).toBeLessThan(4);
    expect(LINKS.huangshan.land.north.z).toBeLessThan(-110);

    // 真实来回切图验证（出口 id 未改）
    ch1.chapter.where = 'huangshan';
    ch1.chapter.climbed = false;
    await reg.enterMap('huangshan', { place: 'south' });
    ch1.chapter.where = 'huangshan';
    await ch1.leaveHuangshan();
    expect(reg.getMapId()).toBe('ch4-luanshi');
    while (ss.story.talkId) ss.advanceTalk();

    await ch1.returnFromLuanshi();
    expect(reg.getMapId()).toBe('huangshan');
    expect(ch1.chapter.where).toBe('huangshan');
  });

  it('血棘魔剑彩蛋：西北山坳有古剑可交互，触发晚宁/青芜立绘在场的专属拔剑剧情后获得并自动装备', async () => {
    const ch1 = await import('../story/chapter1');
    const ss = await import('../story/storyStore');
    const reg = await import('../maps/registry');
    const { combat } = await import('../stores/combatStore');

    ch1.chapter.where = 'huangshan';
    ch1.chapter.beat = 'envoy';
    ch1.chapter.picked.ch4BloodSwordEggTaken = false;
    await reg.enterMap('huangshan', { place: 'south' });
    ch1.chapter.where = 'huangshan';
    ch1.chapter.picked.ch4BloodSwordEggTaken = false;

    const sp = ch1.spots().find((s) => s.id === 'huangshanBloodSwordEgg');
    expect(sp).toBeTruthy();
    ch1.interact('huangshanBloodSwordEgg');
    expect(ss.story.talkId).toBeTruthy();

    const names = new Set();
    const texts = [];
    for (let g = 0; ss.story.talkId && g++ < 40;) {
      const l = ss.currentLine();
      if (l?.name) names.add(l.name);
      texts.push(l?.text || '');
      ss.advanceTalk();
    }
    expect(names.has('晚宁')).toBe(true);
    expect(names.has('青芜')).toBe(true);
    expect(texts.join('')).toContain('棘饮山血');
    expect(combat.owned.blood).toBe(true);
    expect(combat.weapon).toBe('blood');
    expect(ch1.chapter.picked.ch4BloodSwordEggTaken).toBe(true);
    expect(ch1.spots().some((s) => s.id === 'huangshanBloodSwordEgg')).toBe(false);

    // 不会重复触发再拿一把
    ch1.interact('huangshanBloodSwordEgg');
    expect(ss.story.talkId).toBe('');
  });

  it('Boss 建模优化：玄甲天魁配套巨剑生成与手骨挂载增强函数可正常执行', async () => {
    const THREE = await import('three');
    const { makeBossGreatsword, attachBossSkinAndWeapon } = await import('../monsters/HuangshanBossExtras');
    const g = makeBossGreatsword();
    let meshes = 0;
    g.traverse((o) => { if (o.isMesh) meshes += 1; });
    expect(meshes).toBeGreaterThanOrEqual(8);

    const root = new THREE.Group();
    const hand = new THREE.Group();
    hand.name = 'HandR';
    root.add(hand);
    const skinMat = new THREE.MeshStandardMaterial();
    const bodyMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), skinMat);
    bodyMesh.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(24 * 3).fill(0.5), 3));
    root.add(bodyMesh);
    const fakeActor = { root };
    attachBossSkinAndWeapon(fakeActor, 'titan');
    expect(hand.children.length).toBeGreaterThan(0); // 巨剑已挂到手骨上
    attachBossSkinAndWeapon(fakeActor, 'titan'); // 幂等不重复挂
    expect(hand.children.length).toBe(1);
  });
});

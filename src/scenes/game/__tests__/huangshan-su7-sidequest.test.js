import { afterEach, beforeEach, describe, expect, it } from 'vitest';

function makeMemStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
  };
}

function makePlayerStub() {
  return {
    pos: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } },
    vel: { set() {} },
    knock: { set() {} },
    yaw: 0,
    air: false,
    vy: 0,
    charging: false,
    charge: 0,
  };
}

const clean = async () => {
  const { resetGameSession } = await import('../stores/gameSession');
  resetGameSession();
  const ss = await import('../story/storyStore');
  ss.closeTalkForce();
  const ch1 = await import('../story/chapter1');
  ch1.resetChapterForTests();
  const rt = await import('../vehicles/runtime');
  rt.vehicle.inCar = false;
  rt.vehicle.near = false;
  rt.vehicle.ready = false;
  rt.vehicle.driveSpeed = 0;
};

beforeEach(clean);
afterEach(clean);

describe('黄山步道支线「崖下铁车」：角落 SU7 触发、剧情、发奖、持久化与禁车边界', () => {
  it('角落坐标在边界内、缓坡可站、避开南北门/落点/主线站位与车身 OBB，且车侧热点可达', async () => {
    const { SU7_CORNER } = await import('../maps/huangshan/layout');
    const { terrainHeight, groundMeshHeight, nearestPath } = await import('../maps/huangshan/heightfield');
    const { fitCarToGround } = await import('../vehicles/carGround');
    const { resolvePlayerObstacles } = await import('../maps/huangshan/obstacles');
    const { LINKS } = await import('../maps/links');
    const rt = await import('../vehicles/runtime');

    expect(Math.abs(SU7_CORNER.x)).toBeLessThan(120);
    expect(Math.abs(SU7_CORNER.z)).toBeLessThan(120);
    // 真正偏离主路的角落（离主路 > 30m）
    expect(nearestPath(SU7_CORNER.x, SU7_CORNER.z).dist).toBeGreaterThan(30);
    // 远离南北门牌与落点
    for (const g of LINKS.huangshan.leave) {
      expect(Math.hypot(SU7_CORNER.x - g.x, SU7_CORNER.z - g.z)).toBeGreaterThan(60);
    }
    for (const land of Object.values(LINKS.huangshan.land)) {
      expect(Math.hypot(SU7_CORNER.x - land.x, SU7_CORNER.z - land.z)).toBeGreaterThan(60);
    }

    expect(Number.isFinite(terrainHeight(SU7_CORNER.x, SU7_CORNER.z))).toBe(true);
    const fit = fitCarToGround(SU7_CORNER.x, SU7_CORNER.z, SU7_CORNER.yaw, 1, 0.06);
    expect(Math.abs(fit.pitch)).toBeLessThan(0.08);
    expect(Math.abs(fit.roll)).toBeLessThan(0.08);

    // 热点与站立点在车身 OBB 外不被推挤，且距车心小于上车距离 5m
    const carOBB = { carX: SU7_CORNER.x, carZ: SU7_CORNER.z, carYaw: SU7_CORNER.yaw };
    const spotChk = resolvePlayerObstacles(SU7_CORNER.spotX, SU7_CORNER.spotZ, { car: carOBB });
    expect(spotChk.hit).toBe(false);
    expect(Math.hypot(SU7_CORNER.spotX - SU7_CORNER.x, SU7_CORNER.spotZ - SU7_CORNER.z)).toBeLessThan(rt.CAR_INTERACT_DIST);
  });

  it('完整支线流程：未领前不能开车也不能召唤；靠近热点触发专属对白；完整播完才发 SU7 且原地可上车、热点移除', async () => {
    const ch1 = await import('../story/chapter1');
    const ss = await import('../story/storyStore');
    const reg = await import('../maps/registry');
    const rt = await import('../vehicles/runtime');
    const rideMod = await import('../story/ride');
    const { combat, world } = await import('../stores/combatStore');
    const { SU7_CORNER } = await import('../maps/huangshan/layout');

    reg.setMapId('huangshan');
    ch1.chapter.where = 'huangshan';
    ch1.chapter.climbed = false;
    await reg.enterMap('huangshan', { place: 'south' });
    ch1.chapter.where = 'huangshan';
    ss.closeTalkForce();

    // 车本身先在黄山场景就绪（模拟预载完成），但未 grant 前 near=true 也不给开
    rt.vehicle.ready = true;
    rt.placeSu7At(SU7_CORNER.x, SU7_CORNER.z, SU7_CORNER.yaw);
    world.x = SU7_CORNER.spotX;
    world.z = SU7_CORNER.spotZ;
    rt.updateCarProximity(world.x, world.z);

    expect(rideMod.hasSu7()).toBe(false);
    expect(rt.toggleSu7Entry(world.x, world.z, makePlayerStub())).toBe(false);
    expect(rt.vehicle.inCar).toBe(false);
    expect(rt.summonVehicleForPlayer(world.x, world.z, 0)).toBe(false);
    expect(combat.toast).toBe('还没有这辆车');

    // 热点存在且不吃缓存陈旧：完成后必须消失
    const spot = ch1.spots().find((s) => s.id === 'huangshanSu7Car');
    expect(spot).toBeTruthy();
    expect(spot.reach).toBeGreaterThanOrEqual(3.4);

    // 第一次触发，播到中途强关（模拟读档/中断）：不发奖、不置完成旗标、热点仍在
    ch1.interact('huangshanSu7Car');
    expect(ss.story.talkId).toBeTruthy();
    for (let i = 0; i < 4 && ss.story.talkId; i++) ss.advanceTalk();
    ss.closeTalkForce();
    expect(rideMod.hasSu7()).toBe(false);
    expect(ch1.chapter.picked[SU7_CORNER.flag]).toBeFalsy();
    expect(ch1.spots().some((s) => s.id === 'huangshanSu7Car')).toBe(true);

    // 第二次触发并完整看完：收集文本查禁词与人物出场，播完发 SU7
    ch1.interact('huangshanSu7Car');
    expect(ss.story.talkId).toBeTruthy();
    const forbidden = ['方向感', '失向', '风是从哪边', '风不说了', '献祭', '旧约', '守门', '来城', '不见村', '青芜', '山神', '下山'];
    let wanLines = 0;
    let guard = 0;
    const allText = [];
    while (ss.story.talkId && guard++ < 80) {
      const t = ss.story.text || '';
      allText.push(t);
      for (const w of forbidden) expect(t.includes(w), `台词含禁词 ${w}: ${t}`).toBe(false);
      expect((ss.story.choices || []).length).toBeLessThanOrEqual(3);
      if (ss.story.portrait && ss.story.portrait.includes('wanning.jpg')) {
        wanLines++;
        expect(ss.story.speaker).toBe('晚宁');
        // 有头像立绘在场（castStage 舞台归位或剧情点立绘）：chapterView().wanPose 非空
        const cv = ch1.chapterView();
        expect(cv.wanPose).toBeTruthy();
      }
      ss.advanceTalk();
    }
    expect(ss.story.talkId).toBe('');
    expect(wanLines).toBeGreaterThanOrEqual(4);
    const joined = allText.join('\n');
    expect(joined).toContain('落石');
    expect(joined).toContain('气囊');
    expect(joined).toContain('车机');

    expect(rideMod.hasSu7()).toBe(true);
    expect(ch1.chapter.picked[SU7_CORNER.flag]).toBe(true);
    // 车就留在原地角落，不瞬移去出生台
    expect(rt.vehicle.carX).toBeCloseTo(SU7_CORNER.x, 4);
    expect(rt.vehicle.carZ).toBeCloseTo(SU7_CORNER.z, 4);
    expect(rt.vehicle.carYaw).toBeCloseTo(SU7_CORNER.yaw, 4);

    // 热点立即消失（缓存 key 生效），重复 interact 不再弹对话
    expect(ch1.spots().some((s) => s.id === 'huangshanSu7Car')).toBe(false);
    ch1.interact('huangshanSu7Car');
    expect(ss.story.talkId).toBe('');

    // 原地可上车 / 下车，按 V 在黄山可召到身边
    expect(rt.vehicle.near).toBe(true);
    const ps = makePlayerStub();
    expect(rt.toggleSu7Entry(world.x, world.z, ps)).toBe(true);
    expect(rt.vehicle.inCar).toBe(true);
    expect(rt.toggleSu7Entry(world.x, world.z, ps)).toBe(true); // 下车
    expect(rt.vehicle.inCar).toBe(false);
    expect(rt.summonVehicleForPlayer(SU7_CORNER.x + 3, SU7_CORNER.z + 3, 0)).toBe(true);
  });

  it('存档写入与读档往返：su7 所有权与支线 picked 旗标一并恢复；climbed 重定向不恢复隐形 inCar', async () => {
    const ch1 = await import('../story/chapter1');
    const ss = await import('../story/storyStore');
    const reg = await import('../maps/registry');
    const rt = await import('../vehicles/runtime');
    const saves = await import('../stores/saveStore');
    const rideMod = await import('../story/ride');
    const { getPlayerState } = await import('../stores/gameSession');
    const THREE = await import('three');
    const { SU7_CORNER } = await import('../maps/huangshan/layout');

    getPlayerState(() => ({
      pos: new THREE.Vector3(SU7_CORNER.x + 2, 0, SU7_CORNER.z + 2),
      vel: new THREE.Vector3(),
      knock: new THREE.Vector3(),
      yaw: 0, camYaw: 0, camPitch: 0.3, camDist: 6, camEyeY: 1.3,
    }));
    reg.setMapId('huangshan');
    ch1.chapter.where = 'huangshan';
    ch1.chapter.climbed = false;
    await reg.enterMap('huangshan', { place: true });
    ch1.chapter.where = 'huangshan';
    ss.closeTalkForce();

    ch1.startHuangshanSu7Scene();
    let guard = 0;
    while (ss.story.talkId && guard++ < 80) ss.advanceTalk();
    expect(rideMod.hasSu7()).toBe(true);

    const mem = makeMemStorage();
    const w = saves.saveToSlot(0, mem);
    expect(w.ok).toBe(true);

    // 打乱内存态后读档
    rideMod.setSu7Owned(false);
    ch1.chapter.picked[SU7_CORNER.flag] = false;
    const r = await saves.loadSlot(0, mem);
    expect(r.ok).toBe(true);
    expect(rideMod.hasSu7()).toBe(true);
    expect(ch1.chapter.picked[SU7_CORNER.flag]).toBe(true);
  });

  it('幽灵车防护：非可停车地图不弹 near、不允许上车，但车内按 F 仍可下车；切图自动退出 inCar', async () => {
    const rt = await import('../vehicles/runtime');
    const reg = await import('../maps/registry');
    const rideMod = await import('../story/ride');
    rideMod.grantSu7();
    rt.vehicle.ready = true;

    // 黄山允许（保持 uiControls 既有行为：非车内不强制要求 ready）
    reg.setMapId('huangshan');
    rt.placeSu7At(10, 10, 0);
    rt.updateCarProximity(10, 10);
    expect(rt.vehicle.near).toBe(true);
    expect(rt.toggleSu7Entry(10, 10, makePlayerStub())).toBe(true);
    expect(rt.vehicle.inCar).toBe(true);
    expect(rt.toggleSu7Entry(10, 10, makePlayerStub())).toBe(true);
    expect(rt.vehicle.inCar).toBe(false);

    // 切到非停车地图：near 强制 false，靠近残留坐标也上不了车（loadMap 确保 activeMap 可解析下车落脚）
    await reg.loadMap('bujian');
    reg.setMapId('bujian');
    rt.placeSu7At(10, 10, 0);
    rt.updateCarProximity(10, 10);
    expect(rt.vehicle.near).toBe(false);
    expect(rt.toggleSu7Entry(10, 10, makePlayerStub())).toBe(false);
    expect(rt.vehicle.inCar).toBe(false);

    // 即使外部状态在禁停图置成 inCar，按 F 也能下车
    rt.vehicle.inCar = true;
    expect(rt.toggleSu7Entry(10, 10, makePlayerStub())).toBe(true);
    expect(rt.vehicle.inCar).toBe(false);
  });
});

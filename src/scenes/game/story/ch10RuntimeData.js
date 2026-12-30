/**
 * 第十章 3D 舞台视觉运行时状态（纯可变对象，由 chapter10.js 写入目标值，场景组件每帧平滑插值，不进存档）。
 * 立绘卡位置/透明度、血海潮面高度、地府门隙裂口宽度、封门金锁亮灭、引魂石灯、白岑金令光柱、古约祖碑金字、
 * 天光暖色/灾难暗雾与闪光全部由这里驱动，实现「有动效的过场与正片」。
 */
export const ch10Rt = {
  activeMap: '',
  // 角色位置（ch10-gate 与 ch10-well 各自读对应槽位）
  positions: {
    qingwu: { x: -2.2, z: -9.0, tx: -2.2, tz: -9.0, map: 'ch10-gate', hidden: false },
    luchen: { x: 4.0, z: -11.0, tx: 4.0, tz: -11.0, map: 'ch10-gate', hidden: false },
    wanshu: { x: -15.5, z: -20.5, tx: -15.5, tz: -20.5, map: 'ch10-gate', hidden: false },
    wanning: { x: 2.5, z: -30.0, tx: 2.5, tz: -30.0, map: 'ch10-gate', hidden: false },
    xie: { x: -21.5, z: 5.0, tx: -21.5, tz: 5.0, map: 'ch10-gate', hidden: false },
  },
  qingwuOpacity: 1,
  qingwuTargetOpacity: 1,
  wanshuBound: 1, // 1=仍绑定（红光锁纹），0=解绑
  wanshuTargetBound: 1,
  lampsLit: [1, 1, 1, 1], // 4 盏引魂石灯亮度 0..1
  lampsTarget: [1, 1, 1, 1],
  bloodTideY: -2.4, // 血海潮面高度（结局三涌上来）
  bloodTideTargetY: -2.4,
  gateRift: 0.35, // 地府门隙裂口张开比例 0..1
  gateRiftTarget: 0.35,
  sealChains: 1, // 封门金锁亮度/数量比例 0..1
  sealChainsTarget: 1,
  ancientSteleGlow: 0, // 古约总纲金字亮起 0..1
  ancientSteleTarget: 0,
  baienPillar: 0, // 白岑金令光柱强度 0..1
  baienPillarTarget: 0,
  darkness: 0, // 灾难暗雾程度 0..1（压暗天光、染暗红）
  darknessTarget: 0,
  dawnWarmth: 0, // 结局四云海日出暖金程度 0..1
  dawnWarmthTarget: 0,
  seasonK: -1, // 四季蒙太奇：-1 无，0 春 1 夏 2 秋 3 冬
  flashT: 0, // 雷罚/断针/开门屏幕闪光剩余秒数
  flashColor: '#ffffff',
  pulseT: 0, // 轻交互点击反馈光环计时
  leftClothVisible: false, // 结局一：石栏上只缝了一半的旧衣裳是否可见
  soulsVisible: 0, // 引魂残魂剪影可见数量 0..6
  soulsTarget: 0,
  soulsRise: 0, // 残魂走向云海日出并散去进度 0..1
};

export function ch10MoveRole(who, x, z, map) {
  const p = ch10Rt.positions[who];
  if (!p) return;
  p.map = map || (map !== undefined ? map : p.map);
  p.hidden = false;
  p.tx = x; p.tz = z;
  if (Math.hypot(p.x - x, p.z - z) > 40) { p.x = x; p.z = z; } // 跨图瞬移直接就位
}

export function ch10ApplyStage(cfg = {}) {
  if (!cfg) return;
  if (cfg.qingwuOpacity !== undefined) ch10Rt.qingwuTargetOpacity = cfg.qingwuOpacity;
  if (cfg.wanshuBound !== undefined) ch10Rt.wanshuTargetBound = cfg.wanshuBound;
  if (cfg.lamps !== undefined) ch10Rt.lampsTarget = cfg.lamps.slice(0, 4);
  if (cfg.bloodTideY !== undefined) ch10Rt.bloodTideTargetY = cfg.bloodTideY;
  if (cfg.gateRift !== undefined) ch10Rt.gateRiftTarget = cfg.gateRift;
  if (cfg.sealChains !== undefined) ch10Rt.sealChainsTarget = cfg.sealChains;
  if (cfg.ancientSteleGlow !== undefined) ch10Rt.ancientSteleTarget = cfg.ancientSteleGlow;
  if (cfg.baienPillar !== undefined) ch10Rt.baienPillarTarget = cfg.baienPillar;
  if (cfg.darkness !== undefined) ch10Rt.darknessTarget = cfg.darkness;
  if (cfg.dawnWarmth !== undefined) ch10Rt.dawnWarmthTarget = cfg.dawnWarmth;
  if (cfg.seasonK !== undefined) ch10Rt.seasonK = cfg.seasonK;
  if (cfg.leftCloth !== undefined) ch10Rt.leftClothVisible = Boolean(cfg.leftCloth);
  if (cfg.souls !== undefined) ch10Rt.soulsTarget = cfg.souls;
  if (cfg.soulsRise !== undefined) ch10Rt.soulsRise = cfg.soulsRise;
  if (cfg.flash) { ch10Rt.flashT = 0.55; ch10Rt.flashColor = cfg.flash; }
  if (cfg.pos) {
    for (const k of Object.keys(cfg.pos)) {
      const p = cfg.pos[k];
      const rp = ch10Rt.positions[k];
      if (!rp) continue;
      if (p === null) {
        // pos 设为 null 约定为该角色本步离场隐藏立牌
        rp.hidden = true;
      } else if (Array.isArray(p)) {
        const wasHidden = Boolean(rp.hidden);
        rp.hidden = false;
        rp.tx = p[0];
        rp.tz = p[1];
        if (p[2]) rp.map = p[2];
        if (wasHidden) { rp.x = rp.tx; rp.z = rp.tz; }
      }
    }
  }
}

export function ch10ResetStage() {
  ch10Rt.qingwuTargetOpacity = 1; ch10Rt.qingwuOpacity = 1;
  ch10Rt.wanshuTargetBound = 1; ch10Rt.wanshuBound = 1;
  ch10Rt.lampsTarget = [1, 1, 1, 1];
  ch10Rt.bloodTideTargetY = -2.4; ch10Rt.bloodTideY = -2.4;
  ch10Rt.gateRiftTarget = 0.35; ch10Rt.gateRift = 0.35;
  ch10Rt.sealChainsTarget = 1; ch10Rt.sealChains = 1;
  ch10Rt.ancientSteleTarget = 0; ch10Rt.ancientSteleGlow = 0;
  ch10Rt.baienPillarTarget = 0; ch10Rt.baienPillar = 0;
  ch10Rt.darknessTarget = 0; ch10Rt.darkness = 0;
  ch10Rt.dawnWarmthTarget = 0; ch10Rt.dawnWarmth = 0;
  ch10Rt.seasonK = -1;
  ch10Rt.flashT = 0; ch10Rt.pulseT = 0;
  ch10Rt.leftClothVisible = false;
  ch10Rt.soulsTarget = 0; ch10Rt.soulsVisible = 0; ch10Rt.soulsRise = 0;
  for (const p of Object.values(ch10Rt.positions)) p.hidden = false;
}

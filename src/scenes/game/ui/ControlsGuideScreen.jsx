import { useState } from 'react';
import { getSightCutoutEnabled, setSightCutoutEnabled } from '../hero/sightCutout';

/**
 * 系统菜单「操作指南」页（含画面遮挡透视开关与键鼠操作说明）。
 * 原底部常驻长串提示已收进这里，画面底部不再摆放说明文字与模式切换按钮。
 * 所有键位与 Player.jsx / skills/keybinds.js 默认绑定一致（玩家改键后以「技能」页为准）。
 */
const GUIDE_SECTIONS = [
  {
    title: '行走与镜头',
    rows: [
      ['W A S D', '前后左右移动（方向键同效）'],
      ['Shift', '奔跑；跑起来后按住 Shift 点 A / D 可漂移锁向'],
      ['Space', '纯跳跃（不翻对话、不开箱）：落地按住蓄力跳更高；跳起后可越过 Boss 地面红圈范围技能'],
      ['L', '闪（瞬移闪避）：有方向输入朝该方向瞬移闪身，无输入向后闪约 5.2m；带 0.32s 无敌帧可穿技能，冷却 1.1s（手机点「闪」钮）'],
      ['拖动鼠标', '按住鼠标左键或右键拖动画面旋转镜头（手机手指划屏同效）；滚轮调整远近'],
    ],
  },
  {
    title: '物攻招式与习得',
    rows: [
      ['J / 左键点怪', '普攻连段：刺 → 劈 → 砍 → 旋。左键轻点怪物自动追上去连续普攻（手机轻点怪同效）；按 J 原地朝前出招，空中 J 下砸'],
      ['E', '回旋斩：谢孤鸿传授习得（得他古松未名心法后安静歇脚时触发传功剧情，剧情结束即学会）。原地旋斩一圈，耗蓝 16，冷却 10s'],
      ['K / 右键', '崩击：开「山道东侧宝箱」得秘籍《崩山诀》习得，2.4× 重击破阵（耗蓝 14）'],
      ['R', '武来：第 4 章请山台主线悟得。大范围清群主力（主段 6.5× + 火坑持续灼烧，耗蓝 28，冷却 30s；试玩模式随时可用）'],
    ],
  },
  {
    title: '内功习得、共鸣与药品',
    rows: [
      ['改键说明', '内功与术法均用快捷键释放，屏幕不摆额外技能条。按 Esc 进「技能」页可自由改键，支持绑到数字 1–8 等按键'],
      ['T', '金刚护体（Lv.10 自动领悟）：防御 +60%，默认 T 键（可自行改键）'],
      ['G', '回春诀（Lv.15 自动领悟）：每秒回 5% 最大生命持续 20s，默认 G 键（可自行改键）'],
      ['B', '聚气诀（宝箱秘籍）：在「黄山步道」旧行路标旁开隐藏旧木匣得《聚气归元诀》习得，默认 B 键，持续回蓝'],
      ['C', '锐金诀（剧情习得）：第 5 程夜市落幕后随剧情得谢孤鸿传授，默认 C 键，攻击 +35%'],
      ['金身锐锋', '金刚护体与锐金诀同时生效时：暴击率 +10%（普攻、外功、武来、术法全吃，首次双开有轻提示）'],
      ['Q / 左上药瓶', '按 Q 直接喝快捷药（或点左上角 Q 药瓶）；在背包道具栏点「立即服用」或双击丹药也能直接喝'],
    ],
  },
  {
    title: '术法习得与陨石天降',
    rows: [
      ['1–6 术法', '默认键 1–6：风刃斩(1, Lv.2) · 冰霜新星(2, Lv.7) · 雷暴落顶(3, Lv.12) · 裂天斩(4, 秘籍) · 霜岚双刃(5, 秘籍) · 陨石天降(6, 剧情)。每个键都能在「技能」页改成 1–8 或别的键'],
      ['4', '裂天斩：开「旧更铺小柜」得《裂天剑诀》习得（需先帮石六打完最后一遍更）'],
      ['5', '霜岚·双刃：开碑阵迷宫深处的秘藏石函（其中一只）得《霜岚双诀》习得'],
      ['6 · 陨石天降', '第 6 程天都观外院·观星台，在古星图石盘前触发镇星引星事件，以山印自行参悟习得（首悟得 3 枚旧陨星令）。一生限用 10 次，CD 60 秒'],
      ['陨星令', '陨石天降每次释放消耗 1 枚陨星令（CD 60 秒、耗蓝 12，一生最多施展 10 次）。令牌可用陨星残铁 ×2 在材料页合成，日常随身携带上限 10 枚'],
      ['合成补令', '打各地普通小怪都会掉「陨星残铁」（黄山掉率 15%、其余 8%），在「背包 → 材料」页用陨星残铁 ×2 合成陨星令 ×1（背包满 10 不可再合）'],
      ['底部快捷栏', 'PC 底部贴底一排：武功 3 格 + 内功 2 格 + 术法 4 格；未习得只显示空槽与按键角标，学会后自动点亮图标，键位随改键同步'],
    ],
  },
  {
    title: '载具与加速',
    rows: [
      ['系统菜单「召唤车辆」/ V', '拥有车后，在系统栏右侧点「召唤车辆」（或户外按 V）把车召到身边空地；支持多张户外山路跨图召唤'],
      ['F', '靠近 SU7 上车；坐在车里按 F 下车（手机点「上车 / 下车」圆钮）'],
      ['Shift / 手机「漂」钮', '漂移甩尾：只有按住漂移键才进漂移，单推方向摇杆只正常转向不漂移'],
      ['Ctrl / 手机氮气钮', '氮气加速（开车漂移积攒氮气）'],
      ['画质切换', '系统栏右侧「流畅 / 高清」：离线 APK 默认高清（高像素比+1024阴影+2048贴图），卡热可一键切流畅'],
    ],
  },
  {
    title: '对话、系统与存档',
    rows: [
      ['光标与点击 / F', '指怪变红色小剑、指对话 NPC 变对话气泡、指宝箱/掉落/补给变小手掌。轻点目标自动追击或走过去交互/拾取；轻点空白处不移动不乱挥刀，按 WASD/方向键（手机推摇杆）随时接管走位。按 F 也可交互'],
      ['点击 / F（回车）', '对话与过场字幕中点击窗口或按 F 推进下一句；出现分支选项时须鼠标点选，空格绝不翻页'],
      ['Esc', '对话中关闭对话；平时打开 / 关闭本系统菜单（也可点左上角头像）'],
      ['全屏 / 退出全屏', 'Mac：Control + Command + F（也可按 Esc 打开本菜单，点底部「退出全屏」；F11 在 Mac 默认是音量键）；Windows：F11。退出游戏可在系统菜单底部点「退出游戏」（桌面版直接退出应用）'],
      ['背包 / 技能 / 存档', '背包换装与选药；技能页调内功与改键；存档页手动存读档（不会自动覆盖手动槽）'],
    ],
  },
];

export default function ControlsGuideScreen() {
  const [sightOn, setSightOn] = useState(() => getSightCutoutEnabled());
  const toggleSight = () => {
    const next = !getSightCutoutEnabled();
    setSightCutoutEnabled(next);
    setSightOn(next);
  };
  return (
    <div className="paper-guide" aria-label="操作指南">
      <section className="paper-guide__card" style={{ marginBottom: 12 }}>
        <h3 className="paper-guide__title">画面与遮挡透视</h3>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <span className="paper-guide__desc" style={{ flex: 1, minWidth: 200 }}>
            屋檐、摊棚、残碑墙挡住人物时，以 20% 透明薄纱透视隐约露出人物（不拉近放大人物，立牌与地面不受影响）
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={sightOn}
            aria-label="建筑遮挡透视窗开关"
            onClick={toggleSight}
            style={{
              padding: '6px 14px',
              borderRadius: 6,
              cursor: 'pointer',
              border: sightOn ? '1px solid rgba(217, 173, 90, 0.75)' : '1px solid rgba(150, 140, 120, 0.45)',
              background: sightOn ? 'rgba(217, 173, 90, 0.22)' : 'rgba(120, 115, 105, 0.12)',
              color: sightOn ? '#e8c77e' : '#9e9688',
              fontWeight: 700,
              fontSize: 13,
              minWidth: 76,
            }}
          >
            {sightOn ? '已开启' : '已关闭'}
          </button>
        </div>
      </section>
      <div className="paper-guide__intro">
        以下为主键盘与鼠标默认操作。技能与内功按键可在顶部「技能」页自行改绑；系统菜单打开期间游戏已暂停。
      </div>
      <div className="paper-guide__grid">
        {GUIDE_SECTIONS.map((sec) => (
          <section key={sec.title} className="paper-guide__card">
            <h3 className="paper-guide__title">{sec.title}</h3>
            <ul className="paper-guide__list">
              {sec.rows.map(([key, desc]) => (
                <li key={key} className="paper-guide__row">
                  <kbd className="paper-guide__kbd">{key}</kbd>
                  <span className="paper-guide__desc">{desc}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

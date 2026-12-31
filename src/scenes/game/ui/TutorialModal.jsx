import { memo, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { world } from '../stores/combatStore';
import { closeTutorial, subscribeTutorial, tickTutorialPending, tutorialState, openTutorialNow } from './tutorialStore';

const CARDS = [
  {
    title: '走路、交互与躲技能',
    lines: [
      'W A S D 移动，按住鼠标拖动画面转视角，滚轮拉近拉远。',
      '空格就是跳跃（按住空格蓄力跳更高），跳起能躲开 Boss 地面红圈范围技能。',
      'F 或鼠标直接点击场景里的 NPC、箱子、门牌即可交互（对话/开箱/拾取）；对话中点击窗口或按 F 翻页。',
      'L 闪（瞬移闪避）：按方向键/推摇杆朝该方向瞬移闪身，不按方向向后闪；带短暂无敌帧可穿技能，手机点右侧「闪」钮。',
    ],
  },
  {
    title: '出剑与招式',
    lines: [
      'J 或鼠标左键普攻连段（刺 → 劈 → 砍 → 旋），左键点在怪物身上直接砍。',
      'K 或鼠标右键崩击、E 回旋斩、空中 J 下砸、R 大招「武来」都要后续习得/悟得后才会用。',
    ],
  },
  {
    title: '内功与术法：快捷键释放、自由改键',
    lines: [
      '内功学会后按快捷键开启（默认 T / G / B / C），术法默认按 1–6 释放，都不占屏幕摆格子。',
      '想换顺手键位（比如数字 1–8）随时按 Esc 进「技能」页改绑；按 Q 键或点左上角药瓶直接喝药。',
    ],
  },
  {
    title: '刷药、背包与存档',
    lines: [
      '背包（道具栏）里点丹药可按「立即服用」直接喝，或双击使用；点「设为快捷药」换 Q 键用药。',
      '路上多打怪会掉丹药，山道练级处小怪刷新快、药掉得多，多攒些药带在身上后面用。',
    ],
  },
];

function TutorialModal() {
  const [rev, setRev] = useState(tutorialState.rev);
  const [remain, setRemain] = useState(0);
  const remainRef = useRef(0);

  useEffect(() => subscribeTutorial(() => setRev(tutorialState.rev)), []);

  // 轮询 pending：对白/选项结束且无其它暂停时自动弹出（首次出半山居）
  useEffect(() => {
    const id = setInterval(() => tickTutorialPending(), 180);
    return () => clearInterval(id);
  }, []);

  // 3 秒防误关倒计时：必须用墙钟时间（弹窗打开时 world.paused=true，游戏 dt 不走）
  useEffect(() => {
    if (!tutorialState.open) {
      remainRef.current = 0;
      setRemain(0);
      return undefined;
    }
    const unlockAt = Date.now() + 3000;
    const tick = () => {
      const leftMs = unlockAt - Date.now();
      const sec = leftMs > 0 ? Math.max(1, Math.ceil(leftMs / 1000)) : 0;
      remainRef.current = leftMs > 0 ? sec : 0;
      setRemain(leftMs > 0 ? sec : 0);
    };
    tick();
    const id = setInterval(tick, 100);
    return () => clearInterval(id);
  }, [tutorialState.open]);

  useEffect(() => {
    if (!tutorialState.open) return undefined;
    const prevPaused = world.paused;
    world.paused = true;
    const onKey = (e) => {
      if (e.code === 'Escape' || e.code === 'Enter' || e.code === 'KeyF') {
        // 倒计时内也必须 preventDefault + stopPropagation，否则会漏给 GameHud 触发打开系统菜单
        e.preventDefault();
        e.stopPropagation();
        if (remainRef.current <= 0 && !e.repeat) closeTutorial();
      }
      if (e.code === 'Space') {
        // 吞掉空格防关闭瞬间误蓄力跳跃（Player 在 paused 时本就不动，这里再兜一层）
        e.stopPropagation();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      world.paused = prevPaused;
      window.removeEventListener('keydown', onKey, true);
    };
  }, [tutorialState.open]);

  void rev;
  if (typeof document === 'undefined' || !tutorialState.open) return null;

  const portalHost = document.querySelector('.mobile-view-rotator') || document.querySelector('.frame.wide') || document.body;
  return createPortal(
    <div
      className="tutorial-modal-mask"
      role="dialog"
      aria-modal="true"
      aria-label="新手操作教学"
      data-close-lock={remain > 0 ? '1' : '0'}
      onClick={() => { if (remainRef.current <= 0) closeTutorial(); }}
    >
      <div className="tutorial-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="tutorial-modal-kicker">初入山道 · 上路小引</div>
        <h2 className="tutorial-modal-title">出半山居了，先交代几句路上用的本事</h2>
        <p className="tutorial-modal-lead">
          山下的路不好走，记住这几件够用。这份说明以后随时能再看：按 <b>Esc</b>（或点左上角头像）打开系统菜单，里面新增了 <b>「操作指南」</b> 一栏。
        </p>
        <div className="tutorial-modal-grid">
          {CARDS.map((c) => (
            <section key={c.title} className="tutorial-modal-box">
              <h3>{c.title}</h3>
              {c.lines.map((t, i) => <p key={i}>{t}</p>)}
            </section>
          ))}
        </div>
        <div className="tutorial-modal-foot">
          <span className="tutorial-modal-hint">
            {remain > 0 ? `请先看清操作说明，${remain} 秒后可关闭` : '点击窗口外或按 F / Esc 关闭 · 系统栏「操作指南」随时可查'}
          </span>
          <button
            type="button"
            className="tutorial-modal-btn"
            disabled={remain > 0}
            onClick={(e) => {
              e.stopPropagation();
              if (remainRef.current > 0) return;
              closeTutorial();
            }}
          >
            {remain > 0 ? `记下了，上路！（${remain}s）` : '记下了，上路！'}
          </button>
        </div>
      </div>
    </div>,
    portalHost,
  );
}

export { openTutorialNow };

export default memo(TutorialModal);

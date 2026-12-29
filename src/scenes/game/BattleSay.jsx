import { memo, useEffect, useRef, useState } from 'react';
import { battleSayView, tickBattleSay } from './stores/battleSayStore';
import { story } from './story/storyStore';
import { combat, world } from './stores/combatStore';
import { cutscene } from './story/cutsceneStore';

/**
 * 非阻塞战斗喊话窄字幕（无头像、两端渐隐暗带、点击穿透，自动按时长消隐）。
 * 渲染在 GameHud 内，与 .talk 同一个游戏显示容器坐标系，横竖屏旋转时一起转。
 */
function BattleSay({ mobile = false }) {
  const [view, setView] = useState(() => battleSayView());
  const lastSig = useRef('');

  useEffect(() => {
    const tick = () => {
      const dialogueOpen = Boolean(story.talkId) || Boolean(cutscene.active);
      tickBattleSay(0.05, {
        dialogueOpen,
        cutsceneActive: Boolean(cutscene.active),
        paused: Boolean(world.paused || combat.dead),
      });
      const next = battleSayView();
      const sig = `${next.rev}|${next.hidden ? 1 : 0}|${next.current?.id || 0}`;
      if (sig !== lastSig.current) {
        lastSig.current = sig;
        setView(next);
      }
    };
    tick();
    const id = setInterval(tick, 50);
    return () => clearInterval(id);
  }, []);

  if (!view.current || view.hidden) return null;

  return (
    <div
      className={`battle-say${mobile ? ' battle-say--mobile' : ''}`}
      data-testid="battle-say"
      aria-live="off"
    >
      {view.current.speaker ? <span className="battle-say__speaker">{view.current.speaker}</span> : null}
      <span className="battle-say__text">{view.current.text}</span>
    </div>
  );
}

export default memo(BattleSay);

import { memo, useEffect, useRef, useState } from 'react';
import { chapter } from '../story/chapter1';
import { story } from '../story/storyStore';
import { relicSnapshot } from '../story/relics';
import { hasSu7 } from '../story/ride';
import { ch8Snapshot } from '../story/ch8Bridge';
import { buildJournal } from '../story/journalData';
import { cutscene } from '../story/cutsceneStore';
import { flightOverlay } from '../story/escortFlightOverlayStore';
import { ch7Cinema } from '../story/ch7CinemaStore';
import { vehicle } from '../vehicles/runtime';

/**
 * 右上角主线任务指引（可一键折叠成小胶囊，极窄不挡视野）。
 * - 数据直接复用游戏「记事」buildJournal 的 mainGoal（title / mapHint / detail），跟系统菜单「记事」里的主线目标完全一致；
 * - 0.4s 节流轮询，仅当主线文本或隐藏条件变化时才 setState，不空转重渲染；
 * - 对话中、CG/御剑/第七章过场中、开车时自动让位隐藏；折叠状态用 sessionStorage 记住本次会话偏好。
 */
export function readMainGoalSnapshot() {
  try {
    const built = buildJournal(chapter, {
      relics: relicSnapshot(),
      ch8: ch8Snapshot() || undefined,
      flags: { hasSu7: hasSu7() },
    });
    const g = built?.mainGoal || {};
    return {
      title: g.title || '继续推进主线',
      detail: g.detail || '',
      mapHint: g.mapHint || '',
    };
  } catch {
    return { title: '继续推进主线', detail: '', mapHint: '' };
  }
}

export function shouldHideMainGoalTracker() {
  return Boolean(
    story.talkId ||
    cutscene.active ||
    flightOverlay.active ||
    ch7Cinema.active ||
    vehicle.inCar
  );
}

function loadInitialFolded() {
  try {
    return typeof sessionStorage !== 'undefined' && sessionStorage.getItem('wulai.mgoal.folded') === '1';
  } catch {
    return false;
  }
}

function MainGoalTracker() {
  const [folded, setFolded] = useState(loadInitialFolded);
  const [view, setView] = useState(() => ({ goal: readMainGoalSnapshot(), hidden: shouldHideMainGoalTracker() }));
  const sigRef = useRef('');

  useEffect(() => {
    const update = () => {
      const hidden = shouldHideMainGoalTracker();
      const goal = hidden ? null : readMainGoalSnapshot();
      const sig = hidden ? '__hidden__' : `${goal.title}|${goal.mapHint}`;
      if (sig !== sigRef.current) {
        sigRef.current = sig;
        setView({ goal: goal || view.goal, hidden });
      }
    };
    sigRef.current = `${view.goal.title}|${view.goal.mapHint}`;
    update();
    const id = setInterval(update, 400);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggle = () => {
    setFolded((prev) => {
      const next = !prev;
      try { sessionStorage.setItem('wulai.mgoal.folded', next ? '1' : '0'); } catch { /* ignore */ }
      return next;
    });
  };

  if (view.hidden || !view.goal) return null;

  if (folded) {
    return (
      <button
        type="button"
        className="mgoal mgoal--folded"
        onClick={toggle}
        aria-expanded={false}
        aria-label={`展开主线任务指引：${view.goal.title}`}
        title={`主线：${view.goal.title}${view.goal.mapHint ? `（${view.goal.mapHint}）` : ''} · 点击展开`}
      >
        <span className="mgoal__tag">主线</span>
        <span className="mgoal__chev" aria-hidden>▸</span>
      </button>
    );
  }

  return (
    <div
      className="mgoal"
      role="region"
      aria-label="主线任务指引"
      title={`${view.goal.detail || view.goal.title}${view.goal.mapHint ? `\n地点：${view.goal.mapHint}` : ''}`}
    >
      <div className="mgoal__row">
        <span className="mgoal__tag" aria-hidden>主线</span>
        <span className="mgoal__title">{view.goal.title}</span>
        <button
          type="button"
          className="mgoal__fold-btn"
          onClick={toggle}
          aria-expanded={true}
          aria-label="收起主线任务指引"
          title="收起主线指引"
        >
          <span className="mgoal__chev" aria-hidden>▾</span>
        </button>
      </div>
      {view.goal.mapHint ? <div className="mgoal__hint">{view.goal.mapHint}</div> : null}
    </div>
  );
}

export default memo(MainGoalTracker);

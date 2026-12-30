import { useEffect, useState } from 'react';
import { GameIcon } from './gameIcons';
import {
  skillLearnState,
  subscribeSkillLearnToast,
  tickSkillLearnToast,
  dismissCurrentSkillLearn,
} from './skillLearnToastStore';
import './skillLearnToast.css';

/**
 * 技能习得精简鎏金提示：仅「图标 + 习得 xxx 技能」（比普通纯文字提示精致一点，但框体小巧不占屏幕）。
 * 注意：直接渲染在 GameHud 树内（与 .battle-say / .talk 同一坐标系），绝不 portal 到 document.body，
 * 否则手机竖屏旋转 90° 时其它 HUD 都转、唯独它不跟着转。
 */
export default function SkillLearnToast({ mobile = false }) {
  const [, setVer] = useState(0);

  useEffect(() => {
    const unsub = subscribeSkillLearnToast(() => setVer((v) => v + 1));
    const id = setInterval(() => tickSkillLearnToast(0.1), 100);
    return () => { unsub(); clearInterval(id); };
  }, []);

  const cur = skillLearnState.current;
  if (!cur) return null;

  const fadeOutStart = cur.dur - 0.4;
  const opacity = cur.age > fadeOutStart ? Math.max(0, (cur.dur - cur.age) / 0.4) : 1;

  return (
    <div
      className={`skill-learn-banner${cur.age < 0.25 ? ' is-entering' : ''}${mobile ? ' skill-learn-banner--mobile' : ''}`}
      style={{ '--sk-c': cur.color, opacity, pointerEvents: opacity > 0.2 ? 'auto' : 'none' }}
      role="status"
      aria-live="polite"
      aria-label={`习得 ${cur.skillName} 技能`}
      onClick={() => dismissCurrentSkillLearn()}
      title="点击关闭"
    >
      <div className="skill-learn-banner__frame">
        <div className="skill-learn-banner__shine" aria-hidden="true" />
        <span className="skill-learn-banner__icon">
          <GameIcon name={cur.icon} color={cur.color} />
        </span>
        <span className="skill-learn-banner__text">
          习得 <b className="skill-learn-banner__name">{cur.skillName}</b> 技能
          {skillLearnState.queue.length > 0 && <em className="skill-learn-banner__count">+{skillLearnState.queue.length}</em>}
        </span>
      </div>
    </div>
  );
}

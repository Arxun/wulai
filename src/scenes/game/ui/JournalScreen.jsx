import { useState } from 'react';
import { chapter } from '../story/chapter1';
import { relicSnapshot } from '../story/relics';
import { hasSu7 } from '../story/ride';
import { ch8Snapshot } from '../story/ch8Bridge';
import { buildJournal, MAP_NAMES_CN } from '../story/journalData';

/**
 * 系统菜单「记事」页：只显示主线任务 + 已接到且未完成的支线任务（可有多个）；传闻秘方不显示，由玩家自行探索。
 * 打开系统菜单时世界已暂停，组件挂载时读一次 chapter 与背包/第八章快照即可。
 */
export default function JournalScreen({ pc = false } = {}) {
  const [{ data, currentMapName }] = useState(() => {
    const built = buildJournal(chapter, {
      relics: relicSnapshot(),
      ch8: ch8Snapshot() || undefined,
      flags: { hasSu7: hasSu7() },
    });
    return { data: built, currentMapName: MAP_NAMES_CN[chapter.where] || chapter.where || '' };
  });
  const { mainGoal, sideQuests, oneWayWarnings } = data;

  return (
    <div className="paper-guide" aria-label="记事" data-testid="journal-screen">
      <div className="paper-guide__intro" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <span>这里记着当前的主线任务，以及你已经接下还没办完的所有支线。菜单开启期间战斗已暂停。</span>
        {currentMapName ? (
          <span style={{ fontSize: 12, color: '#f3d998', whiteSpace: 'nowrap' }}>当前所在：{currentMapName}</span>
        ) : null}
      </div>

      {/* ① 主线任务 */}
      <section className="paper-guide__card" style={{ marginBottom: 12 }} aria-label="主线任务" data-testid="journal-main-goal">
        <h3 className="paper-guide__title">一 · 主线任务</h3>
        <div style={{ fontSize: 17, fontWeight: 700, color: '#f3d998', letterSpacing: '0.06em', marginBottom: 6 }}>
          {mainGoal.title}
        </div>
        <p className="paper-guide__desc" style={{ margin: '0 0 10px', lineHeight: 1.75, fontSize: 13.5 }}>
          {mainGoal.detail}
        </p>
        {mainGoal.mapHint ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 12 }}>
            <span style={{ color: 'rgba(239, 231, 214, 0.62)' }}>去向 / 地图</span>
            <span
              className="paper-guide__kbd"
              style={{ minWidth: 0, textAlign: 'left' }}
            >
              {mainGoal.mapHint}
            </span>
          </div>
        ) : null}

        {oneWayWarnings.length > 0 && (
          <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 6 }} aria-label="行前提醒">
            {oneWayWarnings.map((w, i) => (
              <div
                key={i}
                style={{
                  padding: '8px 11px',
                  borderRadius: 7,
                  border: '1px solid rgba(226, 122, 88, 0.55)',
                  borderLeft: '3px solid #e27a58',
                  background: 'rgba(164, 58, 38, 0.14)',
                  color: '#f6d3c4',
                  fontSize: 12.5,
                  lineHeight: 1.65,
                }}
              >
                {w}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ② 已接支线任务（支持多个） */}
      <section className="paper-guide__card" style={{ marginBottom: 12 }} aria-label="支线任务" data-testid="journal-side-quests">
        <h3 className="paper-guide__title">
          二 · 支线任务{sideQuests.length ? `（${sideQuests.length}）` : ''}
        </h3>
        {sideQuests.length === 0 ? (
          <div className="paper-guide__desc" style={{ color: 'rgba(239, 231, 214, 0.66)' }}>
            目前没有已接到还没办完的支线任务。只有真正接下的委托才会记在这里，没接过的不会提前透露。
          </div>
        ) : (
          <ul className="paper-guide__list" style={{ gap: 10 }}>
            {sideQuests.map((q) => (
              <li
                key={q.id}
                style={{
                  padding: '10px 12px',
                  borderRadius: 8,
                  border: q.urgent ? '1px solid rgba(226, 122, 88, 0.62)' : '1px solid rgba(231, 194, 122, 0.2)',
                  background: q.urgent ? 'rgba(164, 58, 38, 0.12)' : 'rgba(8, 7, 6, 0.24)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 5 }}>
                  <strong style={{ fontSize: 14, color: q.urgent ? '#ffc6ad' : '#f1e6cf', letterSpacing: '0.04em' }}>{q.title}</strong>
                  {q.urgent && (
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 700,
                        padding: '2px 8px',
                        borderRadius: 4,
                        color: '#ffd2b8',
                        background: 'rgba(196, 76, 50, 0.3)',
                        border: '1px solid rgba(232, 150, 110, 0.65)',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      离章前宜办
                    </span>
                  )}
                </div>
                <div className="paper-guide__desc" style={{ lineHeight: 1.65 }}>{q.stepText}</div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 7, fontSize: 12 }}>
                  <span style={{ color: '#e7c27a' }}>地点：{q.whereText}</span>
                  {q.progressText ? (
                    <span style={{ color: 'rgba(239, 231, 214, 0.64)' }}>{q.progressText}</span>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div style={{ textAlign: 'center', fontSize: 12, color: 'rgba(239, 231, 214, 0.6)', margin: '14px 0 8px', lineHeight: 1.7 }}>
        街巷与角落里，或许还有没开口的人。{pc ? '（按 Esc 或右上角关闭返回山道）' : ''}
      </div>
    </div>
  );
}

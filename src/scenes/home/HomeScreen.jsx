import { useEffect, useMemo, useState } from 'react';
import { useGameMobile } from '../../lib/hooks/useGameMobile';
import { publicUrl } from '../../lib/publicUrl';
import {
  loadMemoryRows,
  MEMORY_PAGE_SIZE,
  MEMORY_PAGE_COUNT,
  pickInitialMemorySelection,
  firstFilledIndexOnPage,
} from './loadMemorySlots';
import { preloadGame } from './preloadGame';
import Opening from './Opening';
import './HomeScreen.css';

function formatWhen(ms) {
  const d = new Date(ms);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function formatShortWhen(ms) {
  if (!ms) return '';
  const d = new Date(ms);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function Memories({ onPick, onClose }) {
  const [filled, setFilled] = useState(null);
  const [page, setPage] = useState(0);
  const [selIndex, setSelIndex] = useState(null);

  useEffect(() => {
    let alive = true;
    loadMemoryRows().then((rows) => {
      if (!alive) return;
      setFilled(rows);
      const init = pickInitialMemorySelection(rows);
      setPage(init.page);
      setSelIndex(init.selIndex);
    });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const byIndex = useMemo(() => {
    const m = new Map();
    for (const r of filled || []) m.set(r.index, r.row);
    return m;
  }, [filled]);

  const countOnPage = (p) => {
    const s0 = p * MEMORY_PAGE_SIZE;
    let n = 0;
    for (let k = s0; k < s0 + MEMORY_PAGE_SIZE; k++) if (byIndex.has(k)) n++;
    return n;
  };

  const goPage = (p) => {
    const np = Math.max(0, Math.min(MEMORY_PAGE_COUNT - 1, p));
    setPage(np);
    setSelIndex(firstFilledIndexOnPage(filled || [], np));
  };

  const curRow = selIndex != null ? byIndex.get(selIndex) || null : null;
  const showPager = Array.isArray(filled) && filled.length > 0;

  return (
    <div className="home__veil home__veil--mem" onClick={onClose}>
      <div
        className="home__sheet home__sheet--memories"
        role="dialog"
        aria-modal="true"
        aria-label="旧的回忆"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mem__head">
          <div className="mem__head-left">
            <h2 className="mem__title">旧的回忆</h2>
            {showPager && (
              <span className="mem__total">共 {filled.length} 档 · 第 {page + 1}/{MEMORY_PAGE_COUNT} 页</span>
            )}
          </div>
          <button type="button" className="home__back mem__close" onClick={onClose}>返回</button>
        </div>

        {filled === null ? (
          <p className="home__empty">读取中…</p>
        ) : filled.length === 0 ? (
          <div className="mem__empty-box">
            <p className="home__empty">还没有留下回忆。</p>
            <p className="mem__empty-tip">踏入旅途后，可在游戏内「系统 → 存档」按 10 页 100 格分页保存进度。</p>
          </div>
        ) : (
          <>
            <div className="paper-save__pager mem__pager" role="group" aria-label="存档页选择">
              <span className="paper-save__label mem__pager-label">卷页</span>
              <button type="button" className="paper-page-arrow" disabled={page === 0} onClick={() => goPage(page - 1)} aria-label="上一页">‹</button>
              {Array.from({ length: MEMORY_PAGE_COUNT }, (_, p) => {
                const cnt = countOnPage(p);
                return (
                  <button
                    key={p}
                    type="button"
                    className={`paper-page-chip${p === page ? ' is-on' : ''}${cnt ? ' has-save' : ''}`}
                    onClick={() => goPage(p)}
                    aria-label={`第 ${p + 1} 页`}
                    aria-current={p === page ? 'page' : undefined}
                    title={`第 ${p + 1} 页 · 已有 ${cnt} 档`}
                  >
                    {p + 1}
                    {cnt > 0 && <i style={{ '--dots': Math.min(10, cnt) }} />}
                  </button>
                );
              })}
              <button type="button" className="paper-page-arrow" disabled={page === MEMORY_PAGE_COUNT - 1} onClick={() => goPage(page + 1)} aria-label="下一页">›</button>
            </div>

            <div className="mem__body">
              <div className="paper-save__grid mem__grid" aria-label="存档卡片">
                {Array.from({ length: MEMORY_PAGE_SIZE }, (_, n) => {
                  const i = page * MEMORY_PAGE_SIZE + n;
                  const row = byIndex.get(i) || null;
                  const on = Boolean(row) && selIndex === i;
                  return (
                    <button
                      key={i}
                      type="button"
                      className={`paper-save-card mem__card${row ? '' : ' is-empty'}${on ? ' is-sel' : ''}`}
                      disabled={!row}
                      aria-pressed={on}
                      aria-label={row ? `存档 ${i + 1} Lv.${row.level} ${row.place || '江湖'}` : `空档 ${i + 1}`}
                      title={row ? `${formatWhen(row.savedAt)}（点击选中，再点一次直接读取）` : '空档位'}
                      onClick={() => {
                        if (!row) return;
                        if (selIndex === i) {
                          onPick(i, row.map);
                          return;
                        }
                        setSelIndex(i);
                      }}
                    >
                      <div className="paper-save-card__top">
                        <b>{row ? `存档 ${i + 1}` : `空档 ${i + 1}`}</b>
                        {row && <span className="paper-lv">Lv.{row.level}</span>}
                      </div>
                      {row ? (
                        <>
                          <p className="paper-save-card__place">{row.place || '江湖'}</p>
                          <p className="paper-save-card__time">{formatShortWhen(row.savedAt)}</p>
                        </>
                      ) : (
                        <p className="paper-save-card__empty">空</p>
                      )}
                    </button>
                  );
                })}
              </div>

              <aside className="paper-save__detail mem__detail" aria-label="所选回忆详情">
                {curRow ? (
                  <>
                    <p className="mem__detail-kicker">已选 · 存档 {selIndex + 1}</p>
                    <p className="mem__detail-place">{curRow.place || '江湖'}</p>
                    <dl className="paper-kv mem__kv">
                      <div><dt>等级</dt><dd>Lv.{curRow.level}</dd></div>
                      <div><dt>时间</dt><dd>{formatWhen(curRow.savedAt)}</dd></div>
                    </dl>
                    <button type="button" className="paper-btn paper-btn--gold mem__load-btn" onClick={() => onPick(selIndex, curRow.map)}>
                      读取此回忆
                    </button>
                  </>
                ) : (
                  <p className="mem__detail-hint">这一页还是空的。点上方页码切换；选中非空卡片后点「读取此回忆」，或直接再点一次该卡片读取。</p>
                )}
              </aside>
            </div>
            <p className="mem__foot-tip">点卡片选中查看详情 · 再点一次已选卡片（或点「读取此回忆」）即可读档 · 页码底部金线代表该页存档数</p>
          </>
        )}
      </div>
    </div>
  );
}

/** 进游戏之前的首页。背景铺满，两个入口：新开一局，或读已有的存档。 */
export default function HomeScreen({ onNew, onLoad }) {
  const [memories, setMemories] = useState(false);
  const [opening, setOpening] = useState(false);
  const mobile = useGameMobile();

  useEffect(() => {
    preloadGame({ mobile: mobile.active });
    return () => {
      const s = document.getElementById('boot-splash');
      if (s) { delete s.dataset.homeHold; s.remove(); }
    };
  }, [mobile.active]);

  return (
    <div className={`home${memories ? ' home--open' : ''}`}>
      <picture>
        <source media="(max-width: 700px)" srcSet={publicUrl('/home/wulai-home-tall.jpg')} />
        <img
          className="home__bg"
          src={publicUrl('/home/wulai-home.jpg')}
          alt=""
          decoding="async"
          fetchpriority="high"
          ref={(el) => {
            // 首页背景大图就绪前留住静态开屏 #boot-splash，避免先露深色底屏让人以为黑屏
            if (!el) return;
            const splash = document.getElementById('boot-splash');
            if (!splash) return;
            splash.dataset.homeHold = '1';
            let done = false;
            const release = () => {
              if (done) return;
              done = true;
              delete splash.dataset.homeHold;
              splash.style.transition = 'opacity 0.35s ease';
              splash.style.opacity = '0';
              setTimeout(() => { splash.remove(); }, 380);
            };
            if (el.complete) {
              setTimeout(release, 120);
            } else {
              el.addEventListener('load', release, { once: true });
              el.addEventListener('error', release, { once: true });
              setTimeout(release, 2600);
            }
          }}
        />
      </picture>
      <div className="home__mist" />
      <div className="home__rain" />
      <div className="home__stage">
        <h1 className="home__title">武来</h1>
        <p className="home__creed">不可令山，唯可请山</p>
        <div className="home__actions">
          <button type="button" className="home__btn" onClick={() => setOpening(true)}>新的开始</button>
          <button type="button" className="home__btn" onClick={() => setMemories(true)}>旧的回忆</button>
        </div>
      </div>
      {opening && <Opening onDone={onNew} />}
      {memories && (
        <Memories
          onClose={() => setMemories(false)}
          onPick={(index, map) => {
            setMemories(false);
            onLoad(index, map);
          }}
        />
      )}
    </div>
  );
}

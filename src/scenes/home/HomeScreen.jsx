import { useEffect, useState } from 'react';
import { useGameMobile } from '../../lib/hooks/useGameMobile';
import { publicUrl } from '../../lib/publicUrl';
import { loadMemoryRows } from './loadMemorySlots';
import { preloadGame } from './preloadGame';
import Opening from './Opening';
import './HomeScreen.css';

function formatWhen(ms) {
  const d = new Date(ms);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function Memories({ onPick, onClose }) {
  const [filled, setFilled] = useState(null);

  useEffect(() => {
    let alive = true;
    loadMemoryRows().then((rows) => {
      if (alive) setFilled(rows);
    });
    return () => { alive = false; };
  }, []);

  return (
    <div className="home__veil" onClick={onClose}>
      <div
        className="home__sheet"
        role="dialog"
        aria-modal="true"
        aria-label="旧的回忆"
        onClick={(e) => e.stopPropagation()}
      >
        <h2>旧的回忆</h2>
        {filled === null ? (
          <p className="home__empty">读取中…</p>
        ) : filled.length === 0 ? (
          <p className="home__empty">还没有留下回忆。</p>
        ) : (
          <ul className="home__saves">
            {filled.map(({ row, index }) => (
              <li key={index}>
                <button type="button" onClick={() => onPick(index, row.map)}>
                  <b>存档 {index + 1}</b>
                  <span>Lv.{row.level} · {row.place}</span>
                  <span>{formatWhen(row.savedAt)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <button type="button" className="home__back" onClick={onClose}>返回</button>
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

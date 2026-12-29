import { useState } from 'react';
import { SAVE_PAGE_SIZE, SAVE_PAGES, loadSlot, readBook, saveToSlot } from '../stores/saveStore';
import { ARMORS, WEAPONS } from '../stores/combatStore';
import { GameIcon, itemIconName } from './gameIcons';

function formatWhen(ms) {
  if (!ms) return '';
  const d = new Date(ms);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function SaveBookScreen({ onClose }) {
  const [slots, setSlots] = useState(() => readBook().slots);
  const [index, setIndex] = useState(0);
  const [confirm, setConfirm] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const page = Math.floor(index / SAVE_PAGE_SIZE);
  const start = page * SAVE_PAGE_SIZE;
  const cur = slots[index] || null;

  const refresh = () => setSlots(readBook().slots);
  const pick = (i) => {
    setIndex(i);
    setConfirm(false);
    setNote('');
  };
  const goPage = (p) => {
    const np = Math.max(0, Math.min(SAVE_PAGES - 1, p));
    const first = np * SAVE_PAGE_SIZE;
    pick(first);
  };

  const save = () => {
    if (cur && !confirm) {
      setConfirm(true);
      setNote('这一格已有存档，再点一次确认覆盖。');
      return;
    }
    const res = saveToSlot(index);
    setConfirm(false);
    if (!res.ok) {
      setNote(res.reason);
      return;
    }
    // saveToSlot 已返回新 slot，局部更新该行即可，不再 readBook() 全量重读 100 格
    setSlots((prev) => { const next = prev.slice(); next[index] = res.slot; return next; });
    setNote(res.overwrite ? `已覆盖存档 ${index + 1}。` : `已保存到存档 ${index + 1}。`);
  };

  const load = async () => {
    if (busy || !cur) return;
    setBusy(true);
    const res = await loadSlot(index);
    setBusy(false);
    if (!res.ok) {
      setNote(res.reason);
      return;
    }
    onClose?.();
  };

  return (
    <div className="paper-save">
      <div className="paper-save__main">
        <div className="paper-save__pager" aria-label="存档页选择">
          <span className="paper-save__label">卷页</span>
          <button type="button" className="paper-page-arrow" disabled={page === 0} onClick={() => goPage(page - 1)} aria-label="上一页">‹</button>
          {Array.from({ length: SAVE_PAGES }, (_, p) => {
            const s0 = p * SAVE_PAGE_SIZE;
            let filled = 0;
            for (let k = s0; k < s0 + SAVE_PAGE_SIZE; k++) if (slots[k]) filled++;
            return (
              <button
                key={p}
                type="button"
                className={`paper-page-chip${p === page ? ' is-on' : ''}${filled ? ' has-save' : ''}`}
                onClick={() => goPage(p)}
                title={`第 ${p + 1} 页 · 已有 ${filled} 档`}
              >
                {p + 1}
                {filled > 0 && <i style={{ '--dots': Math.min(10, filled) }} />}
              </button>
            );
          })}
          <button type="button" className="paper-page-arrow" disabled={page === SAVE_PAGES - 1} onClick={() => goPage(page + 1)} aria-label="下一页">›</button>
        </div>

        <div className="paper-save__grid" aria-label="存档卡片">
          {Array.from({ length: SAVE_PAGE_SIZE }, (_, n) => {
            const i = start + n;
            const row = slots[i];
            const on = i === index;
            return (
              <button
                key={i}
                type="button"
                className={`paper-save-card${row ? '' : ' is-empty'}${on ? ' is-sel' : ''}`}
                aria-pressed={on}
                onClick={() => pick(i)}
              >
                <div className="paper-save-card__top">
                  <b>{row ? `存档 ${i + 1}` : `空档 ${i + 1}`}</b>
                  {row && <span className="paper-lv">Lv.{row.level}</span>}
                </div>
                {row ? (
                  <>
                    <p className="paper-save-card__place">{row.place || '江湖'}</p>
                    <div className="paper-save-card__gear">
                      {row.weapon && <GameIcon name={itemIconName('weapon', row.weapon)} title={WEAPONS[row.weapon]?.name} />}
                      {row.armor && <GameIcon name={itemIconName('armor', row.armor)} title={ARMORS[row.armor]?.name} />}
                    </div>
                    <p className="paper-save-card__time">{formatWhen(row.savedAt)}</p>
                  </>
                ) : (
                  <p className="paper-save-card__empty">可保存新进度</p>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <aside className="paper-save__detail" aria-label="存档操作">
        <p className="paper-kind">存档槽位</p>
        <h3 className="paper-title">第 {page + 1} 页 · 档 {index + 1}</h3>
        {cur ? (
          <dl className="paper-kv">
            <div><dt>等级</dt><dd>Lv.{cur.level}</dd></div>
            <div><dt>所在</dt><dd>{cur.place || cur.map}</dd></div>
            <div><dt>时间</dt><dd>{formatWhen(cur.savedAt)}</dd></div>
            <div><dt>兵刃</dt><dd>{WEAPONS[cur.weapon]?.name || cur.weapon}</dd></div>
            <div><dt>衣甲</dt><dd>{ARMORS[cur.armor]?.name || '无'}</dd></div>
          </dl>
        ) : (
          <p className="paper-desc">这一格还是空的。选中后点下方「保存到此格」，会把当前进度写在这里。</p>
        )}
        {note && <p className="paper-bindnote">{note}</p>}
        <div className="paper-actions paper-actions--col">
          <button type="button" className="paper-btn paper-btn--gold" onClick={save}>
            {cur ? (confirm ? '确认覆盖此档' : '覆盖此格') : '保存到此格'}
          </button>
          <button type="button" className="paper-btn" disabled={!cur || busy} onClick={load}>
            {busy ? '读取中…' : '读取此档'}
          </button>
        </div>
        <p className="paper-tip">存在这台设备的浏览器本地。覆盖需连点两次确认；读取会替换当前未保存进度。</p>
      </aside>
    </div>
  );
}

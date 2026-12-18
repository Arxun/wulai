import { useEffect, useLayoutEffect, useState } from 'react';
import { publicUrl } from '../../lib/publicUrl';
import { MATS, RELIC_ORDER, RELICS, hasRelic, matCount, matSnapshot, readyRecipesFor, relicCount, takeMat, tryCraft } from './story/relics';
import { canSprinkle, drinkCraft, sprinkle } from './story/mist';
import { SKILL_BINDS } from './skills/binds';
import { SAVE_PAGE_SIZE, SAVE_PAGES, loadSlot, readBook, saveToSlot } from './stores/saveStore';
import {
  ACCESSORIES,
  ACCESSORY_ORDER,
  ARMORS,
  ARMOR_ORDER,
  BUFF_ITEMS,
  BUFF_ORDER,
  PERMANENT_ITEMS,
  PERMANENT_ORDER,
  POTION_ORDER,
  POTIONS,
  WEAPON_ORDER,
  WEAPONS,
  combat,
  equipAccessory,
  equipArmor,
  equipWeapon,
  liveStats,
  permanentUsed,
  setQuickPotion,
  unequipAccessory,
  unequipArmor,
  unequipWeapon,
  useBuffItem,
  usePermanentItem,
  usePotion,
  world,
} from './stores/combatStore';

/**
 * 全屏系统菜单，从左侧滑入。背包、技能、存档：
 *   装备和道具用标签切换，格子保持固定大小，有多少排多少，多了在左侧滚；
 *   右侧介绍栏从顶到底。点一格后在这里装备 / 卸下，或者服用 / 设为 Q 键。
 *
 * 挂在 GameHud 里，移动端跟着整页旋转。按钮用 onClick，不能放进 HOLD_ZONES。
 * 打开时 world.paused，人物、怪物、载具停在这一帧；关掉才继续。
 * 只有打开时才每 150ms 看一眼背包，内容没变就不重渲染。
 */

const TABS = [
  { id: 'bag', label: '背包' },
  { id: 'skill', label: '技能' },
  { id: 'save', label: '存档' },
];

function skillNames(ids) {
  return (ids || []).map((id) => SKILL_BINDS.find((s) => s.id === id)?.name || id).join('、');
}

function formatWhen(ms) {
  const d = new Date(ms);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function SaveScreen({ onClose }) {
  const [slots, setSlots] = useState(() => readBook().slots);
  const [page, setPage] = useState(0);
  const [index, setIndex] = useState(0);
  const [confirm, setConfirm] = useState(false);
  const [note, setNote] = useState('');
  const slot = slots[index];
  const start = page * SAVE_PAGE_SIZE;

  const refresh = () => setSlots(readBook().slots);

  const pick = (i) => {
    setIndex(i);
    setConfirm(false);
    setNote('');
  };

  const goPage = (next) => {
    const p = Math.max(0, Math.min(SAVE_PAGES - 1, next));
    setPage(p);
    pick(p * SAVE_PAGE_SIZE);
  };

  const save = () => {
    if (slot && !confirm) {
      setConfirm(true);
      setNote('这格已经有档。再点一次覆盖。');
      return;
    }
    const res = saveToSlot(index);
    setConfirm(false);
    if (!res.ok) {
      setNote(res.reason);
      return;
    }
    refresh();
    setNote(res.overwrite ? '已覆盖这一档。' : '已保存。');
  };

  const load = async () => {
    const res = await loadSlot(index);
    if (!res.ok) {
      setNote(res.reason);
      return;
    }
    onClose();
  };

  return (
    <div className="sysmenu__stage">
      <div className="sysmenu__main">
        <div className="sysmenu-save__pages" aria-label="存档页">
          <button type="button" disabled={page === 0} onClick={() => goPage(page - 1)}>上一页</button>
          {Array.from({ length: SAVE_PAGES }, (_, p) => (
            <button
              key={p}
              type="button"
              className={p === page ? 'on' : ''}
              aria-pressed={p === page}
              onClick={() => goPage(p)}
            >
              {p + 1}
            </button>
          ))}
          <button type="button" disabled={page === SAVE_PAGES - 1} onClick={() => goPage(page + 1)}>下一页</button>
        </div>
        <div className="sysmenu__bags">
          <p className="sysmenu__skill-note">
            存在这台设备上。第 {page + 1} / {SAVE_PAGES} 页，每页 {SAVE_PAGE_SIZE} 档。空档直接存，有档再点一次就覆盖。
          </p>
          <div className="sysmenu-skills" aria-label="存档">
            {Array.from({ length: SAVE_PAGE_SIZE }, (_, n) => {
              const i = start + n;
              const row = slots[i];
              return (
                <button
                  key={i}
                  type="button"
                  className={`sysmenu-skill${i === index ? ' on' : ''}`}
                  aria-pressed={i === index}
                  onClick={() => pick(i)}
                >
                  <b>存档 {i + 1}</b>
                  <span className="sysmenu-save__meta">
                    {row ? `Lv.${row.level} · ${row.place}` : '空档'}
                  </span>
                  <span className="sysmenu-save__meta">{row ? formatWhen(row.savedAt) : ''}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <aside className="sysmenu__detail" aria-label="存档内容">
        <p className="sysmenu__kind">存档 {index + 1}</p>
        {slot ? (
          <>
            <h3>Lv.{slot.level} · {slot.place}</h3>
            <p className="sysmenu__stat">生命 {Math.round(slot.hp)} · 蓝 {Math.round(slot.mp)} · 经验 {slot.xp}</p>
            <p className="sysmenu__stat">位置 {Math.round(slot.x)} , {Math.round(slot.z)}{slot.inCar ? ' · 在车上' : ''}</p>
            <p className="sysmenu__desc">装备 {WEAPONS[slot.weapon]?.name || '未装备'}</p>
            <p className="sysmenu__desc">
              道具 {POTION_ORDER.filter((id) => slot.pots[id] > 0).map((id) => `${POTIONS[id].name} ×${slot.pots[id]}`).join('、') || '无'}
            </p>
            <p className="sysmenu__desc">
              剧情 {RELIC_ORDER.filter((id) => slot.relics?.[id]).map((id) => RELICS[id].name).join('、') || '无'}
            </p>
            <p className="sysmenu__desc">
              永久成长 生命+{slot.permanent?.maxHp || 0} · 攻+{slot.permanent?.atk || 0} · 防+{slot.permanent?.def || 0} · 法力+{slot.permanent?.maxMp || 0}
            </p>
            <p className="sysmenu__desc">已学技能 {skillNames(slot.skills)}</p>
          </>
        ) : (
          <>
            <h3>空档</h3>
            <p className="sysmenu__desc">保存会记下现在的位置、等级、道具、装备和已学的技能。</p>
          </>
        )}
        {note && <p className="sysmenu__stat">{note}</p>}
        <div className="sysmenu__actions">
          <button type="button" onClick={save}>{confirm ? '确认覆盖' : slot ? '覆盖' : '保存'}</button>
          <button type="button" disabled={!slot} onClick={load}>读取</button>
        </div>
      </aside>
    </div>
  );
}

function bagSignature() {
  let sig = `${combat.weapon}|${combat.armor}|${combat.accessory}|${combat.quickPot}|${combat.level}|${Math.ceil(combat.hp)}|${combat.dead ? 1 : 0}|`;
  for (const id of WEAPON_ORDER) sig += combat.owned[id] ? '1' : '0';
  for (const id of ARMOR_ORDER) sig += combat.ownedArmor?.[id] ? '1' : '0';
  for (const id of ACCESSORY_ORDER) sig += combat.ownedAccessory?.[id] ? '1' : '0';
  for (const id of POTION_ORDER) sig += `|${combat.pots[id] || 0}`;
  for (const id of PERMANENT_ORDER) sig += `|${combat.permanentPots?.[id] || 0}`;
  for (const id of BUFF_ORDER) sig += `|${combat.buffPots?.[id] || 0}`;
  for (const key of ['maxHp', 'maxMp', 'atk', 'def']) sig += `|${combat.permanent?.[key] || 0}`;
  for (const key of ['atk', 'def', 'maxHp', 'mpRegen']) sig += `|${Math.ceil((combat.buffs?.[key] || 0) * 10)}`;
  for (const id of RELIC_ORDER) sig += relicCount(id);
  for (const id of Object.keys(MATS)) sig += `|${matCount(id)}`;
  return sig;
}

function ownedItems() {
  const list = [];
  for (const id of WEAPON_ORDER) {
    if (combat.owned[id]) list.push({ kind: 'weapon', id });
  }
  for (const id of ARMOR_ORDER) {
    if (combat.ownedArmor?.[id]) list.push({ kind: 'armor', id });
  }
  for (const id of ACCESSORY_ORDER) {
    if (combat.ownedAccessory?.[id]) list.push({ kind: 'accessory', id });
  }
  for (const id of POTION_ORDER) {
    const count = combat.pots[id] || 0;
    if (count > 0) list.push({ kind: 'potion', id, count });
  }
  for (const id of PERMANENT_ORDER) {
    const count = combat.permanentPots?.[id] || 0;
    if (count > 0) list.push({ kind: 'permanent', id, count });
  }
  for (const id of BUFF_ORDER) {
    const count = combat.buffPots?.[id] || 0;
    if (count > 0) list.push({ kind: 'buff', id, count });
  }
  for (const id of RELIC_ORDER) {
    if (hasRelic(id)) list.push({ kind: 'relic', id, count: relicCount(id) });
  }
  for (const id of Object.keys(matSnapshot())) {
    list.push({ kind: 'mat', id, count: matCount(id) });
  }
  return list;
}

function inBagTab(it, tab) {
  if (tab === 'gear') return it.kind === 'weapon' || it.kind === 'armor' || it.kind === 'accessory';
  if (tab === 'mat') {
    if (it.kind === 'mat') return !USABLE_MATS.has(it.id);
    return it.kind === 'relic' && CRAFT_RELICS.has(it.id);
  }
  if (tab === 'item') {
    if (it.kind === 'potion' || it.kind === 'permanent' || it.kind === 'buff') return true;
    if (it.kind === 'mat') return USABLE_MATS.has(it.id);
    return it.kind === 'relic' && USABLE_RELICS.has(it.id);
  }
  return it.kind === 'relic' && !CRAFT_RELICS.has(it.id) && !USABLE_RELICS.has(it.id);
}

function itemKey(it) {
  return it ? `${it.kind}:${it.id}` : '';
}

const BAG_TABS = [
  { id: 'gear', label: '装备' },
  { id: 'item', label: '道具' },
  { id: 'mat', label: '材料' },
  { id: 'relic', label: '剧情' },
];

/** 拿去合成的信物，不进剧情页。 */
const CRAFT_RELICS = new Set(['plantain', 'mushroom']);
/** 合成或支线拿到的消耗品，放在道具页里使用。 */
const USABLE_RELICS = new Set(['mistPack']);
const USABLE_MATS = new Set(['packedRation', 'mossWater', 'phosphor']);

function gearMeta(kind, id) {
  if (kind === 'weapon') return WEAPONS[id];
  if (kind === 'armor') return ARMORS[id];
  return ACCESSORIES[id];
}

function isWorn(kind, id) {
  if (kind === 'weapon') return combat.weapon === id;
  if (kind === 'armor') return combat.armor === id;
  return combat.accessory === id;
}

/** 格子里的小图：矢量剪影，颜色用 --c。武器是地上那根立着的形状，药是小瓶。大图只在右侧详情里加载。 */
const WEAPON_ICON = {
  wood: 'M14 2h4v3h-1.2v22h-1.6V5H14V2z',
  iron: 'M15 2h2v20h3v2h-8v-2h3V10L9 6.5 10.2 5 15 8.2V2z',
  frost: 'M14.2 12h3.6v16h-3.6V12zM16 2l4 6h-3v3h-2V8H12l4-6z',
  ember: 'M14 11h4v17h-4V11zM16 1l6 11h-4.2L16 8.5 14.2 12H10L16 1z',
  storm: 'M8 3h3l9 8-2 2-3-2.2L11 26h-3l4.2-13L8 15.2 6 13.2 8 3z',
  blood: 'M14 2h4l1 14h3v3h-3.2L17 28h-2l-1.8-9H10v-3h3L14 2zM11 8h2v3h-2V8zM19 12h2v3h-2v-3z',
};

function ItemIcon({ kind, id }) {
  const d = kind === 'permanent'
    ? PERMANENT_ITEMS[id]?.icon || 'M13 2h6v4h-1l1 3.2c2.4 1.2 4 3.6 4 6.3 0 4-3.1 7.5-7 7.5s-7-3.5-7-7.5c0-2.7 1.6-5.1 4-6.3L14 6h-1V2z'
    : kind === 'buff'
      ? BUFF_ITEMS[id]?.icon || 'M13 2h6v4h-1l1 3.2c2.4 1.2 4 3.6 4 6.3 0 4-3.1 7.5-7 7.5s-7-3.5-7-7.5c0-2.7 1.6-5.1 4-6.3L14 6h-1V2z'
      : kind === 'potion'
        ? 'M13 2h6v4h-1l1 3.2c2.4 1.2 4 3.6 4 6.3 0 4-3.1 7.5-7 7.5s-7-3.5-7-7.5c0-2.7 1.6-5.1 4-6.3L14 6h-1V2z'
        : kind === 'relic'
          ? RELICS[id].icon
          : kind === 'mat'
            ? MATS[id].icon
            : kind === 'armor'
              ? ARMORS[id]?.icon || WEAPON_ICON.wood
              : kind === 'accessory'
                ? ACCESSORIES[id]?.icon || WEAPON_ICON.wood
                : WEAPON_ICON[id] || WEAPON_ICON.wood;
  return (
    <svg className="sysmenu-icon" viewBox="0 0 32 32" aria-hidden>
      <path fill="currentColor" d={d} />
    </svg>
  );
}

function BagScreen() {
  const [sig, setSig] = useState(bagSignature);
  const [bagTab, setBagTab] = useState(BAG_TABS[0].id);
  const [selected, setSelected] = useState(() => itemKey(ownedItems()[0]));
  useEffect(() => {
    const id = setInterval(() => setSig(bagSignature()), 150);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    const items = ownedItems();
    setSelected((cur) => {
      const pool = items.filter((it) => inBagTab(it, bagTab));
      if (pool.some((it) => itemKey(it) === cur)) return cur;
      return pool[0] ? itemKey(pool[0]) : '';
    });
  }, [sig, bagTab]);

  const refresh = () => setSig(bagSignature());
  const items = ownedItems();
  const gear = items.filter((it) => inBagTab(it, 'gear'));
  const consumables = items.filter((it) => inBagTab(it, 'item'));
  const materials = items.filter((it) => inBagTab(it, 'mat'));
  const relics = items.filter((it) => inBagTab(it, 'relic'));
  const current = items.find((it) => itemKey(it) === selected) || null;
  const s = liveStats();
  const equipped = WEAPONS[combat.weapon];
  const quick = POTIONS[combat.quickPot];
  const quickCount = quick ? combat.pots[quick.id] || 0 : 0;

  const selectKey = (key) => () => setSelected(key);

  const shown = bagTab === 'gear' ? gear : bagTab === 'mat' ? materials : bagTab === 'relic' ? relics : consumables;
  const emptyText = bagTab === 'gear' ? '还没有装备' : bagTab === 'mat' ? '还没有材料' : bagTab === 'relic' ? '还没有剧情道具' : '还没有道具';

  return (
    <div className="sysmenu__stage">
      <div className="sysmenu__main">
        <section className="sysmenu__equip" aria-label={bagTab === 'item' ? '快捷道具' : bagTab === 'gear' ? '当前装备' : '状态'}>
          <div className="sysmenu-slots">
            {bagTab === 'gear' && (
              <>
                <button
                  type="button"
                  className={`sysmenu-cell${equipped ? '' : ' empty'}${selected === `weapon:${equipped?.id}` ? ' on' : ''}`}
                  style={equipped ? { '--c': equipped.color } : undefined}
                  aria-label={equipped ? `装备 ${equipped.name}` : '装备 未装备'}
                  title={equipped ? equipped.name : '未装备'}
                  onClick={equipped ? selectKey(`weapon:${equipped.id}`) : undefined}
                >
                  {equipped ? <ItemIcon kind="weapon" id={equipped.id} /> : <span className="sysmenu-cell__empty">空</span>}
                  <i>装备</i>
                </button>
                {['armor', 'accessory'].map((kind) => {
                  const id = kind === 'armor' ? combat.armor : combat.accessory;
                  const meta = id ? gearMeta(kind, id) : null;
                  return (
                    <button
                      key={kind}
                      type="button"
                      className={`sysmenu-cell${meta ? '' : ' empty'}${selected === `${kind}:${id}` ? ' on' : ''}`}
                      style={meta ? { '--c': meta.color } : undefined}
                      aria-label={meta ? `${kind === 'armor' ? '衣甲' : '配饰'} ${meta.name}` : `${kind === 'armor' ? '衣甲' : '配饰'} 未装备`}
                      title={meta ? meta.name : '未装备'}
                      onClick={meta ? selectKey(`${kind}:${meta.id}`) : undefined}
                    >
                      {meta ? <ItemIcon kind={kind} id={meta.id} /> : <span className="sysmenu-cell__empty">空</span>}
                      <i>{kind === 'armor' ? '甲' : '饰'}</i>
                    </button>
                  );
                })}
              </>
            )}
            {bagTab === 'item' && (
              <button
                type="button"
                className={`sysmenu-cell${quickCount ? '' : ' empty'}${selected === `potion:${quick?.id}` ? ' on' : ''}`}
                style={quickCount ? { '--c': quick.color } : undefined}
                aria-label={quickCount ? `快捷键 ${quick.name}` : '快捷键 未设置'}
                title={quickCount ? `${quick.name} ×${quickCount}` : '没有可喝的药'}
                onClick={quickCount ? selectKey(`potion:${quick.id}`) : undefined}
              >
                {quickCount ? <ItemIcon kind="potion" id={quick.id} /> : <span className="sysmenu-cell__empty">空</span>}
                <i>Q</i>
              </button>
            )}
          </div>
          <dl className="sysmenu-stats">
            <div>
              <dt>等级</dt>
              <dd>{combat.level}</dd>
            </div>
            <div>
              <dt>生命</dt>
              <dd>
                {Math.ceil(combat.hp)}/{s.maxHp}
              </dd>
            </div>
            <div>
              <dt>攻击</dt>
              <dd>{s.atk}</dd>
            </div>
            <div>
              <dt>防御</dt>
              <dd>{s.def}</dd>
            </div>
          </dl>
        </section>
        <div className="sysmenu__bags">
          <div className="sysmenu__bagtabs" role="tablist" aria-label="背包分类">
            {BAG_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={bagTab === t.id}
                className={`sysmenu__tab${bagTab === t.id ? ' on' : ''}`}
                onClick={() => setBagTab(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="sysmenu__grid" aria-label={bagTab === 'gear' ? '装备' : bagTab === 'relic' ? '剧情道具' : '道具'}>
            {bagTab === 'gear' &&
              shown.map((it) => {
                const w = gearMeta(it.kind, it.id);
                const on = selected === itemKey(it);
                const worn = isWorn(it.kind, it.id);
                return (
                  <button
                    key={itemKey(it)}
                    type="button"
                    className={`sysmenu-cell${on ? ' on' : ''}`}
                    style={{ '--c': w.color }}
                    aria-pressed={on}
                    aria-label={w.name}
                    title={w.name}
                    onClick={selectKey(itemKey(it))}
                  >
                    <ItemIcon kind={it.kind} id={it.id} />
                    {worn && <i>装</i>}
                  </button>
                );
              })}
            {(bagTab === 'item' || bagTab === 'mat' || bagTab === 'relic') &&
              shown.map((it) => {
                const p = it.kind === 'permanent'
                  ? PERMANENT_ITEMS[it.id]
                  : it.kind === 'buff'
                    ? BUFF_ITEMS[it.id]
                    : it.kind === 'mat'
                      ? MATS[it.id]
                      : it.kind === 'relic'
                        ? RELICS[it.id]
                        : POTIONS[it.id];
                const on = selected === itemKey(it);
                const bound = it.kind === 'potion' && combat.quickPot === it.id;
                return (
                  <button
                    key={itemKey(it)}
                    type="button"
                    className={`sysmenu-cell${on ? ' on' : ''}`}
                    style={{ '--c': p.color }}
                    aria-pressed={on}
                    aria-label={`${p.name} ×${it.count}`}
                    title={`${p.name} ×${it.count}`}
                    onClick={selectKey(itemKey(it))}
                  >
                    <ItemIcon kind={it.kind} id={it.id} />
                    {(it.count > 1 || it.kind === 'potion' || it.kind === 'mat') && <em>×{it.count || 1}</em>}
                    {bound && <i>Q</i>}
                  </button>
                );
              })}
            {shown.length === 0 && <p className="sysmenu__empty">{emptyText}</p>}
          </div>
        </div>
      </div>

      <aside className="sysmenu__detail" aria-label="物品介绍">
          {!current && <p className="sysmenu__empty">选择一件物品</p>}
          {(current?.kind === 'weapon' || current?.kind === 'armor' || current?.kind === 'accessory') && (
            <GearDetail
              kind={current.kind}
              id={current.id}
              onEquip={() => {
                const ok = current.kind === 'weapon'
                  ? equipWeapon(current.id)
                  : current.kind === 'armor'
                    ? equipArmor(current.id)
                    : equipAccessory(current.id);
                if (ok) refresh();
              }}
              onUnequip={() => {
                const ok = current.kind === 'weapon'
                  ? unequipWeapon()
                  : current.kind === 'armor'
                    ? unequipArmor()
                    : unequipAccessory();
                if (ok) refresh();
              }}
            />
          )}
          {current?.kind === 'relic' && <RelicDetail id={current.id} onUse={() => { if (sprinkle(current.id)) refresh(); }} />}
          {current?.kind === 'mat' && (
            <MatDetail
              id={current.id}
              count={current.count}
              onUse={() => { if (sprinkle('phosphor')) refresh(); }}
              onEat={() => {
                if (current.id === 'mossWater') {
                  if (!takeMat('mossWater')) return;
                  drinkCraft({ heal: 10, clearSlow: true });
                } else if (!takeMat('packedRation')) return;
                else drinkCraft({ heal: 15 });
                refresh();
              }}
            />
          )}
          {readyRecipesFor(current?.id).map((recipe) => (
            <div key={recipe.id} className="sysmenu__actions">
              <button
                type="button"
                onClick={() => {
                  const made = tryCraft(recipe.id);
                  if (!made) return;
                  if (made.heal) drinkCraft(made);
                  else if (made.out) {
                    combat.toast = `合成了${made.name} · 已放进背包`;
                    combat.toastAge = 1.6;
                  } else if (made.potion) {
                    combat.pots[made.potion] = Math.min(99, (combat.pots[made.potion] || 0) + 1);
                    combat.toast = `合成了${made.name} · 已放进背包`;
                    combat.toastAge = 1.6;
                  } else {
                    combat.toast = `合成了${made.name}`;
                    combat.toastAge = 1.6;
                  }
                  refresh();
                }}
              >
                合成{recipe.name}
              </button>
            </div>
          ))}
          {current?.kind === 'potion' && (
            <PotionDetail
              id={current.id}
              count={current.count}
              onUse={() => {
                if (usePotion(current.id)) refresh();
              }}
              onQuick={() => {
                if (setQuickPotion(current.id)) refresh();
              }}
            />
          )}
          {current?.kind === 'permanent' && (
            <PermanentDetail
              id={current.id}
              count={current.count}
              onUse={() => {
                if (usePermanentItem(current.id)) refresh();
              }}
            />
          )}
          {current?.kind === 'buff' && (
            <BuffDetail
              id={current.id}
              count={current.count}
              onUse={() => {
                if (useBuffItem(current.id)) refresh();
              }}
            />
          )}
      </aside>
    </div>
  );
}

function SkillScreen({ pc }) {
  const [id, setId] = useState(SKILL_BINDS[0].id);
  const cur = SKILL_BINDS.find((s) => s.id === id) || SKILL_BINDS[0];
  return (
    <div className="sysmenu__stage">
      <div className="sysmenu__main">
        <div className="sysmenu__bags">
          <p className="sysmenu__skill-note">
            {pc ? '现在是电脑。手机那一列是屏幕上的按钮，不是键盘。' : '现在是手机。电脑那一列是键盘。'}
          </p>
          <div className="sysmenu-skills" aria-label="技能">
            {SKILL_BINDS.map((s) => {
              const on = s.id === cur.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  className={`sysmenu-skill${on ? ' on' : ''}`}
                  aria-pressed={on}
                  onClick={() => setId(s.id)}
                >
                  <b>{s.name}</b>
                  <span className={`sysmenu-skill__key${pc ? ' here' : ''}`}>
                    <i>电脑</i>
                    {s.pc}
                  </span>
                  <span className={`sysmenu-skill__key${pc ? '' : ' here'}`}>
                    <i>手机</i>
                    {s.mobile}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <aside className="sysmenu__detail" aria-label="技能介绍">
        <p className="sysmenu__kind">技能</p>
        <h3>{cur.name}</h3>
        <p className="sysmenu__stat">{cur.mp > 0 ? `消耗蓝 ${cur.mp}` : '不耗蓝'}</p>
        {cur.cd > 0 && <p className="sysmenu__stat">冷却 {cur.cd} 秒</p>}
        <p className="sysmenu__desc">{cur.desc}</p>
        <dl className="sysmenu-skill__binds">
          <div className={pc ? 'here' : ''}>
            <dt>电脑</dt>
            <dd>{cur.pc}</dd>
          </div>
          <div className={pc ? '' : 'here'}>
            <dt>手机</dt>
            <dd>{cur.mobile}</dd>
          </div>
        </dl>
      </aside>
    </div>
  );
}

function gearBonusText(kind, item) {
  const bits = [];
  if (kind === 'weapon') bits.push(`攻击 +${item.atk}`);
  if (kind === 'armor') {
    if (item.def) bits.push(`防御 +${item.def}`);
    if (item.maxHp) bits.push(`最大生命 +${item.maxHp}`);
    if (item.maxMp) bits.push(`最大法力 +${item.maxMp}`);
  }
  if (kind === 'accessory') {
    if (item.maxHp) bits.push(`最大生命 +${item.maxHp}`);
    if (item.maxMp) bits.push(`最大法力 +${item.maxMp}`);
    if (item.atk) bits.push(`攻击 +${item.atk}`);
    if (item.def) bits.push(`防御 +${item.def}`);
    if (item.healBoost) bits.push(`恢复药效果 +${Math.round(item.healBoost * 100)}%`);
    if (item.slowResist) bits.push(`减速时间 -${Math.round(item.slowResist * 100)}%`);
    if (item.fogBoost) bits.push(`清雾时间 +${Math.round(item.fogBoost * 100)}%`);
  }
  return bits.join(' · ');
}

function GearDetail({ kind, id, onEquip, onUnequip }) {
  const item = gearMeta(kind, id);
  const worn = isWorn(kind, id);
  const label = kind === 'weapon' ? '装备' : kind === 'armor' ? '衣甲' : '配饰';
  return (
    <>
      <p className="sysmenu__kind">{label}</p>
      <h3 style={{ color: item.color }}>{item.name}</h3>
      {item.plate && <img className="sysmenu__plate" src={publicUrl(item.plate)} alt={item.name} />}
      <p className="sysmenu__stat">{gearBonusText(kind, item)}</p>
      <p className="sysmenu__desc">{item.hint ? `${item.hint}。` : ''}{item.desc}</p>
      <div className="sysmenu__actions">
        <button type="button" disabled={worn} onClick={onEquip}>
          {worn ? '已装备' : '装备'}
        </button>
        <button type="button" disabled={!worn} onClick={onUnequip}>
          卸下
        </button>
      </div>
    </>
  );
}

function RelicDetail({ id, onUse }) {
  const r = RELICS[id];
  const usable = id === 'mistPack';
  return (
    <>
      <p className="sysmenu__kind">{usable ? `道具 · ${relicCount(id)} 包` : '剧情道具'}</p>
      <h3 style={{ color: r.color }}>{r.name}</h3>
      <p className="sysmenu__stat">{usable ? '在松间石阶的深雾里撒开' : '不能装备，也不能使用'}</p>
      {r.plate && <img className="sysmenu__plate" src={publicUrl(r.plate)} alt={r.name} />}
      <p className="sysmenu__desc">{r.hint}。{r.desc}</p>
      {usable && (
        <div className="sysmenu__actions">
          <button type="button" disabled={!canSprinkle(id)} onClick={onUse}>撒下</button>
        </div>
      )}
    </>
  );
}

function MatDetail({ id, count, onUse, onEat }) {
  const item = MATS[id];
  return (
    <>
      <p className="sysmenu__kind">{USABLE_MATS.has(id) ? '道具' : '材料'} · {count}</p>
      <h3 style={{ color: item.color }}>{item.name}</h3>
      {item.plate && <img className="sysmenu__plate" src={publicUrl(item.plate)} alt={item.name} />}
      <p className="sysmenu__desc">{item.hint}。{item.desc}</p>
      {id === 'phosphor' && (
        <div className="sysmenu__actions">
          <button type="button" disabled={!canSprinkle('phosphor')} onClick={onUse}>撒开压雾</button>
        </div>
      )}
      {(id === 'packedRation' || id === 'mossWater') && (
        <div className="sysmenu__actions">
          <button type="button" disabled={count < 1 || combat.dead} onClick={onEat}>{id === 'mossWater' ? '喝下' : '吃下'}</button>
        </div>
      )}
    </>
  );
}

function PermanentDetail({ id, count, onUse }) {
  const p = PERMANENT_ITEMS[id];
  const used = permanentUsed(id);
  const full = used >= p.cap;
  const label = { maxHp: '最大生命', maxMp: '最大法力', atk: '攻击', def: '防御' }[p.stat] || p.stat;
  return (
    <>
      <p className="sysmenu__kind">永久成长药 · 持有 {count}</p>
      <h3 style={{ color: p.color }}>{p.name}</h3>
      {p.plate && <img className="sysmenu__plate" src={publicUrl(p.plate)} alt={p.name} />}
      <p className="sysmenu__stat">永久{label} +{p.amount} · 已服用 {used}/{p.cap}</p>
      <p className="sysmenu__desc">{p.hint}。{p.desc}</p>
      <div className="sysmenu__actions">
        <button type="button" disabled={combat.dead || full || count <= 0} onClick={onUse}>
          {combat.dead ? '无法服用' : full ? '已到上限' : '服用'}
        </button>
      </div>
    </>
  );
}

function BuffDetail({ id, count, onUse }) {
  const p = BUFF_ITEMS[id];
  const left = combat.buffs?.[p.stat] || 0;
  const label = { atk: '攻击', def: '防御', maxHp: '最大生命', mpRegen: '回蓝' }[p.stat] || p.stat;
  return (
    <>
      <p className="sysmenu__kind">临时增益药 · 持有 {count}</p>
      <h3 style={{ color: p.color }}>{p.name}</h3>
      {p.plate && <img className="sysmenu__plate" src={publicUrl(p.plate)} alt={p.name} />}
      <p className="sysmenu__stat">{label} +{Math.round(p.amount * 100)}% · 持续 {p.duration} 秒</p>
      <p className="sysmenu__desc">{p.hint}。{p.desc}</p>
      <div className="sysmenu__actions">
        <button type="button" disabled={combat.dead || count <= 0 || left > 0} onClick={onUse}>
          {combat.dead ? '无法服用' : left > 0 ? `同类药力剩 ${Math.ceil(left)} 秒` : '服用'}
        </button>
      </div>
    </>
  );
}

function PotionDetail({ id, count, onUse, onQuick }) {
  const p = POTIONS[id];
  const bound = combat.quickPot === id;
  const isMp = (p.kind || 'hp') === 'mp';
  const s = liveStats();
  const full = isMp ? combat.mp >= s.maxMp - 0.5 : combat.hp >= s.maxHp - 0.5;
  const cantDrink = combat.dead || full;
  return (
    <>
      <p className="sysmenu__kind">{isMp ? '回蓝药' : '回血药'} · 持有 {count}</p>
      <h3 style={{ color: p.color }}>{p.name}</h3>
      {p.plate && <img className="sysmenu__plate" src={publicUrl(p.plate)} alt={p.name} />}
      <p className="sysmenu__stat">恢复 {isMp ? p.mp : p.hp} 点{isMp ? '法力' : '生命'}</p>
      <p className="sysmenu__desc">{p.desc}</p>
      <div className="sysmenu__actions">
        <button type="button" disabled={cantDrink} onClick={onUse}>
          {combat.dead ? '无法服用' : full ? (isMp ? '法力已满' : '生命已满') : '服用'}
        </button>
        <button type="button" disabled={bound} onClick={onQuick}>
          {bound ? '已设为 Q 键' : '设为快捷键'}
        </button>
      </div>
    </>
  );
}

export default function SystemMenu({ onClose, pc = false }) {
  const [tab, setTab] = useState(TABS[0].id);

  useLayoutEffect(() => {
    world.paused = true;
    const html = document.documentElement;
    html.classList.add('sysmenu-open');
    return () => {
      world.paused = false;
      html.classList.remove('sysmenu-open');
    };
  }, []);

  return (
    <div className="sysmenu" role="dialog" aria-modal="true" aria-label="系统菜单">
      <div className="sysmenu__page">
        <header className="sysmenu__head">
          <b className="sysmenu__title">系统</b>
          <span className="sysmenu__pause">战斗已暂停</span>
          <div className="sysmenu__tabs" role="tablist">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                className={`sysmenu__tab${tab === t.id ? ' on' : ''}`}
                onClick={() => setTab(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
          {pc && <span className="sysmenu__hint">Esc 关闭</span>}
          <button type="button" className="sysmenu__close" aria-label="关闭系统菜单" onClick={onClose}>
            关闭
          </button>
        </header>
        {tab === 'bag' && <BagScreen />}
        {tab === 'skill' && <SkillScreen pc={pc} />}
        {tab === 'save' && <SaveScreen onClose={onClose} />}
      </div>
    </div>
  );
}

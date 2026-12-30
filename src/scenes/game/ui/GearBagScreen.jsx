import { useEffect, useRef, useState } from 'react';
import { MATS,
  RELIC_ORDER,
  RELICS,
  RECIPES,
  readyRecipes,
  tryCraft,
  hasRelic,
  matCount,
  matSnapshot,
  relicCount,
  takeMat,
  canCraftMeteorToken,
  craftMeteorToken,
  METEOR_TOKEN_CAP,
  METEOR_TOKEN_BAG_CAP,
  METEOR_IRON_COST, visibleBagRecipes } from '../story/relics';
import { getMapId } from '../maps/registry';
import { canSprinkle, drinkCraft, sprinkle, sprinkleBlockReason } from '../story/mist';
import { publicUrl } from '../../../lib/publicUrl';
import { syncStoryRewards } from '../story/script';
import { chapter } from '../story/chapter1';
import {
  ACCESSORIES,
  ACCESSORY_ORDER,
  ARMORS,
  ARMOR_ORDER,
  BUFF_ITEMS,
  BUFF_ORDER,
  PERMANENT_ITEMS,
  PERMANENT_ORDER,
  POTIONS,
  POTION_ORDER,
  WEAPONS,
  WEAPON_ORDER,
  combat,
  equipAccessory,
  equipArmor,
  equipWeapon,
  liveStats,
  permanentUsed,
  previewGearStats,
  setQuickPotion,
  unequipAccessory,
  unequipArmor,
  unequipWeapon,
  useBuffItem,
  usePermanentItem,
  usePotion,
  PLAYER_CRIT_RATE,
  PLAYER_CRIT_MULT,
  playerCritRateBonus,
  playerSpeedMult,
  xpToNext,
  LEVEL_MAX,
} from '../stores/combatStore';
import { GameIcon, itemIconName } from './gameIcons';
import MobileSlotPicker from './MobileSlotPicker';
import { CharacterPaperDoll, ItemModelPreview } from './ItemPreview3D';
import MazeMapModal from './MazeMapModal';
import MazeMapSvg from './MazeMapSvg';
import { MAZE_MAP_ITEM_ID, MAZE_MAP_META, getMazeMapMarkers, hasMazeMap, isMazeMapUnread, markMazeMapRead } from '../maps/kit/mazeMapData';
import './mazeMapModal.css';
import { pickupSpec } from '../equipment/pickupModels';

const BAG_TABS = [
  { id: 'gear', label: '装备', icon: 'uiBag' },
  { id: 'item', label: '道具', icon: 'pHp' },
  { id: 'mat', label: '材料', icon: 'uiMat' },
  { id: 'relic', label: '剧情', icon: 'uiRelic' },
];

const GEAR_FILTERS = [
  { id: 'all', label: '全部' },
  { id: 'weapon', label: '武器' },
  { id: 'armor', label: '衣甲' },
  { id: 'accessory', label: '配饰' },
];

const CRAFT_RELICS = new Set(['plantain', 'mushroom']);
const USABLE_RELICS = new Set(['mistPack', 'resin']);
const USABLE_MATS = new Set(['packedRation', 'mossWater', 'phosphor']);

function metaFor(kind, id) {
  if (kind === 'weapon') return WEAPONS[id];
  if (kind === 'armor') return ARMORS[id];
  if (kind === 'accessory') return ACCESSORIES[id];
  if (kind === 'potion') return POTIONS[id];
  if (kind === 'permanent') return PERMANENT_ITEMS[id];
  if (kind === 'buff') return BUFF_ITEMS[id];
  if (kind === 'map') return MAZE_MAP_META;
  if (kind === 'relic') return RELICS[id];
  return MATS[id];
}

function itemKey(it) {
  return `${it.kind}:${it.id}`;
}

function isWorn(kind, id) {
  if (kind === 'weapon') return combat.weapon === id;
  if (kind === 'armor') return combat.armor === id;
  if (kind === 'accessory') return combat.accessory === id;
  return false;
}

function kindLabel(kind) {
  return {
    weapon: '武器', armor: '衣甲', accessory: '配饰',
    potion: '恢复药', permanent: '永久成长药', buff: '临时增益药',
    relic: '剧情信物', mat: '材料', map: '迷宫舆图',
  }[kind] || '物品';
}

function bagSignature() {
  let sig = `${combat.weapon}|${combat.armor}|${combat.accessory}|${combat.quickPot}|${combat.level}|${Math.ceil(combat.hp)}|${Math.ceil(combat.mp)}|${combat.dead ? 1 : 0}|`;
  for (const id of Object.keys(WEAPONS)) sig += combat.owned[id] ? '1' : '0';
  for (const id of ARMOR_ORDER) sig += combat.ownedArmor?.[id] ? '1' : '0';
  for (const id of ACCESSORY_ORDER) sig += combat.ownedAccessory?.[id] ? '1' : '0';
  for (const id of POTION_ORDER) sig += `|${combat.pots[id] || 0}`;
  for (const id of PERMANENT_ORDER) sig += `|${combat.permanentPots?.[id] || 0}`;
  for (const id of BUFF_ORDER) sig += `|${combat.buffPots?.[id] || 0}`;
  for (const key of ['maxHp', 'maxMp', 'atk', 'def']) sig += `|${combat.permanent?.[key] || 0}`;
  for (const key of ['atk', 'def', 'maxHp', 'mpRegen']) sig += `|${Math.ceil((combat.buffs?.[key] || 0) * 10)}`;
  for (const id of RELIC_ORDER) sig += relicCount(id);
  for (const id of Object.keys(MATS)) sig += `|${matCount(id)}`;
  sig += `|${hasMazeMap(chapter) ? 1 : 0}:${isMazeMapUnread(chapter) ? 1 : 0}`;
  return sig;
}

function ownedItems() {
  const list = [];
  if (hasMazeMap(chapter)) list.push({ kind: 'map', id: MAZE_MAP_ITEM_ID });
  for (const id of Object.keys(WEAPONS)) if (combat.owned[id]) list.push({ kind: 'weapon', id });
  for (const id of ARMOR_ORDER) if (combat.ownedArmor?.[id]) list.push({ kind: 'armor', id });
  for (const id of ACCESSORY_ORDER) if (combat.ownedAccessory?.[id]) list.push({ kind: 'accessory', id });
  for (const id of POTION_ORDER) if ((combat.pots[id] || 0) > 0) list.push({ kind: 'potion', id, count: combat.pots[id] });
  for (const id of PERMANENT_ORDER) if ((combat.permanentPots?.[id] || 0) > 0) list.push({ kind: 'permanent', id, count: combat.permanentPots[id] });
  for (const id of BUFF_ORDER) if ((combat.buffPots?.[id] || 0) > 0) list.push({ kind: 'buff', id, count: combat.buffPots[id] });
  for (const id of RELIC_ORDER) {
    if (!hasRelic(id) || CRAFT_RELICS.has(id)) continue;
    list.push({ kind: 'relic', id, count: relicCount(id) });
  }
  for (const id of Object.keys(matSnapshot())) list.push({ kind: 'mat', id, count: matCount(id) });
  return list;
}

function inTab(it, tab, gearKind) {
  if (tab === 'gear') {
    if (!['weapon', 'armor', 'accessory'].includes(it.kind)) return false;
    return gearKind === 'all' || it.kind === gearKind;
  }
  if (tab === 'item') {
    if (it.kind === 'potion' || it.kind === 'permanent' || it.kind === 'buff') return true;
    if (it.kind === 'map') return true;
    if (it.kind === 'relic') return USABLE_RELICS.has(it.id);
    return it.kind === 'mat' && USABLE_MATS.has(it.id);
  }
  if (tab === 'mat') {
    if (it.kind === 'mat') return !USABLE_MATS.has(it.id);
    return it.kind === 'relic' && CRAFT_RELICS.has(it.id);
  }
  if (tab === 'relic') {
    if (it.kind !== 'relic') return false;
    return !USABLE_RELICS.has(it.id) && !CRAFT_RELICS.has(it.id);
  }
  return false;
}

function PlateImage({ src, style, fallback }) {
  const [failed, setFailed] = useState(false);
  if (failed) return fallback || null;
  return <img src={src} alt="" draggable={false} onError={() => setFailed(true)} style={style} />;
}

function ItemGlyph({ kind, id, meta }) {
  if ((kind === 'relic' || kind === 'mat' || kind === 'accessory') && meta?.plate) {
    return (
      <PlateImage
        src={publicUrl(meta.plate) + (meta.plate === '/props/ui/acc-windIronToken.png' ? '?v=2' : '')}
        style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 6, display: 'block' }}
        fallback={<svg className="paper-glyph" viewBox="0 0 32 32" fill={meta.color || 'currentColor'} aria-hidden="true"><path d={meta.icon || ''} fillRule="evenodd" /></svg>}
      />
    );
  }
  if ((kind === 'relic' || kind === 'mat' || kind === 'accessory') && meta?.icon) {
    return (
      <svg className="paper-glyph" viewBox="0 0 32 32" fill={meta.color || 'currentColor'} aria-hidden="true">
        <path d={meta.icon} fillRule="evenodd" />
      </svg>
    );
  }
  if (kind === 'map') {
    return (
      <svg className="paper-glyph" viewBox="0 0 32 32" aria-hidden="true">
        <rect x="4" y="4" width="4" height="24" rx="2" fill="#5a3418" />
        <rect x="24" y="4" width="4" height="24" rx="2" fill="#5a3418" />
        <rect x="7.5" y="6.5" width="17" height="19" rx="1" fill="#efe0b8" stroke="#b8924a" strokeWidth="1" />
        <path d="M11 11h10M11 15h8" stroke="#7a5230" strokeWidth="1.4" strokeLinecap="round" />
        <rect x="18" y="17" width="4.5" height="4.5" fill="#b82d20" />
      </svg>
    );
  }
  return <GameIcon name={itemIconName(kind, id)} className="paper-glyph" />;
}

function gearBonusLines(kind, item) {
  const bits = [];
  if (kind === 'weapon') bits.push(`攻击 +${item.atk}`);
  if (kind === 'armor' || kind === 'accessory') {
    if (item.atk) bits.push(`攻击 +${item.atk}`);
    if (item.def) bits.push(`防御 +${item.def}`);
    if (item.maxHp) bits.push(`最大生命 +${item.maxHp}`);
    if (item.maxMp) bits.push(`最大法力 +${item.maxMp}`);
    if (item.healBoost) bits.push(`恢复药效果 +${Math.round(item.healBoost * 100)}%`);
    if (item.slowResist) bits.push(`减速时间 -${Math.round(item.slowResist * 100)}%`);
    if (item.fogBoost) bits.push(`清雾时间 +${Math.round(item.fogBoost * 100)}%`);
    if (item.lifesteal) bits.push(`吸血 ${Math.round(item.lifesteal * 100)}%`);
    if (item.critChance) bits.push(`暴击率 +${Math.round(item.critChance * 100)}%`);
  }
  if (kind === 'potion') {
    if (item.hp) bits.push(`恢复生命 +${item.hp}`);
    if (item.mp) bits.push(`恢复法力 +${item.mp}`);
  }
  if (kind === 'buff') {
    if (item.stat === 'cleanse') bits.push(`驱散迟滞减速并防缠绕 ${item.duration} 秒`);
    else {
      const label = { atk: '攻击', def: '防御', maxHp: '最大生命', mpRegen: '法力回复', speed: '移动速度' }[item.stat] || item.stat;
      bits.push(`${label} +${Math.round(item.amount * 100)}% · 持续 ${item.duration} 秒`);
    }
  }
  if (kind === 'permanent') {
    const label = { maxHp: '最大生命', maxMp: '最大法力', atk: '攻击', def: '防御' }[item.stat] || item.stat;
    bits.push(`永久${label} +${item.amount} · 上限 ${item.cap} 次`);
  }
  return bits;
}

function StatDeltaTable({ kind, id }) {
  const { before, after, deltas } = previewGearStats(kind, id);
  const rows = [
    { key: 'atk', label: '攻击', b: before.atk, a: after.atk, d: deltas.atk },
    { key: 'def', label: '防御', b: before.def, a: after.def, d: deltas.def },
    { key: 'maxHp', label: '生命', b: before.maxHp, a: after.maxHp, d: deltas.maxHp },
    { key: 'maxMp', label: '法力', b: before.maxMp, a: after.maxMp, d: deltas.maxMp },
  ];
  return (
    <div className="paper-delta">
      <div className="paper-delta__head">
        <span>换装对比</span>
        <span>现在 → 换上后</span>
      </div>
      {rows.map((r) => (
        <div key={r.key} className={`paper-delta__row${r.d > 0 ? ' up' : r.d < 0 ? ' down' : ''}`}>
          <span>{r.label}</span>
          <span>
            {r.b} → {r.a}
            {r.d !== 0 && <em className="paper-delta__tag">{r.d > 0 ? `↑ +${r.d}` : `↓ ${r.d}`}</em>}
          </span>
        </div>
      ))}
    </div>
  );
}

export default function GearBagScreen({ pc = false }) {
  const [sig, setSig] = useState(bagSignature);
  const [bagTab, setBagTab] = useState('gear');
  const [gearKind, setGearKind] = useState('all');
  const [mazeMapOpen, setMazeMapOpen] = useState(false);
  const [preferOrigImg, setPreferOrigImg] = useState(false);
  const [selected, setSelected] = useState(() => itemKey(ownedItems()[0] || { kind: 'weapon', id: 'wood' }));
  const gridRef = useRef(null);
  useEffect(() => { setPreferOrigImg(false); }, [selected]);
  const cellRefs = useRef([]);

  useEffect(() => {
    if (syncStoryRewards().length) setSig(bagSignature());
    const id = setInterval(() => setSig(bagSignature()), 180);
    return () => clearInterval(id);
  }, []);

  const items = ownedItems();
  const shown = items.filter((it) => inTab(it, bagTab, gearKind));
  const shownKey = shown.map(itemKey).join(',');
  // 分类切换或选中项不在当前列表时，自动落到第一项（避免右侧显示背包里已被滤掉的东西）。
  useEffect(() => {
    setSelected((cur) => {
      const keys = shown.map(itemKey);
      if (keys.includes(cur)) return cur;
      return keys[0] || '';
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bagTab, gearKind, shownKey]);

  const refresh = () => setSig(bagSignature());
  const current = items.find((it) => itemKey(it) === selected) || null;
  const meta = current ? metaFor(current.kind, current.id) : null;
  const s = liveStats();
  const wornMeta = {
    weapon: WEAPONS[combat.weapon],
    armor: ARMORS[combat.armor],
    accessory: combat.accessory ? ACCESSORIES[combat.accessory] : null,
  };

  const openMazeMap = () => {
    markMazeMapRead(chapter);
    setMazeMapOpen(true);
    refresh();
  };

  const handlePrimaryAction = (it) => {
    if (!it || !metaFor(it.kind, it.id)) return;
    const { kind, id } = it;
    if (kind === 'map') { openMazeMap(); return; }
    if (kind === 'weapon') equipWeapon(id);
    else if (kind === 'armor') equipArmor(id);
    else if (kind === 'accessory') equipAccessory(id);
    else if (kind === 'potion') usePotion(id);
    else if (kind === 'permanent') usePermanentItem(id);
    else if (kind === 'buff') useBuffItem(id);
    else if (kind === 'relic' && USABLE_RELICS.has(id)) sprinkle(id);
    refresh();
  };

  const onGridKeyDown = (e) => {
    if (!shown.length) return;
    const idx = shown.findIndex((it) => itemKey(it) === selected);
    let next = idx < 0 ? 0 : idx;
    let handled = true;
    const cols = Math.max(1, gridRef.current ? getComputedStyle(gridRef.current).gridTemplateColumns.split(' ').filter(Boolean).length : 5);
    if (e.key === 'ArrowRight') next = Math.min(shown.length - 1, next + 1);
    else if (e.key === 'ArrowLeft') next = Math.max(0, next - 1);
    else if (e.key === 'ArrowDown') next = Math.min(shown.length - 1, next + cols);
    else if (e.key === 'ArrowUp') next = Math.max(0, next - cols);
    else if (e.key === 'Enter') handlePrimaryAction(current);
    else handled = false;
    if (handled) {
      e.preventDefault();
      if (next !== idx) {
        setSelected(itemKey(shown[next]));
        cellRefs.current[next]?.focus?.({ preventScroll: false });
      }
    }
  };

  const selectSlot = (kind) => {
    setBagTab('gear');
    const id = kind === 'weapon' ? combat.weapon : kind === 'armor' ? combat.armor : combat.accessory;
    if (id) {
      setGearKind('all');
      setSelected(`${kind}:${id}`);
    } else {
      setGearKind(kind);
    }
  };

  const renderActions = () => {
    if (!current || !meta) return null;
    const { kind, id } = current;
    if (kind === 'map') {
      return (
        <div className="paper-actions">
          <button type="button" className="paper-btn paper-btn--gold" onClick={openMazeMap}>放大地图查看</button>
        </div>
      );
    }
    if (kind === 'weapon' || kind === 'armor' || kind === 'accessory') {
      const worn = isWorn(kind, id);
      const onEquip = () => {
        const ok = kind === 'weapon' ? equipWeapon(id) : kind === 'armor' ? equipArmor(id) : equipAccessory(id);
        if (ok) refresh();
      };
      const onUnequip = () => {
        const ok = kind === 'weapon' ? unequipWeapon() : kind === 'armor' ? unequipArmor() : unequipAccessory();
        if (ok) refresh();
      };
      return (
        <div className="paper-actions">
          <button type="button" className="paper-btn paper-btn--gold" disabled={worn} onClick={onEquip}>
            {worn ? '装备中' : '装备'}
          </button>
          <button type="button" className="paper-btn" disabled={!worn || (kind === 'armor' && !combat.armor)} onClick={onUnequip}>
            卸下
          </button>
        </div>
      );
    }
    if (kind === 'potion') {
      const isMp = (meta.kind || 'hp') === 'mp';
      const full = isMp ? combat.mp >= s.maxMp - 0.5 : combat.hp >= s.maxHp - 0.5;
      const bound = combat.quickPot === id;
      return (
        <>
          {!pc && <MobileSlotPicker kind="potion" potId={id} onChanged={refresh} />}
          <div className="paper-actions">
            <button
              type="button"
              className="paper-btn paper-btn--gold"
              disabled={combat.dead || full}
              onClick={() => { if (usePotion(id)) refresh(); }}
            >
              {combat.dead ? '无法服用' : full ? (isMp ? '法力已满' : '生命已满') : '立即服用'}
            </button>
            <button
              type="button"
              className="paper-btn"
              disabled={bound}
              onClick={() => { if (setQuickPotion(id)) refresh(); }}
            >
              {bound ? (pc ? '已是 Q 快捷药' : '已是快捷药') : '设为快捷药'}
            </button>
          </div>
        </>
      );
    }
    if (kind === 'permanent') {
      const used = permanentUsed(id), fullCap = used >= meta.cap;
      return (
        <div className="paper-actions">
          <div className="paper-cap">已服用 {used} / {meta.cap} 次</div>
          <button
            type="button"
            className="paper-btn paper-btn--gold"
            disabled={combat.dead || fullCap || current.count <= 0}
            onClick={() => { if (usePermanentItem(id)) refresh(); }}
          >
            {fullCap ? '已达上限' : '服用'}
          </button>
        </div>
      );
    }
    if (kind === 'buff') {
      const left = combat.buffs?.[meta.stat] || 0;
      return (
        <div className="paper-actions">
          <button
            type="button"
            className="paper-btn paper-btn--gold"
            disabled={combat.dead || current.count <= 0 || left > 0}
            onClick={() => { if (useBuffItem(id)) refresh(); }}
          >
            {combat.dead ? '无法服用' : left > 0 ? `药力剩 ${Math.ceil(left)} 秒` : '服用'}
          </button>
        </div>
      );
    }
    if (kind === 'relic' && USABLE_RELICS.has(id)) {
      const reason = sprinkleBlockReason(id);
      const baseLabel = id === 'mistPack' ? '撒下驱雾（退雾约 28 秒）' : '撒开压雾（松脂退雾约 14 秒）';
      const ok = canSprinkle(id);
      return (
        <div className="paper-actions" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 6 }}>
          <button type="button" className="paper-btn paper-btn--gold" disabled={!ok} onClick={() => { if (sprinkle(id)) refresh(); }}>
            {ok ? baseLabel : (reason || baseLabel)}
          </button>
          {ok && <p className="paper-note" style={{ margin: 0, fontSize: 12 }}>仅在松间石阶深雾生效，撒开消耗 1 {id === 'mistPack' ? '包' : '块'}。</p>}
        </div>
      );
    }
    if (kind === 'mat' && id === 'phosphor') {
      const reason = sprinkleBlockReason('phosphor');
      const ok = canSprinkle('phosphor');
      return (
        <div className="paper-actions" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 6 }}>
          <button type="button" className="paper-btn paper-btn--gold" disabled={!ok} onClick={() => { if (sprinkle('phosphor')) refresh(); }}>
            {ok ? '撒开压雾（约 12 秒）' : (reason || '磷粉不足')}
          </button>
          {ok && <p className="paper-note" style={{ margin: 0, fontSize: 12 }}>仅在松间石阶深雾生效，撒开消耗 1 份磷粉。</p>}
        </div>
      );
    }
    if (kind === 'mat' && (id === 'packedRation' || id === 'mossWater')) {
      const label = id === 'mossWater' ? '喝下清水' : '吃下干粮';
      return (
        <div className="paper-actions">
          <button
            type="button"
            className="paper-btn paper-btn--gold"
            disabled={current.count < 1 || combat.dead}
            onClick={() => {
              if (id === 'mossWater') {
                if (takeMat('mossWater')) drinkCraft({ heal: 10, clearSlow: true });
              } else if (takeMat('packedRation')) drinkCraft({ heal: 15 });
              refresh();
            }}
          >
            {label}
          </button>
        </div>
      );
    }
    if (kind === 'mat' && (id === 'meteorToken' || id === 'meteorIron')) {
      const check = canCraftMeteorToken();
      return (
        <div className="paper-actions" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
          <div className="paper-cap">陨星令现有 {matCount('meteorToken')} 枚（背包合成上限 {METEOR_TOKEN_BAG_CAP} · 全局最大 {METEOR_TOKEN_CAP}）· 残铁 {matCount('meteorIron')} 枚</div>
          <button
            type="button"
            className="paper-btn paper-btn--gold"
            disabled={!check.ok}
            onClick={() => { if (craftMeteorToken()) refresh(); }}
          >
            {check.ok ? `合成陨星令 ×1（耗陨星残铁 ×${METEOR_IRON_COST}）` : check.reason}
          </button>
          <p className="paper-note" style={{ margin: 0 }}>施展术法「陨石天降」每次消耗 1 枚。陨石天降一生限施展 10 次（冷却 60 秒，每次施展提示剩余次数），令牌只是媒介；残铁由各地小怪掉落，黄山较多。日常合成最多随身带 10 枚。</p>
        </div>
      );
    }
    if (kind === 'relic' && typeof id === 'string' && id.startsWith('skill')) {
      return <p className="paper-note">武功秘籍 · 已参悟收入行囊，对应招式自动习得，无需装备或服用。</p>;
    }
    if (kind === 'relic' && meta.keepsake) {
      return <p className="paper-note">{meta.keepsake}</p>;
    }
    if (kind === 'relic' && (id === 'plantain' || id === 'mushroom')) {
      return <p className="paper-note">采药材料 · 可在下方配方里合成驱雾散；用掉后可回原处再采。</p>;
    }
    return <p className="paper-note">剧情信物，不可装备。</p>;
  };

  const emptyHint = bagTab === 'gear'
    ? (gearKind === 'accessory' ? '还没有配饰：第 3/4 章主线里程碑会保底发基础实战配饰；第 5/6/7/8 章地图隐蔽角落各藏有一只专属配饰宝箱（另有 2%~3% 野怪掉落）；老周、阿桑、小满、玄一、清和的支线另有纪念配饰。' : '这一栏还没有装备。')
    : bagTab === 'mat'
      ? '还没有材料。'
      : bagTab === 'relic'
        ? '还没有剧情信物。'
        : '还没有道具或药品。';

  const hpPct = Math.max(0, Math.min(100, (combat.hp / Math.max(1, s.maxHp)) * 100));
  const mpPct = Math.max(0, Math.min(100, (combat.mp / Math.max(1, s.maxMp)) * 100));

  return (
    <div className="paper-bag">
      {/* 左栏：纸娃娃槽位 + 小武预览 + 面板数值 */}
      <section className="paper-doll-card" aria-label="当前装备与属性">
        <div className="paper-doll-head">
          <span className="paper-eyebrow">行装</span>
          <span className="paper-lv">Lv.{combat.level}</span>
        </div>
        <div className="paper-doll-stage">
          <CharacterPaperDoll />
          {[
            { kind: 'weapon', tag: '武' },
            { kind: 'armor', tag: '甲' },
            { kind: 'accessory', tag: '饰' },
          ].map(({ kind, tag }, i) => {
            const m = wornMeta[kind];
            const active = current?.kind === kind && m && current?.id === m.id;
            return (
              <button
                key={kind}
                type="button"
                className={`paper-doll-slot paper-doll-slot--${kind}${m ? '' : ' is-empty'}${active ? ' is-sel' : ''}`}
                style={{ '--doll-i': i }}
                onClick={() => selectSlot(kind)}
                title={m ? `${tag}：${m.name}` : `${tag}：未佩戴（点击查看可装备项）`}
                aria-label={m ? `已装备 ${m.name}` : `${tag}槽 空`}
              >
                {m ? <ItemGlyph kind={kind} id={m.id} meta={m} /> : <span className="paper-doll-slot__empty">{tag}</span>}
                <i>{tag}</i>
              </button>
            );
          })}
        </div>
        <div className="paper-vitals">
          <div className="paper-vital">
            <div className="paper-vital__labels"><span>气血</span><b>{Math.ceil(combat.hp)} / {s.maxHp}</b></div>
            <div className="paper-bar paper-bar--hp"><i style={{ width: `${hpPct}%` }} /></div>
          </div>
          <div className="paper-vital">
            <div className="paper-vital__labels"><span>内力</span><b>{Math.floor(combat.mp)} / {s.maxMp}</b></div>
            <div className="paper-bar paper-bar--mp"><i style={{ width: `${mpPct}%` }} /></div>
          </div>
          <div className="paper-vital">
            <div className="paper-vital__labels">
              <span>经验（Lv.{combat.level}）</span>
              <b>{combat.level >= LEVEL_MAX ? '已满级' : `${Math.floor(combat.xp || 0)} / ${s.xpNeed || xpToNext(combat.level)}`}</b>
            </div>
            <div className="paper-bar paper-bar--xp">
              <i style={{ width: `${combat.level >= LEVEL_MAX ? 100 : Math.min(100, Math.max(0, ((combat.xp || 0) / (s.xpNeed || xpToNext(combat.level) || 1)) * 100))}%` }} />
            </div>
          </div>
          <div className="paper-atkdef">
            <div><span>攻击</span><b>{s.atk}</b></div>
            <div><span>防御</span><b>{s.def}</b></div>
            <div><span>暴击率</span><b>{Math.round(Math.min(0.55, PLAYER_CRIT_RATE + playerCritRateBonus()) * 100)}%</b></div>
            <div><span>暴击伤害</span><b>{Math.round(PLAYER_CRIT_MULT * 100)}%</b></div>
            <div><span>吸血</span><b>{Math.round((s.lifesteal || 0) * 100)}%</b></div>
            <div><span>药疗加成</span><b>{Math.round((s.healBoost || 0) * 100)}%</b></div>
            <div><span>移速</span><b>{Math.round(playerSpeedMult() * 100)}%</b></div>
            <div><span>奇物攻/防</span><b>+{s.permanentAtk || 0}/+{s.permanentDef || 0}</b></div>
          </div>
          <div className="paper-gear-brief">
            武器：{s.weaponName}{s.weaponAtk ? `（攻 +${s.weaponAtk}）` : ''} · 衣甲：{s.armorName}
          </div>
        </div>
      </section>

      {/* 中栏：分类 + 网格 */}
      <section className="paper-bag-mid" aria-label="背包列表">
        <div className="paper-tabs" role="tablist" aria-label="背包分类">
          {BAG_TABS.map((t) => {
            const count = items.filter((it) => inTab(it, t.id, 'all')).length;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={bagTab === t.id}
                className={`paper-tab${bagTab === t.id ? ' is-on' : ''}`}
                onClick={() => setBagTab(t.id)}
              >
                <GameIcon name={t.icon} className="paper-tab__icon" />
                <span>{t.label}</span>
                <em>{count}</em>
                {t.id === 'item' && isMazeMapUnread(chapter) && <i className="map-unread-dot" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
        {bagTab === 'gear' && (
          <div className="paper-subchips" aria-label="装备部位筛选">
            {GEAR_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                className={`paper-chip${gearKind === f.id ? ' is-on' : ''}`}
                onClick={() => setGearKind(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}
        <div
          ref={gridRef}
          className="paper-grid"
          aria-label="物品格子"
          onKeyDown={onGridKeyDown}
        >
          {shown.map((it, i) => {
            const m = metaFor(it.kind, it.id);
            const k = itemKey(it);
            const worn = isWorn(it.kind, it.id);
            const qBound = it.kind === 'potion' && combat.quickPot === it.id;
            const on = selected === k;
            return (
              <button
                key={k}
                ref={(el) => { cellRefs.current[i] = el; }}
                type="button"
                className={`paper-cell${on ? ' is-sel' : ''}${worn ? ' is-worn' : ''}`}
                style={{ '--c': m?.color || '#c8a86b' }}
                aria-pressed={on}
                aria-label={it.count > 1 ? `${m?.name} ×${it.count}` : m?.name}
                title={m?.name}
                onClick={() => setSelected(k)}
                onDoubleClick={() => handlePrimaryAction(it)}
              >
                <span className="paper-cell__art">
                  <ItemGlyph kind={it.kind} id={it.id} meta={m} />
                </span>
                {worn && <i className="paper-badge paper-badge--worn">装</i>}
                {qBound && <i className="paper-badge paper-badge--q">Q</i>}
                {it.count != null && it.count > 1 && <em className="paper-badge paper-badge--num">{it.count}</em>}
                {it.kind === 'map' && isMazeMapUnread(chapter) && <i className="map-unread-dot" aria-hidden="true" />}
                <span className="paper-cell__name">{m?.name}</span>
              </button>
            );
          })}
          {!shown.length && <p className="paper-empty">{emptyHint}</p>}
          {Array.from({ length: Math.max(0, (bagTab === 'gear' ? 18 : 16) - shown.length) }, (_, i) => (
            <div key={`ghost-${i}`} className="paper-cell paper-cell--ghost" aria-hidden="true" />
          ))}
        </div>
        <p className="paper-tip">单击选中 · 双击快速装备/使用 · 键盘方向键移动选择、回车执行</p>
      </section>

      {/* 右栏：详情 + 3D 预览 + 换装对比 */}
      <aside className="paper-detail" aria-label="物品介绍">
        {current && meta ? (
          <>
            <div className="paper-detail__stage" style={{ position: 'relative' }}>
              {current.kind === 'map' ? (
                <div style={{ width: '100%', maxWidth: 236, margin: '0 auto', cursor: 'pointer' }} onClick={openMazeMap} title="点击放大地图">
                  <MazeMapSvg mini markers={getMazeMapMarkers({ picked: chapter.picked || {}, ch8State: {} })} />
                </div>
              ) : (() => {
                const has3d = current.kind === 'weapon' || Boolean(pickupSpec(current.id));
                const showOrigImg = Boolean(meta.plate && (!has3d || preferOrigImg));
                return (
                  <>
                    {showOrigImg ? (
                      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <PlateImage
                          src={publicUrl(meta.plate) + (meta.plate === '/props/ui/acc-windIronToken.png' ? '?v=2' : '')}
                          style={{ maxWidth: '100%', maxHeight: '100%', width: 'auto', height: '100%', objectFit: 'contain', borderRadius: 8 }}
                          fallback={<ItemModelPreview kind={current.kind} id={current.id} iconName={itemIconName(current.kind, current.id)} color={meta.color} />}
                        />
                      </div>
                    ) : (
                      <ItemModelPreview kind={current.kind} id={current.id} iconName={itemIconName(current.kind, current.id)} color={meta.color} />
                    )}
                    {has3d && meta.plate && (
                      <button
                        type="button"
                        className="preview-mode-toggle"
                        onClick={() => setPreferOrigImg((v) => !v)}
                        title={showOrigImg ? '切换为 3D 环绕模型展示' : '切换查看静态原图（完整显示不裁切）'}
                      >
                        {showOrigImg ? '3D 环绕' : '查看原图'}
                      </button>
                    )}
                  </>
                );
              })()}
            </div>
            <p className="paper-kind">{kindLabel(current.kind)}{current.count != null ? ` · 持有 ${current.count}` : ''}</p>
            <h3 className="paper-title" style={{ '--name-c': meta.color }}>{meta.name}</h3>
            <div className="paper-bonus">
              {gearBonusLines(current.kind, meta).map((b) => <span key={b} className="paper-bonus__tag">{b}</span>)}
              {current.kind === 'permanent' && <span className="paper-bonus__tag">已服 {permanentUsed(current.id)}/{meta.cap}</span>}
            </div>
            {(current.kind === 'weapon' || current.kind === 'armor' || current.kind === 'accessory') && !isWorn(current.kind, current.id) && (
              <StatDeltaTable kind={current.kind} id={current.id} />
            )}
            <p className="paper-desc">{(() => {
              if (current.kind === 'relic' && current.id === 'earring' && (chapter.CH05_earring_held === false || chapter.earringSold === true)) {
                return '夜市换契交出一只，姐姐那只仍留木匣。晚宁随身戴的那只素银耳环，已在云海夜市换赎岁契时递了出去；姐姐留下的另一只仍收在半山居木匣里，两只都没掰断。';
              }
              return `${meta.hint ? `${meta.hint}。` : ''}${meta.desc}`;
            })()}</p>
            {renderActions()}
          </>
        ) : (
          <p className="paper-empty">从左侧选一件物品查看详情。</p>
        )}
          {bagTab === 'mat' && (
            <div style={{ marginTop: 12, borderTop: '1px solid rgba(210,179,122,0.2)', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="paper-cap" style={{ fontWeight: 600 }}>可合成配方（材料够即可做）</div>
              {(() => {
                const readyIds = new Set(readyRecipes().map((r) => r.id));
                const bagRecipes = visibleBagRecipes(chapter, getMapId() || chapter.where);
                const potNames = { hp: '回血丹', hpMid: '凝元丹', hpBig: '还魂丹', mp: '清心露', mpBig: '凝神露' };
                return bagRecipes.map((r) => {
                  const can = readyIds.has(r.id);
                  const reqRelics = Object.entries(r.take || {}).map(([k, n]) => `${RELICS[k]?.name || k} ${relicCount(k)}/${n}`);
                  const reqMats = Object.entries(r.mats || {}).map(([k, n]) => `${MATS[k]?.name || k} ${matCount(k)}/${n}`);
                  const reqPots = Object.entries(r.potsCost || {}).map(([k, n]) => `${potNames[k] || k} ${combat.pots?.[k] || 0}/${n}`);
                  return (
                    <div key={r.id} style={{ background: 'rgba(0,0,0,0.16)', border: '1px solid rgba(210,179,122,0.16)', borderRadius: 5, padding: '7px 9px', display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontSize: 13, color: 'var(--paper-gold)', fontWeight: 600 }}>{r.name}</span>
                        <button
                          type="button"
                          className={`paper-btn${can ? ' paper-btn--gold' : ''}`}
                          disabled={!can}
                          style={{ padding: '3px 10px', fontSize: 12 }}
                          onClick={() => { if (tryCraft(r.id)) refresh(); }}
                        >
                          {can ? '合成 ×1' : '材料不足'}
                        </button>
                      </div>
                      <div style={{ fontSize: 12, color: 'rgba(239,231,214,0.82)' }}>{r.detail}</div>
                      <div style={{ fontSize: 11, color: 'rgba(239,231,214,0.58)' }}>现有：{[...reqRelics, ...reqMats, ...reqPots].join(' · ') || '—'}</div>
                    </div>
                  );
                });
              })()}
            </div>
          )}
      </aside>

      {mazeMapOpen && <MazeMapModal onClose={() => { setMazeMapOpen(false); refresh(); }} />}
    </div>
  );
}

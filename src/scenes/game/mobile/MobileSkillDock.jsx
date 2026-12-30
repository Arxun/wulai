import { useEffect, useMemo, useRef, useState } from 'react';
import { GameIcon } from '../ui/gameIcons';
import { POTIONS, combat, usePotion } from '../stores/combatStore';
import { backstepState } from '../stores/dodgeStore';
import { isPoolSkillLearned } from '../skills/skillUnlocks';
import { beginMobileHold, endMobileHold, isPrimaryPointer, emitMobilePress } from './mobileInputStore';
import {
  MOBILE_SKILL_BY_POOL_ID,
  DEFAULT_MOBILE_SLOTS,
  getMobileSkillSlots,
  getMobilePotionSlots,
  readMobileDockSnapshot,
  computeMobileDockLayout,
} from './mobileSkillSlots';

function sameDockSnap(a, b) {
  if (!a || !b || a.dead !== b.dead || Math.floor(a.mp) !== Math.floor(b.mp)) return false;
  if (a.slots.length !== b.slots.length || a.pots.length !== b.pots.length) return false;
  for (let i = 0; i < a.slots.length; i++) {
    const x = a.slots[i], y = b.slots[i];
    if (x.meta !== y.meta || x.lowMp !== y.lowMp || x.locked !== y.locked) return false;
    if (Math.round(x.cd * 20) !== Math.round(y.cd * 20) || Math.round(x.active * 20) !== Math.round(y.active * 20)) return false;
  }
  for (let i = 0; i < a.pots.length; i++) {
    if (a.pots[i].potId !== b.pots[i].potId || a.pots[i].count !== b.pots[i].count) return false;
  }
  return true;
}

/** 切换键图标：双向箭头（纯图形一眼看懂「换一组」）。 */
function SwitchGlyph() {
  return (
    <svg viewBox="0 0 48 48" width="21" height="21" aria-hidden="true" className="switch-glyph">
      <path d="M10 17h24l-6-6 3.2-3.2L41 18.5l-9.8 10.7L28 26l6-6H10z" fill="currentColor" />
      <path d="M38 31H14l6 6-3.2 3.2L7 29.5l9.8-10.7L20 22l-6 6h24z" fill="currentColor" opacity="0.85" transform="translate(0,-1)" />
    </svg>
  );
}

/**
 * 手机右下战斗区（恢复老版「1–4 / 5–8」切换轮盘样式）：
 * - 右下：加大版独立大普攻圆钮（固定普攻）；
 * - 环绕弧线 5 个圆钮：前 4 个显示当前页技能（第 1 页角标 1–4，第 2 页角标 5–8）；
 *   第 5 个位于弧顶（最高处）为「切换键」，带双向箭头与 1-4 / 5-8 字样，点击在两组间切换；
 * - 未习得技能在对应页低调暗显（不再刷一排大字「未」占位，点击静默不弹剧透提示）；
 * - 跳跃（长按连跳保持）与「闪」在左侧竖排独立保留；两个药品快捷键在切换键上方并排。
 */
export default function MobileSkillDock({ wulaiLocked = false, onTrigger = null }) {
  const [page, setPage] = useState(0); // 0: 技能 1–4；1: 技能 5–8
  const [slots, setSlots] = useState(() => getMobileSkillSlots());
  const [potSlots, setPotSlots] = useState(() => getMobilePotionSlots());
  const [snap, setSnap] = useState(() => readMobileDockSnapshot(slots, potSlots, { wulaiLocked }));
  const [bsCd, setBsCd] = useState(() => backstepState.cd);

  useEffect(() => {
    const id = setInterval(() => {
      const s = getMobileSkillSlots();
      const p = getMobilePotionSlots();
      setSlots((prev) => (prev.length === s.length && prev.every((v, i) => v === s[i]) ? prev : s));
      setPotSlots((prev) => (prev.length === p.length && prev.every((v, i) => v === p[i]) ? prev : p));
      const nextSnap = readMobileDockSnapshot(s, p, { wulaiLocked });
      setSnap((prev) => (sameDockSnap(prev, nextSnap) ? prev : nextSnap));
      const cdNow = backstepState.cd;
      setBsCd((prev) => (Math.abs(prev - cdNow) < 0.05 ? prev : cdNow));
    }, 80);
    return () => clearInterval(id);
  }, [wulaiLocked]);

  const jumpPointers = useRef(new Set());

  useEffect(() => () => {
    for (const id of jumpPointers.current) endMobileHold('Space', id);
    jumpPointers.current.clear();
  }, []);

  const layout = useMemo(() => computeMobileDockLayout(false), []);

  const triggerPool = (poolId) => {
    if (combat.dead) return;
    if (onTrigger) { onTrigger(poolId); return; }
    const map = { attack: 'KeyJ', heavy: 'KeyK', whirl: 'KeyE', wulai: 'KeyR' };
    emitMobilePress(map[poolId] || 'KeyJ');
  };

  const tapAttack = (e) => {
    e.preventDefault();
    if (combat.dead || !isPrimaryPointer(e)) return;
    emitMobilePress('KeyJ');
  };

  const tapPot = (idx) => (e) => {
    e.preventDefault();
    if (combat.dead || !isPrimaryPointer(e)) return;
    const potId = potSlots[idx];
    const pot = POTIONS[potId];
    const ok = usePotion(potId);
    if (!ok && pot && (combat.pots[potId] || 0) > 0) {
      combat.toast = pot.kind === 'mp' ? '蓝已满，无需喝药' : '血量已满，无需喝药';
      combat.toastAge = 1.4;
    }
  };

  const releaseJump = (e) => {
    if (!jumpPointers.current.has(e.pointerId)) return;
    jumpPointers.current.delete(e.pointerId);
    endMobileHold('Space', e.pointerId);
  };

  const bindJump = {
    onPointerDown: (e) => {
      e.preventDefault();
      if (combat.dead || !isPrimaryPointer(e)) return;
      try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch { /* 合成事件跳过 */ }
      if (jumpPointers.current.has(e.pointerId)) return;
      jumpPointers.current.add(e.pointerId);
      beginMobileHold('Space', e.pointerId, { emit: true });
    },
    onPointerUp: releaseJump,
    onPointerCancel: releaseJump,
    onLostPointerCapture: releaseJump,
  };

  const activeSlots = [0, 1, 2, 3].map((i) => {
    const globalIdx = page * 4 + i;
    const rawPoolId = slots[globalIdx];
    const safePoolId = rawPoolId && rawPoolId !== 'attack' ? rawPoolId : DEFAULT_MOBILE_SLOTS[globalIdx];
    return { globalIdx, pos: layout.orbit[i], poolId: safePoolId };
  });

  return (
    <div
      className="mobile-combat-cluster mobile-combat-cluster--icons mobile-combat-cluster--dock"
      style={{ width: layout.container.width, height: layout.container.height }}
      aria-label="手机战斗技能区"
    >
      {/* 最上方：两个嗑药快捷键 */}
      {snap.pots.map((p, i) => {
        const pos = layout.pots[i];
        return (
          <div key={`pot-${i}`} className="dock-arc-pot" style={{ left: pos.left, top: pos.top, width: pos.size }}>
            <button
              type="button"
              className={`dock-arc-pot__btn${p.count > 0 ? ' has-pots' : ' empty'}`}
              style={{ width: pos.size, height: pos.size }}
              aria-label={`药瓶${i + 1} ${p.name} ×${p.count}`}
              disabled={snap.dead || p.count <= 0}
              onPointerDown={tapPot(i)}
            >
              <GameIcon name={p.icon} className="mobile-skill-icon" />
              <em className="dock-arc-pot__count">{p.count}</em>
            </button>
            <span className="dock-arc-pot__name">{p.name}</span>
          </div>
        );
      })}

      {/* 跳跃键（独立保留在环绕起点左侧） */}
      <button
        type="button"
        className="mobile-skills__btn mobile-jump-btn dock-arc-jump"
        style={{ left: layout.jump.left, top: layout.jump.top, width: layout.jump.size, height: layout.jump.size }}
        aria-label="跳跃"
        disabled={snap.dead}
        {...bindJump}
      >
        <GameIcon name="uiJump" className="mobile-skill-icon" />
      </button>

      {/* 闪（瞬移闪避）：在跳跃键正上方 */}
      <button
        type="button"
        className={`mobile-backstep-btn${bsCd > 0.05 ? ' is-cd' : ''}`}
        data-testid="mobile-backstep"
        style={{
          left: layout.backstep.left,
          top: layout.backstep.top,
          width: layout.backstep.size,
          height: layout.backstep.size,
        }}
        aria-label="闪避"
        title="闪（瞬移闪避）：向移动方向瞬移闪身，无方向输入向后闪，带短暂无敌帧躲技能"
        onPointerDown={(e) => {
          e.preventDefault();
          if (!isPrimaryPointer(e) || combat.dead) return;
          emitMobilePress('KeyL');
        }}
      >
        {bsCd > 0.05 ? <span className="mobile-backstep-btn__cd">{bsCd.toFixed(1)}</span> : <span className="mobile-backstep-btn__glyph">闪</span>}
      </button>

      {/* 当前页的 4 个技能键（技能 1–4 或 技能 5–8） */}
      {activeSlots.map(({ globalIdx, poolId, pos }) => {
        const meta = MOBILE_SKILL_BY_POOL_ID[poolId] || MOBILE_SKILL_BY_POOL_ID.attack;
        const runtime = snap.slots?.[globalIdx]?.meta?.id === poolId ? snap.slots[globalIdx] : null;
        const cd = runtime ? runtime.cd : 0;
        const cdFrac = runtime ? runtime.cdFrac : 0;
        const active = runtime ? runtime.active : 0;
        const lowMp = runtime ? runtime.lowMp : false;
        const locked = runtime ? runtime.locked : false;
        const learned = isPoolSkillLearned(poolId);
        const onCd = learned && cd > 0.05 && active <= 0;
        return (
          <button
            key={`slot-${globalIdx}-${poolId}`}
            type="button"
            data-slot={globalIdx}
            data-learned={learned ? 'true' : 'false'}
            data-visible-slot={globalIdx % 4}
            className={`mobile-skills__btn mobile-skills__btn--orbit mobile-skill-btn skill-arc-btn${onCd ? ' mobile-skills__btn--cd' : ''}${lowMp && learned && !onCd ? ' mobile-skill-btn--lowmp' : ''}${active > 0 && learned ? ' is-buff-active' : ''}${learned ? '' : ' is-unlearned'}`}
            style={{ left: pos.left, top: pos.top, width: pos.size, height: pos.size, '--slot-c': meta.color }}
            aria-label={learned ? `技能${globalIdx + 1} ${meta.name}` : `技能${globalIdx + 1} ${meta.name}（未习得）`}
            disabled={snap.dead}
            onPointerDown={(e) => {
              e.preventDefault();
              if (!isPrimaryPointer(e) || snap.dead) return;
              if (!isPoolSkillLearned(poolId)) return; // 未习得静默，不弹提示不空放
              triggerPool(poolId);
            }}
          >
            <span className="skill-arc-index">{globalIdx + 1}</span>
            <GameIcon name={meta.icon} color={active > 0 && learned ? meta.color : undefined} className="mobile-skill-icon" />
            {learned && cdFrac > 0 && active <= 0 && <span className="mobile-cd-sweep" style={{ '--cd-frac': cdFrac }} />}
            {learned ? (
              active > 0 ? (
                <span className="mobile-skills__cd skill-arc-cd is-active">{Math.ceil(active)}</span>
              ) : onCd ? (
                <span className="mobile-skills__cd skill-arc-cd">{locked ? '锁' : Math.ceil(cd)}</span>
              ) : null
            ) : null}
          </button>
        );
      })}

      {/* 环绕第 5 个（弧顶最高处）：切换键，在技能 1–4 与技能 5–8 两组间切换 */}
      <button
        type="button"
        className={`skill-switch-btn${page === 1 ? ' is-alt' : ''}`}
        data-testid="mobile-skill-switch"
        style={{ left: layout.switchPos.left, top: layout.switchPos.top, width: layout.switchPos.size, height: layout.switchPos.size }}
        aria-label={page === 0 ? '切换到技能 5 至 8' : '切换回技能 1 至 4'}
        title={page === 0 ? '切换显示技能 5～8' : '切换显示技能 1～4'}
        onPointerDown={(e) => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          e.preventDefault();
          e.stopPropagation();
          setPage((p) => (p === 0 ? 1 : 0));
        }}
      >
        <SwitchGlyph />
        <span className="skill-switch-range">{page === 0 ? '1-4' : '5-8'}</span>
      </button>

      {/* 右下：加大版独立大普攻圆按钮 */}
      <button
        type="button"
        className="mobile-attack-btn"
        style={{ left: layout.attack.left, top: layout.attack.top, width: layout.attack.size, height: layout.attack.size, right: 'auto', bottom: 'auto' }}
        aria-label="普攻"
        disabled={snap.dead}
        onPointerDown={tapAttack}
      >
        <GameIcon name="skAttack" className="mobile-attack-btn__svg" />
      </button>
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import { GameIcon } from '../ui/gameIcons';
import { POTIONS, combat, usePotion } from '../stores/combatStore';
import { backstepState } from '../stores/dodgeStore';
import { beginMobileHold, endMobileHold, isPrimaryPointer, emitMobilePress } from './mobileInputStore';
import {
  MOBILE_SKILL_BY_POOL_ID,
  getMobileSkillSlots,
  getMobilePotionSlots,
  readMobileDockSnapshot,
  computeMobileDockLayout,
} from './mobileSkillSlots';

/** 切换键图标：双向箭头（无文字字母，纯图形一眼看懂「换一组」）。 */
function SwitchGlyph() {
  return (
    <svg viewBox="0 0 48 48" width="24" height="24" aria-hidden="true" className="switch-glyph">
      <path d="M10 17h24l-6-6 3.2-3.2L41 18.5l-9.8 10.7L28 26l6-6H10z" fill="currentColor" />
      <path d="M38 31H14l6 6-3.2 3.2L7 29.5l9.8-10.7L20 22l-6 6h24z" fill="currentColor" opacity="0.85" transform="translate(0,-1)" />
    </svg>
  );
}

/**
 * 手机右下战斗区（纯释放与切页，无编辑按钮——摆放位置在系统菜单「技能」与「背包」里指定）：
 * - 右下：加大版独立大普攻圆钮（110px，固定普攻）；
 * - 环绕弧线 5 个圆钮：前 4 个显示当前页技能（第 1 页角标 1–4，第 2 页角标 5–8，武功/内功/术法随意指定）；
 *   第 5 个位于环绕最上方（弧顶），固定为「切换键」：点击在技能 1–4 与技能 5–8 两组间切换；
 * - 跳跃圆钮独立保留在弧起点左侧；两个药品快捷键在环绕键上方并排。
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
      setSnap(readMobileDockSnapshot(s, p, { wulaiLocked }));
      setBsCd(backstepState.cd);
    }, 80);
    return () => clearInterval(id);
  }, [wulaiLocked]);

  const jumpPointers = useRef(new Set());

  // 卸载（对话弹出 / 上车切面板）时，只释放本组件确实按住过的跳跃指针；没按过绝不空发 release 触发原地跳
  useEffect(() => () => {
    for (const id of jumpPointers.current) endMobileHold('Space', id);
    jumpPointers.current.clear();
  }, []);

  const layout = computeMobileDockLayout(false);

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
    return { globalIdx, poolId: slots[globalIdx] || slots[i], pos: layout.orbit[i] };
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

      {/* 闪（瞬移闪避）圆钮：放在跳跃键正上方空白位（独立类名不影响原技能格计数），瞬发触发「闪」字 */}
      <button
        type="button"
        className={`mobile-backstep-btn${bsCd > 0.05 ? ' is-cd' : ''}`}
        data-testid="mobile-backstep"
        style={{
          left: layout.jump.left - 6,
          top: layout.jump.top - Math.round(layout.jump.size * 1.3) - 6,
          width: Math.round(layout.jump.size * 1.3),
          height: Math.round(layout.jump.size * 1.3),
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
        const onCd = cd > 0.05 && active <= 0;
        return (
          <button
            key={`slot-${globalIdx}-${poolId}`}
            type="button"
            data-slot={globalIdx}
            data-visible-slot={i_safe(globalIdx)}
            className={`mobile-skills__btn mobile-skills__btn--orbit mobile-skill-btn skill-arc-btn${onCd ? ' mobile-skills__btn--cd' : ''}${lowMp && !onCd ? ' mobile-skill-btn--lowmp' : ''}${active > 0 ? ' is-buff-active' : ''}${locked ? ' is-locked' : ''}`}
            style={{ left: pos.left, top: pos.top, width: pos.size, height: pos.size, '--slot-c': meta.color }}
            aria-label={`技能${globalIdx + 1} ${meta.name}`}
            disabled={snap.dead}
            onPointerDown={(e) => {
              e.preventDefault();
              if (!isPrimaryPointer(e)) return;
              triggerPool(poolId);
            }}
          >
            <span className="skill-arc-index">{globalIdx + 1}</span>
            <GameIcon name={meta.icon} color={active > 0 ? meta.color : undefined} className="mobile-skill-icon" />
            {cdFrac > 0 && active <= 0 && <span className="mobile-cd-sweep" style={{ '--cd-frac': cdFrac }} />}
            {active > 0 ? (
              <span className="mobile-skills__cd skill-arc-cd is-active">{Math.ceil(active)}</span>
            ) : onCd ? (
              <span className="mobile-skills__cd skill-arc-cd">{Math.ceil(cd)}</span>
            ) : locked ? (
              <span className="mobile-skills__cd skill-arc-cd is-locked">锁</span>
            ) : null}
          </button>
        );
      })}

      {/* 环绕第 5 个（弧顶最高处）：切换键，在技能 1–4 与技能 5–8 两组间切换 */}
      <button
        type="button"
        className={`skill-switch-btn${page === 1 ? ' is-alt' : ''}`}
        style={{ left: layout.switchPos.left, top: layout.switchPos.top, width: layout.switchPos.size, height: layout.switchPos.size }}
        aria-label={page === 0 ? '切换到技能 5 至 8' : '切换回技能 1 至 4'}
        title={page === 0 ? '切换显示技能 5～8' : '切换显示技能 1～4'}
        onPointerDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (!isPrimaryPointer(e)) return;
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

function i_safe(idx) {
  return idx % 4;
}

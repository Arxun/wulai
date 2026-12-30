import { useEffect, useMemo, useRef, useState } from 'react';
import { GameIcon } from '../ui/gameIcons';
import { POTIONS, combat, usePotion } from '../stores/combatStore';
import { backstepState } from '../stores/dodgeStore';
import { isPoolSkillLearned } from '../skills/skillUnlocks';
import { beginMobileHold, endMobileHold, isPrimaryPointer, emitMobilePress } from './mobileInputStore';
import {
  MOBILE_SKILL_BY_POOL_ID,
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

/**
 * 手机右下战斗区（纯释放，无编辑按钮——摆放位置在系统菜单「技能」页选中已学技能后指定到技能 1～8）：
 * - 右下：加大版独立大普攻圆钮（固定普攻）；
 * - 8 个圆形技能键全部同屏常驻保留（技能 1～4 内圈紧贴普攻、5～8 外圈紧随），不再分两页：
 *   开局没学的技能保留格子显示暗色占位「未」（点击只提示未习得，绝不释放）；学会后在默认格自动点亮；
 * - 跳跃与「闪」在左侧竖排独立保留；两个药品快捷键在最上方并排。
 */
export default function MobileSkillDock({ wulaiLocked = false, onTrigger = null }) {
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

  // 卸载（对话弹出 / 上车切面板）时，只释放本组件确实按住过的跳跃指针；没按过绝不空发 release 触发原地跳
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

  // 全部 8 个技能槽一次性映射到 8 个环绕位（内圈 1–4、外圈 5–8），未习得也保留按钮
  const activeSlots = [0, 1, 2, 3, 4, 5, 6, 7].map((globalIdx) => ({
    globalIdx,
    poolId: slots[globalIdx] || 'attack',
    pos: layout.orbit[globalIdx],
  }));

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

      {/* 闪（瞬移闪避）圆钮：放在跳跃键正上方空白位（坐标由布局统一计算），瞬发触发「闪」 */}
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

      {/* 全部 8 个技能键常驻同屏（内圈 1–4、外圈 5–8）；未习得显示暗色占位，学会后原位点亮 */}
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
            data-visible-slot={globalIdx}
            className={`mobile-skills__btn mobile-skills__btn--orbit mobile-skill-btn skill-arc-btn${onCd ? ' mobile-skills__btn--cd' : ''}${lowMp && learned && !onCd ? ' mobile-skill-btn--lowmp' : ''}${active > 0 && learned ? ' is-buff-active' : ''}${learned && locked ? ' is-locked' : ''}${learned ? '' : ' is-unlearned'}`}
            style={{ left: pos.left, top: pos.top, width: pos.size, height: pos.size, '--slot-c': meta.color }}
            aria-label={learned ? `技能${globalIdx + 1} ${meta.name}` : `技能${globalIdx + 1} ${meta.name}（未习得）`}
            disabled={snap.dead}
            onPointerDown={(e) => {
              e.preventDefault();
              if (!isPrimaryPointer(e) || snap.dead) return;
              if (!isPoolSkillLearned(poolId)) {
                combat.toast = `「${meta.name}」尚未习得`;
                combat.toastAge = 1.3;
                return;
              }
              triggerPool(poolId);
            }}
          >
            <span className="skill-arc-index">{globalIdx + 1}</span>
            <GameIcon name={meta.icon} color={active > 0 && learned ? meta.color : undefined} className="mobile-skill-icon" />
            {learned && cdFrac > 0 && active <= 0 && <span className="mobile-cd-sweep" style={{ '--cd-frac': cdFrac }} />}
            {!learned ? (
              <span className="mobile-skills__cd skill-arc-cd is-unlearned-tag">未</span>
            ) : active > 0 ? (
              <span className="mobile-skills__cd skill-arc-cd is-active">{Math.ceil(active)}</span>
            ) : onCd ? (
              <span className="mobile-skills__cd skill-arc-cd">{Math.ceil(cd)}</span>
            ) : locked ? (
              <span className="mobile-skills__cd skill-arc-cd is-locked">锁</span>
            ) : null}
          </button>
        );
      })}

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


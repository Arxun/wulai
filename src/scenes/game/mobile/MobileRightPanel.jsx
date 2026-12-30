import { useEffect, useRef, useState } from 'react';
import { GameIcon } from '../ui/gameIcons';
import MobileSkillDock from './MobileSkillDock';
import { drift, NITRO_MAX } from '../stores/driftStore';
import { combat } from '../stores/combatStore';
import { hasSu7 } from '../story/ride';
import { canUseWulai } from '../story/chapter1';
import { vehicle } from '../vehicles/runtime';
import { requestInnerBuff } from '../skills/buff/buffSkillRuntime';
import { INNER_BUFF_BY_ID } from '../skills/buff/buffSkillDefs';
import { isPoolSkillLearned } from '../skills/skillUnlocks';
import { MOBILE_SKILL_BY_POOL_ID } from './mobileSkillSlots';
import { requestEteruSkill } from '../skills/eteru/eteruSkillRuntime';
import { beginMobileHold, endMobileHold, isPrimaryPointer, emitMobilePress } from './mobileInputStore';

/**
 * 手机右侧区域：
 * - 非驾驶：大普攻圆钮 + 环抱大普攻的双弧 8 个技能键（1～4 内圈贴普攻、5～8 外圈，未习得保留占位）+ 左侧跳/闪 + 上方两个药瓶。
 *   摆放位置在系统菜单「技能」与「背包」里指定。
 * - 驾驶中：下车 / 氮气 / 漂移按钮（保持原逻辑不变）。
 */
const DEFAULT_SLOT_CODES = [
  { code: 'KeyJ' },
  { code: 'KeyK' },
  { code: 'KeyE' },
  { code: 'KeyR' },
];

const DRIFT_CODE = 'ShiftRight';

function readSnap() {
  return {
    inCar: vehicle.inCar,
    nearCar: vehicle.near,
    hasCar: hasSu7(),
    nitro: drift.nitro,
    boost: drift.boost,
    dead: vehicle.inCar ? false : undefined,
  };
}

export default function MobileRightPanel() {
  const [snap, setSnap] = useState(() => ({ ...readSnap(), dead: !!combat.dead }));

  useEffect(() => {
    const id = setInterval(() => {
      setSnap({ ...readSnap(), dead: !!combat.dead });
    }, 80);
    return () => clearInterval(id);
  }, []);

  const driftPointers = useRef(new Set());

  useEffect(
    () => () => {
      for (const id of driftPointers.current) endMobileHold(DRIFT_CODE, id);
      driftPointers.current.clear();
    },
    [],
  );

  /** 自定义技能格触发入口：外功走原手机按键通道，内功与术法走各自 runtime。 */
  const triggerDockSkill = (poolId) => {
    if (combat.dead || vehicle.inCar) return;
    if (!isPoolSkillLearned(poolId)) {
      const metaName = MOBILE_SKILL_BY_POOL_ID[poolId]?.name || '该技能';
      combat.toast = `「${metaName}」尚未习得`;
      combat.toastAge = 1.3;
      return;
    }
    if (poolId === 'attack') {
      emitMobilePress('KeyJ');
      return;
    }
    if (poolId === 'heavy') {
      emitMobilePress('KeyK');
      return;
    }
    if (poolId === 'whirl') {
      emitMobilePress('KeyE');
      return;
    }
    if (poolId === 'wulai') {
      if (!canUseWulai()) return;
      emitMobilePress('KeyR');
      return;
    }
    if (INNER_BUFF_BY_ID[poolId]) {
      requestInnerBuff(poolId, { verbose: true });
      return;
    }
    if (typeof poolId === 'string' && poolId.startsWith('eteru:')) {
      requestEteruSkill(poolId.slice(6));
    }
  };

  const tapNitro = (e) => {
    e.preventDefault();
    if (!isPrimaryPointer(e) || snap.dead || snap.nitro <= 0 || snap.boost > 0) return;
    emitMobilePress('ControlLeft');
  };

  const releaseDrift = (e) => {
    if (!driftPointers.current.has(e.pointerId)) return;
    driftPointers.current.delete(e.pointerId);
    endMobileHold(DRIFT_CODE, e.pointerId);
  };

  const bindDrift = {
    onPointerDown: (e) => {
      e.preventDefault();
      if (!isPrimaryPointer(e)) return;
      try {
        e.currentTarget.setPointerCapture?.(e.pointerId);
      } catch {
        // 合成事件跳过捕获
      }
      if (driftPointers.current.has(e.pointerId)) return;
      driftPointers.current.add(e.pointerId);
      beginMobileHold(DRIFT_CODE, e.pointerId, { emit: false });
    },
    onPointerUp: releaseDrift,
    onPointerCancel: releaseDrift,
    onLostPointerCapture: releaseDrift,
  };

  const nitroDisabled = snap.dead || snap.nitro <= 0 || snap.boost > 0;

  const exitCar = (e) => {
    e.preventDefault();
    if (snap.dead || !isPrimaryPointer(e)) return;
    emitMobilePress('KeyF');
  };

  const enterCar = (e) => {
    e.preventDefault();
    if (snap.dead || !snap.hasCar || !isPrimaryPointer(e)) return;
    emitMobilePress('KeyF');
  };

  if (snap.inCar) {
    return (
      <div className="mobile-right mobile-right--drive" aria-label="驾驶">
        <button type="button" className="mobile-right__pill exit" disabled={snap.dead} onPointerDown={exitCar}>
          下车
        </button>
        <div className="mobile-right__row">
          <button
            type="button"
            className={`mobile-skills__btn mobile-drive__btn nitro${nitroDisabled ? ' mobile-skills__btn--cd' : ''}`}
            aria-label={`氮气 ${snap.nitro}/${NITRO_MAX}`}
            disabled={nitroDisabled}
            onPointerDown={tapNitro}
          >
            <GameIcon name="uiNitro" className="mobile-skill-icon" />
          </button>
          <button type="button" className="mobile-skills__btn mobile-drive__btn" aria-label="漂移" {...bindDrift}>
            <GameIcon name="uiDrift" className="mobile-skill-icon" />
          </button>
        </div>
      </div>
    );
  }

  // 保留默认槽位 code 常量的引用，明确默认 1–4 格含义（code: 'KeyK' / 'KeyE' / 'KeyR' / 'KeyJ'）
  void DEFAULT_SLOT_CODES;

  return (
    <>
      {snap.hasCar && snap.nearCar && !snap.dead && (
        <button type="button" className="mobile-enter-center mobile-enter-btn" onPointerDown={enterCar}>
          上车
        </button>
      )}
      <MobileSkillDock wulaiLocked={!canUseWulai()} onTrigger={triggerDockSkill} />
    </>
  );
}

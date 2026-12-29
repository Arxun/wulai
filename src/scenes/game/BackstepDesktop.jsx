import { memo, useEffect, useState } from 'react';
import { backstepState, BACKSTEP_SPEC } from './stores/dodgeStore';
import { emitMobilePress } from './mobile/mobileInputStore';

/**
 * 桌面端左下角「闪」瞬移闪避小按钮（仅非 mobile 显示，对话期间 CSS 隐藏）。
 * 鼠标可点击直接发动（走与键盘 L 完全相同的虚拟键事件通道），也可按 L。
 */
function BackstepDesktop() {
  const [snap, setSnap] = useState(() => ({ cd: backstepState.cd, active: backstepState.active, invuln: backstepState.invuln }));
  useEffect(() => {
    const id = setInterval(() => setSnap((prev) => (
      prev.cd === backstepState.cd && prev.active === backstepState.active && prev.invuln === backstepState.invuln
        ? prev
        : { cd: backstepState.cd, active: backstepState.active, invuln: backstepState.invuln }
    )), 50);
    return () => clearInterval(id);
  }, []);

  const onCd = snap.cd > 0.05 && !snap.active;
  const frac = onCd ? Math.max(0, Math.min(1, snap.cd / BACKSTEP_SPEC.cooldown)) : 0;

  return (
    <button
      type="button"
      className={`backstep-desktop${onCd ? ' is-cd' : ''}`}
      data-testid="backstep-desktop"
      title="闪（瞬移闪避）：按 L 或鼠标点击发动。向移动方向瞬移闪身，无方向输入时向后闪，带短暂无敌帧躲技能"
      onClick={() => emitMobilePress('KeyL')}
    >
      <span className="backstep-desktop__key">L</span>
      <span className="backstep-desktop__label">{onCd ? `闪 ${snap.cd.toFixed(1)}s` : '闪'}</span>
      {onCd ? <i className="backstep-desktop__bar" style={{ width: `${((1 - frac) * 100).toFixed(1)}%` }} /> : null}
    </button>
  );
}

export default memo(BackstepDesktop);

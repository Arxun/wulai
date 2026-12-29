import { useCallback, useEffect, useRef, useState } from 'react';
import { clearAnalogMove, isPrimaryPointer, setAnalogMove } from './mobileInputStore';
import { mobileLayout } from './mobileLayoutStore';
import { clientToRootLocal } from './viewRotationCoords';

const RING_R = 66;
const KNOB_MAX = 56;
const ZONE_HALF = 104;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * 360° 浮动摇杆：手指落在左下摇杆区内任意位置，底盘即以该点为圆心出现（限制在区内）；
 * 拖到哪指哪，可平滑斜走，模拟量方向实时写进 mobileInputStore.analogMove，不再离散成四个方向键。
 */
export default function MobileMovePad() {
  const zoneRef = useRef(null);
  const pointerId = useRef(null);
  const originLocal = useRef({ x: 0, y: 0 });
  const [active, setActive] = useState(false);
  const [originOffset, setOriginOffset] = useState({ x: 0, y: 0 });
  const [knob, setKnob] = useState({ x: 0, y: 0 });

  const reset = useCallback(() => {
    pointerId.current = null;
    setActive(false);
    setOriginOffset({ x: 0, y: 0 });
    setKnob({ x: 0, y: 0 });
    clearAnalogMove();
  }, []);

  // 失焦 / 切后台 / 卸载时连本地圆钮视觉和 pointerId 一起复位，避免下次按下被残留 pointerId 挡住
  useEffect(() => {
    const onBlur = () => reset();
    const onVis = () => { if (document.hidden) reset(); };
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVis);
      clearAnalogMove();
    };
  }, [reset]);

  const localTouch = (clientX, clientY) => {
    const el = zoneRef.current;
    const root = el?.closest('.mobile-view-rotator') || null;
    const rot = mobileLayout.viewRotation || 0;
    if (root) {
      const p = clientToRootLocal(root, clientX, clientY, rot);
      const r = el.getBoundingClientRect();
      const c = clientToRootLocal(root, r.left + r.width / 2, r.top + r.height / 2, rot);
      return { x: p.localX - c.localX, y: p.localY - c.localY };
    }
    const r = el.getBoundingClientRect();
    return { x: clientX - (r.left + r.width / 2), y: clientY - (r.top + r.height / 2) };
  };

  const updateFromClient = (clientX, clientY) => {
    const p = localTouch(clientX, clientY);
    const dx = p.x - originLocal.current.x;
    const dy = p.y - originLocal.current.y;
    const mag = Math.hypot(dx, dy);
    const k = mag > KNOB_MAX ? KNOB_MAX / mag : 1;
    const kx = dx * k, ky = dy * k;
    setKnob({ x: kx, y: ky });
    setAnalogMove(kx / KNOB_MAX, -ky / KNOB_MAX);
  };

  return (
    <div
      ref={zoneRef}
      className={`mobile-joy${active ? ' mobile-joy--active' : ''}`}
      aria-label="移动摇杆"
      onPointerDown={(e) => {
        if (pointerId.current !== null || !isPrimaryPointer(e)) return;
        e.preventDefault();
        const el = zoneRef.current;
        pointerId.current = e.pointerId;
        try {
          el?.setPointerCapture?.(e.pointerId);
        } catch {
          // 合成事件或某些浏览器不支持捕获时仍用指针 id 过滤，不会卡住。
        }
        const p = localTouch(e.clientX, e.clientY);
        const ox = clamp(p.x, -(ZONE_HALF - RING_R * 0.55), ZONE_HALF - RING_R * 0.55);
        const oy = clamp(p.y, -(ZONE_HALF - RING_R * 0.55), ZONE_HALF - RING_R * 0.55);
        // 圆心局部坐标与触点一致（不夹断触点的起手方向），仅视觉底盘位置夹在区内：
        originLocal.current = { x: p.x, y: p.y };
        setOriginOffset({ x: ox, y: oy });
        setActive(true);
        setKnob({ x: 0, y: 0 });
        setAnalogMove(0, 0);
      }}
      onPointerMove={(e) => {
        if (pointerId.current !== e.pointerId) return;
        e.preventDefault();
        updateFromClient(e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        if (pointerId.current !== e.pointerId) return;
        try {
          zoneRef.current?.releasePointerCapture?.(e.pointerId);
        } catch {
          // 忽略已释放的捕获。
        }
        reset();
      }}
      onPointerCancel={(e) => {
        if (pointerId.current === e.pointerId) reset();
      }}
      onLostPointerCapture={() => {
        if (pointerId.current !== null) reset();
      }}
    >
      <div
        className="mobile-joy__base"
        style={{ transform: `translate(calc(-50% + ${originOffset.x}px), calc(-50% + ${originOffset.y}px))` }}
      >
        <div
          className="mobile-joy__knob"
          style={{ transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))` }}
        />
      </div>
    </div>
  );
}

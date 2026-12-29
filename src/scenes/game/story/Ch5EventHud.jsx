import { memo, useEffect, useState } from 'react';
import { ch5EventView, isCh5GreedActiveFlag, isCh5UnrestActiveFlag } from './ch5Events';

/**
 * 第五章护岁异动与贪寿客空影机制战轻量 HUD（DOM 层，80ms 轮询）。
 * 只保留精简目标/锁链进度与暴雨紧急预警行；喊话与断链/反噬提醒统一走非阻塞 BattleSay 窄字幕，
 * 不占底部 Dock、不与顶部 game-toast 重叠、不常驻教程废话行、无音频。
 */
function readSnapshot() {
  const v = ch5EventView();
  return {
    unrestOn: v.unrest.on,
    left: v.unrest.left,
    total: v.unrest.total,
    spilled: v.unrest.spilled,
    unrestHint: v.unrest.hint,
    greedOn: v.greed.on,
    hp: Math.round(v.greed.hp),
    maxHp: v.greed.maxHp,
    floorHp: Math.round(v.greed.floorHp),
    chainsLeft: v.greed.chainsLeft,
    quakeOn: v.greed.quakeOn,
  };
}

function sameSnap(a, b) {
  return a.unrestOn === b.unrestOn && a.left === b.left && a.total === b.total && a.spilled === b.spilled
    && a.unrestHint === b.unrestHint && a.greedOn === b.greedOn && a.hp === b.hp && a.maxHp === b.maxHp
    && a.floorHp === b.floorHp && a.chainsLeft === b.chainsLeft && a.quakeOn === b.quakeOn;
}

const wrapStyle = {
  position: 'absolute',
  top: 8,
  left: '50%',
  transform: 'translateX(-50%)',
  zIndex: 31,
  pointerEvents: 'none',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 4,
  fontFamily: '"Songti SC", "STSong", serif',
  width: 'min(350px, 46%)',
};

const cardStyle = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '5px 10px 6px',
  borderRadius: 6,
  background: 'rgba(18, 15, 22, 0.78)',
  border: '1px solid rgba(230, 188, 108, 0.38)',
  color: '#f4e6cb',
  textAlign: 'center',
  boxShadow: '0 4px 18px rgba(0,0,0,0.35)',
};

function Ch5EventHud({ mobile = false }) {
  const [s, setS] = useState(readSnapshot);
  useEffect(() => {
    const id = setInterval(() => {
      if (!isCh5UnrestActiveFlag() && !isCh5GreedActiveFlag()) {
        // 从激活变为未激活时复位一次收起 HUD；本就全未激活直接返回 prev 零分配零渲染
        setS((prev) => (prev.unrestOn || prev.greedOn ? { ...prev, unrestOn: false, greedOn: false } : prev));
        return;
      }
      const next = readSnapshot();
      setS((prev) => (sameSnap(prev, next) ? prev : next));
    }, 80);
    return () => clearInterval(id);
  }, []);

  if (!s.unrestOn && !s.greedOn) return null;

  if (s.unrestOn) {
    return (
      <div style={wrapStyle} data-testid="ch5-unrest-hud">
        <div style={cardStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
            <span style={{ fontSize: mobile ? 13.5 : 14, fontWeight: 700, letterSpacing: 1, color: '#ffd98e' }}>
              护岁异动 · 驱散抢岁小妖
            </span>
            <span style={{ fontSize: 12, color: '#ffe4ad' }}>剩 {s.left} / {s.total} 串</span>
          </div>
          <div style={{ fontSize: 12, color: '#d8c6a6', marginTop: 2 }}>
            已驱散 {s.total - s.left}　·　散岁被卷 {s.spilled} 缕（金色光团可收拢）
          </div>
          {s.unrestHint ? (
            <div style={{ fontSize: 12, color: '#f0d49c', marginTop: 2 }}>{s.unrestHint}</div>
          ) : null}
        </div>
      </div>
    );
  }

  const hpPct = Math.max(0, Math.min(100, (s.hp / s.maxHp) * 100));
  const lockPct = Math.max(0, Math.min(hpPct, (s.floorHp / s.maxHp) * 100));

  return (
    <div style={wrapStyle} data-testid="ch5-greed-hud">
      <div style={cardStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
          <span style={{ fontSize: mobile ? 13.5 : 14, fontWeight: 700, letterSpacing: 1, color: '#f2c27b' }}>
            贪寿客 · 空影（勿伤本体）
          </span>
          <span style={{ fontSize: 12, color: s.chainsLeft > 0 ? '#f3dbb2' : '#a8e6b8' }}>
            {s.chainsLeft > 0 ? `锁链 ${s.chainsLeft} / 3` : '锁链已尽 · 斩空影'}
          </span>
        </div>
        <div
          style={{
            position: 'relative',
            margin: '5px auto 0',
            height: 8,
            width: '100%',
            background: 'rgba(40, 24, 24, 0.85)',
            borderRadius: 4,
            overflow: 'hidden',
            border: '1px solid rgba(240, 200, 130, 0.35)',
          }}
        >
          <div
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              bottom: 0,
              width: `${hpPct.toFixed(1)}%`,
              background: 'linear-gradient(90deg, #b9533c, #e8a657)',
            }}
          />
          {lockPct > 0.5 ? (
            <div
              style={{
                position: 'absolute',
                left: 0,
                top: 0,
                bottom: 0,
                width: `${lockPct.toFixed(1)}%`,
                background: 'repeating-linear-gradient(45deg, rgba(20,16,28,0.72), rgba(20,16,28,0.72) 5px, rgba(90,60,40,0.72) 5px, rgba(90,60,40,0.72) 10px)',
              }}
            />
          ) : null}
        </div>
        {s.quakeOn ? (
          <div style={{ fontSize: 12.5, fontWeight: 700, color: '#ff8b66', marginTop: 4 }}>
            「岁钱暴雨」将至——快走出脚下暗金预警圈！
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default memo(Ch5EventHud);

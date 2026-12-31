import { memo, useEffect, useRef, useState } from 'react';
import { getMapId } from '../maps/registry';
import { ch8HudView } from './ch8Bridge';
import { battleSay } from '../stores/battleSayStore';
import { story } from './storyStore';

/**
 * 第八程血海专用轻量提示（DOM 层，80ms 轮询快照，与 Dialogue 同款节奏）。
 * 性能与按需加载：只 import 首屏空壳桥 ch8Bridge，不静态 import bloodseaRite/chapter8，
 * 确保第八章逻辑不进首屏包。章模块加载后 HUD 自动开始读到数据。
 * - 顶部用单列 flex 堆叠容器依次排 Boss 细血条、回返确认卡、撤离倒计时卡与阶段名（自动顺延，修复旧版 top:58/62/80 多层互压）。
 * - 战斗台词 view.sub 移交 BattleSay 底部非阻塞窄字幕（同名同说话人去重），不再固定在顶部压进度卡。
 * - 绝不出现晚宁 HP、击杀、胜利、掉落字样。
 */
function readView() {
  const mapId = getMapId();
  const inBloodsea = mapId === 'ch8-bloodsea';
  const inEscapeRoute = mapId === 'ch8-steps'; // 血潮逃亡实际发生在旧门阶退路图，这里也必须点亮顶部倒计时
  const active = inBloodsea || inEscapeRoute;
  const h = active ? ch8HudView() : null;
  if (!active || !h) {
    return { active, on: false, confirm: 0, phase: 0, pact: false, phaseLabel: '', hint: '', sub: '', speaker: '', cover: 0, esc: null, boss: null };
  }
  if (inEscapeRoute) {
    // 退路图只展示血潮逃亡倒计时卡，不带入主血海图的 Boss 血条/回返条/阶段字样
    return {
      active: true, on: false, confirm: 0, phase: 1, pact: false, phaseLabel: '',
      hint: '', sub: '', speaker: '', cover: 0, esc: h.escape || null, boss: null,
    };
  }
  return {
    active,
    on: Boolean(h.on),
    confirm: h.confirm,
    phase: h.phase,
    pact: h.pact,
    phaseLabel: h.phaseLabel || '',
    hint: h.hint || '',
    sub: h.sub || '',
    speaker: h.speaker || '',
    cover: h.cover || 0,
    esc: h.escape || null,
    boss: h.boss || null,
  };
}

const wrapStyle = {
  position: 'absolute',
  top: 14,
  left: '50%',
  transform: 'translateX(-50%)',
  zIndex: 30,
  pointerEvents: 'none',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 6,
  fontFamily: '"Songti SC", "STSong", serif',
  width: 'min(360px, 46%)',
};

function BloodseaHud({ mobile = false }) {
  const [view, setView] = useState(readView);
  useEffect(() => {
    const id = setInterval(() => {
      const next = readView();
      setView((prev) => {
        const same = prev.active === next.active && prev.on === next.on && prev.confirm === next.confirm
          && prev.phase === next.phase && prev.pact === next.pact && prev.phaseLabel === next.phaseLabel && prev.hint === next.hint
          && prev.sub === next.sub && prev.speaker === next.speaker && Math.abs(prev.cover - next.cover) < 0.03
          && (!prev.esc && !next.esc ? true : (prev.esc && next.esc && prev.esc.on === next.esc.on && Math.ceil(prev.esc.timeLeft) === Math.ceil(next.esc.timeLeft) && Math.round(prev.esc.gap) === Math.round(next.esc.gap)))
          && (!prev.boss && !next.boss ? true : (prev.boss && next.boss && prev.boss.barOn === next.boss.barOn && prev.boss.hp === next.boss.hp && prev.boss.phase === next.boss.phase && prev.boss.moveWarn === next.boss.moveWarn && prev.boss.stage === next.boss.stage));
        return same ? prev : next;
      });
    }, 80);
    return () => clearInterval(id);
  }, []);

  // 台词字幕统一走底部 BattleSay 窄字幕；hooks 必须位于所有条件 return 之前
  const lastSubKeyRef = useRef('');
  useEffect(() => {
    const key = view.sub ? `${view.speaker}|${view.sub}` : '';
    if (view.sub && key !== lastSubKeyRef.current) {
      lastSubKeyRef.current = key;
      battleSay(view.speaker || '', view.sub, {
        priority: 1,
        duration: Math.min(6, Math.max(2.4, 1.6 + view.sub.length * 0.12)),
        blocked: Boolean(story.talkId),
      });
    }
  }, [view.sub, view.speaker]);

  if (!view.active) return null;
  const pct = Math.max(0, Math.min(100, (view.confirm / 4400) * 100));
  const phaseText = view.phase === 1
    ? '第一阶段 · 别还手'
    : view.phase === 2
      ? (view.pact ? '第二阶段 · 剑锋迟疑' : '第二阶段 · 多看一步')
      : view.phase === 3 ? '第三阶段 · 她还会护人' : '血海边缘';

  const bossOn = Boolean(view.boss && view.boss.barOn);
  const bossPhaseText = view.boss?.stage === 'wipe'
    ? '重整旗鼓 · 魔主将再起'
    : view.boss?.phase === 1 ? '第一阶段 · 魔躯镇守' : view.boss?.phase === 2 ? '第二阶段 · 狂潮' : '第三阶段 · 血海怒潮';
  return (
    <>
      {bossOn ? (
        <div style={{ ...wrapStyle, top: 8, width: 'min(480px, 52%)' }}>
          <div style={{
            padding: '5px 11px 6px',
            borderRadius: 8,
            background: 'rgba(16, 5, 9, 0.8)',
            border: '1px solid rgba(210, 60, 72, 0.55)',
            color: '#f0e4e2',
            textAlign: 'center',
            width: '100%',
            boxSizing: 'border-box',
            boxShadow: '0 3px 14px rgba(0, 0, 0, 0.32)',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 4 }}>
              <span style={{ fontSize: 14, fontWeight: 700, letterSpacing: 1.2, color: '#f3d9d5' }}>{view.boss.name}</span>
              <span style={{ fontSize: 10.5, color: '#d8aeb0', letterSpacing: 0.5 }}>{bossPhaseText}</span>
            </div>
            <div style={{ position: 'relative', height: 8, borderRadius: 4, background: 'rgba(24, 10, 14, 0.96)', overflow: 'hidden', border: '1px solid rgba(130, 38, 48, 0.5)' }}>
              <div style={{
                width: `${Math.max(0, Math.min(100, view.boss.hpPct * 100))}%`,
                height: '100%',
                background: 'linear-gradient(90deg, #6e0c1c, #c92238 65%, #ff5460)',
                transition: 'width 90ms linear',
              }} />
              {/* 70% / 35% 阶段刻度线 */}
              <div style={{ position: 'absolute', left: '30%', top: 0, bottom: 0, width: 1, background: 'rgba(255,220,200,0.45)' }} />
              <div style={{ position: 'absolute', left: '65%', top: 0, bottom: 0, width: 1, background: 'rgba(255,220,200,0.45)' }} />
            </div>
            {view.boss.moveWarn || view.boss.stage === 'wipe' ? (
              <div style={{ fontSize: 10.5, marginTop: 3, color: view.boss.moveWarn ? '#ffb0b8' : '#bfa6a8', letterSpacing: 0.3, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {view.boss.moveWarn || '你被卷回了安全石台，喘口气准备下一轮'}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
      {/* 顶部非 Boss 提示统一进单列 flex 流：回返确认卡、撤离倒计时卡、阶段标签自动上下顺延，永不相撞 */}
      {(view.on || (view.esc && view.esc.on) || view.phaseLabel) ? (
        <div style={{
          position: 'absolute',
          top: bossOn ? 54 : 8,
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 31,
          pointerEvents: 'none',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 6,
          width: 'min(340px, 42%)',
          fontFamily: '"Songti SC", "STSong", serif',
        }}>
          {view.on ? (
            <div style={{
              padding: '5px 12px 6px',
              borderRadius: 8,
              background: 'rgba(14, 8, 11, 0.78)',
              border: '1px solid rgba(126, 40, 54, 0.42)',
              color: '#cfd6df',
              textAlign: 'center',
              width: '100%',
              boxSizing: 'border-box',
            }}>
              <div style={{ fontSize: mobile ? 11 : 11.5, letterSpacing: 1, marginBottom: 4, color: '#b9c2ce' }}>{phaseText}</div>
              <div style={{ position: 'relative', height: 12, borderRadius: 6, background: 'rgba(28, 18, 22, 0.95)', overflow: 'hidden' }}>
                <div style={{
                  width: `${pct}%`,
                  height: '100%',
                  background: 'linear-gradient(90deg, #4d101b, #8c2130)',
                  transition: 'width 90ms linear',
                }} />
                <div style={{
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 10,
                  lineHeight: '12px',
                  color: '#efe6e2',
                  textShadow: '0 1px 2px rgba(0,0,0,0.9)',
                  letterSpacing: 0.5,
                }}>
                  {view.confirm >= 4400 ? '【她停手了。】 4400 / 4400' : `回返确认 ${view.confirm} / 4400`}
                </div>
              </div>
              {view.hint ? (
                <div style={{ fontSize: mobile ? 10.5 : 11, color: '#d8beb6', marginTop: 4, letterSpacing: 0.5, overflowWrap: 'anywhere' }}>
                  {view.hint}
                </div>
              ) : null}
            </div>
          ) : null}

          {view.esc && view.esc.on ? (
            <div style={{
              width: '100%',
              boxSizing: 'border-box',
              background: 'rgba(20, 6, 10, 0.82)',
              border: `1px solid ${view.esc.gap < 14 ? 'rgba(235, 60, 80, 0.85)' : 'rgba(150, 50, 65, 0.55)'}`,
              borderRadius: 8,
              padding: '5px 12px 6px',
              color: '#f3e4e2',
              textAlign: 'center',
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: mobile ? 12 : 13 }}>
                <span style={{ letterSpacing: 1, fontWeight: 700, color: '#ffb4a8' }}>血潮撤离倒计时</span>
                <span style={{ fontSize: mobile ? 16 : 18, fontWeight: 700, color: view.esc.timeLeft < 35 ? '#ff6878' : '#f0d8d4' }}>
                  {Math.floor(Math.max(0, view.esc.timeLeft) / 60)}:{String(Math.floor(Math.max(0, view.esc.timeLeft) % 60)).padStart(2, '0')}
                </span>
              </div>
              <div style={{ marginTop: 3, fontSize: mobile ? 11 : 12, color: view.esc.gap < 14 ? '#ff5f72' : '#cfa8ac' }}>
                {view.esc.gap < 14 ? `⚠ 血魔血潮距你仅 ${Math.max(0, view.esc.gap).toFixed(0)} 米——快跑！` : `身后血潮距离 ${Math.round(view.esc.gap)} 米 · 往山顶古井冲`}
              </div>
            </div>
          ) : null}

          {view.phaseLabel ? (
            <div style={{
              color: '#e3d7d5',
              fontSize: mobile ? 12 : 13,
              letterSpacing: 1.5,
              textAlign: 'center',
              maxWidth: '100%',
              overflowWrap: 'anywhere',
              textShadow: '0 2px 10px rgba(0,0,0,0.95)',
            }}>
              {view.phaseLabel}
            </div>
          ) : null}
        </div>
      ) : null}

      {view.cover > 0.01 ? (
        <div style={{
          position: 'absolute',
          inset: 0,
          background: '#4a0712',
          opacity: Math.min(0.9, view.cover * 0.92),
          zIndex: 55,
          pointerEvents: 'none',
        }} />
      ) : null}
    </>
  );
}

export default memo(BloodseaHud);

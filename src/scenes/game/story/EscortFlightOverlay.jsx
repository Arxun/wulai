import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { EscortMontageRenderer, ESCORT_FLIGHT_TOTAL, FLIGHT_SHOT_DUR, FLIGHT_CROSSFADE, buildEscortAllLines } from './escortMontageCore';
import { flightOverlay, subscribeFlightOverlay, finishFlightOverlay, switchFlightOverlayMode } from './escortFlightOverlayStore';
import { startDaozhiEscortSequence, cancelDaozhiEscortSequence } from './daozhiEscortSequence';
import { cutscene, subscribeCutscene } from './cutsceneStore';
import { publicUrl } from '../../../lib/publicUrl';

/**
 * 道人御剑飞行段覆盖层（实时蒙太奇 Canvas / AI MP4 视频 / 本地 MP4 视频，视频异常原地回退蒙太奇）。
 * 另在 URL 带 ?escortPreview=... 时提供 A/B1/B2 一键切换对比条（不带参数的正式玩家完全无感）。
 */

const videoUrl = (rel) => publicUrl(`/video/cg/${rel}`);

function probeVideo(src) {
  return new Promise((resolve) => {
    if (typeof document === 'undefined') { resolve(false); return; }
    const v = document.createElement('video');
    v.muted = true;
    v.playsInline = true;
    v.preload = 'metadata';
    let done = false;
    const timer = setTimeout(() => { if (!done) { done = true; try { v.src = ''; } catch { /* noop */ } resolve(false); } }, 3500);
    v.onloadedmetadata = () => { if (done) return; done = true; clearTimeout(timer); resolve(v.duration > 0); };
    v.onerror = () => { if (done) return; done = true; clearTimeout(timer); resolve(false); };
    v.src = src;
  });
}

export const ESCORT_DEFAULT_MP4_REL = 'ch5/daozhi-rescue/escort-flight.mp4';

async function resolveVideoSource(mode) {
  const defaultMp4 = videoUrl(ESCORT_DEFAULT_MP4_REL);
  const aiMain = videoUrl('ch5/daozhi-rescue/ai-flight-main.mp4');
  if (mode === 'video-ai') {
    // 仅供预览回看 480p AI 试片；正式默认不走这里
    if (await probeVideo(aiMain)) return { src: aiMain, label: 'AI 480p 试片回看（Seedance，有灰雾闪烁，静音播放）' };
    if (await probeVideo(defaultMp4)) return { src: defaultMp4, label: 'AI 试片未找到 · 回退默认 MP4' };
    return null;
  }
  // 'video'（正式默认）与 'video-local' 都播正式默认 MP4 文件 escort-flight.mp4（你覆盖同名文件即换片）
  if (await probeVideo(defaultMp4)) {
    const label = mode === 'video-local' ? 'MP4 视频（1080p 默认片源，静音播放）' : '正式默认 MP4（escort-flight.mp4，静音播放）';
    return { src: defaultMp4, label };
  }
  return null;
}

function MontageStage() {
  const canvasRef = useRef(null);
  const tRef = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    let alive = true;
    let raf = 0;
    let last = performance.now();
    const renderer = new EscortMontageRenderer(canvas);

    const onKey = (e) => {
      if (!flightOverlay.active || flightOverlay.mode !== 'montage') return;
      if (e.code === 'KeyF' || e.code === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        const shot1Start = FLIGHT_SHOT_DUR - FLIGHT_CROSSFADE;
        tRef.current = tRef.current < shot1Start ? shot1Start : ESCORT_FLIGHT_TOTAL;
      } else if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        finishFlightOverlay({ action: 'skipAll' });
      }
    };
    window.addEventListener('keydown', onKey, true);

    renderer.load().then(() => {
      if (!alive) return;
      last = performance.now();
      const loop = (now) => {
        if (!alive || !flightOverlay.active || flightOverlay.mode !== 'montage') return;
        const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
        last = now;
        tRef.current += dt;
        const done = renderer.renderAt(tRef.current);
        if (done || tRef.current >= ESCORT_FLIGHT_TOTAL) {
          finishFlightOverlay({ action: 'cards' });
          return;
        }
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    }).catch((err) => {
      console.error('[escort-montage] load failed', err);
      if (alive && flightOverlay.active) finishFlightOverlay({ action: 'cards' });
    });

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKey, true);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      width={1920}
      height={1080}
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', background: '#000' }}
    />
  );
}

function VideoStage({ mode }) {
  const videoRef = useRef(null);
  const [srcInfo, setSrcInfo] = useState(null);
  const [failed, setFailed] = useState(false);

  const toMontage = useCallback(() => {
    if (flightOverlay.active && flightOverlay.mode !== 'montage') switchFlightOverlayMode('montage');
  }, []);

  useEffect(() => {
    let alive = true;
    resolveVideoSource(mode).then((info) => {
      if (!alive) return;
      if (info) setSrcInfo(info);
      else setFailed(true);
    }).catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [mode]);

  useEffect(() => {
    if (failed) toMontage();
  }, [failed, toMontage]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v || !srcInfo) return;
    v.muted = true;
    v.defaultMuted = true;
    v.volume = 0;
    try { v.currentTime = 0; } catch { /* noop */ }
    const p = v.play();
    if (p && p.catch) p.catch(() => {});
  }, [srcInfo]);

  useEffect(() => {
    const onKey = (e) => {
      if (!flightOverlay.active || flightOverlay.mode === 'montage') return;
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        finishFlightOverlay({ action: 'skipAll' });
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  if (!srcInfo) {
    return <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#b8d2e8', fontSize: 15, background: '#070c14' }}>{failed ? '' : '正在准备视频文件…'}</div>;
  }

  return (
    <>
      <video
        ref={videoRef}
        src={srcInfo.src}
        muted
        playsInline
        preload="auto"
        onEnded={() => finishFlightOverlay({ action: 'cards' })}
        onError={() => setFailed(true)}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', background: '#000' }}
      />
      <div style={{ position: 'fixed', top: 64, left: 20, zIndex: 2, fontSize: 12, color: 'rgba(220,238,255,0.85)', background: 'rgba(8,16,26,0.55)', padding: '4px 10px', borderRadius: 12, pointerEvents: 'none' }}>
        {srcInfo.label}
      </div>
    </>
  );
}

function btnStyle(on) {
  return {
    cursor: 'pointer', fontSize: 12, padding: '5px 10px', borderRadius: 6,
    border: on ? '1px solid #9be4ff' : '1px solid rgba(140,195,235,0.35)',
    background: on ? 'rgba(56,128,160,0.85)' : 'rgba(30,48,66,0.85)', color: '#e6f3ff',
  };
}

function PreviewSwitcher({ onPlay, activeMode }) {
  return (
    <div
      data-escort-switcher
      style={{
        position: 'fixed', bottom: 18, left: 18, zIndex: 130, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap',
        background: 'rgba(10,18,28,0.88)', border: '1px solid rgba(140,200,240,0.35)', borderRadius: 10, padding: '8px 10px',
        fontFamily: 'system-ui, sans-serif', color: '#dcecff', maxWidth: '92vw',
      }}
    >
      <span style={{ fontSize: 12, color: '#9ec7e8', marginRight: 4 }}>御剑预览（点一个直接重播）：</span>
      <button type="button" onClick={() => onPlay('montage')} style={btnStyle(activeMode === 'montage')}>A · 动态蒙太奇</button>
      <button type="button" onClick={() => onPlay('video')} style={btnStyle(activeMode === 'video' || activeMode === 'video-local')}>B · 正式默认 MP4</button>
      <button type="button" onClick={() => onPlay('video-ai')} style={btnStyle(activeMode === 'video-ai')}>C · 480p AI 试片回看</button>
    </div>
  );
}

export default function EscortFlightOverlay() {
  const [, setTick] = useState(0);
  const [showSwitcher, setShowSwitcher] = useState(false);
  const [lastMode, setLastMode] = useState('');
  const runningRef = useRef(false);

  useEffect(() => {
    const unsubF = subscribeFlightOverlay(() => setTick((t) => t + 1));
    const unsubC = subscribeCutscene(() => setTick((t) => t + 1));
    return () => { unsubF(); unsubC(); };
  }, []);

  const runMode = useCallback(async (mode) => {
    cancelDaozhiEscortSequence();
    runningRef.current = true;
    setLastMode(mode);
    setTick((t) => t + 1);
    try {
      const mod = await import('./chapter1');
      const p = startDaozhiEscortSequence({
        mode,
        lines: buildEscortAllLines(),
        grantPill: () => mod.grantSoulPill(),
        setDaozhiStand: (on) => {
          mod.chapter.ch5DaozhiPresent = Boolean(on);
          if (on) mod.chapter.ch5DaozhiPos = { x: 13.0, z: 94.5, yaw: 0 };
        },
        onDone: () => { runningRef.current = false; setTick((t) => t + 1); },
      });
      Promise.resolve(p).catch(() => { runningRef.current = false; setTick((t) => t + 1); });
    } catch (err) {
      runningRef.current = false;
      setTick((t) => t + 1);
      console.error('[escort-preview] run failed', err);
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const qs = new URLSearchParams(window.location.search);
    const p = qs.get('escortPreview');
    if (!p) return undefined;
    setShowSwitcher(qs.get('escortPreviewUI') !== '0');
    const initialMap = {
      montage: 'montage',
      video: 'video',
      'video-local': 'video-local',
      localvideo: 'video-local',
      'video-ai': 'video-ai',
    }[p];
    const timer = setTimeout(() => {
      if (initialMap) runMode(initialMap);
    }, 1000);
    window.__escortPreviewPlay = (m) => runMode(m);
    return () => { clearTimeout(timer); window.__escortPreviewPlay = undefined; };
  }, [runMode]);

  if (typeof document === 'undefined') return null;

  const busy = flightOverlay.active || cutscene.active || runningRef.current;

  const flightNode = flightOverlay.active ? createPortal(
    <div
      data-escort-flight="1"
      data-escort-mode={flightOverlay.mode}
      style={{ position: 'fixed', inset: 0, zIndex: 125, background: '#05080d', overflow: 'hidden' }}
    >
      {flightOverlay.mode === 'montage'
        ? <MontageStage key={`m-${flightOverlay.token}`} />
        : <VideoStage key={`v-${flightOverlay.token}-${flightOverlay.mode}`} mode={flightOverlay.mode} />}
      <div style={{ position: 'fixed', top: 18, right: 20, zIndex: 3, display: 'flex', gap: 10 }}>
        <button type="button" onClick={(e) => { e.stopPropagation(); finishFlightOverlay({ action: 'cards' }); }} style={{ ...btnStyle(false), padding: '7px 13px', fontSize: 13 }}>跳过飞行 ›</button>
        <button type="button" onClick={(e) => { e.stopPropagation(); finishFlightOverlay({ action: 'skipAll' }); }} style={{ ...btnStyle(false), padding: '7px 13px', fontSize: 13 }}>跳过整场 ›</button>
      </div>
      {flightOverlay.mode === 'montage' ? (
        <div style={{ position: 'fixed', top: 64, left: 20, fontSize: 12, color: 'rgba(220,238,255,0.85)', background: 'rgba(8,16,26,0.55)', padding: '4px 10px', borderRadius: 12, pointerEvents: 'none' }}>
          A · 动态蒙太奇（实时 Canvas）· F / 点击快进镜头
        </div>
      ) : null}
    </div>,
    document.body,
  ) : null;

  const switcherNode = showSwitcher && !busy
    ? createPortal(<PreviewSwitcher onPlay={runMode} activeMode={lastMode} />, document.body)
    : null;

  return <>{flightNode}{switcherNode}</>;
}

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { chapter } from '../story/chapter1';
import { getCh8 } from '../story/chapter8';
import { getMapId } from '../maps/registry';
import { getPlayerState } from '../stores/gameSession';
import MazeMapSvg from './MazeMapSvg';
import { MAZE_MAP_MAP_ID, getMazeMapMarkers, markMazeMapRead } from '../maps/kit/mazeMapData';
import './mazeMapModal.css';

/**
 * 《碑阵迷图》放大查看弹窗：
 * - 挂在 GameHud / SystemMenu 旋转容器内（手机上 portal 到 .mobile-view-rotator 内，跟游戏一起旋转；PC portal 到 body）；
 * - 支持滚轮缩放、拖动平移、手机双指捏合与 ＋/－/复位 按钮；
 * - 实时显示未开/已开箱标记与玩家当前位置蓝点，点击标记看宝箱奖励与开启条件；
 * - Esc 在 window capture 阶段只关闭本弹窗，不连带关掉背后的系统菜单/背包。
 */
export default function MazeMapModal({ onClose }) {
  const [, setTick] = useState(0);
  const [selectedKey, setSelectedKey] = useState('');
  const [view, setView] = useState({ scale: 1, tx: 0, ty: 0 });
  const wrapRef = useRef(null);
  const [boxSize, setBoxSize] = useState(300);
  const pointersRef = useRef(new Map());
  const pinchRef = useRef(null);

  useEffect(() => {
    markMazeMapRead(chapter);
    const id = setInterval(() => setTick((t) => t + 1), 160);
    const onKey = (e) => {
      if (e.code === 'Escape' || e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose?.();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      clearInterval(id);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [onClose]);

  // tick 每次变化重新读最新标记与玩家位置（获取开销 <0.05ms）
  const allMarkers = getMazeMapMarkers({ picked: chapter.picked || {}, ch8State: getCh8() || {} });
  const inMaze = getMapId() === MAZE_MAP_MAP_ID;
  const s = inMaze ? getPlayerState?.() : null;
  const playerPos = s?.pos ? { x: s.pos.x, z: s.pos.z, yaw: s.yaw || 0 } : null;
  const sel = allMarkers.find((m) => m.key === selectedKey) || null;

  const clampView = (v) => ({
    scale: Math.min(3.4, Math.max(0.7, v.scale)),
    tx: Math.min(460, Math.max(-460, v.tx)),
    ty: Math.min(460, Math.max(-460, v.ty)),
  });

  const onWheel = (e) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.14 : 1 / 1.14;
    setView((v) => clampView({ ...v, scale: v.scale * factor }));
  };

  const onPointerDown = (e) => {
    // 点在标记上不捕获指针、不进入拖拽：否则外层 setPointerCapture 会把后续 click 重定向到外层容器，吞掉标记 onClick
    if (e.target && typeof e.target.closest === 'function' && e.target.closest('[data-mm-marker]')) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch { /* ignore */ }
    if (pointersRef.current.size === 2) {
      const [p1, p2] = [...pointersRef.current.values()];
      pinchRef.current = { dist: Math.hypot(p1.x - p2.x, p1.y - p2.y), scale: view.scale };
    }
  };

  const onPointerMove = (e) => {
    const prev = pointersRef.current.get(e.pointerId);
    if (!prev) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size >= 2 && pinchRef.current) {
      const [p1, p2] = [...pointersRef.current.values()];
      const dist = Math.hypot(p1.x - p2.x, p1.y - p2.y);
      if (pinchRef.current.dist > 8 && dist > 8) {
        const nextScale = pinchRef.current.scale * (dist / pinchRef.current.dist);
        setView((v) => clampView({ ...v, scale: nextScale }));
      }
      return;
    }
    // 点在标记上不拖拽，保证点击标记能正常触发查看详情
    if (e.target && typeof e.target.closest === 'function' && e.target.closest('[data-mm-marker]')) return;
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    if (Math.abs(dx) + Math.abs(dy) > 0) {
      setView((v) => clampView({ ...v, tx: v.tx + dx, ty: v.ty + dy }));
    }
  };

  const onPointerUp = (e) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) pinchRef.current = null;
    try { e.currentTarget.releasePointerCapture?.(e.pointerId); } catch { /* ignore */ }
  };

  const statusBadge = (m) => {
    if (m.kind === 'gate') return m.opened ? '碑门已开 · 可通行' : '碑门封闭 · 需潮核开启';
    if (m.kind === 'weapon') return m.opened ? '已拔出认主' : '尚未取得';
    if (m.opened) return '已开启（已拿空）';
    if (m.bossGuarded && m.locked) return '未开启 · 需先击败残碑血魔';
    if (m.locked) return '未开启 · 被碑门封住';
    return '未开启 · 可前往开启';
  };

  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;
    const measure = () => {
      const r = el.getBoundingClientRect();
      // 旋转容器有 CSS rotate 时 getBoundingClientRect 宽高互换，优先用未旋转的 clientWidth/clientHeight
      const cw = el.clientWidth || r.width;
      const ch = el.clientHeight || r.height;
      if (cw > 10 && ch > 10) setBoxSize(Math.max(80, Math.floor(Math.min(cw, ch) - 6)));
    };
    measure();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    if (ro) ro.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      if (ro) ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  const host = (typeof document !== 'undefined' && (document.querySelector('.mobile-view-rotator') || document.body)) || null;
  const isWideLayout = Boolean(host && host.clientWidth > host.clientHeight && host !== document.body);
  if (!host) return null;

  const mapElement = (
    <div
      ref={wrapRef}
      className="mm-canvas-wrap"
      onWheel={onWheel}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <div
        className="mm-pan-layer"
        style={{
          width: boxSize,
          height: boxSize,
          transform: `translate(calc(-50% + ${view.tx}px), calc(-50% + ${view.ty}px)) scale(${view.scale})`,
        }}
      >
        <MazeMapSvg
          markers={allMarkers}
          playerPos={playerPos}
          selectedKey={selectedKey}
          onSelect={(key) => setSelectedKey((cur) => (cur === key ? '' : key))}
        />
      </div>
    </div>
  );

  const detailElement = (
    <div className="mm-detail">
      {sel ? (
        <>
          <div className="mm-detail__top">
            <b className="mm-detail__name">{sel.label}</b>
            <span className={`mm-badge ${sel.opened ? 'is-done' : sel.locked ? 'is-lock' : 'is-open'}`}>{statusBadge(sel)}</span>
          </div>
          <p className="mm-detail__line"><span>藏物：</span>{sel.rewardText}</p>
          <p className="mm-detail__line mm-detail__hint"><span>批注：</span>{sel.hintText}</p>
        </>
      ) : (
        <p className="mm-detail__empty">
          {playerPos
            ? '点选图上的宝匣或朱砂小剑图标，可查看里面封存的宝物与开启条件。青色圆点是你当前所在的位置，会随你在迷宫里走动实时移动。'
            : '点选图上的宝匣或朱砂小剑图标，可查看宝物与开启条件。（进入碑阵迷宫后，图上的青色圆点会实时标出你的当前位置。）'}
        </p>
      )}
    </div>
  );

  const legendElement = (
    <div className="mm-legend" aria-label="图例">
      <span><i className="mm-lg mm-lg--casket" />石函</span>
      <span><i className="mm-lg mm-lg--chest" />木箱</span>
      <span><i className="mm-lg mm-lg--gate" />碑门</span>
      <span><i className="mm-lg mm-lg--sword" />魔剑</span>
      <span><i className="mm-lg mm-lg--done" />已开</span>
      <span><i className="mm-lg mm-lg--me" />位置</span>
    </div>
  );

  const controlsElement = (
    <div className="mm-controls">
      <button type="button" className="mm-btn" aria-label="缩小地图" onClick={() => setView((v) => clampView({ ...v, scale: v.scale / 1.25 }))}>－</button>
      <span className="mm-scale-label">{Math.round(view.scale * 100)}%</span>
      <button type="button" className="mm-btn" aria-label="放大地图" onClick={() => setView((v) => clampView({ ...v, scale: v.scale * 1.25 }))}>＋</button>
      <button type="button" className="mm-btn" onClick={() => setView({ scale: 1, tx: 0, ty: 0 })}>复位</button>
      <button type="button" className="mm-btn mm-btn--gold" onClick={() => onClose?.()}>收起地图</button>
    </div>
  );

  const panelContent = isWideLayout ? (
    <div className="mm-modal-panel mm-modal-panel--wide">
      <div className="mm-wide-left">
        {mapElement}
        {legendElement}
      </div>
      <div className="mm-wide-right">
        <div className="mm-title-wrap">
          <span className="mm-seal">舆图</span>
          <div>
            <h2 className="mm-title">碑阵迷图</h2>
            <p className="mm-subtitle">残碑迷宫 · 全秘藏与剑冢方位</p>
          </div>
        </div>
        {controlsElement}
        {detailElement}
      </div>
    </div>
  ) : (
    <div className="mm-modal-panel">
      <div className="mm-modal-head">
        <div className="mm-title-wrap">
          <span className="mm-seal">舆图</span>
          <div>
            <h2 className="mm-title">碑阵迷图</h2>
            <p className="mm-subtitle">残碑迷宫 · 秘藏石函、暗室宝匣与剑冢魔剑方位全览</p>
          </div>
        </div>
        {controlsElement}
      </div>
      {mapElement}
      <div className="mm-modal-foot">
        {detailElement}
        {legendElement}
      </div>
    </div>
  );

  return createPortal(
    <div
      className="mm-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="碑阵迷图放大查看"
      onClick={(e) => {
        // 点地图外空白处收起本图；阻止冒泡避免连带触发背后的系统菜单遮罩关闭
        e.stopPropagation();
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      {panelContent}
    </div>,
    host,
  );
}

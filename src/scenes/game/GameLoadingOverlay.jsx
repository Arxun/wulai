import { useLayoutEffect, useSyncExternalStore } from 'react';
import { publicUrl } from '../../lib/publicUrl';
import {
  dismissGameLoadOverlay,
  getGameLoadingState,
  subscribeGameLoading,
} from './stores/gameLoadingStore';

/**
 * 武来进图遮罩：盖住首屏白底，主场景画出第一帧就关；不等 SU7。可点击跳过。
 */
export default function GameLoadingOverlay() {
  const { show, phase, progress, statusHint, plateSrc, plateTitle, plateIndex } = useSyncExternalStore(
    subscribeGameLoading,
    getGameLoadingState,
  );

  useLayoutEffect(() => {
    document.getElementById('boot-splash')?.remove();
  }, []);

  if (!show && phase === 'hidden') return null;

  const leaving = phase === 'enter' || phase === 'hidden';
  const title = plateTitle || '武来';
  const label = plateSrc
    ? (plateIndex || '正在进入')
    : (phase === 'enter' ? '进入山中…' : '正在加载场景…');
  const sub = statusHint || (phase === 'loading' ? '画面出来即可进入 · 点击跳过' : '');

  return (
    <div
      className={`game-load${plateSrc ? ' game-load--plate' : ''}${leaving ? ' game-load--leave' : ''}`}
      aria-live="polite"
      aria-busy={!leaving}
      role={phase === 'loading' ? 'button' : undefined}
      tabIndex={phase === 'loading' ? 0 : undefined}
      onClick={phase === 'loading' ? dismissGameLoadOverlay : undefined}
      onKeyDown={(e) => {
        if (phase === 'loading' && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          dismissGameLoadOverlay();
        }
      }}
    >
      {plateSrc ? (
        <div
          className="game-load__art"
          style={{ backgroundImage: `url(${publicUrl(plateSrc)})` }}
        />
      ) : null}
      <div className="game-load__veil" />
      <div className="game-load__panel">
        <p className="game-load__brand">{title}</p>
        <p className="game-load__text">
          {label}
          {!leaving && (
            <span className="game-load__dots" aria-hidden>
              <i />
              <i />
              <i />
            </span>
          )}
        </p>
        {phase === 'loading' && (
          <div className="game-load__bar" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
            <div className="game-load__bar-fill" style={{ width: `${progress}%` }} />
          </div>
        )}
        {sub ? <p className="game-load__sub">{sub}</p> : null}
      </div>
    </div>
  );
}

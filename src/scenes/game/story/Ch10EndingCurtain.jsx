import { useEffect, useRef, useState } from 'react';

/**
 * 第十章四结局谢幕字幕：
 * - 剧情全部结束后先出「终章-（结局名称）」（淡入 → 停留 → 淡出）；
 * - 再出「谢谢」（淡入 → 停留 → 淡出）；
 * - 全部结束后回调 onFinish（由外层关闭结算状态并 dispatch wulai:return-home 返回首页）。
 * 支持点一下画面跳到下一幕。纯 React 零游戏模块依赖，无循环依赖。
 */
export default function Ch10EndingCurtain({ title = '', theme = '', onFinish }) {
  const [phase, setPhase] = useState('title'); // title | thanks
  const finishRef = useRef(onFinish);
  finishRef.current = onFinish;

  // 「结局一 · 宿命续章」提取纯结局名称「宿命续章」，拼成「终章-宿命续章」
  const cleanName = String(title || '').replace(/^结局[一二三四]\s*·\s*/, '').trim() || String(title || '终章');

  useEffect(() => {
    const ms = phase === 'title' ? 4200 : 3000;
    const id = setTimeout(() => {
      if (phase === 'title') setPhase('thanks');
      else finishRef.current?.();
    }, ms);
    return () => clearTimeout(id);
  }, [phase]);

  const advance = () => {
    if (phase === 'title') setPhase('thanks');
    else finishRef.current?.();
  };

  return (
    <div
      role="dialog"
      aria-label="终章谢幕"
      onClick={advance}
      style={{
        position: 'fixed', inset: 0, zIndex: 220, background: '#06080d',
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        padding: '24px 16px', boxSizing: 'border-box', cursor: 'pointer', userSelect: 'none',
        fontFamily: '"Songti SC", "STSong", "Kaiti SC", "STKaiti", serif',
      }}
    >
      <style>{`
        @keyframes ch10CurtainTitleFade {
          0% { opacity: 0; transform: translateY(10px); letter-spacing: 0.26em; }
          28% { opacity: 1; transform: translateY(0); letter-spacing: 0.2em; }
          72% { opacity: 1; transform: translateY(0); letter-spacing: 0.2em; }
          100% { opacity: 0; transform: translateY(-6px); letter-spacing: 0.22em; }
        }
        @keyframes ch10CurtainThanksFade {
          0% { opacity: 0; transform: scale(0.98); }
          26% { opacity: 1; transform: scale(1); }
          74% { opacity: 1; transform: scale(1); }
          100% { opacity: 0; transform: scale(1.01); }
        }
      `}</style>

      {phase === 'title' ? (
        <div key="title" style={{ textAlign: 'center', animation: 'ch10CurtainTitleFade 4.1s ease-in-out both' }}>
          <div style={{
            fontSize: 'clamp(34px, 5.4vw, 66px)', fontWeight: 600, color: '#f2d9a4',
            textShadow: '0 0 32px rgba(212, 178, 110, 0.25)', whiteSpace: 'nowrap',
          }}>
            {`终章-${cleanName}`}
          </div>
          {theme ? (
            <p style={{
              margin: '26px auto 0', maxWidth: 720, fontSize: 'clamp(14px, 1.6vw, 19px)',
              lineHeight: 1.9, color: 'rgba(232, 220, 198, 0.78)', letterSpacing: '0.12em',
            }}>
              {theme}
            </p>
          ) : null}
        </div>
      ) : (
        <div key="thanks" style={{ textAlign: 'center', animation: 'ch10CurtainThanksFade 2.9s ease-in-out both' }}>
          <div style={{
            fontSize: 'clamp(40px, 6vw, 74px)', fontWeight: 500, color: '#f5e9d0',
            letterSpacing: '0.32em', textIndent: '0.32em', textShadow: '0 0 36px rgba(240, 214, 155, 0.2)',
          }}>
            谢谢
          </div>
          <div style={{ marginTop: 22, fontSize: 16, color: 'rgba(212, 179, 122, 0.78)', letterSpacing: '0.28em' }}>武来</div>
        </div>
      )}

      <div style={{ position: 'absolute', bottom: 26, fontSize: 12, color: 'rgba(210, 179, 122, 0.42)', letterSpacing: '0.14em' }}>
        轻点画面继续 ›
      </div>
    </div>
  );
}

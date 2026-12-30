import { useCallback, useEffect, useRef, useState } from 'react';
import { publicUrl } from '../../lib/publicUrl';
import { OPENING_SLIDES, openingHoldMs } from './openingSlides';
import './Opening.css';

const BLANK_GIF = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

/** 取消仍在下载中的 <img> 预取：置空回调并替换为内联 1px 图，强制浏览器中断原连接、把带宽让给地图模型 */
function abortImg(img) {
  try {
    img.onload = null;
    img.onerror = null;
    if (!img.complete) img.src = BLANK_GIF;
  } catch (_) { /* 忽略 */ }
}

/** 序言。只预载当前张与下一张；新图真正加载完才切上屏（下载期间上一张继续显示，绝不闪黑）；跳过立即释放全部在途下载。 */
export default function Opening({ onDone }) {
  const [index, setIndex] = useState(0);
  const [shownSrc, setShownSrc] = useState(OPENING_SLIDES[0].src);
  const [shownReady, setShownReady] = useState(true);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const inflightRef = useRef(new Map()); // src -> Image
  const slide = OPENING_SLIDES[index];
  const hold = openingHoldMs(slide.line);
  const last = index >= OPENING_SLIDES.length - 1;

  const cancelAll = useCallback(() => {
    for (const img of inflightRef.current.values()) abortImg(img);
    inflightRef.current.clear();
  }, []);

  useEffect(() => {
    const keepSrcs = new Set([OPENING_SLIDES[index]?.src, OPENING_SLIDES[index + 1]?.src].filter(Boolean));
    for (const [src, img] of inflightRef.current.entries()) {
      if (!keepSrcs.has(src) && !img.complete) {
        abortImg(img);
        inflightRef.current.delete(src);
      }
    }
    for (const src of keepSrcs) {
      if (inflightRef.current.has(src)) continue;
      const im = new Image();
      im.decoding = 'async';
      inflightRef.current.set(src, im);
      im.src = publicUrl(src);
    }
  }, [index]);

  useEffect(() => {
    const target = slide.src;
    if (target === shownSrc) {
      setShownReady(true);
      return undefined;
    }
    let alive = true;
    const cached = inflightRef.current.get(target);
    const im = cached || new Image();
    if (!cached) inflightRef.current.set(target, im);
    im.onload = () => {
      if (!alive) return;
      inflightRef.current.delete(target);
      setShownSrc(target);
      setShownReady(true);
    };
    im.onerror = () => {
      if (!alive) return;
      inflightRef.current.delete(target);
      setShownSrc(target);
      setShownReady(true);
    };
    im.decoding = 'async';
    im.src = publicUrl(target);
    if (im.complete) {
      inflightRef.current.delete(target);
      setShownSrc(target);
      setShownReady(true);
    }
    return () => {
      alive = false;
      im.onload = null;
      im.onerror = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slide.src]);

  useEffect(() => () => cancelAll(), [cancelAll]);

  useEffect(() => {
    if (!shownReady) return undefined;
    const id = setTimeout(() => {
      if (last) doneRef.current();
      else setIndex((n) => n + 1);
    }, hold);
    return () => clearTimeout(id);
  }, [index, hold, last, shownReady]);

  const finish = useCallback(() => {
    cancelAll(); // 点跳过瞬间掐断剩余开场大图下载
    doneRef.current();
  }, [cancelAll]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        finish();
        return;
      }
      if (e.key === 'ArrowLeft') {
        setIndex((n) => Math.max(0, n - 1));
        return;
      }
      if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        setIndex((n) => {
          if (n >= OPENING_SLIDES.length - 1) {
            finish();
            return n;
          }
          return n + 1;
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [finish]);

  const advance = () => {
    if (last) finish();
    else setIndex((n) => n + 1);
  };

  return (
    <div className="open" role="dialog" aria-label="序言">
      <button type="button" className="open__stage" onClick={advance}>
        <img
          key={shownSrc}
          className={`open__img${index % 2 ? ' open__img--alt' : ''}`}
          src={publicUrl(shownSrc)}
          alt=""
          decoding="async"
          fetchpriority="high"
          style={{ animationDuration: `${hold}ms` }}
        />
        <span className="open__shade" />
        <span className="open__kicker">序言</span>
        <span className="open__line" key={slide.line}>{slide.line}</span>
      </button>
      <div className="open__bar" aria-hidden>
        <i key={`${index}-${shownReady}`} style={{ animationDuration: `${hold}ms`, animationPlayState: shownReady ? 'running' : 'paused' }} />
      </div>
      <p className="open__count">{index + 1} / {OPENING_SLIDES.length}</p>
      <button type="button" className="open__skip" onClick={finish}>跳过</button>
    </div>
  );
}

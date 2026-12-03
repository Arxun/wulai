import { useEffect, useRef, useState } from 'react';
import { publicUrl } from '../../lib/publicUrl';
import { OPENING_SLIDES, openingHoldMs } from './openingSlides';
import './Opening.css';

/** 序言。图片一张张推过去，旁白停在画面上，播完才进半山居。 */
export default function Opening({ onDone }) {
  const [index, setIndex] = useState(0);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const slide = OPENING_SLIDES[index];
  const hold = openingHoldMs(slide.line);
  const last = index >= OPENING_SLIDES.length - 1;

  useEffect(() => {
    for (const item of OPENING_SLIDES) {
      const img = new Image();
      img.src = publicUrl(item.src);
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(() => {
      if (last) doneRef.current();
      else setIndex((n) => n + 1);
    }, hold);
    return () => clearTimeout(id);
  }, [index, hold, last]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        doneRef.current();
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
            doneRef.current();
            return n;
          }
          return n + 1;
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const advance = () => {
    if (last) doneRef.current();
    else setIndex((n) => n + 1);
  };

  return (
    <div className="open" role="dialog" aria-label="序言">
      <button type="button" className="open__stage" onClick={advance}>
        <img
          key={slide.src}
          className={`open__img${index % 2 ? ' open__img--alt' : ''}`}
          src={publicUrl(slide.src)}
          alt=""
          style={{ animationDuration: `${hold}ms` }}
        />
        <span className="open__shade" />
        <span className="open__kicker">序言</span>
        <span className="open__line" key={slide.line}>{slide.line}</span>
      </button>
      <div className="open__bar" aria-hidden>
        <i key={index} style={{ animationDuration: `${hold}ms` }} />
      </div>
      <p className="open__count">{index + 1} / {OPENING_SLIDES.length}</p>
      <button type="button" className="open__skip" onClick={() => doneRef.current()}>跳过</button>
    </div>
  );
}

import { memo, useEffect, useState } from 'react';
import { advanceTalk, choose, closeTalk, currentLine, story } from './storyStore';
import { interact } from './chapter1';
import { avatarThumb } from './thumbAssetUrls';

export function splitMarks(text, marks) {
  if (!marks?.length) return [{ text }];
  const ranges = [];
  for (const mark of marks) {
    const at = text.indexOf(mark.text);
    if (at < 0) continue;
    ranges.push({ at, end: at + mark.text.length, type: mark.type });
  }
  ranges.sort((a, b) => a.at - b.at || a.end - b.end);
  const parts = [];
  let cursor = 0;
  for (const range of ranges) {
    if (range.at < cursor) continue;
    if (range.at > cursor) parts.push({ text: text.slice(cursor, range.at) });
    parts.push({ text: text.slice(range.at, range.end), type: range.type });
    cursor = range.end;
  }
  if (cursor < text.length) parts.push({ text: text.slice(cursor) });
  return parts;
}

function viewOf() {
  const line = currentLine();
  return {
    key: `${story.rev}`,
    talk: line,
    promptId: story.talkId ? '' : story.promptId,
    promptLabel: story.talkId ? '' : story.promptLabel,
  };
}

/** 章节对白。有选项时鼠标点选项；没有选项时鼠标点窗口或按 F 往下（回车可备选），空格不翻页回归跳跃。 */
function Dialogue({ mobile = false }) {
  const [view, setView] = useState(viewOf);

  useEffect(() => {
    const id = setInterval(() => {
      const next = viewOf();
      setView((prev) => (prev.key === next.key ? prev : next));
    }, 80);
    return () => clearInterval(id);
  }, []);

  if (view.talk) {
    const choices = view.talk.choices;
    return (
      <div
        className={`talk${mobile ? ' talk--mobile' : ''}`}
        onClick={choices ? undefined : () => advanceTalk()}
      >
        {view.talk.portrait ? <img className="talk__face" src={avatarThumb(view.talk.portrait)} alt="" loading="eager" decoding="async" onError={(e) => { const el = e.currentTarget; if (!el.dataset.fbk) { el.dataset.fbk = '1'; el.src = view.talk.portrait; } }} /> : null}
        <span className="talk__body">
          {view.talk.name ? <span className="talk__name">{view.talk.name}</span> : null}
          <span className="talk__text">
            {splitMarks(view.talk.text, view.talk.marks).map((part, index) => (
              part.type
                ? <span key={index} className={`talk-mark talk-mark--${part.type}`}>{part.text}</span>
                : <span key={index}>{part.text}</span>
            ))}
          </span>
          {view.talk.aside ? <span className="talk__aside">{view.talk.aside}</span> : null}
          {choices ? (
            <span className="talk__choices" style={choices.length === 1 ? { gridTemplateColumns: '1fr' } : undefined}>
              {choices.map((c) => (
                <button key={c.id} type="button" className="talk__choice" onClick={() => choose(c.id)}>
                  {c.label}
                </button>
              ))}
            </span>
          ) : (
            <span className="talk__hint">{mobile ? '轻点继续 ›' : '点击或按 F 继续 ›'}</span>
          )}
        </span>
      </div>
    );
  }

  if (!view.promptId) return null;

  return (
    <button
      type="button"
      className={`talk-prompt${mobile ? ' talk-prompt--mobile' : ''}`}
      onClick={() => interact(view.promptId)}
    >
      {view.promptLabel}
      <span>{mobile ? '点击交互' : '点击或按 F'}</span>
    </button>
  );
}

export function dismissTalk() {
  closeTalk();
}

export default memo(Dialogue);

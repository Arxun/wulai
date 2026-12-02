import { useEffect, useState } from 'react';
import { advanceTalk, choose, closeTalk, currentLine, story } from './storyStore';
import { interact } from './chapter1';

function viewOf() {
  const line = currentLine();
  return {
    key: `${story.rev}`,
    talk: line,
    promptId: story.talkId ? '' : story.promptId,
    promptLabel: story.talkId ? '' : story.promptLabel,
  };
}

/** 章节对白。有选项时点选项，没有就点对话往下。 */
export default function Dialogue({ mobile = false }) {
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
      <div className={`talk${mobile ? ' talk--mobile' : ''}`}>
        {view.talk.portrait ? <img className="talk__face" src={view.talk.portrait} alt="" /> : null}
        <span className="talk__body">
          {view.talk.name ? <span className="talk__name">{view.talk.name}</span> : null}
          <span className="talk__text">{view.talk.text}</span>
          {choices ? (
            <span className="talk__choices">
              {choices.map((c) => (
                <button key={c.id} type="button" className="talk__choice" onClick={() => choose(c.id)}>
                  {c.label}
                </button>
              ))}
            </span>
          ) : (
            <button type="button" className="talk__hint talk__next" onClick={() => advanceTalk()}>
              {mobile ? '点击继续' : '点击或按 E 继续'}
            </button>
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
      <span>{mobile ? '查看' : '按 E 查看'}</span>
    </button>
  );
}

export function dismissTalk() {
  closeTalk();
}

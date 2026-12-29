import { useEffect, useRef, useState } from 'react';
import { splitMarks } from './Dialogue';
import { PRESENT_CG_FILES } from './cgManifest';
import {
  advanceCutscene,
  cutsceneView,
  skipCutscene,
  skipCutsceneSlide,
  subscribeCutscene,
} from './cutsceneStore';
import { previewCutsceneById } from './script';
import { avatarThumb } from './thumbAssetUrls';

/**
 * PPT 式 CG 图卡播放器（纯画面无音频）：
 * - 横版大图慢速推拉摇移（Ken Burns），切图 opacity 交叉淡入（透明度动画与位移缩放在 CSS 中叠加互不干扰）；
 * - 同一张图下可连续翻多句字幕（带原剧本说话人、头像与高亮），字幕翻完再切图；
 * - 鼠标点击/触屏、F 键（或回车备选）翻页，空格不翻页回归跳跃；右上角按钮或 Esc 跳过过场（跳过照样执行剧情回调）；
 * - 开发预览：URL 带 `?cg=<cgId>`（如 `?drill=1&map=bujian&cg=ch3-xie-flashback`）预览版式与分镜提示占位卡。
 */

const MOTION_KEYFRAME = {
  zoomIn: 'cgZoomIn',
  zoomOut: 'cgZoomOut',
  panLeft: 'cgPanLeft',
  panRight: 'cgPanRight',
};

export default function Cutscene({ mobile = false }) {
  const [view, setView] = useState(() => cutsceneView());
  const [prevImage, setPrevImage] = useState(null);
  const lastRef = useRef({ file: '', src: '' });

  useEffect(() => subscribeCutscene(() => setView(cutsceneView())), []);

  // URL 一次性预览入口（?cg=场次id），方便图刚放进文件夹不用重打整章就能看效果
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const id = new URLSearchParams(window.location.search).get('cg');
    if (!id) return;
    const timer = setTimeout(() => {
      previewCutsceneById(id);
    }, 1500);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!view.active) {
      lastRef.current = { file: '', src: '' };
      setPrevImage(null);
      return;
    }
    if (lastRef.current.file && lastRef.current.file !== view.file) {
      setPrevImage({ ...lastRef.current });
    } else {
      setPrevImage(null);
    }
    lastRef.current = { file: view.file, src: view.src };
  }, [view.active, view.file, view.src]);

  useEffect(() => {
    if (!view.active) return undefined;
    const onKey = (e) => {
      if (e.code === 'KeyF' || e.code === 'Enter' || e.code === 'NumpadEnter') {
        e.preventDefault();
        e.stopPropagation();
        advanceCutscene();
      } else if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        skipCutscene();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [view.active]);

  if (!view.active) return null;

  const missingOnDisk = !view.file || !PRESENT_CG_FILES.includes(view.file);
  const motionName = MOTION_KEYFRAME[view.motion] || MOTION_KEYFRAME.zoomIn;
  const dur = `${Math.max(10, view.lineCount * 5.5).toFixed(1)}s`;

  return (
    <div
      className={`cg-cutscene${mobile ? ' cg-cutscene--mobile' : ''}`}
      role="dialog"
      aria-label={view.title || '剧情过场'}
      onClick={(e) => {
        e.stopPropagation();
        advanceCutscene();
      }}
    >
      <div className="cg-cutscene__stage">
        {prevImage?.src ? <img className="cg-card__img-under" src={prevImage.src} alt="" /> : null}
        {missingOnDisk ? (
          <div
            className="cg-card__placeholder"
            key={`ph:${view.file}`}
            style={{
              animationName: prevImage?.src ? `cgFade, ${motionName}` : motionName,
              animationDuration: `0.65s, ${dur}`,
              animationTimingFunction: 'ease-out, linear',
              animationFillMode: 'both, both',
            }}
          >
            <svg viewBox="0 0 1600 900" className="cg-card__mountains" aria-hidden="true">
              <polygon points="0,720 260,390 520,640 820,230 1120,610 1360,350 1600,690 1600,900 0,900" fill="#2b3540" />
              <polygon points="0,810 340,560 690,780 980,470 1290,760 1600,580 1600,900 0,900" fill="#1e252e" />
            </svg>
            <div className="cg-card__ph-text">
              <div className="cg-card__ph-badge">分镜预览占位 · 原图未放入 public/cg</div>
              <div className="cg-card__ph-file">{view.file}</div>
              {view.prompt ? <div className="cg-card__ph-prompt">{view.prompt}</div> : null}
            </div>
          </div>
        ) : (
          <img
            key={view.file}
            src={view.src}
            alt={view.title || ''}
            className="cg-card__img"
            style={{
              animationName: prevImage?.src ? `cgFade, ${motionName}` : motionName,
              animationDuration: `0.65s, ${dur}`,
              animationTimingFunction: 'ease-out, linear',
              animationFillMode: 'both, both',
            }}
            onError={() => skipCutsceneSlide()}
          />
        )}
      </div>

      <div className="cg-cutscene__top">
        <span className="cg-cutscene__title">{view.title}</span>
        <button
          type="button"
          className="cg-cutscene__skip"
          onClick={(e) => {
            e.stopPropagation();
            skipCutscene();
          }}
        >
          跳过过场 ›
        </button>
      </div>

      <div className="cg-cutscene__caption">
        {view.line.portrait ? <img className="cg-cutscene__face" src={avatarThumb(view.line.portrait)} alt="" /> : null}
        <div className="cg-cutscene__body">
          {view.line.name ? <div className="cg-cutscene__name">{view.line.name}</div> : null}
          <div className="cg-cutscene__text">
            {splitMarks(view.line.text || '', view.line.marks).map((part, index) =>
              part.type ? (
                <span key={index} className={`talk-mark talk-mark--${part.type}`}>{part.text}</span>
              ) : (
                <span key={index}>{part.text}</span>
              ),
            )}
          </div>
          <div className="cg-cutscene__meta">
            <span>{mobile ? '点击继续' : '点击或按 F 继续'}</span>
            <span>
              图 {view.slideIndex + 1}/{view.slideCount}
              {view.lineCount > 1 ? ` · 句 ${view.lineIndex + 1}/${view.lineCount}` : ''}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

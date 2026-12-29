import { useEffect } from 'react';
import { chapter } from '../story/chapter1';
import { getMapId } from '../maps/registry';
import { tickSkillProgression } from '../skills/skillProgression';
import { cutscene } from '../story/cutsceneStore';
import { urlParam } from '../../../lib/hooks/useUrlParams';

/** 驱动技能等级自动领悟播报与剧情习得演出的轻量后台轮询（渲染 null，不挡任何 UI）。 */
export default function SkillProgressionWatcher() {
  useEffect(() => {
    const id = setInterval(() => {
      let mapId = '';
      try { mapId = getMapId() || ''; } catch { mapId = ''; }
      tickSkillProgression(0.2, {
        chapter,
        mapId,
        drill: urlParam.bool('drill'),
        inCutscene: Boolean(cutscene?.active),
      });
    }, 200);
    return () => clearInterval(id);
  }, []);
  return null;
}

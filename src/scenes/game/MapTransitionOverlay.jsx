import { useSyncExternalStore } from 'react';
import { publicUrl } from '../../lib/publicUrl';
import { getMapPlateState, subscribeMapPlate } from './stores/mapPlateStore';

/**
 * 地图出入口过场图牌（全屏章节背景图 + 第 N 章 / 章节名 / 目的地地图名，带淡入淡出与缓慢运镜）。
 * 纯视觉 pointer-events:none：绝不拦截玩家鼠标或触摸，收起后彻底卸载 DOM。
 */
export default function MapTransitionOverlay() {
  const st = useSyncExternalStore(subscribeMapPlate, getMapPlateState, getMapPlateState);
  if (!st.show) return null;

  return (
    <div
      className={`map-trans${st.leaving ? ' map-trans--leave' : ''}`}
      data-map-plate-token={st.token}
      aria-hidden="true"
    >
      {st.src ? (
        <div className="map-trans__art" style={{ backgroundImage: `url(${publicUrl(st.src)})` }} />
      ) : null}
      <div className="map-trans__shade" />
      <div className="map-trans__card">
        {st.chapterLabel ? <p className="map-trans__chapter">{st.chapterLabel}</p> : null}
        <h2 className="map-trans__title">{st.title}</h2>
        <div className="map-trans__divider" aria-hidden="true"><i /><b>◆</b><i /></div>
        {st.mapLabel ? <p className="map-trans__map">{st.mapLabel}</p> : null}
      </div>
    </div>
  );
}

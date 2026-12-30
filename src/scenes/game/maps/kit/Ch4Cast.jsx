import { publicUrl } from '../../../../lib/publicUrl';
import { chapterViewForFrame } from '../../story/castViewFrame';
import { DynamicCastStand } from '../../story/CastStands';
import DaozhiTeleportStand from '../../story/DaozhiTeleportStand';

const WAN = publicUrl('/portraits/wanning/wanning-stand.png');
const QING = publicUrl('/portraits/qingwu/qingwu-stand.png');
const ENVOY = publicUrl('/portraits/envoy/envoy-stand.png');
const DAZHI = publicUrl('/portraits/daozhi/daozhi-stand.png');

/** 第四程三张图上的晚宁、青芜（位置由 chapterView/castStage 实时跟随驱动），请山台上再加仙使。 */
export default function Ch4Cast() {
  return (
    <group>
      <DynamicCastStand url={WAN} getPose={(t) => chapterViewForFrame(t)?.wanPose || null} />
      <DynamicCastStand url={QING} getPose={(t) => chapterViewForFrame(t)?.qingPose || null} />
      <DynamicCastStand url={ENVOY} getPose={(t) => {
        const v = chapterViewForFrame(t);
        return v?.envoy && v?.envoyPose ? v.envoyPose : null;
      }} />
      <DaozhiTeleportStand url={DAZHI} height={1.78} getPose={(t) => chapterViewForFrame(t)?.daozhiPose || null} />
    </group>
  );
}

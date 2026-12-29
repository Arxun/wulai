import { publicUrl } from '../../../../lib/publicUrl';
import { DynamicCastStand } from '../../story/CastStands';

const WAN = publicUrl('/portraits/wanning/wanning-stand.png');
const QING = publicUrl('/portraits/qingwu/qingwu-stand.png');

/**
 * 第五程同行立绘层：只渲染由 castStage 实时跟随驱动的晚宁与青芜。
 * 卖岁的孩子、贪寿客与所有市井 NPC 立牌统一由合批的 Ch5NpcStands 渲染
 * （含精确 alpha 脚底对齐与名牌），避免旧版固定坐标重复立牌穿帮。
 */
export default function Ch5Cast() {
  return (
    <group>
      <DynamicCastStand url={WAN} poseField="wanPose" />
      <DynamicCastStand url={QING} poseField="qingPose" />
    </group>
  );
}

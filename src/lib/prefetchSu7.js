import { useGLTF, useTexture } from '@react-three/drei';
import { SU7_CAR } from '../config/assets';
import { SU7_DRACO_PATH } from '../scenes/game/su7DracoLoader';

/**
 * 把 SU7 模型与 AO 提前暖进 drei/suspend-react 的 loader 缓存。
 * 与 Su7Car 的 useGLTF(SU7_CAR.gltf, SU7_DRACO_PATH, false)、useTexture(SU7_CAR.bodyAo) 完全同 key：
 * - 后台 idle 就完成下载 + Draco 解码 + 贴图解码，不再只拉低优先级 HTTP 缓存；
 * - 真正挂载时直接搭车同一个 Promise（已就绪则同步返回），不重复下载、不弹「正在加载载具…」。
 */
export function prefetchSu7() {
  if (prefetchSu7.started) return;
  prefetchSu7.started = true;
  try {
    useGLTF.setDecoderPath(SU7_DRACO_PATH);
    useGLTF.preload(SU7_CAR.gltf, SU7_DRACO_PATH, false);
    useTexture.preload(SU7_CAR.bodyAo);
    // 顺带预拉车组件 lazy JS chunk，避免外层 Suspense fallback=null 期间车短暂不可见
    void import('../scenes/game/vehicles/su7/Su7Deferred');
  } catch (_) {
    // 预载异常不阻断主流程，正式挂载仍走标准加载兜底
  }
}
prefetchSu7.started = false;

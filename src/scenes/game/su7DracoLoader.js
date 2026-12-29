import { useGLTF } from '@react-three/drei';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { publicUrl } from '../../lib/publicUrl';

/** 本地 Draco 解码器目录（与 MapGate/Chest 的 DRACO_PATH 一致；绝不走 drei 默认的 gstatic 外网 CDN） */
export const SU7_DRACO_PATH = publicUrl('/draco/gltf/');

// 同步把 drei 全局默认解码器指到本地，防止任何 useGLTF(url, true) 漏传路径时跨域拉 gstatic
useGLTF.setDecoderPath(SU7_DRACO_PATH);

let _sharedSu7Draco = null;
/** 兼容保留：为 GLTFLoader 配置本地 Draco（模块级单例复用，不再每次 new 泄漏）。新代码推荐 useGLTF(url, SU7_DRACO_PATH, false)。 */
export function configureSu7GltfLoader(loader) {
  if (!_sharedSu7Draco) {
    _sharedSu7Draco = new DRACOLoader();
    _sharedSu7Draco.setDecoderPath(SU7_DRACO_PATH);
  }
  loader.setDRACOLoader(_sharedSu7Draco);
}

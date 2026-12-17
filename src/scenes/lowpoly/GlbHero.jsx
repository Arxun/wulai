import { useGLTF } from '@react-three/drei';
import { useLayoutEffect, useMemo } from 'react';
import { normalizeModel } from '../../lib/three/normalizeModel';
import { publicUrl } from '../../lib/publicUrl';

const GLB_URL = publicUrl('/models/hero/xiaowu.glb');
const HERO_HEIGHT = 1.78;

/**
 * 小武的 GLB 展示模型。
 * 用的是外部平台 HiTem3D 生成的完整 3D 模型（原文件 public/models/cast/hitem3d.glb，
 * 约 36 万面 + 4096² UV 贴图），比本地 SDF/TripoSR 方案精细得多，这里直接加载同一份拷贝。
 * 低多边形展示场景用；游戏内走跑跳仍走程序化骨骼模型。
 */
export default function GlbHero() {
  const gltf = useGLTF(GLB_URL, false);
  const scene = useMemo(() => gltf.scene.clone(true), [gltf]);

  useLayoutEffect(() => {
    normalizeModel(scene, HERO_HEIGHT);
    scene.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = false;
      }
    });
  }, [scene]);

  return <primitive object={scene} />;
}

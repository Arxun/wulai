import { useGLTF } from '@react-three/drei';
import { useLayoutEffect, useMemo } from 'react';
import { normalizeModel } from '../../lib/three/normalizeModel';
import { publicUrl } from '../../lib/publicUrl';

const GLB_URL = publicUrl('/models/hero/xiaowu.glb');
const HERO_HEIGHT = 1.78;

/**
 * 小武的 GLB 展示模型。
 * 基于 HiTem3D 生成的原模，离线微调头部姿态和视线，
 * 保留原拓扑（约 36 万面）、UV 和 4096² 贴图分辨率。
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

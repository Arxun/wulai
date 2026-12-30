import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { publicUrl } from '../../../../lib/publicUrl';
import { chapter } from '../../story/chapter1';
import ChestBurstFx from './ChestBurstFx';
import {
  WOOD_CHEST_OPEN_X, WOOD_CHEST_DURATION,
  chestProgressAfter, chestOpenEased, chestBodyPulseScale,
} from './chestAnim';

const CHEST_URL = publicUrl('/models/props/chest.glb');
const DRACO_PATH = publicUrl('/draco/gltf/');
// 移除模块顶层 preload：HiddenChests 已包局部 <Suspense>，当前图有可见宝箱时才按需加载宝箱模型。

function paintChest(root) {
  root.traverse((node) => {
    if (!node.isMesh) return;
    const painted = node.geometry?.getAttribute('color_1') || node.geometry?.getAttribute('color');
    if (painted) node.geometry.setAttribute('color', painted);
    node.castShadow = true;
    node.receiveShadow = true;
    const mats = Array.isArray(node.material) ? node.material : [node.material];
    for (const mat of mats) {
      if (!mat) continue;
      mat.vertexColors = true;
      mat.metalness = 0;
      mat.roughness = 1;
    }
  });
}

function findLid(root) {
  let lid = null;
  root.traverse((node) => {
    if (!lid && /lid/i.test(node.name)) lid = node;
  });
  return lid;
}

/**
 * 默认合上。对应 flag 记进 chapter.picked 的瞬间：
 * 0.52s easeOutBack 利落弹盖（首帧立即弹起）+ 箱体微震 + 金光柱与火星迸发 + 箱口常亮暖金内衬。
 * 进度按 clock.elapsedTime 真实时钟差推进，掉帧不拖成慢动作；全程无音效。
 */
export default function Chest({ flag, position, rotation = [0, 0, 0] }) {
  const gltf = useGLTF(CHEST_URL, DRACO_PATH, false);
  const groupRef = useRef(null);
  const linerMatRef = useRef(null);
  const initOpen = chapter.picked[flag] ? 1 : 0;
  // openedAt 初始为 -999：读档/重进图已经是开着的箱子直接呈开盖常亮态，不重放迸发特效
  const anim = useRef({ value: initOpen, want: initOpen, from: initOpen, t0: -1, openedAt: initOpen ? -999 : -1 });
  const fxRef = useRef({ value: initOpen, age: 999 });

  const model = useMemo(() => {
    const root = gltf.scene.clone(true);
    paintChest(root);
    const lid = findLid(root);
    if (lid) lid.rotation.x = WOOD_CHEST_OPEN_X * chestOpenEased(anim.current.value);
    root.userData.__chestLidNode = lid || null;
    return root;
  }, [gltf]);

  useFrame(({ clock }) => {
    const now = clock.elapsedTime;
    const lid = model?.userData?.__chestLidNode || findLid(model);
    const want = chapter.picked[flag] ? 1 : 0;
    const st = anim.current;
    if (want !== st.want) {
      st.from = st.value;
      st.t0 = now;
      st.want = want;
      if (want === 1) st.openedAt = now;
    }
    if (st.t0 >= 0) {
      const k = chestProgressAfter(now - st.t0, WOOD_CHEST_DURATION);
      st.value = st.from + (st.want - st.from) * k;
      if (k >= 1) st.t0 = -1;
    } else {
      st.value = st.want;
    }
    if (lid) lid.rotation.x = WOOD_CHEST_OPEN_X * chestOpenEased(st.value);
    if (groupRef.current) {
      const s = st.t0 >= 0 ? chestBodyPulseScale(st.value) : 1;
      groupRef.current.scale.set(s, s, s);
    }
    if (linerMatRef.current) {
      linerMatRef.current.emissiveIntensity = 0.05 + 1.45 * st.value;
    }
    fxRef.current.value = st.value;
    fxRef.current.age = st.openedAt > -100 ? now - st.openedAt : 999;
  });

  return (
    <group ref={groupRef} position={position} rotation={rotation}>
      <primitive object={model} position={[0, 0, 0]} rotation={[0, 0, 0]} />
      {/* 箱内宝物衬底：合上时被盖挡住，掀开时亮金发光，一眼看出箱子已开 */}
      <mesh position={[0, 0.335, 0.02]}>
        <boxGeometry args={[0.57, 0.025, 0.37]} />
        <meshStandardMaterial
          ref={linerMatRef}
          color="#d9a53e"
          emissive="#b47416"
          emissiveIntensity={0.05}
          roughness={0.42}
          metalness={0.35}
        />
      </mesh>
      <ChestBurstFx animRef={fxRef} mouthY={0.52} color="#ffd16b" scale={0.95} />
    </group>
  );
}

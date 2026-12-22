import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { publicUrl } from '../../../../lib/publicUrl';
import { chapter } from '../../story/chapter1';

const CHEST_URL = publicUrl('/models/props/chest.glb');
const DRACO_PATH = publicUrl('/draco/gltf/');
const OPEN_X = -1.88;
useGLTF.preload(CHEST_URL, DRACO_PATH, false);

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

/** 默认合上。对应 flag 记进 chapter.picked 之后掀盖，只开一次。 */
export default function Chest({ flag, position, rotation = [0, 0, 0] }) {
  const gltf = useGLTF(CHEST_URL, DRACO_PATH, false);
  const lid = useRef(null);
  const open = useRef(chapter.picked[flag] ? 1 : 0);
  const model = useMemo(() => {
    const root = gltf.scene.clone(true);
    paintChest(root);
    lid.current = findLid(root);
    if (lid.current) lid.current.rotation.x = chapter.picked[flag] ? OPEN_X : 0;
    return root;
  }, [gltf, flag]);

  useFrame((_, dt) => {
    const node = lid.current;
    if (!node) return;
    const want = chapter.picked[flag] ? 1 : 0;
    if (open.current === want && (want === 0 || node.rotation.x === OPEN_X)) return;
    const step = Math.min(dt, 0.05) / 0.72;
    if (open.current < want) open.current = Math.min(want, open.current + step);
    const t = open.current * open.current * (3 - 2 * open.current);
    node.rotation.x = OPEN_X * t;
  });

  return <primitive object={model} position={position} rotation={rotation} />;
}

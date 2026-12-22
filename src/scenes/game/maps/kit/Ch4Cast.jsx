import { useFrame } from '@react-three/fiber';
import { useState } from 'react';
import { publicUrl } from '../../../../lib/publicUrl';
import Stand from '../../story/Stand';
import { chapterView } from '../../story/chapter1';
import { terrainHeight } from '../ground';

const ENVOY = publicUrl('/portraits/envoy/envoy-stand.png');

function feet(x, z) {
  return [x, terrainHeight(x, z), z];
}

/** 第四程三张图上的晚宁、青芜，请山台上再加远观的仙使。 */
export default function Ch4Cast() {
  const [view, setView] = useState(() => chapterView());
  useFrame(() => {
    const next = chapterView();
    setView((prev) => (
      prev.wanPose?.key === next.wanPose?.key
      && prev.qingPose?.key === next.qingPose?.key
      && prev.envoy === next.envoy
      && prev.wanPose?.x === next.wanPose?.x
        ? prev
        : next
    ));
  });
  return (
    <group>
      {view.wanPose ? <Stand url={view.wanPose.url} position={feet(view.wanPose.x, view.wanPose.z)} /> : null}
      {view.qingPose ? <Stand url={view.qingPose.url} position={feet(view.qingPose.x, view.qingPose.z)} /> : null}
      {view.envoy && view.envoyPose ? <Stand url={ENVOY} position={feet(view.envoyPose.x, view.envoyPose.z)} /> : null}
    </group>
  );
}

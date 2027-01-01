import { Suspense } from 'react';
import Su7CarPlacement from './Su7CarPlacement';
import Su7LoadingPlaceholder from './Su7LoadingPlaceholder';
import ResilientModelBoundary from '../../lib/ResilientModelBoundary';
import { SU7_CAR } from '../../../../config/assets';

/** 车模和占位一起拆出首屏包，gltf 还在下的时候显示占位；网络偶发断流自动重试不拆画布 */
export default function Su7Deferred() {
  return (
    <ResilientModelBoundary
      urls={[SU7_CAR.gltf, SU7_CAR.bodyAo]}
      fallback={<Su7LoadingPlaceholder />}
    >
      <Suspense fallback={<Su7LoadingPlaceholder />}>
        <Su7CarPlacement />
      </Suspense>
    </ResilientModelBoundary>
  );
}

import BlenderBamboo, { withoutKitBamboo } from '../kit/BlenderBamboo';
import Field from '../kit/Field';
import { getDress } from './dress';

export default function Scatter() {
  const dress = getDress();
  return (
    <>
      <Field dress={withoutKitBamboo(dress)} />
      <BlenderBamboo items={dress.layers.bamboo} />
    </>
  );
}

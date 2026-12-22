import BlenderBamboo, { withoutKitBamboo } from '../kit/BlenderBamboo';
import Field from '../kit/Field';
import { getDress } from './dress';

export default function Scatter() {
  const dress = getDress();
  const layers = { ...withoutKitBamboo(dress).layers };
  delete layers.brokenStele;
  return (
    <>
      <Field dress={{ ...dress, layers }} />
      <BlenderBamboo items={dress.layers.bamboo} />
    </>
  );
}

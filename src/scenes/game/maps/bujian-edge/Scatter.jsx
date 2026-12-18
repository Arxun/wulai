import Field from '../kit/Field';
import { getDress } from './dress';

export default function Scatter() {
  return <Field dress={getDress()} />;
}

import { SU7_SPACE } from './space';

/** 小米 SU7 */
export const SU7_VEHICLE = {
  id: 'su7',
  label: 'SU7',
  /** 相对步行 RUN_SPEED 的倍率（再叠氮气 BOOST_MULT） */
  speedMult: 2,
  interactDist: 5,
  startInVehicle: false,
  /** 车自己的规格：多大、朝哪、沉多少。停在哪儿由地图给。 */
  space: SU7_SPACE,
  assets: {
    gltfKey: 'su7',
  },
};

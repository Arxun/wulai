// Preview-only choices. No equipment store or save slot is involved.
export const RIG_PREVIEW_WEAPONS = Object.freeze({
  wood: '木质登山杖',
  iron: '玄铁短戟',
  frost: '霜华杖',
  ember: '赤焰矛',
  storm: '雷纹刀',
  blood: '血棘魔剑',
});

export function resolveRigWeapon(id) {
  return Object.hasOwn(RIG_PREVIEW_WEAPONS, id) ? id : '';
}

export function rigWeaponSlot(action) {
  if (action === 'runarmed') return 'carry';
  return action === 'swordhold' || action === 'swordslash' ? 'twoHand' : null;
}

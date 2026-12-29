/** 载具归剧情管。开局没有车；可在第四程黄山步道林谷角落支线找回坠崖掉落的 SU7，第八程车契处仍有兜底 grantSu7。 */
export const ride = {
  su7: false,
};

const _rideListeners = new Set();

function setRideSu7(next) {
  if (ride.su7 === next) return;
  ride.su7 = next;
  for (const fn of _rideListeners) fn(next);
}

export function subscribeRide(fn) {
  _rideListeners.add(fn);
  return () => _rideListeners.delete(fn);
}

export function hasSu7() {
  return ride.su7;
}

export function grantSu7() {
  setRideSu7(true);
}

export function setSu7Owned(owned) {
  setRideSu7(!!owned);
}

export function resetRide() {
  setRideSu7(false);
}

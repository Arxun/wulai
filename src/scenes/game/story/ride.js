/** 载具归剧情管。开局没有车，第五程云海夜市离开时才 grantSu7。 */
export const ride = {
  su7: false,
};

export function hasSu7() {
  return ride.su7;
}

export function grantSu7() {
  ride.su7 = true;
}

export function setSu7Owned(owned) {
  ride.su7 = !!owned;
}

export function resetRide() {
  ride.su7 = false;
}

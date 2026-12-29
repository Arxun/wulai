import { publicUrl } from '../../../lib/publicUrl';

/** 第六章新 NPC 立牌实测参数：alpha bbox 贴地，身高按档案。 */
export const CH6_NPC_STANDS = {
  patrolSenior: {
    id: 'patrolSenior',
    name: '巡院师兄',
    stand: publicUrl('/portraits/patrolSenior/patrolSenior-stand.png'),
    portrait: publicUrl('/portraits/patrolSenior/patrolSenior.jpg'),
    height: 1.73,
    charHfrac: 0.9583,
    botPad: 0.0208,
    aspect: 0.5714,
    radius: 0.3,
  },
  archiveAttendant: {
    id: 'archiveAttendant',
    name: '管库弟子',
    stand: publicUrl('/portraits/archiveAttendant/archiveAttendant-stand.png'),
    portrait: publicUrl('/portraits/archiveAttendant/archiveAttendant.jpg'),
    height: 1.68,
    charHfrac: 0.9568,
    botPad: 0.0216,
    aspect: 0.5714,
    radius: 0.3,
  },
  registryDeacon: {
    id: 'registryDeacon',
    name: '核档执事',
    stand: publicUrl('/portraits/registryDeacon/registryDeacon-stand.png'),
    portrait: publicUrl('/portraits/registryDeacon/registryDeacon.jpg'),
    height: 1.72,
    charHfrac: 0.9583,
    botPad: 0.0208,
    aspect: 0.5714,
    radius: 0.3,
  },
};

export function getCh6NpcStands(mapId, layout) {
  const spots = layout?.LORE_SPOTS || {};
  if (mapId === 'ch6-outer') {
    return [
      { ...CH6_NPC_STANDS.patrolSenior, ...spots.patrolSenior },
      { ...CH6_NPC_STANDS.archiveAttendant, ...spots.archiveAttendant },
    ].filter((s) => Number.isFinite(s.x) && Number.isFinite(s.z));
  }
  if (mapId === 'ch6-inner') {
    return [
      { ...CH6_NPC_STANDS.registryDeacon, ...spots.registryDeacon },
    ].filter((s) => Number.isFinite(s.x) && Number.isFinite(s.z));
  }
  return [];
}

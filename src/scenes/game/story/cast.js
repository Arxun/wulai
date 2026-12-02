import { publicUrl } from '../../../lib/publicUrl';
import { SPAWN } from '../maps/huangshan/heightfield';

/** 走近这么远（米）会停下，弹出这个人的话 */
export const TALK_RADIUS = 2.35;

/**
 * 第一程就站在黄山步道上的人。
 * 晚宁在出生石台西侧，当半山居的门口。
 * 谢孤鸿在往北的山路上，当石阶口。
 * 青芜、陆沉在更北的山路上，画风是仙侠，先站着给后面的程用。
 * 小禾再往北。
 * 青芜和小禾是立体人（带 model 的那两个，tools/cast 里雕出来的），其余是立绘。
 * 朝向 yaw 与玩家相同：面朝 (sin yaw, cos yaw)。
 */
export const CAST = [
  {
    id: 'wanning',
    name: '晚宁',
    stand: publicUrl('/portraits/wanning-stand.png'),
    portrait: publicUrl('/portraits/wanning.jpg'),
    x: SPAWN[0] - 4.2,
    z: SPAWN[1] - 1.5,
    yaw: Math.atan2(4.2, 1.5),
    lines: [
      { text: '雨还没停干净。汤在灶上，别站在被子前面。' },
      { text: '我姐晚姝替天都观送信，上去三天了，人没下来。' },
      { text: '信不该由我们家送。我要上山找她。你要是不怕，就跟着。' },
    ],
    again: [{ text: '耳环我取好了。石阶上要是有人送饭，别出声。' }],
  },
  {
    id: 'xie',
    name: '谢孤鸿',
    stand: publicUrl('/portraits/xie-stand.png'),
    portrait: publicUrl('/portraits/xie.jpg'),
    x: 6,
    z: 6,
    yaw: Math.atan2(SPAWN[0] - 6, SPAWN[1] - 6),
    lines: [
      { text: '酒还温着。要上山，先把这口压下去。' },
      { text: '石阶上那个送饭的，别叫醒。叫醒了，这口饿就轮到你。' },
      { text: '上面不是人的天，下面不是人的土。你再开口求什么，两边都会听见。' },
    ],
    again: [{ text: '我的名字被观里除掉了。你的还在，省着点用。' }],
  },
  {
    id: 'qingwu',
    name: '青芜',
    portrait: publicUrl('/portraits/qingwu.jpg'),
    model: publicUrl('/models/cast/qingwu.glb'),
    height: 1.7,
    x: 15.4,
    z: -16,
    yaw: Math.atan2(SPAWN[0] - 15.4, SPAWN[1] - (-16)),
    lines: [
      { text: '松针要翻一翻，底下还潮。' },
      { text: '我出来看看这条路。村里人不爱出门槛。' },
      { text: '你要往上走，鞋子先缝好。' },
    ],
    again: [{ text: '针在我这儿。鞋开了线，放下就是。' }],
  },
  {
    id: 'luchan',
    name: '陆沉',
    stand: publicUrl('/portraits/luchan-stand.png'),
    portrait: publicUrl('/portraits/luchan.jpg'),
    x: -4,
    z: -38,
    yaw: Math.atan2(SPAWN[0] - (-4), SPAWN[1] - (-38)),
    lines: [
      { text: '观里的茶还温着。路过可以坐一会儿。' },
      { text: '这座山认声音。你开口之前，先想清楚。' },
      { text: '路还长。剑收好，别在石阶上拖。' },
    ],
    again: [{ text: '茶还在。人要自己走上去。' }],
  },
  {
    id: 'xiaohe',
    name: '小禾',
    portrait: publicUrl('/portraits/xiaohe.jpg'),
    model: publicUrl('/models/cast/xiaohe.glb'),
    height: 1.48,
    x: -20,
    z: -58,
    yaw: Math.atan2(SPAWN[0] - (-20), SPAWN[1] - (-58)),
    lines: [
      { text: '剑比我高，先这么背着。' },
      { text: '往上有云。云底下看人，会看走眼。' },
      { text: '你要是问路，我就知道这一段。' },
    ],
    again: [{ text: '脚站稳。石阶滑。' }],
  },
];

const BY_ID = Object.fromEntries(CAST.map((n) => [n.id, n]));

export function castById(id) {
  return BY_ID[id] || null;
}

/** 半径内最近的一个人。没有就 null。 */
export function nearestCast(x, z, radius = TALK_RADIUS) {
  let best = null;
  let bestD = radius;
  for (let i = 0; i < CAST.length; i++) {
    const n = CAST[i];
    const d = Math.hypot(x - n.x, z - n.z);
    if (d < bestD) {
      best = n;
      bestD = d;
    }
  }
  return best;
}

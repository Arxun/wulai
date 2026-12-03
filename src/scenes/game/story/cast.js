import { publicUrl } from '../../../lib/publicUrl';

/**
 * 第一程登场的人。
 * 这里只管他们是谁：名字、头像、说什么。人站在哪儿是地图的事，
 * 别把坐标塞回这张表。
 */
export const CAST = [
  {
    id: 'wanning',
    name: '晚宁',
    stand: publicUrl('/portraits/wanning/wanning-stand.png'),
    portrait: publicUrl('/portraits/wanning/wanning.jpg'),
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
    stand: publicUrl('/portraits/xie/xie-stand.png'),
    portrait: publicUrl('/portraits/xie/xie.jpg'),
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
    portrait: publicUrl('/portraits/qingwu/qingwu.jpg'),
    model: publicUrl('/models/cast/qingwu.glb'),
    height: 1.7,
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
    stand: publicUrl('/portraits/luchan/luchan-stand.png'),
    portrait: publicUrl('/portraits/luchan/luchan.jpg'),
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
    portrait: publicUrl('/portraits/xiaohe/xiaohe.jpg'),
    model: publicUrl('/models/cast/xiaohe.glb'),
    height: 1.48,
    lines: [
      { text: '剑比我高，先这么背着。' },
      { text: '往上有云。云底下看人，会看走眼。' },
      { text: '你要问路，我就知道这一段。' },
    ],
    again: [{ text: '脚站稳。石阶滑。' }],
  },
];

const BY_ID = Object.fromEntries(CAST.map((n) => [n.id, n]));

export function castById(id) {
  return BY_ID[id] || null;
}

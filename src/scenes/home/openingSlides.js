/**
 * 序言·坠入山中。点「新的开始」时按这个顺序播。
 * 01 到 09 里小武开的是游戏里那辆青蓝小米 SU7，车身色 #26d6e9。
 */
export const OPENING_SLIDES = [
  {
    src: '/home/opening/01.jpg',
    line: '黄山的雨，是毫无征兆落下来的。他本来只想趁天好，自己开车上来转一圈。',
  },
  {
    src: '/home/opening/02.jpg',
    line: '山路弯着，云从山腰升起来。他还放着歌，偶尔看一眼导航。',
  },
  {
    src: '/home/opening/03.jpg',
    line: '天色忽然暗了。一道闪电划过山顶。',
  },
  {
    src: '/home/opening/04.jpg',
    line: '雨点砸在车顶上。雨刷再快，也扫不开那层水幕。',
  },
  {
    src: '/home/opening/05.jpg',
    line: '路上的车越来越少。前方还有一段连续的弯。他放慢了速度。',
  },
  {
    src: '/home/opening/06.jpg',
    line: '车机急促地响了一声。前方路面出现落石。',
  },
  {
    src: '/home/opening/07.jpg',
    line: '他猛地踩下刹车。轮胎在湿路上尖叫，车身晃了一下。',
  },
  {
    src: '/home/opening/08.jpg',
    line: '雨水已经漫过路面。护栏越来越近。',
  },
  {
    src: '/home/opening/09.jpg',
    line: '一声闷响。车向一侧倾斜。山崖、树木和灰白的天空翻过来。',
  },
  {
    src: '/home/opening/10.jpg',
    line: '他什么也没抓住。最后看见的，是被暴雨撕碎的山影。然后，世界黑了。',
  },
  {
    src: '/home/opening/11.jpg',
    line: '不知过了多久。他听见雨声。不是车窗上那种，是雨落在瓦上，又从屋檐滴下来。',
  },
  {
    src: '/home/opening/12.jpg',
    line: '他睁开眼。身下是湿泥。眼前一条青石山道，隐在雨雾里。没有公路，没有护栏，也没有他的车。',
  },
  {
    src: '/home/opening/13.jpg',
    line: '衣服还是原来的衣服。手机在口袋里，屏幕却黑了，怎么按都没有反应。',
  },
  {
    src: '/home/opening/14.jpg',
    line: '他不能停在这里。沿着石阶往前走。树越来越密，碎石偶尔从坡上滚下来。',
  },
  {
    src: '/home/opening/15.jpg',
    line: '走了不知多久，前方终于有一点昏黄的灯火。',
  },
  {
    src: '/home/opening/16.jpg',
    line: '一间依山的客店。檐下的木牌被风吹着，写着三个字：半山居。',
  },
  {
    src: '/home/opening/17.jpg',
    line: '「喂。你还站在雨里做什么？要借宿就进来。再淋下去，明天怕是连路都走不了了。」',
  },
  {
    src: '/home/opening/18.jpg',
    line: '他看了一眼身后的雨，迈过门槛。雨声被木门隔在外面。故事从这一夜开始。',
  },
];

/** 一句旁白停多久。字少的也不一闪而过。 */
export function openingHoldMs(line) {
  const n = String(line).replace(/\s/g, '').length;
  return Math.min(9200, Math.max(4800, 1600 + n * 145));
}

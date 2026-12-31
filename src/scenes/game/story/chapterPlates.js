/**
 * 进地图时盖上的章节图。同一程的几张小路共用一张。
 * 第五程往后的地图还没做，图先放着，地图 id 补进 maps 就会在进图时用上。
 */

export const CHAPTER_PLATES = [
  {
    id: 'ch1',
    index: '第一程',
    title: '半山夜雨',
    src: '/props/zhangjie/1yuye.jpg',
    maps: ['banshan', 'yudao', 'yudao-east', 'yudao-west'],
  },
  {
    id: 'ch2',
    index: '第二程',
    title: '松间石阶',
    src: '/props/zhangjie/2songjianshijie.jpg',
    maps: ['songjie'],
  },
  {
    id: 'ch3',
    index: '第三程',
    title: '不见村',
    src: '/props/zhangjie/3bujiancun.jpg',
    maps: ['bujian', 'bujian-edge'],
  },
  {
    id: 'ch4',
    index: '第四程',
    title: '武来·请山',
    src: '/props/zhangjie/4qingshan.jpg',
    maps: ['huangshan', 'ch4-luanshi', 'ch4-tingfeng', 'ch4-qingshan'],
  },
  {
    id: 'ch5',
    index: '第五程',
    title: '云中海市',
    src: '/props/zhangjie/5haishi.jpg',
    maps: ['ch5-nightroad', 'ch5-market-a', 'ch5-market-b'],
  },
  {
    id: 'ch6',
    index: '第六程',
    title: '天都观',
    src: '/props/zhangjie/6tiandu.jpg',
    maps: ['ch6-cloudroad', 'ch6-outer', 'ch6-inner', 'ch6-well'],
  },
  {
    id: 'ch7',
    index: '第七程',
    title: '来城·门底街',
    src: '/props/zhangjie/7laicheng.jpg',
    maps: ['ch7-stair', 'ch7-street', 'ch7-gate'],
  },
  {
    id: 'ch8',
    index: '第八程',
    title: '血海',
    src: '/props/zhangjie/8xuehai.jpg',
    maps: ['ch8-fall', 'ch8-bloodsea', 'ch8-stele-maze', 'ch8-steps'],
  },
  {
    id: 'ch9',
    index: '第九程',
    title: '抉择',
    src: '/props/zhangjie/9yijue.jpg',
    maps: ['ch9-well', 'ch9-night', 'ch9-pine'],
  },
  {
    id: 'ch10',
    index: '第十程',
    title: '四个结局',
    src: '/props/zhangjie/10zaichang.jpg',
    maps: ['ch10-gate', 'ch10-well'],
  },
];

const byMap = {};
for (const plate of CHAPTER_PLATES) {
  for (const id of plate.maps) byMap[id] = plate;
}

export function plateForMap(mapId) {
  return byMap[mapId] || null;
}

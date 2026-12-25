/**
 * 物品/装备/增益数据表（与具体 store 解耦，方便系统和 UI 共用）。
 *
 * 约定：
 * - 这里的表只描述静态数据；数量、已拥有、装备中状态都在 combatStore 的单例里。
 * - 命名保持 V10 口径：剧情信物（relics.js）不放进这里；赎岁契/银耳环/山纹玉片等不是装备。
 * - 新增条目时只改数据表；liveStats / SystemMenu / saveStore 都按 id 查表，不需要加分支。
 */

/** 回蓝药。和 combatStore.POTIONS 里的回血药合并为同一套恢复药表。 */
export const MP_POTIONS = {
  mp: {
    id: 'mp',
    kind: 'mp',
    name: '清心露',
    mp: 35,
    hp: 0,
    color: '#4b8fd6',
    glow: '#7ecbff',
    plate: '/props/ui/pot-mp.png',
    hint: '松针与山泉煮出的清苦一味',
    desc: '服下回复 35 点法力。松针配清水能煮一份，也可在人间小摊少量买到。',
  },
  mpBig: {
    id: 'mpBig',
    kind: 'mp',
    name: '凝神露',
    mp: 90,
    hp: 0,
    color: '#3a6fa8',
    glow: '#9ad8ff',
    plate: '/props/ui/pot-mpbig.png',
    hint: '镇过一番的浓清心露',
    desc: '服下回复 90 点法力。比清心露厚实一截，只在观中或昆山一带的精英身上偶见。',
  },
};

export const MP_POTION_ORDER = ['mp', 'mpBig'];

/** 衣甲：每个槽只装一件，加成和武器一样直接加算。 */
export const ARMORS = {
  cloth: {
    id: 'cloth',
    name: '粗布短褐',
    def: 4,
    maxHp: 20,
    maxMp: 0,
    color: '#9a8f7a',
    icon: 'M10 5l6 3 6-3 4 5-4 3v11H10V13L6 10l4-5z',
    plate: '/props/ui/armor-cloth.png',
    hint: '半山居里常穿的旧衣',
    desc: '洗得发白的粗布短褐。袖口补过两针，穿着利落，防御略胜于无。',
  },
  strawCloak: {
    id: 'strawCloak',
    name: '旧蓑衣',
    def: 8,
    maxHp: 30,
    maxMp: 0,
    color: '#a28a5c',
    icon: 'M9 6l7-2 7 2 2 8-4 10H11L7 14l2-8zm3 6h8v2h-8v-2z',
    plate: '/props/ui/armor-straw.png',
    hint: '老周货担里常带着的雨具',
    desc: '山行用的旧蓑衣。草茎重新编过，雨点落在上面会自己滑下去，边角还带着旧泥。',
  },
  padded: {
    id: 'padded',
    name: '半山居旧棉袄',
    def: 12,
    maxHp: 44,
    maxMp: 8,
    color: '#8f7c68',
    icon: 'M9 5l5 3h4l5-3 3 6-3 3v9H9v-9L6 11l3-6z',
    plate: '/props/ui/armor-padded.png',
    hint: '在灶边烘过很多年的旧袄',
    desc: '夹层里絮着薄棉，袖口被灶火熏出一圈旧色。上身比粗布暖，也更经得住山风。',
  },
  leather: {
    id: 'leather',
    name: '山行皮甲',
    def: 18,
    maxHp: 60,
    maxMp: 0,
    color: '#7b5a40',
    icon: 'M10 6l6 2 6-2 3 5-3 4v9H10v-9L7 11l3-5zm3 10h6v2h-6v-2z',
    plate: '/props/ui/armor-leather.png',
    hint: '山道上行脚人常穿的皮甲',
    desc: '旧牛皮硝过一遍，肩头磨得发软。挡得住山里的荆棘和爪牙，不算精良，却结实。',
  },
  daoRobe: {
    id: 'daoRobe',
    name: '天都观旧道袍',
    def: 24,
    maxHp: 74,
    maxMp: 25,
    color: '#8a9799',
    icon: 'M12 4l4 3 4-3 4 5-4 3v12H12V12L8 9l4-5zm2 13h4v2h-4v-2z',
    plate: '/props/ui/armor-dao.png',
    hint: '观里旧库压了多年的道袍',
    desc: '天都观旧道袍，颜色洗到发青。袖口有旧香灰味，走起路来下摆很轻，不碍山路。',
  },
  cityMail: {
    id: 'cityMail',
    name: '来城旧甲',
    def: 34,
    maxHp: 110,
    maxMp: 0,
    color: '#6f7478',
    icon: 'M10 5l6 3 6-3 3 6-3 3v9H10v-9L7 11l3-6zm0 11h12v2H10v-2z',
    plate: '/props/ui/armor-mail.png',
    hint: '门底街旧铺里翻出的锈甲',
    desc: '来城旧甲，铁片薄而不脆。胸口有一道旧凹痕，擦干净了仍能穿。',
  },
  bloodVest: {
    id: 'bloodVest',
    name: '血海玄纹护心',
    def: 46,
    maxHp: 150,
    maxMp: 20,
    color: '#7a4a58',
    icon: 'M10 5l6 3 6-3 3 5-3 4v11H10V14l-3-4 3-5zm3 10h6v3h-6v-3z',
    plate: '/props/ui/armor-blood.png',
    hint: '血海边缘旧护心镜',
    desc: '血海边缘旧战场捡到的护心镜，背面刻着早已磨平的玄纹。不发光，也不带邪性。',
  },
};

export const ARMOR_ORDER = ['cloth', 'strawCloak', 'padded', 'leather', 'daoRobe', 'cityMail', 'bloodVest'];

/**
 * 配饰：只给很小的数值/便利，支线纪念性质为主；不是神器，不改主线规则。
 * 可实现的字段：
 *  - maxHp / maxMp / atk / def：直接加算到 liveStats
 *  - healBoost：恢复类药品效果百分比加成（0.1 = +10%）
 *  - slowResist：苔缠/雾缠枝的迟滞时间减免（0.2 = -20%）
 *  - fogBoost：驱雾散/松脂/磷粉的清雾持续时间加成（0.1 = +10%）
 */
export const ACCESSORIES = {
  zhouKnot: {
    id: 'zhouKnot',
    name: '老周的平安结',
    color: '#c4a574',
    icon: 'M10 8h12v4H10V8zm-2 5h16v3H8v-3zm3 4h10v7H11v-7z',
    plate: '/props/ui/acc-knot.png',
    hint: '老周用红绳编的小结',
    desc: '帮老周找回盐和灯油后，他用红绳顺手编的一个小平安结。戴在腕上，图个平安。最大生命 +10。',
    maxHp: 10,
  },
  asangKit: {
    id: 'asangKit',
    name: '阿桑的旧针线包',
    color: '#8a7a68',
    icon: 'M9 6h14v20H9V6zm3 5h8v2h-8v-2zm0 4h8v2h-8v-2z',
    plate: '/props/ui/acc-kit.png',
    hint: '缝补摊上用了很多年的布包',
    desc: '帮阿桑把补好的小鞋送到后，她另给你备的一份随身针线小包。挂在腰侧佩戴，换药包扎更顶用。恢复类药品效果 +10%。',
    healBoost: 0.1,
  },
  xiaomanSpool: {
    id: 'xiaomanSpool',
    name: '纸鸢线轴',
    color: '#b89a6a',
    icon: 'M16 6a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 5v10M11 16h10',
    plate: '/props/ui/acc-spool.png',
    hint: '小满塞给青芜的旧线轴',
    desc: '陪小满把纸鸢放飞（又落回来）后，留下的旧线轴。挂在腰侧佩戴很轻，走山路时脚步稳一点。减速状态时间 -20%。',
    slowResist: 0.2,
  },
  oldDreamLamp: {
    id: 'oldDreamLamp',
    name: '旧梦灯',
    color: '#e0c08a',
    icon: 'M12 5h8l2 5H10l2-5zm-3 7h14l2 12H7l2-12zm5 4v4h4v-4h-4z',
    plate: '/props/ui/acc-lamp.png',
    hint: '天都观侧门灯座换下的小旧灯',
    desc: '天都观东侧门旧灯座上换下的一盏小灯。帮清和把侧门灯点亮后，这盏旧灯留给了你。灯芯剪得很小，只在雾里让人心里亮一点。驱雾类物品持续时间 +10%。',
    fogBoost: 0.1,
  },
  xuanyiLeaf: {
    id: 'xuanyiLeaf',
    name: '井边旧叶书签',
    color: '#8a9a78',
    icon: 'M8 24c8-2 14-8 16-16-8 1-14 6-16 16zm3-4l9-8',
    plate: '/props/ui/acc-leaf.png',
    hint: '玄一送的井边旧叶',
    desc: '从观后古井边捡的旧叶，夹在旧纸里压平了。帮玄一拾净井边湿叶后，他送你这片叶子记年。最大法力 +10。',
    maxMp: 10,
  },
};

export const ACCESSORY_ORDER = ['zhouKnot', 'asangKit', 'xiaomanSpool', 'oldDreamLamp', 'xuanyiLeaf'];

/**
 * 临时战斗增益药：喝下后按秒计时，同类不叠加（已有同类药力时不能续喝）。
 * stat 由 combatStore 解释：atk/def 为乘算百分比，maxHp 为临时最大生命百分比，mpRegen 为回复速度百分比。
 */
export const BUFF_ITEMS = {
  atkPowder: {
    id: 'atkPowder',
    name: '烈骨散',
    stat: 'atk',
    amount: 0.15,
    duration: 45,
    color: '#d0744a',
    icon: 'M13 3h6v4h-1l1 3.2c2.4 1.2 4 3.6 4 6.3 0 4-3.1 7.5-7 7.5s-7-3.5-7-7.5c0-2.7 1.6-5.1 4-6.3L14 6h-1V2z',
    plate: '/props/ui/buff-powder.png',
    hint: '骨缝里发热的烈性药散',
    desc: '服下 45 秒内攻击 +15%。同类药力不叠加；死亡或换图后失效。',
  },
  defOintment: {
    id: 'defOintment',
    name: '厚土膏',
    stat: 'def',
    amount: 0.2,
    duration: 45,
    color: '#a48a5a',
    icon: 'M10 8h12v4H10V8zm-2 5h16v5H8v-5zm4 6h8v5h-8v-5z',
    plate: '/props/ui/buff-ointment.png',
    hint: '抹在肩背上的土黄色药膏',
    desc: '服下 45 秒内防御 +20%。同类药力不叠加；死亡或换图后失效。',
  },
  giantSoup: {
    id: 'giantSoup',
    name: '壮魂汤',
    stat: 'maxHp',
    amount: 0.15,
    duration: 60,
    color: '#b86a5a',
    icon: 'M7 14h18c0 6-4 9-9 9s-9-3-9-9zm2-5h14l-2 5H11l-2-5z',
    plate: '/props/ui/buff-soup.png',
    hint: '热腾腾的壮魂老汤',
    desc: '服下 60 秒内最大生命 +15%，并回复少量气血。同类药力不叠加；失效后气血回到原上限。',
  },
  focusIncense: {
    id: 'focusIncense',
    name: '凝神香',
    stat: 'mpRegen',
    amount: 0.5,
    duration: 60,
    color: '#8a9ab8',
    icon: 'M12 4h8v4h-4v16h-4V8h-4V4h4zm-2 10h12v2H10v-2z',
    plate: '/props/ui/buff-incense.png',
    hint: '观中抄经时点的旧香',
    desc: '服下 60 秒内法力自然回复速度 +50%。同类药力不叠加；死亡或换图后失效。',
  },
  cleansePowder: {
    id: 'cleansePowder',
    name: '清苔散',
    stat: 'cleanse',
    amount: 0,
    duration: 6,
    color: '#8fd6b8',
    icon: 'M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z',
    plate: '/props/ui/buff-powder.png',
    hint: '苦艾与薄荷配的解缠散',
    desc: '服下立即驱散苔缠、雾缠造成的迟滞减速，并在 6 秒内防止再次被缠住。同类药力不叠加；死亡后失效。',
  },
  swiftPowder: {
    id: 'swiftPowder',
    name: '神行散',
    stat: 'speed',
    amount: 0.2,
    duration: 45,
    color: '#7fd4ff',
    icon: 'M4 18l7-12 2 5h7l-8 9-2-5H4z',
    plate: '/props/ui/buff-powder.png',
    hint: '一抹清凉的风燥药粉',
    desc: '服下 45 秒内移动速度提升 20%。跑图赶路、追怪脱身都好用。同类药力不叠加；死亡或换图后失效。',
  },
};

export const BUFF_ORDER = ['atkPowder', 'defOintment', 'giantSoup', 'focusIncense', 'cleansePowder', 'swiftPowder'];

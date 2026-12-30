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
 * 配饰：支线纪念小物与主线/宝箱/低概率掉落的实战配饰；单槽佩戴，不改主线规则。
 * 已生效字段：
 *  - maxHp / maxMp / atk / def：直接加算到 liveStats
 *  - critChance：玩家暴击率直接加成（0.05 = +5% 暴击率，叠加进 playerCritRateBonus）
 *  - lifesteal：攻击实际造成伤害的吸血比例（0.02 = 吸血 2%，按缺口回血）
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
    hint: '阿桑另缝的一只轻便针线囊',
    desc: '阿桑送你的那份针线包你收在行囊里，她又怕路上不够，另找布头给你缝了一只更轻的小针线囊挂在腰上。换药包扎更顶用，恢复药效果 +10%。',
    healBoost: 0.1,
  },
  xiaomanSpool: {
    id: 'xiaomanSpool',
    name: '纸鸢线轴',
    color: '#b89a6a',
    icon: 'M16 6a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 5v10M11 16h10',
    plate: '/props/ui/acc-spool.png',
    hint: '小满塞给你留作念想的旧线轴',
    desc: '陪小满把纸鸢放飞后，小满把磨光了的旧线轴塞进你手里：「你先替我收着，下回再来帮我放。」线轴挂腰上很轻，走路稳当。减速状态时间 -20%。',
    slowResist: 0.2,
  },
  oldDreamLamp: {
    id: 'oldDreamLamp',
    name: '旧梦灯',
    color: '#e0c08a',
    icon: 'M12 5h8l2 5H10l2-5zm-3 7h14l2 12H7l2-12zm5 4v4h4v-4h-4z',
    plate: '/props/ui/acc-lamp.png',
    hint: '清和剪下灯芯做的小灯结',
    desc: '清和从东侧旧侧门灯龛的旧灯芯里剪下的一小截灯芯，用火漆封成小灯形状送你留念。灯还留在门龛里替后来人照着路，这枚小小的旧梦灯由他亲手交给你。',
    fogBoost: 0.1,
  },
  xuanyiLeaf: {
    id: 'xuanyiLeaf',
    name: '井边旧叶书签',
    color: '#8a9a78',
    icon: 'M8 24c8-2 14-8 16-16-8 1-14 6-16 16zm3-4l9-8',
    plate: '/props/ui/acc-leaf.png',
    hint: '玄一送的井边旧叶',
    desc: '在观后祖井帮玄一拾净湿叶后，他从簸箕里拣出压得最平的一片旧叶送你夹书页、记个念想。最大法力 +10。',
    maxMp: 10,
  },

  /* —— 实战向配饰（主线里程碑 / 2~3% 怪物低概率掉落 / 各章隐蔽角落专属宝箱可得；liveStats 合并 atk/def/maxHp/maxMp/critChance/lifesteal 等） —— */
  pineAmulet: {
    id: 'pineAmulet',
    name: '松纹护身坠',
    color: '#8fc98f',
    glow: '#b6f0b4',
    icon: 'M12 3l6 5-2 12H8L6 8l6-5zm0 5a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
    plate: '/props/ui/acc-pineAmulet.png',
    hint: '松木削的小坠，红绳里缠着干松针',
    desc: '松木削成的护身小坠，红绳里缠着一缕干松针。戴在身上出招更沉，心里也稳一些。攻击 +8，最大生命 +28。',
    atk: 8,
    maxHp: 28,
  },
  windIronToken: {
    id: 'windIronToken',
    name: '听风铁令',
    color: '#b9c7d4',
    glow: '#d8ecff',
    icon: 'M8 3h8v18l-4-3-4 3V3zm3 4h2v8h-2V7z',
    plate: '/props/ui/acc-windIronToken.png',
    hint: '半块冷铁旧令，边缘刻着风纹',
    desc: '听风台崖边古松下镇风的旧铁令，牌面阳刻“听风”二字，下刻山形纹，左上角留着一点暗金山印。请山台落金印那日它沾了山印余温，贴身带着，心口那道裂口往里灌的冷风能压下去几分。攻击 +14，防御 +4，最大生命 +30。',
    atk: 14,
    def: 4,
    maxHp: 30,
  },
  nightTwinBell: {
    id: 'nightTwinBell',
    name: '夜市双铃',
    color: '#e8c47c',
    glow: '#ffe2a1',
    icon: 'M12 3c-4 0-6 3-6 8H4v3h16v-3h-2c0-5-2-8-6-8zm-2 13h4a2 2 0 0 1-4 0z',
    plate: '/props/ui/acc-nightTwinBell.png',
    hint: '岁街货箱夹缝里摸出的一对黄铜小铃',
    desc: '夜市旧街深处留下来的一对黄铜小铃，系在一处不吵，只在运气时轻轻震一下，引人把药力咽得更透。攻击 +12，最大法力 +20，恢复药效果 +12%。',
    atk: 12,
    maxMp: 20,
    healBoost: 0.12,
  },
  guardCopperPendant: {
    id: 'guardCopperPendant',
    name: '镇岳铜佩',
    color: '#d4b06a',
    glow: '#f6d58a',
    icon: 'M12 2l8 4v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6l8-4z',
    plate: '/props/ui/acc-guardCopperPendant.png',
    hint: '外院东墙根旧箱里压着的方孔古铜佩',
    desc: '观里留下来的旧铜佩，正面刻山岳纹，边角被香火熏得发亮。压在衣襟里，扛打也提气。攻击 +20，防御 +7，最大生命 +36。',
    atk: 20,
    def: 7,
    maxHp: 36,
  },
  wardenIronSeal: {
    id: 'wardenIronSeal',
    name: '镇门将令',
    color: '#e0a060',
    glow: '#ffc384',
    icon: 'M7 2h10v4h3v14H4V6h3V2zm3 5h4v2h-4V7zm0 4h4v2h-4v-2z',
    plate: '/props/ui/acc-wardenIronSeal.png',
    hint: '柴棚木箱夹缝里寻回的古铜将令',
    desc: '来城门旧镇将留下的令符，沉铁打的，挂在腰间沉甸甸压手，出刀更狠，换药也更顶事。攻击 +28，防御 +10，最大生命 +48，恢复药效果 +10%。',
    atk: 28,
    def: 10,
    maxHp: 48,
    healBoost: 0.1,
  },
  bloodSoulPendant: {
    id: 'bloodSoulPendant',
    name: '血纹镇魂坠',
    color: '#e05868',
    glow: '#ff8b98',
    icon: 'M12 2c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z',
    plate: '/props/ui/acc-bloodSoulPendant.png',
    hint: '血海西侧乱石断柱间拾得的血纹石坠',
    desc: '暗红血纹石磨成的坠子，贴着皮肤微温，能把血海边上那点慌乱硬生生压下去。攻击 +36，防御 +13，最大生命 +64，最大法力 +20，吸血 2%，暴击率 +5%。',
    atk: 36,
    def: 13,
    maxHp: 64,
    maxMp: 20,
    lifesteal: 0.02,
    critChance: 0.05,
  },
};

export const ACCESSORY_ORDER = [
  'zhouKnot', 'asangKit', 'xiaomanSpool', 'oldDreamLamp', 'xuanyiLeaf',
  'pineAmulet', 'windIronToken', 'nightTwinBell', 'guardCopperPendant', 'wardenIronSeal', 'bloodSoulPendant',
];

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
    desc: '服下立即驱散苔缠、雾缠造成的迟滞减速并解掉瘴毒中毒，在 6 秒内防止再次被缠住。同类药力不叠加；死亡后失效。',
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

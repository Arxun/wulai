/**
 * 第十程持久化键白名单（见 docs/story/《武来·请山》第十章·四结局.md 附录「专节 H：第十章实装执行兜底规则与终版 CH10_* 旗标总表」及其「H.2 附」代码核对注记）。
 * 单独成文件供 chapter1.js（首屏包）与 chapter10.js（懒加载包）共用，避免互相循环 import。
 * 注意：chapter1.js 不在初始 chapter 上预写这些键（缺省不写），只在存档快照/恢复时按此白名单读写，
 * 确保未进入第十章的存档对象上绝不出现 CH10_* 键（保护第九章「禁写 CH10_*」测试）。
 */
export const CH10_STR_KEYS = [
  'CH10_ending_key',
  'CH10_ending_phase',
  'CH10_checkpoint_id',
];

export const CH10_BOOL_KEYS = [
  'CH10_common_opening',
  'CH10_ending_complete',
  'CH10_ending1_luchen_guard',
  'CH10_ending1_qingwu_gone',
  'CH10_ending1_wanning_back',
  'CH10_ending1_old_pact_continues',
  'CH10_ending1_complete',
  'CH10_ending2_qingwu_refused',
  'CH10_ending2_qingwu_mortal',
  'CH10_ending2_luchen_broken',
  'CH10_ending2_oldpact_broken',
  'CH10_ending2_wanshu_free',
  'CH10_ending2_return_started',
  'CH10_ending2_wanning_back',
  'CH10_ending2_soul_half_lost',
  'CH10_ending2_complete',
  'CH10_ending3_gate_opened',
  'CH10_ending3_mojie_used',
  'CH10_ending3_chaos',
  'CH10_ending3_wanshu_trapped',
  'CH10_ending3_wanning_temporary',
  'CH10_ending3_qingwu_fails',
  'CH10_ending3_deceived',
  'CH10_ending3_wanning_memory',
  'CH10_ending3_complete',
  'CH10_ending4_qingwu_returned',
  'CH10_ending4_qingwu_mortal',
  'CH10_ending4_no_thunder',
  'CH10_ending4_old_pact_ended',
  'CH10_ending4_souls_peace',
  'CH10_ending4_wanning_back',
  'CH10_ending4_xiaowu_stays',
  'CH10_ending4_price_paid',
  'CH10_ending4_sisters_reunited',
  'CH10_ending4_wanning_xiaowu_love',
  'CH10_ending4_epilogue_done',
  'CH10_ending4_complete',
];

export const CH10_NUM_KEYS = [
  'CH10_ending4_phase',
];

export const CH10_ALL_KEYS = [...CH10_STR_KEYS, ...CH10_BOOL_KEYS, ...CH10_NUM_KEYS];

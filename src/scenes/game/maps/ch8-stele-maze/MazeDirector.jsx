import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { urlParam } from '../../../../lib/hooks/useUrlParams';
import { gainXp, grantArmor, grantBuffItem, grantPermanentItem, grantWeapon } from '../../stores/combatStore';
import { getMonsterPack } from '../../monsters/pack';
import { loadCh8Module } from '../../story/ch8Bridge';
import { giveRelic, hasRelic } from '../../story/relics';
import { CHESTS, RUBBINGS, MONOLITH, POINTS, walkSdf } from './layout';
import { addBloodCores } from './bloodGates';
import { terrainHeight } from './heightfield';
import { pushMonsterOutOfWalls } from './obstacles';
import { edgeOver } from './heightfield';

/**
 * 浅滩骨道·残碑滩迷宫剧情与支线导演：
 * - 4 处秘藏石函（永久成长药 + 高阶武器/护心 + 大额经验；Boss 宝箱需先击倒残碑血魔）；
 * - 3 块古碑拓印收集支线，集齐到无字镇魂碑解锁秘藏（mazeSecretDone 在结局四银针拆线处回响）；
 * - 每帧对迷宫鬼怪做碑墙 OBB 推挤与深水防入，保证怪不穿墙、不站深水。
 */
export default function MazeDirector() {
  const drill = urlParam.bool('drill');
  const modRef = useRef(null);
  const tickAcc = useRef(0);

  useEffect(() => {
    let alive = true;
    loadCh8Module().then((mod) => {
      if (!alive) return;
      modRef.current = mod;

      const openChest = (chestId) => {
        const st = mod.getCh8();
        const opened = st.mazeChests || {};
        if (opened[chestId]) {
          // 旧档兼容：若这只石函早已开过但还没拿到《霜岚双诀》，补翻夹层补上秘籍
          if (chestId === 'mazeChestB' && !hasRelic('skillShuang')) {
            giveRelic('skillShuang');
            mod.ch8Toast('在石函夹层里摸到一卷《霜岚双诀》 · 已习得术法「霜岚·双刃」（5）', 4.5);
            return true;
          }
          mod.ch8Subtitle('', '石函已经空了，只剩内衬上一道暗红的旧痕。', 3.2);
          return true;
        }
        const chest = CHESTS.find((c) => c.id === chestId);
        if (chest?.bossGuarded) {
          const pack = getMonsterPack();
          const bossObj = pack.find((m) => m.kind === 'steleBloodFiend');
          if (bossObj && bossObj.dead && !mod.getCh8().mazeBossDefeated) {
            mod.patchCh8({ mazeBossDefeated: true });
          }
          const bossAlive = !mod.getCh8().mazeBossDefeated && (bossObj ? !bossObj.dead : true);
          if (bossAlive) {
            mod.ch8Subtitle('青芜', '那只血魔还守在碑座前！你先去别处练手或绕开它，别硬挨它的爪子！', 4.4);
            mod.ch8Toast('先击败「残碑血魔」再开镇魂石函', 3.5);
            return true;
          }
        }

        let lines = [];
        const patch = { mazeChests: { ...opened, [chestId]: true } };
        mod.ch8Toast('【开启秘藏石函】', 2.8);

        if (chestId === 'mazeChestA') {
          const hadStorm = chestHasWeapon('storm');
          if (!mod.getCh8().chestARewardGiven) {
            if (!hadStorm) {
              grantWeapon('storm');
            } else {
              gainXp(2800);
            }
            grantPermanentItem('bodyDew', 1);
            gainXp(1400);
            patch.chestARewardGiven = true;
          }
          mod.ch8Toast(hadStorm ? '【秘藏石函】获得 淬骨露 ×1 与丰厚修为' : '【秘藏石函】获得 雷纹刀、淬骨露 ×1 与修为', 4.2);
          lines = [
            mod.ch8Line('narr', '石函里没有邪物，只有前人用油布裹好的一小瓶淬骨露。油布底下还压着一柄连鞘的厚背刀——抽出半截，刃上刻满细密的雷纹，在暗红光里走着一层青白电光。'),
            mod.ch8Line('narr', hadStorm
              ? '瓶身上贴着褪色的签：「留给后来还肯往碑滩深处走的人。」那柄雷纹刀与你随身兵刃同出一炉，出鞘便化作一股温厚劲力，顺着掌心尽数没入四肢百骸。'
              : '小武将那柄雷纹刀连鞘负在背上，又把淬骨露收进药囊。瓶身上贴着褪色的签：「留给后来还肯往碑滩深处走的人。」', [{ type: 'key', text: '留给后来还肯往碑滩深处走的人' }]),
          ];
        } else if (chestId === 'mazeChestB') {
          grantPermanentItem('edgeSand', 1);
          grantBuffItem('giantSoup', 1);
          gainXp(1500);
          const gotBook = giveRelic('skillShuang');
          mod.ch8Toast(gotBook
            ? '【秘藏石函】获得 砺锋砂 ×1、壮魂汤，参悟《霜岚双诀》'
            : '【秘藏石函】获得 砺锋砂 ×1、壮魂汤 与修为', 4.5);
          lines = [
            mod.ch8Line('narr', gotBook
              ? '一匣磨剑的砺锋旧砂，一壶封好的壮魂老汤。匣子最底下还压着一卷薄绢，展开来，是两套交错的运剑路子。'
              : '一匣磨剑的砺锋旧砂，一壶封好的壮魂老汤。砂粒在暗红光里泛着冷铁色。'),
            mod.ch8Line('narr', gotBook
              ? '薄绢末款写着《霜岚双诀》四字。小武照着上头交错的剑路缓缓推了一遍，两套剑式已随呼吸沉进心底。'
              : '小武把砺锋砂与壮魂汤仔细收进背囊。前人磨剑剩下的这点心意，到了他手里正好使得上。'),
          ];
        } else if (chestId === 'mazeChestC') {
          grantPermanentItem('guardPowder', 1);
          grantPermanentItem('spiritDew', 1);
          gainXp(1300);
          mod.ch8Toast('【秘藏石函】获得 固元散 ×1、澄神露 ×1', 4.0);
          lines = [
            mod.ch8Line('narr', '两小包封得极严实的药散，纸包外写着「固本」「澄神」四个小字。拆开一线封口，一股清苦药香冲散了四周的潮腥气。'),
            mod.ch8Line('narr', '小武把两包药散收进随身药囊——前人用命留下的这点药，总比外头买的实在。'),
          ];
        } else if (chestId === 'mazeChestBoss') {
          const hadVest = combatHasArmor('bloodVest');
          grantPermanentItem('edgeSand', 1);
          grantPermanentItem('bodyDew', 1);
          grantPermanentItem('guardPowder', 1);
          if (!hadVest) grantArmor('bloodVest');
          else gainXp(3000);
          gainXp(3200);
          mod.ch8Toast(hadVest
            ? '【镇魂秘藏】获得 砺锋砂、淬骨露、固元散 各 ×1 与丰厚修为'
            : '【镇魂秘藏】获得 血海玄纹护心 与三份固本奇药', 4.8);
          lines = [
            mod.ch8Line('narr', '镇魂碑下压着最大的一只石函。残碑血魔倒下后，附在函盖上的暗红潮气终于散了。'),
            mod.ch8Line('narr', hadVest
              ? '函里整整齐齐码着砺锋砂、淬骨露、固元散三份固本奇药；原先垫底的护心早已被人取走，只留一层暗红玄纹，碰上去便化作一股暖流归入气海。'
              : '函里整整齐齐码着砺锋砂、淬骨露、固元散三份固本奇药；最底下垫着一枚刻着玄纹的暗红护心，入手沉实，护住心脉正合适——正是血海玄纹护心。'),
          ];
        }

        mod.patchCh8(patch);
        if (mod.getCh8().mazeChests && Object.keys(mod.getCh8().mazeChests).length >= 4) {
          mod.patchCh8({ CH08_maze_all_chests: true });
        }
        mod.playCh8Dialog(lines);
        return true;
      };

      const handler = {
        spots() {
          const list = [];
          const st = mod.getCh8();
          const opened = st.mazeChests || {};
          const rubs = st.rubbings || {};
          for (const c of CHESTS) {
            list.push({
              id: c.id,
              label: opened[c.id] ? '开启过的空石函' : (c.bossGuarded ? '镇魂秘藏石函' : '开启秘藏石函'),
              x: c.x, z: c.z, reach: 3.2, priority: 1,
            });
          }
          for (const r of RUBBINGS) {
            list.push({
              id: r.id,
              label: rubs[r.id] ? `${r.label}（已拓印）` : `拓印：${r.label}`,
              x: r.x, z: r.z, reach: 3.2, priority: 1,
            });
          }
          list.push({
            id: 'mazeMonolith',
            label: st.mazeSecretDone ? '无字镇魂碑' : '无字镇魂碑（可献拓印）',
            x: POINTS.monolith.x, z: POINTS.monolith.z, reach: 3.4,
          });
          void terrainHeight;
          return list;
        },
        interact(id) {
          if (id.startsWith('mazeChest')) return openChest(id);
          const rub = RUBBINGS.find((r) => r.id === id);
          if (rub) {
            const st = mod.getCh8();
            const rubs = st.rubbings || {};
            if (!rubs[id]) {
              const nextRubs = { ...rubs, [id]: true };
              mod.patchCh8({ rubbings: nextRubs });
              gainXp(450);
              const count = Object.values(nextRubs).filter(Boolean).length;
              mod.ch8Toast(`残碑拓印 ${count} / 3`, 3.4);
              mod.playCh8Dialog([
                mod.ch8Line('narr', '你把随身带来的粗纸按在碑面上，用炭条一点点擦过。被血海泡掉名字的地方，纸面上竟慢慢浮出几行旧刻。'),
                mod.ch8Line('narr', count >= 3 ? '三张拓纸都齐了。回中心广场那座无字镇魂碑下试试，看能不能拼出碑下的暗槽。' : `这是第 ${count} 张拓印。碑林深处还散落着同样的古碑。`),
              ]);
            } else {
              mod.ch8Subtitle('', '这块碑上的旧刻已经拓下来了。', 3.0);
            }
            return true;
          }
          if (id === 'mazeMonolith') {
            const st = mod.getCh8();
            const rubs = st.rubbings || {};
            const count = Object.values(rubs).filter(Boolean).length;
            if (st.mazeSecretDone) {
              mod.playCh8Dialog([
                mod.ch8Line('narr', '无字碑下的暗槽已经打开过了，里面只剩几张湿透的旧拓纸。'),
                mod.ch8Line('narr', '碑底最后一行小字是：「路不在门上，在人肯替别人留一条回来的时候。」'),
              ]);
              return true;
            }
            if (count >= 3) {
              const hadEmber = chestHasWeapon('ember');
              grantPermanentItem('spiritDew', 1);
              grantWeaponSafe('ember');
              gainXp(2600);
              mod.patchCh8({ mazeSecretDone: true });
              mod.ch8Toast(hadEmber
                ? '【无字碑秘藏开启】获得 澄神露 ×1 与丰厚修为'
                : '【无字碑秘藏开启】获得 澄神露 ×1、赤焰矛 与修为', 4.5);
              mod.playCh8Dialog([
                mod.ch8Line('narr', '三张拓纸拼在一起，碑面那些被水泡掉的字竟对上了半边。无字碑底部传来一声很轻的石头涩响，一道暗槽缓缓开了。'),
                mod.ch8Line('narr', hadEmber
                  ? '暗槽里封着一瓶澄神露，底下横着一杆通体赤纹的长矛。矛尖烧着一层不熄的暗火，遇上你的掌心山印，便化作一道灼热火流归入气海。'
                  : '暗槽里封着一瓶澄神露，底下还横着一杆通体赤纹的长矛——矛尖烧着一层不熄的暗火，热浪扑面，正是碑刻上画的那杆赤焰矛。', [{ type: 'key', text: '赤焰矛' }]),
                mod.ch8Line('narr', '暗槽最里侧的石头上，还刻着一行小字：「若有一日你从血海领不回她，别拆门——替她留一条自己回来的路。」', [{ type: 'key', text: '替她留一条自己回来的路' }]),
                mod.ch8Line('xiaowu', '……不拆门，替她留一条回来的路。这碑要后人记住的，不是怎么把门砸开，是怎么把人领回来。'),
              ]);
              return true;
            }
            mod.playCh8Dialog([
              mod.ch8Line('narr', '碑身光得反常——不是被磨平的，是被人把字一点点凿去了。碑脚有一圈浅浅的暗槽，像要嵌进三张拓纸。'),
              mod.ch8Line('xiaowu', '这碑不是镇人的，是记事用的。碑林里还立着几块一样的古碑，把上头的旧刻拓下来，兴许能拼出它原本记的话。'),
            ]);
            return true;
          }
          return false;
        },
        tick(dt) {
          // 每 0.1s 对迷宫鬼怪做一次碑墙 OBB 推挤与深水防入（10Hz 足够防穿墙且极省性能）
          tickAcc.current += dt;
          if (tickAcc.current < 0.08) return;
          tickAcc.current = 0;
          const pack = getMonsterPack();
          for (const m of pack) {
            if (m.kind === 'steleBloodFiend' && m.dead && !mod.getCh8().mazeBossDefeated) {
              mod.patchCh8({ mazeBossDefeated: true });
            }
            if (m.dead && !m._bloodCoreGiven) {
              m._bloodCoreGiven = true;
              const nCore = m.kind === 'steleBloodFiend' ? 3 : 1; // 鬼怪凝 1 枚潮核，残碑血魔凝 3 枚
              const totalCores = addBloodCores(nCore);
              mod.ch8Toast(`猎杀邪祟凝出【血纹潮核】×${nCore}（现有 ${totalCores} 枚，可嵌入血纹碑门开暗室）`, 3.4);
            }
            if (m.dead) continue;
            const r = pushMonsterOutOfWalls(m.x, m.z, m.kind === 'steleBloodFiend' ? 1.0 : 0.58);
            m.x = r.x;
            m.z = r.z;
            if (walkSdf(m.x, m.z) > -0.2) {
              m.x = m.homeX;
              m.z = m.homeZ;
            }
            m.y = terrainHeight(m.x, m.z);
          }
          void edgeOver;
        },
        enter({ drill: isDrill }) {
          if (!mod.getCh8().mazeEnteredToast) {
            mod.patchCh8({ mazeEnteredToast: true });
            if (isDrill) {
              mod.ch8Toast('支线秘境「浅滩骨道·残碑滩」：找 4 个秘藏石函与 3 块拓印古碑；深处镇魂碑旁有残碑血魔 Boss', 6.5);
            } else {
              mod.ch8Banner('残碑骨道 · 支线秘境', 4.0);
              mod.ch8Subtitle('', '石巷窄得只够两个人并排。碑上的名字都被潮水泡没了，可巷子深处还有剑刃碰石的声音。', 6.0);
            }
          }
        },
      };

      mod.registerCh8MapHandler('ch8-stele-maze', handler);
      mod.enterCh8Scene({ drill, mapId: 'ch8-stele-maze' });
    });
    return () => {
      alive = false;
      modRef.current = null;
      loadCh8Module().then((mod) => mod.unregisterCh8MapHandler('ch8-stele-maze')).catch(() => {});
    };
  }, [drill]);

  useFrame((_, dt) => {
    if (modRef.current) modRef.current.tickCh8Director(Math.min(dt, 0.1), { mapId: 'ch8-stele-maze', drill });
  });

  return null;
}

// 小工具：查装备/武器当前持有（不依赖额外 store 接口）
import { combat } from '../../stores/combatStore';
function chestHasWeapon(id) { return Boolean(combat.owned?.[id]); }
function combatHasArmor(id) { return Boolean(combat.ownedArmor?.[id]); }
function grantWeaponSafe(id) {
  if (!chestHasWeapon(id)) grantWeapon(id);
  else gainXp(2000);
}

import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { urlParam } from '../../../../lib/hooks/useUrlParams';
import { gainXp } from '../../stores/combatStore';
import { loadCh8Module } from '../../story/ch8Bridge';
import { playStoryFade } from '../../story/storyFade';
import { QINGWU_FALL, POINTS } from './layout';
import { terrainHeight } from './heightfield';

/**
 * 门隙裂口·坠落石台（ch8-fall）剧情导演：
 * - 注册本图热点与剧情 handler 到 chapter8 路由表；
 * - 首次正式进图（非 drill）播放坠落开场对白（旗标在播放前写入，跳过不丢）；
 * - 两侧残台阅读点首次给经验，鼓励探索打怪支路。
 */
export default function FallDirector() {
  const drill = urlParam.bool('drill');

  useEffect(() => {
    let alive = true;
    loadCh8Module().then((mod) => {
      if (!alive) return;
      const handler = {
        spots() {
          const st = mod.getCh8();
          const list = [
            { id: 'fallRift', label: '门隙裂口', x: POINTS.riftRim.x, z: POINTS.riftRim.z, reach: 3.4 },
            { id: 'fallQingwu', label: '青芜', x: QINGWU_FALL.x, z: QINGWU_FALL.z, reach: 3.4 },
            { id: 'fallWestStele', label: '残碑（断柱台）', x: -26.8, z: -6.2, reach: 3.8, priority: 1 },
            { id: 'fallEastStele', label: '残碑（东栈道台）', x: 27.8, z: -4.2, reach: 3.8, priority: 1 },
          ];
          void st;
          void terrainHeight;
          return list;
        },
        interact(id) {
          if (id === 'fallRift') {
            mod.playCh8Dialog([
              mod.ch8Line('narr', '裂口底下翻着暗红色的潮光，冷灰的雾从上面压下来。晚宁就是从这道缝跌下去的。'),
              mod.ch8Line('wanshu', '它不立刻杀人。它吃记性。先忘名字，再忘脸……再忘回家的路。', null, '很高的门楼上，她的声音隔着石壁飘下来'),
              mod.ch8Line('xiaowu', '我下去找她。'),
            ]);
            return true;
          }
          if (id === 'fallQingwu') {
            mod.playCh8Dialog([
              mod.ch8Line('qingwu', '石头我按住了，不会再往下掉。晚宁被潮卷下去的时候，我还摔在外头没爬起来，帮不上你们……'),
              mod.ch8Line('qingwu', '补山只能稳住山岩。她的魂我看不见，也捞不上来。你下石阶的时候踩稳，别碰下面的红水！'),
              mod.ch8Line('qingwu', '我按住这块裂口撑开外侧石台，绕到下面石脊的高台上去接你。'),
            ]);
            return true;
          }
          if (id === 'fallWestStele' || id === 'fallEastStele') {
            const key = id === 'fallWestStele' ? 'fallSteleWest' : 'fallSteleEast';
            const first = !mod.getCh8()[key];
            if (first) {
              mod.patchCh8({ [key]: true });
              gainXp(320);
            }
            mod.playCh8Dialog([
              mod.ch8Line('narr', '残碑上的字被潮气泡散了大半，只剩一句还认得出：「……守灯人过此阶，不得回望第三眼。」'),
              mod.ch8Line('narr', first ? '碑座下还刻着几行前人运气撑石的心法残句，你照着默运一遍，只觉胸口气机顺畅了几分。' : '碑上的字再读一遍，还是那半句。'),
            ]);
            return true;
          }
          return false;
        },
        tick() {
          // 纯对白触发为主，无每帧额外计时器
        },
        enter({ drill: isDrill }) {
          if (!mod.getCh8().CH08_entered_bloodsea) {
            // 开场即落旗标（跳过不丢）
            mod.patchCh8({
              CH08_entered_bloodsea: true,
              CH08_wanning_fell: true,
              CH08_qingwu_holds_crack: true,
            });
            if (!isDrill) {
              playStoryFade('bloodsea', '', 1.4);
              import('../../story/chapter1').then(({ chapter }) => {
                const fromLive = !!chapter.picked?.ch7FallLiveDone;
                const lines = fromLive
                  ? [
                      mod.ch8Line('narr', '顺着晚姝以血压开的旧门阶一路冲下来，脚下的石板还在发颤。前面裂口里的暗红潮光比在上面看时更沉，冷风里裹着一股泡烂纸页的腥气。'),
                      mod.ch8Line('narr', '裂口深处的暗潮里，隐约传来晚宁一声极轻的呛咳，像人还没有醒过来。'),
                      mod.ch8Line('qingwu', '石头我按住了，不会再往下掉……晚宁被潮卷下去的时候，我还摔在外头没爬起来。你下石阶的时候踩稳，千万别碰下面的红水！'),
                      mod.ch8Line('wanshu', '小武……它不立刻杀人，它吃记性。先忘名字，再忘脸……我挣不开这条锁链，你们快把她带回来！', null, '很高的门楼上方，晚姝被金色锚链锁在石栏旁，声音隔着石壁飘下来'),
                      mod.ch8Line('qingwu', '我按住这块裂口撑开外侧石台，从另一侧绕到下面石脊的高台上去接你！'),
                    ]
                  : [
                      mod.ch8Line('narr', '风停了。没有别的声音，只有门缝里突然涌出来的潮声。'),
                      mod.ch8Line('wanning', '青芜——！'),
                      mod.ch8Line('narr', '晚宁推开青芜，自己脚下的湿石板裂开了。你扑过去，指尖只抓到一片湿冷的衣角——她坠进了门隙。'),
                      mod.ch8Line('qingwu', '别下去！你下去也一样！'),
                      mod.ch8Line('wanshu', '它不立刻杀人。它吃记性。', null, '门楼上方，晚姝被金色锚链锁在石栏旁，声音隔着石壁飘下来'),
                      mod.ch8Line('qingwu', '……我把裂口的石头按住，旧门阶露出来了。你顺石阶下到血海边缘去找她，我在下面石台撑住你脚下。'),
                    ];
                mod.playCh8Dialog(lines, () => {
                  mod.ch8Toast('沿旧石阶下山，北口石门通往「血海浅滩」', 5.0);
                });
              });
            }
          } else if (isDrill && !mod.getCh8().fallDrillToastShown) {
            mod.patchCh8({ fallDrillToastShown: true });
            mod.ch8Toast('门隙裂口坠落台：主路下山进血海；两侧残台有鬼怪可刷级、残碑可读', 5.5);
          }
        },
      };
      modRef.current = mod;
      mod.registerCh8MapHandler('ch8-fall', handler);
      mod.enterCh8Scene({ drill, mapId: 'ch8-fall' });
    });
    return () => {
      alive = false;
      modRef.current = null;
      loadCh8Module().then((mod) => mod.unregisterCh8MapHandler('ch8-fall')).catch(() => {});
    };
  }, [drill]);

  const modRef = useRef(null);
  useFrame((_, dt) => {
    if (modRef.current) modRef.current.tickCh8Director(Math.min(dt, 0.1), { mapId: 'ch8-fall', drill });
  });

  return null;
}

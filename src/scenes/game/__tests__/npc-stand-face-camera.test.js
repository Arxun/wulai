import fs from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('场景 NPC 立牌统一绕 Y 轴面朝镜头（与主线 Stand 一致，不露侧纸片）', () => {
  it('第5章立牌与新增场景NPC立牌均按 camera.position 计算 faceYaw，不再用固定 standYaw 写死朝向', () => {
    const ch5 = fs.readFileSync('src/scenes/game/maps/kit/Ch5NpcStands.jsx', 'utf8');
    const extra = fs.readFileSync('src/scenes/game/maps/kit/WorldExtraNpcStands.jsx', 'utf8');

    for (const [name, src] of [['Ch5NpcStands', ch5], ['WorldExtraNpcStands', extra]]) {
      expect(src, name).toContain('Math.atan2(camPos.x - p.x, camPos.z - p.z)');
      expect(src, name).toContain('camera.position');
      expect(src, name).not.toContain('rotation.set(0, p.yaw, 0)');
      // 立牌仍保持竖直（只绕 Y 轴旋转，x/z 旋转分量为 0）且不浮空
      expect(src, name).toContain('rotation.set(0, faceYaw, 0)');
    }
    // 主线参照组件本身就是这个公式
    const mainStand = fs.readFileSync('src/scenes/game/story/Stand.jsx', 'utf8');
    expect(mainStand).toContain('Math.atan2(camera.position.x - _v.x, camera.position.z - _v.z)');
  });
});

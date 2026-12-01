import { describe, expect, it } from 'vitest';
import { CLUTTER, clutterLayout, deskRect } from './clutter';
import { lampPose } from './lamp';
import type { CaseBox } from './view/glassCase';
import { BOARD_LIP_TOTAL } from './view/glassCase';

const box: CaseBox = { x0: -34, x1: 34, y0: 0, y1: 36, z0: -34, z1: 34 };

describe('机の上の小物の置き方', () => {
  const lamp = lampPose(box);
  const items = clutterLayout(box, lamp.scale, lamp.base);

  it('全種類を置き、毎回同じ置き方になる', () => {
    expect(items.map((i) => i.id).sort()).toEqual(CLUTTER.map((c) => c.id).sort());
    expect(clutterLayout(box, lamp.scale, lamp.base)).toEqual(items);
  });

  it('ケース（底板）・ランプの台・ほかの小物と重ならず、机の上に収まる', () => {
    const d = deskRect(box);
    const r = (id: string) => CLUTTER.find((c) => c.id === id)!.radius * lamp.scale;
    for (const a of items) {
      const ra = r(a.id);
      // 机の上
      expect(a.x - ra).toBeGreaterThanOrEqual(d.x0);
      expect(a.x + ra).toBeLessThanOrEqual(d.x1);
      expect(a.z - ra).toBeGreaterThanOrEqual(d.z0);
      expect(a.z + ra).toBeLessThanOrEqual(d.z1);
      // ケースの外（底板のはみ出しも含む）
      const L = BOARD_LIP_TOTAL;
      const inside = a.x + ra > box.x0 - L && a.x - ra < box.x1 + L && a.z + ra > box.z0 - L && a.z - ra < box.z1 + L;
      expect(inside).toBe(false);
      // ランプの台
      expect(Math.hypot(a.x - lamp.base.x, a.z - lamp.base.z)).toBeGreaterThan(ra + 0.12 * lamp.scale);
      for (const b of items) if (b !== a) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThanOrEqual(ra + r(b.id));
    }
  });

  it('乱雑に：向きはばらばらで、ケースのまわりに散らばる', () => {
    expect(new Set(items.map((i) => Math.round(i.yaw * 10))).size).toBeGreaterThan(4);
    const sides = new Set(items.map((i) => (i.x < box.x0 ? 'L' : i.x > box.x1 ? 'R' : '') + (i.z < box.z0 ? 'B' : i.z > box.z1 ? 'F' : '')));
    expect(sides.size).toBeGreaterThanOrEqual(3);
  });
});

import { describe, expect, it } from 'vitest';
import { rasterize } from './thumbRaster';

/** z の位置に、x・y が -1〜1 の四角（色 c）を置いた形 */
function quads(list: { z: number; c: [number, number, number] }[]) {
  const position: number[] = [], normal: number[] = [], color: number[] = [], index: number[] = [];
  for (const q of list) {
    const b = position.length / 3;
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { position.push(x, y, q.z); normal.push(0, 0, 1); color.push(...q.c); }
    index.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  return { position: new Float32Array(position), normal: new Float32Array(normal), color: new Float32Array(color), index: new Uint32Array(index) };
}
const center = (img: { data: Uint8ClampedArray; size: number }) => { const i = ((img.size >> 1) * img.size + (img.size >> 1)) * 4; return [...img.data.slice(i, i + 4)]; };
const RED: [number, number, number] = [1, 0, 0], BLUE: [number, number, number] = [0, 0, 1];

describe('建物の見本の絵（奥行きを画素ごとに比べて描く）', () => {
  it('手前の面が、描く順に関係なく見える', () => {
    // 正面（+Z の側）から見る。手前は z=1 の青
    for (const list of [[{ z: 1, c: BLUE }, { z: -1, c: RED }], [{ z: -1, c: RED }, { z: 1, c: BLUE }]]) {
      const [r, , b, a] = center(rasterize(quads(list), { size: 16, yaw: 0, pitch: 0 }));
      expect(a).toBe(255);
      expect(b).toBeGreaterThan(r);
    }
  });
  it('裏から見れば、奥だった面が手前', () => {
    const [r, , b] = center(rasterize(quads([{ z: 1, c: BLUE }, { z: -1, c: RED }]), { size: 16, yaw: Math.PI, pitch: 0 }));
    expect(r).toBeGreaterThan(b);
  });
  it('形の無い所は透明', () => {
    const img = rasterize(quads([{ z: 0, c: RED }]), { size: 16, yaw: Math.PI / 4, pitch: 0.5 });
    expect(img.data[3]).toBe(0);
  });
});

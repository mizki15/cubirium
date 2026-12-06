import { describe, expect, it } from 'vitest';
import { Mesh, type Material } from 'three/webgpu';
import { FRAME, START_PLOT, plotRect } from '../../world/plots';
import { BOARD_THICK, caseBox, GlassCase, panelFade } from './glassCase';

describe('ガラスのケースの大きさ', () => {
  it('開いた区画を少し余白をとって囲み、側面の上端はいちばん高い地面と建物より上', () => {
    const heights = new Int16Array(FRAME * FRAME);
    const r = plotRect(START_PLOT);
    heights[r.x0 + 5 + (r.z0 + 5) * FRAME] = 30;
    const b = caseBox(1 << START_PLOT, heights, 0);
    expect(b.x0).toBeLessThan(r.x0 - FRAME / 2);
    expect(b.x1).toBeGreaterThan(r.x1 - FRAME / 2);
    expect(b.z1 - b.z0).toBeCloseTo(b.x1 - b.x0);
    expect(b.y0).toBeLessThanOrEqual(0);
    expect(b.y1).toBeGreaterThanOrEqual(30 + 16);
    expect(caseBox(1 << START_PLOT, heights, 60).y1).toBeGreaterThanOrEqual(66); // 高い建物
  });

  it('四方のガラスと底板を置き、上を覆う板は作らない', () => {
    const view = new GlassCase();
    const box = { x0: -32, x1: 32, y0: 0, y1: 40, z0: -32, z1: 32 };
    view.set(box);
    const pieces = view.group.children.filter((o): o is Mesh => o instanceof Mesh);
    const walls = pieces.filter((m) => (m.material as Material).transparent);
    expect(pieces).toHaveLength(5);
    expect(walls).toHaveLength(4);
    for (const wall of walls) {
      wall.geometry.computeBoundingBox();
      expect(wall.geometry.boundingBox!.max.y).toBeCloseTo(box.y1);
      expect(wall.geometry.boundingBox!.min.y).toBeCloseTo(box.y0 + 0.04);
    }
    const board = pieces.find((m) => !walls.includes(m))!;
    board.geometry.computeBoundingBox();
    expect(board.geometry.boundingBox!.max.y).toBeCloseTo(box.y0);
    expect(board.geometry.boundingBox!.min.y).toBeCloseTo(box.y0 - BOARD_THICK);
  });

  it('となりの区画を開くと、その分広がる', () => {
    const heights = new Int16Array(FRAME * FRAME);
    const a = caseBox(1 << START_PLOT, heights, 0), b = caseBox((1 << START_PLOT) | (1 << (START_PLOT + 1)), heights, 0);
    expect(b.x1 - b.x0).toBeCloseTo(a.x1 - a.x0 + 64);
    expect(b.z1 - b.z0).toBeCloseTo(a.z1 - a.z0);
  });

  it('カメラの方を向いたガラスの板はすべて透明。奥の板だけ艶を残す', () => {
    expect(panelFade(1)).toBe(0); // まっすぐこちらを向いた板
    expect(panelFade(0.2)).toBe(0); // 少しでもこちらを向いていれば透明
    expect(panelFade(-0.2)).toBe(1); // 奥の板
    expect(panelFade(-1)).toBe(1);
    // 板の面より少しでもカメラ側なら透明（板にとても寄って、真ん中から横にずれた所から見ても）
    expect(panelFade(0.001)).toBe(0);
    expect(panelFade(0)).toBe(0);
    expect(panelFade(-0.05)).toBeGreaterThan(0); // 奥側で真横に近い板は、切り替わりの途中（ちらつかないよう、なめらかに）
    expect(panelFade(-0.05)).toBeLessThan(1);
  });
});


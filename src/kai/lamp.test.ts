import { describe, expect, it } from 'vitest';
import { DEFAULT_BULB, LAMP_KEY, lampFlicker, lampPose, lampWanted, loadLampMode } from './lamp';
import { deskRect } from './clutter';
import { BOARD_THICK, type CaseBox } from './view/glassCase';

const memStore = (v: string | null) => ({ getItem: () => v }) as unknown as Storage;

describe('デスクランプの点け消し', () => {
  it('設定は端末に保存した値を読む。無いか壊れていれば自動', () => {
    expect(LAMP_KEY).toBe('kai:lamp');
    expect(loadLampMode(memStore('on'))).toBe('on');
    expect(loadLampMode(memStore('off'))).toBe('off');
    expect(loadLampMode(memStore(null))).toBe('auto');
    expect(loadLampMode(memStore('toString'))).toBe('auto');
  });

  it('常に点ける・消すは、時刻によらない', () => {
    expect(lampWanted('on', 0, false)).toBe(true);
    expect(lampWanted('off', 1, true)).toBe(false);
  });

  it('自動は夜に点き、昼に消える。明け方・夕方の境目ではそのまま（ちらつかない）', () => {
    expect(lampWanted('auto', 1, false)).toBe(true);
    expect(lampWanted('auto', 0, true)).toBe(false);
    expect(lampWanted('auto', 0.5, false)).toBe(false);
    expect(lampWanted('auto', 0.5, true)).toBe(true);
  });

  it('点けた時は少しまたたいてから落ち着く', () => {
    expect(lampFlicker(-1)).toBe(0);
    const early = [0.02, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3].map(lampFlicker);
    expect(Math.min(...early)).toBeLessThan(0.5); // 途中で一度暗くなる
    expect(Math.max(...early)).toBeGreaterThan(0.8);
    expect(lampFlicker(1)).toBe(1);
    expect(lampFlicker(100)).toBe(1);
  });
});

describe('デスクランプの置き場所', () => {
  const box = (w: number, h: number): CaseBox => ({ x0: -w / 2, x1: w / 2, y0: -2, y1: h, z0: -w / 2, z1: w / 2 });

  for (const [w, h] of [[80, 50], [400, 90]] as const) {
    it(`ケース（幅 ${w}）の外の机の上に立ち、笠はケースより上から箱庭の全体を照らす`, () => {
      const b = box(w, h), p = lampPose(b);
      expect(p.base.x).toBeLessThan(b.x0);
      expect(p.base.z).toBeLessThan(b.z0);
      expect(p.base.y).toBeCloseTo(-BOARD_THICK);
      expect(p.head.y).toBeGreaterThan(b.y1);
      // 光の円すいが、地面の高さのケースの四隅を含む
      const dir = norm(sub(p.target, p.head));
      for (const x of [b.x0, b.x1]) for (const z of [b.z0, b.z1]) {
        const c = norm(sub({ x, y: 0, z }, p.head));
        expect(Math.acos(dot(dir, c))).toBeLessThan(p.angle);
      }
      expect(p.angle).toBeLessThan(Math.PI / 2);
    });
  }

  it('ケースが広がると、ランプも大きく高くなる', () => {
    expect(lampPose(box(400, 90)).head.y).toBeGreaterThan(lampPose(box(80, 50)).head.y);
    expect(lampPose(box(400, 90)).scale).toBeGreaterThan(lampPose(box(80, 50)).scale);
  });
});

type V = { x: number; y: number; z: number };
const sub = (a: V, b: V): V => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot = (a: V, b: V) => a.x * b.x + a.y * b.y + a.z * b.z;
const norm = (a: V): V => { const l = Math.hypot(a.x, a.y, a.z); return { x: a.x / l, y: a.y / l, z: a.z / l }; };

describe('デスクランプを動かす', () => {
  const box = (w: number, h: number): CaseBox => ({ x0: -w / 2, x1: w / 2, y0: -2, y1: h, z0: -w / 2, z1: w / 2 });
  it('机の上の選んだ所に置き、いつも箱庭の真ん中を向く', () => {
    const b = box(128, 40);
    const p = lampPose(b, DEFAULT_BULB, { x: 120, z: 30 });
    expect(p.base.x).toBeCloseTo(120);
    expect(p.base.z).toBeCloseTo(30);
    // 腕（模型の +Z）の向きが、真ん中へ
    expect(Math.sin(p.yaw)).toBeCloseTo(-120 / Math.hypot(120, 30), 5);
    expect(Math.cos(p.yaw)).toBeCloseTo(-30 / Math.hypot(120, 30), 5);
    // 光は真ん中を照らす
    expect(p.target.x).toBeCloseTo(0);
    expect(p.target.z).toBeCloseTo(0);
  });
  it('ケースに重なる所なら、いちばん近いケースの外へ押し出す', () => {
    const b = box(128, 40);
    const p = lampPose(b, DEFAULT_BULB, { x: 60, z: 10 });
    expect(p.base.x).toBeGreaterThan(64);
    expect(p.base.z).toBeCloseTo(10);
  });
  it('机の外には出ない', () => {
    const b = box(128, 40);
    const d = deskRect(b);
    const p = lampPose(b, DEFAULT_BULB, { x: 9999, z: -9999 });
    expect(p.base.x).toBeLessThanOrEqual(d.x1);
    expect(p.base.z).toBeGreaterThanOrEqual(d.z0);
  });
});

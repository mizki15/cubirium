import { describe, expect, it } from 'vitest';
import { cropRect, photoName, ASPECTS } from './photo';

describe('写真の切り抜き', () => {
  it('「画面」の比率なら全体', () => {
    expect(cropRect(1600, 900, null)).toEqual({ x: 0, y: 0, w: 1600, h: 900 });
  });
  it('横長の画面で 1:1 なら、真ん中の正方形', () => {
    expect(cropRect(1600, 900, 1)).toEqual({ x: 350, y: 0, w: 900, h: 900 });
  });
  it('横長の画面で 9:16 なら、高さいっぱいの縦長', () => {
    const r = cropRect(1600, 900, 9 / 16);
    expect(r.h).toBe(900);
    expect(r.w).toBe(506);
    expect(r.x).toBe(547);
  });
  it('縦長の画面で 16:9 なら、幅いっぱい', () => {
    const r = cropRect(800, 1200, 16 / 9);
    expect(r).toEqual({ x: 0, y: 375, w: 800, h: 450 });
  });
  it('比率の選択肢は「画面」から始まる', () => {
    expect(ASPECTS[0].ratio).toBeNull();
  });
});

describe('写真のファイル名', () => {
  it('Cubirium と日時', () => {
    expect(photoName(new Date(2026, 11, 2, 9, 5, 7))).toBe('Cubirium-20261202-090507.png');
  });
});

import { describe, expect, it } from 'vitest';
import { nixieDigits } from './nixie';

describe('ニキシー管時計の数字', () => {
  it('時刻を 4 けた（時 2 けた・分 2 けた）にする', () => {
    expect(nixieDigits(7.5)).toBe('0730');
    expect(nixieDigits(23.99)).toBe('2359');
    expect(nixieDigits(0)).toBe('0000');
    expect(nixieDigits(12.25)).toBe('1215');
  });
});

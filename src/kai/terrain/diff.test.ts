import { describe, expect, it } from 'vitest';
import { changedChunks } from './diff';
import { CHUNK } from '../../world/mesher';

describe('変わった区画', () => {
  const N = CHUNK * 3, H = 4;
  const chunks: [number, number][] = [[0, 0], [1, 0], [2, 0], [1, 1]];
  it('前が無ければ全部。同じなら無し。変えた区画（と、ふちが接する区画）だけ', () => {
    const a = new Uint8Array(N * N * H);
    expect(changedChunks(null, a, N, H, chunks).size).toBe(4);
    const b = a.slice();
    expect(changedChunks(a, b, N, H, chunks).size).toBe(0);
    b[2 * N * N + 10 * N + CHUNK + 10] = 1; // (1,0) の中ほど
    expect([...changedChunks(a, b, N, H, chunks)]).toEqual(['1,0']);
    const c = a.slice();
    c[CHUNK - 1] = 1; // (0,0) の右端：(1,0) のとなりの列でもある
    expect([...changedChunks(a, c, N, H, chunks)].sort()).toEqual(['0,0', '1,0']);
  });
});

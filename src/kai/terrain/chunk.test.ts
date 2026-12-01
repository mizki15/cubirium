import { describe, expect, it } from 'vitest';
import { CHUNK } from '../../world/mesher';
import { buildKaiChunk } from './chunk';

describe('改の地形のメッシュ', () => {
  it('いちばん下（高さ 0）の下向きの面も作る（島を下から見て、すき間から空が見えない）', () => {
    const N = CHUNK, H = 4;
    const voxels = new Uint8Array(N * N * H);
    for (let z = 10; z < 12; z++) for (let x = 10; x < 12; x++) for (let y = 0; y < 2; y++) voxels[x + z * N + y * N * N] = 2; // 土
    const c = buildKaiChunk(voxels, N, H, 0, 0, 1);
    const n = c.terrain.normal, p = c.terrain.position;
    let down = 0;
    for (let i = 0; i < n.length; i += 3) if (n[i + 1] < -0.5 && Math.abs(p[i + 1]) < 1e-6) down++;
    expect(down).toBeGreaterThanOrEqual(4); // 底の四角形（頂点 4 つ以上）
  });
});

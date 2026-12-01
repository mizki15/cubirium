/**
 * 改の地形のチャンクのメッシュ。今の版の world/mesher.ts の buildChunk と同じだが、
 * いちばん下（高さ 0）の下向きの面も作る。今の版はカメラが島の下へ回らないので省いているが、
 * 改ではカメラを下へ回せるので、省くと島の底のすき間から空が透けて見える（光が漏れているように見える）
 */
import { CHUNK, buildMesh, transformMesh } from '../../world/mesher';

export function buildKaiChunk(voxels: Uint8Array, N: number, H: number, cx: number, cz: number, waterLevel: number) {
  const x0 = cx * CHUNK, z0 = cz * CHUNK;
  const cw = Math.min(CHUNK, N - x0), cd = Math.min(CHUNK, N - z0);
  const sx = cw + 2, sz = cd + 2;
  const data = new Uint8Array(sx * H * sz);
  for (let y = 0; y < H; y++) for (let z = 0; z < sz; z++) for (let x = 0; x < sx; x++) {
    const wx = x0 + x - 1, wz = z0 + z - 1;
    data[x + z * sx + y * sx * sz] = wx < 0 || wz < 0 || wx >= N || wz >= N ? 0 : voxels[wx + wz * N + y * N * N];
  }
  const grid = { sx, sy: H, sz, data };
  const core = { x0: 1, x1: sx - 1, z0: 1, z1: sz - 1 };
  const terrain = transformMesh(buildMesh(grid, { core }), 1, x0 - 1, 0, z0 - 1);
  const water = transformMesh(buildMesh(grid, { water: true, waterLevel, skipBottom: true, core }), 1, x0 - 1, 0, z0 - 1);
  return { cx, cz, terrain, water };
}

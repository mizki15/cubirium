/**
 * 前の作り直しから変わった区画（チャンク）を探す。となりの 1 列も見る（面の出る・出ないが変わるので）
 */
import { CHUNK } from '../../world/mesher';

export function changedChunks(prev: Uint8Array | null, now: Uint8Array, N: number, H: number, chunks: readonly [number, number][]): Set<string> {
  const out = new Set<string>();
  for (const [cx, cz] of chunks) {
    const key = `${cx},${cz}`;
    if (!prev || prev.length !== now.length) { out.add(key); continue; }
    const x0 = Math.max(0, cx * CHUNK - 1), x1 = Math.min(N, (cx + 1) * CHUNK + 1);
    const z0 = Math.max(0, cz * CHUNK - 1), z1 = Math.min(N, (cz + 1) * CHUNK + 1);
    let diff = false;
    for (let y = 0; y < H && !diff; y++) for (let z = z0; z < z1 && !diff; z++) {
      const row = y * N * N + z * N;
      for (let x = x0; x < x1; x++) if (prev[row + x] !== now[row + x]) { diff = true; break; }
    }
    if (diff) out.add(key);
  }
  return out;
}

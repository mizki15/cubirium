/**
 * 建物の見本の絵（コレクション・AI の案）。三角形を画素ごとに奥行きで比べて描く（Z バッファ）。
 * 今の版の絵（src/ui/thumb.ts）は三角形ごとに奥から塗るので、大きな面と小さな部品が重なる所で、
 * 見えないはずの面が見えたり、部品が壁を突き抜けて見えたりしていた。
 * 大きめに描いて縮め、縁をなめらかにする。正射影で、斜め上から見下ろす
 */

export interface RasterMesh {
  position: ArrayLike<number>;
  normal: ArrayLike<number>;
  color: ArrayLike<number>;
  index: ArrayLike<number>;
}

export interface RasterOpts {
  /** 絵の大きさ（画素） */
  size: number;
  /** 見る向き：y 軸まわりの角度（0 なら +Z の側から）と、見下ろす角度（ラジアン） */
  yaw: number;
  pitch: number;
  /** 何倍で描いてから縮めるか */
  ss?: number;
  /** 絵の中で形が占める割合 */
  fill?: number;
}

/** 線形の色（0〜1）を sRGB の 0〜255 に */
const toSrgb = (v: number) => 255 * Math.min(1, Math.max(0, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));

export function rasterize(m: RasterMesh, { size, yaw, pitch, ss = 3, fill = 0.88 }: RasterOpts): { size: number; data: Uint8ClampedArray } {
  // 見る向き D（形から目への向き）と、画面の右 R・上 U
  const cp = Math.cos(pitch), sp = Math.sin(pitch), cy = Math.cos(yaw), sy = Math.sin(yaw);
  const D = [sy * cp, sp, cy * cp];
  const R = [cy, 0, -sy];
  const U = [D[1] * R[2] - D[2] * R[1], D[2] * R[0] - D[0] * R[2], D[0] * R[1] - D[1] * R[0]];
  // 光：目の側の、左上から
  const L0 = [D[0] * 0.55 + U[0] * 0.75 - R[0] * 0.35, D[1] * 0.55 + U[1] * 0.75 - R[1] * 0.35, D[2] * 0.55 + U[2] * 0.75 - R[2] * 0.35];
  const ll = Math.hypot(L0[0], L0[1], L0[2]);
  const L = L0.map((v) => v / ll);

  const p = m.position, nv = p.length / 3;
  const sx = new Float32Array(nv), syv = new Float32Array(nv), dz = new Float32Array(nv);
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < nv; i++) {
    const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2];
    const a = x * R[0] + y * R[1] + z * R[2];
    const b = -(x * U[0] + y * U[1] + z * U[2]);
    sx[i] = a; syv[i] = b;
    dz[i] = -(x * D[0] + y * D[1] + z * D[2]); // 小さいほど手前
    if (a < minX) minX = a; if (a > maxX) maxX = a; if (b < minY) minY = b; if (b > maxY) maxY = b;
  }
  const W = size * ss;
  const span = Math.max(maxX - minX, maxY - minY, 1e-6);
  const k = (W * fill) / span;
  const ox = W / 2 - ((minX + maxX) / 2) * k, oy = W / 2 - ((minY + maxY) / 2) * k;
  for (let i = 0; i < nv; i++) { sx[i] = ox + sx[i] * k; syv[i] = oy + syv[i] * k; }

  const zbuf = new Float32Array(W * W).fill(Infinity);
  const rgb = new Float32Array(W * W * 3);
  const idx = m.index, n = m.normal, c = m.color;
  for (let t = 0; t + 2 < idx.length; t += 3) {
    const i0 = idx[t], i1 = idx[t + 1], i2 = idx[t + 2];
    const x0 = sx[i0], y0 = syv[i0], x1 = sx[i1], y1 = syv[i1], x2 = sx[i2], y2 = syv[i2];
    const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
    if (Math.abs(area) < 1e-9) continue;
    // 面の明るさ（面の向きは頂点の法線の平均。裏向きの面も、明るさは表と同じに）
    const nx = n[i0 * 3] + n[i1 * 3] + n[i2 * 3], ny = n[i0 * 3 + 1] + n[i1 * 3 + 1] + n[i2 * 3 + 1], nz = n[i0 * 3 + 2] + n[i1 * 3 + 2] + n[i2 * 3 + 2];
    const nl = Math.hypot(nx, ny, nz) || 1;
    const lit = 0.5 + 0.5 * Math.max(0, (nx * L[0] + ny * L[1] + nz * L[2]) / nl);
    const cr = c[i0 * 3] * lit, cg = c[i0 * 3 + 1] * lit, cb = c[i0 * 3 + 2] * lit;
    const xa = Math.max(0, Math.floor(Math.min(x0, x1, x2))), xb = Math.min(W - 1, Math.ceil(Math.max(x0, x1, x2)));
    const ya = Math.max(0, Math.floor(Math.min(y0, y1, y2))), yb = Math.min(W - 1, Math.ceil(Math.max(y0, y1, y2)));
    const inv = 1 / area, z0 = dz[i0], z1 = dz[i1], z2 = dz[i2];
    for (let py = ya; py <= yb; py++) {
      const qy = py + 0.5;
      for (let px = xa; px <= xb; px++) {
        const qx = px + 0.5;
        const w0 = ((x1 - qx) * (y2 - qy) - (x2 - qx) * (y1 - qy)) * inv;
        const w1 = ((x2 - qx) * (y0 - qy) - (x0 - qx) * (y2 - qy)) * inv;
        const w2 = 1 - w0 - w1;
        if (w0 < -1e-4 || w1 < -1e-4 || w2 < -1e-4) continue;
        const z = w0 * z0 + w1 * z1 + w2 * z2;
        const o = py * W + px;
        if (z >= zbuf[o]) continue;
        zbuf[o] = z;
        rgb[o * 3] = cr; rgb[o * 3 + 1] = cg; rgb[o * 3 + 2] = cb;
      }
    }
  }

  // 縮める（ss × ss の画素の平均。形の無い画素は透明として数える）
  const out = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, cnt = 0;
      for (let j = 0; j < ss; j++) {
        for (let i = 0; i < ss; i++) {
          const o = (y * ss + j) * W + x * ss + i;
          if (zbuf[o] === Infinity) continue;
          r += rgb[o * 3]; g += rgb[o * 3 + 1]; b += rgb[o * 3 + 2]; cnt++;
        }
      }
      const q = (y * size + x) * 4;
      if (!cnt) continue;
      out[q] = toSrgb(r / cnt); out[q + 1] = toSrgb(g / cnt); out[q + 2] = toSrgb(b / cnt);
      out[q + 3] = Math.round((255 * cnt) / (ss * ss));
    }
  }
  return { size, data: out };
}

const cache = new Map<string, string>();

/** 絵（data URL）。同じ key は覚えておいて使い回す */
export function rasterThumb(key: string, mesh: () => RasterMesh, o: RasterOpts): string {
  const hit = cache.get(key);
  if (hit) return hit;
  const img = rasterize(mesh(), o);
  const cv = document.createElement('canvas');
  cv.width = cv.height = img.size;
  const ctx = cv.getContext('2d')!;
  ctx.putImageData(new ImageData(img.data as Uint8ClampedArray<ArrayBuffer>, img.size, img.size), 0, 0);
  const url = cv.toDataURL();
  cache.set(key, url);
  return url;
}

/**
 * 部屋の HDRI（Poly Haven の Artist Workshop、CC0。public/hdri/CREDITS.txt）。
 * .hdr（1.7 MB）は重いので、色（ガンマ 1/2.2）を *_rgb.webp に、明るさの倍率を *_m.webp（劣化しない形式）に詰めて約 134 KB にしてある。
 * 読み込んだら元の明るさ（linear = (rgb/255)^2.2 × (m/255) × HDRI_RANGE）に戻し、半精度の浮動小数のテクスチャにする。
 * 倍率を透明度に入れないのは、ブラウザで画素を読む時に透明度の小さい所の色の精度が落ちるため
 */
import * as THREE from 'three/webgpu';

export const HDRI_RANGE = 64;
const BASE = `${import.meta.env.BASE_URL}hdri/artist_workshop`;

/** 2 枚の画素（RGBA、上の行から）から、半精度の RGBA（下の行から。テクスチャの並び）を作る */
export function decodeRgbm(rgb: Uint8ClampedArray, m: Uint8ClampedArray, w: number, h: number): Uint16Array {
  const out = new Uint16Array(w * h * 4);
  const toHalf = THREE.DataUtils.toHalfFloat;
  const lut = new Float32Array(256);
  for (let i = 0; i < 256; i++) lut[i] = (i / 255) ** 2.2;
  const one = toHalf(1);
  for (let y = 0; y < h; y++) {
    const src = y * w * 4, dst = (h - 1 - y) * w * 4;
    for (let x = 0; x < w * 4; x += 4) {
      const k = (m[src + x] / 255) * HDRI_RANGE;
      out[dst + x] = toHalf(lut[rgb[src + x]] * k);
      out[dst + x + 1] = toHalf(lut[rgb[src + x + 1]] * k);
      out[dst + x + 2] = toHalf(lut[rgb[src + x + 2]] * k);
      out[dst + x + 3] = one;
    }
  }
  return out;
}

/** 画像を読み、画素を取り出す（色の変換・あらかじめの掛け算をしない） */
async function pixels(url: string) {
  const bmp = await new THREE.ImageBitmapLoader().setOptions({ premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: 'none' }).loadAsync(url);
  const c = new OffscreenCanvas(bmp.width, bmp.height);
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(bmp, 0, 0);
  const d = g.getImageData(0, 0, bmp.width, bmp.height).data;
  bmp.close();
  return { d, w: c.width, h: c.height };
}

/** 部屋の HDRI を読み、正距円筒の浮動小数のテクスチャにする */
export async function loadRoomHdri(): Promise<THREE.DataTexture> {
  const [rgb, m] = await Promise.all([pixels(`${BASE}_rgb.webp`), pixels(`${BASE}_m.webp`)]);
  const tex = new THREE.DataTexture(decodeRgbm(rgb.d, m.d, rgb.w, rgb.h), rgb.w, rgb.h, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.LinearSRGBColorSpace;
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

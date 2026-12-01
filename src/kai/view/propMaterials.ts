/**
 * 机の上の小物の材質を、画像を使わずブラウザで計算して描く（通信量を増やさずにリアルに見せる）。
 * 模型（ローポリ・画像なし）の材質の名前を見て、ここの材質に差し替える。名前の一覧は docs/codex/desk-clutter-models.md と同じ。
 * 模様は模型の中の位置（メートル）から計算するので、どの大きさに拡大しても同じに見える。
 * 本の表紙・プラスチック・塗装・葉・紙は、模型の色（baseColor）を引き継ぐ（付箋の黄色など）
 */
import * as THREE from 'three/webgpu';
import { abs, color, cross, dFdx, dFdy, dot, float, mix, mx_noise_float, normalView, normalize, positionLocal, positionView, sign, sin, smoothstep, vec3 } from 'three/tsl';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type N = any;

export const PROP_MATERIAL_NAMES = ['ceramic', 'coffee', 'paper', 'page', 'cover', 'terracotta', 'soil', 'leaf', 'steel', 'plastic', 'glass', 'wood', 'paint', 'graphite', 'rubber'] as const;
export type PropMaterialName = (typeof PROP_MATERIAL_NAMES)[number];
/** 模型の色を引き継ぐ材質 */
const TINTED: ReadonlySet<string> = new Set(['cover', 'plastic', 'paint', 'leaf', 'paper']);

/** 材質の名前をそろえる（Blender の番号 .001・後ろの _2・大文字を除く） */
export function materialKey(name: string): string {
  return name.toLowerCase().replace(/\.\d+$/, '').replace(/_\d+$/, '');
}

/** 高さ h（ノード）の傾きから、面の向きをずらす（画面上の微分を使う凹凸。画像は要らない） */
function bump(h: N, strength: number): N {
  const p = positionView, n = normalView;
  const dpdx = dFdx(p), dpdy = dFdy(p);
  const dhdx = dFdx(h).mul(strength), dhdy = dFdy(h).mul(strength);
  const r1 = cross(dpdy, n), r2 = cross(n, dpdx);
  const det = dot(dpdx, r1);
  const grad = sign(det).mul(dhdx.mul(r1).add(dhdy.mul(r2)));
  return normalize(abs(det).mul(n).sub(grad));
}

/** 0〜1 のノイズ（模型の中の位置 p をメートルで、f は 1 メートルあたりの細かさ） */
const noise = (p: N, f: number, seed = 0): N => mx_noise_float(p.mul(f).add(seed)).mul(0.5).add(0.5);

function make(key: PropMaterialName, tint: THREE.Color | undefined): THREE.Material {
  const p: N = positionLocal;
  const phys = (o: Record<string, unknown> = {}) => new THREE.MeshPhysicalNodeMaterial({ metalness: 0, ...o });
  const t = (fallback: number): N => color(tint ?? new THREE.Color(fallback));
  switch (key) {
    case 'ceramic': {
      // 釉薬：つやの上塗り、ほんの少しのゆがみと、細かい黒い点
      const m = phys({ roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.04 });
      const speck = smoothstep(0.78, 0.82, noise(p, 900, 3));
      m.colorNode = color(0xeee7da).mul(float(1).sub(speck.mul(0.35))).mul(noise(p, 40, 1).mul(0.06).add(0.97));
      m.normalNode = bump(noise(p, 60, 7), 0.0015);
      return m;
    }
    case 'coffee': {
      const m = phys({ roughness: 0.03, clearcoat: 1, clearcoatRoughness: 0.02 });
      m.colorNode = color(0x1a0c05).mul(noise(p, 200, 2).mul(0.25).add(0.9));
      m.normalNode = bump(noise(p, 90, 4), 0.0008);
      return m;
    }
    case 'paper': {
      // 紙の繊維のざらつきと、ごく薄い色むら
      const m = phys({ roughness: 0.88 });
      const fiber = noise(p, 1400, 5);
      m.colorNode = t(0xf3efe4).mul(fiber.mul(0.05).add(0.96)).mul(noise(p, 25, 9).mul(0.04).add(0.98));
      m.normalNode = bump(fiber, 0.0004);
      return m;
    }
    case 'page': {
      // 本の小口（紙を重ねた縁）：高さの向きに細かい筋
      const m = phys({ roughness: 0.9 });
      const lines = sin(p.y.mul(2600)).mul(0.5).add(0.5);
      m.colorNode = color(0xece5d2).mul(lines.mul(0.08).add(0.92));
      m.normalNode = bump(lines, 0.0002);
      return m;
    }
    case 'cover': {
      // 布張りの表紙：細かい布目と、少しのすれ
      const m = phys({ roughness: 0.78, sheen: 0.12, sheenRoughness: 0.7, sheenColor: (tint ?? new THREE.Color(0x7a2d26)).clone().lerp(new THREE.Color(0xffffff), 0.3) });
      const weave = sin(p.x.mul(2200)).mul(sin(p.z.mul(2200))).mul(0.5).add(0.5);
      // すれ：小さく、ところどころだけ
      const wear = smoothstep(0.8, 0.92, noise(p, 70, 11));
      m.colorNode = mix(t(0x7a2d26), color(0xb8a98f), wear.mul(0.12)).mul(weave.mul(0.08).add(0.95));
      m.normalNode = bump(weave, 0.00025);
      return m;
    }
    case 'terracotta': {
      const m = phys({ roughness: 0.92 });
      const grain = noise(p, 700, 13), blot = noise(p, 30, 17);
      m.colorNode = mix(color(0xb4603a), color(0x8e4a2c), blot.mul(0.6)).mul(grain.mul(0.12).add(0.94));
      m.normalNode = bump(grain, 0.0012);
      return m;
    }
    case 'soil': {
      const m = phys({ roughness: 1 });
      const grain = noise(p, 500, 19);
      m.colorNode = color(0x3b2a1e).mul(grain.mul(0.5).add(0.7));
      m.normalNode = bump(grain, 0.003);
      return m;
    }
    case 'leaf': {
      // 多肉の葉：付け根（下）は濃く、先（上）は少し赤み。白い粉っぽさ（つやの少ない、ふわっとした照り）
      const m = phys({ roughness: 0.55, sheen: 0.8, sheenRoughness: 0.5, sheenColor: new THREE.Color(0xe8f0ec) });
      const up = smoothstep(0.02, 0.1, p.y);
      m.colorNode = mix(t(0x6f9a86).mul(0.8), mix(t(0x6f9a86), color(0xc0807a), 0.35), up).mul(noise(p, 120, 23).mul(0.1).add(0.95));
      m.normalNode = bump(noise(p, 160, 29), 0.0006);
      return m;
    }
    case 'steel': {
      // ヘアラインの磨き目（長さの向き＝x）と、ところどころの細い傷
      const m = phys({ metalness: 1, roughness: 0.22 });
      const hair = mx_noise_float(vec3(p.x.mul(8), p.y.mul(3000), p.z.mul(3000))).mul(0.5).add(0.5);
      const scratch = smoothstep(0.92, 0.97, mx_noise_float(vec3(p.x.mul(40).add(p.z.mul(25)), p.z.mul(900), 3)).mul(0.5).add(0.5));
      m.colorNode = color(0xc9ccd0).mul(hair.mul(0.06).add(0.96)).mul(scratch.mul(0.2).add(1));
      m.roughnessNode = float(0.16).add(hair.mul(0.12)).add(scratch.mul(0.15));
      return m;
    }
    case 'plastic': {
      // 樹脂：ゆず肌のような、ごく細かいうねり
      const m = phys({ roughness: 0.42, clearcoat: 0.3, clearcoatRoughness: 0.3 });
      m.colorNode = t(0x1d1d1f);
      m.normalNode = bump(noise(p, 500, 31), 0.0003);
      return m;
    }
    case 'glass':
      return new THREE.MeshPhysicalNodeMaterial({ transparent: true, opacity: 0.18, roughness: 0.04, metalness: 0, color: 0xffffff, clearcoat: 1, clearcoatRoughness: 0.02, depthWrite: false });
    case 'wood': {
      // 鉛筆の削った木：長さの向きの細い木目
      const m = phys({ roughness: 0.7 });
      const grain = mx_noise_float(vec3(p.x.mul(20), p.y.mul(1800), p.z.mul(1800))).mul(0.5).add(0.5);
      m.colorNode = color(0xd8b083).mul(grain.mul(0.2).add(0.88));
      m.normalNode = bump(grain, 0.0002);
      return m;
    }
    case 'paint': {
      const m = phys({ roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.1 });
      m.colorNode = t(0xe7b52e).mul(noise(p, 300, 37).mul(0.04).add(0.98));
      return m;
    }
    case 'graphite': {
      const m = phys({ metalness: 0.55, roughness: 0.38 });
      m.colorNode = color(0x2a2a2c);
      return m;
    }
    case 'rubber': {
      const m = phys({ roughness: 0.95 });
      const grain = noise(p, 800, 41);
      m.colorNode = color(0xe59a92).mul(grain.mul(0.08).add(0.95));
      m.normalNode = bump(grain, 0.0004);
      return m;
    }
  }
}

const cache = new Map<string, THREE.Material>();

/** 名前に合う材質（知らない名前は null：模型の材質をそのまま使う）。同じ名前と色は使い回す */
export function propMaterial(name: string, tint?: THREE.Color): THREE.Material | null {
  const key = materialKey(name);
  if (!(PROP_MATERIAL_NAMES as readonly string[]).includes(key)) return null;
  const useTint = TINTED.has(key) ? tint : undefined;
  const id = useTint ? `${key}#${useTint.getHexString()}` : key;
  let m = cache.get(id);
  if (!m) {
    m = make(key as PropMaterialName, useTint);
    m.name = key;
    cache.set(id, m);
  }
  return m;
}

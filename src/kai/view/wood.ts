/**
 * 机の木（写真のテクスチャ：Poly Haven の Wood Table 001、CC0。public/textures/CREDITS.txt）。
 * 色・粗さ・法線（凹凸）の 3 枚を、ワールドの位置から貼る（机の大きさが変わっても木目の大きさは同じ）。
 * 上の面は x・z、側面は向きに合わせて x・y か z・y で貼る。仕上げはニス（クリアコートの艶）
 */
import * as THREE from 'three/webgpu';
import { abs, float, mix, normalMap, normalWorldGeometry, positionWorld, step, texture, vec2 } from 'three/tsl';

/** テクスチャ 1 枚が覆う長さ（ブロック。1 ブロックを約 1 cm とみなし、元の写真の 1.5 m に合わせる） */
const TILE = 150;

const loader = new THREE.TextureLoader();
const load = (name: string, srgb: boolean) => {
  const t = loader.load(`${import.meta.env.BASE_URL}textures/${name}`);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  return t;
};

export function deskWoodMaterial(): THREE.MeshPhysicalNodeMaterial {
  const diff = load('wood_table_diff.webp', true), nor = load('wood_table_nor.webp', false), rough = load('wood_table_rough.webp', false);
  const m = new THREE.MeshPhysicalNodeMaterial({ metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.18 });
  const p = positionWorld.div(TILE), n = normalWorldGeometry;
  // 面の向きで貼り方を変える（上下の面は x・z、±x の面は z・y、±z の面は x・y）
  const isTop = step(0.5, abs(n.y)), isX = step(0.5, abs(n.x)).mul(float(1).sub(isTop));
  const uv = mix(mix(vec2(p.x, p.y), vec2(p.z, p.y), isX), vec2(p.x, p.z), isTop);
  m.colorNode = texture(diff, uv).rgb;
  m.roughnessNode = texture(rough, uv).r.mul(0.85);
  m.normalNode = normalMap(texture(nor, uv), vec2(0.8, 0.8));
  return m;
}

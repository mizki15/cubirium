/**
 * 模型（glb）の読み込み。public/models/models.json に載っているファイルだけを読む。
 * 載っていない模型は探しに行かない（まだ届いていない模型のたびに「見つからない」の通信をしない）。
 * 模型を置いたら、models.json の files にファイル名を足す（docs/codex の仕様書にも書いてある）
 */
import type * as THREE from 'three/webgpu';

const BASE = `${import.meta.env.BASE_URL}models/`;

/** 一覧の中身から「そのファイルがあるか」を返す関数を作る（壊れていれば何も無い扱い） */
export function parseModelList(json: unknown): (file: string) => boolean {
  const files = json && typeof json === 'object' && Array.isArray((json as { files?: unknown }).files) ? (json as { files: unknown[] }).files : [];
  const set = new Set(files.filter((f): f is string => typeof f === 'string'));
  return (file) => set.has(file);
}

let list: Promise<(file: string) => boolean> | null = null;
function modelList() {
  list ??= fetch(`${BASE}models.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null).then(parseModelList);
  return list;
}

/** 一覧に載っていれば模型を読む（載っていない・読めない時は null） */
export async function loadModel(file: string): Promise<THREE.Group | null> {
  if (!(await modelList())(file)) return null;
  try {
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
    return (await new GLTFLoader().loadAsync(BASE + file)).scene;
  } catch {
    return null;
  }
}

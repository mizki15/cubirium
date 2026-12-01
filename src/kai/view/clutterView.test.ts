import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { applyPropMaterials } from './clutterView';
import { propMaterial } from './propMaterials';

describe('読み込んだ小物の模型の材質', () => {
  it('名前の合う材質は計算で描く材質に差し替え（色は引き継ぐ）、知らない名前はそのまま', () => {
    const paper = new THREE.MeshStandardMaterial({ color: 0xf6e27a });
    paper.name = 'Paper.001';
    const other = new THREE.MeshStandardMaterial({ color: 0x123456 });
    other.name = 'sticker';
    const root = new THREE.Group();
    const a = new THREE.Mesh(new THREE.BoxGeometry(), paper), b = new THREE.Mesh(new THREE.BoxGeometry(), [other, paper]);
    root.add(a, b);
    applyPropMaterials(root);
    expect(a.material).toBe(propMaterial('paper', new THREE.Color(0xf6e27a)));
    expect((b.material as THREE.Material[])[0]).toBe(other);
    expect((b.material as THREE.Material[])[1]).toBe(a.material);
  });
});

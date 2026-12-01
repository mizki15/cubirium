/**
 * 机の上の小物の見た目。模型 public/models/desk_<id>.glb（単位はメートル・底の真ん中が原点・+Y が上）を読み、
 * 届くまでは同じ大きさの仮の形で置く。大きさはランプと同じ縮尺（模型の 1 m を scale ブロックに）
 */
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CLUTTER, clutterLayout } from '../clutter';
import { BOARD_THICK, type CaseBox } from './glassCase';

const mat = (color: number, roughness = 0.6, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });

/** 仮の形（メートル。底の真ん中が原点） */
function placeholder(id: string): THREE.Object3D {
  const g = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, ry = 0) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.rotation.y = ry;
    g.add(mesh);
  };
  switch (id) {
    case 'mug': {
      add(new THREE.CylinderGeometry(0.04, 0.038, 0.095, 20), mat(0xe9e4da, 0.35), 0, 0.0475);
      add(new THREE.TorusGeometry(0.025, 0.007, 8, 16).rotateY(Math.PI / 2), mat(0xe9e4da, 0.35), 0.045, 0.05);
      break;
    }
    case 'books': {
      [[0x6d2f2a, 0], [0x2f4b6d, 0.15], [0x3d5c3a, -0.1]].forEach(([c, r], i) => add(new THREE.BoxGeometry(0.24, 0.032, 0.17), mat(c), 0, 0.016 + i * 0.033, 0, r));
      break;
    }
    case 'notebook': add(new THREE.BoxGeometry(0.3, 0.012, 0.21), mat(0xf2efe6, 0.8), 0, 0.006); break;
    case 'pencils': {
      add(new THREE.CylinderGeometry(0.0035, 0.0035, 0.18, 6).rotateZ(Math.PI / 2), mat(0xe8b830, 0.5), 0, 0.0035, 0);
      add(new THREE.CylinderGeometry(0.0035, 0.0035, 0.17, 6).rotateZ(Math.PI / 2), mat(0x3a6e45, 0.5), 0.01, 0.0035, 0.02, 0.4);
      break;
    }
    case 'succulent': {
      add(new THREE.CylinderGeometry(0.045, 0.035, 0.06, 16), mat(0xb5653e, 0.8), 0, 0.03);
      add(new THREE.SphereGeometry(0.035, 12, 8), mat(0x6f9a6a, 0.7), 0, 0.075);
      break;
    }
    case 'sticky_notes': add(new THREE.BoxGeometry(0.076, 0.015, 0.076), mat(0xf6e27a, 0.85), 0, 0.0075); break;
    case 'scissors': {
      add(new THREE.BoxGeometry(0.1, 0.004, 0.012), mat(0xc8ccd0, 0.25, 1), 0.03, 0.002, 0.004, 0.08);
      add(new THREE.BoxGeometry(0.1, 0.004, 0.012), mat(0xc8ccd0, 0.25, 1), 0.03, 0.006, -0.004, -0.08);
      add(new THREE.TorusGeometry(0.018, 0.005, 6, 14).rotateX(Math.PI / 2), mat(0x2a2a2a, 0.5), -0.045, 0.005, 0.015);
      add(new THREE.TorusGeometry(0.018, 0.005, 6, 14).rotateX(Math.PI / 2), mat(0x2a2a2a, 0.5), -0.045, 0.005, -0.015);
      break;
    }
    case 'glasses': {
      add(new THREE.TorusGeometry(0.024, 0.0025, 6, 20).rotateX(Math.PI / 2), mat(0x222222, 0.3, 0.6), -0.03, 0.003);
      add(new THREE.TorusGeometry(0.024, 0.0025, 6, 20).rotateX(Math.PI / 2), mat(0x222222, 0.3, 0.6), 0.03, 0.003);
      add(new THREE.BoxGeometry(0.012, 0.003, 0.003), mat(0x222222, 0.3, 0.6), 0, 0.003);
      break;
    }
  }
  return g;
}

export class DeskClutter {
  readonly group = new THREE.Group();
  private items = new Map<string, THREE.Group>();
  private key = '';

  constructor() {
    this.group.name = 'deskClutter';
    for (const c of CLUTTER) {
      const holder = new THREE.Group();
      holder.name = `clutter:${c.id}`;
      this.use(holder, placeholder(c.id));
      this.items.set(c.id, holder);
      this.group.add(holder);
      void this.load(c.id, holder);
    }
  }

  private async load(id: string, holder: THREE.Group) {
    try {
      const gltf = await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/desk_${id}.glb`);
      this.use(holder, gltf.scene);
    } catch {
      // 模型がまだ無い時は仮の形のまま
    }
  }

  private use(holder: THREE.Group, root: THREE.Object3D) {
    holder.clear();
    root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.castShadow = m.receiveShadow = true; });
    holder.add(root);
  }

  /** ケースとランプに合わせて置き直す（scale：模型の 1 m のブロック数、lampBase：ランプの台） */
  fit(box: CaseBox, scale: number, lampBase: { x: number; z: number }) {
    const key = JSON.stringify([box, scale, lampBase.x, lampBase.z]);
    if (key === this.key) return;
    this.key = key;
    for (const p of clutterLayout(box, scale, lampBase)) {
      const h = this.items.get(p.id);
      if (!h) continue;
      h.position.set(p.x, -BOARD_THICK, p.z);
      h.rotation.y = p.yaw;
      h.scale.setScalar(scale);
    }
  }
}

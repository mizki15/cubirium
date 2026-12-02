/**
 * 机の上の小物の見た目。模型 public/models/desk_<id>.glb（単位はメートル・底の真ん中が原点・+Y が上）を読み、
 * 届くまでは同じ大きさの仮の形で置く。大きさはランプと同じ縮尺（模型の 1 m を scale ブロックに）。
 * 模型はローポリで画像を持たず、材質の名前で propMaterials.ts の計算で描く材質に差し替える
 */
import * as THREE from 'three/webgpu';
import { loadModel } from './models';
import { CLUTTER, clutterLayout } from '../clutter';
import { BOARD_THICK, type CaseBox } from './glassCase';
import { propMaterial } from './propMaterials';
import { NixieClock } from './nixie';

/** 計算で描く材質（名前と、引き継ぐ色） */
const mat = (name: string, tint?: number) => propMaterial(name, tint === undefined ? undefined : new THREE.Color(tint))!;

/**
 * 仮の形（メートル。底の真ん中が原点）。模型が届くまで、同じ材質の名前で置いておく（材質の見え方はこのままで確かめられる）
 */
function placeholder(id: string): THREE.Object3D {
  const g = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, ry = 0) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.rotation.y = ry;
    g.add(mesh);
    return mesh;
  };
  switch (id) {
    case 'mug': {
      add(new THREE.CylinderGeometry(0.04, 0.037, 0.095, 32, 1, true), mat('ceramic'), 0, 0.0475);
      add(new THREE.CylinderGeometry(0.035, 0.033, 0.09, 32, 1, true), mat('ceramic'), 0, 0.05).scale.set(-1, 1, 1); // 内側
      add(new THREE.CircleGeometry(0.037, 32).rotateX(-Math.PI / 2), mat('ceramic'), 0, 0.001);
      add(new THREE.CircleGeometry(0.035, 32).rotateX(-Math.PI / 2), mat('coffee'), 0, 0.08);
      add(new THREE.TorusGeometry(0.04, 0.003, 8, 32).rotateX(Math.PI / 2), mat('ceramic'), 0, 0.095); // 口のふち
      add(new THREE.TorusGeometry(0.024, 0.007, 10, 20, Math.PI * 1.25).rotateZ(-Math.PI * 0.62).rotateY(Math.PI / 2), mat('ceramic'), 0.045, 0.05);
      break;
    }
    case 'books': {
      // 本：上下の表紙の板と背の間に、紙の束（小口）が少し引っ込んで見える
      const covers = [0x6d2f2a, 0x2f4b6d, 0x3d5c3a];
      covers.forEach((c, i) => {
        const book = new THREE.Group();
        book.position.set(0, i * 0.034, 0);
        book.rotation.y = [0, 0.14, -0.09][i];
        const part = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number) => { const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, y, 0); book.add(mesh); };
        part(new THREE.BoxGeometry(0.24, 0.004, 0.17), mat('cover', c), 0, 0.002);
        part(new THREE.BoxGeometry(0.24, 0.004, 0.17), mat('cover', c), 0, 0.032);
        part(new THREE.BoxGeometry(0.006, 0.034, 0.17), mat('cover', c), -0.117, 0.017);
        part(new THREE.BoxGeometry(0.228, 0.026, 0.162), mat('page'), 0.002, 0.017);
        g.add(book);
      });
      break;
    }
    case 'notebook': {
      add(new THREE.BoxGeometry(0.15, 0.008, 0.21), mat('paper'), -0.076, 0.004, 0, 0.02);
      add(new THREE.BoxGeometry(0.15, 0.008, 0.21), mat('paper'), 0.076, 0.004, 0, -0.02);
      for (let i = 0; i < 9; i++) add(new THREE.TorusGeometry(0.006, 0.0012, 6, 12).rotateY(Math.PI / 2), mat('steel'), 0, 0.007, -0.09 + i * 0.0225);
      break;
    }
    case 'pencils': {
      [[0, 0, 0xe7b52e], [0.012, 0.025, 0x3a6e45]].forEach(([dx, dz, c], i) => {
        const ry = i ? 0.35 : 0;
        const body = new THREE.CylinderGeometry(0.0036, 0.0036, 0.15, 6).rotateZ(Math.PI / 2);
        add(body, mat('paint', c), dx, 0.0036, dz, ry);
        const tipX = (dx as number) + Math.cos(ry) * 0.09, tipZ = (dz as number) - Math.sin(ry) * 0.09;
        add(new THREE.ConeGeometry(0.0036, 0.025, 6).rotateZ(-Math.PI / 2), mat('wood'), tipX, 0.0036, tipZ, ry);
        add(new THREE.ConeGeometry(0.0012, 0.008, 6).rotateZ(-Math.PI / 2), mat('graphite'), (dx as number) + Math.cos(ry) * 0.1045, 0.0036, (dz as number) - Math.sin(ry) * 0.1045, ry);
        add(new THREE.CylinderGeometry(0.0037, 0.0037, 0.012, 8).rotateZ(Math.PI / 2), mat('rubber'), (dx as number) - Math.cos(ry) * 0.081, 0.0037, (dz as number) + Math.sin(ry) * 0.081, ry);
      });
      break;
    }
    case 'succulent': {
      add(new THREE.CylinderGeometry(0.045, 0.034, 0.065, 24), mat('terracotta'), 0, 0.0325);
      add(new THREE.CircleGeometry(0.041, 24).rotateX(-Math.PI / 2), mat('soil'), 0, 0.06);
      // ロゼット：外側から内側へ、少しずつ小さく立ち上がる葉
      for (let ring = 0; ring < 3; ring++) {
        const n = 8 - ring * 2, r = 0.028 - ring * 0.009;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + ring * 0.4;
          const leaf = add(new THREE.SphereGeometry(0.012 - ring * 0.002, 10, 6), mat('leaf'), Math.cos(a) * r, 0.068 + ring * 0.008, Math.sin(a) * r, -a);
          leaf.scale.set(1.6, 0.55, 0.9);
          leaf.rotation.z = 0.5 + ring * 0.25;
        }
      }
      break;
    }
    case 'sticky_notes': {
      add(new THREE.BoxGeometry(0.076, 0.014, 0.076), mat('paper', 0xf6e27a), 0, 0.007);
      add(new THREE.BoxGeometry(0.076, 0.0008, 0.076), mat('paper', 0xf8e98e), 0.001, 0.0146, 0.001, 0.05).rotation.x = -0.04; // めくれた 1 枚
      break;
    }
    case 'scissors': {
      add(new THREE.BoxGeometry(0.1, 0.003, 0.011), mat('steel'), 0.035, 0.0015, 0.005, 0.1);
      add(new THREE.BoxGeometry(0.1, 0.003, 0.011), mat('steel'), 0.035, 0.0045, -0.005, -0.1);
      add(new THREE.TorusGeometry(0.017, 0.005, 8, 18).rotateX(Math.PI / 2), mat('plastic'), -0.042, 0.005, 0.016);
      add(new THREE.TorusGeometry(0.017, 0.005, 8, 18).rotateX(Math.PI / 2), mat('plastic'), -0.042, 0.005, -0.016);
      break;
    }
    case 'glasses': {
      for (const x of [-0.031, 0.031]) {
        add(new THREE.TorusGeometry(0.024, 0.0017, 6, 28).rotateX(Math.PI / 2), mat('steel'), x, 0.0025);
        add(new THREE.CircleGeometry(0.023, 24).rotateX(-Math.PI / 2), mat('glass'), x, 0.0025);
      }
      add(new THREE.BoxGeometry(0.014, 0.0025, 0.0025), mat('steel'), 0, 0.004);
      add(new THREE.BoxGeometry(0.0025, 0.0025, 0.11), mat('steel'), -0.05, 0.002, 0.05, 0.05);
      add(new THREE.BoxGeometry(0.0025, 0.0025, 0.11), mat('steel'), 0.05, 0.002, 0.05, -0.05);
      break;
    }
  }
  return g;
}

/** 読み込んだ模型の材質を、名前で計算で描く材質に差し替える（知らない名前はそのまま） */
export function applyPropMaterials(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const swap = (src: THREE.Material) => {
      const c = (src as THREE.MeshStandardMaterial).color;
      return propMaterial(src.name ?? '', c) ?? src;
    };
    m.material = Array.isArray(m.material) ? m.material.map(swap) : swap(m.material);
  });
}

export class DeskClutter {
  readonly group = new THREE.Group();
  /** 机の上のニキシー管時計（箱庭の中の時刻を出す） */
  readonly nixie = new NixieClock();
  private items = new Map<string, THREE.Group>();
  private key = '';

  constructor() {
    this.group.name = 'deskClutter';
    for (const c of CLUTTER) {
      const holder = new THREE.Group();
      holder.name = `clutter:${c.id}`;
      this.items.set(c.id, holder);
      this.group.add(holder);
      if (c.id === 'nixie') { this.use(holder, this.nixie.group); continue; }
      this.use(holder, placeholder(c.id));
      void this.load(c.id, holder);
    }
  }

  private async load(id: string, holder: THREE.Group) {
    // 模型の一覧（models.json）に載っていれば読む。まだ無い時は仮の形のまま
    const root = await loadModel(`desk_${id}.glb`);
    if (!root) return;
    applyPropMaterials(root);
    this.use(holder, root);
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
      // 時計は、いつものカメラ（右手前の上）の方へ正面を向ける
      h.rotation.y = p.id === 'nixie' ? Math.PI / 4 : p.yaw;
      h.scale.setScalar(scale);
    }
  }
}

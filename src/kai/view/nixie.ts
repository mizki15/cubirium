/**
 * 机の上のニキシー管時計（箱庭の中の時刻を、オレンジに光る数字で出す）。
 * 画像も模型ファイルも使わず、ここで作る：ウォルナットの台、ガラスの管 4 本とコロン、管の中の光る数字（後ろに光っていない数字がうっすら重なる）。
 * 単位はメートル（ほかの小物と同じ縮尺で拡大する）。原点は台の底の真ん中、正面は +Z
 */
import * as THREE from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const BASE = { w: 0.2, h: 0.035, d: 0.07 };
const TUBE = { r: 0.0145, h: 0.056 };
const TUBE_X = [-0.075, -0.036, 0.036, 0.075];
const GLOW = '#ff8a2a';

/** 時刻（時）を「HHMM」の 4 けたにする */
export function nixieDigits(hour: number): string {
  const h = ((Math.floor(hour) % 24) + 24) % 24, m = Math.floor((((hour % 1) + 1) % 1) * 60);
  return `${String(h).padStart(2, '0')}${String(m).padStart(2, '0')}`;
}

export class NixieClock {
  readonly group = new THREE.Group();
  private canvases: HTMLCanvasElement[] = [];
  private textures: THREE.CanvasTexture[] = [];
  private shown = '';

  constructor() {
    this.group.name = 'nixieClock';
    const walnut = new THREE.MeshPhysicalMaterial({ color: 0x4a2c1a, roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.15 });
    const brass = new THREE.MeshPhysicalMaterial({ color: 0xc9a24f, metalness: 1, roughness: 0.3 });
    const socket = new THREE.MeshStandardMaterial({ color: 0x151312, roughness: 0.6 });
    const glass = new THREE.MeshPhysicalMaterial({ color: 0xfff1dc, transparent: true, opacity: 0.22, roughness: 0.04, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02, depthWrite: false });
    const base = new THREE.Mesh(new RoundedBoxGeometry(BASE.w, BASE.h, BASE.d, 3, 0.004), walnut);
    base.position.y = BASE.h / 2;
    base.castShadow = base.receiveShadow = true;
    // 前の真鍮の飾り板
    const plate = new THREE.Mesh(new THREE.BoxGeometry(BASE.w * 0.6, 0.006, 0.0015), brass);
    plate.position.set(0, BASE.h * 0.45, BASE.d / 2 + 0.0008);
    this.group.add(base, plate);
    const top = BASE.h;
    for (const x of TUBE_X) {
      const s = new THREE.Mesh(new THREE.CylinderGeometry(TUBE.r + 0.002, TUBE.r + 0.002, 0.006, 20), socket);
      s.position.set(x, top + 0.003, 0);
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(TUBE.r, TUBE.r, TUBE.h, 24, 1, true), glass);
      tube.position.set(x, top + 0.006 + TUBE.h / 2, 0);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(TUBE.r, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2), glass);
      dome.position.set(x, top + 0.006 + TUBE.h, 0);
      tube.renderOrder = dome.renderOrder = 12;
      // 光る数字：管の中の板（後ろに光っていない数字が重なる絵）
      const cv = document.createElement('canvas');
      cv.width = 64; cv.height = 96;
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      const digit = new THREE.Mesh(new THREE.PlaneGeometry(TUBE.r * 1.45, TUBE.h * 0.78), new THREE.MeshBasicMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      digit.position.set(x, top + 0.006 + TUBE.h * 0.48, 0.002);
      digit.renderOrder = 11;
      this.canvases.push(cv);
      this.textures.push(tex);
      this.group.add(s, tube, dome, digit);
    }
    // コロン（光る点 2 つ）
    const dot = new THREE.MeshBasicMaterial({ color: 0xff9a40, toneMapped: false });
    for (const y of [0.022, 0.038]) {
      const d = new THREE.Mesh(new THREE.SphereGeometry(0.0022, 10, 8), dot);
      d.position.set(0, top + y, 0.002);
      this.group.add(d);
    }
    this.show(12);
  }

  /** 時刻を出す（けたが変わった時だけ描き直す） */
  show(hour: number) {
    const s = nixieDigits(hour);
    if (s === this.shown) return;
    this.shown = s;
    s.split('').forEach((ch, i) => {
      const g = this.canvases[i].getContext('2d')!;
      g.clearRect(0, 0, 64, 96);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '300 78px "Helvetica Neue", Arial, sans-serif';
      g.lineJoin = 'round';
      // 光っていない数字（後ろの電極）がうっすら重なる
      g.lineWidth = 1.2;
      g.strokeStyle = 'rgba(120, 90, 70, 0.22)';
      for (const other of ['0', '1', '8', '3']) if (other !== ch) g.strokeText(other, 32, 50);
      // 光っている数字：にじむ光と、芯の細い線
      g.shadowColor = GLOW;
      g.shadowBlur = 14;
      g.lineWidth = 4;
      g.strokeStyle = 'rgba(255, 120, 30, 0.85)';
      g.strokeText(ch, 32, 50);
      g.shadowBlur = 4;
      g.lineWidth = 1.6;
      g.strokeStyle = '#ffd9a0';
      g.strokeText(ch, 32, 50);
      this.textures[i].needsUpdate = true;
    });
  }
}

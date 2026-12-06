import { readFile } from 'node:fs/promises';
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DeskLamp } from './deskLamp';
import { loadModel } from './models';
import type { CaseBox } from './glassCase';

vi.mock('./models', () => ({ loadModel: vi.fn(async () => null) }));

const BOX: CaseBox = { x0: -64, x1: 64, y0: 0, y1: 40, z0: -64, z1: 64 };

function expectAligned(lamp: DeskLamp, box: CaseBox) {
  const shade = lamp.pickable.getObjectByName('shadePivot')!;
  const bulb = shade.getObjectByName('bulb')!.getWorldPosition(new THREE.Vector3());
  const opening = bulb.clone().sub(shade.getWorldPosition(new THREE.Vector3())).normalize();
  const origin = lamp.light.getWorldPosition(new THREE.Vector3());
  const beam = lamp.light.target.getWorldPosition(new THREE.Vector3()).sub(origin).normalize();
  expect(origin.distanceTo(bulb)).toBeCloseTo(0, 8);
  expect(beam.dot(opening)).toBeCloseTo(1, 8);
  for (const x of [box.x0, box.x1]) {
    for (const z of [box.z0, box.z1]) {
      const corner = new THREE.Vector3(x, 0, z).sub(origin);
      expect(beam.angleTo(corner)).toBeLessThan(lamp.light.angle);
    }
  }
}

describe('デスクランプの笠', () => {
  it('仮の模型も、机上を動かすと照射方向に合わせて傾く', () => {
    const lamp = new DeskLamp();
    lamp.fit(BOX);
    expectAligned(lamp, BOX);
    lamp.moveTo({ x: 75, z: 0 });
    const shade = lamp.pickable.getObjectByName('shadePivot')!;
    const near = shade.quaternion.clone();
    expectAligned(lamp, BOX);
    lamp.moveTo({ x: 160, z: 0 });
    expect(shade.quaternion.angleTo(near)).toBeGreaterThan(0.1);
    expectAligned(lamp, BOX);
  });

  it('移動後に届いた GLB でも電球と光源が一致し、ケースの拡張にも追従する', async () => {
    const file = new URL('../../../public/models/desk_lamp.glb', import.meta.url);
    const bytes = new Uint8Array(await readFile(file));
    const { scene } = await new GLTFLoader().parseAsync(bytes.buffer, '');
    const lamp = new DeskLamp();
    lamp.fit(BOX);
    lamp.moveTo({ x: 140, z: -32 });
    const scale = lamp.pose!.scale;
    vi.mocked(loadModel).mockResolvedValueOnce(scene);
    await lamp.loadDetails();
    expect(scene.parent).toBe(lamp.pickable);
    expect(lamp.pose!.scale).toBeCloseTo(scale, 5);
    expectAligned(lamp, BOX);

    const larger = { ...BOX, x1: 128, y1: 58 };
    lamp.fit(larger);
    lamp.moveTo({ x: -110, z: 80 });
    expectAligned(lamp, larger);
  });
});

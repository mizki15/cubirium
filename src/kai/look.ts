/**
 * 時刻と季節を見た目へ当てる（空・光・影・窓の灯り・草と葉の色・雪）。
 * 当て方は今の版の src/main.ts（2383〜2405 行あたり）と同じ。天気は晴れのまま
 */
import * as THREE from 'three/webgpu';
import { U, windowGlowAt } from '../render/materials';
import { WEATHER_PARAMS } from '../weather';
import { SEASON_COLORS } from '../calendar';
import { SKY } from '../render/sky';
import type { KaiScene } from './scene';
import type { TimeSetting } from './state';
import { updateShadowBias } from './view/shadowBias';
import { stepSunHour } from './sunStep';

const focus = new THREE.Vector3();

/** 影を落とす太陽の時刻（刻んだもの） */
let sunHour: number | null = null;

/** lamp：デスクランプの明るさ（0〜1。点いている夜は部屋を暗くする） */
export function applyLook(t: TimeSetting, s: KaiScene, dt = 0, lamp = 0): void {
  focus.copy(s.controls.target);
  const shadowR = Math.min(160, Math.max(48, s.camera.position.distanceTo(s.controls.target) * 0.9));
  // 太陽（光と影の向き・空の色）は刻んだ時刻で。影が這うように動き続けないように
  sunHour = stepSunHour(sunHour, t.hour, dt);
  s.daylight.apply(sunHour, focus, shadowR, WEATHER_PARAMS.clear);
  updateShadowBias(s.daylight.sun, shadowR);
  // 部屋の背景と光も、箱庭の中の時刻に合わせて夜は暗く
  s.room.setNight(SKY.night.value, lamp);
  U.windowGlow.value = windowGlowAt(t.hour);
  U.grassColor.value.setHex(SEASON_COLORS[t.season].grass);
  U.leafColor.value.setHex(SEASON_COLORS[t.season].leaf);
  U.snow.value = t.season === 3 ? 1 : 0;
  s.shadows.update();
  // 夜はパネルを暗いすりガラスに（明け方・夕方にちらつかないよう幅を持たせる）
  const night = document.body.classList.contains('night');
  if (!night && SKY.night.value > 0.65) document.body.classList.add('night');
  else if (night && SKY.night.value < 0.45) document.body.classList.remove('night');
}

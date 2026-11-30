/**
 * 時刻と季節のつまみ（画面の左下）。時刻・季節は取り消しの対象にしない（記録せずに差し替える）
 */
import { SEASON_NAMES } from '../../calendar';
import type { TimeSetting } from '../state';

const PRESETS: [string, number][] = [['朝', 7], ['昼', 12], ['夕', 17.5], ['夜', 21]];

export class ClockDial {
  readonly el = document.createElement('div');
  private range = document.createElement('input');
  private label = document.createElement('span');
  private play = document.createElement('button');
  private real = document.createElement('input');
  private seasons: HTMLButtonElement[] = [];

  constructor(private get: () => TimeSetting, private set: (t: TimeSetting) => void) {
    this.el.className = 'clock panel';
    const row1 = document.createElement('div');
    for (const [name, h] of PRESETS) {
      const b = document.createElement('button');
      b.textContent = name;
      b.onclick = () => this.set({ ...this.get(), hour: h, real: false });
      row1.append(b);
    }
    this.play.onclick = () => this.set({ ...this.get(), running: !this.get().running });
    this.play.title = '時間を流す・止める';
    row1.append(this.play);

    const row2 = document.createElement('div');
    this.range.type = 'range';
    this.range.min = '0'; this.range.max = '23.9'; this.range.step = '0.1';
    this.range.oninput = () => this.set({ ...this.get(), hour: parseFloat(this.range.value), real: false });
    this.label.className = 'time';
    row2.append(this.range, this.label);

    const row3 = document.createElement('div');
    SEASON_NAMES.forEach((name, i) => {
      const b = document.createElement('button');
      b.textContent = name;
      b.onclick = () => this.set({ ...this.get(), season: i as TimeSetting['season'] });
      this.seasons.push(b);
      row3.append(b);
    });
    const realLabel = document.createElement('label');
    this.real.type = 'checkbox';
    this.real.onchange = () => this.set({ ...this.get(), real: this.real.checked });
    realLabel.append(this.real, '現実の時刻');
    row3.append(realLabel);

    this.el.append(row1, row2, row3);
    this.refresh();
  }

  /** 表示を今の設定に合わせる（毎フレーム呼んでよい） */
  refresh() {
    const t = this.get();
    if (document.activeElement !== this.range) this.range.value = t.hour.toFixed(1);
    const h = Math.floor(t.hour), m = Math.floor((t.hour - h) * 60);
    this.label.textContent = `${h}:${String(m).padStart(2, '0')}`;
    this.play.textContent = t.running && !t.real ? '⏸' : '▶';
    this.real.checked = t.real;
    this.seasons.forEach((b, i) => b.classList.toggle('on', i === t.season));
  }
}

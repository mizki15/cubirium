/**
 * 時刻と季節の欄（画面の上の真ん中）：再生／一時停止・時刻のバー・現実の時刻（押すと切り替わる）・春夏秋冬（季節ごとの色の文字）。
 * 時刻・季節は取り消しの対象にしない（記録せずに差し替える）
 */
import { SEASON_NAMES } from '../../calendar';
import type { TimeSetting } from '../state';
import { icon } from './icon';

export class ClockDial {
  readonly el = document.createElement('div');
  private range = document.createElement('input');
  private label = document.createElement('span');
  private play = document.createElement('button');
  private real = document.createElement('button');
  private seasons: HTMLButtonElement[] = [];

  constructor(private get: () => TimeSetting, private set: (t: TimeSetting) => void) {
    this.el.className = 'clock panel';
    const time = document.createElement('div');
    this.play.className = 'play';
    this.play.onclick = () => this.set({ ...this.get(), running: !this.get().running, real: false });
    this.play.title = '時間を流す・止める';
    this.range.type = 'range';
    this.range.min = '0'; this.range.max = '23.9'; this.range.step = '0.1';
    this.range.oninput = () => this.set({ ...this.get(), hour: parseFloat(this.range.value), real: false });
    this.label.className = 'time';
    this.real.className = 'real';
    this.real.textContent = '現実の時刻';
    this.real.title = 'この端末の今の時刻に合わせる';
    this.real.onclick = () => this.set({ ...this.get(), real: !this.get().real });
    time.append(this.play, this.range, this.label, this.real);

    const season = document.createElement('div');
    season.className = 'seasons';
    SEASON_NAMES.forEach((name, i) => {
      const b = document.createElement('button');
      b.textContent = name;
      b.className = `s${i}`;
      b.onclick = () => this.set({ ...this.get(), season: i as TimeSetting['season'] });
      this.seasons.push(b);
      season.append(b);
    });

    this.el.append(time, season);
    this.refresh();
  }

  private playing: boolean | null = null;

  /** 表示を今の設定に合わせる（毎フレーム呼んでよい） */
  refresh() {
    const t = this.get();
    if (document.activeElement !== this.range) this.range.value = t.hour.toFixed(1);
    const h = Math.floor(t.hour), m = Math.floor((t.hour - h) * 60);
    this.label.textContent = `${h}:${String(m).padStart(2, '0')}`;
    const playing = t.running && !t.real;
    if (playing !== this.playing) { this.playing = playing; this.play.replaceChildren(icon(playing ? 'pause' : 'play')); }
    this.real.classList.toggle('on', t.real);
    this.seasons.forEach((b, i) => b.classList.toggle('on', i === t.season));
  }
}

/**
 * AI に建物を頼む窓（コレクションの「AIと建物を作る」「設計のみ」。設計書 5.2）。
 * API キーはメインメニューの設定で入れる（この窓には出さない）。
 * API キーがあればアプリの中で 3 案を作って選ぶ。無ければ今の版と同じコピペの流れ
 */
import { buildFixPrompt } from '../../build/aiPrompt';
import { SKILL_NAME, kaiPrompt, skillPrompt } from '../ai/prompt';
import { siteFit, type Site } from '../site';
import { KAI_LIMITS } from '../buildShape';
import { buildBuildingMesh } from '../../build/geoMesh';
import { parseBuilding, type BuildingDesign } from '../../build/geoParse';
import { rasterThumb } from '../view/thumbRaster';
import type { AiResult } from '../ai/claude';
import { AI_LOAD_ERROR, AI_MESSAGES } from '../ai/messages';
import { ROOF_FIX, invertedRoof } from '../ai/roofCheck';
import { KEY_STORAGE } from '../settings';
import type { ShelfStore } from '../shelfStore';
import { icon } from './icon';

/** 頼む文をコピーした時の言葉 */
export const COPIED_MESSAGE = 'ChatGPT・Claude・Geminiにそのまま送り、返答を②に貼り付けてください。';
/** 短い文（スキル向け）をコピーした時の言葉 */
export const COPIED_SKILL_MESSAGE = `スキル「${SKILL_NAME}」を入れた AI にそのまま送り、返答を②に貼り付けてください。`;

/** 言葉の欄で Enter（Shift なし・変換中でない）を押したか。押したら送る・コピーする */
export const isSubmitEnter = (e: Pick<KeyboardEvent, 'key' | 'shiftKey' | 'isComposing'>) => e.key === 'Enter' && !e.shiftKey && !e.isComposing;

/** 最後に選んだ場所（窓を閉じても・読み直しても、AI の返事をそこに置けるように） */
export const SITE_STORAGE = 'kai:lastSite';
/** 頼む文を短い文（スキルを入れた AI 向け）にするか。'1' で短い文 */
export const SKILL_STORAGE = 'kai:skillPrompt';

/**
 * 建物の見本の絵：正面（-Z の側。扉やポーチのある側）の斜め上から見下ろす。
 * 画素ごとに奥行きを比べて描く（view/thumbRaster.ts。見えないはずの面や、突き抜けた部品が見えないように）
 */
export const THUMB_YAW = Math.PI - 0.62;
export const THUMB_PITCH = 0.62;
export const thumbFor = (d: BuildingDesign, size = 96) => rasterThumb(`kai:${d.id}:${size}`, () => buildBuildingMesh(d), { size, yaw: THUMB_YAW, pitch: THUMB_PITCH });

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  Object.assign(e, props);
  e.append(...kids);
  return e;
}

export class AiPanel {
  readonly root = el('div', { className: 'aiPanel panel' });
  /** 選んだ建物を置く（窓を閉じて、建物の道具にする） */
  onPlace: (designId: string) => void = () => {};
  /** 「戻る」：選んだ場所と言葉のまま、場所選び（③ 何を作る？）に戻る */
  onBack: (site: Site, idea: string) => void = () => {};
  /** 選んだ場所に置く前に、半透明の見本で確かめる（棚の建物 id と、置く列）。窓は隠れる */
  onPreviewAt: (designId: string, origin: { x: number; z: number }) => void = () => {};

  /** 選んだ場所に合わせて作る時の場所（説明文と、選んだ列）。ふつうに開いた時は null */
  private site: { text: string; site: Site } | null = null;
  private pendingIdea = '';
  /** 書きかけの言葉と、貼った AI の返事（窓を閉じても残す） */
  private ideaDraft = '';
  private pasteDraft = '';

  constructor(private shelf: ShelfStore, private store: Storage = localStorage) {
    this.root.hidden = true;
    try {
      const v = JSON.parse(store.getItem(SITE_STORAGE) ?? 'null');
      if (v && typeof v.text === 'string' && Array.isArray(v.site?.cells) && typeof v.site?.height === 'number') this.site = v;
    } catch { /* 読めなければ覚えていないことにする */ }
  }

  /** ふつうに開く。前に選んだ場所があれば、その場所に合わせたまま（AI の返事を貼ればそこに置ける） */
  open() { this.pendingIdea = ''; this.root.hidden = false; this.render(); }
  /** 設計のみ：場所を使わずに開く */
  openDesignOnly() { this.site = null; this.store.removeItem(SITE_STORAGE); this.open(); }
  /** 見本で確かめるために隠した窓を、そのままの中身で戻す */
  reopen() { this.root.hidden = false; }
  /** 覚えている場所（無ければ null） */
  get lastSite() { return this.site?.site ?? null; }

  /** 選んだ場所に合わせて作る：場所の説明つきで開き、キーがあればすぐ 3 案を作り始める（できた案は棚に入れる） */
  openForSite(text: string, site: Site, idea: string) {
    this.site = { text, site };
    this.store.setItem(SITE_STORAGE, JSON.stringify(this.site));
    this.pendingIdea = idea;
    this.ideaDraft = idea;
    this.pasteDraft = '';
    // キーが無い時は、押したその時に頼む文をコピーする（押した操作の中でないとコピーできない）
    this.copied = false;
    if (!this.key && navigator.clipboard) {
      this.copied = true;
      void navigator.clipboard.writeText(this.promptFor(idea, text)).catch(() => { this.copied = false; this.render(); });
    }
    this.root.hidden = false;
    this.render();
  }
  /** 場所を選んで頼んだ時に、頼む文をもうコピーしたか */
  private copied = false;
  close() { this.root.hidden = true; }

  private get key() { return this.store.getItem(KEY_STORAGE) ?? ''; }
  /** 頼む文を短い文（スキルを入れた AI 向け）にするか */
  private get useSkill() { return this.store.getItem(SKILL_STORAGE) === '1'; }
  /** コピーする頼む文（ふつうは仕様と見本の入った文、スキル向けは作ってほしいものと場所だけ） */
  private promptFor(idea: string, site?: string) { return this.useSkill ? skillPrompt(idea, site) : kaiPrompt(idea, site); }
  private get copiedMessage() { return this.useSkill ? COPIED_SKILL_MESSAGE : COPIED_MESSAGE; }

  private render() {
    const claude = import('../ai/claude').catch(() => null);
    this.root.replaceChildren(
      el('div', { className: 'aiHead' },
        el('b', {}, icon('ai'), this.site ? '選んだ場所に AI と建物を作る' : 'AI と建物を設計する'),
        el('span', { className: 'headBtns' },
          ...(this.site ? [el('button', { className: 'small back', title: '場所選び（③ 何を作る？）に戻る', onclick: () => { const s = this.site!.site; this.close(); this.onBack(s, this.ideaDraft); } }, icon('back'), '戻る')] : []),
          el('button', { className: 'small', title: '閉じる', onclick: () => this.close() }, icon('close')))),
      this.key ? this.inApp(claude) : this.copyPaste(),
    );
  }

  /** 作ってほしいものの欄（1 行）。場所を選んで頼んだ時は、その時の言葉で固定する（直す時は「戻る」で場所選びへ） */
  private ideaBox() {
    const idea = el('input', { className: 'idea', placeholder: '作ってほしいもの（例：赤い屋根の小さなパン屋）', value: this.pendingIdea || this.ideaDraft });
    idea.addEventListener('input', () => { this.ideaDraft = idea.value; });
    if (this.site) {
      idea.readOnly = true;
      idea.classList.add('fixed');
      idea.title = '場所を選んで頼んだ言葉です。変える時は「戻る」で場所選びに戻ってください';
    }
    return idea;
  }

  /** ボタンの右に、吹き出しで短く知らせる */
  private bubble(wrap: HTMLElement, text: string) {
    wrap.querySelector('.bubble')?.remove();
    const b = el('span', { className: 'bubble' }, text);
    wrap.append(b);
    setTimeout(() => b.classList.add('gone'), 1400);
    setTimeout(() => b.remove(), 1900);
  }

  /** 選んだ場所にそのまま置くボタン（棚にも入れる） */
  private placeAtButton(d: BuildingDesign, keep: () => { id: string }) {
    return el('button', { className: 'primary', onclick: () => {
      const it = keep();
      this.close();
      this.onPreviewAt(it.id, siteFit(d, this.site!.site).origin);
    } }, icon('site'), '選んだ場所に置く');
  }

  /** 選んだ場所に合っているかの印 */
  private fitBadge(d: BuildingDesign): HTMLElement | null {
    if (!this.site) return null;
    const f = siteFit(d, this.site.site);
    const why = [f.footOutside ? `足が ${f.footOutside} マス、選んだ所の外に着いています` : '', f.outlineOutside ? `${f.outlineOutside} マス、場所からはみ出しています` : '', f.tooTall ? '高さを超えています' : ''].filter(Boolean).join('・');
    return el('div', { className: f.ok ? 'fit ok' : 'fit bad' }, icon(f.ok ? 'check' : 'warn'), f.ok ? '選んだ場所にぴったり' : `${why}（言葉で直せます）`);
  }

  /** アプリの中で：言葉 → 3 案 → 選ぶ。選んだ案は言葉で手直しできる */
  private inApp(claude: Promise<typeof import('../ai/claude') | null>) {
    const idea = this.ideaBox();
    const status = el('p', { className: 'hint' });
    const results = el('div', { className: 'aiResults' });
    const go = el('button', { textContent: '3 案つくる', className: 'primary', disabled: true });
    // 場所を選んで頼んだ時は、読み込みが終わったら作り始める。
    const autoStart = this.site && this.pendingIdea;
    if (autoStart) this.pendingIdea = '';
    void claude.then((api) => {
      if (!api) { status.textContent = AI_LOAD_ERROR; return; }
      go.onclick = async () => {
        const prompt = idea.value;
        if (!prompt.trim()) { status.textContent = '作ってほしいものを書いてください'; return; }
        go.disabled = true;
        status.textContent = '作っています…（1 分ほどかかることがあります）';
        results.replaceChildren(...[0, 1, 2].map(() => el('div', { className: 'aiCard busy' }, icon('wait'))));
        const rs = await api.makeThree(api.clientFor(this.key), prompt, this.site?.text);
        go.disabled = false;
        this.showResults(rs, results, status, prompt);
      };
      go.disabled = false;
      if (autoStart && !this.root.hidden && this.root.contains(go)) go.click();
    });
    // Enter で作り始める
    idea.addEventListener('keydown', (e) => { if (isSubmitEnter(e)) { e.preventDefault(); if (!go.disabled) go.click(); } });
    return el('div', {}, idea, go, status, results);
  }

  private showResults(rs: AiResult[], box: HTMLElement, status: HTMLElement, prompt: string) {
    const good = rs.filter((r): r is Extract<AiResult, { ok: true }> => r.ok);
    status.textContent = good.length ? '気に入ったものを選んでください' : AI_MESSAGES[rs.find((r) => !r.ok)?.reason ?? 'invalid'];
    box.replaceChildren(...rs.map((r) => (r.ok ? this.card(r.design, r.source, prompt, status) : el('div', { className: 'aiCard fail' }, AI_MESSAGES[r.reason]))));
  }

  /** 案のカード：見本の絵、棚に入れる・置く、言葉で直す */
  private card(d: BuildingDesign, source: string, prompt: string, status: HTMLElement): HTMLElement {
    const keep = () => this.shelf.add(d, { prompt, source });
    const fix = el('input', { placeholder: '言葉で直す（例：屋根を青く）' });
    const fixBtn = el('button', { textContent: '直す' });
    const shelve = el('button', { textContent: '棚に入れる', className: this.site ? 'primary' : '', onclick: () => { keep(); status.textContent = `「${d.name}」を棚に入れました`; } });
    const place = el('button', { textContent: '置く', className: 'primary', onclick: () => { const it = keep(); this.close(); this.onPlace(it.id); } });
    const badge = this.fitBadge(d);
    const roofBad = invertedRoof(d);
    if (roofBad) fix.value = '屋根が V 字に裏返っています。斜面が軒へ向かって下がるように、屋根の板の回転の符号を逆にしてください';
    const card = el('div', { className: 'aiCard' },
      el('img', { src: thumbFor(d), alt: d.name }),
      el('div', { className: 'name' }, `${d.name}（${d.cubes.length} 個の部品）`),
      ...(badge ? [badge] : []),
      ...(roofBad ? [el('div', { className: 'fit bad' }, icon('warn'), '屋根が V 字に裏返っているかもしれません（直せます）')] : []),
      // 場所を選んで頼んだ時は、棚に入れるか、選んだ場所にそのまま置く
      el('div', {}, shelve, ...(this.site ? [this.placeAtButton(d, keep)] : [place])),
      el('div', { className: 'fix' }, fix, fixBtn));
    fixBtn.onclick = async () => {
      if (!fix.value.trim()) return;
      fixBtn.disabled = true;
      status.textContent = '直しています…';
      try {
        const { clientFor, refine } = await import('../ai/claude');
        const r = await refine(clientFor(this.key), source, fix.value, this.site?.text);
        if (!r.ok) { status.textContent = AI_MESSAGES[r.reason]; return; }
        status.textContent = '直した案を足しました（元の案も残っています）';
        card.after(this.card(r.design, r.source, `${prompt} / ${fix.value}`, status));
      } catch {
        status.textContent = AI_LOAD_ERROR;
      } finally {
        fixBtn.disabled = false;
      }
    };
    return card;
  }

  /** キーが無い時：頼む文をコピー → 外の AI → 返事を貼る */
  private copyPaste() {
    const idea = this.ideaBox();
    const copy = el('button', {}, icon('key-copy'), '① AI に頼む文をコピー');
    const wrap = el('div', { className: 'copyRow' }, copy);
    const paste = el('textarea', { rows: 4, placeholder: '② AI の返事をここに貼る', value: this.pasteDraft });
    const status = el('p', { className: 'hint' }, this.site && this.copied ? this.copiedMessage : '');
    // 短い文にする（スキルを入れた AI 向け）。選んだかどうかは覚えておく
    const skillBox = el('input', { type: 'checkbox', checked: this.useSkill });
    skillBox.onchange = () => {
      if (skillBox.checked) this.store.setItem(SKILL_STORAGE, '1'); else this.store.removeItem(SKILL_STORAGE);
      status.textContent = '';
    };
    const skillOpt = el('label', { className: 'skillOpt', title: `仕様と見本を入れず、作ってほしいもの（と選んだ場所）だけをコピーします。スキル「${SKILL_NAME}」（docs/skills/${SKILL_NAME}/SKILL.md）を入れた AI に送る時に使います` }, skillBox, '短い文にする（スキルを入れた AI 向け）');
    const result = el('div', { className: 'aiResults' });
    const copyFix = el('button', { textContent: '③ AI に直してもらう文をコピー', hidden: true });
    let fixText = '';
    copy.onclick = async () => {
      if (!idea.value.trim()) { status.textContent = '作ってほしいものを書いてください'; return; }
      try { await navigator.clipboard.writeText(this.promptFor(idea.value, this.site?.text)); } catch {
        status.textContent = 'コピーできませんでした。もう一度「① AI に頼む文をコピー」を押してください';
        return;
      }
      status.textContent = this.copiedMessage;
      this.bubble(wrap, 'コピー済み');
    };
    // Enter でコピー
    idea.addEventListener('keydown', (e) => { if (isSubmitEnter(e)) { e.preventDefault(); copy.click(); } });
    if (this.site && this.copied) setTimeout(() => this.bubble(wrap, 'コピー済み'), 0);
    copyFix.onclick = async () => { await navigator.clipboard.writeText(fixText); status.textContent = 'コピーしました。同じ会話に貼って直してもらってください'; };
    let t = 0;
    paste.oninput = () => {
      this.pasteDraft = paste.value;
      clearTimeout(t);
      t = window.setTimeout(() => {
        const text = paste.value;
        if (!text.trim()) { result.replaceChildren(); copyFix.hidden = true; return; }
        const r = parseBuilding(text, KAI_LIMITS);
        if (r.ok) {
          const name = idea.value.trim().slice(0, 16) || r.design.name;
          const roofBad = invertedRoof(r.design);
          fixText = roofBad ? ROOF_FIX : '';
          copyFix.hidden = !roofBad;
          status.textContent = roofBad ? '読めました。屋根が V 字に裏返っているかもしれません。③ で直す文をコピーして、同じ会話に貼ってください' : '読めました';
          result.replaceChildren(this.card({ ...r.design, name }, text, idea.value, status));
          // キーが無いので「言葉で直す」は使えない
          result.querySelector('.fix')?.remove();
        } else {
          fixText = buildFixPrompt(r.issues);
          copyFix.hidden = false;
          status.textContent = '読めませんでした：' + r.issues.map((i) => i.message).join(' / ');
          result.replaceChildren();
        }
      }, 250);
    };
    // 前に貼った返事があれば、もう一度読む
    if (this.pasteDraft.trim()) setTimeout(() => paste.dispatchEvent(new Event('input')), 0);
    return el('div', {}, idea, wrap, skillOpt, paste, copyFix, status, result);
  }
}

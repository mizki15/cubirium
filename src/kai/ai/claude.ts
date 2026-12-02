/**
 * アプリの中から Claude に建物を作ってもらう（設計書 5.2）。
 * API キーはプレイヤーの端末にだけ置き、Anthropic の API へ直接送る
 */
import Anthropic from '@anthropic-ai/sdk';
import { buildFixPrompt } from '../../build/aiPrompt';
import { kaiPrompt } from './prompt';
import { KAI_LIMITS } from '../buildShape';
import { parseBuilding, type BuildingDesign } from '../../build/geoParse';
import { ROOF_FIX, invertedRoof } from './roofCheck';

export const MODEL = 'claude-opus-5-5';

export type AiFail = 'key' | 'network' | 'refused' | 'invalid';
export type AiResult = { ok: true; design: BuildingDesign; source: string } | { ok: false; reason: AiFail };

export const AI_MESSAGES: Record<AiFail, string> = {
  key: 'API キーを確かめてください',
  network: 'つながりませんでした。少し待ってからもう一度',
  refused: 'この頼み方では作れませんでした。言い方を変えてみてください',
  invalid: 'うまく作れませんでした',
};

export function clientFor(apiKey: string): Anthropic {
  return new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
}

type Turn = { role: 'user' | 'assistant'; content: string };

/** 1 回頼んで、返事の文を返す（断られたら null） */
async function ask(client: Anthropic, messages: Turn[]): Promise<string | null> {
  const res = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 16000,
    output_config: { effort: 'medium' },
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    messages,
  });
  if (res.stop_reason === 'refusal') return null;
  return res.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('\n');
}

function failOf(e: unknown): AiFail {
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return 'key';
  if (e instanceof Anthropic.APIConnectionError || e instanceof Anthropic.RateLimitError || e instanceof Anthropic.InternalServerError) return 'network';
  if (e instanceof Anthropic.APIError && (e.status ?? 0) >= 500) return 'network';
  return 'invalid';
}

/** 頼む文から作る。検査で問題があるか、屋根が V 字に裏返っていれば、直してもらうのは 1 回だけ（裏返りが直らなくても、その案は返す） */
async function make(client: Anthropic, prompt: string, name: string): Promise<AiResult> {
  try {
    const turns: Turn[] = [{ role: 'user', content: prompt }];
    for (let attempt = 0; attempt < 2; attempt++) {
      const text = await ask(client, turns);
      if (text === null) return { ok: false, reason: 'refused' };
      const r = parseBuilding(text, KAI_LIMITS);
      if (r.ok) {
        if (attempt === 0 && invertedRoof(r.design)) { turns.push({ role: 'assistant', content: text }, { role: 'user', content: ROOF_FIX }); continue; }
        return { ok: true, design: { ...r.design, name }, source: text };
      }
      turns.push({ role: 'assistant', content: text }, { role: 'user', content: buildFixPrompt(r.issues) });
    }
    return { ok: false, reason: 'invalid' };
  } catch (e) {
    return { ok: false, reason: failOf(e) };
  }
}

/** 棚に出す名前（作ってほしいものの最初の 16 文字） */
const nameOf = (idea: string) => { const t = idea.trim().replace(/\s+/g, ' '); return t.length > 16 ? `${t.slice(0, 16)}…` : t || '名前のない建物'; };

export const makeOne = (client: Anthropic, idea: string, site?: string) => make(client, kaiPrompt(idea, site), nameOf(idea));

export const makeThree = (client: Anthropic, idea: string, site?: string) => Promise.all([0, 1, 2].map(() => makeOne(client, idea, site)));

/** 言葉での手直し：元の JSON と頼みを渡し、新しい案として返す（元は残す） */
export function refine(client: Anthropic, source: string, request: string, site?: string): Promise<AiResult> {
  const idea = `Start from the existing building below and change it as follows (keep everything else the same): ${request.trim()}\n\nExisting building JSON:\n${source}`;
  return make(client, kaiPrompt(idea, site), nameOf(request));
}

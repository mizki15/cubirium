import { describe, expect, it } from 'vitest';
import Anthropic from '@anthropic-ai/sdk';
import { MODEL, makeOne, makeThree, refine } from './claude';
import { SAMPLE_SOURCE } from '../sampleHut';

/** 正しい建物の JSON（1 つの直方体） */
const GOOD = JSON.stringify({ format_version: '1.12.0', 'minecraft:geometry': [{ description: { identifier: 'geometry.box' }, bones: [{ name: 'wood', pivot: [0, 0, 0], cubes: [{ origin: [-8, 0, -8], size: [16, 16, 16] }] }] }] });
const BAD = '{"format_version":"1.12.0","minecraft:geometry":[]}';

type Req = Record<string, unknown>;
/** 返事を順に返す偽物のクライアント（例外を入れるとそれを投げる） */
function fake(replies: (string | Error | { refusal: true })[]) {
  const reqs: Req[] = [];
  const client = {
    beta: {
      messages: {
        create: async (req: Req) => {
          reqs.push(req);
          const r = replies.shift();
          if (r instanceof Error) throw r;
          if (r && typeof r === 'object') return { stop_reason: 'refusal', content: [] };
          return { stop_reason: 'end_turn', content: [{ type: 'text', text: r ?? '' }] };
        },
      },
    },
  };
  return { client: client as unknown as Anthropic, reqs };
}

describe('AI で建物を作る', () => {
  it('正しい返事なら ok と建物を返す', async () => {
    const { client } = fake([`ここに建物です\n\`\`\`json\n${GOOD}\n\`\`\``]);
    const r = await makeOne(client, '小さな箱');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.design.cubes.length).toBe(1);
  });

  it('問題のある返事は 1 回だけ頼み直す', async () => {
    const { client, reqs } = fake([BAD, GOOD]);
    const r = await makeOne(client, '小さな箱');
    expect(r.ok).toBe(true);
    expect(reqs.length).toBe(2);
  });

  it('屋根が V 字に裏返っていたら、1 回だけ直してもらう（直らなくてもその案を返す）', async () => {
    const roof = (a: number) => JSON.stringify({ format_version: '1.12.0', 'minecraft:geometry': [{ description: { identifier: 'geometry.h' }, bones: [
      { name: 'wood', pivot: [0, 0, 0], cubes: [{ origin: [-20, 0, -20], size: [40, 28, 40] }] },
      { name: 'soil_c8403c_roof', pivot: [0, 40, 0], cubes: [
        { origin: [-24, 40, -22], size: [24, 2, 44], pivot: [0, 40, 0], rotation: [0, 0, -a] },
        { origin: [0, 40, -22], size: [24, 2, 44], pivot: [0, 40, 0], rotation: [0, 0, a] }] }] }] });
    const { client, reqs } = fake([roof(-30), roof(30)]);
    const r = await makeOne(client, '家');
    expect(r.ok).toBe(true);
    expect(reqs.length).toBe(2);
    expect(JSON.stringify(reqs[1].messages)).toContain('upside down');
    if (r.ok) expect(r.source).toBe(roof(30));
    const again = fake([roof(-30), roof(-30)]);
    expect((await makeOne(again.client, '家')).ok).toBe(true);
    expect(again.reqs.length).toBe(2);
  });

  it('2 回ともだめなら invalid', async () => {
    const { client, reqs } = fake([BAD, BAD, GOOD]);
    expect(await makeOne(client, '箱')).toEqual({ ok: false, reason: 'invalid' });
    expect(reqs.length).toBe(2);
  });

  it('認証エラーは key、接続エラーは network、refusal は refused', async () => {
    const auth = new Anthropic.AuthenticationError(401, {}, 'bad key', new Headers());
    expect(await makeOne(fake([auth]).client, '箱')).toEqual({ ok: false, reason: 'key' });
    expect(await makeOne(fake([new Anthropic.APIConnectionError({ message: 'offline' })]).client, '箱')).toEqual({ ok: false, reason: 'network' });
    expect(await makeOne(fake([new Anthropic.RateLimitError(429, {}, 'slow', new Headers())]).client, '箱')).toEqual({ ok: false, reason: 'network' });
    expect(await makeOne(fake([{ refusal: true }]).client, '箱')).toEqual({ ok: false, reason: 'refused' });
  });

  it('要求に claude-opus-5-5・effort medium・fallbacks default が入る', async () => {
    const { client, reqs } = fake([GOOD]);
    await makeOne(client, '箱');
    expect(MODEL).toBe('claude-opus-5-5');
    expect(reqs[0]).toMatchObject({ model: 'claude-opus-5-5', output_config: { effort: 'medium' }, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' });
    expect(reqs[0]).not.toHaveProperty('thinking');
  });

  it('3 案を同時に頼む', async () => {
    const { client, reqs } = fake([GOOD, GOOD, GOOD]);
    const rs = await makeThree(client, '箱');
    expect(rs.length).toBe(3);
    expect(reqs.length).toBe(3);
  });

  it('言葉での手直しは、元の建物の JSON と頼みを渡して新しい案を返す', async () => {
    const { client, reqs } = fake([GOOD]);
    const r = await refine(client, SAMPLE_SOURCE, '屋根を青く');
    expect(r.ok).toBe(true);
    const text = JSON.stringify(reqs[0].messages);
    expect(text).toContain('屋根を青く');
    expect(text).toContain('minecraft:geometry');
  });
});

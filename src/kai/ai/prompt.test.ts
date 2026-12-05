import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SKILL_NAME, kaiPrompt, skillPrompt } from './prompt';

describe('skillPrompt（スキルを入れた AI 向けの短い文）', () => {
  it('作ってほしいものとスキルの名前だけで、仕様と見本は入れない', () => {
    const t = skillPrompt('  赤い屋根のパン屋 ');
    expect(t).toContain(`Use the ${SKILL_NAME} skill`);
    expect(t).toContain('## What to build');
    expect(t).toContain('\n赤い屋根のパン屋');
    expect(t).not.toContain('format_version');
    expect(t).not.toContain('Rules that must never be broken');
    expect(t.length).toBeLessThan(kaiPrompt('赤い屋根のパン屋').length / 10);
  });
  it('場所を選んだ時は、場所の説明をそのまま後ろに付ける', () => {
    const site = '## Building site (the player selected this place on the map; build to fit it)\n* Footprint area: 4 blocks';
    const t = skillPrompt('石の橋', site);
    expect(t.endsWith(site)).toBe(true);
    expect(skillPrompt('石の橋')).not.toContain('Building site');
  });
  it('スキルのファイルの名前と、頼む文の見出しがそろっている', () => {
    const skill = readFileSync(`docs/skills/${SKILL_NAME}/SKILL.md`, 'utf8');
    expect(skill).toContain(`name: ${SKILL_NAME}`);
    expect(skill).toContain('"What to build"');
    expect(skill).toContain('"Building site"');
  });
});

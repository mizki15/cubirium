import { describe, expect, it } from 'vitest';
import { parseModelList } from './models';

describe('模型の一覧（public/models/models.json）', () => {
  it('載っているファイルだけを読む（無い模型を探しに行かない）', () => {
    const has = parseModelList({ files: ['desk_lamp.glb', 'desk_mug.glb'] });
    expect(has('desk_lamp.glb')).toBe(true);
    expect(has('desk_books.glb')).toBe(false);
  });

  it('一覧が壊れている・無い時は、何も読まない', () => {
    expect(parseModelList(null)('desk_lamp.glb')).toBe(false);
    expect(parseModelList({ files: 'desk_lamp.glb' })('desk_lamp.glb')).toBe(false);
    expect(parseModelList({ files: [1, 'desk_mug.glb'] })('desk_mug.glb')).toBe(true);
  });
});

import { describe, it, expect } from 'vitest';
import { DEFAULTS } from './defaults';
import { DEFAULT_PARAMS } from './world/terrain';

describe('terrain defaults', () => {
  it('plot counts are whole numbers', () => {
    for (const k of ['rockPlots', 'wetPlots', 'beachPlots'] as const) expect(Number.isInteger(DEFAULTS.terrain[k])).toBe(true);
  });
  it('the terrain generator uses the configured defaults', () => {
    for (const [k, v] of Object.entries(DEFAULTS.terrain)) expect(DEFAULT_PARAMS[k as keyof typeof DEFAULT_PARAMS]).toBe(v);
  });
});

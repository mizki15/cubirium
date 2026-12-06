export const SAVE_VERSION = 1;
export const GARDEN_KEY = 'kai:garden';
export const CUBIRIUM_EXT = '.cubirium';

/** タイトルで「続きから」を出す時にも、箱庭の保存の見出しだけを確認できる。 */
export function readGardenRecord(store: Storage): (Record<string, unknown> & { seed: number }) | null {
  try {
    const raw = store.getItem(GARDEN_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    const g = data?.garden;
    return data?.v === SAVE_VERSION && g && typeof g === 'object' && Number.isFinite(g.seed) ? g : null;
  } catch {
    return null;
  }
}

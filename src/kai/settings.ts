export const KEY_STORAGE = 'kai:apiKey';

export type LampMode = 'auto' | 'on' | 'off';
export const LAMP_MODES: LampMode[] = ['auto', 'on', 'off'];
export const LAMP_MODE_NAMES: Record<LampMode, string> = { auto: '自動（夜に点く）', on: '常に点ける', off: '消す' };
export const LAMP_KEY = 'kai:lamp';

export function loadLampMode(store: Storage): LampMode {
  const v = store.getItem(LAMP_KEY);
  return v === 'on' || v === 'off' ? v : 'auto';
}

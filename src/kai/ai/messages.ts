export type AiFail = 'key' | 'network' | 'refused' | 'invalid';

export const AI_MESSAGES: Record<AiFail, string> = {
  key: 'API キーを確かめてください',
  network: 'つながりませんでした。少し待ってからもう一度',
  refused: 'この頼み方では作れませんでした。言い方を変えてみてください',
  invalid: 'うまく作れませんでした',
};

export const AI_LOAD_ERROR = 'AI 機能を読み込めませんでした。ページを再読み込みしてから、もう一度お試しください';

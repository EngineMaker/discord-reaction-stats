// 集計しないチャンネル（ユーザーの指定、2026-12-11）。配下のスレッドもまとめて外れる。
// チャンネル名は変わりうるので ID で指定する。
export const EXCLUDED_CHANNEL_IDS: ReadonlySet<string> = new Set([
  '1543931132389761034', // #入室ログ: Bot が毎投稿に6個リアクションを付け、走査だけで2時間の上限を超える
  '1567430087073079326', // #em新宿_天気: Bot の投稿用
  '942738040072327190', // ユーザーの指定で集計しない
]);

export function isExcludedChannel(channelId: string): boolean {
  return EXCLUDED_CHANNEL_IDS.has(channelId);
}

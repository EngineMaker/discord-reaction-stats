import { SnowflakeUtil } from 'discord.js';

// 期間内のメッセージが絶対に無いと、API を叩かずに言い切れるチャンネルか。
// Discord の ID には作成時刻が入っているので、最新メッセージの ID とチャンネル ID から判断できる。
// - 最新メッセージが期間より前 → 期間内の投稿は無い（そのメッセージが削除済みでも、残りはそれより古い）
// - チャンネル自体が期間の後にできた → 期間内の投稿は無い
// lastMessageId が無いだけでは「投稿なし」と断定できないので、その場合は走査する。
export function hasNoMessagesInWindow(
  channel: { id: string; lastMessageId?: string | null },
  windowStart: number,
  windowEnd: number
): boolean {
  if (SnowflakeUtil.timestampFrom(channel.id) >= windowEnd) return true;
  return !!channel.lastMessageId && SnowflakeUtil.timestampFrom(channel.lastMessageId) < windowStart;
}

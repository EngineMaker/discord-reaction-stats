// 月イチ集計の結果を Discord の Webhook に送る。
// SERVICE_RESULT は systemd が渡す値。'success' 以外（exit-code / timeout / signal など）は失敗。
const { DISCORD_ALERT_WEBHOOK_URL: url, DISCORD_USER_ID: userId, SERVICE_RESULT: result } = process.env;
if (!url) {
  console.error('DISCORD_ALERT_WEBHOOK_URL が未設定のため通知できません (.env を確認)');
  process.exit(1);
}
const ok = result === 'success';
const mention = !ok && userId ? `<@${userId}> ` : '';
const content = ok
  ? '✅ discord-reaction-stats: 月イチ集計が完了しました（em105）'
  : `${mention}🚨 discord-reaction-stats: 月イチ集計が失敗しました（em105、${result ?? '原因不明'}）\n` +
    'ログ: `journalctl --user -u discord-reaction-stats -n 50`';

const res = await fetch(url, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    username: 'CI alert',
    content,
    allowed_mentions: { parse: [], users: mention ? [userId] : [] },
  }),
  signal: AbortSignal.timeout(30_000),
});
if (!res.ok) {
  console.error(`Discord への通知に失敗しました (HTTP ${res.status})`);
  process.exit(1);
}

export {};

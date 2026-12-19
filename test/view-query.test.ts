// リンクで指定した表示状態が、ログインを挟んでも残ることの検証。Discord API は偽物に差し替える。
import assert from 'node:assert/strict';

// functions/ は Workers 用の型でチェックするので、Node 側の型チェックに巻き込まないよう変数経由で読む
const load = (path: string): Promise<any> => import(path);
const { viewQuery } = await load('../functions/_lib/view-query.ts');
const { onRequestGet: index } = await load('../functions/index.ts');
const { onRequestGet: login } = await load('../functions/auth/login.ts');
const { onRequestGet: callback } = await load('../functions/auth/callback.ts');

const q = (s: string) => viewQuery(new URLSearchParams(s));
const FULL = '?period=2026-11&sort=given&em=1';
assert.equal(q(FULL), FULL);
assert.equal(q(''), '');
assert.equal(q('?period=2026-13&sort=x&em=2&next=https://evil.example'), '', '知らない値は捨てる');
assert.equal(q('?sort=given&period="><script>'), '?sort=given', '壊れた値だけ捨てる');

const env = { DISCORD_CLIENT_ID: 'id', DISCORD_CLIENT_SECRET: 's', GUILD_ID: 'g1', SESSION_SECRET: 'test' };
const O = 'https://example.test';
const html = await (await index({ request: new Request(`${O}/${FULL}`), env })).text();
assert.ok(html.includes(`href="/auth/login${FULL.replace(/&/g, '&amp;')}"`), 'ログインのリンクに引き継ぐ');

const cookiesOf = (res: Response) => res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
let guilds = [{ id: 'g1' }];
globalThis.fetch = (async (input: any) => {
  const url = String(input?.url ?? input);
  if (url.includes('/oauth2/token')) return Response.json({ access_token: 't' });
  if (url.includes('/guilds')) return Response.json(guilds);
  return Response.json({ id: 'u1', username: 'u', global_name: null });
}) as typeof fetch;

async function roundTrip(query: string, tamper = (c: string) => c): Promise<Response> {
  const res = await login({ request: new Request(`${O}/auth/login${query}`), env });
  const state = new URL(res.headers.get('Location')).searchParams.get('state');
  const Cookie = tamper(cookiesOf(res));
  return callback({ request: new Request(`${O}/auth/callback?code=c&state=${state}`, { headers: { Cookie } }), env });
}
assert.equal((await roundTrip(FULL)).headers.get('Location'), `${O}/${FULL}`, 'ログイン後に指定が残る');
assert.equal((await roundTrip('')).headers.get('Location'), `${O}/`);
const evil = await roundTrip(FULL, (c) => c.replace(/oauth_return=[^;]*/, 'oauth_return=//evil.example'));
assert.equal(evil.headers.get('Location'), `${O}/`, 'Cookie を書き換えても外へは飛ばない');
guilds = [];
const denied = await roundTrip(FULL);
assert.equal(denied.status, 403, 'メンバー以外は入れない');
assert.ok(!denied.headers.getSetCookie().some((c) => c.startsWith('em_session=')), 'セッションも発行しない');
console.log('view-query: OK');

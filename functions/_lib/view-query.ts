// レポートの表示状態を表すクエリ文字列（?period=2026-11&sort=given&em=1）。
// ログインを挟んでも指定が消えないよう、Cookie で持ち回って最後に / へ付け直す。
// 外から来る値なので、決まった名前と形のものだけを通す（それ以外は黙って捨てる）。
// 画面側の読み書きは src/build-report.ts のスクリプトにある。項目を増やすときは両方直すこと。
const ALLOWED: Record<string, RegExp> = {
  period: /^\d{4}-(0[1-9]|1[0-2])$/,
  sort: /^(received|given|posted|total)$/,
  em: /^[01]$/,
};

// 返り値は '?period=...' の形。有効な指定が無ければ空文字。
export function viewQuery(params: URLSearchParams): string {
  const out = new URLSearchParams();
  for (const [name, pattern] of Object.entries(ALLOWED)) {
    const value = params.get(name);
    if (value !== null && pattern.test(value)) out.set(name, value);
  }
  const s = out.toString();
  return s ? `?${s}` : '';
}

const COOKIE_NAME = 'oauth_return';

export function returnCookie(query: string): string {
  // 指定なしのログインでは、前回の残りを消す
  const maxAge = query ? 600 : 0;
  return `${COOKIE_NAME}=${query.slice(1)}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${maxAge}`;
}

export function readReturnQuery(request: Request): string {
  for (const part of (request.headers.get('Cookie') ?? '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === COOKIE_NAME) return viewQuery(new URLSearchParams(v.join('=')));
  }
  return '';
}

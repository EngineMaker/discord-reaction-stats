// Cloudflare Workers の入口。閲覧ページ (Discord OAuth + レポート表示)。
//
// 2026-12 に Cloudflare Pages から Workers へ移した（cf CLI が Pages を扱えないため）。
// 各ページの処理は Pages Functions 時代の functions/ をそのまま使い、
// Pages がファイル名から自動でやっていた振り分けだけをここで行う。
// どのハンドラも request と env しか使わないので、それだけを渡す。
import { onRequestGet as index } from '../functions/index.js';
import { onRequestGet as login } from '../functions/auth/login.js';
import { onRequestGet as callback } from '../functions/auth/callback.js';
import { onRequestGet as logout } from '../functions/auth/logout.js';

type Handler = (context: { request: Request; env: unknown }) => Response | Promise<Response>;

const routes: Record<string, Handler> = {
  '/': index as unknown as Handler,
  '/auth/login': login as unknown as Handler,
  '/auth/callback': callback as unknown as Handler,
  '/auth/logout': logout as unknown as Handler,
};

export default {
  async fetch(request: Request, env: unknown): Promise<Response> {
    const { pathname } = new URL(request.url);
    const handler = routes[pathname];
    if (!handler) return new Response('Not Found', { status: 404 });
    // Pages Functions も onRequestGet だけ定義した場合は GET/HEAD 以外を 405 にしていた
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
    }
    return handler({ request, env });
  },
} satisfies ExportedHandler;

/* インディペンデントキーボードサーチ東京 用 Brave Search API プロキシ（Cloudflare Workers・無料枠想定）
 *
 * Brave Search API はCORSヘッダを返さないため、ブラウザから直接呼べません。
 * この小さなWorkersプロキシがサーバー側でキーを保持して中継します。
 * キーはコードに書かず、Workerの環境変数 BRAVE_API_KEY（Secret）に保存してください。
 *
 * 使い方:
 *   1. Cloudflareダッシュボードで Workers & Pages → Create → Worker を作成
 *   2. このファイルの内容を貼り付けてデプロイ
 *   3. Settings → Variables and Secrets:
 *        BRAVE_API_KEY      = BraveのAPIキー（Secretとして登録）
 *        ALLOWED_ORIGIN     = https://tokyo10104184.github.io  （個人利用なら * でも可）
 *   4. 発行されたURL（例: https://jibunkey-brave-proxy.<account>.workers.dev）を
 *      インディペンデントキーボードサーチ東京 の「Web検索APIを設定 → Brave Search（プロキシ経由）→ プロキシURL」に貼る
 *   または wrangler を使う場合:
 *        npx wrangler secret put BRAVE_API_KEY
 *        npx wrangler deploy worker.js
 *
 * 同じ検索は Workers のキャッシュに6時間保持され、Brave側の無料枠を節約します。
 */

export default {
  async fetch(request, env) {
    const origin = env.ALLOWED_ORIGIN || '*';
    const cors = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Vary': 'Origin',
    };
    const json = (obj, status = 200, extra = {}) => new Response(JSON.stringify(obj), {
      status,
      headers: { 'Content-Type': 'application/json', ...cors, ...extra },
    });

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }
    if (request.method !== 'GET') return json({ error: 'Method Not Allowed' }, 405);

    const url = new URL(request.url);
    const q = (url.searchParams.get('q') || '').trim();
    if (!q) return json({ ok: true, service: 'jibunkey-brave-proxy' });
    if (!env.BRAVE_API_KEY) return json({ error: 'BRAVE_API_KEY is not set' }, 500);

    // 6時間キャッシュ（同じ検索の再リクエストでBrave枠を使わない）
    const cache = caches.default;
    const cacheKey = new Request(`https://jibunkey-brave-cache/?q=${encodeURIComponent(q)}`);
    const hit = await cache.match(cacheKey);
    if (hit) {
      const headers = new Headers(hit.headers);
      Object.entries(cors).forEach(([k, v]) => headers.set(k, v));
      headers.set('X-Cache', 'HIT');
      return new Response(hit.body, { status: 200, headers });
    }

    const braveParams = new URLSearchParams({
      q,
      count: '10',
      country: 'JP',
      search_lang: 'ja',
    });
    const braveRes = await fetch(`https://api.search.brave.com/res/v1/web/search?${braveParams}`, {
      headers: {
        'Accept': 'application/json',
        'Accept-Encoding': 'gzip',
        'X-Subscription-Token': env.BRAVE_API_KEY,
      },
    });
    const body = await braveRes.text();
    if (!braveRes.ok) {
      return json({ error: `Brave API HTTP ${braveRes.status}`, detail: body.slice(0, 300) }, braveRes.status);
    }

    const resHeaders = { ...cors, 'Cache-Control': 'public, max-age=21600', 'X-Cache': 'MISS' };
    const response = new Response(body, { status: 200, headers: resHeaders });
    // キャッシュへ保存（6時間。max-age をWorkersキャッシュ側でも尊重させる）
    const toCache = new Response(body, {
      status: 200,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=21600' },
    });
    await cache.put(cacheKey, toCache);
    return response;
  },
};

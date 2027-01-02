// 미리쏙 짧은 링크 저장소 (Cloudflare Workers + D1)
// 잠긴 글자 덩어리만 맡아 두었다가 돌려줘요. 푸는 열쇠는 링크의 # 뒤에만 있고 이 서버로 오지 않아서, 여기서는 내용을 볼 수 없어요.
// PUT /s/<번호> 저장 (이미 있으면 그대로 둠, 덮어쓰기 없음) · GET /s/<번호> 꺼내기. 접속 주소(IP)나 이름은 저장하지 않아요.
const MAX = 24000, HEAD = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, PUT', 'access-control-max-age': '86400', 'x-content-type-options': 'nosniff' };
const say = (status, body = null, more = {}) => new Response(body, { status, headers: { ...HEAD, ...more } });
let ready = null;
export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return say(204);
    const path = new URL(req.url).pathname, m = /^\/s\/([\w-]{22})$/.exec(path);
    if (path === '/') return say(200, 'mirissok ok');
    if (!m) return say(404);
    try {
      ready = ready || env.DB.prepare('CREATE TABLE IF NOT EXISTS links (id TEXT PRIMARY KEY, data BLOB NOT NULL, day TEXT NOT NULL) WITHOUT ROWID').run();
      await ready;
      if (req.method === 'GET') {
        const r = await env.DB.prepare('SELECT data FROM links WHERE id = ?').bind(m[1]).first();
        return r ? say(200, new Uint8Array(r.data), { 'content-type': 'application/octet-stream', 'cache-control': 'public, max-age=31536000, immutable' }) : say(404, null, { 'cache-control': 'no-store' });
      }
      if (req.method === 'PUT') {
        if (env.LIMIT && !(await env.LIMIT.limit({ key: req.headers.get('cf-connecting-ip') || '' })).success) return say(429);
        if (+req.headers.get('content-length') > MAX) return say(413);
        const b = await req.arrayBuffer(); if (!b.byteLength || b.byteLength > MAX) return say(413);
        await env.DB.prepare('INSERT OR IGNORE INTO links (id, data, day) VALUES (?, ?, ?)').bind(m[1], b, new Date().toISOString().slice(0, 10)).run();
        return say(204);
      }
      return say(405);
    } catch (e) { ready = null; console.error(e); return say(503); }
  }
};

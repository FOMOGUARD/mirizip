// 미리쏙 짧은 링크 저장소 (Cloudflare Workers + D1)
// 잠긴 글자 덩어리만 맡아 두었다가 돌려줘요. 푸는 열쇠는 링크의 # 뒤에만 있고 이 서버로 오지 않아서, 여기서는 내용을 볼 수 없어요.
// PUT /s/<번호> 저장 (이미 있으면 그대로 둠, 덮어쓰기 없음) · GET /s/<번호> 꺼내기. 접속 주소(IP)나 이름은 저장하지 않아요.
// 무료 한도 안에 머물게 하루에 새로 저장하는 수를 막아요. 넘으면 사이트가 알아서 긴 링크로 보내요
const MAX = 10000, DAY = 5000, MINE = 30, HEAD = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, PUT', 'access-control-max-age': '86400', 'x-content-type-options': 'nosniff' };
const say = (status, body = null, more = {}) => new Response(body, { status, headers: { ...HEAD, ...more } });
let ready = null, minute = 0, seen = new Map();
// 한 사람이 1분에 30개까지 (기억만 잠깐 하고 어디에도 적지 않아요)
function tooMany(ip) { const t = Math.floor(Date.now() / 60000); if (t !== minute) { minute = t; seen = new Map(); } const n = (seen.get(ip) || 0) + 1; seen.set(ip, n); return n > MINE; }
export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return say(204);
    const path = new URL(req.url).pathname, m = /^\/s\/([\w-]{22})$/.exec(path);
    if (path === '/') return say(200, 'mirissok ok');
    if (!m) return say(404);
    try {
      ready = ready || env.DB.batch([
        env.DB.prepare('CREATE TABLE IF NOT EXISTS links (id TEXT PRIMARY KEY, data BLOB NOT NULL, day TEXT NOT NULL) WITHOUT ROWID'),
        env.DB.prepare('CREATE TABLE IF NOT EXISTS days (day TEXT PRIMARY KEY, n INTEGER NOT NULL) WITHOUT ROWID')]);
      await ready;
      if (req.method === 'GET') {
        const r = await env.DB.prepare('SELECT data FROM links WHERE id = ?').bind(m[1]).first();
        return r ? say(200, new Uint8Array(r.data), { 'content-type': 'application/octet-stream', 'cache-control': 'public, max-age=31536000, immutable' }) : say(404, null, { 'cache-control': 'no-store' });
      }
      if (req.method === 'PUT') {
        if (tooMany(req.headers.get('cf-connecting-ip') || '')) return say(429);
        if (+req.headers.get('content-length') > MAX) return say(413);
        const b = await req.arrayBuffer(); if (!b.byteLength || b.byteLength > MAX) return say(413);
        if (await env.DB.prepare('SELECT 1 FROM links WHERE id = ?').bind(m[1]).first()) return say(204);
        const day = new Date().toISOString().slice(0, 10), d = await env.DB.prepare('SELECT n FROM days WHERE day = ?').bind(day).first();
        if (d && d.n >= DAY) return say(429);
        await env.DB.batch([
          env.DB.prepare('INSERT OR IGNORE INTO links (id, data, day) VALUES (?, ?, ?)').bind(m[1], b, day),
          env.DB.prepare('INSERT INTO days (day, n) VALUES (?, 1) ON CONFLICT(day) DO UPDATE SET n = n + 1').bind(day)]);
        return say(204);
      }
      return say(405);
    } catch (e) { ready = null; console.error(e); return say(503); }
  }
};

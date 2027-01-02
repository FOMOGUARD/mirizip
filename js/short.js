// 짧은 링크: 집·배치 글자를 잠가서 저장소(server/)에 맡기고, 링크에는 열 글자 열쇠만 담아요.
// 저장 번호와 잠그는 열쇠를 모두 열 글자에서 계산해요. 링크의 # 뒤는 서버로 가지 않아서, 링크가 없으면 저장된 내용을 볼 수 없어요.
// ※ 계산 방법을 바꾸면 이미 보낸 짧은 링크가 안 열려요. 저장소 주소는 js/config.js의 shareServer예요.
(function (root) {
'use strict';
const ABC = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz', enc = new TextEncoder(), iv = new Uint8Array(12);   // 열쇠가 내용마다 달라서 iv는 늘 같아도 돼요
const made = new Map();
const server = () => ((root.MIRIJIP_CONFIG && root.MIRIJIP_CONFIG.shareServer) || '').replace(/\/+$/, '');
async function parts(code) {
  const k = await crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveBits']);
  const b = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('mirissok-link-1'), iterations: 100000 }, k, 384));
  const id = btoa(String.fromCharCode(...b.subarray(0, 16))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return { id, key: await crypto.subtle.importKey('raw', b.subarray(16), 'AES-GCM', false, ['encrypt', 'decrypt']) };
}
// 같은 내용이면 늘 같은 열 글자가 나와요 (두 번 눌러도 두 번 저장하지 않게)
async function codeOf(text) {
  let n = 0n, s = ''; for (const b of new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(text)))) n = n * 256n + BigInt(b);
  for (let i = 0; i < 10; i++) { s += ABC[Number(n % 62n)]; n /= 62n; } return s;
}
async function call(id, opt) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), opt ? 5000 : 15000);
  try { const r = await fetch(server() + '/s/' + id, { ...opt, signal: c.signal, credentials: 'omit', referrerPolicy: 'no-referrer' }); return [r.status, r.ok && !opt ? await r.arrayBuffer() : null]; } finally { clearTimeout(t); }
}
async function save(text) {
  if (made.has(text)) return made.get(text);
  const code = await codeOf(text), { id, key } = await parts(code), body = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(text));
  const [st] = await call(id, { method: 'PUT', body }); if (st !== 204) throw new Error('save ' + st);
  made.set(text, code); return code;
}
// 못 열면 'none'(없는 링크·잘린 링크) 또는 'net'(연결 문제)
async function open(code) {
  if (!/^[0-9A-Za-z]{10}$/.test(code)) throw new Error('none');
  const { id, key } = await parts(code); let st, b;
  try { [st, b] = await call(id); } catch (e) { throw new Error('net'); }
  if (st === 404) throw new Error('none'); if (!b) throw new Error('net');
  try { return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, b)); } catch (e) { throw new Error('none'); }
}
root.MirissokShort = { save, open, ready: text => made.has(text), on: () => !!(server() && root.crypto && crypto.subtle) };
})(window);

// Lemoney's LINE bot: a Cloudflare Worker that receives LINE's webhook, checks LINE's signature, and answers through the
// Messaging API. It reads and writes Firestore with the same service account as the reminder jobs (secret PRICE_BOT_SA).
// What it understands is in bot.mjs. Deployed by .github/workflows/line-bot.yml.
//
// Secrets (Worker): LINE_CHANNEL_SECRET, LINE_CHANNEL_TOKEN, PRICE_BOT_SA (service account JSON)
// Firestore:
//   lnk/{code}            { u, exp }   a 6-digit code made in the app (Settings › LINE), good for 10 minutes, used once
//   lineu/{lineUserId}    { u }        which account a LINE user is linked to (only this bot reads it)
//   lfail/{lineUserId}    { n, t }     wrong codes in the last hour
//   users/{uid}/meta/line { lid, s, ln }  lid: the linked LINE user (the app clears it to unlink); s: the app's snapshot; ln: entries made here
import CatAI from '../catai.js';
import MODEL from '../catai-model.json';
import { handle, command, langOf, quick, useModel, lnPrune } from './bot.mjs';

useModel(CatAI, MODEL);

export default {
  async fetch(req, env, ctx) {
    if (req.method !== 'POST') return new Response('Lemoney LINE bot', { status: 200 });
    const body = await req.text();
    if (!(await validSig(body, req.headers.get('x-line-signature') || '', env.LINE_CHANNEL_SECRET))) return new Response('bad signature', { status: 401 });
    let data; try { data = JSON.parse(body); } catch (e) { return new Response('bad json', { status: 400 }); }
    for (const ev of data.events || []) {
      try { await onEvent(ev, env); } catch (e) { console.log('event failed', e && e.message); }
    }
    return new Response('ok');
  }
};

async function validSig(body, sig, secret) {
  if (!secret || !sig) return false;
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(body)));
  const want = btoa(String.fromCharCode(...mac));
  if (want.length !== sig.length) return false;
  let d = 0; for (let i = 0; i < want.length; i++) d |= want.charCodeAt(i) ^ sig.charCodeAt(i);
  return d === 0;
}

async function onEvent(ev, env) {
  const lid = ev.source && ev.source.userId;
  if (!lid || !ev.replyToken) return;
  if (ev.type === 'follow') return reply(env, ev.replyToken, 'สวัสดีครับ 🍋 นี่คือ Lemoney\nเปิดแอป › ตั้งค่า › LINE แล้วพิมพ์รหัส 6 หลักที่ได้ในแชตนี้ เพื่อเชื่อมบัญชี', 'th');
  if (ev.type !== 'message' || !ev.message || ev.message.type !== 'text') return;
  const text = String(ev.message.text || '').slice(0, 500);
  const fs = new Store(env);
  const c = command(text);
  if (c && c.cmd === 'link') return link(fs, env, ev.replyToken, lid, c.code);

  const map = await fs.get('lineu/' + lid);
  const uid = map && map.u;
  const meta = uid ? await fs.get('users/' + uid + '/meta/line') : null;
  if (!uid || !meta || meta.lid !== lid) {
    if (uid) await fs.del('lineu/' + lid);   // unlinked in the app
    return reply(env, ev.replyToken, 'ยังไม่ได้เชื่อมบัญชี\nเปิดแอป Lemoney › ตั้งค่า › LINE แล้วพิมพ์รหัส 6 หลักที่ได้ในแชตนี้', 'th');
  }
  let snap = null, ln = [];
  try { snap = meta.s ? JSON.parse(meta.s) : null; } catch (e) { snap = null; }
  try { ln = meta.ln ? JSON.parse(meta.ln) : []; } catch (e) { ln = []; }
  const now = Date.now(), tz = snap && Number.isFinite(snap.tz) ? snap.tz : -420;   // minutes, as Date#getTimezoneOffset (Thailand: -420)
  const today = new Date(now - tz * 60000).toISOString().slice(0, 10);
  const r = handle(text, { snap, ln: lnPrune(ln, (snap && snap.ft) || 0), today, now, newId: () => now.toString(36) + Math.random().toString(36).slice(2, 8) });
  const w = r.writes || {};
  if (w.unlink) { await fs.del('lineu/' + lid); await fs.patch('users/' + uid + '/meta/line', { lid: '' }); }
  for (const t of w.add || []) await fs.patch('users/' + uid + '/tx/' + t.id, t);
  for (const id of w.del || []) await fs.del('users/' + uid + '/tx/' + id);
  if (w.ln) await fs.patch('users/' + uid + '/meta/line', { ln: JSON.stringify(w.ln) });
  return reply(env, ev.replyToken, r.reply, langOf(snap));
}

async function link(fs, env, token, lid, code) {
  const f = await fs.get('lfail/' + lid), now = Date.now();
  const fails = f && now - (f.t || 0) < 3600e3 ? (f.n || 0) : 0;
  if (fails >= 5) return reply(env, token, 'ลองรหัสผิดหลายครั้ง รอสักชั่วโมงแล้วลองใหม่', 'th');
  const k = await fs.get('lnk/' + code);
  if (!k || !k.u || !(k.exp > now)) {
    await fs.patch('lfail/' + lid, { n: fails + 1, t: fails ? f.t : now });
    return reply(env, token, 'รหัสไม่ถูกต้องหรือหมดอายุ ขอรหัสใหม่ในแอป: ตั้งค่า › LINE', 'th');
  }
  await fs.del('lnk/' + code);
  await fs.patch('lineu/' + lid, { u: k.u });
  await fs.patch('users/' + k.u + '/meta/line', { lid });
  if (f) await fs.del('lfail/' + lid);
  const meta = await fs.get('users/' + k.u + '/meta/line');
  let lang = 'th'; try { lang = langOf(meta && meta.s ? JSON.parse(meta.s) : null); } catch (e) { /* keep Thai */ }
  return reply(env, token, (lang === 'th' ? 'เชื่อมกับ Lemoney แล้ว ✓\n\n' : 'Linked to Lemoney ✓\n\n') + handle('help', { snap: { lang } }).reply, lang);
}

async function reply(env, token, text, lang) {
  const items = quick(lang).map(label => ({ type: 'action', action: { type: 'message', label, text: label } }));
  const r = await fetch('https://api.line.me/v2/bot/message/reply', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + env.LINE_CHANNEL_TOKEN },
    body: JSON.stringify({ replyToken: token, messages: [{ type: 'text', text: String(text).slice(0, 4900), quickReply: { items } }] })
  });
  if (!r.ok) console.log('reply failed', r.status, await r.text());
}

/* ---------- Firestore over REST, signed in as the service account ---------- */
let tokCache = { t: '', exp: 0 };
class Store {
  constructor(env) { this.sa = JSON.parse(env.PRICE_BOT_SA || '{}'); this.base = 'https://firestore.googleapis.com/v1/projects/' + this.sa.project_id + '/databases/(default)/documents/'; }
  async token() {
    if (tokCache.t && tokCache.exp > Date.now() + 60e3) return tokCache.t;
    const now = Math.floor(Date.now() / 1000);
    const b64 = o => btoa(typeof o === 'string' ? o : String.fromCharCode(...new Uint8Array(o))).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
    const head = b64(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    const claim = b64(unescape(encodeURIComponent(JSON.stringify({ iss: this.sa.client_email, scope: 'https://www.googleapis.com/auth/datastore', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }))));
    const pem = this.sa.private_key.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
    const der = Uint8Array.from(atob(pem), c => c.charCodeAt(0));
    const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
    const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(head + '.' + claim));
    const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=' + encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer') + '&assertion=' + head + '.' + claim + '.' + b64(sig) });
    const j = await r.json();
    if (!j.access_token) throw new Error('token: ' + r.status);
    tokCache = { t: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000 };
    return tokCache.t;
  }
  async call(method, path, body) {
    const r = await fetch(this.base + path, { method, headers: { Authorization: 'Bearer ' + await this.token(), 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error('firestore ' + method + ' ' + r.status + ' ' + (await r.text()).slice(0, 200));
    return method === 'DELETE' ? true : r.json();
  }
  async get(path) { const d = await this.call('GET', path); return d ? plain(d.fields || {}) : null; }
  del(path) { return this.call('DELETE', path); }
  // writes only the fields given (the others stay); makes the document if it is not there
  patch(path, obj) { return this.call('PATCH', path + '?' + Object.keys(obj).map(k => 'updateMask.fieldPaths=' + encodeURIComponent(k)).join('&'), { fields: fields(obj) }); }
}
function val(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(val) } };
  if (typeof v === 'object') return { mapValue: { fields: fields(v) } };
  return { stringValue: String(v) };
}
const fields = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, val(v)]));
function unval(v) {
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(unval);
  if ('mapValue' in v) return plain(v.mapValue.fields || {});
  return null;
}
const plain = f => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, unval(v)]));

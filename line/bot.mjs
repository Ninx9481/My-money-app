// Lemoney on LINE: what the bot understands and what it answers. No network here: worker.mjs reads and writes Firestore and
// talks to LINE; this file only turns a message plus the user's snapshot into a reply and the writes to make (tested by test.mjs).
//
// The snapshot (users/{uid}/meta/line, field s) is written by the app after each sync while LINE is linked: balances per account
// (already worked out the app's way, friends' loans included), which ones are hidden, day totals, recent entries, the
// categories and the note -> category history. Entries made here are kept in field ln until a later snapshot includes them,
// so answers stay right between two syncs.

export const CASH = '__cash__';
const NONE = 'Uncategorized', TRAVEL = 'Travel', SUBSEP = ' · ';

// income words (from the app's quick add): "+", income words, "ได้/รับ…" at the start, "…ให้ / โอนมา" at the end
const QK_INCOME = /ขาย|เงินเดือน|โบนัส|ค่าจ้าง|ค่าแรง|รายได้|ปันผล|ดอกเบี้ย|เงินคืน|คืนเงิน|ฟรีแลนซ์|อั่งเปา|แต๊ะเอีย|ค่าคอม|คอมมิชชั่น|ทิป|ถูกหวย|ถูกรางวัล|ถูกลอตเตอรี่|เงินโอนเข้า|เงินเข้า|cashback|salary|bonus|income|refund|dividend|interest|commission|^(ได้|รับ)|(ให้|ให้มา|โอนมา|ส่งมา|โอนเข้า)$/i;
const QK_OUT = /^(จ่าย|ซื้อ|เลี้ยง|โอนให้|ให้)|จ่าย|ซื้อ|เลี้ยง/;
const NUM = /(\+\s*)?(?<![a-zA-Z\d.,])(\d[\d,]*(?:\.\d+)?)(k(?![a-zก-๙]))?(?![a-zA-Z\d])(?:\s*(?:บาท|บ\.|฿|baht|thb))?/gi;

const r2 = n => Math.round(n * 100) / 100;
const fmt = n => (n < 0 ? '-' : '') + '฿' + Math.abs(r2(n)).toLocaleString('en-US', { maximumFractionDigits: 2 });
const HB = '฿****';
const key = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
export const ymdAdd = (ymd, d) => { const t = new Date(ymd + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + d); return t.toISOString().slice(0, 10); };
const TH_MON = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const EN_MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dm = (ymd, th) => Number(ymd.slice(8, 10)) + ' ' + (th ? TH_MON : EN_MON)[Number(ymd.slice(5, 7)) - 1];

const TX = {
  th: {
    saved: 'จดแล้ว', undoHint: 'พิมพ์ "ยกเลิก" เพื่อลบรายการล่าสุด', undone: 'ลบรายการล่าสุดแล้ว', nothingUndo: 'ไม่มีรายการจากไลน์ให้ลบ',
    total: 'รวมทุกบัญชี', cash: 'เงินสด', noAcct: 'ไม่พบบัญชีชื่อนี้', today: 'วันนี้', month: 'รอบเดือนนี้', spent: 'ใช้ไป', got: 'รายรับ',
    recent: 'รายการล่าสุด', none: 'ยังไม่มีรายการ', noSnap: 'เปิดแอป Lemoney หนึ่งครั้งเพื่อเตรียมข้อมูลให้ไลน์ แล้วลองอีกครั้ง',
    linked: 'เชื่อมกับ Lemoney แล้ว ✓', unlinked: 'เลิกเชื่อมกับ Lemoney แล้ว', badCode: 'รหัสไม่ถูกต้องหรือหมดอายุ ขอรหัสใหม่ในแอป: ตั้งค่า › LINE',
    tooMany: 'ลองรหัสผิดหลายครั้ง รอสักชั่วโมงแล้วลองใหม่',
    notLinked: 'ยังไม่ได้เชื่อมบัญชี\nเปิดแอป Lemoney › ตั้งค่า › LINE แล้วพิมพ์รหัส 6 หลักที่ได้ในแชตนี้',
    help: 'พิมพ์ได้แบบนี้\n• กาแฟ 60 · จดรายจ่าย\n• ข้าว 50 น้ำ 15 · หลายรายการ\n• +เงินเดือน 30000 · รายรับ\n• ข้าว 80 เมื่อวาน · ย้อนวัน\n• ข้าว 80 จาก KBank · เลือกบัญชี\n\nคำสั่ง: ยอด · ยอด ชื่อบัญชี · วันนี้ · เดือนนี้ · ล่าสุด · ยกเลิก · เลิกเชื่อม',
    q: ['ยอด', 'วันนี้', 'เดือนนี้', 'ล่าสุด', 'ยกเลิก'], items: n => n + ' รายการ'
  },
  en: {
    saved: 'Saved', undoHint: 'Type "undo" to remove the last one', undone: 'Removed the last entry', nothingUndo: 'Nothing from LINE to remove',
    total: 'All accounts', cash: 'Cash', noAcct: 'No account with that name', today: 'Today', month: 'This month', spent: 'Spent', got: 'Income',
    recent: 'Recent', none: 'No entries yet', noSnap: 'Open the Lemoney app once to get LINE ready, then try again',
    linked: 'Linked to Lemoney ✓', unlinked: 'Unlinked from Lemoney', badCode: 'That code is wrong or has expired. Get a new one in the app: Settings › LINE',
    tooMany: 'Too many wrong codes. Wait an hour and try again.',
    notLinked: 'Not linked yet.\nIn the Lemoney app open Settings › LINE, then type the 6-digit code here.',
    help: 'Type things like\n• coffee 60 · an expense\n• rice 50 water 15 · several\n• +salary 30000 · income\n• lunch 80 yesterday · an earlier day\n• lunch 80 from KBank · pick the account\n\nCommands: balance · balance name · today · month · recent · undo · unlink',
    q: ['balance', 'today', 'month', 'recent', 'undo'], items: n => n + (n === 1 ? ' entry' : ' entries')
  }
};
export const langOf = snap => (snap && snap.lang === 'en') ? 'en' : 'th';
export const quick = lang => TX[lang].q;

const CMDS = [
  ['bal', /^(ยอด(?:เงิน|คงเหลือ)?|balance|bal)(?:\s+(.+))?$/i],
  ['today', /^(วันนี้|today)$/i],
  ['month', /^(เดือนนี้|รอบนี้|month|this month)$/i],
  ['recent', /^(ล่าสุด|รายการล่าสุด|recent|last)$/i],
  ['undo', /^(ยกเลิก|ลบล่าสุด|undo)$/i],
  ['unlink', /^(เลิกเชื่อม|ยกเลิกการเชื่อม|unlink)$/i],
  ['help', /^(ช่วย|ช่วยด้วย|เมนู|วิธีใช้|help|menu|\?|？)$/i]
];
export function command(text) {
  const t = String(text || '').trim().replace(/\s+/g, ' ');
  if (/^\d{6}$/.test(t)) return { cmd: 'link', code: t };
  for (const [cmd, re] of CMDS) { const m = t.match(re); if (m) return { cmd, arg: (m[2] || '').trim() }; }
  return null;
}

/* ---------- entries made here, not yet in the snapshot ----------
   ln: [{ id, d (date), t (type), a (amount), ac (account key or CASH), n (note), c (category shown), at (created, ms), del, dt }]
   An entry is in the snapshot when it was made before the app read the entries for it (s.ft), and a removal is in it when it
   happened before then too. What still has to be added to (or taken off) the snapshot's numbers: */
export function lnDelta(e, ft) {
  const inSnap = e.at < ft && !(e.del && e.dt < ft);
  return (e.del ? 0 : 1) - (inSnap ? 1 : 0);
}
export const lnPrune = (ln, ft) => (ln || []).filter(e => !(e.at < ft && (!e.del || e.dt < ft))).slice(-30);

// the numbers the app sent, with LINE's own entries applied
export function view(snap, ln) {
  const acc = (snap.acc || []).map(a => Object.assign({}, a));
  const days = Object.assign({}, snap.days || {});
  const rec = (snap.rec || []).slice();
  (ln || []).forEach(e => {
    const k = lnDelta(e, snap.ft || 0); if (!k) return;
    const sgn = (e.t === 'income' ? 1 : -1) * k;
    let a = acc.find(x => x.k === e.ac);
    if (!a) { a = { k: e.ac, n: e.ac, p: '', b: 0, h: false }; acc.push(a); }
    a.b = r2(a.b + sgn * e.a);
    const d = days[e.d] ? days[e.d].slice() : [0, 0];
    d[e.t === 'income' ? 1 : 0] = r2(d[e.t === 'income' ? 1 : 0] + k * e.a);
    days[e.d] = d;
    if (k > 0) rec.unshift({ id: e.id, d: e.d, t: e.t, a: e.a, n: e.n, c: e.c, ac: e.ac, at: e.at });
  });
  const gone = new Set((ln || []).filter(e => e.del).map(e => e.id));
  return { acc, days, rec: rec.filter(r => !gone.has(r.id)) };
}

const acctName = (snap, k, lang) => k === CASH ? TX[lang].cash : ((snap.acc || []).find(a => a.k === k) || {}).n || k;

/* ---------- reading "ข้าว 50 น้ำ 15 เมื่อวาน จาก KBank" ---------- */
export function parse(text, snap, today) {
  let s = String(text || '').replace(/[๐-๙]/g, c => String(c.charCodeAt(0) - 0x0E50)).replace(/\s+/g, ' ').trim();
  let date = today;
  const dw = [[/เมื่อวานซืน|day before yesterday/i, -2], [/เมื่อวาน|yesterday/i, -1], [/วันนี้|today/i, 0]];
  for (const [re, d] of dw) if (re.test(s)) { date = ymdAdd(today, d); s = s.replace(re, ' '); break; }
  // the account: "จาก KBank", "ด้วย MAKE", "@เงินสด" (names from the user's own list; the longest that fits wins)
  let acct = '';
  const names = [];
  (snap.acc || []).forEach(a => { if (a.k === CASH) return; names.push([a.k, a.k]); names.push([a.n, a.k]); if (a.p) names.push([a.k.slice(a.p.length + SUBSEP.length), a.k]); });
  names.push(['เงินสด', CASH], ['cash', CASH]);
  names.sort((x, y) => y[0].length - x[0].length);
  const lower = s.toLowerCase();
  for (const [nm, k] of names) {
    if (!nm) continue;
    const esc = nm.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const m = lower.match(new RegExp('(?:^|\\s)(?:จาก|ด้วย|ใช้|from|with|@)\\s*' + esc + '(?=\\s|$)'));
    if (m) { acct = k; s = (s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim(); break; }
  }
  const items = [];
  let last = 0, m;
  NUM.lastIndex = 0;
  while ((m = NUM.exec(s))) {
    const before = s.slice(last, m.index); last = NUM.lastIndex;
    const amount = r2(parseFloat(m[2].replace(/,/g, '')) * (m[3] ? 1000 : 1));
    if (!(amount > 0)) continue;
    const plus = !!m[1] || /\+\s*$/.test(before);
    const name = before.replace(/^[\s+,;:·•\-–—/|]+|[\s+,;:·•\-–—/|=]+$/g, '').replace(/^(และ|กับ|แล้วก็|แล้ว|and)\s*/i, '').trim();
    items.push(Object.assign({ name, amount, date }, guess(name, plus, snap)));
  }
  return { items, acct };
}

// the category: as this note was filed before, else the shared model mapped to the user's lists by the app (snap.km), else none
let cataiRef = null, modelRef = null;
export function useModel(catai, model) { cataiRef = catai; modelRef = model; }
export function guess(name, plus, snap) {
  const h = (snap.hist || {})[key(name)];
  if (h && (!plus || h[0] === 'income')) return { type: h[0], travel: !!h[1], cat: h[2] };
  const income = plus || (QK_INCOME.test(name) && !QK_OUT.test(name));
  if (name && cataiRef && modelRef) {
    const gp = cataiRef.predict(modelRef, name).filter(o => !income || o.c[0] === 'i');
    const top = gp[0], km = (snap.km || {})[top && top.c];
    if (top && top.known && km && top.p >= (income ? 0.3 : 0.5) && (km[0] === 'income') === income) return { type: km[0], travel: !!km[1], cat: km[2] };
  }
  return { type: income ? 'income' : 'expense', travel: false, cat: '' };
}

/* ---------- one message -> { reply, writes } ----------
   ctx: { snap (or null), ln, today (YYYY-MM-DD in the user's time zone), now (ms), newId() }
   writes: { add: [tx docs], del: [tx ids], ln (the new list), unlink: true } */
export function handle(text, ctx) {
  const snap = ctx.snap, lang = langOf(snap), L = TX[lang], th = lang === 'th';
  const c = command(text);
  if (c && c.cmd === 'help') return { reply: L.help };
  if (c && c.cmd === 'unlink') return { reply: L.unlinked, writes: { unlink: true } };
  if (!snap) return { reply: L.noSnap };
  const ln = ctx.ln || [];
  const v = view(snap, ln);
  if (c && c.cmd === 'bal') return { reply: balText(snap, v, c.arg, lang) };
  if (c && (c.cmd === 'today' || c.cmd === 'month')) {
    let s0 = ctx.today, s1 = ctx.today, title = L.today + ' · ' + dm(ctx.today, th);
    if (c.cmd === 'month') {
      let cs = snap.cs, ce = snap.ce;
      if (!cs || ctx.today < cs || ctx.today > ce) { cs = ctx.today.slice(0, 8) + '01'; ce = ymdAdd(ymdAdd(cs, 32).slice(0, 8) + '01', -1); }
      s0 = cs; s1 = ce; title = L.month + ' · ' + dm(cs, th) + ' – ' + dm(ce, th);
    }
    let e = 0, i = 0;
    Object.keys(v.days).forEach(d => { if (d >= s0 && d <= s1) { e += v.days[d][0] || 0; i += v.days[d][1] || 0; } });
    const lines = [title, L.spent + ' ' + fmt(e)];
    if (i) lines.push(L.got + ' ' + fmt(i));
    if (c.cmd === 'today') { const list = v.rec.filter(r => r.d === ctx.today).slice(0, 8); if (list.length) lines.push('', ...list.map(r => recLine(snap, r, lang, false))); }
    return { reply: lines.join('\n') };
  }
  if (c && c.cmd === 'recent') {
    const list = v.rec.slice().sort((a, b) => (b.d + String(b.at || '')).localeCompare(a.d + String(a.at || ''))).slice(0, 6);
    return { reply: list.length ? [L.recent, ...list.map(r => recLine(snap, r, lang, true))].join('\n') : L.none };
  }
  if (c && c.cmd === 'undo') {
    const e = ln.slice().reverse().find(x => !x.del);
    if (!e) return { reply: L.nothingUndo };
    const nl = ln.map(x => x === e ? Object.assign({}, x, { del: 1, dt: ctx.now }) : x);
    return { reply: L.undone + '\n' + (e.n || '-') + ' ' + fmt(e.a), writes: { del: [e.id], ln: lnPrune(nl, snap.ft || 0) } };
  }
  const p = parse(text, snap, ctx.today);
  if (!p.items.length) return { reply: L.help };
  const acct = p.acct || snap.da || ((snap.acc || []).find(a => a.k !== CASH) || {}).k || CASH;
  const add = [], nl = ln.slice();
  p.items.forEach((it, k) => {
    const cash = acct === CASH, id = ctx.newId(), at = ctx.now + k;
    const cat = it.cat || NONE;
    add.push({ id, date: it.date, type: it.type, amount: it.amount, method: cash ? 'cash' : 'account', account: cash ? '' : acct,
      category: it.travel ? TRAVEL : cat, sub: it.travel ? cat : '', note: it.name, travel: it.travel ? 1 : 0, createdAt: new Date(at).toISOString(), rc: 0 });
    nl.push({ id, d: it.date, t: it.type, a: it.amount, ac: acct, n: it.name, c: (snap.cn || {})[cat] || cat, at });
  });
  const lines = [L.saved + (add.length > 1 ? ' ' + L.items(add.length) : '') + ' ✓'];
  nl.slice(-add.length).forEach(e => lines.push((e.t === 'income' ? '+' : '') + (e.n || '-') + ' ' + fmt(e.a) + ' · ' + (e.c === NONE ? (th ? 'ไม่ระบุหมวด' : 'No category') : e.c) + (e.d !== ctx.today ? ' · ' + dm(e.d, th) : '')));
  lines.push((th ? 'บัญชี ' : 'Account ') + acctName(snap, acct, lang), '', L.undoHint);
  return { reply: lines.join('\n'), writes: { add, ln: lnPrune(nl, snap.ft || 0) } };
}

function recLine(snap, r, lang, withDate) {
  const th = lang === 'th';
  return (withDate ? dm(r.d, th) + ' ' : '') + (r.n || r.c || '-') + ' ' + (r.t === 'income' ? '+' : '-') + fmt(r.a).replace('-', '') + ' (' + acctName(snap, r.ac, lang) + ')';
}

// balances: each account with its pockets; hidden ones (and, if the user chose so, totals that include them) show ฿****
function balText(snap, v, arg, lang) {
  const L = TX[lang], ht = !!snap.ht;
  const kids = k => v.acc.filter(a => a.p === k);
  const tot = a => r2(a.b + kids(a.k).reduce((s, x) => s + x.b, 0));
  const hid = a => a.h || (ht && kids(a.k).some(x => x.h));
  const show = (a, indent) => (indent ? '   · ' : '') + (a.k === CASH ? L.cash : a.n) + '  ' + (indent ? (a.h ? HB : fmt(a.b)) : (hid(a) ? HB : fmt(tot(a))));
  const tops = v.acc.filter(a => !a.p && (a.k !== CASH || a.b));
  if (arg) {
    const q = key(arg), hit = v.acc.find(a => key(a.n) === q || key(a.k) === q) || v.acc.find(a => key(a.n).includes(q) || key(a.k).includes(q));
    if (!hit) return L.noAcct;
    const top = hit.p ? v.acc.find(a => a.k === hit.p) || hit : hit;
    if (hit !== top) return show(hit, false) + '\n(' + top.n + ')';
    return [show(top, false), ...kids(top.k).map(x => show(x, true))].join('\n');
  }
  const total = r2(v.acc.reduce((s, a) => s + a.b, 0));
  const anyHid = v.acc.some(a => a.h);
  const lines = [L.total + '  ' + (ht && anyHid ? HB : fmt(total)), ''];
  tops.forEach(a => { lines.push(show(a, false)); kids(a.k).forEach(x => lines.push(show(x, true))); });
  return lines.join('\n');
}

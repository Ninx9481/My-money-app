(() => {
'use strict';

/* ================= helpers ================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode / full */ } }
};
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const NF = new Intl.NumberFormat('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const money = n => NF.format(n);
const baht = n => (n < 0 ? '-' : '') + '฿' + money(Math.abs(n));

const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseYmd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const todayStr = () => ymd(new Date());

// date formats follow the app language (Thai uses Gregorian years, not Buddhist)
const mkF = o => { const c = {}; return { format: d => { const l = curLang(); return (c[l] || (c[l] = new Intl.DateTimeFormat(l === 'th' ? 'th-TH-u-ca-gregory' : 'en-GB', o))).format(d); } }; };
const F_FULL = mkF({ weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const F_DM = mkF({ day: 'numeric', month: 'short' });
const F_M = mkF({ month: 'short' });
const F_W = mkF({ weekday: 'short' });
const F_MONTH = mkF({ month: 'long', year: 'numeric' });
const F_Y = mkF({ year: 'numeric' });

function dateLabel(s) {
  if (s === todayStr()) return 'Today';
  if (s === ymd(addDays(new Date(), -1))) return 'Yesterday';
  const d = parseYmd(s);
  return F_DM.format(d) + (d.getFullYear() !== new Date().getFullYear() ? ' ' + F_Y.format(d) : '');
}

const EMO = /^(\p{Extended_Pictographic}[\p{Extended_Pictographic}️‍\p{Emoji_Modifier}]*)\s*(.*)$/u;
function parseItem(s) {
  s = String(s).trim();
  const m = s.match(EMO);
  if (m && m[2]) return { icon: m[1], name: m[2].trim() };
  return { icon: '', name: s };
}

/* ================= constants / defaults ================= */
const TRAVEL = 'Travel';
const TO_CASH = '@cash';        // marks cash as the destination of a transfer (stored in the 'sub' column)
const CASH_KEY = '__cash__';
const NONE = 'Uncategorized';

const DEFAULTS = {
  accounts: ['Main account', 'Second account'],
  expense: ['🍜 Food', '☕ Coffee & drinks', '🛒 Groceries', '🏠 Rent & housing', '💡 Bills & internet', '🛍️ Shopping', '💊 Health', '🎬 Entertainment', '🎁 Gifts & donations', '📚 Education', '🧾 Other'],
  income: ['💼 Salary', '🧑‍💻 Side income', '🎁 Gifts received', '📈 Interest & investments', '💰 Other'],
  travel: ['🚇 BTS/MRT', '✈️ Airport Link', '🚕 Taxi/Grab', '🏍️ Motorcycle taxi', '🚌 Bus/Songthaew', '⛽ Fuel', '🛣️ Tolls & parking', '🧳 Other'],
  merchants: ['🛵 Grab', '🛍️ Shopee', '🛵 LINE MAN', '🏪 7-Eleven', '☕ Starbucks'],
  people: []
};

// The first (Thai) version of the app saved these default lists to the sheet.
// If a list is still exactly the old default, it is swapped for the English one.
const LEGACY_DEFAULTS = {
  accounts: ['บัญชีหลัก', 'บัญชีรอง'],
  expense: ['🍜 อาหาร', '☕ กาแฟ/เครื่องดื่ม', '🛒 ของใช้', '🏠 ที่พัก/ค่าเช่า', '💡 ค่าน้ำ/ไฟ/เน็ต', '🛍️ ช้อปปิ้ง', '💊 สุขภาพ', '🎬 บันเทิง', '🎁 ของขวัญ/ทำบุญ', '📚 การเรียน', '🧾 อื่นๆ'],
  income: ['💼 เงินเดือน', '🧑‍💻 งานเสริม', '🎁 ได้รับ/ของขวัญ', '📈 ดอกเบี้ย/ลงทุน', '💰 อื่นๆ'],
  travel: ['🚇 BTS/MRT', '✈️ แอร์พอร์ตลิงก์', '🚕 แท็กซี่/แกร็บ', '🏍️ วินมอไซค์', '🚌 รถเมล์/สองแถว', '⛽ น้ำมัน', '🛣️ ทางด่วน/ที่จอดรถ', '🧳 อื่นๆ']
};
// Old entries saved with Thai default names are displayed in English.
const LEGACY_NAMES = {
  'อาหาร': 'Food', 'กาแฟ/เครื่องดื่ม': 'Coffee & drinks', 'ของใช้': 'Groceries', 'ที่พัก/ค่าเช่า': 'Rent & housing',
  'ค่าน้ำ/ไฟ/เน็ต': 'Bills & internet', 'ช้อปปิ้ง': 'Shopping', 'สุขภาพ': 'Health', 'บันเทิง': 'Entertainment',
  'ของขวัญ/ทำบุญ': 'Gifts & donations', 'การเรียน': 'Education', 'อื่นๆ': 'Other',
  'เงินเดือน': 'Salary', 'งานเสริม': 'Side income', 'ได้รับ/ของขวัญ': 'Gifts received', 'ดอกเบี้ย/ลงทุน': 'Interest & investments',
  'แท็กซี่/แกร็บ': 'Taxi/Grab', 'วินมอไซค์': 'Motorcycle taxi', 'รถเมล์/สองแถว': 'Bus/Songthaew', 'น้ำมัน': 'Fuel', 'ทางด่วน/ที่จอดรถ': 'Tolls & parking',
  'เดินทาง': TRAVEL, 'ไม่ระบุ': NONE, 'เงินสด': 'Cash', 'บัญชีหลัก': 'Main account', 'บัญชีรอง': 'Second account', 'บัญชี': 'Account'
};
const tn = name => LEGACY_NAMES[name] || name;

function migrate(s) {
  let changed = false;
  const out = Object.assign({}, s);
  Object.keys(LEGACY_DEFAULTS).forEach(k => {
    if (JSON.stringify(out[k]) === JSON.stringify(LEGACY_DEFAULTS[k])) { out[k] = DEFAULTS[k].slice(); changed = true; }
  });
  return { s: out, changed };
}

/* ================= state ================= */
let cfg = Object.assign({ url: '', key: '', theme: 'auto', lang: 'auto', weekStart: 1, faceLock: false, notify: false, sumWeek: false, sumMonth: false }, LS.get('cfg', {}));
/* ---------- language: Thai when the device is Thai (or chosen), otherwise English ---------- */
function curLang() {
  if (cfg.lang === 'th' || cfg.lang === 'en') return cfg.lang;
  const l = (window.__deviceLang || navigator.language || 'en').toLowerCase();
  return l.indexOf('th') === 0 ? 'th' : 'en';
}
const REV = {};   // Thai text -> original, so a tapped chip can be matched back to the stored name
function T(x) {
  if (typeof x !== 'string' || curLang() !== 'th' || !window.I18N) return x;
  const r = window.I18N.tr(x);
  if (r !== x) REV[r] = x;
  return r;
}
const NO_TR = new Set(['id', 'type', 'vk', 'mode', 'method', 'v', 'page', 'step', 'kind', 'action', 'token', 'style', 'sel', 'theme', 'bg', 'colors', 'accent', 'date', 'from', 'to', 'symbol', 'lang', 'tap', 'del', 'move', 'kbd', 'email', 'url', 'key', 'avatar', 'photo']);
function trDeep(o, k) {
  if (typeof o === 'string') return NO_TR.has(k) ? o : T(o);
  if (Array.isArray(o)) return o.map(x => trDeep(x, k));
  if (o && typeof o === 'object') { const r = {}, raw = o.type === 'field'; for (const kk in o) r[kk] = (raw && kk === 'value') ? o[kk] : trDeep(o[kk], kk); return r; }
  return o;
}
window.T = T; window.curLang = curLang;
// read-only snapshot for the web dashboard widgets (webui.js)
window.LMDATA = () => ({
  bal: balances().map(r => ({ name: r.name, bal: r.bal })), tx: tx.map(t => ({ date: t.date, type: t.type, amount: t.amount, category: t.category, note: t.note, method: t.method, account: t.account })),
  subs: sortedSubs().map(x => ({ name: x.name, amt: curAmt(x), days: daysUntil(x.next), cat: x.cat || '', monthly: isCard(x) ? x.plan[0] : (x.cycle === 'year' ? x.amount / 12 : x.amount) })),
  people: peopleStat().map(p => ({ name: p.name, bal: p.bal })), baht, money
});
const unT = v => (typeof v === 'string' && REV[v] !== undefined) ? REV[v] : v;
let settings = Object.assign({}, DEFAULTS, LS.get('settings', {}));
let tx = LS.get('tx', []);
let queue = LS.get('queue', []);
let inflight = null;

const ui = {
  page: 'entry',
  mode: 'expense',            // expense | income | travel
  method: 'account',          // account | cash | card
  card: '',
  account: LS.get('lastAccount', ''),
  category: '',
  merchant: '', merOpen: false,   // shop / app picked on the Add page (saved at the start of the note)
  date: todayStr(),
  range: 'day',
  anchor: new Date(),
  entriesOpen: LS.get('entriesOpen', false),
  from: '', to: '',
  recentN: 50, q: '', billTab: 'all', cmpMode: 'same', topMode: 'total', budEdit: false, budDraft: {}, settingsSub: '',
  balEdit: false,
  accOpen: false, catOpen: false,   // Add page: show every account / category, or only the starred ones
  debtView: 'person',   // Debts tab: By person | By item
  sumView: 'balance'   // the merged Summary tab: Balance | Summary (opens on Balance)
};

const saveCfg = () => LS.set('cfg', cfg);
const saveSettingsLocal = () => LS.set('settings', settings);
const saveTx = () => LS.set('tx', tx);
const saveQueue = () => LS.set('queue', queue);

{ // one-time migration of old Thai defaults
  const m = migrate(settings);
  if (m.changed) {
    settings = m.s; saveSettingsLocal();
    queue = queue.filter(o => o.op !== 'saveSettings');
    queue.push({ op: 'saveSettings', settings }); saveQueue();
  }
}

{ // one-time: add the Airport Link travel type to a list that was saved before it existed
  if (!LS.get('migARL', false) && Array.isArray(settings.travel)) {
    LS.set('migARL', true);
    if (!settings.travel.some(x => /ARL|Airport|แอร์พอร์ต/i.test(String(x)))) {
      const arr = settings.travel.slice();
      let at = -1; arr.forEach((x, i) => { if (/BTS|MRT/i.test(String(x))) at = i; });
      arr.splice(at + 1, 0, '✈️ Airport Link');
      settings = Object.assign({}, settings, { travel: arr }); saveSettingsLocal();
      queue = queue.filter(o => o.op !== 'saveSettings');
      queue.push({ op: 'saveSettings', settings }); saveQueue();
    }
  }
}

/* ================= theme ================= */
const COLORS = { light: '#f4f2ed', dark: '#0e0f13' };
function applyTheme() {
  const r = document.documentElement;
  if (cfg.theme === 'auto') r.removeAttribute('data-theme'); else r.setAttribute('data-theme', cfg.theme);
  $$('meta[name="theme-color"]').forEach(m => {
    if (m.dataset.media === undefined) m.dataset.media = m.getAttribute('media') || '';
    if (cfg.theme === 'auto') {
      m.setAttribute('media', m.dataset.media);
      m.setAttribute('content', m.dataset.media.includes('dark') ? COLORS.dark : COLORS.light);
    } else {
      m.setAttribute('media', 'all');
      m.setAttribute('content', COLORS[cfg.theme]);
    }
  });
}
// System appearance changed (or the native side dropped its Light/Dark override when switching to Auto):
// the web view only learns the new scheme after the native change, so re-apply and re-send colors to the native UI.
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
  applyTheme();
  colorCache = { key: '', v: null };
  pushChrome();
  setTimeout(pushChrome, 150);
});

/* ================= toast ================= */
let toastTimer;
function toastKind(m) {      // ok (green ✓) · warn (orange !) · err (red ✕): picks the icon of the iPhone app's glass toast
  m = String(m);
  if (/^✓|^(Saved|Deleted|Synced|Signed|Recorded|Uploaded|Restored|Settings saved|Budget saved|Marked|Slip read|Reset|Defaults)/i.test(m)) return 'ok';
  if (/couldn't|can't|didn't|isn't a|unavailable|error|failed|wrong/i.test(m)) return 'err';
  return 'warn';
}
function toast(msg) {
  const kind = toastKind(msg);
  msg = T(msg);
  const nh = NATIVE && chromeH();
  if (nh) { nh.postMessage({ toast: String(msg), kind }); return; }   // in the iPhone app every toast is native
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2000);
}

/* ================= icon maps ================= */
function maps() {
  const mk = (list, fallback) => { const m = {}; list.forEach(s => { const p = parseItem(s); m[p.name] = p.icon || fallback || ''; }); return m; };
  return { expense: mk(settings.expense), income: mk(settings.income), travel: mk(settings.travel), accounts: mk(settings.accounts, '🏦') };
}
const ic = (map, raw) => map[raw] || map[tn(raw)] || '';
const acctIcon = (mp, name) => ic(mp.accounts, name) || '🏦';

function itemInfo(t, mp) {
  if (t.type === 'transfer') return { icon: '🔁', title: 'Transfer' };
  if (t.travel) return { icon: ic(mp.travel, t.sub) || '🚌', title: tn(t.sub) || TRAVEL };
  if (t.type === 'income') return { icon: ic(mp.income, t.category) || '💰', title: tn(t.category) || 'Income' };
  return { icon: ic(mp.expense, t.category) || (tn(t.category) === TRAVEL ? '🚌' : '🏷️'), title: tn(t.category) || NONE };
}

function itemHTML(t, mp, showDate) {
  const info = itemInfo(t, mp);
  const end = (cash, name) => cash ? 'Cash' : (tn(acctLabel(name)) || 'Account');
  const way = t.type === 'transfer' ? end(t.method === 'cash', t.account) + ' → ' + end(t.sub === TO_CASH, t.sub) : end(t.method === 'cash', t.account);
  const sub = [showDate ? dateLabel(t.date) : '', way, t.note].filter(Boolean).map(esc).join(' · ');
  const sign = t.type === 'transfer' ? '' : t.type === 'income' ? '+' : '−';
  return `<div class="item" data-edit="${esc(t.id)}">
    <div class="ico">${esc(info.icon)}</div>
    <div class="mid"><div class="t">${esc(info.title)}</div><div class="s">${sub}</div></div>
    <div class="amt ${t.type}">${sign}${money(t.amount)}</div>
    <button class="del" type="button" data-del="${esc(t.id)}" aria-label="Delete">✕</button>
  </div>`;
}

const sortTx = arr => arr.slice().sort((a, b) => (b.date.localeCompare(a.date)) || String(b.createdAt).localeCompare(String(a.createdAt)));

/* ================= entry page ================= */
function listFor(mode) { return mode === 'income' ? settings.income : mode === 'travel' ? settings.travel : settings.expense; }
const accountNames = () => settings.accounts.map(a => parseItem(a).name);
/* credit cards: a card is stored on an entry as account "card:<name>" (method stays "account", so every sheet/backend keeps it) */
const CARD_PFX = 'card:';
const isCardAcct = a => String(a || '').startsWith(CARD_PFX);
const acctLabel = a => isCardAcct(a) ? String(a).slice(CARD_PFX.length) : a;
const cardsList = () => Array.isArray(settings.cards) ? settings.cards : [];
const cardNames = () => cardsList().map(c => c.name);
const cardKey = c => CARD_PFX + c.name;
function cardUsed(c, withPlans = true) {
  const k = cardKey(c); let u = Number(c.open) || 0;
  if (withPlans) subsList().forEach(x => { if (isCard(x) && x.acc === k) u += x.plan.reduce((a, v) => a + v, 0); });   // installments still to pay already use up the limit
  tx.forEach(t => {
    if (t.type === 'transfer') { if (t.sub === k) u -= t.amount; }
    else if (t.account === k) { if (t.type === 'income') u -= t.amount; else u += t.amount; }
  });
  return Math.round(u * 100) / 100;
}
function cardStatus(c) {
  const today = todayDate(), dc = Number(c.cutoff) || 0, dd = Number(c.due) || 0;
  const clamp = (y, m, d) => new Date(y, m, Math.min(d, new Date(y, m + 1, 0).getDate()));
  let lastCut = null, due = null;
  if (dc) { let cut = clamp(today.getFullYear(), today.getMonth(), dc); if (cut > today) cut = clamp(today.getFullYear(), today.getMonth() - 1, dc); lastCut = cut; }
  if (dd) {
    const base = lastCut || new Date(today.getFullYear(), today.getMonth(), 0);
    due = clamp(base.getFullYear(), base.getMonth(), dd);
    if (due <= base || (!lastCut && due < today)) due = clamp(base.getFullYear(), base.getMonth() + 1, dd);
  }
  const used = cardUsed(c), usedTx = cardUsed(c, false), limit = Number(c.limit) || 0, k = cardKey(c), cs = lastCut ? ymd(lastCut) : '';
  const fresh = lastCut ? tx.filter(t => t.type !== 'transfer' && t.type !== 'income' && t.account === k && t.date > cs).reduce((a, t) => a + t.amount, 0) : 0;
  const billed = Math.max(0, Math.round((usedTx - fresh) * 100) / 100), owedNow = Math.max(0, usedTx);
  return { used, owedNow, limit, avail: Math.round((limit - used) * 100) / 100, fresh: Math.round(fresh * 100) / 100, billed, lastCut, due, dueIn: due ? Math.round((due - today) / 86400000) : null };
}
// Starred items (Settings › list › ★) are the only chips the Add page shows until the chevron is tapped.
const favOf = key => ((settings.fav && settings.fav[key]) || []);
const merchantNames = () => (settings.merchants || DEFAULTS.merchants).map(m => parseItem(m).name);
function favChips(names, key, selected, open) {
  const fav = favOf(key).filter(n => names.includes(n));
  if (!fav.length) return names;                                   // nothing starred yet → show everything
  const vis = names.filter(n => fav.includes(n) || n === selected); // the picked item stays visible
  if (vis.length === names.length) return names;
  return open ? names.concat('__less__') : vis.concat('__more__');
}
function toggleFav(sub, i) {
  const raw = (draft[sub] || [])[i]; if (raw === undefined) return;
  const name = parseItem(raw).name;
  const cur = favOf(sub).slice();
  const at = cur.indexOf(name);
  if (at >= 0) cur.splice(at, 1); else cur.push(name);
  settings = Object.assign({}, settings, { fav: Object.assign({}, settings.fav || {}, { [sub]: cur }) });
  saveSettingsLocal();
  queue = queue.filter(o => o.op !== 'saveSettings');
  queue.push({ op: 'saveSettings', settings });
  saveQueue();
  pushChrome();
  sync();
}

function sizeAmount() {
  const a = $('#amount');
  $('#amountMirror').textContent = a.value || '0.00';   // hidden mirror = exact text width → number stays centred
}

function renderEntry() {
  $('#entryCard').className = 'card entry mode-' + ui.mode;
  $$('#modeSeg button').forEach(b => b.classList.toggle('on', b.dataset.mode === ui.mode));
  $$('#methodSeg button').forEach(b => b.classList.toggle('on', b.dataset.method === ui.method));
  const isTr = ui.mode === 'transfer';
  $('#methodGroup').hidden = isTr; $('#catGroup').hidden = isTr; $('#transferGroup').hidden = !isTr;

  const names = accountNames();
  if (!names.includes(ui.account)) ui.account = names[0] || '';
  const accRow = $('#accountRow');
  if (ui.method === 'account' && settings.accounts.length > 1) {
    accRow.innerHTML = settings.accounts.map((a, i) => {
      const p = parseItem(a);
      return `<button type="button" class="chip${p.name === ui.account ? ' on' : ''}" data-acc="${i}">${esc(p.name)}</button>`;
    }).join('');
  } else accRow.innerHTML = '';

  if (isTr) {
    const ends = [{ v: CASH_KEY, n: 'Cash' }].concat(accountNames().map(n => ({ v: n, n })));
    if (!ends.some(e => e.v === ui.from)) ui.from = ends.length > 1 ? ends[1].v : CASH_KEY;
    const toEnds = ends.concat(cardNames().map(n => ({ v: CARD_PFX + n, n })));
    if (!toEnds.some(e => e.v === ui.to) || ui.to === ui.from) ui.to = (toEnds.find(e => e.v !== ui.from) || {}).v || '';
    const row = (cur, attr) => ends.map(e => `<button type="button" class="chip${e.v === cur ? ' on' : ''}" data-${attr}="${esc(e.v)}">${esc(e.n)}</button>`).join('');
    $('#fromRow').innerHTML = row(ui.from, 'from');
    $('#toRow').innerHTML = toEnds.map(e => `<button type="button" class="chip${e.v === ui.to ? ' on' : ''}" data-to="${esc(e.v)}">${esc(e.n)}</button>`).join('');
  }
  $('#catLabel').textContent = ui.mode === 'travel' ? 'Travel type' : 'Category';
  $('#catChips').innerHTML = listFor(ui.mode).map((c, i) => {
    const p = parseItem(c);
    return `<button type="button" class="chip${p.name === ui.category ? ' on' : ''}" data-cat="${i}">${esc(p.name)}</button>`;
  }).join('');

  $('#saveBtn').textContent = ui.mode === 'transfer' ? 'Save transfer' : ui.mode === 'income' ? 'Save income' : ui.mode === 'travel' ? 'Save travel' : 'Save expense';
  $('#date').value = ui.date;
  $('#setupBanner').hidden = hasBackend();
  pushChrome();
}

function parseAmount(s) {
  const n = parseFloat(String(s).replace(/,/g, ''));
  return isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

function addEntry() {
  const amt = parseAmount($('#amount').value);
  if (!(amt > 0)) { toast('Enter an amount first'); if (NATIVE) { entryFocus++; pushChrome(); } else $('#amount').focus(); return; }
  const travel = ui.mode === 'travel';
  if (ui.mode !== 'transfer' && effMethod() === 'card' && !ui.card) { toast('Add a credit card in Settings first'); return; }
  if (ui.mode === 'transfer') {
    if (!ui.from || !ui.to || ui.from === ui.to) { toast('Pick two different accounts'); return; }
    const fc = ui.from === CASH_KEY;
    var tr = { method: fc ? 'cash' : 'account', account: fc ? '' : ui.from, category: 'Transfer', sub: ui.to === CASH_KEY ? TO_CASH : ui.to };
  }
  const t = {
    id: uid(),
    date: ui.date || todayStr(),
    type: ui.mode === 'income' ? 'income' : ui.mode === 'transfer' ? 'transfer' : 'expense',
    amount: amt,
    method: effMethod() === 'cash' ? 'cash' : 'account',
    account: effMethod() === 'account' ? ui.account : effMethod() === 'card' ? CARD_PFX + ui.card : '',
    category: travel ? TRAVEL : (ui.category || NONE),
    sub: travel ? ui.category : '',
    note: ((ui.mode === 'expense' || travel) && ui.merchant) ? [ui.merchant, $('#note').value.trim()].filter(Boolean).join(' · ') : $('#note').value.trim(),
    travel: travel ? 1 : 0,
    createdAt: new Date().toISOString()
  };
  if (tr) Object.assign(t, tr);
  tx.push(t);
  queue.push({ op: 'add', tx: t });
  saveTx(); saveQueue();
  if (ui.mode !== 'transfer') LS.set('lastAccount', ui.account);
  slipRemember(t);

  $('#amount').value = '';
  sizeAmount();
  $('#note').value = '';
  $('#amount').blur(); $('#note').blur();
  entryClear++; entryFill = ''; entryNote = '';
  ui.category = ''; ui.merchant = ''; ui.merOpen = false;
  ui.date = todayStr();
  renderEntry();
  toast('✓ Saved ' + baht(amt));
  sync();
  if (t.type === 'expense') budgetAlert(t);
}

function queueUpdate(t) {
  const k = queue.findIndex(o => (o.op === 'add' || o.op === 'update') && o.tx.id === t.id && o !== inflight);
  if (k >= 0) queue[k] = Object.assign({}, queue[k], { tx: t });   // fold into the not-yet-sent op
  else queue.push({ op: 'update', tx: t });
}

function dropTx(id) {
  tx = tx.filter(x => x.id !== id);
  queue = queue.filter(o => !(o.op === 'update' && o.tx.id === id && o !== inflight));
  const i = queue.findIndex(o => o.op === 'add' && o.tx.id === id);
  if (i >= 0 && queue[i] !== inflight) queue.splice(i, 1);
  else queue.push({ op: 'delete', id });
  saveTx(); saveQueue();
}
async function removeTx(id) {
  const t = tx.find(x => x.id === id);
  if (!t) return;
  const label = t.type === 'transfer' ? 'Transfer' : t.travel ? (tn(t.sub) || TRAVEL) : tn(t.category);
  const linked = debtsList().filter(x => x.link === id);   // a split bill: its debts go with it
  const r = await askAlert('Delete this entry?', `${t.type === 'income' ? '+' : t.type === 'transfer' ? '' : '−'}${money(t.amount)} · ${label}` +
    (linked.length ? '\nThis also removes the split with ' + linked.map(x => x.person).join(', ') + '.' : ''),
    [{ id: 'del', title: 'Delete', style: 'destructive' }, { id: 'no', title: 'Cancel', style: 'cancel' }]);
  if (r !== 'del' || !tx.some(x => x.id === id)) return;
  dropTx(id);
  if (linked.length) saveDebts(debtsList().filter(x => x.link !== id));
  render();
  toast('Deleted');
  sync();
}

/* ================= recent page ================= */
function searchText(t, mp) {
  const info = itemInfo(t, mp);
  return [info.title, t.type, t.note, tn(t.category), tn(t.sub === TO_CASH ? 'Cash' : acctLabel(t.sub)), t.method === 'cash' ? 'cash' : tn(acctLabel(t.account)), String(t.amount), money(t.amount)]
    .filter(Boolean).join(' ').toLowerCase();
}
function renderRecent() {
  const mp = maps();
  const q = ui.q.trim().toLowerCase();
  let sorted = sortTx(tx);
  if (q) sorted = sorted.filter(t => searchText(t, mp).includes(q));
  const shown = sorted.slice(0, ui.recentN);
  if (!shown.length) {
    $('#recentList').innerHTML = `<div class="card"><div class="empty">${q ? 'No matching entries' : 'No entries yet'}</div></div>`;
  } else {
    const groups = [];
    shown.forEach(t => {
      let g = groups[groups.length - 1];
      if (!g || g.date !== t.date) { g = { date: t.date, items: [] }; groups.push(g); }
      g.items.push(t);
    });
    $('#recentList').innerHTML = groups.map(g => {
      const dayExp = sum(sorted.filter(x => x.date === g.date && x.type === 'expense'));
      return `<div class="list-head"><h2>${esc(dateLabel(g.date))}</h2><span>${!q && dayExp ? 'Spent ' + baht(dayExp) : ''}</span></div>
        <div class="card list">${g.items.map(t => itemHTML(t, mp, false)).join('')}</div>`;
    }).join('');
  }
  $('#recentMore').hidden = sorted.length <= shown.length;
}

/* ================= debts page (web fallback: a plain list; adding happens in the iPhone app) ================= */
function renderDebtsWeb() {
  if (NATIVE) return;   // the iPhone app draws this page natively; no web content under the glass bars
  const ppl = peopleStat().filter(p => p.bal);
  $('#debtList').innerHTML = ppl.length ? ppl.map(p => `<div class="brow"><div class="mid"><div class="t">${esc(p.name)}</div><div class="s">${p.bal > 0 ? 'Owes you' : 'You owe'}</div></div>
    <div class="bv${p.bal < 0 ? ' neg' : ''}">${baht(Math.abs(p.bal))}</div></div>`).join('') : '<div class="empty">All settled</div>';
}

/* ================= balance page ================= */
const openingMap = () => (settings.opening && typeof settings.opening === 'object') ? settings.opening : {};
function balances() {
  const op = openingMap();
  const rows = new Map();
  const row = (key, name, editable) => { if (!rows.has(key)) rows.set(key, { key, name, editable, open: Number(op[key]) || 0, inc: 0, exp: 0 }); return rows.get(key); };
  accountNames().forEach(n => row(n, n, true));
  row(CASH_KEY, 'Cash', true);
  tx.forEach(t => {
    const side = (cash, name) => cash ? row(CASH_KEY, 'Cash', true) : row(tn(name) || 'Account', tn(name) || 'Account', false);
    if (t.type === 'transfer') {
      if (!isCardAcct(t.account)) side(t.method === 'cash', t.account).exp += t.amount;        // money leaves the source
      if (!isCardAcct(t.sub)) side(t.sub === TO_CASH, t.sub).inc += t.amount;                  // and arrives at the destination (a card payment only lowers the card's balance)
      return;
    }
    if (isCardAcct(t.account)) return;                                                          // spending on a card does not move any account until the card is paid
    const r = side(t.method === 'cash', t.account);
    if (t.type === 'income') r.inc += t.amount; else r.exp += t.amount;
  });
  debtsList().forEach(e => {   // money lent / borrowed / paid back moves an account too
    const o = Number(e.owed) || 0; if (!o) return;
    const nm = tn(e.acct) || 'Account';
    const r = e.acct === CASH_KEY ? row(CASH_KEY, 'Cash', true) : row(nm, nm, false);
    if (o > 0) r.exp += o; else r.inc += -o;
    if (e.paid && e.paidAcct) {   // settled: the money moved the other way on the account it was paid through
      const pn = tn(e.paidAcct) || 'Account';
      const pr = e.paidAcct === CASH_KEY ? row(CASH_KEY, 'Cash', true) : row(pn, pn, false);
      if (o > 0) pr.inc += o; else pr.exp += -o;
    }
  });
  Object.keys(op).forEach(k => { if (Number(op[k]) && k !== CASH_KEY) row(k, k, false); });
  const list = [...rows.values()].map(r => Object.assign(r, { bal: Math.round((r.open + r.inc - r.exp) * 100) / 100 }));
  // keep the configured order; cash last; unknown/removed accounts after the accounts
  const rank = r => r.key === CASH_KEY ? 2 : r.editable ? 0 : 1;
  list.sort((a, b) => rank(a) - rank(b));
  return list;
}

function renderBalance() {
  const list = balances();
  const total = Math.round(list.reduce((s, r) => s + r.bal, 0) * 100) / 100;
  $('#balTotal').textContent = baht(total);
  $('#balTotal').classList.toggle('neg', total < 0);
  $('#balSub').textContent = list.length > 1 ? 'Across ' + list.length + ' places' : '';
  $('#balHint').textContent = 'Balance = starting balance + all income − all expenses. Set starting balances in Settings.';
  $('#balList').innerHTML = list.map(r => {
    const sub = r.editable || r.open ? '' : 'Not in your account list';
    const detail = `In ${baht(r.inc)} · Out ${baht(r.exp)}` + (r.open ? ` · Start ${baht(r.open)}` : '');
    return `<div class="brow"><div class="mid"><div class="t">${esc(r.name)}</div><div class="s">${esc(sub || detail)}</div></div>
      <div class="bv${r.bal < 0 ? ' neg' : ''}">${baht(r.bal)}</div></div>`;
  }).join('');
}

// Starting balances are edited on the Settings page.
let openDraft = {};
function renderOpenList() {
  $$('#openList input[data-open]').forEach(i => { openDraft[i.dataset.open] = i.value; });   // keep what was typed
  const op = openingMap();
  const rows = (draft.accounts || []).map(a => ({ key: parseItem(a).name, name: parseItem(a).name })).concat([{ key: CASH_KEY, name: 'Cash' }]);
  $('#openList').innerHTML = rows.map(r => {
    const v = r.key in openDraft ? openDraft[r.key] : (op[r.key] || '');
    return `<div class="brow"><div class="mid"><div class="t">${esc(r.name)}</div></div>
      <input class="open-in" type="text" inputmode="decimal" autocomplete="off" placeholder="0" data-open="${esc(r.key)}" value="${esc(String(v))}" aria-label="Starting balance for ${esc(r.name)}"></div>`;
  }).join('');
}
function collectOpening() {
  const op = Object.assign({}, openingMap());
  $$('#openList input[data-open]').forEach(i => {
    const v = parseAmount(i.value);
    if (v) op[i.dataset.open] = v; else delete op[i.dataset.open];
  });
  return op;
}

/* ================= summary page ================= */
function periodOf(range, anchor) {
  if (range === 'day') return { s: ymd(anchor), e: ymd(anchor) };
  if (range === 'week') {
    const diff = (anchor.getDay() - cfg.weekStart + 7) % 7;
    const start = addDays(anchor, -diff);
    return { s: ymd(start), e: ymd(addDays(start, 6)), start };
  }
  if (range === 'month') {
    const y = anchor.getFullYear(), m = anchor.getMonth();
    return { s: ymd(new Date(y, m, 1)), e: ymd(new Date(y, m + 1, 0)), y, m };
  }
  const y = anchor.getFullYear();
  return { s: `${y}-01-01`, e: `${y}-12-31`, y };
}

function periodLabel(range, p) {
  if (range === 'day') return (p.s === todayStr() ? 'Today · ' : '') + F_FULL.format(parseYmd(p.s));
  if (range === 'week') {
    const a = parseYmd(p.s), b = parseYmd(p.e);
    const left = a.getMonth() === b.getMonth() ? String(a.getDate()) : F_DM.format(a);
    return `${left} – ${F_DM.format(b)} ${F_Y.format(b)}`;
  }
  if (range === 'month') return F_MONTH.format(new Date(p.y, p.m, 1));
  return String(p.y);
}

const isCurrent = p => p.s <= todayStr() && todayStr() <= p.e;
function shiftAnchor(dir) {
  const a = ui.anchor;
  if (dir > 0 && isCurrent(periodOf(ui.range, a))) return;   // no peeking into the future
  if (ui.range === 'day') ui.anchor = addDays(a, dir);
  else if (ui.range === 'week') ui.anchor = addDays(a, 7 * dir);
  else if (ui.range === 'month') ui.anchor = new Date(a.getFullYear(), a.getMonth() + dir, 1);
  else ui.anchor = new Date(a.getFullYear() + dir, a.getMonth(), Math.min(a.getDate(), 28));
}

const sum = (arr, f = x => x.amount) => arr.reduce((s, x) => s + f(x), 0);
function groupSum(arr, keyFn) {
  const m = new Map();
  arr.forEach(x => { const k = keyFn(x); m.set(k, (m.get(k) || 0) + x.amount); });
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

const COMP_COLORS = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)', 'var(--s5)', 'var(--s6)'];
// part-to-whole: ONE stacked bar + a legend that always names every segment and its value
function compParts(rows, total) {
  let list = rows.map(r => [r[0], r[1], false]);
  if (list.length > 6) {
    const rest = list.slice(6);
    list = list.slice(0, 6).concat([[rest.length === 1 ? rest[0][0] : 'Other', rest.reduce((a, r) => a + r[1], 0), true]]);
  }
  return list.map(([name, v, other], i) => {
    const pct = Math.round(v / total * 100);
    return { name, v, pct, other, ci: i, color: other ? 'var(--s-other)' : COMP_COLORS[i], tip: `${name} · ${baht(v)} · ${pct}%` };
  });
}
function compHTML(rows, total) {
  if (!rows.length || !total) return '<div class="empty">No data</div>';
  const parts = compParts(rows, total);
  const bar = parts.map(p => `<i data-tip="${esc(p.tip)}" style="flex:${p.v};background:${p.color}"></i>`).join('');
  const legend = parts.map(p => `<button type="button" class="lg" data-tip="${esc(p.tip)}"><span class="sw" style="background:${p.color}"></span><span class="nm">${esc(p.name)}</span><span class="pc">${p.pct}%</span><span class="vl">${baht(p.v)}</span></button>`).join('');
  return `<div class="stack">${bar}</div><div class="legend-list">${legend}</div><div class="tip">Tap a segment for details</div>`;
}

function hbRow(name, v, max, cls) {
  const w = max ? Math.max(v / max * 100, v ? 2 : 0) : 0;
  return `<div class="brk"><div class="h"><span>${esc(name)}</span><span>${baht(v)}</span></div><div class="track"><i class="${cls}" style="width:${w}%"></i></div></div>`;
}

/* ---- monthly budget ---- */
function budgets() {
  const b = settings.budgets || {};
  return { total: Number(b.total) || 0, cats: (b.cats && typeof b.cats === 'object') ? b.cats : {} };
}
/* ---- budget alert: once per level (80% / 100%) per month, for a category or the total ---- */
function budgetAlert(t) {
  const b = budgets(); if (!b.total && !Object.keys(b.cats).length) return;
  const month = String(t.date || '').slice(0, 7); if (!month) return;
  const key = t.travel ? TRAVEL : (tn(t.category) || NONE);
  const spentIn = pick => tx.filter(x => x.type === 'expense' && String(x.date).slice(0, 7) === month && pick(x)).reduce((s, x) => s + x.amount, 0);
  const items = [];
  const check = (id, name, budget, spent) => {
    if (!(budget > 0)) return;
    const pct = spent / budget, lv = pct >= 1 ? 100 : pct >= 0.8 ? 80 : 0;
    items.push({ id, name, budget, spent, pct, lv });
  };
  check('c:' + key, key, Number(b.cats[key]) || 0, spentIn(x => (x.travel ? TRAVEL : (tn(x.category) || NONE)) === key));
  check('total', 'Total', b.total, spentIn(() => true));
  const all = LS.get('budgetAlerts', {});
  const seen = all[month] || {};
  const fresh = items.filter(i => i.lv > (seen[i.id] || 0));
  items.forEach(i => { if (i.lv > (seen[i.id] || 0)) seen[i.id] = i.lv; });
  if (!fresh.length) return;
  all[month] = seen;
  Object.keys(all).sort().slice(0, -4).forEach(k => delete all[k]);   // keep the last few months only
  LS.set('budgetAlerts', all);
  const th = curLang() === 'th', hit = fresh.some(i => i.lv === 100);
  const lines = fresh.map(i => {
    const nm = th && i.name === 'Total' ? 'งบรวม' : i.name, p = Math.round(i.pct * 100);
    return th ? `${nm}: ใช้ไป ${p}% (${baht(i.spent)} จาก ${baht(i.budget)})` : `${nm}: ${p}% used (${baht(i.spent)} of ${baht(i.budget)})`;
  }).join('\n');
  setTimeout(() => askAlert(hit ? (th ? 'ใช้งบครบแล้ว' : 'Budget reached') : (th ? 'งบใกล้เต็มแล้ว' : 'Budget almost full'), lines, [{ id: 'ok', title: th ? 'ตกลง' : 'OK', style: 'default' }]), 450);
}

/* ---- savings goals (settings.goals, synced with the settings doc) ---- */
const goalsList = () => Array.isArray(settings.goals) ? settings.goals : [];
function saveGoals(arr) {
  settings = Object.assign({}, settings, { goals: arr });
  saveSettingsLocal();
  queue = queue.filter(o => o.op !== 'saveSettings');
  queue.push({ op: 'saveSettings', settings });
  saveQueue(); sync();
}
function goalInfo(g) {
  const bal = (balances().find(r => r.key === g.acct) || { bal: 0 }).bal;
  const target = Number(g.target) || 0, left = Math.max(target - bal, 0);
  const pct = target ? Math.max(0, Math.min(bal / target, 1)) : 0;
  let note = Math.round((target ? bal / target : 0) * 100) + '% · ' + baht(left) + ' to go', per = 0, past = false;
  const done = target > 0 && bal >= target;
  if (done) note = 'Goal reached';
  else if (g.date) {
    const now = new Date(), d = parseYmd(g.date);
    const months = (d.getFullYear() - now.getFullYear()) * 12 + d.getMonth() - now.getMonth() + (d.getDate() >= now.getDate() ? 1 : 0);
    past = d < parseYmd(todayStr());
    if (!past) per = Math.ceil(left / Math.max(months, 1));
    note += past ? ' · Past target date' : ' · ' + baht(per) + ' / month until ' + F_DM.format(d);
  }
  return { bal, target, left, pct, note, done, per, past };
}
function goalsModel(colors) {
  const list = goalsList();
  const secs = [];
  if (!list.length) {
    secs.push({ rows: [{ type: 'empty', text: 'No goals yet' }] });
    secs.push({ footer: 'Pick an account and a target. Progress follows that account’s balance.', rows: [{ type: 'button', id: 'gadd', title: 'Add a goal', glass: true }] });
  } else {
    secs.push({ rows: list.map(g => {
      const i = goalInfo(g);
      return { type: 'bar', id: 'g:' + g.id, tap: true, title: g.name || 'Goal', value: baht(i.bal) + ' / ' + baht(i.target), w: i.pct, k: i.done ? 'ok' : 'warn', note: i.note };
    }) });
    secs.push({ rows: [{ type: 'button', id: 'gadd', title: 'Add a goal', glass: true }] });
  }
  return { page: 'summary-goals', colors, nonce: screenNonce, sections: secs };
}
/* ---- one goal's own page ---- */
const goalById = id => goalsList().find(x => x.id === id);
function goalName() { const g = goalById(ui.goal); return g ? (g.name || 'Goal') : 'Goal'; }
function openGoalPage(id) { ui.goal = id; showPage('goal'); }
function goalPageModel(colors) {
  const g = goalById(ui.goal);
  if (!g) return { page: 'goal', colors, sections: [{ rows: [{ type: 'empty', text: 'Nothing here' }] }] };
  const th = curLang() === 'th', i = goalInfo(g);
  const secs = [];
  if (g.photo) secs.push({ rows: [{ type: 'photo', photo: g.photo }] });
  secs.push({ header: { title: 'Progress' }, rows: [{ type: 'bar', title: i.done ? 'Goal reached' : Math.round(i.pct * 100) + '%', value: baht(i.bal) + ' / ' + baht(i.target), w: i.pct, k: i.done ? 'ok' : 'warn', note: '' }] });
  const rows = [
    { type: 'row', title: 'Saved so far', value: baht(i.bal), vk: 'muted', light: true },
    { type: 'row', title: 'Target', value: baht(i.target), vk: 'muted', light: true },
    { type: 'row', title: 'Left to go', value: baht(i.left), vk: 'muted', light: true },
    { type: 'row', title: 'Target date', value: g.date ? F_FULL.format(parseYmd(g.date)) : 'Not set', vk: 'muted', light: true },
    { type: 'row', title: 'Account', value: g.acct === CASH_KEY ? 'Cash' : g.acct, vk: 'muted', light: true }
  ];
  if (g.date && !i.done) rows.push({ type: 'row', title: 'Needed per month', value: i.past ? 'Past target date' : baht(i.per), vk: i.past ? 'neg' : 'muted', light: true });
  secs.push({ header: { title: 'Details' }, rows });
  return { page: 'goal', colors, sections: secs };
}
/* ---- tax (Thai personal income tax, calendar year). Everything the rules depend on is editable in the page. ---- */
// progressive brackets: [upper limit of the slice, rate]. Check rd.go.th before relying on them.
const TAX_BRACKETS = [[150000, 0], [300000, 0.05], [500000, 0.10], [750000, 0.15], [1000000, 0.20], [2000000, 0.25], [5000000, 0.30], [Infinity, 0.35]];
const taxCfg = () => Object.assign({ status: 'single', map: {}, allowance: '60000', deduct: '', withheld: '', thr1: '', thr2: '' }, settings.tax || {});
function setTax(p) {
  settings = Object.assign({}, settings, { tax: Object.assign({}, settings.tax || {}, p) });
  saveSettingsLocal();
  queue = queue.filter(o => o.op !== 'saveSettings');
  queue.push({ op: 'saveSettings', settings });
  saveQueue(); sync();
}
function taxThresholds(c) {
  const m = c.status === 'married';
  return { sal: Number(c.thr1) || (m ? 220000 : 120000), oth: Number(c.thr2) || (m ? 120000 : 60000) };
}
function taxCalc(year) {
  const c = taxCfg(), th = taxThresholds(c);
  let sal = 0, oth = 0;
  tx.forEach(t => {
    if (t.type !== 'income' || String(t.date).slice(0, 4) !== String(year)) return;
    const k = c.map[tn(t.category) || NONE];
    if (k === 'salary') sal += t.amount; else if (k === 'other') oth += t.amount;
  });
  const gross = sal + oth, base = oth > 0 ? th.oth : th.sal;
  const expense = Math.min(gross * 0.5, 100000);
  const allowance = Number(c.allowance) || 0, extra = Number(c.deduct) || 0;
  const net = Math.max(gross - expense - allowance - extra, 0);
  let tax = 0, prev = 0;
  TAX_BRACKETS.forEach(([lim, rate]) => { if (net > prev) tax += (Math.min(net, lim) - prev) * rate; prev = lim; });
  tax = Math.round(tax);
  return { sal, oth, gross, base, must: gross > base, expense, allowance, extra, net, tax, withheld: Number(c.withheld) || 0 };
}
function taxIncomeModel(base) {
  const c = taxCfg(), cats = settings.income.map(x => parseItem(x).name), secs = [];
  secs.push({ footer: 'Not taxable: money that is not income from work, such as family support or a scholarship. Salary: pay from an employer. Other work: freelance, side jobs, selling.', rows: [{ type: 'note', text: cats.length ? 'Pick one for each category' : 'No income categories yet. Add some in Settings → Income categories.' }] });
  cats.forEach(n => secs.push({ header: { title: n }, rows: [{ type: 'seg', id: 'taxm:' + n, plain: true, sel: c.map[n] || 'none', items: segItems([['none', 'Not taxable'], ['salary', 'Salary'], ['other', 'Other work']]) }] }));
  return Object.assign({ page: 'settings:taxinc', sections: secs }, base);
}
function taxModel(base) {
  const c = taxCfg(), th = taxThresholds(c), year = new Date().getFullYear(), r = taxCalc(year), thai = curLang() === 'th';
  const secs = [];
  const mapped = Object.keys(c.map).some(k => c.map[k] !== 'none');
  secs.push({ header: { title: 'Tax year ' + year }, footer: 'An estimate to help you plan, not tax advice. Rules and rates can change: check rd.go.th, and edit the numbers below if they differ.',
    rows: [{ type: 'bar', title: r.must ? 'You need to file' : 'Not required to file yet', value: baht(r.gross) + ' / ' + baht(r.base), w: r.base ? Math.min(r.gross / r.base, 1) : 0,
      k: r.must ? 'over' : r.gross / r.base >= 0.8 ? 'warn' : 'ok', note: mapped ? (r.must ? 'Your income passed the filing line' : baht(Math.max(r.base - r.gross, 0)) + ' to go before you must file') : 'Pick which income counts below' }] });
  const cats = settings.income.map(x => parseItem(x).name);
  const nCounted = cats.filter(n => (c.map[n] || 'none') !== 'none').length;
  secs.push({ header: { title: 'Status' }, rows: [{ type: 'seg', id: 'taxst', plain: true, sel: c.status, items: segItems([['single', 'Single'], ['married', 'Married']]) }] });
  secs.push({ header: { title: 'Which income counts' }, footer: cats.length ? 'Set each income category to Not taxable, Salary or Other work. Money from family or a scholarship is usually not taxable.' : 'Add income categories in Settings first.',
    rows: [{ type: 'row', id: 'sub:taxinc', tap: true, title: 'Income categories', value: cats.length ? nCounted + ' / ' + cats.length : '', vk: 'muted', chevron: 'right', light: true }] });
  secs.push({ header: { title: 'Counted this year' }, rows: [
    { type: 'row', title: 'Salary', value: baht(r.sal), vk: 'muted', light: true },
    { type: 'row', title: 'Other work', value: baht(r.oth), vk: 'muted', light: true }] });
  secs.push({ header: { title: 'Your numbers' }, footer: 'Leave a filing line empty to use the default for your status (salary ' + baht(th.sal) + ', other ' + baht(th.oth) + ').', rows: [
    { type: 'field', id: 'tx:thr1', lazy: true, title: 'Filing line · salary only', kbd: 'decimal', placeholder: String(th.sal), value: String(c.thr1 || '') },
    { type: 'field', id: 'tx:thr2', lazy: true, title: 'Filing line · other income', kbd: 'decimal', placeholder: String(th.oth), value: String(c.thr2 || '') },
    { type: 'field', id: 'tx:allowance', lazy: true, title: 'Personal allowance', kbd: 'decimal', placeholder: '60000', value: String(c.allowance) },
    { type: 'field', id: 'tx:deduct', lazy: true, title: 'Other deductions', kbd: 'decimal', placeholder: '0', value: String(c.deduct || '') },
    { type: 'field', id: 'tx:withheld', lazy: true, title: 'Tax already withheld', kbd: 'decimal', placeholder: '0', value: String(c.withheld || '') }] });
  if (r.gross > 0) {
    const left = r.tax - r.withheld;
    secs.push({ header: { title: 'Estimated tax' }, footer: 'Expenses are taken as 50% of income, up to ฿100,000. The rest uses the standard progressive rates (0% up to ฿150,000, then 5%–35%).', rows: [
      { type: 'row', title: 'Income', value: baht(r.gross), vk: 'muted', light: true },
      { type: 'row', title: 'Expenses', value: '− ' + baht(r.expense), vk: 'muted', light: true },
      { type: 'row', title: 'Allowance & deductions', value: '− ' + baht(r.allowance + r.extra), vk: 'muted', light: true },
      { type: 'row', title: 'Taxable income', value: baht(r.net), vk: 'muted', light: true },
      { type: 'row', title: 'Tax', value: baht(r.tax), vk: r.tax ? 'neg' : 'muted' },
      { type: 'row', title: left > 0 ? 'Still to pay' : left < 0 ? 'Refund' : 'Balance', value: baht(Math.abs(left)), vk: 'muted', light: true }] });
  }
  return Object.assign({ page: 'settings:tax', sections: secs }, base);
}
/* ---- rename a list item / change its emoji (Settings → category, account, travel, people lists) ---- */
let lf = null, renameQ = [];
const EMOJI_PICKS = ['🍜', '☕', '🛒', '🏠', '💡', '🛍️', '💊', '🎬', '🎁', '📚', '🚇', '🚕', '⛽', '✈️', '🍺', '🎮', '🐶', '💼', '📈', '💰', '💳', '🏦', '🧾', '🧴'];
const firstGlyph = str => { str = String(str || '').trim(); if (!str) return ''; try { const sg = new Intl.Segmenter(undefined, { granularity: 'grapheme' }); for (const x of sg.segment(str)) return x.segment; } catch (e) { /* older browsers */ } return Array.from(str)[0] || ''; };
function openListEdit(sub, i) {
  const raw = (draft[sub] || [])[i]; if (raw === undefined) return;
  const it = parseItem(raw);
  lf = { sub, i, orig: it.name, icon: it.icon, name: it.name };
  formSession++; pushChrome();
}
function listForm() {
  const secs = [
    { header: { title: 'Name' }, footer: lf.orig !== lf.name.trim() ? 'Past entries keep the old name. Stars, budgets and tax settings follow the new one.' : '', rows: [{ type: 'field', id: 'lname', left: true, kbd: 'text', value: lf.name, placeholder: 'Name' }] },
    ...(lf.sub === 'accounts' ? [] : [{ header: { title: 'Emoji' }, footer: 'Pick one or type your own. Leave it empty for none.', rows: [
      { type: 'field', id: 'lemoji', left: true, kbd: 'text', value: lf.icon, placeholder: '🙂' },
      { type: 'chips', id: 'lemo', sel: lf.icon, items: EMOJI_PICKS.map(e => ({ v: e, n: e })) }] }]),
    { rows: [{ type: 'button', id: 'ldel', title: 'Delete this item', style: 'danger' }] }
  ];
  return { page: 'form-list-' + formSession, colors: formColors('trv'), nonce: screenNonce, sections: secs };
}
const lfNameTaken = () => (draft[lf.sub] || []).some((x, k) => k !== lf.i && parseItem(x).name.toLowerCase() === lf.name.trim().toLowerCase());
const lfComplete = () => !!lf && lf.name.trim().length > 0 && !lfNameTaken();
function lfAction(kind, v) {
  const o = (v && typeof v === 'object') ? v : {};
  if (kind === 'field') {
    if (o.id === 'lname') lf.name = String(o.v);
    else if (o.id === 'lemoji') { lf.icon = firstGlyph(o.v); }
  } else if (kind === 'chip') { if (o.id === 'lemo') { lf.icon = lf.icon === o.v ? '' : String(o.v); formSession++; } }
  else if (kind === 'button') { if (v === 'ldel') deleteListItem(); }
}
async function deleteListItem() {
  const f = lf; if (!f) return;
  const r = await askAlert('Delete this item?', 'Past entries are not changed.', [{ id: 'del', title: 'Delete', style: 'destructive' }, { id: 'no', title: 'Cancel', style: 'cancel' }]);
  if (r !== 'del' || lf !== f) return;
  if (draft[f.sub]) draft[f.sub].splice(f.i, 1);
  lf = null; render(); toast('Deleted');
}
function saveListEdit() {
  if (!lfComplete()) { if (lf && lfNameTaken()) toast('Already in the list'); lf = null; pushChrome(); return; }
  const name = lf.name.trim(), raw = (lf.icon && lf.sub !== 'accounts' ? lf.icon + ' ' : '') + name;
  draft[lf.sub][lf.i] = raw;
  if (name !== lf.orig) renameQ.push({ sub: lf.sub, from: lf.orig, to: name });
  lf = null; render(); toast('Saved');
}
async function listSheetAction() {
  if (lfComplete()) {
    const r = await askAlert('Save this?', '', [{ id: 'ok', title: 'Save', style: 'default' }, { id: 'discard', title: 'Discard', style: 'destructive' }, { id: 'keep', title: 'Keep editing', style: 'cancel' }]);
    if (r === 'ok') saveListEdit(); else if (r === 'discard') { lf = null; pushChrome(); }
  } else { lf = null; pushChrome(); }
}
// names are used as keys in stars, budgets and the tax mapping: carry them over to the new name when the settings are saved
function applyRenames(st) {
  if (!renameQ.length) return st;
  const out = Object.assign({}, st);
  renameQ.forEach(({ sub, from, to }) => {
    if (out.fav && Array.isArray(out.fav[sub]) && out.fav[sub].includes(from)) out.fav = Object.assign({}, out.fav, { [sub]: out.fav[sub].map(n => n === from ? to : n) });
    if (sub === 'expense' && out.budgets && out.budgets.cats && from in out.budgets.cats) { const c = Object.assign({}, out.budgets.cats); c[to] = c[from]; delete c[from]; out.budgets = Object.assign({}, out.budgets, { cats: c }); }
    if (sub === 'income' && out.tax && out.tax.map && from in out.tax.map) { const m = Object.assign({}, out.tax.map); m[to] = m[from]; delete m[from]; out.tax = Object.assign({}, out.tax, { map: m }); }
  });
  renameQ = [];
  return out;
}
let gf = null;
function openGoalForm(id) {
  const g = goalsList().find(x => x.id === id);
  const first = accountNames()[0] || CASH_KEY;
  gf = g ? { id, name: g.name || '', target: String(g.target || ''), date: g.date || '', acct: g.acct || first, photo: g.photo || '' }
         : { id: '', name: '', target: '', date: '', acct: first, photo: '' };
  formSession++; pushChrome();
}
function goalForm() {
  const names = accountNames();
  const accItems = names.map(n => ({ v: n, n })).concat([{ v: CASH_KEY, n: 'Cash' }]);
  if (gf.acct && gf.acct !== CASH_KEY && !names.includes(gf.acct)) accItems.unshift({ v: gf.acct, n: gf.acct });
  const secs = [
    { rows: [{ type: 'photo', id: 'gpick', tap: true, photo: gf.photo, title: 'Add a photo' }] },
    { header: { title: 'Goal name' }, rows: [{ type: 'field', id: 'gname', kbd: 'text', value: gf.name, placeholder: 'e.g. New laptop' }] },
    { header: { title: 'Target amount' }, rows: [{ type: 'field', id: 'gamt', big: true, kbd: 'decimal', value: gf.target, placeholder: '0.00' }] },
    { header: { title: 'Saved in' }, footer: 'Progress is this account’s current balance.', rows: [{ type: 'chips', id: 'gacc', sel: gf.acct, items: chipItems(accItems) }] },
    { rows: [{ type: 'switch', id: 'gdon', title: 'Target date', on: !!gf.date }].concat(gf.date ? [{ type: 'date', id: 'gdate', title: 'Reach it by', value: gf.date }] : []) }
  ];
  if (gf.photo) secs.push({ rows: [{ type: 'button', id: 'grm', title: 'Remove photo', glass: true }] });
  if (gf.id) secs.push({ rows: [{ type: 'button', id: 'gdel', title: 'Delete this goal', style: 'danger', glass: true }] });
  return { page: 'form-goal-' + formSession, colors: formColors('trv'), nonce: screenNonce, sections: secs };
}
const gfComplete = () => !!gf && gf.name.trim().length > 0 && parseAmount(gf.target) > 0;
function gfAction(kind, v) {
  const o = (v && typeof v === 'object') ? v : {};
  if (kind === 'field') {
    if (o.id === 'gname') gf.name = String(o.v); else if (o.id === 'gamt') gf.target = numOnly(String(o.v)); else if (o.id === 'gdate') gf.date = String(o.v);
  } else if (kind === 'chip') { if (o.id === 'gacc') gf.acct = String(o.v); }
  else if (kind === 'toggle') { if (o.id === 'gdon') { gf.date = o.on ? (gf.date || ymd(addDays(new Date(), 90))) : ''; formSession++; } }
  else if (kind === 'row') { if (v === 'gpick') { const hh = chromeH(); if (hh) hh.postMessage({ photo: 720 }); } }
  else if (kind === 'button') { if (v === 'gdel') deleteGoal(gf.id); else if (v === 'grm') { gf.photo = ''; formSession++; } }
}
function saveGoalForm() {
  if (!gfComplete()) { gf = null; pushChrome(); return; }
  const g = { id: gf.id || uid(), name: gf.name.trim(), target: parseAmount(gf.target), date: gf.date || '', acct: gf.acct, photo: gf.photo || '' };
  saveGoals(gf.id ? goalsList().map(x => x.id === g.id ? g : x) : goalsList().concat([g]));
  gf = null; render(); toast('Saved');
}
async function deleteGoal(id) {
  const r = await askAlert('Delete this goal?', 'Your account balance is not affected.', [{ id: 'del', title: 'Delete', style: 'destructive' }, { id: 'no', title: 'Cancel', style: 'cancel' }]);
  if (r !== 'del') return;
  saveGoals(goalsList().filter(x => x.id !== id)); gf = null;
  if (ui.page === 'goal') showPage(ui.backTo || 'summary'); else render();
  toast('Deleted');
}
async function goalSheetAction() {
  if (gfComplete()) {
    const r = await askAlert('Save this goal?', '', [{ id: 'ok', title: 'Save', style: 'default' }, { id: 'discard', title: 'Discard', style: 'destructive' }, { id: 'keep', title: 'Keep editing', style: 'cancel' }]);
    if (r === 'ok') saveGoalForm(); else if (r === 'discard') { gf = null; pushChrome(); }
  } else { gf = null; pushChrome(); }
}
function progHTML(name, spent, budget) {
  const pct = budget ? spent / budget : 0;
  const cls = pct > 1 ? 'over' : pct >= 0.8 ? 'warn' : 'ok';
  const left = budget - spent;
  const note = left >= 0 ? baht(left) + ' left' : baht(-left) + ' over';
  return `<div class="brk"><div class="h"><span>${esc(name)}</span><span>${baht(spent)} / ${baht(budget)}</span></div>
    <div class="track"><i class="p ${cls}" style="width:${Math.min(pct, 1) * 100}%"></i></div>
    <div class="pnote ${cls}">${Math.round(pct * 100)}% used · ${esc(note)}</div></div>`;
}
function budgetNames() {
  const names = settings.expense.map(x => parseItem(x).name).concat([TRAVEL]);
  Object.keys(budgets().cats).forEach(k => { if (!names.includes(k)) names.push(k); });
  return names;
}
function renderBudget(exp, expSum) {
  const card = $('#budgetCard');
  card.hidden = ui.range !== 'month';
  if (card.hidden) return;
  const b = budgets();
  $('#budEdit').textContent = ui.budEdit ? 'Done' : 'Set budget';
  if (ui.budEdit) {
    const row = (label, key, val) => `<div class="brow"><div class="mid"><div class="t">${esc(label)}</div></div>
      <input class="open-in" type="text" inputmode="decimal" autocomplete="off" placeholder="No limit" data-bud="${esc(key)}" value="${val || ''}" aria-label="Monthly budget for ${esc(label)}"></div>`;
    $('#budBody').innerHTML = row('Total (all spending)', '__total__', b.total) + budgetNames().map(n => row(n, n, b.cats[n])).join('');
    $('#budHint').textContent = 'Monthly limits in baht. Leave a field empty for no limit.';
    return;
  }
  const spentBy = {};
  exp.forEach(t => { const k = t.travel ? TRAVEL : (tn(t.category) || NONE); spentBy[k] = (spentBy[k] || 0) + t.amount; });
  const rows = [];
  if (b.total) rows.push(progHTML('Total', expSum, b.total));
  Object.keys(b.cats).forEach(k => { if (Number(b.cats[k]) > 0) rows.push(progHTML(k, spentBy[k] || 0, Number(b.cats[k]))); });
  $('#budBody').innerHTML = rows.length ? rows.join('') : '<div class="empty">No budget set yet</div>';
  $('#budHint').textContent = rows.length ? '' : 'Tap “Set budget” to add monthly limits per category.';
}
function commitBudget() {
  const cats = {};
  let total = 0;
  $$('#budBody input[data-bud]').forEach(i => {
    const raw = (ui.budDraft && i.dataset.bud in ui.budDraft) ? ui.budDraft[i.dataset.bud] : i.value;   // the iPhone app keeps typed values in budDraft
    const v = parseAmount(raw);
    if (i.dataset.bud === '__total__') total = v; else if (v > 0) cats[i.dataset.bud] = v;
  });
  settings = Object.assign({}, settings, { budgets: { total, cats } });
  saveSettingsLocal();
  queue = queue.filter(o => o.op !== 'saveSettings');
  queue.push({ op: 'saveSettings', settings });
  saveQueue();
  sync();
}

/* buckets for the income/expense bar chart (week = days, month = days, year = months) */
function chartData(p, inc, exp) {
  const t = todayStr();
  if (ui.range === 'week') {
    return { title: 'Daily this week', buckets: Array.from({ length: 7 }, (_, i) => {
      const d = addDays(p.start, i), k = ymd(d);
      return { label: F_W.format(d), full: F_FULL.format(d), cur: k === t,
        e: sum(exp.filter(x => x.date === k)), i: sum(inc.filter(x => x.date === k)) };
    }) };
  }
  if (ui.range === 'month') {
    const nd = new Date(p.y, p.m + 1, 0).getDate();
    return { title: 'Daily this month', buckets: Array.from({ length: nd }, (_, i) => {
      const d = new Date(p.y, p.m, i + 1), k = ymd(d), n = i + 1;
      return { label: n === 1 || n % 5 === 0 ? String(n) : '', full: F_FULL.format(d), cur: k === t,
        e: sum(exp.filter(x => x.date === k)), i: sum(inc.filter(x => x.date === k)) };
    }) };
  }
  return { title: 'Monthly this year', buckets: Array.from({ length: 12 }, (_, m) => {
    const pre = `${p.y}-${pad(m + 1)}`;
    const now = new Date();
    return { label: F_M.format(new Date(p.y, m, 1)), full: F_M.format(new Date(p.y, m, 1)) + ' ' + p.y,
      cur: now.getFullYear() === p.y && now.getMonth() === m,
      e: sum(exp.filter(x => x.date.startsWith(pre))), i: sum(inc.filter(x => x.date.startsWith(pre))) };
  }) };
}

function renderSummary() {
  const p = periodOf(ui.range, ui.anchor);
  const inRange = tx.filter(t => t.date >= p.s && t.date <= p.e);
  const inc = inRange.filter(t => t.type === 'income');
  const exp = inRange.filter(t => t.type === 'expense');
  const incSum = sum(inc), expSum = sum(exp), net = incSum - expSum;
  const mp = maps();

  $$('#rangeSeg button').forEach(b => b.classList.toggle('on', b.dataset.range === ui.range));
  $('#periodLabel').textContent = periodLabel(ui.range, p);
  const cur = isCurrent(p);
  $('#nextBtn').disabled = cur;
  $('#todayBtn').hidden = cur;
  $('#sumInc').textContent = baht(incSum);
  $('#sumExp').textContent = baht(expSum);
  $('#sumNet').textContent = baht(net);
  $('.tot.net').classList.toggle('neg', net < 0);

  /* income vs expenses: two bars (day) · bars per day (week) · bars per month (year) */
  const body = $('#chartBody');
  if (ui.range === 'day') {
    $('#chartTitle').textContent = 'Income vs expenses';
    const max = Math.max(incSum, expSum);
    body.innerHTML = hbRow('Income', incSum, max, 'i') + hbRow('Expenses', expSum, max, 'e');
    $('#chartLegend').hidden = true;
    $('#chartTip').textContent = '';
  } else {
    const cd = chartData(p, inc, exp);
    const buckets = cd.buckets;
    $('#chartTitle').textContent = cd.title;
    const max = Math.max(1, ...buckets.map(b => Math.max(b.e, b.i)));
    body.innerHTML = '<div class="chart' + (ui.range === 'month' ? ' dense' : '') + '">' + buckets.map(b => {
      const tip = `${b.full} · Spent ${baht(b.e)} · Income ${baht(b.i)}`;
      return `<button type="button" class="col${b.cur ? ' cur' : ''}" data-tip="${esc(tip)}" aria-label="${esc(tip)}">
        <div class="bars"><div class="bar e" style="height:${b.e / max * 100}%"></div><div class="bar i" style="height:${b.i / max * 100}%"></div></div>
        <div class="lb">${esc(b.label)}</div></button>`;
    }).join('') + '</div>';
    $('#chartLegend').hidden = false;
    $('#chartTip').textContent = 'Tap a bar for details';
  }

  renderBudget(exp, expSum);

  /* composition: category / payment method / travel */
  const has = exp.length > 0;
  $('#catCard').hidden = !has;
  $('#splitCard').hidden = !has;
  const travel = exp.filter(t => t.travel);
  $('#travelCard').hidden = !travel.length;
  if (has) {
    $('#splitList').innerHTML = compHTML(groupSum(exp, t => t.method === 'cash' ? 'Cash' : (tn(acctLabel(t.account)) || 'Account')), expSum);
    $('#catList').innerHTML = compHTML(groupSum(exp, t => t.travel ? TRAVEL : (tn(t.category) || NONE)), expSum);
  }
  if (travel.length) {
    const ts = sum(travel);
    $('#travelTotal').textContent = baht(ts);
    $('#travelList').innerHTML = compHTML(groupSum(travel, t => tn(t.sub) || 'Other'), ts);
  }

  /* entries (collapsible, at the bottom) / monthly table */
  const dc = $('#detailList');
  $('#detailBody').hidden = !ui.entriesOpen;
  $('#detailToggle').setAttribute('aria-expanded', String(ui.entriesOpen));
  if (ui.range === 'year') {
    $('#detailTitle').textContent = 'Monthly summary';
    let html = '<div class="mrow head"><span>Month</span><span>Income</span><span>Expenses</span><span>Balance</span></div>';
    let any = false;
    for (let m = 0; m < 12; m++) {
      const pre = `${p.y}-${pad(m + 1)}`;
      const mi = sum(inc.filter(x => x.date.startsWith(pre))), me = sum(exp.filter(x => x.date.startsWith(pre)));
      if (!mi && !me) continue;
      any = true;
      html += `<div class="mrow"><span>${esc(F_M.format(new Date(p.y, m, 1)))}</span><span class="i">${money(mi)}</span><span class="e">${money(me)}</span><span>${money(mi - me)}</span></div>`;
    }
    dc.innerHTML = any ? html : '<div class="empty">No entries this year</div>';
  } else {
    $('#detailTitle').textContent = 'Entries (' + inRange.length + ')';
    if (!inRange.length) dc.innerHTML = '<div class="empty">No entries yet</div>';
    else {
      const sorted = sortTx(inRange);
      let html = '', cur = '';
      sorted.forEach(t => {
        if ((ui.range === 'week' || ui.range === 'month') && t.date !== cur) {
          cur = t.date;
          const dayExp = sum(sorted.filter(x => x.date === cur && x.type === 'expense'));
          html += `<div class="dayhead"><span>${esc(F_FULL.format(parseYmd(cur)))}</span><span>${dayExp ? 'Spent ' + baht(dayExp) : ''}</span></div>`;
        }
        html += itemHTML(t, mp, false);
      });
      dc.innerHTML = html;
    }
  }
}

/* ================= sync ================= */
let chromeSync = { state: '', text: '' };
function setSync(state, text) {
  const b = $('#syncBtn');
  b.className = 'sync ' + (state === 'ok' ? 'ok' : state === 'busy' ? 'busy' : state === 'warn' ? 'warn' : state === 'err' ? 'err' : '');
  $('#syncText').textContent = text || ({ ok: 'Synced', busy: 'Syncing', unset: 'Not connected' }[state] || '—');
  chromeSync = { state: b.className.replace('sync', '').trim(), text: $('#syncText').textContent };
  if (typeof pushChrome === 'function') pushChrome();
}
const pendingText = () => queue.length + ' pending';

async function fetchJson(url, opts, timeout = 20000) {
  const ctl = new AbortController();
  const tm = setTimeout(() => ctl.abort(), timeout);
  try {
    const r = await fetch(url, Object.assign({ redirect: 'follow', signal: ctl.signal }, opts));
    return await r.json();
  } finally { clearTimeout(tm); }
}

const apiGet = (url, key) =>
  fetchJson(url + (url.includes('?') ? '&' : '?') + 'key=' + encodeURIComponent(key || '') + '&t=' + Date.now(), { cache: 'no-store' });

const apiPost = op =>
  fetchJson(cfg.url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },   // text/plain avoids a CORS preflight
    body: JSON.stringify(Object.assign({ key: cfg.key }, op))
  });

async function flush() {
  while (queue.length) {
    const op = queue[0];
    inflight = op;
    let res;
    try { res = await backendPost(op); } catch (e) { inflight = null; return 'net'; }
    inflight = null;
    if (res && res.ok) {
      const k = queue.indexOf(op);
      if (k >= 0) queue.splice(k, 1);
      saveQueue();
    } else if (res && res.error === 'unauthorized') return 'auth';
    else return 'err';
  }
  return 'ok';
}

let syncing = false;
async function sync(manual) {
  if (!hasBackend()) { setSync('unset'); return; }
  if (syncing) return;
  syncing = true;
  setSync('busy');
  try {
    const f = await flush();
    if (f === 'auth') { setSync('err', fbUser ? 'Sign in again' : 'Wrong key'); if (manual) toast(fbUser ? 'Please sign in again' : "Secret key doesn't match Code.gs"); return; }
    if (f === 'err') { setSync('err', 'Server error'); return; }
    if (f === 'net') { setSync('warn', queue.length ? pendingText() : 'Offline'); return; }

    let res = await backendGet();
    if (!res.ok) { setSync('err', res.error === 'unauthorized' ? (fbUser ? 'Sign in again' : 'Wrong key') : 'Error'); return; }
    if (fbUser && !(res.tx || []).length && !Object.keys(res.settings || {}).length) {
      // a brand-new account: this iPhone's data (e.g. what it last synced from the Google Sheet) becomes its first copy
      await fbPost({ op: 'bulk', txs: tx, settings });
      queue = queue.filter(o => o.op !== 'saveSettings' && o.op !== 'add' && o.op !== 'update'); saveQueue();
      res = await backendGet();
      if (!res.ok) { setSync('err', 'Error'); return; }
      if (manual || tx.length) toast('Uploaded ' + tx.length + ' entries to your account');
    }

    const server = (res.tx || []).map(t => Object.assign({}, t, { amount: Number(t.amount) || 0, travel: Number(t.travel) || 0 }));
    const pendDel = new Set(queue.filter(o => o.op === 'delete').map(o => o.id));
    const ids = new Set(server.map(t => t.id));
    const pendUpd = new Map(queue.filter(o => o.op === 'update').map(o => [o.tx.id, o.tx]));
    tx = server.filter(t => !pendDel.has(t.id)).map(t => pendUpd.has(t.id) ? Object.assign({}, pendUpd.get(t.id)) : t).concat(queue.filter(o => o.op === 'add' && !ids.has(o.tx.id)).map(o => o.tx));
    saveTx();

    const hasPendingSettings = queue.some(o => o.op === 'saveSettings');
    const sv = res.settings || {};
    if (!hasPendingSettings) {
      if (Object.keys(sv).length) {
        const m = migrate(Object.assign({}, DEFAULTS, sv));
        settings = m.s;
        saveSettingsLocal();
        if (m.changed) { queue.push({ op: 'saveSettings', settings }); saveQueue(); await flush(); }
      } else {
        queue.push({ op: 'saveSettings', settings }); saveQueue();   // brand-new sheet → upload defaults
        await flush();
      }
    }
    setSync(queue.length ? 'warn' : 'ok', queue.length ? pendingText() : undefined);
    if (manual) toast('Synced');
  } catch (e) {
    setSync('warn', queue.length ? pendingText() : 'Offline');
    if (manual) toast("Can't connect. Try again.");
  } finally {
    syncing = false;
    render();
  }
}

/* ================= Firebase account (optional backend: when signed in it replaces the Google Sheet) ================= */
const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyBBwjok179Ql1syq_arAk0YjmGcRkbaSM0',
  authDomain: 'lemoney-72d41.firebaseapp.com',
  projectId: 'lemoney-72d41',
  storageBucket: 'lemoney-72d41.firebasestorage.app',
  messagingSenderId: '107744440179',
  appId: '1:107744440179:web:216f82bf336742c048df06'
};
// iOS OAuth client ID from Firebase (GoogleService-Info.plist › CLIENT_ID). Public, not a secret. Empty = Google sign-in hidden.
const GOOGLE_IOS_CLIENT_ID = '107744440179-kfqi280prbun6eiat3ifkr6n6v2s4q89.apps.googleusercontent.com';
let fb = null, fbUser = null, fbReady = false;
const acct = { mode: 'in', step: 'welcome', email: '', pass: '', msg: '', bad: false, busy: false };
// the native welcome / sign-in / create-account screens cover the app until there is an account (or an old Google Sheet link)
const authGate = () => NATIVE && !hasBackend();
// while the saved login is still being restored at launch, behave as connected (no "Not connected" flash)
const hasBackend = () => !!(cfg.url || fbUser || (!fbReady && LS.get('fbWas', false)));
const withTimeout = (p, ms = 15000) => { let t; return Promise.race([p, new Promise((_, rej) => { t = setTimeout(() => rej(new Error('timeout')), ms); })]).finally(() => clearTimeout(t)); };
const txOut = t => ({
  id: String(t.id), date: String(t.date || ''), type: (t.type === 'income' || t.type === 'transfer') ? t.type : 'expense',
  amount: Number(t.amount) || 0, method: t.method === 'cash' ? 'cash' : 'account', account: t.account || '', category: t.category || '',
  sub: t.sub || '', note: t.note || '', travel: t.travel ? 1 : 0, createdAt: t.createdAt || new Date().toISOString()
});
const fbDenied = e => !!e && (e.code === 'permission-denied' || e.code === 'unauthenticated');
async function fbPost(op) {
  if (!fb || !fbUser) return { ok: false, error: 'unauthorized' };
  const u = fbUser.uid;
  try {
    if (op.op === 'add' || op.op === 'update') await withTimeout(fb.setDoc(fb.txDoc(u, op.tx.id), txOut(op.tx)));
    else if (op.op === 'delete') await withTimeout(fb.deleteDoc(fb.txDoc(u, op.id)));
    else if (op.op === 'saveSettings') await withTimeout(fb.setDoc(fb.settingsDoc(u), { json: JSON.stringify(op.settings || {}), updatedAt: new Date().toISOString() }));
    else if (op.op === 'bulk') {
      const list = (op.txs || []).map(txOut);
      for (let i = 0; i < list.length; i += 400) {
        const b = fb.writeBatch(fb.db);
        list.slice(i, i + 400).forEach(t => b.set(fb.txDoc(u, t.id), t));
        await withTimeout(b.commit(), 60000);
      }
      if (op.settings) await withTimeout(fb.setDoc(fb.settingsDoc(u), { json: JSON.stringify(op.settings), updatedAt: new Date().toISOString() }), 30000);
    }
    return { ok: true };
  } catch (e) {
    if (fbDenied(e)) return { ok: false, error: 'unauthorized' };
    throw e;
  }
}
async function fbGet() {
  if (!fb || !fbUser) return { ok: false, error: 'unauthorized' };
  const u = fbUser.uid;
  try {
    const [snap, st] = await withTimeout(Promise.all([fb.getDocs(fb.txCol(u)), fb.getDoc(fb.settingsDoc(u))]), 30000);
    const list = []; snap.forEach(d => list.push(d.data()));
    let sv = {}; if (st.exists()) { try { sv = JSON.parse(st.data().json) || {}; } catch (e) { sv = {}; } }
    return { ok: true, tx: list, settings: sv };
  } catch (e) {
    if (fbDenied(e)) return { ok: false, error: 'unauthorized' };
    throw e;
  }
}
const backendGet = () => fbUser ? fbGet() : apiGet(cfg.url, cfg.key);
const backendPost = op => fbUser ? fbPost(op) : apiPost(op);

function fbInit() {
  if (fb || !window.FB) { if (!window.FB) fbReady = true; return; }
  try {
    fb = window.FB.init(FIREBASE_CONFIG);
    fb.onUser(u => {
      const was = !!fbUser;
      fbUser = u ? { uid: u.uid, email: u.email || '' } : null;
      fbReady = true;
      LS.set('fbWas', !!fbUser);
      if (fbUser && !was) { if (cfg.url) { cfg.sheetUrl = cfg.url; cfg.url = ''; saveCfg(); } sync(); }
      render();
    });
  } catch (e) { fb = null; fbReady = true; }
}
function acctMsg(text, bad) { acct.msg = text || ''; acct.bad = !!bad; if (typeof pushChrome === 'function') pushChrome(); }
function fbErrText(e) {
  const c = String((e && e.code) || '');
  if (/invalid-credential|wrong-password|user-not-found|invalid-login/.test(c)) return 'Wrong email or password';
  if (/email-already-in-use/.test(c)) return 'This email already has an account. Choose Sign in.';
  if (/weak-password/.test(c)) return 'Password must be at least 6 characters';
  if (/invalid-email/.test(c)) return 'That email address is not valid';
  if (/network/.test(c)) return 'No connection. Try again.';
  if (/too-many/.test(c)) return 'Too many tries. Wait a moment.';
  if (/operation-not-allowed/.test(c)) return 'Email sign-in is not enabled in Firebase yet';
  return 'Something went wrong' + (c ? ' (' + c + ')' : '');
}
async function acctSubmit() {
  if (acct.busy) return;
  if (!fb) { acctMsg('The account service did not load. Restart the app.', true); return; }
  const e = acct.email.trim(), p = acct.pass;
  if (!/^\S+@\S+\.\S+$/.test(e)) { acctMsg('Enter a valid email address', true); return; }
  if (p.length < 6) { acctMsg('Password must be at least 6 characters', true); return; }
  acct.busy = true; acctMsg('Please wait…');
  try {
    if (acct.mode === 'up') await fb.signUp(e, p); else await fb.signIn(e, p);
    acct.pass = ''; acct.msg = '';
    toast(acct.mode === 'up' ? 'Account created' : 'Signed in');
  } catch (err) { acctMsg(fbErrText(err), true); }
  finally { acct.busy = false; if (typeof pushChrome === 'function') pushChrome(); }
}
function acctGoogle() {
  const h = chromeH();
  if (!fb || !NATIVE || !h) { acctMsg('Google sign-in is not available here', true); return; }
  if (acct.busy) return;
  acct.busy = true; acctMsg('');
  h.postMessage({ google: IOS ? { clientId: GOOGLE_IOS_CLIENT_ID } : { fb } });   // the web app signs in with a popup through the Firebase object
}
async function googleResult(idToken, err) {
  if (err) { acct.busy = false; acctMsg(err === 'cancel' ? '' : 'Google sign-in failed (' + err + ')', err !== 'cancel'); return; }
  try {
    if (idToken !== '__done__') await fb.signInGoogle(idToken);   // the web app signs in with a popup and reports '__done__'
    acct.pass = ''; acct.msg = ''; toast('Signed in with Google');
  } catch (e) { acctMsg(/operation-not-allowed/.test(String(e && e.code)) ? 'Google sign-in is not enabled in Firebase yet' : fbErrText(e), true); }
  finally { acct.busy = false; if (typeof pushChrome === 'function') pushChrome(); }
}
async function acctForgot() {
  const e = acct.email.trim();
  if (!fb || !/^\S+@\S+\.\S+$/.test(e)) { acctMsg('Type your email above first', true); return; }
  try { await fb.reset(e); acctMsg('Password reset email sent. Check your inbox.'); }
  catch (err) { acctMsg(fbErrText(err), true); }
}
async function acctSignOut() {
  const pend = queue.length;
  const r = await askAlert('Sign out?', (pend ? pend + ' changes have not synced yet and will be lost. ' : '') + 'Your data stays in your account. It is removed from this iPhone until you sign in again.',
    [{ id: 'ok', title: 'Sign out', style: 'destructive' }, { id: 'no', title: 'Cancel', style: 'cancel' }]);
  if (r !== 'ok') return;
  try { await fb.signOut(); } catch (e) { toast("Couldn't sign out"); return; }
  tx = []; queue = []; settings = migrate(Object.assign({}, DEFAULTS)).s;
  saveTx(); saveQueue(); saveSettingsLocal();
  ui.settingsSub = '';
  acct.step = 'welcome'; acct.msg = ''; acct.pass = '';
  setSync('unset');
  showPage('entry');
  render();
  toast('Signed out');
}
function accountModel(base) {
  const secs = [];
  if (fbUser) {
    secs.push({ header: { title: 'Signed in' }, footer: 'Your entries and settings sync to this account.', rows: [{ type: 'note', text: fbUser.email }] });
    secs.push({ rows: [{ type: 'button', id: 'syncnow', title: 'Sync now', glass: true }] });
    secs.push({ rows: [{ type: 'button', id: 'signout', title: 'Sign out', style: 'danger', glass: true }] });
  } else {
    secs.push({ rows: [{ type: 'seg', id: 'amode', plain: true, sel: acct.mode, items: segItems([['in', 'Sign in'], ['up', 'Create account']]) }] });
    secs.push({ header: { title: 'Email' }, rows: [{ type: 'field', id: 'em', kbd: 'email', value: acct.email, placeholder: 'you@example.com' }] });
    secs.push({ header: { title: 'Password' }, rows: [{ type: 'field', id: 'pw', kbd: 'secure', value: acct.pass, placeholder: 'At least 6 characters' }] });
    const rows = [{ type: 'button', id: 'signin', title: acct.mode === 'up' ? 'Create account' : 'Sign in' }];
    if (GOOGLE_IOS_CLIENT_ID) rows.push({ type: 'button', id: 'google', title: 'Continue with Google' });
    if (acct.mode === 'in') rows.push({ type: 'button', id: 'forgot', title: 'Forgot password?' });
    if (acct.msg) rows.push({ type: 'note', text: acct.msg, nk: acct.bad ? 'bad' : '' });
    secs.push({ footer: cfg.url ? 'Tip: tap the sync button once before signing in, so this iPhone has your latest Google Sheet data. It becomes the first copy in your new account.' : '', rows });
  }
  return Object.assign({ page: 'settings:account', sections: secs }, base);
}

/* ================= backup: export / restore ================= */
const TX_COLS = ['id', 'date', 'type', 'amount', 'method', 'account', 'category', 'sub', 'note', 'travel', 'createdAt'];
const DEBT_COLS = ['id', 'date', 'person', 'owed', 'acct', 'kind', 'note', 'what', 'with', 'cat', 'link', 'paid', 'paidAcct', 'paidDate', 'createdAt'];
const csvCell = v => { const s = v === null || v === undefined ? '' : String(v); return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
const toCsv = (rows, cols) => cols.join(',') + '\r\n' + rows.map(x => cols.map(c => csvCell(x[c])).join(',')).join('\r\n') + (rows.length ? '\r\n' : '');
function parseCsv(text) {
  const out = []; let row = [], cell = '', q = false;
  const s = String(text || '').replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) { if (ch === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && s[i + 1] === '\n') i++; row.push(cell); cell = ''; if (row.length > 1 || row[0] !== '') out.push(row); row = []; }
    else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); out.push(row); }
  return out;
}
function shareFile(name, text, withBom) {
  const body = (withBom ? '﻿' : '') + text;
  const h = chromeH();
  if (NATIVE && h) { h.postMessage({ share: { name, text: body } }); return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([body], { type: 'text/plain;charset=utf-8' }));
  a.download = name; document.body.appendChild(a); a.click(); a.remove();
}
const stamp = () => todayStr();
function exportEntries() { shareFile('lemoney-entries-' + stamp() + '.csv', toCsv(tx.slice().sort((p, q) => String(p.date).localeCompare(String(q.date))), TX_COLS), true); }
function exportDebts() {
  const rows = debtsList().map(e => Object.assign({}, e, { with: (e.with || []).join('; '), paid: e.paid ? 1 : 0 }));
  shareFile('lemoney-debts-' + stamp() + '.csv', toCsv(rows, DEBT_COLS), true);
}
function exportBackup() {
  shareFile('lemoney-backup-' + stamp() + '.json', JSON.stringify({ app: 'lemoney', version: 1, exportedAt: new Date().toISOString(), tx, settings }, null, 2), false);
}
function pickBackup() {
  const h = chromeH();
  if (NATIVE && h) h.postMessage({ pick: true });
}
const cleanTx = o => {
  const t = txOutLocal(o);
  return t.id && /^\d{4}-\d{2}-\d{2}/.test(t.date) ? t : null;
};
const txOutLocal = o => ({ id: String(o.id || ''), date: String(o.date || '').slice(0, 10), type: (o.type === 'income' || o.type === 'transfer') ? o.type : 'expense',
  amount: Number(o.amount) || 0, method: o.method === 'cash' ? 'cash' : 'account', account: String(o.account || ''), category: String(o.category || ''),
  sub: String(o.sub || ''), note: String(o.note || ''), travel: Number(o.travel) ? 1 : 0, createdAt: String(o.createdAt || '') });
async function importData(name, text) {
  let list = [], newSettings = null, kind = '';
  const raw = String(text || '').replace(/^﻿/, '').trim();
  try {
    if (raw[0] === '{') {
      const j = JSON.parse(raw);
      if (j.app !== 'lemoney' || !Array.isArray(j.tx)) throw new Error('bad');
      list = j.tx.map(cleanTx).filter(Boolean); newSettings = j.settings && typeof j.settings === 'object' ? j.settings : null; kind = 'backup';
    } else {
      const rows = parseCsv(raw); const head = (rows[0] || []).map(x => x.trim());
      if (!head.includes('id') || !head.includes('date') || !head.includes('amount')) throw new Error('bad');
      kind = 'csv';
      list = rows.slice(1).map(r => { const o = {}; head.forEach((c, i) => { o[c] = r[i]; }); return cleanTx(o); }).filter(Boolean);
    }
  } catch (e) { toast("That file isn't a Lemoney backup or entries CSV"); return; }
  const have = new Set(tx.map(t => t.id));
  const add = list.filter(t => !have.has(t.id));
  const msg = (kind === 'backup' ? 'Backup from the file: ' + list.length + ' entries (' + add.length + ' not here yet).\nYour settings, lists and debts will be replaced by the ones in the file.' : add.length + ' of ' + list.length + ' entries are new and will be added.') + '\nEntries that already exist are kept as they are.';
  const r = await askAlert('Restore from ' + name + '?', msg, [{ id: 'ok', title: 'Restore' }, { id: 'no', title: 'Cancel', style: 'cancel' }]);
  if (r !== 'ok') return;
  if (add.length) {
    tx = tx.concat(add); saveTx();
    if (fbUser) queue.push({ op: 'bulk', txs: add });
    else add.forEach(t => queue.push({ op: 'add', tx: t }));
  }
  if (newSettings) {
    settings = migrate(Object.assign({}, DEFAULTS, newSettings)).s; saveSettingsLocal();
    queue = queue.filter(o => o.op !== 'saveSettings'); queue.push({ op: 'saveSettings', settings });
  }
  saveQueue(); render(); toast('Restored ' + add.length + ' entries'); sync();
}
function backupModel(base) {
  const secs = [];
  secs.push({ header: { title: 'Export' }, footer: 'Opens the iPhone share sheet: save to Files, AirDrop, or send by email. CSV opens in Excel, Numbers or Google Sheets.',
    rows: [{ type: 'button', id: 'ex-tx', title: 'Entries (CSV)', glass: true }, { type: 'button', id: 'ex-debts', title: 'Debts (CSV)', glass: true }] });
  secs.push({ header: { title: 'Full backup' }, footer: 'Everything in one file: entries, accounts, categories, starting balances, budgets, subscriptions, people and debts. Keep a copy somewhere safe.',
    rows: [{ type: 'button', id: 'ex-json', title: 'Save full backup', glass: true }, { type: 'button', id: 'restore', title: 'Restore from file…', glass: true }] });
  return Object.assign({ page: 'settings:backup', sections: secs }, base);
}

/* ================= native iPhone app extras (Capacitor) ================= */
// Only active inside the Capacitor shell; the web/PWA version ignores all of this.
const IOS = !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform());
const NATIVE = IOS || !!window.WEBUI;   // the web app draws the same screens from the same models (webui.js) as the iPhone app does natively
function chromeH() {
  if (window.WEBUI) return { postMessage: m => window.WEBUI.post(m) };
  return window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.chrome;
}
const nat = (plugin, method, opts) => window.Capacitor.nativePromise(plugin, method, opts || {});
let authing = false, hiddenAt = 0, authed = false;
const PROTECTED = { balance: 1, summary: 1 };

function showLock() { $('#lock').hidden = false; pushChrome(); }
function hideLock() { const was = !$('#lock').hidden; $('#lock').hidden = true; if (was) pushChrome(); }
async function unlock() {
  if (authing) return false;
  authing = true;
  try {
    await nat('BiometricAuthNative', 'internalAuthenticate', { reason: 'Unlock Lemoney', allowDeviceCredential: true, cancelTitle: 'Cancel' });
    authed = true;
    hideLock();
    return true;
  } catch (e) { return false; }
  finally { setTimeout(() => { authing = false; }, 400); }
}
// Face ID gate: only Balance and Summary are protected.
function gatePage(name) {
  if (!IOS || !cfg.faceLock || !PROTECTED[name]) { hideLock(); return; }
  if (authed) { hideLock(); return; }
  showLock(); unlock();
}

async function scheduleReminders() {
  if (!IOS) return;
  try {
    const pend = await nat('LocalNotifications', 'getPending');
    const ids = ((pend && pend.notifications) || []).map(n => ({ id: n.id }));
    if (ids.length) await nat('LocalNotifications', 'cancel', { notifications: ids });
    try { await nat('LocalNotifications', 'removeAllDeliveredNotifications'); } catch (e) {}
    const out = [];
    const now = Date.now();
    summaryNotifs(now).forEach(n => out.push(n));
    if (cfg.notify) subsList().forEach(x => {
      if (x.remind < 0) return;
      let d = parseYmd(x.next);
      const step = x.cycle === 'year' ? 12 : 1, count = isCard(x) ? x.plan.length : (x.cycle === 'year' ? 3 : 12);
      for (let k = 0; k < count; k++) {
        const amtK = isCard(x) ? x.plan[k] : x.amount;
        const fire = new Date(d.getFullYear(), d.getMonth(), d.getDate() - x.remind, 9, 0, 0);
        if (fire.getTime() > now + 60000) {
          const when = x.remind === 0 ? 'is due today' : x.remind === 1 ? 'is due tomorrow' : 'is due in ' + x.remind + ' days';
          out.push({ title: x.name + ' ' + when, body: baht(amtK) + ' · ' + subAcc(x.acc), schedule: { at: fire, allowWhileIdle: true }, at: fire.getTime() });
        }
        d = addMonthsDom(d, step, x.dom || parseYmd(x.next).getDate());
      }
    });
    out.sort((a, b) => a.at - b.at);
    const list = out.slice(0, 60).map((n, i) => ({ id: i + 1, title: n.title, body: n.body, schedule: n.schedule }));   // iOS keeps at most 64 pending
    if (list.length) await nat('LocalNotifications', 'schedule', { notifications: list });
  } catch (e) { /* ignore */ }
}

/* ---- weekly / monthly summary reminders. They are scheduled ahead of time, so they carry no numbers: tapping one opens the app, where the summary is calculated live. ---- */
function summaryNotifs(now) {
  const th = curLang() === 'th', out = [];
  if (cfg.sumWeek) {
    const endDay = (Number(cfg.weekStart) + 6) % 7;   // the last day of the week that starts on cfg.weekStart
    const d = new Date(); d.setHours(19, 0, 0, 0);
    for (let k = 0, n = 0; k < 60 && n < 8; k++, d.setDate(d.getDate() + 1)) {
      if (d.getDay() !== endDay || d.getTime() <= now + 60000) continue;
      const fire = new Date(d.getTime()); n++;
      out.push({ title: th ? 'สรุปสัปดาห์นี้พร้อมแล้ว' : 'Your weekly summary is ready', body: th ? 'เปิด Lemoney เพื่อดูยอดใช้ และหมวดที่เปลี่ยนไปจากสัปดาห์ก่อน' : 'Open Lemoney to see what you spent and what changed from last week.', schedule: { at: fire, allowWhileIdle: true }, at: fire.getTime() });
    }
  }
  if (cfg.sumMonth) {
    const t = new Date();
    for (let k = 0, n = 0; k < 6 && n < 3; k++) {
      const fire = new Date(t.getFullYear(), t.getMonth() + k, 1, 9, 0, 0);
      if (fire.getTime() <= now + 60000) continue;
      n++;
      const label = F_MONTH.format(new Date(fire.getFullYear(), fire.getMonth() - 1, 1));
      out.push({ title: th ? 'สรุปเดือน ' + label : label + ' summary is ready', body: th ? 'เปิด Lemoney เพื่อดูว่าเดือนที่แล้วใช้ไปเท่าไร เทียบกับเดือนก่อนหน้า' : 'Open Lemoney to see how last month went compared with the one before.', schedule: { at: fire, allowWhileIdle: true }, at: fire.getTime() });
    }
  }
  return out;
}
async function setSummaryNotify(key, on) {
  if (on) {
    try {
      const r = await nat('LocalNotifications', 'requestPermissions');
      if (!r || r.display !== 'granted') { toast('Allow notifications for Money in iPhone Settings'); return; }
    } catch (err) { toast('Notifications unavailable'); return; }
  }
  cfg[key] = !!on; saveCfg(); scheduleReminders();
}

function markNativeSegs() {
  $$('#faceSeg button').forEach(b => b.classList.toggle('on', (b.dataset.v === '1') === !!cfg.faceLock));
  $$('#notifySeg button').forEach(b => b.classList.toggle('on', (b.dataset.v === '1') === !!cfg.notify));
}
async function setFace(on) {
  if (on) {
    const ok = await unlock();
    if (!ok) { toast("Face ID didn't work — lock not enabled"); return; }
    cfg.faceLock = true;
  } else cfg.faceLock = false;
  saveCfg(); markNativeSegs();
}
async function setNotify(on) {
  if (on) {
    try {
      const r = await nat('LocalNotifications', 'requestPermissions');
      if (!r || r.display !== 'granted') { toast('Allow notifications for Money in iPhone Settings'); return; }
    } catch (err) { toast('Notifications unavailable'); return; }
    cfg.notify = true;
  } else cfg.notify = false;
  saveCfg(); markNativeSegs(); scheduleReminders();
}
function initNative() {
  if (!NATIVE) return;
  if (!IOS) { document.body.classList.add('native'); new MutationObserver(pushChrome).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['hidden'] }); return; }
  $('#nativeSettings').hidden = false;
  markNativeSegs();
  $('#faceSeg').addEventListener('click', e => {
    const b = e.target.closest('button[data-v]'); if (b) setFace(b.dataset.v === '1');
  });
  $('#notifySeg').addEventListener('click', e => {
    const b = e.target.closest('button[data-v]'); if (b) setNotify(b.dataset.v === '1');
  });
  $('#unlockBtn').addEventListener('click', unlock);
  document.addEventListener('visibilitychange', () => {
    if (authing) return;
    if (document.visibilityState === 'hidden') {
      hiddenAt = Date.now();
      if (cfg.faceLock && PROTECTED[ui.page]) showLock();   // hides the content in the app switcher
    } else {
      if (Date.now() - hiddenAt >= 30000) authed = false;
      gatePage(ui.page);
    }
  });
  document.body.classList.add('native');
  new MutationObserver(pushChrome).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['hidden'] });
  scheduleReminders();
}

/* ================= subscriptions ================= */
const subsList = () => Array.isArray(settings.subs) ? settings.subs : [];
const todayDate = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
const daysUntil = ymdStr => Math.round((parseYmd(ymdStr) - todayDate()) / 86400000);
function addMonthsDom(d, n, dom) {
  const y = d.getFullYear(), m = d.getMonth() + n;
  const last = new Date(y, m + 1, 0).getDate();
  return new Date(y, m, Math.min(dom, last));
}
function dueText(days, next) {
  if (days < 0) return 'Overdue ' + (-days) + (days === -1 ? ' day' : ' days');
  if (days === 0) return 'Due today';
  if (days === 1) return 'Tomorrow';
  if (days <= 30) return 'in ' + days + ' days';
  return F_DM.format(parseYmd(next));
}
const subAcc = v => v === CASH_KEY ? 'Cash' : (tn(acctLabel(v)) || 'Account');
const sortedSubs = () => subsList().slice().sort((a, b) => a.next.localeCompare(b.next));
const dueSubs = () => sortedSubs().filter(x => x.remind >= 0 && daysUntil(x.next) <= x.remind);

const subKind = x => (x.kind === 'card' && Array.isArray(x.plan) && x.plan.length > 0) ? 'card' : (x.kind === 'bill' ? 'bill' : 'sub');
const isCard = x => x.kind === 'card' && Array.isArray(x.plan) && x.plan.length > 0;
const curAmt = x => isCard(x) ? x.plan[0] : x.amount;
function renderSubs() {
  const list = sortedSubs();
  const monthly = list.reduce((s, x) => s + (isCard(x) ? x.plan[0] : (x.cycle === 'year' ? x.amount / 12 : x.amount)), 0);
  $('#subMonth').innerHTML = esc(baht(Math.round(monthly * 100) / 100)) + '<span class="per"> / month</span>';
  const cards = list.filter(isCard), subs = list.length - cards.length;
  const left = cards.reduce((s, x) => s + x.plan.reduce((p, v) => p + v, 0), 0);
  const parts = [];
  if (subs) parts.push(subs + (subs === 1 ? ' subscription' : ' subscriptions'));
  if (cards.length) parts.push(cards.length + (cards.length === 1 ? ' card plan' : ' card plans') + ' · ' + baht(Math.round(left * 100) / 100) + ' left');
  $('#subYear').textContent = parts.join(' · ');
  $('#subList').innerHTML = list.length ? list.map(x => {
    const d = daysUntil(x.next);
    const cls = d < 0 ? 'over' : d <= Math.max(x.remind, 0) && x.remind >= 0 ? 'soon' : '';
    const kind = isCard(x) ? 'Credit card · ' + x.plan.length + (x.plan.length === 1 ? ' payment left' : ' payments left') : (x.cycle === 'year' ? 'Yearly' : 'Monthly');
    return `<div class="srow" data-sub="${esc(x.id)}">
      <div class="mid"><div class="t">${esc(x.name)}</div>
        <div class="s">${kind} · ${esc(subAcc(x.acc))}${x.cat ? ' · ' + esc(x.cat) : ''}</div></div>
      <div class="sr"><div class="sv">${baht(curAmt(x))}</div><div class="sd ${cls}">${esc(dueText(d, x.next))}</div></div>
      <button type="button" class="paid" data-paid="${esc(x.id)}">Paid</button>
    </div>`;
  }).join('') : '<div class="empty">Nothing here yet</div>';
}

function cardDueItems() {
  return cardsList().map(c => ({ c, st: cardStatus(c) })).filter(k => k.st.billed > 0 && k.st.due && k.st.dueIn <= 3).map(k => ({ name: k.c.name + ' card', next: ymd(k.st.due) }));
}
function dueLabel() {
  const due = dueSubs().concat(cardDueItems());
  if (!due.length) return '';
  const parts = due.slice(0, 2).map(x => x.name + ' · ' + dueText(daysUntil(x.next), x.next).toLowerCase());
  return parts.join('  |  ') + (due.length > 2 ? '  +' + (due.length - 2) + ' more' : '');
}
function renderDue() {
  const due = dueSubs().concat(cardDueItems());
  const b = $('#dueBanner');
  b.hidden = !due.length || ui.page !== 'entry';
  $('#subsDot').hidden = !due.length;
  if (due.length) b.textContent = dueLabel();
}

function saveSubs(arr) {
  settings = Object.assign({}, settings, { subs: arr });
  setTimeout(scheduleReminders, 0);
  saveSettingsLocal();
  queue = queue.filter(o => o.op !== 'saveSettings');
  queue.push({ op: 'saveSettings', settings });
  saveQueue();
}

function payTap(id) {
  const x = subsList().find(q => q.id === id); if (!x) return;
  if (x.kind === 'bill') openPayBill(id); else payNow(id);
}
function payNow(id, amtOv, dateOv) {
  const x = subsList().find(q => q.id === id); if (!x) return;
  const amt = amtOv > 0 ? amtOv : curAmt(x);
  const t = {
    id: uid(), date: dateOv || todayStr(), type: 'expense', amount: amt,
    method: x.acc === CASH_KEY ? 'cash' : 'account', account: x.acc === CASH_KEY ? '' : x.acc,
    category: x.cat || NONE, sub: '', note: x.name, travel: 0, createdAt: new Date().toISOString()
  };
  tx.push(t); queue.push({ op: 'add', tx: t }); saveTx();
  const nextD = addMonthsDom(parseYmd(x.next), x.cycle === 'year' ? 12 : 1, x.dom || parseYmd(x.next).getDate());
  if (isCard(x)) {
    const rest = x.plan.slice(1);
    if (!rest.length) {
      saveSubs(subsList().filter(q => q.id !== id));
      render(); toast('Recorded ' + baht(amt) + ' · all installments paid'); sync(); return;
    }
    saveSubs(subsList().map(q => q.id === id ? Object.assign({}, q, { next: ymd(nextD), plan: rest, amount: rest[0] }) : q));
    render(); toast('Recorded ' + baht(amt) + ' · ' + rest.length + ' left · next ' + baht(rest[0]) + ' on ' + F_DM.format(nextD)); sync(); return;
  }
  saveSubs(subsList().map(q => q.id === id ? Object.assign({}, q, { next: ymd(nextD) }, x.kind === 'bill' && amtOv > 0 ? { amount: amtOv } : {}) : q));
  render();
  toast('Recorded ' + baht(amt) + ' · next ' + F_DM.format(nextD));
  sync();
}

/* ---------- credit cards ---------- */
function saveCards(arr) {
  settings = Object.assign({}, settings, { cards: arr });
  saveSettingsLocal();
  queue = queue.filter(o => o.op !== 'saveSettings');
  queue.push({ op: 'saveSettings', settings });
  saveQueue();
}
let cf = null;
function openCardForm(id) {
  const c = id ? cardsList().find(x => x.id === id) : null;
  cf = c ? { id, name: c.name, limit: String(c.limit || ''), cutoff: c.cutoff ? String(c.cutoff) : '', due: c.due ? String(c.due) : '', open: c.open ? String(c.open) : '' }
         : { id: '', name: '', limit: '', cutoff: '', due: '', open: '' };
  formSession++; pushChrome();
}
function cardForm() {
  const secs = [
    { header: { title: 'Card name' }, footer: cf.id ? 'The name can’t be changed after the card is created.' : '',
      rows: cf.id ? [{ type: 'row', title: cf.name }] : [{ type: 'field', id: 'cname', left: true, kbd: 'text', value: cf.name, placeholder: 'e.g. KTC Visa' }] },
    { header: { title: 'Credit limit' }, rows: [{ type: 'field', id: 'climit', big: true, kbd: 'decimal', value: cf.limit, placeholder: '0.00' }] },
    { header: { title: 'Statement cut-off day' }, footer: 'The day of the month your statement closes (1–31). Optional.', rows: [{ type: 'field', id: 'ccut', kbd: 'number', value: cf.cutoff, placeholder: 'e.g. 25' }] },
    { header: { title: 'Payment due day' }, footer: 'The day of the month you must pay by (1–31). Optional. You get a reminder before it.', rows: [{ type: 'field', id: 'cdue', kbd: 'number', value: cf.due, placeholder: 'e.g. 10' }] },
    { header: { title: 'Used so far' }, footer: 'What you already owe on this card before your first entry here. Optional.', rows: [{ type: 'field', id: 'copen', kbd: 'decimal', value: cf.open, placeholder: '0.00' }] }
  ];
  if (cf.id) secs.push({ rows: [{ type: 'button', id: 'cdel', title: 'Delete this card', style: 'danger' }] });
  return { page: 'form-card-' + formSession, colors: formColors('trv'), nonce: screenNonce, sections: secs };
}
const cfDay = v => { const n = parseInt(v, 10); return n >= 1 && n <= 31 ? n : 0; };
const cfNameTaken = () => cardsList().some(c => c.id !== cf.id && c.name.toLowerCase() === cf.name.trim().toLowerCase());
const cfComplete = () => !!cf && cf.name.trim().length > 0 && parseAmount(cf.limit) > 0 && !cfNameTaken();
function cfAction(kind, v) {
  const o = (v && typeof v === 'object') ? v : {};
  if (kind === 'field') {
    if (o.id === 'cname') cf.name = String(o.v); else if (o.id === 'climit') cf.limit = numOnly(String(o.v));
    else if (o.id === 'ccut') cf.cutoff = String(o.v).replace(/\D/g, '').slice(0, 2); else if (o.id === 'cdue') cf.due = String(o.v).replace(/\D/g, '').slice(0, 2);
    else if (o.id === 'copen') cf.open = numOnly(String(o.v));
  } else if (kind === 'button') { if (v === 'cdel') deleteCard(); }
}
async function deleteCard() {
  const f = cf; if (!f || !f.id) return;
  const r = await askAlert('Delete this card?', 'Past entries on it are kept.', [{ id: 'del', title: 'Delete', style: 'destructive' }, { id: 'no', title: 'Cancel', style: 'cancel' }]);
  if (r !== 'del' || cf !== f) return;
  saveCards(cardsList().filter(c => c.id !== f.id)); cf = null; render(); toast('Deleted'); sync();
}
function cardSheetAction() {
  if (!cfComplete()) { if (cf && cf.name.trim() && cfNameTaken()) toast('Already in the list'); cf = null; pushChrome(); return; }
  const c = { id: cf.id || uid(), name: cf.name.trim(), limit: parseAmount(cf.limit), cutoff: cfDay(cf.cutoff), due: cfDay(cf.due), open: parseAmount(cf.open) };
  saveCards(cf.id ? cardsList().map(x => x.id === c.id ? c : x) : cardsList().concat([c]));
  cf = null; render(); toast('Saved'); sync();
}
async function showCardDetail(id) {
  const c = cardsList().find(x => x.id === id); if (!c) return;
  const st = cardStatus(c), lines = [];
  lines.push('Used  ' + baht(st.used), 'Limit  ' + baht(st.limit), 'Available  ' + baht(st.avail));
  if (st.lastCut) lines.push('Statement balance  ' + baht(st.billed), 'New since ' + F_DM.format(st.lastCut) + '  ' + baht(st.fresh));
  if (st.due) lines.push('Payment due  ' + F_FULL.format(st.due) + ' (' + dueText(st.dueIn, ymd(st.due)).toLowerCase() + ')');
  const r = await askAlert(c.name, lines.join('\n'), [{ id: 'pay', title: 'Pay this card', style: 'default' }, { id: 'edit', title: 'Edit', style: 'default' }, { id: 'close', title: 'Close', style: 'cancel' }]);
  if (r === 'edit') openCardForm(id); else if (r === 'pay') payCard(id);
}
function payCard(id) {
  const c = cardsList().find(x => x.id === id); if (!c) return;
  const st = cardStatus(c);
  ui.mode = 'transfer'; ui.to = cardKey(c); ui.from = accountNames()[0] || CASH_KEY; if (ui.from === ui.to) ui.from = '';
  ui.category = ''; entryClear++;
  const amt = st.billed > 0 ? st.billed : st.owedNow;
  entryFill = amt > 0 ? String(amt) : ''; entryNote = ''; $('#amount').value = entryFill; $('#note').value = ''; sizeAmount();
  showPage('entry'); renderEntry();
}

/* pay a bill: the real amount differs every month */
let pf = null;
function openPayBill(id) {
  const x = subsList().find(q => q.id === id); if (!x) return;
  pf = { id, name: x.name, est: x.amount, amount: String(x.amount), date: todayStr() };
  formSession++; pushChrome();
}
function payForm() {
  return { page: 'form-pay-' + formSession, colors: formColors('trv'), nonce: screenNonce, sections: [
    { header: { title: 'Actual amount' }, footer: 'Estimate was ' + baht(pf.est) + '. Next month’s estimate becomes this amount.', rows: [{ type: 'field', id: 'pamt', big: true, kbd: 'decimal', value: pf.amount, placeholder: '0.00' }] },
    { rows: [{ type: 'date', id: 'pdate', title: 'Paid on', value: pf.date }] }
  ] };
}
const pfComplete = () => !!pf && parseAmount(pf.amount) > 0;
function pfAction(kind, v) {
  const o = (v && typeof v === 'object') ? v : {};
  if (kind === 'field') { if (o.id === 'pamt') pf.amount = numOnly(String(o.v)); else if (o.id === 'pdate') pf.date = String(o.v); }
}
function paySheetAction() {
  if (!pfComplete()) { pf = null; pushChrome(); return; }
  const f = pf; pf = null;
  payNow(f.id, parseAmount(f.amount), f.date);
}

/* editor */
let sb = null;
function openSub(id) {
  const x = id ? subsList().find(q => q.id === id) : null;
  sb = x ? { id: x.id, kind: subKind(x), name: x.name, amount: String(x.amount), cycle: x.cycle, next: x.next, acc: x.acc, cat: x.cat || '', remind: x.remind,
             plan: isCard(x) ? x.plan.map(String) : [''] }
         : { id: '', kind: ui.billTab === 'bill' ? 'bill' : ui.billTab === 'card' ? 'card' : ui.billTab === 'sub' ? 'sub' : 'bill', name: '', amount: '', cycle: 'month', next: todayStr(), acc: (ui.billTab === 'card' && cardNames().length) ? CARD_PFX + cardNames()[0] : (accountNames()[0] || CASH_KEY), cat: '', remind: 3, plan: [''] };
  formSession++; subFillVal = '';
  renderSubEditor();
  $('#subSheet').hidden = false;
  document.body.style.overflow = 'hidden';
}
function closeSub() { $('#subSheet').hidden = true; document.body.style.overflow = ''; sb = null; pushChrome(); }
function renderSubEditor() {
  const names = accountNames();
  const accItems = names.map(n => ({ v: n, n })).concat([{ v: CASH_KEY, n: 'Cash' }]);
  if (sb.acc && sb.acc !== CASH_KEY && !names.includes(sb.acc)) accItems.unshift({ v: sb.acc, n: sb.acc });
  const cats = settings.expense.map(x => parseItem(x).name);
  if (sb.cat && !cats.includes(sb.cat)) cats.push(sb.cat);
  const rem = [[-1, 'No reminder'], [0, 'On the day'], [1, '1 day before'], [3, '3 days before'], [7, '7 days before']];
  const card = sb.kind === 'card';
  $('#subTitle').textContent = (sb.id ? 'Edit ' : 'New ') + (card ? 'installment plan' : sb.kind === 'bill' ? 'bill' : 'subscription');
  const planHtml = `<div class="fld">Installments left</div>
    <input id="sbN" class="edit-in" type="text" inputmode="numeric" autocomplete="off" placeholder="e.g. 6" value="${sb.plan.length}">
    <div class="fld">Amount of each installment</div>
    <div class="plan-fill"><input id="sbFill" class="edit-in" type="text" inputmode="decimal" autocomplete="off" placeholder="Same amount for all"><button type="button" class="ghost" id="sbFillBtn">Fill all</button></div>
    <div class="plan">` + sb.plan.map((v, i) => `<div class="plan-row"><span>${i + 1}</span><input class="edit-in" type="text" inputmode="decimal" autocomplete="off" placeholder="0.00" data-plan="${i}" value="${esc(v)}" aria-label="Installment ${i + 1}"></div>`).join('') + `</div>`;
  $('#subBody').innerHTML = `
    <div class="fld">Type</div>${chipRow([{ v: 'bill', n: 'Bill' }, { v: 'sub', n: 'Subscription' }, { v: 'card', n: 'Installment' }], sb.kind, 'skind')}
    <div class="fld">Name</div><input id="sbName" class="edit-in" type="text" autocomplete="off" placeholder="${card ? 'e.g. iPhone installment' : 'e.g. Netflix'}" value="${esc(sb.name)}">
    ${card ? planHtml : `<div class="fld">Amount</div><input id="sbAmt" class="edit-in big" type="text" inputmode="decimal" autocomplete="off" placeholder="0.00" value="${esc(sb.amount)}">
    <div class="fld">Billing cycle</div>${chipRow([{ v: 'month', n: 'Monthly' }, { v: 'year', n: 'Yearly' }], sb.cycle, 'scycle')}`}
    <div class="fld">${card ? 'Next installment date' : 'Next payment date'}</div><input id="sbDate" class="edit-in" type="date" value="${esc(sb.next)}">
    <div class="fld">Always paid with</div>${chipRow(accItems, sb.acc, 'sacc')}
    <div class="fld">Category (optional)</div>${chipRow(cats.map(n => ({ v: n, n })), sb.cat, 'scat')}
    <div class="fld">Remind me</div>${chipRow(rem.map(([v, n]) => ({ v: String(v), n })), String(sb.remind), 'srem')}
    ${sb.id ? '<button type="button" class="ghost" id="sbCal">Add to Calendar (iPhone reminder)</button><button type="button" class="ghost danger" id="sbDel">Delete</button>' : ''}`;
  updateSubAction();
}
const CHECK_SVG = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
function subComplete() {
  if (!sb || !sb.name.trim() || !sb.next) return false;
  if (sb.kind === 'card') return !!sb.acc && sb.plan.length > 0 && sb.plan.every(v => parseAmount(v) > 0);
  return parseAmount(sb.amount) > 0;
}
// X while the form is incomplete, a blue tick once it is complete (a native iOS button inside the iPhone app)
function updateSubAction() {
  if (!sb) return;
  const ok = subComplete(), b = $('#closeSub');
  b.classList.toggle('confirm', ok);
  b.innerHTML = ok ? CHECK_SVG : '✕';
  b.setAttribute('aria-label', ok ? 'Add' : 'Close');
  pushChrome();
}
async function subAction() {
  if (!sb) return;
  const noun = sb.kind === 'card' ? 'installment plan' : sb.kind === 'bill' ? 'bill' : 'subscription';
  if (subComplete()) {
    const r = await askAlert(sb.id ? 'Save changes?' : 'Add this ' + noun + '?', sb.name.trim(),
      [{ id: 'ok', title: sb.id ? 'Save' : 'Add', style: 'default' }, { id: 'discard', title: 'Discard', style: 'destructive' }, { id: 'keep', title: 'Keep editing', style: 'cancel' }]);
    if (r === 'ok') saveSub(); else if (r === 'discard') closeSub();
  } else {
    const r = await askAlert(sb.id ? 'Discard changes?' : 'Discard this ' + noun + '?', sb.id ? '' : 'It will not be added.',
      [{ id: 'discard', title: 'Discard', style: 'destructive' }, { id: 'keep', title: 'Keep editing', style: 'cancel' }]);
    if (r === 'discard') closeSub();
  }
}
function saveSub() {
  const name = sb.name.trim(), sb0kind = sb.kind;
  if (!name) { toast('Enter a name'); return; }
  if (!sb.next) { toast('Pick the next payment date'); return; }
  let item;
  if (sb.kind === 'card') {
    applyPlanN();
    const plan = sb.plan.map(parseAmount);
    if (!plan.length || plan.some(v => !(v > 0))) { toast('Enter the amount of every installment'); return; }
    item = { id: sb.id || uid(), kind: 'card', name, amount: plan[0], plan, cycle: 'month', next: sb.next, dom: parseYmd(sb.next).getDate(), acc: sb.acc, cat: sb.cat, remind: Number(sb.remind) };
  } else {
    const amt = parseAmount(sb.amount);
    if (!(amt > 0)) { toast('Enter an amount first'); return; }
    item = { id: sb.id || uid(), kind: sb.kind === 'bill' ? 'bill' : undefined, name, amount: amt, cycle: sb.cycle, next: sb.next, dom: parseYmd(sb.next).getDate(), acc: sb.acc, cat: sb.cat, remind: Number(sb.remind) };
  }
  saveSubs(sb.id ? subsList().map(q => q.id === sb.id ? item : q) : subsList().concat([item]));
  closeSub(); render(); toast(sb0kind === 'bill' ? 'Bill saved' : 'Saved'); sync();
}
async function deleteSub() {
  const r = await askAlert('Delete this ' + (sb.kind === 'card' ? 'installment plan' : sb.kind === 'bill' ? 'bill' : 'subscription') + '?', sb.name, [{ id: 'del', title: 'Delete', style: 'destructive' }, { id: 'no', title: 'Cancel', style: 'cancel' }]);
  if (r !== 'del' || !sb) return;
  const id = sb.id;
  saveSubs(subsList().filter(q => q.id !== id));
  closeSub(); render(); toast('Deleted'); sync();
}
function downloadIcs() {
  const x = subsList().find(q => q.id === sb.id); if (!x) return;
  const p = n => String(n).padStart(2, '0');
  const d = parseYmd(x.next);
  const stamp = `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`;
  const esc2 = t => String(t).replace(/[\\;,]/g, m => '\\' + m).replace(/\n/g, '\\n');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Money//EN', 'BEGIN:VEVENT',
    'UID:' + x.id + '@money-app', 'DTSTAMP:' + stamp + 'T000000Z', 'DTSTART:' + stamp + 'T090000', 'DURATION:PT30M',
    'RRULE:FREQ=' + (x.cycle === 'year' ? 'YEARLY' : 'MONTHLY') + (isCard(x) ? ';COUNT=' + x.plan.length : ''),
    'SUMMARY:' + esc2(x.name + ' payment (' + baht(curAmt(x)) + ')'),
    'DESCRIPTION:' + esc2('Paid with ' + subAcc(x.acc))];
  if (x.remind >= 0) lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc2(x.name), 'TRIGGER:' + (x.remind === 0 ? 'PT0S' : '-P' + x.remind + 'D'), 'END:VALARM');
  lines.push('END:VEVENT', 'END:VCALENDAR');
  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = x.name.replace(/[^\w-]+/g, '_') + '.ics';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/* ================= edit entry ================= */
let ed = null;
const editMode = () => ed.travel ? 'travel' : ed.type;
function openEdit(id) {
  const t = tx.find(x => x.id === id); if (!t) return;
  const cat = t.travel ? tn(t.sub) : tn(t.category);
  ed = {
    id, orig: t, type: t.type, travel: !!t.travel, amount: String(t.amount), date: t.date, note: t.note || '',
    category: (cat === NONE || cat === TRAVEL && !t.travel) ? '' : (cat || ''),
    acc: t.method === 'cash' ? CASH_KEY : tn(t.account),
    from: t.method === 'cash' ? CASH_KEY : tn(t.account),
    to: t.sub === TO_CASH ? CASH_KEY : tn(t.sub)
  };
  formSession++;
  renderEdit();
  $('#editSheet').hidden = false;
  document.body.style.overflow = 'hidden';
}
function closeEdit() { $('#editSheet').hidden = true; document.body.style.overflow = ''; ed = null; }
function chipRow(items, cur, attr) {
  return `<div class="chips">` + items.map(i => `<button type="button" class="chip${i.v === cur ? ' on' : ''}" data-${attr}="${esc(i.v)}">${esc(i.n)}</button>`).join('') + '</div>';
}
function renderEdit() {
  const mode = editMode();
  $('#editSheet').className = 'sheet mode-' + mode;
  $('#editTitle').textContent = 'Edit ' + mode;
  const names = accountNames();
  const accItems = names.map(n => ({ v: n, n })).concat([{ v: CASH_KEY, n: 'Cash' }]);
  let html = `<div class="fld">Amount</div><input id="edAmt" class="edit-in big" type="text" inputmode="decimal" autocomplete="off" value="${esc(ed.amount)}" aria-label="Amount">`;
  if (mode === 'transfer') {
    const items = [{ v: CASH_KEY, n: 'Cash' }].concat(names.map(n => ({ v: n, n })));
    [ed.from, ed.to].forEach(v => { if (v && v !== CASH_KEY && !names.includes(v)) items.push({ v, n: v }); });
    html += `<div class="fld">From</div>` + chipRow(items, ed.from, 'efrom') + `<div class="fld">To</div>` + chipRow(items, ed.to, 'eto');
  } else {
    if (ed.acc && ed.acc !== CASH_KEY && !names.includes(ed.acc)) accItems.unshift({ v: ed.acc, n: ed.acc });
    const list = listFor(mode).map(x => parseItem(x).name);
    if (ed.category && !list.includes(ed.category)) list.push(ed.category);
    html += `<div class="fld">${mode === 'travel' ? 'Travel type' : 'Category'}</div>` + chipRow(list.map(n => ({ v: n, n })), ed.category, 'ecat');
    html += `<div class="fld">Paid / received via</div>` + chipRow(accItems, ed.acc, 'eacc');
  }
  html += `<div class="fld">Note</div><input id="edNote" class="edit-in" type="text" autocomplete="off" placeholder="Note (optional)" value="${esc(ed.note)}">
    <div class="fld">Date</div><input id="edDate" class="edit-in" type="date" value="${esc(ed.date)}">`;
  $('#editBody').innerHTML = html;
}
function saveEdit() {
  const amt = parseAmount(ed.amount);
  if (!(amt > 0)) { toast('Enter an amount first'); return; }
  const mode = editMode();
  const t = Object.assign({}, ed.orig, { amount: amt, date: ed.date || ed.orig.date, note: ed.note.trim() });
  if (mode === 'transfer') {
    if (!ed.from || !ed.to || ed.from === ed.to) { toast('Pick two different accounts'); return; }
    t.method = ed.from === CASH_KEY ? 'cash' : 'account';
    t.account = ed.from === CASH_KEY ? '' : ed.from;
    t.sub = ed.to === CASH_KEY ? TO_CASH : ed.to;
  } else {
    t.method = ed.acc === CASH_KEY ? 'cash' : 'account';
    t.account = t.method === 'cash' ? '' : ed.acc;
    if (mode === 'travel') { t.category = TRAVEL; t.sub = ed.category; } else { t.category = ed.category || NONE; t.sub = ''; }
  }
  tx = tx.map(x => x.id === t.id ? t : x);
  queueUpdate(t);
  saveTx(); saveQueue();
  closeEdit(); render();
  toast('Saved changes');
  sync();
}

async function editAction() {
  if (!ed) return;
  if (editComplete()) {
    const r = await askAlert('Save changes?', '', [{ id: 'ok', title: 'Save', style: 'default' }, { id: 'discard', title: 'Discard', style: 'destructive' }, { id: 'keep', title: 'Keep editing', style: 'cancel' }]);
    if (r === 'ok') saveEdit(); else if (r === 'discard') closeEdit();
  } else {
    const r = await askAlert('Discard changes?', '', [{ id: 'discard', title: 'Discard', style: 'destructive' }, { id: 'keep', title: 'Keep editing', style: 'cancel' }]);
    if (r === 'discard') closeEdit();
  }
}
function sheetAction() {
  if (lf) { listSheetAction(); return; }
  if (cf) { cardSheetAction(); return; }
  if (pf) { paySheetAction(); return; }
  if (gf) { goalSheetAction(); return; }
  if (ie || df) { debtSheetAction(); return; }
  if (sb && !$('#subSheet').hidden) subAction();
  else if (ed && !$('#editSheet').hidden) editAction();
}

/* ================= settings sheet ================= */
const LIST_KEYS = { accounts: '#edAccounts', expense: '#edExpense', income: '#edIncome', travel: '#edTravel', merchants: '#edMerchants', people: '#edPeople' };
let draft = {};
let scrollSeq = 0;
const cloneLists = src => { const d = {}; Object.keys(LIST_KEYS).forEach(k => { d[k] = (src[k] || (k === 'merchants' ? DEFAULTS.merchants : [])).slice(); }); return d; };
function renderEditor(key) {
  if (!$(LIST_KEYS[key])) return;      // lists that only exist in the iPhone app's native pages have no web editor
  $(LIST_KEYS[key]).innerHTML = draft[key].map((raw, i) =>
    `<span class="chip ed"><span class="nm">${esc(parseItem(raw).name)}</span><button type="button" data-rm="${i}" aria-label="Remove ${esc(parseItem(raw).name)}">×</button></span>`
  ).join('') + '<button type="button" class="chip add" data-add>+ Add new</button>';
  if (key === 'accounts') renderOpenList();
}
const renderEditors = () => Object.keys(LIST_KEYS).forEach(renderEditor);
function commitAdd(inp) {
  if (inp.dataset.done) return;
  inp.dataset.done = '1';
  const key = inp.closest('[data-key]').dataset.key;
  const v = inp.value.trim();
  if (v && !draft[key].some(x => parseItem(x).name.toLowerCase() === parseItem(v).name.toLowerCase())) draft[key].push(v);
  else if (v) toast('Already in the list');
  renderEditor(key);
}
function fillLists(src) { draft = cloneLists(src); openDraft = {}; renameQ = []; renderEditors(); renderOpenList(); }
function openSettings(toConnect) {
  $('#cfgUrl').value = cfg.url;
  $('#cfgKey').value = cfg.key;
  $('#testMsg').textContent = ''; $('#testMsg').className = 'hint';
  fillLists(settings);
  markSettingsSegs();
  ui.settingsSub = toConnect === true ? 'connect' : (typeof toConnect === 'string' && SET_SUBS[toConnect]) ? toConnect : '';   // the iPhone app shows Connect as its own page
  ui.directSub = typeof toConnect === 'string' && !!ui.settingsSub;   // opened straight onto a sub-page (e.g. Profile → Tax): back returns to where it came from
  showPage('settings');
  if (toConnect === true) setTimeout(() => $('#connectSec').scrollIntoView({ block: 'start' }), 0);
}
function closeSettings() { if (ui.page === 'settings') { ui.leaving = true; try { goBack(); } finally { ui.leaving = false; } } }
function markSettingsSegs() {
  $$('#themeSeg button').forEach(b => b.classList.toggle('on', b.dataset.theme === cfg.theme));
  $$('#weekSeg button').forEach(b => b.classList.toggle('on', Number(b.dataset.ws) === cfg.weekStart));
}

async function testConn() {
  const url = $('#cfgUrl').value.trim(), key = $('#cfgKey').value;
  const msg = $('#testMsg');
  if (!/^https:\/\/script\.google\.com\/.+\/exec/.test(url)) { msg.className = 'hint bad'; msg.textContent = 'The URL must start with https://script.google.com/ and end with /exec'; pushChrome(); return; }
  msg.className = 'hint'; msg.textContent = 'Testing…'; pushChrome();
  try {
    const r = await apiGet(url, key);
    if (r.ok) { msg.className = 'hint ok'; msg.textContent = `Connected ✓ Found ${(r.tx || []).length} entries`; }
    else { msg.className = 'hint bad'; msg.textContent = r.error === 'unauthorized' ? "Secret key doesn't match Code.gs" : 'The server returned an error'; }
  } catch (e) {
    msg.className = 'hint bad';
    msg.textContent = `Can't connect — check the URL, and make sure "Who has access" is set to Anyone when deploying`;
  }
  pushChrome();
}

function saveSettingsForm() {
  const newUrl = $('#cfgUrl').value.trim(), newKey = $('#cfgKey').value;
  // Connecting (or reconnecting) to a sheet, e.g. after a fresh install: the app only has default lists
  // at that point, so it must PULL the sheet's lists first instead of overwriting them.
  const connChanged = newUrl !== cfg.url || newKey !== cfg.key;
  if (connChanged) {
    cfg.url = newUrl;
    cfg.key = newKey;
    saveCfg();
    closeSettings(); render();
    toast(newUrl ? 'Connecting…' : 'Settings saved');
    sync(true);
    return;
  }
  $$('.chip-input').forEach(commitAdd);
  const newLists = cloneLists(draft), newOpen = collectOpening();
  if (JSON.stringify([cloneLists(settings), openingMap()]) === JSON.stringify([newLists, newOpen])) { closeSettings(); return; }   // nothing changed
  settings = applyRenames(Object.assign({}, settings, newLists, { opening: newOpen }));
  saveSettingsLocal();
  queue = queue.filter(o => o.op !== 'saveSettings');
  queue.push({ op: 'saveSettings', settings });
  saveQueue();
  ui.category = '';
  closeSettings();
  render();
  toast('Settings saved');
  sync();
}


/* ---------- native bars bridge (iPhone app only) ---------- */
function sheetInfo() {
  if (lf) return { title: 'Edit item', action: lfComplete() ? 'confirm' : 'close' };
  if (cf) return { title: cf.id ? 'Edit card' : 'New card', action: cfComplete() ? 'confirm' : 'close' };
  if (pf) return { title: 'Pay ' + pf.name, action: pfComplete() ? 'confirm' : 'close' };
  if (gf) return { title: gf.id ? 'Edit goal' : 'New goal', action: gfComplete() ? 'confirm' : 'close' };
  if (ie) return { title: 'Edit item', action: ieComplete() ? 'confirm' : 'close' };
  if (df) return { title: dfTitle(), action: dfComplete() ? 'confirm' : 'close' };
  if (!$('#subSheet').hidden && sb) return { title: $('#subTitle').textContent, action: subComplete() ? 'confirm' : 'close' };
  if (!$('#editSheet').hidden && ed) return { title: $('#editTitle').textContent, action: editComplete() ? 'confirm' : 'close' };
  return null;
}
let avatarSent = null;
// the profile photo goes to the native bar only when it changed (it is a long text)
function avatarOut() { const a = (settings.profile && settings.profile.photo) || ''; if (a === avatarSent) return undefined; avatarSent = a; return a; }
function setProfile(p) {
  settings = Object.assign({}, settings, { profile: Object.assign({}, settings.profile || {}, p) });
  saveSettingsLocal();
  queue = queue.filter(o => o.op !== 'saveSettings');
  queue.push({ op: 'saveSettings', settings });
  saveQueue();
  sync();
}
function profileName() {
  const n = String((settings.profile && settings.profile.name) || '').trim();
  return n || (fbUser && (fbUser.displayName || String(fbUser.email || '').split('@')[0])) || '';
}
function deployLeft() {
  const e = Number(window.__expiry) || 0;
  if (!e) return null;
  const ms = e - Date.now();
  if (ms <= 0) return { text: curLang() === 'th' ? 'หมดอายุแล้ว' : 'Expired', bad: true, end: e };
  const m = Math.floor(ms / 60000), d = Math.floor(m / 1440), hh = Math.floor((m % 1440) / 60), mm = m % 60;
  const th = curLang() === 'th';
  return { text: th ? `${d} วัน ${hh} ชม. ${mm} นาที` : `${d}d ${hh}h ${mm}m`, bad: ms < 86400000, end: e };
}
function profileModel(colors) {
  const th = curLang() === 'th', loc = th ? 'th-TH-u-ca-gregory' : 'en-GB';
  const pr = settings.profile || {};
  const secs = [];
  secs.push({ rows: [{ type: 'avatar', id: 'photo', tap: true, photo: pr.photo || '', name: profileName() || (th ? 'ชื่อของคุณ' : 'Your name'), sub: fbUser ? fbUser.email : '', rm: !!pr.photo, editId: 'pname', raw: String(pr.name || '') }] });
  const dates = tx.map(t => t.date).filter(Boolean).sort();
  const rows = [];
  if (dates.length) {
    const first = dates[0], days = Math.max(1, Math.round((todayDate() - parseYmd(first)) / 86400000) + 1);
    rows.push({ type: 'row', title: 'First entry', value: parseYmd(first).toLocaleDateString(loc, { day: 'numeric', month: 'long', year: 'numeric' }), vk: 'muted', light: true });
    rows.push({ type: 'row', title: 'Tracking for', value: th ? days + ' วัน' : days + (days === 1 ? ' day' : ' days'), vk: 'muted', light: true });
    rows.push({ type: 'row', title: 'Entries', value: String(tx.length), vk: 'muted', light: true });
  } else rows.push({ type: 'row', title: 'First entry', value: th ? 'ยังไม่มี' : 'None yet', vk: 'muted', light: true });
  secs.push({ header: { title: 'Your journey' }, rows });
  const dl = deployLeft();
  if (dl) secs.push({ header: { title: 'iPhone app' }, footer: 'The app stops opening when this reaches zero. Connect your iPhone to your Mac and run it from Xcode again before then.',
    rows: [{ type: 'row', title: 'Next deploy from Mac in', value: dl.text, vk: dl.bad ? 'neg' : 'muted' },
      { type: 'row', title: 'Expires on', value: new Date(dl.end).toLocaleString(loc, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }), vk: 'muted', light: true }] });
  if (window.__build) secs.push({ rows: [{ type: 'row', title: 'App build', value: String(window.__build), vk: 'muted', light: true }] });
  { const st = chromeSync.state, bad = st === 'err';
    secs.push({ header: { title: 'Sync' }, footer: st === 'warn' ? 'The small icon next to the title shows when entries are waiting to upload. They upload by themselves once you are back online.' : bad ? 'The small red icon next to the title means something needs attention.' : '',
      rows: [{ type: 'row', id: 'psync', tap: true, title: 'Sync now', value: chromeSync.text || '', vk: bad ? 'neg' : 'muted', chevron: 'right', light: true }] }); }
  secs.push({ rows: (window.WEBUI ? [{ type: 'row', id: 'help', tap: true, title: 'How to use', value: '', vk: 'muted', chevron: 'right', light: true }] : []).concat([{ type: 'row', id: 'tax', tap: true, title: 'Tax', value: '', vk: 'muted', chevron: 'right', light: true }, { type: 'row', id: 'settings', tap: true, title: 'Settings', value: '', vk: 'muted', chevron: 'right', light: true }]) });
  return { page: 'profile', colors, sections: secs };
}
setInterval(() => { if (ui.page === 'profile' && !document.hidden) pushChrome(); }, 15000);
/* ---------- home-screen widget: daily spending + the PromptPay payload, sent to native (which shares it with the widget) ---------- */
let widgetTimer = 0, widgetLast = '';
function widgetData() {
  const pr = settings.profile || {}, from = new Date(); from.setDate(from.getDate() - 40);
  const fromS = ymd(from), days = {};
  tx.forEach(t => { if (t.type === 'expense' && t.date >= fromS) days[t.date] = (days[t.date] || 0) + (Number(t.amount) || 0); });
  Object.keys(days).forEach(k => { days[k] = Math.round(days[k] * 100) / 100; });
  return { days, qr: ppPayload(pr.pp, ''), name: profileName() || '', th: curLang() === 'th' };
}
function scheduleWidget() {
  clearTimeout(widgetTimer);
  widgetTimer = setTimeout(() => {
    try {
      const h = chromeH(); if (!h) return;
      const w = widgetData(), j = JSON.stringify(w);
      if (j === widgetLast) return;
      widgetLast = j; h.postMessage({ widget: w });
    } catch (e) { /* ignore */ }
  }, 600);
}
function pushChrome() {
  if (!NATIVE) return;
  scheduleWidget();
  try {
    const bg = getComputedStyle(document.body).backgroundColor;
    const h = chromeH();
    if (h) {
      const sheet = sheetInfo();
      const open = $('#lock').hidden;
      h.postMessage(trDeep({
        lang: curLang(),
        page: ui.page, title: settingsTitle(), back: !!SUBPAGE[ui.page],
        tabs: !SUBPAGE[ui.page], due: !$('#subsDot').hidden, dueN: dueSubs().length + cardDueItems().length,
        entry: ui.page === 'entry' ? entryState() : null,
        screen: open ? screenModel() : null,
        form: (open && sheet) ? formModel() : null,
        protect: !!(cfg.faceLock && PROTECTED[ui.page]), lock: !open,
        auth: authGate() ? { step: acct.step, msg: acct.msg, bad: acct.bad, busy: acct.busy, email: acct.email } : null,
        modal: !!document.querySelector('.sheet:not([hidden]):not(#subSheet):not(#editSheet)'),
        sheet,
        sync: chromeSync.state, syncText: chromeSync.text, theme: cfg.theme, bg, avatar: avatarOut()
      }));
    }
  } catch (e) { /* ignore */ }
}

/* ---------- native Add page: state out, actions in ---------- */
let entryNote = '', entryFill = '', entryClear = 0, entryFocus = 0, colorCache = { key: '', v: null };
function rgbOf(cssVar) {
  const d = document.createElement('div');
  d.style.cssText = 'position:absolute;visibility:hidden;background:var(' + cssVar + ')';
  document.body.appendChild(d);
  const c = getComputedStyle(d).backgroundColor;
  d.remove();
  return c;
}
function entryColors() {
  const key = cfg.theme + (matchMedia('(prefers-color-scheme: dark)').matches ? 'd' : 'l');
  if (colorCache.key !== key) {
    colorCache = { key, v: { bg: rgbOf('--bg'), card: rgbOf('--card'), text: rgbOf('--text'), muted: rgbOf('--muted'), chip: rgbOf('--chip'), line: rgbOf('--line'),
      exp: rgbOf('--exp'), inc: rgbOf('--inc'), trv: rgbOf('--trv'), trf: rgbOf('--trf'), s1: rgbOf('--s1'), s2: rgbOf('--s2'), s3: rgbOf('--s3'), s4: rgbOf('--s4'), s5: rgbOf('--s5'), s6: rgbOf('--s6'), so: rgbOf('--s-other'),
      expense: rgbOf('--exp'), income: rgbOf('--inc'), travel: rgbOf('--trv'), transfer: rgbOf('--trf') } };
  }
  return colorCache.v;
}
const effMethod = () => (ui.method === 'card' && (ui.mode === 'income' || ui.mode === 'transfer')) ? 'account' : ui.method;
function entryState() {
  const isTr = ui.mode === 'transfer';
  const names = accountNames();
  const cnames = cardNames();
  if (ui.method === 'card' && (!ui.card || !cnames.includes(ui.card))) ui.card = cnames[0] || '';
  const colors = entryColors();
  return {
    mode: ui.mode, method: effMethod(), cardOn: ui.mode !== 'income' && ui.mode !== 'transfer', cards: cnames, card: ui.card,
    accounts: (!isTr && ui.method === 'account' && names.length > 1) ? favChips(names, 'accounts', ui.account, ui.accOpen) : [],
    account: ui.account,
    catLabel: ui.mode === 'travel' ? 'Travel type' : 'Category',
    fareOn: ui.mode === 'travel' && /MRT|BTS|ARL|Airport|แอร์พอร์ต/i.test(String(ui.category || '')),
    mers: (ui.mode === 'expense' || ui.mode === 'travel') ? favChips(merchantNames(), 'merchants', ui.merchant, ui.merOpen) : [], merchant: ui.merchant,
    cats: isTr ? [] : favChips(listFor(ui.mode).map(c => parseItem(c).name), ui.mode, ui.category, ui.catOpen), category: ui.category,
    ends: isTr ? [{ v: CASH_KEY, n: 'Cash' }].concat(names.map(n => ({ v: n, n }))) : [], toEnds: isTr ? [{ v: CASH_KEY, n: 'Cash' }].concat(names.map(n => ({ v: n, n })), cnames.map(n => ({ v: CARD_PFX + n, n }))) : [], from: ui.from, to: ui.to,
    date: ui.date, saveTitle: $('#saveBtn').textContent,
    due: ui.page === 'entry' ? dueLabel() : '',   // computed here, not read from the DOM: the DOM banner is refreshed a moment after a page change
    setup: !hasBackend(), clear: entryClear, fill: entryFill, noteFill: entryNote, focus: entryFocus,
    colors, accent: colors[ui.mode]
  };
}
function entryAction(kind, v) {
  if (kind === 'account' || kind === 'category' || kind === 'merchant') v = unT(v);
  switch (kind) {
    case 'mode': ui.mode = v; ui.category = ''; ui.catOpen = false; renderEntry(); break;
    case 'method': ui.method = v; renderEntry(); break;
    case 'card': ui.card = unT(v); renderEntry(); break;
    case 'account':
      if (v === '__more__' || v === '__less__') { ui.accOpen = v === '__more__'; renderEntry(); break; }
      ui.account = v; ui.accOpen = false; renderEntry(); break;
    case 'category':
      if (v === '__more__' || v === '__less__') { ui.catOpen = v === '__more__'; renderEntry(); break; }
      ui.category = ui.category === v ? '' : v; ui.catOpen = false; renderEntry(); break;
    case 'merchant':
      if (v === '__more__' || v === '__less__') { ui.merOpen = v === '__more__'; renderEntry(); break; }
      ui.merchant = ui.merchant === v ? '' : v; ui.merOpen = false; renderEntry(); break;
    case 'from': ui.from = v; if (ui.to === ui.from) ui.to = ''; renderEntry(); break;
    case 'to': ui.to = v; if (ui.from === ui.to) ui.from = ''; renderEntry(); break;
    case 'swap': [ui.from, ui.to] = [ui.to, ui.from]; renderEntry(); break;
    case 'date': ui.date = v || todayStr(); break;
    case 'note': $('#note').value = String(v); break;
    case 'amount': $('#amount').value = String(v).replace(/[^\d.,]/g, ''); sizeAmount(); break;
    case 'save': addEntry(); break;
    case 'setup': openSettings(true); break;
    case 'due': showPage('subs'); break;
  }
}


/* ---------- native list screens (Balance, Subs, Recent, Summary, Settings) and form sheets: model out, actions in ---------- */
let screenNonce = 0;
const refreshScreen = () => { screenNonce++; pushChrome(); };   // forces the native side to rebuild (e.g. a switch that must snap back)
const numOnly = v => String(v).replace(/[^\d.,]/g, '');
const segItems = pairs => pairs.map(([v, n]) => ({ v, n }));

function txRow(t, mp) {
  const info = itemInfo(t, mp);
  const end = (cash, name) => cash ? 'Cash' : (tn(acctLabel(name)) || 'Account');
  const way = t.type === 'transfer' ? end(t.method === 'cash', t.account) + ' → ' + end(t.sub === TO_CASH, t.sub) : end(t.method === 'cash', t.account);
  const sign = t.type === 'transfer' ? '' : t.type === 'income' ? '+' : '−';
  return { type: 'row', id: t.id, tap: true, del: t.id, icon: info.icon, title: info.title, sub: [way, t.note].filter(Boolean).join(' · '),
    value: sign + money(t.amount), vk: t.type };
}
// transactions grouped under one header per day (Recent and the Summary entries list)
function daySections(list, all) {
  const mp = maps();
  const groups = [];
  list.forEach(t => {
    let g = groups[groups.length - 1];
    if (!g || g.date !== t.date) { g = { date: t.date, items: [] }; groups.push(g); }
    g.items.push(t);
  });
  return groups.map(g => {
    const dayExp = sum(all.filter(x => x.date === g.date && x.type === 'expense'));
    return { header: { title: dateLabel(g.date), trailing: dayExp ? 'Spent ' + baht(dayExp) : '' }, rows: g.items.map(t => txRow(t, mp)) };
  });
}

/* ---- vs previous period (same days so far, or the whole period) ---- */
function prevPeriod(range, p) {
  if (range === 'week') { const a = addDays(parseYmd(p.s), -7); return { s: ymd(a), e: ymd(addDays(a, 6)) }; }
  if (range === 'month') { const a = new Date(p.y, p.m - 1, 1); return { s: ymd(a), e: ymd(new Date(a.getFullYear(), a.getMonth() + 1, 0)) }; }
  if (range === 'year') return { s: `${p.y - 1}-01-01`, e: `${p.y - 1}-12-31` };
  return null;
}
const catKey = t => t.travel ? TRAVEL : (tn(t.category) || NONE);
function compareSections(p, cur) {
  const pv = prevPeriod(ui.range, p); if (!pv) return [];
  const th = curLang() === 'th', same = cur && ui.cmpMode !== 'full';
  let curE = p.e, prevE = pv.e;
  if (same) {
    const n = Math.round((parseYmd(todayStr()) - parseYmd(p.s)) / 86400000);
    curE = todayStr(); const lim = ymd(addDays(parseYmd(pv.s), n)); if (lim < prevE) prevE = lim;
  }
  const a = tx.filter(t => t.type === 'expense' && t.date >= p.s && t.date <= curE);
  const b = tx.filter(t => t.type === 'expense' && t.date >= pv.s && t.date <= prevE);
  if (!a.length && !b.length) return [];
  const ca = new Map(), cb = new Map();
  a.forEach(t => ca.set(catKey(t), (ca.get(catKey(t)) || 0) + t.amount));
  b.forEach(t => cb.set(catKey(t), (cb.get(catKey(t)) || 0) + t.amount));
  const delta = (x, y) => {
    const d = x - y;
    if (!y) return x ? { cap: th ? 'ใหม่' : 'New', ck: 'over' } : { cap: '', ck: '' };
    if (!d) return { cap: th ? 'เท่าเดิม' : 'Same', ck: '' };
    const pc = Math.round(Math.abs(d) / y * 100);
    return { cap: (d > 0 ? '↑ ' : '↓ ') + baht(Math.abs(d)) + ' (' + pc + '%)', ck: d > 0 ? 'over' : '' };
  };
  const mk = (title, x, y) => { const dl = delta(x, y); return { type: 'row', title, sub: (th ? 'ก่อนหน้า ' : 'Before ') + baht(y), value: baht(x), caption: dl.cap, ck: dl.ck }; };
  const names = [...new Set([...ca.keys(), ...cb.keys()])].sort((m, n) => ((ca.get(n) || 0) - (cb.get(n) || 0)) - ((ca.get(m) || 0) - (cb.get(m) || 0)) || (ca.get(n) || 0) - (ca.get(m) || 0));
  const rows = [mk('Total', sum(a), sum(b))].concat(names.map(k => mk(k, ca.get(k) || 0, cb.get(k) || 0)));
  const secs = [];
  const head = { title: ui.range === 'week' ? 'vs last week' : ui.range === 'year' ? 'vs last year' : 'vs last month' };
  if (cur) secs.push({ header: head, rows: [{ type: 'seg', id: 'cmp', plain: true, sel: same ? 'same' : 'full', items: segItems([['same', 'Same days'], ['full', 'Whole period']]) }] });
  secs.push(cur ? { rows } : { header: head, rows });
  return secs;
}

/* ---- Top shops (the shop picked on the Add page is saved at the start of the note) ---- */
function shopOf(t) {
  const note = String(t.note || '');
  const names = merchantNames().slice().sort((x, y) => y.length - x.length);
  for (const n of names) {
    if (note === n) return { shop: n, rest: '' };
    if (note.startsWith(n + ' · ')) return { shop: n, rest: note.slice(n.length + 3) };
  }
  return { shop: '', rest: note };
}
function topSections(exp) {
  if (!exp.length) return [];
  const th = curLang() === 'th', mode = ui.topMode || 'total';
  const NOSHOP = 'No shop';
  let rows;
  if (mode === 'big') {
    rows = exp.slice().sort((x, y) => y.amount - x.amount).slice(0, 8).map(t => {
      const o = shopOf(t);
      return { type: 'row', title: o.shop || o.rest || catKey(t), sub: F_DM.format(parseYmd(t.date)) + ((o.shop && o.rest) ? ' · ' + o.rest : ''), value: baht(t.amount), vk: 'neg' };
    });
  } else {
    const g = new Map();
    exp.forEach(t => { const k = shopOf(t).shop || NOSHOP, r = g.get(k) || { n: 0, v: 0 }; r.n++; r.v += t.amount; g.set(k, r); });
    rows = [...g.entries()].sort((x, y) => mode === 'count' ? (y[1].n - x[1].n || y[1].v - x[1].v) : y[1].v - x[1].v).slice(0, 8).map(([k, r]) => ({
      type: 'row', title: k, sub: th ? r.n + ' ครั้ง · เฉลี่ย ' + baht(Math.round(r.v / r.n)) : r.n + (r.n === 1 ? ' visit' : ' visits') + ' · avg ' + baht(Math.round(r.v / r.n)), value: baht(r.v), vk: 'neg' }));
  }
  return [{ header: { title: 'Top shops' }, rows: [{ type: 'seg', id: 'topm', plain: true, sel: mode, items: segItems([['total', 'Total'], ['count', 'Most visits'], ['big', 'Biggest']]) }] }, { rows }];
}

function summaryModel(colors) {
  const p = periodOf(ui.range, ui.anchor);
  const inRange = tx.filter(t => t.date >= p.s && t.date <= p.e);
  const inc = inRange.filter(t => t.type === 'income');
  const exp = inRange.filter(t => t.type === 'expense');
  const incSum = sum(inc), expSum = sum(exp), net = incSum - expSum;
  const cur = isCurrent(p);
  const secs = [];
  secs.push({ rows: [{ type: 'seg', id: 'range', plain: true, sel: ui.range, items: segItems([['day', 'Day'], ['week', 'Week'], ['month', 'Month'], ['year', 'Year']]) }] });
  secs.push({ rows: [{ type: 'nav', title: periodLabel(ui.range, p), next: !cur, today: !cur }] });
  secs.push({ rows: [{ type: 'totals', items: [
    { l: 'Income', v: baht(incSum), k: 'inc' }, { l: 'Expenses', v: baht(expSum), k: 'exp' }, { l: 'Balance', v: baht(net), k: net < 0 ? 'neg' : '' }] }] });

  /* income vs expenses */
  if (ui.range === 'day') {
    const max = Math.max(incSum, expSum);
    secs.push({ header: { title: 'Income vs expenses' }, rows: [
      { type: 'bar', title: 'Income', value: baht(incSum), w: max ? incSum / max : 0, k: 'i' },
      { type: 'bar', title: 'Expenses', value: baht(expSum), w: max ? expSum / max : 0, k: 'e' }] });
  } else {
    const cd = chartData(p, inc, exp);
    secs.push({ header: { title: cd.title }, rows: [{ type: 'chart', buckets: cd.buckets.map(b => ({
      l: b.label, e: b.e, i: b.i, cur: !!b.cur, tip: `${b.full} · Spent ${baht(b.e)} · Income ${baht(b.i)}` })) }] });
  }

  /* monthly budget */
  if (ui.range === 'month') {
    const b = budgets();
    const head = { title: 'Monthly budget', action: { id: 'bud', title: ui.budEdit ? 'Done' : 'Set budget' } };
    if (ui.budEdit) {
      const draftOf = (key, val) => key in ui.budDraft ? ui.budDraft[key] : (val ? String(val) : '');
      const field = (label, key, val) => ({ type: 'field', id: 'bud:' + key, title: label, kbd: 'decimal', value: draftOf(key, val), placeholder: 'No limit' });
      secs.push({ header: head, footer: 'Monthly limits in baht. Leave a field empty for no limit.',
        rows: [field('Total (all spending)', '__total__', b.total)].concat(budgetNames().map(n => field(n, n, b.cats[n]))) });
    } else {
      const spentBy = {};
      exp.forEach(t => { const k = t.travel ? TRAVEL : (tn(t.category) || NONE); spentBy[k] = (spentBy[k] || 0) + t.amount; });
      const rows = [];
      const bar = (name, spent, budget) => {
        const pct = budget ? spent / budget : 0;
        const k = pct > 1 ? 'over' : pct >= 0.8 ? 'warn' : 'ok';
        const left = budget - spent;
        return { type: 'bar', title: name, value: baht(spent) + ' / ' + baht(budget), w: Math.min(pct, 1), k,
          note: Math.round(pct * 100) + '% used · ' + (left >= 0 ? baht(left) + ' left' : baht(-left) + ' over') };
      };
      if (b.total) rows.push(bar('Total', expSum, b.total));
      Object.keys(b.cats).forEach(k => { if (Number(b.cats[k]) > 0) rows.push(bar(k, spentBy[k] || 0, Number(b.cats[k]))); });
      secs.push(rows.length ? { header: head, rows } : { header: head, footer: 'Tap “Set budget” to add monthly limits per category.', rows: [{ type: 'empty', text: 'No budget set yet' }] });
    }
  }

  /* composition */
  const comp = rows2 => {
    const total = sum(rows2.map(r => ({ amount: r[1] })));
    const parts = compParts(rows2, total);
    return { type: 'stack', parts: parts.map(q => ({ n: q.name, v: baht(q.v), pct: q.pct, c: q.other ? -1 : q.ci, f: q.v })) };
  };
  if (exp.length) {
    secs.push({ header: { title: 'Expenses by category' }, rows: [comp(groupSum(exp, t => t.travel ? TRAVEL : (tn(t.category) || NONE)))] });
    secs.push({ header: { title: 'By payment method' }, rows: [comp(groupSum(exp, t => t.method === 'cash' ? 'Cash' : (tn(acctLabel(t.account)) || 'Account')))] });
    const travel = exp.filter(t => t.travel);
    if (travel.length) secs.push({ header: { title: 'Travel', trailing: baht(sum(travel)) }, rows: [comp(groupSum(travel, t => tn(t.sub) || 'Other'))] });
  }

  /* vs previous period · top shops */
  if (ui.range !== 'day') compareSections(p, cur).forEach(x => secs.push(x));
  topSections(exp).forEach(x => secs.push(x));

  /* entries (collapsible) / monthly table */
  const open = !!ui.entriesOpen;
  if (ui.range === 'year') {
    secs.push({ rows: [{ type: 'row', id: 'detail', tap: true, title: 'Monthly summary', chevron: open ? 'up' : 'down' }] });
    if (open) {
      const rows = [];
      for (let m = 0; m < 12; m++) {
        const pre = `${p.y}-${pad(m + 1)}`;
        const mi = sum(inc.filter(x => x.date.startsWith(pre))), me = sum(exp.filter(x => x.date.startsWith(pre)));
        if (!mi && !me) continue;
        rows.push({ type: 'row', title: F_M.format(new Date(p.y, m, 1)), sub: 'Income ' + baht(mi) + ' · Expenses ' + baht(me), value: baht(mi - me), vk: (mi - me) < 0 ? 'neg' : '' });
      }
      secs.push({ rows: rows.length ? rows : [{ type: 'empty', text: 'No entries this year' }] });
    }
  } else {
    secs.push({ rows: [{ type: 'row', id: 'detail', tap: true, title: 'Entries (' + inRange.length + ')', chevron: open ? 'up' : 'down' }] });
    if (open) {
      if (!inRange.length) secs.push({ rows: [{ type: 'empty', text: 'No entries yet' }] });
      else {
        const sorted = sortTx(inRange);
        if (ui.range === 'day') secs.push({ rows: sorted.map(t => txRow(t, maps())) });
        else daySections(sorted, sorted).forEach(sc => secs.push(sc));
      }
    }
  }
  return { page: 'summary', colors, nonce: screenNonce, sections: secs };
}

const SETTINGS_LISTS = [['accounts', 'Accounts'], ['expense', 'Expense categories'], ['income', 'Income categories'], ['travel', 'Travel types'], ['merchants', 'Shops & apps'], ['people', 'People']];
// pages inside Settings (iPhone app): [full name, short title shown in the top bar]
const SET_SUBS = { open: ['Starting balances', 'Start balances'], accounts: ['Accounts', 'Accounts'], expense: ['Expense categories', 'Expenses'],
  income: ['Income categories', 'Income'], travel: ['Travel types', 'Travel'], merchants: ['Shops & apps', 'Shops'], people: ['People', 'People'], cards: ['Credit cards', 'Cards'], appearance: ['Appearance', 'Appearance'], connect: ['Google Sheet (old)', 'Google Sheet'], account: ['Account', 'Account'], backup: ['Backup & restore', 'Backup'], pay: ['PromptPay QR', 'PromptPay'], fare: ['Fare type', 'Fare type'], help: ['How to use', 'How to use'], tax: ['Tax', 'Tax'], taxinc: ['Income categories', 'Income'] };
const settingsTitle = () => (ui.page === 'settings' && ui.settingsSub) ? SET_SUBS[ui.settingsSub][1] : (ui.page === 'summary' && ui.sumView === 'balance') ? 'Balance' : (ui.page === 'summary' && ui.sumView === 'goals') ? 'Goals' : (ui.page === 'person') ? personName() : (ui.page === 'goal') ? goalName() : TITLES[ui.page];
const FARE_TL = { general: 'General', student: 'Student', senior: 'Senior' };
function fareSummary() {
  const t = ['mrt', 'bts', 'arl'].map(userFareType);
  return t[0] === t[1] && t[1] === t[2] ? FARE_TL[t[0]] : 'Custom';
}

/* ================= How to use (web): shown from Profile; the same text feeds the first-run tour in webui.js ================= */
const HELP = [
  { id: 'start', t: ['Record an entry', 'บันทึกรายการ'],
    b: ['Open the Add tab.\n• Pick Expense, Income, Travel or Transfer.\n• Type the amount, choose how you paid (Account, Cash or Credit card), then a category. A shop or app is optional.\n• Add a note or change the date if you need to, then tap Save.\nTip: in Settings, tap ★ next to the accounts, categories and shops you use most. The Add page then shows only those, and the arrow reveals the rest.',
        'เปิดแท็บ Add (เพิ่ม)\n• เลือก รายจ่าย รายรับ เดินทาง หรือโอนเงิน\n• ใส่จำนวนเงิน เลือกวิธีจ่าย (บัญชี เงินสด หรือบัตรเครดิต) แล้วเลือกหมวด ส่วนร้านค้า/แอพจะเลือกหรือไม่ก็ได้\n• ใส่โน้ตหรือเปลี่ยนวันที่ถ้าต้องการ แล้วกดบันทึก\nเคล็ดลับ: ในตั้งค่า กด ★ ข้างบัญชี หมวด และร้านที่ใช้บ่อย หน้า Add จะแสดงเฉพาะที่ติดดาว และกดลูกศรเพื่อดูที่เหลือ'] },
  { id: 'travel', t: ['Travel and train fares', 'การเดินทางและค่ารถไฟฟ้า'],
    b: ['Choose Travel, then a travel type such as MRT, BTS or Airport Link. A "Calculate train fare" button appears.\n• Pick the start and end station. The fare follows the published tables.\n• Tap "Use this fare" to fill in the amount and note.\n• Set your passenger type (General, Student or Senior) for each system in Settings → Fare type.\n• Forgot your discount card today? Tick "No discount card today" to use the regular fare.',
        'เลือก เดินทาง แล้วเลือกประเภท เช่น MRT, BTS หรือแอร์พอร์ตลิงก์ จะมีปุ่ม "คำนวณค่าโดยสารรถไฟฟ้า"\n• เลือกสถานีต้นทางและปลายทาง ราคาเป็นไปตามตารางที่ประกาศ\n• กด "ใช้ค่าโดยสารนี้" เพื่อเติมจำนวนเงินและโน้ตให้\n• ตั้งประเภทผู้โดยสาร (บุคคลทั่วไป นักเรียน หรือผู้สูงอายุ) แยกตามระบบได้ที่ ตั้งค่า → ประเภทผู้โดยสาร\n• วันไหนลืมบัตรส่วนลด ติ๊ก "วันนี้ไม่มีบัตรส่วนลด" เพื่อคิดราคาปกติ'] },
  { id: 'bills', t: ['Bills and subscriptions', 'บิลและสมาชิก'],
    b: ['The Bills tab keeps your regular payments: bills, subscriptions and card installments.\n• Add one with its amount and due day.\n• When you pay, mark it paid. You can enter the real amount for that month.\n• Items that are due soon show up on the Add page.',
        'แท็บ Bills เก็บรายการที่จ่ายเป็นประจำ ทั้งบิล สมาชิก และผ่อนบัตร\n• เพิ่มรายการพร้อมจำนวนเงินและวันครบกำหนด\n• ตอนจ่ายให้กดว่าจ่ายแล้ว และใส่ยอดจริงของเดือนนั้นได้\n• รายการที่ใกล้ครบกำหนดจะแจ้งไว้ที่หน้า Add'] },
  { id: 'debts', t: ['Debts and splitting bills', 'หนี้และการหารบิล'],
    b: ['The Debts tab tracks money you lend, borrow or split.\n• Add a person, then record that you lent, borrowed or split a bill.\n• Switch between By person and By item.\n• Record each payment back until it is settled.',
        'แท็บ Debts ใช้ติดตามเงินที่ให้ยืม ยืม หรือหารกัน\n• เพิ่มบุคคล แล้วบันทึกว่าให้ยืม ยืม หรือหารบิล\n• สลับดูได้ทั้งตามคน (By person) และตามรายการ (By item)\n• บันทึกการจ่ายคืนทีละครั้งจนเคลียร์ครบ'] },
  { id: 'summary', t: ['Summary and comparing periods', 'สรุปและเทียบช่วงเวลา'],
    b: ['The Summary tab has three views: Balance, Summary and Goals.\n• Summary shows Day, Week, Month or Year. Use the arrows to move to another period.\n• Cards compare with the previous period and list your top shops.\n• Tap a bar in a chart to see the details.',
        'แท็บ Summary มี 3 มุมมอง: Balance, Summary และ Goals\n• มุมมอง Summary ดูได้ตามวัน สัปดาห์ เดือน หรือปี กดลูกศรเพื่อย้ายช่วง\n• มีการ์ดเทียบกับช่วงก่อนหน้าและร้านที่ใช้บ่อยที่สุด\n• กดแท่งในกราฟเพื่อดูรายละเอียด'] },
  { id: 'goals', t: ['Savings goals and budget', 'เป้าหมายออมและงบประมาณ'],
    b: ['• Goals: in Summary, choose Goals and add a target. Progress follows the balance of the account you link.\n• Budget: in Summary, tap "Set budget" to set a monthly limit per category.',
        '• เป้าหมาย: ใน Summary เลือก Goals แล้วเพิ่มเป้าหมาย ความคืบหน้าจะตามยอดของบัญชีที่ผูกไว้\n• งบประมาณ: ใน Summary กด "Set budget" เพื่อตั้งวงเงินรายเดือนแต่ละหมวด'] },
  { id: 'qr', t: ['PromptPay QR', 'QR พร้อมเพย์'],
    b: ['• Set your phone or ID number in Settings → PromptPay QR, and choose the account that receives money.\n• Tap the QR button at the top. Type an amount if you want one, and anyone can scan it with a banking app.\n• When the money arrives, tap "Received" to record it as income.',
        '• ตั้งเบอร์โทรหรือเลขบัตรประชาชนที่ ตั้งค่า → PromptPay QR และเลือกบัญชีที่รับเงิน\n• กดปุ่ม QR ด้านบน ใส่จำนวนเงินถ้าต้องการ แล้วให้อีกฝ่ายสแกนด้วยแอพธนาคาร\n• เมื่อเงินเข้าแล้ว กด "ได้รับเงินแล้ว" เพื่อบันทึกเป็นรายรับ'] },
  { id: 'backup', t: ['Backup and export', 'สำรองข้อมูลและส่งออก'],
    b: ['In Settings → Backup & restore you can save a full backup, export your entries as CSV for Excel, and restore from a backup file.',
        'ใน ตั้งค่า → Backup & restore สำรองข้อมูลทั้งหมด ส่งออกรายการเป็น CSV เพื่อเปิดใน Excel และกู้คืนจากไฟล์สำรองได้'] },
  { id: 'sync', t: ['Sync and your account', 'การซิงก์และบัญชีของคุณ'],
    b: ['Sign in with your account and your data syncs by itself. Entries made offline are saved on this device and upload when you are back online. The small dot beside the title shows the status.',
        'ล็อกอินด้วยบัญชีของคุณ ข้อมูลจะซิงก์เอง รายการที่บันทึกตอนออฟไลน์จะเก็บไว้ในเครื่องก่อน แล้วอัปโหลดเมื่อกลับมาออนไลน์ จุดเล็กข้างชื่อหน้าแสดงสถานะ'] },
  { id: 'iphone', t: ['iPhone app only', 'เฉพาะแอป iPhone'],
    b: ['These need the iPhone app: scanning a bank slip, home-screen widgets, reminder and weekly/monthly summary notifications, and the Face ID lock.',
        'ฟีเจอร์เหล่านี้ใช้ได้เฉพาะแอป iPhone: สแกนสลิปธนาคาร วิดเจ็ตหน้าจอหลัก แจ้งเตือนบิลและสรุปรายสัปดาห์/เดือน และล็อกด้วย Face ID'] }
];
window.__help = HELP;
function helpModel(base) {
  const th = curLang() === 'th', i = th ? 1 : 0;
  const secs = [{ footer: th ? 'แตะหัวข้อด้านล่างเพื่ออ่านทีละเรื่อง' : '', rows: [{ type: 'note', text: th ? 'วิธีใช้ Lemoney แบบสั้นๆ' : 'A short guide to Lemoney.', nk: 'help' }] }];
  HELP.forEach(h => secs.push({ header: { title: h.t[i] }, rows: [{ type: 'note', text: h.b[i], nk: 'help' }] }));
  secs[0].footer = '';
  secs.push({ rows: [{ type: 'button', id: 'tour', title: th ? 'ดูแนะนำการใช้งานอีกครั้ง' : 'Show the intro tour again', glass: true }] });
  return Object.assign({ page: 'settings:help', sections: secs }, base);
}
function settingsModel(colors) {
  const secs = [];
  const sub = ui.settingsSub;
  const base = { colors, nonce: screenNonce };
  if (!sub) {
    secs.push({ header: { title: 'Account' }, rows: [{ type: 'row', id: 'sub:account', tap: true, title: fbUser ? fbUser.email : 'Sign in or create account', value: '', vk: 'muted', chevron: 'right', light: true }] });
    secs.push({ rows: [{ type: 'row', id: 'sub:appearance', tap: true, title: SET_SUBS.appearance[0], value: '', vk: 'muted', chevron: 'right', light: true }] });
    if (IOS) {
      secs.push({ header: { title: 'iPhone app' }, footer: 'Ask for Face ID (or your passcode) when you open Balance or Summary. It stays unlocked until you leave the app for more than 30 seconds.',
      rows: [{ type: 'switch', id: 'face', title: 'Face ID lock', on: !!cfg.faceLock }] });
  secs.push({ footer: 'Sends an iPhone notification at 9:00 before each subscription is due, using the reminder you set for it.',
      rows: [{ type: 'switch', id: 'notify', title: 'Subscription reminders', on: !!cfg.notify }] });
      secs.push({ footer: 'Reminds you to open your summary: on the last day of your week at 19:00, and on the 1st of each month at 9:00. The notification has no numbers; the summary is worked out when you open the app.',
        rows: [{ type: 'switch', id: 'sumw', title: 'Weekly summary', on: !!cfg.sumWeek }, { type: 'switch', id: 'summ', title: 'Monthly summary', on: !!cfg.sumMonth }] });
    }
    const nav = (key, value) => ({ type: 'row', id: 'sub:' + key, tap: true, title: SET_SUBS[key][0], value, vk: 'muted', chevron: 'right', light: true });
    const nOpen = Object.keys(openingMap()).filter(k => Number(openingMap()[k])).length;
    secs.push({ header: { title: 'Your data' }, rows: [nav('open', nOpen ? String(nOpen) : '')].concat(SETTINGS_LISTS.reduce((a, [key]) => { a.push(nav(key, String((draft[key] || []).length))); if (key === 'accounts') a.push(nav('cards', String(cardsList().length || ''))); return a; }, [])) });
    secs.push({ rows: [nav('fare', fareSummary()), nav('pay', (settings.profile && settings.profile.pp) ? '•••' + String(settings.profile.pp).slice(-4) : ''), nav('tax', ''), nav('backup', '')] });
    if (!fbUser) secs.push({ rows: [nav('connect', cfg.url ? 'Connected' : 'Not set')] });
    return Object.assign({ page: 'settings', sections: secs }, base);
  }
  if (sub === 'open') {
    const op = openingMap();
    const accRows = (draft.accounts || []).map(a => ({ key: parseItem(a).name, name: parseItem(a).name })).concat([{ key: CASH_KEY, name: 'Cash' }]);
    secs.push({ footer: 'How much each account already held before your first entry here. Balance = starting balance + income − expenses.',
      rows: accRows.map(r => ({ type: 'field', id: 'open:' + r.key, title: r.name, kbd: 'decimal', placeholder: '0',
        value: String(r.key in openDraft ? openDraft[r.key] : (op[r.key] || '')) })) });
    secs.push({ rows: [{ type: 'button', id: 'reset', title: 'Reset starting balances', style: 'danger' }] });
    return Object.assign({ page: 'settings:open', sections: secs }, base);
  }
  if (sub === 'appearance') {
    secs.push({ header: { title: 'Theme' }, footer: IOS ? "Auto follows your iPhone. The iPhone status bar (clock, battery) always follows the iPhone's own appearance, so Auto keeps everything in sync." : 'Auto follows your device.',
      rows: [{ type: 'seg', id: 'theme', plain: true, sel: cfg.theme, items: segItems([['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']]) }] });
    secs.push({ header: { title: 'Language' }, rows: [{ type: 'seg', id: 'lang', plain: true, sel: cfg.lang, items: segItems([['auto', 'Auto'], ['en', 'English'], ['th', 'ไทย']]) }] });
    secs.push({ header: { title: 'Week starts on' }, rows: [{ type: 'seg', id: 'week', plain: true, sel: String(cfg.weekStart), items: segItems([['1', 'Monday'], ['0', 'Sunday']]) }] });
    return Object.assign({ page: 'settings:appearance', sections: secs }, base);
  }
  if (sub === 'cards') {
    const rows = cardsList().map(c => ({ type: 'row', id: 'cd:' + c.id, tap: true, title: c.name, sub: 'Limit ' + baht(Number(c.limit) || 0) + (c.cutoff ? ' · cut-off day ' + c.cutoff : '') + (c.due ? ' · due day ' + c.due : ''), chevron: 'right' }));
    secs.push({ footer: 'Add your cards with their credit limit. Pick Credit card when you record an expense and the used amount is worked out for you.', rows: rows.length ? rows : [{ type: 'empty', text: 'No credit cards yet' }] });
    secs.push({ rows: [{ type: 'button', id: 'cadd', title: '+ Add a credit card', glass: true }] });
    return Object.assign({ page: 'settings:cards', sections: secs }, base);
  }
  if (sub === 'fare') {
    const fseg = (sys, head, foot) => secs.push({ header: { title: head }, footer: foot,
      rows: [{ type: 'seg', id: 'ftype:' + sys, plain: true, sel: userFareType(sys), items: segItems([['general', 'General'], ['student', 'Student'], ['senior', 'Senior']]) }] });
    fseg('mrt', 'MRT', 'Used by the fare calculator when you record a trip. Senior (60+) pays half. Student pays 10% less on the Blue and Purple lines; the Yellow and Pink lines have no student discount. Fares follow the MRTA tables. Children up to 120 cm and people with a disability ride free on the Blue Line.');
    fseg('bts', 'BTS (including the Gold Line)', 'Student pays 70% and senior 50% of the regular fare; on the core section these are estimates. The Gold Line is 17 baht, or 9 for seniors, with no student discount.');
    fseg('arl', 'Airport Rail Link', 'Student 20% off, senior 50% off (rounded up when it is not a whole baht). Pick the type for each system separately; on the fare calculator you can also tick “regular fare” for a day without your card.');
    return Object.assign({ page: 'settings:fare', sections: secs }, base);
  }
  if (sub === 'pay') {
    const pr = settings.profile || {}, names = accountNames();
    secs.push({ footer: 'Phone number (10 digits) or national ID (13 digits). The QR button at the top shows a QR to receive money.',
      rows: [{ type: 'field', id: 'ppid', lazy: true, title: 'PromptPay number', kbd: 'number', placeholder: '08x-xxx-xxxx', value: String(pr.pp || '') }] });
    secs.push({ header: { title: 'Money received goes to' }, footer: 'When you confirm a received payment on the QR screen, it is added as income to this account.',
      rows: names.length ? [{ type: 'chips', id: 'ppacc', sel: ppAccount(), items: chipItems(names.map(n => ({ v: n, n }))) }] : [{ type: 'empty', text: 'No accounts yet' }] });
    return Object.assign({ page: 'settings:pay', sections: secs }, base);
  }
  if (sub === 'account') return accountModel(base);
  if (sub === 'help') return helpModel(base);
  if (sub === 'backup') return backupModel(base);
  if (sub === 'tax') return taxModel(base);
  if (sub === 'taxinc') return taxIncomeModel(base);
  if (sub === 'connect') {
    const msg = $('#testMsg').textContent;
    const rows = [
      { type: 'field', id: 'url', stack: true, title: 'Web app URL (ends with /exec)', kbd: 'url', value: $('#cfgUrl').value, placeholder: 'https://script.google.com/macros/s/.../exec' },
      { type: 'field', id: 'key', stack: true, title: 'Secret key', kbd: 'secure', value: $('#cfgKey').value, placeholder: 'Same as SECRET in Code.gs' },
      { type: 'button', id: 'test', title: 'Test connection' }
    ];
    if (msg) rows.push({ type: 'note', text: msg, nk: $('#testMsg').classList.contains('ok') ? 'ok' : $('#testMsg').classList.contains('bad') ? 'bad' : '' });
    secs.push({ footer: 'Only needed the first time you open the app.', rows });
    return Object.assign({ page: 'settings:connect', sections: secs }, base);
  }
  // a list: drag the handles to reorder, tap − to remove
  const starable = sub === 'accounts' || sub === 'expense' || sub === 'income' || sub === 'travel' || sub === 'merchants';
  const rows = (draft[sub] || []).map((raw, i) => {
    const r = IOS ? { type: 'row', icon: sub === 'accounts' ? '' : parseItem(raw).icon, title: parseItem(raw).name, del: 'li:' + sub + ':' + i, move: sub }
                  : { type: 'row', id: 'ed:' + sub + ':' + i, tap: true, icon: sub === 'accounts' ? '' : parseItem(raw).icon, title: parseItem(raw).name, move: sub };
    if (starable) r.button = { id: 'fav:' + sub + ':' + i, symbol: favOf(sub).includes(parseItem(raw).name) ? 'star.fill' : 'star', on: favOf(sub).includes(parseItem(raw).name) };
    return r;
  });
  rows.push({ type: 'field', id: 'add:' + sub, commit: true, kbd: 'text', placeholder: 'Add new…', value: '' });
  secs.push({ footer: (starable ? 'Tap ★ to pin favorites: the Add page shows only starred ones, with a chevron to reveal the rest. ' : '') + (IOS ? 'Drag ≡ to change the order, tap − to remove. ' : 'Tap a name to change its name or emoji. Press and hold a row, then drag it to change the order. ') + 'Emoji in your Google Sheet lists are kept and shown next to entries, never in the pickers.', rows });
  secs.push({ rows: [{ type: 'button', id: 'reset', title: 'Reset to defaults', style: 'danger' }] });
  return Object.assign({ page: 'settings:' + sub, sections: secs, edit: true }, base);
}

async function resetSub() {
  const sub = ui.settingsSub; if (!sub || !SET_SUBS[sub]) return;
  const isOpen = sub === 'open';
  const r = await askAlert('Reset ' + SET_SUBS[sub][0].toLowerCase() + '?', isOpen ? 'Every starting balance goes back to 0.' : 'This list goes back to the default items.',
    [{ id: 'ok', title: 'Reset', style: 'destructive' }, { id: 'no', title: 'Cancel', style: 'cancel' }]);
  if (r !== 'ok') return;
  if (isOpen) { $$('#openList input[data-open]').forEach(i => { i.value = ''; openDraft[i.dataset.open] = ''; }); Object.keys(openDraft).forEach(k => { openDraft[k] = ''; }); }
  else if (DEFAULTS[sub]) { draft[sub] = DEFAULTS[sub].slice(); renderEditor(sub); }
  toast('Reset — go back to save');
  pushChrome();
}

async function showSubDetail(id) {
  const x = subsList().find(q => q.id === id); if (!x) return;
  const d = daysUntil(x.next);
  const lines = [];
  if (isCard(x)) {
    const left = Math.round(x.plan.reduce((p, v) => p + v, 0) * 100) / 100;
    lines.push('Credit card · ' + x.plan.length + (x.plan.length === 1 ? ' payment left' : ' payments left'), 'Next installment  ' + baht(x.plan[0]), 'Total left  ' + baht(left));
  } else lines.push((x.kind === 'bill' ? 'Bill · ' : '') + (x.cycle === 'year' ? 'Yearly' : 'Monthly') + ' · ' + (x.kind === 'bill' ? 'about ' : '') + baht(x.amount));
  lines.push('Paid with  ' + subAcc(x.acc));
  if (x.cat) lines.push('Category  ' + x.cat);
  lines.push('Next  ' + F_FULL.format(parseYmd(x.next)) + ' (' + dueText(d, x.next).toLowerCase() + ')');
  lines.push('Reminder  ' + (x.remind < 0 ? 'none' : x.remind === 0 ? 'on the day' : x.remind + (x.remind === 1 ? ' day before' : ' days before')));
  const r = await askAlert(x.name, lines.join('\n'), [{ id: 'edit', title: 'Edit', style: 'default' }, { id: 'close', title: 'Close', style: 'cancel' }]);
  if (r === 'edit') openSub(id);
}

function showBalanceDetail(key) {
  const r = balances().find(x => x.key === key); if (!r) return;
  const lines = [];
  if (r.open) lines.push('Start  ' + baht(r.open));
  lines.push('In  ' + baht(r.inc), 'Out  ' + baht(r.exp), 'Balance  ' + baht(r.bal));
  askAlert(r.name, lines.join('\n'), [{ id: 'ok', title: 'Close', style: 'cancel' }]);
}

/* ================= debts: lending, borrowing, split bills (iPhone app) =================
   One ledger in settings.debts (so it syncs with the other settings, no Code.gs change).
   item = { id, date, person, owed, acct, kind, note, what, with, cat, link, paid, paidAcct, paidDate, createdAt }
   owed = what the person owes YOU for this item (negative: you owe them). The account you paid from / received into always moves by −owed.
   Marking an item paid takes it out of the person's total and moves money (+owed) on paidAcct.
   A split bill is a normal expense for YOUR share (id = link) plus one item per friend. */
function debtsList() { return Array.isArray(settings.debts) ? settings.debts : []; }
const r2 = n => Math.round(n * 100) / 100;
const pkey = n => String(n || '').trim().toLowerCase();
const ME = '__me__';
function saveDebts(arr) {
  settings = Object.assign({}, settings, { debts: arr });
  saveSettingsLocal();
  queue = queue.filter(o => o.op !== 'saveSettings');
  queue.push({ op: 'saveSettings', settings });
  saveQueue();
}
function peopleStat() {
  const m = new Map();
  debtsList().slice().sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.createdAt).localeCompare(String(b.createdAt))).forEach(e => {
    const k = pkey(e.person); if (!k) return;
    if (!m.has(k)) m.set(k, { key: k, name: String(e.person).trim(), bal: 0, entries: [] });
    const p = m.get(k); if (!e.paid) p.bal += Number(e.owed) || 0; p.entries.push(e);
  });
  m.forEach(p => { p.bal = r2(p.bal); });
  return [...m.values()];
}
// people saved in Settings first, then anyone who only appears in the ledger
function allPeople(extra) {
  const out = [];
  const add = n => { const t = String(n || '').trim(); if (t && !out.some(x => pkey(x) === pkey(t))) out.push(t); };
  (Array.isArray(settings.people) ? settings.people : []).forEach(add);
  peopleStat().forEach(p => add(p.name));
  (extra || []).forEach(add);
  return out;
}
const canonName = n => { const k = pkey(n), hit = allPeople().find(x => pkey(x) === k); return hit || String(n).trim(); };
function debtLabel(e) {
  if (e.kind === 'lend') return 'Lent';
  if (e.kind === 'borrow') return 'Borrowed';
  if (e.kind === 'split') return e.owed > 0 ? 'Split bill · you paid' : 'Split bill · they paid';
  if (e.kind === 'pay') return e.owed < 0 ? 'Paid you back' : 'You paid back';
  return 'Entry';
}
const itemTitle = e => e.what || debtLabel(e);
const itemSub = e => [e.what ? debtLabel(e) : '', e.with && e.with.length ? 'with ' + e.with.join(', ') : '', e.acct === CASH_KEY ? 'Cash' : tn(e.acct)].filter(Boolean).join(' · ');
const isItem = e => e.kind !== 'pay';   // 'pay' rows only exist from the first version of Debts

function debtsModel(colors) {
  const ppl = peopleStat();
  const to = ppl.filter(p => p.bal > 0).sort((a, b) => b.bal - a.bal), owe = ppl.filter(p => p.bal < 0).sort((a, b) => a.bal - b.bal);
  const done = ppl.filter(p => !p.bal).sort((a, b) => a.name.localeCompare(b.name));
  const totTo = r2(to.reduce((s, p) => s + p.bal, 0)), totOwe = r2(owe.reduce((s, p) => s - p.bal, 0));
  const rowOf = (p, k) => ({ type: 'row', id: 'p:' + p.key, tap: true, title: p.name, value: k === 'muted' ? 'Settled' : baht(Math.abs(p.bal)), vk: k, chevron: 'right' });
  const hero = { rows: [{ type: 'hero', small: 'Owed to you', big: baht(totTo), sub: totOwe ? 'You owe ' + baht(totOwe) : (ppl.some(p => p.bal) ? '' : 'All settled') }] };
  const viewSeg = { rows: [{ type: 'seg', id: 'dview', plain: true, sel: ui.debtView, items: segItems([['person', 'By person'], ['item', 'By item']]) }] };
  if (ui.debtView === 'item') {
    const all = debtsList().filter(isItem).slice().sort((a, b) => (b.date + (b.createdAt || '')).localeCompare(a.date + (a.createdAt || '')));
    const mk = e => ({ type: 'row', id: 'i:' + e.id, tap: true, title: pkeyName(e.person) + ' · ' + itemTitle(e), sub: itemSub(e), value: baht(Math.abs(e.owed)),
      vk: e.paid ? 'muted' : e.owed > 0 ? 'income' : 'expense', caption: e.paid ? 'Paid' + (e.paidDate ? ' · ' + F_DM.format(parseYmd(e.paidDate)) : '') : '' });
    const group = list => { const days = []; list.forEach(e => { let g = days[days.length - 1]; if (!g || g.date !== e.date) { g = { date: e.date, items: [] }; days.push(g); } g.items.push(e); }); return days; };
    const isec = [hero, viewSeg, { header: { title: 'Items', action: { id: 'add', title: '+ Add' } }, rows: [] }];
    const open = all.filter(e => !e.paid), paid = all.filter(e => e.paid).slice(0, 30);
    if (!open.length) isec.push({ header: { title: 'Unpaid' }, rows: [{ type: 'empty', text: 'No unpaid items' }] });
    group(open).forEach(g => isec.push({ header: { title: dateLabel(g.date) }, rows: g.items.map(mk) }));
    if (paid.length) {
      group(paid).forEach((g, i) => isec.push({ header: { title: (i === 0 ? 'Paid · ' : '') + dateLabel(g.date) }, rows: g.items.map(mk) }));
    }
    isec.push({ footer: 'Tap an item to mark it paid, edit its amount or delete it.', rows: [] });
    return { page: 'debts-item', colors, sections: isec };
  }
  const secs = [
    hero, viewSeg,
    { header: { title: 'Owed to you', action: { id: 'add', title: '+ Add' } }, rows: to.length ? to.map(p => rowOf(p, 'income')) : [{ type: 'empty', text: 'Nobody owes you right now' }] },
    { header: { title: 'You owe' }, footer: 'Tap a person to see what it is for, mark items paid or edit them. Use “+ Add” for a loan or a split bill.',
      rows: owe.length ? owe.map(p => rowOf(p, 'expense')) : [{ type: 'empty', text: 'You owe nobody right now' }] }
  ];
  if (done.length) secs.push({ header: { title: 'Settled' }, rows: done.map(p => rowOf(p, 'muted')) });
  return { page: 'debts', colors, sections: secs };
}

/* ---- one person's page ---- */
function personModel(colors) {
  const p = peopleStat().find(x => x.key === ui.person);
  if (!p) return { page: 'person', colors, sections: [{ rows: [{ type: 'empty', text: 'Nothing here' }] }] };
  const unpaid = p.entries.filter(e => !e.paid && isItem(e));
  const secs = [{ rows: [{ type: 'hero', small: p.bal > 0 ? 'Owes you' : p.bal < 0 ? 'You owe' : 'All settled', big: baht(Math.abs(p.bal)), sub: unpaid.length ? unpaid.length + (unpaid.length === 1 ? ' unpaid item' : ' unpaid items') : '' }] }];
  if (unpaid.length) secs.push({ rows: [{ type: 'button', id: 'paidall', title: 'Paid all' }] });
  const days = [];
  p.entries.slice().reverse().forEach(e => {
    let g = days[days.length - 1];
    if (!g || g.date !== e.date) { g = { date: e.date, items: [] }; days.push(g); }
    g.items.push(e);
  });
  days.forEach(g => secs.push({ header: { title: dateLabel(g.date) }, rows: g.items.map(e => ({
    type: 'row', id: e.id, tap: true, title: itemTitle(e), sub: itemSub(e), value: baht(Math.abs(e.owed)),
    vk: e.paid ? 'muted' : e.owed > 0 ? 'income' : 'expense', caption: e.paid ? 'Paid' + (e.paidDate ? ' · ' + F_DM.format(parseYmd(e.paidDate)) : '') : '' })) }));
  secs.push({ footer: 'Tap an item to mark it paid, edit its amount or delete it.', rows: [] });
  return { page: 'person-' + p.key, colors, sections: secs };
}
function personName() { const p = peopleStat().find(x => x.key === ui.person); return p ? p.name : 'Person'; }
function openPersonPage(key) { ui.person = key; showPage('person'); }
async function showItemDetail(id) {
  const e = debtsList().find(x => x.id === id); if (!e) return;
  const lines = [pkeyName(e.person) + (e.owed > 0 ? ' owes you ' : ' — you owe ') + baht(Math.abs(e.owed)), F_FULL.format(parseYmd(e.date))];
  if (e.with && e.with.length) lines.push('Shared with ' + e.with.join(', '));
  lines.push((e.owed > 0 ? 'Paid from ' : 'Received in ') + (e.acct === CASH_KEY ? 'Cash' : tn(e.acct) || 'Account'));
  if (e.paid) lines.push('Paid' + (e.paidDate ? ' on ' + F_DM.format(parseYmd(e.paidDate)) : '') + (e.paidAcct ? ' · ' + (e.paidAcct === CASH_KEY ? 'Cash' : tn(e.paidAcct)) : ''));
  const btns = [];
  if (isItem(e)) btns.push(e.paid ? { id: 'unpaid', title: 'Mark unpaid', style: 'default' } : { id: 'paid', title: 'Paid', style: 'default' });
  btns.push({ id: 'edit', title: 'Edit', style: 'default' }, { id: 'close', title: 'Cancel', style: 'cancel' });
  const r = await askAlert(itemTitle(e), lines.join('\n'), btns);
  if (r === 'paid') openPayForm([id]);
  else if (r === 'unpaid') { saveDebts(debtsList().map(x => x.id === id ? Object.assign({}, x, { paid: false, paidAcct: '', paidDate: '' }) : x)); render(); sync(); toast('Marked unpaid'); }
  else if (r === 'edit') openItemEdit(id);
}
const pkeyName = n => canonName(n);

/* ---- edit one item (amount, note, date) ---- */
let ie = null;
function openItemEdit(id) {
  const e = debtsList().find(x => x.id === id); if (!e) return;
  ie = { id, amount: String(Math.abs(e.owed)), note: e.note || '', date: e.date }; formSession++; pushChrome();
}
function itemForm() {
  const e = debtsList().find(x => x.id === ie.id);
  const secs = [
    { header: { title: 'Amount' }, footer: e && e.kind === 'split' ? (e.owed > 0 ? 'Changing it moves the difference to or from your own share of the bill.' : 'Your share of the bill changes with it.') : '',
      rows: [{ type: 'field', id: 'iamt', big: true, kbd: 'decimal', value: ie.amount, placeholder: '0.00' }] },
    { header: { title: 'Note' }, rows: [{ type: 'field', id: 'inote', kbd: 'text', value: ie.note, placeholder: 'What was it? e.g. Karaoke' }] },
    { rows: [{ type: 'date', id: 'idate', title: 'Date', value: ie.date }] }
  ];
  const last = [];
  if (e && e.paid && isItem(e)) last.push({ type: 'button', id: 'iunpaid', title: 'Mark unpaid' });
  last.push({ type: 'button', id: 'idel', title: 'Delete this item', style: 'danger' });
  secs.push({ rows: last });
  return { page: 'form-item-' + formSession, colors: formColors('trv'), nonce: screenNonce, sections: secs };
}
const ieComplete = () => !!ie && parseAmount(ie.amount) > 0;
function ieAction(kind, v) {
  const o = (v && typeof v === 'object') ? v : {};
  if (kind === 'field') {
    if (o.id === 'iamt') ie.amount = numOnly(String(o.v)); else if (o.id === 'inote') ie.note = String(o.v); else if (o.id === 'idate') ie.date = String(o.v);
  } else if (kind === 'button') {
    if (v === 'idel') deleteItem(ie.id);
    else if (v === 'iunpaid') { const id = ie.id; saveDebts(debtsList().map(x => x.id === id ? Object.assign({}, x, { paid: false, paidAcct: '', paidDate: '' }) : x)); ie = null; render(); sync(); toast('Marked unpaid'); }
  }
}
function setTxAmount(link, amount, mk) {
  const t = tx.find(x => x.id === link), a = r2(amount);
  if (t) { if (a > 0) { const n = Object.assign({}, t, { amount: a }); tx = tx.map(x => x.id === link ? n : x); queueUpdate(n); } else dropTx(link); }
  else if (a > 0 && mk) { const n = Object.assign({ id: link, amount: a }, mk); tx.push(n); queue.push({ op: 'add', tx: n }); }
  saveTx(); saveQueue();
}
function saveItemEdit() {
  const e = debtsList().find(x => x.id === ie.id); if (!e || !ieComplete()) { ie = null; pushChrome(); return; }
  const amt = parseAmount(ie.amount), nowOwed = (e.owed < 0 ? -1 : 1) * amt, delta = r2(nowOwed - e.owed);
  const note = ie.note.trim(), date = ie.date || e.date;
  if (e.kind === 'split' && e.link) {
    const t = tx.find(x => x.id === e.link);
    const mineNow = t ? t.amount : 0;
    const mineNext = e.owed > 0 ? r2(mineNow - delta) : amt;   // you paid: the friend's change lands on your share · they paid: your share is this amount
    if (mineNext < 0) { toast('That is more than the bill'); return; }
    const cash = e.acct === CASH_KEY;
    setTxAmount(e.link, mineNext, { date, type: 'expense', method: cash ? 'cash' : 'account', account: cash ? '' : e.acct, category: e.cat || NONE, sub: '', note: note || 'Split bill', travel: 0, createdAt: new Date().toISOString() });
    if (date !== e.date && tx.some(x => x.id === e.link)) { const n = Object.assign({}, tx.find(x => x.id === e.link), { date }); tx = tx.map(x => x.id === e.link ? n : x); queueUpdate(n); saveTx(); saveQueue(); }
  }
  saveDebts(debtsList().map(x => x.id === e.id ? Object.assign({}, x, { owed: nowOwed, note, what: note || x.cat || '', date }) : x));
  ie = null; render(); toast('Saved'); sync();
}
async function deleteItem(id) {
  const e = debtsList().find(x => x.id === id); if (!e) return;
  const t = e.link ? tx.find(x => x.id === e.link) : null;
  const friendPaid = e.kind === 'split' && e.owed < 0;
  const msg = friendPaid ? 'This removes the split and your share of it from your expenses.'
    : (e.kind === 'split' && e.owed > 0) ? baht(e.owed) + ' will count as your own share of the bill.'
    : 'This removes ' + baht(Math.abs(e.owed)) + ' and moves it out of ' + (e.acct === CASH_KEY ? 'Cash' : tn(e.acct) || 'the account') + ' as if it never happened.';
  const r = await askAlert('Delete this item?', msg, [{ id: 'del', title: 'Delete', style: 'destructive' }, { id: 'no', title: 'Cancel', style: 'cancel' }]);
  if (r !== 'del') return;
  if (e.kind === 'split' && e.link) {
    if (friendPaid) { if (t) dropTx(t.id); }
    else if (e.owed > 0) { const cash = e.acct === CASH_KEY;
      setTxAmount(e.link, (t ? t.amount : 0) + e.owed, { date: e.date, type: 'expense', method: cash ? 'cash' : 'account', account: cash ? '' : e.acct, category: e.cat || NONE, sub: '', note: e.note || 'Split bill', travel: 0, createdAt: new Date().toISOString() }); }
  }
  saveDebts(debtsList().filter(x => x.id !== id));
  ie = null; render(); toast('Deleted'); sync();
}

/* ---- the add form: split bill · friend paid · lend · borrow; and "mark as paid" ---- */
let df = null;
const DF_MODES = [['split', 'Split'], ['fsplit', 'Friend paid'], ['lend', 'Lend'], ['borrow', 'Borrow']];
const DF_HELP = { split: 'You paid the whole bill. Your friends owe you their share.', fsplit: 'A friend paid the bill. You owe them your share.',
  lend: 'You gave someone money.', borrow: 'Someone gave you money.' };
function dfDefaultAcct() { const n = accountNames(); return n.includes(ui.account) ? ui.account : (n[0] || CASH_KEY); }
function newDf(mode) {
  return { mode, person: '', extra: [], amount: '', parts: [], shares: {}, manual: false, me: true, cat: '', acct: dfDefaultAcct(), date: todayStr(), note: '', paidBack: false, items: [], net: 0 };
}
function openDebtForm(mode) { df = newDf(mode); formSession++; pushChrome(); }
function openPayForm(ids) {
  const items = debtsList().filter(e => ids.includes(e.id) && !e.paid);
  if (!items.length) return;
  df = newDf('pay'); df.items = items.map(e => e.id); df.person = items[0].person; df.net = r2(items.reduce((s, e) => s + e.owed, 0));
  formSession++; pushChrome();
}
const dfPerson = () => String(df.person || '').trim();
const dfPayer = () => df.mode === 'fsplit' ? dfPerson() : '';
// everyone except you who shares the bill (a friend-paid bill: the payer is always one of them)
function dfOthers() {
  const payer = dfPayer();
  const rest = df.parts.filter(n => pkey(n) !== pkey(payer));
  return payer ? [payer].concat(rest) : rest;
}
const dfSharers = () => dfOthers().length + ((df.mode === 'fsplit' || df.me) ? 1 : 0);
const dfShares = () => dfOthers().map(n => ({ name: n, v: parseAmount(df.shares[n] || '') }));
const dfMine = () => r2(parseAmount(df.amount) - dfShares().reduce((s, x) => s + x.v, 0));
function dfEqual() {
  const tot = parseAmount(df.amount), others = dfOthers(), n = dfSharers();
  if (!others.length || !(tot > 0) || !n) return;
  const each = Math.floor(tot / n * 100) / 100;   // the odd cents stay with you
  others.forEach(p => { df.shares[p] = String(each); });
}
function dfComplete() {
  if (!df) return false;
  if (df.mode === 'pay') return df.items.length > 0;
  const amt = parseAmount(df.amount); if (!(amt > 0)) return false;
  if (df.mode === 'split') { const sh = dfShares(); return sh.length > 0 && sh.every(x => x.v > 0) && dfMine() >= 0; }
  if (df.mode === 'fsplit') return !!dfPerson() && dfShares().every(x => x.v >= 0) && dfMine() > 0;
  return !!dfPerson();
}
function dfTitle() { return df.mode === 'pay' ? 'Mark as paid' : 'Add debt'; }
function dfSummary() {
  if (df.mode === 'pay') return df.items.length + (df.items.length === 1 ? ' item' : ' items') + ' · ' + baht(Math.abs(df.net));
  const amt = baht(parseAmount(df.amount));
  if (df.mode === 'split') return amt + ' split with ' + df.parts.concat(df.me ? ['you'] : []).join(', ');
  if (df.mode === 'fsplit') return amt + ' paid by ' + dfPerson() + ' · your share ' + baht(dfMine());
  if (df.mode === 'lend') return 'Lend ' + amt + ' to ' + dfPerson();
  return 'Borrow ' + amt + ' from ' + dfPerson();
}
function debtForm() {
  const m = df.mode, names = accountNames(), sharing = m === 'split' || m === 'fsplit';
  const accItems = names.map(n => ({ v: n, n })).concat([{ v: CASH_KEY, n: 'Cash' }]);
  if (df.acct && df.acct !== CASH_KEY && !names.includes(df.acct)) accItems.unshift({ v: df.acct, n: df.acct });
  const people = allPeople(df.extra);
  const secs = [];
  if (m === 'pay') {
    const n = df.items.length, tot = baht(Math.abs(df.net));
    secs.push({ header: { title: df.person }, rows: [{ type: 'note', text: (n === 1 ? '1 item' : n + ' items') + ' · ' + tot + (df.net > 0 ? ' · they pay you back' : df.net < 0 ? ' · you pay them back' : '') }] });
    if (df.net) secs.push({ header: { title: df.net > 0 ? 'Money in to' : 'Money out from' }, rows: [{ type: 'chips', id: 'dacc', sel: df.acct, items: chipItems(accItems) }] });
    secs.push({ rows: [{ type: 'date', id: 'ddate', title: 'Paid on', value: df.date }] });
    return { page: 'form-debt-' + formSession, colors: formColors('trv'), nonce: screenNonce, sections: secs };
  }
  secs.push({ header: { title: 'Type' }, footer: DF_HELP[m], rows: [{ type: 'seg', id: 'dmode', plain: true, sel: m, items: segItems(DF_MODES) }] });
  secs.push({ header: { title: sharing ? 'Total bill' : 'Amount' }, rows: [{ type: 'field', id: 'damt', big: true, kbd: 'decimal', value: df.amount, placeholder: '0.00' }] });
  if (m === 'fsplit' || m === 'lend' || m === 'borrow') {
    secs.push({ header: { title: m === 'fsplit' ? 'Who paid?' : 'Person' }, footer: people.length ? 'Manage your list in Settings › People.' : 'Add a name below, or keep a list in Settings › People.',
      rows: (people.length ? [{ type: 'chips', id: 'dperson', sel: df.person, items: chipItems(people.map(n => ({ v: n, n }))) }] : [])
        .concat([{ type: 'field', id: 'dnew', commit: true, title: 'Add', kbd: 'text', value: '', placeholder: 'New person, press Done' }]) });
  }
  if (sharing) {
    const payer = dfPayer(), isP = n => pkey(n) === pkey(payer);
    const list = people.filter(n => !isP(n));
    const items = (m === 'split' ? [{ v: ME, n: 'Me' }] : []).concat(list.map(n => ({ v: n, n })));
    const sels = (m === 'split' && df.me ? [ME] : []).concat(df.parts.filter(n => !isP(n)));
    secs.push({ header: { title: m === 'fsplit' ? 'Also shared with' : 'Split with' },
      footer: m === 'fsplit' ? 'Besides you and the person who paid. Leave empty if it was just the two of you.' : 'Switch “Me” off if you only paid for your friends and are not sharing the bill.',
      rows: [{ type: 'chips', id: 'dparts', sels, items: chipItems(items) },
        { type: 'field', id: 'addp', commit: true, title: 'Add', kbd: 'text', value: '', placeholder: 'New person, press Done' }] });
    const others = dfOthers();
    if (others.length) {
      const mine = dfMine();
      secs.push({ header: { title: m === 'fsplit' ? 'Each person’s share' : 'Each friend pays' },
        footer: mine < 0 ? 'The shares add up to more than the bill.' : (m === 'fsplit' || df.me || mine > 0) ? 'Your share: ' + baht(mine) : 'You are not sharing this bill.',
        rows: others.map(n => ({ type: 'field', id: 'ds:' + n, title: isP(n) ? n + ' (paid)' : n, kbd: 'decimal', value: df.shares[n] || '', placeholder: '0.00' }))
          .concat([{ type: 'button', id: 'deq', title: 'Split equally' }]) });
    }
    const cats = settings.expense.map(x => parseItem(x).name);
    secs.push({ header: { title: 'Category (optional)' }, rows: [{ type: 'chips', id: 'dcat', sel: df.cat, items: chipItems(cats.map(n => ({ v: n, n }))) }] });
  }
  if (m === 'fsplit') {
    secs.push({ header: { title: 'Paid back?' }, footer: df.paidBack ? 'Your share leaves the account you pick below. Nothing is left owing.' : 'Off: you still owe your share. It shows under “You owe”, and no account changes yet.',
      rows: [{ type: 'switch', id: 'dpaid', title: 'Already paid back', on: !!df.paidBack }] });
  }
  if (m !== 'fsplit' || df.paidBack) {
    const out = m === 'split' || m === 'lend' || m === 'fsplit';
    secs.push({ header: { title: m === 'split' ? 'Paid from (money out)' : m === 'fsplit' ? 'Paid back from (money out)' : out ? 'Money out from' : 'Money in to' },
      rows: [{ type: 'chips', id: 'dacc', sel: df.acct, items: chipItems(accItems) }] });
  }
  secs.push({ header: { title: 'Note' }, rows: [{ type: 'field', id: 'dnote', kbd: 'text', value: df.note, placeholder: sharing ? 'What was it? e.g. Karaoke' : 'Note (optional)' }] });
  secs.push({ rows: [{ type: 'date', id: 'ddate', title: 'Date', value: df.date }] });
  return { page: 'form-debt-' + formSession, colors: formColors('trv'), nonce: screenNonce, sections: secs };
}
function dfAction(kind, v) {
  const o = (v && typeof v === 'object') ? v : {};
  const sharing = () => df.mode === 'split' || df.mode === 'fsplit';
  const recalc = () => {
    df.parts = df.parts.filter(n => pkey(n) !== pkey(dfPayer()));
    if (sharing() && !df.manual) dfEqual();
  };
  const addPerson = raw => { const n = String(raw).trim(); if (!n) return ''; const c = canonName(n); if (!allPeople(df.extra).some(x => pkey(x) === pkey(c))) df.extra.push(c); return c; };
  if (kind === 'seg' && o.id === 'dmode') { df.mode = o.v; df.manual = false; recalc(); }
  else if (kind === 'chip') {
    if (o.id === 'dperson') { df.person = o.v; recalc(); }
    else if (o.id === 'dcat') df.cat = df.cat === o.v ? '' : o.v;
    else if (o.id === 'dacc') df.acct = o.v;
    else if (o.id === 'dparts') {
      if (o.v === ME) df.me = !df.me;
      else if (df.parts.some(p => pkey(p) === pkey(o.v))) { df.parts = df.parts.filter(p => pkey(p) !== pkey(o.v)); delete df.shares[o.v]; }
      else df.parts.push(o.v);
      recalc();
    }
  } else if (kind === 'field') {
    const id = String(o.id), val = String(o.v);
    if (id === 'damt') { df.amount = numOnly(val); recalc(); }
    else if (id === 'dnote') df.note = val;
    else if (id === 'ddate') df.date = val || todayStr();
    else if (id.startsWith('ds:')) { df.shares[id.slice(3)] = numOnly(val); df.manual = true; }
  } else if (kind === 'commit') {
    if (o.id === 'dnew') { const c = addPerson(o.v); if (c) { df.person = c; recalc(); } }
    else if (o.id === 'addp') { const c = addPerson(o.v); if (c && pkey(c) !== pkey(dfPayer()) && !df.parts.some(p => pkey(p) === pkey(c))) { df.parts.push(c); recalc(); } }
  } else if (kind === 'toggle' && o.id === 'dpaid') df.paidBack = !!o.on;
  else if (kind === 'button' && v === 'deq') { df.manual = false; dfEqual(); }
}
function saveDebtForm() {
  if (!dfComplete()) return;
  if (df.mode === 'pay') {
    const ids = new Set(df.items), acct = df.net ? df.acct : '';
    saveDebts(debtsList().map(e => ids.has(e.id) ? Object.assign({}, e, { paid: true, paidAcct: acct, paidDate: df.date || todayStr() }) : e));
    const n = df.items.length; df = null; render(); toast(n === 1 ? 'Marked paid' : n + ' items marked paid'); sync(); return;
  }
  const amt = parseAmount(df.amount), date = df.date || todayStr(), note = df.note.trim(), acct = df.acct, cash = acct === CASH_KEY, now = new Date().toISOString();
  const what = note || df.cat || '';
  const entry = (person, owed, kind, link, withNames) => ({ id: uid(), date, person: canonName(person), owed, acct, kind, note, what, with: withNames || [], cat: df.cat || '', link: link || '', createdAt: now });
  const mkTx = (share, text) => ({ id: uid(), date, type: 'expense', amount: share, method: cash ? 'cash' : 'account', account: cash ? '' : acct,
    category: df.cat || NONE, sub: '', note: text, travel: 0, createdAt: now });
  const entries = []; let t = null, msg = 'Saved';
  if (df.mode === 'split') {
    const sh = dfShares(), mine = dfMine();
    let link = 'g' + uid();
    if (mine > 0) { t = mkTx(mine, note || 'Split with ' + sh.map(x => x.name).join(', ')); link = t.id; }
    sh.forEach(x => entries.push(entry(x.name, x.v, 'split', link, sh.filter(y => y !== x).map(y => y.name))));
    msg = 'Split saved · ' + sh.length + (sh.length === 1 ? ' person owes' : ' people owe') + ' you';
  } else if (df.mode === 'fsplit') {
    const who = canonName(dfPerson()), mine = dfMine();
    const withNames = dfOthers().filter(n => pkey(n) !== pkey(who)).map(canonName);
    t = mkTx(mine, note || 'Paid by ' + who + (withNames.length ? ', split with ' + withNames.join(', ') : ''));
    if (df.paidBack) msg = 'Saved · your share ' + baht(mine) + ' paid';
    else { entries.push(entry(who, -mine, 'split', t.id, withNames)); msg = 'Saved · you owe ' + who + ' ' + baht(mine); }
  } else if (df.mode === 'lend') { entries.push(entry(dfPerson(), amt, 'lend')); msg = 'Lent ' + baht(amt) + ' to ' + canonName(dfPerson()); }
  else { entries.push(entry(dfPerson(), -amt, 'borrow')); msg = 'Borrowed ' + baht(amt) + ' from ' + canonName(dfPerson()); }
  if (t) { tx.push(t); queue.push({ op: 'add', tx: t }); saveTx(); }
  // anyone new joins the saved list (Settings › People)
  const used = entries.map(e => e.person).concat(df.mode === 'fsplit' ? [dfPerson()] : []);
  const saved = Array.isArray(settings.people) ? settings.people.slice() : [];
  used.forEach(n => { const c = canonName(n); if (c && !saved.some(x => pkey(x) === pkey(c))) saved.push(c); });
  settings = Object.assign({}, settings, { people: saved });
  saveDebts(debtsList().concat(entries));
  df = null; render(); toast(msg); sync();
}
async function debtSheetAction() {
  if (ie) {
    if (ieComplete()) {
      const r = await askAlert('Save changes?', '', [{ id: 'ok', title: 'Save', style: 'default' }, { id: 'discard', title: 'Discard', style: 'destructive' }, { id: 'keep', title: 'Keep editing', style: 'cancel' }]);
      if (r === 'ok') saveItemEdit(); else if (r === 'discard') { ie = null; pushChrome(); }
    } else { ie = null; pushChrome(); }
    return;
  }
  if (!df) return;
  if (dfComplete()) {
    const r = await askAlert(df.mode === 'pay' ? 'Mark as paid?' : 'Save this?', dfSummary(),
      [{ id: 'ok', title: 'Save', style: 'default' }, { id: 'discard', title: 'Discard', style: 'destructive' }, { id: 'keep', title: 'Keep editing', style: 'cancel' }]);
    if (r === 'ok') saveDebtForm(); else if (r === 'discard') { df = null; pushChrome(); }
  } else {
    const r = await askAlert('Discard this?', 'Nothing will be saved.', [{ id: 'discard', title: 'Discard', style: 'destructive' }, { id: 'keep', title: 'Keep editing', style: 'cancel' }]);
    if (r === 'discard') { df = null; pushChrome(); }
  }
}

function balanceSections() {
  const list = balances();
  const total = Math.round(list.reduce((s, r) => s + r.bal, 0) * 100) / 100;
  return [
    { rows: [{ type: 'hero', small: 'Total balance', big: baht(total), neg: total < 0, sub: list.length > 1 ? 'Across ' + list.length + ' places' : '' }] },
    { header: { title: 'Accounts & cash' }, footer: 'Balance = starting balance + income − expenses, adjusted for money you lend, borrow and get back. Set starting balances in Settings.',
      rows: list.map(r => ({ type: 'row', id: r.key, tap: true, title: r.name, sub: (r.editable || r.open) ? '' : 'Not in your account list',
        value: baht(r.bal), vk: r.bal < 0 ? 'neg' : '' })) }
  ];
}
function screenModel() {
  const colors = entryColors();
  if (ui.page === 'balance') return { page: 'balance', colors, sections: balanceSections() };
  if (ui.page === 'debts') return debtsModel(colors);
  if (ui.page === 'person') return personModel(colors);
  if (ui.page === 'profile') return profileModel(colors);
  if (ui.page === 'goal') return goalPageModel(colors);
  if (ui.page === 'subs') {
    const all = sortedSubs(), tab = ui.billTab;
    const cards = cardsList().map(c => ({ c, st: cardStatus(c) }));
    const list = tab === 'all' ? all : all.filter(x => subKind(x) === tab);
    const eom = ymd(new Date(todayDate().getFullYear(), todayDate().getMonth() + 1, 0));
    const dueNow = list.filter(x => x.next <= eom);
    const cardDue = (tab === 'all') ? cards.filter(k => k.st.billed > 0 && k.st.due && ymd(k.st.due) <= eom) : [];
    const total = tab === 'card' ? cards.reduce((a, k) => a + Math.max(k.st.used, 0), 0) : dueNow.reduce((a, x) => a + curAmt(x), 0) + cardDue.reduce((a, k) => a + k.st.billed, 0);
    const cnt = k => dueNow.filter(x => subKind(x) === k).length;
    const parts = [];
    if (tab === 'card') {
      const lim = cards.reduce((a, k) => a + k.st.limit, 0);
      if (cards.length) parts.push(cards.length + (cards.length === 1 ? ' card' : ' cards') + ' · ' + baht(Math.round((lim - total) * 100) / 100) + ' available');
    } else {
      if (cnt('bill')) parts.push(cnt('bill') + (cnt('bill') === 1 ? ' bill' : ' bills'));
      if (cnt('sub')) parts.push(cnt('sub') + (cnt('sub') === 1 ? ' subscription' : ' subscriptions'));
      if (cnt('card')) parts.push(cnt('card') + (cnt('card') === 1 ? ' installment' : ' installments'));
      if (cardDue.length) parts.push(cardDue.length + (cardDue.length === 1 ? ' card statement' : ' card statements'));
    }
    const small = tab === 'bill' ? 'Bills due this month' : tab === 'sub' ? 'Subscriptions due this month' : tab === 'card' ? 'Owed on credit cards' : 'Due this month';
    const label = x => { const k = subKind(x); return k === 'card' ? 'Installment · ' + x.plan.length + ' left' : (k === 'bill' ? 'Bill · ' : 'Subscription · ') + (x.cycle === 'year' ? 'Yearly' : 'Monthly'); };
    const planRow = x => { const d = daysUntil(x.next);
      return { type: 'row', id: x.id, tap: true, title: x.name, sub: label(x) + ' · ' + subAcc(x.acc),
        value: (x.kind === 'bill' ? '~' : '') + baht(curAmt(x)), caption: dueText(d, x.next), ck: d < 0 ? 'over' : (d <= Math.max(x.remind, 0) && x.remind >= 0 ? 'soon' : ''),
        button: { id: x.id, title: 'Paid' } }; };
    const cardRow = k => ({ type: 'row', id: 'c:' + k.c.id, tap: true, title: k.c.name,
      sub: baht(k.st.avail) + ' left of ' + baht(k.st.limit), value: baht(Math.max(k.st.used, 0)),
      caption: k.st.billed > 0 && k.st.due ? (k.st.dueIn < 0 ? dueText(k.st.dueIn, ymd(k.st.due)) : 'Due ' + dueText(k.st.dueIn, ymd(k.st.due)).replace(/^Due /, '').toLowerCase()) : (k.st.used > 0 ? 'Used' : 'Nothing owed'), ck: k.st.billed > 0 && k.st.dueIn !== null && k.st.dueIn < 0 ? 'over' : (k.st.billed > 0 && k.st.dueIn !== null && k.st.dueIn <= 3 ? 'soon' : ''),
      button: k.st.owedNow > 0 ? { id: 'pc:' + k.c.id, title: 'Pay' } : undefined });
    const secs = [
      { rows: [{ type: 'seg', id: 'btab', plain: true, sel: tab, items: segItems([['all', 'All'], ['bill', 'Bills'], ['sub', 'Subs'], ['card', 'Cards']]) }] },
      { rows: [{ type: 'hero', small, big: baht(Math.round(total * 100) / 100), unit: '', sub: parts.length ? parts.join(' · ') : (tab === 'card' ? 'No credit cards yet' : 'Nothing due this month') }] }
    ];
    if (tab === 'card') {
      secs.push({ header: { title: 'Cards', action: { id: 'addcard', title: '+ Add' } }, rows: cards.length ? cards.map(cardRow) : [{ type: 'empty', text: 'Add a credit card to track its limit' }] });
      secs.push({ header: { title: 'Installments' }, rows: list.length ? list.map(planRow) : [{ type: 'empty', text: 'No installment plans' }] });
      secs.push({ rows: [{ type: 'button', id: 'addplan', title: '+ Add installment plan', glass: true }] });
    } else {
      secs.push({ header: { title: 'Upcoming', action: { id: 'add', title: '+ Add' } }, rows: list.length ? list.map(planRow) : [{ type: 'empty', text: 'Nothing here yet' }] });
      if (tab === 'all' && cards.length) secs.push({ header: { title: 'Credit cards' }, rows: cards.map(cardRow) });
    }
    return { page: 'subs', colors, sections: secs };
  }
  if (ui.page === 'recent') {
    const mp = maps();
    const q = ui.q.trim().toLowerCase();
    let sorted = sortTx(tx);
    if (q) sorted = sorted.filter(t => searchText(t, mp).includes(q));
    const shown = sorted.slice(0, ui.recentN);
    let secs = [];
    if (!shown.length) secs.push({ rows: [{ type: 'empty', text: q ? 'No matching entries' : 'No entries yet' }] });
    else {
      secs = daySections(shown, sorted);
      if (q) secs.forEach(sc => { sc.header.trailing = ''; });
      if (sorted.length > shown.length) secs.push({ rows: [{ type: 'button', id: 'more', title: 'Show more' }] });
    }
    return { page: 'recent', colors, search: ui.q, sections: secs };
  }
  if (ui.page === 'summary') {
    const m = ui.sumView === 'balance' ? { page: 'summary-balance', colors, nonce: screenNonce, sections: balanceSections() } : ui.sumView === 'goals' ? goalsModel(colors) : summaryModel(colors);
    m.sections.unshift({ rows: [{ type: 'seg', id: 'sumview', plain: true, sel: ui.sumView, items: segItems([['balance', 'Balance'], ['summary', 'Summary'], ['goals', 'Goals']]) }] });
    return m;
  }
  if (ui.page === 'settings') return settingsModel(colors);
  return null;
}

/* ---- form sheets (edit entry, subscription): the same row types, shown by a second native list above the page ---- */
let formSession = 0;
function formColors(accentKey) { const c = entryColors(); return Object.assign({}, c, { accent: c[accentKey] || c.trv }); }
function editComplete() { return !!ed && parseAmount(ed.amount) > 0; }
function formModel() {
  if (lf) return listForm();
  if (cf) return cardForm();
  if (pf) return payForm();
  if (gf) return goalForm();
  if (ie) return itemForm();
  if (df) return debtForm();
  if (!$('#subSheet').hidden && sb) return subForm();
  if (!$('#editSheet').hidden && ed) return editForm();
  return null;
}
const chipItems = list => list.map(i => ({ v: i.v, n: i.n }));
function editForm() {
  const mode = editMode();
  const names = accountNames();
  const secs = [{ header: { title: 'Amount' }, rows: [{ type: 'field', id: 'amount', big: true, kbd: 'decimal', value: ed.amount, placeholder: '0.00' }] }];
  if (mode === 'transfer') {
    const items = [{ v: CASH_KEY, n: 'Cash' }].concat(names.map(n => ({ v: n, n })));
    const toItems = items.concat(cardNames().map(n => ({ v: CARD_PFX + n, n })));
    [ed.from, ed.to].forEach(v => { if (v && v !== CASH_KEY && !names.includes(v) && !isCardAcct(v)) items.push({ v, n: v }); });
    if (isCardAcct(ed.to) && !toItems.some(i => i.v === ed.to)) toItems.push({ v: ed.to, n: acctLabel(ed.to) });
    secs.push({ header: { title: 'From' }, rows: [{ type: 'chips', id: 'efrom', sel: ed.from, items: chipItems(items) }] });
    secs.push({ header: { title: 'To' }, rows: [{ type: 'chips', id: 'eto', sel: ed.to, items: chipItems(toItems) }] });
  } else {
    const accItems = names.map(n => ({ v: n, n })).concat([{ v: CASH_KEY, n: 'Cash' }]);
    if (mode !== 'income') cardNames().forEach(n => accItems.push({ v: CARD_PFX + n, n }));
    if (ed.acc && ed.acc !== CASH_KEY && !accItems.some(i => i.v === ed.acc)) accItems.unshift({ v: ed.acc, n: acctLabel(ed.acc) });
    const list = listFor(mode).map(x => parseItem(x).name);
    if (ed.category && !list.includes(ed.category)) list.push(ed.category);
    secs.push({ header: { title: mode === 'travel' ? 'Travel type' : 'Category' }, rows: [{ type: 'chips', id: 'ecat', sel: ed.category, items: chipItems(list.map(n => ({ v: n, n }))) }] });
    secs.push({ header: { title: 'Paid / received via' }, rows: [{ type: 'chips', id: 'eacc', sel: ed.acc, items: chipItems(accItems) }] });
  }
  secs.push({ header: { title: 'Note' }, rows: [{ type: 'field', id: 'note', kbd: 'text', value: ed.note, placeholder: 'Note (optional)' }] });
  secs.push({ rows: [{ type: 'date', id: 'date', title: 'Date', value: ed.date }] });
  return { page: 'form-edit-' + formSession, colors: formColors(mode), nonce: screenNonce, sections: secs };
}
let subFillVal = '';
function subForm() {
  const names = accountNames();
  const cardItems = cardNames().map(n => ({ v: CARD_PFX + n, n }));
  const accItems = sb.kind === 'card' ? cardItems.slice() : names.map(n => ({ v: n, n })).concat([{ v: CASH_KEY, n: 'Cash' }], cardItems);
  if (sb.acc && !accItems.some(i => i.v === sb.acc)) accItems.unshift({ v: sb.acc, n: subAcc(sb.acc) });
  const cats = settings.expense.map(x => parseItem(x).name);
  if (sb.cat && !cats.includes(sb.cat)) cats.push(sb.cat);
  const rem = [[-1, 'No reminder'], [0, 'On the day'], [1, '1 day before'], [3, '3 days before'], [7, '7 days before']];
  const card = sb.kind === 'card';
  const secs = [];
  secs.push({ header: { title: 'Type' }, rows: [{ type: 'seg', id: 'skind', sel: sb.kind, items: segItems([['bill', 'Bill'], ['sub', 'Subscription'], ['card', 'Installment']]) }] });
  secs.push({ header: { title: 'Name' }, rows: [{ type: 'field', id: 'name', kbd: 'text', value: sb.name, placeholder: card ? 'e.g. iPhone installment' : sb.kind === 'bill' ? 'e.g. Electricity' : 'e.g. Netflix' }] });
  if (card) {
    secs.push({ header: { title: 'Installments left' }, rows: [{ type: 'field', id: 'n', lazy: true, kbd: 'number', value: String(sb.plan.length), placeholder: 'e.g. 6' }] });
    secs.push({ header: { title: 'Amount of each installment' }, rows: [
      { type: 'field', id: 'fill', kbd: 'decimal', value: subFillVal, placeholder: 'Same amount for all' },
      { type: 'button', id: 'fillall', title: 'Fill all' }
    ].concat(sb.plan.map((v, i) => ({ type: 'field', id: 'plan:' + i, title: String(i + 1), kbd: 'decimal', value: String(v), placeholder: '0.00' }))) });
  } else {
    secs.push({ header: { title: sb.kind === 'bill' ? 'Estimated amount' : 'Amount' }, rows: [{ type: 'field', id: 'amount', big: true, kbd: 'decimal', value: sb.amount, placeholder: '0.00' }] });
    secs.push({ header: { title: 'Billing cycle' }, rows: [{ type: 'seg', id: 'scycle', sel: sb.cycle, items: segItems([['month', 'Monthly'], ['year', 'Yearly']]) }] });
  }
  secs.push({ header: { title: card ? 'Next installment date' : 'Next payment date' }, rows: [{ type: 'date', id: 'date', title: 'Date', value: sb.next }] });
  secs.push({ header: { title: card ? 'Paid with card' : 'Always paid with' }, rows: accItems.length ? [{ type: 'chips', id: 'sacc', sel: sb.acc, items: chipItems(accItems) }] : [{ type: 'empty', text: 'Add a credit card in Settings first' }] });
  secs.push({ header: { title: 'Category (optional)' }, rows: [{ type: 'chips', id: 'scat', sel: sb.cat, items: chipItems(cats.map(n => ({ v: n, n }))) }] });
  secs.push({ header: { title: 'Remind me' }, rows: [{ type: 'chips', id: 'srem', sel: String(sb.remind), items: chipItems(rem.map(([v, n]) => ({ v: String(v), n }))) }] });
  if (sb.id) secs.push({ rows: [{ type: 'button', id: 'cal', title: 'Add to Calendar (iPhone reminder)' }, { type: 'button', id: 'del', title: 'Delete', style: 'danger' }] });
  return { page: 'form-sub-' + formSession, colors: formColors('trv'), nonce: screenNonce, sections: secs };
}

function formAction(kind, v) {
  if (lf) { lfAction(kind, v); pushChrome(); return; }
  if (cf) { cfAction(kind, v); pushChrome(); return; }
  if (pf) { pfAction(kind, v); pushChrome(); return; }
  if (gf) { gfAction(kind, v); pushChrome(); return; }
  if (ie) { ieAction(kind, v); pushChrome(); return; }
  if (df) { dfAction(kind, v); pushChrome(); return; }
  const o = (v && typeof v === 'object') ? v : {};
  if (sb && !$('#subSheet').hidden) {
    if (kind === 'seg') {
      if (o.id === 'skind') { sb.kind = o.v; if (o.v === 'card') { if (!isCardAcct(sb.acc)) sb.acc = cardNames().length ? CARD_PFX + cardNames()[0] : ''; } else if (!sb.acc) sb.acc = accountNames()[0] || CASH_KEY; }
      else if (o.id === 'scycle') sb.cycle = o.v;
      renderSubEditor();
    }
    else if (kind === 'chip') {
      if (o.id === 'sacc') sb.acc = o.v;
      else if (o.id === 'scat') sb.cat = sb.cat === o.v ? '' : o.v;
      else if (o.id === 'srem') sb.remind = Number(o.v);
      renderSubEditor();
    } else if (kind === 'field') {
      if (o.id === 'name') sb.name = String(o.v);
      else if (o.id === 'amount') sb.amount = numOnly(o.v);
      else if (o.id === 'date') sb.next = String(o.v);
      else if (o.id === 'fill') subFillVal = numOnly(o.v);
      else if (o.id === 'n') { if (applyPlanN(o.v)) renderSubEditor(); }
      else if (String(o.id).startsWith('plan:')) sb.plan[Number(String(o.id).slice(5))] = numOnly(o.v);
      updateSubAction();
    } else if (kind === 'button') {
      if (v === 'fillall') { if (subFillVal) { sb.plan = sb.plan.map(() => subFillVal); renderSubEditor(); } }
      else if (v === 'cal') downloadIcs();
      else if (v === 'del') deleteSub();
    }
  } else if (ed && !$('#editSheet').hidden) {
    if (kind === 'chip') {
      if (o.id === 'ecat') ed.category = ed.category === o.v ? '' : o.v;
      else if (o.id === 'eacc') ed.acc = o.v;
      else if (o.id === 'efrom') ed.from = o.v;
      else if (o.id === 'eto') ed.to = o.v;
      renderEdit();
    } else if (kind === 'field') {
      if (o.id === 'amount') ed.amount = numOnly(o.v);
      else if (o.id === 'note') ed.note = String(o.v);
      else if (o.id === 'date') ed.date = String(o.v);
    }
  }
  pushChrome();
}

function setDomInput(selector, attr, key, value) {
  $$(selector).forEach(i => { if (i.dataset[attr] === key) i.value = value; });
}
function addDraftItem(key, raw) {
  const v = String(raw).trim();
  if (!v || !draft[key]) return;
  if (!draft[key].some(x => parseItem(x).name.toLowerCase() === parseItem(v).name.toLowerCase())) draft[key].push(v);
  else toast('Already in the list');
  renderEditor(key);
}

function screenAction(kind, v) {
  if (lf || cf || pf || gf || ie || df || (sb && !$('#subSheet').hidden) || (ed && !$('#editSheet').hidden)) { formAction(kind, v); return; }
  const o = (v && typeof v === 'object') ? v : {};
  if (kind === 'row') {
    if (ui.page === 'subs') { if (String(v).startsWith('c:')) showCardDetail(String(v).slice(2)); else showSubDetail(v); }
    else if (ui.page === 'recent') openEdit(v);
    else if (ui.page === 'summary' && ui.sumView === 'goals') { if (String(v).indexOf('g:') === 0) openGoalPage(String(v).slice(2)); }
    else if (ui.page === 'summary') { if (ui.sumView === 'balance') showBalanceDetail(v); else if (v === 'detail') $('#detailToggle').click(); else openEdit(v); }
    else if (ui.page === 'debts') { if (String(v).startsWith('p:')) openPersonPage(String(v).slice(2)); else if (String(v).startsWith('i:')) showItemDetail(String(v).slice(2)); }
    else if (ui.page === 'person') showItemDetail(String(v));
    else if (ui.page === 'profile') {
      if (v === 'photo') { const hh = chromeH(); if (hh) hh.postMessage({ photo: 1 }); }
      else if (v === 'rmphoto') setProfile({ photo: '' });
      else if (v === 'psync') $('#syncBtn').click();
      else if (v === 'settings') { ui.viaProfile = true; $('#settingsBtn').click(); }
      else if (v === 'tax') { ui.viaProfile = true; openSettings('tax'); }
      else if (v === 'help' && window.WEBUI) { ui.viaProfile = true; openSettings('help'); }
    }
    else if (ui.page === 'balance') showBalanceDetail(v);
    else if (ui.page === 'settings' && String(v).startsWith('ed:')) { const em = String(v).match(/^ed:(\w+):(\d+)$/); if (em) openListEdit(em[1], Number(em[2])); }
    else if (ui.page === 'settings' && String(v).startsWith('cd:')) openCardForm(String(v).slice(3));
    else if (ui.page === 'settings' && String(v).startsWith('sub:')) { ui.settingsSub = String(v).slice(4); if (!SET_SUBS[ui.settingsSub]) ui.settingsSub = ''; }
  }
  else if (kind === 'button') {
    if (ui.page === 'summary' && ui.sumView === 'goals') { if (v === 'gadd') openGoalForm(''); }
    else if (ui.page === 'goal') {
      if (v === 'gedit') openGoalForm(ui.goal);
      else if (v === 'gdelp') deleteGoal(ui.goal);
    }
    else if (ui.page === 'subs') { if (String(v).startsWith('pc:')) payCard(String(v).slice(3)); else if (v === 'addplan') { ui.billTab = 'card'; openSub(''); } else payTap(v); }
    else if (ui.page === 'recent') { if (v === 'more') { ui.recentN += 50; renderRecent(); } }
    else if (ui.page === 'profile') { if (v === 'rmphoto') setProfile({ photo: '' }); }
    else if (ui.page === 'settings' && ui.settingsSub === 'help') { if (v === 'tour' && window.WEBUI && window.WEBUI.tour) window.WEBUI.tour(true); }
    else if (ui.page === 'person') { if (v === 'paidall') { const p = peopleStat().find(x => x.key === ui.person); if (p) openPayForm(p.entries.filter(e => !e.paid && isItem(e)).map(e => e.id)); } }
    else if (ui.page === 'settings') {
      const fm = String(v).match(/^fav:(\w+):(\d+)$/);
      if (v === 'cadd') openCardForm('');
      else if (fm) toggleFav(fm[1], Number(fm[2]));
      else if (v === 'reset') resetSub();
      else if (v === 'test') testConn();
      else if (v === 'signin') acctSubmit();
      else if (v === 'forgot') acctForgot();
      else if (v === 'google') acctGoogle();
      else if (v === 'signout') acctSignOut();
      else if (v === 'syncnow') sync(true);
      else if (v === 'ex-tx') exportEntries();
      else if (v === 'ex-debts') exportDebts();
      else if (v === 'ex-json') exportBackup();
      else if (v === 'restore') pickBackup();
    }
  }
  else if (kind === 'delete') {
    if (ui.page === 'settings') {
      const m = String(v).match(/^li:(\w+):(\d+)$/);
      if (m && draft[m[1]]) { draft[m[1]].splice(Number(m[2]), 1); renderEditor(m[1]); }
    } else removeTx(v);
  }
  else if (kind === 'action') {
    if (ui.page === 'subs' && v === 'add') openSub('');
    else if (ui.page === 'subs' && v === 'addcard') openCardForm('');
    else if (ui.page === 'summary' && v === 'bud') $('#budEdit').click();
    else if (ui.page === 'debts' && v === 'add') openDebtForm('split');
  }
  else if (kind === 'search') { ui.q = String(v); ui.recentN = 50; renderRecent(); }
  else if (kind === 'chip') { if (o.id === 'ppacc') { setProfile({ ppAcc: String(o.v) }); render(); } }
  else if (kind === 'seg') {
    if (o.id === 'btab') { ui.billTab = ['bill', 'sub', 'card'].includes(o.v) ? o.v : 'all'; render(); }
    else if (o.id === 'amode') { acct.mode = o.v === 'up' ? 'up' : 'in'; acct.msg = ''; }
    else if (o.id === 'dview') { ui.debtView = o.v === 'item' ? 'item' : 'person'; render(); }
    else if (o.id === 'sumview') { ui.sumView = o.v === 'balance' ? 'balance' : o.v === 'goals' ? 'goals' : 'summary'; ui.budEdit = false; render(); }
    else if (o.id === 'range') { ui.range = o.v; ui.budEdit = false; renderSummary(); }
    else if (o.id === 'cmp') { ui.cmpMode = o.v === 'full' ? 'full' : 'same'; render(); }
    else if (o.id === 'topm') { ui.topMode = ['count', 'big'].includes(o.v) ? o.v : 'total'; render(); }
    else if (o.id === 'lang') { cfg.lang = o.v; saveCfg(); document.documentElement.lang = curLang(); screenNonce++; markSettingsSegs(); render(); scheduleReminders(); }
    else if (o.id === 'theme') { cfg.theme = o.v; saveCfg(); applyTheme(); markSettingsSegs(); }
    else if (String(o.id).startsWith('ftype:')) {
      const sys = String(o.id).slice(6); if (!['mrt', 'bts', 'arl'].includes(sys)) return;
      const ft = { mrt: userFareType('mrt'), bts: userFareType('bts'), arl: userFareType('arl') };
      ft[sys] = ['student', 'senior'].includes(o.v) ? o.v : 'general';
      setProfile({ fareTypes: ft }); render();
    }
    else if (o.id === 'week') { cfg.weekStart = Number(o.v); saveCfg(); markSettingsSegs(); scheduleReminders(); }
    else if (o.id === 'taxst') { setTax({ status: o.v === 'married' ? 'married' : 'single' }); render(); }
    else if (String(o.id).startsWith('taxm:')) { const c = taxCfg(); setTax({ map: Object.assign({}, c.map, { [String(o.id).slice(5)]: o.v }) }); render(); }
  }
  else if (kind === 'nav') {
    if (v === 'prev') shiftAnchor(-1); else if (v === 'next') shiftAnchor(1); else ui.anchor = new Date();
    renderSummary();
  }
  else if (kind === 'field') {
    const id = String(o.id), val = String(o.v);
    if (id.startsWith('bud:')) { ui.budDraft = ui.budDraft || {}; ui.budDraft[id.slice(4)] = numOnly(val); }
    else if (id.startsWith('open:')) { const k = id.slice(5); openDraft[k] = numOnly(val); setDomInput('#openList input[data-open]', 'open', k, openDraft[k]); }
    else if (id === 'em') acct.email = val;
    else if (id === 'pw') acct.pass = val;
    else if (id === 'pname') setProfile({ name: val.trim() });
    else if (id === 'ppid') setProfile({ pp: val.replace(/\D/g, '').slice(0, 15) });
    else if (id.startsWith('tx:')) { setTax({ [id.slice(3)]: val.replace(/[^\d.]/g, '') }); render(); }
    else if (id === 'url') $('#cfgUrl').value = val;
    else if (id === 'key') $('#cfgKey').value = val;
  }
  else if (kind === 'move') {
    const l = draft[o.key], f = Number(o.from), t = Number(o.to);
    if (l && f >= 0 && f < l.length && t >= 0 && t < l.length) { const [x] = l.splice(f, 1); l.splice(t, 0, x); renderEditor(o.key); }
  }
  else if (kind === 'commit') {
    if (String(o.id).startsWith('add:')) addDraftItem(String(o.id).slice(4), o.v);
  }
  else if (kind === 'toggle') {
    if (o.id === 'face') setFace(!!o.on).then(refreshScreen);
    else if (o.id === 'notify') setNotify(!!o.on).then(refreshScreen);
    else if (o.id === 'sumw') setSummaryNotify('sumWeek', !!o.on).then(refreshScreen);
    else if (o.id === 'summ') setSummaryNotify('sumMonth', !!o.on).then(refreshScreen);
  }
  pushChrome();
}

const alertWaiters = {};
let alertSeq = 0;
// A centered iOS alert inside the iPhone app; a plain confirm() on the web.
function askAlert(title, message, buttons) {
  return new Promise(resolve => {
    const hnd = NATIVE && chromeH();
    if (hnd) {
      const token = 'a' + (++alertSeq);
      alertWaiters[token] = resolve;
      hnd.postMessage({ alert: trDeep({ token, title, message: message || '', buttons }) });
      return;
    }
    const cancel = buttons.find(b => b.style === 'cancel') || buttons[buttons.length - 1];
    const primary = buttons.find(b => b.style !== 'cancel' && b.style !== 'destructive') || buttons.find(b => b.style !== 'cancel') || buttons[0];
    resolve(confirm(T(title) + (message ? '\n' + T(message) : '')) ? primary.id : cancel.id);
  });
}
/*SLIP-PARSER-BEGIN*/
/* ================= bank-slip reader: OCR lines in, a plain object out (no DOM, no storage) ================= */
const SlipParser = (() => {
  const TH_DIG = '๐๑๒๓๔๕๖๗๘๙';
  const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
    january: 1, february: 2, march: 3, april: 4, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12,
    'มค': 1, 'กพ': 2, 'มีค': 3, 'เมย': 4, 'พค': 5, 'มิย': 6, 'กค': 7, 'สค': 8, 'กย': 9, 'ตค': 10, 'พย': 11, 'ธค': 12,
    'มกราคม': 1, 'กุมภาพันธ์': 2, 'มีนาคม': 3, 'เมษายน': 4, 'พฤษภาคม': 5, 'มิถุนายน': 6, 'กรกฎาคม': 7, 'สิงหาคม': 8, 'กันยายน': 9, 'ตุลาคม': 10, 'พฤศจิกายน': 11, 'ธันวาคม': 12 };
  // wallets first (a line like "KTB G-WALLET" is a wallet, not Krungthai)
  const BANKS = [
    ['gwallet', ['gwallet', 'จีวอลเล็ต']], ['truemoney', ['truemoney', 'ทรูมันนี่', 'ทรูมนี่']], ['paotang', ['เป๋าตัง', 'paotang']],
    ['dime', ['dime']], ['mymo', ['mymo']], ['make', ['makeby', 'make']],
    ['promptpay', ['พร้อมเพย์', 'promptpay']],
    ['kbank', ['kbank', 'กสิกร', 'kplus']], ['krungthai', ['krungthai', 'กรุงไทย', 'ktb']], ['gsb', ['ออมสิน', 'gsb']],
    ['scb', ['ไทยพาณิชย์', 'scb']], ['bbl', ['กรุงเทพ', 'bangkokbank', 'bbl']], ['ttb', ['ทหารไทย', 'ธนชาต', 'ttb']], ['bay', ['กรุงศรี', 'krungsri']]
  ];
  const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9ก-๙]/g, '');
  const digitsOf = s => String(s || '').replace(/[๐-๙]/g, c => TH_DIG.indexOf(c));
  const isDateLine = l => /\d{1,2}\s*[A-Za-zก-๙.]{2,}\s*\d{2,4}/.test(l) && /(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|ม\.?ค|ก\.?พ|มี\.?ค|เม\.?ย|พ\.?ค|มิ\.?ย|ก\.?ค|ส\.?ค|ก\.?ย|ต\.?ค|พ\.?ย|ธ\.?ค)/i.test(l) || /\d{1,2}:\d{2}/.test(l);
  const REF_LABEL = /(transaction\s*id|รหัสอ้างอิง|เลขที่สลิป|เลขที่รายการ|reference|ref\s*no|ref\.)/i;
  const FEE_LABEL = /(fee|ค่าธรรมเนียม)/i;
  const AMT_LABEL = /(amount|จำนวนเงิน|จำนวน|โอนเงิน|ยอด)/i;
  const STOP_LABEL = /^(จาก|ถึง|ไปยัง|from|to)\s*:?$/i;
  const LEAD_LABEL = /^(จาก|ถึง|ไปยัง|from|to)\s*:?\s+/i;

  function bankOf(text) {
    const n = norm(text);
    for (const [id, keys] of BANKS) if (keys.some(k => n.includes(k))) return id;
    return '';
  }
  function parseAmount(lines) {
    const cands = [];
    lines.forEach((l, i) => {
      const line = digitsOf(l);
      if (REF_LABEL.test(line)) return;
      const re = /(?<![A-Za-z0-9.,*\-])(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?(?![A-Za-z0-9*])/g;
      let m;
      while ((m = re.exec(line))) {
        const raw = m[1].replace(/,/g, '');
        if (raw.length > 8) continue;
        const v = parseFloat(raw + (m[2] ? '.' + m[2] : ''));
        if (!(v > 0)) continue;
        const after = line.slice(m.index + m[0].length, m.index + m[0].length + 10);
        const hasUnit = /^\s*(บาท|baht|thb)/i.test(after);
        const prev = i > 0 ? digitsOf(lines[i - 1]) : '';
        const labelHere = AMT_LABEL.test(line), labelPrev = AMT_LABEL.test(prev) && !FEE_LABEL.test(prev);
        if (/:/.test(line) && !hasUnit && !labelHere) continue;                 // times
        if (isDateLine(line) && !hasUnit) continue;
        let score = 0;
        if (hasUnit) score += 5;
        if (labelHere) score += 3;
        if (labelPrev) score += 3;
        if (m[2]) score += 2;
        if (FEE_LABEL.test(line) && !hasUnit) score -= 6;
        if (score < 4) continue;                                               // a bare number with no unit/label is not an amount
        cands.push({ v, score, i });
      }
    });
    cands.sort((a, b) => b.score - a.score || b.v - a.v);
    return cands.length ? cands[0].v : 0;
  }
  function yearOf(y) {
    y = parseInt(y, 10);
    if (y >= 2400) return y - 543;
    if (y >= 1000) return y;
    return y >= 58 ? 2500 + y - 543 : 2000 + y;            // 69 → 2569 → 2026 · 26 → 2026 · 25 → 2025
  }
  function parseDate(lines) {
    const txt = digitsOf(lines.join('\n'));
    const re = /(\d{1,2})\s*([A-Za-zก-๙][A-Za-zก-๙.\s]{0,10}?)\s*(\d{4}|\d{2})(?!\d)/g;
    let m;
    while ((m = re.exec(txt))) {
      const key = m[2].toLowerCase().replace(/[.\s]/g, '');
      const mon = MONTHS[key];
      const d = parseInt(m[1], 10);
      if (!mon || d < 1 || d > 31) continue;
      const y = yearOf(m[3]);
      if (y < 2000 || y > 2100) continue;
      return y + '-' + String(mon).padStart(2, '0') + '-' + String(d).padStart(2, '0');
    }
    return '';
  }
  function parseRef(lines) {
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      const m = l.match(/(?:transaction\s*id|รหัสอ้างอิง|เลขที่สลิป|เลขที่รายการ|ref(?:erence)?(?:\s*no)?\.?)\s*[:：]?\s*([A-Za-z0-9]{6,})/i);
      if (m) return m[1].toUpperCase();
      if (REF_LABEL.test(l) && lines[i + 1]) { const n = lines[i + 1].replace(/\s/g, ''); if (/^[A-Za-z0-9]{6,}$/.test(n)) return n.toUpperCase(); }
    }
    return '';
  }
  const cleanName = s => String(s || '').replace(/^(นางสาว|นาง|นาย|น\.ส\.|mr\.?|mrs\.?|ms\.?|miss)\s*/i, '').replace(/[*•]+/g, '').replace(/\s+/g, ' ').trim();
  const nameKey = s => norm(cleanName(s));

  function accountLine(l) {
    let t = digitsOf(l).replace(LEAD_LABEL, '');
    if (REF_LABEL.test(t) || isDateLine(t) || /(บาท|baht|thb)/i.test(t)) return null;
    const lab = t.indexOf(':');
    let rest = lab >= 0 ? t.slice(lab + 1) : t;
    rest = rest.trim();
    if (!/^[\dxX*•\-\s]{3,}$/.test(rest)) {
      // the account number can share a row with artwork text on the right ("xxx-x-x2180-x Kuromi"): take the number-like token
      const m = rest.match(/(?:^|\s)((?=[\dxX*•\-]*[-xX*•])[\dxX*•](?:[\dxX*•]|-(?=[\dxX*•])){4,})(?=\s|$)/);
      if (!m || (m[1].match(/\d/g) || []).length < 2) return null;
      rest = m[1];
    }
    const digits = rest.replace(/\D/g, '');
    if (digits.length < 2 || /^\d{1,3}(,\d{3})+/.test(rest)) return null;
    return { digits, label: lab >= 0 ? t.slice(0, lab) : '' };
  }
  function parseEnds(lines) {
    const rows = lines.map(l => ({ raw: l, text: digitsOf(l).replace(LEAD_LABEL, '').trim(), acct: accountLine(l) }));
    const ends = [];
    let prevAcct = -1;
    rows.forEach((r, i) => {
      if (!r.acct) return;
      const block = [];
      for (let j = i - 1; j > prevAcct && j >= i - 4; j--) {
        const t = rows[j].text, rawj = rows[j].raw.trim();
        if (STOP_LABEL.test(rawj)) break;
        if (/(สำเร็จ|completed|transfer|ทำรายการ|จำนวนเงิน|amount|บาท|baht|รหัสอ้างอิง|transaction|เติมเงิน|top\s*up)/i.test(t) || isDateLine(t)) break;
        if (!/[A-Za-zก-๙]/.test(t)) break;
        block.unshift(t);
      }
      const bankTxt = block.concat([r.acct.label]).join(' ');
      const bank = bankOf(bankTxt);
      let nameLines = block.filter(t => !(bankOf(t) && norm(t).length <= 18));
      if (!nameLines.length) nameLines = block.filter(t => bankOf(t) === 'gwallet' || bankOf(t) === 'truemoney' || bankOf(t) === 'dime');
      // a name can wrap onto a second line ("... เม้น" / "ท์ กรุ๊ป"): keep up to two lines above the bank line
      const name = nameLines.slice(0, 2).join(' ').trim();
      const last3 = r.acct.digits.slice(-3);
      ends.push({ name, bank, digits: r.acct.digits, last3, key: (bank || '') + ':' + last3, blockText: bankTxt });
      prevAcct = i;
    });
    return ends.slice(0, 2);
  }
  function parse(linesIn) {
    const lines = (linesIn || []).map(s => String(s).replace(/\s+/g, ' ').trim()).filter(Boolean);
    const txt = digitsOf(lines.join('\n'));
    const ends = parseEnds(lines);
    const from = ends[0] || null, to = ends[1] || null;
    const sameName = !!(from && to && from.name && to.name && (() => {
      const a = nameKey(from.name), b = nameKey(to.name);
      return a.length >= 3 && b.length >= 3 && (a.startsWith(b) || b.startsWith(a));
    })());
    return {
      amount: parseAmount(lines), date: parseDate(lines), ref: parseRef(lines),
      from, to, sameName, topup: /top\s*up|เติมเงิน/i.test(txt), lines: lines.length
    };
  }
  return { parse, nameKey, cleanName, bankOf, norm };
})();
/*SLIP-PARSER-END*/

/* ---------- slip → Add form ---------- */
const SLIP_WALLETS = { gwallet: ['gwallet'], truemoney: ['truemoney', 'true'], paotang: ['paotang', 'เป๋าตัง'], dime: ['dime'], mymo: ['mymo'], make: ['make'] };
function slipResolve(end) {
  if (!end) return '';
  const names = accountNames();
  const map = LS.get('slipMap', {});
  const ok = a => (a && names.includes(a)) ? a : '';
  let a = ok(map[end.key]);
  if (!a) {      // the same last digits seen before, with or without the bank name: use it when it points to one account only
    const hits = new Set(Object.keys(map).filter(k => k.split(':')[1] === end.last3 && (!end.bank || !k.split(':')[0] || !map[k]) ).map(k => ok(map[k])).filter(Boolean));
    if (hits.size === 1) a = [...hits][0];
  }
  if (!a && SLIP_WALLETS[end.bank]) {      // a wallet named on the slip: the account with the same name
    const al = SLIP_WALLETS[end.bank];
    a = names.find(n => { const k = SlipParser.norm(n); return al.some(x => k === x || k.includes(x)); }) || '';
  }
  return a;
}
function slipRemember(t) {
  const sl = ui.slip; if (!sl) return;
  ui.slip = null;
  const map = LS.get('slipMap', {});
  const put = (end, acct) => { if (end && acct && acct !== CASH_KEY && !String(acct).startsWith(CARD_PFX)) map[end.key] = acct; };
  if (t.type === 'transfer') { put(sl.from, t.account); put(sl.to, t.sub === TO_CASH ? '' : t.sub); }
  else if (t.type === 'income') put(sl.to, t.account);
  else if (t.method !== 'cash') put(sl.from, t.account);
  LS.set('slipMap', map);
  if (t.type === 'expense' && sl.merchant && t.category && t.category !== NONE) {
    const cats = LS.get('slipCats', {}); cats[SlipParser.nameKey(sl.merchant)] = t.category; LS.set('slipCats', cats);
  }
  if (sl.ref) { const refs = LS.get('slipRefs', []).filter(x => x !== sl.ref); refs.push(sl.ref); LS.set('slipRefs', refs.slice(-300)); }
}
/* PromptPay (Thai QR payment) payload: EMV-QR with the PromptPay merchant block and a CRC-16/CCITT checksum */
function crc16(str) {
  let crc = 0xFFFF;
  for (let i = 0; i < str.length; i++) {
    crc ^= str.charCodeAt(i) << 8;
    for (let k = 0; k < 8; k++) crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) & 0xFFFF : (crc << 1) & 0xFFFF;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}
function ppAccount() { const pr = settings.profile || {}, n = accountNames(); return n.includes(pr.ppAcc) ? pr.ppAcc : (n[0] || ''); }
function ppPayload(id, amount) {
  id = String(id || '').replace(/\D/g, '');
  const tlv = (t, v) => t + String(v.length).padStart(2, '0') + v;
  let sub;
  if (id.length === 10 && id[0] === '0') sub = tlv('01', '0066' + id.slice(1));        // mobile number
  else if (id.length === 13) sub = tlv('02', id);                                        // national ID / tax ID
  else if (id.length === 15) sub = tlv('03', id);                                        // e-wallet ID
  else return '';
  const amt = Number(amount);
  const hasAmt = isFinite(amt) && amt > 0;
  let p = tlv('00', '01') + tlv('01', hasAmt ? '12' : '11') + tlv('29', tlv('00', 'A000000677010111') + sub) + tlv('58', 'TH') + tlv('53', '764') + (hasAmt ? tlv('54', amt.toFixed(2)) : '');
  p += '6304';
  return p + crc16(p);
}
function applySlip(lines, thai) {
  const r = SlipParser.parse(lines);
  if (r.from && !r.to) {      // the receiver block was not found: look for a wallet's name anywhere on the slip
    const all = SlipParser.norm((lines || []).join(' '));
    const w = ['gwallet', 'truemoney', 'paotang', 'เป๋าตัง'].find(x => all.includes(x));
    if (w) { const b = ({ 'เป๋าตัง': 'paotang' })[w] || w; r.to = { name: '', bank: b, digits: '', last3: '', key: b + ':', blockText: '' }; }
  }
  if (!lines || !lines.length) { toast("Couldn't read this image"); return; }
  if (!(r.amount > 0)) { toast("Couldn't find an amount on this slip"); return; }
  if (ui.page !== 'entry') showPage('entry');
  const fa = slipResolve(r.from), ta = slipResolve(r.to);
  // a receiver that is the wallet product itself (e.g. "KTB G-WALLET", no person's title) = topping up an own wallet, even if no account with that name exists yet
  const walletGeneric = !!(r.to && SLIP_WALLETS[r.to.bank] && !/\b(mr|mrs|ms|miss)\b\.?|นาย|นาง|น\.ส\./i.test(r.to.name || ''));
  const walletTo = !!(r.to && SLIP_WALLETS[r.to.bank] && (ta || walletGeneric));
  let kind = 'expense';
  if ((fa && ta && fa !== ta) || r.sameName || r.topup || walletTo) kind = 'transfer';
  else if (ta && !fa) kind = 'income';
  let note = '';
  ui.slip = { ref: r.ref, from: r.from, to: r.to, merchant: kind === 'expense' && r.to ? r.to.name : '' };
  if (kind === 'transfer') { ui.mode = 'transfer'; ui.from = fa; ui.to = (ta && ta !== fa) ? ta : ''; }
  else if (kind === 'income') { ui.mode = 'income'; ui.method = 'account'; ui.account = ta; note = r.from ? SlipParser.cleanName(r.from.name) : ''; }
  else {
    ui.mode = 'expense'; ui.method = 'account'; if (fa) ui.account = fa; note = r.to ? SlipParser.cleanName(r.to.name) : '';
    const rk = r.to ? SlipParser.nameKey(r.to.name) : '';
    const hit = rk && merchantNames().find(n => { const k = SlipParser.norm(n); return k.length >= 3 && (rk.includes(k) || k.includes(rk)); });
    if (hit) { ui.merchant = hit; note = ''; }      // the receiver is one of your shops / apps: pick it instead of typing the name
  }
  ui.category = ''; ui.catOpen = false;
  if (kind !== 'expense') ui.merchant = '';
  if (kind === 'expense' && r.to) {
    const c = LS.get('slipCats', {})[SlipParser.nameKey(r.to.name)];
    if (c && listFor('expense').some(x => parseItem(x).name === c)) ui.category = c;
  }
  if (r.date) ui.date = r.date;
  entryFill = String(Math.round(r.amount * 100) / 100); entryNote = note;
  $('#amount').value = entryFill; $('#note').value = note; sizeAmount();
  entryClear++;
  renderEntry();
  const missing = kind === 'transfer' ? (!fa || !ta) : kind === 'income' ? !ta : !fa;
  const dup = r.ref && LS.get('slipRefs', []).includes(r.ref);
  toast(dup ? 'This slip was already added' : missing ? 'Slip read · pick the account (I’ll remember it)' : thai === false ? 'Slip read (English only on this iPhone) · check and save' : 'Slip read · check and save');
}

/* ---- MRT fares: Blue Line (Chaloem Ratchamongkhon) + Purple Line (Chalong Ratchatham) · tables from the MRTA fare infographic ---- */
const MRT_BL = [['ท่าพระ','Tha Phra'],['จรัญฯ 13','Charan 13'],['ไฟฉาย','Fai Chai'],['บางขุนนนท์','Bang Khun Non'],['บางยี่ขัน','Bang Yi Khan'],['สิรินธร','Sirindhorn'],['บางพลัด','Bang Phlat'],['บางอ้อ','Bang O'],['บางโพ','Bang Pho'],['เตาปูน','Tao Poon'],['บางซื่อ','Bang Sue'],['กำแพงเพชร','Kamphaeng Phet'],['สวนจตุจักร','Chatuchak Park'],['พหลโยธิน','Phahon Yothin'],['ลาดพร้าว','Lat Phrao'],['รัชดาภิเษก','Ratchadaphisek'],['สุทธิสาร','Sutthisan'],['ห้วยขวาง','Huai Khwang'],['ศูนย์วัฒนธรรมแห่งประเทศไทย','Thailand Cultural Centre'],['พระราม 9','Phra Ram 9'],['เพชรบุรี','Phetchaburi'],['สุขุมวิท','Sukhumvit'],['ศูนย์การประชุมแห่งชาติสิริกิติ์','Queen Sirikit National Convention Centre'],['คลองเตย','Khlong Toei'],['ลุมพินี','Lumphini'],['สีลม','Si Lom'],['สามย่าน','Sam Yan'],['หัวลำโพง','Hua Lamphong'],['วัดมังกร','Wat Mangkon'],['สามยอด','Sam Yot'],['สนามไชย','Sanam Chai'],['อิสรภาพ','Itsaraphap'],['บางไผ่','Bang Phai'],['บางหว้า','Bang Wa'],['เพชรเกษม 48','Phetkasem 48'],['ภาษีเจริญ','Phasi Charoen'],['บางแค','Bang Khae'],['หลักสอง','Lak Song']];
const MRT_PP = [['คลองบางไผ่','Khlong Bang Phai'],['ตลาดบางใหญ่','Talad Bang Yai'],['สามแยกบางใหญ่','Sam Yaek Bang Yai'],['บางพลู','Bang Phlu'],['บางรักใหญ่','Bang Rak Yai'],['บางรักน้อยท่าอิฐ','Bang Rak Noi Tha It'],['ไทรม้า','Sai Ma'],['สะพานพระนั่งเกล้า','Phra Nang Klao Bridge'],['แยกนนทบุรี 1','Yaek Nonthaburi 1'],['บางกระสอ','Bang Krasor'],['ศูนย์ราชการนนทบุรี','Nonthaburi Civic Center'],['กระทรวงสาธารณสุข','Ministry of Public Health'],['แยกติวานนท์','Yaek Tiwanon'],['วงศ์สว่าง','Wong Sawang'],['บางซ่อน','Bang Son']];   // PP01-PP15; PP16 is Tao Poon (Blue BL10)
const MRT_PK = [['แคราย','Khrai'],['สนามบินน้ำ','Sanambin Nam'],['สามัคคี','Samakkhi'],['กรมชลประทาน','Royal Irrigation Department'],['แยกปากเกร็ด','Yaek Pak Kret'],['เลี่ยงเมืองปากเกร็ด','Pak Kret Bypass'],['แจ้งวัฒนะ-ปากเกร็ด 28','Chaeng Watthana-Pak Kret 28'],['ศรีรัช','Si Rat'],['เมืองทองธานี','Muang Thong Thani'],['อิมแพ็ค เมืองทองธานี','Impact Muang Thong Thani'],['ทะเลสาบเมืองทองธานี','Lake Muang Thong Thani'],['แจ้งวัฒนะ 14','Chaeng Watthana 14'],['ศูนย์ราชการเฉลิมพระเกียรติ','Government Complex'],['โทรคมนาคมแห่งชาติ','National Telecom'],['หลักสี่','Lak Si'],['ราชภัฏพระนคร','Rajabhat Phranakhon'],['วัดพระศรีมหาธาตุ','Wat Phra Sri Mahathat'],['รามอินทรา 3','Ram Inthra 3'],['ลาดปลาเค้า','Lat Pla Khao'],['รามอินทรา กม.4','Ram Inthra Km. 4'],['มัยลาภ','Maiyalap'],['วัชรพล','Vacharaphol'],['รามอินทรา กม.6','Ram Inthra Km. 6'],['คู้บอน','Khu Bon'],['รามอินทรา กม.9','Ram Inthra Km. 9'],['วงแหวนรามอินทรา','Outer Ring Road-Ram Inthra'],['นพรัตน์','Nopparat'],['บางชัน','Bang Chan'],['เศรษฐบุตรบำเพ็ญ','Setthabutbamphen'],['ตลาดมีนบุรี','Min Buri Market'],['มีนบุรี','Min Buri']];      // Pink: PK02-PK10, MT01, MT02, PK11-PK30 (PK01 is Nonthaburi Civic Center, Purple PP11)
const MRT_YL = [['ภาวนา','Phawana'],['โชคชัย 4','Chok Chai 4'],['ลาดพร้าว 71','Lat Phrao 71'],['ลาดพร้าว 83','Lat Phrao 83'],['มหาดไทย','Mahat Thai'],['ลาดพร้าว 101','Lat Phrao 101'],['บางกะปิ','Bang Kapi'],['แยกลำสาลี','Yaek Lam Sali'],['ศรีกรีฑา','Si Kritha'],['หัวหมาก','Hua Mak'],['กลันตัน','Kalantan'],['ศรีนุช','Si Nut'],['ศรีนครินทร์ 38','Srinagarindra 38'],['สวนหลวง ร.9','Suan Luang Rama IX'],['ศรีอุดม','Si Udom'],['ศรีเอี่ยม','Si Iam'],['ศรีลาซาล','Si La Salle'],['ศรีแบริ่ง','Si Bearing'],['ศรีด่าน','Si Dan'],['ศรีเทพา','Si Thepha'],['ทิพวัล','Thipphawan'],['สำโรง','Samrong']];      // Yellow: YL02-YL23 (YL01 is Lat Phrao, Blue BL15)
let MRT_ALL = MRT_BL.concat(MRT_PP, MRT_PK, MRT_YL);      // 0-37 Blue (BL01-BL38) · 38-52 Purple (PP01-PP15) · 53-83 Pink · 84-105 Yellow · then BTS 106-165
const MRT_TP = 9;                            // Tao Poon: BL10 = PP16, where the two lines meet
const MRT_FARE = [0, 17, 20, 22, 25, 27, 29, 32, 34, 37, 39, 42, 44];     // Blue, general, by stations travelled (12 or more = 44)
const MRT_PP_FARE = [[14],[17,14],[20,17,14],[23,20,17,14],[25,22,19,16,14],[27,24,21,18,16,14],[30,27,24,21,19,17,14],[33,30,27,24,22,20,17,14],[36,33,30,27,25,23,20,17,14],[38,35,32,29,27,25,22,19,16,14],[40,37,34,31,29,27,24,21,18,16,14],[42,40,37,34,32,30,27,24,21,19,17,14],[42,42,39,36,34,32,29,26,23,21,19,16,14],[42,42,42,39,37,35,32,29,26,24,22,19,17,14],[42,42,42,42,40,38,35,32,29,27,25,22,20,17,14],[42,42,42,42,42,41,38,35,32,30,28,25,23,20,17,16]];   // Purple, general: row = PP station number, column = the other one (lower triangle)
const MRT_YL_FARE = [[15],[19,15],[23,19,15],[27,24,21,15],[30,26,23,18,15],[33,29,26,22,19,15],[36,31,28,24,22,18,15],[39,36,31,27,25,22,19,15],[42,39,35,30,28,25,23,18,15],[45,42,39,33,31,28,26,23,19,15],[45,45,43,38,36,32,30,27,24,21,15],[45,45,45,42,40,37,33,30,27,24,19,15],[45,45,45,45,44,41,39,35,31,28,24,21,15],[45,45,45,45,45,44,42,38,35,31,27,24,18,15],[45,45,45,45,45,45,45,41,38,35,30,27,22,18,15],[45,45,45,45,45,45,45,45,42,39,35,31,27,24,21,15],[45,45,45,45,45,45,45,45,45,42,38,33,29,26,23,18,15],[45,45,45,45,45,45,45,45,45,45,41,38,33,30,27,23,19,15],[45,45,45,45,45,45,45,45,45,45,45,42,38,35,31,27,24,19,15],[45,45,45,45,45,45,45,45,45,45,45,45,41,38,35,30,28,24,19,15],[45,45,45,45,45,45,45,45,45,45,45,45,44,41,38,33,30,27,23,18,15],[45,45,45,45,45,45,45,45,45,45,45,45,45,45,42,38,36,31,27,24,21,15],[45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,43,40,36,32,28,25,21,15]];      // Yellow, general (lower triangle, same layout as Purple)
const MRT_PK_FARE = [[15],[18,15],[23,19,15],[28,25,21,15],[30,28,24,18,15],[34,30,26,22,18,15],[37,34,29,25,22,18,15],[41,38,34,29,26,23,19,15],[44,41,38,32,29,27,24,19,15],[45,44,40,36,32,29,26,23,18,15],[45,45,45,40,38,35,31,27,24,21,15],[45,45,45,43,40,37,34,29,26,23,18,15],[45,45,44,39,36,34,30,26,23,19,25,27,15],[45,45,45,41,39,36,32,28,25,22,27,29,18,15],[45,45,45,44,41,39,36,31,28,25,29,32,21,18,15],[45,45,45,45,43,41,38,34,30,27,32,35,23,21,18,15],[45,45,45,45,45,43,40,36,32,29,35,37,26,23,21,18,15],[45,45,45,45,45,45,43,39,36,32,38,40,28,26,24,21,18,15],[45,45,45,45,45,45,45,41,38,35,39,42,30,28,26,23,21,17,15],[45,45,45,45,45,45,45,45,43,40,44,45,36,34,30,28,26,23,21,15],[45,45,45,45,45,45,45,45,45,42,45,45,39,37,34,31,29,26,24,18,15],[45,45,45,45,45,45,45,45,45,44,45,45,41,39,36,34,31,28,26,21,17,15],[45,45,45,45,45,45,45,45,45,45,45,45,44,42,40,37,35,31,29,25,22,19,15],[45,45,45,45,45,45,45,45,45,45,45,45,45,44,42,40,37,35,32,27,24,22,18,15],[45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,42,40,37,36,30,27,25,22,18,15],[45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,43,41,39,34,30,28,25,22,19,15],[45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,44,43,38,35,32,29,26,23,19,15],[45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,42,39,37,34,30,28,24,21,15],[45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,44,42,38,36,32,29,25,21,15],[45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,44,41,38,36,32,28,24,18,15],[45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,42,39,36,32,27,23,19,15],[45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,45,42,39,35,30,25,23,18,15]];      // Pink, general: rows and columns follow PK01-PK10, MT01, MT02, PK11-PK30
const MRT_CHAIN = ['y', 'b', 'p', 'k'];      // the lines meet in this order: Yellow–Blue at Lat Phrao, Blue–Purple at Tao Poon, Purple–Pink at Nonthaburi Civic Center
const MRT_IC = [{ y: 0, b: 14 }, { b: 9, p: 15 }, { p: 10, k: 0 }];      // the interchange station's place on each line, between chain neighbours 0-1, 1-2, 2-3
const G = (g, st, se) => ({ general: g, student: st, senior: se });
const MRT_DISC = { bp: G(14, 13, 7), pb: G(14, 13, 7), by: G(15, 15, 8), yb: G(14, 13, 7), pk: G(15, 15, 8), kp: G(14, 13, 7) };      // interchange discount on one EMV card, by the direction of the change
const mrtAdj = (() => {      // Blue: Tha Phra (0) joins Charan 13 (1), Itsaraphap (31) and Bang Phai (32): the line is a loop plus a western tail
  const n = MRT_BL.length, g = Array.from({ length: n }, () => []), ln = (a, b) => { g[a].push(b); g[b].push(a); };
  for (let i = 0; i < 31; i++) ln(i, i + 1);
  ln(31, 0); ln(0, 32);
  for (let i = 32; i < n - 1; i++) ln(i, i + 1);
  return g;
})();
function mrtHops(a, b) {     // fewest stations between two Blue stations (breadth-first over the loop)
  if (a === b) return 0;
  const d = new Array(MRT_BL.length).fill(-1); d[a] = 0; const q = [a];
  while (q.length) { const x = q.shift(); for (const y of mrtAdj[x]) if (d[y] < 0) { d[y] = d[x] + 1; if (y === b) return d[y]; q.push(y); } }
  return 0;
}
let fareForceGen = false;   // "no discount card today": the next fare is worked out at the regular price
const userFareType = sys => { const pr = settings.profile || {}, t = (pr.fareTypes && pr.fareTypes[sys]) || pr.fareType; return t === 'student' || t === 'senior' ? t : 'general'; };   // one passenger type per system (older saves had a single one)
const fareType = sys => fareForceGen ? 'general' : userFareType(sys);
const fareSysOf = i => i >= ARL0 ? 'arl' : i >= 106 ? 'bts' : 'mrt';
const mrtPay = (base, ty, ln) => ty === 'student' ? ((ln === 'b' || ln === 'p') ? Math.floor((base * 9 + 5) / 10) : base) : ty === 'senior' ? Math.ceil(base / 2) : base;   // senior 50% off; student 10% off on Blue and Purple only (Yellow and Pink have none), to the nearest baht
const mrtLines = i => i >= 106 ? {} : i < 38 ? (i === 9 ? { b: i, p: 15 } : i === 14 ? { b: i, y: 0 } : { b: i }) : i < 53 ? (i === 48 ? { p: i - 38, k: 0 } : { p: i - 38 }) : i < 84 ? { k: i - 52 } : { y: i - 83 };   // station → its position on each line it is on
const MRT_MAT = { p: MRT_PP_FARE, y: MRT_YL_FARE, k: MRT_PK_FARE };
function mrtLeg(line, a, b) {
  if (line === 'b') { const hops = mrtHops(a, b); return { line, hops, base: MRT_FARE[Math.min(hops, 12)] || 0 }; }
  return { line, hops: Math.abs(a - b), base: a === b ? 0 : MRT_MAT[line][Math.max(a, b)][Math.min(a, b)] };
}
function mrtFare(a, b) {
  if (a >= ARL0 || b >= ARL0) {
    const th = curLang() === 'th';
    if (!(a >= ARL0 && b >= ARL0)) return { hops: 0, base: 0, fare: 0, type: fareType('arl'), approx: false, detail: th ? 'แอร์พอร์ตลิงก์คิดค่าโดยสารแยกจากรถไฟฟ้าสายอื่น' : 'Airport Rail Link is charged separately from the other lines', note: th ? 'เลือกสองสถานีของแอร์พอร์ตลิงก์' : 'Pick two Airport Rail Link stations.' };
    const h = Math.abs(a - b), base = 15 + 5 * (h - 1), ty = fareType('arl');
    const fare = ty === 'student' ? Math.round(base * 0.8) : ty === 'senior' ? Math.ceil(base / 2) : base;      // student 20% off, senior 50% off (ARL fare table)
    const tl = ty === 'student' ? (th ? 'นักเรียน/นักศึกษา' : 'Student') : ty === 'senior' ? (th ? 'ผู้สูงอายุ' : 'Senior') : (th ? 'บุคคลทั่วไป' : 'General');
    const approx = ty === 'senior' && base % 10 !== 0;      // half of 15/25/35/45 is not a whole baht: the rounding is a guess
    return { hops: h, base, fare, type: ty, approx, detail: (th ? h + ' สถานี · แอร์พอร์ตลิงก์ · ' : h + (h === 1 ? ' station' : ' stations') + ' · Airport Rail Link · ') + tl, note: (approx ? (th ? 'ผู้สูงอายุลด 50% ปัดเศษเป็นค่าประมาณ · ' : 'Senior 50% off; the rounding is estimated · ') : '') + (th ? 'นักเรียนลด 20% ผู้สูงอายุลด 50% จากราคาทั่วไป' : 'Students 20% off, seniors 50% off the standard fare.') };
  }
  if (a >= 106 && b >= 106) return btsFare(a, b);
  if (a >= 106 || b >= 106) { const th = curLang() === 'th'; return { hops: 0, base: 0, fare: 0, type: fareType('mrt'), approx: false, detail: th ? 'BTS กับ MRT คิดค่าโดยสารแยกกัน' : 'BTS and MRT are charged separately', note: th ? 'เลือกสองสถานีในระบบเดียวกัน (MRT หรือ BTS)' : 'Pick two stations in the same system (MRT or BTS).' }; }
  const A = mrtLines(a), B = mrtLines(b), ty = fareType('mrt'), th = curLang() === 'th', CH = l => MRT_CHAIN.indexOf(l);
  let best = null;
  for (const la in A) for (const lb in B) { const d = Math.abs(CH(la) - CH(lb)); if (!best || d < best.d) best = { la, lb, d }; }
  const dir = CH(best.lb) >= CH(best.la) ? 1 : -1, lines = [];
  for (let c = CH(best.la); ; c += dir) { lines.push(MRT_CHAIN[c]); if (c === CH(best.lb)) break; }
  const ic = (l1, l2, ln) => MRT_IC[Math.min(CH(l1), CH(l2))][ln];
  const legs = [];
  let disc = 0, discGen = 0;
  lines.forEach((ln, k) => {
    legs.push(mrtLeg(ln, k === 0 ? A[ln] : ic(lines[k - 1], ln, ln), k === lines.length - 1 ? B[ln] : ic(ln, lines[k + 1], ln)));
    if (k > 0) { const d = MRT_DISC[lines[k - 1] + ln]; disc += d[ty]; discGen += d.general; }
  });
  const base = legs.reduce((s, l) => s + l.base, 0) - discGen;        // general total
  const fare = legs.reduce((s, l) => s + mrtPay(l.base, ty, l.line), 0) - disc;
  const NAMES = { b: ['สายสีน้ำเงิน', 'Blue Line'], p: ['สายสีม่วง', 'Purple Line'], y: ['สายสีเหลือง', 'Yellow Line'], k: ['สายสีชมพู', 'Pink Line'] };
  const ln = l => NAMES[l][th ? 0 : 1];
  const tl = ty === 'student' ? (th ? 'นักเรียน/นักศึกษา' : 'Student') : ty === 'senior' ? (th ? 'ผู้สูงอายุ' : 'Senior') : (th ? 'บุคคลทั่วไป' : 'General');
  const st = n => th ? n + ' สถานี' : n + (n === 1 ? ' station' : ' stations');
  const detail = legs.length === 1
    ? st(legs[0].hops) + ' · ' + ln(legs[0].line) + ' · ' + tl
    : legs.map(l => ln(l.line) + ' ' + mrtPay(l.base, ty, l.line)).join(' + ') + ' − ' + (th ? 'ส่วนลดเปลี่ยนสาย ' : 'interchange discount ') + disc + ' · ' + tl;
  const note = legs.length === 1 ? (th ? 'เปลี่ยนประเภทผู้โดยสารได้ในตั้งค่า' : 'Change the passenger type in Settings.')
    : (th ? 'ส่วนลดเปลี่ยนสายใช้เมื่อแตะบัตร EMV ใบเดียวกันทุกสาย' : 'The interchange discount applies when you tap the same EMV card on every line.');
  return { hops: legs.reduce((s, l) => s + l.hops, 0), base, fare, type: ty, approx: false, detail, note };
}

/* ---- BTS Sukhumvit + Silom: core fare by stations (17–47), extensions N9–N24 · E10–E23 · S9–S12 by the extension table, combined trips capped ---- */
const BTS_SK = [['คูคต','Khu Khot'],['แยก คปอ.','Yaek Kor Por Aor'],['พิพิธภัณฑ์กองทัพอากาศ','Royal Thai Air Force Museum'],['โรงพยาบาลภูมิพลอดุลยเดช','Bhumibol Adulyadej Hospital'],['สะพานใหม่','Saphan Mai'],['สายหยุด','Sai Yut'],['พหลโยธิน 59','Phahon Yothin 59'],['วัดพระศรีมหาธาตุ','Wat Phra Sri Mahathat'],['กรมทหารราบที่ 11','11th Infantry Regiment'],['บางบัว','Bang Bua'],['กรมป่าไม้','Royal Forest Department'],['มหาวิทยาลัยเกษตรศาสตร์','Kasetsart University'],['เสนานิคม','Sena Nikhom'],['รัชโยธิน','Ratchayothin'],['พหลโยธิน 24','Phahon Yothin 24'],['ห้าแยกลาดพร้าว','Ha Yaek Lat Phrao'],['หมอชิต','Mo Chit'],['สะพานควาย','Saphan Khwai'],['อารีย์','Ari'],['สนามเป้า','Sanam Pao'],['อนุสาวรีย์ชัยสมรภูมิ','Victory Monument'],['พญาไท','Phaya Thai'],['ราชเทวี','Ratchathewi'],['สยาม','Siam'],['ชิดลม','Chit Lom'],['เพลินจิต','Phloen Chit'],['นานา','Nana'],['อโศก','Asok'],['พร้อมพงษ์','Phrom Phong'],['ทองหล่อ','Thong Lo'],['เอกมัย','Ekkamai'],['พระโขนง','Phra Khanong'],['อ่อนนุช','On Nut'],['บางจาก','Bang Chak'],['ปุณณวิถี','Punnawithi'],['อุดมสุข','Udom Suk'],['บางนา','Bang Na'],['แบริ่ง','Bearing'],['สำโรง','Samrong'],['ปู่เจ้า','Pu Chao'],['ช้างเอราวัณ','Chang Erawan'],['โรงเรียนนายเรือ','Royal Thai Naval Academy'],['ปากน้ำ','Pak Nam'],['ศรีนครินทร์','Srinagarindra'],['แพรกษา','Phraek Sa'],['สายลวด','Sai Luat'],['เคหะฯ','Kheha']];      // north to south: N24…N9, N8, N7, N5…N1, CEN (Siam), E1…E23 (47 stations; N6 was never built)
const BTS_SL = [['สนามกีฬาแห่งชาติ','National Stadium'],['ราชดำริ','Ratchadamri'],['ศาลาแดง','Sala Daeng'],['ช่องนนทรี','Chong Nonsi'],['เซนต์หลุยส์','Saint Louis'],['สุรศักดิ์','Surasak'],['สะพานตากสิน','Saphan Taksin'],['กรุงธนบุรี','Krung Thon Buri'],['วงเวียนใหญ่','Wongwian Yai'],['โพธิ์นิมิตร','Pho Nimit'],['ตลาดพลู','Talat Phlu'],['วุฒากาศ','Wutthakat'],['บางหว้า','Bang Wa']];      // Silom: W1, S1…S12 (Siam is the junction)
const BTS0 = 106, BTS_N = BTS_SK.length;      // station numbers 106-152 Sukhumvit · 153-165 Silom
const BTS_CORE = [0, 17, 25, 28, 32, 35, 40, 43, 47];      // core section (N8–E9, W1–S8), general, by stations travelled (8 or more = 47)
const BTS_EXT = [0, 17, 19, 22, 24, 27, 29, 32, 34, 37, 39, 42, 44, 45];      // extension, general, by stations beyond the core (13 or more = 45)
const BTS_CAP = { general: 65, student: 60, senior: 33 };      // combined core + extension fares never exceed this
const btsCoord = i => { const j = i - BTS0; return j < BTS_N ? { s: 0, p: j } : { s: 1, p: j === BTS_N ? 0 : j - BTS_N + 1 }; };      // Silom: W1 = 0, Siam = 1, S1 = 2 … S12 = 13
function btsHops(a, b) {
  const A = btsCoord(a), B = btsCoord(b);
  if (A.s === B.s) return Math.abs(A.p - B.p);
  return A.s === 0 ? Math.abs(A.p - 23) + Math.abs(1 - B.p) : Math.abs(B.p - 23) + Math.abs(1 - A.p);
}
function btsZone(i) {      // core station, or an extension station with its distance from the core boundary (N8 · E9 · S8)
  const c = btsCoord(i);
  if (c.s === 0) return c.p < 16 ? { core: false, br: 'n', h: 16 - c.p, entry: BTS0 + 16 } : c.p > 32 ? { core: false, br: 'e', h: c.p - 32, entry: BTS0 + 32 } : { core: true, entry: i };
  return c.p > 9 ? { core: false, br: 's', h: c.p - 9, entry: BTS0 + BTS_N + 8 } : { core: true, entry: i };
}
const BTS_NC = ['N24','N23','N22','N21','N20','N19','N18','N17','N16','N15','N14','N13','N12','N11','N10','N9','N8','N7','N5','N4','N3','N2','N1','CEN'];
const btsCode = i => i >= BTS_G0 ? 'G' + (i - BTS_G0 + 1) : (() => { const c = btsCoord(i); return c.s === 0 ? (c.p < 24 ? BTS_NC[c.p] : 'E' + (c.p - 23)) : (c.p === 0 ? 'W1' : 'S' + (c.p - 1)); })();
const BTS_GD = [['กรุงธนบุรี (สายสีทอง)','Krung Thon Buri (Gold)'],['เจริญนคร','Charoen Nakhon'],['คลองสาน','Khlong San']];      // Gold Line phase 1, G1-G3: 17 baht flat (9 for seniors), its own fare
const BTS_G0 = BTS0 + BTS_N + 13;      // station numbers 166-168
const ARL_ST = [['พญาไท','Phaya Thai'],['ราชปรารภ','Ratchaprarop'],['มักกะสัน','Makkasan'],['รามคำแหง','Ramkhamhaeng'],['หัวหมาก','Hua Mak'],['บ้านทับช้าง','Ban Thap Chang'],['ลาดกระบัง','Lat Krabang'],['สุวรรณภูมิ','Suvarnabhumi']];      // Airport Rail Link, A8 → A1: 15 baht for 1 station, then +5 per station (45 at most)
const ARL0 = BTS_G0 + 3;      // station numbers 169-176
MRT_ALL = MRT_ALL.concat(BTS_SK, BTS_SL, BTS_GD, ARL_ST);
function btsFare(a, b) {
  const ga = a >= BTS_G0, gb = b >= BTS_G0, th0 = curLang() === 'th';
  if (ga || gb) {
    if (!(ga && gb)) return { hops: 0, base: 0, fare: 0, type: fareType('bts'), approx: false, detail: th0 ? 'สายสีทองคิดค่าโดยสารแยกจาก BTS สายอื่น' : 'The Gold Line is charged separately from the other BTS lines', note: th0 ? 'เลือกสถานีสายสีทองทั้งสองฝั่ง หรือสายสุขุมวิท/สีลมทั้งสองฝั่ง' : 'Pick two Gold Line stations, or two Sukhumvit/Silom stations.' };
    const ty = fareType('bts'), fare = ty === 'senior' ? 9 : 17, tl = ty === 'student' ? (th0 ? 'นักเรียน/นักศึกษา' : 'Student') : ty === 'senior' ? (th0 ? 'ผู้สูงอายุ' : 'Senior') : (th0 ? 'บุคคลทั่วไป' : 'General');
    return { hops: Math.abs(a - b), base: 17, fare, type: ty, approx: false, detail: (th0 ? 'สายสีทอง 17 บาทตลอดสาย · ' : 'Gold Line flat fare · ') + tl, note: th0 ? 'ผู้สูงอายุ 60 ปีขึ้นไปและทหารผ่านศึก 9 บาท ไม่มีส่วนลดนักเรียน (ราคามีผล 1 ม.ค. 2569)' : 'Seniors 60+ and veterans pay 9; no student discount (fare effective 1 Jan 2569).' };
  }
  const ty = fareType('bts'), th = curLang() === 'th', za = btsZone(a), zb = btsZone(b), parts = [];
  const ext = h => ({ k: 'ext', hops: h, base: BTS_EXT[Math.min(h, 13)] });
  if (!za.core && !zb.core && za.br === zb.br) parts.push(ext(Math.abs(za.h - zb.h)));      // both on the same extension: the extension table alone
  else {
    if (!za.core) parts.push(ext(za.h));
    if (!zb.core) parts.push(ext(zb.h));
    if (za.entry !== zb.entry) {
      const h = btsHops(za.entry, zb.entry), sp = [BTS0 + BTS_N + 6, BTS0 + BTS_N + 8].every(x => x === za.entry || x === zb.entry);      // Saphan Taksin ↔ Wongwian Yai is 17 in the gazette table
      parts.unshift({ k: 'core', hops: h, base: sp ? 17 : BTS_CORE[Math.min(h, 8)] });
    }
  }
  const pay = x => ty === 'student' ? Math.ceil(x * 0.7) : ty === 'senior' ? Math.ceil(x / 2) : x;      // 70% / 50% of the general fare (matches the extension table)
  const sum = ty === 'general' ? parts.reduce((s, x) => s + x.base, 0) : parts.reduce((s, x) => s + pay(x.base), 0);
  const gen = Math.min(parts.reduce((s, x) => s + x.base, 0), BTS_CAP.general);
  const cap = BTS_CAP[ty], fare = Math.min(sum, cap), capped = sum > cap;
  const hasCore = parts.some(x => x.k === 'core');
  const tl = ty === 'student' ? (th ? 'นักเรียน/นักศึกษา' : 'Student') : ty === 'senior' ? (th ? 'ผู้สูงอายุ' : 'Senior') : (th ? 'บุคคลทั่วไป' : 'General');
  const hops = parts.reduce((s, x) => s + x.hops, 0), st = n => th ? n + ' สถานี' : n + (n === 1 ? ' station' : ' stations');
  const nm = { core: th ? 'ช่วงหลัก' : 'Core', ext: th ? 'ต่อขยาย' : 'Extension' };
  const detail = st(hops) + ' · ' + (parts.length > 1 ? parts.map(x => nm[x.k] + ' ' + pay(x.base)).join(' + ') + (capped ? ' → ' + cap : '') : 'BTS') + ' · ' + tl;
  const approx = ty !== 'general' && hasCore;
  const note = (approx ? (th ? 'ส่วนลดช่วงหลักของนักเรียน/ผู้สูงอายุเป็นค่าประมาณ (ส่วนต่อขยายตามตารางจริง) · ' : 'Student/senior discounts on the core section are estimated (extensions follow the table) · ') : '')
    + (th ? 'ตารางนี้อาจเปลี่ยนตั้งแต่ 1 ม.ค. 2570 (ค่าโดยสารร่วม)' : 'These fares may change from 1 Jan 2027 (unified fare).');
  return { hops, base: gen, fare, type: ty, approx, detail, note };
}
const PKC = ['PK02','PK03','PK04','PK05','PK06','PK07','PK08','PK09','PK10','MT01','MT02'].concat(Array.from({ length: 20 }, (_, k) => 'PK' + (k + 11)));
const fareCode = i => i >= ARL0 ? 'A' + (8 - (i - ARL0)) : i >= 106 ? btsCode(i) : i === 9 ? 'BL10 · PP16' : i === 14 ? 'BL15 · YL01' : i === 48 ? 'PP11 · PK01' : i < 38 ? 'BL' + String(i + 1).padStart(2, '0') : i < 53 ? 'PP' + String(i - 37).padStart(2, '0') : i < 84 ? PKC[i - 53] : 'YL' + String(i - 82).padStart(2, '0');
const fareStations = () => MRT_ALL.map((s, i) => ({ i, th: s[0], en: s[1], code: fareCode(i), ln: i >= ARL0 ? 'a' : i >= 166 ? 'g' : i >= 106 ? (i === 129 ? 'ul' : i < 153 ? 'u' : 'l') : Object.keys(mrtLines(i)).join('') }));

window.__chrome = {
  entry: entryAction,
  screen: screenAction,
  alertResult(token, id) { const r = alertWaiters[token]; delete alertWaiters[token]; if (r) r(id); },
  act(name) {
    if (name === 'recent') ui.page === 'recent' ? goBack() : showPage('recent');
    else if (name === 'back') goBack();
    else if (name === 'settings') $('#settingsBtn').click();
    else if (name === 'sheet') sheetAction();
    else if (name === 'goal-edit') { if (ui.page === 'goal') openGoalForm(ui.goal); }
    else if (name === 'goal-delete') { if (ui.page === 'goal') deleteGoal(ui.goal); }
    else if (name === 'sync') $('#syncBtn').click();
    else if (name === 'unlock') unlock();
    else if (TITLES[name] && name !== 'recent') showPage(name);
  },
  photo(dataUrl) {
    if (gf && /^data:image\//.test(String(dataUrl))) { gf.photo = String(dataUrl); pushChrome(); return; }
    if (/^data:image\//.test(String(dataUrl))) { setProfile({ photo: String(dataUrl) }); toast('✓ Photo updated'); pushChrome(); } },
  imported(name, text) { importData(name, text); },
  qr(amount) {       // called by the native QR sheet: payload for the saved PromptPay number (+ optional amount)
    const pr = settings.profile || {};
    return { p: ppPayload(pr.pp, String(amount || '').replace(/[^\d.]/g, '')), name: profileName() || '', id: String(pr.pp || ''), acc: ppAccount() };
  },
  fareInfo() {       // the native fare sheet asks for the station list, the saved stations and the passenger type
    const last = LS.get('fareLast', {});
    const n = MRT_ALL.length, ok = v => Number.isInteger(v) && v >= 0 && v < n;
    const th = curLang() === 'th', cat = String(ui.category || ''), isB = /BTS/i.test(cat), isM = /MRT/i.test(cat), isA = /ARL|Airport|แอร์พอร์ต/i.test(cat), sys = isA && !isB && !isM ? 'arl' : isB && !isM ? 'bts' : isM && !isB ? 'mrt' : 'both';
    const rec = LS.get('fareRecent', []).filter(v => Number.isInteger(v) && v >= 0 && v < n);
    return { st: fareStations(), recent: rec, from: ok(last.a) ? last.a : -1, to: ok(last.b) ? last.b : -1, type: userFareType(sys === 'arl' ? 'arl' : sys === 'bts' ? 'bts' : 'mrt'), types: { mrt: userFareType('mrt'), bts: userFareType('bts'), arl: userFareType('arl') }, sys, title: sys === 'arl' ? (th ? 'ค่าโดยสารแอร์พอร์ตลิงก์' : 'Airport Rail Link fares') : sys === 'bts' ? (th ? 'ค่าโดยสาร BTS' : 'BTS fares') : sys === 'mrt' ? (th ? 'ค่าโดยสาร MRT' : 'MRT fares') : (th ? 'ค่าโดยสาร MRT · BTS' : 'MRT · BTS fares'), asof: sys === 'arl' ? (th ? 'ตารางค่าโดยสารแอร์พอร์ตลิงก์ 15–45 บาท' : 'Airport Rail Link fares, 15–45 baht') : sys === 'bts' ? (th ? 'ตารางค่าโดยสารจาก BTS (มีผล 1 พ.ย. 2568)' : 'BTS fare tables (effective 1 Nov 2568)') : sys === 'mrt' ? (th ? 'ตารางค่าโดยสารจาก รฟม. (สายสีน้ำเงินมีผล 3 ก.ค. 2569)' : 'MRTA fare tables (Blue Line effective 3 Jul 2569)') : (th ? 'ตารางค่าโดยสารจาก รฟม. และ BTS' : 'Fare tables from MRTA and BTS') };
  },
  fare(a, b, regular) { a = Number(a); b = Number(b); const n = MRT_ALL.length; if (!(a >= 0 && a < n && b >= 0 && b < n) || a === b) return { hops: 0, fare: 0, base: 0, type: userFareType(fareSysOf(a)) }; fareForceGen = !!regular; try { return mrtFare(a, b); } finally { fareForceGen = false; } },
  fareUse(a, b, regular) {    // fill the amount and note of the travel entry with the worked-out fare
    a = Number(a); b = Number(b); const n = MRT_ALL.length;
    if (!(a >= 0 && a < n && b >= 0 && b < n) || a === b) return false;
    LS.set('fareLast', { a, b });
    LS.set('fareRecent', [b, a].concat(LS.get('fareRecent', []).filter(v => v !== a && v !== b)).slice(0, 6));
    fareForceGen = !!regular; let r; try { r = mrtFare(a, b); } finally { fareForceGen = false; }
    const th = curLang() === 'th', nm = i => MRT_ALL[i][th ? 0 : 1];
    entryFill = String(r.fare); entryNote = (a >= ARL0 ? 'ARL ' : a >= 106 ? 'BTS ' : 'MRT ') + nm(a) + ' → ' + nm(b);
    $('#amount').value = entryFill; $('#note').value = entryNote; sizeAmount();
    entryClear++; renderEntry();
    return true;
  },
  openPay() { ui.viaProfile = false; openSettings('pay'); },
  qrReceive(amount, note) {      // the person confirmed the money arrived: record it as income in the chosen account
    const amt = parseAmount(String(amount || '')), acc = ppAccount();
    if (!(amt > 0)) return false;
    if (!acc) { toast('Add an account in Settings first'); return false; }
    const t = { id: uid(), date: todayStr(), type: 'income', amount: amt, method: 'account', account: acc, category: NONE, sub: '', note: String(note || '').trim().slice(0, 120) || 'PromptPay', travel: 0, createdAt: new Date().toISOString() };
    tx.push(t); queue.push({ op: 'add', tx: t }); saveTx(); saveQueue();
    toast('✓ Saved ' + baht(amt)); sync(); render();
    return true;
  },
  slip(lines, thai) { try { applySlip(Array.isArray(lines) ? lines : [], thai); } catch (e) { toast("Couldn't read this slip"); } },
  googleResult(token, err) { googleResult(token, err); },
  auth(kind, v) {
    const o = (v && typeof v === 'object') ? v : {};
    if (kind === 'step') { acct.step = ['welcome', 'in', 'up'].includes(v) ? v : 'welcome'; acct.msg = ''; acct.bad = false; pushChrome(); }
    else if (kind === 'submit') { acct.email = String(o.email || ''); acct.pass = String(o.pass || ''); acct.mode = acct.step === 'up' ? 'up' : 'in'; acctSubmit(); }
    else if (kind === 'google') acctGoogle();
    else if (kind === 'forgot') { acct.email = String(o.email || acct.email); acctForgot(); }
  },
  ready() { avatarSent = null; pushChrome(); }
};

/* ================= navigation / render ================= */
const TITLES = { entry: 'Lemoney', subs: 'Bills', recent: 'Recent', summary: 'Summary', balance: 'Balance', debts: 'Debts', person: 'Person', settings: 'Settings', profile: 'Profile', goal: 'Goal' };
const SUBPAGE = { recent: 1, settings: 1, person: 1, profile: 1, goal: 1 };   // full pages without the tab bar, with a back chevron
function showPage(name) {
  const prevPage = ui.page;
  if (name !== 'settings' && name !== 'profile') ui.viaProfile = false;
  if (SUBPAGE[name] && !SUBPAGE[ui.page]) ui.backTo = ui.page || 'entry';
  ui.page = name;
  document.body.classList.toggle('on-recent', name === 'recent');
  document.body.classList.toggle('on-settings', name === 'settings');
  document.body.dataset.page = name;
  $('#backBtn').hidden = !SUBPAGE[name];
  gatePage(name);
  Object.keys(TITLES).forEach(p => { $('#page-' + p).hidden = p !== name; });
  $('#pageTitle').textContent = TITLES[name];
  $$('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.page === name));
  $('#recentBtn').classList.toggle('active', name === 'recent');
  if (name !== 'balance') ui.balEdit = false;
  if (name !== 'summary') ui.budEdit = false;
  if (prevPage !== name) {
    const dir = SUBPAGE[name] && !SUBPAGE[prevPage] ? 'in-fwd' : (!SUBPAGE[name] && SUBPAGE[prevPage] ? 'in-back' : 'in-fade');
    const el = $('#page-' + name);
    el.classList.remove('in-fwd', 'in-back', 'in-fade');
    void el.offsetWidth;
    el.classList.add(dir);
    setTimeout(() => el.classList.remove(dir), 450);
  }
  window.scrollTo(0, 0);
  { const hd = document.querySelector('.top'); if (hd) { hd.style.opacity = ''; hd.style.filter = ''; } }
  render();
}
function render() {
  if (ui.page === 'entry') renderEntry();
  else if (ui.page === 'recent') renderRecent();
  else if (ui.page === 'subs') renderSubs();
  else if (ui.page === 'balance') renderBalance();
  else if (ui.page === 'debts') renderDebtsWeb();
  else if (ui.page === 'goal') { if (!goalById(ui.goal)) { showPage('summary'); return; } }
  else if (ui.page === 'person') { if (!peopleStat().some(x => x.key === ui.person)) { showPage('debts'); return; } }
  else if (ui.page === 'settings') { /* static form, filled by openSettings */ }
  else renderSummary();
  renderDue();
  if (!hasBackend()) setSync('unset');
  pushChrome();
}

/* ================= events ================= */
$('#modeSeg').addEventListener('click', e => {
  const b = e.target.closest('button[data-mode]'); if (!b) return;
  ui.mode = b.dataset.mode; ui.category = ''; renderEntry();
});
$('#methodSeg').addEventListener('click', e => {
  const b = e.target.closest('button[data-method]'); if (!b) return;
  ui.method = b.dataset.method; renderEntry();
});
$('#transferGroup').addEventListener('click', e => {
  const f = e.target.closest('[data-from]'), t = e.target.closest('[data-to]');
  if (f) { ui.from = f.dataset.from; if (ui.to === ui.from) ui.to = ''; renderEntry(); }
  if (t) { ui.to = t.dataset.to; if (ui.from === ui.to) ui.from = ''; renderEntry(); }
});
$('#swapBtn').addEventListener('click', () => { [ui.from, ui.to] = [ui.to, ui.from]; renderEntry(); });
$('#accountRow').addEventListener('click', e => {
  const b = e.target.closest('button[data-acc]'); if (!b) return;
  ui.account = parseItem(settings.accounts[Number(b.dataset.acc)]).name; renderEntry();
});
$('#catChips').addEventListener('click', e => {
  const b = e.target.closest('button[data-cat]'); if (!b) return;
  const name = parseItem(listFor(ui.mode)[Number(b.dataset.cat)]).name;
  ui.category = ui.category === name ? '' : name;
  renderEntry();
});
$('#amount').addEventListener('input', e => {
  const v = e.target.value.replace(/[^\d.,]/g, '');
  if (v !== e.target.value) e.target.value = v;
  sizeAmount();
});
$('#amount').addEventListener('keydown', e => { if (e.key === 'Enter') e.target.blur(); });
$('#note').addEventListener('keydown', e => { if (e.key === 'Enter') e.target.blur(); });
$('#date').addEventListener('change', e => { ui.date = e.target.value || todayStr(); });
$('#saveBtn').addEventListener('click', addEntry);

document.addEventListener('click', e => {
  const d = e.target.closest('[data-del]');
  if (d) { removeTx(d.dataset.del); return; }
  const it = e.target.closest('[data-edit]');
  if (it) { openEdit(it.dataset.edit); return; }
  const t = e.target.closest('[data-tip]');
  if (t) {
    const card = t.closest('.card');
    const tip = card && card.querySelector('.tip');
    if (tip) tip.textContent = t.dataset.tip;
    if (card) $$('.col.sel', card).forEach(x => x.classList.remove('sel'));
    if (t.classList.contains('col')) t.classList.add('sel');
  }
});
$('#detailToggle').addEventListener('click', () => {
  ui.entriesOpen = !ui.entriesOpen; LS.set('entriesOpen', ui.entriesOpen); renderSummary();
});

$$('.tabs button').forEach(b => b.addEventListener('click', () => showPage(b.dataset.page)));
$('#rangeSeg').addEventListener('click', e => {
  const b = e.target.closest('button[data-range]'); if (!b) return;
  ui.range = b.dataset.range; ui.budEdit = false; renderSummary();
});
$('#prevBtn').addEventListener('click', () => { shiftAnchor(-1); renderSummary(); });
$('#nextBtn').addEventListener('click', () => { shiftAnchor(1); renderSummary(); });
$('#periodLabel').addEventListener('click', () => { ui.anchor = new Date(); renderSummary(); });
$('#todayBtn').addEventListener('click', () => { ui.anchor = new Date(); renderSummary(); });

$('#settingsBtn').addEventListener('click', () => openSettings());
$('#setupBtn').addEventListener('click', () => openSettings(true));
$('#testBtn').addEventListener('click', testConn);
$('#resetLists').addEventListener('click', () => { fillLists(DEFAULTS); toast('Defaults loaded — go back to save'); });
$('#listEditors').addEventListener('click', e => {
  const box = e.target.closest('[data-key]'); if (!box) return;
  const key = box.dataset.key;
  const rm = e.target.closest('[data-rm]');
  if (rm) { draft[key].splice(Number(rm.dataset.rm), 1); renderEditor(key); return; }
  const add = e.target.closest('[data-add]');
  if (add) {
    const inp = document.createElement('input');
    inp.className = 'chip chip-input'; inp.type = 'text'; inp.placeholder = 'Name'; inp.enterKeyHint = 'done';
    inp.autocomplete = 'off'; inp.setAttribute('aria-label', 'New item name');
    inp.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); inp.blur(); } });
    inp.addEventListener('blur', () => commitAdd(inp));
    add.replaceWith(inp); inp.focus();
  }
});
const goBack = () => {
  if (ui.page === 'settings' && !ui.leaving) {
    if ((ui.settingsSub === 'tax' || ui.settingsSub === 'pay' || ui.settingsSub === 'help') && ui.directSub) { ui.directSub = false; ui.settingsSub = ''; ui.leaving = true; try { goBack(); } finally { ui.leaving = false; } return; }
    if (ui.settingsSub) { ui.settingsSub = ui.settingsSub === 'taxinc' ? 'tax' : ''; render(); return; }   // back from a Settings sub-page
    saveSettingsForm(); return;   // going back from Settings = save
  }
  if (ui.page === 'settings' && ui.viaProfile) { ui.viaProfile = false; showPage('profile'); return; }
  showPage(ui.backTo && !SUBPAGE[ui.backTo] ? ui.backTo : 'entry');
};
$('#recentBtn').addEventListener('click', () => ui.page === 'recent' ? goBack() : showPage('recent'));
$('#backBtn').addEventListener('click', goBack);
$('#dueBanner').addEventListener('click', () => showPage('subs'));
$('#subAdd').addEventListener('click', () => openSub(''));
$('#subList').addEventListener('click', e => {
  const p = e.target.closest('[data-paid]');
  if (p) { payNow(p.dataset.paid); return; }
  const r = e.target.closest('[data-sub]');
  if (r) openSub(r.dataset.sub);
});
$('#subBody').addEventListener('click', e => {
  if (!sb) return;
  const set = (attr, key, conv) => { const el = e.target.closest('[data-' + attr + ']'); if (!el) return false; sb[key] = conv ? conv(el.dataset[attr]) : el.dataset[attr]; return true; };
  if (e.target.id === 'sbDel') { deleteSub(); return; }
  if (e.target.id === 'sbCal') { downloadIcs(); return; }
  const cat = e.target.closest('[data-scat]');
  if (cat) { sb.cat = sb.cat === cat.dataset.scat ? '' : cat.dataset.scat; renderSubEditor(); return; }
  if (e.target.id === 'sbFillBtn') {
    const v = $('#sbFill').value.replace(/[^\d.,]/g, '');
    if (v) { sb.plan = sb.plan.map(() => v); renderSubEditor(); }
    return;
  }
  if (set('skind', 'kind') || set('scycle', 'cycle') || set('sacc', 'acc') || set('srem', 'remind', Number)) renderSubEditor();
});
$('#subBody').addEventListener('input', e => {
  if (!sb) return;
  if (e.target.id === 'sbName') sb.name = e.target.value;
  else if (e.target.id === 'sbAmt') { const v = e.target.value.replace(/[^\d.,]/g, ''); if (v !== e.target.value) e.target.value = v; sb.amount = v; }
  else if (e.target.id === 'sbDate') sb.next = e.target.value;
  else if (e.target.dataset.plan !== undefined) { const v = e.target.value.replace(/[^\d.,]/g, ''); if (v !== e.target.value) e.target.value = v; sb.plan[Number(e.target.dataset.plan)] = v; }
  updateSubAction();
});
function applyPlanN(nArg) {
  const el = $('#sbN');
  if (!sb || (nArg === undefined && !el)) return false;
  const n = Math.max(1, Math.min(60, parseInt(nArg !== undefined ? nArg : el.value, 10) || 1));
  if (n === sb.plan.length) return false;
  const keep = sb.plan.slice(0, n);
  const fill = keep.length ? keep[keep.length - 1] : '';
  while (keep.length < n) keep.push(fill);
  sb.plan = keep;
  return true;
}
$('#subBody').addEventListener('change', e => { if (sb && e.target.id === 'sbN' && applyPlanN()) renderSubEditor(); });
$('#closeSub').addEventListener('click', subAction);
$('#subBg').addEventListener('click', closeSub);
$('#recentSearch').addEventListener('input', e => { ui.q = e.target.value; ui.recentN = 50; renderRecent(); });
$('#editBody').addEventListener('click', e => {
  if (!ed) return;
  const pick = (attr, key) => { const el = e.target.closest('[data-' + attr + ']'); if (!el) return false; ed[key] = el.dataset[attr]; return true; };
  const cat = e.target.closest('[data-ecat]');
  if (cat) { ed.category = ed.category === cat.dataset.ecat ? '' : cat.dataset.ecat; renderEdit(); return; }
  if (pick('eacc', 'acc') || pick('efrom', 'from') || pick('eto', 'to')) renderEdit();
});
$('#editBody').addEventListener('input', e => {
  if (!ed) return;
  if (e.target.id === 'edAmt') { const v = e.target.value.replace(/[^\d.,]/g, ''); if (v !== e.target.value) e.target.value = v; ed.amount = v; }
  else if (e.target.id === 'edNote') ed.note = e.target.value;
  else if (e.target.id === 'edDate') ed.date = e.target.value;
});
$('#saveEdit').addEventListener('click', saveEdit);
$('#closeEdit').addEventListener('click', closeEdit);
$('#editBg').addEventListener('click', closeEdit);
$('#budEdit').addEventListener('click', () => {
  if (ui.budEdit) { commitBudget(); ui.budEdit = false; ui.budDraft = {}; toast('Budget saved'); }
  else { ui.budEdit = true; ui.budDraft = {}; }
  renderSummary();
});
$('#recentMore').addEventListener('click', () => { ui.recentN += 50; renderRecent(); });
$('#themeSeg').addEventListener('click', e => {
  const b = e.target.closest('button[data-theme]'); if (!b) return;
  cfg.theme = b.dataset.theme; saveCfg(); applyTheme(); markSettingsSegs(); pushChrome();
});
$('#weekSeg').addEventListener('click', e => {
  const b = e.target.closest('button[data-ws]'); if (!b) return;
  cfg.weekStart = Number(b.dataset.ws); saveCfg(); markSettingsSegs();
});
$('#syncBtn').addEventListener('click', () => hasBackend() ? sync(true) : (NATIVE ? (ui.settingsSub = 'account', showPage('settings')) : openSettings(true)));

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    // app left open overnight → reset the date to today
    if (ui.date < todayStr() && ui.page === 'entry' && !$('#amount').value) ui.date = todayStr();
    sync();
  }
});
window.addEventListener('online', () => sync());

/* ================= no pinch / double-tap zoom ================= */
['gesturestart', 'gesturechange', 'gestureend'].forEach(t => document.addEventListener(t, e => e.preventDefault()));
document.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
let lastTouchEnd = 0;
document.addEventListener('touchend', e => {
  const n = Date.now();
  if (n - lastTouchEnd < 300 && !e.target.closest('input, textarea')) e.preventDefault();
  lastTouchEnd = n;
}, { passive: false });

/* ================= sliding glass thumbs ================= */
function syncSegs() {
  $$('.seg, .tabs').forEach(el => {
    if (!el.querySelector(':scope > .thumb')) { const th = document.createElement('span'); th.className = 'thumb'; el.prepend(th); }
    const btns = [...el.children].filter(c => c.tagName === 'BUTTON');
    el.style.setProperty('--n', btns.length);
    const on = btns.findIndex(b => b.classList.contains('on'));
    el.style.setProperty('--i', Math.max(0, on));
    if (el.classList.contains('tabs')) el.classList.toggle('none-on', on < 0);
  });
}
let segRaf;
new MutationObserver(() => { cancelAnimationFrame(segRaf); segRaf = requestAnimationFrame(syncSegs); })
  .observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });

/* ================= boot ================= */
applyTheme();
render();
initNative();
syncSegs();
requestAnimationFrame(() => requestAnimationFrame(() => $$('.seg, .tabs').forEach(el => el.classList.add('ready'))));
sizeAmount();
setSync(hasBackend() ? (queue.length ? 'warn' : 'ok') : 'unset', hasBackend() && queue.length ? pendingText() : undefined);
fbInit();
sync();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
})();

/* ---------- Add page stays put (no scrolling); balance/summary header fades as you scroll (web version) ---------- */
document.addEventListener('touchmove', e => {
  if (document.body.classList.contains('webui') || document.body.classList.contains('native')) return;   // the web app's own screens scroll normally
  if (document.body.dataset.page === 'entry' && !e.target.closest('.sheet, input, textarea')) e.preventDefault();
}, { passive: false });
window.addEventListener('scroll', () => {
  const hd = document.querySelector('.top');
  const pg = document.body.dataset.page;
  if (document.body.classList.contains('webui') || document.body.classList.contains('native') || !hd) return;
  if (pg === 'balance' || pg === 'summary' || pg === 'subs' || pg === 'debts') {
    const y = Math.max(0, window.scrollY);
    hd.style.opacity = String(Math.max(0, 1 - y / 70));
    hd.style.filter = y > 1 ? 'blur(' + Math.min(10, y / 8).toFixed(1) + 'px)' : '';
  } else { hd.style.opacity = ''; hd.style.filter = ''; }
}, { passive: true });

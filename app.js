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
// hide amounts (the eye button): every amount on screen shows as **** until it is switched off; kept on this device only
window.LMHIDE = LS.get('hideAmt', false) === true;
// the Add page (typed or quick add) always shows its amounts; the web's Home sits on that page too (LMWEBHOME), and stays hidden
const hideNow = () => { if (!window.LMHIDE) return false; try { return !(ui.page === 'entry' && !window.LMWEBHOME); } catch (e) { return true; } };
const money = n => hideNow() ? '****' : NF.format(n);
const bahtOf = n => baht(n);
const baht = n => hideNow() ? '฿****' : (n < 0 ? '-' : '') + '฿' + money(Math.abs(n));
window.LMSETHIDE = v => { window.LMHIDE = !!v; LS.set('hideAmt', !!v); try { render(); } catch (e) { /* not ready yet */ } };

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
const F_MONTH_ONLY = mkF({ month: 'long' });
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
  const sf = s.match(/^(sf:[\w.]+(?:@\w+)?)\s+(.+)$/);      // an icon picked in the iPhone app
  if (sf) return { icon: sf[1], name: sf[2].trim() };
  const m = s.match(EMO);
  if (m && m[2]) return { icon: m[1], name: m[2].trim() };
  return { icon: '', name: s };
}

/* ================= constants / defaults ================= */
const TRAVEL = 'Travel';
const TO_CASH = '@cash';        // marks cash as the destination of a transfer (stored in the 'sub' column)
const CASH_KEY = '__cash__';
let setup = LS.get('setupState', null);   // first-run setup for a NEW account (iPhone app): { i: step, acc: [], open: {}, custom: '', pp: '' }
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
let cfg = Object.assign({ url: '', key: '', theme: 'auto', skin: 'lemon', outfit: 'auto', lang: 'auto', weekStart: 1, faceLock: false, notify: false, sumWeek: false, sumMonth: false, haptics: true }, LS.get('cfg', {}));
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
const NO_TR = new Set(['id', 'type', 'vk', 'mode', 'method', 'v', 'page', 'step', 'kind', 'action', 'token', 'style', 'sel', 'theme', 'bg', 'mas', 'hex', 'brand', 'mascot', 'outfit', 'colors', 'accent', 'date', 'from', 'to', 'symbol', 'lang', 'tap', 'del', 'move', 'kbd', 'email', 'url', 'key', 'avatar', 'photo']);
function trDeep(o, k) {
  if (typeof o === 'string') return NO_TR.has(k) ? o : T(o);
  if (Array.isArray(o)) return o.map(x => trDeep(x, k));
  if (o && typeof o === 'object') { const r = {}, raw = o.type === 'field'; for (const kk in o) r[kk] = (raw && kk === 'value') ? o[kk] : trDeep(o[kk], kk); return r; }
  return o;
}
const EG = n => (curLang() === 'th' ? 'เช่น ' : 'e.g. ') + n;   // placeholders like "e.g. 25" have no word for the translator to match
window.T = T; window.curLang = curLang;
// the "how to use" tour is remembered in the account (settings.tourDone), so a new phone or browser does not show it again
window.LMTOUR = {
  done() {
    if (settings.tourDone) return;
    if (fbUser && !settingsPulled) { tourPending = true; return; }   // never upload settings before this run has read the account's copy
    settings = Object.assign({}, settings, { tourDone: true });
    saveSettingsLocal();
    queue = queue.filter(o => o.op !== 'saveSettings');
    queue.push({ op: 'saveSettings', settings });
    saveQueue();
    if (fbUser) sync();
  }
};
// Bills and card statements by date. card: an installment that goes onto a card (not a payment of its own); stmt: a card bill to pay
function dueList() {
  return sortedSubs().map(x => ({ name: x.name, amt: curAmt(x), days: daysUntil(x.next), next: x.next, cat: x.cat || '', card: onCard(x) ? 1 : 0, inc: isInc(x) ? 1 : 0, monthly: isCard(x) ? x.plan[0] : (x.cycle === 'year' ? x.amount / 12 : x.amount) }))
      .concat(cardsList().map(c => ({ c, st: cardStatus(c) })).filter(k => k.st.billed > 0 && k.st.due).map(k => ({ name: k.c.name, amt: k.st.billed, days: k.st.dueIn, next: ymd(k.st.due), cat: '', card: 0, stmt: 1, monthly: 0 })))
      .sort((a, b) => a.next.localeCompare(b.next));
}
/* End-of-cycle forecast and payday countdown (Home and the month summary).
   forecast = spent so far + everyday average × days left after today + bills still due in this cycle.
   The everyday average leaves bills and the Fixed group out; in the first 5 days it is blended with the last cycle's. */
function cycleForecast() {
  const subNames = new Set(subsList().filter(x => !isInc(x)).map(x => String(x.name || '').trim()).filter(Boolean));
  const fixedOf = t => subNames.has(String(t.note || '').trim()) ? (Number(t.amount) || 0)
    : xp([t]).reduce((s, p) => s + ((p.travel ? groupOf(TRAVEL) : groupOf(tn(p.category))) === 'fixed' ? (Number(p.amount) || 0) : 0), 0);
  const today = todayStr(), key = cycKey(today), r = cycRange(key), pr = cycRange(cycShift(key, -1));
  const days = (a, b) => Math.round((parseYmd(b) - parseYmd(a)) / 864e5) + 1;
  let spent = 0, everyday = 0, prevEvery = 0;
  tx.forEach(t => {
    if (t.type !== 'expense') return;
    const a = Number(t.amount) || 0;
    if (t.date >= r.s && t.date <= today) { spent += a; everyday += a - Math.min(a, fixedOf(t)); }
    else if (t.date >= pr.s && t.date <= pr.e) prevEvery += a - Math.min(a, fixedOf(t));
  });
  const elapsed = days(r.s, today), left = days(today, r.e) - 1;   // days after today
  let avg = everyday / elapsed;
  if (elapsed < 5 && prevEvery > 0) avg = (everyday + prevEvery / days(pr.s, pr.e) * (5 - elapsed)) / 5;
  const unpaid = dueList().filter(x => !x.stmt && !x.inc && x.next <= r.e).reduce((s, x) => s + (Number(x.amt) || 0), 0);
  const b = budgets(), budget = b.total > 0 ? b.total + budCarry('__total__', key, b) : 0;
  const forecast = spent + avg * left + unpaid;
  return { key, s: r.s, e: r.e, payday: monthStart() > 1, toNext: days(today, r.e), spent, everyday, avg, unpaid, forecast, budget,
    perDay: budget > 0 ? (budget - spent - unpaid) / (left + 1) : null };
}
window.LMFORECAST = cycleForecast;
// read-only snapshot for the web dashboard widgets (webui.js)
window.LMDATA = () => {
  const mp = maps();
  // fixed costs (bills, subscriptions, the Fixed category group) are kept apart from everyday spending on Home
  const subNames = new Set(subsList().filter(x => !isInc(x)).map(x => String(x.name || '').trim()).filter(Boolean));
  const fixedOf = t => t.type !== 'expense' ? 0 : subNames.has(String(t.note || '').trim()) ? (Number(t.amount) || 0)
    : xp([t]).reduce((s, p) => s + ((p.travel ? groupOf(TRAVEL) : groupOf(tn(p.category))) === 'fixed' ? (Number(p.amount) || 0) : 0), 0);
  const fixedPlan = subsList().filter(x => !isInc(x)).reduce((s, x) => s + (Number(isCard(x) ? x.plan[0] : (x.cycle === 'year' ? x.amount / 12 : x.amount)) || 0), 0);
  return {
    bal: topBalances().map(r => ({ name: r.name, bal: r.bal })), hideTot: hideTot(),
    tx: tx.map(t => ({ id: t.id, date: t.date, type: t.type, amount: t.amount, category: t.category, note: t.note, method: t.method, account: t.account,
      travel: t.travel ? 1 : 0, fx: fixedOf(t), bill: t.type === 'expense' && subNames.has(String(t.note || '').trim()) ? 1 : 0, createdAt: t.createdAt || '', title: T(itemInfo(t, mp).title), tint: itemInfo(t, mp).tint, img: itemInfo(t, mp).img, icon: itemInfo(t, mp).icon })),
    dm: debtMoves().map(t => Object.assign({}, t, { method: t.cash ? 'cash' : 'account', note: '', account: t.account || dmNoAcct(curLang()), icon: 'sf:person.2.fill@3', tint: '' })),   // debts paid back, for the Today list only
    subs: dueList(), fixedPlan,
    people: peopleStat().map(p => ({ name: p.name, bal: p.bal })),
    tourDone: !!settings.tourDone, setupDone: !!settings.setupDone, missions: missionsData(),
    budget: budgets().total, weekBudget: budgets().week, name: profileName() || '', today: todayStr(), weekStart: Number(cfg.weekStart) === 0 ? 0 : 1,
    baht, money
  };
};
const unT = v => (typeof v === 'string' && REV[v] !== undefined) ? REV[v] : v;
let settings = Object.assign({}, DEFAULTS, LS.get('settings', {}));
let tx = LS.get('tx', []);
let queue = LS.get('queue', []);
let inflight = null;

const ui = {
  page: 'entry',
  mode: 'expense',            // expense | income | travel
  smart: LS.get('entrySmart', false), qkOv: {}, qkRc: {},   // the Add page in "Type it" mode, and categories picked by hand for typed names
  cur: LS.get('entryCur', ''), // a foreign currency the amount is typed in ('' = baht); kept for the whole trip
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
  recentN: 50, q: '', f: { range: 'all', type: '', cat: '', acc: '', amt: '', tag: '', quick: '' }, billTab: 'all', cmpMode: 'same', topMode: 'total', budEdit: false, budDraft: {}, settingsSub: '',
  balEdit: false,
  accOpen: false, catOpen: false,   // Add page: show every account / category, or only the starred ones
  debtView: 'person',   // Debts tab: By person | By item
  sumView: 'balance'   // the merged Summary tab: Balance | Summary (opens on Balance)
};

const saveCfg = () => { LS.set('cfg', cfg); prefsToAccount(); };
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
const COLORS = { light: '#F6F3EC', dark: '#141416' };   // browser bar colours, the same as the page background
const SKINS = { lemon: '#f5c518', mint: '#4fd1a1', peach: '#ff9a73', sky: '#62aefc', lavender: '#a58bff' };   // swatch colours for the picker
// one look only (light): there is no dark mode any more, whatever an old setting or the device says
function applyTheme() {
  const r = document.documentElement;
  cfg.theme = 'light';
  r.setAttribute('data-theme', 'light');
  if (SKINS[cfg.skin] && cfg.skin !== 'lemon') r.setAttribute('data-skin', cfg.skin); else r.removeAttribute('data-skin');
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
  if (/^✓|^(Saved|Deleted|Synced|Signed|Recorded|Uploaded|Restored|Settings saved|Budget set|Welcome back|All synced|Got it|All settled|Marked|Slip read|Reset|Defaults)/i.test(m)) return 'ok';
  if (/couldn't|can't|didn't|isn't a|unavailable|error|failed|wrong/i.test(m)) return 'err';
  return 'warn';
}
let undoAct = null, undoT = 0;
function toast(msg, undo, mas) {
  const kind = toastKind(msg);
  let mascot = NATIVE && mas ? mas : '';
  if (NATIVE && !mascot && /^✓ Saved/.test(msg)) { const n = (Number(LS.get('lm.saveN', 0)) || 0) + 1; LS.set('lm.saveN', n); if (n % 5 === 0) mascot = 'sparkle'; }   // the lemon celebrates every 5th saved entry, not every one
  msg = T(msg);
  if (NATIVE && typeof undo === 'function' && !mascot) mascot = 'wonder';   // something was removed: the lemon looks a little concerned (Undo is right there)
  clearTimeout(undoT); undoAct = typeof undo === 'function' ? undo : null;
  if (undoAct) undoT = setTimeout(() => { undoAct = null; }, 6500);   // the toast is gone by then: no late undo
  const nh = NATIVE && chromeH();
  if (nh) { nh.postMessage(Object.assign(undoAct ? { toast: String(msg), kind, undo: T('Undo') } : { toast: String(msg), kind }, mascot ? { mascot } : {})); return; }   // in the iPhone app every toast is native
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2000);
}

/* ================= category icons =================
   The iPhone app draws SF Symbols on a pastel tile. The stored lists keep the emoji they always had ("🍜 Food"), so the Google Sheet,
   Firebase and the web version keep working; an icon picked in the app is stored as a token: "sf:fork.knife@0 Food" (symbol @ pastel colour).
   iconOut() turns whatever is stored into what the current screen can draw. */
const PASTEL = ['Peach', 'Coffee', 'Mint', 'Sky', 'Lemon', 'Pink', 'Rose', 'Lavender', 'Salmon', 'Indigo', 'Warm grey', 'Teal'];
const EMOJI_SF = {
  '🍜': 'fork.knife@0', '🍽️': 'fork.knife@0', '🍔': 'fork.knife@0', '🍕': 'fork.knife@0', '🍚': 'fork.knife@0',
  '☕': 'cup.and.saucer.fill@1', '🍺': 'wineglass.fill@4', '🥤': 'takeoutbag.and.cup.and.straw.fill@1',
  '🛒': 'cart.fill@2', '🏠': 'house.fill@3', '💡': 'bolt.fill@4', '🛍️': 'bag.fill@5', '💊': 'cross.case.fill@6',
  '🎬': 'film.fill@7', '🎁': 'gift.fill@8', '📚': 'book.fill@9', '🧾': 'ellipsis.circle.fill@10',
  '💼': 'briefcase.fill@3', '🧑‍💻': 'laptopcomputer@9', '📈': 'chart.line.uptrend.xyaxis@2', '💰': 'banknote.fill@2',
  '🚇': 'tram.fill@3', '✈️': 'airplane@9', '🚕': 'car.fill@4', '🏍️': 'scooter@8', '🚌': 'bus.fill@0', '⛽': 'fuelpump.fill@6',
  '🛣️': 'parkingsign@10', '🧳': 'suitcase.fill@10', '🛵': 'scooter@2', '🏪': 'storefront.fill@8', '🎮': 'gamecontroller.fill@7',
  '🐶': 'pawprint.fill@1', '💳': 'creditcard.fill@3', '🏦': 'building.columns.fill@3', '🧴': 'drop.fill@3',
  '🔁': 'arrow.left.arrow.right@10', '🏷️': 'tag.fill@10', '✨': 'sparkles@4'
};
const EMOJI_MORE = { '🚗': 'sf:car.fill@4', '⋯': 'sf:ellipsis.circle.fill@10', '❔': 'sf:questionmark.circle.fill@10', '⇄': 'sf:arrow.left.arrow.right@10' };
const SF_EMOJI = {}; Object.keys(EMOJI_SF).forEach(e => { const s = EMOJI_SF[e].split('@')[0]; if (!SF_EMOJI[s]) SF_EMOJI[s] = e; });
function iconOut(ic) {
  ic = String(ic || ''); if (!ic) return '';
  if (IOSN) return ic.startsWith('sf:') ? ic : (EMOJI_SF[ic] ? 'sf:' + EMOJI_SF[ic] : ic);
  if (window.LMSYM) return ic.startsWith('sf:') ? ic : (EMOJI_SF[ic] ? 'sf:' + EMOJI_SF[ic] : (EMOJI_MORE[ic] || 'sf:tag.fill@10'));   // web pages: line icons only (symbols.js), never an emoji
  return ic.startsWith('sf:') ? (SF_EMOJI[ic.slice(3).split('@')[0]] || '🏷️') : ic;
}
window.LMICON = ic => iconOut(ic);   // webui.js: turn a stored icon or emoji into what the page draws
const symOf = ic => (String(ic || '').startsWith('sf:') ? ic.slice(3).split('@')[0] : (EMOJI_SF[ic] || '').split('@')[0]);
const colOf = ic => { const m = String(ic || '').match(/@(c[0-9a-fA-F]{6}|\d+)$/); if (m) return m[1]; const e = EMOJI_SF[ic]; return e ? e.split('@')[1] : '10'; };   // colour key: "0"–"11" pastel, "cRRGGBB" custom
/* groups: [id, English name, default pastel, symbols "name|keywords (English + Thai)"] */
const ICON_GROUPS = [
  ['food', 'Food & drink', 0, ['fork.knife|food eat meal restaurant อาหาร กิน ข้าว ร้านอาหาร', 'cup.and.saucer.fill|coffee tea cafe กาแฟ ชา คาเฟ่', 'mug.fill|mug hot drink แก้ว เครื่องดื่ม', 'wineglass.fill|wine bar alcohol beer เหล้า เบียร์ ไวน์ ผับ', 'takeoutbag.and.cup.and.straw.fill|takeout delivery bubble tea ชานม เดลิเวอรี่ ซื้อกลับ', 'birthday.cake.fill|cake dessert sweet เค้ก ขนม ของหวาน', 'carrot.fill|vegetable veggie ผัก', 'fish.fill|fish seafood ปลา อาหารทะเล', 'leaf.fill|salad healthy vegan สลัด สุขภาพ ใบไม้', 'flame.fill|grill bbq fire ปิ้งย่าง หมูกระทะ ไฟ', 'drop.fill|water drink น้ำ', 'cart.fill|groceries supermarket ของใช้ ซูเปอร์มาร์เก็ต', 'basket.fill|market basket ตลาด ตะกร้า', 'takeoutbag.and.cup.and.straw|snack ขนม ของกินเล่น', 'fork.knife.circle.fill|dining eat out กินข้าวนอกบ้าน']],
  ['shop', 'Shopping', 5, ['bag.fill|shopping bag ช้อปปิ้ง ถุง', 'cart.fill|cart shop รถเข็น', 'basket.fill|basket ตะกร้า', 'storefront.fill|store shop ร้านค้า', 'tshirt.fill|clothes shirt fashion เสื้อผ้า เสื้อ แฟชั่น', 'eyeglasses|glasses แว่น', 'handbag.fill|handbag purse กระเป๋า', 'gift.fill|gift present ของขวัญ', 'tag.fill|tag sale ป้าย ลดราคา', 'percent|discount sale ส่วนลด ลดราคา', 'giftcard.fill|gift card บัตรของขวัญ', 'barcode|barcode สแกน บาร์โค้ด', 'sparkles|beauty cosmetics เครื่องสำอาง ความงาม', 'scissors|hair salon barber ตัดผม ซาลอน', 'crown.fill|luxury premium หรู พรีเมียม', 'star.fill|favourite favorite ชอบ ดาว']],
  ['home', 'Home', 3, ['house.fill|home house บ้าน', 'building.2.fill|apartment condo rent คอนโด ค่าเช่า ตึก', 'bed.double.fill|bed sleep เตียง นอน', 'sofa.fill|sofa furniture โซฟา เฟอร์นิเจอร์', 'lightbulb.fill|light bulb ไฟ หลอดไฟ', 'key.fill|key rent กุญแจ', 'lock.fill|lock security ล็อก', 'trash.fill|trash garbage ขยะ', 'washer.fill|laundry washing ซักผ้า', 'refrigerator.fill|fridge appliance ตู้เย็น เครื่องใช้ไฟฟ้า', 'hammer.fill|repair fix tool ซ่อม เครื่องมือ', 'wrench.and.screwdriver.fill|repair maintenance ซ่อมแซม', 'paintbrush.fill|paint decorate ทาสี ตกแต่ง', 'door.left.hand.closed|door ประตู', 'fanblades.fill|fan air ใบพัด', 'washer|washing machine เครื่องซักผ้า']],
  ['bills', 'Bills & services', 4, ['bolt.fill|electricity power ค่าไฟ ไฟฟ้า', 'drop.fill|water bill ค่าน้ำ ประปา', 'wifi|internet wifi อินเทอร์เน็ต ไวไฟ', 'phone.fill|phone call โทรศัพท์ ค่าโทร', 'iphone|mobile phone มือถือ', 'tv.fill|tv television ทีวี', 'doc.text.fill|bill invoice receipt ใบเสร็จ ใบแจ้งหนี้ บิล', 'envelope.fill|mail post จดหมาย ไปรษณีย์', 'flame.fill|gas แก๊ส', 'antenna.radiowaves.left.and.right|signal sim สัญญาณ ซิม', 'network|network เครือข่าย', 'simcard.fill|sim card ซิม', 'calendar|monthly subscription รายเดือน สมัครสมาชิก', 'clock.fill|time เวลา', 'creditcard.fill|card payment บัตร ชำระ', 'repeat|recurring subscription รายเดือน ซ้ำ']],
  ['move', 'Transport', 9, ['tram.fill|train bts mrt รถไฟฟ้า', 'bus.fill|bus songthaew รถเมล์ สองแถว', 'car.fill|car taxi grab รถยนต์ แท็กซี่ แกร็บ', 'bicycle|bike bicycle จักรยาน', 'scooter|motorbike scooter motorcycle มอเตอร์ไซค์ วิน', 'airplane|flight plane เครื่องบิน เที่ยวบิน', 'ferry.fill|boat ferry เรือ', 'fuelpump.fill|fuel gas petrol น้ำมัน ปั๊ม', 'parkingsign|parking toll ที่จอดรถ ทางด่วน', 'figure.walk|walk เดิน', 'map.fill|map แผนที่', 'location.fill|location ตำแหน่ง', 'signpost.right.fill|road sign ป้าย ทาง', 'car.2.fill|carpool รถ', 'box.truck.fill|delivery truck ขนส่ง รถบรรทุก', 'airplane.departure|departure ขึ้นเครื่อง', 'suitcase.fill|luggage baggage กระเป๋าเดินทาง']],
  ['health', 'Health', 6, ['cross.case.fill|medicine hospital health ยา โรงพยาบาล สุขภาพ', 'heart.fill|heart love หัวใจ', 'pills.fill|pills medicine ยา', 'stethoscope|doctor clinic หมอ คลินิก', 'bandage.fill|bandage injury แผล', 'dumbbell.fill|gym fitness weights ฟิตเนส ยิม', 'figure.run|run exercise วิ่ง ออกกำลังกาย', 'drop.fill|blood water เลือด น้ำ', 'lungs.fill|lungs ปอด', 'brain.head.profile|mind therapy สมอง จิตใจ', 'cross.fill|medical พยาบาล', 'syringe.fill|vaccine ฉีดยา วัคซีน', 'facemask.fill|mask หน้ากาก', 'eye.fill|eye ตา', 'ear|ear หู', 'hands.sparkles.fill|hygiene clean สะอาด สุขอนามัย', 'bed.double.fill|rest sleep พักผ่อน']],
  ['fun', 'Fun & hobbies', 7, ['film.fill|movie cinema หนัง โรงหนัง', 'gamecontroller.fill|game gaming เกม', 'music.note|music เพลง ดนตรี', 'headphones|headphones หูฟัง', 'camera.fill|camera photo กล้อง ถ่ายรูป', 'ticket.fill|ticket concert ตั๋ว คอนเสิร์ต', 'theatermasks.fill|theatre show ละคร โชว์', 'tv.fill|streaming tv netflix สตรีมมิ่ง', 'paintpalette.fill|art paint ศิลปะ วาดรูป', 'guitars.fill|guitar band กีตาร์ วงดนตรี', 'mic.fill|karaoke mic คาราโอเกะ ไมค์', 'play.rectangle.fill|video youtube วิดีโอ', 'puzzlepiece.fill|puzzle hobby จิ๊กซอว์ งานอดิเรก', 'dice.fill|dice board game บอร์ดเกม', 'book.fill|book read หนังสือ อ่าน', 'sportscourt.fill|sport กีฬา', 'wand.and.stars|magic เวทมนตร์']],
  ['learn', 'Study & work', 9, ['book.fill|book หนังสือ', 'graduationcap.fill|school university tuition เรียน มหาวิทยาลัย ค่าเทอม', 'pencil|stationery pen ปากกา เครื่องเขียน', 'briefcase.fill|work office job งาน ออฟฟิศ', 'laptopcomputer|laptop computer โน้ตบุ๊ก คอมพิวเตอร์', 'building.2.fill|company office บริษัท', 'doc.fill|document เอกสาร', 'folder.fill|folder project โฟลเดอร์ โปรเจกต์', 'studentdesk|class course คลาส คอร์ส', 'newspaper.fill|news หนังสือพิมพ์ ข่าว', 'printer.fill|print พิมพ์ ปริ้นท์', 'ruler.fill|ruler ไม้บรรทัด', 'paperclip|clip คลิป', 'character.book.closed.fill|language dictionary ภาษา พจนานุกรม', 'books.vertical.fill|library ห้องสมุด', 'person.crop.rectangle.fill|id card บัตรประชาชน']],
  ['money', 'Finance', 2, ['banknote.fill|cash money salary เงินสด เงินเดือน', 'creditcard.fill|credit card บัตรเครดิต', 'dollarsign.circle.fill|dollar usd ดอลลาร์', 'bahtsign.circle.fill|baht บาท', 'building.columns.fill|bank ธนาคาร', 'chart.line.uptrend.xyaxis|invest stocks growth ลงทุน หุ้น กำไร', 'chart.bar.fill|chart bar กราฟ', 'chart.pie.fill|pie chart พาย', 'target|goal target เป้าหมาย', 'flag.fill|goal flag ธง เป้าหมาย', 'lock.shield.fill|insurance safe ประกัน ปลอดภัย', 'percent|interest tax ดอกเบี้ย ภาษี', 'arrow.left.arrow.right|transfer โอน', 'arrow.down.circle.fill|income receive รายรับ รับเงิน', 'arrow.up.circle.fill|expense pay รายจ่าย จ่ายเงิน', 'plus.circle.fill|add เพิ่ม', 'wallet.pass.fill|wallet กระเป๋าเงิน', 'signature|contract signature สัญญา ลายเซ็น', 'seal.fill|certificate ใบรับรอง']],
  ['people', 'People & pets', 8, ['person.fill|person คน', 'person.2.fill|couple friends คู่ เพื่อน', 'person.3.fill|family group ครอบครัว กลุ่ม', 'pawprint.fill|pet dog cat สัตว์เลี้ยง หมา แมว', 'heart.fill|love date แฟน ความรัก', 'gift.fill|birthday gift วันเกิด ของขวัญ', 'face.smiling.fill|smile happy ยิ้ม มีความสุข', 'hands.clap.fill|party celebrate ปาร์ตี้ ฉลอง', 'hand.thumbsup.fill|like ชอบ', 'figure.2.and.child.holdinghands|family kids ครอบครัว ลูก', 'figure.and.child.holdinghands|child kid เด็ก ลูก', 'stroller.fill|baby ทารก เด็กอ่อน', 'tortoise.fill|turtle เต่า', 'hare.fill|rabbit กระต่าย', 'ant.fill|insect pest แมลง', 'ladybug.fill|bug แมลง', 'bird.fill|bird นก']],
  ['sport', 'Sport & outdoors', 2, ['sportscourt.fill|sport court กีฬา สนาม', 'figure.run|running วิ่ง', 'bicycle|cycling ปั่นจักรยาน', 'figure.walk|walk เดิน', 'dumbbell.fill|weights ยกเวท', 'tent.fill|camping แคมป์ปิ้ง เต็นท์', 'flame.fill|fire campfire ไฟ', 'leaf.fill|nature garden ธรรมชาติ สวน', 'mountain.2.fill|mountain hiking ภูเขา เดินป่า', 'beach.umbrella.fill|beach sea ทะเล ชายหาด', 'sun.max.fill|sun แดด', 'moon.fill|night moon กลางคืน ดวงจันทร์', 'cloud.fill|cloud weather เมฆ อากาศ', 'snowflake|snow cold หิมะ หนาว', 'binoculars.fill|view ชมวิว', 'figure.pool.swim|swim ว่ายน้ำ', 'figure.yoga|yoga โยคะ', 'figure.boxing|boxing มวย', 'tennis.racket|tennis เทนนิส', 'basketball.fill|basketball บาสเกตบอล', 'soccerball|football soccer ฟุตบอล']],
  ['trip', 'Travel', 9, ['airplane|flight เครื่องบิน', 'suitcase.fill|luggage กระเป๋าเดินทาง', 'map.fill|map แผนที่', 'mappin.and.ellipse|place pin สถานที่ หมุด', 'globe.asia.australia.fill|world abroad ต่างประเทศ โลก', 'bed.double.fill|hotel พัก โรงแรม', 'building.2.fill|hotel resort รีสอร์ท', 'ticket.fill|ticket ตั๋ว', 'camera.fill|photo ถ่ายรูป', 'tent.fill|camp แคมป์', 'beach.umbrella.fill|holiday beach วันหยุด ทะเล', 'passport.fill|passport visa พาสปอร์ต วีซ่า', 'location.north.fill|compass เข็มทิศ', 'sun.max.fill|sunny แดด']],
  ['tech', 'Tech & tools', 3, ['iphone|phone มือถือ', 'laptopcomputer|laptop โน้ตบุ๊ก', 'desktopcomputer|desktop pc คอมพิวเตอร์', 'headphones|audio หูฟัง', 'applewatch|watch นาฬิกา', 'cloud.fill|cloud storage คลาวด์', 'wifi|wifi ไวไฟ', 'battery.100|battery แบตเตอรี่', 'bolt.fill|charge ชาร์จ', 'gearshape.fill|settings ตั้งค่า', 'wrench.and.screwdriver.fill|tools เครื่องมือ', 'hammer.fill|hammer ค้อน', 'gamecontroller.fill|console เกม', 'printer.fill|printer เครื่องพิมพ์', 'externaldrive.fill|drive storage ฮาร์ดดิสก์', 'display|monitor จอ', 'tv.fill|tv ทีวี', 'speaker.wave.2.fill|speaker ลำโพง', 'keyboard|keyboard คีย์บอร์ด', 'app.fill|app แอป', 'cart.badge.plus|app purchase ซื้อแอป']],
  ['care', 'Beauty & care', 5, ['scissors|haircut ตัดผม', 'sparkles|beauty ความงาม', 'drop.fill|skincare lotion สกินแคร์ โลชั่น', 'face.smiling.fill|face หน้า', 'heart.fill|self care ดูแลตัวเอง', 'hands.sparkles.fill|clean สะอาด', 'bathtub.fill|bath spa อาบน้ำ สปา', 'comb.fill|hair ผม', 'eyebrow|eyebrow คิ้ว', 'mouth.fill|dentist ฟัน ทันตแพทย์', 'paintbrush.pointed.fill|makeup แต่งหน้า']],
  ['misc', 'Other symbols', 10, ['ellipsis.circle.fill|other อื่นๆ', 'star.fill|star ดาว', 'heart.fill|heart หัวใจ', 'flag.fill|flag ธง', 'bell.fill|reminder เตือน', 'tag.fill|label tag ป้าย', 'bookmark.fill|bookmark บุ๊กมาร์ก', 'pin.fill|pin ปักหมุด', 'circle.fill|dot circle วงกลม', 'square.fill|square สี่เหลี่ยม', 'triangle.fill|triangle สามเหลี่ยม', 'diamond.fill|diamond เพชร', 'hexagon.fill|hexagon หกเหลี่ยม', 'bolt.fill|bolt ฟ้าผ่า', 'flame.fill|hot ไฟ', 'sparkles|special พิเศษ', 'lightbulb.fill|idea ไอเดีย', 'questionmark.circle.fill|unknown ไม่รู้', 'exclamationmark.circle.fill|important สำคัญ', 'checkmark.circle.fill|done เสร็จ', 'tray.fill|inbox กล่อง', 'archivebox.fill|box storage กล่อง', 'shippingbox.fill|parcel package พัสดุ', 'cube.fill|object วัตถุ', 'infinity|forever ตลอดไป']]
];
const ICON_LIST = []; ICON_GROUPS.forEach(g => g[3].forEach(s => { const p = s.split('|'); ICON_LIST.push({ sym: p[0], kw: p[1].toLowerCase(), g: g[0], c: g[2] }); }));

/* ================= icon maps ================= */
function maps() {
  const mk = (list, fallback) => { const m = {}; list.forEach(s => { const p = parseItem(s); m[p.name] = p.icon || fallback || ''; }); return m; };
  return { expense: mk(settings.expense), income: mk(settings.income), travel: mk(settings.travel), accounts: mk(settings.accounts, '🏦') };
}
const ic = (map, raw) => map[raw] || map[tn(raw)] || '';
const acctIcon = (mp, name) => ic(mp.accounts, name) || '🏦';

function itemInfo(t, mp) {
  const w = (o, st) => Object.assign(o, { tint: (st && st.c) || '', img: (st && st.img) || '' });
  if (t.type === 'transfer') return { icon: iconOut('🔁'), title: 'Transfer' };
  if (t.travel) return w({ icon: iconOut(ic(mp.travel, t.sub) || '🚌'), title: tn(t.sub) || TRAVEL }, stFor('travel', t.sub));
  if (t.type === 'income') return w({ icon: iconOut(ic(mp.income, t.category) || '💰'), title: tn(t.category) || 'Income' }, stFor('income', t.category));
  return w({ icon: iconOut(ic(mp.expense, t.category) || (tn(t.category) === TRAVEL ? '🚌' : '🏷️')), title: tn(t.category) || NONE }, stFor('expense', t.category));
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
/* sub-accounts (one level): settings.subaccts = { parent: [sub names] }. Each is a full account named "Parent · Sub" (its own balance,
   starting balance and entries), listed right after its parent; the parent can keep money of its own too. */
const SUBSEP = ' · ';
const subAccts = () => (settings.subaccts && typeof settings.subaccts === 'object') ? settings.subaccts : {};
const subsOf = p => (Array.isArray(subAccts()[p]) ? subAccts()[p] : []).map(x => p + SUBSEP + x);
const parentOf = n => { n = String(n || ''); const i = n.indexOf(SUBSEP); if (i < 0) return ''; const p = n.slice(0, i); return subsOf(p).includes(n) ? p : ''; };
const subLabel = n => parentOf(n) ? String(n).slice(parentOf(n).length + SUBSEP.length) : n;
const topAccountNames = () => settings.accounts.map(a => parseItem(a).name);
const accountNames = () => topAccountNames().flatMap(n => [n].concat(subsOf(n)));
// pickers: sub-accounts show only once their account (or one of them) is picked
const acctGroup = n => parentOf(n) || n;
const pickNames = (names, picked) => { const g = new Set(picked.filter(Boolean).map(acctGroup)); return names.filter(n => !parentOf(n) || g.has(parentOf(n))); };
/* hiding one account, sub-account or asset: its balance shows as ฿**** (tap it to see), on every device (kept in settings).
   settings.hideAcc = [account names], an asset's own hid: 1; settings.hideTot: totals that include a hidden one hide too */
const HB = '฿****';
const hidA = n => Array.isArray(settings.hideAcc) && settings.hideAcc.includes(n);
const anyHid = () => accountNames().some(hidA) || assetsList().some(a => a.hid);
const hideTot = () => !!settings.hideTot && anyHid();
const accIn = (a, f) => a === f || (!!a && parentOf(a) === f);   // an account or one of its sub-accounts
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
  return { used, owedNow, limit, avail: Math.round((limit - used) * 100) / 100, fresh: Math.round(fresh * 100) / 100, billed, min: cardMin(c, billed), lastCut, due, dueIn: due ? Math.round((due - today) / 86400000) : null };
}
/* The least the bank accepts on a statement: a share of it (the Bank of Thailand's rule is 8% until the end of 2028, normally 10%),
   but not less than the card's floor (often ฿300–1,000), and never more than the bill itself. Both can be changed per card. */
const CARD_MIN_PCT = 8;
const cardMinPct = c => { const p = Number(c.minPct); return p > 0 && p <= 100 ? p : CARD_MIN_PCT; };
function cardMin(c, billed) {
  if (!(billed > 0)) return 0;
  const m = Math.max(Math.ceil(billed * cardMinPct(c) / 100), Number(c.minAmt) || 0);
  return Math.min(Math.round(billed * 100) / 100, m);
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
  if (ui.method === 'account' && names.length > 1) {
    accRow.innerHTML = names.map((n, i) => {
      return `<button type="button" class="chip${n === ui.account ? ' on' : ''}" data-acc="${i}">${esc(n)}</button>`;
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

/* ---------- foreign currency: the amount is typed in another currency and saved in baht at the day's rate.
   Rates come once a day from a free rates service (only the request for THB rates goes out, nothing about the person or their entries)
   and are kept on the device, so a trip without internet uses the last ones. A rate can also be set by hand. ---------- */
const CURS = [['THB', '฿'], ['JPY', '¥'], ['USD', '$'], ['EUR', '€'], ['GBP', '£'], ['KRW', '₩'], ['CNY', 'CN¥'], ['TWD', 'NT$'], ['HKD', 'HK$'], ['SGD', 'S$'],
  ['MYR', 'RM'], ['VND', '₫'], ['LAK', '₭'], ['IDR', 'Rp'], ['PHP', '₱'], ['INR', '₹'], ['AUD', 'A$'], ['CHF', 'CHF']];
const curSym = c => (CURS.find(x => x[0] === c) || [c, c])[1];
const fxMoney = (c, n) => curSym(c) + (Number(n) || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });
let fxBusy = false, fxFailAt = 0;
function fxRate(c) {   // baht for one unit of c
  const man = LS.get('fxMan', {})[c];
  if (man > 0) return { rate: man, manual: true, date: '' };
  const r = LS.get('fxRates', null);
  if (r && r.rates && r.rates[c] > 0) return { rate: 1 / r.rates[c], manual: false, date: r.date || '' };
  return null;
}
async function fxFetch(force) {
  const have = LS.get('fxRates', null);
  if (fxBusy || (!force && have && have.day === todayStr()) || (!force && Date.now() - fxFailAt < 60000)) return;
  fxBusy = true;
  let got = null;
  try {
    const j = await fetchJson('https://open.er-api.com/v6/latest/THB', { cache: 'no-store' }, 12000);
    if (j && j.result === 'success' && j.rates) got = { rates: j.rates, date: j.time_last_update_unix ? ymd(new Date(j.time_last_update_unix * 1000)) : todayStr() };
  } catch (e) {}
  if (!got) try {
    const j = await fetchJson('https://api.frankfurter.dev/v1/latest?base=THB', { cache: 'no-store' }, 12000);
    if (j && j.rates) got = { rates: j.rates, date: j.date || todayStr() };
  } catch (e) {}
  fxBusy = false;
  if (got) LS.set('fxRates', Object.assign({ day: todayStr() }, got)); else fxFailAt = Date.now();
  if (ui.page === 'entry') renderEntry();
  else if (got && refreshAssetValues()) render();   // a stock priced in dollars was waiting for the rate
}
const fxCur = () => ui.mode === 'transfer' ? '' : ui.cur;

function parseAmount(s) {
  const n = parseFloat(String(s).replace(/,/g, ''));
  return isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

function addEntry() {
  const amt = parseAmount($('#amount').value);
  if (!(amt > 0)) { toast('How much was it?'); if (NATIVE) { entryFocus++; pushChrome(); } else $('#amount').focus(); return; }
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
    sub: travel ? ui.category : (ui.mode === 'expense' && subcatsOf(ui.category).includes(ui.sub) ? ui.sub : ''),
    note: ((ui.mode === 'expense' || travel) && ui.merchant) ? [ui.merchant, $('#note').value.trim()].filter(Boolean).join(' · ') : $('#note').value.trim(),
    travel: travel ? 1 : 0,
    createdAt: new Date().toISOString()
  };
  if (tr) Object.assign(t, tr);
  if (fxCur()) {
    const fx = fxRate(fxCur());
    if (!fx) { toast('No exchange rate yet. Connect to the internet, or tap the rate to set it.'); fxFetch(true); return; }
    t.fc = fxCur(); t.fa = amt; t.amount = Math.round(amt * fx.rate * 100) / 100;
  }
  if (entryReceipt) { t.rc = 1; receiptPut(t.id, entryReceipt); entryReceipt = ''; }
  tx.push(t); ui.sub = '';
  if (shRecPend && t.type === 'expense' && Math.abs(t.amount - shRecPend.amt) < 0.005) shMetaSet(shRecPend.sid, { rx: 1 });
  shRecPend = null;
  queue.push({ op: 'add', tx: t });
  saveTx(); saveQueue();
  if (ui.mode !== 'transfer') LS.set('lastAccount', ui.account);
  statAdd(ui.slip ? 'slip' : 'add');
  slipRemember(t);
  if (t.type === 'expense' && !t.travel && ui.merchant && t.category && t.category !== NONE) {   // remember the shop's category for next time
    const cats = LS.get('slipCats', {}); cats[SlipParser.nameKey(ui.merchant)] = t.category; LS.set('slipCats', cats);
  }

  $('#amount').value = '';
  sizeAmount();
  $('#note').value = '';
  $('#amount').blur(); $('#note').blur();
  entryClear++; entryFill = ''; entryNote = '';
  ui.category = ''; ui.merchant = ''; ui.merOpen = false;
  ui.date = todayStr();
  renderEntry();
  toast('✓ Saved ' + baht(t.amount) + ' — nice!', null, t.type === 'income' ? 'coins' : '');   // income: the lemon holds a coin up high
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
function restoreTx(t) {
  if (tx.some(x => x.id === t.id)) return;
  tx.push(t);
  const i = queue.findIndex(o => o.op === 'delete' && o.id === t.id && o !== inflight);
  if (i >= 0) { queue.splice(i, 1); queue.push({ op: 'update', tx: t }); }   // the delete never left this device: just cancel it (and re-send the latest edit in case one was dropped)
  else queue.push({ op: 'add', tx: t });                                    // already deleted on the server (or never sent): put it back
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
  toast('Deleted', () => {
    restoreTx(t);
    if (linked.length) saveDebts(debtsList().concat(linked));
    render(); toast('Welcome back!'); sync();
  });
  sync();
}

/* ================= category groups: everyday / fixed / special / savings (settings.catGroups = { category: group }) ================= */
const GROUPS = [['flex', 'Everyday'], ['fixed', 'Fixed'], ['special', 'Special'], ['save', 'Savings']];
const groupOf = name => { const g = (settings.catGroups || {})[name]; return GROUPS.some(x => x[0] === g) ? g : 'flex'; };

/* ================= tags: words that start with # in an entry's note (#japan, #ทริปเชียงใหม่) ================= */
const tagsOf = s => (String(s || '').match(/#[^\s#.,!?()\[\]{}"'“”]+/g) || []).map(x => x.toLowerCase());
function tagList() {      // every tag used, the most used first (ties: the most recent first)
  const n = {}, last = {};
  tx.forEach(t => tagsOf(t.note).forEach(g => { n[g] = (n[g] || 0) + 1; if (!last[g] || t.date > last[g]) last[g] = t.date; }));
  return Object.keys(n).sort((a, b) => n[b] - n[a] || String(last[b]).localeCompare(String(last[a])));
}
/* ---- search filters on the entries page (ui.f) ---- */
const F_EMPTY = { range: 'all', type: '', cat: '', acc: '', amt: '', tag: '', quick: '' };   // quick: big | dup | rec (the one-tap chips)
const filterOn = () => Object.keys(F_EMPTY).some(k => (ui.f[k] === undefined ? F_EMPTY[k] : ui.f[k]) !== F_EMPTY[k]);
function rangeBounds(r) {
  const now = new Date(), t = todayStr();
  if (r === 'week' || r === 'month') { const p = periodOf(r, now); return [p.s, p.e]; }
  if (r === '3m') return [ymd(new Date(now.getFullYear(), now.getMonth() - 2, 1)), t];
  if (r === 'year') return [now.getFullYear() + '-01-01', now.getFullYear() + '-12-31'];
  return null;
}
const AMT_F = { lt500: [0, 500], mid: [500, 5000], gt5k: [5000, Infinity] };
const wayOf = t => t.method === 'cash' ? CASH_KEY : acctLabel(t.account);
function passFilters(t) {
  const f = ui.f, rb = rangeBounds(f.range);
  if (rb && (t.date < rb[0] || t.date > rb[1])) return false;
  if (f.type && (f.type === 'travel' ? !(t.type === 'expense' && t.travel) : t.type !== f.type)) return false;
  if (f.cat) { const cats = isSplit(t) ? t.splits.map(p => tn(p.c)) : [t.travel ? TRAVEL : tn(t.category)]; if (!cats.includes(f.cat)) return false; }
  if (f.acc && !accIn(wayOf(t), f.acc) && !(t.type === 'transfer' && accIn(t.sub === TO_CASH ? CASH_KEY : acctLabel(t.sub), f.acc))) return false;
  if (f.amt && AMT_F[f.amt]) { const a = Number(t.amount) || 0; if (a < AMT_F[f.amt][0] || a >= AMT_F[f.amt][1]) return false; }
  if (f.tag && !tagsOf(t.note).includes(f.tag)) return false;
  if (f.quick === 'big' && !(t.type !== 'transfer' && (Number(t.amount) || 0) >= 1000)) return false;
  if (f.quick === 'dup' && !dupIds().has(t.id)) return false;
  if (f.quick === 'rec' && !recurring().ids.has(t.id)) return false;
  return true;
}
/* Possible double entries: same day, same type, same category and same amount, 2+ times */
function dupIds() {
  const g = {}, out = new Set();
  tx.forEach(t => { if (t.type === 'transfer') return; const k = [t.date, t.type, t.travel ? 1 : 0, isSplit(t) ? '' : t.category, t.amount].join('|'); (g[k] = g[k] || []).push(t.id); });
  Object.values(g).forEach(l => { if (l.length > 1) l.forEach(id => out.add(id)); });
  return out;
}
/* Recurring spending, found from history: the same note (or category, with no note) at about the same amount,
   in 3+ different months of the last ~13, and not much more than once a month (so a daily coffee is not "recurring"). */
let recCache = { key: '', v: null };
function recurring() {
  const key = tx.length + ':' + (tx.length ? tx[tx.length - 1].id : '') + ':' + todayStr();
  if (recCache.key === key) return recCache.v;
  const from = ymd(addDays(new Date(), -400)), groups = {};
  tx.forEach(t => {
    if (t.type !== 'expense' || isSplit(t) || t.date < from) return;
    const nt = String(t.note || '').trim().toLowerCase();
    const k = nt ? 'n|' + nt + '|' + catKey(t) : 'c|' + catKey(t) + '|' + Math.round(Number(t.amount) || 0);
    (groups[k] = groups[k] || []).push(t);
  });
  const ids = new Set(), list = [];
  Object.keys(groups).forEach(k => {
    const g = groups[k]; if (g.length < 3) return;
    const amts = g.map(t => Number(t.amount) || 0).sort((a, b) => a - b), mid = amts[Math.floor(amts.length / 2)];
    const near = g.filter(t => Math.abs((Number(t.amount) || 0) - mid) <= Math.max(mid * 0.15, 20));
    const months = new Set(near.map(t => t.date.slice(0, 7)));
    if (months.size < 3 || near.length > months.size * 1.5) return;
    near.forEach(t => ids.add(t.id));
    const last = near.reduce((a, t) => t.date > a.date ? t : a, near[0]);
    list.push({ key: k, last, amount: Number(last.amount) || 0, name: String(last.note || '').trim() || T(tn(last.category) || NONE), months: months.size });
  });
  recCache = { key, v: { ids, list } };
  return recCache.v;
}
/* a recurring payment not yet in Bills: suggest adding it (one at a time; "Not now" hides it on this device) */
function recSuggestion() {
  const names = new Set(subsList().map(x => String(x.name || '').trim().toLowerCase()));
  const no = LS.get('recNo', []), soon = ymd(addDays(new Date(), -45));
  return recurring().list.filter(r => r.last.date >= soon && !no.includes(r.key) && !names.has(String(r.last.note || '').trim().toLowerCase()))
    .sort((a, b) => b.months - a.months || b.amount - a.amount)[0] || null;
}
function addRecAsSub(r) {
  openSub('');
  const d = parseYmd(r.last.date), nx = addMonthsDom(d, 1, d.getDate());
  Object.assign(sb, { kind: 'sub', name: r.name, amount: String(r.amount), cycle: 'month', next: ymd(nx), acc: r.last.method === 'cash' ? CASH_KEY : (r.last.account || sb.acc), cat: tn(r.last.category) && r.last.category !== NONE ? tn(r.last.category) : '' });
  renderSubEditor(); pushChrome();
}
function filterModel() {
  const f = ui.f, it = (v, n) => ({ v, n });
  const cats = [...new Set(settings.expense.map(x => parseItem(x).name).concat(settings.income.map(x => parseItem(x).name), [TRAVEL]))];
  const accs = [CASH_KEY].concat(accountNames(), cardsList().map(c => c.name)).filter((x, i, a) => x && a.indexOf(x) === i);
  const list = [
    { id: 'range', title: 'Date', sel: f.range, items: [it('all', 'Any time'), it('week', 'This week'), it('month', 'This month'), it('3m', 'Last 3 months'), it('year', 'This year')] },
    { id: 'type', title: 'Type', sel: f.type, items: [it('', 'All types'), it('expense', 'Expense'), it('income', 'Income'), it('travel', 'Travel'), it('transfer', 'Transfer')] },
    { id: 'cat', title: 'Category', sel: f.cat, items: [it('', 'All categories')].concat(cats.map(c => it(c, c))) },
    { id: 'acc', title: 'Account', sel: f.acc, items: [it('', 'All accounts')].concat(accs.map(a => it(a, a === CASH_KEY ? 'Cash' : a))) },
    { id: 'amt', title: 'Amount', sel: f.amt, items: [it('', 'Any amount'), it('lt500', 'Under ฿500'), it('mid', '฿500 – ฿5,000'), it('gt5k', '฿5,000 or more')] }
  ];
  const tags = tagList();
  if (tags.length || f.tag) list.push({ id: 'tag', title: '#Tag', sel: f.tag, items: [it('', 'All tags')].concat(tags.map(g => it(g, g))) });
  return list;
}

/* ================= recent page ================= */
function searchText(t, mp) {
  const info = itemInfo(t, mp);
  return [info.title, t.type, t.note, tn(t.category), isSplit(t) ? t.splits.map(p => tn(p.c)).join(' ') : (t.travel || t.type === 'transfer' ? '' : t.sub), tn(t.sub === TO_CASH ? 'Cash' : acctLabel(t.sub)), t.method === 'cash' ? 'cash' : tn(acctLabel(t.account)), String(t.amount), money(t.amount)]
    .filter(Boolean).join(' ').toLowerCase();
}
function renderRecent() {
  const mp = maps();
  const q = ui.q.trim().toLowerCase();
  let sorted = sortTx(tx);
  if (q) sorted = sorted.filter(t => searchText(t, mp).includes(q));
  const shown = sorted.slice(0, ui.recentN);
  if (!shown.length) {
    $('#recentList').innerHTML = `<div class="card"><div class="empty">${q ? 'Couldn’t find that' : 'Nothing here yet. Add your first one!'}</div></div>`;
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
    <div class="bv${p.bal < 0 ? ' neg' : ''}">${baht(Math.abs(p.bal))}</div></div>`).join('') : '<div class="empty">All settled up!</div>';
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
  debtsList().concat(shVirtual().filter(v => v.acct || v.paidAcct)).forEach(e => {   // money lent / borrowed / paid back moves an account too (and a friend's loan once recorded here)
    const o = Number(e.owed) || 0; if (!o) return;
    if (e.acct) {   // the money that went out (lent) or came in (borrowed) when the item was made; a friend's item can have only the pay-back side
      const nm = tn(e.acct) || 'Account';
      const r = e.acct === CASH_KEY ? row(CASH_KEY, 'Cash', true) : row(nm, nm, false);
      if (o > 0) r.exp += o; else r.inc += -o;
    }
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
// every account, each followed by its sub-accounts (they have their own starting balance), then cash
const openRows = () => (draft.accounts || []).map(a => parseItem(a).name).flatMap(n => [n].concat(subsOf(n))).map(n => ({ key: n, name: n })).concat([{ key: CASH_KEY, name: 'Cash' }]);
let openDraft = {};
function renderOpenList() {
  $$('#openList input[data-open]').forEach(i => { openDraft[i.dataset.open] = i.value; });   // keep what was typed
  const op = openingMap();
  const rows = openRows();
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
    const k = cycKey(ymd(anchor)), r = cycRange(k);
    return { s: r.s, e: r.e, y: Number(k.slice(0, 4)), m: Number(k.slice(5, 7)) - 1 };
  }
  if (range === 'quarter') {   // three months (payday cycles when you use one): Jan–Mar, Apr–Jun, Jul–Sep, Oct–Dec
    const k = cycKey(ymd(anchor)), y = Number(k.slice(0, 4)), q = Math.floor((Number(k.slice(5, 7)) - 1) / 3);
    const k0 = y + '-' + pad(q * 3 + 1), k2 = y + '-' + pad(q * 3 + 3);
    return { s: cycRange(k0).s, e: cycRange(k2).e, y, q, m: q * 3 };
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
  if (range === 'month') {
    if (monthStart() <= 1) return F_MONTH.format(new Date(p.y, p.m, 1));
    const mn = F_M.format(new Date(p.y, p.m, 1)) + ' ' + p.y;   // a payday cycle: "รอบ ธ.ค. 2026 · 25 พ.ย.–24 ธ.ค."
    return (curLang() === 'th' ? 'รอบ ' + mn : mn + ' cycle') + ' · ' + F_DM.format(parseYmd(p.s)) + '–' + F_DM.format(parseYmd(p.e));
  }
  if (range === 'quarter') {
    const a = F_M.format(new Date(p.y, p.m, 1)), b = F_M.format(new Date(p.y, p.m + 2, 1));
    return (curLang() === 'th' ? 'ไตรมาส ' : 'Q') + (p.q + 1) + ' · ' + a + '–' + b + ' ' + p.y;
  }
  return String(p.y);
}

const isCurrent = p => p.s <= todayStr() && todayStr() <= p.e;
function shiftAnchor(dir) {
  const a = ui.anchor;
  if (dir > 0 && isCurrent(periodOf(ui.range, a))) return;   // no peeking into the future
  if (ui.range === 'day') ui.anchor = addDays(a, dir);
  else if (ui.range === 'week') ui.anchor = addDays(a, 7 * dir);
  else if (ui.range === 'month') { const k = cycShift(cycKey(ymd(a)), dir); ui.anchor = parseYmd(cycRange(k).e); }
  else if (ui.range === 'quarter') { const k = cycShift(cycKey(ymd(a)), 3 * dir); ui.anchor = parseYmd(cycRange(k).e); }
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

/* ---- monthly budget (plus one optional weekly limit for all spending: settings.budgets.week) ---- */
/* Month cycle: settings.budgets.start = the day a month starts (payday), 1–31. A cycle is named after the month it ends in:
   with 25, "December" is 25 Nov – 24 Dec. A start past a short month's last day uses that last day. With 1 every cycle is a calendar month. */
const monthStart = () => { const n = Math.round(Number((settings.budgets || {}).start) || 1); return n >= 1 && n <= 31 ? n : 1; };
const dimOf = (y, m) => new Date(y, m + 1, 0).getDate();
function cycKey(ds) {
  const S = monthStart(); ds = String(ds || '');
  if (S <= 1) return ds.slice(0, 7);
  const y = Number(ds.slice(0, 4)), m = Number(ds.slice(5, 7)) - 1, d = Number(ds.slice(8, 10));
  if (d < Math.min(S, dimOf(y, m))) return ds.slice(0, 7);
  const n = new Date(y, m + 1, 1); return n.getFullYear() + '-' + pad(n.getMonth() + 1);
}
function cycRange(key) {
  const y = Number(key.slice(0, 4)), m = Number(key.slice(5, 7)) - 1, S = monthStart();
  if (S <= 1) return { s: ymd(new Date(y, m, 1)), e: ymd(new Date(y, m + 1, 0)) };
  const p = new Date(y, m - 1, 1), py = p.getFullYear(), pm = p.getMonth();
  return { s: ymd(new Date(py, pm, Math.min(S, dimOf(py, pm)))), e: ymd(addDays(new Date(y, m, Math.min(S, dimOf(y, m))), -1)) };
}
const cycShift = (key, n) => { const d = new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1 + n, 1); return d.getFullYear() + '-' + pad(d.getMonth() + 1); };
window.LMCYCLE = () => { const k = cycKey(todayStr()); return Object.assign({ key: k, start: monthStart() }, cycRange(k)); };
function budgets() {
  const b = settings.budgets || {};
  return { total: Number(b.total) || 0, week: Number(b.week) || 0, start: monthStart(), cats: (b.cats && typeof b.cats === 'object') ? b.cats : {}, roll: (b.roll && typeof b.roll === 'object') ? b.roll : {} };
}
/* Rollover: for a category (or '__total__') with the carry-over switch on, what is left of its limit — or the overspend, as a negative —
   moves into the next month. settings.budgets.roll[key] = the month it was switched on ('YYYY-MM'); the carry is replayed month by month from there
   with today's limit, so nothing extra is stored. */
/* Subcategories: settings.subcats = { Category: ['Sub', …] }; an expense keeps its pick in t.sub.
   Split entries: t.splits = [{c: category, a: amount}, …] (2+ parts that add up to t.amount); t.category is the biggest part, so older apps still see something sensible. */
const subcatsOf = cat => { const l = (settings.subcats || {})[cat]; return Array.isArray(l) ? l : []; };
const isSplit = t => !!t && t.type === 'expense' && Array.isArray(t.splits) && t.splits.length > 1;
const xp = list => list.flatMap(t => isSplit(t) ? t.splits.map(p => Object.assign({}, t, { category: p.c, amount: Number(p.a) || 0, sub: '', travel: 0 })) : [t]);
function pushSettings() { saveSettingsLocal(); queue = queue.filter(o => o.op !== 'saveSettings'); queue.push({ op: 'saveSettings', settings }); saveQueue(); }
const budKeyOf = t => t.travel ? TRAVEL : (tn(t.category) || NONE);
function budSpent(key, ym) {
  return xp(tx).reduce((s, t) => (t.type === 'expense' && cycKey(t.date) === ym && (key === '__total__' || budKeyOf(t) === key)) ? s + t.amount : s, 0);
}
function budCarry(key, ym, b) {
  b = b || budgets();
  const start = b.roll[key], limit = key === '__total__' ? b.total : (Number(b.cats[key]) || 0);
  if (!start || !(limit > 0) || ym <= start) return 0;
  let c = 0, y = Number(start.slice(0, 4)), m = Number(start.slice(5, 7)) - 1;
  for (let n = 0; n < 60; n++) {
    const cur = y + '-' + String(m + 1).padStart(2, '0');
    if (cur >= ym) break;
    c += limit - budSpent(key, cur);
    if (++m > 11) { m = 0; y++; }
  }
  return Math.round(c * 100) / 100;
}
/* ---- budget alert: once per level (80% / 100%) per month, for a category or the total ---- */
function budgetAlert(t) {
  const b = budgets(); if (!b.total && !Object.keys(b.cats).length) return;
  const month = t.date ? cycKey(t.date) : ''; if (!month) return;
  const key = t.travel ? TRAVEL : (tn(t.category) || NONE);
  const spentIn = pick => xp(tx).filter(x => x.type === 'expense' && cycKey(x.date) === month && pick(x)).reduce((s, x) => s + x.amount, 0);
  const items = [];
  const check = (id, name, budget, spent) => {
    if (!(budget > 0)) return;
    const pct = spent / budget, lv = pct >= 1 ? 100 : pct >= 0.8 ? 80 : 0;
    items.push({ id, name, budget, spent, pct, lv });
  };
  check('c:' + key, key, (Number(b.cats[key]) || 0) + budCarry(key, month, b), spentIn(x => (x.travel ? TRAVEL : (tn(x.category) || NONE)) === key));
  check('total', 'Total', b.total + budCarry('__total__', month, b), spentIn(() => true));
  const all = LS.get('budgetAlerts', {});
  const seen = all[month] || {};
  const fresh = items.filter(i => i.lv > (seen[i.id] || 0));
  items.forEach(i => { if (i.lv > (seen[i.id] || 0)) seen[i.id] = i.lv; });
  if (!fresh.length) return;
  all[month] = seen;
  Object.keys(all).sort().slice(0, -4).forEach(k => delete all[k]);   // keep the last few months only
  LS.set('budgetAlerts', all);
  const th = curLang() === 'th', hit = fresh.some(i => i.lv === 100);
  if (hit && window.LMPOSE) window.LMPOSE('shock');   // over budget: hands on the cheeks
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
  const bal = acctTotal(balances(), g.acct);   // an account with sub-accounts counts them too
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
  // a goal on a hidden account or pocket: no saved amount, nothing left to go, no monthly figure (each would give the balance away)
  const hid = acctHid(g.acct);
  if (hid && !done) note = g.date ? (past ? 'Past target date' : 'Until ' + F_DM.format(parseYmd(g.date))) : '';
  return { bal, target, left, pct, note, done, per, past, hid };
}
function goalsModel(colors) {
  const list = goalsList();
  const secs = [];
  if (!list.length) {
    secs.push({ rows: [{ type: 'empty', text: 'What are you saving for?', mascot: 'smile' }] });
    secs.push({ footer: 'Pick an account and a target. Progress follows that account’s balance.', rows: [{ type: 'button', id: 'gadd', title: 'Add a goal', glass: true }] });
  } else {
    secs.push({ rows: list.map(g => {
      const i = goalInfo(g);
      return { type: 'bar', id: 'g:' + g.id, tap: true, title: g.name || 'Goal', value: (i.hid ? HB : baht(i.bal)) + ' / ' + baht(i.target), w: i.hid && !i.done ? 0 : i.pct, hp: i.hid && !i.done, k: i.done ? 'ok' : 'warn', note: i.note, mas: 'goal' };
    }) });
    secs.push({ rows: [{ type: 'button', id: 'gadd', title: 'Add a goal', glass: true }] });
  }
  return { page: 'summary-goals', colors, nonce: screenNonce, sections: secs };
}
/* ---- one entry's own page: read-only, with Edit in the top bar (everything else opens the edit form only from there) ---- */
const txById = id => tx.find(x => x.id === id);
function openTxPage(id) {
  const t = txById(id); if (!t) return;
  ui.txn = id; ui.txnFrom = ui.page === 'txn' ? (ui.txnFrom || 'recent') : ui.page; ui.txRc = null;
  if (t.rc) receiptGet(id).then(d => { if (ui.txn === id) { ui.txRc = { id, d }; pushChrome(); } });
  showPage('txn');
}
function txPageModel(colors) {
  const t = txById(ui.txn);
  if (!t) return { page: 'txn', colors, sections: [{ rows: [{ type: 'empty', text: 'Nothing here' }] }] };
  const th = curLang() === 'th', info = itemInfo(t, maps());
  const sign = t.type === 'transfer' ? '' : t.type === 'income' ? '+' : '−';
  const end = (cash, name) => cash ? 'Cash' : (tn(acctLabel(name)) || 'Account');
  const kindName = t.type === 'transfer' ? 'Transfer' : t.type === 'income' ? 'Income' : t.travel ? 'Travel' : 'Expense';
  const secs = [{ rows: [{ type: 'hero', mas: 'smile', icon: window.WEBUI ? info.icon : undefined, tint: info.tint, img: info.img, small: isSplit(t) ? (th ? 'แบ่งหลายหมวด' : 'Split') : info.title, big: sign + baht(t.amount), neg: t.type === 'expense', sub: F_FULL.format(parseYmd(t.date)) }] }];
  const L1 = (title, value) => ({ type: 'row', title, value, vk: 'muted', light: true });
  const rows = [L1('Type', kindName)];
  if (t.type === 'transfer') { rows.push(L1('From', end(t.method === 'cash', t.account))); rows.push(L1('To', end(t.sub === TO_CASH, t.sub))); }
  else {
    if (t.travel) rows.push(L1('Travel type', tn(t.sub) || TRAVEL));
    else if (!isSplit(t)) { rows.push(L1('Category', tn(t.category) || NONE)); if (t.sub && t.type === 'expense') rows.push(L1('Subcategory', t.sub)); }
    rows.push(L1(t.type === 'income' ? 'Received into' : 'Paid with', end(t.method === 'cash', t.account)));
  }
  rows.push(L1('Date', F_FULL.format(parseYmd(t.date))));
  if (t.fc && t.fa > 0) rows.push(L1('Paid in ' + t.fc, fxMoney(t.fc, t.fa) + ' · 1 ' + t.fc + ' = ' + Number((t.amount / t.fa).toPrecision(4)) + ' ฿'));
  secs.push({ header: { title: 'Details' }, rows });
  if (isSplit(t)) secs.push({ split: true, header: { title: 'Split across categories' }, rows: t.splits.map(p => ({ type: 'row', title: tn(p.c) || NONE, value: baht(p.a), vk: 'muted', light: true })) });
  if (t.note) secs.push({ header: { title: 'Note' }, rows: [{ type: 'row', title: t.note, light: true }] });
  if (t.rc) {
    const img = ui.txRc && ui.txRc.id === t.id ? ui.txRc.d : '';
    secs.push({ header: { title: 'Receipt' }, rows: [{ type: 'photo', id: 'rcview', tap: !!img, fit: true, photo: img, symbol: 'doc.text.image', title: img ? '' : 'Loading…' }] });
  }
  secs.push({ rows: [{ type: 'button', id: 'txdel', title: 'Delete', style: 'danger', glass: true }].concat(window.WEBUI ? [{ type: 'button', id: 'txedit', title: 'Edit' }, { type: 'button', id: 'txdup', title: 'Record again' }] : []) });
  return { page: 'txn', colors, sections: secs, web: window.WEBUI ? { type: t.travel ? 'travel' : t.type, icon: info.icon || '', title: info.title, note: t.note || '', splits: isSplit(t) ? t.splits.map(p => ({ n: tn(p.c) || NONE, a: Number(p.a) || 0, v: baht(p.a) })) : null } : undefined };
}
function txAction(kind, v) {
  const t = txById(ui.txn); if (!t) return;
  if (kind === 'row' && v === 'rcview') { const h = chromeH(), img = ui.txRc && ui.txRc.id === t.id ? ui.txRc.d : ''; if (h && img) h.postMessage({ viewImage: img }); }
  else if (kind === 'button' && v === 'txdel') removeTx(t.id);
  else if (kind === 'button' && v === 'txedit') openEdit(t.id);
  else if (kind === 'button' && v === 'txdup') dupTx(t.id);
  else if (kind === 'delete') removeTx(String(v));
}
/* the web's Duplicate button: the Add page filled in like this entry, dated today */
function dupTx(id) {
  const t = txById(id); if (!t) return;
  fillFromTx(t); showPage('entry'); renderEntry(); missionDone('again');
}
/* the Add page filled in like an earlier entry (amount, category, account, note), dated today */
function fillFromTx(t) {
  ui.mode = t.type === 'transfer' ? 'transfer' : t.type === 'income' ? 'income' : t.travel ? 'travel' : 'expense';
  if (ui.mode === 'transfer') { ui.from = t.method === 'cash' ? CASH_KEY : t.account; ui.to = t.sub === TO_CASH ? CASH_KEY : t.sub; }
  else {
    const acc = String(t.account || '');
    if (t.method === 'cash') ui.method = 'cash';
    else if (acc.indexOf(CARD_PFX) === 0) { ui.method = 'card'; ui.card = acc.slice(CARD_PFX.length); }
    else { ui.method = 'account'; if (acc) ui.account = acc; }
    ui.category = ui.mode === 'travel' ? (t.sub || '') : (isSplit(t) || t.category === NONE ? '' : t.category);
    ui.sub = ui.mode === 'expense' && !isSplit(t) ? (t.sub || '') : '';
  }
  ui.merchant = ''; ui.merOpen = false; ui.catOpen = false; ui.date = todayStr();
  entryClear++; entryFill = String(t.amount); entryNote = t.note || ''; ui.smart = false;   // a filled form: show it, not the typing box
  $('#amount').value = entryFill; $('#note').value = entryNote; sizeAmount();
}
/* quick chips on the Add page: the entries typed most often in the last 90 days, for the mode on screen (same category, note and amount, 2+ times) */
function quickEntries() {
  if (ui.mode === 'transfer') return [];
  // bills, subscriptions and installments already record themselves from Bills: never offer them here
  const from = ymd(addDays(new Date(), -90)), seen = {}, subN = new Set(subsList().map(x => String(x.name || '').trim()).filter(Boolean));
  tx.forEach(t => {
    if (t.date < from || isSplit(t) || subN.has(String(t.note || '').trim())) return;
    const m = t.type === 'income' ? 'income' : t.type === 'expense' ? (t.travel ? 'travel' : 'expense') : ''; if (m !== ui.mode) return;
    const k = [t.category, t.sub || '', String(t.note || '').trim(), t.amount, t.method, t.account].join('|');
    const r = seen[k] || (seen[k] = { n: 0, t }); r.n++; if (t.date >= r.t.date) r.t = t;
  });
  const mp = maps();
  return Object.values(seen).filter(r => r.n >= 2).sort((a, b) => b.n - a.n || b.t.date.localeCompare(a.t.date)).slice(0, 4)
    .map(r => { const i = itemInfo(r.t, mp), nt = String(r.t.note || '').trim(); return { id: r.t.id, title: nt || T(i.title), amt: baht(r.t.amount), icon: i.icon, img: i.img, tint: i.tint }; });
}
/* ---- one goal's own page ---- */
const goalById = id => goalsList().find(x => x.id === id);
function goalName() { const g = goalById(ui.goal); return g ? (g.name || 'Goal') : 'Goal'; }
function openGoalPage(id) { ui.goalFrom = ui.page === 'profile' ? 'profile' : ''; ui.goal = id; showPage('goal'); }
function goalPageModel(colors) {
  const g = goalById(ui.goal);
  if (!g) return { page: 'goal', colors, sections: [{ rows: [{ type: 'empty', text: 'Nothing here' }] }] };
  const th = curLang() === 'th', i = goalInfo(g);
  const secs = [];
  if (i.done) secs.push({ rows: [{ type: 'empty', text: 'You made it!', mascot: 'tears' }] });
  secs.push({ header: { title: 'Progress' }, rows: [{ type: 'bar', title: i.done ? 'Goal reached' : i.hid ? '**%' : Math.round(i.pct * 100) + '%', value: (i.hid ? HB : baht(i.bal)) + ' / ' + baht(i.target), w: i.hid && !i.done ? 0 : i.pct, hp: i.hid && !i.done, k: i.done ? 'ok' : 'warn', note: '', mas: 'goal' }] });
  const rows = [
    { type: 'row', title: 'Saved so far', value: i.hid ? HB : baht(i.bal), vk: 'muted', light: true },
    { type: 'row', title: 'Target', value: baht(i.target), vk: 'muted', light: true },
    { type: 'row', title: 'Left to go', value: i.hid ? HB : baht(i.left), vk: 'muted', light: true },
    { type: 'row', title: 'Target date', value: g.date ? F_FULL.format(parseYmd(g.date)) : 'Not set', vk: 'muted', light: true },
    { type: 'row', title: 'Account', value: g.acct === CASH_KEY ? 'Cash' : g.acct, vk: 'muted', light: true }
  ];
  if (g.date && !i.done) rows.push({ type: 'row', title: 'Needed per month', value: i.past ? 'Past target date' : i.hid ? HB : baht(i.per), vk: i.past ? 'neg' : 'muted', light: true });
  secs.push({ header: { title: 'Details' }, rows });
  if (g.photo) secs.push({ rows: [{ type: 'photo', photo: g.photo }] });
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
const TAX_BR = [[150000, 0], [300000, 5], [500000, 10], [750000, 15], [1000000, 20], [2000000, 25], [5000000, 30], [Infinity, 35]];
const taxTop = net => { for (const [cap, r] of TAX_BR) if (net <= cap) return r + '%'; return '35%'; };
function taxModel(base) {
  statUse('tax');
  const c = taxCfg(), th = taxThresholds(c), year = new Date().getFullYear(), r = taxCalc(year), thai = curLang() === 'th';
  const secs = [];
  const mapped = Object.keys(c.map).some(k => c.map[k] !== 'none');
  secs.push({ header: { title: 'Tax year ' + year }, footer: 'An estimate, not tax advice. Check rd.go.th.', keepFoot: true,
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
  const web = window.WEBUI ? { year, tax: baht(r.tax), rate: r.gross > 0 ? (Math.round(r.tax / r.gross * 1000) / 10) + '%' : '0%', top: taxTop(r.net), gross: baht(r.gross), net: baht(r.net),
    must: !!r.must, line: baht(r.base), pct: r.base ? Math.min(r.gross / r.base, 1) : 0, left: baht(Math.abs(r.tax - r.withheld)), refund: r.tax - r.withheld < 0, net0: r.net } : undefined;
  return Object.assign({ page: 'settings:tax', sections: secs, web }, base);
}
/* ---- rename a list item / change its emoji (Settings → category, account, travel, people lists) ---- */
let lf = null, renameQ = [];
const EMOJI_PICKS = ['🍜', '☕', '🛒', '🏠', '💡', '🛍️', '💊', '🎬', '🎁', '📚', '🚇', '🚕', '⛽', '✈️', '🍺', '🎮', '🐶', '💼', '📈', '💰', '💳', '🏦', '🧾', '🧴'];
const firstGlyph = str => { str = String(str || '').trim(); if (!str) return ''; try { const sg = new Intl.Segmenter(undefined, { granularity: 'grapheme' }); for (const x of sg.segment(str)) return x.segment; } catch (e) { /* older browsers */ } return Array.from(str)[0] || ''; };
function openListEdit(sub, i) {
  const raw = (draft[sub] || [])[i]; if (raw === undefined) return;
  const it = parseItem(raw);
  lf = { sub, i, orig: it.name, icon: it.icon, name: it.name, logo: sub === 'accounts' ? logoOf(it.name) : (styleOf(sub, it.name).img || ''), tint: CAT_SUBS.includes(sub) ? (styleOf(sub, it.name).c || '') : '', subs: sub === 'expense' ? subcatsOf(it.name).slice() : null, sacc: sub === 'accounts' ? (subAccts()[it.name] || []).slice() : null, q: '', col: null, grp: (ICON_LIST.find(x => x.sym === symOf(it.icon)) || { g: 'food' }).g };
  if (lf.sacc) { lf.saccOn = lf.sacc.length > 0; lf.hid = hidA(it.name); lf.hidSubs = lf.sacc.filter(x => hidA(it.name + SUBSEP + x)); }
  formSession++; pushChrome();
}
function iconMatches() {
  const q = lf.q.trim().toLowerCase(), seen = new Set();
  const ws = q ? q.split(/\s+/) : [];
  return ICON_LIST.filter(x => !seen.has(x.sym) && ws.every(w => x.sym.includes(w) || x.kw.includes(w)) && seen.add(x.sym));
}
/* Reminders-style picker: a big preview, 12 colour circles, then one grid of icon circles (the search box narrows it) */
function iconSections() {
  const col = !IOSN && lf.tint && /^#[0-9A-Fa-f]{6}$/.test(lf.tint) ? 'c' + lf.tint.slice(1) : lf.col != null ? lf.col : (lf.icon ? colOf(lf.icon) : '10'), found = iconMatches();   // web: the category's own colour wins
  return [
    { header: { title: 'Icon' }, rows: [{ type: 'iconprev', icon: symOf(lf.icon) ? 'sf:' + symOf(lf.icon) + '@' + col : (iconOut(lf.icon) || 'sf:tag.fill@' + col) }] },
    ...(!IOSN && CAT_SUBS.includes(lf.sub) ? [] : [{ rows: [{ type: 'swatches', id: 'lcol', sel: String(col) }] }]),   // web: the Colour section above already colours the icon
    { footer: found.length ? '' : 'No icons found', rows: [
      { type: 'field', id: 'lsearch', left: true, kbd: 'text', value: lf.q, placeholder: 'Search icons' },
      { type: 'symgrid', id: 'lsym', sel: symOf(lf.icon), col, items: found.map(x => x.sym) }] }
  ];
}
function listForm() {
  const secs = [
    { header: { title: 'Name' }, footer: lf.orig !== lf.name.trim() ? 'Past entries keep the old name. Stars, budgets and tax settings follow the new one.' : '', rows: [{ type: 'field', id: 'lname', left: true, kbd: 'text', value: lf.name, placeholder: 'Name' }] },
    ...(CAT_SUBS.includes(lf.sub) ? [{ _pane: 'icon', header: { title: 'Colour' }, footer: 'Colour of the icon tile on entries. Tap the chosen one again to go back to automatic.',
      rows: [(() => { const it = CAT_HEX.concat(lf.tint && !CAT_HEX.includes(lf.tint) ? [lf.tint] : []); return { type: 'skins', id: 'lcolw', sel: lf.tint, items: it, hex: Object.fromEntries(it.map(c => [c, c])), custom: true }; })()] },
      { _pane: 'photo', header: { title: 'Your own picture' }, footer: 'Optional. A picture you upload is shown instead of the icon.',
        rows: [{ type: 'photo', id: 'lgpick', tap: true, logo: true, photo: lf.logo, title: 'Add a picture' }].concat(lf.logo ? [{ type: 'button', id: 'lgrm', title: 'Remove picture', glass: true }] : []) }] : []),
    ...(lf.sub === 'accounts' ? [{ header: { title: 'Bank logo' }, footer: 'Optional. Choose a logo you saved from the bank. Without one, the first letter of the name is shown.',
      rows: [{ type: 'photo', id: 'lgpick', tap: true, logo: true, photo: lf.logo, title: 'Add a logo' }].concat(lf.logo ? [{ type: 'button', id: 'lgrm', title: 'Remove logo', glass: true }] : []) },
      { header: { title: 'Or choose a bank' }, rows: [{ type: 'chips', id: 'lbank', sel: Object.keys(BANK_LOGO).find(b => BANK_LOGO[b] === lf.logo) || '', items: Object.keys(BANK_LOGO).map(b => ({ v: b, n: b, logo: BANK_LOGO[b] })) }] }] : lf.sub === 'people' && !IOSN ? [{ header: { title: 'Picture' }, rows: [{ type: 'pavrow', name: lf.orig }] }] : !IOSN && window.LMSYM ? iconSections().map(x => Object.assign(x, { _pane: 'icon' })) : IOSN ? iconSections().concat([{ header: { title: 'Or type an emoji' }, footer: 'Type any emoji you like. It replaces the icon above.', rows: [{ type: 'field', id: 'lemoji', left: true, kbd: 'text', value: lf.icon && !String(lf.icon).startsWith('sf:') ? lf.icon : '', placeholder: '🙂' }] }]) : [{ header: { title: 'Emoji' }, footer: 'Pick one or type your own. Leave it empty for none.', rows: [
      { type: 'field', id: 'lemoji', left: true, kbd: 'text', value: iconOut(lf.icon), placeholder: '🙂' },
      { type: 'chips', id: 'lemo', sel: lf.icon, items: EMOJI_PICKS.map(e => ({ v: e, n: e })) }] }]),
    ...(lf.sacc ? [(() => { const th = curLang() === 'th';
      return { header: { title: th ? 'บัญชีย่อย' : 'Sub-accounts' },
        footer: lf.saccOn ? (th ? 'เช่น กระเป๋าใน MAKE แต่ละบัญชีย่อยมียอดของตัวเอง เลือกได้ตอนจดรายการและโอนเงิน หน้ายอดเงินจะแสดงยอดรวม แตะชื่อเพื่อลบ' : 'Like the pockets in MAKE. Each has its own balance and can be picked when you add or transfer; Balance shows the total. Tap one to remove it.')
          : (th ? 'เปิดถ้าบัญชีนี้แบ่งเงินเป็นกระเป๋าย่อย' : 'Turn on if this account keeps money in pockets.'),
        rows: [{ type: 'switch', id: 'lsacc', title: th ? 'มีบัญชีย่อย' : 'Has sub-accounts', on: !!lf.saccOn }].concat(lf.saccOn ? lf.sacc.map((n, k) => ({ type: 'row', id: 'lsaccdel:' + k, tap: true, title: n, value: '✕' }))
          .concat([{ type: 'field', id: 'lsaccadd', commit: true, kbd: 'text', value: '', placeholder: th ? 'เพิ่มบัญชีย่อย…' : 'Add sub-account…' }]) : []) }; })()] : []),
    ...(lf.sacc ? [(() => { const th = curLang() === 'th';
      return { header: { title: th ? 'ซ่อนยอดเงิน' : 'Hide the balance' },
        footer: th ? 'ยอดที่ซ่อนจะขึ้นเป็น ฿**** ทุกเครื่องที่ล็อกอิน แตะการ์ดเพื่อดูยอดจริง ส่วนรายการรับจ่ายยังเห็นปกติ' : 'A hidden balance shows as ฿**** on every device you sign in on. Tap its card to see it. Entries still show their amounts.',
        rows: [{ type: 'switch', id: 'lhid', title: lf.saccOn && lf.sacc.length ? (th ? 'บัญชีหลัก' : 'Main') : (th ? 'ซ่อนยอดบัญชีนี้' : 'Hide this balance'), on: !!lf.hid }]
          .concat(lf.saccOn ? lf.sacc.map(n => ({ type: 'switch', id: 'lhids:' + n, title: n, on: lf.hidSubs.includes(n) })) : []) }; })()] : []),
    ...(lf.subs ? [{ header: { title: 'Subcategories' }, footer: 'Optional. Pick one when you add an expense, e.g. Food › Dining out. Tap one to remove it.',
      rows: lf.subs.map((n, k) => ({ type: 'row', id: 'lsubdel:' + k, tap: true, title: n, value: '✕' }))
        .concat([{ type: 'field', id: 'lsubadd', commit: true, kbd: 'text', value: '', placeholder: 'Add subcategory…' }]) }] : []),
    { rows: [{ type: 'button', id: 'ldel', title: 'Delete this item', style: 'danger' }] }
  ];
  // web: an icon or your own picture — tabs under the name, and only the chosen one is shown
  if (!IOSN && window.LMSYM && CAT_SUBS.includes(lf.sub)) {
    const pane = lfPane();
    const kept = secs.filter(x => !x._pane || x._pane === pane);
    kept.splice(1, 0, { rows: [{ type: 'seg', id: 'lpane', plain: true, sel: pane, items: segItems([['icon', 'Icon'], ['photo', 'Your own picture']]) }] });
    return { page: 'form-list-' + formSession, colors: formColors('trv'), nonce: screenNonce, sections: kept };
  }
  return { page: 'form-list-' + formSession, colors: formColors('trv'), nonce: screenNonce, sections: secs };
}
const lfPane = () => lf.pane || (lf.logo ? 'photo' : 'icon');
const lfNameTaken = () => (draft[lf.sub] || []).some((x, k) => k !== lf.i && parseItem(x).name.toLowerCase() === lf.name.trim().toLowerCase());
const lfComplete = () => !!lf && lf.name.trim().length > 0 && !lfNameTaken();
function lfAction(kind, v) {
  const o = (v && typeof v === 'object') ? v : {};
  if (kind === 'seg' && o.id === 'lpane') { lf.pane = String(o.v); formSession++; return; }
  if (kind === 'commit' && (o.id === 'lsaccadd' || o.id === 'lsubadd')) kind = 'field';   // the web sends a typed-and-done field as a commit
  if (kind === 'field') {
    if (o.id === 'lname') lf.name = String(o.v);
    else if (o.id === 'lemoji') { lf.icon = firstGlyph(o.v); }
    else if (o.id === 'lsearch') lf.q = String(o.v);
    else if (o.id === 'lsaccadd' && lf.sacc) { const n = String(o.v).replace(/·/g, '').trim(); if (n && !lf.sacc.some(x => x.toLowerCase() === n.toLowerCase())) { lf.sacc.push(n); formSession++; } }
    else if (o.id === 'lsubadd' && lf.subs) { const n = String(o.v).trim(); if (n && !lf.subs.some(x => x.toLowerCase() === n.toLowerCase())) { lf.subs.push(n); formSession++; } }
  }
  else if (kind === 'toggle' && o.id === 'lsacc' && lf.sacc) { lf.saccOn = !!o.on; formSession++; }
  else if (kind === 'toggle' && o.id === 'lhid' && lf.sacc) lf.hid = !!o.on;
  else if (kind === 'toggle' && String(o.id).indexOf('lhids:') === 0 && lf.sacc) { const n = String(o.id).slice(6); lf.hidSubs = lf.hidSubs.filter(x => x !== n).concat(o.on ? [n] : []); }
  else if (kind === 'row' && lf.sacc && String(v).startsWith('lsaccdel:')) { lf.sacc.splice(Number(String(v).slice(9)), 1); formSession++; }
  else if (kind === 'row' && lf.subs && String(v).startsWith('lsubdel:')) { lf.subs.splice(Number(String(v).slice(8)), 1); formSession++; } else if (kind === 'chip') {
    if (o.id === 'lemo') { lf.icon = lf.icon === o.v ? '' : String(o.v); formSession++; }
    else if (o.id === 'lbank') { lf.logo = lf.logo === BANK_LOGO[o.v] ? '' : (BANK_LOGO[o.v] || ''); formSession++; }
    else if (o.id === 'lcolw') { const v = String(o.v).toUpperCase(); lf.tint = o.pick ? (/^#[0-9A-F]{6}$/.test(v) ? v : lf.tint) : (lf.tint === o.v ? '' : String(o.v)); formSession++; }
    else if (o.id === 'lgrp') { lf.grp = String(o.v); lf.q = ''; formSession++; }
    else if (o.id === 'lcol') { lf.col = String(o.v); const s = symOf(lf.icon); if (s) lf.icon = 'sf:' + s + '@' + lf.col; }
    else if (o.id === 'lsym') {
      const cur = symOf(lf.icon), x = ICON_LIST.find(z => z.sym === o.v);
      lf.icon = cur === o.v ? '' : 'sf:' + o.v + '@' + (lf.col != null ? lf.col : String(x ? x.c : 10));
    }
  }
  else if (kind === 'row' && v === 'lgpick') { const hh = chromeH(); if (hh) hh.postMessage({ photo: 128 }); }
  else if (kind === 'button') { if (v === 'ldel') deleteListItem(); else if (v === 'lgrm') { lf.logo = ''; formSession++; } }
}
async function deleteListItem() {
  const f = lf; if (!f) return;
  const r = await askAlert('Delete this item?', 'Past entries are not changed.', [{ id: 'del', title: 'Delete', style: 'destructive' }, { id: 'no', title: 'Cancel', style: 'cancel' }]);
  if (r !== 'del' || lf !== f) return;
  if (draft[f.sub]) draft[f.sub].splice(f.i, 1);
  if (f.sub === 'accounts' && subAccts()[f.orig]) { const sa = Object.assign({}, subAccts()); delete sa[f.orig]; settings = Object.assign({}, settings, { subaccts: sa }); pushSettings(); }
  lf = null; persistLists(); render(); toast('Deleted');
}
function saveListEdit() {
  if (!lfComplete()) { if (lf && lfNameTaken()) toast('Already in the list'); lf = null; pushChrome(); return; }
  const name = lf.name.trim(), raw = (lf.icon && lf.sub !== 'accounts' ? lf.icon + ' ' : '') + name;
  if (lf.pane === 'icon' && CAT_SUBS.includes(lf.sub)) lf.logo = '';   // the Icon tab was chosen: the picture goes
  draft[lf.sub][lf.i] = raw;
  if (lf.subs) {
    const sc = Object.assign({}, settings.subcats || {}); delete sc[lf.orig]; if (lf.subs.length) sc[name] = lf.subs.slice();
    if (JSON.stringify(sc) !== JSON.stringify(settings.subcats || {})) { settings = Object.assign({}, settings, { subcats: sc }); pushSettings(); }
  }
  if (lf.sacc) {   // hidden balances follow the account's (and its sub-accounts') names
    const o = lf.orig, keep = (settings.hideAcc || []).filter(n => n !== o && n.indexOf(o + SUBSEP) !== 0);
    const subsOn = lf.saccOn ? lf.sacc : [];
    const hz = keep.concat(lf.hid ? [name] : [], subsOn.filter(x => lf.hidSubs.includes(x)).map(x => name + SUBSEP + x));
    if (JSON.stringify(hz) !== JSON.stringify(settings.hideAcc || [])) { settings = Object.assign({}, settings, { hideAcc: hz }); pushSettings(); }
  }
  if (lf.sacc) {   // sub-accounts follow the account's name; off keeps none (past entries keep their account names)
    const sa = Object.assign({}, subAccts()); delete sa[lf.orig]; if (lf.saccOn && lf.sacc.length) sa[name] = lf.sacc.slice();
    if (JSON.stringify(sa) !== JSON.stringify(subAccts())) { settings = Object.assign({}, settings, { subaccts: sa }); pushSettings(); }
  }
  if (lf.sub === 'accounts' && ((lf.logo || '') !== logoOf(lf.orig) || name !== lf.orig)) {
    const lg = Object.assign({}, settings.logos || {}); delete lg[lf.orig]; if (lf.logo) lg[name] = lf.logo;
    settings = Object.assign({}, settings, { logos: lg }); pushSettings();
  }
  if (CAT_SUBS.includes(lf.sub)) {
    const o = styleOf(lf.sub, lf.orig), cs = Object.assign({}, settings.cstyle || {}); delete cs[lf.sub + '|' + lf.orig];
    if (lf.tint || lf.logo) cs[lf.sub + '|' + name] = Object.assign({}, lf.tint ? { c: lf.tint } : {}, lf.logo ? { img: lf.logo } : {});
    if (JSON.stringify(cs) !== JSON.stringify(settings.cstyle || {})) { settings = Object.assign({}, settings, { cstyle: cs }); pushSettings(); }
  }
  if (name !== lf.orig) renameQ.push({ sub: lf.sub, from: lf.orig, to: name });
  lf = null; persistLists(); render(); toast('Saved');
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
  card.hidden = ui.range !== 'month' && ui.range !== 'week';
  if (card.hidden) return;
  const b = budgets();
  $('#budEdit').textContent = ui.budEdit ? 'Done' : 'Set budget';
  if (ui.budEdit) {
    const row = (label, key, val) => `<div class="brow"><div class="mid"><div class="t">${esc(label)}</div></div>
      <input class="open-in" type="text" inputmode="decimal" autocomplete="off" placeholder="No limit" data-bud="${esc(key)}" value="${val || ''}" aria-label="Monthly budget for ${esc(label)}"></div>`;
    $('#budBody').innerHTML = row('Total (all spending)', '__total__', b.total) + row('Weekly (all spending)', '__week__', b.week) + budgetNames().map(n => row(n, n, b.cats[n])).join('');
    $('#budHint').textContent = 'Monthly limits in baht. Leave a field empty for no limit.';
    return;
  }
  const spentBy = {};
  xp(exp).forEach(t => { const k = t.travel ? TRAVEL : (tn(t.category) || NONE); spentBy[k] = (spentBy[k] || 0) + t.amount; });
  const rows = [];
  if (ui.range === 'week') {
    $('#budBody').innerHTML = b.week ? progHTML('This week', expSum, b.week) : '<div class="empty">No weekly budget yet</div>';
    $('#budHint').textContent = ''; return;
  }
  const ymv = (() => { const q = periodOf(ui.range, ui.anchor); return q.y + '-' + pad(q.m + 1); })();
  if (b.total) rows.push(progHTML('Total', expSum, b.total + budCarry('__total__', ymv, b)));
  Object.keys(b.cats).forEach(k => { if (Number(b.cats[k]) > 0) rows.push(progHTML(k, spentBy[k] || 0, Number(b.cats[k]) + budCarry(k, ymv, b))); });
  $('#budBody').innerHTML = rows.length ? rows.join('') : '<div class="empty">No budget yet — set one to keep on track</div>';
  $('#budHint').textContent = rows.length ? '' : 'Tap “Set budget” to add monthly limits per category.';
}
function commitBudget() {
  const cats = {};
  let total = 0, week = 0;
  $$('#budBody input[data-bud]').forEach(i => {
    const raw = (ui.budDraft && i.dataset.bud in ui.budDraft) ? ui.budDraft[i.dataset.bud] : i.value;   // the iPhone app keeps typed values in budDraft
    const v = parseAmount(raw);
    if (i.dataset.bud === '__total__') total = v; else if (i.dataset.bud === '__week__') week = v; else if (v > 0) cats[i.dataset.bud] = v;
  });
  const roll = {}, rd = ui.budRoll || budgets().roll;
  Object.keys(rd).forEach(k => { if (k === '__total__' ? total > 0 : cats[k] > 0) roll[k] = rd[k]; });
  const sd = ui.budDraft && '__start__' in ui.budDraft ? Math.round(parseAmount(ui.budDraft.__start__)) : monthStart();
  const start = sd >= 1 && sd <= 31 ? sd : 1;
  settings = Object.assign({}, settings, { budgets: { total, week, cats, roll, start } });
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
    const s0 = parseYmd(p.s), nd = Math.round((parseYmd(p.e) - s0) / 864e5) + 1;
    return { title: 'Daily this month', buckets: Array.from({ length: nd }, (_, i) => {
      const d = addDays(s0, i), k = ymd(d), n = d.getDate();
      return { label: n === 1 || n % 5 === 0 ? String(n) : '', full: F_FULL.format(d), cur: k === t,
        e: sum(exp.filter(x => x.date === k)), i: sum(inc.filter(x => x.date === k)) };
    }) };
  }
  if (ui.range === 'quarter') {   // a bar per week, labelled with the date it starts
    const s0 = parseYmd(p.s), nd = Math.round((parseYmd(p.e) - s0) / 864e5) + 1;
    return { title: 'Weekly this quarter', buckets: Array.from({ length: Math.ceil(nd / 7) }, (_, i) => {
      const a = addDays(s0, i * 7), ks = ymd(a), ke = ymd(addDays(a, 6)) > p.e ? p.e : ymd(addDays(a, 6));
      return { label: (i === 0 || addDays(a, -7).getMonth() !== a.getMonth()) ? F_M.format(a) : '', full: F_DM.format(a) + ' – ' + F_DM.format(parseYmd(ke)), cur: ks <= t && t <= ke,
        e: sum(exp.filter(x => x.date >= ks && x.date <= ke)), i: sum(inc.filter(x => x.date >= ks && x.date <= ke)) };
    }) };
  }
  return { title: 'Monthly this year', buckets: Array.from({ length: 12 }, (_, m) => {
    const pre = `${p.y}-${pad(m + 1)}`;
    const now = new Date();
    return { label: F_M.format(new Date(p.y, m, 1)), full: F_M.format(new Date(p.y, m, 1)) + ' ' + p.y,
      cur: now.getFullYear() === p.y && now.getMonth() === m,
      e: sum(exp.filter(x => cycKey(x.date) === pre)), i: sum(inc.filter(x => cycKey(x.date) === pre)) };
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
    $('#catList').innerHTML = compHTML(groupSum(xp(exp), t => t.travel ? TRAVEL : (tn(t.category) || NONE)), expSum);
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
      const mi = sum(inc.filter(x => cycKey(x.date) === pre)), me = sum(exp.filter(x => cycKey(x.date) === pre));
      if (!mi && !me) continue;
      any = true;
      html += `<div class="mrow"><span>${esc(F_M.format(new Date(p.y, m, 1)))}</span><span class="i">${money(mi)}</span><span class="e">${money(me)}</span><span>${money(mi - me)}</span></div>`;
    }
    dc.innerHTML = any ? html : '<div class="empty">No entries this year</div>';
  } else {
    $('#detailTitle').textContent = 'Entries (' + inRange.length + ')';
    if (!inRange.length) dc.innerHTML = '<div class="empty">Nothing here yet. Add your first one!</div>';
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
/* ---------- receipt photos ----------
   A small JPEG (about 100 KB) per entry, kept in Firestore at users/{uid}/receipts/{entryId}, apart from the entries so syncing
   stays light. The entry only carries rc: 1. Firestore is reached over its REST API with the signed-in user's token, so the same
   security rules apply. A photo that cannot be uploaded yet waits on this device and goes up on the next sync. */
let entryReceipt = '';
const rcCache = {};
const fsBase = () => 'https://firestore.googleapis.com/v1/projects/' + FIREBASE_CONFIG.projectId + '/databases/(default)/documents/';
// path ':commit' is a batch of writes (POST to documents:commit)
async function fsRest(method, path, body) {
  const u = fb && fb.auth && fb.auth.currentUser;
  if (!u) throw new Error('signed-out');
  const tok = await u.getIdToken();
  const r = await fetch(path.charAt(0) === ':' ? fsBase().replace(/\/$/, '') + path : fsBase() + path, { method, headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('firestore ' + r.status);
  return method === 'DELETE' ? true : r.json();
}
const rcPend = () => LS.get('rcPend', []);
function rcPendSet(list) { LS.set('rcPend', list); }
async function receiptPut(id, data) {
  rcCache[id] = data;
  try {
    if (!fbUser) throw new Error('offline');
    await fsRest('PATCH', 'users/' + fbUser.uid + '/receipts/' + id, { fields: { img: { stringValue: data } } });
    try { localStorage.removeItem('rc:' + id); } catch (e) {}
    rcPendSet(rcPend().filter(x => x !== id));
  } catch (e) {
    LS.set('rc:' + id, data);
    if (!rcPend().includes(id)) rcPendSet(rcPend().concat([id]));
  }
}
async function receiptGet(id) {
  if (rcCache[id]) return rcCache[id];
  const local = LS.get('rc:' + id, '');
  if (local) return (rcCache[id] = local);
  if (!fbUser) return '';
  try {
    const d = await fsRest('GET', 'users/' + fbUser.uid + '/receipts/' + id);
    const v = (d && d.fields && d.fields.img && d.fields.img.stringValue) || '';
    if (v) rcCache[id] = v;
    return v;
  } catch (e) { return ''; }
}
async function receiptDel(id) {
  delete rcCache[id];
  try { localStorage.removeItem('rc:' + id); } catch (e) {}
  rcPendSet(rcPend().filter(x => x !== id));
  try { if (fbUser) await fsRest('DELETE', 'users/' + fbUser.uid + '/receipts/' + id); } catch (e) { /* leftover photo: harmless */ }
}
async function receiptFlush() {
  if (!fbUser) return;
  for (const id of rcPend()) { const d = LS.get('rc:' + id, ''); if (d) await receiptPut(id, d); else rcPendSet(rcPend().filter(x => x !== id)); }
}
/* Settings are one document in the account. A device may hold an older copy (it last synced before a change made on another
   device), so a settings upload never replaces the account's copy whole: keys this device did not change since it last
   pulled (settingsBase) keep the account's value. */
let settingsPulled = false, tourPending = false;
/* Preferences (theme, colours, language, first day of the week, summaries, haptics…) are kept in the account as settings.prefs,
   so signing in again or on another browser keeps them. Device-only things (Face ID, notifications, backend address) stay here. */
const PREF_KEYS = ['skin', 'outfit', 'lang', 'weekStart', 'sumWeek', 'sumMonth', 'haptics'];
var prefsLive = false;   // true once this run has read the account's settings (var: saveCfg can run before the sync code is set up)
const prefsPick = () => { const o = {}; PREF_KEYS.forEach(k => { if (cfg[k] !== undefined) o[k] = cfg[k]; }); return o; };
function prefsToAccount() {
  if (!prefsLive || !fbUser) return;
  const p = prefsPick();
  if (sameJ(p, settings.prefs || {})) return;
  settings = Object.assign({}, settings, { prefs: p }); pushSettings();
  clearTimeout(prefsToAccount.t); prefsToAccount.t = setTimeout(() => sync(), 1500);
}
function setWeekStart(v) { cfg.weekStart = Number(v) === 0 ? 0 : 1; saveCfg(); markSettingsSegs(); }
function accountPrefs() {
  const p = settings.prefs;
  if (p && typeof p === 'object') {
    const old = prefsPick(), nx = Object.assign({}, cfg);
    PREF_KEYS.forEach(k => { if (p[k] !== undefined) nx[k] = p[k]; });
    if (!sameJ(old, PREF_KEYS.reduce((o, k) => (nx[k] !== undefined && (o[k] = nx[k]), o), {}))) {
      cfg = nx; LS.set('cfg', cfg);
      document.documentElement.lang = curLang(); applyTheme(); colorCache.key = ''; screenNonce++;
      markSettingsSegs(); try { render(); } catch (e) { /* ignore */ }
      if (typeof pushChrome === 'function') pushChrome();
    }
    prefsLive = true;
  } else {   // the account has none yet: this browser's choices become the account's
    prefsLive = true;
    if (settings.weekStart === 0 || settings.weekStart === 1) { cfg.weekStart = settings.weekStart; LS.set('cfg', cfg); markSettingsSegs(); }   // kept on its own by an earlier version
    settings = Object.assign({}, settings, { prefs: prefsPick() }); pushSettings(); setTimeout(() => sync(), 0);
  }
}
const baseKey = () => 'settingsBase:' + (fbUser ? fbUser.uid : '');
const sameJ = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const plainObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
function mergeSettings(local, server, base) {
  const out = Object.assign({}, server);
  Object.keys(local).forEach(k => {
    if (!(k in server)) out[k] = local[k];                       // new here: keep it
    else if (base && !sameJ(local[k], base[k])) {               // changed here since the last pull
      if (plainObj(local[k]) && plainObj(server[k]) && plainObj(base[k])) out[k] = mergeSettings(local[k], server[k], base[k]);   // per entry (logos, budgets…)
      else out[k] = local[k];
    }
  });
  if (base) Object.keys(base).forEach(k => { if (!(k in local) && sameJ(base[k], server[k])) delete out[k]; });   // removed here
  if (!base) Object.assign(out, keepLocalOnly(server));         // no record of the last pull: only add what the account lacks
  return out;
}
function keepLocalOnly(server) {   // bank logos are pictures added by hand: keep ones this device has and the account lost
  const lg = settings.logos, sl = server.logos || {}, base = LS.get(baseKey(), null), bl = (base && base.logos) || {};
  if (!lg || typeof lg !== 'object') return {};
  // a logo the account lacks is kept, unless this device already knew the account had it (then it was removed on purpose elsewhere)
  const add = {};
  Object.keys(lg).forEach(n => { if (typeof lg[n] === 'string' && typeof sl[n] !== 'string' && bl[n] !== lg[n]) add[n] = lg[n]; });
  return Object.keys(add).length ? { logos: Object.assign({}, sl, add) } : {};
}
async function mergePendingSettings() {
  if (!fb || !fbUser) return;
  const op = queue.find(o => o.op === 'saveSettings');
  if (!op) return;
  let sv;
  try {
    const st = await withTimeout(fb.getDoc(fb.settingsDoc(fbUser.uid)), 15000);
    if (!st.exists()) return;
    sv = JSON.parse(st.data().json) || {};
  } catch (e) { return; }
  const merged = mergeSettings(op.settings || {}, sv, LS.get(baseKey(), null));
  op.settings = merged; saveQueue();
  settings = merged; saveSettingsLocal();
}
async function sync(manual) {
  if (!hasBackend()) { setSync('unset'); return; }
  if (fbUser && rcPend().length) receiptFlush();
  if (syncing) return;
  syncing = true;
  setSync('busy');
  try {
    await mergePendingSettings();
    const f = await flush();
    if (f === 'auth' || f === 'err') statInc('sync_fail');
    if (f === 'auth') { setSync('err', fbUser ? 'Sign in again' : 'Wrong key'); if (manual) toast(fbUser ? 'Please sign in again' : "Secret key doesn't match Code.gs"); return; }
    if (f === 'err') { setSync('err', 'Server error'); return; }
    if (f === 'net') { setSync('warn', queue.length ? pendingText() : 'Offline'); return; }

    const pullAt = Date.now();
    let res = await backendGet();
    if (!res.ok) { statInc('sync_fail'); setSync('err', res.error === 'unauthorized' ? (fbUser ? 'Sign in again' : 'Wrong key') : 'Error'); return; }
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

    const sv = res.settings || {};
    // Safety: the first time this device syncs with this account, the saved settings in the account always win. A settings upload
    // queued on a device that never pulled them (cleared storage, new browser) holds only defaults and would overwrite the real ones.
    const pulledKey = fbUser ? 'settingsPulled:' + fbUser.uid : '';
    if (fbUser && !LS.get(pulledKey, false) && Object.keys(sv).length) { queue = queue.filter(o => o.op !== 'saveSettings'); saveQueue(); }
    const hasPendingSettings = queue.some(o => o.op === 'saveSettings');
    if (!hasPendingSettings) {
      if (Object.keys(sv).length) {
        const keep = keepLocalOnly(sv);   // e.g. bank logos only this device still has, after an older copy was saved over them
        const m = migrate(Object.assign({}, DEFAULTS, sv, keep));
        settings = m.s;
        saveSettingsLocal();
        if (m.changed || Object.keys(keep).length) { queue.push({ op: 'saveSettings', settings }); saveQueue(); await flush(); }
        if (pulledKey) LS.set(pulledKey, true);
      } else if (!fbUser || res.settingsMissing) {   // only a really empty account / sheet gets this device's settings; never when a read merely failed
        queue.push({ op: 'saveSettings', settings }); saveQueue();   // brand-new sheet → upload defaults
        await flush();
        if (pulledKey) LS.set(pulledKey, true);
      }
    }
    if (fbUser && !queue.some(o => o.op === 'saveSettings')) LS.set(baseKey(), settings);   // what the account holds now
    settingsPulled = true;
    if (fbUser) accountPrefs();
    if (tourPending) { tourPending = false; window.LMTOUR.done(); }
    if (fbUser && LS.get('settingsPulled:' + fbUser.uid, false) && autoBankLogos()) { await flush(); render(); }
    setSync(queue.length ? 'warn' : 'ok', queue.length ? pendingText() : undefined);
    statInc('sync_ok'); statFlush(manual);
    if (fbUser) { linePullAt = pullAt; if (!lineSt.got) lineLoad().then(() => lineSnapPush(pullAt)); else lineSnapPush(pullAt); }
    if (manual) toast('All synced');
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
  sub: t.sub || '', note: t.note || '', travel: t.travel ? 1 : 0, createdAt: t.createdAt || new Date().toISOString(), rc: t.rc ? 1 : 0,
  ...(t.fc && t.fa > 0 ? { fc: String(t.fc), fa: Number(t.fa) } : {}),
  ...(isSplit(t) ? { splits: t.splits.map(p => ({ c: String(p.c || ''), a: Number(p.a) || 0 })) } : {})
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
    let sv = {}; if (st.exists()) { try { sv = JSON.parse(st.data().json) || {}; } catch (e) { return { ok: false, error: 'settings unreadable' }; } }   // unreadable is not the same as empty: never upload defaults over it
    return { ok: true, tx: list, settings: sv, settingsMissing: !st.exists() };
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
      if (fbUser && !was) { if (cfg.url) { cfg.sheetUrl = cfg.url; cfg.url = ''; saveCfg(); } sync(); setTimeout(() => frRefresh(true), 1500); }
      if (!fbUser && was) { frState = { list: [], reqs: [], got: 0 }; frOut = []; frSave(); LS.set('frPub', ''); grState = { list: [], got: 0 }; grSave(); }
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
    if (acct.mode === 'up') setupStart();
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
    try {   // a Google account created just now (creation time = sign-in time) is a new person: show the first-run setup
      const m = fb.auth && fb.auth.currentUser && fb.auth.currentUser.metadata;
      if (m && m.creationTime && m.lastSignInTime && Math.abs(new Date(m.lastSignInTime) - new Date(m.creationTime)) < 15000) setupStart();
    } catch (e) { /* not new, or unknown: skip the setup */ }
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
  if (cfg.daily) { try { await remWebSub(false); } catch (e) {} cfg.daily = false; saveCfg(); LS.set('remLast', ''); }
  try { await fb.signOut(); } catch (e) { toast("Couldn't sign out"); return; }
  tx = []; queue = []; settings = migrate(Object.assign({}, DEFAULTS)).s;
  prefsLive = false; settingsPulled = false;
  saveTx(); saveQueue(); saveSettingsLocal();
  ui.settingsSub = '';
  acct.step = 'welcome'; acct.msg = ''; acct.pass = '';
  setup = null; LS.set('setupState', null);
  setSync('unset');
  showPage('entry');
  render();
  toast('Signed out');
}
/* Delete account: removes every entry and the settings in Firestore, then the sign-in itself. Firebase only allows this soon
   after a sign-in, so an older session is asked to sign in again first (nothing is deleted in that case). */
async function acctDelete() {
  const u = fb && fb.auth && fb.auth.currentUser;
  if (!u || !fbUser) return;
  const r1 = await askAlert('Delete your account?', 'All your entries, lists, bills, debts, goals and settings will be deleted from the account and from this iPhone. This cannot be undone.',
    [{ id: 'ok', title: 'Delete account', style: 'destructive' }, { id: 'no', title: 'Cancel', style: 'cancel' }]);
  if (r1 !== 'ok') return;
  const last = Date.parse((u.metadata && u.metadata.lastSignInTime) || '') || 0;
  if (Date.now() - last > 4 * 60 * 1000) {
    await askAlert('Sign in again first', 'For your safety, deleting an account needs a fresh sign-in. Sign out, sign in again, then delete within a few minutes.', [{ id: 'ok', title: 'OK' }]);
    return;
  }
  const r2 = await askAlert('Are you sure?', 'This is the last step. Your data cannot be brought back.',
    [{ id: 'ok', title: 'Delete forever', style: 'destructive' }, { id: 'no', title: 'Cancel', style: 'cancel' }]);
  if (r2 !== 'ok') return;
  toast('Deleting…');
  try {
    const uid = fbUser.uid;
    const snap = await fb.getDocs(fb.txCol(uid));
    const ids = []; snap.forEach(d => ids.push(d.id));
    for (let i = 0; i < ids.length; i += 400) {
      const b = fb.writeBatch(fb.db);
      ids.slice(i, i + 400).forEach(id => b.delete(fb.txDoc(uid, id)));
      await b.commit();
    }
    for (const sid of Object.values(payLinks())) { try { await fsRest('DELETE', 'shares/' + sid); } catch (e) {} }
    for (const t of tx.filter(x => x.rc)) { try { await fsRest('DELETE', 'users/' + uid + '/receipts/' + t.id); } catch (e) {} }
    try { await fsRest('DELETE', 'act/' + uid); } catch (e) {}
    try { await fsRest('DELETE', 'rem/' + uid); } catch (e) {}
    await fb.deleteDoc(fb.settingsDoc(uid));
    await u.delete();
  } catch (e) {
    if (/requires-recent-login/.test(String(e && e.code))) toast('Sign out and sign in again, then try once more');
    else toast("Couldn't delete the account" + (e && e.code ? ' (' + e.code + ')' : ''));
    return;
  }
  tx = []; queue = []; settings = migrate(Object.assign({}, DEFAULTS)).s;
  prefsLive = false; settingsPulled = false;
  saveTx(); saveQueue(); saveSettingsLocal();
  cfg.faceLock = false; cfg.notify = false; cfg.daily = false; saveCfg(); scheduleReminders();
  ui.settingsSub = '';
  acct.step = 'welcome'; acct.msg = ''; acct.pass = '';
  setup = null; LS.set('setupState', null);
  setSync('unset');
  showPage('entry');
  render();
  toast('Account deleted');
}
function accountModel(base) {
  const secs = [];
  if (fbUser) {
    secs.push({ header: { title: 'Signed in' }, footer: 'Your entries and settings sync to this account.', rows: [{ type: 'note', text: fbUser.email }] });
    secs.push({ rows: [{ type: 'button', id: 'syncnow', title: 'Sync now', glass: true }] });
    secs.push({ rows: [{ type: 'button', id: 'signout', title: 'Sign out', style: 'danger', glass: true }] });
    secs.push({ footer: 'Deletes your account and every entry, list and setting in it. This cannot be undone. Save a backup first if you want to keep your data.', rows: [{ type: 'button', id: 'delacct', title: 'Delete account', style: 'danger' }] });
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

/* ================= usage stats for the admin page (admin.html) =================
   Counts only: never an amount, a note, a name or a category. Two documents:
   - stats/{YYYYMMDD}: day totals for everyone (entries by where they were made, by hour, sync and slip-reading results, errors)
   - act/{uid}: one per person: first day, platform, app version, active days (with how many entries), features used, banks
   Counts wait on this device and go up with the next sync, at most every 10 minutes. Preview sites and local copies count nothing. */
const STAT_OFF = /--/.test(location.hostname) || /^(localhost|127\.0\.0\.1)$/.test(location.hostname) || location.protocol === 'file:';
const dayKey = (d = new Date()) => ymd(d).replace(/-/g, '');
let statBuf = LS.get('statBuf', {});        // { YYYYMMDD: { e_add: 2, h19: 1, … } }
let statDays = LS.get('statDays', {});      // { YYYYMMDD: entries added on this device that day, not sent yet }
function statInc(k, n = 1) {
  if (STAT_OFF) return;
  const b = statBuf[dayKey()] || (statBuf[dayKey()] = {});
  b[k] = (b[k] || 0) + n; LS.set('statBuf', statBuf);
}
function statAdd(src, n = 1, noHour) {   // entries saved: where from, and the hour (not for imports)
  if (n > 0 && !noHour) remMark();
  if (STAT_OFF || !(n > 0)) return;
  statInc('e_' + src, n);
  if (!noHour) statInc('h' + new Date().getHours(), n);
  statDays[dayKey()] = (statDays[dayKey()] || 0) + n; LS.set('statDays', statDays);
}
function statUse(f) { missionDone(f); if (STAT_OFF) return; const u = LS.get('statUse', {}); u[f] = dayKey(); LS.set('statUse', u); }
window.LMSTAT = { use: statUse };
window.addEventListener('error', () => statInc('err'));
statInc('open');
function statPlatform() {
  if (IOS) return 'ios';
  return /iphone|ipad|android|mobile/i.test(navigator.userAgent) ? 'web-m' : 'web-d';
}
async function statVersion() {
  try { const k = (await caches.keys()).find(x => /^money-app-v\d+/.test(x)); return k ? k.replace('money-app-', '') : ''; } catch (e) { return ''; }
}
function statFeatures() {   // what this person has used: by the data it left (last 30 days where it has a date), plus the tools marked by statUse
  const since = ymd(addDays(new Date(), -30)), on = dayKey(), f = Object.assign({}, LS.get('statUse', {}));
  const recent = x => String(x.createdAt || x.date || '').slice(0, 10) >= since;
  if (tx.some(t => t.type === 'transfer' && recent(t))) f.transfer = on;
  if (tx.some(t => t.rc && recent(t))) f.receipt = on;
  if (subsList().some(x => !isCard(x))) f.subs = on;
  if (subsList().some(x => isCard(x))) f.install = on;
  if (debtsList().some(x => recent(x))) f.debts = on;
  if (debtsList().some(x => x.kind === 'split' && recent(x))) f.split = on;
  const bu = budgets(); if (bu.total > 0 || Object.keys(bu.cats).length) f.budget = on;
  if (Array.isArray(settings.goals) && settings.goals.length) f.goals = on;
  if (Object.keys(payLinks()).length) f.paylink = on;
  return f;
}
function statBanks() {
  const out = new Set(), byFile = {};
  Object.keys(BANK_LOGO).forEach(b => { byFile[BANK_LOGO[b]] = b; });
  const lg = settings.logos || {};
  accountNames().forEach(n => { const f = (typeof lg[n] === 'string' && byFile[lg[n]]) ? lg[n] : bankLogoFor(n); if (byFile[f]) out.add(byFile[f]); });
  return [...out];
}
const fsv = v => typeof v === 'number' ? { integerValue: String(Math.round(v)) } : typeof v === 'boolean' ? { booleanValue: v }
  : Array.isArray(v) ? { arrayValue: { values: v.map(fsv) } } : (v && typeof v === 'object') ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fsv(x)])) } } : { stringValue: String(v == null ? '' : v) };
let statLast = 0, statBusy = false;
async function statFlush(force) {
  if (STAT_OFF || !fbUser || statBusy || (!force && Date.now() - statLast < 10 * 60 * 1000)) return;
  const me0 = fb.auth.currentUser;
  if (me0 && /\+test@/i.test(me0.email || '')) { statBuf = {}; statDays = {}; LS.set('statBuf', {}); LS.set('statDays', {}); return; }   // the test account (name+test@…) is not counted
  statBusy = true;
  const buf = statBuf, days = statDays;
  statBuf = {}; statDays = {}; LS.set('statBuf', statBuf); LS.set('statDays', statDays);
  try {
    const root = 'projects/' + FIREBASE_CONFIG.projectId + '/databases/(default)/documents/';
    const today = dayKey();
    if (!(today in days)) days[today] = 0;      // opened today: an active day even without a new entry
    const u = fb.auth.currentUser, created = u && u.metadata && u.metadata.creationTime ? dayKey(new Date(u.metadata.creationTime)) : today;
    const me = { c: created, p: statPlatform(), v: await statVersion(), f: statFeatures(), b: statBanks(), z: JSON.stringify(settings).length,
      q: queue.length, n: tx.length, su: !!settings.setupDone, ls: new Date().toISOString() };
    const writes = [{
      update: { name: root + 'act/' + fbUser.uid, fields: Object.fromEntries(Object.entries(me).map(([k, v]) => [k, fsv(v)])) },
      updateMask: { fieldPaths: Object.keys(me) },
      updateTransforms: Object.keys(days).map(d => ({ fieldPath: 'd.k' + d, increment: { integerValue: String(days[d]) } }))
    }];
    Object.keys(buf).forEach(d => writes.push({ transform: { document: root + 'stats/' + d, fieldTransforms: Object.keys(buf[d]).map(k => ({ fieldPath: k, increment: { integerValue: String(buf[d][k]) } })) } }));
    await fsRest('POST', ':commit', { writes });
    statLast = Date.now();
  } catch (e) {     // put the counts back for the next try
    Object.keys(buf).forEach(d => { const b = statBuf[d] || (statBuf[d] = {}); Object.keys(buf[d]).forEach(k => { b[k] = (b[k] || 0) + buf[d][k]; }); });
    Object.keys(days).forEach(d => { statDays[d] = (statDays[d] || 0) + days[d]; });
    LS.set('statBuf', statBuf); LS.set('statDays', statDays);
  } finally { statBusy = false; }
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
/* monthly report as a PDF: built here as plain text blocks, drawn and paged by the iPhone app */
function exportReport(prev) {
  const h = chromeH();
  if (!NATIVE || !h) { toast('Reports need the app'); return; }
  const th = curLang() === 'th', now = new Date(), d0 = new Date(now.getFullYear(), now.getMonth() - (prev ? 1 : 0), 1);
  const y = d0.getFullYear(), m = d0.getMonth(), pre = `${y}-${pad(m + 1)}`;
  const mine = tx.filter(t => t.date.startsWith(pre)).sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
  const inc = mine.filter(t => t.type === 'income'), exp = mine.filter(t => t.type === 'expense');
  const incSum = sum(inc), expSum = sum(exp), net = r2(incSum - expSum);
  const title = F_M.format(d0) + ' ' + y;
  const blocks = [];
  const cats = groupSum(xp(exp), t => t.travel ? TRAVEL : (tn(t.category) || NONE));
  if (cats.length) blocks.push({ head: th ? 'รายจ่ายตามหมวด' : 'Expenses by category', rows: cats.map(r => [tn(r[0]), expSum ? Math.round(r[1] / expSum * 100) + '%' : '', baht(r[1])]) });
  const ms = Array.from({ length: 6 }, (_, k) => { const d = new Date(y, m - 5 + k, 1), p2 = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
    const i = sum(tx.filter(t => t.type === 'income' && t.date.startsWith(p2))), e = sum(tx.filter(t => t.type === 'expense' && t.date.startsWith(p2)));
    return [F_M.format(d), (th ? 'รับ ' : 'In ') + baht(i) + ' · ' + (th ? 'จ่าย ' : 'Out ') + baht(e), (i - e > 0 ? '+' : '') + baht(r2(i - e))]; });
  blocks.push({ head: th ? 'กระแสเงินสด 6 เดือน' : 'Cash flow · 6 months', rows: ms });
  if (!prev) { const nd = netWorthData(); blocks.push({ head: th ? 'ความมั่งคั่งสุทธิ (ตอนนี้)' : 'Net worth (today)', rows: [
    [th ? 'เงินในบัญชีและเงินสด' : 'Accounts & cash', '', baht(nd.cash)], ...(nd.assets ? [[th ? 'ทรัพย์สินอื่น' : 'Other assets', '', baht(nd.assets)]] : []),
    [th ? 'เพื่อนค้างคุณ' : 'Friends owe you', '', baht(nd.owedToMe)], [th ? 'คุณค้างเพื่อน' : 'You owe friends', '', baht(-nd.iOwe)],
    [th ? 'ยอดค้างบัตรเครดิต' : 'Credit card balances', '', baht(-nd.cards)], [th ? 'ความมั่งคั่งสุทธิ' : 'Net worth', '', baht(nd.nw)]] }); }
  blocks.push({ head: th ? 'รายการทั้งหมด' : 'All entries', rows: mine.filter(t => t.type === 'income' || t.type === 'expense').map(t =>
    [t.date.slice(8) + '/' + t.date.slice(5, 7), [tn(t.category) || (t.type === 'income' ? 'Income' : ''), t.note].filter(Boolean).join(' · '), (t.type === 'income' ? '+' : '−') + baht(t.amount)]) });
  h.postMessage({ pdf: { name: 'lemoney-report-' + pre + '.pdf', title, sub: 'Lemoney', kpis: [[th ? 'รายรับ' : 'Income', baht(incSum)], [th ? 'รายจ่าย' : 'Expenses', baht(expSum)], [th ? 'คงเหลือ' : 'Balance', baht(net)]], blocks,
    footer: th ? 'สร้างโดย Lemoney · ' + todayStr() : 'Made with Lemoney · ' + todayStr() } });
}
function exportEntries() { const b = exrBounds(ui.exRange || 'all'); shareFile('lemoney-entries-' + stamp() + '.csv', toCsv(tx.filter(t => (!b.s || t.date >= b.s) && (!b.e || t.date <= b.e)).sort((p, q) => String(p.date).localeCompare(String(q.date))), TX_COLS), true); missionDone('csv'); }
// a readable table for Excel / Sheets: one period, the names as the app shows them, spending as negative numbers
const EXR = { month: 'This month', last: 'Last month', year: 'This year', all: 'All time' };
function exrBounds(k) {
  const now = new Date();
  if (k === 'month') return periodOf('month', now);
  if (k === 'last') { const p = periodOf('month', now); return periodOf('month', addDays(parseYmd(p.s), -1)); }
  if (k === 'year') return periodOf('year', now);
  return { s: '', e: '' };
}
function readableCsv(s, e) {
  const th = curLang() === 'th', nm = x => T(tn(x));
  const end = (cash, name) => cash ? T('Cash') : (nm(acctLabel(name)) || T('Account'));
  const rows = tx.filter(t => (!s || t.date >= s) && (!e || t.date <= e))
    .sort((p, q) => String(p.date).localeCompare(String(q.date)) || String(p.createdAt).localeCompare(String(q.createdAt)));
  const head = th ? ['วันที่', 'ประเภท', 'จำนวนเงิน', 'บัญชี', 'หมวด', 'หมวดย่อย', 'โน้ต', 'สกุลเงินต่างประเทศ']
                  : ['Date', 'Type', 'Amount', 'Account', 'Category', 'Subcategory', 'Note', 'Foreign currency'];
  const kind = t => t.type === 'income' ? (th ? 'รายรับ' : 'Income') : t.type === 'transfer' ? (th ? 'โอน' : 'Transfer') : (th ? 'รายจ่าย' : 'Expense');
  const lines = rows.map(t => {
    const acc = t.type === 'transfer' ? end(t.method === 'cash', t.account) + ' → ' + end(t.sub === TO_CASH, t.sub) : end(t.method === 'cash', t.account);
    const cat = t.type === 'transfer' ? '' : t.travel ? T(TRAVEL) : t.splits ? t.splits.map(x => nm(x.c) + ' ' + x.a).join('; ') : (nm(t.category) || (t.type === 'income' ? T('Income') : ''));
    const sub = t.type === 'transfer' ? '' : nm(t.sub);
    const amt = t.type === 'expense' ? -Math.abs(t.amount) : Math.abs(t.amount);
    return [t.date, kind(t), amt, acc, cat, sub, t.note, t.fc ? t.fc + ' ' + t.fa : ''].map(csvCell).join(',');
  });
  return { n: rows.length, text: head.join(',') + '\r\n' + lines.join('\r\n') + (lines.length ? '\r\n' : '') };
}
function exportReadable(s, e, tag) {
  const r = readableCsv(s, e);
  if (!r.n) { toast(curLang() === 'th' ? 'ช่วงนี้ยังไม่มีรายการ' : 'No entries in this period'); return; }
  shareFile('lemoney-' + tag + '.csv', r.text, true);
  missionDone('csv');
}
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
  sub: String(o.sub || ''), note: String(o.note || ''), travel: Number(o.travel) ? 1 : 0, createdAt: String(o.createdAt || ''),
  ...(o.fc && Number(o.fa) > 0 ? { fc: String(o.fc), fa: Number(o.fa) } : {}),
  ...(Array.isArray(o.splits) && o.splits.length > 1 && o.type === 'expense' ? { splits: o.splits.map(p => ({ c: String(p.c || ''), a: Number(p.a) || 0 })) } : {}) });
/* ---- import from Meowjot (เหมียวจด) CSV: Date,Time,Type,Category,Tag,Amount,Note,Payment method,Pay from,Receiving bank,Receiver ---- */
const isMeowjot = rows => { const h = (rows[0] || []).map(x => x.trim().toLowerCase()); return ['date', 'type', 'amount', 'pay from', 'receiver'].every(k => h.includes(k)); };
const MJ_ICON = { 'Transport & car': '🚗', 'Necessities': '🧴', 'Home & utilities': '🏠', 'Transfers': '🔁', 'Travel': '🧳', 'Pets': '🐾', 'Family': '👪', 'Beauty': '💄', 'Clothes': '👕', 'Insurance': '🛡️', 'Investment': '📈', 'Bonus': '🎉' };
// read the file into plain items; nothing is saved until commitMeowjot
function parseMeowjot(rows) {
  const head = rows[0].map(x => x.trim().toLowerCase()), col = k => head.indexOf(k);
  const get = (r, k) => { const i = col(k); const v = i < 0 ? '' : String(r[i] || '').trim(); return v === '-' ? '' : v; };
  const freq = {}; rows.slice(1).forEach(r => { const a = get(r, 'pay from'); if (a) freq[a] = (freq[a] || 0) + 1; });
  const mainAcc = Object.keys(freq).sort((x, y) => freq[y] - freq[x])[0] || accountNames()[0] || 'Main account';
  const seen = {};
  const hash = str => { let h = 5381; for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) >>> 0; return h.toString(36); };
  return rows.slice(1).map(r => {
    const dm = get(r, 'date').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); if (!dm) return null;
    let y = Number(dm[3]); if (y > 2400) y -= 543;
    const date = y + '-' + pad(Number(dm[2])) + '-' + pad(Number(dm[1])), time = get(r, 'time') || '00:00';
    const amount = Math.abs(Number(get(r, 'amount').replace(/[,\s฿]/g, ''))) || 0; if (!amount) return null;
    const type = get(r, 'type').toLowerCase(), tag = get(r, 'tag');
    const receiver = get(r, 'receiver'), note0 = get(r, 'note'), payFrom = get(r, 'pay from'), recvBank = get(r, 'receiving bank');
    const cash = /cash|เงินสด/i.test(get(r, 'payment method'));
    const note = [receiver, note0, tag ? '#' + tag : ''].filter(Boolean).join(' · ');
    const key = [date, time, type, amount, receiver, note0, payFrom].join('|'); seen[key] = (seen[key] || 0) + 1;
    const isTr = /^transfer|โอน/.test(type);
    const kind = /^income|รายรับ/.test(type) ? 'income' : isTr ? (recvBank ? 'transfer' : 'ptransfer') : 'expense';
    return { id: 'mj' + hash(key) + (seen[key] > 1 ? '-' + seen[key] : ''), date, time, amount, kind, cash, note, receiver,
      cat: kind === 'income' || kind === 'expense' ? get(r, 'category') : '', from: kind === 'income' ? '' : (cash ? '' : (payFrom || mainAcc)), to: kind === 'income' ? (recvBank || mainAcc) : kind === 'transfer' ? recvBank : '' };
  }).filter(Boolean);
}
// opts: acc { fileName: existing name, or '' = add as new }, cat { 'expense:Name': existing name or '' = add as new },
//       noCat { expense: name or '', income: name or '' }, ptransfer 'expense' | 'skip', open { fileName: starting balance }
function buildMeowjot(items, opts) {
  opts = opts || {};
  const accOf = n => { if (!n) return ''; const m = (opts.acc || {})[n]; return m || n; };
  const newAccounts = [], newCatItems = [];
  const have = new Set(accountNames());
  const useAcc = n => { const t = accOf(n); if (t && !have.has(t)) { have.add(t); newAccounts.push(t); } return t; };
  const catOf = (mode, n) => {
    if (!n) { const d = (opts.noCat || {})[mode] || ''; return d; }
    const m = (opts.cat || {})[mode + ':' + n]; if (m) return m;
    const hit = listFor(mode).map(x => parseItem(x).name).find(c => c.toLowerCase() === n.toLowerCase()); if (hit) return hit;
    if (!newCatItems.some(([md, it]) => md === mode && parseItem(it).name === n)) newCatItems.push([mode, (MJ_ICON[n] || '🏷️') + ' ' + n]);
    return n;
  };
  const list = items.filter(it => !(it.kind === 'ptransfer' && opts.ptransfer === 'skip')).map(it => {
    const t = { id: it.id, date: it.date, amount: it.amount, note: it.note, travel: 0, sub: '', createdAt: new Date(it.date + 'T' + it.time + ':00').toISOString() };
    if (it.kind === 'income') Object.assign(t, { type: 'income', method: 'account', account: useAcc(it.to), category: catOf('income', it.cat) });
    else if (it.kind === 'transfer') Object.assign(t, { type: 'transfer', method: it.cash ? 'cash' : 'account', account: it.cash ? '' : useAcc(it.from), sub: useAcc(it.to), category: '' });
    else Object.assign(t, { type: 'expense', method: it.cash ? 'cash' : 'account', account: it.cash ? '' : useAcc(it.from), category: it.kind === 'ptransfer' ? catOf('expense', 'Transfers') : catOf('expense', it.cat) });
    return cleanTx(t);
  }).filter(Boolean);
  return { list, newAccounts, newCatItems };
}
function commitMeowjot(items, opts) {
  const { list, newAccounts, newCatItems } = buildMeowjot(items, opts);
  const have = new Set(tx.map(t => t.id)), add = list.filter(t => !have.has(t.id));
  const open = Object.assign({}, openingMap()); let openChanged = false;
  Object.keys((opts && opts.open) || {}).forEach(n => { const v = Number(opts.open[n]) || 0; const target = (opts.acc || {})[n] || n; if (v && newAccounts.includes(target)) { open[target] = v; openChanged = true; } });
  if (newAccounts.length || newCatItems.length || openChanged) {
    settings.accounts = (settings.accounts || []).concat(newAccounts);
    newCatItems.forEach(([mode, item]) => { settings[mode] = (settings[mode] || []).concat([item]); });
    if (openChanged) settings.opening = open;
    saveSettingsLocal(); queue = queue.filter(o => o.op !== 'saveSettings'); queue.push({ op: 'saveSettings', settings });
  }
  if (add.length) { tx = tx.concat(add); saveTx(); if (fbUser) queue.push({ op: 'bulk', txs: add }); else add.forEach(t => queue.push({ op: 'add', tx: t })); statAdd('import', add.length, true); statUse('import'); }
  saveQueue(); render(); toast((curLang() === 'th' ? 'นำเข้าแล้ว ' : 'Imported ') + add.length + (curLang() === 'th' ? ' รายการ' : ' entries')); sync();
  return add.length;
}
/* ---- a credit card statement (PDF). webui.js reads the file on this device with pdf.js and sends its text, line by line;
   nothing leaves the phone. Each line that starts with a date and ends with an amount is an item: a second date (the posting
   date) is skipped, an amount with CR or a minus is a credit (a refund, or the payment you made). Payments are left out;
   refunds and anything already on the card (same day and amount) start unticked. ---- */
const ST_MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
  'ม.ค': 1, 'ก.พ': 2, 'มี.ค': 3, 'เม.ย': 4, 'พ.ค': 5, 'มิ.ย': 6, 'ก.ค': 7, 'ส.ค': 8, 'ก.ย': 9, 'ต.ค': 10, 'พ.ย': 11, 'ธ.ค': 12 };
const ST_DATE = [
  /^(\d{1,2})\s*[\/\-.]\s*(\d{1,2})(?:\s*[\/\-.]\s*(\d{4}|\d{2}))?(?=\s|$)/,
  /^(\d{1,2})[\s\-]?([A-Za-z]{3})[A-Za-z]*\.?(?:[\s\-]?(\d{4}|\d{2}))?(?=\s|$)/,
  /^(\d{1,2})\s*(ม\.ค|ก\.พ|มี\.ค|เม\.ย|พ\.ค|มิ\.ย|ก\.ค|ส\.ค|ก\.ย|ต\.ค|พ\.ย|ธ\.ค)\.?(?:\s*(\d{4}|\d{2}))?(?=\s|$)/
];
function stYear(y) {   // 2569 and 69 are Buddhist years, 2026 and 26 are not: the one nearer to now wins
  y = Number(y); const now = new Date().getFullYear();
  if (y > 2400) return y - 543;
  if (y >= 1000) return y;
  const ad = 2000 + y, be = 2500 + y - 543;
  return Math.abs(be - now) < Math.abs(ad - now) ? be : ad;
}
function stDateAt(str) {
  for (const re of ST_DATE) {
    const m = re.exec(str); if (!m) continue;
    const mon = /^\d+$/.test(m[2]) ? Number(m[2]) : ST_MON[m[2].toLowerCase()] || 0, day = Number(m[1]);
    if (!(mon >= 1 && mon <= 12 && day >= 1 && day <= 31)) continue;
    let y = m[3], len = m[0].length;
    // "22 พ.ย. 23 พ.ย." : the 23 is the next date's day, not a year
    if (y && y.length === 2 && !/^\d+$/.test(m[2]) && /^\s*(\d{1,2}\s*)?([A-Za-z]{3}|[ก-ฮ]{1,2}\.[ก-ฮ])/.test(str.slice(len))) { y = ''; len = m[0].replace(/[\s\-]*\d{2}$/, '').length; }
    return { d: day, m: mon, y: y ? stYear(y) : 0, len };
  }
  return null;
}
const ST_SKIP = /previous balance|balance (b\/f|brought)|ยอดยกมา|ยอดคงค้าง|new balance|total|ยอดรวม|รวมยอด|minimum|ขั้นต่ำ|due date|ครบกำหนด|statement date|วันสรุปยอด|วันที่สรุป|credit limit|วงเงิน|available|คงเหลือ|cash advance limit/i;
const ST_PAY = /payment|ชำระ|thank you|ขอบคุณ|direct debit|หักบัญชี/i;
function parseStatement(lines) {
  const out = [];
  let ref = null;   // the statement's own date: the latest full date in it, for the items that have no year
  lines.forEach(l => { const str = String(l);   // any full date on any line, e.g. "Statement date 25/11/2026"
    for (const mm of str.matchAll(/(^|\s)(?=\d{1,2}[\s\/\-.A-Za-zก-ฮ])/g)) { const d = stDateAt(str.slice(mm.index + mm[1].length)); if (d && d.y) { const k = d.y * 10000 + d.m * 100 + d.d; if (!ref || k > ref.k) ref = Object.assign({ k }, d); } } });
  const yr = ref ? ref.y : new Date().getFullYear(), refK = ref ? ref.k : 0;
  lines.forEach(raw => {
    let str = String(raw || '').replace(/\s+/g, ' ').trim();
    const d1 = stDateAt(str); if (!d1) return;
    str = str.slice(d1.len).trim();
    const d2 = stDateAt(str); if (d2) str = str.slice(d2.len).trim();          // the posting date
    const am = /(-)?\s*([\d,]+\.\d{2})\s*(CR|Cr|cr|-)?$/.exec(str); if (!am) return;
    const amount = Number(am[2].replace(/,/g, '')); if (!(amount > 0)) return;
    let desc = str.slice(0, am.index).trim()
      .replace(/(\s+[A-Z]{3})?\s+[\d,]+\.\d{2,4}$/, '')                       // a foreign amount column before the baht one
      .replace(/\s{2,}/g, ' ').trim();
    if (!desc || ST_SKIP.test(desc)) return;
    let y = d1.y || yr;
    if (!d1.y && refK && y * 10000 + d1.m * 100 + d1.d > refK + 7) y--;        // December items on a January statement
    const date = y + '-' + pad(d1.m) + '-' + pad(d1.d), credit = !!(am[1] || am[3]);
    out.push({ date, amount: r2(amount), desc: desc.slice(0, 80), kind: credit ? (ST_PAY.test(desc) ? 'pay' : 'credit') : 'exp' });
  });
  return out;
}
let stmtPending = null;
// a statement's shop name as the category guesser likes it: no card codes, branch numbers or city
const stName = d => d.toLowerCase().replace(/[*#_\d]+/g, ' ').replace(/\b(bangkok|bkk|thailand|tha|th|co|ltd|com|www|branch)\b/g, ' ').replace(/สาขา\S*/g, ' ').replace(/\s+/g, ' ').trim();
async function stmtRead(cardId, lines, name) {
  const th = curLang() === 'th', c = cardsList().find(x => x.id === cardId);
  if (!c) return;
  await Promise.race([qkAiLoad(), new Promise(r => setTimeout(r, 4000))]);   // the category guesser, when it is not loaded yet
  const items = parseStatement(Array.isArray(lines) ? lines : []);
  if (!items.length) { toast(th ? 'ไม่พบรายการในไฟล์นี้ ลองไฟล์ statement บัตรเครดิตที่เป็น PDF จากธนาคาร' : 'No items found. Try the PDF statement from your bank.', null, 'wonder'); return; }
  const k = cardKey(c), on = tx.filter(t => t.account === k && t.type !== 'transfer');
  const used = {};   // an entry already on the card matches one item only
  const list = items.filter(it => it.kind !== 'pay').map((it, i) => {
    const dup = on.find(t => !used[t.id] && t.date === it.date && Math.abs(t.amount - it.amount) < 0.005);
    if (dup) used[dup.id] = 1;
    const g = it.kind === 'exp' ? qkGuess(stName(it.desc), false) : null;
    return Object.assign({ i, dup: !!dup, on: it.kind === 'exp' && !dup, cat: g && g.type === 'expense' ? (g.travel ? catOfKind('travel') || '' : g.cat || '') : '' }, it);
  });
  stmtPending = { cardId, items: list };
  const pays = items.filter(it => it.kind === 'pay');
  const dates = list.map(it => it.date).sort();
  const model = { card: c.name, name: name || '', items: list, from: dates[0] || '', to: dates[dates.length - 1] || '',
    pays: pays.length, paySum: r2(pays.reduce((a, it) => a + it.amount, 0)),
    cats: listFor('expense').map(x => parseItem(x)).map(p => ({ icon: p.icon && !/^sf:/.test(p.icon) ? p.icon : '', name: p.name })) };
  if (window.WEBUI && window.WEBUI.stmtReview) window.WEBUI.stmtReview(model);
}
// the ticked items go onto the card: spending as expenses, refunds as income on the card (both lower or raise what you owe)
function stmtCommit(pick) {
  const th = curLang() === 'th', P = stmtPending; stmtPending = null;
  if (!P) return 0;
  const c = cardsList().find(x => x.id === P.cardId); if (!c) return 0;
  const k = cardKey(c), now = Date.now();
  const add = (pick || []).map(p => { const it = P.items[p.i]; if (!it) return null;
    const t = { id: uid(), date: it.date, amount: it.amount, note: it.desc, travel: 0, sub: '', method: 'account', account: k, createdAt: new Date(now).toISOString() };
    if (it.kind === 'credit') Object.assign(t, { type: 'income', category: listFor('income').map(x => parseItem(x).name).find(n => /other|อื่น/i.test(n)) || '' });
    else Object.assign(t, { type: 'expense', category: p.cat || it.cat || '' });
    return cleanTx(t); }).filter(Boolean);
  if (add.length) { tx = tx.concat(add); saveTx(); if (fbUser) queue.push({ op: 'bulk', txs: add }); else add.forEach(t => queue.push({ op: 'add', tx: t })); statAdd('import', add.length, true); statUse('import'); }
  saveQueue(); render(); toast((th ? 'เพิ่มลงบัตร ' + c.name + ' แล้ว ' : 'Added to ' + c.name + ': ') + add.length + (th ? ' รายการ' : ' entries')); sync();
  return add.length;
}
window.LMSTMT = { commit: pick => stmtCommit(pick), cancel: () => { stmtPending = null; } };
// what the web app's review page shows
function meowReview(items, name) {
  const have = new Set(tx.map(t => t.id)), accs = accountNames();
  const accCount = {}; items.forEach(it => [it.from, it.to].forEach(a => { if (a) accCount[a] = (accCount[a] || 0) + 1; }));
  const cats = {}; const noCat = { expense: 0, income: 0 };
  items.forEach(it => { if (it.kind !== 'expense' && it.kind !== 'income') return; if (!it.cat) { noCat[it.kind]++; return; } const k = it.kind + ':' + it.cat; cats[k] = (cats[k] || 0) + 1; });
  const choices = mode => listFor(mode).map(x => parseItem(x)).map(p => ({ icon: p.icon && !/^sf:/.test(p.icon) ? p.icon : '', name: p.name }));
  const sumOf = k => items.filter(it => it.kind === k).reduce((a, it) => a + it.amount, 0);
  const ptr = items.filter(it => it.kind === 'ptransfer');
  const dates = items.map(it => it.date).sort();
  return { name, from: dates[0] || '', to: dates[dates.length - 1] || '', inc: sumOf('income'), exp: sumOf('expense'), tr: sumOf('ptransfer') + sumOf('transfer'),
    accounts: Object.keys(accCount).map(n => ({ name: n, count: accCount[n], exists: accs.includes(n) })), existingAccounts: accs,
    cats: Object.keys(cats).map(k => { const [mode, n] = [k.slice(0, k.indexOf(':')), k.slice(k.indexOf(':') + 1)];
      const match = listFor(mode).map(x => parseItem(x).name).find(c => c.toLowerCase() === n.toLowerCase()) || '';
      return { mode, name: n, count: cats[k], match, icon: MJ_ICON[n] || '' }; }),
    choices: { expense: choices('expense'), income: choices('income') }, noCat,
    ptr: { count: ptr.length, sum: ptr.reduce((a, it) => a + it.amount, 0), example: ptr.slice().sort((x, y) => y.amount - x.amount)[0] || null },
    items: items.map(it => ({ id: it.id, date: it.date, kind: it.kind, amount: it.amount, note: it.note, cat: it.cat, isNew: !have.has(it.id) })) };
}
let meowPending = null;
/* the iPhone app's review page: the same choices as the web's, drawn from screen rows */
let meowUI = null;
function meowOpen(items, name) {
  meowPending = items;
  const d = meowReview(items, name);
  const findC = (mode, n) => (d.choices[mode] || []).find(c => c.name === n);
  const opts = { acc: {}, cat: {}, noCat: {}, ptransfer: 'expense', open: {} };
  d.accounts.forEach(a => { opts.acc[a.name] = a.exists ? a.name : ''; });
  d.cats.forEach(c => { opts.cat[c.mode + ':' + c.name] = c.match || ''; });
  ['expense', 'income'].forEach(m => { opts.noCat[m] = findC(m, 'Other') ? 'Other' : ''; });
  meowUI = { d, opts, all: false, from: ui.page === 'import' ? 'home' : ui.page };
  showPage('import');
}
function meowModel(colors) {
  if (!meowUI) return { page: 'import', colors, sections: [] };
  const th = curLang() === 'th', L2 = (a, b) => th ? a : b, { d, opts } = meowUI;
  const B = v => baht(Math.round(v * 100) / 100);
  const dS = new Intl.DateTimeFormat(th ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'short' }), dOf = k => new Date(k + 'T00:00:00');
  const counted = d.items.filter(it => !(it.kind === 'ptransfer' && opts.ptransfer === 'skip'));
  const nNew = counted.filter(it => it.isNew).length;
  const findC = (mode, n) => (d.choices[mode] || []).find(c => c.name === n);
  const icOf = (mode, n) => { const c = findC(mode, n); return c && c.icon && !window.LMSYM ? c.icon + ' ' : ''; };
  const finalCat = it => it.kind === 'ptransfer' ? 'Transfers' : it.kind === 'transfer' ? L2('โอนระหว่างบัญชี', 'Transfer') : !it.cat ? (opts.noCat[it.kind] || '') : (opts.cat[it.kind + ':' + it.cat] || it.cat);
  const menu = (cur, list, idOf) => ({ title: (list.find(([v]) => v === cur) || list[0] || ['', ''])[1], menu: list.map(([v, t], j) => ({ id: idOf(j), title: t, on: v === cur })) });
  const secs = [];
  const when = d.from ? dS.format(dOf(d.from)) + (d.to !== d.from ? ' – ' + dS.format(dOf(d.to)) : '') : '';
  secs.push({ rows: [{ type: 'hero', mas: 'coins', small: '🐱 ' + L2('ไฟล์จากเหมียวจด', 'From Meowjot'), big: counted.length + L2(' รายการ', counted.length === 1 ? ' entry' : ' entries'),
    sub: (when ? when + ' · ' : '') + (nNew === counted.length ? L2('ใหม่ทั้งหมด', 'all new') : nNew ? L2('ใหม่ ' + nNew + ' รายการ', nNew + ' new') : L2('นำเข้าครบแล้ว', 'already imported')) }] });
  secs.push({ rows: [
    { type: 'row', title: L2('รายรับ', 'Income'), value: B(d.inc), vk: 'income' },
    { type: 'row', title: L2('รายจ่าย', 'Spent'), value: B(d.exp), vk: 'expense' },
    { type: 'row', title: L2('โอนออก', 'Transfers'), value: B(d.tr), vk: 'transfer' }] });
  const accRows = [];
  d.accounts.forEach((a, i) => {
    const target = opts.acc[a.name], isNew = !target;
    const list = [['', L2('สร้างใหม่', 'Add as new')]].concat(d.existingAccounts.map(n => [n, (n === a.name ? '' : L2('รวมกับ ', 'Merge into ')) + n]));
    accRows.push({ type: 'row', title: a.name, sub: a.count + L2(' รายการ', ' entries') + (isNew ? L2(' · ใหม่', ' · New') : ''), button: menu(target, list, j => 'mj:acc:' + i + ':' + j) });
    if (isNew) accRows.push({ type: 'field', id: 'mj:open:' + i, title: d.from ? L2('ยอดเงินก่อน ', 'Balance before ') + dS.format(dOf(d.from)) : L2('ยอดเงินตั้งต้น', 'Starting balance'), value: opts.open[a.name] || '', placeholder: '0', kbd: 'decimal' });
  });
  secs.push({ header: { title: L2('บัญชี', 'Accounts') }, footer: L2('ยอดคงเหลือ = ยอดตั้งต้น + รายการในไฟล์ เพราะไฟล์เหมียวจดไม่มียอดเงินในบัญชี', 'Balance = starting balance + the entries in the file, because a Meowjot file has no account balances.'), rows: accRows });
  const cats = d.cats.map((c, i) => ({ c, i })).sort((x, y) => y.c.count - x.c.count);
  const catRows = cats.map(({ c, i }) => {
    const k = c.mode + ':' + c.name;
    let list = [['', L2('+ เพิ่มเป็นหมวดใหม่', '+ Add as new')]].concat(d.choices[c.mode].map(x => [x.name, (x.icon && !window.LMSYM ? x.icon + ' ' : '') + x.name]));
    if (c.match) list = list.slice(1);
    return { type: 'row', title: (c.icon && !window.LMSYM ? c.icon + ' ' : icOf(c.mode, c.match)) + c.name, sub: (c.mode === 'income' ? L2('รายรับ · ', 'Income · ') : '') + c.count + L2(' รายการ', ' entries'),
      button: menu(opts.cat[k], list, j => 'mj:cat:' + i + ':' + (c.match ? j + 1 : j)) };
  });
  ['expense', 'income'].forEach(m => { if (!d.noCat[m]) return;
    const list = [['', L2('ไม่ใส่หมวด', 'Leave empty')]].concat(d.choices[m].map(x => [x.name, (x.icon && !window.LMSYM ? x.icon + ' ' : '') + x.name]));
    catRows.push({ type: 'row', title: L2('ไม่มีหมวด', 'No category') + (m === 'income' ? L2(' (รายรับ)', ' (income)') : ''), sub: d.noCat[m] + L2(' รายการ', ' entries'), button: menu(opts.noCat[m], list, j => 'mj:nocat:' + m + ':' + j) }); });
  if (catRows.length) secs.push({ header: { title: L2('หมวดหมู่ (เหมียวจด → Lemoney)', 'Categories (Meowjot → Lemoney)') }, rows: catRows });
  if (d.ptr.count) {
    const ex = d.ptr.example;
    secs.push({ header: { title: L2('การโอนให้คนอื่น', 'Transfers to people') + ' · ' + d.ptr.count + ' · ' + B(d.ptr.sum) },
      footer: (ex ? L2('เช่น โอนให้ ' + (ex.receiver || ex.note) + ' ' + B(ex.amount) + ' ', 'e.g. ' + B(ex.amount) + ' to ' + (ex.receiver || ex.note) + '. ') : '') +
        L2('ถ้าเป็นการโอนเข้าบัญชีตัวเอง เลือก "ไม่ต้องนำเข้า" แล้วค่อยบันทึกเป็นการโอนทีหลัง', 'If it went to your own account, choose "Don\'t import" and add it as a transfer later.'),
      rows: [{ type: 'seg', id: 'mj:ptr', sel: opts.ptransfer, items: segItems([['expense', L2('นับเป็นรายจ่าย', 'Count as spending')], ['skip', L2('ไม่ต้องนำเข้า', "Don't import")]]) }] });
  }
  const MJI = { 'Transport & car': '🚗', 'Necessities': '🧴', 'Home & utilities': '🏠', 'Transfers': '🔁' };
  const shown = meowUI.all ? counted : counted.slice(0, 5);
  const entryRows = shown.map(it => { const cat = finalCat(it), mode = it.kind === 'income' ? 'income' : 'expense';
    return { type: 'row', icon: iconOut((findC(mode, cat) || {}).icon || (it.kind === 'ptransfer' ? '🔁' : it.kind === 'transfer' ? '⇄' : (MJI[cat] || '🏷️'))),
      title: it.note || cat || L2('ไม่มีชื่อ', 'No name'), sub: dS.format(dOf(it.date)) + ' · ' + (cat || L2('ไม่มีหมวด', 'No category')) + (it.isNew ? '' : L2(' · มีแล้ว', ' · already here')),
      value: (it.kind === 'income' ? '+' : it.kind === 'transfer' ? '' : '−') + B(it.amount), vk: it.isNew ? (it.kind === 'income' ? 'income' : '') : 'muted' }; });
  if (counted.length > 5) entryRows.push({ type: 'button', id: 'mj:all', title: meowUI.all ? L2('ย่อ', 'Show less') : L2('ดูทั้งหมด ' + counted.length + ' รายการ', 'See all ' + counted.length) });
  secs.push({ header: { title: L2('รายการ', 'Entries') }, footer: L2('ชื่อร้าน/ผู้รับ อยู่ในโน้ต', 'The shop or receiver goes in the note.'), rows: entryRows });
  secs.push({ rows: [{ type: 'button', id: 'mj:go', title: nNew ? L2('นำเข้า ' + nNew + ' รายการ', 'Import ' + nNew + (nNew === 1 ? ' entry' : ' entries')) : L2('ไม่มีรายการใหม่', 'Nothing new to import') },
    { type: 'button', id: 'mj:cancel', title: L2('ยกเลิก', 'Cancel') }] });
  return { page: 'import', colors, sections: secs };
}
function meowAction(kind, v) {
  if (!meowUI) return;
  const { d, opts } = meowUI, o = (v && typeof v === 'object') ? v : {};
  const leave = () => { const to = meowUI.from || 'home'; meowUI = null; meowPending = null; showPage(to === 'import' || !TITLES[to] ? (IOS ? 'home' : 'entry') : to); };
  if (kind === 'button') {
    const m = String(v).split(':');
    if (m[1] === 'acc') { const a = d.accounts[Number(m[2])], list = [''].concat(d.existingAccounts); if (a) opts.acc[a.name] = list[Number(m[3])] || ''; }
    else if (m[1] === 'cat') { const c = d.cats[Number(m[2])], list = [''].concat(d.choices[c ? c.mode : 'expense'].map(x => x.name)); if (c) opts.cat[c.mode + ':' + c.name] = list[Number(m[3])] || ''; }
    else if (m[1] === 'nocat') { const list = [''].concat((d.choices[m[2]] || []).map(x => x.name)); opts.noCat[m[2]] = list[Number(m[3])] || ''; }
    else if (v === 'mj:all') meowUI.all = !meowUI.all;
    else if (v === 'mj:cancel') { leave(); return; }
    else if (v === 'mj:go') {
      const counted = d.items.filter(it => !(it.kind === 'ptransfer' && opts.ptransfer === 'skip'));
      if (!counted.some(it => it.isNew)) return;
      const oo = JSON.parse(JSON.stringify(opts)); Object.keys(oo.open).forEach(k => { oo.open[k] = Number(oo.open[k]) || 0; });
      commitMeowjot(meowPending, oo); leave(); return;
    }
  } else if (kind === 'seg' && o.id === 'mj:ptr') opts.ptransfer = o.v === 'skip' ? 'skip' : 'expense';
  else if (kind === 'field' && String(o.id).indexOf('mj:open:') === 0) { const a = d.accounts[Number(String(o.id).slice(8))]; if (a) opts.open[a.name] = String(o.v || '').replace(/[^\d.\-]/g, ''); }
  pushChrome();
}
window.LMMEOW = { commit: opts => { if (!meowPending) return 0; const n = commitMeowjot(meowPending, opts); meowPending = null; return n; }, cancel: () => { meowPending = null; } };
async function importData(name, text) {
  let list = [], newSettings = null, kind = '', meow = null;
  const raw = String(text || '').replace(/^﻿/, '').trim();
  try {
    if (raw[0] === '{') {
      const j = JSON.parse(raw);
      if (j.app !== 'lemoney' || !Array.isArray(j.tx)) throw new Error('bad');
      list = j.tx.map(cleanTx).filter(Boolean); newSettings = j.settings && typeof j.settings === 'object' ? j.settings : null; kind = 'backup';
    } else if (isMeowjot(parseCsv(raw))) {
      const items = parseMeowjot(parseCsv(raw));
      if (!items.length) throw new Error('bad');
      if (window.WEBUI && window.WEBUI.meowReview) { meowPending = items; window.WEBUI.meowReview(meowReview(items, name)); return; }
      if (IOSN) { meowOpen(items, name); return; }      // the iPhone app: the same review, as a native page
      const mj = buildMeowjot(items, {}); list = mj.list; kind = 'meowjot'; meow = { items, newAccounts: mj.newAccounts, newCats: mj.newCatItems.map(x => parseItem(x[1]).name), personTransfers: items.filter(i => i.kind === 'ptransfer').length };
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
  if (kind === 'meowjot') {
    const th = curLang() === 'th', extra = meow.newAccounts.length + meow.newCats.length;
    const m2 = th ? 'ไฟล์จากเหมียวจด: ' + list.length + ' รายการ (ใหม่ ' + add.length + ')' + (meow.newAccounts.length ? '\nบัญชีที่จะเพิ่ม: ' + meow.newAccounts.join(', ') : '') + (meow.newCats.length ? '\nหมวดที่จะเพิ่ม: ' + meow.newCats.join(', ') : '') + (meow.personTransfers ? '\nการโอนให้คนอื่น ' + meow.personTransfers + ' รายการ จะบันทึกเป็นรายจ่ายหมวด Transfers' : '')
      : 'Meowjot file: ' + list.length + ' entries (' + add.length + ' new).' + (meow.newAccounts.length ? '\nAccounts to add: ' + meow.newAccounts.join(', ') : '') + (meow.newCats.length ? '\nCategories to add: ' + meow.newCats.join(', ') : '') + (meow.personTransfers ? '\n' + meow.personTransfers + ' transfers to other people are saved as expenses in Transfers.' : '');
    const r2 = await askAlert(th ? 'นำเข้าจากเหมียวจด?' : 'Import from Meowjot?', m2, [{ id: 'ok', title: th ? 'นำเข้า' : 'Import' }, { id: 'no', title: th ? 'ยกเลิก' : 'Cancel', style: 'cancel' }]);
    if (r2 !== 'ok') return;
    commitMeowjot(meow.items, {});
    return;
  }
  const r = await askAlert('Restore from ' + name + '?', msg, [{ id: 'ok', title: 'Restore' }, { id: 'no', title: 'Cancel', style: 'cancel' }]);
  if (r !== 'ok') return;
  if (add.length) {
    tx = tx.concat(add); saveTx(); statAdd('restore', add.length, true);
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
  const exr = ui.exRange || 'all', thx = curLang() === 'th';
  secs.push({ header: { title: 'Export' }, keepFoot: true, footer: (IOS ? 'Opens the iPhone share sheet: save to Files, AirDrop, or send by email. ' : '') + (thx ? '"ตารางอ่านง่าย" ใช้ชื่อหมวดและบัญชีแบบที่เห็นในแอป รายจ่ายเป็นเลขติดลบ เปิดใน Excel, Numbers หรือ Google Sheets ได้เลย ส่วน "Entries (CSV)" เป็นแบบสำรองข้อมูล นำกลับเข้าแอปได้' : '"Readable table" uses the names you see in the app, with spending as negative numbers. "Entries (CSV)" is the backup format, which can be imported back.'),
    rows: [{ type: 'seg', id: 'exr', plain: true, sel: exr, items: segItems(Object.entries(EXR)) },
      { type: 'button', id: 'ex-read', title: thx ? 'ตารางอ่านง่าย (Excel)' : 'Readable table (Excel)', glass: true },
      { type: 'button', id: 'ex-tx', title: 'Entries (CSV)' }, { type: 'button', id: 'ex-debts', title: 'Debts (CSV)' }]
      .concat(NATIVE ? [{ type: 'button', id: 'ex-pdf', title: 'This month report (PDF)' }, { type: 'button', id: 'ex-pdf-prev', title: 'Last month report (PDF)' }] : []) });
  secs.push({ header: { title: 'Full backup' }, footer: 'Everything in one file: entries, accounts, categories, starting balances, budgets, subscriptions, people and debts. Keep a copy somewhere safe.',
    rows: [{ type: 'button', id: 'ex-json', title: 'Save full backup', glass: true }, { type: 'button', id: 'restore', title: 'Restore from file…' }] });
  return Object.assign({ page: 'settings:backup', sections: secs }, base);
}

/* ================= native iPhone app extras (Capacitor) ================= */
// Only active inside the Capacitor shell; the web/PWA version ignores all of this.
const IOS = !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform());
const IOSN = IOS && !(window.WEBUI && window.WEBUI.shell);   // the iPhone app drawing pages natively (older app builds); with webui.js it draws the web's pages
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
    remNotifs(now).forEach(n => out.push(n));
    if (cfg.notify) cardDueNotifs(now).forEach(n => out.push(n));
    if (cfg.notify) subsList().forEach(x => {
      if (x.remind < 0 || isInc(x) || onCard(x)) return;      // the Add page asks about income on the day; installments on a card are paid with the card's bill
      let d = parseYmd(x.next);
      const step = x.cycle === 'year' ? 12 : 1, count = isCard(x) ? x.plan.length : (x.cycle === 'year' ? 3 : 12);
      for (let k = 0; k < count; k++) {
        const amtK = isCard(x) ? x.plan[k] : x.amount;
        const fire = new Date(d.getFullYear(), d.getMonth(), d.getDate() - x.remind, 9, 0, 0);
        if (fire.getTime() > now + 60000) {
          const th = curLang() === 'th';
          const when = th ? (x.remind === 0 ? 'ครบกำหนดวันนี้นะ' : x.remind === 1 ? 'ครบกำหนดพรุ่งนี้นะ' : 'ครบกำหนดในอีก ' + x.remind + ' วันนะ')
                          : (x.remind === 0 ? 'is due today!' : x.remind === 1 ? 'is due tomorrow!' : 'is due in ' + x.remind + ' days!');
          out.push({ title: x.name + ' ' + when, body: baht(amtK) + ' · ' + subAcc(x.acc) + (th ? ' เตรียมเงินไว้นะ' : '. Money ready?'), schedule: { at: fire, allowWhileIdle: true }, at: fire.getTime() });
        }
        d = addMonthsDom(d, step, x.dom || parseYmd(x.next).getDate());
      }
    });
    out.sort((a, b) => a.at - b.at);
    const list = out.slice(0, 60).map((n, i) => ({ id: i + 1, title: n.title, body: n.body, schedule: n.schedule }));   // iOS keeps at most 64 pending
    if (list.length) await nat('LocalNotifications', 'schedule', { notifications: list });
  } catch (e) { /* ignore */ }
}

/* A credit card's statement: 3 days before its due day and on the day, at 9:00. The amount is the statement as it stands now. */
const CARD_REM = [3, 0];
function cardDueNotifs(now) {
  const th = curLang() === 'th', out = [];
  cardsList().forEach(c => {
    const st = cardStatus(c); if (!(st.billed > 0) || !st.due) return;
    CARD_REM.forEach(r => {
      const fire = new Date(st.due.getFullYear(), st.due.getMonth(), st.due.getDate() - r, 9, 0, 0);
      if (fire.getTime() <= now + 60000) return;
      const when = th ? (r === 0 ? 'ครบกำหนดวันนี้นะ' : 'ครบกำหนดในอีก ' + r + ' วันนะ') : (r === 0 ? 'is due today!' : 'is due in ' + r + ' days!');
      const min = st.min > 0 && st.min < st.billed ? (th ? ' · ขั้นต่ำ ' : ' · minimum ') + baht(st.min) : '';
      out.push({ title: (th ? 'บัตร ' : '') + c.name + (th ? ' ' : ' card ') + when, body: baht(st.billed) + min, schedule: { at: fire, allowWhileIdle: true }, at: fire.getTime() });
    });
  });
  return out;
}
/* The days the web's bill reminder fires (Web Push from .github/workflows/remind.yml, at 9:00 on each of these days). Only the
   dates go to the server, a date twice for two bills that day: no names, amounts or accounts. The notification just says how many
   bills are coming up, and tapping it opens Bills. Same rules as the iPhone's: each bill's own "Remind me", cards 3 days before. */
function billDates() {
  const out = [], today = todayStr(), end = ymd(new Date(Date.now() + 62 * 864e5));
  const add = d => { const k = ymd(d); if (k >= today && k <= end) out.push(k); };
  subsList().forEach(x => {
    if (x.remind < 0 || isInc(x) || onCard(x)) return;
    let d = parseYmd(x.next);
    const step = x.cycle === 'year' ? 12 : 1, count = isCard(x) ? x.plan.length : 3;
    for (let k = 0; k < count; k++) { add(new Date(d.getFullYear(), d.getMonth(), d.getDate() - x.remind)); d = addMonthsDom(d, step, x.dom || parseYmd(x.next).getDate()); }
  });
  cardsList().forEach(c => { const st = cardStatus(c); if (st.billed > 0 && st.due) CARD_REM.forEach(r => add(new Date(st.due.getFullYear(), st.due.getMonth(), st.due.getDate() - r))); });
  return out.sort().slice(0, 40);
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
      out.push({ title: th ? 'สัปดาห์นี้เป็นไงบ้าง 🍋' : 'How was your week? 🍋', body: th ? 'มาดูกันว่าใช้ไปเท่าไร' : 'Come see what you spent!', schedule: { at: fire, allowWhileIdle: true }, at: fire.getTime() });
    }
  }
  if (cfg.sumMonth) {
    const t = new Date();
    for (let k = 0, n = 0; k < 6 && n < 3; k++) {
      const fire = new Date(t.getFullYear(), t.getMonth() + k, 1, 9, 0, 0);
      if (fire.getTime() <= now + 60000) continue;
      n++;
      const label = F_MONTH_ONLY.format(new Date(fire.getFullYear(), fire.getMonth() - 1, 1));
      out.push({ title: th ? 'สรุปเดือน' + label + 'มาแล้ว 🍋' : 'Your ' + label + ' recap is here 🍋', body: th ? 'มาดูกันว่าเดือนที่แล้วเป็นไงบ้าง' : 'Come see how last month went!', schedule: { at: fire, allowWhileIdle: true }, at: fire.getTime() });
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

/* ================= Lemon's missions: a checklist on Home that walks a new account through every feature =================
   settings.mis = { on, d: { id: 1 }, hide, fin, at }: kept in the account, so another device carries on where this one left off.
   fin is when the last one was done (a reward can be given for it later). Things the account already shows (a goal, a bill…)
   count by themselves; the rest are marked where they happen (missionDone). The words and the guides live in webui.js. */
const MIS_IDS = ['first', 'budget', 'pin', 'slip', 'fare', 'transfer', 'again', 'goal', 'bill', 'card', 'friend', 'split', 'debt', 'qr', 'quarter', 'balance', 'daily', 'csv'];
const misSt = () => settings.mis || {};
function misAuto() {
  const b = budgets();
  return { first: tx.length > 0, budget: b.total > 0 || Object.keys(b.cats).some(k => Number(b.cats[k]) > 0), pin: Object.values(settings.fav || {}).some(a => Array.isArray(a) && a.length),
    transfer: tx.some(t => t.type === 'transfer'), goal: goalsList().length > 0, bill: subsList().length > 0, card: cardsList().length > 0,
    friend: (frState.list || []).length > 0, split: (grState.list || []).length > 0 || debtsList().some(x => x.kind === 'split'), debt: debtsList().length > 0, daily: !!cfg.daily };
}
function missionsData() {
  const m = misSt(); if (!m.on || m.hide) return null;
  const a = misAuto(), d = m.d || {};
  return { done: Object.fromEntries(MIS_IDS.map(k => [k, !!(d[k] || a[k])])), fin: m.fin || 0 };
}
function misSave(m) { settings = Object.assign({}, settings, { mis: m }); pushSettings(); if (fbUser) setTimeout(() => sync(), 0); }
function missionStart() {   // a new account (after the first-run setup), or Profile → How to use: what is already done counts
  const m = misSt(), a = misAuto(), d = Object.assign({}, m.d || {});
  MIS_IDS.forEach(k => { if (a[k]) d[k] = 1; });
  misSave(Object.assign({}, m, { on: 1, hide: 0, d, at: m.at || Date.now() }));
}
function missionDone(id) {
  const m = misSt();
  if (!m.on || !MIS_IDS.includes(id) || (m.d && m.d[id])) return;
  const d = Object.assign({}, m.d || {}, { [id]: 1 }), n = MIS_IDS.filter(k => d[k]).length, all = n === MIS_IDS.length;
  misSave(Object.assign({}, m, { d, fin: all ? (m.fin || Date.now()) : (m.fin || 0) }));
  if (!m.hide && window.LMMIS && window.LMMIS.done) setTimeout(() => window.LMMIS.done(id, d, all), 250);
}
function missionSweep() { const m = misSt(); if (!m.on) return; const a = misAuto(); MIS_IDS.forEach(k => { if (a[k] && !(misSt().d || {})[k]) missionDone(k); }); }
window.LMMISSION = { start: missionStart, done: missionDone, hide() { misSave(Object.assign({}, misSt(), { hide: 1 })); render(); } };

/* ================= daily reminder: "nothing written down today yet" =================
   The iPhone app schedules it on the phone for the next 7 days at the chosen hour, and skips today once something is written down.
   The web app uses Web Push: this browser's push address and the hour go in rem/{uid}. .github/workflows/remind.yml looks every hour
   and sends one only if the account has nothing written down that day. All it learns is `last`, the date something was last saved
   (no amounts, names or notes). The public VAPID key is at prices/push, written by that workflow; until it is there the web keeps to
   a reminder inside the app (a toast when it is opened after the hour). */
const REM_HOURS = [12, 18, 19, 20, 21, 22];
const remHour = () => REM_HOURS.includes(cfg.dailyH) ? cfg.dailyH : 20;
const wroteToday = () => { const d = todayStr(); return tx.some(t => t.createdAt && ymd(new Date(t.createdAt)) === d) || LS.get('remLast', '') === d; };
const iosSafariTab = () => !IOS && /iPhone|iPad|iPod/.test(navigator.userAgent) && !navigator.standalone && !matchMedia('(display-mode: standalone)').matches;
const webPushable = () => !IOS && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
let vapidKey = null;
async function remVapid() {
  if (vapidKey) return vapidKey;
  try { const j = await fetchJson(fsBase() + 'prices/push', { cache: 'no-store' }, 8000); vapidKey = (j && j.fields && j.fields.vapid && j.fields.vapid.stringValue) || ''; }
  catch (e) { vapidKey = ''; }
  return vapidKey;
}
const b64u = k => { const s = atob(k.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - k.length % 4) % 4)); return Uint8Array.from(s, c => c.charCodeAt(0)); };
async function remDoc() { if (!fbUser) return null; const d = await fsRest('GET', 'rem/' + fbUser.uid); return d ? fsPlain(d) : {}; }
async function remPatch(o) {
  const put = x => fsRest('PATCH', 'rem/' + fbUser.uid + '?' + Object.keys(x).map(k => 'updateMask.fieldPaths=' + k).join('&'), { fields: fsFields(x) });
  try { await put(o); }
  catch (e) {
    // Firestore rules from before bill reminders refuse b and dy: keep the daily reminder working (when it is on) until they are updated
    if (!('b' in o || 'dy' in o || 'fp' in o) || o.dy === false) throw e;
    const x = Object.assign({}, o); delete x.b; delete x.dy; delete x.fp; await put(x);
  }
}
// dy: the daily reminder is on (a browser can be signed up for bill reminders alone). b: the bill reminder days, see billDates
const remBase = () => ({ h: remHour(), tz: new Date().getTimezoneOffset(), lang: curLang(), last: LS.get('remLast', '') || (wroteToday() ? todayStr() : ''),
  dy: !!cfg.daily, b: cfg.notify ? billDates() : [], fp: !!cfg.fpush });
// this browser's push address: added when the reminder is turned on, removed when it is turned off
async function remWebSub(on) {
  if (!webPushable() || !fbUser) return 'none';
  const key = await remVapid();
  if (!key) return 'nokey';
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (on) {
    if (Notification.permission !== 'granted' && (await Notification.requestPermission()) !== 'granted') return 'denied';
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(key) });
  }
  const j = sub ? sub.toJSON() : null, d = await remDoc() || {};
  let list = (Array.isArray(d.s) ? d.s : []).filter(x => x && x.e && (!j || x.e !== j.endpoint));
  if (on && j) list = list.concat([{ e: j.endpoint, p: j.keys.p256dh, a: j.keys.auth }]).slice(-5);
  await remPatch(Object.assign(remBase(), { s: list }));
  if (!on && sub) { try { await sub.unsubscribe(); } catch (e) {} }
  if (!!settings.remPush !== list.length > 0) { settings = Object.assign({}, settings, { remPush: list.length > 0 }); pushSettings(); }
  return on ? 'ok' : 'off';
}
async function setDaily(on) {
  const th = curLang() === 'th';
  if (on && IOS) {
    try { const r = await nat('LocalNotifications', 'requestPermissions'); if (!r || r.display !== 'granted') { toast('Allow notifications for Money in iPhone Settings'); return; } }
    catch (err) { toast('Notifications unavailable'); return; }
  }
  if (on && !fbUser && !IOS) { toast(th ? 'เข้าสู่ระบบก่อน เพื่อให้แจ้งเตือนตอนปิดเว็บได้' : 'Sign in first, so reminders can reach you when the app is closed'); }
  cfg.daily = !!on; saveCfg(); render();
  if (IOS) { scheduleReminders(); if (on) toast(th ? 'จะเตือนทุกวันตอน ' + remHour() + ':00 ถ้ายังไม่ได้จด' : 'A reminder at ' + remHour() + ':00 on days with nothing written down'); return; }
  let r = 'none';
  try { r = await remWebSub(remWanted()); } catch (e) { r = 'err'; }
  if (!on) return;
  if (r === 'ok') toast(th ? 'เปิดแล้ว จะเตือนตอน ' + remHour() + ':00 ถ้าวันนั้นยังไม่ได้จด' : 'On: a reminder at ' + remHour() + ':00 on days with nothing written down');
  else if (r === 'denied') toast(th ? 'เบราว์เซอร์ไม่อนุญาตแจ้งเตือน เปิดได้ในตั้งค่าของเบราว์เซอร์' : 'Notifications are blocked. Allow them in your browser settings.');
  else toast(th ? 'ตอนนี้จะเตือนตอนเปิดแอป ถ้าเลย ' + remHour() + ':00 แล้วยังไม่ได้จด' : 'For now you will be reminded in the app after ' + remHour() + ':00');
}
// bill reminders on the web: the same browser push as the daily reminder, at 9:00 on the days billDates gives
async function setBillsWeb(on) {
  const th = curLang() === 'th';
  if (on && !fbUser) { toast(th ? 'เข้าสู่ระบบก่อน เพื่อให้แจ้งเตือนบิลได้' : 'Sign in first, so bill reminders can reach you'); return; }
  cfg.notify = !!on; saveCfg(); render();
  let r = 'none';
  try { r = await remWebSub(remWanted()); } catch (e) { r = 'err'; }
  LS.set('remB', '');
  if (!on) return;
  if (r === 'ok') toast(th ? 'เปิดแล้ว จะเตือนตอน 9:00 ก่อนบิลครบกำหนด' : 'On: a reminder at 9:00 before a bill is due');
  else if (r === 'denied') { cfg.notify = false; saveCfg(); render(); toast(th ? 'เบราว์เซอร์ไม่อนุญาตแจ้งเตือน เปิดได้ในตั้งค่าของเบราว์เซอร์' : 'Notifications are blocked. Allow them in your browser settings.'); }
  else { cfg.notify = false; saveCfg(); render(); toast(th ? 'เบราว์เซอร์นี้ส่งแจ้งเตือนไม่ได้' : 'This browser can’t show reminders'); }
}
// this browser stays signed up for pushes while any of them is on
const remWanted = () => !!(cfg.daily || cfg.notify || cfg.fpush);
// pushes from friends (web): when a friend asks to be friends, records something with you, says they paid, or adds to a group
async function setFriendPush(on) {
  const th = curLang() === 'th';
  if (on && !fbUser) { toast(th ? 'เข้าสู่ระบบก่อน' : 'Sign in first'); return; }
  cfg.fpush = !!on; saveCfg(); render();
  let r = 'none';
  try { r = await remWebSub(remWanted()); } catch (e) { r = 'err'; }
  if (!on) return;
  if (r === 'ok') toast(th ? 'เปิดแล้ว จะแจ้งเมื่อเพื่อนเพิ่มรายการหรือจ่ายเงิน' : 'On: you’ll hear when a friend adds something or pays');
  else { cfg.fpush = false; saveCfg(); render(); toast(r === 'denied' ? (th ? 'เบราว์เซอร์ไม่อนุญาตแจ้งเตือน เปิดได้ในตั้งค่าของเบราว์เซอร์' : 'Notifications are blocked. Allow them in your browser settings.') : (th ? 'เบราว์เซอร์นี้ส่งแจ้งเตือนไม่ได้' : 'This browser can’t show reminders')); }
}
// bills, cards or the date changed: send the new reminder days (only when they differ from what was sent last)
let remBT = 0;
function remBillsSync() {
  clearTimeout(remBT);
  remBT = setTimeout(() => {
    if (IOS || !fbUser || !settings.remPush || !cfg.notify) return;
    const b = billDates(), sig = b.join(',');
    if (LS.get('remB', '') === sig) return;
    remPatch({ b, dy: !!cfg.daily }).then(() => LS.set('remB', sig)).catch(() => {});
  }, 4000);
}
async function setDailyHour(h) {
  if (!REM_HOURS.includes(h)) return;
  cfg.dailyH = h; saveCfg(); render();
  if (IOS) { scheduleReminders(); return; }
  if (fbUser && settings.remPush) { try { await remPatch(remBase()); } catch (e) {} }
}
// something was written down: today needs no reminder (one small write a day, only when a reminder is on somewhere)
function remMark() {
  const d = todayStr();
  if (LS.get('remLast', '') === d) return;
  LS.set('remLast', d);
  if (IOS && cfg.daily) scheduleReminders();
  if (fbUser && settings.remPush) remPatch({ last: d }).catch(() => LS.set('remLast', ''));
}
function remNotifs(now) {
  if (!cfg.daily) return [];
  const th = curLang() === 'th', out = [], done = wroteToday();
  const T1 = th ? ['วันนี้ยังไม่ได้จดเลยนะ 🍋', 'น้องเลมอนรออยู่นะ 🍋', 'จดก่อนนอนกันเถอะ 🌙'] : ["Nothing written down today 🍋", 'Your lemon is waiting 🍋', 'A quick one before bed? 🌙'];
  const B1 = th ? ['ใช้อะไรไปบ้าง มาจดกันหน่อย แป๊บเดียวเสร็จ', 'วันนี้ยังไม่มีรายการเลย จดก่อนลืมกัน', 'ใช้ 10 วินาที แล้วจะรู้ว่าเงินไปไหน'] : ['What did you spend today? It takes a second.', 'No entries yet today. Jot them down before you forget.', 'Ten seconds now, and you will know where it went.'];
  for (let k = 0; k < 7; k++) {
    const d = new Date(); d.setDate(d.getDate() + k); d.setHours(remHour(), 0, 0, 0);
    if (d.getTime() <= now + 60000 || (k === 0 && done)) continue;
    out.push({ title: T1[k % 3], body: B1[k % 3], schedule: { at: d, allowWhileIdle: true }, at: d.getTime() });
  }
  return out;
}
// the web, when the app is open: after the hour, once a day, if nothing is written down yet
function remNudge() {
  if (IOS || !cfg.daily || !NATIVE || setupActive() || document.visibilityState !== 'visible') return;
  const d = todayStr();
  if (new Date().getHours() < remHour() || LS.get('remNudge', '') === d || wroteToday()) return;
  LS.set('remNudge', d);
  toast(curLang() === 'th' ? 'วันนี้ยังไม่ได้จดเลยนะ 🍋' : 'Nothing written down today yet 🍋', null, 'wonder');
}
setTimeout(remNudge, 5000);
document.addEventListener('visibilitychange', () => setTimeout(remNudge, 1200));
// opened from a reminder: go straight to Add (the daily one) or to Bills (a bill reminder)
const remGo = { entry: 'entry', subs: 'subs', friends: 'friends' };
{ const m = /[?&]go=(entry|subs|friends)\b/.exec(location.search); if (m) { try { history.replaceState(null, '', location.pathname); } catch (e) {} setTimeout(() => { if (!setupActive()) { showPage(remGo[m[1]]); render(); } }, 600); } }
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', ev => { const g = ev.data && remGo[ev.data.go]; if (g && !setupActive()) { showPage(g); render(); } });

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
const dueSubs = () => sortedSubs().filter(x => !onCard(x) && x.remind >= 0 && daysUntil(x.next) <= x.remind);

const isInc = x => x.kind === 'income';      // a recurring income (salary, rent you receive…) lives in Bills too, but money comes in
const subKind = x => isInc(x) ? 'income' : (x.kind === 'card' && Array.isArray(x.plan) && x.plan.length > 0) ? 'card' : (x.kind === 'bill' ? 'bill' : 'sub');
const isCard = x => x.kind === 'card' && Array.isArray(x.plan) && x.plan.length > 0;
const curAmt = x => isCard(x) ? x.plan[0] : x.amount;
/* An installment plan on a credit card is never paid on its own: on its date each month the installment goes onto the card as
   spending (an expense entry on the card), so it lands in that card's bill and is paid with the card. */
const onCard = x => isCard(x) && isCardAcct(x.acc);
function postCardPlans() {
  const today = todayStr(), have = new Set(tx.map(t => t.id)), added = [];
  let subs = subsList(), changed = false;
  subs = subs.map(x => {
    if (!onCard(x) || x.next > today) return x;
    let y = Object.assign({}, x, { plan: x.plan.slice() });
    while (y.plan.length && y.next <= today) {
      const id = 'inst-' + y.id + '-' + y.next;   // the same id on every device, so a plan posted elsewhere is not posted twice
      if (!have.has(id)) {
        const t = { id, date: y.next, type: 'expense', amount: y.plan[0], method: 'account', account: y.acc, category: y.cat || NONE, sub: '', note: y.name,
                    travel: 0, createdAt: new Date().toISOString() };
        tx.push(t); queue.push({ op: 'add', tx: t }); added.push(t); have.add(id);
      }
      y.plan.shift();
      y.next = ymd(addMonthsDom(parseYmd(y.next), 1, y.dom || parseYmd(y.next).getDate()));
      if (y.plan.length) y.amount = y.plan[0];
    }
    changed = true;
    return y.plan.length ? y : null;
  }).filter(Boolean);
  if (!changed) return false;
  if (added.length) saveTx();
  saveSubs(subs);
  return true;
}
function renderSubs() {
  const list = sortedSubs();
  const monthly = list.filter(x => !isInc(x)).reduce((s, x) => s + (isCard(x) ? x.plan[0] : (x.cycle === 'year' ? x.amount / 12 : x.amount)), 0);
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
function dueLabel(skipToday) {
  const due = dueSubs().filter(x => !skipToday || daysUntil(x.next) > 0).concat(cardDueItems());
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
  if (onCard(x)) { const c = cardsList().find(k => cardKey(k) === x.acc); if (c) payCard(c.id); return; }   // paid with the card's bill
  if (x.kind === 'bill') openPayBill(id); else payNow(id);
}
function payNow(id, amtOv, dateOv) {
  const x = subsList().find(q => q.id === id); if (!x) return;
  const amt = amtOv > 0 ? amtOv : curAmt(x);
  const t = {
    id: uid(), date: dateOv || todayStr(), type: isInc(x) ? 'income' : 'expense', amount: amt,
    method: x.acc === CASH_KEY ? 'cash' : 'account', account: x.acc === CASH_KEY ? '' : x.acc,
    category: x.cat || NONE, sub: '', note: x.name, travel: 0, createdAt: new Date().toISOString()
  };
  tx.push(t); queue.push({ op: 'add', tx: t }); saveTx(); statAdd('bill');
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

/* ---------- Today card (Add page, iPhone): what is due today or late, with Approve / Tomorrow ---------- */
const todayItems = () => NATIVE ? sortedSubs().filter(x => !onCard(x) && x.remind >= 0 && daysUntil(x.next) <= 0) : [];
function todayModel() {
  const th = curLang() === 'th', all = todayItems();
  return { today: all.slice(0, 3).map(x => ({ id: x.id, title: x.name, amt: (isInc(x) ? '+' : '') + baht(curAmt(x)), inc: isInc(x),
      sub: dueText(daysUntil(x.next), x.next) + ' · ' + subAcc(x.acc), ok: isInc(x) ? (th ? 'รับแล้ว' : 'Received') : x.kind === 'bill' ? (th ? 'ใส่ยอดจริง' : 'Enter amount') : (th ? 'จ่ายแล้ว' : 'Paid'),
      snz: th ? 'พรุ่งนี้' : 'Tomorrow' })),
    todayHead: th ? 'วันนี้' : 'Today', todayMore: all.length > 3 ? (th ? '+อีก ' + (all.length - 3) + ' รายการในแท็บ Bills' : '+' + (all.length - 3) + ' more in Bills') : '' };
}
function snoozeSub(id) {
  const x = subsList().find(q => q.id === id); if (!x) return;
  saveSubs(subsList().map(q => q.id === id ? Object.assign({}, q, { next: ymd(addDays(todayDate(), 1)) }) : q));
  render(); toast(curLang() === 'th' ? 'เลื่อนไปพรุ่งนี้แล้ว' : 'Moved to tomorrow'); sync();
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
  cf = c ? { id, name: c.name, limit: String(c.limit || ''), cutoff: c.cutoff ? String(c.cutoff) : '', due: c.due ? String(c.due) : '', open: c.open ? String(c.open) : '', minPct: c.minPct ? String(c.minPct) : '', minAmt: c.minAmt ? String(c.minAmt) : '' }
         : { id: '', name: '', limit: '', cutoff: '', due: '', open: '', minPct: '', minAmt: '' };
  formSession++; pushChrome();
}
function cardForm() {
  const secs = [
    { header: { title: 'Card name' }, footer: cf.id ? 'The name can’t be changed after the card is created.' : '',
      rows: cf.id ? [{ type: 'row', title: cf.name }] : [{ type: 'field', id: 'cname', left: true, kbd: 'text', value: cf.name, placeholder: 'e.g. KTC Visa' }] },
    { header: { title: 'Credit limit' }, rows: [{ type: 'field', id: 'climit', big: true, kbd: 'decimal', value: cf.limit, placeholder: '0.00' }] },
    { header: { title: 'Statement cut-off day' }, footer: 'The day of the month your statement closes (1–31). Optional.', rows: [{ type: 'field', id: 'ccut', kbd: 'number', value: cf.cutoff, placeholder: EG('25') }] },
    { header: { title: 'Payment due day' }, footer: 'The day of the month you must pay by (1–31). Optional. You get a reminder before it.', rows: [{ type: 'field', id: 'cdue', kbd: 'number', value: cf.due, placeholder: EG('10') }] },
    { header: { title: 'Minimum payment (%)' }, footer: 'The share of the statement you must pay at least. Empty uses 8%, the Bank of Thailand’s rate until the end of 2028.', rows: [{ type: 'field', id: 'cminp', kbd: 'decimal', value: cf.minPct, placeholder: '8' }] },
    { header: { title: 'Minimum payment at least' }, footer: 'Some banks never ask for less than a fixed amount, such as ฿300 or ฿1,000. Optional.', rows: [{ type: 'field', id: 'cmina', kbd: 'decimal', value: cf.minAmt, placeholder: EG('300') }] },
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
    else if (o.id === 'cminp') cf.minPct = numOnly(String(o.v)).slice(0, 5); else if (o.id === 'cmina') cf.minAmt = numOnly(String(o.v));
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
  const mp = parseFloat(cf.minPct), ma = parseAmount(cf.minAmt);
  if (mp > 0 && mp <= 100 && mp !== CARD_MIN_PCT) c.minPct = mp;
  if (ma > 0) c.minAmt = ma;
  saveCards(cf.id ? cardsList().map(x => x.id === c.id ? c : x) : cardsList().concat([c]));
  cf = null; render(); toast('Saved'); sync();
}
async function showCardDetail(id) {
  const c = cardsList().find(x => x.id === id); if (!c) return;
  const st = cardStatus(c), lines = [];
  lines.push('Used  ' + baht(st.used), 'Limit  ' + baht(st.limit), 'Available  ' + baht(st.avail));
  if (st.lastCut) lines.push('Statement balance  ' + baht(st.billed), 'New since ' + F_DM.format(st.lastCut) + '  ' + baht(st.fresh));
  if (st.min > 0) lines.push('Minimum payment  ' + baht(st.min));
  if (st.due) lines.push('Payment due  ' + F_FULL.format(st.due) + ' (' + dueText(st.dueIn, ymd(st.due)).toLowerCase() + ')');
  const minToo = st.min > 0 && st.min < st.billed;
  const r = await askAlert(c.name, lines.join('\n'), [{ id: 'pay', title: minToo ? 'Pay in full' : 'Pay this card', style: 'default' }].concat(minToo ? [{ id: 'min', title: 'Pay the minimum', style: 'default' }] : [],
    window.WEBUI ? [{ id: 'pdf', title: 'Import statement (PDF)', style: 'default' }] : [], [{ id: 'edit', title: 'Edit', style: 'default' }, { id: 'close', title: 'Close', style: 'cancel' }]));
  if (r === 'edit') openCardForm(id); else if (r === 'pay') payCard(id); else if (r === 'min') payCard(id, st.min);
  else if (r === 'pdf') { const hnd = chromeH(); if (hnd) hnd.postMessage({ stmtPdf: id }); }
}
function payCard(id, only) {
  const c = cardsList().find(x => x.id === id); if (!c) return;
  const st = cardStatus(c);
  ui.mode = 'transfer'; ui.to = cardKey(c); ui.from = accountNames()[0] || CASH_KEY; if (ui.from === ui.to) ui.from = '';
  ui.category = ''; entryClear++; ui.smart = false;
  const amt = only > 0 ? only : st.billed > 0 ? st.billed : st.owedNow;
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
         : { id: '', kind: ui.billTab === 'bill' ? 'bill' : ui.billTab === 'card' ? 'card' : ui.billTab === 'sub' ? 'sub' : ui.billTab === 'income' ? 'income' : 'bill', name: '', amount: '', cycle: 'month', next: todayStr(), acc: (ui.billTab === 'card' && cardNames().length) ? CARD_PFX + cardNames()[0] : (accountNames()[0] || CASH_KEY), cat: '', remind: ui.billTab === 'income' ? 0 : 3, plan: [''] };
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
    if (!(amt > 0)) { toast('How much was it?'); return; }
    item = { id: sb.id || uid(), kind: sb.kind === 'bill' ? 'bill' : sb.kind === 'income' ? 'income' : undefined, name, amount: amt, cycle: sb.cycle, next: sb.next, dom: parseYmd(sb.next).getDate(), acc: sb.acc, cat: sb.cat, remind: Number(sb.remind) };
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
    sub: (t.type === 'expense' && !t.travel) ? (t.sub || '') : '',
    split: isSplit(t) ? t.splits.map(p => ({ c: tn(p.c), a: String(p.a) })) : null,
    acc: t.method === 'cash' ? CASH_KEY : tn(t.account),
    from: t.method === 'cash' ? CASH_KEY : tn(t.account),
    to: t.sub === TO_CASH ? CASH_KEY : tn(t.sub),
    rc: !!t.rc, rcImg: '', rcNew: '', rcDel: false
  };
  if (t.rc) receiptGet(id).then(d => { if (ed && ed.id === id) { ed.rcImg = d; pushChrome(); } });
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
  if (!(amt > 0)) { toast('How much was it?'); return; }
  const mode = editMode();
  const t = Object.assign({}, ed.orig, { amount: amt, date: ed.date || ed.orig.date, note: ed.note.trim() });
  delete t.splits;
  if (mode === 'transfer') {
    if (!ed.from || !ed.to || ed.from === ed.to) { toast('Pick two different accounts'); return; }
    t.method = ed.from === CASH_KEY ? 'cash' : 'account';
    t.account = ed.from === CASH_KEY ? '' : ed.from;
    t.sub = ed.to === CASH_KEY ? TO_CASH : ed.to;
  } else {
    t.method = ed.acc === CASH_KEY ? 'cash' : 'account';
    t.account = t.method === 'cash' ? '' : ed.acc;
    if (mode === 'travel') { t.category = TRAVEL; t.sub = ed.category; } else { t.category = ed.category || NONE; t.sub = (mode === 'expense' && subcatsOf(ed.category).includes(ed.sub)) ? ed.sub : ''; }
    if (mode === 'expense' && ed.split) {
      const parts = ed.split.map(p => ({ c: p.c, a: r2(parseAmount(p.a) || 0) }));
      if (parts.length < 2 || parts.some(p => !p.c || !(p.a > 0))) { toast('Pick a category and amount for every part'); return; }
      if (Math.abs(r2(parts.reduce((q, p) => q + p.a, 0)) - amt) > 0.009) { toast('The parts must add up to the total'); return; }
      t.splits = parts; t.category = parts.slice().sort((x, y) => y.a - x.a)[0].c; t.sub = '';
    }
  }
  if (ed.rcNew) { t.rc = 1; receiptPut(t.id, ed.rcNew); }
  else if (ed.rcDel) { t.rc = 0; receiptDel(t.id); }
  tx = tx.map(x => x.id === t.id ? t : x);
  queueUpdate(t);
  saveTx(); saveQueue();
  closeEdit(); render();
  toast('Got it, updated');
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
  if (af) { assetSheetAction(); return; }
  if (pf) { paySheetAction(); return; }
  if (gf) { goalSheetAction(); return; }
  if (ie || df) { debtSheetAction(); return; }
  if (gx) { gxSheetAction(); return; }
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
  ui.listEdit = '';
  ui.settingsSub = toConnect === true ? 'connect' : (typeof toConnect === 'string' && SET_SUBS[toConnect]) ? toConnect : '';   // the iPhone app shows Connect as its own page
  ui.directSub = typeof toConnect === 'string' && !!ui.settingsSub;   // opened straight onto a sub-page (e.g. Profile → Tax): back returns to where it came from
  showPage('settings');
  if (toConnect === true) setTimeout(() => $('#connectSec').scrollIntoView({ block: 'start' }), 0);
}
function closeSettings() { if (ui.page === 'settings') { ui.leaving = true; try { goBack(); } finally { ui.leaving = false; } } }
function markSettingsSegs() {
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
  if (!persistLists()) { closeSettings(); return; }   // nothing changed
  closeSettings();
  render();
  toast('Settings saved');
}
/* The lists on the Settings pages are edited in a draft. This writes the draft to the device and queues it for the account, so an
   icon or a name is kept at once instead of waiting for the person to leave Settings. Returns false when nothing changed. */
function persistLists() {
  $$('.chip-input').forEach(commitAdd);
  const newLists = cloneLists(draft), newOpen = collectOpening();
  if (JSON.stringify([cloneLists(settings), openingMap()]) === JSON.stringify([newLists, newOpen])) return false;
  settings = applyRenames(Object.assign({}, settings, newLists, { opening: newOpen }));
  saveSettingsLocal();
  queue = queue.filter(o => o.op !== 'saveSettings');
  queue.push({ op: 'saveSettings', settings });
  saveQueue();
  ui.category = '';
  sync();
  return true;
}


/* ---------- native bars bridge (iPhone app only) ---------- */
function sheetInfo() {
  if (lf) return { title: 'Edit item', action: lfComplete() ? 'confirm' : 'close' };
  if (cf) return { title: cf.id ? 'Edit card' : 'New card', action: cfComplete() ? 'confirm' : 'close' };
  if (af) return { title: af.id ? 'Edit asset' : 'New asset', action: afComplete() ? 'confirm' : 'close' };
  if (pf) return { title: 'Pay ' + pf.name, action: pfComplete() ? 'confirm' : 'close' };
  if (gf) return { title: gf.id ? 'Edit goal' : 'New goal', action: gfComplete() ? 'confirm' : 'close' };
  if (ie) return { title: 'Edit item', action: ieComplete() ? 'confirm' : 'close' };
  if (df) return { title: dfTitle(), action: dfComplete() ? 'confirm' : 'close' };
  if (gx) return { title: gxTitle(), action: gxComplete() ? 'confirm' : 'close' };
  if (!$('#subSheet').hidden && sb) return { title: $('#subTitle').textContent, action: subComplete() ? 'confirm' : 'close' };
  if (!$('#editSheet').hidden && ed) return { title: $('#editTitle').textContent, action: editComplete() ? 'confirm' : 'close' };
  return null;
}
let avatarSent = null;
// the profile photo goes to the native bar only when it changed (it is a long text)
function avatarOut() { const a = (settings.profile && settings.profile.photo) || ''; if (a === avatarSent) return undefined; avatarSent = a; return a; }
/* per-category look the user chose: colour and/or their own picture, kept in settings.cstyle["expense|Food"] = { c: '#rrggbb', img: dataURL } */
const CAT_SUBS = ['expense', 'income', 'travel'];
const CAT_HEX = ['#F6B58E', '#C9A27E', '#8ED9B0', '#8FC4F5', '#F5D86A', '#F4A6C6', '#F29AA8', '#C3B4FA', '#F2998A', '#8E9BEA', '#B8B2A8', '#7CCFC8'];
const styleOf = (sub, name) => { const m = settings.cstyle; return (m && typeof m === 'object' && m[sub + '|' + name]) || {}; };
const stFor = (sub, raw) => { const a = styleOf(sub, raw); return (a.c || a.img) ? a : styleOf(sub, tn(raw)); };
const logoOf = name => { const m = settings.logos, p = parentOf(name); return (m && typeof m === 'object' && typeof m[name] === 'string') ? m[name] : (p ? logoOf(p) : ''); };   // bank logo the user added to an account (a small image)
function setProfile(p) {
  settings = Object.assign({}, settings, { profile: Object.assign({}, settings.profile || {}, p) });
  saveSettingsLocal();
  queue = queue.filter(o => o.op !== 'saveSettings');
  queue.push({ op: 'saveSettings', settings });
  saveQueue();
  sync();
  if (!('fcode' in p) && typeof frPublish === 'function') setTimeout(() => frPublish().catch(() => {}), 0);   // friends see the new name, photo or PromptPay number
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
      rows: [{ type: 'row', id: 'psync', tap: true, title: 'Sync now', value: chromeSync.text || '', vk: bad ? 'neg' : 'muted', light: true }] }); }
  secs.push({ rows: (window.WEBUI ? [{ type: 'row', id: 'help', tap: true, title: 'How to use', value: '', vk: 'muted', chevron: 'right', light: true }] : []).concat([{ type: 'row', id: 'tax', tap: true, title: 'Tax', value: '', vk: 'muted', chevron: 'right', light: true }, { type: 'row', id: 'settings', tap: true, title: 'Settings', value: '', vk: 'muted', chevron: 'right', light: true }]) });
  let web;
  if (window.WEBUI) {
    const have = new Set(tx.map(t => t.date)), d = todayDate();
    if (!have.has(ymd(d))) d.setDate(d.getDate() - 1);
    let streak = 0; while (have.has(ymd(d))) { streak++; d.setDate(d.getDate() - 1); }
    const first = dates.length ? dates[0] : '', days = first ? Math.max(1, Math.round((todayDate() - parseYmd(first)) / 86400000) + 1) : 0;
    web = { name: profileName(), email: fbUser ? fbUser.email || '' : '', photo: pr.photo || '', sync: chromeSync.text || '', syncBad: chromeSync.state === 'err', signedIn: !!fbUser,
      stats: [[tx.length, 'entries'], [streak, streak === 1 ? 'day streak' : 'day streak'], [days, days === 1 ? 'day tracking' : 'days tracking']].map(([v, l]) => ({ v: Number(v).toLocaleString('en-US'), l })),
      pp: !!pr.pp, fare: fareSummary(), hide: !!window.LMHIDE };
  }
  return { page: 'profile', colors, sections: secs, web };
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
        lang: curLang(), haptics: cfg.haptics !== false, outfit: cfg.outfit || 'auto', brand: entryColors().brand,
        page: setupActive() ? 'setup' : ui.page, title: setupActive() ? 'Lemoney' : settingsTitle(), back: setupActive() ? false : !!SUBPAGE[ui.page],
        tabs: setupActive() ? false : !SUBPAGE[ui.page], due: !$('#subsDot').hidden, dueN: dueSubs().length + cardDueItems().length,
        entry: (ui.page === 'entry' && !setupActive()) ? entryState() : null,
        screen: (open && !setupActive()) ? screenModel() : null,
        setup: (open && setupActive()) ? setupModel(entryColors()) : null,
        form: (open && sheet) ? formModel() : null,
        protect: !!(cfg.faceLock && PROTECTED[ui.page] && !setupActive()), lock: !open,
        auth: authGate() ? { step: acct.step, msg: acct.msg, bad: acct.bad, busy: acct.busy, email: acct.email } : null,
        modal: !!document.querySelector('.sheet:not([hidden]):not(#subSheet):not(#editSheet)'),
        sheet,
        sync: chromeSync.state, syncText: chromeSync.text, theme: cfg.theme, bg, avatar: avatarOut(), fnote: frBadge()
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
  const key = cfg.theme + cfg.skin + (matchMedia('(prefers-color-scheme: dark)').matches ? 'd' : 'l');
  if (colorCache.key !== key) {
    colorCache = { key, v: { bg: rgbOf('--bg'), card: rgbOf('--card'), text: rgbOf('--text'), muted: rgbOf('--muted'), chip: rgbOf('--chip'), line: rgbOf('--line'), brand: rgbOf('--brand'),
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
    account: ui.account, accLogos: Object.assign({}, ...names.map(n => logoOf(n) ? { [n]: logoOf(n) } : {})), allAccounts: names, subAccts: Object.fromEntries(topAccountNames().filter(n => subsOf(n).length).map(n => [n, subsOf(n)])),   // a sub-account shows its account's logo
      // every account, for the web app's "Paid from" picker
    catLabel: ui.mode === 'travel' ? 'Travel type' : 'Category',
    fareOn: ui.mode === 'travel' && /MRT|BTS|ARL|Airport|แอร์พอร์ต/i.test(String(ui.category || '')),
    tags: tagList().slice(0, 30),
    ...fxModel(),
    mers: (ui.mode === 'expense' || ui.mode === 'travel') ? favChips(merchantNames(), 'merchants', ui.merchant, ui.merOpen) : [], merchant: ui.merchant,
    subs: ui.mode === 'expense' ? subcatsOf(ui.category) : [], sub: ui.sub || '',
    cats: isTr ? [] : favChips(listFor(ui.mode).map(c => parseItem(c).name), ui.mode, ui.category, ui.catOpen), category: ui.category,
    ends: isTr ? [{ v: CASH_KEY, n: 'Cash' }].concat(pickNames(names, [ui.from]).map(n => ({ v: n, n }))) : [], toEnds: isTr ? [{ v: CASH_KEY, n: 'Cash' }].concat(pickNames(names, [ui.from, ui.to]).map(n => ({ v: n, n })), cnames.map(n => ({ v: CARD_PFX + n, n }))) : [], from: ui.from, to: ui.to,
    date: ui.date, saveTitle: $('#saveBtn').textContent,
    due: ui.page === 'entry' ? dueLabel(NATIVE) : '',   // computed here, not read from the DOM: the DOM banner is refreshed a moment after a page change
    ...(ui.page === 'entry' ? todayModel() : {}),
    quick: ui.page === 'entry' ? quickEntries() : [],
    receipt: !!entryReceipt, setup: !hasBackend(), clear: entryClear, fill: entryFill, noteFill: entryNote, focus: entryFocus,
    colors, accent: colors[ui.mode], smart: !!ui.smart, ai: !!qkAiModel
  };
}
function fxModel() {
  const c = fxCur(), r = LS.get('fxRates', null);
  if (c && (!r || r.day !== todayStr())) fxFetch();
  const fx = c ? fxRate(c) : null;
  return { curOn: ui.mode !== 'transfer', cur: c, curSym: curSym(c || 'THB'), curs: CURS.map(([v, sym]) => ({ v, sym })),
    fx: fx ? { rate: fx.rate, manual: fx.manual, date: fx.date } : null, fxBusy };
}
function entryAction(kind, v) {
  if (kind === 'account' || kind === 'category' || kind === 'merchant' || kind === 'sub') v = unT(v);
  switch (kind) {
    case 'receipt': {
      const h = chromeH(); if (!h) break;
      if (!entryReceipt) { h.postMessage({ readSlip: 1 }); break; }
      askAlert('Receipt photo', 'A photo is attached and will be saved with this entry.',
        [{ id: 'view', title: 'View' }, { id: 'pick', title: 'Change photo' }, { id: 'rm', title: 'Remove photo', style: 'destructive' }, { id: 'no', title: 'Cancel', style: 'cancel' }])
        .then(r => { if (r === 'view') h.postMessage({ viewImage: entryReceipt }); else if (r === 'pick') h.postMessage({ readSlip: 1 }); else if (r === 'rm') { entryReceipt = ''; renderEntry(); } });
      break;
    }
    case 'sub': ui.sub = ui.sub === v ? '' : v; renderEntry(); break;
    case 'quick': { const t = txById(String(v)); if (t) { fillFromTx(t); renderEntry(); } break; }
    case 'mode': ui.mode = v; ui.category = ''; ui.sub = ''; ui.catOpen = false; renderEntry(); break;
    case 'method': ui.method = v; renderEntry(); break;
    case 'card': ui.card = unT(v); renderEntry(); break;
    case 'account':
      if (v === '__more__' || v === '__less__') { ui.accOpen = v === '__more__'; renderEntry(); break; }
      ui.account = v; ui.accOpen = false; renderEntry(); break;
    case 'category':
      if (v === '__more__' || v === '__less__') { ui.catOpen = v === '__more__'; renderEntry(); break; }
      ui.category = ui.category === v ? '' : v; ui.sub = ''; ui.catOpen = false; renderEntry(); break;
    case 'merchant':
      if (v === '__more__' || v === '__less__') { ui.merOpen = v === '__more__'; renderEntry(); break; }
      ui.merchant = ui.merchant === v ? '' : v; ui.merOpen = false;
      if (ui.merchant && ui.mode === 'expense' && !ui.category) { const c = guessCat(ui.merchant); if (c) { ui.category = c; ui.sub = ''; } }   // picked a shop and no category yet: fill in its usual one
      renderEntry(); break;
    case 'from': ui.from = v; if (ui.to === ui.from) ui.to = ''; renderEntry(); break;
    case 'to': ui.to = v; if (ui.from === ui.to) ui.from = ''; renderEntry(); break;
    case 'swap': [ui.from, ui.to] = [ui.to, ui.from]; renderEntry(); break;
    case 'date': ui.date = v || todayStr(); break;
    case 'note': $('#note').value = String(v); break;
    case 'amount': $('#amount').value = String(v).replace(/[^\d.,]/g, ''); sizeAmount(); break;
    case 'save': addEntry(); break;
    case 'smart': ui.smart = !!v; LS.set('entrySmart', ui.smart); if (ui.smart) qkAiLoad(); renderEntry(); break;
    case 'qkSave': qkSave(String(v || '')); break;
    case 'qkSet': { const o = typeof v === 'string' ? JSON.parse(v) : v; if (o && o.key != null) { ui.qkOv = Object.assign({}, ui.qkOv, { [o.key]: { type: o.mode === 'income' ? 'income' : 'expense', travel: o.mode === 'travel', cat: o.cat } }); } break; }
    case 'cur': ui.cur = (v === 'THB' || !v) ? '' : String(v); LS.set('entryCur', ui.cur); if (ui.cur) fxFetch(); renderEntry(); break;
    case 'fxrate': {   // a rate typed by hand for the chosen currency; empty goes back to the day's rate
      const c = fxCur(); if (!c) break;
      const man = Object.assign({}, LS.get('fxMan', {})), n = parseFloat(String(v).replace(/,/g, ''));
      if (n > 0) man[c] = n; else delete man[c];
      LS.set('fxMan', man); if (!(n > 0)) fxFetch(true); renderEntry(); break;
    }
    case 'setup': openSettings(true); break;
    case 'due': showPage('subs'); break;
    case 'todayApprove': { const x = subsList().find(q => q.id === v); if (x) payTap(v); break; }
    case 'todaySnooze': snoozeSub(String(v)); break;
  }
}


/* ---------- native list screens (Balance, Subs, Recent, Summary, Settings) and form sheets: model out, actions in ---------- */
let screenNonce = 0;
const refreshScreen = () => { screenNonce++; pushChrome(); };   // forces the native side to rebuild (e.g. a switch that must snap back)
const numOnly = v => String(v).replace(/[^\d.,]/g, '');
const segItems = pairs => pairs.map(([v, n]) => ({ v, n }));

/* a debt paid back through an account, shown in Recent and Today next to the entries (read-only: the debt itself moves the balance, so it is not a tx).
   Both sides get one: the one who lent sees money in once they confirm, the friend sees money out from the account they picked when they said they paid. */
function debtMoves() {
  const th = curLang() === 'th', all = debtsAll();
  // the loan itself: money out for the one who lent, money in for the one who borrowed (a part paid back keeps its whole item's account, so only the whole item counts, with what was paid of it)
  // an item a friend sent shows even before its account is picked (tapping the row picks one); your own items only with an account
  const loans = all.filter(e => (e.acct || e.inbox) && e.kind !== 'split' && !e.of && Number(e.owed)).map(e => {
    const lent = e.owed > 0, who = (e.fuid && frName(e.fuid)) || e.person || '?', d = e.date;
    return { id: 'dm:' + e.id + ':l', debt: e.id, date: d, createdAt: e.createdAt || d, type: lent ? 'expense' : 'income', amount: r2(Math.abs(Number(e.owed)) + (Number(e.pt) || 0)),
      cash: e.acct === CASH_KEY, account: e.acct, what: e.what || e.note || '', sid: e.inbox ? (e.of || e.sid) : '', mk: 'acct',
      title: lent ? (th ? 'ให้ ' + who + ' ยืม' : 'Lent to ' + who) : (th ? 'ยืมจาก ' : 'Borrowed from ') + who };
  });
  // paid back: a split the friend already recorded as an expense is that money out already
  return loans.concat(all.filter(e => e.paid && !e.ox && Number(e.owed) && (e.paidAcct || (e.inbox && !(e.kind === 'split' && e.rx)))).map(e => {
    const inn = e.owed > 0, who = (e.fuid && frName(e.fuid)) || e.person || '?', d = e.paidDate || e.date;
    return { id: 'dm:' + e.id, debt: e.id, date: d, createdAt: d + 'T23:59', type: inn ? 'income' : 'expense', amount: Math.abs(Number(e.owed)),
      cash: e.paidAcct === CASH_KEY, account: e.paidAcct, what: e.what || e.note || '', sid: e.inbox ? (e.of || e.sid) : '', mk: 'pacct',
      title: inn ? (th ? 'ได้รับคืนจาก ' : 'Paid back by ') + who : (th ? 'คืนเงินให้ ' : 'Paid back to ') + who };
  }));
}
const isDm = t => String(t && t.id).indexOf('dm:') === 0;
const dmItem = v => String(v).slice(3).replace(/:l$/, '');
const dmNoAcct = lang => lang === 'th' ? 'ยังไม่เลือกบัญชี · แตะเพื่อเลือก' : 'No account yet · tap to pick';
// tapping a row: one with no account yet (an item a friend sent) asks which account the money went through; the rest open the debt item
async function dmTap(v) {
  const t = debtMoves().find(x => x.id === String(v)); if (!t) return;
  if (t.account || !t.sid) { showItemDetail(dmItem(t.id)); return; }
  const th = curLang() === 'th', names = accountNames(), inn = t.type === 'income';
  const opts = names.slice(0, 6).map(n => ({ id: 'a:' + n, title: T(tn(n)) })).concat([{ id: 'a:' + CASH_KEY, title: th ? 'เงินสด' : 'Cash' }, { id: 'x', title: th ? 'ยกเลิก' : 'Cancel', style: 'cancel' }]);
  const r = await askAlert(inn ? (th ? 'เงินเข้าบัญชีไหน' : 'Money in to') : (th ? 'เงินออกจากบัญชีไหน' : 'Money out from'), t.title + ' · ' + baht(t.amount), opts);
  if (!r || r === 'x') return;
  shMetaSet(t.sid, t.mk === 'acct' ? { acct: r.slice(2), rec: 1 } : { pacct: r.slice(2) }); render(); toast(th ? '✓ บันทึกแล้ว' : '✓ Recorded');
}
function dmRow(t) {
  const th = curLang() === 'th';
  return { type: 'row', id: t.id, tap: true, icon: 'sf:person.2.fill@3', title: t.title,
    sub: [th ? 'หนี้' : 'Debt', t.what, t.cash ? 'Cash' : t.account ? (tn(acctLabel(t.account)) || 'Account') : dmNoAcct(curLang())].filter(Boolean).join(' · '),
    value: (t.type === 'income' ? '+' : '−') + baht(t.amount), vk: t.type };
}
function txRow(t, mp) {
  if (isDm(t)) return dmRow(t);
  const info = itemInfo(t, mp);
  const end = (cash, name) => cash ? 'Cash' : (tn(acctLabel(name)) || 'Account');
  const way = t.type === 'transfer' ? end(t.method === 'cash', t.account) + ' → ' + end(t.sub === TO_CASH, t.sub) : end(t.method === 'cash', t.account);
  const sign = t.type === 'transfer' ? '' : t.type === 'income' ? '+' : '−';
  return { type: 'row', id: t.id, tap: true, del: t.id, icon: info.icon, tint: info.tint, logo: info.img, title: info.title, sub: (t.type === 'expense' && recurring().ids.has(t.id) ? '🔁 ' : '') + (t.rc ? '📎 ' : '') + [t.fc ? fxMoney(t.fc, t.fa) : '', isSplit(t) ? (curLang() === 'th' ? 'แบ่ง: ' : 'Split: ') + t.splits.map(p => tn(p.c)).join(', ') : (t.type === 'expense' && !t.travel && t.sub ? t.sub : ''), way, t.note].filter(Boolean).join(' · '),
    value: sign + baht(t.amount), vk: t.type };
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
    const dayExp = sum(all.filter(x => x.date === g.date && x.type === 'expense' && !isDm(x)));
    return { header: { title: dateLabel(g.date), trailing: dayExp ? 'Spent ' + baht(dayExp) : '' }, rows: g.items.map(t => txRow(t, mp)) };
  });
}

/* ---- vs previous period (same days so far, or the whole period) ---- */
function prevPeriod(range, p) {
  if (range === 'week') { const a = addDays(parseYmd(p.s), -7); return { s: ymd(a), e: ymd(addDays(a, 6)) }; }
  if (range === 'month') return cycRange(cycShift(p.y + '-' + pad(p.m + 1), -1));
  if (range === 'year') return { s: `${p.y - 1}-01-01`, e: `${p.y - 1}-12-31` };
  if (range === 'quarter') { const k0 = cycShift(p.y + '-' + pad(p.m + 1), -3); return { s: cycRange(k0).s, e: cycRange(cycShift(k0, 2)).e }; }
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
  xp(a).forEach(t => ca.set(catKey(t), (ca.get(catKey(t)) || 0) + t.amount));
  xp(b).forEach(t => cb.set(catKey(t), (cb.get(catKey(t)) || 0) + t.amount));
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
  const head = { title: ui.range === 'week' ? 'vs last week' : ui.range === 'year' ? 'vs last year' : ui.range === 'quarter' ? 'vs last quarter' : 'vs last month' };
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

const kb = v => { const a = Math.abs(v), sg = v < 0 ? '−' : ''; return a >= 1e6 ? sg + (a / 1e6).toFixed(1) + 'M' : a >= 1000 ? sg + (a / 1000).toFixed(1) + 'k' : sg + Math.round(a); };   // short numbers for the year table
function summaryModel(colors) {
  if (ui.range === 'quarter') missionDone('quarter');
  const p = periodOf(ui.range, ui.anchor);
  const inRange = tx.filter(t => t.date >= p.s && t.date <= p.e);
  const inc = inRange.filter(t => t.type === 'income');
  const exp = inRange.filter(t => t.type === 'expense');
  const incSum = sum(inc), expSum = sum(exp), net = incSum - expSum;
  const cur = isCurrent(p);
  const secs = [];
  secs.push({ rows: [{ type: 'seg', id: 'range', plain: true, sel: ui.range, items: segItems([['day', 'Day'], ['week', 'Week'], ['month', 'Month'], ['quarter', 'Quarter'], ['year', 'Year']]) }] });
  secs.push({ rows: [{ type: 'nav', title: periodLabel(ui.range, p), next: !cur, today: !cur }] });
  secs.push({ rows: [{ type: 'totals', items: [
    { l: 'Balance', v: baht(net), k: net < 0 ? 'neg' : '' }, { l: 'Income', v: baht(incSum), k: 'inc' }, { l: 'Expenses', v: baht(expSum), k: 'exp' }] }] });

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

  /* cash flow: the last 6 months, income against expenses */
  if (ui.range === 'week' || ui.range === 'month') {
    const th = curLang() === 'th', now = new Date();
    const ck = cycKey(ymd(now));
    const ms = Array.from({ length: 6 }, (_, k) => { const pre = cycShift(ck, k - 5); return { d: new Date(Number(pre.slice(0, 4)), Number(pre.slice(5, 7)) - 1, 1), pre, cur: k === 5 }; });
    ms.forEach(m => {
      m.i = sum(tx.filter(t => t.type === 'income' && cycKey(t.date) === m.pre));
      m.e = sum(tx.filter(t => t.type === 'expense' && cycKey(t.date) === m.pre));
      m.net = r2(m.i - m.e);
    });
    if (ms.some(m => m.i || m.e)) {
      const full = m => F_M.format(m.d) + ' ' + m.d.getFullYear();
      secs.push({ header: { title: th ? 'กระแสเงินสด 6 เดือน' : 'Cash flow · 6 months' },
        footer: th ? 'ส่วนต่าง = รายรับ − รายจ่ายของแต่ละเดือน ติดลบคือใช้เกินรายได้' : 'Net = income − expenses each month. Negative means you spent more than you earned.',
        rows: [{ type: 'chart', buckets: ms.map(m => ({ l: F_M.format(m.d), e: m.e, i: m.i, cur: m.cur, tip: `${full(m)} · Spent ${baht(m.e)} · Income ${baht(m.i)}` })) }]
          .concat(ms.slice().reverse().filter(m => m.i || m.e).map(m => ({ type: 'row', title: F_M.format(m.d), sub: (th ? 'รายรับ ' : 'Income ') + baht(m.i) + ' · ' + (th ? 'รายจ่าย ' : 'Expenses ') + baht(m.e), value: (m.net > 0 ? '+' : '') + baht(m.net), vk: m.net < 0 ? 'neg' : '' }))) });
    }
  }

  /* the year as a table: a row per month (income, spent, left, % kept) */
  if (ui.range === 'year' || ui.range === 'quarter') {
    const rows = [], tot = { i: 0, e: 0 }, m0 = ui.range === 'quarter' ? p.m : 0;
    for (let m = m0; m < m0 + (ui.range === 'quarter' ? 3 : 12); m++) {
      const pre = p.y + '-' + pad(m + 1), d = new Date(p.y, m, 1);
      if (pre > cycKey(todayStr())) break;
      const i = sum(inc.filter(t => cycKey(t.date) === pre)), e = sum(exp.filter(t => cycKey(t.date) === pre));
      tot.i += i; tot.e += e;
      rows.push({ cells: [F_M.format(d), kb(i), kb(e), kb(i - e), i > 0 ? Math.round((i - e) / i * 100) + '%' : '–'], k: pre === cycKey(todayStr()) ? 'cur' : (i - e < 0 ? 'neg' : ''), id: 'ym:' + pre });
    }
    if (rows.length && (tot.i || tot.e)) {
      rows.push({ cells: ['Total', kb(tot.i), kb(tot.e), kb(tot.i - tot.e), tot.i > 0 ? Math.round((tot.i - tot.e) / tot.i * 100) + '%' : '–'], k: 'tot' });
      secs.push({ header: { title: 'Month by month' }, footer: 'Kept = what is left of the income that month. Tap a month to open it.',
        rows: [{ type: 'table', cols: ['Month', 'Income', 'Spent', 'Left', 'Kept'], rows }] });
    }
  }

  /* spending by group, against your usual month, and against your income */
  if (ui.range === 'month' && exp.length) {
    const g = {}; xp(exp).forEach(t => { const k = t.travel ? groupOf(TRAVEL) : groupOf(tn(t.category)); g[k] = (g[k] || 0) + t.amount; });
    const parts = GROUPS.filter(x => g[x[0]]).map(x => [x[1], g[x[0]]]);
    if (parts.length) { const tot = sum(xp(exp)); secs.push({ header: { title: 'By group' }, footer: Object.keys(settings.catGroups || {}).length ? '' : 'Every category starts in Everyday. Set the groups in Settings → Category groups.',
      rows: [{ type: 'stack', parts: compParts(parts, tot).map(q => ({ n: q.name, v: baht(q.v), pct: q.pct, c: q.other ? -1 : q.ci, f: q.v })) }] }); }
    const rows = [];
    const prev = [1, 2, 3].map(k => { const pre = cycShift(p.y + '-' + pad(p.m + 1), -k); return sum(tx.filter(t => t.type === 'expense' && cycKey(t.date) === pre)); }).filter(v => v > 0);
    if (prev.length) {
      const avg = prev.reduce((a, v) => a + v, 0) / prev.length;
      rows.push({ type: 'row', title: cur ? 'So far, against a usual month' : 'Against a usual month', sub: 'Usual month ' + baht(Math.round(avg)) + ' (average of ' + prev.length + (prev.length === 1 ? ' month before)' : ' months before)'),
        value: Math.round(expSum / avg * 100) + '%' });
    }
    if (incSum > 0) rows.push({ type: 'row', title: 'Of your income', sub: 'Spent ' + Math.round(expSum / incSum * 100) + '% · kept ' + Math.max(0, Math.round((incSum - expSum) / incSum * 100)) + '%', value: baht(Math.max(0, incSum - expSum)), vk: incSum - expSum < 0 ? 'neg' : 'income' });
    if (ui.range === 'month' && isCurrent(p)) {   // where this cycle is heading
      const fc = cycleForecast(), th = curLang() === 'th', over = fc.budget > 0 && fc.forecast > fc.budget;
      rows.push({ type: 'row', title: 'Forecast at the end of this month',
        sub: (th ? 'รายจ่ายรายวัน ~' : 'Everyday ~') + baht(Math.round(fc.everyday + fc.avg * (fc.toNext - 1)))
          + (fc.spent - fc.everyday + fc.unpaid > 0 ? (th ? ' + บิล/ค่าคงที่ ' : ' + bills & fixed ') + baht(Math.round(fc.spent - fc.everyday + fc.unpaid)) : '')
          + (over ? (th ? ' · เกินงบ ~' : ' · over budget by ~') + baht(Math.round(fc.forecast - fc.budget)) : ''),
        value: '~' + baht(Math.round(fc.forecast)), vk: over ? 'neg' : '' });
    }
    if (rows.length) secs.push({ header: { title: 'How this month compares' }, rows });
  }

  /* tags used in this period */
  {
    const tg = {}, n = {};
    inRange.filter(t => t.type === 'expense').forEach(t => tagsOf(t.note).forEach(x => { tg[x] = (tg[x] || 0) + t.amount; n[x] = (n[x] || 0) + 1; }));
    const keys = Object.keys(tg).sort((a, b) => tg[b] - tg[a]);
    if (keys.length) secs.push({ header: { title: 'Tags' }, footer: 'Spending with a #tag in the note. Tap a tag to see its entries.',
      rows: keys.slice(0, 8).map(x => ({ type: 'row', id: 'tag:' + x, tap: true, title: x, sub: n[x] + (n[x] === 1 ? ' entry' : ' entries'), value: baht(tg[x]), chevron: 'right' })) });
  }

  /* monthly budget */
  if (ui.range === 'month' || ui.range === 'week') {
    const b = budgets();
    const head = { title: ui.range === 'week' && !ui.budEdit ? 'Weekly budget' : 'Budget', action: { id: 'bud', title: ui.budEdit ? 'Done' : 'Set budget' } };
    if (ui.budEdit) {
      const draftOf = (key, val) => key in ui.budDraft ? ui.budDraft[key] : (val ? String(val) : '');
      const field = (label, key, val) => ({ type: 'field', id: 'bud:' + key, title: label, kbd: 'decimal', value: draftOf(key, val), placeholder: 'No limit' });
      secs.push({ header: head, footer: 'Limits in baht. Leave a field empty for no limit. The weekly limit is for all spending, and Home shows how much you can still spend today. Month starts on day: set your payday (e.g. 25) and each month runs 25 → 24, named after the month it ends in.',
        rows: [field('Monthly total (all spending)', '__total__', b.total), field('Weekly total (all spending)', '__week__', b.week),
          Object.assign(field('Month starts on day', '__start__', b.start > 1 ? b.start : ''), { placeholder: '1', kbd: 'number' })].concat(budgetNames().map(n => field(n, n, b.cats[n]))) });
      const th0 = curLang() === 'th', rd = ui.budRoll || b.roll;
      const limited = ['__total__'].concat(budgetNames()).filter(k => parseAmount(draftOf(k, k === '__total__' ? b.total : b.cats[k])) > 0);
      if (limited.length) secs.push({ header: { title: th0 ? 'ยกยอดไปเดือนถัดไป' : 'Carry over' },
        footer: th0 ? 'เปิดแล้ว งบที่เหลือ (หรือที่ใช้เกิน) ของเดือนนี้จะยกไปบวกหรือลบกับงบเดือนถัดไป เริ่มนับจากเดือนที่เปิด'
          : 'When on, what is left (or overspent) this month moves into next month’s budget, starting from the month you switch it on.',
        rows: limited.map(k => ({ type: 'switch', id: 'broll:' + k, title: k === '__total__' ? (th0 ? 'รวม (ใช้จ่ายทั้งหมด)' : 'Total (all spending)') : k, on: !!rd[k] })) });
    } else if (ui.range === 'week') {
      const pct = b.week > 0 ? expSum / b.week : 0, left = b.week - expSum;
      secs.push(b.week ? { header: head, rows: [{ type: 'bar', title: 'This week', value: baht(expSum) + ' / ' + baht(b.week), w: Math.min(pct, 1), k: pct > 1 ? 'over' : pct >= 0.8 ? 'warn' : 'ok',
        mas: 'budget', note: Math.round(pct * 100) + '% used · ' + (left >= 0 ? baht(left) + ' left' : baht(-left) + ' over') }] }
        : { header: head, footer: 'Tap “Set budget” to add a weekly limit for all spending.', rows: [{ type: 'empty', text: 'No weekly budget yet', mascot: 'smile' }] });
    } else {
      const spentBy = {};
      xp(exp).forEach(t => { const k = t.travel ? TRAVEL : (tn(t.category) || NONE); spentBy[k] = (spentBy[k] || 0) + t.amount; });
      const rows = [];
      const ymv = p.y + '-' + pad(p.m + 1), thb = curLang() === 'th';
      const bar = (name, spent, limit, carry) => {
        const budget = limit + carry;
        const pct = budget > 0 ? spent / budget : (spent > 0 ? 2 : 0);
        const k = pct > 1 ? 'over' : pct >= 0.8 ? 'warn' : 'ok';
        const left = budget - spent;
        const cn = !carry ? '' : thb ? ' · ' + (carry > 0 ? 'ยกมา +' : 'ยกมา ') + baht(carry) : ' · ' + baht(carry).replace(/^(?!-)/, '+') + ' carried over';
        return { type: 'bar', title: name, value: baht(spent) + ' / ' + baht(budget), w: Math.min(pct, 1), k,
          mas: 'budget', note: Math.round(pct * 100) + '% used · ' + (left >= 0 ? baht(left) + ' left' : baht(-left) + ' over') + cn };
      };
      if (b.total) rows.push(bar('Total', expSum, b.total, budCarry('__total__', ymv, b)));
      Object.keys(b.cats).forEach(k => { if (Number(b.cats[k]) > 0) rows.push(bar(k, spentBy[k] || 0, Number(b.cats[k]), budCarry(k, ymv, b))); });
      const nOver = rows.filter(r => r.k === 'over').length;
      if (nOver) { const th = curLang() === 'th'; rows.unshift({ type: 'empty', text: th ? 'เกินงบ ' + nOver + ' รายการ ใจเย็นๆ นะ' : (nOver === 1 ? '1 budget is over — take it easy' : nOver + ' budgets are over — take it easy'), mascot: 'worried' }); }
      secs.push(rows.length ? { header: head, rows } : { header: head, footer: 'Tap “Set budget” to add monthly limits per category.', rows: [{ type: 'empty', text: 'No budget yet — set one to keep on track', mascot: 'smile' }] });
    }
  }

  /* composition */
  const comp = rows2 => {
    const total = sum(rows2.map(r => ({ amount: r[1] })));
    const parts = compParts(rows2, total);
    return { type: 'stack', parts: parts.map(q => ({ n: q.name, v: baht(q.v), pct: q.pct, c: q.other ? -1 : q.ci, f: q.v })) };
  };
  if (exp.length) {
    const byCat = groupSum(xp(exp), t => t.travel ? TRAVEL : (tn(t.category) || NONE));
    let catRow = comp(byCat);
    if (!IOSN && catRow.parts.length) {   // a ring with pointers to each category's icon (web pages only; the older iPhone build draws stacks natively)
      const mp = maps(), shown = {};
      Object.keys(mp.expense).forEach(k => { if (mp.expense[k]) { shown[k] = mp.expense[k]; if (!shown[tn(k)]) shown[tn(k)] = mp.expense[k]; } });
      const icOf = q => iconOut(q.c < 0 && q.n === 'Other' ? '⋯' : shown[q.n] || (q.n === tn(TRAVEL) ? '🚌' : q.n === tn(NONE) ? '❔' : '🏷️'));
      catRow = { type: 'donut', top: curLang() === 'th' ? 'ใช้เยอะสุด' : 'Biggest expense',
        parts: catRow.parts.map(q => Object.assign(q, { ic: icOf(q) })) };
    }
    secs.push({ header: { title: 'Expenses by category', trailing: catRow.type === 'donut' ? baht(sum(xp(exp))) : undefined }, rows: [catRow] });
    const subx = xp(exp).filter(t => !t.travel && t.sub);
    if (subx.length) secs.push({ header: { title: 'Subcategories' }, rows: [comp(groupSum(subx, t => tn(t.category) + ' › ' + t.sub))] });
    secs.push({ header: { title: 'By payment method' }, rows: [comp(groupSum(exp, t => t.method === 'cash' ? 'Cash' : (tn(acctLabel(t.account)) || 'Account')))] });
    const travel = exp.filter(t => t.travel);
    if (travel.length) secs.push({ header: { title: 'Travel', trailing: baht(sum(travel)) }, rows: [comp(groupSum(travel, t => tn(t.sub) || 'Other'))] });
  }

  /* vs previous period · top shops */
  if (ui.range !== 'day') compareSections(p, cur).forEach(x => secs.push(x));
  if (NATIVE && (ui.range === 'year' || inYearRecapWindow())) { const yy = ui.range === 'year' ? p.y : yearRecapYear(); secs.push({ rows: [{ type: 'row', id: 'yrecap:' + yy, tap: true, icon: iconOut('🎉'), title: (curLang() === 'th' ? 'สรุปปี ' : 'Year in review ') + yy, sub: curLang() === 'th' ? 'ปีของคุณในไม่กี่การ์ด' : 'Your year in a few cards', chevron: 'right' }] }); }
  if (NATIVE) { const [ry, rm] = lastMonthYM(); secs.push({ rows: [{ type: 'row', id: 'recap', tap: true, icon: iconOut('✨'), title: (curLang() === 'th' ? 'สรุปเดือน' : 'Recap: ') + F_MONTH_ONLY.format(new Date(ry, rm, 1)), chevron: 'right' }] }); }
  topSections(exp).forEach(x => secs.push(x));
  if (inRange.length) secs.push({ rows: [{ type: 'row', id: 'excsv', tap: true, icon: iconOut('📊'), title: curLang() === 'th' ? 'ส่งออกช่วงนี้เป็นตาราง (Excel)' : 'Export this period (Excel)', sub: periodLabel(ui.range, p), chevron: 'right' }] });

  /* entries (collapsible) / monthly table */
  const open = !!ui.entriesOpen;
  if (ui.range === 'year') {
    secs.push({ rows: [{ type: 'row', id: 'detail', tap: true, title: 'Monthly summary', chevron: open ? 'up' : 'down' }] });
    if (open) {
      const rows = [];
      for (let m = 0; m < 12; m++) {
        const pre = `${p.y}-${pad(m + 1)}`;
        const mi = sum(inc.filter(x => cycKey(x.date) === pre)), me = sum(exp.filter(x => cycKey(x.date) === pre));
        if (!mi && !me) continue;
        rows.push({ type: 'row', title: F_M.format(new Date(p.y, m, 1)), sub: 'Income ' + baht(mi) + ' · Expenses ' + baht(me), value: baht(mi - me), vk: (mi - me) < 0 ? 'neg' : '' });
      }
      secs.push({ rows: rows.length ? rows : [{ type: 'empty', text: 'No entries this year' }] });
    }
  } else {
    secs.push({ rows: [{ type: 'row', id: 'detail', tap: true, title: 'Entries (' + inRange.length + ')', chevron: open ? 'up' : 'down' }] });
    if (open) {
      if (!inRange.length) secs.push({ rows: [{ type: 'empty', text: 'Nothing here yet. Add your first one!', mascot: 'smile' }] });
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
  income: ['Income categories', 'Income'], travel: ['Travel types', 'Travel'], merchants: ['Shops & apps', 'Shops'], groups: ['Category groups', 'Groups'], people: ['People', 'People'], cards: ['Credit cards', 'Cards'], appearance: ['Appearance', 'Appearance'], connect: ['Google Sheet (old)', 'Google Sheet'], account: ['Account', 'Account'], backup: ['Backup & restore', 'Backup'], pay: ['PromptPay QR', 'PromptPay'], fare: ['Fare type', 'Fare type'], help: ['How to use', 'How to use'], tax: ['Tax', 'Tax'], line: ['LINE', 'LINE'], taxinc: ['Income categories', 'Income'] };
const settingsTitle = () => ui.page === 'import' ? (curLang() === 'th' ? 'ตรวจก่อนนำเข้า' : 'Review import') : (ui.page === 'settings' && ui.settingsSub) ? SET_SUBS[ui.settingsSub][1] : (ui.page === 'summary' && ui.sumView === 'balance') ? 'Balance' : (ui.page === 'summary' && ui.sumView === 'goals') ? 'Goals' : (ui.page === 'person') ? personName() : (ui.page === 'acct') ? (ui.acctSel || 'Account') : (ui.page === 'friend') ? ((frState.list.find(x => x.uid === frSel) || {}).name || 'Friend') : (ui.page === 'goal') ? goalName() : (ui.page === 'txn') ? 'Entry details' : TITLES[ui.page];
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
    b: ['The Bills tab keeps your regular payments: bills, subscriptions and card installments.\n• Add one with its amount and due day.\n• When you pay, mark it paid. You can enter the real amount for that month.\n• Card installments go onto the card by themselves each month and are paid with the card’s bill.\n• Items that are due soon show up on the Add page.',
        'แท็บ Bills เก็บรายการที่จ่ายเป็นประจำ ทั้งบิล สมาชิก และผ่อนบัตร\n• เพิ่มรายการพร้อมจำนวนเงินและวันครบกำหนด\n• ตอนจ่ายให้กดว่าจ่ายแล้ว และใส่ยอดจริงของเดือนนั้นได้\n• ค่างวดผ่อนบัตรจะลงบนบัตรให้เองทุกเดือน แล้วจ่ายพร้อมบิลบัตร\n• รายการที่ใกล้ครบกำหนดจะแจ้งไว้ที่หน้า Add'] },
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
    b: ['These need the iPhone app: home-screen widgets, reminder and weekly/monthly summary notifications, and the Face ID lock.',
        'ฟีเจอร์เหล่านี้ใช้ได้เฉพาะแอป iPhone: วิดเจ็ตหน้าจอหลัก แจ้งเตือนบิลและสรุปรายสัปดาห์/เดือน และล็อกด้วย Face ID'] }
];
window.__help = HELP;
function helpModel(base) {
  const th = curLang() === 'th', i = th ? 1 : 0;
  const secs = [{ footer: th ? 'แตะหัวข้อด้านล่างเพื่ออ่านทีละเรื่อง' : '', rows: [{ type: 'note', text: th ? 'วิธีใช้ Lemoney แบบสั้นๆ' : 'A short guide to Lemoney.', nk: 'help' }] }];
  HELP.forEach(h => secs.push({ header: { title: h.t[i] }, rows: [{ type: 'note', text: h.b[i], nk: 'help' }] }));
  secs[0].footer = '';
  secs.push({ rows: [{ type: 'button', id: 'tour', title: th ? 'ดูแนะนำการใช้งานอีกครั้ง' : 'Show the intro tour again', glass: true }, { type: 'button', id: 'mis', title: th ? 'ภารกิจน้องเลมอน 🍋' : "Lemon's missions 🍋" }] });
  return Object.assign({ page: 'settings:help', sections: secs }, base);
}
function settingsModel(colors) {
  const secs = [];
  const sub = ui.settingsSub;
  const base = { colors, nonce: screenNonce };
  if (!sub) {
    secs.push({ header: { title: 'Account' }, rows: [{ type: 'row', id: 'sub:account', tap: true, title: fbUser ? fbUser.email : 'Sign in or create account', value: '', vk: 'muted', chevron: 'right', light: true }] });
    const nav = (key, value) => ({ type: 'row', id: 'sub:' + key, tap: true, title: SET_SUBS[key][0], value, vk: 'muted', chevron: 'right', light: true });
    const nOpen = Object.keys(openingMap()).filter(k => Number(openingMap()[k])).length;
    const cnt = key => String((draft[key] || []).length);
    secs.push({ header: { title: 'Accounts & money' }, rows: [nav('accounts', cnt('accounts')), nav('cards', String(cardsList().length || '')), nav('open', nOpen ? String(nOpen) : ''), nav('pay', (settings.profile && settings.profile.pp) ? '•••' + String(settings.profile.pp).slice(-4) : '')] });
    secs.push({ header: { title: 'Categories & lists' }, rows: [nav('expense', cnt('expense')), nav('income', cnt('income')), nav('travel', cnt('travel')), nav('merchants', cnt('merchants')), nav('people', cnt('people')), nav('groups', '')] });
    secs.push({ header: { title: 'Tools' }, rows: [nav('fare', fareSummary()), nav('tax', '')].concat(fbUser ? [nav('line', LS.get('lineOn', false) ? (curLang() === 'th' ? 'เชื่อมแล้ว' : 'Linked') : '')] : []) });
    { const th = curLang() === 'th';
      secs.push({ header: { title: th ? 'ความเป็นส่วนตัว' : 'Privacy' }, keepFoot: true,
        footer: th ? 'ซ่อนยอดบัญชี กระเป๋า หรือทรัพย์สินทีละอันได้ในหน้าแก้ไขของมัน เปิดตัวนี้ถ้าอยากให้ยอดรวมที่นับรายการที่ซ่อนอยู่ (ยอดเงินรวม การ์ดบัญชีที่มีกระเป๋าซ่อน ความมั่งคั่งสุทธิ) ซ่อนด้วย'
          : 'Hide one account, pocket or asset in its own edit page. Turn this on to also hide totals that include a hidden one (total balance, an account with a hidden pocket, net worth).',
        rows: [{ type: 'switch', id: 'hidetot', title: th ? 'ซ่อนยอดรวมด้วย' : 'Hide totals too', on: !!settings.hideTot }] }); }
    if (window.WEBUI) secs.push({ header: { title: 'Appearance' }, rows: [
      { type: 'seg', id: 'lang', title: 'Language', plain: true, sel: cfg.lang, items: segItems([['auto', 'Auto'], ['en', 'English'], ['th', 'ไทย']]) },
      { type: 'seg', id: 'week', title: 'Week starts on', plain: true, sel: String(cfg.weekStart), items: segItems([['1', 'Monday'], ['0', 'Sunday']]) }] });
    else secs.push({ rows: [{ type: 'row', id: 'sub:appearance', tap: true, title: SET_SUBS.appearance[0], value: '', vk: 'muted', chevron: 'right', light: true }] });
    if (IOS) {
      secs.push({ header: { title: 'iPhone app' }, footer: 'Ask for Face ID (or your passcode) when you open Balance or Summary. It stays unlocked until you leave the app for more than 30 seconds.',
      rows: [{ type: 'switch', id: 'face', title: 'Face ID lock', on: !!cfg.faceLock }] });
      secs.push({ footer: 'A light tap when you press buttons and switches. Follows the system setting too.',
        rows: [{ type: 'switch', id: 'haptics', title: 'Haptic feedback', on: cfg.haptics !== false }] });
  secs.push({ footer: 'Sends an iPhone notification at 9:00 before each subscription is due, using the reminder you set for it.',
      rows: [{ type: 'switch', id: 'notify', title: 'Subscription reminders', on: !!cfg.notify }] });
      secs.push({ footer: 'Reminds you to open your summary: on the last day of your week at 19:00, and on the 1st of each month at 9:00. The notification has no numbers; the summary is worked out when you open the app.',
        rows: [{ type: 'switch', id: 'sumw', title: 'Weekly summary', on: !!cfg.sumWeek }, { type: 'switch', id: 'summ', title: 'Monthly summary', on: !!cfg.sumMonth }] });
    }
    { const th = curLang() === 'th', on = !!cfg.daily;
      const foot = iosSafariTab() ? (th ? 'บน iPhone/iPad: กดปุ่มแชร์ใน Safari → "เพิ่มไปยังหน้าจอโฮม" แล้วเปิดจากไอคอนนั้น การแจ้งเตือนถึงจะเด้งได้ตอนปิดแอป' : 'On iPhone or iPad: tap Share in Safari → "Add to Home Screen" and open it from there, so reminders can arrive while it is closed.')
        : (th ? 'เตือนเฉพาะวันที่ยังไม่ได้จดอะไรเลย การแจ้งเตือนไม่มียอดเงินหรือรายละเอียดรายการ' : 'Only on days with nothing written down. The notification has no amounts or details.');
      secs.push({ header: { title: th ? 'เตือนให้จด' : 'Reminder' }, footer: foot, keepFoot: true, rows: [{ type: 'switch', id: 'daily', title: th ? 'เตือนให้จดทุกวัน' : 'Remind me to write things down', on }]
        .concat(on ? [{ type: 'chips', id: 'dailyh', sel: String(remHour()), items: REM_HOURS.map(h => ({ v: String(h), n: h + ':00' })) }] : []) }); }
    if (!IOS) { const th = curLang() === 'th';
      secs.push({ footer: th ? 'เตือนตอน 9:00 ก่อนบิล รายการประจำ หรือบิลบัตรเครดิตครบกำหนด ตามที่ตั้ง "เตือนล่วงหน้า" ไว้ในแต่ละรายการ (บัตรเครดิตเตือน 3 วันก่อนและวันครบกำหนด) การแจ้งเตือนบอกแค่จำนวนบิล ไม่มีชื่อหรือยอดเงิน'
          : 'At 9:00 before a bill, subscription or card statement is due, as set by each one\u2019s "Remind me" (cards: 3 days before and on the day). The notification only says how many bills; no names or amounts.', keepFoot: true,
        rows: [{ type: 'switch', id: 'notify', title: th ? 'แจ้งเตือนบิล' : 'Bill reminders', on: !!cfg.notify }] });
      secs.push({ footer: th ? 'เมื่อเพื่อนขอเป็นเพื่อน บันทึกรายการกับคุณ บอกว่าจ่ายแล้ว หรือเพิ่มรายการในกลุ่ม (ช้าสุดราว 10 นาที) การแจ้งเตือนมีแค่ชื่อเพื่อน ไม่มียอดเงิน'
          : 'When a friend asks to be friends, records something with you, says they paid, or adds to a group (within about 10 minutes). It shows only their name, no amounts.', keepFoot: true,
        rows: [{ type: 'switch', id: 'fpush', title: th ? 'แจ้งเตือนจากเพื่อน' : 'Friend notifications', on: !!cfg.fpush }] }); }
    secs.push({ header: { title: 'Data' }, rows: [nav('backup', '')].concat(fbUser ? [] : [nav('connect', cfg.url ? 'Connected' : 'Not set')]) });
    return Object.assign({ page: 'settings', sections: secs }, base);
  }
  if (sub === 'groups') {
    secs.push({ footer: 'Put each expense category in a group. Summary → Month shows how much went to each group. Savings means money you set aside (a savings account, a fund…).',
      rows: settings.expense.map(x => parseItem(x).name).concat([TRAVEL]).map(n => ({ type: 'seg', id: 'grp:' + n, title: n, plain: true, sel: groupOf(n), items: segItems(GROUPS) })) });
    return Object.assign({ page: 'settings:groups', sections: secs }, base);
  }
  if (sub === 'open') {
    const op = openingMap();
    const accRows = openRows();
    secs.push({ footer: 'How much each account already held before your first entry here. Balance = starting balance + income − expenses.',
      rows: accRows.map(r => ({ type: 'field', id: 'open:' + r.key, title: r.name, kbd: 'decimal', placeholder: '0',
        value: String(r.key in openDraft ? openDraft[r.key] : (op[r.key] || '')) })) });
    secs.push({ rows: [{ type: 'button', id: 'reset', title: 'Reset starting balances', style: 'danger' }] });
    return Object.assign({ page: 'settings:open', sections: secs }, base);
  }
  if (sub === 'appearance') {
    if (NATIVE) secs.push({ header: { title: 'Lemon outfit' }, footer: "Auto: dresses up for festivals (New Year, Children's Day, Chinese New Year, Valentine's Day, Songkran, Mother's Day, the vegetarian festival, Loy Krathong, Father's Day), a Santa hat in December and a party hat when you reach a goal. The scarf, beanie and headphones follow your colour.",
      rows: [{ type: 'chips', id: 'outfit', sel: cfg.outfit || 'auto', items: [['auto', 'Auto'], ['none', 'None'], ['santa', 'Santa hat'], ['party', 'Party hat'], ['scarf', 'Scarf'], ['beanie', 'Beanie'], ['headphones', 'Headphones']].map(([v, n]) => ({ v, n })) }] });
    if (NATIVE) secs.push({ header: { title: 'Colour' }, rows: [{ type: 'skins', id: 'skin', sel: cfg.skin || 'lemon', items: Object.keys(SKINS), hex: Object.fromEntries(Object.entries(SKINS).map(([k, h]) => [k, 'rgb(' + [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).join(', ') + ')'])) }] });
    secs.push({ header: { title: 'Language' }, rows: [{ type: 'seg', id: 'lang', plain: true, sel: cfg.lang, items: segItems([['auto', 'Auto'], ['en', 'English'], ['th', 'ไทย']]) }] });
    secs.push({ header: { title: 'Week starts on' }, rows: [{ type: 'seg', id: 'week', plain: true, sel: String(cfg.weekStart), items: segItems([['1', 'Monday'], ['0', 'Sunday']]) }] });
    return Object.assign({ page: 'settings:appearance', sections: secs }, base);
  }
  if (sub === 'cards') {
    const rows = cardsList().map(c => ({ type: 'row', id: 'cd:' + c.id, tap: true, title: c.name, sub: 'Limit ' + baht(Number(c.limit) || 0) + (c.cutoff ? ' · cut-off day ' + c.cutoff : '') + (c.due ? ' · due day ' + c.due : ''), chevron: 'right' }));
    secs.push({ footer: 'Add your cards with their credit limit. Pick Credit card when you record an expense and the used amount is worked out for you.', rows: rows.length ? rows : [{ type: 'empty', text: 'No cards yet', mascot: 'smile' }] });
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
  if (sub === 'line') return lineModel(base);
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
  const editing = NATIVE && ui.listEdit === sub;      // the − and ≡ controls only show while "Edit" is on
  const rows = (draft[sub] || []).map((raw, i) => {
    const pi = parseItem(raw), ico = sub === 'accounts' ? '' : iconOut(pi.icon);
    const lg = sub === 'accounts' ? logoOf(pi.name) : (styleOf(sub, pi.name).img || ''), tnt = styleOf(sub, pi.name).c || '';
    const r = NATIVE ? Object.assign({ type: 'row', id: 'ed:' + sub + ':' + i, tap: !editing, icon: ico, logo: lg, tint: tnt, title: pi.name }, editing ? { del: 'li:' + sub + ':' + i, move: sub } : { chevron: 'right' })
                  : { type: 'row', id: 'ed:' + sub + ':' + i, tap: true, icon: ico, logo: lg, tint: tnt, title: pi.name, move: sub };
    if (starable) r.button = { id: 'fav:' + sub + ':' + i, symbol: favOf(sub).includes(pi.name) ? 'star.fill' : 'star', on: favOf(sub).includes(pi.name) };
    return r;
  });
  rows.push({ type: 'field', id: 'add:' + sub, commit: true, kbd: 'text', placeholder: 'Add new…', value: '' });
  const secHead = NATIVE ? { header: { title: '', action: { id: 'editlist', title: editing ? 'Done' : 'Edit' } } } : {};
  const foot = [starable ? 'Tap ★ to pin favorites: the Add page shows only starred ones, with a chevron to reveal the rest.' : '',
    NATIVE ? (sub === 'accounts' ? 'Tap a row to rename it. Tap Edit to change the order or remove items.' : 'Tap a row to change its name and icon. Tap Edit to change the order or remove items.') : 'Tap a name to change its name or emoji. Press and hold a row, then drag it to change the order.',
    'Emoji in your Google Sheet lists are kept and shown next to entries, never in the pickers.'].filter(Boolean).map(T).join(' ');
  secs.push(Object.assign(secHead, { footer: foot, rows }));
  secs.push({ rows: [{ type: 'button', id: 'reset', title: 'Reset to defaults', style: 'danger' }] });
  return Object.assign({ page: 'settings:' + sub, sections: secs, edit: editing }, base);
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

// an account with sub-accounts: its own money plus theirs
const topBalances = () => { const l = balances(); return l.filter(r => !parentOf(r.key)).map(r => Object.assign({}, r, { bal: acctTotal(l, r.key) })); };
// an account's card is hidden when it is, or (totals hidden too) when one of its sub-accounts is
// press and hold a card: hide or show that account, pocket or asset (kept in settings, so every device follows); returns the new state, or null
window.LMHOLD = id => {
  id = String(id || '');
  if (id.startsWith('as:')) { const aid = id.slice(3), a = assetsList().find(x => String(x.id) === aid); if (!a) return null;
    const on = !a.hid; saveAssets(assetsList().map(x => x === a ? Object.assign({}, x, { hid: on ? 1 : undefined }) : x)); sync(); render(); return on; }
  if (!accountNames().includes(id)) return null;
  const cur = Array.isArray(settings.hideAcc) ? settings.hideAcc : [], on = !cur.includes(id);
  settings = Object.assign({}, settings, { hideAcc: on ? cur.concat([id]) : cur.filter(x => x !== id) }); pushSettings(); sync(); render(); return on;
};
const acctHid = key => hidA(key) || (!!settings.hideTot && subsOf(key).some(hidA));
const acctTotal = (list, key) => r2(list.filter(x => x.key === key || parentOf(x.key) === key).reduce((s, x) => s + x.bal, 0));
function showBalanceDetail(key, own) {   // own: only this account's own part, not its sub-accounts
  const list = balances(), r = list.find(x => x.key === key); if (!r) return;
  const subs = own ? [] : subsOf(key);
  if (subs.length) {   // the total, then each part
    const th = curLang() === 'th', b = k => (list.find(x => x.key === k) || { bal: 0 }).bal;
    const lines = [(th ? 'บัญชีหลัก  ' : 'Main  ') + baht(b(key))].concat(subs.map(k => subLabel(k) + '  ' + baht(b(k))), [(th ? 'รวม  ' : 'Total  ') + baht(acctTotal(list, key))]);
    askAlert(r.name, lines.join('\n'), [{ id: 'ok', title: 'Close', style: 'cancel' }]);
    return;
  }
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
// each person's picture (webui.js draws it with avatars.js): { k: 1 for Jonna Kids, s: another seed } in settings.peopleAv, keyed by pkey; synced with the rest of Settings
window.LMPAV = n => { const c = (settings.peopleAv || {})[pkey(n)] || {}; return { seed: c.s || pkey(n), kids: !!c.k }; };
function setPersonAv(o) {
  const k = pkey(o.name); if (!k) return;
  const all = Object.assign({}, settings.peopleAv || {}), c = Object.assign({}, all[k] || {});
  if (o.reset) { delete c.s; }
  if (o.kids != null) { if (o.kids) c.k = 1; else delete c.k; }
  if (o.seed) c.s = String(o.seed).slice(0, 60);
  if (Object.keys(c).length) all[k] = c; else delete all[k];
  settings = Object.assign({}, settings, { peopleAv: all });
  pushSettings(); sync();
}
const ME = '__me__';
function saveDebts(arr) {
  settings = Object.assign({}, settings, { debts: arr });
  saveSettingsLocal();
  queue = queue.filter(o => o.op !== 'saveSettings');
  queue.push({ op: 'saveSettings', settings });
  saveQueue();
  if (fbUser && typeof shSoon === 'function' && (frState.list.length || Object.keys(shMine).length)) shSoon();   // friends see the change
}
function peopleStat() {
  const m = new Map();
  debtsAll().slice().sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.createdAt).localeCompare(String(b.createdAt))).forEach(e => {
    const k = e.fuid ? 'f:' + e.fuid : pkey(e.person); if (!k) return;   // a friend in the app: one person, whatever name the items carry
    if (!m.has(k)) m.set(k, { key: k, name: (e.fuid && frName(e.fuid)) || String(e.person).trim(), fuid: e.fuid || '', bal: 0, entries: [] });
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
  peopleStat().forEach(p => { if (!p.fuid) add(p.name); });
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
const itemSub = e => [e.ox ? (curLang() === 'th' ? 'หักลบกัน' : 'Cancelled out') : e.of ? (curLang() === 'th' ? 'จ่ายบางส่วน' : 'Part paid back') : e.what ? debtLabel(e) : '', e.with && e.with.length ? 'with ' + e.with.join(', ') : '', e.acct === CASH_KEY ? 'Cash' : tn(e.acct),
  !e.paid && e.pt ? (curLang() === 'th' ? 'จ่ายแล้ว ' + baht(e.pt) + ' จาก ' + baht(e.pt + Math.abs(e.owed)) : baht(e.pt) + ' of ' + baht(e.pt + Math.abs(e.owed)) + ' paid') : '', shTag(e)].filter(Boolean).join(' · ');
// where a friend item stands: sent / not sent / declined, or (sent to you) from whom
function shTag(e) {
  if (!e.fuid) return '';
  const th = curLang() === 'th';
  const who = frName(e.fuid) || e.person;
  if (e.inbox) return (th ? '👥 จาก ' : '👥 from ') + who + (e.ed ? (th ? ' · แก้ไขแล้ว' : ' · edited') : '') + (e.rec ? (th ? ' · บันทึกแล้ว' : ' · recorded') : '')
    + (e.paid ? '' : e.cl === 'p' ? (e.cx ? (th ? ' · รอ ' + who + ' ยืนยันการหักลบ' : ' · waiting for ' + who + ' to accept cancelling out') : (th ? ' · รอ ' + who + ' ยืนยัน' : ' · waiting for ' + who))
      : e.cl === 'r' ? (e.cx ? (th ? ' · ' + who + ' ไม่ยอมรับการหักลบ' : ' · ' + who + ' didn’t accept cancelling out') : (th ? ' · ' + who + ' ยังไม่ได้รับ' : ' · ' + who + ' hasn’t got it')) : '');
  if (!e.paid && shOffIds().has(e.id)) return th ? '👥 รอ ' + who + ' ยืนยันการหักลบ' : '👥 waiting for ' + who + ' to accept cancelling out';
  if (!e.fs) return e.paid ? '' : (th ? 'ยังไม่ได้ส่งให้เพื่อน' : 'Not sent to friend');
  const r = shR(e.id);
  if (r.st === 'no') return th ? '👥 เพื่อนปฏิเสธ' : '👥 friend declined';
  if (!e.paid && r.cl === 'p') return r.cx ? (th ? '👥 ' + who + ' ขอหักลบ ' : '👥 ' + who + ' asks to cancel out ') + baht(r.camt) : (th ? '👥 ' + who + ' บอกว่าจ่ายแล้ว ' : '👥 ' + who + ' says paid ') + baht(r.camt || Math.abs(e.owed));
  return th ? '👥 ส่งให้เพื่อนแล้ว' : '👥 sent';
}
const isItem = e => e.kind !== 'pay';   // 'pay' rows only exist from the first version of Debts

/* Debts: when the last open balance is paid off while you watch, the iPhone app throws confetti (the lemon already shows love). */
const debtOpen = {};
function cheerIfSettled(key, open) {
  const was = debtOpen[key];
  debtOpen[key] = open;
  if (NATIVE && was === true && !open) setTimeout(() => { const h = chromeH(); if (h) h.postMessage({ confetti: 1 }); }, 250);
}
function debtsModel(colors) {
  const ppl = peopleStat();
  cheerIfSettled('all', ppl.some(p => p.bal));
  cleanPayLinks();
  const to = ppl.filter(p => p.bal > 0).sort((a, b) => b.bal - a.bal), owe = ppl.filter(p => p.bal < 0).sort((a, b) => a.bal - b.bal);
  const done = ppl.filter(p => !p.bal).sort((a, b) => a.name.localeCompare(b.name));
  const totTo = r2(to.reduce((s, p) => s + p.bal, 0)), totOwe = r2(owe.reduce((s, p) => s - p.bal, 0));
  const rowOf = (p, k) => ({ type: 'row', id: 'p:' + p.key, tap: true, title: p.name, value: k === 'muted' ? 'Settled' : baht(Math.abs(p.bal)), vk: k, chevron: 'right' });
  const hero = { rows: [{ type: 'hero', mas: totOwe ? 'wonder' : (ppl.some(p => p.bal) ? 'smile' : 'love'), small: 'Owed to you', big: baht(totTo), sub: totOwe ? 'You owe ' + baht(totOwe) : (ppl.some(p => p.bal) ? '' : 'All settled') }] };
  const viewSeg = { rows: [{ type: 'seg', id: 'dview', plain: true, sel: ui.debtView, items: segItems([['person', 'By person'], ['item', 'By item']]) }] };
  if (ui.debtView === 'item') {
    const all = debtsAll().filter(isItem).slice().sort((a, b) => (b.date + (b.createdAt || '')).localeCompare(a.date + (a.createdAt || '')));
    const mk = e => ({ type: 'row', id: 'i:' + e.id, tap: true, title: (e.fuid && frName(e.fuid) || pkeyName(e.person)) + ' · ' + itemTitle(e), sub: itemSub(e), value: baht(Math.abs(e.owed)),
      vk: e.paid ? 'muted' : e.owed > 0 ? 'income' : 'expense', caption: e.paid ? 'Paid' + (e.paidDate ? ' · ' + F_DM.format(parseYmd(e.paidDate)) : '') : '' });
    const group = list => { const days = []; list.forEach(e => { let g = days[days.length - 1]; if (!g || g.date !== e.date) { g = { date: e.date, items: [] }; days.push(g); } g.items.push(e); }); return days; };
    const isec = [hero, viewSeg, { header: { title: 'Items', action: { id: 'add', title: '+ Add' } }, rows: [] }];
    const open = all.filter(e => !e.paid), paid = all.filter(e => e.paid).slice(0, 30);
    if (!open.length) isec.push({ header: { title: 'Unpaid' }, rows: [{ type: 'empty', text: 'No unpaid items' }] });
    group(open).forEach(g => isec.push({ header: { title: dateLabel(g.date) }, mini: true, rows: g.items.map(mk) }));
    if (paid.length) {
      group(paid).forEach((g, i) => isec.push({ header: { title: (i === 0 ? 'Paid · ' : '') + dateLabel(g.date) }, rows: g.items.map(mk) }));
    }
    isec.push({ footer: 'Tap an item to mark it paid, edit its amount or delete it.', rows: [] });
    return { page: 'debts-item', colors, sections: isec };
  }
  const secs = [
    hero, viewSeg,
    { header: { title: 'Owed to you', action: { id: 'add', title: '+ Add' } }, rows: to.length ? to.map(p => rowOf(p, 'income')) : [{ type: 'empty', text: 'Nobody owes you' }] },
    { header: { title: 'You owe' }, footer: 'Tap a person to see what it is for, mark items paid or edit them. Use “+ Add” for a loan or a split bill.',
      rows: owe.length ? owe.map(p => rowOf(p, 'expense')) : [{ type: 'empty', text: 'You’re debt-free with friends' }] }
  ];
  { const th = curLang() === 'th';   // groups: a trip, a flat
    secs.push({ header: { title: th ? 'กลุ่ม' : 'Groups', action: { id: 'gnew', title: th ? '+ สร้างกลุ่ม' : '+ New' } },
      footer: grState.list.length ? '' : (th ? 'หารค่าใช้จ่ายทั้งทริปหรือห้องเช่า ใครจ่ายอะไรก็ใส่ไว้ มีกองกลางได้ แล้วดูว่าใครต้องจ่ายใครเท่าไหร่' : 'Share a trip’s or a flat’s spending: whoever pays adds it, keep a pot if you like, and see who owes what.'),
      rows: grState.list.length ? grRows(th) : [{ type: 'empty', text: th ? 'ยังไม่มีกลุ่ม' : 'No groups yet' }] }); }
  if (done.length) secs.push({ header: { title: 'Settled' }, rows: done.map(p => rowOf(p, 'muted')) });
  return { page: 'debts', colors, sections: secs };
}

/* ---- one person's page ---- */

/* ================= monthly recap (iPhone app) =================
   A few story cards about last month, drawn natively. Opens by itself once, the first time the app is opened in a new month,
   and again from the Summary page. Needs a handful of expenses to say anything. */
function recapData(y, m) {
  const th = curLang() === 'th', S = (en, t) => th ? t : en;
  const s0 = ymd(new Date(y, m, 1)), e0 = ymd(new Date(y, m + 1, 0));
  const p0 = ymd(new Date(y, m - 1, 1)), pe = ymd(new Date(y, m, 0));
  const inM = t => t.date >= s0 && t.date <= e0;
  const exp = tx.filter(t => inM(t) && t.type === 'expense');
  if (exp.length < 3) return null;
  const inc = sum(tx.filter(t => inM(t) && t.type === 'income'));
  const total = sum(exp), prev = sum(tx.filter(t => t.date >= p0 && t.date <= pe && t.type === 'expense'));
  const month = F_MONTH_ONLY.format(new Date(y, m, 1));
  const pages = [];
  const diff = prev ? Math.round((total - prev) / prev * 100) : null;
  pages.push({ color: 'amber', mood: diff !== null && diff > 10 ? 'worried' : 'smile', small: month, title: S('This month you spent', 'เดือนนี้คุณใช้ไป'), big: baht(Math.round(total)),
    sub: diff === null ? S(exp.length + ' expenses', 'ทั้งหมด ' + exp.length + ' รายการ') : diff === 0 ? S('Same as last month', 'เท่ากับเดือนก่อน')
      : diff < 0 ? S(Math.abs(diff) + '% less than last month', 'น้อยกว่าเดือนก่อน ' + Math.abs(diff) + '%') : S(diff + '% more than last month', 'มากกว่าเดือนก่อน ' + diff + '%') });
  const byCat = {};
  xp(exp).forEach(t => { const k = t.travel ? TRAVEL : (tn(t.category) || NONE); byCat[k] = (byCat[k] || 0) + t.amount; });
  const topCat = Object.keys(byCat).sort((a, b) => byCat[b] - byCat[a])[0];
  if (topCat) pages.push({ color: 'pink', mood: 'love', small: S('Where most of it went', 'หมวดที่จ่ายมากสุด'), title: T(topCat), big: baht(Math.round(byCat[topCat])),
    sub: S(Math.round(byCat[topCat] / total * 100) + '% of the month', Math.round(byCat[topCat] / total * 100) + '% ของทั้งเดือน') });
  const mers = merchantNames().slice().sort((a, b) => b.length - a.length);
  const byMer = {};
  exp.forEach(t => { const n = String(t.note || ''); const hit = mers.find(x => n === x || n.indexOf(x + ' · ') === 0); if (hit) { byMer[hit] = byMer[hit] || { n: 0, a: 0 }; byMer[hit].n++; byMer[hit].a += t.amount; } });
  const topMer = Object.keys(byMer).sort((a, b) => byMer[b].n - byMer[a].n || byMer[b].a - byMer[a].a)[0];
  if (topMer && byMer[topMer].n >= 2) pages.push({ color: 'teal', mood: 'amazed', small: S('Your regular', 'ร้านประจำ'), title: topMer, big: S(byMer[topMer].n + ' times', byMer[topMer].n + ' ครั้ง'),
    sub: S('', 'รวม ') + baht(Math.round(byMer[topMer].a)) + S(' in total', '') });
  const byDay = {};
  exp.forEach(t => { byDay[t.date] = (byDay[t.date] || 0) + t.amount; });
  const topDay = Object.keys(byDay).sort((a, b) => byDay[b] - byDay[a])[0];
  if (topDay) pages.push({ color: 'purple', mood: 'coins', small: S('Your biggest day', 'วันที่ใช้เยอะสุด'), title: F_FULL.format(parseYmd(topDay)), big: baht(Math.round(byDay[topDay])),
    sub: S('About ', 'ประมาณ ') + Math.round(byDay[topDay] / total * 100) + S('% of the month in one day', '% ของทั้งเดือนในวันเดียว') });
  const saved = Math.round(inc - total);
  const lines = [S('Spent ', 'ใช้ไป ') + baht(Math.round(total))];
  if (topCat) lines.push(T(topCat) + ' ' + Math.round(byCat[topCat] / total * 100) + '%');
  if (topMer && byMer[topMer].n >= 2) lines.push(S('Regular: ', 'ร้านประจำ ') + topMer);
  if (inc) lines.push(saved >= 0 ? S('Saved ', 'เก็บได้ ') + baht(saved) : S('Over income by ', 'ใช้เกินรายรับ ') + baht(-saved));
  pages.push({ color: 'plain', mood: saved >= 0 || !inc ? 'sparkle' : 'worried', small: 'Lemoney', title: S(month + ' in short', 'สรุปเดือน' + month), lines, share: true });
  return { key: s0.slice(0, 7), month, pages, shareTitle: S('Share', 'แชร์'), doneTitle: S('Done', 'เสร็จ') };
}
const lastMonthYM = () => { const d = new Date(); return [d.getMonth() === 0 ? d.getFullYear() - 1 : d.getFullYear(), (d.getMonth() + 11) % 12]; };
function openRecap(auto) {
  const h = chromeH(); if (!NATIVE || !h) return false;
  const [y, m] = lastMonthYM();
  const r = recapData(y, m);
  if (!r) { if (!auto) toast(curLang() === 'th' ? 'เดือนที่แล้วยังมีรายการน้อยเกินไป' : 'Not enough entries last month yet'); return false; }
  LS.set('recapSeen', r.key);
  h.postMessage({ recap: r });
  return true;
}
/* ---- the year in review: the same cards, for a whole year. Opens by itself once from 15 Dec to the end of January, and any time from Summary → Year ---- */
function yearRecapData(y) {
  const th = curLang() === 'th', S = (en, t) => th ? t : en;
  const s0 = y + '-01-01', e0 = y + '-12-31', inY = t => t.date >= s0 && t.date <= e0;
  const all = tx.filter(inY), exp = all.filter(t => t.type === 'expense');
  if (exp.length < 10) return null;
  const inc = sum(all.filter(t => t.type === 'income')), total = sum(exp), saved = Math.round(inc - total);
  const days = new Set(all.map(t => t.date)).size;
  const span = y === new Date().getFullYear() ? Math.round((parseYmd(todayStr()) - new Date(y, 0, 1)) / 864e5) + 1 : (y % 4 === 0 ? 366 : 365);
  const pages = [];
  pages.push({ color: 'amber', mood: 'sparkle', small: S('Your ' + y, 'ปี ' + y + ' ของคุณ'), title: S('You wrote down', 'คุณจดไปทั้งหมด'), big: S(all.length.toLocaleString() + ' entries', all.length.toLocaleString() + ' รายการ'),
    sub: S('on ' + days + ' of ' + span + ' days', 'จด ' + days + ' วัน จาก ' + span + ' วัน') + (days / span >= 0.6 ? S(' — what a habit!', ' ขยันมาก!') : '') });
  pages.push({ color: 'teal', mood: saved >= 0 ? 'coins' : 'worried', small: S('The whole year', 'ทั้งปี'), title: saved >= 0 ? S('You kept', 'เก็บเงินได้') : S('Spent more than came in by', 'ใช้เกินรายรับไป'), big: baht(Math.abs(saved)),
    lines: [S('Income ', 'รายรับ ') + baht(Math.round(inc)), S('Spent ', 'รายจ่าย ') + baht(Math.round(total))].concat(inc > 0 && saved > 0 ? [S('That is ', 'คิดเป็น ') + Math.round(saved / inc * 100) + S('% of your income', '% ของรายรับ')] : []) });
  const byCat = {};
  xp(exp).forEach(t => { const k = t.travel ? TRAVEL : (tn(t.category) || NONE); byCat[k] = (byCat[k] || 0) + t.amount; });
  const cats = Object.keys(byCat).sort((a, b) => byCat[b] - byCat[a]).slice(0, 3);
  if (cats.length) pages.push({ color: 'pink', mood: 'love', small: S('Where most of it went', 'หมวดที่จ่ายมากที่สุด'), title: T(cats[0]), big: baht(Math.round(byCat[cats[0]])),
    lines: cats.map((c, i) => (i + 1) + '. ' + T(c) + ' · ' + Math.round(byCat[c] / total * 100) + '%') });
  const mers = merchantNames().slice().sort((a, b) => b.length - a.length), byMer = {};
  exp.forEach(t => { const n = String(t.note || ''); const hit = mers.find(x => n === x || n.indexOf(x + ' · ') === 0); if (hit) { byMer[hit] = byMer[hit] || { n: 0, a: 0 }; byMer[hit].n++; byMer[hit].a += t.amount; } });
  const topMer = Object.keys(byMer).sort((a, b) => byMer[b].n - byMer[a].n || byMer[b].a - byMer[a].a)[0];
  if (topMer && byMer[topMer].n >= 3) pages.push({ color: 'teal', mood: 'amazed', small: S('Your favourite place', 'ร้านคู่ใจแห่งปี'), title: topMer, big: S(byMer[topMer].n + ' times', byMer[topMer].n + ' ครั้ง'),
    sub: S('', 'รวม ') + baht(Math.round(byMer[topMer].a)) + S(' in total', '') });
  const byM = {};
  exp.forEach(t => { const k = Number(t.date.slice(5, 7)) - 1; byM[k] = (byM[k] || 0) + t.amount; });
  const ms = Object.keys(byM).map(Number);
  if (ms.length >= 2) {
    const lo = ms.sort((a, b) => byM[a] - byM[b])[0], hi = ms[ms.length - 1], mn = k => F_MONTH_ONLY.format(new Date(y, k, 1));
    pages.push({ color: 'purple', mood: 'cool', small: S('Month by month', 'รายเดือน'), title: S('Thriftiest: ', 'ประหยัดสุด: ') + mn(lo), big: baht(Math.round(byM[lo])),
      lines: [S('Heaviest: ', 'หนักสุด: ') + mn(hi) + ' · ' + baht(Math.round(byM[hi])), S('Average ', 'เฉลี่ยเดือนละ ') + baht(Math.round(total / ms.length)) + S(' a month', '')] });
  }
  const byDay = {};
  exp.forEach(t => { byDay[t.date] = (byDay[t.date] || 0) + t.amount; });
  const topDay = Object.keys(byDay).sort((a, b) => byDay[b] - byDay[a])[0];
  if (topDay) pages.push({ color: 'amber', mood: 'wonder', small: S('Your biggest day', 'วันที่ใช้เยอะที่สุดของปี'), title: F_FULL.format(parseYmd(topDay)), big: baht(Math.round(byDay[topDay])),
    sub: S('Hope it was worth it!', 'หวังว่าจะคุ้มนะ!') });
  const gs = goalsList().map(g => Object.assign({ name: g.name || 'Goal' }, goalInfo(g))).filter(g => g.target > 0);
  if (gs.length) {
    const done = gs.filter(g => g.done).length;
    pages.push({ color: 'pink', mood: done ? 'sparkle' : 'smile', small: S('Savings goals', 'เป้าหมายออม'), title: done ? S('Goals reached', 'ทำสำเร็จแล้ว') : Math.max(...gs.map(g => g.hid ? 0 : g.pct)) >= 0.25 ? S('On the way', 'กำลังไปได้สวย') : S('Every baht counts', 'ค่อยๆ เก็บไปนะ'), big: done ? done + ' / ' + gs.length : Math.round(Math.max(...gs.map(g => g.hid ? 0 : g.pct)) * 100) + '%',
      lines: gs.slice().sort((a, b) => b.pct - a.pct).slice(0, 3).map(g => (g.done ? '✓ ' : '') + g.name + ' · ' + (g.hid && !g.done ? '**%' : Math.round(g.pct * 100) + '%')) });
  }
  const lines = [S('Wrote down ', 'จดไป ') + all.length.toLocaleString() + S(' entries', ' รายการ')];
  if (cats.length) lines.push(S('Top: ', 'จ่ายมากสุด: ') + T(cats[0]));
  if (topMer && byMer[topMer].n >= 3) lines.push(S('Favourite: ', 'ร้านคู่ใจ: ') + topMer);
  if (inc) lines.push(saved >= 0 ? S('Kept ', 'เก็บได้ ') + baht(saved) : S('Over income by ', 'ใช้เกินรายรับ ') + baht(-saved));
  lines.push(S('Happy ' + (y + 1) + '! 🎉', 'สวัสดีปีใหม่ ' + (y + 1) + ' 🎉'));
  pages.push({ color: 'plain', mood: 'sparkle', small: 'Lemoney', title: S(y + ' in short', 'สรุปปี ' + y), lines, share: true });
  return { key: String(y), month: String(y), pages, shareTitle: S('Share', 'แชร์'), doneTitle: S('Done', 'เสร็จ') };
}
const yearRecapYear = () => { const d = new Date(); return d.getMonth() === 0 ? d.getFullYear() - 1 : d.getFullYear(); };
const inYearRecapWindow = () => { const d = new Date(); return d.getMonth() === 0 || (d.getMonth() === 11 && d.getDate() >= 15); };
function openYearRecap(y, auto) {
  const h = chromeH(); if (!NATIVE || !h) return false;
  const r = yearRecapData(y);
  if (!r) { if (!auto) toast(curLang() === 'th' ? 'ปีนี้ยังมีรายการน้อยเกินไป' : 'Not enough entries this year yet'); return false; }
  LS.set('yrecapSeen', r.key);
  h.postMessage({ recap: r });
  return true;
}
function maybeRecap() {
  if (NATIVE && !setupActive() && $('#lock').hidden && inYearRecapWindow() && LS.get('yrecapSeen', '') !== String(yearRecapYear()) && openYearRecap(yearRecapYear(), true)) return;
  if (!NATIVE || setupActive() || !$('#lock').hidden) return;
  const [y, m] = lastMonthYM(), key = ymd(new Date(y, m, 1)).slice(0, 7);
  if (LS.get('recapSeen', '') === key) return;
  if (!LS.get('recapSeen', '')) { LS.set('recapSeen', key); return; }   // the very first launch: start counting from next month
  openRecap(true);
}

/* ================= split-bill pay link =================
   A page on the web app that anyone with the link can open: what they owe, and your PromptPay QR with the amount filled in.
   Saved at shares/{random id}; the Firestore rules let anyone read one by its id, and only the owner change it. */
const PAY_PAGE = 'https://lemoney-72d41.web.app/pay.html#';
function randId(n) { const a = new Uint8Array(n); crypto.getRandomValues(a); return Array.from(a, b => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join(''); }
async function askPay(p) {
  const th = curLang() === 'th';
  const pp = String((settings.profile && settings.profile.pp) || '');
  if (!ppPayload(pp, 1)) {
    const r = await askAlert(th ? 'ใส่เบอร์พร้อมเพย์ก่อน' : 'Add your PromptPay number', th ? 'ทั้งลิงก์และรูปจะมี QR ให้เพื่อนสแกนจ่าย จึงต้องมีเบอร์พร้อมเพย์ของคุณ' : 'Both the link and the picture show a QR code for your friend to pay you, so they need your PromptPay number.', [{ id: 'go', title: th ? 'ไปที่ตั้งค่า' : 'Open Settings' }, { id: 'no', title: th ? 'ยกเลิก' : 'Cancel', style: 'cancel' }]);
    if (r === 'go') { ui.settingsSub = 'pay'; showPage('settings'); }
    return;
  }
  const r = await askAlert(th ? 'ส่งให้ ' + p.name + ' จ่ายเงิน' : 'Ask ' + p.name + ' to pay', th ? 'ยอด ' + baht(r2(p.bal)) + ' พร้อม QR พร้อมเพย์' : baht(r2(p.bal)) + ' with your PromptPay QR',
    [{ id: 'link', title: th ? 'ส่งเป็นลิงก์' : 'Send a link' }, { id: 'img', title: th ? 'ส่งเป็นรูปภาพ' : 'Send a picture' }, { id: 'no', title: th ? 'ยกเลิก' : 'Cancel', style: 'cancel' }]);
  if (r === 'link') createPayLink(p); else if (r === 'img') payImage(p);
}
/* The same bill as a picture: drawn by the iPhone app, then shared to LINE, Messages or Photos. Works without signing in. */
function payImage(p) {
  const th = curLang() === 'th', pp = String((settings.profile && settings.profile.pp) || ''), amt = r2(p.bal);
  const list = p.entries.filter(e => !e.paid && isItem(e) && e.owed > 0);
  const items = list.slice(0, 8).map(e => ({ t: String(itemTitle(e) || ''), d: e.date ? F_DM.format(parseYmd(e.date)) : '', a: baht(r2(e.owed)) }));
  const h = chromeH(); if (!h) return;
  h.postMessage({ payImage: {
    title: th ? p.name + ' ค้างอยู่' : p.name + ' owes', total: baht(amt), qr: ppPayload(pp, amt), pp: 'PromptPay •••' + pp.slice(-4),
    hint: th ? 'สแกนด้วยแอปธนาคารได้เลย ใส่ยอดไว้ให้แล้ว' : 'Scan with any banking app. The amount is filled in.',
    items, more: list.length > 8 ? (th ? 'และอีก ' + (list.length - 8) + ' รายการ' : 'and ' + (list.length - 8) + ' more') : '',
    foot: (profileName() ? (th ? 'จาก ' : 'From ') + profileName() + ' · ' : '') + 'Lemoney'
  } });
}
/* Pay links are kept per person (in settings, so every device knows them). A new link replaces the old one, and the link is
   deleted once that person has paid everything, so nobody pays from an old amount. */
const payLinks = () => (settings.profile && settings.profile.links && typeof settings.profile.links === 'object') ? settings.profile.links : {};
function dropPayLink(key) {
  const id = payLinks()[key]; if (!id) return;
  const l = Object.assign({}, payLinks()); delete l[key];
  setProfile({ links: l });
  if (fbUser) fsRest('DELETE', 'shares/' + id).catch(() => {});
}
function cleanPayLinks() {
  const ks = Object.keys(payLinks()); if (!ks.length || !fbUser) return;
  const st = peopleStat();
  ks.forEach(k => { const p = st.find(x => x.key === k); if (!p || p.bal <= 0) setTimeout(() => dropPayLink(k), 0); });
}
async function createPayLink(p) {
  const th = curLang() === 'th';
  if (!fbUser) { toast(th ? 'เข้าสู่ระบบก่อนจึงจะส่งลิงก์ได้' : 'Sign in to send a link'); return; }
  const pp = String((settings.profile && settings.profile.pp) || '');
  const items = p.entries.filter(e => !e.paid && isItem(e) && e.owed > 0).map(e => ({ mapValue: { fields: {
    t: { stringValue: String(itemTitle(e) || '') }, a: { doubleValue: r2(e.owed) }, d: { stringValue: String(e.date || '') } } } }));
  const id = randId(22), amt = r2(p.bal);
  const exp = new Date(Date.now() + 30 * 86400000).toISOString();
  const fields = {
    owner: { stringValue: fbUser.uid }, from: { stringValue: profileName() || '' }, to: { stringValue: p.name },
    total: { doubleValue: amt }, qr: { stringValue: ppPayload(pp, amt) }, pp: { stringValue: '•••' + pp.slice(-4) },
    items: { arrayValue: { values: items } }, lang: { stringValue: curLang() },
    created: { timestampValue: new Date().toISOString() }, exp: { timestampValue: exp }
  };
  toast(th ? 'กำลังสร้างลิงก์…' : 'Making the link…');
  try { await fsRest('PATCH', 'shares/' + id, { fields }); }
  catch (e) { toast(th ? 'สร้างลิงก์ไม่ได้ ลองใหม่อีกครั้ง' : "Couldn't make the link. Try again."); return; }
  if (payLinks()[p.key]) fsRest('DELETE', 'shares/' + payLinks()[p.key]).catch(() => {});
  setProfile({ links: Object.assign({}, payLinks(), { [p.key]: id }) });
  const url = PAY_PAGE + id;
  const text = th ? `${p.name} ค้างอยู่ ${baht(amt)} สแกน QR จ่ายผ่านพร้อมเพย์ได้ที่ลิงก์นี้` : `${p.name}, you owe ${baht(amt)}. Pay with PromptPay here:`;
  const h = chromeH();
  if (h) h.postMessage({ shareLink: { text, url } });
}
/* an account with sub-accounts: its own page, one card for the main part and one for each sub-account (like Balance) */
function openAcctPage(key) { ui.acctSel = key; showPage('acct'); }
function acctModel(colors) {
  const key = ui.acctSel, list = balances(), th = curLang() === 'th', b = k => (list.find(x => x.key === k) || { bal: 0 }).bal, tot = acctTotal(list, key);
  const keys = [key].concat(subsOf(key));
  return { page: 'acct', colors, sections: [
    { rows: [{ type: 'row', title: th ? 'ยอดรวม' : 'Total', sub: th ? keys.length + ' กระเป๋า' : keys.length + ' pockets', value: acctHid(key) ? HB : baht(tot), vk: tot < 0 && !acctHid(key) ? 'neg' : '' }] },
    { header: { title: th ? 'กระเป๋า' : 'Pockets' }, tiles: true,
      rows: keys.map(k => ({ type: 'row', id: k, tap: true, logo: logoOf(k), title: k === key ? (th ? 'บัญชีหลัก' : 'Main') : subLabel(k), value: hidA(k) ? HB : baht(b(k)), vk: b(k) < 0 && !hidA(k) ? 'neg' : '' })) },
    { footer: th ? 'แตะกระเป๋าเพื่อดูยอดเข้าออก กดค้างเพื่อซ่อนหรือแสดงยอด ย้ายเงินระหว่างกระเป๋าใช้ “โอนเงิน” เพิ่มหรือลบกระเป๋าได้ที่ ตั้งค่า › บัญชี' : 'Tap a pocket for its money in and out; press and hold to hide or show its amount. Move money between pockets with Transfer. Add or remove pockets in Settings › Accounts.',
      rows: [{ type: 'button', id: 'acctrec', title: th ? 'ดูรายการของบัญชีนี้' : 'See this account’s entries' }] }
  ] };
}
function personModel(colors) {
  const p = peopleStat().find(x => x.key === ui.person);
  if (!p) return { page: 'person', colors, sections: [{ rows: [{ type: 'empty', text: 'Nothing here' }] }] };
  cheerIfSettled('p:' + p.key, !!p.bal);
  cleanPayLinks();
  debtOpen.all = peopleStat().some(x => x.bal);   // keep the Debts page in step, so going back does not cheer twice
  const unpaid = p.entries.filter(e => !e.paid && isItem(e));
  const secs = [{ rows: [{ type: 'hero', mas: p.bal === 0 ? 'love' : (p.bal < 0 ? 'wonder' : 'smile'), small: p.bal > 0 ? 'Owes you' : p.bal < 0 ? 'You owe' : 'All settled', big: baht(Math.abs(p.bal)), sub: unpaid.length ? (curLang() === 'th' ? 'ค้าง ' + unpaid.length + ' รายการ' : unpaid.length + (unpaid.length === 1 ? ' unpaid item' : ' unpaid items')) : '' }] }];
  const th = curLang() === 'th', pl = offsetPlan(p);
  if (pl.x > 0) {   // both ways: cancel it out first
    const left = r2(Math.abs(pl.r - pl.o));
    secs.push({ header: { title: th ? 'ค้างกันทั้งสองทาง' : 'Owed both ways' },
      footer: (th ? p.name + ' ค้างคุณ ' + baht(pl.r) + ' · คุณค้าง ' + p.name + ' ' + baht(pl.o) + ' · หักลบแล้ว' + (!left ? 'ไม่เหลือค้างกัน' : pl.r > pl.o ? 'เหลือ ' + p.name + ' ค้างคุณ ' + baht(left) : 'เหลือคุณค้าง ' + p.name + ' ' + baht(left))
        : p.name + ' owes you ' + baht(pl.r) + ' · you owe ' + p.name + ' ' + baht(pl.o) + '. Cancelled out, ' + (!left ? 'nothing is left owing.' : pl.r > pl.o ? p.name + ' still owes you ' + baht(left) + '.' : 'you still owe ' + baht(left) + '.'))
        + (pl.R.concat(pl.O).some(e => e.inbox) ? (th ? ' (' + p.name + ' ยืนยันก่อน)' : ' (' + p.name + ' accepts it first)') : ''),
      rows: [{ type: 'button', id: 'offset', title: th ? 'หักลบกัน ' + baht(pl.x) : 'Cancel out ' + baht(pl.x), glass: true }] });
  }
  const toPay = p.fuid && p.bal < 0 && !(pl.x > 0) && frPP(p.fuid) && unpaid.some(e => e.owed < 0 && !(e.inbox && e.cl === 'p'));   // not when all of it is waiting for them to confirm
  if (toPay) secs.push({ rows: [{ type: 'button', id: 'fpayall', title: curLang() === 'th' ? 'จ่ายด้วยพร้อมเพย์ ' + baht(-p.bal) : 'Pay ' + baht(-p.bal) + ' with PromptPay', glass: true }] });
  if (unpaid.some(e => !e.inbox)) secs.push({ rows: [{ type: 'button', id: 'paidall', title: 'Paid all' }].concat(NATIVE && p.bal > 0 ? [{ type: 'button', id: 'paylink', title: curLang() === 'th' ? 'ส่งให้จ่ายเงิน' : 'Ask to pay', glass: true }] : []),
    footer: NATIVE && p.bal > 0 ? (curLang() === 'th' ? 'ส่งยอดที่ ' + p.name + ' ค้าง พร้อม QR พร้อมเพย์ เป็นลิงก์ (ใช้ได้ 30 วัน ลบเองเมื่อจ่ายครบ) หรือเป็นรูปภาพ' : 'Sends what ' + p.name + ' owes with your PromptPay QR, as a link (works for 30 days, removed once paid) or a picture.') : '' });
  const days = [];
  p.entries.slice().reverse().forEach(e => {
    let g = days[days.length - 1];
    if (!g || g.date !== e.date) { g = { date: e.date, items: [] }; days.push(g); }
    g.items.push(e);
  });
  days.forEach(g => secs.push({ header: { title: dateLabel(g.date) }, mini: true, rows: g.items.map(e => ({
    type: 'row', id: e.id, tap: true, title: itemTitle(e), sub: itemSub(e), value: baht(Math.abs(e.owed)),
    vk: e.paid ? 'muted' : e.owed > 0 ? 'income' : 'expense', caption: e.paid ? 'Paid' + (e.paidDate ? ' · ' + F_DM.format(parseYmd(e.paidDate)) : '') : '' })) }));
  if (!p.fuid && fbUser && frState.list.length) secs.push({ footer: th ? 'ถ้า ' + p.name + ' ใช้แอปนี้และเป็นเพื่อนกันแล้ว ผูกไว้เพื่อให้รายการทั้งหมดไปอยู่กับเพื่อนคนนั้น' : 'If ' + p.name + ' uses this app and is your friend, link them so these items go with that friend.',
    rows: [{ type: 'button', id: 'plink', title: th ? 'ผูกกับเพื่อนในแอป' : 'Link to a friend in the app' }] });
  secs.push({ footer: 'Tap an item to mark it paid, edit its amount or delete it.', rows: [] });
  return { page: 'person-' + p.key, colors, sections: secs };
}
function personName() { const p = peopleStat().find(x => x.key === ui.person); return p ? p.name : 'Person'; }
function openPersonPage(key) { ui.person = key; showPage('person'); }
async function showItemDetail(id) {
  if (String(id).indexOf('s:') === 0) { const v = shVirtual().find(x => x.id === id); if (v) shItemDetail(v); return; }
  const e = debtsList().find(x => x.id === id); if (!e) return;
  const nm = e.fuid && frName(e.fuid) || pkeyName(e.person), thL = curLang() === 'th';
  const lines = [nm + (e.owed > 0 ? (thL ? ' ค้างคุณ ' : ' owes you ') : (thL ? ' — คุณค้างเขา ' : ' — you owe ')) + baht(Math.abs(e.owed)), F_FULL.format(parseYmd(e.date))];
  if (e.with && e.with.length) lines.push('Shared with ' + e.with.join(', '));
  lines.push((e.owed > 0 ? 'Paid from ' : 'Received in ') + (e.acct === CASH_KEY ? 'Cash' : tn(e.acct) || 'Account'));
  if (e.paid) lines.push(e.ox ? (thL ? 'หักลบกันแล้ว' : 'Cancelled out') + (e.paidDate ? ' · ' + F_DM.format(parseYmd(e.paidDate)) : '')
    : 'Paid' + (e.paidDate ? ' on ' + F_DM.format(parseYmd(e.paidDate)) : '') + (e.paidAcct ? ' · ' + (e.paidAcct === CASH_KEY ? 'Cash' : tn(e.paidAcct)) : ''));
  const btns = [];
  if (!e.paid && e.pt) lines.push(thL ? 'จ่ายแล้ว ' + baht(e.pt) + ' จาก ' + baht(e.pt + Math.abs(e.owed)) : baht(e.pt) + ' of ' + baht(e.pt + Math.abs(e.owed)) + ' paid');
  const claim = !e.paid && e.fuid && e.fs && shR(e.id).cl === 'p';
  if (claim) btns.push({ id: 'claim', title: thL ? 'ยืนยันที่เพื่อนบอกว่าจ่ายแล้ว' : 'Confirm what they say they paid', style: 'default' });
  if (isItem(e)) btns.push(e.paid ? { id: 'unpaid', title: 'Mark unpaid', style: 'default' } : { id: 'paid', title: 'Paid', style: 'default' });
  if (e.fuid) lines.push(shTag(e));
  if (e.fuid && !e.fs && isItem(e)) btns.push({ id: 'send', title: curLang() === 'th' ? 'ส่งให้เพื่อนเห็น' : 'Send to friend', style: 'default' });
  btns.push({ id: 'edit', title: 'Edit', style: 'default' }, { id: 'close', title: 'Cancel', style: 'cancel' });
  const r = await askAlert(itemTitle(e), lines.join('\n'), btns);
  if (r === 'send') shSendLater(id);
  else if (r === 'claim') shConfirmClaim(id);
  else if (r === 'paid') openPayForm([id]);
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
  else if (a > 0 && mk) { const n = Object.assign({ id: link, amount: a }, mk); tx.push(n); queue.push({ op: 'add', tx: n }); statAdd('split'); }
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
  return { mode, person: '', extra: [], amount: '', parts: [], shares: {}, manual: false, me: true, cat: '', acct: dfDefaultAcct(), date: todayStr(), note: '', paidBack: false, items: [], net: 0, share: true };
}
function openDebtForm(mode) { df = newDf(mode); formSession++; pushChrome(); }
function openPayForm(ids, pre) {
  const items = debtsList().filter(e => ids.includes(e.id) && !e.paid);
  if (!items.length) return;
  df = newDf('pay'); df.items = items.map(e => e.id); df.person = items[0].person; df.net = r2(items.reduce((s, e) => s + e.owed, 0));
  df.amount = String(Math.abs(df.net));   // one item: paying less than all of it pays part (an installment); the rest stays owed
  if (pre && pre.amount > 0 && pre.amount < Math.abs(df.net)) df.amount = String(pre.amount);
  if (pre && pre.date) df.date = pre.date;
  formSession++; pushChrome();
}
// the friend's side of an item: "I paid" (or "I got the money"), all or part of it, for the one who added it to confirm
function openClaimForm(v) {
  df = newDf('claim'); df.sid = v.sid; df.person = v.person; df.net = v.owed; df.amount = String(Math.abs(v.owed)); df.kind = v.kind;
  // the money goes back through an account, so it shows in Recent and the balance: the loan's own account if they recorded one.
  // A split they already recorded as an expense is the money out already, so it gets none.
  df.pick = !(v.kind === 'split' && v.rx); df.acct = df.pick ? (v.acct || dfDefaultAcct()) : '';
  formSession++; pushChrome();
}
const dfPart = () => df && (df.mode === 'claim' || (df.mode === 'pay' && df.items.length === 1));
const dfPerson = () => String(df.person || '').trim();
// a friend in the app is picked as 'f:{uid}'; everyone else by name
const isFv = v => String(v || '').indexOf('f:') === 0;
const dfName = v => isFv(v) ? (frName(String(v).slice(2)) || 'Friend') : String(v || '');
const dfFriendIn = () => isFv(dfPerson()) || df.parts.some(isFv);
const frChips = () => fbUser ? frState.list.map(f => ({ v: 'f:' + f.uid, n: '👥 ' + (f.name || '?') })) : [];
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
  if (df.mode === 'pay') return df.items.length > 0 && (!dfPart() || (parseAmount(df.amount) > 0 && parseAmount(df.amount) <= Math.abs(df.net) + 0.001));
  if (df.mode === 'claim') return parseAmount(df.amount) > 0 && parseAmount(df.amount) <= Math.abs(df.net) + 0.001;
  const amt = parseAmount(df.amount); if (!(amt > 0)) return false;
  if (df.mode === 'split') { const sh = dfShares(); return sh.length > 0 && sh.every(x => x.v > 0) && dfMine() >= 0; }
  if (df.mode === 'fsplit') return !!dfPerson() && dfShares().every(x => x.v >= 0) && dfMine() > 0;
  return !!dfPerson();
}
function dfTitle() { return df.mode === 'pay' ? 'Mark as paid' : df.mode === 'claim' ? (df.net < 0 ? 'I paid' : 'I got the money') : 'Add debt'; }
function dfSummary() {
  if (df.mode === 'claim') return (curLang() === 'th' ? dfName(df.person) + ' จะได้ยืนยัน · ' : dfName(df.person) + ' confirms it · ') + baht(parseAmount(df.amount));
  if (df.mode === 'pay' && dfPart() && parseAmount(df.amount) < Math.abs(df.net)) return (curLang() === 'th' ? 'จ่ายบางส่วน ' + baht(parseAmount(df.amount)) + ' · เหลือ ' : 'Part ' + baht(parseAmount(df.amount)) + ' · left ') + baht(r2(Math.abs(df.net) - parseAmount(df.amount)));
  if (df.mode === 'pay') return df.items.length + (df.items.length === 1 ? ' item' : ' items') + ' · ' + baht(Math.abs(df.net));
  const amt = baht(parseAmount(df.amount));
  if (df.mode === 'split') return amt + ' split with ' + df.parts.map(dfName).concat(df.me ? ['you'] : []).join(', ');
  if (df.mode === 'fsplit') return amt + ' paid by ' + dfName(dfPerson()) + ' · your share ' + baht(dfMine());
  if (df.mode === 'lend') return 'Lend ' + amt + ' to ' + dfName(dfPerson());
  return 'Borrow ' + amt + ' from ' + dfName(dfPerson());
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
    if (n === 1) { const th = curLang() === 'th', a = parseAmount(df.amount), left = r2(Math.abs(df.net) - a);
      secs.push({ header: { title: th ? 'ยอดที่จ่ายครั้งนี้' : 'Amount paid now' },
        footer: a > Math.abs(df.net) + 0.001 ? (th ? 'มากกว่ายอดที่ค้าง' : 'More than what is owed.') : a > 0 && left > 0 ? (th ? 'จ่ายบางส่วน (ผ่อน): ยังค้างอีก ' + baht(left) : 'Part (an installment): ' + baht(left) + ' still owed.') : (th ? 'ใส่น้อยกว่ายอดค้างถ้าจ่ายแค่บางส่วน' : 'Type less than the total for a part payment.'),
        rows: [{ type: 'field', id: 'pamt', big: true, kbd: 'decimal', value: df.amount, placeholder: '0.00' }] }); }
    if (df.net) secs.push({ header: { title: df.net > 0 ? 'Money in to' : 'Money out from' }, rows: [{ type: 'chips', id: 'dacc', sel: df.acct, items: chipItems(accItems) }] });
    secs.push({ rows: [{ type: 'date', id: 'ddate', title: 'Paid on', value: df.date }] });
    return { page: 'form-debt-' + formSession, colors: formColors('trv'), nonce: screenNonce, sections: secs };
  }
  if (m === 'claim') {
    const th = curLang() === 'th', a = parseAmount(df.amount), left = r2(Math.abs(df.net) - a), who = dfName(df.person), out = df.net < 0;
    secs.push({ header: { title: who }, rows: [{ type: 'note', text: (out ? (th ? 'คุณค้าง ' : 'You owe ') : (th ? 'ค้างคุณ ' : 'Owes you ')) + baht(Math.abs(df.net)) }] });
    secs.push({ header: { title: out ? (th ? 'ยอดที่จ่าย' : 'Amount paid') : (th ? 'ยอดที่ได้รับ' : 'Amount received') },
      footer: a > Math.abs(df.net) + 0.001 ? (th ? 'มากกว่ายอดที่ค้าง' : 'More than what is owed.') : a > 0 && left > 0 ? (th ? 'บางส่วน: ยังค้างอีก ' + baht(left) : 'Part: ' + baht(left) + ' still owed.') : '',
      rows: [{ type: 'field', id: 'pamt', big: true, kbd: 'decimal', value: df.amount, placeholder: '0.00' }] });
    if (df.pick) {
      const names = accountNames(), items = names.map(n => ({ v: n, n })).concat([{ v: CASH_KEY, n: 'Cash' }]);
      secs.push({ header: { title: out ? 'Money out from' : 'Money in to' }, rows: [{ type: 'chips', id: 'dacc', sel: df.acct, items: chipItems(items) }] });
    }
    secs.push({ footer: th ? who + ' จะเห็นแจ้งเตือนให้ยืนยัน พอยืนยันแล้วรายการจะเปลี่ยนเป็นจ่ายแล้ว (หรือลดยอดลงถ้าจ่ายบางส่วน)' : who + ' gets a notification to confirm. Once they do, the item shows as paid (or goes down, for a part).',
      rows: [{ type: 'date', id: 'ddate', title: out ? (th ? 'จ่ายเมื่อ' : 'Paid on') : (th ? 'ได้รับเมื่อ' : 'Received on'), value: df.date }] });
    return { page: 'form-debt-' + formSession, colors: formColors('trv'), nonce: screenNonce, sections: secs };
  }
  secs.push({ header: { title: 'Type' }, footer: DF_HELP[m], rows: [{ type: 'seg', id: 'dmode', plain: true, sel: m, items: segItems(DF_MODES) }] });
  secs.push({ header: { title: sharing ? 'Total bill' : 'Amount' }, rows: [{ type: 'field', id: 'damt', big: true, kbd: 'decimal', value: df.amount, placeholder: '0.00' }] });
  if (m === 'fsplit' || m === 'lend' || m === 'borrow') {
    secs.push({ header: { title: m === 'fsplit' ? 'Who paid?' : 'Person' }, footer: people.length ? 'Manage your list in Settings › People.' : 'Add a name below, or keep a list in Settings › People.',
      rows: (people.length || frChips().length ? [{ type: 'chips', id: 'dperson', sel: df.person, items: frChips().concat(chipItems(people.map(n => ({ v: n, n })))) }] : [])
        .concat([{ type: 'field', id: 'dnew', commit: true, title: 'Add', kbd: 'text', value: '', placeholder: 'New person, press Done' }]) });
  }
  if (sharing) {
    const payer = dfPayer(), isP = n => pkey(n) === pkey(payer);
    const list = people.filter(n => !isP(n));
    const items = (m === 'split' ? [{ v: ME, n: 'Me' }] : []).concat(frChips().filter(c => !isP(c.v)), list.map(n => ({ v: n, n })));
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
        rows: others.map(n => ({ type: 'field', id: 'ds:' + n, title: isP(n) ? dfName(n) + ' (paid)' : dfName(n), kbd: 'decimal', value: df.shares[n] || '', placeholder: '0.00' }))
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
  if (dfFriendIn() && !(m === 'fsplit' && df.paidBack)) { const th = curLang() === 'th';
    secs.push({ footer: df.share ? (th ? 'เพื่อนที่มี 👥 จะเห็นยอดส่วนของเขา โน้ต หมวด และวันที่ ในหน้าหนี้ของเขา ไม่เห็นยอดรวมทั้งบิลหรือคนอื่นที่หารด้วย' : 'Friends marked 👥 see their own amount, the note, the category and the date in their Debts. Never the whole bill or who else shared it.')
      : (th ? 'ปิดอยู่: บันทึกไว้ในแอปคุณอย่างเดียว ส่งทีหลังได้จากหน้ารายการ' : 'Off: kept in your app only. You can send it later from the item.'),
      rows: [{ type: 'switch', id: 'dshare', title: th ? 'ส่งให้เพื่อนเห็น' : 'Send to friends', on: !!df.share }] }); }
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
    else if (id === 'pamt') df.amount = numOnly(val);
    else if (id === 'dnote') df.note = val;
    else if (id === 'ddate') df.date = val || todayStr();
    else if (id.startsWith('ds:')) { df.shares[id.slice(3)] = numOnly(val); df.manual = true; }
  } else if (kind === 'commit') {
    if (o.id === 'dnew') { const c = addPerson(o.v); if (c) { df.person = c; recalc(); } }
    else if (o.id === 'addp') { const c = addPerson(o.v); if (c && pkey(c) !== pkey(dfPayer()) && !df.parts.some(p => pkey(p) === pkey(c))) { df.parts.push(c); recalc(); } }
  } else if (kind === 'toggle' && o.id === 'dpaid') df.paidBack = !!o.on;
  else if (kind === 'toggle' && o.id === 'dshare') df.share = !!o.on;
  else if (kind === 'button' && v === 'deq') { df.manual = false; dfEqual(); }
}
function saveDebtForm() {
  if (!dfComplete()) return;
  if (df.mode === 'claim') { shClaim(df); df = null; pushChrome(); return; }
  if (df.mode === 'pay' && dfPart() && parseAmount(df.amount) < Math.abs(df.net) - 0.001) {   // part of one item: it splits into a paid part and what is still owed
    const e = debtsList().find(x => x.id === df.items[0]); if (!e) { df = null; pushChrome(); return; }
    const a = r2(parseAmount(df.amount)), left = r2(Math.abs(e.owed) - a);
    settleItems([{ id: e.id, amt: a, acct: df.acct, date: df.date }]);
    df = null; render(); toast((curLang() === 'th' ? 'บันทึกจ่ายบางส่วน · เหลือ ' : 'Part paid · ') + baht(left) + (curLang() === 'th' ? '' : ' left')); sync(); return;
  }
  if (df.mode === 'pay') {
    const ids = new Set(df.items), acct = df.net ? df.acct : '';
    saveDebts(debtsList().map(e => ids.has(e.id) ? Object.assign({}, e, { paid: true, paidAcct: acct, paidDate: df.date || todayStr() }) : e));
    const n = df.items.length; df = null; render(); toast(n === 1 ? 'Marked paid' : n + ' items marked paid'); sync(); return;
  }
  const amt = parseAmount(df.amount), date = df.date || todayStr(), note = df.note.trim(), acct = df.acct, cash = acct === CASH_KEY, now = new Date().toISOString();
  const what = note || df.cat || '';
  const entry = (person, owed, kind, link, withNames) => Object.assign({ id: uid(), date, person: isFv(person) ? dfName(person) : canonName(person), owed, acct, kind, note, what, with: (withNames || []).map(dfName), cat: df.cat || '', link: link || '', createdAt: now },
    isFv(person) ? { fuid: String(person).slice(2), fs: df.share ? 1 : 0 } : {});
  const mkTx = (share, text) => ({ id: uid(), date, type: 'expense', amount: share, method: cash ? 'cash' : 'account', account: cash ? '' : acct,
    category: df.cat || NONE, sub: '', note: text, travel: 0, createdAt: now });
  const entries = []; let t = null, msg = 'Saved';
  if (df.mode === 'split') {
    const sh = dfShares(), mine = dfMine();
    let link = 'g' + uid();
    if (mine > 0) { t = mkTx(mine, note || 'Split with ' + sh.map(x => dfName(x.name)).join(', ')); link = t.id; }
    sh.forEach(x => entries.push(entry(x.name, x.v, 'split', link, sh.filter(y => y !== x).map(y => y.name))));
    msg = 'Split saved · ' + sh.length + (sh.length === 1 ? ' person owes' : ' people owe') + ' you';
  } else if (df.mode === 'fsplit') {
    const who = isFv(dfPerson()) ? dfPerson() : canonName(dfPerson()), mine = dfMine();
    const withNames = dfOthers().filter(n => pkey(n) !== pkey(who)).map(n => isFv(n) ? dfName(n) : canonName(n));
    t = mkTx(mine, note || 'Paid by ' + dfName(who) + (withNames.length ? ', split with ' + withNames.join(', ') : ''));
    if (df.paidBack) msg = 'Saved · your share ' + baht(mine) + ' paid';
    else { entries.push(entry(who, -mine, 'split', t.id, withNames)); msg = 'Saved · you owe ' + dfName(who) + ' ' + baht(mine); }
  } else if (df.mode === 'lend') { entries.push(entry(dfPerson(), amt, 'lend')); msg = 'Lent ' + baht(amt) + ' to ' + dfName(isFv(dfPerson()) ? dfPerson() : canonName(dfPerson())); }
  else { entries.push(entry(dfPerson(), -amt, 'borrow')); msg = 'Borrowed ' + baht(amt) + ' from ' + dfName(isFv(dfPerson()) ? dfPerson() : canonName(dfPerson())); }
  if (t) { tx.push(t); queue.push({ op: 'add', tx: t }); saveTx(); statAdd('split'); }
  // anyone new joins the saved list (Settings › People)
  const used = entries.filter(e => !e.fuid).map(e => e.person).concat(df.mode === 'fsplit' && !isFv(dfPerson()) ? [dfPerson()] : []);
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

/* ---------- other assets (gold, funds, stocks, a car…). Stocks/ETFs (a symbol and a number of shares) and gold (a weight in baht)
   are priced by themselves from prices/latest, which .github/workflows/prices.yml writes once or twice a day; the rest are typed in now
   and then. Every day's value is kept in hist for the net worth chart. ---------- */
const ASSET_KINDS = [['stock', 'Stocks & ETFs'], ['gold', 'Gold'], ['fund', 'Funds'], ['pvd', 'Provident fund'], ['deposit', 'Fixed deposit'], ['property', 'Property'], ['vehicle', 'Vehicle'], ['other', 'Other']];
const GOLD_TYPES = [['bar', 'Gold bar'], ['orn', 'Gold jewellery']];
/* gold weight: typed in baht (Thai weight), grams or troy ounces, kept as typed with its unit (gu); prices are per baht of gold.
   1 baht of gold = 15.244 g for a bar, 15.16 g for jewellery; 1 troy ounce = 31.1035 g */
const GOLD_UNITS = [['baht', 'Baht'], ['g', 'Gram'], ['oz', 'Ounce']];
const goldUnit = u => u === 'g' || u === 'oz' ? u : 'baht';
const goldBaht = a => { const q = Number(a.qty) || 0, u = goldUnit(a.gu), gpb = a.gt === 'orn' ? 15.16 : 15.244;
  return u === 'g' ? q / gpb : u === 'oz' ? q * 31.1035 / gpb : q; };
const goldUnitTxt = (u, th) => (u = goldUnit(u)) === 'g' ? (th ? ' กรัม' : ' g') : u === 'oz' ? (th ? ' ออนซ์' : ' oz') : (th ? ' บาท' : ' baht');
const assetKind = k => (ASSET_KINDS.find(x => x[0] === k) || ASSET_KINDS[ASSET_KINDS.length - 1])[1];
const assetsList = () => Array.isArray(settings.assets) ? settings.assets : [];
const assetHist = a => (Array.isArray(a.hist) ? a.hist : []).slice().sort((x, y) => x.d.localeCompare(y.d));
function assetVal(a, day) {   // the last value on or before day; before the first one, the first one (it was already owned)
  const hs = assetHist(a); if (!hs.length) return 0;
  let v = hs[0].v; hs.forEach(x => { if (x.d <= day) v = x.v; });
  return Number(v) || 0;
}
const assetsAt = day => r2(assetsList().reduce((s, a) => s + assetVal(a, day), 0));
function saveAssets(arr) {
  settings = Object.assign({}, settings, { assets: arr });
  saveSettingsLocal();
  queue = queue.filter(o => o.op !== 'saveSettings');
  queue.push({ op: 'saveSettings', settings });
  saveQueue();
}
const cleanSym = s => String(s || '').toUpperCase().replace(/[^A-Z0-9.\-]/g, '').slice(0, 15);
// a Thai fund's code as the fund house writes it (K-INDIA, KFGTECH-A, SCBS&P500)
const cleanFund = s => String(s || '').toUpperCase().replace(/\s+/g, '').replace(/[^A-Z0-9.&()+_\-]/g, '').slice(0, 30);
const isThSym = sym => /\.BK$/.test(sym);
// prices/latest is public: read without signing in, at most every 3 hours
let pxBusy = false;
const pxData = () => (LS.get('prices', null) || {}).data || null;
async function pricesFetch(force) {
  const have = LS.get('prices', null);
  // every 3 hours; every 10 minutes while a symbol someone holds has no price yet (a new one waits for the job's next run)
  const P = have && have.data, missing = assetsList().some(a => (a.kind === 'stock' && a.sym && !(P && P.stocks && P.stocks[a.sym])) || (a.kind === 'fund' && a.fc && !(P && P.funds && P.funds[a.fc])));
  if (pxBusy || (!force && have && Date.now() - have.got < (missing ? 600000 : 3 * 3600000))) return;
  pxBusy = true;
  try {
    const j = await fetchJson(fsBase() + 'prices/latest', { cache: 'no-store' }, 12000);
    const raw = j && j.fields && j.fields.json && j.fields.json.stringValue;
    if (raw) LS.set('prices', { got: Date.now(), data: JSON.parse(raw) });
    else LS.set('prices', Object.assign({}, have || {}, { got: Date.now() }));   // no prices yet: try again later, not on every render
  } catch (e) {}
  pxBusy = false;
  if (refreshAssetValues()) render();
}
// a symbol someone added goes on the shared list the daily job prices (the symbol only)
function registerSym(sym, col) {
  if (!sym) return;
  fetch(fsBase() + (col || 'syms') + '?documentId=' + encodeURIComponent(sym), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { a: { integerValue: '1' } } }) }).catch(() => {});
}
/* what an auto-priced asset is worth today: { v, line } or null when there is no price (yet) */
function autoValue(a) {
  const P = pxData(), qty = Number(a.qty) || 0;
  if (!(qty > 0)) return null;
  if (a.kind === 'stock' && a.sym) {
    // the daily price; until there is one, a price per share typed by hand (mp, in the symbol's own currency)
    let q = P && P.stocks && P.stocks[a.sym];
    if (!q || !(q.p > 0)) { if (!(Number(a.mp) > 0)) return null; q = { p: Number(a.mp), cur: symCur(a.sym), t: a.md || '', hand: true }; }
    const cur = q.cur || 'USD', fx = cur === 'THB' ? { rate: 1 } : fxRate(cur);
    if (!fx) { fxFetch(); return null; }
    return { v: r2(qty * q.p * fx.rate), hand: !!q.hand, line: qty + ' × ' + (cur === 'THB' ? baht(q.p) : fxMoney(cur, q.p)) + (cur === 'THB' ? '' : ' · 1 ' + cur + ' = ' + Number(fx.rate.toPrecision(4)) + ' ฿') + (q.hand ? (curLang() === 'th' ? ' · ราคาที่ใส่เอง' : ' · your price') : q.t ? ' · ' + F_DM.format(parseYmd(q.t)) : '') };
  }
  if (a.kind === 'fund' && a.fc) {
    // the fund's latest NAV from the SEC; until there is one, a NAV typed by hand (mp)
    let q = P && P.funds && P.funds[a.fc];
    if (!q || !(q.p > 0)) { if (!(Number(a.mp) > 0)) return null; q = { p: Number(a.mp), t: a.md || '', hand: true }; }
    const th = curLang() === 'th';
    return { v: r2(qty * q.p), hand: !!q.hand, line: qty + (th ? ' หน่วย × NAV ' : ' units × NAV ') + Number(q.p.toFixed(4)) + (q.hand ? (th ? ' · ราคาที่ใส่เอง' : ' · your price') : q.t ? ' · ' + F_DM.format(parseYmd(q.t)) : '') };
  }
  if (a.kind === 'gold') {
    const g = P && P.gold && P.gold[a.gt === 'orn' ? 'orn' : 'bar']; if (!g || !(g.buy > 0)) return null;
    const th = curLang() === 'th', kindTxt = th ? (a.gt === 'orn' ? 'ราคารับซื้อทองรูปพรรณ' : 'ราคารับซื้อทองแท่ง') : (a.gt === 'orn' ? 'jewellery buy-back price' : 'bar buy-back price');
    const w = goldBaht(a), conv = goldUnit(a.gu) === 'baht' ? '' : qty + goldUnitTxt(a.gu, th) + ' = ';
    return { v: r2(w * g.buy), line: conv + Number(w.toFixed(3)) + (th ? ' บาท' : ' baht') + ' × ' + baht(g.buy) + ' (' + kindTxt + ')' + (P.gold.t ? ' · ' + F_DM.format(parseYmd(P.gold.t)) : '') };
  }
  return null;
}
// a symbol's trading currency from its exchange suffix (NVDA → USD, PTT.BK → THB), as in tools/prices.mjs
const SYM_CUR = { BK: 'THB', T: 'JPY', HK: 'HKD', L: 'GBP', SI: 'SGD', KS: 'KRW', TW: 'TWD', AX: 'AUD', DE: 'EUR', PA: 'EUR', AS: 'EUR' };
const symCur = sym => { const m = String(sym || '').match(/\.([A-Z]+)$/); return m ? (SYM_CUR[m[1]] || 'USD') : 'USD'; };
const isAutoAsset = a => (a.kind === 'stock' && !!a.sym) || (a.kind === 'gold' && Number(a.qty) > 0) || (a.kind === 'fund' && !!a.fc && Number(a.qty) > 0);
const pricedKind = k => k === 'stock' || k === 'gold' || k === 'fund';
// today's value of every auto-priced asset goes into its history (one value a day); true when something changed
function refreshAssetValues() {
  if (hasBackend() && !settingsPulled) return false;   // never save over the account's settings before they have been read
  const today = todayStr(); let changed = false;
  const arr = assetsList().map(a => {
    if (!isAutoAsset(a)) return a;
    const av = autoValue(a); if (!av) return a;
    const hs = assetHist(a), last = hs[hs.length - 1];
    if (last && last.d === today && last.v === av.v) return a;
    changed = true;
    return Object.assign({}, a, { hist: hs.filter(x => x.d !== today).concat([{ d: today, v: av.v }]) });
  });
  if (changed) saveAssets(arr);
  return changed;
}
let af = null;
function openAssetForm(id) {
  const a = id ? assetsList().find(x => x.id === id) : null;
  af = a ? { id, hid: !!a.hid, name: a.name, kind: a.kind || 'other', sym: isThSym(a.sym || '') ? a.sym.slice(0, -3) : (a.sym || ''), mkt: isThSym(a.sym || '') ? 'th' : 'us', fc: a.fc || '', qty: a.qty ? String(a.qty) : '', mp: a.mp ? String(a.mp) : '', gt: a.gt || 'bar', gu: goldUnit(a.gu), value: String(assetVal(a, todayStr())) }
         : { id: '', name: '', kind: 'stock', sym: '', mkt: 'us', fc: '', qty: '', mp: '', gt: 'bar', gu: 'baht', value: '' };
  if (pricedKind(af.kind)) pricesFetch();
  formSession++; pushChrome();
}
const afSym = () => { const s = cleanSym(af.sym); return s && af.mkt === 'th' && !/\.[A-Z]+$/.test(s) ? s + '.BK' : s; };
const pxFund = fc => { const P = pxData(), q = P && P.funds && P.funds[fc]; return !!(q && q.p > 0); };
const afDraft = () => ({ kind: af.kind, sym: afSym(), fc: cleanFund(af.fc), qty: parseFloat(String(af.qty).replace(/,/g, '')) || 0, gt: af.gt, gu: goldUnit(af.gu),
  mp: parseFloat(String(af.mp || '').replace(/,/g, '')) || 0, md: todayStr() });
const pxHas = sym => { const P = pxData(), q = P && P.stocks && P.stocks[sym]; return !!(q && q.p > 0); };
const afAuto = () => pricedKind(af.kind) ? autoValue(afDraft()) : null;
function assetForm() {
  const a = af.id ? assetsList().find(x => x.id === af.id) : null, th = curLang() === 'th';
  const stock = af.kind === 'stock', gold = af.kind === 'gold', fund = af.kind === 'fund', av = afAuto();
  const secs = [{ header: { title: 'Type' }, rows: [{ type: 'chips', id: 'akind', sel: af.kind, items: chipItems(ASSET_KINDS.map(([v, n]) => ({ v, n }))) }] }];
  if (stock) {
    const thm = af.mkt === 'th';
    secs.push({ header: { title: th ? 'ตลาด' : 'Market' }, rows: [{ type: 'chips', id: 'amkt', sel: thm ? 'th' : 'us', items: [{ v: 'us', n: th ? 'หุ้นอเมริกา' : 'US' }, { v: 'th', n: th ? 'หุ้นไทย (SET)' : 'Thai (SET)' }] }] });
    secs.push({ header: { title: 'Symbol' }, footer: thm ? (th ? 'ชื่อย่อหุ้น เช่น PTT, KBANK, CPALL ราคาปิดอัปเดตเองทุกวัน (เป็นบาท)' : 'The SET symbol, for example PTT, KBANK or CPALL. The closing price updates by itself every day, in baht.')
        : 'The ticker, for example NVDA, VOO or AAPL. US stocks and ETFs are priced by themselves.',
      rows: [{ type: 'field', id: 'asym', left: true, kbd: 'text', value: af.sym, placeholder: thm ? EG('PTT') : 'e.g. NVDA' }] });
    secs.push({ header: { title: 'Shares' }, rows: [{ type: 'field', id: 'aqty', kbd: 'decimal', value: af.qty, placeholder: EG('12.5') }] });
  } else if (fund) {
    secs.push({ header: { title: th ? 'รหัสกองทุน' : 'Fund code' }, footer: th ? 'ชื่อย่อกองทุนตามที่ บลจ. ใช้ เช่น K-INDIA, SCBS&P500, KFGTECH-A ใส่รหัสกับจำนวนหน่วยแล้ว มูลค่าจะอัปเดตเองตาม NAV จาก ก.ล.ต. ไม่ใส่ก็ได้ แล้วพิมพ์มูลค่าเอง'
        : 'The code the fund house uses, for example K-INDIA, SCBS&P500 or KFGTECH-A. With the code and your units, the value follows the NAV from the SEC by itself. Leave it empty to type the value yourself.',
      rows: [{ type: 'field', id: 'afc', left: true, kbd: 'text', value: af.fc, placeholder: EG('K-INDIA') }] });
    if (cleanFund(af.fc)) secs.push({ header: { title: th ? 'จำนวนหน่วย' : 'Units' }, rows: [{ type: 'field', id: 'aqty', kbd: 'decimal', value: af.qty, placeholder: EG('1520.3456') }] });
  } else if (gold) {
    secs.push({ header: { title: 'Weight' }, footer: 'Leave it empty to type the value yourself instead.', rows: [
      { type: 'chips', id: 'agu', sel: goldUnit(af.gu), items: chipItems(GOLD_UNITS.map(([v, n]) => ({ v, n }))) },
      { type: 'field', id: 'aqty', kbd: 'decimal', value: af.qty, placeholder: EG(goldUnit(af.gu) === 'g' ? '15.2' : goldUnit(af.gu) === 'oz' ? '1' : '2') }] });
    secs.push({ rows: [{ type: 'chips', id: 'agt', sel: af.gt, items: chipItems(GOLD_TYPES.map(([v, n]) => ({ v, n }))) }] });
  }
  const sym = afSym(), fc = cleanFund(af.fc);
  if (fund && fc && Number(af.qty) > 0 && !pxFund(fc)) {   // no NAV for this fund yet: ask for it until the job has one
    secs.push({ header: { title: th ? 'NAV ต่อหน่วย (บาท)' : 'NAV per unit (baht)' },
      footer: th ? 'ยังไม่มี NAV ของ ' + fc + ' ใส่ NAV ล่าสุดจากแอป บลจ. ไปก่อน พอรอบอัปเดตถัดไปมี NAV แล้ว แอปจะใช้ NAV อัตโนมัติแทน (ถ้ารหัสไม่ตรงกับ ก.ล.ต. จะไม่อัปเดตเอง)'
        : 'There is no NAV for ' + fc + ' yet. Type the latest NAV from your fund app for now. Once the next update has one, that is used instead (if the SEC does not know the code, it stays yours).',
      rows: [{ type: 'field', id: 'amp', big: true, kbd: 'decimal', value: af.mp, placeholder: '0.0000' }] });
  }
  if (stock && sym && !pxHas(sym)) {   // no daily price for this symbol yet: ask for the price of one share, in its own currency
    const cur = symCur(sym);
    secs.push({ header: { title: th ? 'ราคาต่อหุ้น (' + (cur === 'THB' ? 'บาท' : cur) + ')' : 'Price per share (' + (cur === 'THB' ? 'baht' : cur) + ')' },
      footer: cur === 'THB' ? (th ? 'ยังไม่มีราคาอัตโนมัติของ ' + sym.replace(/\.BK$/, '') + ' ใส่ราคาต่อ 1 หุ้นไปก่อน พอรอบอัปเดตถัดไปมีราคาแล้ว แอปจะใช้ราคาอัตโนมัติแทน'
          : 'There is no automatic price for ' + sym.replace(/\.BK$/, '') + ' yet. Type the price of one share for now; once the next update has one, that is used instead.') : th ? 'ยังไม่มีราคาอัตโนมัติของ ' + sym + ' ใส่ราคาต่อ 1 หุ้นจากแอปโบรกเกอร์ไปก่อน (เป็น ' + cur + ' ไม่ใช่บาท) แอปจะคูณจำนวนหุ้นและแปลงเป็นบาทให้ พอรอบอัปเดตถัดไป (เช้าและเย็น) มีราคาแล้ว แอปจะใช้ราคาอัตโนมัติแทน'
        : 'There is no automatic price for ' + sym + ' yet. Type the price of one share from your broker app (in ' + cur + ', not baht). The app multiplies it by your shares and converts it to baht. Once the next update (morning and evening) has a price, that is used instead.',
      rows: [{ type: 'field', id: 'amp', big: true, kbd: 'decimal', value: af.mp, placeholder: '0.00' }] });
  }
  if (av) secs.push({ header: { title: th ? 'มูลค่าตอนนี้ (คำนวณให้)' : 'Worth now (worked out for you)' }, footer: av.hand ? '' : 'Worked out from the latest price, once or twice a day.', rows: [{ type: 'row', title: baht(av.v), sub: av.line }] });
  else if (!stock && !(fund && fc)) secs.push({ header: { title: th ? 'มูลค่ารวมวันนี้ (บาท)' : 'Total value today (baht)' },
    footer: gold && Number(af.qty) > 0 ? 'No gold price yet. Type the value for now.'
      : th ? 'มูลค่าทั้งหมดที่มีตอนนี้ เป็นเงินบาท อัปเดตเป็นครั้งคราวได้ เช่น ตอนราคากองทุนเปลี่ยน ทุกครั้งที่อัปเดตจะถูกเก็บไว้ใช้วาดกราฟความมั่งคั่งสุทธิ'
        : 'All of it, in baht, as it is worth now. Update it now and then (for example when the fund price changes). Each update is kept for the net worth chart.',
    rows: [{ type: 'field', id: 'aval', big: true, kbd: 'decimal', value: af.value, placeholder: '0.00' }] });
  secs.push({ footer: th ? 'มูลค่าจะขึ้นเป็น ฿**** ทุกเครื่องที่ล็อกอิน แตะเพื่อดู' : 'Its value shows as ฿**** on every device you sign in on. Tap it to see.',
    rows: [{ type: 'switch', id: 'ahid', title: th ? 'ซ่อนมูลค่า' : 'Hide the value', on: !!af.hid }] });
  secs.push({ header: { title: 'Name' }, rows: [{ type: 'field', id: 'aname', left: true, kbd: 'text', value: af.name, placeholder: stock ? (cleanSym(af.sym) || 'e.g. NVIDIA') : fund && fc ? fc : 'e.g. Gold 2 baht, SSF fund' }] });
  if (a) {
    const hs = assetHist(a).slice(-6).reverse();
    if (hs.length) secs.push({ header: { title: 'Updates' }, rows: hs.map(x => ({ type: 'row', title: F_FULL.format(parseYmd(x.d)), value: baht(x.v) })) });
    secs.push({ rows: [{ type: 'button', id: 'adel', title: 'Delete this asset', style: 'danger' }] });
  }
  return { page: 'form-asset-' + formSession, colors: formColors('trv'), nonce: screenNonce, sections: secs };
}
const afComplete = () => {
  if (!af) return false;
  const d = afDraft(), named = af.name.trim().length > 0 || (af.kind === 'stock' && !!d.sym) || (af.kind === 'fund' && !!d.fc);
  if (af.kind === 'stock') return !!(d.sym && d.qty > 0 && afAuto());   // a daily price, or a price per share typed in
  if (af.kind === 'fund' && d.fc) return !!(d.qty > 0 && afAuto());     // the NAV, or one typed in
  return named && (!!afAuto() || (String(af.value).trim() !== '' && parseAmount(af.value) >= 0));
};
function afAction(kind, v) {
  const o = (v && typeof v === 'object') ? v : {};
  if (kind === 'field') {
    if (o.id === 'aname') af.name = String(o.v); else if (o.id === 'aval') af.value = numOnly(String(o.v));
    else if (o.id === 'asym') af.sym = cleanSym(o.v); else if (o.id === 'aqty') af.qty = numOnly(String(o.v));
    else if (o.id === 'afc') { const had = !!cleanFund(af.fc); af.fc = cleanFund(o.v); if (had !== !!af.fc) formSession++; }
    else if (o.id === 'amp') af.mp = numOnly(String(o.v));
  }
  else if (kind === 'chip' && o.id === 'akind') { af.kind = String(o.v); if (pricedKind(af.kind)) pricesFetch(); formSession++; }
  else if (kind === 'chip' && o.id === 'amkt') { af.mkt = o.v === 'th' ? 'th' : 'us'; formSession++; }
  else if (kind === 'chip' && o.id === 'agt') { af.gt = o.v === 'orn' ? 'orn' : 'bar'; formSession++; }
  else if (kind === 'chip' && o.id === 'agu') { af.gu = goldUnit(String(o.v)); formSession++; }
  else if (kind === 'button' && v === 'adel') deleteAsset();
  else if (kind === 'toggle' && o.id === 'ahid') af.hid = !!o.on;
}
async function deleteAsset() {
  const f = af; if (!f || !f.id) return;
  const r = await askAlert('Delete this asset?', 'It leaves your net worth, and its past values too.', [{ id: 'del', title: 'Delete', style: 'destructive' }, { id: 'no', title: 'Cancel', style: 'cancel' }]);
  if (r !== 'del' || af !== f) return;
  saveAssets(assetsList().filter(x => x.id !== f.id)); af = null; render(); toast('Deleted'); sync();
}
function assetSheetAction() {
  if (!afComplete()) { af = null; pushChrome(); return; }
  const d = afDraft(), av = afAuto(), today = todayStr(), old = af.id ? assetsList().find(x => x.id === af.id) : null;
  const v = av ? av.v : parseAmount(af.value);
  let hist = old ? assetHist(old) : [];
  if (!old || assetVal(old, today) !== v) hist = hist.filter(x => x.d !== today).concat([{ d: today, v }]);   // one value a day; the last one wins
  const a = Object.assign({ id: af.id || uid(), name: af.name.trim() || d.sym || d.fc, kind: af.kind, hist }, af.hid ? { hid: 1 } : {});
  if (af.kind === 'stock') Object.assign(a, { sym: d.sym, qty: d.qty }, !pxHas(d.sym) && d.mp > 0 ? { mp: d.mp, md: d.md } : {});
  if (af.kind === 'gold' && d.qty > 0) Object.assign(a, { qty: d.qty, gt: d.gt }, d.gu !== 'baht' ? { gu: d.gu } : {});
  if (af.kind === 'fund' && d.fc && d.qty > 0) Object.assign(a, { fc: d.fc, qty: d.qty }, !pxFund(d.fc) && d.mp > 0 ? { mp: d.mp, md: d.md } : {});
  if (a.sym && (!old || old.sym !== a.sym)) registerSym(a.sym);
  if (a.fc && (!old || old.fc !== a.fc)) registerSym(a.fc, 'fnds');
  saveAssets(old ? assetsList().map(x => x.id === a.id ? a : x) : assetsList().concat([a]));
  af = null; render(); toast('Saved'); sync();
}
function assetsSection() {
  const list = assetsList(), today = todayStr(), th = curLang() === 'th';
  if (list.some(isAutoAsset)) pricesFetch();
  return { kind: 'assets', header: { title: 'Other assets', action: { id: 'addasset', title: '+ Add' } },
    rows: list.length ? list.map(a => { const hs = assetHist(a), last = hs[hs.length - 1];
      const what = a.kind === 'stock' && a.sym ? a.sym.replace(/\.BK$/, '') + ' · ' + a.qty + (th ? ' หุ้น' : ' shares') : a.kind === 'fund' && a.fc ? a.fc + ' · ' + a.qty + (th ? ' หน่วย' : ' units') : a.kind === 'gold' && a.qty ? a.qty + goldUnitTxt(a.gu, th) + ' · ' + T(a.gt === 'orn' ? 'Gold jewellery' : 'Gold bar') : T(assetKind(a.kind));
      return { type: 'row', id: 'as:' + a.id, tap: true, title: a.name, sub: what + (last ? ' · ' + (isAutoAsset(a) ? (th ? 'ราคา ' : 'Price ') : 'Updated ') + F_DM.format(parseYmd(last.d)) : ''), value: a.hid ? HB : baht(assetVal(a, today)) }; })
      : [{ type: 'empty', text: 'Gold, funds, stocks, a car… add them to see your whole net worth', mascot: 'smile' }] };
}

/* Net worth = accounts & cash + other assets + what friends owe you - what you owe friends - credit card balances.
   Only income and expenses change it (lending, paying back, transfers and card payments just move money around),
   so last month's figure is today's minus everything earned/spent since the month ended. */
function netWorthData() {
  const cash = r2(balances().reduce((s, r) => s + r.bal, 0));
  let owedToMe = 0, iOwe = 0;
  peopleStat().forEach(p => { if (p.bal > 0) owedToMe += p.bal; else iOwe += -p.bal; });
  owedToMe = r2(owedToMe); iOwe = r2(iOwe);
  const cards = r2(cardsList().reduce((s, c) => s + Math.max(0, cardUsed(c, false)), 0));
  const assets = assetsAt(todayStr());
  const nw = r2(cash + assets + owedToMe - iOwe - cards);
  const now = new Date(), prevEnd = ymd(new Date(now.getFullYear(), now.getMonth(), 0));
  let change = assets - assetsAt(prevEnd);
  tx.forEach(t => { if (t.date > prevEnd) { if (t.type === 'income') change += t.amount; else if (t.type === 'expense') change -= t.amount; } });
  return { cash, assets, owedToMe, iOwe, cards, nw, change: r2(change) };
}
/* net worth at the end of each of the last n months: today's figure minus all income − expenses dated after that month's end */
function netWorthHistory(n) {
  const nw = netWorthData().nw, now = new Date(), aNow = assetsAt(todayStr());
  return Array.from({ length: n }, (_, k) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (n - 1) + k, 1), cur = k === n - 1;
    const end = ymd(new Date(d.getFullYear(), d.getMonth() + 1, 0));
    let after = 0;
    if (!cur) tx.forEach(t => { if (t.date > end) { if (t.type === 'income') after += t.amount; else if (t.type === 'expense') after -= t.amount; } });
    const a = cur ? aNow : assetsAt(end);
    return { d, cur, a, v: r2(nw - after - (aNow - a)) };
  });
}
function netWorthSection() {
  const d = netWorthData(), th = curLang() === 'th', hz = hideTot(), baht = n => hz ? HB : bahtOf(n);
  const rows = [{ type: 'row', title: 'Accounts & cash', value: baht(d.cash), vk: d.cash < 0 ? 'neg' : '' }];
  if (d.assets) rows.push({ type: 'row', title: 'Other assets', value: baht(d.assets) });
  if (d.owedToMe) rows.push({ type: 'row', title: th ? 'เพื่อนค้างคุณ' : 'Friends owe you', value: baht(d.owedToMe) });
  if (d.iOwe) rows.push({ type: 'row', title: th ? 'คุณค้างเพื่อน' : 'You owe friends', value: baht(-d.iOwe), vk: 'neg' });
  if (d.cards) rows.push({ type: 'row', title: th ? 'ยอดค้างบัตรเครดิต' : 'Credit card balances', value: baht(-d.cards), vk: 'neg' });
  const ch = d.change === 0 ? '' : (th ? 'เดือนนี้ ' : 'This month ') + (d.change > 0 ? '+' : '') + baht(d.change);
  rows.push({ type: 'row', title: th ? 'ความมั่งคั่งสุทธิ' : 'Net worth', sub: ch, value: baht(d.nw), vk: d.nw < 0 ? 'neg' : '' });
  if (tx.length && !hz) {
    const hs = netWorthHistory(6), full = m => F_M.format(m.d) + ' ' + m.d.getFullYear();
    // one bar a month: other assets stacked on the rest above the zero line; whatever is below zero (card balances, what you owe) hangs under it,
    // and a tick marks the net worth itself
    const neg = hs.some(m => m.v - (d.assets ? m.a : 0) < 0);
    rows.push({ type: 'chart', stack: true, signed: true, legend: d.assets ? (th ? 'เงินและอื่นๆ' : 'Money & the rest') : (th ? 'ความมั่งคั่งสุทธิ' : 'Net worth'),
      legend2: d.assets ? (th ? 'ทรัพย์สินอื่น' : 'Other assets') : '', legendNeg: neg ? (th ? 'ติดลบ' : 'Below zero') : '', legendNet: neg && d.assets ? (th ? 'ยอดสุทธิ' : 'Net worth') : '',
      buckets: hs.map(m => { const a = d.assets ? Math.max(0, m.a) : 0;
        return { l: F_M.format(m.d), e: 0, i: IOSN ? Math.max(0, r2(m.v - a)) : r2(m.v - a), a, v: m.v, cur: m.cur,   // the older iPhone build draws bars from zero only
          tip: `${full(m)} · ${th ? 'ความมั่งคั่งสุทธิ ' : 'Net worth '}${baht(m.v)}` + (d.assets ? ` · ${th ? 'ทรัพย์สินอื่น ' : 'Other assets '}${baht(m.a)}` : '') }; }) });
  }
  return { kind: 'nw', header: { title: th ? 'ความมั่งคั่งสุทธิ' : 'Net worth' },
    footer: th ? 'ความมั่งคั่งสุทธิ = เงินในบัญชีและเงินสด + ทรัพย์สินอื่น + เงินที่เพื่อนค้างคุณ − เงินที่คุณค้างเพื่อน − ยอดค้างบัตรเครดิต ส่วนเดือนก่อนๆ คำนวณย้อนจากตอนนี้ด้วยรายรับและรายจ่ายของคุณ'
      : 'Net worth = accounts & cash + other assets + what friends owe you − what you owe friends − credit card balances. Past months are worked back from today’s figure using your income and expenses.', rows };
}
function sevenDaySpend() {
  const th = curLang() === 'th', days = [], sums = [];
  for (let i = 6; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); days.push(ymd(d)); sums.push(0); }
  tx.forEach(t => { if (t.type !== 'expense') return; const k = days.indexOf(t.date); if (k >= 0) sums[k] += Number(t.amount) || 0; });
  const total = Math.round(sums.reduce((a, b) => a + b, 0) * 100) / 100;
  return { type: 'spark', title: th ? 'ใช้จ่าย 7 วัน' : 'Spent, 7 days', value: baht(total), bars: sums.map(v => Math.round(v * 100) / 100), hi: sums.indexOf(Math.max(...sums)), labels: days.map(k => String(parseYmd(k).getDate())) };
}
/* ================= Home (iPhone app): the same dashboard as the web's Home, drawn natively from these rows ================= */
function homeModel(colors) {
  const th = curLang() === 'th', today = todayStr(), B = v => baht(Math.round(v));
  const ymdOf = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const short = v => v >= 10000 ? '฿' + Math.round(v / 1000) + 'k' : B(v);
  const byDay = {};
  tx.forEach(t => { if (t.type === 'expense') byDay[t.date] = (byDay[t.date] || 0) + (Number(t.amount) || 0); });
  const now = new Date(); now.setHours(0, 0, 0, 0);
  const dim = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const budget = budgets().total, weekStart = Number(cfg.weekStart) === 0 ? 0 : 1;
  const monthSpent = Object.keys(byDay).filter(k => k.slice(0, 7) === today.slice(0, 7)).reduce((a, k) => a + byDay[k], 0);
  let ref = budget > 0 ? budget / dim : 0;      // a normal day: the budget per day, or else the average spending day of the last 30 days
  if (!ref) { let sum = 0, n = 0; for (let i = 1; i <= 30; i++) { const d = new Date(now); d.setDate(d.getDate() - i); const v = byDay[ymdOf(d)]; if (v) { sum += v; n++; } } ref = n ? sum / n : 0; }
  const start = new Date(now); start.setDate(now.getDate() - ((now.getDay() - weekStart + 7) % 7));
  const wdF = new Intl.DateTimeFormat(th ? 'th-TH' : 'en-GB', { weekday: 'short' });
  const days = []; let weekSpent = 0;
  for (let i = 0; i < 7; i++) {
    const d = new Date(start); d.setDate(start.getDate() + i);
    const k = ymdOf(d), v = byDay[k] || 0, fut = k > today;
    if (!fut) weekSpent += v;
    days.push({ wd: wdF.format(d), v: fut ? '—' : short(v), n: v, fut, today: k === today,
      mood: fut ? '' : (!ref || v <= ref) ? 'good' : v <= ref * 1.5 ? 'ok' : 'over' });
  }
  const weekBudget = budget > 0 ? budget * 7 / dim : 0;
  const bars = list => { const mx = Math.max(1, ...list.map(x => x.n)); return list.map(x => ({ h: Math.round(x.n / mx * 100) / 100, f: !!x.fut })); };
  const mdays = []; for (let i = 1; i <= dim; i++) { const k = today.slice(0, 8) + String(i).padStart(2, '0'); mdays.push({ n: byDay[k] || 0, fut: k > today }); }
  const hr = new Date().getHours();
  const hi = th ? (hr < 12 ? 'อรุณสวัสดิ์' : hr < 18 ? 'สวัสดีตอนบ่าย' : 'สวัสดีตอนเย็น') : (hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening');
  const first = String(profileName() || '').trim().split(/\s+/)[0];
  const bal = topBalances(), total = bal.reduce((a, r) => a + (Number(r.bal) || 0), 0);
  const nx = dueList().filter(x => !x.card)[0], nd = nx ? nx.days : 0;
  const dueTxt = n => n < 0 ? (th ? 'เลยกำหนด' : 'Overdue') : n === 0 ? (th ? 'ครบกำหนดวันนี้' : 'Due today') : n === 1 ? (th ? 'พรุ่งนี้' : 'Due tomorrow') : (th ? 'อีก ' + n + ' วัน' : 'Due in ' + n + ' days');
  const mp = maps();
  const todays = tx.filter(t => t.date === today).concat(debtMoves().filter(t => t.date === today)).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  return { page: 'home', colors, sections: [
    { rows: [{ type: 'greet', title: hi + (first ? ' ' + first : '') + '!' }] },
    { rows: [{ type: 'week', label: th ? 'สัปดาห์นี้' : 'This week', days: days.map(x => ({ wd: x.wd, v: x.v, mood: x.mood, today: x.today, fut: x.fut })) }] },
    { rows: [{ type: 'hero', id: 'h:bal', tap: true, mas: total < 0 ? 'worried' : 'sparkle', small: 'Total balance', big: hideTot() ? HB : B(total), neg: total < 0,
      sub: th ? bal.length + ' บัญชี' : bal.length + (bal.length === 1 ? ' place' : ' places') }] },
    { rows: [{ type: 'spend', id: 'h:sum', pages: [
      { k: weekBudget ? (th ? 'งบเหลือสัปดาห์นี้' : 'Budget left this week') : (th ? 'ใช้ไปสัปดาห์นี้' : 'Spent this week'), v: B(weekBudget ? weekBudget - weekSpent : weekSpent), neg: weekBudget > 0 && weekSpent > weekBudget, bars: bars(days) },
      { k: budget > 0 ? (th ? 'งบเหลือเดือนนี้' : 'Budget left this month') : (th ? 'ใช้ไปเดือนนี้' : 'Spent this month'), v: B(budget > 0 ? budget - monthSpent : monthSpent), neg: budget > 0 && monthSpent > budget, bars: bars(mdays) }] }] },
    { rows: [nx ? { type: 'row', id: 'h:subs', tap: true, icon: 'sf:calendar@3', title: nx.name, sub: dueTxt(nd), value: B(nx.amt), caption: '', ck: nd < 0 ? 'over' : (nd <= 3 ? 'soon' : '') }
      : { type: 'row', id: 'h:subs', tap: true, icon: 'sf:calendar@3', title: th ? 'ยังไม่มีบิลใกล้ครบกำหนด' : 'Nothing due soon', sub: 'Bills', value: '—' }] },
    { rows: [{ type: 'quick', items: [
      { id: 'h:add', icon: 'plus', title: 'Add', y: true },
      { id: 'h:transfer', icon: 'arrow.left.arrow.right', title: 'Transfer' },
      { id: 'h:qr', icon: 'qrcode', title: th ? 'รับเงิน' : 'Receive' },
      { id: 'h:split', icon: 'person.2', title: 'Split bill' }] }] },
    { header: { title: 'Today', action: { id: 'h:recent', title: th ? 'ดูทั้งหมด' : 'See all' } },
      rows: todays.length ? todays.slice(0, 6).map(t => txRow(t, mp))
        : [{ type: 'empty', text: th ? 'วันนี้ยังไม่มีรายการ แตะ Add เพื่อเริ่ม' : 'Nothing yet today. Tap Add to start.' }] }
  ] };
}
function homeAction(kind, v) {
  v = String(v);
  if (kind === 'row') {
    if (v === 'h:bal') { ui.sumView = 'balance'; showPage('summary'); }
    else if (v === 'h:sum') { ui.sumView = 'summary'; showPage('summary'); }
    else if (v === 'h:subs') showPage('subs');
    else if (String(v).indexOf('dm:') === 0) dmTap(v);
    else if (txById(v)) openTxPage(v);
  } else if (kind === 'button') {
    if (v === 'h:add') showPage('entry');
    else if (v === 'h:transfer') { showPage('entry'); entryAction('mode', 'transfer'); }
    else if (v === 'h:split') showPage('debts');
  } else if (kind === 'action') { if (v === 'h:recent') showPage('recent'); }
  else if (kind === 'delete' && txById(v)) removeTx(v);
  pushChrome();
}
function balanceSections() {
  const list = balances();
  const total = Math.round(list.reduce((s, r) => s + r.bal, 0) * 100) / 100;
  const spark = window.WEBUI ? sevenDaySpend() : null;   // web only: the iPhone app ignores it
  const nTop = list.filter(r => !parentOf(r.key)).length;   // sub-accounts count with their account
  return [
    { rows: [{ type: 'hero', mas: total < 0 ? 'worried' : 'smile', small: 'Total balance', big: hideTot() ? HB : baht(total), neg: total < 0, sub: nTop > 1 ? 'Across ' + nTop + ' places' : '' }] },
    ...(spark ? [{ rows: [spark] }] : []),
    { header: { title: 'Accounts & cash' }, footer: 'Balance = starting balance + income − expenses, adjusted for money you lend, borrow and get back. Set starting balances in Settings.',
      rows: list.filter(r => !parentOf(r.key)).map(r => { const n = subsOf(r.key).length, bal = acctTotal(list, r.key);
        return { type: 'row', id: r.key, tap: true, logo: logoOf(r.name), title: r.name, sub: n ? (curLang() === 'th' ? n + ' บัญชีย่อย' : n + (n === 1 ? ' sub-account' : ' sub-accounts')) : (r.editable || r.open) ? '' : 'Not in your account list',
          value: acctHid(r.key) ? HB : baht(bal), vk: bal < 0 && !acctHid(r.key) ? 'neg' : '' }; }) },
    assetsSection(),
    netWorthSection()
  ];
}

/* ================= first-run setup (iPhone app, new accounts only) =================
   Shown once, right after "Create account". Every page can be skipped, and "Skip all" leaves at once. People who sign in to an existing
   account never see it. It is drawn with the same screen-model rows as the other native pages. */
const SETUP_STEPS = () => IOS ? ['acc', 'open', 'pp', 'notif', 'face', 'done'] : ['acc', 'open', 'pp', 'done'];   // the web has no reminders or Face ID
const SETUP_BANKS = ['KBank', 'SCB', 'Krungthai', 'Bangkok Bank', 'Krungsri', 'ttb', 'UOB', 'CIMB Thai', 'KKP', 'LH Bank', 'ICBC Thai', 'GSB', 'BAAC', 'GHB', 'iBank', 'MAKE', 'Kept', 'Dime!', 'TrueMoney'];   // English names in both languages; new accounts only (the first-run setup)
// logo files shipped with the app (bank-*.png next to index.html); a new account that picks one of these gets it as that account's logo
const BANK_LOGO = { 'KBank': 'bank-kbank.png', 'SCB': 'bank-scb.png', 'Krungthai': 'bank-ktb.png', 'Bangkok Bank': 'bank-bbl.png', 'Krungsri': 'bank-krungsri.png', 'ttb': 'bank-ttb.png', 'UOB': 'bank-uob.png',
  'CIMB Thai': 'bank-cimb.png', 'KKP': 'bank-kkp.png', 'LH Bank': 'bank-lhb.png', 'ICBC Thai': 'bank-icbc.png', 'GSB': 'bank-gsb.png', 'BAAC': 'bank-baac.png', 'GHB': 'bank-ghb.png', 'iBank': 'bank-ibank.png',
  'MAKE': 'bank-make.png', 'Kept': 'bank-kept.png', 'Dime!': 'bank-dime.png', 'TrueMoney': 'bank-truemoney.png' };
// other names people give their accounts (letters and digits only, lower case) → the bank in BANK_LOGO
const BANK_ALIAS = { 'KBank': ['kbank', 'kplus', 'kasikorn', 'kasikornbank', 'กสิกร', 'กสิกรไทย', 'ธนาคารกสิกรไทย'], 'SCB': ['scb', 'scbeasy', 'ไทยพาณิชย์', 'ธนาคารไทยพาณิชย์'],
  'Krungthai': ['krungthai', 'ktb', 'krungthainext', 'กรุงไทย', 'ธนาคารกรุงไทย'], 'Bangkok Bank': ['bangkokbank', 'bbl', 'bualuang', 'กรุงเทพ', 'ธนาคารกรุงเทพ'],
  'Krungsri': ['krungsri', 'bay', 'กรุงศรี', 'กรุงศรีอยุธยา', 'ธนาคารกรุงศรีอยุธยา'], 'ttb': ['ttb', 'ttbtouch', 'ทหารไทยธนชาต', 'ทีทีบี'], 'UOB': ['uob', 'uobtmrw', 'tmrw'],
  'CIMB Thai': ['cimb', 'cimbthai'], 'KKP': ['kkp', 'เกียรตินาคินภัทร'], 'LH Bank': ['lhbank', 'lhb', 'lhbyou'], 'ICBC Thai': ['icbc', 'icbcthai'], 'GSB': ['gsb', 'mymo', 'ออมสิน', 'ธนาคารออมสิน'],
  'BAAC': ['baac', 'ธกส'], 'GHB': ['ghb', 'ghballgen', 'ธอส', 'อาคารสงเคราะห์'], 'iBank': ['ibank', 'ธนาคารอิสลาม'], 'MAKE': ['make', 'makebykbank'], 'Kept': ['kept', 'keptbykrungsri'],
  'Dime!': ['dime'], 'TrueMoney': ['truemoney', 'truewallet', 'ทรูมันนี่'] };
const bankKey = n => String(n || '').toLowerCase().replace(/[^a-z0-9\u0E00-\u0E7F]/g, '');
function bankLogoFor(name) {   // only a clear match: the whole name is the bank (or its app) — "Savings" or "Krungthai card" get nothing
  const k = bankKey(name); if (!k) return '';
  for (const b of Object.keys(BANK_ALIAS)) if (bankKey(b) === k || BANK_ALIAS[b].some(a => bankKey(a) === k)) return BANK_LOGO[b];
  return '';
}
// once per account: accounts that already have a bank's name get its logo (never over a logo the user chose; they can remove it in the account's page)
function autoBankLogos() {
  if (settings.logosAuto) return false;
  const lg = Object.assign({}, settings.logos || {});
  accountNames().forEach(n => { if (!lg[n]) { const f = bankLogoFor(n); if (f) lg[n] = f; } });
  settings = Object.assign({}, settings, { logos: lg, logosAuto: true });
  pushSettings();
  return true;
}
const setupActive = () => !!(setup && fbUser && !authGate());
const setupSave = () => LS.set('setupState', setup);
function setupStart() {
  if (settings.setupDone) return;
  setup = { i: 0, acc: [], open: {}, custom: '', pp: '' };
  setupSave();
  if (typeof pushChrome === 'function') pushChrome();
}
function setupFinish() {
  setup = null; LS.set('setupState', null);
  setTimeout(missionStart, 0);   // a new account: Lemon's missions on Home
  settings = Object.assign({}, settings, { setupDone: true });   // saved in the account, so another device does not ask again
  saveSettingsLocal();
  queue = queue.filter(o => o.op !== 'saveSettings');
  queue.push({ op: 'saveSettings', settings });
  saveQueue();
  sync();
  ui.account = accountNames()[0] || ui.account;
  showPage(IOSN ? 'home' : 'entry');
  render();
}
function setupApplyAccounts() {
  if (!setup.acc.length) return;   // skipped: the two sample accounts stay
  const lg = Object.assign({}, settings.logos || {}); setup.acc.forEach(n => { if (BANK_LOGO[n]) lg[n] = BANK_LOGO[n]; });
  settings = Object.assign({}, settings, { accounts: setup.acc.slice(), logos: lg });
  saveSettingsLocal();
  queue = queue.filter(o => o.op !== 'saveSettings');
  queue.push({ op: 'saveSettings', settings });
  saveQueue();
  ui.account = setup.acc[0];
  draft = cloneLists(settings);
}
function setupApplyOpening() {
  const op = {};
  Object.keys(setup.open).forEach(k => { const v = parseAmount(setup.open[k]); if (v) op[k] = v; });
  if (!Object.keys(op).length) return;
  settings = Object.assign({}, settings, { opening: Object.assign({}, openingMap(), op) });
  saveSettingsLocal();
  queue = queue.filter(o => o.op !== 'saveSettings');
  queue.push({ op: 'saveSettings', settings });
  saveQueue();
}
function setupNext() {
  const st = SETUP_STEPS()[setup.i];
  if (st === 'acc') setupApplyAccounts();
  else if (st === 'open') setupApplyOpening();
  else if (st === 'pp' && setup.pp) setProfile({ pp: setup.pp });
  setup.i = Math.min(setup.i + 1, SETUP_STEPS().length - 1);
  setupSave();
  screenNonce++;
  window.scrollTo(0, 0);
}
function setupAction(kind, v, o) {
  const st = SETUP_STEPS()[setup.i], id = String(o.id || v);
  if (kind === 'seg' && o.id === 'lang') { cfg.lang = o.v; saveCfg(); document.documentElement.lang = curLang(); screenNonce++; }
  else if (kind === 'chip' && o.id === 'sacc') {
    const n = String(o.v), k = setup.acc.indexOf(n);
    if (k >= 0) setup.acc.splice(k, 1); else setup.acc.push(n);
    setupSave();
  }
  else if (kind === 'commit' && o.id === 'scustom') {
    const n = String(o.v || '').trim();
    if (n && !setup.acc.includes(n)) setup.acc.push(n);
    setupSave(); screenNonce++;
  }
  else if (kind === 'toggle' && o.id === 'setup:notif') setNotify(!!o.on).then(refreshScreen);
  else if (kind === 'toggle' && o.id === 'setup:face') setFace(!!o.on).then(refreshScreen);
  else if (kind === 'field') {
    if (id === 'scustom') setup.custom = String(o.v);
    else if (id === 'spp') setup.pp = String(o.v).replace(/\D/g, '').slice(0, 15);
    else if (id.startsWith('sopen:')) setup.open[id.slice(6)] = numOnly(String(o.v));
    setupSave();
  }
  else if (kind === 'button') {
    if (id === 'setup:next' || id === 'setup:skip') {
      if (id === 'setup:skip') { if (st === 'acc') setup.acc = []; else if (st === 'open') setup.open = {}; else if (st === 'pp') setup.pp = ''; }
      setupNext();
    }
    else if (id === 'setup:skipall' || id === 'setup:finish') setupFinish();
    else if (id === 'setup:addcustom') {
      const n = setup.custom.trim();
      if (n && !setup.acc.includes(n)) setup.acc.push(n);
      setup.custom = ''; screenNonce++; setupSave();
    }
    else if (id === 'setup:notif') setNotify(true).then(refreshScreen);
    else if (id === 'setup:face') setFace(true).then(refreshScreen);
  }
}
function setupModel(colors) {
  const th = curLang() === 'th', S = (en, t) => th ? t : en;
  const st = SETUP_STEPS()[setup.i], last = st === 'done';
  const secs = [];
  let title = '', sub = '', mood = 'smile', nextTitle = S('Continue', 'ต่อไป');
  if (st === 'acc') {
    title = S('Where’s your money?', 'เงินของคุณอยู่ที่ไหน'); mood = 'smile';
    sub = S('Pick the banks and wallets you use. Cash is already included.', 'เลือกธนาคารหรือกระเป๋าเงินที่คุณใช้ เงินสดมีให้แล้ว');
    const base = SETUP_BANKS;
    const items = base.concat(setup.acc.filter(a => !base.includes(a))).map(v => ({ v, n: v, logo: BANK_LOGO[v] || '' }));
    secs.push({ rows: [{ type: 'chips', id: 'sacc', sels: setup.acc, items }] });
    secs.push({ footer: S('Type a name and press Done to add it. Skip to start with two sample accounts.', 'พิมพ์ชื่อแล้วกดเสร็จสิ้นเพื่อเพิ่ม ถ้าข้าม จะมีบัญชีตัวอย่างให้สองบัญชี'),
      rows: [{ type: 'field', id: 'scustom', commit: true, title: '', placeholder: S('Add another, e.g. Savings', 'เพิ่มชื่ออื่น เช่น ออมทรัพย์'), value: '' }] });
  } else if (st === 'open') {
    title = S('How much is in each?', 'ตอนนี้มีเงินเท่าไหร่'); mood = 'wonder';
    sub = S('Check your banking app. It doesn’t have to be exact — you can change it later.', 'ดูยอดจากแอปธนาคารได้เลย ไม่ต้องเป๊ะ แก้ทีหลังได้');
    const names = (setup.acc.length ? setup.acc : accountNames()).concat([CASH_KEY]);
    const label = k => k === CASH_KEY ? S('Cash', 'เงินสด') : k;
    const total = names.reduce((a, k) => a + (parseAmount(setup.open[k]) || 0), 0);
    secs.push({ rows: names.map(k => ({ type: 'field', id: 'sopen:' + k, lazy: true, title: label(k), kbd: 'decimal', placeholder: '0', value: String(setup.open[k] || '') })) });
    secs.push({ rows: [{ type: 'row', title: S('Total', 'รวมทั้งหมด'), value: baht(total), bold: true }] });
  } else if (st === 'pp') {
    title = S('Get paid by QR', 'รับเงินผ่าน QR'); mood = 'coins';
    sub = S('Add your PromptPay number and the app makes a QR code for friends to pay you.', 'ใส่เบอร์พร้อมเพย์ แอปจะสร้าง QR ให้เพื่อนสแกนโอนเงินหาคุณ');
    secs.push({ footer: S('Phone number (10 digits) or national ID (13 digits).', 'เบอร์โทร (10 หลัก) หรือเลขบัตรประชาชน (13 หลัก)'), rows: [{ type: 'field', id: 'spp', lazy: true, title: 'PromptPay', kbd: 'number', placeholder: '08x-xxx-xxxx', value: setup.pp }] });
  } else if (st === 'notif') {
    title = S('Never miss a bill', 'ไม่พลาดวันจ่ายบิล'); mood = 'sparkle';
    sub = S('A heads-up before bills and subscriptions are due. Notifications never show amounts.', 'เตือนก่อนถึงกำหนดจ่ายบิลและค่าสมาชิก ข้อความแจ้งเตือนไม่แสดงจำนวนเงิน');
    secs.push({ footer: S('iPhone will ask for permission.', 'iPhone จะถามขออนุญาตก่อน'), rows: [{ type: 'switch', id: 'setup:notif', title: S('Bill reminders', 'เตือนก่อนครบกำหนด'), on: !!cfg.notify }] });
  } else if (st === 'face') {
    title = S('Keep it private', 'เก็บเป็นความลับ'); mood = 'cool';
    sub = S('Ask for Face ID before showing Balance and Summary.', 'ขอ Face ID ก่อนเปิดหน้ายอดเงินและสรุป');
    secs.push({ footer: S('It turns on only after one successful scan.', 'จะเปิดให้หลังสแกนผ่านหนึ่งครั้ง'), rows: [{ type: 'switch', id: 'setup:face', title: S('Face ID lock', 'ล็อกด้วย Face ID'), on: !!cfg.faceLock }] });
  } else {
    title = S('You’re all set!', 'พร้อมแล้ว!'); mood = 'love'; nextTitle = S('Start using Lemoney', 'เริ่มใช้งาน');
    sub = S('You can change any of this later in Settings.', 'แก้ทุกอย่างได้ภายหลังในตั้งค่า');
    const on = S('On', 'เปิด'), off = S('Off', 'ปิด');
    const opTot = Object.values(openingMap()).reduce((a, v) => a + (Number(v) || 0), 0);
    const pp = settings.profile && settings.profile.pp;
    secs.push({ rows: [
      { type: 'row', title: S('Accounts', 'บัญชี'), value: String(accountNames().length + 1), vk: 'muted' },
      { type: 'row', title: S('Starting balance', 'ยอดเริ่มต้น'), value: opTot ? baht(opTot) : '—', vk: 'muted' },
      { type: 'row', title: 'PromptPay', value: pp ? '•••' + String(pp).slice(-4) : '—', vk: 'muted' }
    ].concat(IOS ? [
      { type: 'row', title: S('Reminders', 'แจ้งเตือน'), value: cfg.notify ? on : off, vk: 'muted' },
      { type: 'row', title: 'Face ID', value: cfg.faceLock ? on : off, vk: 'muted' }] : []) });
  }
  return { title, sub, mood, i: setup.i, n: SETUP_STEPS().length, next: nextTitle, nextId: last ? 'setup:finish' : 'setup:next',
    skip: last ? '' : S('Skip', 'ข้าม'), skipAll: '',
    screen: { page: 'setup', colors, nonce: screenNonce, sections: secs } };
}
function screenModel() {
  const colors = entryColors();
  if (ui.page === 'home') return homeModel(colors);
  if (ui.page === 'import') return meowModel(colors);
  if (ui.page === 'balance') return { page: 'balance', colors, sections: balanceSections() };
  if (ui.page === 'debts') return debtsModel(colors);
  if (ui.page === 'person') return personModel(colors);
  if (ui.page === 'acct') return acctModel(colors);
  if (ui.page === 'profile') return profileModel(colors);
  if (ui.page === 'goal') return goalPageModel(colors);
  if (FR_PAGES[ui.page]) return friendsScreen(colors);
  if (ui.page === 'txn') return txPageModel(colors);
  if (ui.page === 'subs') {
    const all = sortedSubs(), tab = ui.billTab;
    const cards = cardsList().map(c => ({ c, st: cardStatus(c) }));
    const list = tab === 'all' ? all : all.filter(x => subKind(x) === tab);
    const eom = ymd(new Date(todayDate().getFullYear(), todayDate().getMonth() + 1, 0));
    const dueNow = list.filter(x => x.next <= eom && !onCard(x));   // an installment on a card is paid in that card's bill, so it is counted there
    const cardDue = (tab === 'all') ? cards.filter(k => k.st.billed > 0 && k.st.due && ymd(k.st.due) <= eom) : [];
    const total = tab === 'card' ? cards.reduce((a, k) => a + Math.max(k.st.used, 0), 0) : tab === 'income' ? dueNow.reduce((a, x) => a + curAmt(x), 0)
      : dueNow.filter(x => !isInc(x)).reduce((a, x) => a + curAmt(x), 0) + cardDue.reduce((a, k) => a + k.st.billed, 0);   // income is money in, so it is not part of what is due
    const cnt = k => dueNow.filter(x => subKind(x) === k).length;
    const parts = [];
    if (tab === 'card') {
      const lim = cards.reduce((a, k) => a + k.st.limit, 0);
      if (cards.length) parts.push(cards.length + (cards.length === 1 ? ' card' : ' cards') + ' · ' + baht(Math.round((lim - total) * 100) / 100) + ' available');
    } else {
      if (cnt('bill')) parts.push(cnt('bill') + (cnt('bill') === 1 ? ' bill' : ' bills'));
      if (cnt('sub')) parts.push(cnt('sub') + (cnt('sub') === 1 ? ' subscription' : ' subscriptions'));
      if (cnt('card')) parts.push(cnt('card') + (cnt('card') === 1 ? ' installment' : ' installments'));
      if (cnt('income')) parts.push(cnt('income') + (cnt('income') === 1 ? ' income' : ' incomes'));
      if (cardDue.length) parts.push(cardDue.length + (cardDue.length === 1 ? ' card statement' : ' card statements'));
    }
    const small = tab === 'bill' ? 'Bills due this month' : tab === 'sub' ? 'Subscriptions due this month' : tab === 'card' ? 'Owed on credit cards' : tab === 'income' ? 'Income expected this month' : 'Due this month';
    const label = x => { const k = subKind(x); if (k === 'income') return 'Income · ' + (x.cycle === 'year' ? 'Yearly' : 'Monthly'); return k === 'card' ? 'Installment · ' + x.plan.length + ' left' : (k === 'bill' ? 'Bill · ' : 'Subscription · ') + (x.cycle === 'year' ? 'Yearly' : 'Monthly'); };
    const planRow = x => { const d = daysUntil(x.next);
      if (onCard(x)) return { type: 'row', id: x.id, tap: true, title: x.name, sub: label(x) + ' · ' + subAcc(x.acc), value: baht(curAmt(x)),
        caption: 'Goes on the card ' + (d === 0 ? 'today' : d === 1 ? 'tomorrow' : F_DM.format(parseYmd(x.next))) };
      return { type: 'row', id: x.id, tap: true, title: x.name, sub: label(x) + ' · ' + subAcc(x.acc),
        value: (isInc(x) ? '+' : x.kind === 'bill' ? '~' : '') + baht(curAmt(x)), vk: isInc(x) ? 'income' : '', caption: dueText(d, x.next), ck: d < 0 ? 'over' : (d <= Math.max(x.remind, 0) && x.remind >= 0 ? 'soon' : ''),
        button: { id: x.id, title: isInc(x) ? 'Received' : 'Paid' } }; };
    const cardRow = k => ({ type: 'row', id: 'c:' + k.c.id, tap: true, title: k.c.name, mas: k.st.limit > 0 && k.st.used / k.st.limit >= 0.8 ? 'worried' : undefined,   // the lemon frets when 80% of the limit is used
      sub: k.st.lastCut ? 'Bill ' + baht(k.st.billed) + (k.st.min > 0 && k.st.min < k.st.billed ? ' · min ' + baht(k.st.min) : ' · this cycle ' + baht(k.st.fresh)) : baht(k.st.avail) + ' left of ' + baht(k.st.limit), value: baht(Math.max(k.st.used, 0)),
      caption: k.st.billed > 0 && k.st.due ? (k.st.dueIn < 0 ? dueText(k.st.dueIn, ymd(k.st.due)) : 'Due ' + dueText(k.st.dueIn, ymd(k.st.due)).replace(/^Due /, '').toLowerCase()) : (k.st.used > 0 ? 'Used' : 'Nothing owed'), ck: k.st.billed > 0 && k.st.dueIn !== null && k.st.dueIn < 0 ? 'over' : (k.st.billed > 0 && k.st.dueIn !== null && k.st.dueIn <= 3 ? 'soon' : ''),
      pay: baht(k.st.billed > 0 ? k.st.billed : k.st.owedNow), payCap: k.st.billed > 0 && k.st.due ? dueText(k.st.dueIn, ymd(k.st.due)) : 'Owed now',
      button: k.st.owedNow > 0 ? { id: 'pc:' + k.c.id, title: 'Pay' } : undefined });
    const secs = [
      { rows: [{ type: 'seg', id: 'btab', plain: true, sel: tab, items: segItems([['all', 'All'], ['bill', 'Bills'], ['sub', 'Subs'], ['card', 'Cards'], ['income', 'Income']]) }] },
      { rows: [{ type: 'hero', mas: (typeof dueSubs === 'function' && dueSubs().length) ? 'wonder' : 'smile', small, big: baht(Math.round(total * 100) / 100), unit: '', sub: parts.length ? parts.join(' · ') : (tab === 'card' ? 'No cards yet' : 'Nothing due this month') }] }
    ];
    if (tab === 'card') {
      secs.push({ header: { title: 'Cards', action: { id: 'addcard', title: '+ Add' } }, rows: cards.length ? cards.map(cardRow) : [{ type: 'empty', text: 'Add a credit card to track its limit', mascot: 'smile' }] });
      secs.push({ header: { title: 'Installments' }, rows: list.length ? list.map(planRow) : [{ type: 'empty', text: 'No installment plans', mascot: 'sleepy' }] });
      secs.push({ rows: [{ type: 'button', id: 'addplan', title: '+ Add installment plan', glass: true }] });
    } else {
      secs.push({ header: { title: 'Upcoming', action: { id: 'add', title: '+ Add' } }, rows: list.length ? list.map(planRow) : [{ type: 'empty', text: 'Nothing here yet' }] });
      if (tab === 'all' && cards.length) secs.push({ header: { title: 'Credit cards' }, rows: cards.map(cardRow) });
    }
    return { page: 'subs', colors, sections: secs };
  }
  if (ui.page === 'recent') {
    const mp = maps();
    const q = ui.q.trim().toLowerCase(), fon = filterOn(), narrowed = !!q || fon;
    let sorted = sortTx(tx);
    if (q) sorted = sorted.filter(t => searchText(t, mp).includes(q));
    if (fon) sorted = sorted.filter(passFilters);
    else sorted = sortTx(sorted.concat(debtMoves().filter(t => !q || (t.title + ' ' + t.what).toLowerCase().includes(q))));
    const shown = sorted.slice(0, ui.recentN);
    let secs = [];
    if (narrowed && sorted.length) {      // what the search found: totals and where the spending went
      const exp = sorted.filter(t => t.type === 'expense' && !isDm(t)), inc = sorted.filter(t => t.type === 'income' && !isDm(t));
      const rows = [];
      if (exp.length) rows.push({ type: 'row', title: 'Spent', sub: exp.length + (exp.length === 1 ? ' entry' : ' entries'), value: baht(sum(exp)), vk: 'neg' });
      if (inc.length) rows.push({ type: 'row', title: 'Income', sub: inc.length + (inc.length === 1 ? ' entry' : ' entries'), value: baht(sum(inc)), vk: 'income' });
      const byCat = groupSum(xp(exp), t => t.travel ? TRAVEL : (tn(t.category) || NONE));
      if (byCat.length > 1) { const tot = sum(xp(exp)); rows.push({ type: 'stack', parts: compParts(byCat, tot).map(p => ({ n: p.name, v: baht(p.v), pct: p.pct, c: p.other ? -1 : p.ci, f: p.v })) }); }
      if (rows.length) secs.push({ header: { title: 'Found', trailing: sorted.length + (sorted.length === 1 ? ' entry' : ' entries') }, rows });
    }
    const sg = !narrowed ? recSuggestion() : null;
    if (sg) secs.push({ header: { title: 'Looks like a monthly payment', action: { id: 'recno', title: 'Not now' } },
      rows: [{ type: 'row', id: 'recadd', tap: true, icon: itemInfo(sg.last, mp).icon, tint: itemInfo(sg.last, mp).tint, logo: itemInfo(sg.last, mp).img, title: sg.name,
        sub: (curLang() === 'th' ? 'จ่ายแล้ว ' + sg.months + ' เดือนติด' : 'Paid in ' + sg.months + ' months'), value: baht(sg.amount), button: { id: 'recadd', title: 'Add to Bills' } }] });
    if (!shown.length) secs.push({ rows: [{ type: 'empty', text: narrowed ? 'Couldn’t find that' : 'Nothing here yet. Add your first one!', mascot: narrowed ? 'wonder' : 'smile' }] });
    else {
      secs = secs.concat(daySections(shown, sorted));
      if (narrowed) secs.forEach(sc => { if (sc.header && sc.header.title !== 'Found') sc.header.trailing = ''; });
      if (sorted.length > shown.length) secs.push({ rows: [{ type: 'button', id: 'more', title: 'Show more' }] });
    }
    return { page: 'recent', colors, search: ui.q, filters: filterModel(), filterOn: fon, sections: secs,
      quick: { sel: ui.f.quick, items: [{ v: 'big', n: '≥ ฿1,000' }, { v: 'dup', n: 'Possible duplicates' }, { v: 'rec', n: 'Recurring' }] } };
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
  if (af) return assetForm();
  if (pf) return payForm();
  if (gf) return goalForm();
  if (ie) return itemForm();
  if (df) return debtForm();
  if (gx) return gxForm();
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
    if (!ed.split) secs.push({ header: { title: mode === 'travel' ? 'Travel type' : 'Category' }, rows: [{ type: 'chips', id: 'ecat', sel: ed.category, items: chipItems(list.map(n => ({ v: n, n }))) }] });
    if (mode === 'expense' && !ed.split && subcatsOf(ed.category).length) secs.push({ header: { title: 'Subcategory' }, rows: [{ type: 'chips', id: 'esub', sel: ed.sub, items: chipItems(subcatsOf(ed.category).map(n => ({ v: n, n }))) }] });
    if (mode === 'expense') {
      secs.push({ footer: ed.split ? '' : 'Share one payment across several categories, like a shop receipt with food and household items.', rows: [{ type: 'switch', id: 'esplit', title: 'Split across categories', on: !!ed.split }] });
      if (ed.split) {
        const total = parseAmount(ed.amount) || 0, used = r2(ed.split.reduce((q, p) => q + (parseAmount(p.a) || 0), 0)), left = r2(total - used);
        ed.split.forEach((p, k) => {
          secs.push({ header: { title: 'Part ' + (k + 1) }, rows: [
            { type: 'chips', id: 'spc:' + k, sel: p.c, items: chipItems(list.map(n => ({ v: n, n }))) },
            { type: 'field', id: 'spa:' + k, title: 'Amount', kbd: 'decimal', value: p.a, placeholder: '0.00' }]
            .concat(ed.split.length > 2 ? [{ type: 'button', id: 'spdel:' + k, title: 'Remove this part', style: 'danger' }] : []) });
        });
        secs.push({ footer: left === 0 ? 'The parts add up to the total.' : left > 0 ? baht(left) + ' still to assign' : baht(-left) + ' over the total', rows: [{ type: 'button', id: 'spadd', title: 'Add another part', glass: true }] });
      }
    }
    secs.push({ header: { title: 'Paid / received via' }, rows: [{ type: 'chips', id: 'eacc', sel: ed.acc, items: chipItems(accItems) }] });
  }
  secs.push({ header: { title: 'Note' }, rows: [{ type: 'field', id: 'note', kbd: 'text', value: ed.note, placeholder: 'Note (optional)' }] });
  secs.push({ rows: [{ type: 'date', id: 'date', title: 'Date', value: ed.date }] });
  if (NATIVE) {
    const img = ed.rcNew || (ed.rcDel ? '' : ed.rcImg), has = ed.rcNew || (ed.rc && !ed.rcDel);
    const rows = has ? [{ type: 'photo', id: 'rcview', tap: true, fit: true, photo: img, symbol: 'doc.text.image', title: img ? '' : 'Loading…' },
                        { type: 'button', id: 'rcpick', title: 'Change photo', glass: true }, { type: 'button', id: 'rcdel', title: 'Remove photo', style: 'danger', glass: true }]
                     : [{ type: 'button', id: 'rcpick', title: 'Attach receipt photo', glass: true }];
    secs.push({ header: { title: 'Receipt' }, rows });
  }
  return { page: 'form-edit-' + formSession, colors: formColors(mode), nonce: screenNonce, sections: secs };
}
let subFillVal = '';
function subForm() {
  const names = accountNames();
  const cardItems = cardNames().map(n => ({ v: CARD_PFX + n, n }));
  const inc = sb.kind === 'income', th = curLang() === 'th';
  const accItems = sb.kind === 'card' ? cardItems.slice() : names.map(n => ({ v: n, n })).concat([{ v: CASH_KEY, n: 'Cash' }], inc ? [] : cardItems);
  if (sb.acc && !accItems.some(i => i.v === sb.acc)) accItems.unshift({ v: sb.acc, n: subAcc(sb.acc) });
  const cats = (inc ? settings.income : settings.expense).map(x => parseItem(x).name);
  if (sb.cat && !cats.includes(sb.cat)) cats.push(sb.cat);
  const rem = [[-1, 'No reminder'], [0, 'On the day'], [1, '1 day before'], [3, '3 days before'], [7, '7 days before']];
  const card = sb.kind === 'card';
  const secs = [];
  secs.push({ header: { title: 'Type' }, rows: [{ type: 'seg', id: 'skind', sel: sb.kind, items: segItems([['bill', 'Bill'], ['sub', 'Subscription'], ['card', 'Installment'], ['income', 'Income']]) }] });
  secs.push({ header: { title: 'Name' }, rows: [{ type: 'field', id: 'name', kbd: 'text', value: sb.name, placeholder: card ? 'e.g. iPhone installment' : inc ? (th ? 'เช่น เงินเดือน' : 'e.g. Salary') : sb.kind === 'bill' ? 'e.g. Electricity' : 'e.g. Netflix' }] });
  if (card) {
    secs.push({ header: { title: 'Installments left' }, rows: [{ type: 'field', id: 'n', lazy: true, kbd: 'number', value: String(sb.plan.length), placeholder: EG('6') }] });
    secs.push({ header: { title: 'Amount of each installment' }, rows: [
      { type: 'field', id: 'fill', kbd: 'decimal', value: subFillVal, placeholder: 'Same amount for all' },
      { type: 'button', id: 'fillall', title: 'Fill all' }
    ].concat(sb.plan.map((v, i) => ({ type: 'field', id: 'plan:' + i, title: String(i + 1), kbd: 'decimal', value: String(v), placeholder: '0.00' }))) });
  } else {
    secs.push({ header: { title: sb.kind === 'bill' ? 'Estimated amount' : 'Amount' }, rows: [{ type: 'field', id: 'amount', big: true, kbd: 'decimal', value: sb.amount, placeholder: '0.00' }] });
    secs.push({ header: { title: 'Billing cycle' }, rows: [{ type: 'seg', id: 'scycle', sel: sb.cycle, items: segItems([['month', 'Monthly'], ['year', 'Yearly']]) }] });
  }
  secs.push({ header: { title: card ? 'Next installment date' : inc ? 'Next payday' : 'Next payment date' }, footer: inc ? (th ? 'ถึงวันนี้แอปจะถามที่หน้า Add ว่า “รับแล้วไหม” กดแล้วจึงบันทึกเป็นรายรับ ไม่ลงเอง' : 'On the day the Add page asks “Received?”. It is recorded as income only when you tap.')
      : card ? (th ? 'ถึงวันนี้ของทุกเดือน แอปจะลงค่างวดเป็นรายจ่ายบนบัตรให้เอง ยอดจะไปรวมในบิลบัตร แล้วจ่ายพร้อมบิลบัตรได้เลย' : 'On this date each month the installment goes onto the card as spending by itself. It is part of the card’s bill, and you pay it with the bill.') : '', rows: [{ type: 'date', id: 'date', title: 'Date', value: sb.next }] });
  secs.push({ header: { title: card ? 'Paid with card' : inc ? 'Paid into' : 'Always paid with' }, rows: accItems.length ? [{ type: 'chips', id: 'sacc', sel: sb.acc, items: chipItems(accItems) }] : [{ type: 'empty', text: 'Add a credit card in Settings first' }] });
  secs.push({ header: { title: 'Category (optional)' }, rows: [{ type: 'chips', id: 'scat', sel: sb.cat, items: chipItems(cats.map(n => ({ v: n, n }))) }] });
  if (!card) secs.push({ header: { title: 'Remind me' }, rows: [{ type: 'chips', id: 'srem', sel: String(sb.remind), items: chipItems(rem.map(([v, n]) => ({ v: String(v), n }))) }] });
  if (sb.id) secs.push({ rows: [{ type: 'button', id: 'cal', title: 'Add to Calendar (iPhone reminder)' }, { type: 'button', id: 'del', title: 'Delete', style: 'danger' }] });
  return { page: 'form-sub-' + formSession, colors: formColors('trv'), nonce: screenNonce, sections: secs };
}

function formAction(kind, v) {
  if (lf) { lfAction(kind, v); pushChrome(); return; }
  if (cf) { cfAction(kind, v); pushChrome(); return; }
  if (af) { afAction(kind, v); pushChrome(); return; }
  if (pf) { pfAction(kind, v); pushChrome(); return; }
  if (gf) { gfAction(kind, v); pushChrome(); return; }
  if (ie) { ieAction(kind, v); pushChrome(); return; }
  if (df) { dfAction(kind, v); pushChrome(); return; }
  if (gx) { gxAction(kind, v); pushChrome(); return; }
  const o = (v && typeof v === 'object') ? v : {};
  if (sb && !$('#subSheet').hidden) {
    if (kind === 'seg') {
      if (o.id === 'skind') { const was = sb.kind; sb.kind = o.v; if ((was === 'income') !== (o.v === 'income')) { sb.cat = ''; if (!sb.id) sb.remind = o.v === 'income' ? 0 : 3; if (o.v === 'income' && isCardAcct(sb.acc)) sb.acc = accountNames()[0] || CASH_KEY; } if (o.v === 'card') { if (!isCardAcct(sb.acc)) sb.acc = cardNames().length ? CARD_PFX + cardNames()[0] : ''; } else if (!sb.acc) sb.acc = accountNames()[0] || CASH_KEY; }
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
      if (o.id === 'ecat') { ed.category = ed.category === o.v ? '' : o.v; ed.sub = ''; }
      else if (o.id === 'esub') ed.sub = ed.sub === o.v ? '' : o.v;
      else if (String(o.id).startsWith('spc:')) { const p = ed.split[Number(String(o.id).slice(4))]; if (p) p.c = p.c === o.v ? '' : o.v; formSession++; }
      else if (o.id === 'eacc') ed.acc = o.v;
      else if (o.id === 'efrom') ed.from = o.v;
      else if (o.id === 'eto') ed.to = o.v;
      renderEdit();
    } else if (kind === 'button' || kind === 'row') {
      const h = chromeH();
      if (v === 'rcpick') { if (h) h.postMessage({ photo: 3 }); }
      else if (v === 'rcdel') { ed.rcNew = ''; ed.rcDel = true; }
      else if (v === 'spadd' && ed.split) { ed.split.push({ c: '', a: '' }); formSession++; }
      else if (String(v).startsWith('spdel:') && ed.split) { ed.split.splice(Number(String(v).slice(6)), 1); formSession++; }
      else if (v === 'rcview') { const img = ed.rcNew || ed.rcImg; if (h && img) h.postMessage({ viewImage: img }); }
    } else if (kind === 'toggle') {
      if (o.id === 'esplit') { ed.split = o.on ? [{ c: ed.category, a: ed.amount }, { c: '', a: '' }] : null; formSession++; }
    } else if (kind === 'field') {
      if (o.id === 'amount') ed.amount = numOnly(o.v);
      else if (String(o.id).startsWith('spa:')) { const p = ed.split && ed.split[Number(String(o.id).slice(4))]; if (p) p.a = numOnly(o.v); }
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
  renderEditor(key); persistLists();
}

function screenAction(kind, v) {
  if (kind === 'pav') { setPersonAv((v && typeof v === 'object') ? v : {}); render(); return; }   // also from Settings → People while its form is open
  if (ui.page === 'txn' && !(lf || cf || af || pf || gf || ie || df || gx || (sb && !$('#subSheet').hidden) || (ed && !$('#editSheet').hidden))) { txAction(kind, v); pushChrome(); return; }
  if (lf || cf || af || pf || gf || ie || df || gx || (sb && !$('#subSheet').hidden) || (ed && !$('#editSheet').hidden)) { formAction(kind, v); return; }
  const o = (v && typeof v === 'object') ? v : {};
  if (setupActive()) { setupAction(kind, v, o); pushChrome(); return; }
  if (ui.page === 'home') { homeAction(kind, v); return; }
  if (ui.page === 'import') { meowAction(kind, v); return; }
  if (FR_PAGES[ui.page]) { friendsAction(kind, v); return; }
  if (kind === 'row') {
    if (ui.page === 'summary' && /^ym:\d{4}-\d{2}$/.test(String(v))) { const [y, m] = String(v).slice(3).split('-').map(Number); ui.range = 'month'; ui.anchor = new Date(y, m - 1, 1); ui.budEdit = false; renderSummary(); pushChrome(); return; }
    if (ui.page === 'summary' && String(v).startsWith('tag:')) { ui.q = ''; ui.f = Object.assign({}, F_EMPTY, { tag: String(v).slice(4) }); ui.recentN = 50; showPage('recent'); return; }
    if (ui.page === 'subs') { if (String(v).startsWith('c:')) showCardDetail(String(v).slice(2)); else showSubDetail(v); }
    else if (ui.page === 'recent') { if (v === 'recadd') { const r = recSuggestion(); if (r) addRecAsSub(r); } else if (String(v).indexOf('dm:') === 0) dmTap(v); else openTxPage(v); }
    else if (ui.page === 'summary' && ui.sumView === 'goals') { if (String(v).indexOf('g:') === 0) openGoalPage(String(v).slice(2)); }
    else if (ui.page === 'summary' && v === 'recap') openRecap(false);
    else if (ui.page === 'summary' && /^yrecap:\d{4}$/.test(String(v))) openYearRecap(Number(String(v).slice(7)), false);
    else if (ui.page === 'summary' && v === 'excsv') { const p = periodOf(ui.range, ui.anchor); exportReadable(p.s, p.e, ui.range === 'year' ? String(p.y) : p.s + '_' + p.e); }
    else if ((ui.page === 'summary' && ui.sumView === 'balance') || ui.page === 'balance') { if (String(v).startsWith('as:')) openAssetForm(String(v).slice(3)); else if (subsOf(String(v)).length) openAcctPage(String(v)); else showBalanceDetail(v); }
    else if (ui.page === 'summary') { if (ui.sumView === 'balance') showBalanceDetail(v); else if (v === 'detail') $('#detailToggle').click(); else openTxPage(v); }
    else if (ui.page === 'debts') { if (String(v).startsWith('p:')) openPersonPage(String(v).slice(2)); else if (String(v).startsWith('i:')) showItemDetail(String(v).slice(2)); else if (String(v).startsWith('g:')) openGroup(String(v).slice(2)); }
    else if (ui.page === 'person') showItemDetail(String(v));
    else if (ui.page === 'acct') showBalanceDetail(String(v), true);
    else if (ui.page === 'profile') {
      if (v === 'photo') { const hh = chromeH(); if (hh) hh.postMessage({ photo: 1 }); }
      else if (v === 'rmphoto') setProfile({ photo: '' });
      else if (v === 'psync') $('#syncBtn').click();
      else if (v === 'settings') { ui.viaProfile = true; $('#settingsBtn').click(); }
      else if (v === 'tax') { ui.viaProfile = true; openSettings('tax'); }
      else if (v === 'help' && window.WEBUI) { ui.viaProfile = true; openSettings('help'); }
      else if (v === 'fare' || v === 'account' || v === 'pay') { ui.viaProfile = true; openSettings(v); }
      else if (String(v).indexOf('g:') === 0) openGoalPage(String(v).slice(2));
      else if (v === 'gadd') openGoalForm('');
    }
    else if (ui.page === 'balance') showBalanceDetail(v);
    else if (ui.page === 'settings' && String(v).startsWith('ed:')) { const em = String(v).match(/^ed:(\w+):(\d+)$/); if (em) openListEdit(em[1], Number(em[2])); }
    else if (ui.page === 'settings' && String(v).startsWith('cd:')) openCardForm(String(v).slice(3));
    else if (ui.page === 'settings' && String(v).startsWith('sub:')) { ui.listEdit = ''; ui.settingsSub = String(v).slice(4); if (!SET_SUBS[ui.settingsSub]) ui.settingsSub = ''; }
  }
  else if (kind === 'button') {
    if (ui.page === 'summary' && ui.sumView === 'goals') { if (v === 'gadd') openGoalForm(''); }
    else if (ui.page === 'goal') {
      if (v === 'gedit') openGoalForm(ui.goal);
      else if (v === 'gdelp') deleteGoal(ui.goal);
    }
    else if (ui.page === 'subs') { if (String(v).startsWith('pc:')) payCard(String(v).slice(3)); else if (v === 'addplan') { ui.billTab = 'card'; openSub(''); } else payTap(v); }
    else if (ui.page === 'recent') { if (v === 'more') { ui.recentN += 50; renderRecent(); } else if (v === 'recadd') { const r = recSuggestion(); if (r) addRecAsSub(r); } }
    else if (ui.page === 'profile') { if (v === 'rmphoto') setProfile({ photo: '' }); }
    else if (ui.page === 'settings' && ui.settingsSub === 'line') { if (v === 'linecode') lineCode(); else if (v === 'lineoff') lineOff(); else if (v === 'lineadd') window.open('https://line.me/R/ti/p/' + encodeURIComponent(LINE_OA), '_blank'); }
    else if (ui.page === 'settings' && ui.settingsSub === 'help') { if (v === 'tour' && window.WEBUI && window.WEBUI.tour) window.WEBUI.tour(true); else if (v === 'mis') { missionStart(); if (window.WEBUI && window.WEBUI.home) window.WEBUI.home(); } }
    else if (ui.page === 'person' && v === 'offset') offsetPerson(ui.person);
    else if (ui.page === 'acct' && v === 'acctrec') { ui.q = ''; ui.f = Object.assign({}, F_EMPTY, { acc: ui.acctSel }); ui.recentN = 50; showPage('recent'); }
    else if (ui.page === 'person' && v === 'plink') linkPersonToFriend(ui.person);
    else if (ui.page === 'person' && v === 'fpayall') { const p = peopleStat().find(x => x.key === ui.person); if (p && p.fuid) openFriendPay(p.fuid, p.bal, ''); }
    else if (ui.page === 'person' && v === 'paylink') { const p = peopleStat().find(x => x.key === ui.person); if (p) askPay(p); }
    else if (ui.page === 'person') { if (v === 'paidall') { const p = peopleStat().find(x => x.key === ui.person); if (p) openPayForm(p.entries.filter(e => !e.paid && isItem(e) && !e.inbox).map(e => e.id)); } }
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
      else if (v === 'delacct') acctDelete();
      else if (v === 'syncnow') sync(true);
      else if (v === 'ex-tx') exportEntries();
      else if (v === 'ex-read') { const k = ui.exRange || 'all', b = exrBounds(k); exportReadable(b.s, b.e, k === 'all' ? 'all-' + stamp() : b.s.slice(0, k === 'year' ? 4 : 7)); }
      else if (v === 'ex-debts') exportDebts();
      else if (v === 'ex-pdf') exportReport(false);
      else if (v === 'ex-pdf-prev') exportReport(true);
      else if (v === 'ex-json') exportBackup();
      else if (v === 'restore') pickBackup();
    }
  }
  else if (kind === 'delete') {
    if (ui.page === 'settings') {
      const m = String(v).match(/^li:(\w+):(\d+)$/);
      if (m && draft[m[1]]) { draft[m[1]].splice(Number(m[2]), 1); renderEditor(m[1]); persistLists(); }
    } else removeTx(v);
  }
  else if (kind === 'action') {
    if (ui.page === 'subs' && v === 'add') openSub('');
    else if (ui.page === 'subs' && v === 'addcard') openCardForm('');
    else if (v === 'addasset' && (ui.page === 'balance' || ui.page === 'summary')) openAssetForm('');
    else if (ui.page === 'summary' && v === 'bud') $('#budEdit').click();
    else if (ui.page === 'debts' && v === 'add') openDebtForm('split');
    else if (ui.page === 'debts' && v === 'gnew') openGxGroup('');
    else if (ui.page === 'recent' && v === 'recno') { const r = recSuggestion(); if (r) LS.set('recNo', LS.get('recNo', []).concat(r.key).slice(-200)); pushChrome(); }
    else if (ui.page === 'settings' && v === 'editlist') { ui.listEdit = ui.listEdit === ui.settingsSub ? '' : ui.settingsSub; pushChrome(); }
  }
  else if (kind === 'search') { ui.q = String(v); ui.recentN = 50; renderRecent(); }
  else if (kind === 'filter') {
    if (o.id === '__clear') ui.f = Object.assign({}, F_EMPTY);
    else if (o.id in F_EMPTY) ui.f = Object.assign({}, ui.f, { [o.id]: String(o.v == null ? '' : o.v) });
    ui.recentN = 50; renderRecent(); pushChrome();
  }
  else if (kind === 'chip') {
    if (o.id === 'ppacc') { setProfile({ ppAcc: String(o.v) }); render(); }
    else if (o.id === 'outfit' && ['auto', 'none', 'santa', 'party', 'scarf', 'beanie', 'headphones'].includes(o.v)) { cfg.outfit = o.v; saveCfg(); refreshScreen(); }
    else if (o.id === 'dailyh') setDailyHour(Number(o.v));
    else if (o.id === 'skin' && SKINS[o.v]) { cfg.skin = o.v; saveCfg(); applyTheme(); colorCache.key = ''; refreshScreen(); }
  }
  else if (kind === 'seg') {
    if (o.id === 'btab') { ui.billTab = ['bill', 'sub', 'card', 'income'].includes(o.v) ? o.v : 'all'; render(); }
    else if (o.id === 'amode') { acct.mode = o.v === 'up' ? 'up' : 'in'; acct.msg = ''; }
    else if (o.id === 'dview') { ui.debtView = o.v === 'item' ? 'item' : 'person'; render(); }
    else if (o.id === 'sumview') { ui.sumView = o.v === 'balance' ? 'balance' : o.v === 'goals' ? 'goals' : 'summary'; ui.budEdit = false; if (ui.sumView === 'balance') missionDone('balance'); render(); }
    else if (o.id === 'range') { ui.range = o.v; ui.budEdit = false; renderSummary(); }
    else if (o.id === 'exr') { ui.exRange = EXR[o.v] ? o.v : 'all'; render(); }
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
    else if (o.id === 'week') { setWeekStart(o.v); scheduleReminders(); }
    else if (String(o.id).startsWith('grp:') && GROUPS.some(g => g[0] === o.v)) {
      settings = Object.assign({}, settings, { catGroups: Object.assign({}, settings.catGroups || {}, { [String(o.id).slice(4)]: o.v }) });
      pushSettings(); pushChrome();
    }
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
    if (l && f >= 0 && f < l.length && t >= 0 && t < l.length) { const [x] = l.splice(f, 1); l.splice(t, 0, x); renderEditor(o.key); persistLists(); }
  }
  else if (kind === 'commit') {
    if (String(o.id).startsWith('add:')) addDraftItem(String(o.id).slice(4), o.v);
  }
  else if (kind === 'toggle') {
    if (o.id === 'haptics') { cfg.haptics = !!o.on; saveCfg(); refreshScreen(); }
    else if (o.id === 'face') setFace(!!o.on).then(refreshScreen);
    else if (o.id === 'notify') (IOS ? setNotify(!!o.on) : setBillsWeb(!!o.on)).then(refreshScreen);
    else if (o.id === 'daily') setDaily(!!o.on).then(refreshScreen);
    else if (o.id === 'hidetot') { settings = Object.assign({}, settings, { hideTot: !!o.on }); pushSettings(); sync(); render(); }
    else if (o.id === 'fpush') setFriendPush(!!o.on).then(refreshScreen);
    else if (o.id === 'sumw') setSummaryNotify('sumWeek', !!o.on).then(refreshScreen);
    else if (o.id === 'summ') setSummaryNotify('sumMonth', !!o.on).then(refreshScreen);
    else if (String(o.id).startsWith('broll:')) {      // Set budget › Carry over: kept as a draft until "Done"
      const k = String(o.id).slice(6);
      ui.budRoll = Object.assign({}, ui.budRoll || budgets().roll);
      if (o.on) ui.budRoll[k] = ui.budRoll[k] || cycKey(todayStr()); else delete ui.budRoll[k];
    }
  }
  pushChrome();
}

/* ================= friends =================
   Friends are other Lemoney accounts. Firestore (rules in firestore.rules) holds:
     codes/{CODE}          { uid, name, pic }       a person's friend code: anyone signed in who has the code can open it, nobody can list them
     profiles/{uid}        { name, pic, pp, at }    what a friend sees: name, photo and PromptPay number, readable only by that person's friends
     reqs/{to}/in/{from}   { name, pic, code, at }  a friend request; only the two people can see it
     fr/{uid}/f/{fid}      { at }                   uid's friend list; a pair is written together when a request is accepted
   Nothing else about the account (entries, balances, settings) is shared. This device keeps a copy in LS 'fr', and the requests
   it sent in LS 'frOut', so the pages open at once and refresh in the background. */
const FR_PAGES = { friends: 1, fadd: 1, friend: 1, notifs: 1, fpay: 1, group: 1 };
const FR_ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const FR_LINK = 'https://lemoney-72d41.web.app/#f=';
let frState = Object.assign({ list: [], reqs: [], got: 0 }, LS.get('fr', {}));
let frOut = LS.get('frOut', []), frBusy = false, frCodeIn = '', frSel = '';
const frSave = () => { LS.set('fr', frState); LS.set('frOut', frOut); };
const frMine = () => String((settings.profile && settings.profile.fcode) || '');
const frFmt = c => c ? c.slice(0, 4) + '-' + c.slice(4) : '';
const frClean = c => String(c || '').toUpperCase().replace(/^.*#F=/, '').replace(/[^A-Z0-9]/g, '').slice(0, 8);
const frBadge = () => frState.reqs.length + (typeof shUnseen === 'function' ? shUnseen().length + shClaims().length + shDeclinedNew().length + grUnseen().length : 0);
const fsDocPath = p => 'projects/' + FIREBASE_CONFIG.projectId + '/databases/(default)/documents/' + p;
const fsVal = v => typeof v === 'number' ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v }) : typeof v === 'boolean' ? { booleanValue: v }
  : Array.isArray(v) ? { arrayValue: { values: v.filter(x => x != null).map(fsVal) } } : (v && typeof v === 'object') ? { mapValue: { fields: fsFields(v) } } : { stringValue: String(v) };
function fsFields(o) {
  const f = {};
  Object.keys(o).forEach(k => { const v = o[k]; if (v == null) return; f[k] = fsVal(v); });
  return f;
}
const fsUnval = v => v.stringValue != null ? v.stringValue : v.integerValue != null ? Number(v.integerValue) : v.doubleValue != null ? v.doubleValue : v.booleanValue != null ? v.booleanValue
  : v.arrayValue ? (v.arrayValue.values || []).map(fsUnval) : v.mapValue ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, fsUnval(x)])) : null;
function fsPlain(d) {
  const o = {}, f = (d && d.fields) || {};
  Object.keys(f).forEach(k => { o[k] = fsUnval(f[k]); });
  if (d && d.name) o._id = d.name.split('/').pop();
  return o;
}
/* ================= LINE (line/worker.mjs answers the LINE chat) =================
   Settings › LINE makes a 6-digit code in lnk/{code} { u, exp } (10 minutes, used once). Typed in the LINE chat, it links that LINE user
   to this account: the bot writes lid into users/{uid}/meta/line. While linked, this app keeps a snapshot there (field s) after each
   sync: balances worked out here (friends' loans included), which accounts are hidden, day totals, recent entries and how notes map to
   categories, so the bot answers like the app. Entries typed in LINE are written as ordinary entries in users/{uid}/tx. */
const LINE_OA = '@854hbebw';   // the LINE Official Account's basic ID, e.g. '@123abcde'
let lineSt = { got: false, on: false, code: '', exp: 0, busy: false, err: '' }, linePoll = 0, lineLast = '', linePullAt = 0;
const lineDoc = () => 'users/' + fbUser.uid + '/meta/line';
async function lineLoad() {
  if (!fbUser) return;
  try {
    const d = await fsRest('GET', lineDoc()), p = d ? fsPlain(d) : {}, was = lineSt.on;
    lineSt.on = !!p.lid; lineSt.got = true; LS.set('lineOn', lineSt.on);
    if (lineSt.on && !was) { lineSt.code = ''; lineLast = ''; clearInterval(linePoll); lineSnapPush(linePullAt || Date.now()); if (ui.page === 'settings' && ui.settingsSub === 'line') toast(curLang() === 'th' ? 'เชื่อม LINE แล้ว' : 'LINE linked'); }
    if (ui.page === 'settings' && ui.settingsSub === 'line') render();
  } catch (e) { /* offline: try again later */ }
}
function lineSnap(ft) {
  const th = curLang() === 'th', disp = n => th ? T(n) : n;
  const acc = balances().filter(r => r.editable || r.bal).map(r => ({ k: r.key, n: r.key === CASH_KEY ? disp('Cash') : parentOf(r.key) ? subLabel(r.key) : r.name, p: parentOf(r.key), b: r.bal, h: hidA(r.key) }));
  const cyc = window.LMCYCLE ? window.LMCYCLE() : { s: todayStr().slice(0, 8) + '01', e: todayStr() };
  const from = [cyc.s, ymd(addDays(new Date(), -40))].sort()[0], days = {};
  tx.forEach(t => { if (t.date < from || t.type === 'transfer') return; const d = days[t.date] || (days[t.date] = [0, 0]); d[t.type === 'income' ? 1 : 0] = r2(d[t.type === 'income' ? 1 : 0] + (Number(t.amount) || 0)); });
  const rec = sortTx(tx).filter(t => t.type !== 'transfer').slice(0, 8).map(t => { const c = t.travel ? t.sub : t.category;
    return { id: t.id, d: t.date, t: t.type, a: t.amount, n: t.note || disp(c), c: disp(c), ac: t.method === 'cash' ? CASH_KEY : t.account, at: Date.parse(t.createdAt) || 0 }; });
  const hist = {}; Object.entries(qkHistory()).slice(-600).forEach(([k, h]) => { hist[k] = [h.type, h.travel ? 1 : 0, h.cat]; });
  const km = {}; Object.keys(QK_AI_EXP).concat(Object.keys(QK_AI_TRV), Object.keys(QK_AI_INC)).forEach(c => { const r = qkAiMap(c); if (r) km[c] = [r.type, r.travel ? 1 : 0, r.cat]; });
  const cn = {}; [NONE, TRAVEL].concat(settings.expense, settings.income, settings.travel).forEach(x => { const n = parseItem(x).name; cn[n] = disp(n); });
  return { v: 1, lang: curLang(), tz: new Date().getTimezoneOffset(), ft, ht: !!settings.hideTot, acc, cs: cyc.s, ce: cyc.e, days, rec, hist, km, cn, da: dfDefaultAcct() };
}
async function lineSnapPush(ft) {
  if (!fbUser || !LS.get('lineOn', false)) return;
  try {
    const s = lineSnap(ft), same = JSON.stringify(Object.assign({}, s, { ft: 0 }));
    if (same === lineLast) return;
    await fsRest('PATCH', lineDoc() + '?updateMask.fieldPaths=s', { fields: fsFields({ s: JSON.stringify(s) }) });
    lineLast = same;
  } catch (e) { /* next sync tries again */ }
}
async function lineCode() {
  if (!fbUser || lineSt.busy) return;
  lineSt.busy = true; lineSt.err = ''; render();
  for (let i = 0; i < 3 && !lineSt.code; i++) {
    const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1e6).padStart(6, '0'), exp = Date.now() + 600e3;
    try { await fsRest('PATCH', 'lnk/' + code + '?currentDocument.exists=false', { fields: fsFields({ u: fbUser.uid, exp }) }); lineSt.code = code; lineSt.exp = exp; }
    catch (e) { lineSt.err = String(e && e.message || e); }
  }
  lineSt.busy = false; render();
  if (!lineSt.code) { toast(curLang() === 'th' ? 'ขอรหัสไม่สำเร็จ ลองใหม่อีกครั้ง' : 'Could not get a code. Try again.'); return; }
  clearInterval(linePoll);
  linePoll = setInterval(() => {
    const here = ui.page === 'settings' && ui.settingsSub === 'line';
    if (!here || Date.now() > lineSt.exp || lineSt.on) { clearInterval(linePoll); if (Date.now() > lineSt.exp) { lineSt.code = ''; if (here) render(); } return; }
    lineLoad();
  }, 3000);
}
async function lineOff() {
  if (!fbUser) return;
  try { await fsRest('PATCH', lineDoc() + '?updateMask.fieldPaths=lid&updateMask.fieldPaths=s&updateMask.fieldPaths=ln', { fields: fsFields({ lid: '', s: '', ln: '' }) }); }
  catch (e) { toast(curLang() === 'th' ? 'ยังเลิกเชื่อมไม่ได้ ลองใหม่อีกครั้ง' : 'Could not unlink. Try again.'); return; }
  lineSt.on = false; lineLast = ''; LS.set('lineOn', false); render(); toast(curLang() === 'th' ? 'เลิกเชื่อม LINE แล้ว' : 'LINE unlinked');
}
function lineModel(base) {
  const th = curLang() === 'th', secs = [];
  if (!fbUser) { secs.push({ rows: [{ type: 'empty', text: th ? 'ล็อกอินก่อนเพื่อเชื่อม LINE' : 'Sign in first to link LINE', mascot: 'smile' }] }); return Object.assign({ page: 'settings:line', sections: secs }, base); }
  if (!lineSt.got) lineLoad();
  if (lineSt.on) {
    secs.push({ rows: [{ type: 'row', title: th ? 'สถานะ' : 'Status', value: th ? 'เชื่อมแล้ว ✓' : 'Linked ✓', vk: 'income' }] });
    secs.push({ header: { title: th ? 'พิมพ์ในแชต LINE ได้แบบนี้' : 'Type in the LINE chat' }, keepFoot: true,
      footer: th ? 'บัญชีที่ซ่อนยอดไว้ในแอป ในไลน์ก็ขึ้นเป็น ฿**** เหมือนกัน รายการที่จดทางไลน์จะขึ้นในแอปเมื่อซิงก์ครั้งถัดไป' : 'Accounts hidden in the app show as ฿**** in LINE too. Entries typed in LINE appear here at the next sync.',
      rows: (th ? [['กาแฟ 60', 'จดรายจ่าย'], ['ข้าว 50 น้ำ 15', 'หลายรายการ'], ['+เงินเดือน 30000', 'รายรับ'], ['ข้าว 80 เมื่อวาน', 'ย้อนวัน'], ['ข้าว 80 จาก KBank', 'เลือกบัญชี'],
          ['ยอด / ยอด MAKE', 'ดูยอดเงิน'], ['วันนี้ / เดือนนี้', 'ใช้ไปเท่าไหร่'], ['ล่าสุด', 'รายการล่าสุด'], ['ยกเลิก', 'ลบที่เพิ่งจด']]
        : [['coffee 60', 'an expense'], ['rice 50 water 15', 'several'], ['+salary 30000', 'income'], ['lunch 80 yesterday', 'an earlier day'], ['lunch 80 from KBank', 'pick the account'],
          ['balance / balance MAKE', 'balances'], ['today / month', 'spending'], ['recent', 'last entries'], ['undo', 'remove the last one']]).map(([a, b]) => ({ type: 'row', title: a, value: b, vk: 'muted', light: true })) });
    secs.push({ rows: [{ type: 'button', id: 'lineoff', title: th ? 'เลิกเชื่อม LINE' : 'Unlink LINE', style: 'danger' }] });
  } else {
    secs.push({ keepFoot: true, footer: th ? 'จดรายการและถามยอดได้จากแชต LINE ข้อความที่พิมพ์ในแชตผ่านเซิร์ฟเวอร์ของ LINE และของ Lemoney สลิปยังอ่านในเครื่องเหมือนเดิม'
        : 'Write things down and ask for balances in a LINE chat. What you type there passes through LINE\u2019s servers and Lemoney\u2019s. Slips are still read on this device.',
      rows: (th ? ['เพิ่มเพื่อน LINE ของ Lemoney' + (LINE_OA ? ' ' + LINE_OA : ''), 'กด "ขอรหัสเชื่อม"', 'พิมพ์รหัส 6 หลักในแชต LINE ภายใน 10 นาที']
        : ['Add Lemoney on LINE' + (LINE_OA ? ' ' + LINE_OA : ''), 'Tap "Get a link code"', 'Type the 6-digit code in the LINE chat within 10 minutes']).map((x, i) => ({ type: 'row', title: (i + 1) + '. ' + x, light: true })) });
    if (LINE_OA) secs.push({ rows: [{ type: 'button', id: 'lineadd', title: th ? 'เพิ่มเพื่อนใน LINE' : 'Add friend on LINE', glass: true }] });
    if (lineSt.code && Date.now() < lineSt.exp) {
      const m = Math.max(1, Math.ceil((lineSt.exp - Date.now()) / 60000));
      secs.push({ header: { title: th ? 'รหัสเชื่อม' : 'Link code' }, footer: th ? 'พิมพ์รหัสนี้ในแชต LINE ของ Lemoney ใช้ได้อีก ' + m + ' นาที' : 'Type this code in the Lemoney LINE chat. Good for ' + m + ' more min.',
        rows: [{ type: 'hero', small: th ? 'รหัส' : 'Code', big: lineSt.code.slice(0, 3) + ' ' + lineSt.code.slice(3), sub: '' }] });
    } else secs.push({ rows: [{ type: 'button', id: 'linecode', title: lineSt.busy ? (th ? 'กำลังขอรหัส…' : 'Getting a code…') : (th ? 'ขอรหัสเชื่อม' : 'Get a link code'), glass: true }] });
  }
  return Object.assign({ page: 'settings:line', sections: secs }, base);
}
async function fsList(path) { const r = await fsRest('GET', path + '?pageSize=300'); return ((r && r.documents) || []).map(fsPlain); }
/* Notifications between friends: a small note in nq/{id} { to, k (what happened), n (my name), by, at }, no amounts or items.
   .github/workflows/friend-push.yml picks them up every 10 minutes and sends a Web Push to each friend who turned it on.
   k: req (asks to be friends), acc (accepted), debt (recorded something with you), paid (marked it paid back),
   claim (says they paid you), grp (added to a group you are in), gadd (added you to a group) */
function frNotify(uids, k) {
  if (!fbUser) return;
  const fr = new Set((frState.list || []).map(f => f.uid));   // the rules take notes only for friends (one refused note would sink the batch)
  const to = [...new Set((Array.isArray(uids) ? uids : [uids]).filter(u => u && u !== fbUser.uid && (k === 'req' || k === 'acc' || fr.has(u))))].slice(0, 30);
  if (!to.length) return;
  const n = String(profileName() || '').slice(0, 40), at = Date.now();
  fsRest('POST', ':commit', { writes: to.map(u => ({ update: { name: fsDocPath('nq/' + uid()), fields: fsFields({ to: u, k, n, by: fbUser.uid, at }) } })) }).catch(() => {});
}
// a small square photo (96 px JPEG, a few KB) for friends to see
let frPicSrc = null, frPicOut = '';
function frPic() {
  const src = (settings.profile && settings.profile.photo) || '';
  if (!src) return Promise.resolve('');
  if (src === frPicSrc) return Promise.resolve(frPicOut);
  return new Promise(res => {
    const im = new Image();
    im.onload = () => {
      try {
        const s = Math.min(im.naturalWidth, im.naturalHeight), cv = document.createElement('canvas'); cv.width = cv.height = 96;
        cv.getContext('2d').drawImage(im, (im.naturalWidth - s) / 2, (im.naturalHeight - s) / 2, s, s, 0, 0, 96, 96);
        frPicSrc = src; frPicOut = cv.toDataURL('image/jpeg', 0.8); res(frPicOut);
      } catch (e) { res(''); }
    };
    im.onerror = () => res('');
    im.src = src;
  });
}
// what friends see of me; written when it changes (and only once this person uses friends: they have a code)
async function frPublish(force) {
  if (!fbUser || !frMine()) return;
  const card = { name: profileName() || (curLang() === 'th' ? 'เพื่อน' : 'Friend'), pic: await frPic(), pp: String((settings.profile && settings.profile.pp) || '') };
  const sig = fbUser.uid + '|' + frMine() + '|' + card.name + '|' + card.pp + '|' + card.pic.length + card.pic.slice(-40);
  if (!force && LS.get('frPub', '') === sig) return;
  await fsRest('PATCH', 'profiles/' + fbUser.uid, { fields: fsFields(Object.assign({ at: Date.now() }, card)) });
  await fsRest('PATCH', 'codes/' + frMine(), { fields: fsFields({ uid: fbUser.uid, name: card.name, pic: card.pic }) });
  LS.set('frPub', sig);
}
// my friend code: made once, kept in the account's settings
async function frEnsureCode() {
  if (!fbUser) return '';
  if (frMine()) { frPublish().catch(() => {}); return frMine(); }
  for (let i = 0; i < 5; i++) {
    const a = new Uint8Array(8); crypto.getRandomValues(a);
    const c = Array.from(a, b => FR_ALPHA[b % 32]).join('');
    try {
      await fsRest('POST', ':commit', { writes: [{ update: { name: fsDocPath('codes/' + c), fields: fsFields({ uid: fbUser.uid, name: profileName() || '', pic: '' }) }, currentDocument: { exists: false } }] });
      setProfile({ fcode: c });
      await frPublish(true);
      return c;
    } catch (e) { if (!/firestore (400|409)/.test(String(e.message))) throw e; }   // that code is taken: try another
  }
  throw new Error('code');
}
async function frRefresh(force) {
  if (!fbUser || frBusy || (!force && Date.now() - frState.got < 60000)) return;
  frBusy = true;
  try {
    const me = fbUser.uid, old = {}; frState.list.forEach(x => { old[x.uid] = x; });
    const ids = (await fsList('fr/' + me + '/f')).map(x => x._id);
    const list = [];
    await Promise.all(ids.map(async uid => {
      try {
        const p = await fsRest('GET', 'profiles/' + uid);
        list.push(Object.assign({ uid, name: '', pic: '', pp: '' }, old[uid] || {}, p ? fsPlain(p) : {}, { uid }));
      } catch (e) {
        if (/firestore 403/.test(String(e.message))) fsRest('DELETE', 'fr/' + me + '/f/' + uid).catch(() => {});   // they removed me: drop them on my side too
        else if (old[uid]) list.push(old[uid]);
      }
    }));
    list.sort((a, b) => String(a.name).localeCompare(String(b.name), 'th'));
    const reqs = (await fsList('reqs/' + me + '/in')).map(x => ({ uid: x._id, name: x.name || '', pic: x.pic || '', at: x.at || 0 })).filter(x => !ids.includes(x.uid)).sort((a, b) => b.at - a.at);
    const keep = [];
    for (const o of frOut) {
      if (ids.includes(o.uid)) continue;
      try { if (await fsRest('GET', 'reqs/' + o.uid + '/in/' + me)) keep.push(o); } catch (e) { keep.push(o); }
    }
    frOut = keep;
    frState = { list, reqs, got: Date.now() };
    frSave();
    await shPull().catch(() => {});
    await shSync();
    await grRefresh();
    if (LS.get('fPend', '') && FR_PAGES[ui.page] !== 1) { frCodeIn = frFmt(LS.get('fPend', '')); LS.set('fPend', ''); showPage('fadd'); return; }
    render();
  } catch (e) { /* offline: keep the copy we have */ }
  finally { frBusy = false; }
}
setInterval(() => { if (fbUser && !document.hidden) frRefresh(FR_PAGES[ui.page] === 1); }, 120000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) frRefresh(); });
// a friend's link (…/#f=CODE) opened this app: remember the code, and open Add friend once signed in
{ const m = String(location.hash || '').match(/#f=([A-Za-z0-9-]{8,9})/); if (m) { LS.set('fPend', frClean(m[1])); try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} } }
async function frSend() {
  const th = curLang() === 'th', c = frClean(frCodeIn);
  if (c.length !== 8) { toast(th ? 'ใส่โค้ดเพื่อน 8 ตัว' : 'Type your friend’s 8-character code'); return; }
  if (c === frMine()) { toast(th ? 'นี่คือโค้ดของคุณเอง' : 'That’s your own code'); return; }
  try {
    const d = await fsRest('GET', 'codes/' + c);
    if (!d) { toast(th ? 'ไม่พบโค้ดนี้' : 'No one has this code'); return; }
    const who = fsPlain(d);
    if (who.uid === fbUser.uid) { toast(th ? 'นี่คือโค้ดของคุณเอง' : 'That’s your own code'); return; }
    if (frState.list.some(x => x.uid === who.uid)) { toast(th ? 'เป็นเพื่อนกันอยู่แล้ว' : 'You’re already friends'); return; }
    const nm = who.name || (th ? 'เพื่อน' : 'this person');
    const r = await askAlert(th ? 'แอด ' + nm + ' เป็นเพื่อน?' : 'Add ' + nm + ' as a friend?', th ? 'เมื่อเขากดยอมรับ คุณทั้งสองจะเห็นชื่อ รูป และเบอร์พร้อมเพย์ของกันและกัน' : 'Once they accept, you both see each other’s name, photo and PromptPay number.',
      [{ id: 'ok', title: th ? 'ส่งคำขอ' : 'Send request' }, { id: 'no', title: th ? 'ยกเลิก' : 'Cancel', style: 'cancel' }]);
    if (r !== 'ok') return;
    await frEnsureCode();
    if (frState.reqs.some(x => x.uid === who.uid)) { await frAccept(who.uid); frCodeIn = ''; return; }   // they asked me already
    try {
      await fsRest('POST', ':commit', { writes: [{ update: { name: fsDocPath('reqs/' + who.uid + '/in/' + fbUser.uid), fields: fsFields({ name: profileName() || '', pic: await frPic(), code: c, at: Date.now() }) }, currentDocument: { exists: false } }] });
    } catch (e) { if (!/firestore (400|403|409)/.test(String(e.message))) throw e; }   // sent before: it is still waiting
    frNotify(who.uid, 'req');
    frOut = frOut.filter(x => x.uid !== who.uid).concat([{ uid: who.uid, name: who.name || '', pic: who.pic || '', at: Date.now() }]);
    frCodeIn = ''; frSave(); toast(th ? '✓ ส่งคำขอแล้ว' : '✓ Request sent'); showPage('friends');
  } catch (e) { toast(th ? 'ส่งไม่สำเร็จ ลองใหม่อีกครั้ง' : 'Couldn’t send. Try again.'); }
}
async function frAccept(uid) {
  const th = curLang() === 'th', me = fbUser.uid, at = Date.now();
  try {
    await frEnsureCode();
    await fsRest('POST', ':commit', { writes: [
      { update: { name: fsDocPath('fr/' + me + '/f/' + uid), fields: fsFields({ at }) } },
      { update: { name: fsDocPath('fr/' + uid + '/f/' + me), fields: fsFields({ at }) } },
      { delete: fsDocPath('reqs/' + me + '/in/' + uid) }] });
    if (frOut.some(x => x.uid === uid)) fsRest('DELETE', 'reqs/' + uid + '/in/' + me).catch(() => {});
    frNotify(uid, 'acc');
    const r = frState.reqs.find(x => x.uid === uid) || { uid };
    frState.reqs = frState.reqs.filter(x => x.uid !== uid);
    frOut = frOut.filter(x => x.uid !== uid);
    frState.list = frState.list.concat([{ uid, name: r.name || '', pic: r.pic || '', pp: '' }]);
    frSave(); toast(th ? '✓ เป็นเพื่อนกันแล้ว' : '✓ You’re now friends'); render();
    frRefresh(true);
  } catch (e) { toast(th ? 'ยอมรับไม่สำเร็จ ลองใหม่อีกครั้ง' : 'Couldn’t accept. Try again.'); }
}
async function frDecline(uid) {
  try { await fsRest('DELETE', 'reqs/' + fbUser.uid + '/in/' + uid); } catch (e) { toast(curLang() === 'th' ? 'ลบไม่สำเร็จ' : 'Couldn’t remove it'); return; }
  frState.reqs = frState.reqs.filter(x => x.uid !== uid); frSave(); render();
}
async function frCancel(uid) {
  try { await fsRest('DELETE', 'reqs/' + uid + '/in/' + fbUser.uid); } catch (e) { toast(curLang() === 'th' ? 'ยกเลิกไม่สำเร็จ' : 'Couldn’t cancel'); return; }
  frOut = frOut.filter(x => x.uid !== uid); frSave(); render();
}
async function frRemove(uid) {
  const th = curLang() === 'th', f = frState.list.find(x => x.uid === uid) || {};
  const r = await askAlert(th ? 'ลบ ' + (f.name || 'เพื่อน') + ' ออกจากเพื่อน?' : 'Remove ' + (f.name || 'this friend') + '?', th ? 'คุณทั้งสองจะไม่เห็นข้อมูลของกันและกันอีก' : 'You will no longer see each other’s details.',
    [{ id: 'del', title: th ? 'ลบ' : 'Remove', style: 'destructive' }, { id: 'no', title: th ? 'ยกเลิก' : 'Cancel', style: 'cancel' }]);
  if (r !== 'del') return;
  try {
    await fsRest('POST', ':commit', { writes: [{ delete: fsDocPath('fr/' + fbUser.uid + '/f/' + uid) }, { delete: fsDocPath('fr/' + uid + '/f/' + fbUser.uid) }] });
  } catch (e) { toast(th ? 'ลบไม่สำเร็จ ลองใหม่อีกครั้ง' : 'Couldn’t remove. Try again.'); return; }
  frState.list = frState.list.filter(x => x.uid !== uid); frSave(); showPage('friends');
}
async function frShare() {
  const th = curLang() === 'th', c = frMine(); if (!c) return;
  const text = (th ? 'แอดเพื่อนกับฉันใน Lemoney ด้วยโค้ด ' : 'Add me as a friend on Lemoney with the code ') + frFmt(c);
  try { if (navigator.share) { await navigator.share({ text, url: FR_LINK + c }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(text + ' ' + FR_LINK + c); toast(th ? '✓ คัดลอกลิงก์แล้ว' : '✓ Link copied'); } catch (e) { toast(frFmt(c)); }
}
const frQR = data => { try { if (typeof window.qrcode !== 'function') return ''; const q = window.qrcode(0, 'M'); q.addData(data, 'Byte'); q.make(); return q.createDataURL(8, 2); } catch (e) { return ''; } };
const frRow = (x, extra) => Object.assign({ type: 'row', title: x.name || (curLang() === 'th' ? 'ไม่มีชื่อ' : 'No name') }, x.pic ? { logo: x.pic } : { av: x.name || '?' }, extra || {});
const frSignIn = th => [{ rows: [{ type: 'empty', text: th ? 'เข้าสู่ระบบก่อน ถึงจะแอดเพื่อนได้' : 'Sign in to add friends', mascot: 'wonder' }, { type: 'button', id: 'fsignin', title: th ? 'เข้าสู่ระบบ' : 'Sign in', glass: true }] }];
function friendsModel(colors) {
  const th = curLang() === 'th';
  if (!fbUser) return { page: 'friends', colors, sections: frSignIn(th) };
  const secs = [];
  secs.push({ header: { title: th ? 'เพื่อน' : 'Friends', action: { id: 'fadd', title: th ? '+ แอดเพื่อน' : '+ Add' } },
    footer: frState.list.length ? (th ? 'เพื่อนเห็นแค่ชื่อ รูป และเบอร์พร้อมเพย์ของคุณ' : 'Friends see only your name, photo and PromptPay number.') : '',
    rows: frState.list.length ? frState.list.map(x => frRow(x, { id: 'f:' + x.uid, tap: true, sub: x.pp ? (th ? 'พร้อมเพย์ ' : 'PromptPay ') + '•••' + String(x.pp).slice(-4) : '', chevron: 'right' }))
      : [{ type: 'empty', text: th ? 'ยังไม่มีเพื่อน กด + แอดเพื่อน แล้วส่งโค้ดของคุณให้เพื่อน' : 'No friends yet. Tap + Add and send your code to a friend.', mascot: 'wave' }] });
  if (frOut.length) secs.push({ header: { title: th ? 'รอเพื่อนตอบรับ' : 'Waiting for a reply' },
    rows: frOut.map(x => frRow(x, { id: 'fo:' + x.uid, sub: th ? 'ส่งคำขอแล้ว' : 'Request sent', button: { id: 'fx:' + x.uid, title: th ? 'ยกเลิก' : 'Cancel' } })) });
  return { page: 'friends', colors, sections: secs };
}
function faddModel(colors) {
  const th = curLang() === 'th';
  if (!fbUser) return { page: 'fadd', colors, sections: frSignIn(th) };
  const c = frMine(), secs = [];
  if (c) secs.push({ header: { title: th ? 'โค้ดของคุณ' : 'Your code' }, footer: th ? 'ให้เพื่อนสแกน QR ด้วยกล้องมือถือ หรือพิมพ์โค้ดนี้ในหน้าแอดเพื่อน' : 'Your friend scans the QR with their phone camera, or types this code on their Add friend page.',
    rows: [{ type: 'photo', id: 'fqr', photo: frQR(FR_LINK + c), fit: true }, { type: 'row', id: 'fcode', title: frFmt(c), button: { id: 'fshare', title: th ? 'แชร์' : 'Share' } }] });
  else secs.push({ rows: [{ type: 'empty', text: th ? 'กำลังสร้างโค้ดของคุณ…' : 'Making your code…', mascot: 'wonder' }] });
  secs.push({ header: { title: th ? 'แอดเพื่อนด้วยโค้ด' : 'Add with a code' }, rows: [{ type: 'field', id: 'fcodein', left: true, kbd: 'text', value: frCodeIn, placeholder: th ? 'เช่น ABCD-2345' : 'e.g. ABCD-2345' }] });
  secs.push({ footer: th ? 'เมื่อเพื่อนกดยอมรับ คุณทั้งสองจะเห็นชื่อ รูป และเบอร์พร้อมเพย์ของกันและกัน ไม่เห็นรายการหรือยอดเงินของกัน' : 'Once they accept, you both see each other’s name, photo and PromptPay number. Never your entries or balances.',
    rows: [{ type: 'button', id: 'fsend', title: th ? 'ส่งคำขอเป็นเพื่อน' : 'Send friend request', glass: true }] });
  return { page: 'fadd', colors, sections: secs };
}
function friendModel(colors) {
  const th = curLang() === 'th', f = frState.list.find(x => x.uid === frSel);
  if (!f) return { page: 'friend', colors, sections: [{ rows: [{ type: 'empty', text: th ? 'ไม่พบเพื่อนคนนี้' : 'Friend not found' }] }] };
  const secs = [{ rows: [{ type: 'avatar', id: 'favatar', photo: f.pic || '', av: f.name || '', name: f.name || '' }] }];
  const pl = f.pp ? ppPayload(f.pp) : '';
  if (pl) secs.push({ header: { title: th ? 'พร้อมเพย์' : 'PromptPay' }, footer: th ? 'สแกนจากแอปธนาคารเพื่อโอนให้เพื่อน' : 'Scan it from a banking app to pay your friend.',
    rows: [{ type: 'photo', id: 'fpp', photo: frQR(pl), fit: true }, { type: 'row', title: th ? 'เบอร์พร้อมเพย์' : 'PromptPay number', value: '•••' + String(f.pp).slice(-4), vk: 'muted', light: true }] });
  else secs.push({ rows: [{ type: 'note', text: th ? 'เพื่อนยังไม่ได้ใส่เบอร์พร้อมเพย์' : 'Your friend hasn’t added a PromptPay number yet.' }] });
  secs.push({ rows: [{ type: 'button', id: 'fdel', title: th ? 'ลบเพื่อน' : 'Remove friend', style: 'danger', glass: true }] });
  return { page: 'friend', colors, sections: secs };
}
/* ---- pay a friend: their PromptPay QR with the amount in it, the number to copy, then "I paid" ---- */
let fpay = null;   // { uid, amt, sid (one item, or '' for everything owed to them), from, person }
const frPP = uid => { const f = frState.list.find(x => x.uid === uid); return f && f.pp && ppPayload(f.pp, 1) ? String(f.pp) : ''; };
function openFriendPay(uid, amt, sid) { fpay = { uid, amt: r2(Math.abs(amt)), sid: sid || '', from: ui.page, person: ui.person }; showPage('fpay'); }
const ppFmt = n => { n = String(n).replace(/\D/g, ''); return n.length === 10 ? n.slice(0, 3) + '-' + n.slice(3, 6) + '-' + n.slice(6) : n.length === 13 ? n[0] + '-' + n.slice(1, 5) + '-' + n.slice(5, 10) + '-' + n.slice(10, 12) + '-' + n[12] : n; };
function fpayModel(colors) {
  const th = curLang() === 'th', f = fpay && frState.list.find(x => x.uid === fpay.uid);
  if (!f) return { page: 'fpay', colors, sections: [{ rows: [{ type: 'empty', text: th ? 'ไม่พบเพื่อนคนนี้' : 'Friend not found' }] }] };
  const who = f.name || (th ? 'เพื่อน' : 'your friend'), pp = frPP(f.uid);
  const secs = [{ rows: [{ type: 'avatar', id: 'fpavatar', photo: f.pic || '', av: f.name || '', name: (th ? 'จ่ายให้ ' : 'Pay ') + who + ' ' + baht(fpay.amt) }] }];
  if (!pp) { secs.push({ rows: [{ type: 'note', text: th ? who + ' ยังไม่ได้ใส่เบอร์พร้อมเพย์ในโปรไฟล์ ทักไปขอเลขบัญชีได้เลย' : who + ' hasn’t added a PromptPay number yet. Ask them for their account.' }] }); }
  else secs.push({ header: { title: th ? 'สแกนจ่าย' : 'Scan to pay' }, footer: th ? 'สแกนจากแอปธนาคาร ยอดจะใส่ไว้ให้แล้ว หรือคัดลอกเบอร์ไปโอนเอง' : 'Scan it from a banking app, the amount is already in it. Or copy the number and transfer.',
    rows: [{ type: 'photo', id: 'fpqr', photo: frQR(ppPayload(pp, fpay.amt)), fit: true },
      { type: 'row', id: 'fpnum', title: th ? 'เบอร์พร้อมเพย์' : 'PromptPay number', sub: ppFmt(pp), button: { id: 'fpcopy', title: th ? 'คัดลอก' : 'Copy' } },
      { type: 'row', id: 'fpamt', title: th ? 'ยอด' : 'Amount', sub: baht(fpay.amt), button: { id: 'fpcamt', title: th ? 'คัดลอก' : 'Copy' } }] });
  secs.push({ footer: fpay.g ? (th ? 'โอนแล้วกด "ฉันจ่ายแล้ว" เพื่อบันทึกในกลุ่ม ทุกคนในกลุ่มจะเห็น' : 'Once you’ve paid, tap “I paid” to record it in the group, for everyone to see.')
      : th ? 'โอนแล้วกด "ฉันจ่ายแล้ว" ' + who + ' จะได้แจ้งเตือนให้ยืนยัน' : 'Once you’ve paid, tap “I paid”. ' + who + ' gets a notification to confirm it.',
    rows: [{ type: 'button', id: 'fpdone', title: th ? 'ฉันจ่ายแล้ว' : 'I paid', glass: true }] });
  return { page: 'fpay', colors, sections: secs };
}
async function fpayCopy(text, what) {
  const th = curLang() === 'th';
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch (e) {
    try { const t = document.createElement('textarea'); t.value = text; t.setAttribute('readonly', ''); t.style.cssText = 'position:fixed;opacity:0;top:0'; document.body.appendChild(t); t.select(); ok = document.execCommand('copy'); t.remove(); } catch (e2) { /* shown below */ }
  }
  toast(ok ? (th ? '✓ คัดลอก' + what + 'แล้ว' : '✓ ' + what + ' copied') : text);
}
async function fpayDone() {
  const th = curLang() === 'th'; if (!fpay) return;
  if (fpay.g) { grSel = fpay.g.gid; grOpenPay({ from: fpay.g.from, to: fpay.g.to, amt: fpay.amt }); return; }
  if (fpay.sid) { const v = shVirtual().find(x => x.sid === fpay.sid); if (v) openClaimForm(v); return; }
  // everything owed to this friend: items they sent are claimed in full (they confirm); items I added I mark paid myself
  const sent = shVirtual().filter(v => v.fuid === fpay.uid && !v.paid && !v.of && v.owed < 0 && v.cl !== 'p');
  const mine = debtsList().filter(e => e.fuid === fpay.uid && !e.paid && isItem(e) && e.owed < 0);
  if (sent.length) {
    const tot = r2(sent.reduce((a, v) => a - v.owed, 0)), who = frName(fpay.uid) || sent[0].person;
    const r = await askAlert(th ? 'แจ้ง ' + who + ' ว่าจ่ายแล้ว?' : 'Tell ' + who + ' you paid?', (th ? sent.length + ' รายการ · ' : sent.length + (sent.length === 1 ? ' item · ' : ' items · ')) + baht(tot),
      [{ id: 'ok', title: th ? 'แจ้ง' : 'Tell them', style: 'default' }, { id: 'x', title: th ? 'ยกเลิก' : 'Cancel', style: 'cancel' }]);
    if (r !== 'ok') return;
    for (const v of sent) await shClaim({ sid: v.sid, person: v.person, amount: String(Math.abs(v.owed)), date: todayStr(), acct: v.acct || (v.kind === 'split' && v.rx ? '' : dfDefaultAcct()) }, true);
    render(); toast(th ? '✓ แจ้ง ' + who + ' แล้ว รอยืนยัน' : '✓ Sent. Waiting for ' + who + ' to confirm');
  }
  if (mine.length) openPayForm(mine.map(e => e.id));
  else if (sent.length) goBack();
}
function notifsModel(colors) {
  const th = curLang() === 'th';
  if (!fbUser) return { page: 'notifs', colors, sections: frSignIn(th) };
  const secs = [];
  if (frState.reqs.length) secs.push({ header: { title: th ? 'คำขอเป็นเพื่อน' : 'Friend requests' }, footer: th ? 'แตะที่ชื่อเพื่อปฏิเสธ' : 'Tap a name to decline.',
    rows: frState.reqs.map(x => frRow(x, { id: 'fr:' + x.uid, tap: true, sub: th ? 'อยากเป็นเพื่อนกับคุณ' : 'wants to be your friend', button: { id: 'fa:' + x.uid, title: th ? 'ยอมรับ' : 'Accept' } })) });
  // items friends sent: the newest first; the ones not seen yet carry a dot
  const unseen = new Set(shUnseen().map(d => d.id));
  const items = shInbox.slice().sort((a, b) => (unseen.has(b.id) - unseen.has(a.id)) || b.at - a.at).slice(0, 30);
  if (items.length) secs.push({ header: { title: th ? 'หนี้กับเพื่อน' : 'Debts with friends' }, footer: th ? 'แตะเพื่อบันทึกเป็นรายจ่าย บันทึกเงินเข้า หรือกดว่าไม่ใช่ของคุณ' : 'Tap one to record it as an expense, record the money, or say it isn’t yours.',
    rows: items.map(d => { const f = frState.list.find(x => x.uid === d.from) || { name: d.fname };
      return frRow(f, { id: 'sh:' + d.id, tap: true, title: (unseen.has(d.id) ? '• ' : '') + shLine(d, th), sub: (d.date ? F_DM.format(parseYmd(d.date)) : '') + (d.ed ? (th ? ' · แก้ไขแล้ว' : ' · edited') : '') }); }) });
  // on my side: friends who say they paid (waiting for me), and items they said are not theirs
  const claims = shClaims();
  if (claims.length) secs.unshift({ header: { title: th ? 'รอคุณยืนยัน' : 'Waiting for you' }, footer: th ? 'แตะเพื่อยืนยันว่าได้รับแล้ว หรือบอกว่ายังไม่ได้รับ' : 'Tap one to confirm it, or to say it hasn’t arrived.',
    rows: claims.map(e => { const f = frState.list.find(x => x.uid === e.fuid) || { name: e.person }, r = shR(e.id), who = f.name || e.person;
      return frRow(f, { id: 'sc:' + e.id, tap: true, title: '• ' + (r.cx ? (th ? who + ' ขอหักลบ ' : who + ' asks to cancel out ') : e.owed > 0 ? (th ? who + ' บอกว่าจ่ายแล้ว ' : who + ' says they paid ') : (th ? who + ' บอกว่าได้รับเงินแล้ว ' : who + ' says they got ')) + baht(r.camt || Math.abs(e.owed)) + ' · ' + itemTitle(e),
        sub: r.cdate ? F_DM.format(parseYmd(r.cdate)) : '' }); }) });
  const newNo = new Set(shDeclinedNew().map(e => e.id));
  const declined = debtsList().filter(e => e.fuid && e.fs && shR(e.id).st === 'no').sort((a, b) => newNo.has(b.id) - newNo.has(a.id) || String(b.date).localeCompare(String(a.date))).slice(0, 10);
  if (declined.length) secs.push({ header: { title: th ? 'เพื่อนบอกว่าไม่ใช่ของเขา' : 'Friends said not theirs' }, footer: th ? 'รายการยังอยู่ในหน้าหนี้ของคุณ แก้หรือลบได้' : 'They stay in your Debts; edit or delete them there.',
    rows: declined.map(e => { const f = frState.list.find(x => x.uid === e.fuid) || { name: e.person };
      return frRow(f, { id: 'sd:' + e.id, tap: true, title: (newNo.has(e.id) ? '• ' : '') + itemTitle(e) + ' · ' + baht(Math.abs(e.owed)), sub: e.date ? F_DM.format(parseYmd(e.date)) : '' }); }) });
  const gnew = grUnseen();
  if (gnew.length) secs.push({ header: { title: th ? 'กลุ่ม' : 'Groups' }, rows: gnew.map(g => { const n = grNew(g), f = frState.list.find(x => x.uid === g.o) || { name: (g.mem['u' + g.o] || {}).n || '' };
    return frRow(f, { id: 'gn:' + g.id, tap: true, title: '• ' + (n < 0 ? (th ? (f.name || '') + ' เพิ่มคุณเข้ากลุ่ม ' + g.name : (f.name || 'Someone') + ' added you to ' + g.name) : (th ? g.name + ' มีรายการใหม่ ' + n + ' รายการ' : g.name + ': ' + n + ' new')), chevron: 'right' }); }) });
  if (!secs.length) secs.push({ rows: [{ type: 'empty', text: th ? 'ยังไม่มีแจ้งเตือน' : 'Nothing new', mascot: 'sleepy' }] });
  return { page: 'notifs', colors, sections: secs };
}
function friendsScreen(colors) {
  if (ui.page === 'friends') return friendsModel(colors);
  if (ui.page === 'fadd') return faddModel(colors);
  if (ui.page === 'friend') return friendModel(colors);
  if (ui.page === 'fpay') return fpayModel(colors);
  if (ui.page === 'group') return groupModel(colors);
  return notifsModel(colors);
}
function openFriendsPage(name) {
  if (name === 'fadd' && fbUser && !frMine()) frEnsureCode().then(() => render()).catch(() => toast(curLang() === 'th' ? 'สร้างโค้ดไม่สำเร็จ ลองใหม่อีกครั้ง' : 'Couldn’t make your code. Try again.'));
  if (fbUser) { frRefresh(true); frPublish().catch(() => {}); }
  showPage(name);
}
async function friendsAction(kind, v) {
  if (ui.page === 'group') { groupAction(kind, v); return; }
  const o = (v && typeof v === 'object') ? v : {}, s = String(typeof v === 'string' ? v : o.id || '');
  if (kind === 'field' && o.id === 'fcodein') { frCodeIn = String(o.v || ''); return; }
  if (kind === 'action' && v === 'fadd') { openFriendsPage('fadd'); return; }
  if (kind === 'button') {
    if (s === 'fsignin') { openSettings('account'); return; }
    if (s === 'fsend') { frSend(); return; }
    if (s === 'fshare') { frShare(); return; }
    if (s === 'fdel') { frRemove(frSel); return; }
    if (s === 'fpcopy') { fpayCopy(frPP(fpay && fpay.uid), curLang() === 'th' ? 'เบอร์' : 'Number'); return; }
    if (s === 'fpcamt') { fpayCopy(String(fpay ? fpay.amt : ''), curLang() === 'th' ? 'ยอด' : 'Amount'); return; }
    if (s === 'fpdone') { fpayDone(); return; }
    if (s.indexOf('fa:') === 0) { frAccept(s.slice(3)); return; }
    if (s.indexOf('fx:') === 0) { frCancel(s.slice(3)); return; }
  }
  if (kind === 'row') {
    if (s.indexOf('f:') === 0) { frSel = s.slice(2); showPage('friend'); return; }
    if (s.indexOf('sc:') === 0) { shConfirmClaim(s.slice(3)); return; }
    if (s.indexOf('gn:') === 0) { openGroup(s.slice(3)); return; }
    if (s.indexOf('sd:') === 0) { showItemDetail(s.slice(3)); return; }
    if (s.indexOf('sh:') === 0) { const v = shVirtual().find(x => x.sid === s.slice(3)); if (v) shItemDetail(v); return; }
    if (s.indexOf('fr:') === 0) {
      const uid = s.slice(3), x = frState.reqs.find(r => r.uid === uid) || {}, th = curLang() === 'th';
      const r = await askAlert(x.name || (th ? 'คำขอเป็นเพื่อน' : 'Friend request'), th ? 'อยากเป็นเพื่อนกับคุณ' : 'wants to be your friend',
        [{ id: 'ok', title: th ? 'ยอมรับ' : 'Accept' }, { id: 'no', title: th ? 'ปฏิเสธ' : 'Decline', style: 'destructive' }, { id: 'x', title: th ? 'ไว้ก่อน' : 'Not now', style: 'cancel' }]);
      if (r === 'ok') frAccept(uid); else if (r === 'no') frDecline(uid);
    }
  }
}

/* ---------- debts shared with friends (Friends, part 2) ----------
   A debt item with a friend (e.fuid) and sharing on (e.fs) is mirrored to shared/{item id}:
     { from, to, fname, kind, owed, what, cat, date, paid, pdate, at, ed, st }
   owed is from the sender's side (> 0: the friend owes the sender). Only the two of them can read it; only the sender changes it,
   except st, which the friend sets to 'no' ("not mine"). The friend's app shows it as an item of its own (shVirtual), never saved
   into their settings. What is sent: their amount, the note, the category and the date; never the whole bill, the others who
   shared it, or the account it was paid from. */
const SH_KIND_FLIP = { lend: 'borrow', borrow: 'lend', split: 'split' };
let shInbox = LS.get('shIn', []), shMine = LS.get('shMine', {}), shBusy = false, shTimer = 0;
const shMeta = () => LS.get('shMeta', {});   // what this person did with an item sent to them: { id: { acct, rec } }
function shMetaSet(id, o) { const m = shMeta(); m[id] = Object.assign({}, m[id] || {}, o); LS.set('shMeta', m); }
const frName = uid => { const f = frState.list.find(x => x.uid === uid); return f && f.name ? f.name : ''; };
const shDocOf = e => ({ from: fbUser.uid, to: e.fuid, fname: profileName() || '', kind: e.kind, owed: r2(Number(e.owed) || 0), what: String(e.what || e.note || '').slice(0, 80),
  cat: String(e.cat || '').slice(0, 40), date: String(e.date || ''), paid: e.paid ? 1 : 0, pdate: String(e.paidDate || ''), at: Date.parse(e.createdAt) || Date.now(),
  pt: r2(Number(e.pt) || 0), of: String(e.of || ''), ox: e.ox ? 1 : 0 });
// the fields the sender writes; st (not mine) and cl/camt/cdate (the friend says it is paid) are the friend's, so a sync never overwrites them
const SH_OWN = ['from', 'to', 'fname', 'kind', 'owed', 'what', 'cat', 'date', 'paid', 'pdate', 'at', 'ed', 'pt', 'of', 'ox'];
const shMask = keys => '?' + keys.map(k => 'updateMask.fieldPaths=' + k).join('&');
// what the friend did with an item I sent: { st, cl, camt, cdate } (an older copy kept only st as a string)
const shR = id => { const v = shMine[id]; return typeof v === 'string' ? { st: v } : (v || {}); };
async function fsQuery(field, val) {
  const r = await fsRest('POST', ':runQuery', { structuredQuery: { from: [{ collectionId: 'shared' }], where: { fieldFilter: { field: { fieldPath: field }, op: 'EQUAL', value: { stringValue: val } } } } });
  return (Array.isArray(r) ? r : []).filter(x => x.document).map(x => fsPlain(x.document));
}
// send what changed: new and edited items go up, deleted ones come down; read which ones the friend said are not theirs
async function shSync() {
  if (!fbUser || !settingsPulled || shBusy) return;
  shBusy = true;
  try {
    const remote = {}; (await fsQuery('from', fbUser.uid)).forEach(d => { remote[d._id] = d; });
    const local = debtsList().filter(e => e.fuid && e.fs && isItem(e)), news = { debt: [], paid: [] };
    const keys = ['to', 'kind', 'owed', 'what', 'cat', 'date', 'paid', 'pdate', 'pt', 'of', 'ox'];
    const val = (d, k) => (k === 'pt' || k === 'owed' || k === 'ox') ? String(Number(d[k]) || 0) : String(d[k] == null ? '' : d[k]);
    for (const e of local) {
      const want = shDocOf(e), have = remote[e.id];
      if (have && keys.every(k => val(have, k) === val(want, k))) continue;
      // "edited" means the total or the date changed; a part paid back is not an edit
      want.ed = have && (r2((Number(have.owed) || 0) + (Number(have.pt) || 0)) !== r2(want.owed + want.pt) || have.date !== want.date) ? 1 : (have ? Number(have.ed) || 0 : 0);
      const mask = SH_OWN.slice();
      if (!have) { want.st = 'open'; want.cl = ''; mask.push('st', 'cl'); }
      else if (have.cl === 'p' && (want.paid || val(have, 'pt') !== val(want, 'pt'))) { want.cl = ''; mask.push('cl'); if (remote[e.id]) remote[e.id].cl = ''; }   // their "I paid" has been taken in
      try {
        await fsRest('PATCH', 'shared/' + e.id + shMask(mask), { fields: fsFields(want) });
        if (!have) news.debt.push(want.to); else if (want.paid && !have.paid) news.paid.push(want.to);
      } catch (err) { /* not friends any more: it stays on this device only */ }
    }
    if (news.debt.length) frNotify(news.debt, 'debt');
    if (news.paid.length) frNotify(news.paid, 'paid');
    const ids = new Set(local.map(e => e.id));
    for (const id of Object.keys(remote)) if (!ids.has(id)) await fsRest('DELETE', 'shared/' + id).catch(() => {});
    const mine = {}; Object.keys(remote).forEach(id => { const d = remote[id]; if (ids.has(id)) mine[id] = { st: d.st || 'open', cl: d.cl || '', camt: Number(d.camt) || 0, cdate: d.cdate || '', cx: Number(d.cx) || 0 }; });
    shMine = mine; LS.set('shMine', shMine);
  } catch (e) { /* offline */ }
  finally { shBusy = false; }
}
const shSoon = () => { clearTimeout(shTimer); shTimer = setTimeout(() => shSync().then(() => render()), 1200); };
async function shPull() {
  if (!fbUser) return;
  const list = (await fsQuery('to', fbUser.uid)).filter(d => d.st !== 'no');
  shInbox = list.map(d => ({ id: d._id, from: d.from, fname: d.fname || '', kind: d.kind, owed: Number(d.owed) || 0, what: d.what || '', cat: d.cat || '', date: d.date || '',
    paid: !!d.paid, pdate: d.pdate || '', at: Number(d.at) || 0, ed: !!Number(d.ed), pt: Number(d.pt) || 0, of: d.of || '', cl: d.cl || '', camt: Number(d.camt) || 0, cdate: d.cdate || '', cx: Number(d.cx) || 0, ox: Number(d.ox) || 0 }));
  LS.set('shIn', shInbox);
  shOffCheck();
}
// an item a friend sent, as this person's own debt item (the friend's side flipped)
function shVirtual() {
  const meta = shMeta();
  return shInbox.map(d => { const m = meta[d.of || d.id] || {};   // a part paid back keeps the account its whole item was recorded on
    return { id: 's:' + d.id, sid: d.id, person: frName(d.from) || d.fname || '?', fuid: d.from, owed: -d.owed, kind: SH_KIND_FLIP[d.kind] || 'split', what: d.what, note: d.what,
      cat: d.cat, date: d.date, paid: d.paid, paidDate: d.pdate, paidAcct: d.paid ? (m.pacct || m.acct || '') : '', createdAt: new Date(d.at).toISOString(), with: [], acct: m.acct || '',
      inbox: 1, ed: d.ed, rec: !!m.rec, rx: !!m.rx, pt: d.pt, of: d.of, cl: d.cl, camt: d.camt, cx: d.cx, ox: d.ox }; });
}
const debtsAll = () => debtsList().concat(shVirtual());
// new or changed items count on the bell until Notifications is opened
const shKey = d => d.id + '|' + d.owed + '|' + d.date + (d.paid ? '|p' : '') + (d.cl === 'r' ? '|r' : '');
const shUnseen = () => { const seen = new Set(LS.get('shSeen', [])); return shInbox.filter(d => !seen.has(shKey(d))); };
// on my side: friends who say they paid (until I take it in or say no) and items they said are not theirs (until seen)
const shClaims = () => debtsList().filter(e => e.fuid && e.fs && !e.paid && shR(e.id).cl === 'p');
const shOutKey = e => e.id + '|no';
const shDeclinedNew = () => { const seen = new Set(LS.get('shSeenOut', [])); return debtsList().filter(e => e.fuid && e.fs && shR(e.id).st === 'no' && !seen.has(shOutKey(e))); };
const shMarkSeen = () => { LS.set('shSeen', shInbox.map(shKey)); LS.set('shSeenOut', debtsList().filter(e => e.fuid && shR(e.id).st === 'no').map(shOutKey)); };
function shLine(d, th) {
  const who = frName(d.from) || d.fname || (th ? 'เพื่อน' : 'A friend'), a = baht(Math.abs(d.owed)), w = d.what ? ' · ' + d.what : '';
  if (d.paid && d.ox) return th ? who + ' หักลบ ' + a + ' กับที่เขาค้างคุณ' + w : who + ' cancelled out ' + a + ' against what they owe you' + w;
  if (d.paid && d.of) return th ? who + ' ได้รับที่คุณจ่ายแล้ว ' + a + w : who + ' got your payment of ' + a + w;
  if (!d.paid && d.cl === 'r' && d.cx) return th ? who + ' ไม่ยอมรับการหักลบ ' + baht(d.camt) + w : who + ' didn’t accept cancelling out ' + baht(d.camt) + w;
  if (!d.paid && d.cl === 'r') return th ? who + ' บอกว่ายังไม่ได้รับเงิน ' + baht(d.camt || Math.abs(d.owed)) + w : who + ' says they haven’t got ' + baht(d.camt || Math.abs(d.owed)) + ' yet' + w;
  if (d.paid) return th ? who + ' บันทึกว่าจ่ายครบแล้ว ' + a + w : who + ' marked ' + a + ' as paid' + w;
  if (d.kind === 'lend') return (th ? who + ' ให้คุณยืม ' : who + ' lent you ') + a + w;
  if (d.kind === 'borrow') return (th ? 'คุณให้ ' + who + ' ยืม ' : 'You lent ' + who + ' ') + a + w;
  if (d.owed > 0) return (th ? who + ' หารบิลกับคุณ ส่วนของคุณ ' : who + ' split a bill with you, your share ') + a + w;
  return (th ? who + ' บันทึกว่าค้างคุณ ' : who + ' owes you ') + a + w;
}
// "Record as expense": the Add page filled in with the amount, the note and the category (if this person has it)
let shRecPend = null;
function shRecordExpense(v) {
  const cats = settings.expense.map(x => parseItem(x).name), cat = cats.includes(v.cat) ? v.cat : '';
  shMetaSet(v.sid, { rec: 1 });
  shRecPend = { sid: v.of || v.sid, amt: Math.abs(v.owed) };   // counts as recorded (rx) only once the expense is saved
  fillFromTx({ type: 'expense', amount: Math.abs(v.owed), category: cat || NONE, note: v.what || '', method: 'account', account: ui.account });
  if (window.WEBUI && WEBUI.add) WEBUI.add();   // the web shows the Add form, not Home
  showPage('entry'); renderEntry();
}
async function shRecordMoney(v) {
  const th = curLang() === 'th', names = accountNames();
  const opts = names.slice(0, 6).map(n => ({ id: 'a:' + n, title: T(tn(n)) })).concat([{ id: 'a:' + CASH_KEY, title: th ? 'เงินสด' : 'Cash' }, { id: 'x', title: th ? 'ยกเลิก' : 'Cancel', style: 'cancel' }]);
  const out = v.owed > 0;   // you lent: money left your account
  const r = await askAlert(out ? (th ? 'เงินออกจากบัญชีไหน' : 'Money out from') : (th ? 'เงินเข้าบัญชีไหน' : 'Money in to'), baht(Math.abs(v.owed)) + (v.what ? ' · ' + v.what : ''), opts);
  if (!r || r === 'x') return;
  shMetaSet(v.sid, { acct: r.slice(2), rec: 1 }); render(); toast(th ? '✓ บันทึกแล้ว' : '✓ Recorded');
}
async function shNotMine(v) {
  const th = curLang() === 'th';
  const r = await askAlert(th ? 'ไม่ใช่ของคุณ?' : 'Not yours?', th ? 'รายการนี้จะหายจากหน้าหนี้ของคุณ และ ' + v.person + ' จะเห็นว่าคุณปฏิเสธ' : 'It leaves your Debts, and ' + v.person + ' sees that you declined it.',
    [{ id: 'no', title: th ? 'ไม่ใช่ของฉัน' : 'Not mine', style: 'destructive' }, { id: 'x', title: th ? 'ยกเลิก' : 'Cancel', style: 'cancel' }]);
  if (r !== 'no') return;
  try { await fsRest('PATCH', 'shared/' + v.sid + '?updateMask.fieldPaths=st', { fields: { st: { stringValue: 'no' } } }); }
  catch (e) { toast(th ? 'ไม่สำเร็จ ลองใหม่อีกครั้ง' : 'Couldn’t do that. Try again.'); return; }
  shInbox = shInbox.filter(d => d.id !== v.sid); LS.set('shIn', shInbox); render();
}
async function shItemDetail(v) {
  const th = curLang() === 'th';
  const lines = [shLine(shInbox.find(d => d.id === v.sid) || { from: v.fuid, owed: -v.owed, kind: SH_KIND_FLIP[v.kind], what: v.what, paid: v.paid }, th), F_FULL.format(parseYmd(v.date))];
  if (v.ed) lines.push(th ? 'แก้ไขแล้ว' : 'Edited');
  if (v.acct) lines.push((v.owed < 0 ? (th ? 'เงินเข้า ' : 'Money in to ') : (th ? 'เงินออกจาก ' : 'Money out from ')) + (v.acct === CASH_KEY ? (th ? 'เงินสด' : 'Cash') : T(tn(v.acct))));
  lines.push(th ? 'รายการนี้ ' + v.person + ' เป็นคนบันทึก แก้ได้เฉพาะ ' + v.person : v.person + ' added this item; only they can change it.');
  const btns = [];
  if (!v.paid && !v.of && v.kind === 'split' && v.owed < 0) btns.push({ id: 'exp', title: v.rec ? (th ? 'บันทึกเป็นรายจ่ายอีกครั้ง' : 'Record as expense again') : (th ? 'บันทึกเป็นรายจ่าย' : 'Record as expense') });
  if (!v.paid && !v.of && v.kind !== 'split' && !v.acct) btns.push({ id: 'money', title: v.owed < 0 ? (th ? 'บันทึกเงินเข้า' : 'Record money in') : (th ? 'บันทึกเงินออก' : 'Record money out') });
  if (!v.paid && !v.of) {
    if (v.pt) lines.push(th ? 'จ่ายแล้ว ' + baht(v.pt) + ' จาก ' + baht(v.pt + Math.abs(v.owed)) : baht(v.pt) + ' of ' + baht(v.pt + Math.abs(v.owed)) + ' paid');
    if (v.cl === 'p') lines.push(th ? 'รอ ' + v.person + ' ยืนยันว่าได้รับ ' + baht(v.camt) : 'Waiting for ' + v.person + ' to confirm ' + baht(v.camt));
    else if (v.cl === 'r') lines.push(th ? v.person + ' บอกว่ายังไม่ได้รับ ' + baht(v.camt) : v.person + ' says they haven’t got ' + baht(v.camt));
    if (v.cl !== 'p' && v.owed < 0 && frPP(v.fuid)) btns.push({ id: 'pp', title: th ? 'จ่ายด้วยพร้อมเพย์' : 'Pay with PromptPay', style: 'default' });
    if (v.cl !== 'p') btns.push({ id: 'claim', title: v.owed < 0 ? (th ? 'ฉันจ่ายแล้ว' : 'I paid') : (th ? 'ฉันได้รับเงินแล้ว' : 'I got the money') });
  }
  if (!v.of) btns.push({ id: 'no', title: th ? 'ไม่ใช่ของฉัน' : 'Not mine', style: 'destructive' });
  btns.push({ id: 'x', title: th ? 'ปิด' : 'Close', style: 'cancel' });
  const r = await askAlert(v.what || (th ? 'จาก ' : 'From ') + v.person, lines.join('\n'), btns);
  if (r === 'exp') shRecordExpense(v); else if (r === 'money') shRecordMoney(v); else if (r === 'no') shNotMine(v); else if (r === 'claim') openClaimForm(v); else if (r === 'pp') openFriendPay(v.fuid, v.owed, v.sid);
}
// settle items, all or part: [{ id, amt, acct, date, ox }]. Part of an item splits off as a paid item of its own (of: the item);
// ox: cancelled out against what is owed the other way, so no account moves
function settleItems(list) {
  let arr = debtsList();
  list.forEach(o => {
    const e = arr.find(x => x.id === o.id); if (!e || e.paid) return;
    const a = r2(Math.min(o.amt, Math.abs(e.owed))); if (!(a > 0)) return;
    const sg = e.owed < 0 ? -1 : 1, date = o.date || todayStr(), acct = o.ox ? '' : (o.acct || '');
    if (a >= Math.abs(e.owed) - 0.001) { arr = arr.map(x => x.id === e.id ? Object.assign({}, x, { paid: true, paidAcct: acct, paidDate: date }, o.ox ? { ox: 1 } : {}) : x); return; }
    const part = Object.assign({}, e, { id: uid(), owed: sg * a, paid: true, paidAcct: acct, paidDate: date, of: e.id, pt: 0, link: '', createdAt: new Date().toISOString() }, o.ox ? { ox: 1 } : {});
    arr = arr.map(x => x.id === e.id ? Object.assign({}, x, { owed: sg * r2(Math.abs(e.owed) - a), pt: r2((Number(x.pt) || 0) + a) }) : x).concat([part]);
  });
  saveDebts(arr);
}
/* ---- cancelling out: what someone owes you against what you owe them. Items on this device settle at once; items a friend
   sent are asked of them (a claim with cx: 1). Your own items paired with those wait (shOff) until the friend accepts. ---- */
const shOff = () => LS.get('shOff', []);
const shOffIds = () => new Set(shOff().flatMap(x => x.mine.map(m => m.id)));
function offsetPlan(p) {
  const pend = shOffIds();
  const un = p.entries.filter(e => !e.paid && isItem(e) && !(e.inbox && e.cl === 'p') && !pend.has(e.id));
  const order = (a, b) => (!!a.inbox - !!b.inbox) || String(a.date).localeCompare(String(b.date));
  const R = un.filter(e => e.owed > 0).sort(order), O = un.filter(e => e.owed < 0).sort(order);
  const r = r2(R.reduce((t, e) => t + e.owed, 0)), o = r2(O.reduce((t, e) => t - e.owed, 0));
  return { R, O, r, o, x: r2(Math.min(r, o)) };
}
async function offsetPerson(key) {
  const p = peopleStat().find(x => x.key === key); if (!p) return;
  const th = curLang() === 'th', pl = offsetPlan(p); if (!(pl.x > 0)) return;
  const friendAsk = pl.R.concat(pl.O).some(e => e.inbox);
  const left = r2(Math.abs(pl.r - pl.o)), after = !left ? (th ? 'ไม่เหลือค้างกันเลย' : 'Nothing left owing.') : pl.r > pl.o ? (th ? 'เหลือ ' + p.name + ' ค้างคุณ ' + baht(left) : p.name + ' still owes you ' + baht(left)) : (th ? 'เหลือคุณค้าง ' + p.name + ' ' + baht(left) : 'You still owe ' + p.name + ' ' + baht(left));
  const q = await askAlert(th ? 'หักลบ ' + baht(pl.x) + '?' : 'Cancel out ' + baht(pl.x) + '?',
    after + (friendAsk ? (th ? '\n' + p.name + ' จะได้แจ้งเตือนให้ยืนยันก่อน' : '\n' + p.name + ' is asked to accept it first.') : '') + (th ? '\nไม่มีเงินเข้าออกบัญชี' : '\nNo money moves.'),
    [{ id: 'ok', title: th ? 'หักลบ' : 'Cancel out', style: 'default' }, { id: 'x', title: th ? 'ยกเลิก' : 'Cancel', style: 'cancel' }]);
  if (q !== 'ok') return;
  // pair chunks: oldest first, items on this device before a friend's
  const qa = pl.R.map(e => ({ e, left: e.owed })), qb = pl.O.map(e => ({ e, left: -e.owed }));
  const now = [], claims = {}, pend = {};
  let i = 0, j = 0, rest = pl.x;
  while (rest > 0.001 && i < qa.length && j < qb.length) {
    const a = qa[i], b = qb[j], amt = r2(Math.min(a.left, b.left, rest));
    [[a, b], [b, a]].forEach(([me, other]) => {
      if (!me.e.inbox) { if (other.e.inbox) { (pend[other.e.sid] = pend[other.e.sid] || []).push({ id: me.e.id, amt }); } else now.push({ id: me.e.id, amt, ox: 1 }); }
      else claims[me.e.sid] = r2((claims[me.e.sid] || 0) + amt);
    });
    a.left = r2(a.left - amt); b.left = r2(b.left - amt); rest = r2(rest - amt);
    if (a.left <= 0.001) i++; if (b.left <= 0.001) j++;
  }
  const merged = {}; now.forEach(o => { merged[o.id] = r2((merged[o.id] || 0) + o.amt); });
  if (Object.keys(merged).length) settleItems(Object.keys(merged).map(id => ({ id, amt: merged[id], ox: 1 })));
  const off = shOff(), date = todayStr();
  for (const sid of Object.keys(claims)) {
    try { await fsRest('PATCH', 'shared/' + sid + shMask(['cl', 'camt', 'cdate', 'cx']), { fields: fsFields({ cl: 'p', camt: claims[sid], cdate: date, cx: 1 }) }); }
    catch (err) { toast(th ? 'ส่งให้เพื่อนไม่สำเร็จ ลองใหม่อีกครั้ง' : 'Couldn’t reach your friend. Try again.'); continue; }
    const d = shInbox.find(x => x.id === sid);
    if (d && d.from) frNotify(d.from, 'claim');
    shInbox = shInbox.map(x => x.id === sid ? Object.assign({}, x, { cl: 'p', camt: claims[sid], cdate: date, cx: 1 }) : x);
    if (pend[sid]) off.push({ sid, pt0: d ? Number(d.pt) || 0 : 0, mine: pend[sid] });
  }
  LS.set('shIn', shInbox); LS.set('shOff', off);
  render(); sync();
  toast(friendAsk ? (th ? '✓ ส่งให้ ' + p.name + ' ยืนยันแล้ว' : '✓ Sent to ' + p.name + ' to accept') : (th ? '✓ หักลบแล้ว' : '✓ Cancelled out'));
}
// after a pull: the friend accepted (their item went down or was paid) → settle my side; said no or it is gone → forget it
function shOffCheck() {
  const off = shOff(); if (!off.length) return;
  const keep = [], settle = [];
  off.forEach(o => {
    const d = shInbox.find(x => x.id === o.sid);
    if (!d || d.cl === 'r') return;
    if (d.cl !== 'p' && (d.paid || (Number(d.pt) || 0) > o.pt0 + 0.001)) { o.mine.forEach(m => settle.push({ id: m.id, amt: m.amt, ox: 1 })); return; }
    keep.push(o);
  });
  LS.set('shOff', keep);
  if (settle.length) settleItems(settle);
}
// an old name in Debts is a friend who now uses the app: their items join that friend (and can be sent to them)
async function linkPersonToFriend(key) {
  const p = peopleStat().find(x => x.key === key); if (!p || p.fuid) return;
  const th = curLang() === 'th';
  const opts = frState.list.slice(0, 8).map(f => ({ id: 'f:' + f.uid, title: '👥 ' + (f.name || '?') })).concat([{ id: 'x', title: th ? 'ยกเลิก' : 'Cancel', style: 'cancel' }]);
  const r = await askAlert(th ? p.name + ' คือเพื่อนคนไหน?' : 'Which friend is ' + p.name + '?', th ? 'รายการของ ' + p.name + ' ทั้งหมดจะไปอยู่กับเพื่อนคนนี้' : 'All of ' + p.name + '’s items move to this friend.', opts);
  if (!r || r === 'x') return;
  const uidF = r.slice(2), mine = debtsList().filter(e => !e.fuid && pkey(e.person) === key), open = mine.filter(e => !e.paid && isItem(e));
  let send = false;
  if (open.length) {
    const s2 = await askAlert(th ? 'ส่งรายการที่ยังค้างให้เพื่อนเห็นไหม?' : 'Send the unpaid items to your friend?', (th ? open.length + ' รายการ · ' : open.length + (open.length === 1 ? ' item · ' : ' items · ')) + baht(Math.abs(open.reduce((t, e) => t + e.owed, 0))),
      [{ id: 'y', title: th ? 'ส่งให้เพื่อนเห็น' : 'Send to friend', style: 'default' }, { id: 'n', title: th ? 'เก็บไว้ในแอปฉัน' : 'Keep them in my app', style: 'default' }]);
    send = s2 === 'y';
  }
  const ids = new Set(mine.map(e => e.id));
  settings = Object.assign({}, settings, { people: (Array.isArray(settings.people) ? settings.people : []).filter(n => pkey(n) !== key) });
  saveDebts(debtsList().map(e => ids.has(e.id) ? Object.assign({}, e, { fuid: uidF, fs: send && !e.paid && isItem(e) ? 1 : 0 }) : e));
  ui.person = 'f:' + uidF; render(); sync();
  toast(th ? '✓ ผูกกับ ' + (frName(uidF) || '') + ' แล้ว' : '✓ Linked to ' + (frName(uidF) || 'your friend'));
}
// "I paid" / "I got the money": the friend who added it confirms
async function shClaim(f, quiet) {
  const th = curLang() === 'th', a = r2(parseAmount(f.amount)), date = f.date || todayStr();
  try { await fsRest('PATCH', 'shared/' + f.sid + shMask(['cl', 'camt', 'cdate']), { fields: fsFields({ cl: 'p', camt: a, cdate: date }) }); }
  catch (e) { toast(th ? 'ส่งไม่สำเร็จ ลองใหม่อีกครั้ง' : 'Couldn’t send it. Try again.'); return; }
  if (f.acct) shMetaSet(f.sid, { pacct: f.acct });
  { const d0 = shInbox.find(d => d.id === f.sid); if (d0 && d0.from) frNotify(d0.from, 'claim'); }
  shInbox = shInbox.map(d => d.id === f.sid ? Object.assign({}, d, { cl: 'p', camt: a, cdate: date }) : d); LS.set('shIn', shInbox);
  if (quiet) return;
  if (ui.page === 'fpay') goBack(); else render(); toast(th ? '✓ ส่งให้ ' + dfName(f.person) + ' ยืนยันแล้ว' : '✓ Sent to ' + dfName(f.person) + ' to confirm');
}
// on my side: a friend says they paid
async function shConfirmClaim(id) {
  const e = debtsList().find(x => x.id === id), r = shR(id); if (!e) return;
  const th = curLang() === 'th', who = frName(e.fuid) || e.person, a = r.camt || Math.abs(e.owed), out = e.owed > 0;
  if (r.cx) {   // a cancel-out: no money moved, so nothing to pick
    const q2 = await askAlert(th ? who + ' ขอหักลบ ' + baht(a) : who + ' asks to cancel out ' + baht(a),
      (th ? 'กับที่คุณค้าง ' + who + ' · ' : 'against what you owe ' + who + ' · ') + itemTitle(e) + (th ? '\nไม่มีเงินเข้าออกบัญชี' : '\nNo money moves.'),
      [{ id: 'ok', title: th ? 'ยอมรับ' : 'Accept', style: 'default' }, { id: 'no', title: th ? 'ไม่ยอมรับ' : 'Decline', style: 'destructive' }, { id: 'x', title: th ? 'ไว้ก่อน' : 'Later', style: 'cancel' }]);
    if (q2 === 'ok') { settleItems([{ id, amt: a, ox: 1, date: r.cdate }]); render(); sync(); toast(th ? '✓ หักลบแล้ว' : '✓ Cancelled out'); }
    else if (q2 === 'no') { try { await fsRest('PATCH', 'shared/' + id + shMask(['cl']), { fields: fsFields({ cl: 'r' }) }); shMine[id] = Object.assign({}, r, { cl: 'r' }); LS.set('shMine', shMine); render(); } catch (err) { toast(th ? 'ไม่สำเร็จ ลองใหม่อีกครั้ง' : 'Couldn’t do that. Try again.'); } }
    return;
  }
  const q = await askAlert(out ? (th ? who + ' บอกว่าจ่ายแล้ว' : who + ' says they paid') : (th ? who + ' บอกว่าได้รับเงินแล้ว' : who + ' says they got the money'),
    baht(a) + (a < Math.abs(e.owed) ? (th ? ' จากที่ค้าง ' : ' of ') + baht(Math.abs(e.owed)) : '') + ' · ' + itemTitle(e) + (r.cdate ? '\n' + F_FULL.format(parseYmd(r.cdate)) : ''),
    [{ id: 'ok', title: out ? (th ? 'ได้รับแล้ว' : 'Got it') : (th ? 'ใช่ จ่ายแล้ว' : 'Yes, paid'), style: 'default' },
     { id: 'no', title: out ? (th ? 'ยังไม่ได้รับ' : 'Not received') : (th ? 'ยังไม่ได้จ่าย' : 'Not paid yet'), style: 'destructive' }, { id: 'x', title: th ? 'ไว้ก่อน' : 'Later', style: 'cancel' }]);
  if (q === 'ok') {   // recorded at once: into (or out of) the account the item was made on, else the usual one
    const acct = e.acct || dfDefaultAcct();
    settleItems([{ id, amt: a, acct, date: r.cdate || todayStr() }]); render(); sync();
    toast((th ? '✓ บันทึกแล้ว · ' + (out ? 'เงินเข้า ' : 'เงินออกจาก ') : '✓ Recorded · ' + (out ? 'money in to ' : 'money out of ')) + (acct === CASH_KEY ? (th ? 'เงินสด' : 'Cash') : tn(acct)));
  }
  else if (q === 'no') {
    try { await fsRest('PATCH', 'shared/' + id + shMask(['cl']), { fields: fsFields({ cl: 'r' }) }); }
    catch (err) { toast(th ? 'ไม่สำเร็จ ลองใหม่อีกครั้ง' : 'Couldn’t do that. Try again.'); return; }
    shMine[id] = Object.assign({}, r, { cl: 'r' }); LS.set('shMine', shMine); render();
    toast(th ? who + ' จะเห็นว่ายังไม่ได้รับ' : who + ' will see it wasn’t received');
  }
}
async function shSendLater(id) {
  saveDebts(debtsList().map(x => x.id === id ? Object.assign({}, x, { fs: 1 }) : x)); render(); sync(); shSoon();
  toast(curLang() === 'th' ? '✓ ส่งให้เพื่อนแล้ว' : '✓ Sent to your friend');
}


/* ---------- groups (Friends, part 6): a trip or a flat shares its spending, and can keep a pot ----------
   groups/{gid}        { o: owner, name, mem: { mid: { n: name, u: uid or '' } }, pot: per person (0 = none), tr: who holds the pot (a mid), at }
   groups/{gid}/x/{id} { t: 'e' (someone paid, split) | 'c' (someone paid into the pot) | 's' (paid from the pot, split), by: uid, what, amt, pay: mid, sp: [mid], date, cat, at }
     sh: { mid: amount } when the split is set by hand instead of equal parts (it adds up to amt)
   gm/{uid}/g/{gid}    { o, at }: the groups a person is in (only the owner adds people, and only friends)
   A member is 'u' + uid for someone in the app, 'n' + id for a name typed in. The pot is money its holder (tr) keeps, so paying in
   moves a debt to the holder, and spending from it is the holder paying: everyone's balance comes out right by itself. */
let grState = LS.get('grp', { list: [], got: 0 }), grSel = '', grBusy = false, gx = null;
const grMe = () => fbUser ? 'u' + fbUser.uid : '';
const grSave = () => LS.set('grp', grState);
const grById = id => grState.list.find(g => g.id === id);
const grName = (g, m) => { const x = g && g.mem && g.mem[m]; if (!x) return '?'; if (m === grMe()) return curLang() === 'th' ? 'คุณ' : 'You'; return (x.u && frName(x.u)) || x.n || '?'; };
const grMids = g => Object.keys((g && g.mem) || {});
async function grRefresh() {
  if (!fbUser || grBusy) return;
  grBusy = true;
  try {
    const ids = (await fsList('gm/' + fbUser.uid + '/g')).map(d => d._id), old = {}; grState.list.forEach(g => { old[g.id] = g; });
    const list = [];
    await Promise.all(ids.map(async id => {
      try {
        const d = await fsRest('GET', 'groups/' + id); if (!d) return;
        const g = Object.assign({ mem: {}, pot: 0, tr: '' }, fsPlain(d), { id });
        g.x = (await fsList('groups/' + id + '/x')).map(x => Object.assign({ sp: [] }, x, { id: x._id }));
        list.push(g);
      } catch (e) { if (!/firestore (403|404)/.test(String(e.message)) && old[id]) list.push(old[id]); }
    }));
    list.sort((a, b) => (grLast(b) - grLast(a)));
    grState = { list, got: Date.now() }; grSave();
  } catch (e) { /* offline: keep the copy we have */ }
  finally { grBusy = false; }
}
const grLast = g => Math.max(Number(g.at) || 0, ...(g.x || []).map(x => Number(x.at) || 0));
// equal shares; the odd cents go to the first person
// each person's share of a split item: sh (amounts set by hand) when it is there and adds up, otherwise equal parts
function grShares(x, g) {
  const sp = (x.sp || []).filter(m => g.mem[m]); if (!sp.length) return [];
  if (x.sh && typeof x.sh === 'object') {
    const v = sp.map(m => [m, r2(Number(x.sh[m]) || 0)]);
    if (Math.abs(v.reduce((s, y) => s + y[1], 0) - x.amt) < 0.005) return v;
  }
  const each = Math.floor(x.amt / sp.length * 100) / 100, rem = r2(x.amt - each * sp.length);
  return sp.map((m, i) => [m, i === 0 ? r2(each + rem) : each]);
}
function grCalc(g) {
  const b = {}, paid = {}, share = {}, inPot = {};
  grMids(g).forEach(m => { b[m] = 0; paid[m] = 0; share[m] = 0; inPot[m] = 0; });
  let total = 0, collected = 0, spent = 0;
  const tr = g.mem[g.tr] ? g.tr : grMids(g)[0];
  (g.x || []).forEach(x => {
    const a = Number(x.amt) || 0; if (!a) return;
    if (x.t === 'c') { if (b[x.pay] == null) return; b[x.pay] += a; b[tr] -= a; inPot[x.pay] += a; collected += a; return; }
    if (x.t === 'p') { if (b[x.pay] == null || b[x.to] == null) return; b[x.pay] += a; b[x.to] -= a; return; }   // paid back: pay gave to
    const payer = x.t === 's' ? tr : x.pay; if (b[payer] == null) return;
    b[payer] += a; if (x.t === 'e') paid[payer] += a;
    grShares(x, g).forEach(([m, v]) => { b[m] -= v; share[m] += v; });
    total += a; if (x.t === 's') spent += a;
  });
  Object.keys(b).forEach(m => { b[m] = r2(b[m]); paid[m] = r2(paid[m]); share[m] = r2(share[m]); inPot[m] = r2(inPot[m]); });
  return { b, paid, share, inPot, total: r2(total), collected: r2(collected), spent: r2(spent), left: r2(collected - spent), tr };
}
// who pays whom to even it all out, in as few transfers as it takes
function grSettle(b) {
  const ms = Object.keys(b), c = {}; ms.forEach(m => { c[m] = Math.round((b[m] || 0) * 100); });
  const off = ms.reduce((t, m) => t + c[m], 0);   // a cent left over from rounding goes to the biggest balance
  if (off && ms.length) { const big = ms.slice().sort((x, y) => Math.abs(c[y]) - Math.abs(c[x]))[0]; c[big] -= off; }
  const out = [];
  const give = ms.filter(m => c[m] < 0), get = ms.filter(m => c[m] > 0);
  give.forEach(d => { const e = get.find(k => c[k] > 0 && c[k] === -c[d]); if (e) { out.push({ from: d, to: e, amt: c[e] / 100 }); c[e] = 0; c[d] = 0; } });
  for (;;) {
    const d = ms.filter(m => c[m] < 0).sort((x, y) => c[x] - c[y])[0], e = ms.filter(m => c[m] > 0).sort((x, y) => c[y] - c[x])[0];
    if (!d || !e) break;
    const a = Math.min(-c[d], c[e]); out.push({ from: d, to: e, amt: a / 100 }); c[d] += a; c[e] -= a;
  }
  return out;
}
// new items from others, and groups you were just added to, until the group is opened
const grSeen = () => LS.get('grSeen', {});
const grNew = g => { const s = grSeen()[g.id]; if (s == null) return g.o !== (fbUser && fbUser.uid) ? -1 : 0; return (g.x || []).filter(x => x.by !== fbUser.uid && (Number(x.at) || 0) > s).length; };
const grUnseen = () => fbUser ? grState.list.filter(g => grNew(g) !== 0) : [];
const grMarkSeen = id => { const s = grSeen(), g = grById(id); s[id] = g ? grLast(g) : Date.now(); LS.set('grSeen', s); };
function grRows(th) {
  return grState.list.map(g => {
    const c = grCalc(g), me = c.b[grMe()] || 0, n = grNew(g);
    return { type: 'row', id: 'g:' + g.id, tap: true, title: (n ? '• ' : '') + g.name, chevron: 'right',
      sub: grMids(g).length + (th ? ' คน · ใช้ไป ' : ' people · spent ') + baht(c.total) + (g.pot ? (th ? ' · มีกองกลาง' : ' · pot') : ''),
      value: me ? baht(Math.abs(me)) : (th ? 'ลงตัว' : 'Even'), vk: me > 0 ? 'income' : me < 0 ? 'expense' : 'muted',
      caption: me > 0 ? (th ? 'คุณได้คืน' : 'you get back') : me < 0 ? (th ? 'คุณต้องจ่าย' : 'you pay') : '' };
  });
}
function openGroup(id) { grSel = id; grMarkSeen(id); showPage('group'); grRefresh().then(() => { grMarkSeen(id); if (ui.page === 'group') render(); }); }
function groupModel(colors) {
  const th = curLang() === 'th', g = grById(grSel);
  if (!g) return { page: 'group', colors, sections: [{ rows: [{ type: 'empty', text: th ? 'ไม่พบกลุ่มนี้' : 'Group not found' }] }] };
  const c = grCalc(g), me = grMe(), mb = c.b[me] || 0, owner = g.o === fbUser.uid;
  const secs = [{ rows: [{ type: 'hero', mas: mb >= 0 ? 'smile' : 'wonder', small: g.name, big: baht(c.total),
    sub: (th ? 'ใช้ไปทั้งหมด · ' : 'Spent in all · ') + (!grSettle(c.b).length && (g.x || []).length ? (th ? 'ลงตัวทุกคนแล้ว' : 'everyone is even') : mb > 0 ? (th ? 'คุณได้คืน ' : 'you get back ') + baht(mb) : mb < 0 ? (th ? 'คุณต้องจ่าย ' : 'you pay ') + baht(-mb) : (th ? 'คุณลงตัว' : 'you’re even')) }] }];
  const btns = [{ type: 'button', id: 'gadd', title: th ? '+ เพิ่มรายจ่าย' : '+ Add spending', glass: true }];
  if (g.pot || c.collected) btns.push({ type: 'button', id: 'gpay', title: th ? 'จ่ายเข้ากองกลาง' : 'Pay into the pot' }, { type: 'button', id: 'gspend', title: th ? 'ใช้เงินกองกลาง' : 'Spend from the pot' });
  secs.push({ bare: true, rows: btns });
  const st = grSettle(c.b);
  if (st.length) secs.push({ header: { title: th ? 'ใครต้องโอนให้ใคร' : 'Who pays whom' },
    footer: (th ? 'โอนแค่ ' + st.length + ' ครั้งก็ลงตัวทุกคน · แตะเพื่อจ่ายหรือบันทึกว่าโอนแล้ว' : st.length + (st.length === 1 ? ' transfer evens' : ' transfers even') + ' everyone out. Tap one to pay or to record it.'),
    rows: st.map((t, i) => ({ type: 'row', id: 'gs:' + i, tap: true, title: grName(g, t.from) + ' → ' + grName(g, t.to), value: baht(t.amt), vk: t.from === me ? 'expense' : t.to === me ? 'income' : 'muted',
      button: t.from === me ? { id: 'gs:' + i, title: th ? 'จ่าย' : 'Pay' } : t.to === me ? { id: 'gs:' + i, title: th ? 'ได้รับแล้ว' : 'Got it' } : undefined })) });
  else if ((g.x || []).length) secs.push({ rows: [{ type: 'note', text: th ? '🎉 ลงตัวทุกคนแล้ว ไม่มีใครต้องโอนให้ใคร' : '🎉 Everyone is even. Nobody owes anything.' }] });
  if (g.pot || c.collected) {
    const target = r2((Number(g.pot) || 0) * grMids(g).length);
    secs.push({ header: { title: (th ? 'กองกลาง' : 'Pot') + (g.pot ? (th ? ' · คนละ ' : ' · each ') + baht(g.pot) : '') },
      footer: (th ? 'เก็บได้ ' : 'Collected ') + baht(c.collected) + (target ? (th ? ' จาก ' : ' of ') + baht(target) : '') + (th ? ' · ใช้ไป ' : ' · spent ') + baht(c.spent) + (th ? ' · เหลือ ' : ' · left ') + baht(c.left)
        + (th ? ' (อยู่กับ ' + grName(g, c.tr) + ')' : ' (held by ' + grName(g, c.tr) + ')') + (th ? ' · แตะชื่อเพื่อบันทึกว่าจ่ายเข้ากองแล้ว' : ' · Tap a name to record what they paid in.'),
      rows: grMids(g).map(m => { const p = c.inPot[m], due = g.pot ? r2(g.pot - p) : 0;
        return { type: 'row', id: 'gc:' + m, tap: true, title: grName(g, m), value: baht(p), vk: due > 0 ? 'muted' : 'income',
          caption: g.pot ? (due > 0 ? (th ? 'ขาด ' : 'owes ') + baht(due) : (th ? '✓ ครบ' : '✓ paid')) : '' }; }) });
  }
  secs.push({ header: { title: th ? 'ใครได้คืน ใครต้องจ่าย' : 'Who gets back, who pays' },
    footer: th ? 'จ่ายไปมากกว่าส่วนของตัวเอง = ได้คืน · น้อยกว่า = ต้องจ่ายเพิ่ม' + (g.pot || c.collected ? ' · เงินกองกลางที่เหลือนับว่าอยู่กับคนถือกอง' : '') : 'Paid more than your share: you get it back. Less: you pay the rest.' + (g.pot || c.collected ? ' The pot’s money counts as held by whoever holds it.' : ''),
    rows: grMids(g).map(m => { const v = c.b[m];
      return { type: 'row', id: 'gm:' + m, title: grName(g, m), sub: (th ? 'จ่ายไป ' : 'paid ') + baht(c.paid[m]) + (th ? ' · ส่วนของตัวเอง ' : ' · own share ') + baht(c.share[m]) + (c.inPot[m] ? (th ? ' · เข้ากอง ' : ' · into pot ') + baht(c.inPot[m]) : ''),
        value: v ? (v > 0 ? '+' : '−') + baht(Math.abs(v)) : (th ? 'ลงตัว' : 'Even'), vk: v > 0 ? 'income' : v < 0 ? 'expense' : 'muted' }; }) });
  const xs = (g.x || []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)) || (Number(b.at) || 0) - (Number(a.at) || 0));
  if (!xs.length) secs.push({ rows: [{ type: 'empty', text: th ? 'ยังไม่มีรายการ กด + เพิ่มรายจ่าย' : 'Nothing yet. Tap + Add spending.' }] });
  const days = []; xs.forEach(x => { let d = days[days.length - 1]; if (!d || d.date !== x.date) { d = { date: x.date, items: [] }; days.push(d); } d.items.push(x); });
  days.forEach(d => secs.push({ header: { title: dateLabel(d.date) }, mini: true, rows: d.items.map(x => grItemRow(g, x, th)) }));
  secs.push({ bare: true, rows: [owner ? { type: 'button', id: 'gedit', title: th ? 'แก้ไขกลุ่ม' : 'Edit group' } : { type: 'button', id: 'gleave', title: th ? 'ออกจากกลุ่ม' : 'Leave group', style: 'danger' }] });
  return { page: 'group', colors, sections: secs };
}
function grItemRow(g, x, th) {
  const mine = (grShares(x, g).find(([m]) => m === grMe()) || [])[1] || 0;
  if (x.t === 'p') return { type: 'row', id: 'gx:' + x.id, tap: true, title: x.what || (th ? 'โอนคืน' : 'Paid back'), sub: grName(g, x.pay) + ' → ' + grName(g, x.to), value: baht(x.amt), vk: 'muted' };
  const sub = x.t === 'c' ? grName(g, x.pay) + (th ? ' จ่ายเข้ากองกลาง' : ' paid into the pot')
    : (x.t === 's' ? (th ? 'จากกองกลาง' : 'from the pot') : grName(g, x.pay) + (th ? ' จ่าย' : ' paid')) + (x.sh ? (th ? ' · แบ่งตามยอด ' + (x.sp || []).length + ' คน' : ' · split by amount, ' + (x.sp || []).length) : th ? ' · หาร ' + (x.sp || []).length + ' คน' : ' · split ' + (x.sp || []).length);
  return { type: 'row', id: 'gx:' + x.id, tap: true, title: x.what || (x.t === 'c' ? (th ? 'เงินเข้ากองกลาง' : 'Into the pot') : (th ? 'รายจ่าย' : 'Spending')), sub,
    value: baht(x.amt), vk: x.t === 'c' ? 'income' : 'muted', caption: mine ? (th ? 'ส่วนคุณ ' : 'yours ') + baht(mine) : '' };
}
async function grItemDetail(xid) {
  const g = grById(grSel), x = g && (g.x || []).find(y => y.id === xid); if (!x) return;
  const th = curLang() === 'th', mine = (grShares(x, g).find(([m]) => m === grMe()) || [])[1] || 0, can = x.by === fbUser.uid || g.o === fbUser.uid;
  const lines = [grItemRow(g, x, th).sub, F_FULL.format(parseYmd(x.date))];
  if (x.t !== 'c' && x.t !== 'p') lines.push(grShares(x, g).map(([m, v]) => grName(g, m) + ' ' + baht(v)).join(' · '));
  const btns = [];
  if (mine > 0) btns.push({ id: 'exp', title: th ? 'บันทึกส่วนของฉันเป็นรายจ่าย' : 'Record my share as an expense' });
  if (can) btns.push({ id: 'edit', title: th ? 'แก้ไข' : 'Edit' }, { id: 'del', title: th ? 'ลบ' : 'Delete', style: 'destructive' });
  btns.push({ id: 'x', title: th ? 'ปิด' : 'Close', style: 'cancel' });
  const r = await askAlert(x.what || grItemRow(g, x, th).title, lines.join('\n'), btns);
  if (r === 'exp') { const cats = settings.expense.map(y => parseItem(y).name); fillFromTx({ type: 'expense', amount: mine, category: cats.includes(x.cat) ? x.cat : NONE, note: (x.what || '') + ' · ' + g.name, method: 'account', account: ui.account }); showPage('entry'); renderEntry(); }
  else if (r === 'edit') openGxItem(x.t, x);
  else if (r === 'del') {
    const q = await askAlert(th ? 'ลบรายการนี้?' : 'Delete this?', th ? 'ทุกคนในกลุ่มจะไม่เห็นรายการนี้อีก' : 'It goes for everyone in the group.', [{ id: 'd', title: th ? 'ลบ' : 'Delete', style: 'destructive' }, { id: 'x', title: th ? 'ยกเลิก' : 'Cancel', style: 'cancel' }]);
    if (q !== 'd') return;
    try { await fsRest('DELETE', 'groups/' + g.id + '/x/' + x.id); g.x = g.x.filter(y => y.id !== x.id); grSave(); render(); } catch (e) { toast(th ? 'ลบไม่สำเร็จ ลองใหม่อีกครั้ง' : 'Couldn’t delete it. Try again.'); }
  }
}
/* ---- forms: a group (name, people, pot) and an item ---- */
function openGxGroup(id) {
  const g = id ? grById(id) : null, me = grMe();
  if (!fbUser) { toast(curLang() === 'th' ? 'เข้าสู่ระบบก่อน แล้วค่อยสร้างกลุ่มกับเพื่อน' : 'Sign in first to make a group with friends'); openSettings('account'); return; }
  gx = { kind: 'group', id: id || '', name: g ? g.name : '', mem: g ? JSON.parse(JSON.stringify(g.mem)) : { [me]: { n: profileName() || '', u: fbUser.uid } },
    pot: g && g.pot ? String(g.pot) : '', potOn: !!(g && (g.pot || (g.x || []).some(x => x.t !== 'e'))), tr: g ? g.tr : me };
  formSession++; pushChrome();
}
function openGxItem(t, x) {
  const g = grById(grSel); if (!g) return;
  const me = grMe(), c = grCalc(g);
  gx = { kind: 'item', gid: g.id, id: x ? x.id : '', t: x ? x.t : t, amount: x ? String(x.amt) : '', what: x ? x.what || '' : '', pay: x ? x.pay : me, to: x ? x.to || '' : '',
    sp: x ? (x.sp || []).slice() : grMids(g), date: x ? x.date : todayStr(), cat: x ? x.cat || '' : '',
    shm: x && x.sh ? 'amt' : 'eq', sh: x && x.sh ? Object.fromEntries(Object.entries(x.sh).map(([m, v]) => [m, String(v)])) : {} };
  if (!x && t === 'c' && g.pot) { const due = r2(g.pot - (c.inPot[me] || 0)); if (due > 0) gx.amount = String(due); }
  formSession++; pushChrome();
}
function gxComplete() {
  if (!gx) return false;
  if (gx.kind === 'group') return !!gx.name.trim() && Object.keys(gx.mem).length >= 2 && (!gx.potOn || !gx.pot || parseAmount(gx.pot) >= 0);
  const a = parseAmount(gx.amount); if (!(a > 0)) return false;
  if (gx.t === 'p') return !!gx.pay && !!gx.to && gx.pay !== gx.to;
  return gx.t === 'c' ? !!gx.pay : (gx.sp.length > 0 && (gx.t === 's' || !!gx.pay) && (gx.shm !== 'amt' || Math.abs(gxShLeft()) < 0.005));
}
// hand-set shares: what is still to share out (negative when they add up to more than the amount)
const gxShSum = () => r2(gx.sp.reduce((s, m) => s + (parseAmount(gx.sh[m] || '') || 0), 0));
const gxShLeft = () => r2(parseAmount(gx.amount) - gxShSum());
function gxTitle() { const th = curLang() === 'th'; return gx.kind === 'group' ? (gx.id ? (th ? 'แก้ไขกลุ่ม' : 'Edit group') : (th ? 'สร้างกลุ่ม' : 'New group')) : gx.t === 'p' ? (th ? 'บันทึกการโอนคืน' : 'Record a payment') : gx.t === 'c' ? (th ? 'จ่ายเข้ากองกลาง' : 'Pay into the pot') : gx.t === 's' ? (th ? 'ใช้เงินกองกลาง' : 'Spend from the pot') : (th ? 'รายจ่ายในกลุ่ม' : 'Group spending'); }
function gxForm() {
  const th = curLang() === 'th', secs = [], me = grMe();
  if (gx.kind === 'group') {
    secs.push({ header: { title: th ? 'ชื่อกลุ่ม' : 'Name' }, rows: [{ type: 'field', id: 'gname', kbd: 'text', value: gx.name, placeholder: th ? 'เช่น ทริปเชียงใหม่ ห้องเช่า' : 'e.g. Chiang Mai trip, the flat' }] });
    const names = Object.keys(gx.mem).filter(m => m[0] === 'n').map(m => ({ v: m, n: gx.mem[m].n }));
    const items = frState.list.map(f => ({ v: 'u' + f.uid, n: '👥 ' + (f.name || '?') })).concat(names);
    const sels = Object.keys(gx.mem).filter(m => m !== me);
    secs.push({ header: { title: th ? 'คนในกลุ่ม · แตะชื่อเพื่อเลือก' : 'People · tap a name to pick' }, footer: th ? 'คุณอยู่ในกลุ่มเสมอ · 👥 คือเพื่อนในแอป เขาจะเห็นกลุ่มและเพิ่มรายการเองได้ · คนนอกแอปพิมพ์ชื่อใส่ไว้ คุณบันทึกแทนเขา' : 'You are always in it. 👥 friends see the group and add to it; type a name for anyone not in the app, and record for them.',
      rows: [{ type: 'chips', id: 'gmem', sels, items: chipItems(items) }, { type: 'field', id: 'gaddn', commit: true, title: th ? 'เพิ่ม' : 'Add', kbd: 'text', value: '', placeholder: th ? 'ชื่อคนนอกแอป แล้วกด Done' : 'A name, then press Done' }] });
    secs.push({ header: { title: th ? 'กองกลาง' : 'Pot' }, footer: gx.potOn ? (th ? 'เก็บเงินเข้ากองก่อนแล้วใช้จากกอง ใส่ยอดต่อคนไว้เพื่อดูว่าใครยังขาด (ไม่ใส่ก็ได้)' : 'Collect money first and spend from it. A per-person amount shows who still owes (optional).') : (th ? 'ปิด: ใครจ่ายอะไรก็ใส่ แล้วหารกัน' : 'Off: whoever pays adds it, and it’s split.'),
      rows: [{ type: 'switch', id: 'gpot', title: th ? 'มีกองกลาง' : 'Keep a pot', on: !!gx.potOn }].concat(gx.potOn ? [{ type: 'field', id: 'gpotamt', title: th ? 'คนละ' : 'Each', kbd: 'decimal', value: gx.pot, placeholder: '0.00' }] : []) });
    if (gx.potOn) secs.push({ header: { title: th ? 'ใครถือเงินกองกลาง' : 'Who holds the pot' }, rows: [{ type: 'chips', id: 'gtr', sel: gx.mem[gx.tr] ? gx.tr : me, items: chipItems(Object.keys(gx.mem).map(m => ({ v: m, n: m === me ? (th ? 'คุณ' : 'You') : (gx.mem[m].u && frName(gx.mem[m].u)) || gx.mem[m].n }))) }] });
    if (gx.id) secs.push({ rows: [{ type: 'button', id: 'gdelete', title: th ? 'ลบกลุ่มนี้' : 'Delete this group', style: 'danger' }] });
    return { page: 'form-group-' + formSession, colors: formColors('trv'), nonce: screenNonce, sections: secs };
  }
  const g = grById(gx.gid); if (!g) return { page: 'form-gx-' + formSession, colors: formColors('trv'), nonce: screenNonce, sections: [] };
  const mi = grMids(g).map(m => ({ v: m, n: grName(g, m) }));
  if (gx.t === 'p') {
    secs.push({ header: { title: th ? 'ยอด' : 'Amount' }, rows: [{ type: 'field', id: 'gamt', big: true, kbd: 'decimal', value: gx.amount, placeholder: '0.00' }] });
    secs.push({ header: { title: th ? 'ใครโอน' : 'From' }, rows: [{ type: 'chips', id: 'gpayer', sel: gx.pay, items: chipItems(mi) }] });
    secs.push({ header: { title: th ? 'โอนให้ใคร' : 'To' }, rows: [{ type: 'chips', id: 'gto', sel: gx.to, items: chipItems(mi.filter(m => m.v !== gx.pay)) }] });
    secs.push({ footer: th ? 'ยอดของทั้งสองคนในกลุ่มจะปรับตาม ทุกคนในกลุ่มเห็นรายการนี้' : 'Both people’s balances change. Everyone in the group sees it.', rows: [{ type: 'date', id: 'gdate', title: 'Date', value: gx.date }] });
    return { page: 'form-gx-' + formSession, colors: formColors('trv'), nonce: screenNonce, sections: secs };
  }
  if (g.pot || (g.x || []).some(x => x.t === 'c' || x.t === 's')) secs.push({ rows: [{ type: 'seg', id: 'gt', plain: true, sel: gx.t, items: segItems([['e', th ? 'รายจ่าย' : 'Spending'], ['c', th ? 'เข้ากอง' : 'Pay in'], ['s', th ? 'ใช้จากกอง' : 'From pot']]) }] });
  secs.push({ header: { title: th ? 'ยอด' : 'Amount' }, rows: [{ type: 'field', id: 'gamt', big: true, kbd: 'decimal', value: gx.amount, placeholder: '0.00' }] });
  if (gx.t === 'e' || gx.t === 'c') secs.push({ header: { title: gx.t === 'c' ? (th ? 'ใครจ่ายเข้ากอง' : 'Who paid in') : (th ? 'ใครจ่าย' : 'Who paid') }, rows: [{ type: 'chips', id: 'gpayer', sel: gx.pay, items: chipItems(mi) }] });
  if (gx.t !== 'c') {
    const a = parseAmount(gx.amount), each = gx.sp.length && a > 0 ? Math.floor(a / gx.sp.length * 100) / 100 : 0, byAmt = gx.shm === 'amt';
    secs.push({ header: { title: th ? 'หารกับใคร' : 'Split between' }, footer: !byAmt && each ? (th ? 'คนละ ' : 'Each ') + baht(each) : '',
      rows: [{ type: 'chips', id: 'gsp', sels: gx.sp, items: chipItems(mi) }, { type: 'seg', id: 'gshm', plain: true, sel: byAmt ? 'amt' : 'eq', items: segItems([['eq', th ? 'หารเท่ากัน' : 'Equally'], ['amt', th ? 'กำหนดยอดเอง' : 'By amount']]) }] });
    if (byAmt && gx.sp.length) {
      const left = gxShLeft();
      secs.push({ header: { title: th ? 'แต่ละคนจ่ายเท่าไหร่' : 'Each person’s share' },
        footer: !(a > 0) ? (th ? 'ใส่ยอดรวมก่อน' : 'Type the amount first.') : Math.abs(left) < 0.005 ? (th ? '✓ ครบ ' + baht(a) : '✓ Adds up to ' + baht(a)) : left > 0 ? (th ? 'ยังเหลือ ' + baht(left) + ' จาก ' + baht(a) : baht(left) + ' of ' + baht(a) + ' still to share out') : (th ? 'เกินยอดรวม ' + baht(-left) : baht(-left) + ' more than the amount'),
        keepFoot: true, rows: gx.sp.map(m => ({ type: 'field', id: 'gsh:' + m, title: grName(g, m), kbd: 'decimal', value: gx.sh[m] || '', placeholder: '0.00' })) });
    }
  }
  secs.push({ header: { title: th ? 'โน้ต' : 'Note' }, rows: [{ type: 'field', id: 'gwhat', kbd: 'text', value: gx.what, placeholder: th ? 'เช่น ค่าที่พัก' : 'e.g. Hotel' }] });
  if (gx.t !== 'c') { const cats = settings.expense.map(x => parseItem(x).name); secs.push({ header: { title: 'Category (optional)' }, rows: [{ type: 'chips', id: 'gcat', sel: gx.cat, items: chipItems(cats.map(n => ({ v: n, n }))) }] }); }
  secs.push({ rows: [{ type: 'date', id: 'gdate', title: 'Date', value: gx.date }] });
  return { page: 'form-gx-' + formSession, colors: formColors('trv'), nonce: screenNonce, sections: secs };
}
function gxAction(kind, v) {
  const o = (v && typeof v === 'object') ? v : {};
  if (gx.kind === 'group') {
    if (kind === 'field') { if (o.id === 'gname') gx.name = String(o.v); else if (o.id === 'gpotamt') gx.pot = numOnly(String(o.v)); }
    else if (kind === 'commit' && o.id === 'gaddn') { const n = String(o.v || '').trim().slice(0, 40); if (n && !Object.values(gx.mem).some(x => !x.u && pkey(x.n) === pkey(n))) gx.mem['n' + uid().slice(-8)] = { n, u: '' }; }
    else if (kind === 'chip' && o.id === 'gtr') gx.tr = o.v;
    else if (kind === 'chip' && o.id === 'gmem') {
      const m = String(o.v);
      if (gx.mem[m]) { const g = gx.id && grById(gx.id); if (g && (g.x || []).some(x => x.pay === m || (x.sp || []).includes(m))) { toast(curLang() === 'th' ? 'คนนี้มีรายการในกลุ่มแล้ว ลบรายการก่อนถึงจะเอาออกได้' : 'They have items in this group. Delete those first.'); return; } delete gx.mem[m]; if (gx.tr === m) gx.tr = grMe(); }
      else if (m[0] === 'u') { const f = frState.list.find(x => 'u' + x.uid === m); if (f) gx.mem[m] = { n: f.name || '', u: f.uid }; }
    }
    else if (kind === 'toggle' && o.id === 'gpot') gx.potOn = !!o.on;
    else if (kind === 'button' && v === 'gdelete') grDelete(gx.id);
    return;
  }
  if (kind === 'seg' && o.id === 'gt') { gx.t = o.v; if (o.v === 'c') gx.pay = gx.pay || grMe(); }
  else if (kind === 'seg' && o.id === 'gshm') {
    gx.shm = o.v === 'amt' ? 'amt' : 'eq';
    if (gx.shm === 'amt' && !gx.sp.some(m => gx.sh[m])) {   // start from equal parts, the odd cents with the first person
      const a = parseAmount(gx.amount), n = gx.sp.length;
      if (a > 0 && n) { const each = Math.floor(a / n * 100) / 100; gx.sp.forEach((m, i) => { gx.sh[m] = String(i === 0 ? r2(a - each * (n - 1)) : each); }); }
    }
    formSession++;
  }
  else if (kind === 'field') { if (o.id === 'gamt') gx.amount = numOnly(String(o.v)); else if (o.id === 'gwhat') gx.what = String(o.v); else if (o.id === 'gdate') gx.date = String(o.v) || todayStr();
    else if (String(o.id).startsWith('gsh:')) gx.sh[String(o.id).slice(4)] = numOnly(String(o.v)); }
  else if (kind === 'chip') {
    if (o.id === 'gpayer') { gx.pay = o.v; if (gx.to === o.v) gx.to = ''; }
    else if (o.id === 'gto') gx.to = o.v;
    else if (o.id === 'gcat') gx.cat = gx.cat === o.v ? '' : o.v;
    else if (o.id === 'gsp') { gx.sp = gx.sp.includes(o.v) ? gx.sp.filter(m => m !== o.v) : gx.sp.concat(o.v); if (gx.shm === 'amt') formSession++; }
  }
}
async function gxSheetAction() {
  const th = curLang() === 'th';
  if (gxComplete()) {
    const r = await askAlert(gxTitle(), gx.kind === 'group' ? gx.name : baht(parseAmount(gx.amount)) + (gx.what ? ' · ' + gx.what : ''),
      [{ id: 'ok', title: 'Save', style: 'default' }, { id: 'discard', title: 'Discard', style: 'destructive' }, { id: 'keep', title: 'Keep editing', style: 'cancel' }]);
    if (r === 'ok') gxSave(); else if (r === 'discard') { gx = null; pushChrome(); }
  } else {
    const r = await askAlert('Discard this?', gx.kind === 'group' && Object.keys(gx.mem).length < 2 ? (th ? 'กลุ่มต้องมีอย่างน้อย 2 คน' : 'A group needs at least 2 people.') : 'Nothing will be saved.',
      [{ id: 'discard', title: 'Discard', style: 'destructive' }, { id: 'keep', title: 'Keep editing', style: 'cancel' }]);
    if (r === 'discard') { gx = null; pushChrome(); }
  }
}
async function gxSave() {
  const th = curLang() === 'th', f = gx, now = Date.now();
  try {
    if (f.kind === 'group') {
      const id = f.id || uid(), old = f.id ? grById(f.id) : null;
      const doc = { o: old ? old.o : fbUser.uid, name: f.name.trim().slice(0, 60), mem: f.mem, pot: f.potOn ? r2(parseAmount(f.pot) || 0) : 0, tr: f.mem[f.tr] ? f.tr : grMe(), at: old ? Number(old.at) || now : now };
      const before = new Set(old ? grMids(old).filter(m => old.mem[m].u).map(m => old.mem[m].u) : []), after = new Set(Object.values(f.mem).filter(x => x.u).map(x => x.u));
      const writes = [{ update: { name: fsDocPath('groups/' + id), fields: fsFields(doc) } }];
      after.forEach(u => { if (!before.has(u)) writes.push({ update: { name: fsDocPath('gm/' + u + '/g/' + id), fields: fsFields({ o: doc.o, at: now }) } }); });
      before.forEach(u => { if (!after.has(u)) writes.push({ delete: fsDocPath('gm/' + u + '/g/' + id) }); });
      await fsRest('POST', ':commit', { writes });
      frNotify([...after].filter(u => !before.has(u)), 'gadd');
      const g = Object.assign({}, old || { x: [] }, doc, { id });
      grState.list = [g].concat(grState.list.filter(x => x.id !== id)); grSave();
      gx = null; grMarkSeen(id);
      if (!f.id) { grSel = id; showPage('group'); } else render();
      toast(f.id ? (th ? '✓ บันทึกแล้ว' : '✓ Saved') : (th ? '✓ สร้างกลุ่มแล้ว' : '✓ Group made'));
      return;
    }
    const g = grById(f.gid); if (!g) return;
    const id = f.id || uid(), old = f.id ? (g.x || []).find(x => x.id === f.id) : null;
    const doc = { t: f.t, by: old ? old.by : fbUser.uid, what: f.what.trim().slice(0, 80), amt: r2(parseAmount(f.amount)), pay: f.t === 's' ? '' : f.pay, sp: f.t === 'c' || f.t === 'p' ? [] : f.sp.filter(m => g.mem[m]),
      date: f.date || todayStr(), cat: f.t === 'c' || f.t === 'p' ? '' : (f.cat || ''), at: now };
    if (f.t === 'p') doc.to = f.to;
    if (f.shm === 'amt' && doc.sp.length) doc.sh = Object.fromEntries(doc.sp.map(m => [m, r2(parseAmount(f.sh[m] || '') || 0)]));
    await fsRest('PATCH', 'groups/' + g.id + '/x/' + id, { fields: fsFields(doc) });
    if (!old) frNotify(Object.values(g.mem).map(m => m.u).filter(Boolean), 'grp');
    g.x = (g.x || []).filter(x => x.id !== id).concat([Object.assign({ id }, doc)]); grSave(); grMarkSeen(g.id);
    gx = null; if (ui.page === 'fpay') goBack(); else render(); toast(th ? '✓ บันทึกแล้ว' : '✓ Saved');
  } catch (e) { toast(th ? 'บันทึกไม่สำเร็จ ต้องต่อเน็ต ลองใหม่อีกครั้ง' : 'Couldn’t save. You need to be online. Try again.'); }
}
async function grDelete(id) {
  const th = curLang() === 'th', g = grById(id); if (!g) return;
  const r = await askAlert(th ? 'ลบกลุ่ม ' + g.name + '?' : 'Delete ' + g.name + '?', th ? 'ทุกคนในกลุ่มจะไม่เห็นกลุ่มนี้และรายการทั้งหมดอีก' : 'It goes for everyone, with all its items.', [{ id: 'd', title: th ? 'ลบ' : 'Delete', style: 'destructive' }, { id: 'x', title: th ? 'ยกเลิก' : 'Cancel', style: 'cancel' }]);
  if (r !== 'd') return;
  try {
    const writes = (g.x || []).map(x => ({ delete: fsDocPath('groups/' + id + '/x/' + x.id) }))
      .concat(Object.values(g.mem).filter(x => x.u).map(x => ({ delete: fsDocPath('gm/' + x.u + '/g/' + id) })), [{ delete: fsDocPath('groups/' + id) }]);
    for (let i = 0; i < writes.length; i += 400) await fsRest('POST', ':commit', { writes: writes.slice(i, i + 400) });
    grState.list = grState.list.filter(x => x.id !== id); grSave(); gx = null; showPage('debts'); toast(th ? 'ลบกลุ่มแล้ว' : 'Group deleted');
  } catch (e) { toast(th ? 'ลบไม่สำเร็จ ลองใหม่อีกครั้ง' : 'Couldn’t delete it. Try again.'); }
}
async function grLeave(id) {
  const th = curLang() === 'th', g = grById(id); if (!g) return;
  const r = await askAlert(th ? 'ออกจาก ' + g.name + '?' : 'Leave ' + g.name + '?', th ? 'รายการเดิมยังอยู่ในกลุ่ม คนอื่นยังเห็นชื่อคุณ' : 'Your items stay; the others still see your name.', [{ id: 'l', title: th ? 'ออก' : 'Leave', style: 'destructive' }, { id: 'x', title: th ? 'ยกเลิก' : 'Cancel', style: 'cancel' }]);
  if (r !== 'l') return;
  try { await fsRest('DELETE', 'gm/' + fbUser.uid + '/g/' + id); grState.list = grState.list.filter(x => x.id !== id); grSave(); showPage('debts'); }
  catch (e) { toast(th ? 'ไม่สำเร็จ ลองใหม่อีกครั้ง' : 'Couldn’t do that. Try again.'); }
}
async function grSettleTap(i) {
  const g = grById(grSel); if (!g) return;
  const t = grSettle(grCalc(g).b)[i]; if (!t) return;
  const th = curLang() === 'th', me = grMe(), to = g.mem[t.to] || {}, ppOk = t.from === me && to.u && frPP(to.u);
  const btns = [];
  if (ppOk) btns.push({ id: 'pp', title: th ? 'จ่ายด้วยพร้อมเพย์' : 'Pay with PromptPay', style: 'default' });
  btns.push({ id: 'rec', title: t.to === me ? (th ? 'ได้รับแล้ว บันทึกเลย' : 'Got it, record it') : (th ? 'บันทึกว่าโอนแล้ว' : 'Record it as paid'), style: 'default' }, { id: 'x', title: th ? 'ปิด' : 'Close', style: 'cancel' });
  const note = t.from === me && !ppOk ? (th ? '\n' + grName(g, t.to) + ' ไม่ได้เป็นเพื่อนในแอปหรือยังไม่ได้ใส่พร้อมเพย์ ทักไปขอเลขบัญชีได้เลย' : '\n' + grName(g, t.to) + ' isn’t your friend in the app or has no PromptPay. Ask them for their account.') : '';
  const r = await askAlert(grName(g, t.from) + ' → ' + grName(g, t.to), baht(t.amt) + ' · ' + g.name + note, btns);
  if (r === 'pp') { openFriendPay(to.u, t.amt, ''); if (fpay) { fpay.g = { gid: g.id, from: t.from, to: t.to }; render(); } }
  else if (r === 'rec') grOpenPay(t);
}
function grOpenPay(t) { openGxItem('p'); if (gx) { gx.pay = t.from; gx.to = t.to; gx.amount = String(t.amt); pushChrome(); } }
function groupAction(kind, v) {
  const o = (v && typeof v === 'object') ? v : {}, s = String(typeof v === 'string' ? v : o.id || '');
  if (kind === 'button') {
    if (s === 'gadd') openGxItem('e');
    else if (s === 'gpay') openGxItem('c');
    else if (s === 'gspend') openGxItem('s');
    else if (s === 'gedit') openGxGroup(grSel);
    else if (s === 'gleave') grLeave(grSel);
    else if (s.indexOf('gs:') === 0) grSettleTap(Number(s.slice(3)));
  } else if (kind === 'row') {
    if (s.indexOf('gs:') === 0) grSettleTap(Number(s.slice(3)));
    else if (s.indexOf('gx:') === 0) grItemDetail(s.slice(3));
    else if (s.indexOf('gc:') === 0) { openGxItem('c'); if (gx) { gx.pay = s.slice(3); const g = grById(grSel), c = g && grCalc(g); if (g && g.pot) { const due = r2(g.pot - (c.inPot[gx.pay] || 0)); gx.amount = due > 0 ? String(due) : ''; } pushChrome(); } }
  }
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
    ['scb', ['ไทยพาณิชย์', 'scb']], ['bbl', ['กรุงเทพ', 'bangkokbank', 'bbl']], ['ttb', ['ทหารไทย', 'ธนชาต', 'ttb']], ['bay', ['กรุงศรี', 'krungsri']],
    ['kkp', ['เกียรตินาคิน', 'kiatnakin', 'kkp']], ['cimb', ['ซีไอเอ็มบี', 'cimb']], ['uob', ['ยูโอบี', 'uob']], ['tisco', ['ทิสโก้', 'tisco']],
    ['lhb', ['แลนด์แอนด์', 'lhbank', 'lhb']], ['baac', ['ธกส', 'เพื่อการเกษตร', 'baac']], ['ghb', ['อาคารสงเคราะห์', 'ghb']], ['icbc', ['icbc']]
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
        const fuzzyUnit = !hasUnit && /^\s*(un|unn|uาท|บาn|sant|bant|8aht|ba?ht?)\b/i.test(after);   // "บาท" / "Baht" as the reader sometimes sees it
        const prev = i > 0 ? digitsOf(lines[i - 1]) : '';
        const labelHere = AMT_LABEL.test(line), labelPrev = AMT_LABEL.test(prev) && !FEE_LABEL.test(prev);
        if (/:/.test(line) && !hasUnit && !labelHere) continue;                 // times
        if (isDateLine(line) && !hasUnit) continue;
        let score = 0;
        if (hasUnit) score += 5;
        if (fuzzyUnit) score += 3;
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
  const MON_OCR = { wg: 11, wย: 11, พg: 11, au: 8 };      // months as the reader sometimes sees them ("w.g." = พ.ย.)
  function parseDate(lines) {
    const txt = digitsOf(lines.join('\n').replace(/๓(\s*\.?\s*ค)/g, 'ต$1').replace(/(\d)[ก-๙](\d)(?=\s*[ก-๙A-Za-z])/g, '$1$2'));
    const re = /(\d{1,2})\s*([A-Za-zก-๙][A-Za-zก-๙.\s]{0,10}?)\s*(\d{4}|\d{2})(?!\d)/g;
    let m;
    while ((m = re.exec(txt))) {
      const key = m[2].toLowerCase().replace(/[.\s]/g, '');
      const mon = MONTHS[key] || MONTHS[key.replace(/[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/g, '')] || MON_OCR[key];
      const d = parseInt(m[1], 10);
      if (!mon || d < 1 || d > 31) continue;
      const y = yearOf(m[3]);
      if (y < 2000 || y > 2100) continue;
      return y + '-' + String(mon).padStart(2, '0') + '-' + String(d).padStart(2, '0');
    }
    return '';
  }
  const REF_OCR = /(transaction\s*id|รหัส.{0,2}างอิง|เลขที่สลิป|เลขที่รายการ|reference|ref\s*no|ref\.)/i;
  const refTok = t => /^[A-Za-z0-9]{8,}$/.test(t) && (t.match(/\d/g) || []).length >= 4 && !/^0\d{9}$/.test(t);   // not a phone number
  function parseRef(lines) {
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      if (!REF_OCR.test(l)) continue;
      const here = l.slice(l.search(REF_OCR)).replace(REF_OCR, '').replace(/^\s*[:：]?\s*/, '').split(/[\s|]+/);
      const near = here.concat(...[1, 2, 3].map(k => String(lines[i + k] || '').split(/[\s|]+/)));
      const t = near.find(refTok); if (t) return t.toUpperCase();
    }
    // no label read: a long code that mixes letters and digits (account and phone numbers are digits only)
    for (const l of lines) for (const t of l.split(/[\s|:]+/)) if (refTok(t) && /[A-Za-z]/.test(t) && /\d{3}/.test(t) && !/x{2}/i.test(t)) return t.toUpperCase();
    return '';
  }
  const cleanName = s => String(s || '').replace(/^(นางสาว|นาง|นาย|น\.ส\.|mr\.?|mrs\.?|ms\.?|miss)\s*/i, '').replace(/[*•]+/g, '').replace(/\s+/g, ' ').trim();
  const nameKey = s => norm(cleanName(s));
  /* Is this the same person? The reader often gets a letter or two of a Thai name wrong ("ณฐสิทธิ์" / "ญชสิทธิ"),
     and slips hide part of the surname ("ฉ***"), so compare word by word, without vowel and tone marks,
     and let a long word (5+ letters) be up to a third different. */
  function lev(a, b) {
    let p = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const c = [i];
      for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      p = c;
    }
    return p[b.length];
  }
  const nameWords = s => String(s || '').toLowerCase().replace(/[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/g, '')
    .split(/[^a-zก-ฮ]+/).filter(w => w.length >= 4 && !/^(นาย|นาง|นางสาว|ไปยง|บรษท|จากด|mr|mrs|miss)$/.test(w));
  function samePerson(x, y) {
    const a = nameWords(x), b = nameWords(y);
    return a.some(u => b.some(v => u === v || (Math.min(u.length, v.length) >= 5 && lev(u, v) <= Math.ceil(Math.max(u.length, v.length) / 3))));
  }

  function accountLine(l) {
    let t = digitsOf(l).replace(LEAD_LABEL, '').replace(/\(\)/g, '0').replace(/%/g, 'x');   // the reader's "()" is a 0 and "%" a masked x
    if (REF_LABEL.test(t) || isDateLine(t) || /(บาท|baht|thb)/i.test(t)) return null;
    const lab = t.indexOf(':');
    let rest = lab >= 0 ? t.slice(lab + 1) : t;
    rest = rest.trim();
    if (!/^[\dxX*•\-\s]{3,}$/.test(rest)) {
      // the account number can share a row with artwork text on the right ("xxx-x-x2180-x Kuromi"): take the number-like token
      const m = rest.match(/(?:^|\s)((?=[\dxX*•\-]*[-xX*•])[\dxX*•](?:[\dxX*•]|-(?=[\dxX*•])){4,})(?=\s|$)/) || rest.match(/(?:^|\s)(0\d{9})(?=\s|$)/);   // or a wallet's phone number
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
      ends.push({ name, bank, digits: r.acct.digits, last3, key: (bank || '') + ':' + last3, blockText: bankTxt, at: i });
      prevAcct = i;
    });
    return ends.slice(0, 2);
  }
  function parse(linesIn) {
    const lines = (linesIn || []).map(s => String(s).replace(/\u0E4D\u0E32/g, '\u0E33').replace(/\s+/g, ' ').trim()).filter(Boolean);
    const txt = digitsOf(lines.join('\n'));
    const ends = parseEnds(lines);
    let from = ends[0] || null, to = ends[1] || null;
    // only one side could be read: it is the receiver when "to / ไปยัง / ถึง" sits just above it, or on a top-up (the wallet's number)
    if (from && !to && (/top\s*up|เติมเงิน/i.test(txt) || lines.slice(Math.max(0, from.at - 3), from.at + 1).some(l => /^(ไปยัง|ถึง|to)(?=[\s:]|$)/i.test(l)))) { to = from; from = null; }
    const sameName = !!(from && to && samePerson(from.name, to.name));
    return {
      amount: parseAmount(lines), date: parseDate(lines), ref: parseRef(lines),
      from, to, sameName, topup: /top\s*up|เติมเงิน/i.test(txt), lines: lines.length
    };
  }
  return { parse, nameKey, cleanName, bankOf, norm, samePerson };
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
/* ---- first guess of a category from a shop / receiver name, before you have picked one yourself.
   Your own past choice (slipCats) wins; otherwise a list of well-known Thai shops and apps points at a kind of category,
   and the kind is matched against the names of YOUR expense categories (English or Thai). Nothing found: no guess. ---- */
const CAT_KINDS = {
  food: ['food', 'อาหาร', 'กิน', 'meal', 'eat'],
  drink: ['coffee', 'drink', 'กาแฟ', 'เครื่องดื่ม', 'cafe', 'คาเฟ่', 'ชา'],
  grocery: ['grocer', 'ของใช้', 'ของกิน', 'supermarket', 'ซูเปอร์', 'มาร์ท'],
  shop: ['shop', 'ช้อป', 'ช็อป', 'ซื้อของ'],
  health: ['health', 'สุขภาพ', 'medic', 'ยา', 'hospital', 'หมอ'],
  bills: ['bill', 'ค่าน้ำ', 'ค่าไฟ', 'internet', 'เน็ต', 'utilit', 'โทรศัพท์', 'phone'],
  fun: ['entertain', 'บันเทิง', 'movie', 'หนัง', 'fun', 'สนุก'],
  travel: ['travel', 'transport', 'เดินทาง', 'ค่ารถ', 'taxi', 'รถ'],
  gift: ['gift', 'donat', 'ของขวัญ', 'ทำบุญ', 'บริจาค'], home: ['rent', 'housing', 'ที่พัก', 'ค่าเช่า', 'บ้าน'], edu: ['educat', 'การเรียน', 'เรียน', 'course']
};
// [shop keys, kinds to try in order]. Keys are compared without spaces or punctuation; first matching line wins.
const KNOWN_SHOPS = [
  [['grabfood', 'lineman', 'ไลน์แมน', 'foodpanda', 'ฟู้ดแพนด้า', 'robinhood', 'โรบินฮู้ด', 'shopeefood', 'mcdonald', 'แมคโดนัลด์', 'kfc', 'เคเอฟซี', 'mkrestaurant', 'เอ็มเค', 'sukishi', 'ซูกิชิ', 'barbqplaza', 'บาร์บีคิวพลาซ่า', 'pizza', 'พิซซ่า', 'swensen', 'สเวนเซ่น', 'yayoi', 'ยาโยอิ', 'fujirestaurant', 'shabushi', 'ชาบูชิ', 'burgerking', 'เบอร์เกอร์คิง', 'sizzler', 'ซิซซ์เล่อร์', 'afteryou', 'อาฟเตอร์ยู', 'texaschicken', 'เท็กซัสชิคเก้น', 'chesters', 'เชสเตอร์', 'sushiro', 'ซูชิโร่', 'ootoya', 'โอโตยะ', 'ร้านอาหาร', 'restaurant', 'ข้าวมันไก่', 'ก๋วยเตี๋ยว'], ['food']],
  [['starbucks', 'สตาร์บัคส์', 'cafeamazon', 'คาเฟ่อเมซอน', 'อเมซอน', 'truecoffee', 'ทรูคอฟฟี่', 'inthanin', 'อินทนิล', 'chatramue', 'ชาตรามือ', 'tigersugar', 'dakasi', 'ดาคาซี่', 'punthai', 'พันธุ์ไทย', 'allcafe', 'ออลคาเฟ่', 'blackcanyon', 'แบล็คแคนยอน', 'doikham', 'ดอยคำ', 'coffee', 'กาแฟ'], ['drink', 'food']],
  [['7eleven', 'เซเว่น', 'cpall', 'ซีพีออลล์', 'lotuss', 'lotus', 'โลตัส', 'bigc', 'บิ๊กซี', 'topsmarket', 'tops', 'ท็อปส์', 'makro', 'แม็คโคร', 'familymart', 'แฟมิลี่มาร์ท', 'lawson', 'ลอว์สัน', 'villamarket', 'วิลล่ามาร์เก็ต', 'gourmetmarket', 'กูร์เมต์', 'foodland', 'ฟู้ดแลนด์', 'maxvalu', 'แม็กซ์แวลู', 'cjmore', 'ซีเจมอร์'], ['grocery', 'food', 'shop']],
  [['watsons', 'วัตสัน', 'boots', 'บู๊ทส์', 'โรงพยาบาล', 'hospital', 'คลินิก', 'clinic', 'ร้านยา', 'pharmacy', 'ฟาร์มาซี', 'เภสัช', 'ทันตกรรม', 'dental', 'fascino', 'ฟาซซิโน่', 'fitness', 'ฟิตเนส'], ['health', 'shop']],
  [['shopee', 'ช้อปปี้', 'lazada', 'ลาซาด้า', 'tiktokshop', 'central', 'เซ็นทรัล', 'robinson', 'โรบินสัน', 'uniqlo', 'ยูนิโคล่', 'zara', 'ikea', 'อิเกีย', 'homepro', 'โฮมโปร', 'powerbuy', 'เพาเวอร์บาย', 'bananait', 'บานาน่า', 'thaiwatsadu', 'ไทวัสดุ', 'globalhouse', 'โกลบอลเฮ้าส์', 'emporium', 'emquartier', 'siamparagon', 'iconsiam', 'ไอคอนสยาม', 'terminal21', 'miniso', 'มินิโซ', 'daiso', 'ไดโซะ', 'eveandboy', 'อีฟแอนด์บอย', 'beautrium', 'บิวเทรี่ยม', 'decathlon', 'ดีแคทลอน', 'supersports', 'ซูเปอร์สปอร์ต'], ['shop']],
  [['การไฟฟ้า', 'การประปา', 'advancedinfo', 'เอไอเอส', 'ais', 'truemove', 'ทรูมูฟ', 'truecorporation', 'ทรูคอร์ปอเรชั่น', 'trueonline', 'dtac', 'ดีแทค', 'totalaccess', 'โททัลแอ็คเซ็ส', '3bb', 'ทริปเปิลที', 'triplet', 'ntplc', 'โทรคมนาคมแห่งชาติ'], ['bills']],
  [['netflix', 'spotify', 'youtube', 'disney', 'steam', 'playstation', 'nintendo', 'majorcineplex', 'เมเจอร์ซีนีเพล็กซ์', 'sfcinema', 'เอสเอฟซีเนม่า', 'joox', 'viu', 'wetv', 'iqiyi', 'hbogo', 'primevideo', 'trueid', 'ทรูไอดี', 'monomax'], ['fun']],
  [['grab', 'แกร็บ', 'bolt', 'โบลท์', 'bts', 'บีทีเอส', 'rabbit', 'แรบบิท', 'mrt', 'รถไฟฟ้า', 'bem', 'ทางด่วน', 'easypass', 'อีซี่พาส', 'mpass', 'ptt', 'ปตท', 'shell', 'เชลล์', 'bangchak', 'บางจาก', 'caltex', 'คาลเท็กซ์', 'esso', 'เอสโซ่', 'susco', 'ซัสโก้', 'airasia', 'แอร์เอเชีย', 'nokair', 'นกแอร์', 'thaiairways', 'การบินไทย', 'lionair', 'ไลอ้อนแอร์', 'vietjet', 'เวียตเจ็ท', 'bangkokairways', 'บางกอกแอร์เวย์ส', 'การรถไฟ', 'srt', 'บขส', 'transport'], ['travel']]
].map(([keys, kinds]) => [keys.map(k => SlipParser.norm(k)), kinds]);
function knownShopKinds(name) {
  const rk = SlipParser.nameKey(name); if (rk.length < 2) return null;
  const hit = KNOWN_SHOPS.find(([keys]) => keys.some(k => k.length >= 4 ? rk.includes(k) : rk.startsWith(k)));
  return hit ? hit[1] : null;
}
function catOfKind(kind) {
  const words = CAT_KINDS[kind] || [];
  const names = listFor('expense').map(x => parseItem(x).name).filter(n => n !== NONE);
  return names.find(n => { const l = n.toLowerCase(); return words.some(w => l.includes(w)); }) || '';
}
function guessCat(name) {
  if (!name) return '';
  const own = LS.get('slipCats', {})[SlipParser.nameKey(name)];
  if (own && listFor('expense').some(x => parseItem(x).name === own)) return own;
  const kinds = knownShopKinds(name) || [];
  for (const k of kinds) { const c = catOfKind(k); if (c) return c; }
  return '';
}
/* ---------- typed entry ("Type it" on the Add page): "ข้าวมันไก่ 30 ชาเย็น 25 เมื่อวาน" -> two entries.
   Read here on the device; nothing is sent anywhere. Each amount takes the words before it as its name. The type comes from the words:
   "+" or income words = income, train / taxi / fuel words = travel (when a matching travel type exists), anything else = an expense. ---------- */
const QK_NUM = /(\+\s*)?(?<![a-zA-Z\d.,])(\d[\d,]*(?:\.\d+)?(?:k(?![a-zก-๙]))?)(?!-?(?![x×]\s*\d)[a-zA-Z\d])((?:\s*[+\-*x×]\s*\d[\d,]*(?:\.\d+)?(?:k(?![a-zก-๙]))?)*)(?:\s*(?:บาท|บ\.|฿|baht|thb))?/gi;
// income: "+", income words anywhere, "ได้/รับ…" at the start, or "…ให้ / โอนมา" at the end (แม่โอนให้ = money in; โอนให้แม่ = money out)
const QK_INCOME = /ขาย|เงินเดือน|โบนัส|ค่าจ้าง|ค่าแรง|รายได้|ปันผล|ดอกเบี้ย|เงินคืน|คืนเงิน|ฟรีแลนซ์|อั่งเปา|แต๊ะเอีย|ค่าคอม|คอมมิชชั่น|ทิป|ถูกหวย|ถูกรางวัล|ถูกลอตเตอรี่|เงินโอนเข้า|เงินเข้า|cashback|salary|bonus|income|refund|dividend|interest|commission|^(ได้|รับ)|(ให้|ให้มา|โอนมา|ส่งมา|โอนเข้า)$/i;
const QK_OUT = /^(จ่าย|ซื้อ|เลี้ยง|โอนให้|ให้)|จ่าย|ซื้อ|เลี้ยง/;   // paying, buying or treating someone stays an expense, even with "ให้" at the end
const QK_INC_CAT = [[/อั่งเปา|แต๊ะเอีย|ของขวัญ|gift|(ให้|ให้มา|โอนมา|ส่งมา)$|^(แม่|พ่อ|ยาย|ตา|ปู่|ย่า|ป้า|น้า|อา|ลุง|พี่|น้อง|แฟน)/i, /gift|ของขวัญ|ได้รับ/i],
  [/เงินเดือน|salary|โบนัส|bonus|ค่าแรง/i, /salary|เงินเดือน/i], [/ขาย|ค่าจ้าง|ฟรีแลนซ์|ค่าคอม|คอมมิชชั่น|ทิป|งาน|freelance|side|commission/i, /side|เสริม|ขาย|ธุรกิจ|business/i],
  [/ดอกเบี้ย|ปันผล|interest|dividend|หุ้น|กองทุน/i, /interest|invest|ดอกเบี้ย|ลงทุน|ปันผล/i], [/./, /other|อื่น/i]];
const QK_TRAVEL = [[/airport\s*link|แอร์พอร์ต|\barl\b/i, /airport|แอร์พอร์ต|arl/i], [/bts|mrt|บีทีเอส|รถไฟฟ้า|สายสีม่วง|สายสีน้ำเงิน|skytrain|subway/i, /bts|mrt/i],
  [/taxi|แท็กซี่|แทกซี่|แกร็บ|grab(?!\s*food)|bolt|โบลท์|indrive/i, /taxi|แท็กซี่|grab|แกร็บ/i], [/วิน|มอไซ|motorbike|motorcycle/i, /motor|วิน|มอไซ/i],
  [/รถเมล์|สองแถว|รถตู้|\bbus\b|songthaew/i, /bus|รถเมล์|สองแถว/i], [/น้ำมัน|ปตท|\bptt\b|shell|เชลล์|บางจาก|\bfuel\b|\bgas\b|แก๊ส|ชาร์จรถ|\bev\b/i, /fuel|น้ำมัน/i],
  [/ทางด่วน|ที่จอด|จอดรถ|toll|parking|easy\s*pass|m-?pass/i, /toll|parking|ทางด่วน|ที่จอด/i], [/เดินทาง|ค่าเดินทาง|ค่ารถ|travel|transport/i, /other|อื่น/i]];
const QK_KINDS = [['bills', /ค่าไฟ|ค่าน้ำ|ค่าเน็ต|อินเทอร์เน็ต|internet|wifi|ไวไฟ|ค่าโทร|ค่ามือถือ|ค่าโทรศัพท์|ค่าส่วนกลาง/i],
  ['food', /ข้าว|ก๋วยเตี๋ยว|เตี๋ยว|ส้มตำ|ชาบู|หมูกระทะ|บุฟเฟ่|ปิ้งย่าง|ขนม|อาหาร|กับข้าว|มื้อ|ราเมง|ซูชิ|พิซซ่า|เบอร์เกอร์|ไก่ทอด|โจ๊ก|ผัด|แกง|ยำ|ลูกชิ้น|ไอติม|ไอศกรีม|เค้ก|ขนมปัง|ผลไม้|สุกี้|หมูปิ้ง|บะหมี่|เกาเหลา|ข้าวเหนียว|lunch|dinner|breakfast|food|meal/i],
  ['drink', /กาแฟ|ชา(?!บู)|โกโก้|นมสด|นม|น้ำ|เบียร์|ลาเต้|อเมริกาโน่|มอคค่า|คาปู|เอสเปรส|ไข่มุก|smoothie|coffee|latte|tea|drink|beer/i],
  ['grocery', /ของใช้|สบู่|ยาสีฟัน|ทิชชู่|ผงซักฟอก|แชมพู|ซูเปอร์|ตลาด/i], ['health', /ยา(?![งย])|หมอ|คลินิก|โรงพยาบาล|ทำฟัน|วิตามิน|ฟิตเนส/i],
  ['shop', /เสื้อ|กางเกง|รองเท้า|กระเป๋า|ช้อป|ช็อป|ipad|iphone|มือถือ|โทรศัพท์ใหม่|โน้ตบุ๊ก|notebook|laptop|หูฟัง|airpods|ทีวี|ตู้เย็น|แอร์ใหม่|เครื่องสำอาง|ลิป|น้ำหอม/i],
  ['gift', /^(โอน)?ให้(แม่|พ่อ|ยาย|ตา|ปู่|ย่า|ป้า|น้า|อา|ลุง|พี่|น้อง|แฟน|ลูก)|ทำบุญ|บริจาค|ใส่ซอง|ซองงาน|ช่วยงาน|กฐิน|ผ้าป่า|ใส่บาตร|ของขวัญ|donat|gift/i], ['home', /ค่าเช่า|ค่าห้อง|ค่าหอ|ค่าบ้าน|ค่าคอนโด|ผ่อนบ้าน|rent/i],
  ['edu', /ค่าเรียน|ค่าเทอม|คอร์ส|ติวเตอร์|หนังสือ|course|tuition/i], ['fun', /หนัง|เกม|คอนเสิร์ต|คาราโอเกะ|หวย|ลอตเตอรี่|movie|game|concert/i]];
const qkKey = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
let qkHist = null;
function qkHistory() {   // the category last used for each note, so "ชาบู 220" lands where the last ชาบู went
  if (qkHist && qkHist.n === tx.length) return qkHist.m;
  const m = {};
  sortTx(tx).reverse().forEach(t => { const k = qkKey(t.note); if (!k || isSplit(t) || t.type === 'transfer' || k.length > 40) return; if (t.category === NONE && !t.travel) return; m[k] = { type: t.type, travel: !!t.travel, cat: t.travel ? t.sub : t.category }; });
  qkHist = { n: tx.length, m }; return m;
}
function qkEval(first, rest) {
  const num = x => { const k = /k$/i.test(x); const n = parseFloat(String(x).replace(/[,k]/gi, '')); return isFinite(n) ? (k ? n * 1000 : n) : 0; };
  let v = num(first);
  String(rest || '').replace(/\s*([+\-*x×])\s*(\d[\d,]*(?:\.\d+)?k?)/gi, (_, op, n) => { const b = num(n); v = op === '+' ? v + b : op === '-' ? v - b : v * b; return ''; });
  return Math.round(v * 100) / 100;
}
const QK_TH_MON = [['ม','ค','มกรา','คม'],['ก','พ','กุมภา','พันธ์'],['มี','ค','มีนา','คม'],['เม','ย','เมษา','ยน'],['พ','ค','พฤษภา','คม'],['มิ','ย','มิถุนา','ยน'],
  ['ก','ค','กรกฎา','คม'],['ส','ค','สิงหา','คม'],['ก','ย','กันยา','ยน'],['ต','ค','ตุลา','คม'],['พ','ย','พฤศจิกา','ยน'],['ธ','ค','ธันวา','คม']];
const QK_EN_MON = ['jan(?:uary)?','feb(?:ruary)?','mar(?:ch)?','apr(?:il)?','may','june?','july?','aug(?:ust)?','sep(?:t(?:ember)?)?','oct(?:ober)?','nov(?:ember)?','dec(?:ember)?'];
// one group per month, so the matched group's number is the month: ม.ค. / มค / มกรา / มกราคม ... and jan / january
const QK_MON = '(?:' + QK_TH_MON.map(([a, b, c, d]) => '(' + c + '(?:' + d + ')?|' + a + '\\.\\s?' + b + '\\.?|' + a + b + '(?![ก-ฮ]))').join('|') + '|'
  + QK_EN_MON.map(x => '(\\b' + x + '\\b\\.?)').join('|') + ')';
const QK_YR = '(?:\\s*(25\\d\\d|20\\d\\d|[6-9]\\d)(?![\\d.,]|\\s*(?:บาท|บ\\.|฿)))?';
function qkMonDay(d, mo, y) {   // a day of a month; with no year, the last one that is not in the future
  const today = new Date();
  d = +d; if (!(d >= 1 && d <= 31 && mo >= 0 && mo <= 11)) return '';
  let yr = y ? +y : today.getFullYear(); if (yr < 100) yr += 2500; if (yr > 2400) yr -= 543;
  let dt = new Date(yr, mo, d); if (dt.getMonth() !== mo) return '';
  if (!y && dt > today) dt = new Date(yr - 1, mo, d);
  return ymd(dt);
}
const qkMonOf = g => { for (let k = 0; k < 24; k++) if (g[k]) return k % 12; return -1; };
const QK_TH_D = { ศูนย์: 0, หนึ่ง: 1, เอ็ด: 1, สอง: 2, ยี่: 2, สาม: 3, สี่: 4, ห้า: 5, หก: 6, เจ็ด: 7, แปด: 8, เก้า: 9 }, QK_TH_U = { สิบ: 10, ร้อย: 100, พัน: 1e3, หมื่น: 1e4, แสน: 1e5, ล้าน: 1e6 };
const QK_TH_W = '(?:' + Object.keys(QK_TH_D).concat(Object.keys(QK_TH_U)).join('|') + ')';
const QK_TH_NUM = new RegExp(QK_TH_W + '+(?:\\s*(บาท))?', 'g');
function qkThNum(w) {   // ห้าสิบ → 50, สองพันห้า → 2500, หนึ่งร้อยยี่สิบ → 120
  let total = 0, sec = 0, d = null, lastU = 0;
  const toks = w.match(new RegExp(QK_TH_W, 'g')) || [];
  toks.forEach(t => {
    if (t in QK_TH_D) d = QK_TH_D[t];
    else { const u = QK_TH_U[t]; if (u === 1e6) { total = (total + sec + (d || 0)) * 1e6 || 1e6; sec = 0; } else sec += (d === null ? 1 : d) * u; d = null; lastU = u; }
  });
  if (d !== null) sec += lastU >= 100 && toks.length > 1 && !(toks[toks.length - 2] in QK_TH_D) ? d * lastU / 10 : d;   // สองพันห้า: the last digit counts in the next unit down
  return total + sec;
}
function qkThNums(s) {   // number words become digits, padded to the same length so positions still point into what was typed
  return s.replace(/[๐-๙]/g, c => String(c.charCodeAt(0) - 0x0E50)).replace(QK_TH_NUM, (all, baht, off, str) => {
    const after = str.slice(off + all.length), before = str.slice(0, off);
    if (!baht && !(/^\s|^$/.test(after))) return all;   // สิบล้อ, ร้อยละ: a word, not a number
    const body = all.replace(/\s*บาท$/, ''), n = qkThNum(body);
    if (!baht && /[ก-๙]$/.test(before) && !new RegExp(Object.keys(QK_TH_U).join('|')).test(body)) return all;   // ข้าวสาม 30: part of the name
    if (!(n > 0)) return all;
    const out = String(n) + (baht ? 'บาท' : '');
    return out.length <= all.length ? out + ' '.repeat(all.length - out.length) : all;
  });
}
function qkDate(text) {   // every day word in the text, where it is: เมื่อวาน, 3 วันก่อน, 12/12, วันที่ 2 พ.ย., 2 nov 2026, วันที่ 5
  const today = new Date(), marks = [];
  const blank = x => ' '.repeat(x.length);   // same length, so positions still point into what was typed
  const rules = [
    [new RegExp('(?:วันที่|วันที)?\\s*(?<![\\d.,])(\\d{1,2})\\s*' + QK_MON + QK_YR, 'gi'), g => qkMonDay(g[0], qkMonOf(g.slice(1, 25)), g[25])],
    [new RegExp('(?<![a-z])' + '(?:' + QK_EN_MON.map(x => '(' + x + ')').join('|') + ')(?![a-z])\\.?\\s*(\\d{1,2})(?!\\d)(?:,?\\s*(20\\d\\d))?', 'gi'), g => qkMonDay(g[12], qkMonOf(g.slice(0, 12).concat(Array(12))), g[13])],
    [/(?<![\d.,])(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?![\d/])/g, g => qkMonDay(g[0], g[1] - 1, g[2] && (g[2].length === 2 ? (+g[2] > 50 ? '25' : '20') + g[2] : g[2]))],
    [/(?<![\d.,])(\d{1,2})\s*วัน(?:ก่อน|ที่แล้ว|ที่ผ่านมา)|(\d{1,2})\s*days?\s*ago/gi, g => ymd(addDays(today, -(+(g[0] || g[1])))) ],
    [/เมื่อวานซืน|วานซืน/g, () => ymd(addDays(today, -2))],
    [/เมื่อวาน|yesterday/gi, () => ymd(addDays(today, -1))],
    [/วันนี้|today/gi, () => todayStr()],
    [/(?:วันที่|วันที)\s*(\d{1,2})(?![\d.,])/g, g => {   // วันที่ 5 alone: this month, or last month when the 5th has not come yet
      const d = +g[0]; let dt = new Date(today.getFullYear(), today.getMonth(), d);
      if (dt > today) dt = new Date(today.getFullYear(), today.getMonth() - 1, d);
      return d >= 1 && d <= 31 && dt.getDate() === d ? ymd(dt) : '';
    }],
  ];
  rules.forEach(([re, fn]) => {
    text = text.replace(re, (...a) => {
      const all = a[0], off = a.find((x, k) => k > 0 && typeof x === 'number'), g = a.slice(1, a.indexOf(off));
      const lead = all.length - all.trimStart().length, body = all.slice(lead);
      const date = fn(g);
      if (!date) return all;
      marks.push({ pos: off + lead, date: date > todayStr() ? todayStr() : date });
      return all.slice(0, lead) + blank(body);
    });
  });
  marks.sort((p, q) => p.pos - q.pos);
  return { text, marks };
}
/* ---- the on-device AI (catai.js): a shared model trained ahead of time, plus one learned from this user's own entries ---- */
let qkAiModel = null, qkAiLoading = null, qkPm = null;
function qkAiLoad() {   // the shared model (catai-model.json, ~90 KB sent) is fetched once and kept by the service worker
  if (qkAiModel || !window.CatAI) return Promise.resolve(qkAiModel);
  if (qkAiLoading) return qkAiLoading;
  return (qkAiLoading = fetch('catai-model.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).then(m => { qkAiModel = m; if (m && ui.page === 'entry' && ui.smart) renderEntry(); return m; })
    .catch(() => null).finally(() => { qkAiLoading = null; }));
}
// the model's classes -> this user's own list names
const QK_AI_EXP = { e_food: 'food', e_drink: 'drink', e_grocery: 'grocery', e_home: 'home', e_bills: 'bills', e_shop: 'shop', e_health: 'health', e_fun: 'fun', e_gift: 'gift', e_edu: 'edu', e_pet: 'pet' };
const QK_AI_TRV = { t_rail: /bts|mrt/i, t_airport: /airport|แอร์พอร์ต|arl/i, t_taxi: /taxi|แท็กซี่|grab|แกร็บ/i, t_moto: /motor|วิน|มอไซ/i, t_bus: /bus|รถเมล์|สองแถว/i, t_fuel: /fuel|น้ำมัน/i, t_toll: /toll|parking|ทางด่วน|ที่จอด/i, t_other: /other|อื่น/i };
const QK_AI_INC = { i_salary: /salary|เงินเดือน/i, i_side: /side|เสริม|ขาย|ธุรกิจ|business|freelance/i, i_gift: /gift|ของขวัญ|ได้รับ/i, i_interest: /interest|invest|ดอกเบี้ย|ลงทุน|ปันผล/i, i_other: /other|อื่น/i };
const QK_EXTRA_KINDS = { fun: ['entertain', 'บันเทิง', 'fun', 'สนุก', 'leisure'], pet: ['pet', 'สัตว์', 'แมว', 'หมา'] };
function qkAiMap(c) {   // one class -> { type, travel, cat } in this user's lists, or null when they have nothing like it
  if (c[0] === 'i') { const hit = listFor('income').map(x => parseItem(x).name).find(n => QK_AI_INC[c].test(n)); return { type: 'income', cat: hit || '' }; }
  if (c[0] === 't') {
    const hit = listFor('travel').map(x => parseItem(x).name).find(n => QK_AI_TRV[c].test(n));
    if (hit) return { type: 'expense', travel: true, cat: hit };
    const cat = catOfKind('travel'); return cat ? { type: 'expense', cat } : null;
  }
  const k = QK_AI_EXP[c]; if (!k) return null;
  let cat = catOfKind(k);
  if (!cat && QK_EXTRA_KINDS[k]) { const words = QK_EXTRA_KINDS[k]; cat = listFor('expense').map(x => parseItem(x).name).find(n => words.some(w => n.toLowerCase().includes(w))) || ''; }
  return cat ? { type: 'expense', cat } : null;
}
function qkPersonal() {   // learned from this user's entries (newer ones count more); rebuilt only when the entries change
  if (!window.CatAI) return null;
  if (qkPm && qkPm.n === tx.length) return qkPm.m;
  const list = sortTx(tx).slice(0, 3000), rows = [];
  list.forEach((t, i) => {
    const note = String(t.note || '').trim(); if (!note || note.length > 40 || t.type === 'transfer' || isSplit(t)) return;
    const cat = t.travel ? t.sub : t.category; if (!cat || (cat === NONE && !t.travel)) return;
    rows.push({ text: note.split(' · ')[0], label: JSON.stringify([t.type, t.travel ? 1 : 0, cat]), w: i < 300 ? 2 : 1 });
  });
  const m = window.CatAI.trainPersonal(rows);
  qkPm = { n: tx.length, m }; return m;
}
function qkAi(name, plus) {   // { type, travel, cat, ai: 1 } when either model is sure enough, else null
  if (!window.CatAI || !name) return null;
  qkAiLoad();
  const pm = qkPersonal(), pp = window.CatAI.predictPersonal(pm, name);
  for (const o of pp.slice(0, 2)) {
    const [type, trv, cat] = JSON.parse(o.c), lc = pm.cls[o.c];
    if (plus && type !== 'income') continue;
    if (!listFor(trv ? 'travel' : type).some(x => parseItem(x).name === cat)) continue;   // a category since removed from the lists
    if (o.p >= 0.8 && o.cover >= 0.5 && lc.n >= 2) return { type, travel: !!trv, cat, ai: 1 };
    break;
  }
  if (!qkAiModel) return null;
  const gp = window.CatAI.predict(qkAiModel, name).filter(o => !plus || o.c[0] === 'i');
  const top = gp[0]; if (!top || !top.known) return null;
  const r = qkAiMap(top.c);
  if (r && top.p >= (plus ? 0.3 : 0.5)) return Object.assign(r, { ai: 1, p: top.p });
  return null;
}
function qkGuess(name, plus) {
  const key = qkKey(name), own = (ui.qkOv || {})[key];
  if (own) return own;
  const hist = qkHistory()[key];
  if (hist && (!plus || hist.type === 'income')) return hist;   // typed exactly like an earlier entry: do it the same way
  const ai = qkAi(name, plus);
  if (ai) return ai;
  return qkRules(name, plus);
}
function qkRules(name, plus) {   // the word lists: used when the AI is not sure (or not loaded yet)
  const income = plus || (QK_INCOME.test(name) && !QK_OUT.test(name));
  if (income) {
    const cats = listFor('income').map(c => parseItem(c).name);
    for (const [w, c] of QK_INC_CAT) if (w.test(name)) { const hit = cats.find(n => c.test(n)); if (hit) return { type: 'income', cat: hit }; }
    return { type: 'income', cat: '' };
  }
  const trv = listFor('travel').map(c => parseItem(c).name);
  if (!/food|ฟู้ด/i.test(name)) for (const [w, c] of QK_TRAVEL) if (w.test(name)) { const hit = trv.find(n => c.test(n)); if (hit) return { type: 'expense', travel: true, cat: hit }; }
  let cat = guessCat(name);
  if (!cat) for (const [k, w] of QK_KINDS) if (w.test(name)) { cat = catOfKind(k); if (cat) break; }
  return { type: 'expense', cat };
}
/* ---- a train trip typed with no amount: "MRT ท่าพระไปบางหว้า" -> the fare from the tables, at the passenger type set in Settings -> Fare type ---- */
let qkStIdx = null;
function qkStations() {   // every way a station is written -> its station numbers (BTS and MRT share some names)
  if (qkStIdx) return qkStIdx;
  const m = new Map(), add = (k, i) => { k = String(k || '').toLowerCase().replace(/\s+/g, ' ').trim(); if (k.length < 3) return; if (!m.has(k)) m.set(k, []); if (!m.get(k).includes(i)) m.get(k).push(i); };
  MRT_ALL.forEach((st, i) => st.forEach(n => { add(n, i); const b = n.replace(/\s*\(.*?\)\s*/g, ' '); add(b, i); add(b.replace(/ฯ/g, ''), i); add(b.replace(/\s+/g, ''), i); }));
  return (qkStIdx = [...m.entries()].sort((a, b) => b[0].length - a[0].length));
}
const QK_RAIL = /\b(mrt|bts|arl)\b|รถไฟฟ้า|ใต้ดิน|บีทีเอส|เอ็มอาร์ที|แอร์พอร์ต\s*(?:เรล\s*)?ลิ[งๆ]ก์?|airport\s*(?:rail\s*)?link|skytrain|subway|สายสี/i;
function qkTrip(line) {   // { a, b, fare, sys, type, at: [[from, to], ...] } or null
  const low = line.toLowerCase(), hits = [];
  for (const [k, idx] of qkStations()) {
    let p = low.indexOf(k);
    while (p >= 0) { const e = p + k.length; if (!hits.some(h => p < h.e && e > h.s)) hits.push({ s: p, e, idx }); p = low.indexOf(k, e); }
  }
  if (hits.length < 2) return null;
  hits.sort((x, y) => x.s - y.s);
  const A = hits[0], B = hits[1], kw = (line.match(QK_RAIL) || [''])[0].toLowerCase();
  if (!kw && !/^\s*(ไป(?:ยัง|ที่)?|ถึง|to|-|–|—|→|->|>)\s*$/i.test(line.slice(A.e, B.s))) return null;   // two station names, said to be a trip
  const want = /bts|บีที|สายสีทอง/.test(kw) ? 'bts' : /arl|แอร์|airport/.test(kw) ? 'arl' : /mrt|เอ็ม|ใต้ดิน|subway/.test(kw) ? 'mrt' : '';
  let pair = null;
  for (const sys of [want, 'mrt', 'bts', 'arl'].filter(Boolean)) {
    for (const a of A.idx) for (const b of B.idx) if (!pair && a !== b && fareSysOf(a) === sys && fareSysOf(b) === sys) pair = [a, b];
    if (pair) break;
  }
  if (!pair) return null;
  const r = mrtFare(pair[0], pair[1]);
  if (!(r && r.fare > 0)) return null;
  return { a: pair[0], b: pair[1], fare: r.fare, sys: fareSysOf(pair[0]), type: r.type, at: [[A.s, A.e], [B.s, B.e]] };
}
function qkTrips(sNum, sTxt) {   // lines that are a trip: with no amount they get the fare; station names never count as amounts
  const trips = []; let off = 0;
  sNum.split('\n').forEach(line => {
    const t = /\S/.test(line) ? qkTrip(line) : null;
    if (t) {
      let bl = line; t.at.forEach(([x, y]) => { bl = bl.slice(0, x) + ' '.repeat(y - x) + bl.slice(y); });
      const re = new RegExp(QK_NUM.source, 'gi');
      if (re.test(bl)) sNum = sNum.slice(0, off) + bl + sNum.slice(off + line.length);   // an amount was typed: use it
      else {
        trips.push(Object.assign(t, { from: off, to: off + line.length, name: sTxt.slice(off, off + line.length).replace(/\s+/g, ' ').trim() }));
        sNum = sNum.slice(0, off) + ' '.repeat(line.length) + sNum.slice(off + line.length);
        sTxt = sTxt.slice(0, off) + ' '.repeat(line.length) + sTxt.slice(off + line.length);
      }
    }
    off += line.length + 1;
  });
  return { sNum, sTxt, trips };
}
const QK_QTY = /^\s*(?:แก้ว|ขวด|ชิ้น|อัน|ถุง|กล่อง|แพ็ค|แพ็ก|แพค|ห่อ|จาน|ชาม|ถ้วย|ฟอง|ลูก|ตัว|คน|ท่าน|ใบ|เล่ม|คู่|กก\.?|กิโล|ขีด|ลิตร|ซอง|แผ่น|ด้าม|เม็ด|แท่ง|หลอด|กระป๋อง|โหล|ที่|ครั้ง|รอบ|ชั่วโมง|ชม\.|คืน|เดือน|ปี|ไม้|พวง|มัด|กำ|หัว|ตลับ|เส้น|cups?|pcs|pieces?|bottles?|boxes|box|packs?|kg|nights?|months?|hours?|hrs?)(?![ก-ฮa-z])/i;
function qkParse(text) {   // the items, each with its own day: a day word before it on its line, else one that ends that line, else one from a line above with no amount
  const d = qkDate(String(text || '').replace(/[๐-๙]/g, c => String(c.charCodeAt(0) - 0x0E50)));
  const tr = qkTrips(qkThNums(d.text), qkThNums(d.text)), sn = tr.sNum, s = tr.sTxt;
  const items = [];
  let last = 0, m, pend = '';
  QK_NUM.lastIndex = 0;
  while ((m = QK_NUM.exec(sn))) {
    if (!m[3] && !/(บาท|บ\.|฿|baht|thb)\s*$/i.test(m[0]) && QK_QTY.test(sn.slice(QK_NUM.lastIndex))) continue;   // 2 แก้ว: how many, not how much
    const before = s.slice(last, m.index), from = last; last = QK_NUM.lastIndex;
    const plus = !!m[1] || /\+\s*$/.test(before) || /^\s*\+/.test(before);
    const name = before.replace(/^[\s+,;:·•\-–—/|]+|[\s+,;:·•\-–—/|=]+$/g, '').replace(/^(และ|กับ|แล้วก็|แล้ว)\s*/, '').trim();
    const amount = qkEval(m[2], m[3]);
    if (!(amount > 0)) continue;
    items.push(Object.assign({ name, amount, at: [from, last], pos: m.index }, qkGuess(name, plus)));
  }
  pend = s.slice(last).replace(/^[\s+,;:·•\-–—/|]+|[\s+,;:·•\-–—/|]+$/g, '').trim();
  tr.trips.forEach(t => { const g = qkAiMap(t.sys === 'arl' ? 't_airport' : 't_rail') || { type: 'expense', cat: '' };
    items.push(Object.assign({ name: t.name, amount: t.fare, at: [t.from, t.to], pos: t.from, fare: t.type }, g)); });
  items.sort((p, q) => p.pos - q.pos);
  const lineOf = p => s.slice(0, p).split('\n').length - 1;
  const lines = {};   // line -> { marks, items }
  const at = k => lines[k] || (lines[k] = { marks: [], items: [] });
  d.marks.forEach(x => at(lineOf(x.pos)).marks.push(x));
  items.forEach(it => at(lineOf(it.pos)).items.push(it));
  let carry = todayStr();
  Object.keys(lines).map(Number).sort((p, q) => p - q).forEach(k => {
    const L = lines[k];
    if (!L.items.length) { if (L.marks.length) carry = L.marks[L.marks.length - 1].date; return; }
    L.items.forEach(it => {
      const bef = L.marks.filter(x => x.pos < it.pos), aft = L.marks.filter(x => x.pos > it.pos);
      const tail = aft.length && !L.items.some(o => o.pos > aft[0].pos) ? aft[0] : null;   // ข้าว 50 เมื่อวาน: a day word that ends the line reaches back
      it.date = bef.length ? bef[bef.length - 1].date : tail ? tail.date : carry;
    });
  });
  const days = [...new Set(items.map(it => it.date))];
  const date = days.length === 1 ? days[0] : days.length ? '' : (d.marks.length ? d.marks[d.marks.length - 1].date : todayStr());
  return { items, date, pend };
}
function qkPay(type) {   // the account on the form; a card cannot receive income
  const m = effMethod();
  if (m === 'cash') return { method: 'cash', account: '', label: 'Cash' };
  if (m === 'card' && type !== 'income' && ui.card) return { method: 'account', account: CARD_PFX + ui.card, label: ui.card };
  const a = ui.account || accountNames()[0] || '';
  return { method: 'account', account: a, label: acctLabel(a) || 'Account' };
}
const qkRcKey = it => qkKey(it.name) + '|' + it.amount;
const qkDay = d => d === todayStr() ? T('Today') : T(dateLabel(d));
function qkModel(text) {   // what the Add page shows under the box, rebuilt on every keystroke by webui.js
  const r = qkParse(text), mp = maps();
  const items = r.items.map((it, i) => {
    const t = { type: it.type, travel: it.travel ? 1 : 0, category: it.travel ? TRAVEL : (it.cat || NONE), sub: it.travel ? it.cat : '' };
    const info = itemInfo(t, mp);
    const kind = it.type === 'income' ? 'Income' : it.travel ? 'Travel' : 'Expense';
    return { i, at: it.at, key: qkKey(it.name), mode: it.type === 'income' ? 'income' : it.travel ? 'travel' : 'expense', cat: it.cat || '', name: it.name || T(info.title), icon: info.icon, tint: info.tint, img: info.img,
      ai: !!it.ai, rc: !!(ui.qkRc || {})[qkRcKey(it)], sub: (r.date ? '' : qkDay(it.date) + ' · ') + (it.type === 'income' && !it.cat ? T(kind) : it.travel && !it.fare ? T(kind) + ' · ' + T(info.title) : T(info.title)) + (it.fare ? ' · ' + (curLang() === 'th' ? 'ค่าโดยสาร' + { general: 'ทั่วไป', student: 'นักเรียน', senior: 'ผู้สูงอายุ' }[it.fare] : T(FARE_TL[it.fare]) + ' fare') : ''), date: it.date, amt: (it.type === 'income' ? '+' : '−') + baht(it.amount), vk: it.type === 'income' ? 'inc' : it.travel ? 'trv' : 'exp' };
  });
  const n = items.length, th = curLang() === 'th';
  const pay = qkPay('expense'), day = r.date ? qkDay(r.date) : (th ? 'หลายวัน' : 'Several days');
  return { items, pend: r.pend, n, day, pay: T(pay.label), date: r.date,
    meta: n ? (th ? 'พบ ' + n + ' รายการ' : n + (n === 1 ? ' entry' : ' entries')) : '',
    save: n ? (th ? 'บันทึก ' + n + ' รายการ' : 'Save ' + n + (n === 1 ? ' entry' : ' entries')) : T('Save') };
}
window.LMQK = qkModel;
// the picker for one typed entry: every expense category, travel type and income category, with what is chosen now
window.LMQKOPTS = () => [['expense', 'Expense'], ['travel', 'Travel'], ['income', 'Income']].map(([mode, head]) => ({ head: T(head), mode,
  opts: listFor(mode).map(c => { const p = parseItem(c); return { v: p.name, n: T(tn(p.name)), icon: iconOut(p.icon || (mode === 'travel' ? '🚌' : mode === 'income' ? '💰' : '🏷️')) }; }) }));
function qkSave(text) {
  const r = qkParse(text);
  if (!r.items.length) { const th = curLang() === 'th'; toast(r.pend ? (th ? 'ใส่จำนวนเงินต่อท้ายแต่ละรายการ' : 'Add an amount after each item') : (th ? 'พิมพ์สิ่งที่จ่าย ตามด้วยจำนวนเงิน' : 'Type what you paid, then the amount')); return; }
  const now = Date.now(), saved = [];
  r.items.forEach((it, k) => {
    const pay = qkPay(it.type);
    const t = { id: uid(), date: it.date || todayStr(), type: it.type, amount: it.amount, method: pay.method, account: pay.account,
      category: it.travel ? TRAVEL : (it.cat || NONE), sub: it.travel ? it.cat : '', note: it.name, travel: it.travel ? 1 : 0, createdAt: new Date(now + k).toISOString() };
    const rc = (ui.qkRc || {})[qkRcKey(it)]; if (rc) t.rc = 1;
    tx.push(t); queue.push({ op: 'add', tx: t }); saved.push(t);
    if (rc) receiptPut(t.id, rc);
    const ov = (ui.qkOv || {})[qkKey(it.name)];   // a category the user picked by hand: remembered for this name
    if (ov && it.name && it.type === 'expense' && !it.travel && it.cat) { const cats = LS.get('slipCats', {}); cats[SlipParser.nameKey(it.name)] = it.cat; LS.set('slipCats', cats); }
  });
  saveTx(); saveQueue();
  statAdd('type', r.items.length); missionDone('type');
  const total = r.items.reduce((a, it) => a + (it.type === 'income' ? 0 : it.amount), 0), inc = r.items.every(it => it.type === 'income');
  ui.qkOv = {}; ui.qkRc = {}; entryClear++; entryFill = ''; entryNote = '';
  renderEntry();
  const th = curLang() === 'th', n = r.items.length;
  toast('✓ ' + (th ? 'บันทึก ' + n + ' รายการแล้ว' : 'Saved ' + n + (n === 1 ? ' entry' : ' entries')) + (total > 0 ? ' · ' + baht(total) : ''), null, inc ? 'coins' : '');
  sync();
  const lastExp = saved.filter(t => t.type === 'expense').pop(); if (lastExp) budgetAlert(lastExp);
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
function applySlip(lines, thai, img) {   // img: the photo, attached to what the slip becomes (or alone, when it is not a slip)
  const r = SlipParser.parse(lines);
  const typed = ui.smart && ui.page === 'entry' && typeof window.LMQKADD === 'function';
  if (r.from && !r.to) {      // the receiver block was not found: look for a wallet's name anywhere on the slip
    const all = SlipParser.norm((lines || []).join(' '));
    const w = ['gwallet', 'truemoney', 'paotang', 'เป๋าตัง'].find(x => all.includes(x));
    if (w) { const b = ({ 'เป๋าตัง': 'paotang' })[w] || w; r.to = { name: '', bank: b, digits: '', last3: '', key: b + ':', blockText: '' }; }
  }
  if (!lines || !lines.length || !(r.amount > 0)) {
    statInc('ocr_fail');
    if (img && !typed) { if (ui.page !== 'entry') showPage('entry'); entryReceipt = img; renderEntry(); toast(curLang() === 'th' ? '📎 ไม่พบสลิปในรูปนี้ · แนบรูปไว้กับรายการแล้ว' : '📎 No slip found · the photo is attached to this entry'); return; }
    if (img && typed) { toast(curLang() === 'th' ? 'ไม่พบสลิปในรูปนี้ · ถ้าจะแนบรูปใบเสร็จ กดดินสอเพื่อกรอกเอง' : 'No slip found · to attach a receipt photo, switch to Fill in'); return; }
    toast(!lines || !lines.length ? "Couldn't read this image" : "Couldn't find an amount on this slip"); return;
  }
  statInc('ocr_ok'); statUse('slip');
  if (ui.page !== 'entry') showPage('entry');
  const fa = slipResolve(r.from), ta = slipResolve(r.to);
  // a receiver that is the wallet product itself (e.g. "KTB G-WALLET", no person's title) = topping up an own wallet, even if no account with that name exists yet
  const walletGeneric = !!(r.to && SLIP_WALLETS[r.to.bank] && !/\b(mr|mrs|ms|miss)\b\.?|นาย|นาง|น\.ส\./i.test(r.to.name || ''));
  const walletTo = !!(r.to && SLIP_WALLETS[r.to.bank] && (ta || walletGeneric));
  let kind = 'expense';
  // sent to yourself: the same name on both ends, or the receiver is the name in your profile
  const me = String((settings.profile && settings.profile.name) || '');
  const toMe = !!(r.to && r.to.name && me && SlipParser.samePerson(r.to.name, me));
  if ((fa && ta && fa !== ta) || r.sameName || toMe || r.topup || walletTo) kind = 'transfer';
  else if (ta && !fa) kind = 'income';
  const dup0 = r.ref && LS.get('slipRefs', []).includes(r.ref);
  if (typed && kind !== 'transfer') {   // Type it: the slip becomes one more line, with its photo
    let name = kind === 'income' ? (r.from ? SlipParser.cleanName(r.from.name) : '') : (r.to ? SlipParser.cleanName(r.to.name) : '');
    if (kind === 'expense' && r.to) { const rk = SlipParser.nameKey(r.to.name); const hit = rk && merchantNames().find(n => { const k = SlipParser.norm(n); return k.length >= 3 && (rk.includes(k) || k.includes(rk)); }); if (hit) name = hit; }
    name = String(name || '').replace(/[\d.,]+/g, ' ').replace(/\s+/g, ' ').trim() || (curLang() === 'th' ? (kind === 'income' ? 'รับโอน' : 'โอนจ่าย') : (kind === 'income' ? 'Received' : 'Paid'));
    const dd = r.date && r.date !== todayStr() ? (() => { const d = parseYmd(r.date); return d.getDate() + '/' + (d.getMonth() + 1) + (d.getFullYear() !== new Date().getFullYear() ? '/' + d.getFullYear() : '') + ' '; })() : '';
    const line = dd + (kind === 'income' ? '+' : '') + name + ' ' + (Math.round(r.amount * 100) / 100);
    const it = qkParse(line).items.pop();
    if (img && it) ui.qkRc[qkRcKey(it)] = img;
    window.LMQKADD(line);
    toast(dup0 ? 'This slip was already added' : (curLang() === 'th' ? 'อ่านสลิปแล้ว · เพิ่มเป็นบรรทัดใหม่' + (img ? ' พร้อมแนบรูป' : '') : 'Slip read · added as a new line' + (img ? ' with its photo' : '')));
    return;
  }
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
  if (kind === 'expense' && r.to) ui.category = guessCat(r.to.name) || (ui.merchant ? guessCat(ui.merchant) : '');
  if (r.date) ui.date = r.date;
  entryFill = String(Math.round(r.amount * 100) / 100); entryNote = note;
  $('#amount').value = entryFill; $('#note').value = note; sizeAmount();
  entryClear++; ui.smart = false;
  if (img) entryReceipt = img;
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
  undo() { const f = undoAct; undoAct = null; clearTimeout(undoT); if (f) f(); },
  entry: entryAction,
  screen: screenAction,
  alertResult(token, id) { const r = alertWaiters[token]; delete alertWaiters[token]; if (r) r(id); },
  act(name) {
    if (name === 'recent') ui.page === 'recent' ? goBack() : showPage('recent');
    else if (name === 'friends' || name === 'notifs') ui.page === name ? goBack() : openFriendsPage(name);
    else if (name === 'back') goBack();
    else if (name === 'settings') $('#settingsBtn').click();
    else if (name === 'sheet') sheetAction();
    else if (name === 'txn-edit') { if (ui.page === 'txn' && txById(ui.txn)) openEdit(ui.txn); }
    else if (name === 'txn-dup') { if (ui.page === 'txn' && txById(ui.txn)) dupTx(ui.txn); }
    else if (name === 'goal-edit') { if (ui.page === 'goal') openGoalForm(ui.goal); }
    else if (name === 'goal-delete') { if (ui.page === 'goal') deleteGoal(ui.goal); }
    else if (name === 'sync') $('#syncBtn').click();
    else if (name === 'unlock') unlock();
    else if (String(name).indexOf('txn:dm:') === 0) dmTap(String(name).slice(4));   // a debt row opens its item (or asks for its account)
    else if (String(name).indexOf('txn:') === 0) openTxPage(String(name).slice(4));   // the web Home page opens an entry
    else if (TITLES[name] && name !== 'recent') showPage(name);
  },
  photo(dataUrl) {
    if (lf && (lf.sub === 'accounts' || CAT_SUBS.includes(lf.sub)) && /^data:image\//.test(String(dataUrl))) { lf.logo = String(dataUrl); formSession++; pushChrome(); return; }
    if (gf && /^data:image\//.test(String(dataUrl))) { gf.photo = String(dataUrl); pushChrome(); return; }
    if (/^data:image\//.test(String(dataUrl)) && ui.page === 'profile') { setProfile({ photo: String(dataUrl) }); toast('✓ Photo updated'); pushChrome(); } },   // only from Profile
  receipt(dataUrl) {      // a receipt photo from the native picker: for the entry being edited, or the one being added
    if (!/^data:image\//.test(String(dataUrl))) return;
    if (ed && !$('#editSheet').hidden) { ed.rcNew = String(dataUrl); ed.rcDel = false; pushChrome(); return; }
    entryReceipt = String(dataUrl); renderEntry(); toast('📎 Receipt attached — it is saved with this entry');
  },
  imported(name, text) { importData(name, text); },
  stmt(cardId, lines, name) { stmtRead(String(cardId || ''), Array.isArray(lines) ? lines.map(String) : [], String(name || '')).catch(() => toast("Couldn't read this statement")); },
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
    entryClear++; renderEntry(); statUse('fare');
    return true;
  },
  openPay() { ui.viaProfile = false; openSettings('pay'); },
  qrReceive(amount, note) {      // the person confirmed the money arrived: record it as income in the chosen account
    const amt = parseAmount(String(amount || '')), acc = ppAccount();
    if (!(amt > 0)) return false;
    if (!acc) { toast('Add an account in Settings first'); return false; }
    const t = { id: uid(), date: todayStr(), type: 'income', amount: amt, method: 'account', account: acc, category: NONE, sub: '', note: String(note || '').trim().slice(0, 120) || 'PromptPay', travel: 0, createdAt: new Date().toISOString() };
    tx.push(t); queue.push({ op: 'add', tx: t }); saveTx(); saveQueue(); statAdd('qr');
    toast('✓ Saved ' + baht(amt) + ' — nice!'); sync(); render();
    return true;
  },
  slip(lines, thai, img) { try { applySlip(Array.isArray(lines) ? lines : [], thai, /^data:image\//.test(String(img || '')) ? String(img) : ''); } catch (e) { toast("Couldn't read this slip"); } },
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
const TITLES = { friends: 'Friends', fadd: 'Add friend', friend: 'Friend', notifs: 'Notifications', fpay: 'Pay', group: 'Group', home: 'Lemoney', import: 'Review import', entry: 'Lemoney', subs: 'Bills', recent: 'Recent', summary: 'Summary', balance: 'Balance', debts: 'Debts', person: 'Person', settings: 'Settings', profile: 'Profile', goal: 'Goal' };
const SUBPAGE = { acct: 1, friends: 1, fadd: 1, friend: 1, notifs: 1, fpay: 1, group: 1, import: 1, recent: 1, settings: 1, person: 1, profile: 1, goal: 1, txn: 1 };   // full pages without the tab bar, with a back chevron
function showPage(name) {
  const prevPage = ui.page;
  if (prevPage === 'notifs' && name !== 'notifs' && typeof shMarkSeen === 'function') shMarkSeen();   // leaving Notifications: what was there has been seen
  if (prevPage === 'import' && name !== 'import') { meowUI = null; meowPending = null; }      // leaving the import review = cancel
  if (name !== 'settings' && name !== 'profile') ui.viaProfile = false;
  if (SUBPAGE[name] && !SUBPAGE[ui.page]) ui.backTo = ui.page || 'entry';
  ui.page = name;
  document.body.classList.toggle('on-recent', name === 'recent');
  document.body.classList.toggle('on-settings', name === 'settings');
  document.body.dataset.page = name;
  $('#backBtn').hidden = !SUBPAGE[name];
  gatePage(name);
  Object.keys(TITLES).forEach(p => { $('#page-' + p).hidden = p !== name; });
  $('#pageTitle').textContent = TITLES[name] || 'Entry details';
  $$('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.page === name));
  $('#recentBtn').classList.toggle('active', name === 'recent');
  if (name !== 'balance') ui.balEdit = false;
  if (name !== 'summary') ui.budEdit = false;
  if (prevPage !== name) {
    const dir = SUBPAGE[name] && !SUBPAGE[prevPage] ? 'in-fwd' : (!SUBPAGE[name] && SUBPAGE[prevPage] ? 'in-back' : 'in-fade');
    const el = $('#page-' + (name === 'txn' ? 'goal' : name));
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
  remBillsSync();
  if (settingsPulled || !hasBackend()) {
    const changed = postCardPlans() | refreshAssetValues();   // both run: card installments due, and today's asset prices
    if (changed && hasBackend()) setTimeout(() => sync(), 0);
  }
  if (ui.page === 'entry') renderEntry();
  else if (ui.page === 'home' || ui.page === 'import') { /* iPhone: drawn natively from homeModel() / meowModel() */ }
  else if (ui.page === 'recent') renderRecent();
  else if (ui.page === 'subs') renderSubs();
  else if (ui.page === 'balance') { renderBalance(); missionDone('balance'); }
  else if (ui.page === 'debts') renderDebtsWeb();
  else if (ui.page === 'goal') { if (!goalById(ui.goal)) { showPage('summary'); return; } }
  else if (ui.page === 'txn') { if (!txById(ui.txn)) { showPage(ui.txnFrom && ui.txnFrom !== 'txn' ? ui.txnFrom : 'recent'); return; } }
  else if (ui.page === 'person') { if (!peopleStat().some(x => x.key === ui.person)) { showPage('debts'); return; } }
  else if (ui.page === 'settings') { /* static form, filled by openSettings */ }
  else if (FR_PAGES[ui.page]) { /* drawn by webui.js from friendsScreen() */ }
  else renderSummary();
  renderDue();
  if (!hasBackend()) setSync('unset');
  if (settings.mis && settings.mis.on) missionSweep();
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
  ui.account = accountNames()[Number(b.dataset.acc)] || ui.account; renderEntry();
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
    if (['tax', 'pay', 'help', 'fare', 'account'].includes(ui.settingsSub) && ui.directSub) { ui.directSub = false; ui.settingsSub = ''; ui.leaving = true; try { goBack(); } finally { ui.leaving = false; } return; }
    if (ui.settingsSub) { if (SET_SUBS[ui.settingsSub]) persistLists(); ui.settingsSub = ui.settingsSub === 'taxinc' ? 'tax' : ''; render(); return; }   // back from a Settings sub-page (its lists are saved now)
    saveSettingsForm(); return;   // going back from Settings = save
  }
  if (ui.page === 'settings' && ui.viaProfile) { ui.viaProfile = false; showPage('profile'); return; }
  if (ui.page === 'txn') { showPage(ui.txnFrom && ui.txnFrom !== 'txn' ? ui.txnFrom : 'recent'); return; }
  if (ui.page === 'import') { meowAction('button', 'mj:cancel'); return; }
  if (ui.page === 'fadd' || ui.page === 'friend') { showPage('friends'); return; }
  if (ui.page === 'group') { showPage('debts'); return; }
  if (ui.page === 'fpay') { const f = fpay || {}; if (f.person) ui.person = f.person; showPage(f.from && f.from !== 'fpay' ? f.from : 'debts'); return; }
  if (ui.page === 'goal' && ui.goalFrom === 'profile') { ui.goalFrom = ''; showPage('profile'); return; }
  showPage(ui.backTo && !SUBPAGE[ui.backTo] ? ui.backTo : (IOSN ? 'home' : 'entry'));
};
$('#recentBtn').addEventListener('click', () => ui.page === 'recent' ? goBack() : showPage('recent'));
$('#backBtn').addEventListener('click', goBack);
$('#dueBanner').addEventListener('click', () => showPage('subs'));
$('#subAdd').addEventListener('click', () => openSub(''));
$('#subList').addEventListener('click', e => {
  const p = e.target.closest('[data-paid]');
  if (p) { payTap(p.dataset.paid); return; }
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
  if (ui.budEdit) { commitBudget(); ui.budEdit = false; ui.budDraft = {}; ui.budRoll = null; toast('Budget set'); }
  else { ui.budEdit = true; ui.budDraft = {}; ui.budRoll = Object.assign({}, budgets().roll); }
  renderSummary();
});
$('#recentMore').addEventListener('click', () => { ui.recentN += 50; renderRecent(); });
$('#weekSeg').addEventListener('click', e => {
  const b = e.target.closest('button[data-ws]'); if (!b) return;
  setWeekStart(b.dataset.ws);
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
if (IOSN && ui.page === 'entry') showPage('home'); else render();
initNative();
setTimeout(maybeRecap, 2500);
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

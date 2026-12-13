// Daily prices for "Other assets" (run by .github/workflows/prices.yml).
// Reads the stock symbols and Thai fund codes people have added (syms/{SYMBOL} and fnds/{CODE}: the name only, nothing about
// who holds it), fetches their prices and the Thai gold price, and writes one public document: prices/latest { json, at }.
// US symbols come from Finnhub; symbols with an exchange suffix (PTT.BK, 7203.T…) from Yahoo's chart feed, which has them all.
// Funds: the latest NAV from the SEC's Open API (api.sec.or.th, v2), when SEC_API_KEY is set.
// Secrets: PRICE_BOT_SA (service account JSON, role Cloud Datastore User), FINNHUB_KEY, SEC_API_KEY (optional).
import admin from 'firebase-admin';

const SA = JSON.parse(process.env.PRICE_BOT_SA || '{}');
const KEY = process.env.FINNHUB_KEY || '';
const SEC_KEY = process.env.SEC_API_KEY || '';
const DRY = process.argv.includes('--dry');   // fetch and print, write nothing
const MAX_SYMS = 300;
if (!SA.project_id) throw new Error('PRICE_BOT_SA is missing');
if (!KEY) throw new Error('FINNHUB_KEY is missing');

admin.initializeApp({ credential: admin.credential.cert(SA), projectId: SA.project_id });
const db = admin.firestore();
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ymd = d => d.toISOString().slice(0, 10);
const num = s => { const n = parseFloat(String(s).replace(/,/g, '')); return isFinite(n) ? n : 0; };
// a symbol's trading currency from its exchange suffix (Finnhub's free plan covers US listings, which have none)
const SUFFIX_CUR = { BK: 'THB', T: 'JPY', HK: 'HKD', L: 'GBP', SI: 'SGD', KS: 'KRW', TW: 'TWD', AX: 'AUD', TO: 'CAD', DE: 'EUR', PA: 'EUR', AS: 'EUR' };
const curOf = sym => { const m = sym.match(/\.([A-Z]+)$/); return m ? (SUFFIX_CUR[m[1]] || '') : 'USD'; };

async function quote(sym) {
  const r = await fetch('https://finnhub.io/api/v1/quote?symbol=' + encodeURIComponent(sym) + '&token=' + KEY);
  if (r.status === 429) { await sleep(5000); return quote(sym); }
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();   // { c: current, pc: previous close, t: unix time } — c is 0 for an unknown symbol
}

// a symbol with an exchange suffix, from Yahoo's chart feed: { c, t } like Finnhub's, c 0 when Yahoo does not know it
async function yquote(sym) {
  const r = await fetch('https://query1.finance.yahoo.com/v8/finance/chart/' + encodeURIComponent(sym) + '?range=5d&interval=1d', { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (r.status === 404) return { c: 0, d: null };
  if (r.status === 429) { await sleep(10000); return yquote(sym); }
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const m = (((await r.json()).chart || {}).result || [])[0];
  const meta = m && m.meta;
  return meta && meta.regularMarketPrice > 0 ? { c: meta.regularMarketPrice, t: meta.regularMarketTime, cur: meta.currency } : { c: 0, d: null };
}

/* Thai mutual funds, from the SEC Open API v2. A fund is typed by its code as the fund house shows it: the fund (K-INDIA) or
   one of its classes (KFGTECH-A). The codes are matched to SEC project ids from the list of registered funds, kept in
   srv/funds (only this job reads it) and refreshed once a week; then each fund's NAV of the last week, newest first. */
async function sec(path) {
  const r = await fetch('https://api.sec.or.th' + path, { headers: { 'Ocp-Apim-Subscription-Key': SEC_KEY, Accept: 'application/json' } });
  if (r.status === 429) { await sleep(15000); return sec(path); }
  if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + (await r.text()).slice(0, 200));
  return r.json();
}
// The envelope is {items, next_cursor}; a bare list or {data} is taken too, in case the API answers that way.
const secRows = j => Array.isArray(j) ? j : (j && (j.items || j.data)) || [];
const fcode = s => String(s || '').toUpperCase().replace(/\s+/g, '');
async function fundIndex() {
  const ref = db.doc('srv/funds'), snap = await ref.get(), have = snap.exists ? snap.data() : null;
  if (have && have.v === 2 && have.at > Date.now() - 7 * 864e5 && have.json) return JSON.parse(have.json);
  const map = {}; let cursor = '', pages = 0, rows = 0;
  do {
    const j = await sec('/v2/fund/general-info/profiles?page_size=1000' + (cursor ? '&next_cursor=' + encodeURIComponent(cursor) : ''));
    if (!pages && !secRows(j).length) console.log('funds: empty profile list, answer keys:', Object.keys(j || {}).join(','));
    for (const p of secRows(j)) {
      rows++;
      if (!p.proj_id || (p.cancel_date && String(p.cancel_date).slice(0, 10) <= ymd(new Date()))) continue;
      const v = { id: p.proj_id, cls: p.fund_class_name || '' };
      if (p.proj_abbr_name && !map[fcode(p.proj_abbr_name)]) map[fcode(p.proj_abbr_name)] = { id: p.proj_id, cls: '' };
      if (p.fund_class_name) map[fcode(p.fund_class_name)] = v;
    }
    cursor = j.next_cursor || ''; pages++;
  } while (cursor && pages < 400);
  // a list cut short (pages ran out) must not be kept, or a fund on a later page would read as unknown and be dropped
  map.__part = !!cursor;
  console.log('funds: index of', Object.keys(map).length - 1, 'codes from', rows, 'rows in', pages, 'pages' + (cursor ? ' (cut short)' : ''));
  if (!DRY && !cursor && Object.keys(map).length > 1) await ref.set({ v: 2, at: Date.now(), json: JSON.stringify(map) });
  return map;
}
async function fundNav(f) {
  const end = new Date(), start = new Date(Date.now() - 10 * 864e5);
  const j = await sec('/v2/fund/daily-info/nav?proj_id=' + encodeURIComponent(f.id) + '&start_nav_date=' + ymd(start) + '&end_nav_date=' + ymd(end) + '&page_size=100');
  const rows = secRows(j).filter(x => x.last_val > 0 && (!f.cls || !x.fund_class_name || fcode(x.fund_class_name) === fcode(f.cls)));
  rows.sort((a, b) => String(b.nav_date).localeCompare(String(a.nav_date)));
  return rows[0] ? { p: rows[0].last_val, t: String(rows[0].nav_date).slice(0, 10) } : null;
}

// Thai gold: the Gold Traders Association's price (96.5%). Its own site sits behind a Cloudflare bot check that a script cannot
// pass, so it is read from two services that publish that same price: Hua Seng Heng's price feed (its REF row is the
// association's price) and a community JSON service as the fallback. The two have always agreed.
async function goldPrice() {
  try {
    const rows = await (await fetch('https://apicheckprice.huasengheng.com/api/values/getprice/', { headers: { Accept: 'application/json' } })).json();
    const row = t => (Array.isArray(rows) ? rows : []).find(r => r && r.GoldType === t) || {};
    const bar = row('REF'), orn = row('JEWEL');
    const g = { bar: { buy: num(bar.Buy), sell: num(bar.Sell) }, orn: { buy: num(orn.Buy), sell: num(orn.Sell) } };
    if (g.bar.buy > 0 && g.orn.buy > 0) return Object.assign(g, { src: 'huasengheng (association price)', upd: String(bar.TimeUpdate || '') });
    console.log('gold: huasengheng had no prices');
  } catch (e) { console.log('gold: huasengheng failed', e.message); }
  try {
    const j = await (await fetch('https://api.chnwt.dev/thai-gold-api/latest')).json();
    const p = j && j.response && j.response.price;
    const g = { bar: { buy: num(p.gold_bar.buy), sell: num(p.gold_bar.sell) }, orn: { buy: num(p.gold.buy), sell: num(p.gold.sell) } };
    if (g.bar.buy > 0 && g.orn.buy > 0) return Object.assign(g, { src: 'api.chnwt.dev', upd: String(j.response.update_date || '') });
  } catch (e) { console.log('gold: fallback failed', e.message); }
  return null;
}

const ref = db.doc('prices/latest');
const prevSnap = await ref.get();
const prev = prevSnap.exists ? JSON.parse(prevSnap.get('json') || '{}') : {};
const out = { at: new Date().toISOString(), stocks: Object.assign({}, prev.stocks || {}), funds: Object.assign({}, prev.funds || {}), gold: prev.gold || null };

// SEED (comma separated) adds symbols to the list first; the pull_request run uses it to check the Finnhub path
for (const sym of String(process.env.SEED || '').split(',').map(x => x.trim().toUpperCase()).filter(Boolean)) if (!DRY) await db.doc('syms/' + sym).set({ a: 1 });
const syms = (await db.collection('syms').limit(MAX_SYMS).get()).docs.map(d => d.id);
console.log('symbols:', syms.length);
let ok = 0, gone = 0;
for (const sym of syms) {
  try {
    const yh = /\.[A-Z]+$/.test(sym), q = yh ? await yquote(sym) : await quote(sym);
    if (q && q.c > 0) { out.stocks[sym] = { p: q.c, cur: (yh && q.cur) || curOf(sym), t: q.t ? ymd(new Date(q.t * 1000)) : ymd(new Date()) }; ok++; }
    else if (q && q.c === 0 && q.d == null) {   // not a symbol Finnhub knows: drop it so the list stays clean
      delete out.stocks[sym]; gone++;
      if (!DRY) await db.doc('syms/' + sym).delete();
    }
  } catch (e) { console.log(sym, 'failed:', e.message); }
  await sleep(1100);   // free plan: 60 calls a minute
}
console.log('stocks priced:', ok, 'unknown removed:', gone);

for (const c of String(process.env.SEED_FUNDS || '').split(',').map(x => x.trim().toUpperCase()).filter(Boolean)) if (!DRY) await db.doc('fnds/' + c).set({ a: 1 });
const fcodes = (await db.collection('fnds').limit(MAX_SYMS).get()).docs.map(d => d.id);
console.log('funds:', fcodes.length, SEC_KEY ? '' : '(no SEC_API_KEY: not priced)');
if (SEC_KEY && fcodes.length) {
  let fok = 0, fgone = 0;
  try {
    const idx = await fundIndex();
    for (const code of fcodes) {
      const f = idx[fcode(code)];
      if (!f && idx.__part) continue;   // the list was cut short: keep the fund and its last price
      if (!f) { delete out.funds[code]; fgone++; if (!DRY) await db.doc('fnds/' + code).delete(); continue; }   // not a fund the SEC lists
      try { const n = await fundNav(f); if (n) { out.funds[code] = n; fok++; } } catch (e) { console.log('fund', code, 'failed:', e.message); }
      await sleep(300);
    }
  } catch (e) { console.log('funds failed:', e.message); }
  console.log('funds priced:', fok, 'unknown removed:', fgone);
}

const g = await goldPrice();
if (g) { out.gold = Object.assign(g, { t: ymd(new Date()) }); console.log('gold bar buy', g.bar.buy, 'ornament buy', g.orn.buy, 'from', g.src, g.upd); }
else console.log('gold: no price this time, keeping the last one');

if (DRY) console.log(JSON.stringify(out, null, 1));
else { await ref.set({ json: JSON.stringify(out), at: admin.firestore.FieldValue.serverTimestamp() }); console.log('written prices/latest'); }

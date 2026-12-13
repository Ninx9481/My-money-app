// Daily prices for "Other assets" (run by .github/workflows/prices.yml).
// Reads the stock symbols people have added (syms/{SYMBOL}, the symbol only, nothing about who holds it),
// fetches their prices and the Thai gold price, and writes one public document: prices/latest { json, at }.
// Secrets: PRICE_BOT_SA (service account JSON, role Cloud Datastore User), FINNHUB_KEY.
import admin from 'firebase-admin';

const SA = JSON.parse(process.env.PRICE_BOT_SA || '{}');
const KEY = process.env.FINNHUB_KEY || '';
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

// Thai gold: the Gold Traders Association's price (96.5%). Its own site sits behind a Cloudflare bot check that a script cannot
// pass, so it is read from two services that publish that same price: Hua Seng Heng's price feed (its REF row is the
// association's price) and a community JSON service as the fallback. The two have always agreed.
async function goldPrice() {
  if (process.env.SEED) for (const u of ['https://query1.finance.yahoo.com/v8/finance/chart/PTT.BK?range=5d&interval=1d', 'https://query2.finance.yahoo.com/v7/finance/quote?symbols=PTT.BK,KBANK.BK', 'https://www.set.or.th/api/set/stock/PTT/info', 'https://www.finnomena.com/fn3/api/fund/nav/q?fund=K-INDIA&range=1M', 'https://www.finnomena.com/fn3/api/fund/public/filter/overview', 'https://www.finnomena.com/fn3/api/fund/v2/public/funds/K-INDIA', 'https://api.sec.or.th/FundFactsheet/fund/amc', 'https://api.sec.or.th/FundDailyInfo/M0001_2539/dailynav/2026-12-11']) {
    try { const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' } }); console.log('probe', u, r.status, (await r.text()).slice(0, 700)); } catch (e) { console.log('probe', u, 'failed', e.message); }
  }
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
const out = { at: new Date().toISOString(), stocks: Object.assign({}, prev.stocks || {}), gold: prev.gold || null };

// SEED (comma separated) adds symbols to the list first; the pull_request run uses it to check the Finnhub path
for (const sym of String(process.env.SEED || '').split(',').map(x => x.trim().toUpperCase()).filter(Boolean)) if (!DRY) await db.doc('syms/' + sym).set({ a: 1 });
const syms = (await db.collection('syms').limit(MAX_SYMS).get()).docs.map(d => d.id);
console.log('symbols:', syms.length);
let ok = 0, gone = 0;
for (const sym of syms) {
  try {
    const q = await quote(sym);
    if (q && q.c > 0) { out.stocks[sym] = { p: q.c, cur: curOf(sym), t: q.t ? ymd(new Date(q.t * 1000)) : ymd(new Date()) }; ok++; }
    else if (q && q.c === 0 && q.d == null) {   // not a symbol Finnhub knows: drop it so the list stays clean
      delete out.stocks[sym]; gone++;
      if (!DRY) await db.doc('syms/' + sym).delete();
    }
  } catch (e) { console.log(sym, 'failed:', e.message); }
  await sleep(1100);   // free plan: 60 calls a minute
}
console.log('stocks priced:', ok, 'unknown removed:', gone);

const g = await goldPrice();
if (g) { out.gold = Object.assign(g, { t: ymd(new Date()) }); console.log('gold bar buy', g.bar.buy, 'ornament buy', g.orn.buy, 'from', g.src, g.upd); }
else console.log('gold: no price this time, keeping the last one');

if (DRY) console.log(JSON.stringify(out, null, 1));
else { await ref.set({ json: JSON.stringify(out), at: admin.firestore.FieldValue.serverTimestamp() }); console.log('written prices/latest'); }

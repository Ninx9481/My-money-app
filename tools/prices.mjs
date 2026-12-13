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

// Thai gold, from the Gold Traders Association page; a community JSON service as a fallback
async function goldPrice() {
  if (process.env.SEED) for (const u of ['https://apicheckprice.huasengheng.com/api/values/getprice/', 'https://api.chnwt.dev/thai-gold-api/latest', 'https://www.goldtraders.or.th/UpdatePriceList.aspx']) {
    try { const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' } }); console.log('probe', u, r.status, (await r.text()).slice(0, 1500)); } catch (e) { console.log('probe', u, 'failed', e.message); }
  }
  try {
    const html = await (await fetch('https://www.goldtraders.or.th/', { headers: { 'User-Agent': 'Mozilla/5.0' } })).text();
    const pick = id => { const m = html.match(new RegExp('id="[^"]*' + id + '"[^>]*>([\\d,\\.]+)<')); return m ? num(m[1]) : 0; };
    const g = { bar: { buy: pick('lblBLBuy'), sell: pick('lblBLSell') }, orn: { buy: pick('lblOMBuy'), sell: pick('lblOMSell') } };
    if (g.bar.buy > 0 && g.orn.buy > 0) return Object.assign(g, { src: 'goldtraders.or.th' });
    console.log('gold: goldtraders page had no prices', html.length, (html.match(/<title>[^<]*/) || [''])[0]);
    if (process.env.SEED) { const i = html.search(/BLBuy|ทองคำแท่ง|Gold ?Bar/i); console.log('gold: around', i, JSON.stringify(html.slice(Math.max(0, i - 1500), i + 2500))); }
  } catch (e) { console.log('gold: goldtraders failed', e.message); }
  try {
    const j = await (await fetch('https://api.chnwt.dev/thai-gold-api/latest')).json();
    const p = j && j.response && j.response.price;
    console.log('gold: fallback says', JSON.stringify(j && j.response && { date: j.response.date, update_time: j.response.update_time }));
    const g = { bar: { buy: num(p.gold_bar.buy), sell: num(p.gold_bar.sell) }, orn: { buy: num(p.gold.buy), sell: num(p.gold.sell) } };
    if (g.bar.buy > 0 && g.orn.buy > 0) return Object.assign(g, { src: 'api.chnwt.dev' });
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
if (g) { out.gold = Object.assign(g, { t: ymd(new Date()) }); console.log('gold bar buy', g.bar.buy, 'ornament buy', g.orn.buy, 'from', g.src); }
else console.log('gold: no price this time, keeping the last one');

if (DRY) console.log(JSON.stringify(out, null, 1));
else { await ref.set({ json: JSON.stringify(out), at: admin.firestore.FieldValue.serverTimestamp() }); console.log('written prices/latest'); }

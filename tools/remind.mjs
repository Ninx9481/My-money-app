// The daily "nothing written down today" reminder for the web app (run every hour by .github/workflows/remind.yml).
// rem/{uid} holds a person's browser push addresses (s), the hour they chose (h), their time zone offset (tz, minutes, as
// Date.getTimezoneOffset gives it), their language, `last` (the date they last saved something) and `sent` (the date of the
// last reminder). Nothing else about the person or their money is read.
// The VAPID key pair is made on the first run and kept in srv/vapid, which the Firestore rules close to everyone (only this
// service account reads it); the public half is published at prices/push for the app.
// Secret: PRICE_BOT_SA (the same service account as the prices job, role Cloud Datastore User).
import admin from 'firebase-admin';
import webpush from 'web-push';

const SA = JSON.parse(process.env.PRICE_BOT_SA || '{}');
const DRY = process.argv.includes('--dry');   // look and print, send and write nothing
if (!SA.project_id) { console.log('PRICE_BOT_SA is missing: nothing to do'); process.exit(0); }
admin.initializeApp({ credential: admin.credential.cert(SA), projectId: SA.project_id });
const db = admin.firestore();

const TEXT = {
  th: [['วันนี้ยังไม่ได้จดเลยนะ 🍋', 'ใช้อะไรไปบ้าง มาจดกันหน่อย แป๊บเดียวเสร็จ'], ['น้องเลมอนรออยู่นะ 🍋', 'วันนี้ยังไม่มีรายการเลย จดก่อนลืมกัน'], ['จดก่อนนอนกันเถอะ 🌙', 'ใช้ 10 วินาที แล้วจะรู้ว่าเงินไปไหน']],
  en: [['Nothing written down today 🍋', 'What did you spend today? It takes a second.'], ['Your lemon is waiting 🍋', 'No entries yet today. Jot them down before you forget.'], ['A quick one before bed? 🌙', 'Ten seconds now, and you will know where it went.']]
};

async function keys() {
  const ref = db.doc('srv/vapid'), snap = await ref.get();
  let k = snap.exists ? snap.data() : null;
  if (!k || !k.pub || !k.priv) {
    if (DRY) { console.log('no VAPID keys yet (they are made on the first real run)'); return null; }
    const g = webpush.generateVAPIDKeys();
    k = { pub: g.publicKey, priv: g.privateKey, at: Date.now() };
    await ref.set(k);
    console.log('made a new VAPID key pair');
  }
  const pub = await db.doc('prices/push').get();
  if (!DRY && (!pub.exists || pub.data().vapid !== k.pub)) await db.doc('prices/push').set({ vapid: k.pub });
  return k;
}

const k = await keys();
if (k) webpush.setVapidDetails('https://lemoney-72d41.web.app', k.pub, k.priv);
const now = Date.now();
const snap = await db.collection('rem').get();
let due = 0, sent = 0, gone = 0;
for (const doc of snap.docs) {
  const d = doc.data(), subs = Array.isArray(d.s) ? d.s.filter(x => x && x.e && x.p && x.a) : [];
  if (!subs.length) continue;
  const tz = Number.isFinite(d.tz) ? d.tz : -420;   // Thailand when unknown
  const local = new Date(now - tz * 60000), day = local.toISOString().slice(0, 10), hr = local.getUTCHours();
  const h = Number.isInteger(d.h) ? d.h : 20;
  if (hr < h || hr > h + 1) continue;               // the hour they chose, or the next one when this run started late
  if (d.last === day || d.sent === day) continue;   // wrote something down today, or already reminded
  due++;
  if (DRY || !k) continue;
  const list = TEXT[d.lang === 'en' ? 'en' : 'th'], [title, body] = list[Math.floor(now / 864e5) % list.length];
  const payload = JSON.stringify({ title, body, url: './?go=entry', tag: 'lemoney-daily' });
  const keep = [];
  for (const s of subs) {
    try { await webpush.sendNotification({ endpoint: s.e, keys: { p256dh: s.p, auth: s.a } }, payload, { TTL: 3 * 3600, urgency: 'normal' }); sent++; keep.push(s); }
    catch (e) { if (e.statusCode === 404 || e.statusCode === 410) gone++; else { keep.push(s); console.log('push failed', e.statusCode || e.message); } }
  }
  await doc.ref.update(keep.length === subs.length ? { sent: day } : { sent: day, s: keep });
}
console.log(`people with reminders: ${snap.size} · due now: ${due} · sent: ${sent} · expired addresses removed: ${gone}${DRY ? ' (dry run)' : ''}`);
process.exit(0);

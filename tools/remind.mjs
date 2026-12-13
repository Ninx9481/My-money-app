// The daily "nothing written down today" reminder for the web app (run every hour by .github/workflows/remind.yml).
// rem/{uid} holds a person's browser push addresses (s), the hour they chose (h), their time zone offset (tz, minutes, as
// Date.getTimezoneOffset gives it), their language, `last` (the date they last saved something) and `sent` (the date of the
// last reminder); `dy` false when only bill reminders are on. Bill reminders: `b` is the list of days one is due (a day twice for
// two bills), sent at 9:00 local; `bs` is the date of the last one. Nothing else about the person or their money is read: the
// notification only says how many bills, and opens Bills.
// The VAPID key pair is made on the first run and kept in srv/vapid, which the Firestore rules close to everyone (only this
// service account reads it); the public half is published at prices/push for the app.
// Secret: PRICE_BOT_SA (the same service account as the prices job, role Cloud Datastore User).
import admin from 'firebase-admin';
import webpush from 'web-push';

const SA = JSON.parse(process.env.PRICE_BOT_SA || '{}');
const DRY = process.argv.includes('--dry');   // look and print, send nothing (the key pair is still made, so a preview can subscribe)
if (!SA.project_id) { console.log('PRICE_BOT_SA is missing: nothing to do'); process.exit(0); }
admin.initializeApp({ credential: admin.credential.cert(SA), projectId: SA.project_id });
const db = admin.firestore();

const BILL = {
  th: n => ['มีบิลใกล้ครบกำหนด ' + n + ' รายการ 🧾', 'แตะเพื่อดูว่าต้องจ่ายอะไรบ้าง'],
  en: n => [(n === 1 ? 'A bill is due soon' : n + ' bills are due soon') + ' 🧾', 'Tap to see what to pay.']
};
const TEXT = {
  th: [['วันนี้ยังไม่ได้จดเลยนะ 🍋', 'ใช้อะไรไปบ้าง มาจดกันหน่อย แป๊บเดียวเสร็จ'], ['น้องเลมอนรออยู่นะ 🍋', 'วันนี้ยังไม่มีรายการเลย จดก่อนลืมกัน'], ['จดก่อนนอนกันเถอะ 🌙', 'ใช้ 10 วินาที แล้วจะรู้ว่าเงินไปไหน']],
  en: [['Nothing written down today 🍋', 'What did you spend today? It takes a second.'], ['Your lemon is waiting 🍋', 'No entries yet today. Jot them down before you forget.'], ['A quick one before bed? 🌙', 'Ten seconds now, and you will know where it went.']]
};

async function keys() {
  const ref = db.doc('srv/vapid'), snap = await ref.get();
  let k = snap.exists ? snap.data() : null;
  if (!k || !k.pub || !k.priv) {
    const g = webpush.generateVAPIDKeys();
    k = { pub: g.publicKey, priv: g.privateKey, at: Date.now() };
    await ref.set(k);
    console.log('made a new VAPID key pair');
  }
  const pub = await db.doc('prices/push').get();
  if (!pub.exists || pub.data().vapid !== k.pub) await db.doc('prices/push').set({ vapid: k.pub });   // even on a dry run, so a preview can be tried
  return k;
}

const k = await keys();
if (k) webpush.setVapidDetails('https://lemoney-72d41.web.app', k.pub, k.priv);
const now = Date.now();
const snap = await db.collection('rem').get();
let due = 0, sent = 0, gone = 0, bills = 0;
async function push(subs, payload) {
  const keep = [];
  for (const s of subs) {
    try { await webpush.sendNotification({ endpoint: s.e, keys: { p256dh: s.p, auth: s.a } }, payload, { TTL: 3 * 3600, urgency: 'normal' }); sent++; keep.push(s); }
    catch (e) { if (e.statusCode === 404 || e.statusCode === 410) gone++; else { keep.push(s); console.log('push failed', e.statusCode || e.message); } }
  }
  return keep;
}
for (const doc of snap.docs) {
  const d = doc.data(), subs = Array.isArray(d.s) ? d.s.filter(x => x && x.e && x.p && x.a) : [];
  if (!subs.length) continue;
  const tz = Number.isFinite(d.tz) ? d.tz : -420;   // Thailand when unknown
  const local = new Date(now - tz * 60000), day = local.toISOString().slice(0, 10), hr = local.getUTCHours();
  const lang = d.lang === 'en' ? 'en' : 'th';
  let live = subs;
  // bills: at 9:00 (or 10:00 when this run started late) on a day in b, once
  const nb = Array.isArray(d.b) ? d.b.filter(x => x === day).length : 0;
  if (nb && hr >= 9 && hr <= 10 && d.bs !== day) {
    bills++;
    if (!DRY && k) {
      const [title, body] = BILL[lang](nb);
      live = await push(live, JSON.stringify({ title, body, url: './?go=subs', tag: 'lemoney-bills' }));
      await doc.ref.update(live.length === subs.length ? { bs: day } : { bs: day, s: live });
    }
  }
  if (d.dy === false || !live.length) continue;     // the daily reminder is off (only bill reminders are on)
  const h = Number.isInteger(d.h) ? d.h : 20;
  if (hr < h || hr > h + 1) continue;               // the hour they chose, or the next one when this run started late
  if (d.last === day || d.sent === day) continue;   // wrote something down today, or already reminded
  due++;
  if (DRY || !k) continue;
  const list = TEXT[lang], [title, body] = list[Math.floor(now / 864e5) % list.length];
  const keep = await push(live, JSON.stringify({ title, body, url: './?go=entry', tag: 'lemoney-daily' }));
  await doc.ref.update(keep.length === live.length ? { sent: day } : { sent: day, s: keep });
}
console.log(`people with reminders: ${snap.size} · daily due now: ${due} · bill reminders due now: ${bills} · sent: ${sent} · expired addresses removed: ${gone}${DRY ? ' (dry run)' : ''}`);
process.exit(0);

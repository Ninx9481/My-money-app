// Web Push between friends (run every 10 minutes by .github/workflows/friend-push.yml).
// The app leaves a note in nq/{id} { to, k, n, by, at } when something happens that a friend should hear about: k is what
// (req, acc, debt, paid, claim, grp, gadd) and n the sender's name. There are no amounts or items in it. For each person with
// notes, if rem/{uid}.fp is on (Settings → Friend notifications) one push goes to their browsers, then the notes are deleted.
// Secret: PRICE_BOT_SA (the same service account as the reminders). The VAPID key pair is the one tools/remind.mjs keeps in srv/vapid.
import admin from 'firebase-admin';
import webpush from 'web-push';

const SA = JSON.parse(process.env.PRICE_BOT_SA || '{}');
const DRY = process.argv.includes('--dry');
if (!SA.project_id) { console.log('PRICE_BOT_SA is missing: nothing to do'); process.exit(0); }
admin.initializeApp({ credential: admin.credential.cert(SA), projectId: SA.project_id });
const db = admin.firestore();

const ONE = {
  th: { req: n => [n + ' ขอเป็นเพื่อนกับคุณ 👋', 'แตะเพื่อตอบรับ'], acc: n => [n + ' รับเป็นเพื่อนแล้ว 🎉', 'ตอนนี้บันทึกรายการหารกันได้แล้ว'],
    debt: n => [n + ' บันทึกรายการกับคุณ', 'แตะเพื่อดูรายการ'], paid: n => [n + ' ปิดรายการกับคุณแล้ว ✓', 'แตะเพื่อดู'],
    claim: n => [n + ' บอกว่าจ่ายแล้ว 💸', 'แตะเพื่อยืนยันว่าได้รับเงิน'], grp: n => [n + ' เพิ่มรายการในกลุ่ม', 'แตะเพื่อดูยอดล่าสุด'],
    gadd: n => [n + ' เพิ่มคุณเข้ากลุ่ม 👥', 'แตะเพื่อดูกลุ่ม'] },
  en: { req: n => [n + ' wants to be friends 👋', 'Tap to accept.'], acc: n => [n + ' accepted your request 🎉', 'You can split bills now.'],
    debt: n => [n + ' recorded something with you', 'Tap to see it.'], paid: n => [n + ' marked it as settled ✓', 'Tap to see it.'],
    claim: n => [n + ' says they paid you 💸', 'Tap to confirm you got it.'], grp: n => [n + ' added to a group', 'Tap to see the latest.'],
    gadd: n => [n + ' added you to a group 👥', 'Tap to see it.'] }
};
const MANY = { th: (c, names) => ['มีอัปเดตจากเพื่อน ' + c + ' รายการ', names.join(', ')], en: (c, names) => [c + ' updates from friends', names.join(', ')] };

const vk = await db.doc('srv/vapid').get();
if (!vk.exists || !vk.data().pub) { console.log('no VAPID keys yet (tools/remind.mjs makes them): nothing sent'); process.exit(0); }
webpush.setVapidDetails('https://lemoney-72d41.web.app', vk.data().pub, vk.data().priv);

const snap = await db.collection('nq').limit(500).get();
const by = {};
snap.docs.forEach(d => { const x = d.data(); if (x && x.to) (by[x.to] = by[x.to] || []).push({ ref: d.ref, x }); });
let people = 0, sent = 0, gone = 0, off = 0;
for (const to of Object.keys(by)) {
  const notes = by[to].sort((a, b) => (a.x.at || 0) - (b.x.at || 0));
  people++;
  const rs = await db.doc('rem/' + to).get(), r = rs.exists ? rs.data() : {};
  const subs = Array.isArray(r.s) ? r.s.filter(x => x && x.e && x.p && x.a) : [];
  if (!r.fp || !subs.length) off++;
  else if (!DRY) {
    const lang = r.lang === 'en' ? 'en' : 'th', who = x => String(x.n || '').trim() || (lang === 'th' ? 'เพื่อน' : 'A friend');
    const [title, body] = notes.length === 1 ? (ONE[lang][notes[0].x.k] || ONE[lang].debt)(who(notes[0].x))
      : MANY[lang](notes.length, [...new Set(notes.map(o => who(o.x)))].slice(0, 4));
    const payload = JSON.stringify({ title, body, url: './?go=friends', tag: 'lemoney-friends' });
    const keep = [];
    for (const s of subs) {
      try { await webpush.sendNotification({ endpoint: s.e, keys: { p256dh: s.p, auth: s.a } }, payload, { TTL: 12 * 3600, urgency: 'normal' }); sent++; keep.push(s); }
      catch (e) { if (e.statusCode === 404 || e.statusCode === 410) gone++; else { keep.push(s); console.log('push failed', e.statusCode || e.message); } }
    }
    if (keep.length !== subs.length) await rs.ref.update({ s: keep });
  }
  if (!DRY) { const b = db.batch(); notes.forEach(o => b.delete(o.ref)); await b.commit(); }
}
console.log(`notes: ${snap.size} · people: ${people} · notifications off: ${off} · sent: ${sent} · expired addresses removed: ${gone}${DRY ? ' (dry run)' : ''}`);
process.exit(0);

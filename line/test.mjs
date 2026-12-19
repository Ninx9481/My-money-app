// node line/test.mjs : what the LINE bot reads and answers (made-up data only)
import { createRequire } from 'module';
import { readFileSync } from 'fs';
import assert from 'assert/strict';
import { handle, parse, view, lnDelta, lnPrune, useModel, command, CASH } from './bot.mjs';

const require = createRequire(import.meta.url);
useModel(require('../catai.js'), JSON.parse(readFileSync(new URL('../catai-model.json', import.meta.url))));

const T = '2026-12-19', NOW = Date.parse('2026-12-19T05:00:00Z');
const snap = {
  v: 1, lang: 'th', tz: -420, ft: NOW - 60e3, ht: false, cs: '2026-12-01', ce: '2026-12-31', da: 'KBank',
  acc: [{ k: 'KBank', n: 'KBank', p: '', b: 5000, h: false }, { k: 'MAKE', n: 'MAKE', p: '', b: 8000, h: false },
    { k: 'MAKE · ค่ากิน', n: 'ค่ากิน', p: 'MAKE', b: 1440, h: false }, { k: 'MAKE · เที่ยว', n: 'เที่ยว', p: 'MAKE', b: 2000, h: true },
    { k: CASH, n: 'เงินสด', p: '', b: 300, h: false }],
  days: { '2026-12-19': [60, 0], '2026-12-01': [0, 10000] },
  rec: [{ id: 't1', d: T, t: 'expense', a: 60, n: 'กาแฟ', c: 'อาหาร', ac: 'MAKE · ค่ากิน', at: NOW - 3600e3 }],
  hist: { 'ชาบู': ['expense', 0, 'Food'] },
  km: { e_food: ['expense', 0, 'Food'], e_drink: ['expense', 0, 'Coffee & drinks'], i_salary: ['income', 0, 'Salary'], t_taxi: ['expense', 1, 'Taxi/Grab'] },
  cn: { Food: 'อาหาร', 'Coffee & drinks': 'กาแฟ/เครื่องดื่ม', Salary: 'เงินเดือน', 'Taxi/Grab': 'แท็กซี่/แกร็บ', Uncategorized: 'ไม่ระบุ' }
};
let n = 0; const newId = () => 'L' + (++n);
const ctx = (o = {}) => Object.assign({ snap, ln: [], today: T, now: NOW, newId }, o);
let ok = 0; const t = (name, f) => { f(); ok++; console.log('✓', name); };

t('commands', () => {
  assert.equal(command('ยอด').cmd, 'bal'); assert.equal(command('ยอด make').arg, 'make'); assert.equal(command('123456').cmd, 'link');
  assert.equal(command('กาแฟ 60'), null); assert.equal(command('วันนี้').cmd, 'today');
});
t('parse: two items, yesterday, account', () => {
  const p = parse('ชาบู 220 น้ำ 15 เมื่อวาน จาก make', snap, T);
  assert.equal(p.acct, 'MAKE'); assert.equal(p.items.length, 2);
  assert.deepEqual(p.items.map(i => [i.name, i.amount, i.date]), [['ชาบู', 220, '2026-12-18'], ['น้ำ', 15, '2026-12-18']]);
  assert.equal(p.items[0].cat, 'Food');   // from history
});
t('parse: pocket by its own name, thai digits, k, plus', () => {
  const p = parse('ตั๋ว ๑.๕k จาก เที่ยว', snap, T);
  assert.equal(p.acct, 'MAKE · เที่ยว'); assert.equal(p.items[0].amount, 1500);
  const q = parse('+เงินเดือน 30,000', snap, T);
  assert.equal(q.items[0].type, 'income'); assert.equal(q.items[0].amount, 30000); assert.equal(q.items[0].cat, 'Salary');
  assert.equal(parse('แม่โอนให้ 500', snap, T).items[0].type, 'income');
  assert.equal(parse('ข้าวมันไก่ 50', snap, T).items[0].cat, 'Food');   // the shared model
});
t('record: writes the entry the app way, reply lists it', () => {
  const r = handle('ข้าวมันไก่ 50', ctx());
  assert.equal(r.writes.add.length, 1);
  const x = r.writes.add[0];
  assert.deepEqual([x.type, x.amount, x.account, x.method, x.category, x.note, x.date], ['expense', 50, 'KBank', 'account', 'Food', 'ข้าวมันไก่', T]);
  assert.match(r.reply, /จดแล้ว/); assert.match(r.reply, /อาหาร/); assert.match(r.reply, /บัญชี KBank/);
  const c = handle('ข้าว 40 @เงินสด', ctx()).writes.add[0];
  assert.deepEqual([c.method, c.account], ['cash', '']);
  const tr = handle('แท็กซี่ 120', ctx()).writes.add[0];
  if (tr.travel) assert.deepEqual([tr.category, tr.sub], ['Travel', 'Taxi/Grab']);
});
t('balances: hidden pocket, totals, entries from LINE count', () => {
  let r = handle('ยอด', ctx());
  assert.match(r.reply, /รวมทุกบัญชี {2}฿16,740/); assert.match(r.reply, /เที่ยว {2}฿\*\*\*\*/); assert.match(r.reply, /MAKE {2}฿11,440/);
  r = handle('ยอด', ctx({ snap: Object.assign({}, snap, { ht: true }) }));
  assert.match(r.reply, /รวมทุกบัญชี {2}฿\*\*\*\*/); assert.match(r.reply, /MAKE {2}฿\*\*\*\*/); assert.match(r.reply, /KBank {2}฿5,000/);
  const rec = handle('กาแฟ 60', ctx());
  r = handle('ยอด kbank', ctx({ ln: rec.writes.ln }));
  assert.match(r.reply, /KBank {2}฿4,940/);
  assert.match(handle('ยอด ค่ากิน', ctx()).reply, /ค่ากิน {2}฿1,440/);
});
t('today / month', () => {
  const rec = handle('ข้าว 100', ctx());
  const r = handle('วันนี้', ctx({ ln: rec.writes.ln }));
  assert.match(r.reply, /ใช้ไป ฿160/); assert.match(r.reply, /ข้าว/);
  assert.match(handle('เดือนนี้', ctx()).reply, /รายรับ ฿10,000/);
});
t('undo, and the snapshot catching up', () => {
  const rec = handle('ข้าว 100', ctx());
  const id = rec.writes.add[0].id;
  const u = handle('ยกเลิก', ctx({ ln: rec.writes.ln, now: NOW + 5000 }));
  assert.deepEqual(u.writes.del, [id]);
  assert.match(handle('ยอด kbank', ctx({ ln: u.writes.ln })).reply, /฿5,000/);
  // an entry already in the snapshot that was then removed comes off the snapshot's numbers
  const e = { id: 'x', d: T, t: 'expense', a: 100, ac: 'KBank', at: 1000, del: 1, dt: 3000 };
  assert.equal(lnDelta(e, 2000), -1); assert.equal(lnDelta(e, 4000), 0); assert.equal(lnDelta({ ...e, del: 0 }, 500), 1);
  assert.equal(lnPrune([e], 4000).length, 0); assert.equal(lnPrune([e], 2000).length, 1);
  const v = view(Object.assign({}, snap, { ft: 2000 }), [e]);
  assert.equal(v.acc.find(a => a.k === 'KBank').b, 5100);
});
t('no snapshot yet / help / english', () => {
  assert.match(handle('ยอด', ctx({ snap: null })).reply, /เปิดแอป/);
  assert.match(handle('สวัสดี', ctx()).reply, /พิมพ์ได้แบบนี้/);
  assert.match(handle('balance', ctx({ snap: Object.assign({}, snap, { lang: 'en' }) })).reply, /All accounts/);
});
console.log(ok + ' passed');

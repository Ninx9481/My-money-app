// Tests for the friends rules in firestore.rules, run against the Firestore emulator:
//   cd tools && npm i firebase-tools@13 @firebase/rules-unit-testing@3 firebase@10
//   npx firebase emulators:exec --only firestore --project demo-lemoney "node friends-rules.test.mjs"
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, deleteDoc, updateDoc, writeBatch, collection, getDocs, query, where } from 'firebase/firestore';
import fs from 'fs';
const env = await initializeTestEnvironment({ projectId: 'demo-lemoney', firestore: { rules: fs.readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: 8085 } });
const A = env.authenticatedContext('alice').firestore(), B = env.authenticatedContext('bob').firestore(), C = env.authenticatedContext('carol').firestore(), anon = env.unauthenticatedContext().firestore();
let n = 0, bad = 0; const t = async (name, p) => { n++; try { await p; console.log('ok  ', name); } catch (e) { bad++; console.log('FAIL', name, e.message.slice(0, 120)); } };
// codes
await t('alice creates her code', assertSucceeds(setDoc(doc(A, 'codes/AAAA2222'), { uid: 'alice', name: 'Alice', pic: '' })));
await t('bob creates his code', assertSucceeds(setDoc(doc(B, 'codes/BBBB2222'), { uid: 'bob', name: 'Bob', pic: '' })));
await t('carol cannot make a code for alice', assertFails(setDoc(doc(C, 'codes/CCCC2222'), { uid: 'alice', name: 'x', pic: '' })));
await t('carol cannot take over alice’s code', assertFails(setDoc(doc(C, 'codes/AAAA2222'), { uid: 'carol', name: 'x', pic: '' })));
await t('bad code format refused', assertFails(setDoc(doc(C, 'codes/abc'), { uid: 'carol', name: 'x', pic: '' })));
await t('signed-in can get a code', assertSucceeds(getDoc(doc(C, 'codes/AAAA2222'))));
await t('signed-out cannot get a code', assertFails(getDoc(doc(anon, 'codes/AAAA2222'))));
await t('nobody can list codes', assertFails(getDocs(collection(C, 'codes'))));
// profiles
await t('alice writes her profile', assertSucceeds(setDoc(doc(A, 'profiles/alice'), { name: 'Alice', pic: '', pp: '0812345678', at: 1 })));
await t('bob writes his profile', assertSucceeds(setDoc(doc(B, 'profiles/bob'), { name: 'Bob', pic: '', pp: '0899999999', at: 1 })));
await t('profile with extra field refused', assertFails(setDoc(doc(A, 'profiles/alice'), { name: 'Alice', bal: 5000 })));
await t('carol cannot write alice’s profile', assertFails(setDoc(doc(C, 'profiles/alice'), { name: 'x' })));
await t('bob (not a friend yet) cannot read alice’s profile', assertFails(getDoc(doc(B, 'profiles/alice'))));
// friend without a request
await t('bob cannot add himself to alice’s list', assertFails(setDoc(doc(B, 'fr/alice/f/bob'), { at: 1 })));
await t('alice cannot add bob to her list without a request', assertFails(setDoc(doc(A, 'fr/alice/f/bob'), { at: 1 })));
// requests
await t('bob cannot send a request with a wrong code', assertFails(setDoc(doc(B, 'reqs/alice/in/bob'), { name: 'Bob', pic: '', code: 'BBBB2222', at: 1 })));
await t('bob cannot send as carol', assertFails(setDoc(doc(B, 'reqs/alice/in/carol'), { name: 'Bob', pic: '', code: 'AAAA2222', at: 1 })));
await t('bob sends a request with alice’s code', assertSucceeds(setDoc(doc(B, 'reqs/alice/in/bob'), { name: 'Bob', pic: '', code: 'AAAA2222', at: 1 })));
await t('bob cannot overwrite his request', assertFails(setDoc(doc(B, 'reqs/alice/in/bob'), { name: 'Bobby', pic: '', code: 'AAAA2222', at: 2 })));
await t('alice lists her requests', assertSucceeds(getDocs(collection(A, 'reqs/alice/in'))));
await t('carol cannot list alice’s requests', assertFails(getDocs(collection(C, 'reqs/alice/in'))));
await t('bob reads his sent request', assertSucceeds(getDoc(doc(B, 'reqs/alice/in/bob'))));
await t('carol cannot read it', assertFails(getDoc(doc(C, 'reqs/alice/in/bob'))));
await t('bob still cannot add himself (only alice accepts)', assertFails(setDoc(doc(B, 'fr/bob/f/alice'), { at: 1 })));
// accept in one batch: both list entries + delete the request
{ const b = writeBatch(A); b.set(doc(A, 'fr/alice/f/bob'), { at: 2 }); b.set(doc(A, 'fr/bob/f/alice'), { at: 2 }); b.delete(doc(A, 'reqs/alice/in/bob'));
  await t('alice accepts (batch)', assertSucceeds(b.commit())); }
await t('request is gone', assertSucceeds(getDoc(doc(A, 'reqs/alice/in/bob')).then(d => { if (d.exists()) throw new Error('still there'); })));
await t('bob reads alice’s profile', assertSucceeds(getDoc(doc(B, 'profiles/alice'))));
await t('alice reads bob’s profile', assertSucceeds(getDoc(doc(A, 'profiles/bob'))));
await t('carol still cannot read alice’s profile', assertFails(getDoc(doc(C, 'profiles/alice'))));
await t('bob lists his friends', assertSucceeds(getDocs(collection(B, 'fr/bob/f'))));
await t('carol cannot list bob’s friends', assertFails(getDocs(collection(C, 'fr/bob/f'))));
await t('bob cannot read alice’s entries', assertFails(getDoc(doc(B, 'users/alice/data/settings'))));
await t('friend entry with extra fields refused', assertFails(setDoc(doc(A, 'fr/alice/f/bob'), { at: 3, x: 1 })));
await t('carol cannot remove alice and bob', assertFails(deleteDoc(doc(C, 'fr/alice/f/bob'))));
// remove friend: bob deletes both
{ const b = writeBatch(B); b.delete(doc(B, 'fr/bob/f/alice')); b.delete(doc(B, 'fr/alice/f/bob'));
  await t('bob removes alice (batch)', assertSucceeds(b.commit())); }
await t('bob can no longer read alice’s profile', assertFails(getDoc(doc(B, 'profiles/alice'))));
await t('after removal bob cannot re-add himself', assertFails(setDoc(doc(B, 'fr/alice/f/bob'), { at: 9 })));
// decline / cancel
await t('carol sends alice a request', assertSucceeds(setDoc(doc(C, 'reqs/alice/in/carol'), { name: 'Carol', pic: '', code: 'AAAA2222', at: 1 })));
await t('bob cannot delete carol’s request', assertFails(deleteDoc(doc(B, 'reqs/alice/in/carol'))));
await t('alice declines', assertSucceeds(deleteDoc(doc(A, 'reqs/alice/in/carol'))));
// shared debt items (part 2): alice and carol become friends
await t('carol asks alice again', assertSucceeds(setDoc(doc(C, 'reqs/alice/in/carol'), { name: 'Carol', pic: '', code: 'AAAA2222', at: 2 })));
{ const b = writeBatch(A); b.set(doc(A, 'fr/alice/f/carol'), { at: 3 }); b.set(doc(A, 'fr/carol/f/alice'), { at: 3 }); b.delete(doc(A, 'reqs/alice/in/carol'));
  await t('alice accepts carol', assertSucceeds(b.commit())); }
const item = (o) => Object.assign({ from: 'alice', to: 'carol', fname: 'Alice', kind: 'split', owed: 300, what: 'หมูกระทะ', cat: 'Food', date: '2026-12-10', paid: 0, pdate: '', at: 1, ed: 0, st: 'open' }, o);
await t('alice shares an item with carol', assertSucceeds(setDoc(doc(A, 'shared/it1'), item())));
await t('alice cannot share with bob (not friends)', assertFails(setDoc(doc(A, 'shared/it2'), item({ to: 'bob' }))));
await t('carol cannot forge an item from alice', assertFails(setDoc(doc(C, 'shared/it3'), item({ to: 'alice', from: 'alice' }))));
await t('extra field refused', assertFails(setDoc(doc(A, 'shared/it4'), item({ acct: 'KBank' }))));
await t('a new item cannot start as declined', assertFails(setDoc(doc(A, 'shared/it5'), item({ st: 'no' }))));
await t('carol reads it', assertSucceeds(getDoc(doc(C, 'shared/it1'))));
await t('bob cannot read it', assertFails(getDoc(doc(B, 'shared/it1'))));
await t('carol lists items sent to her', assertSucceeds(getDocs(query(collection(C, 'shared'), where('to', '==', 'carol')))));
await t('bob cannot list items sent to carol', assertFails(getDocs(query(collection(B, 'shared'), where('to', '==', 'carol')))));
await t('nobody lists every item', assertFails(getDocs(collection(C, 'shared'))));
await t('carol cannot change the amount', assertFails(updateDoc(doc(C, 'shared/it1'), { owed: 1 })));
await t('carol cannot mark it paid', assertFails(updateDoc(doc(C, 'shared/it1'), { paid: 1 })));
await t('alice edits the amount', assertSucceeds(setDoc(doc(A, 'shared/it1'), item({ owed: 350, ed: 1 }))));
await t('alice cannot move it to bob', assertFails(setDoc(doc(A, 'shared/it1'), item({ to: 'bob' }))));
await t('carol says not mine', assertSucceeds(updateDoc(doc(C, 'shared/it1'), { st: 'no' })));
await t('alice cannot undo carol’s answer', assertFails(setDoc(doc(A, 'shared/it1'), item({ owed: 350, ed: 1, st: 'open' }))));
await t('alice can still mark it paid', assertSucceeds(setDoc(doc(A, 'shared/it1'), item({ owed: 350, ed: 1, st: 'no', paid: 1, pdate: '2026-12-11' }))));
await t('carol cannot delete it', assertFails(deleteDoc(doc(C, 'shared/it1'))));
await t('alice deletes it', assertSucceeds(deleteDoc(doc(A, 'shared/it1'))));
// part 3: carol says she paid (all or part); alice confirms or says not received
await t('alice shares a loan', assertSucceeds(setDoc(doc(A, 'shared/ln1'), item({ kind: 'lend', owed: 1000, what: 'ยืม' }))));
await t('a new item cannot carry a claim', assertFails(setDoc(doc(A, 'shared/ln2'), item({ cl: 'p', camt: 5, cdate: '2026-12-10' }))));
await t('carol says she paid 400', assertSucceeds(updateDoc(doc(C, 'shared/ln1'), { cl: 'p', camt: 400, cdate: '2026-12-12' })));
await t('carol cannot claim more than owed', assertFails(updateDoc(doc(C, 'shared/ln1'), { cl: 'p', camt: 2000, cdate: '2026-12-12' })));
await t('carol cannot claim 0', assertFails(updateDoc(doc(C, 'shared/ln1'), { cl: 'p', camt: 0, cdate: '2026-12-12' })));
await t('carol cannot mark it received herself', assertFails(updateDoc(doc(C, 'shared/ln1'), { cl: 'r' })));
await t('carol cannot change the amount with a claim', assertFails(updateDoc(doc(C, 'shared/ln1'), { cl: 'p', camt: 400, owed: 600 })));
await t('alice says not received', assertSucceeds(updateDoc(doc(A, 'shared/ln1'), { cl: 'r' })));
await t('alice cannot rewrite the claim amount', assertFails(updateDoc(doc(A, 'shared/ln1'), { camt: 1 })));
await t('alice cannot make a claim for carol', assertFails(updateDoc(doc(A, 'shared/ln1'), { cl: 'p' })));
await t('carol claims again', assertSucceeds(updateDoc(doc(C, 'shared/ln1'), { cl: 'p', camt: 400, cdate: '2026-12-13' })));
await t('alice takes in the part: owed down, pt up, claim cleared', assertSucceeds(updateDoc(doc(A, 'shared/ln1'), { owed: 600, pt: 400, cl: '' })));
await t('alice adds the paid part', assertSucceeds(setDoc(doc(A, 'shared/ln1p'), item({ kind: 'lend', owed: 400, what: 'ยืม', paid: 1, pdate: '2026-12-13', of: 'ln1', pt: 0 }))));
await t('carol cannot claim a paid item', assertFails(updateDoc(doc(C, 'shared/ln1p'), { cl: 'p', camt: 100, cdate: '2026-12-13' })));
// part 4: cancelling out
await t('alice shares another loan', assertSucceeds(setDoc(doc(A, 'shared/ln3'), item({ kind: 'lend', owed: 500, what: 'x' }))));
await t('carol asks to cancel out 200', assertSucceeds(updateDoc(doc(C, 'shared/ln3'), { cl: 'p', camt: 200, cdate: '2026-12-14', cx: 1 })));
await t('carol cannot flip it to a payment', assertFails(updateDoc(doc(C, 'shared/ln3'), { cx: 0 })));
await t('cx must be 0 or 1', assertFails(updateDoc(doc(C, 'shared/ln3'), { cl: 'p', camt: 200, cdate: '2026-12-15', cx: 2 })));
await t('alice cannot change cx', assertFails(updateDoc(doc(A, 'shared/ln3'), { cx: 0 })));
await t('alice accepts: part cancelled out', assertSucceeds(updateDoc(doc(A, 'shared/ln3'), { owed: 300, pt: 200, cl: '' })));
await t('alice adds the cancelled-out part', assertSucceeds(setDoc(doc(A, 'shared/ln3x'), item({ kind: 'lend', owed: 200, what: 'x', paid: 1, pdate: '2026-12-14', of: 'ln3', ox: 1 }))));
await t('ox must be 0 or 1', assertFails(setDoc(doc(A, 'shared/ln3y'), item({ ox: 5 }))));
await t('carol can still say not mine after a claim', assertSucceeds(updateDoc(doc(C, 'shared/ln1'), { st: 'no' })));
// part 6: groups (alice owns; carol is her friend; dave is not)
const D = env.authenticatedContext('dave').firestore();
const grp = (o) => Object.assign({ o: 'alice', name: 'ทริป', mem: { ualice: { n: 'A', u: 'alice' }, ucarol: { n: 'C', u: 'carol' }, nx1: { n: 'แม่', u: '' } }, pot: 500, tr: 'ualice', at: 1 }, o);
const gi = (o) => Object.assign({ t: 'e', by: 'carol', what: 'ข้าว', amt: 300, pay: 'ucarol', sp: ['ualice', 'ucarol', 'nx1'], date: '2026-12-11', cat: '', at: 2 }, o);
{ const b = writeBatch(A); b.set(doc(A, 'groups/g1'), grp()); b.set(doc(A, 'gm/alice/g/g1'), { o: 'alice', at: 1 }); b.set(doc(A, 'gm/carol/g/g1'), { o: 'alice', at: 1 });
  await t('alice makes a group with carol', assertSucceeds(b.commit())); }
await t('alice cannot add dave (not a friend)', assertFails(setDoc(doc(A, 'gm/dave/g/g1'), { o: 'alice', at: 1 })));
await t('carol cannot add herself to another group', assertFails(setDoc(doc(C, 'gm/carol/g/g2'), { o: 'carol', at: 1 })));
await t('carol cannot claim to own alice’s group', assertFails(setDoc(doc(C, 'gm/dave/g/g1'), { o: 'carol', at: 1 })));
await t('carol reads the group', assertSucceeds(getDoc(doc(C, 'groups/g1'))));
await t('dave cannot read the group', assertFails(getDoc(doc(D, 'groups/g1'))));
await t('carol lists her groups', assertSucceeds(getDocs(collection(C, 'gm/carol/g'))));
await t('dave cannot list carol’s groups', assertFails(getDocs(collection(D, 'gm/carol/g'))));
await t('carol cannot rename the group', assertFails(updateDoc(doc(C, 'groups/g1'), { name: 'x' })));
await t('alice renames it', assertSucceeds(updateDoc(doc(A, 'groups/g1'), { name: 'ทริปเชียงใหม่' })));
await t('group with an extra field refused', assertFails(updateDoc(doc(A, 'groups/g1'), { x: 1 })));
await t('carol adds spending', assertSucceeds(setDoc(doc(C, 'groups/g1/x/i1'), gi())));
await t('carol cannot add as alice', assertFails(setDoc(doc(C, 'groups/g1/x/i2'), gi({ by: 'alice' }))));
await t('dave cannot add spending', assertFails(setDoc(doc(D, 'groups/g1/x/i3'), gi({ by: 'dave' }))));
await t('bad type refused', assertFails(setDoc(doc(C, 'groups/g1/x/i4'), gi({ t: 'z' }))));
await t('zero amount refused', assertFails(setDoc(doc(C, 'groups/g1/x/i5'), gi({ amt: 0 }))));
await t('alice reads the items', assertSucceeds(getDocs(collection(A, 'groups/g1/x'))));
await t('dave cannot read the items', assertFails(getDocs(collection(D, 'groups/g1/x'))));
await t('alice (owner) edits carol’s item', assertSucceeds(updateDoc(doc(A, 'groups/g1/x/i1'), { amt: 330 })));
await t('nobody changes who added it', assertFails(updateDoc(doc(A, 'groups/g1/x/i1'), { by: 'alice' })));
await t('alice adds a pot payment', assertSucceeds(setDoc(doc(A, 'groups/g1/x/c1'), gi({ t: 'c', by: 'alice', pay: 'ucarol', sp: [] }))));
await t('carol cannot edit alice’s item', assertFails(updateDoc(doc(C, 'groups/g1/x/c1'), { amt: 1 })));
await t('carol cannot delete alice’s item', assertFails(deleteDoc(doc(C, 'groups/g1/x/c1'))));
await t('carol deletes her own item', assertSucceeds(deleteDoc(doc(C, 'groups/g1/x/i1'))));
await t('alice records a payment back (p)', assertSucceeds(setDoc(doc(A, 'groups/g1/x/p1'), gi({ t: 'p', by: 'alice', pay: 'ualice', to: 'ucarol', sp: [] }))));
await t('a too-long to refused', assertFails(setDoc(doc(A, 'groups/g1/x/p2'), gi({ t: 'p', by: 'alice', pay: 'ualice', to: 'x'.repeat(41), sp: [] }))));
await t('carol leaves', assertSucceeds(deleteDoc(doc(C, 'gm/carol/g/g1'))));
await t('after leaving carol cannot read it', assertFails(getDoc(doc(C, 'groups/g1'))));
await t('carol cannot delete the group', assertFails(deleteDoc(doc(C, 'groups/g1'))));
await t('alice deletes the group', assertSucceeds(deleteDoc(doc(A, 'groups/g1'))));
console.log(`\n${n - bad}/${n} passed`);
await env.cleanup(); process.exit(bad ? 1 : 0);

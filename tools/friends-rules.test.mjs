// Tests for the friends rules in firestore.rules, run against the Firestore emulator:
//   cd tools && npm i firebase-tools@13 @firebase/rules-unit-testing@3 firebase@10
//   npx firebase emulators:exec --only firestore --project demo-lemoney "node friends-rules.test.mjs"
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, deleteDoc, writeBatch, collection, getDocs } from 'firebase/firestore';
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
console.log(`\n${n - bad}/${n} passed`);
await env.cleanup(); process.exit(bad ? 1 : 0);

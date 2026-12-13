/* Trains the shared category model and writes catai-model.json at the repo root.
   Run from the repo root: node tools/catai/train.js
   Softmax regression over the character pieces catai.js reads (AdaGrad, L2), small weights dropped and the rest rounded,
   then scored on tools/catai/test.tsv: hand-written names that are not in the training data. */
'use strict';
const fs = require('fs'), path = require('path');
const AI = require('../../catai.js');
const { build } = require('./data.js');

const rows = build();
const classes = [...new Set(rows.map(r => r[1]))].sort();
const ci = Object.fromEntries(classes.map((c, i) => [c, i]));
// features seen at least twice
const df = {};
const X = rows.map(([t]) => { const f = AI.feats(t); for (const k in f) df[k] = (df[k] || 0) + 1; return f; });
const keep = new Set(Object.keys(df).filter(k => df[k] >= 2));
const data = X.map((f, i) => ({ f: Object.entries(f).filter(([k]) => keep.has(k)).map(([k, v]) => [k, 1 + Math.log(v)]), y: ci[rows[i][1]] }));

const K = classes.length, W = {}, G = {}, b = new Array(K).fill(0), gb = new Array(K).fill(1e-6);
const row = k => W[k] || (W[k] = new Float64Array(K));
const grow = k => G[k] || (G[k] = new Float64Array(K).fill(1e-6));
const LR = +(process.env.LR || 0.5), L2 = +(process.env.L2 || 1e-2), EPOCHS = +(process.env.EP || 15);
let seed = 11; const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);
for (let ep = 0; ep < EPOCHS; ep++) {
  for (let i = data.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [data[i], data[j]] = [data[j], data[i]]; }
  let loss = 0;
  for (const { f, y } of data) {
    const z = b.slice();
    for (const [k, v] of f) { const w = row(k); for (let c = 0; c < K; c++) z[c] += w[c] * v; }
    const mx = Math.max(...z); let s = 0; const p = z.map(v => { const e = Math.exp(v - mx); s += e; return e; }).map(e => e / s);
    loss -= Math.log(p[y] + 1e-12);
    for (let c = 0; c < K; c++) {
      const g = p[c] - (c === y ? 1 : 0);
      gb[c] += g * g; b[c] -= LR * g / Math.sqrt(gb[c]);
      for (const [k, v] of f) { const w = row(k), gg = grow(k), d = g * v + L2 * w[c]; gg[c] += d * d; w[c] -= LR * d / Math.sqrt(gg[c]); }
    }
  }
  if (ep % 5 === 4 || ep === EPOCHS - 1) console.log('epoch', ep + 1, 'loss', (loss / data.length).toFixed(4));
}
// keep the weights that matter, rounded to 2 places
const PRUNE = +(process.env.PRUNE || 0.2), w = {};
let nW = 0;
for (const k in W) {
  const r = [];
  W[k].forEach((v, c) => { if (Math.abs(v) >= PRUNE) r.push(c, Math.round(v * 100) / 100); });
  if (r.length) { w[k] = r; nW += r.length / 2; }
}
const model = { v: 1, classes, bias: b.map(v => Math.round(v * 100) / 100), w };
const out = path.join(__dirname, '../../catai-model.json');
fs.writeFileSync(out, JSON.stringify(model));
console.log(`${rows.length} examples, ${classes.length} classes, ${Object.keys(w).length} features, ${nW} weights, ${(fs.statSync(out).size / 1024).toFixed(0)} KB`);

// ---- held-out test ----
const test = fs.readFileSync(path.join(__dirname, 'test.tsv'), 'utf8').split('\n').filter(l => l && l[0] !== '#').map(l => l.split('\t'));
let ok = 0, okType = 0, ok2 = 0; const miss = [];
test.forEach(([t, y]) => {
  const p = AI.predict(model, t);
  if (p[0].c === y) ok++; else miss.push(`${t} → ${p[0].c} (${(p[0].p * 100).toFixed(0)}%), want ${y}`);
  if (p[0].c[0] === y[0]) okType++;
  if (p[0].c === y || p[1].c === y) ok2++;
});
console.log(`test: ${test.length} names · category ${(ok / test.length * 100).toFixed(1)}% · top-2 ${(ok2 / test.length * 100).toFixed(1)}% · expense/travel/income ${(okType / test.length * 100).toFixed(1)}%`);
if (process.argv.includes('-v')) miss.forEach(m => console.log('  ✗ ' + m));

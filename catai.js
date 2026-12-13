/* CatAI: guesses the category of a typed entry name ("ข้าวมันไก่" -> food, "แม่โอนให้" -> money from family).
   Runs on the device only. Two small models:
   - a shared one trained ahead of time on a few thousand example names (catai-model.json, built by tools/catai/train.js)
   - a personal one learned here from the user's own entries (rebuilt in a few milliseconds when they change)
   Both read character pieces (1 to 4 letters) of the name, so Thai without spaces and new words that look like known ones work.
   The same file is loaded by the browser and by the training script (Node), so both read names the same way. */
(function (root) {
  'use strict';
  // Thai tone marks and a few look-alike spellings are folded, so "กะเพรา", "กระเพา" and "กะเพา" read alike
  function norm(s) {
    return String(s || '').toLowerCase()
      .replace(/[่-์]/g, '')            // tone marks and the thanthakhat
      .replace(/[ั็]/g, '')             // mai han-akat and mai taikhu
      .replace(/ฺ|ๆ|ฯ/g, '')
      .replace(/[^฀-๿a-z0-9+]+/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }
  function feats(s) {
    const t = norm(s), out = {};
    if (!t) return out;
    const add = k => { out[k] = (out[k] || 0) + 1; };
    t.split(' ').forEach(w => {
      const x = '<' + w + '>';
      for (let n = 1; n <= 4; n++) for (let i = 0; i + n <= x.length; i++) { const g = x.slice(i, i + n); if (g !== '<' && g !== '>') add(g); }
      if (w.length <= 12) add('w:' + w);
    });
    const ws = t.split(' ');
    add('first:' + ws[0].slice(0, 3)); add('last:' + ws[ws.length - 1].slice(-3));
    return out;
  }
  // the shared model: softmax over classes; m = { classes: [...], bias: [...], w: { feature: [classIndex, weight, ...] } }
  function predict(m, s) {
    if (!m || !m.classes) return [];
    const f = feats(s), z = m.bias.slice();
    let hit = 0;
    for (const k in f) {
      const r = m.w[k]; if (!r) continue;
      hit++;
      const v = 1 + Math.log(f[k]);
      for (let i = 0; i < r.length; i += 2) z[r[i]] += r[i + 1] * v;
    }
    const mx = Math.max.apply(null, z);
    let sum = 0; const e = z.map(v => { const x = Math.exp(v - mx); sum += x; return x; });
    return m.classes.map((c, i) => ({ c, p: e[i] / sum })).sort((a, b) => b.p - a.p).map(o => Object.assign(o, { known: hit }));
  }
  // the personal model: naive Bayes over the same pieces, one class per (type, category) the user has used
  function trainPersonal(rows) {   // rows: [{ text, label, w }]
    const cls = {}, vocab = {};
    rows.forEach(r => {
      if (!r.text || !r.label) return;
      const c = cls[r.label] || (cls[r.label] = { n: 0, tot: 0, f: {} }), w = r.w || 1;
      c.n += w;
      const f = feats(r.text);
      for (const k in f) { if (k.indexOf('first:') === 0 || k.indexOf('last:') === 0) continue; c.f[k] = (c.f[k] || 0) + w; c.tot += w; vocab[k] = 1; }
    });
    const labels = Object.keys(cls);
    return { cls, labels, V: Object.keys(vocab).length || 1, N: labels.reduce((a, l) => a + cls[l].n, 0) };
  }
  function predictPersonal(pm, s) {
    if (!pm || !pm.labels.length) return [];
    const f = feats(s), keys = Object.keys(f).filter(k => k.indexOf('first:') && k.indexOf('last:'));
    const seen = keys.filter(k => pm.labels.some(l => pm.cls[l].f[k]));
    if (!seen.length) return [];
    const sc = pm.labels.map(l => {
      const c = pm.cls[l];
      let v = Math.log(c.n / pm.N);
      keys.forEach(k => { v += Math.log(((c.f[k] || 0) + 0.1) / (c.tot + 0.1 * pm.V)); });
      return v;
    });
    const mx = Math.max.apply(null, sc);
    let sum = 0; const e = sc.map(v => { const x = Math.exp(v - mx); sum += x; return x; });
    return pm.labels.map((l, i) => ({ c: l, p: e[i] / sum, cover: seen.length / keys.length })).sort((a, b) => b.p - a.p);
  }
  const api = { norm, feats, predict, trainPersonal, predictPersonal };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CatAI = api;
})(typeof window !== 'undefined' ? window : this);

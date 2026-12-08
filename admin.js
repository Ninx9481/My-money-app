/* Lemoney admin (/admin): usage at a glance, and the test sites of open pull requests.
   Reads act/{uid} (one per person: counts and dates only) and stats/{YYYYMMDD} (day totals) written by app.js, through the Firestore REST API.
   Only the admin account can read them (firestore.rules → isAdmin). Nothing here writes anything. */
(() => {
  const ADMIN = 'rtHiMMKuQOfRXQBeQS7XjT2i3ht2';
  const CFG = {
    apiKey: 'AIzaSyBBwjok179Ql1syq_arAk0YjmGcRkbaSM0', authDomain: 'lemoney-72d41.firebaseapp.com', projectId: 'lemoney-72d41',
    storageBucket: 'lemoney-72d41.firebasestorage.app', messagingSenderId: '107744440179', appId: '1:107744440179:web:216f82bf336742c048df06'
  };
  const REPO = 'Ninx9481/My-money-app';
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = n => Number(n || 0).toLocaleString('en-US');
  const pct = (a, b) => b > 0 ? Math.round(a / b * 100) : 0;

  /* ---------- sign in ---------- */
  const fb = window.FB.init(CFG);
  const show = id => ['gate', 'deny', 'app'].forEach(x => { $('#' + x).hidden = x !== id; });
  const gErr = m => { $('#g-err').textContent = m || ''; };
  $('#g-google').onclick = () => { gErr(''); fb.signInGooglePopup().catch(e => gErr('เข้าไม่สำเร็จ (' + (e.code || e.message) + ')')); };
  $('#g-in').onclick = () => { gErr(''); fb.signIn($('#g-email').value.trim(), $('#g-pass').value).catch(e => gErr('อีเมลหรือรหัสผ่านไม่ถูก (' + (e.code || '') + ')')); };
  $('#g-pass').addEventListener('keydown', e => { if (e.key === 'Enter') $('#g-in').click(); });
  $('#deny-out').onclick = $('#out').onclick = e => { e && e.preventDefault(); fb.signOut(); };
  let started = false;
  fb.onUser(u => {
    if (!u) { show('gate'); return; }
    if (u.uid !== ADMIN) { $('#deny-who').textContent = u.email || u.uid; show('deny'); return; }
    $('#who').textContent = u.email || '';
    show('app');
    if (!started) { started = true; load(); }
  });

  /* ---------- tabs ---------- */
  $('#tabs').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    $('#tabs').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    $('#ov').hidden = b.dataset.t !== 'ov'; $('#test').hidden = b.dataset.t !== 'test';
    if (b.dataset.t === 'test') loadTests();
  });

  /* ---------- Firestore REST ---------- */
  const fval = v => !v ? null : 'integerValue' in v ? +v.integerValue : 'doubleValue' in v ? +v.doubleValue : 'stringValue' in v ? v.stringValue
    : 'booleanValue' in v ? v.booleanValue : 'timestampValue' in v ? v.timestampValue : 'mapValue' in v ? fobj(v.mapValue.fields)
    : 'arrayValue' in v ? (v.arrayValue.values || []).map(fval) : null;
  const fobj = f => Object.fromEntries(Object.entries(f || {}).map(([k, v]) => [k, fval(v)]));
  async function listAll(col) {
    const tok = await fb.auth.currentUser.getIdToken(), out = [];
    let page = '';
    do {
      const r = await fetch('https://firestore.googleapis.com/v1/projects/' + CFG.projectId + '/databases/(default)/documents/' + col + '?pageSize=300' + (page ? '&pageToken=' + encodeURIComponent(page) : ''), { headers: { Authorization: 'Bearer ' + tok } });
      if (r.status === 403) throw new Error('rules');
      if (!r.ok) throw new Error('firestore ' + r.status);
      const j = await r.json();
      (j.documents || []).forEach(d => out.push(Object.assign({ id: d.name.split('/').pop() }, fobj(d.fields))));
      page = j.nextPageToken || '';
    } while (page);
    return out;
  }

  /* ---------- days ---------- */
  const pad = n => String(n).padStart(2, '0');
  const dk = d => d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate());
  const kd = k => new Date(+k.slice(0, 4), +k.slice(4, 6) - 1, +k.slice(6, 8));
  const now = new Date(), T0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const back = n => new Date(T0.getFullYear(), T0.getMonth(), T0.getDate() - n);
  const days = (n, from = 0) => [...Array(n)].map((_, i) => dk(back(from + n - 1 - i)));   // oldest → newest
  const dayDiff = (a, b) => Math.round((kd(b) - kd(a)) / 864e5);
  const plus = (k, n) => { const d = kd(k); return dk(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)); };
  const label = k => kd(k).toLocaleDateString('th-TH-u-ca-gregory', { day: 'numeric', month: 'short' });

  /* ---------- state ---------- */
  let USERS = [], STATS = {}, range = 30, plat = '', dataStart = dk(T0);
  const act = u => u.days;   // { YYYYMMDD: entries that day } (0 = opened, no entry)
  const activeIn = (u, list) => list.some(k => k in u.days);
  const lastDay = u => Object.keys(u.days).sort().pop() || '';
  const byPlat = u => !plat || (plat === 'ios' ? u.p === 'ios' : String(u.p || '').startsWith('web'));

  async function load() {
    $('#upd').textContent = 'กำลังโหลด…'; $('#ov-err').textContent = '';
    try {
      const [a, s] = await Promise.all([listAll('act'), listAll('stats')]);
      USERS = a.map(u => {
        const d = {}; Object.keys(u.d || {}).forEach(k => { if (/^k\d{8}$/.test(k)) d[k.slice(1)] = +u.d[k] || 0; });
        return Object.assign(u, { days: d, f: u.f || {}, b: u.b || [] });
      });
      STATS = {}; s.forEach(x => { if (/^\d{8}$/.test(x.id)) STATS[x.id] = x; });
      const firsts = USERS.map(u => Object.keys(u.days).sort()[0]).concat(Object.keys(STATS)).filter(Boolean).sort();
      dataStart = firsts[0] || dk(T0);
      $('#upd').innerHTML = 'อัปเดต ' + now.toLocaleString('th-TH-u-ca-gregory', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + ' · เริ่มเก็บ ' + label(dataStart) + ' · <a href="#" id="reload" style="color:inherit">โหลดใหม่</a>';
      $('#reload').onclick = e => { e.preventDefault(); location.reload(); };
      draw();
    } catch (e) {
      $('#upd').textContent = '';
      $('#ov-err').textContent = e.message === 'rules' ? 'อ่านข้อมูลไม่ได้: ยังไม่ได้ใส่ firestore.rules ใหม่ใน Firebase Console (ดูวิธีในข้อความจาก Claude)' : 'โหลดข้อมูลไม่สำเร็จ (' + e.message + ')';
    }
  }

  /* ---------- tooltip ---------- */
  const tip = $('#tip');
  document.addEventListener('pointermove', e => {
    const t = e.target.closest && e.target.closest('[data-tip]');
    if (!t) { tip.style.opacity = 0; return; }
    tip.textContent = t.dataset.tip; tip.style.opacity = 1;
    tip.style.left = Math.max(8, Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8)) + 'px';
    tip.style.top = Math.max(8, e.clientY - tip.offsetHeight - 10) + 'px';
  });

  /* ---------- pieces ---------- */
  const STATUS = { good: ['--good', 'ปกติ'], warn: ['--warning', 'ควรดู'], bad: ['--critical', 'มีปัญหา'], none: ['--grid', 'ยังไม่มีข้อมูล'] };
  const status = (k, extra) => `<span class="status"><i style="background:var(${STATUS[k][0]})"></i>${STATUS[k][1]}${extra ? ' · ' + extra : ''}</span>`;
  function tile(el, lbl, val, d, good) { $(el).innerHTML = `<div class="lbl">${lbl}</div><div class="val">${val}</div>${d ? `<div class="d ${good === true ? 'up' : good === false ? 'down' : ''}">${d}</div>` : ''}`; }
  function hbars(el, rows, opts = {}) {
    if (!rows.length) { $(el).innerHTML = `<div class="empty">${opts.empty || 'ยังไม่มีข้อมูล'}</div>`; return; }
    const mx = opts.max || Math.max(1, ...rows.map(r => r[1]));
    $(el).innerHTML = `<div class="hbar ${opts.cls || ''}">` + rows.map(([n, v, extra]) => `<span class="n" title="${esc(n)}">${esc(n)}</span><span class="t" data-tip="${esc(n)}\n${esc(opts.tipf ? opts.tipf(v, extra) : fmt(v))}"><i style="width:${v > 0 ? Math.max(1.5, v / mx * 100) : 0}%"></i></span><span class="v">${opts.valf ? opts.valf(v, extra) : fmt(v)}</span>`).join('') + '</div>';
  }
  const COLS = ['--series-1', '--series-2', '--series-3', '--series-4', '--series-5', '--series-6'];
  const DARK_INK = { '--series-3': 1, '--series-4': 1, '--series-5': 1 };
  function segbar(el, parts, unit) {   // parts: [name, value, colour slot] — the slot follows the thing, never its rank
    parts = parts.filter(p => p[1] > 0);
    const tot = parts.reduce((a, p) => a + p[1], 0);
    if (!tot) { $(el).innerHTML = '<div class="empty">ยังไม่มีข้อมูล</div>'; return; }
    const col = (p, i) => COLS[(p[2] == null ? i : p[2]) % COLS.length];
    $(el).innerHTML = `<div class="segbar" role="img" aria-label="${esc(parts.map(p => p[0] + ' ' + pct(p[1], tot) + '%').join(', '))}">` +
      parts.map((p, i) => { const pc = p[1] / tot * 100, c = col(p, i); return `<b class="${DARK_INK[c] ? 'dk' : ''}" style="flex:${p[1]};background:var(${c})" data-tip="${esc(p[0])}\n${fmt(p[1])} ${unit} · ${pc.toFixed(0)}%">${pc >= 14 ? pc.toFixed(0) + '%' : ''}</b>`; }).join('') + '</div>' +
      `<div class="legend">${parts.map((p, i) => { const pc = p[1] / tot * 100; return `<span><i style="background:var(${col(p, i)})"></i>${esc(p[0])} <em>${fmt(p[1])}${pc < 14 ? ' · ' + pc.toFixed(0) + '%' : ''}</em></span>`; }).join('')}</div>`;
  }
  function lineChart(el, vals, labels, unit) {
    const W = 640, H = 190, L = 34, R = 10, T = 10, B = 24, n = vals.length;
    const top = Math.max(...vals), mx = top <= 4 ? 4 : top <= 10 ? 10 : Math.ceil(top / 10) * 10;
    const x = i => L + (W - L - R) * (n === 1 ? .5 : i / (n - 1)), y = v => T + (H - T - B) * (1 - v / mx);
    const pts = vals.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
    let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${unit}ต่อวัน">`;
    [0, mx / 2, mx].forEach(t => s += `<line x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}" stroke="var(--grid)" stroke-width="1"/><text x="${L - 8}" y="${y(t) + 4}" font-size="11" text-anchor="end" fill="var(--text-secondary)">${t}</text>`);
    [0, Math.floor(n / 2), n - 1].forEach(i => s += `<text x="${x(i)}" y="${H - 6}" font-size="11" text-anchor="${i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}" fill="var(--text-secondary)">${labels[i]}</text>`);
    s += `<polygon points="${x(0)},${y(0)} ${pts} ${x(n - 1)},${y(0)}" fill="var(--series-1)" opacity=".1"/>`;
    s += `<polyline points="${pts}" fill="none" stroke="var(--series-1)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
    s += `<circle cx="${x(n - 1)}" cy="${y(vals[n - 1])}" r="4.5" fill="var(--series-1)" stroke="var(--surface-1)" stroke-width="2"/>`;
    s += `<line class="xh" x1="0" x2="0" y1="${T}" y2="${H - B}" stroke="var(--text-secondary)" stroke-width="1" opacity="0"/><circle class="xd" r="4.5" fill="var(--series-1)" stroke="var(--surface-1)" stroke-width="2" opacity="0"/>`;
    s += `<rect class="hit" x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}" fill="transparent"/></svg>`;
    $(el).innerHTML = s;
    const svg = $(el).querySelector('svg'), hit = svg.querySelector('.hit'), xh = svg.querySelector('.xh'), xd = svg.querySelector('.xd');
    hit.addEventListener('pointermove', e => {
      const r = svg.getBoundingClientRect(), px = (e.clientX - r.left) / r.width * W;
      const i = Math.max(0, Math.min(n - 1, Math.round((px - L) / (W - L - R) * (n - 1))));
      xh.setAttribute('x1', x(i)); xh.setAttribute('x2', x(i)); xh.setAttribute('opacity', .5);
      xd.setAttribute('cx', x(i)); xd.setAttribute('cy', y(vals[i])); xd.setAttribute('opacity', 1);
      hit.dataset.tip = labels[i] + '\n' + vals[i] + ' ' + unit;
    });
    hit.addEventListener('pointerleave', () => { xh.setAttribute('opacity', 0); xd.setAttribute('opacity', 0); });
  }
  const sumStat = (list, key) => list.reduce((a, k) => a + (STATS[k] && +STATS[k][key] || 0), 0);

  /* ---------- the overview ---------- */
  const PLAT = { ios: ['แอพ iPhone', 0], 'web-m': ['เว็บบนมือถือ', 1], 'web-d': ['เว็บบนคอม', 2] };
  const FEAT = [['split', 'หารบิล'], ['debts', 'หนี้ / ยืม'], ['subs', 'บิลรายเดือน'], ['install', 'ผ่อนบัตร'], ['transfer', 'โอนระหว่างบัญชี'],
    ['budget', 'งบประมาณ'], ['goals', 'เป้าออม'], ['slip', 'อ่านสลิป'], ['receipt', 'แนบรูปใบเสร็จ'], ['qr', 'QR รับเงิน'], ['paylink', 'ลิงก์รับเงิน'],
    ['import', 'นำเข้าข้อมูล'], ['tax', 'คำนวณภาษี'], ['fare', 'ค่าเดินทาง']];
  const SRC = [['หน้า Add', ['e_add']], ['อ่านสลิป', ['e_slip']], ['จ่ายบิล', ['e_bill']], ['หารบิล / หนี้', ['e_split']], ['QR รับเงิน', ['e_qr']], ['นำเข้า / กู้คืน', ['e_import', 'e_restore']]];

  function draw() {
    const all = USERS.filter(byPlat), R = days(range), today = dk(T0);
    const last7 = days(7), prev7 = days(7, 7), last30 = days(30);
    const pl = plat ? (plat === 'ios' ? ' (iPhone)' : ' (เว็บ)') : '';

    // 1 · growth
    const wau = all.filter(u => activeIn(u, last7)).length, wauPrev = all.filter(u => activeIn(u, prev7)).length, dW = wau - wauPrev;
    const weeks = [...Array(12)].map((_, w) => all.filter(u => activeIn(u, days(7, (11 - w) * 7))).length);
    const wmx = Math.max(1, ...weeks);
    $('#hero').innerHTML = `<div><div class="lbl">ผู้ใช้ที่ใช้งานใน 7 วัน${pl}</div><div class="big">${wau}</div><div class="delta">${dW > 0 ? '▲ ' + dW : dW < 0 ? '▼ ' + -dW : '±0'} คน จาก 7 วันก่อนหน้า (${wauPrev} คน)</div></div>` +
      `<svg viewBox="0 0 300 64" preserveAspectRatio="none" role="img" aria-label="ผู้ใช้ต่อสัปดาห์ 12 สัปดาห์: ${weeks.join(', ')}"><polyline fill="none" stroke="var(--lem-ink)" stroke-opacity=".45" stroke-width="2" stroke-linejoin="round" points="${weeks.map((v, i) => `${i / 11 * 296 + 2},${60 - v / wmx * 54}`).join(' ')}"/>` +
      weeks.map((v, i) => `<rect x="${i / 11 * 296 - 10}" y="0" width="24" height="64" fill="transparent" data-tip="${11 - i === 0 ? 'สัปดาห์นี้' : (11 - i) + ' สัปดาห์ก่อน'}\n${v} คน"/>`).join('') + '</svg>';
    const newIn = all.filter(u => u.c && u.c >= R[0]).length;
    tile('#t1', 'ผู้ใช้ทั้งหมด' + pl, fmt(all.length), '▲ ' + newIn + ' ใน ' + range + ' วัน', newIn > 0 ? true : undefined);
    tile('#t2', 'ผู้ใช้ใหม่', fmt(newIn), 'สมัครใน ' + range + ' วัน');
    const dau = R.map(k => all.filter(u => k in u.days).length);
    const mau = all.filter(u => activeIn(u, last30)).length;
    tile('#t3', 'ใช้งานวันนี้ (DAU)', String(dau[dau.length - 1]), 'เฉลี่ย ' + (dau.reduce((a, b) => a + b, 0) / dau.length).toFixed(1) + ' คนต่อวัน');
    tile('#t4', 'ใช้งานใน 30 วัน (MAU)', String(mau), mau ? 'DAU/MAU ' + pct(dau[dau.length - 1], mau) + '% · ยิ่งสูงยิ่งเป็นนิสัย' : '');
    const labs = R.map(label);
    lineChart('#dau', dau, labs, 'คน');
    $('#dauT').innerHTML = '<table><tr><th>วันที่</th><th>ผู้ใช้</th></tr>' + dau.map((d, i) => `<tr><td>${labs[i]}</td><td>${d}</td></tr>`).slice().reverse().join('') + '</table>';
    const pc = {}; USERS.filter(u => activeIn(u, R)).forEach(u => { pc[u.p] = (pc[u.p] || 0) + 1; });
    $('#plat-sub').textContent = 'ผู้ใช้ที่ใช้งานใน ' + range + ' วัน (ทุกแพลตฟอร์ม)';
    segbar('#plat', Object.keys(PLAT).map(p => [PLAT[p][0], pc[p] || 0, PLAT[p][1]]), 'คน');

    // 2 · retention: only people who signed up after counting began (older accounts have no first days to look at)
    const fresh = all.filter(u => u.c && u.c >= dataStart);
    [[1, '#r1', 'กลับมาวันถัดไป (D1)'], [7, '#r7', 'ยังใช้หลัง 7 วัน (D7)'], [30, '#r30', 'ยังใช้หลัง 30 วัน (D30)']].forEach(([N, el, lbl]) => {
      const elig = fresh.filter(u => dayDiff(u.c, today) >= N);
      const kept = elig.filter(u => Object.keys(u.days).some(k => N === 1 ? k === plus(u.c, 1) : k >= plus(u.c, N)));
      tile(el, lbl, elig.length ? pct(kept.length, elig.length) + '%' : '–', elig.length ? kept.length + ' จาก ' + elig.length + ' คน' : 'ยังไม่มีคนสมัครครบ ' + N + ' วัน');
    });
    const monday = k => { const d = kd(k), w = (d.getDay() + 6) % 7; return dk(new Date(d.getFullYear(), d.getMonth(), d.getDate() - w)); };
    const groups = {}; fresh.forEach(u => { (groups[monday(u.c)] = groups[monday(u.c)] || []).push(u); });
    const gk = Object.keys(groups).sort().slice(-8);
    if (!gk.length) $('#cohort').innerHTML = '<div class="empty">ยังไม่มีคนสมัครหลังเริ่มเก็บสถิติ · ตารางนี้จะเริ่มมีเมื่อมีผู้ใช้ใหม่</div>';
    else {
      const W = 6, shade = p => p >= 80 ? ['--seq-550', '#fff'] : p >= 60 ? ['--seq-400', '#fff'] : p >= 40 ? ['--seq-250', '#1D1C19'] : p > 0 ? ['--seq-100', '#1D1C19'] : ['--seq-0', 'var(--text-secondary)'];
      $('#cohort').innerHTML = '<table class="cohort"><tr><th>สมัครสัปดาห์</th><th>คน</th>' + [...Array(W)].map((_, w) => `<th>สัปดาห์ ${w}</th>`).join('') + '</tr>' +
        gk.map(g => { const us = groups[g]; return `<tr><th>${label(g)}</th><th>${us.length}</th>` + [...Array(W)].map((_, w) => {
          const elig = us.filter(u => dayDiff(u.c, today) >= w * 7);
          if (!elig.length) return '<td></td>';
          const k = elig.filter(u => Object.keys(u.days).some(d => d >= plus(u.c, w * 7) && d < plus(u.c, w * 7 + 7))).length, p = pct(k, elig.length), sh = shade(p);
          return `<td style="background:var(${sh[0]});color:${sh[1]}" data-tip="สมัครสัปดาห์ ${label(g)} · สัปดาห์ที่ ${w}\n${k} จาก ${elig.length} คน (${p}%)">${p}%</td>`; }).join('') + '</tr>'; }).join('') + '</table>';
    }
    const streakOf = u => { let n = 0, i = (T0 && (dk(T0) in u.days && u.days[dk(T0)] > 0)) ? 0 : 1; while ((u.days[dk(back(i))] || 0) > 0) { n++; i++; } return n; };
    const st = all.map(streakOf), B = [['1–2 วัน', 1, 2], ['3–6 วัน', 3, 6], ['7–13 วัน', 7, 13], ['14–29 วัน', 14, 29], ['30 วันขึ้นไป', 30, 1e9]];
    hbars('#streak', B.map(([n, a, b]) => [n, st.filter(s => s >= a && s <= b).length]), { valf: v => v + ' คน', tipf: v => v + ' คน' });
    const gone = all.filter(u => { const l = lastDay(u); return l && dayDiff(l, today) > 14; }).length;
    $('#gone').innerHTML = `หายไปเกิน 14 วัน: <b style="color:var(--text-primary)">${gone} คน</b> · ไม่มี streak ตอนนี้: ${st.filter(s => !s).length} คน`;

    // 3 · first steps (everyone in the filter)
    const nDays = u => Object.values(u.days).filter(v => v > 0).length;
    const fun = [['สมัครบัญชี', all.length], ['ตั้งค่าเสร็จ', all.filter(u => u.su).length], ['บันทึกรายการแรก', all.filter(u => (u.n || 0) > 0).length],
      ['บันทึก 3 วันขึ้นไป*', all.filter(u => nDays(u) >= 3).length], ['บันทึก 7 วันขึ้นไป*', all.filter(u => nDays(u) >= 7).length]];
    $('#funnel').previousElementSibling.textContent = 'ผู้ใช้ทั้งหมด' + pl + ' · % เทียบกับขั้นแรก · * นับเฉพาะวันหลังเริ่มเก็บสถิติ';
    const f0 = Math.max(1, fun[0][1]);
    hbars('#funnel', fun, { cls: 'funnel', max: f0, valf: v => `${v} <small>${pct(v, f0)}%</small>`, tipf: v => v + ' คน · ' + pct(v, f0) + '% ของคนที่สมัคร' });
    const bk = {}; all.forEach(u => (u.b || []).forEach(b => { bk[b] = (bk[b] || 0) + 1; }));
    hbars('#banks', Object.entries(bk).sort((a, b) => b[1] - a[1]).slice(0, 10), { valf: v => v + ' คน', tipf: v => v + ' คน · ' + pct(v, all.length) + '% ของผู้ใช้', empty: 'ยังไม่มีใครผูกโลโก้ธนาคาร' });

    // 4 · features
    const a30 = all.filter(u => activeIn(u, last30)), since = last30[0];
    hbars('#feat', FEAT.map(([k, n]) => [n, a30.filter(u => u.f[k] && u.f[k] >= since).length]).sort((a, b) => b[1] - a[1]),
      { max: Math.max(1, a30.length), valf: v => `${v} <small>${pct(v, a30.length)}%</small>`, tipf: v => `${v} จาก ${a30.length} คน (${pct(v, a30.length)}%)`, empty: 'ยังไม่มีผู้ใช้ใน 30 วัน' });
    segbar('#src', SRC.map(([n, keys], i) => [n, keys.reduce((a, k) => a + sumStat(R, k), 0), i]), 'รายการ');

    // 5 · health (day totals are for everyone, whatever the platform filter)
    const sOk = sumStat(last7, 'sync_ok'), sBad = sumStat(last7, 'sync_fail'), sr = sOk + sBad ? sBad / (sOk + sBad) * 100 : null;
    tile('#h1', 'sync ไม่สำเร็จ (7 วัน)', sr == null ? '–' : sr.toFixed(sr < 10 ? 1 : 0) + '%', status(sr == null ? 'none' : sr < 2 ? 'good' : sr < 10 ? 'warn' : 'bad', sr == null ? '' : fmt(sBad) + ' จาก ' + fmt(sOk + sBad) + ' ครั้ง'));
    const oOk = sumStat(R, 'ocr_ok'), oBad = sumStat(R, 'ocr_fail'), orr = oOk + oBad ? oOk / (oOk + oBad) * 100 : null;
    tile('#h2', 'อ่านสลิปสำเร็จ (' + range + ' วัน)', orr == null ? '–' : Math.round(orr) + '%', status(orr == null ? 'none' : orr >= 85 ? 'good' : orr >= 60 ? 'warn' : 'bad', orr == null ? '' : oOk + ' จาก ' + (oOk + oBad) + ' ครั้ง'));
    const q = USERS.reduce((a, u) => a + (u.q || 0), 0), stuck = USERS.filter(u => (u.q || 0) > 0 && u.ls && (now - new Date(u.ls)) > 3 * 864e5).length;
    tile('#h3', 'รายการค้างในคิว', fmt(q), status(stuck ? 'warn' : 'good', stuck ? stuck + ' คนค้างเกิน 3 วัน' : 'ณ sync ล่าสุดของแต่ละคน'));
    const er = sumStat(last7, 'err'), opens = sumStat(last7, 'open');
    tile('#h4', 'error ในแอพ (7 วัน)', fmt(er), status(!opens && !er ? 'none' : er === 0 ? 'good' : er <= 20 ? 'warn' : 'bad', opens ? 'เปิดแอพ ' + fmt(opens) + ' ครั้ง' : ''));
    const vc = {}; USERS.filter(u => activeIn(u, last7)).forEach(u => { const v = u.v || '?'; vc[v] = (vc[v] || 0) + 1; });
    const vs = Object.keys(vc).sort((a, b) => (parseInt(b.slice(1)) || 0) - (parseInt(a.slice(1)) || 0));
    const vParts = vs.slice(0, 5).map((v, i) => [v + (i === 0 ? ' (ใหม่สุด)' : ''), vc[v], i]);
    if (vs.length > 5) vParts.push(['อื่นๆ', vs.slice(5).reduce((a, v) => a + vc[v], 0), 5]);
    segbar('#ver', vParts, 'คน');
    const zs = USERS.map(u => u.z || 0).sort((a, b) => b - a), zmax = zs[0] || 0, zp = zmax / 1048576 * 100;
    const zk = zp < 40 ? 'good' : zp < 70 ? 'warn' : 'bad', zc = { good: '--good', warn: '--warning', bad: '--critical' }[zk];
    $('#size').innerHTML = `<div style="display:flex;justify-content:space-between;font-weight:600"><span>ใหญ่สุด ${fmt(Math.round(zmax / 1024))} KB</span><span style="color:var(--text-secondary)">จาก 1,024 KB</span></div>` +
      `<div class="meter" role="img" aria-label="${zp.toFixed(0)}%" data-tip="ใหญ่สุด ${fmt(Math.round(zmax / 1024))} KB · ${zp.toFixed(1)}% ของ 1 MB"><i style="width:${Math.max(1, zp)}%;background:var(${zc})"></i></div>` +
      status(zk, 'ค่ากลาง ' + fmt(Math.round((zs[Math.floor(zs.length / 2)] || 0) / 1024)) + ' KB · ' + zs.length + ' คน');

    // 6 · when people log (weekday × hour)
    const dn = ['จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.', 'อา.'], grid = dn.map(() => Array(24).fill(0));
    R.forEach(k => { const s = STATS[k]; if (!s) return; const w = (kd(k).getDay() + 6) % 7; for (let h = 0; h < 24; h++) grid[w][h] += +s['h' + h] || 0; });
    const hmx = Math.max(0, ...grid.flat());
    if (!hmx) { $('#heat').innerHTML = '<div class="empty">ยังไม่มีรายการในช่วงนี้</div>'; return; }
    const steps = ['--seq-0', '--seq-100', '--seq-250', '--seq-400', '--seq-550', '--seq-700'];
    const col = v => v <= 0 ? steps[0] : steps[Math.min(5, 1 + Math.floor(v / hmx * 4.999))];
    let hs = '<div class="heat"><span></span>' + [...Array(24)].map((_, h) => `<span style="justify-content:center">${h % 6 === 0 ? h : ''}</span>`).join('');
    dn.forEach((d, i) => { hs += `<span>${d}</span>` + grid[i].map((v, h) => `<i style="background:var(${col(v)})" data-tip="${d} ${pad(h)}:00–${pad(h)}:59\n${v} รายการ"></i>`).join(''); });
    let pk = [0, 0]; grid.forEach((r, i) => r.forEach((v, h) => { if (v > grid[pk[0]][pk[1]]) pk = [i, h]; }));
    const byHour = [...Array(24)].map((_, h) => grid.reduce((a, r) => a + r[h], 0));
    $('#heat').innerHTML = hs + `</div><p class="sub" style="margin:10px 0 0">ช่วงที่บันทึกมากสุด: <b style="color:var(--text-primary)">${dn[pk[0]]} ${pad(pk[1])}:00–${pad(pk[1] + 1 > 23 ? 0 : pk[1] + 1)}:00</b> (${grid[pk[0]][pk[1]]} รายการ)</p>` +
      `<details><summary>ดูเป็นตาราง (รวมตามชั่วโมง)</summary><table><tr><th>ชั่วโมง</th><th>รายการ</th></tr>${byHour.map((v, h) => `<tr><td>${pad(h)}:00</td><td>${v}</td></tr>`).join('')}</table></details>`;
  }
  $('#range').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; range = +b.dataset.r; $('#range').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); draw(); });
  $('#plat-f').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; plat = b.dataset.p; $('#plat-f').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); draw(); });

  /* ---------- tests: open pull requests and their preview sites ---------- */
  const FEST = [['ปกติ (ไม่มีเทศกาล)', '2027-03-03'], ['ปีใหม่', '2027-01-01'], ['วันเด็ก', '2027-01-09'], ['ตรุษจีน', '2027-02-06'], ['วาเลนไทน์', '2027-02-14'],
    ['สงกรานต์', '2027-04-13'], ['วันแม่', '2027-08-12'], ['กินเจ', '2027-10-02'], ['ลอยกระทง', '2027-11-13'], ['วันพ่อ', '2027-12-05'], ['คริสต์มาส (หิมะ)', '2027-12-20']];
  const DEFAULT_CHECKS = ['เปิดแอพได้ ไม่มีหน้าขาว', 'เข้าด้วยบัญชีทดสอบ (+test) ได้', 'เพิ่ม แก้ และลบรายการได้', 'sync ขึ้น (ไอคอน sync ไม่แดง)', 'ส่วนที่แก้ใน PR นี้ทำงานตามที่ตั้งใจ', 'ลองบน iPhone (Safari) และโหมดมืด'];
  let picked = LS('pickedPreview') || '';
  function LS(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem('adm:' + k)); localStorage.setItem('adm:' + k, JSON.stringify(v)); } catch (e) { return null; } }
  function qrSvg(text) {
    try {
      const q = window.qrcode(0, 'M'); q.addData(text, 'Byte'); q.make();
      const n = q.getModuleCount(); let p = '';
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) p += `M${c} ${r}h1v1h-1z`;
      return `<svg viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" role="img" aria-label="QR ของ ${esc(text)}"><path d="${p}" fill="#1D1C19"/></svg>`;
    } catch (e) { return ''; }
  }
  const gh = p => fetch('https://api.github.com/repos/' + REPO + p, { headers: { Accept: 'application/vnd.github+json' } }).then(r => { if (!r.ok) throw new Error('GitHub ' + r.status); return r.json(); });
  let testsAt = 0;
  async function loadTests(force) {
    if (!force && Date.now() - testsAt < 120000) return;
    testsAt = Date.now(); $('#t-err').textContent = '';
    $('#t-upd').innerHTML = 'กำลังโหลด…';
    try {
      const prs = await gh('/pulls?state=open&per_page=30');
      const rows = await Promise.all(prs.map(async pr => {
        const cm = await gh('/issues/' + pr.number + '/comments?per_page=100').catch(() => []);
        let url = '', exp = '';
        cm.forEach(c => { const m = String(c.body || '').match(/https:\/\/lemoney-72d41--[a-z0-9-]+\.web\.app/i); if (m) { url = m[0]; const e = String(c.body).match(/expires?\s*(?:at)?\s*:?\s*([^\n)|]+)/i); exp = e ? e[1].trim() : ''; } });
        const checks = String(pr.body || '').split('\n').map(l => l.match(/^\s*[-*]\s*\[[ xX]\]\s*(.+)$/)).filter(Boolean).map(m => m[1].trim());
        return { pr, url, exp, checks: checks.length ? checks : DEFAULT_CHECKS };
      }));
      $('#t-upd').innerHTML = 'อัปเดต ' + new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }) + ' · <a href="#" id="t-re" style="color:inherit">โหลดใหม่</a> · <a href="https://lemoney-72d41.web.app" target="_blank" rel="noopener" style="color:inherit">เปิดเว็บจริง</a>';
      $('#t-re').onclick = e => { e.preventDefault(); loadTests(true); };
      if (!picked || !rows.some(r => r.url === picked)) picked = (rows.find(r => r.url) || {}).url || '';
      drawTests(rows);
    } catch (e) {
      $('#t-upd').textContent = ''; $('#t-err').textContent = 'โหลดรายการจาก GitHub ไม่สำเร็จ (' + e.message + ') ลองใหม่อีกครั้งในอีกสักครู่';
      $('#prs').innerHTML = '';
    }
  }
  function drawTests(rows) {
    $('#prs').innerHTML = rows.length ? rows.map(({ pr, url, exp, checks }) => {
      const done = LS('chk:' + pr.number) || {};
      const n = checks.filter((_, i) => done[i]).length;
      return `<div class="card pr"><div>
        <h3><a href="${esc(pr.html_url)}" target="_blank" rel="noopener">#${pr.number} ${esc(pr.title)}</a></h3>
        <div class="meta">${esc(pr.head && pr.head.ref)} · แก้ล่าสุด ${new Date(pr.updated_at).toLocaleString('th-TH-u-ca-gregory', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}${exp ? ' · หมดอายุ ' + esc(exp) : ''}</div>
        <div class="acts">${url ? `<a class="btn sm" href="${esc(url)}" target="_blank" rel="noopener">เปิดเว็บทดสอบ</a><button class="btn sm ghost" data-pick="${esc(url)}">${picked === url ? '✓ ใช้ดูเทศกาล' : 'ใช้ดูเทศกาล'}</button>` : '<span class="status"><i style="background:var(--warning)"></i>ยังไม่มีเว็บทดสอบ · รอ 2–3 นาทีหลังเปิด PR แล้วกดโหลดใหม่</span>'}</div>
        <div class="sub" style="margin:0 0 6px">รายการตรวจ ${n}/${checks.length}</div>
        <ul class="check">${checks.map((c, i) => `<li><label><input type="checkbox" data-pr="${pr.number}" data-i="${i}" ${done[i] ? 'checked' : ''}><span>${esc(c)}</span></label></li>`).join('')}</ul>
      </div>${url ? `<div class="qr" title="สแกนด้วย iPhone">${qrSvg(url)}</div>` : ''}</div>`;
    }).join('') : '<div class="card empty">ตอนนี้ไม่มี pull request ที่เปิดอยู่ · เมื่อ Claude เปิด PR ใหม่ เว็บทดสอบจะมาโผล่ตรงนี้</div>';
    $('#prs').querySelectorAll('input[type=checkbox]').forEach(cb => cb.onchange = () => { const k = 'chk:' + cb.dataset.pr, d = LS(k) || {}; d[cb.dataset.i] = cb.checked; LS(k, d); drawTests(rows); });
    $('#prs').querySelectorAll('[data-pick]').forEach(b => b.onclick = () => { picked = b.dataset.pick; LS('pickedPreview', picked); drawTests(rows); });
    $('#fest').innerHTML = picked ? FEST.map(([n, d]) => `<a href="${esc(picked)}/?lmdate=${d}" target="_blank" rel="noopener">${esc(n)}</a>`).join('') : '<span class="empty">ยังไม่มีเว็บทดสอบให้เปิด</span>';
  }
})();

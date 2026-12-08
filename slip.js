/* Bank-slip reader for the Add page. Loaded only when someone taps "Read slip".
   The picture is read on this device with Tesseract (files in ocr/). Nothing is uploaded.
   window.LMSLIP.read(file, onProgress) → the slip's text lines, for app.js's SlipParser. */
(() => {
  const base = new URL('ocr/', location.href).href;
  let worker = null, loading = null;

  function loadScript(src) {
    return new Promise((res, rej) => {
      if (window.Tesseract) return res();
      const s = document.createElement('script'); s.src = src; s.onload = () => res(); s.onerror = () => rej(new Error('load'));
      document.head.appendChild(s);
    });
  }
  let report = () => {};
  async function getWorker() {
    if (worker) return worker;
    if (!loading) loading = (async () => {
      await loadScript(base + 'tesseract.min.js');
      const w = await window.Tesseract.createWorker(['tha', 'eng'], 1, {
        workerPath: base + 'worker.min.js', corePath: base, langPath: base + 'lang',
        logger: m => report(m)
      });
      await w.setParameters({ user_defined_dpi: '300', preserve_interword_spaces: '1' });
      worker = w; return w;
    })().catch(e => { loading = null; throw e; });
    return loading;
  }

  function loadImage(file) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); res(img); };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('image')); };
      img.src = url;
    });
  }
  /* Get the picture ready for reading:
     - about 1,000–1,600 px wide (big photos get smaller, small screenshots bigger);
     - each pixel becomes the darkest of its red, green and blue. Coloured text (K PLUS pastels, Dime's green amount)
       turns dark and the white or pastel background stays light. In tests this read better than plain grey. */
  function prepare(img) {
    const w0 = img.naturalWidth, h0 = img.naturalHeight;
    const k = w0 > 1600 ? 1600 / w0 : w0 < 1000 ? 1000 / w0 : 1;
    const w = Math.round(w0 * k), h = Math.min(Math.round(h0 * k), 4000);
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const g = cv.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
    g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, w, Math.round(h0 * k));
    const d = g.getImageData(0, 0, w, h), p = d.data;
    for (let i = 0; i < p.length; i += 4) { const v = Math.min(p[i], p[i + 1], p[i + 2]); p[i] = p[i + 1] = p[i + 2] = v; }
    g.putImageData(d, 0, 0);
    return cv;
  }

  async function read(file, onProgress) {
    const say = typeof onProgress === 'function' ? onProgress : () => {};
    // progress: 0–0.5 while the reader loads (first time only), then 0.5–1 while it reads
    report = m => {
      if (!m || typeof m.progress !== 'number') return;
      if (m.status === 'recognizing text') say(0.5 + m.progress * 0.5, 'read');
      else if (!worker) say(Math.min(0.49, m.progress * 0.5), 'load');
    };
    const [img] = await Promise.all([loadImage(file), getWorker()]);
    say(0.5, 'read');
    const { data } = await worker.recognize(prepare(img));
    say(1, 'read');
    return String(data.text || '').split('\n').map(s => s.trim()).filter(Boolean);
  }
  window.LMSLIP = { read, warm: () => getWorker().catch(() => {}) };
})();

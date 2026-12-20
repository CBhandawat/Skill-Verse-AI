/* Neuron City: a real 2 → N → 1 neural network, trained live with Adam. */
(() => {
  const { $, reduce, done, save } = SV;
  const S = SV.state.city = Object.assign({ set: 'split', H: 5, view: 'w' }, SV.state.city || {});
  const SETS = [
    { id: 'split', name: 'Split', f: (x, y) => x - 0.4 * y > 0, gap: (x, y) => Math.abs(x - 0.4 * y) < 0.1 },
    { id: 'circle', name: 'Circle', f: (x, y) => x * x + y * y < 0.33, gap: (x, y) => Math.abs(Math.hypot(x, y) - 0.575) < 0.07 },
    { id: 'xor', name: 'Cross (XOR)', f: (x, y) => x * y > 0, gap: (x, y) => Math.abs(x) < 0.1 || Math.abs(y) < 0.1 },
    { id: 'own', name: 'Draw your own', f: null }
  ];
  const ORANGE = [249, 115, 22], BLUE = [59, 130, 246], CREAM = [236, 238, 242];
  const PLAY = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15a1 1 0 0 0 1.5.9l12-7.5a1 1 0 0 0 0-1.8l-12-7.5A1 1 0 0 0 7 4.5z"/></svg>';
  const PAUSE = '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4.5" height="16" rx="1.5"/><rect x="13.5" y="4" width="4.5" height="16" rx="1.5"/></svg>';

  let H, P, M, V, t = 0, pts = [], epochs = 0, running = false, probe = [0.3, 0.4], color = 0, acc = 0.5, frame = 0;

  /* ---------- network ---------- */
  const rnd = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v) };
  function init() {
    H = S.H; P = new Float64Array(4 * H + 1); M = new Float64Array(P.length); V = new Float64Array(P.length); t = 0; epochs = 0;
    for (let i = 0; i < 2 * H; i++) P[i] = rnd() * 1.2;
    for (let i = 0; i < H; i++) P[3 * H + i] = rnd() * 0.6;
  }
  // layout: W1[0..2H), b1[2H..3H), W2[3H..4H), b2[4H]
  function fwd(x, y, h) {
    let z = P[4 * H];
    for (let i = 0; i < H; i++) { const a = Math.tanh(P[2 * i] * x + P[2 * i + 1] * y + P[2 * H + i]); if (h) h[i] = a; z += P[3 * H + i] * a }
    return 1 / (1 + Math.exp(-z));
  }
  function train(n) {
    if (!pts.length) return;
    const g = new Float64Array(P.length), h = new Float64Array(H), lr = 0.04;
    for (let e = 0; e < n; e++) {
      g.fill(0);
      for (const [x, y, c] of pts) {
        const d = fwd(x, y, h) - c;
        g[4 * H] += d;
        for (let i = 0; i < H; i++) {
          g[3 * H + i] += d * h[i];
          const dp = d * P[3 * H + i] * (1 - h[i] * h[i]);
          g[2 * i] += dp * x; g[2 * i + 1] += dp * y; g[2 * H + i] += dp;
        }
      }
      t++;
      for (let k = 0; k < P.length; k++) {
        const gk = g[k] / pts.length;
        M[k] = 0.9 * M[k] + 0.1 * gk; V[k] = 0.999 * V[k] + 0.001 * gk * gk;
        P[k] -= lr * (M[k] / (1 - 0.9 ** t)) / (Math.sqrt(V[k] / (1 - 0.999 ** t)) + 1e-8);
      }
      epochs++;
    }
  }
  // blame: how hard backpropagation wants to change each road right now (the average gradient)
  function blame() {
    const g = new Float64Array(P.length), h = new Float64Array(H);
    let wrong = 0;
    for (const [x, y, c] of pts) {
      const o = fwd(x, y, h), d = o - c;
      if ((o > 0.5) !== !!c) wrong++;
      for (let i = 0; i < H; i++) {
        g[3 * H + i] += d * h[i];
        const dp = d * P[3 * H + i] * (1 - h[i] * h[i]);
        g[2 * i] += dp * x; g[2 * i + 1] += dp * y;
      }
    }
    const n = pts.length || 1;
    return { k: Array.from(g, v => Math.min(1, Math.sqrt(Math.abs(v / n) / 0.12))), wrong };
  }
  function score() { if (!pts.length) return 0.5; let ok = 0; for (const [x, y, c] of pts) ok += (fwd(x, y) > 0.5) === !!c; return ok / pts.length }

  /* ---------- data ---------- */
  function makeSet() {
    pts = [];
    const s = SETS.find(x => x.id === S.set);
    if (!s.f) return;
    while (pts.length < 70) {
      const x = Math.random() * 2 - 1, y = Math.random() * 2 - 1;
      if (!s.gap(x, y)) pts.push([x, y, s.f(x, y) ? 1 : 0]);
    }
  }

  /* ---------- drawing ---------- */
  const mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
  const rgb = c => `rgb(${c})`;
  const tone = v => v < 0 ? mix(CREAM, ORANGE, Math.min(1, -v)) : mix(CREAM, BLUE, Math.min(1, v)); // v in [-1,1]
  const cv = $('ct-plot'), cx = cv.getContext('2d');
  function drawPlot() {
    const W = cv.width, n = 40, s = W / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const o = fwd((i + 0.5) / n * 2 - 1, 1 - (j + 0.5) / n * 2);
      cx.fillStyle = rgb(mix(mix(ORANGE, BLUE, o), [255, 255, 255], 0.68));
      cx.fillRect(i * s, j * s, s + 1, s + 1);
    }
    for (const [x, y, c] of pts) {
      const px = (x + 1) / 2 * W, py = (1 - y) / 2 * W;
      cx.beginPath(); cx.arc(px, py, 7, 0, 7);
      cx.fillStyle = rgb(c ? BLUE : ORANGE); cx.fill(); cx.lineWidth = 2; cx.strokeStyle = '#fff'; cx.stroke();
      if (S.view === 'e' && (fwd(x, y) > 0.5) !== !!c) { cx.beginPath(); cx.arc(px, py, 15, 0, 7); cx.lineWidth = 4; cx.strokeStyle = '#dc2626'; cx.stroke() }
    }
    cx.beginPath(); cx.arc((probe[0] + 1) / 2 * W, (1 - probe[1]) / 2 * W, 13, 0, 7); cx.lineWidth = 2.5; cx.strokeStyle = '#111318'; cx.setLineDash([6, 4]); cx.stroke(); cx.setLineDash([]);
  }

  function drawCity() {
    const h = new Float64Array(H), o = fwd(probe[0], probe[1], h);
    const ins = [[46, 62, probe[0]], [46, 122, probe[1]]];
    const hid = Array.from({ length: H }, (_, i) => [180, H === 1 ? 92 : 30 + i * (124 / (H - 1)), h[i]]);
    const out = [312, 92], err = S.view === 'e', B = err ? blame() : null;
    const road = (a, b, w, k) => {
      const d = `M${a[0]} ${a[1]} C${(a[0] + b[0]) / 2} ${a[1]} ${(a[0] + b[0]) / 2} ${b[1]} ${b[0]} ${b[1]}`;
      if (err) {
        const e = B.k[k];
        return `<path class="road" d="${d}" stroke="${rgb(mix([22, 163, 74], [220, 38, 38], e))}" stroke-width="${(1.5 + 4 * e).toFixed(1)}" opacity="${(0.5 + 0.5 * e).toFixed(2)}"/>` +
          (e > 0.35 ? `<path class="flow back" d="${d}"/>` : '');
      }
      const wd = 1 + 4.5 * Math.min(1, Math.abs(w) / 2.5);
      return `<path class="road" d="${d}" stroke="${w >= 0 ? '#3b82f6' : '#f97316'}" stroke-width="${wd.toFixed(1)}" opacity="${(0.3 + 0.65 * Math.min(1, Math.abs(w) / 2)).toFixed(2)}"/>` +
        (Math.abs(w) > 0.6 ? `<path class="flow" d="${d}"/>` : '');
    };
    let s = '';
    const r = Math.min(11, 62 / H);
    hid.forEach((n, i) => { s += road([ins[0][0] + 13, ins[0][1]], [n[0] - r, n[1]], P[2 * i], 2 * i) + road([ins[1][0] + 13, ins[1][1]], [n[0] - r, n[1]], P[2 * i + 1], 2 * i + 1) + road([n[0] + r, n[1]], [out[0] - 22, out[1]], P[3 * H + i], 3 * H + i) });
    ins.forEach(([x, y, v], i) => { s += `<circle class="node" cx="${x}" cy="${y}" r="13" fill="${rgb(tone(v))}"/><text class="nl" x="${x}" y="${y + 4}" text-anchor="middle">${i ? 'y' : 'x'}</text>` });
    hid.forEach(([x, y, v]) => { s += `<circle class="node" cx="${x}" cy="${y}" r="${r}" fill="${rgb(tone(v))}"/>` });
    const [ofill, otext] = err ? [B.wrong ? [254, 202, 202] : [187, 247, 208], B.wrong ? B.wrong + ' ✗' : '✓'] : [mix(ORANGE, BLUE, o), Math.round(o * 100) + '%'];
    s += `<rect class="node" x="${out[0] - 22}" y="${out[1] - 15}" width="44" height="30" rx="8" fill="${rgb(ofill)}"/><text class="nl" x="${out[0]}" y="${out[1] + 4}" text-anchor="middle">${otext}</text>`;
    const lab = (x, t) => `<text class="ax" x="${x}" y="168" text-anchor="middle">${t}</text>`;
    s += lab(46, 'INPUT') + lab(180, `HIDDEN · ${H}`) + lab(312, err ? 'ERRORS' : 'OUTPUT');
    $('ct-svg').innerHTML = s;
    $('ct-svg').classList.toggle('training', running && !reduce);
  }
  function renderStats() {
    acc = score();
    $('ct-acc').textContent = Math.round(acc * 100) + '%';
    $('ct-ep').textContent = epochs.toLocaleString();
    let tip = 'Tap the map to add points';
    if (pts.length < 4) tip = 'Add orange and blue points';
    else if (!epochs && !running) tip = 'Press play to train';
    else if (acc >= 0.95 && epochs) tip = 'Converged';
    else if (running && epochs > 1500 && acc < 0.9) tip = 'Plateau: try more neurons';
    else if (running) tip = 'Training…';
    else if (epochs) tip = S.view === 'e' ? 'Red = largest gradients' : 'Paused';
    $('ct-tip').textContent = tip;
    if (acc >= 0.95 && epochs && pts.length >= 10) { done('learn'); if (S.set === 'xor') done('xor') }
  }
  function draw() { drawPlot(); drawCity(); renderStats() }

  /* ---------- loop ---------- */
  function loop() {
    if (!running) return;
    if ($('v-city').hidden) { setRun(false); return }
    train(8); frame++;
    if (frame % 2 === 0) draw();
    requestAnimationFrame(loop);
  }
  function setRun(on) {
    running = on && pts.length > 0;
    $('ct-go').innerHTML = running ? PAUSE : PLAY;
    $('ct-go').setAttribute('aria-label', running ? 'Pause training' : 'Start training');
    draw();
    if (running) requestAnimationFrame(loop);
  }

  /* ---------- controls ---------- */
  function renderSets() { $('ct-sets').innerHTML = SETS.map(s => `<button class="chip" data-set="${s.id}" aria-pressed="${s.id === S.set}">${s.name}</button>`).join('') }
  $('ct-sets').addEventListener('click', e => {
    const b = e.target.closest('[data-set]'); if (!b) return;
    S.set = b.dataset.set; save(); renderSets(); makeSet(); init(); setRun(false);
  });
  $('ct-n').addEventListener('input', e => { S.H = +e.target.value; $('ct-nv').textContent = S.H; save(); init(); draw() });
  $('ct-go').addEventListener('click', () => setRun(!running));
  function renderView() { $('ct-cap').textContent = S.view === 'e' ? 'Gradients' : 'Weights'; $('ct-vw').setAttribute('aria-pressed', S.view === 'w'); $('ct-ve').setAttribute('aria-pressed', S.view === 'e'); $('ct-key').innerHTML = S.view === 'e' ? '<i style="background:#16a34a"></i>low gradient <i style="background:#dc2626"></i>high' : '<i style="background:#3b82f6"></i>positive <i style="background:#f97316"></i>negative' }
  [['ct-vw', 'w'], ['ct-ve', 'e']].forEach(([id, v]) => $(id).addEventListener('click', () => { S.view = v; save(); renderView(); draw(); if (v === 'e') done('blame') }));
  renderView();
  $('ct-reset').addEventListener('click', () => { init(); draw() });
  $('ct-clear').addEventListener('click', () => { pts = []; setRun(false) });
  [0, 1].forEach(c => $('ct-c' + c).addEventListener('click', () => { color = c; $('ct-c0').setAttribute('aria-pressed', c === 0); $('ct-c1').setAttribute('aria-pressed', c === 1) }));
  cv.addEventListener('click', e => {
    const r = cv.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width * 2 - 1, y = 1 - (e.clientY - r.top) / r.height * 2;
    pts.push([x, y, color]); probe = [x, y]; draw();
  });

  $('ct-n').value = S.H; $('ct-nv').textContent = S.H;
  renderSets(); makeSet(); init(); setRun(false);
})();

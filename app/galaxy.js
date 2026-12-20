/* Embedding Galaxy: all-MiniLM-L6-v2 turns words into 384 numbers; nearby stars mean similar things. */
(() => {
  const { $, esc, api, done, save } = SV;
  const GROUPS = [
    { c: '#fbbf24', w: ['cat', 'dog', 'lion', 'puppy', 'kitten'] },
    { c: '#fb923c', w: ['pizza', 'apple', 'bread', 'cheese', 'banana'] },
    { c: '#60a5fa', w: ['train', 'car', 'bus', 'bicycle', 'airplane'] },
    { c: '#cbd5e1', w: ['star', 'moon', 'planet', 'sun', 'rocket'] },
    { c: '#f472b6', w: ['happy', 'sad', 'angry', 'joyful'] },
    { c: '#34d399', w: ['computer', 'robot', 'phone', 'internet'] },
    { c: '#a78bfa', w: ['king', 'queen', 'man', 'woman', 'prince', 'princess', 'boy', 'girl'] }
  ];
  const PRESETS = [['king', 'man', 'woman'], ['prince', 'boy', 'girl'], ['puppy', 'dog', 'cat']];
  const SEED = GROUPS.flatMap(g => g.w);
  const colorOf = {}; GROUPS.forEach(g => g.w.forEach(w => colorOf[w] = g.c));
  const S = SV.state.galaxy = Object.assign({ words: [] }, SV.state.galaxy || {});
  let D = null, sel = -1, started = false, busy = false, M = null, fresh = false;
  const words = () => SEED.concat(S.words);

  // twinkling background dots, fixed so they don't jump on redraw
  let seed = 7; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const DUST = Array.from({ length: 46 }, () => [r(), r(), 0.6 + r() * 1.1, (r() * 3).toFixed(2)]);

  async function load() {
    if (busy) return; busy = true;
    try { D = await api('/api/embed', { words: words() }); $('gx-tip').textContent = 'Cosine similarity' }
    catch (e) { $('gx-tip').textContent = "Can't reach the model server" }
    finally { busy = false; draw(); detail() }
  }

  function nearest(i, k) {
    return D.sims[i].map((s, j) => [s, j]).filter(([, j]) => j !== i).sort((a, b) => b[0] - a[0]).slice(0, k);
  }
  function starColor(i) {
    const w = words()[i];
    if (colorOf[w]) return colorOf[w];
    const best = D.sims[i].map((s, j) => [s, j]).filter(([, j]) => j < SEED.length).sort((a, b) => b[0] - a[0])[0];
    return colorOf[SEED[best[1]]];
  }

  function draw() {
    const svg = $('gx-svg'), W = svg.clientWidth, H = svg.clientHeight;
    if (!W) return;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    let s = DUST.map(([x, y, rr, d]) => `<circle cx="${(x * W).toFixed(1)}" cy="${(y * H).toFixed(1)}" r="${rr.toFixed(2)}" fill="#cbd5e1" opacity=".18" style="animation-delay:${d}s"/>`).join('');
    if (!D) { svg.innerHTML = s + `<text x="${W / 2}" y="${H / 2}" text-anchor="middle">Lighting up the stars…</text>`; return }
    // stretch each axis to the seed words' spread, so the map fills the sky and stays put when words are added
    // and spread by rank as well as distance, so one far-off group doesn't squeeze the rest into a corner
    const seedPts = D.points.slice(0, SEED.length);
    const sorted = [0, 1].map(k => seedPts.map(p => p[k]).sort((a, b) => a - b));
    const rank = (v, k) => {
      const s = sorted[k], n = s.length - 1;
      if (v <= s[0]) return 0; if (v >= s[n]) return 1;
      let i = 0; while (s[i + 1] < v) i++;
      return (i + (v - s[i]) / (s[i + 1] - s[i] || 1)) / n;
    };
    const lin = (v, k) => (v - sorted[k][0]) / (sorted[k][sorted[k].length - 1] - sorted[k][0] || 1);
    const padX = 46, padY = 34, f = (v, k) => Math.max(-0.04, Math.min(1.04, 0.3 * lin(v, k) + 0.7 * rank(v, k)));
    const map = ([x, y]) => [padX + f(x, 0) * (W - 2 * padX), padY + (1 - f(y, 1)) * (H - 2 * padY)];
    const P = D.points.map(map);
    // place labels greedily so they don't sit on top of each other
    const boxes = [], lab = words().map((w, i) => {
      const [x, y] = P[i], wd = w.length * 7 + 4, right = x < W - 80;
      const x0 = right ? x + 9 : x - 9 - wd;
      for (const dy of [0, -13, 13, -26, 26, -39, 39]) {
        const b = [x0, y + dy - 9, x0 + wd, y + dy + 5];
        if (!boxes.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])) { boxes.push(b); return [right, y + dy] }
      }
      return [right, y];
    });
    // constellations: link each seed word to its closest word in the same group
    GROUPS.forEach(g => g.w.forEach(w => {
      const i = SEED.indexOf(w);
      const j = g.w.filter(o => o !== w).map(o => SEED.indexOf(o)).sort((a, b) => D.sims[i][b] - D.sims[i][a])[0];
      s += `<line x1="${P[i][0]}" y1="${P[i][1]}" x2="${P[j][0]}" y2="${P[j][1]}" stroke="${g.c}" stroke-opacity=".28" stroke-width="1.5"/>`;
    }));
    if (sel >= 0) nearest(sel, 3).forEach(([, j]) => {
      s += `<line x1="${P[sel][0]}" y1="${P[sel][1]}" x2="${P[j][0]}" y2="${P[j][1]}" stroke="#fbbf24" stroke-width="1.5" stroke-dasharray="4 4"/>`;
    });
    // word math, drawn as the classic parallelogram: the b → c direction, then the same step from a
    let bestI = -1;
    if (M) {
      const ix = w => words().indexOf(w), [ia, ib, ic] = M.q.map(ix);
      bestI = ix(M.best[0].w);
      const seg = (p, q, label, delay, cls) => {
        const len = Math.hypot(q[0] - p[0], q[1] - p[1]).toFixed(1);
        const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, right = mx + 12 + label.length * 7.6 < W;
        return `<line marker-end="url(#gx-arr)" class="mline ${cls}${fresh ? ' anim' : ''}" x1="${p[0]}" y1="${p[1]}" x2="${q[0]}" y2="${q[1]}" style="--l:${len};animation-delay:${delay}s"/>` +
          `<text class="mlab${fresh ? ' anim' : ''}" x="${right ? mx + 8 : mx - 8}" y="${my + 4}" text-anchor="${right ? 'start' : 'end'}" style="animation-delay:${delay + 0.4}s">${esc(label)}</text>`;
      };
      s += `<defs><marker id="gx-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#fbbf24"/></marker></defs>`;
      if (ib >= 0 && ic >= 0) s += seg(P[ib], P[ic], `1  ${M.q[1]} → ${M.q[2]}`, 0, 'dir');
      if (ia >= 0 && bestI >= 0) s += seg(P[ia], P[bestI], '2  same step', 1.0, '') +
        `<circle class="mring${fresh ? ' anim' : ''}" cx="${P[bestI][0]}" cy="${P[bestI][1]}" r="13"/>`;
      fresh = false;
    }
    const hot = M ? new Set([...M.q, M.best[0].w]) : null;
    words().forEach((w, i) => {
      const [x, y] = P[i], own = i >= SEED.length, c = starColor(i), rr = own ? 5 : 3.8;
      s += `<g class="star${i === sel || i === bestI ? ' sel' : ''}${hot && !hot.has(w) ? ' dim' : ''}" data-i="${i}"><circle cx="${x}" cy="${y}" r="18" fill="transparent"/>` +
        `<circle cx="${x}" cy="${y}" r="${rr + 5}" fill="${c}" opacity="${i === sel ? .35 : .1}"/>` +
        `<circle cx="${x}" cy="${y}" r="${rr}" fill="${c}"${own ? ' stroke="#fff" stroke-width="2"' : ''}/>` +
        `<text x="${lab[i][0] ? x + 9 : x - 9}" y="${lab[i][1] + 4}" text-anchor="${lab[i][0] ? 'start' : 'end'}">${esc(w)}</text></g>`;
    });
    svg.innerHTML = s;
  }

  function detail() {
    if (!D || sel < 0) {
      $('gx-h').textContent = 'Nearest neighbours';
      $('gx-near').innerHTML = ''; $('gx-code').innerHTML = '';
      $('gx-cap').textContent = 'Tap a point · each word is 384 numbers';
      return;
    }
    const w = words()[sel];
    $('gx-h').textContent = `Nearest to “${w}”`;
    const near = nearest(sel, 4);
    $('gx-near').innerHTML = near.map(([s, j]) => `<li><span class="tk">${esc(words()[j])}</span><span class="mt"><i style="width:${Math.max(2, s * 100).toFixed(1)}%"></i></span><b>${s.toFixed(2)}</b></li>`).join('');
    $('gx-code').innerHTML = D.vec[sel].map(v => {
      const k = Math.min(1, Math.abs(v) * 7);
      return `<i style="background:${v < 0 ? `rgba(255,132,86,${(0.15 + k * 0.85).toFixed(2)})` : `rgba(61,143,240,${(0.15 + k * 0.85).toFixed(2)})`}"></i>`;
    }).join('');
    $('gx-cap').textContent = `First 32 of 384 dimensions`;
  }

  $('gx-svg').addEventListener('click', e => {
    const g = e.target.closest('.star'); if (!g) return;
    sel = +g.dataset.i; M = null; $('gx-mres').innerHTML = ''; draw(); detail(); done('near');
  });
  $('gx-form').addEventListener('submit', async e => {
    e.preventDefault();
    const w = $('gx-word').value.trim().toLowerCase();
    if (!w) return;
    $('gx-word').value = '';
    if (!words().includes(w)) { S.words.push(w); if (S.words.length > 30) S.words.shift(); save() }
    await load();
    sel = words().indexOf(w); draw(); detail(); done('star');
  });
  $('gx-reset').addEventListener('click', () => { S.words = []; sel = -1; M = null; $('gx-mres').innerHTML = ''; save(); load() });

  /* ---------- word math ---------- */
  const q = () => ['gx-a', 'gx-b', 'gx-c'].map(i => $(i).value.trim().toLowerCase());
  $('gx-presets').innerHTML = PRESETS.map((p, i) => `<button type="button" class="chip s" data-m="${i}">${esc(p[0])} − ${esc(p[1])} + ${esc(p[2])}</button>`).join('');
  $('gx-presets').addEventListener('click', e => {
    const b = e.target.closest('[data-m]'); if (!b) return;
    PRESETS[+b.dataset.m].forEach((w, i) => $(['gx-a', 'gx-b', 'gx-c'][i]).value = w);
    $('gx-mform').requestSubmit();
  });
  $('gx-mform').addEventListener('submit', async e => {
    e.preventDefault();
    const [a, b, c] = q();
    if (!a || !b || !c) { $('gx-mres').textContent = 'Fill in all three words'; return }
    $('gx-mres').textContent = 'Computing…';
    try {
      const add = [a, b, c].filter(w => !words().includes(w));
      if (add.length) { S.words.push(...add); while (S.words.length > 30) S.words.shift(); save(); await load() }
      else if (!D) await load();
      const r = await api('/api/analogy', { a, b, c, words: words() });
      M = Object.assign(r, { q: [a, b, c] }); fresh = !SV.reduce; sel = -1;
      const [top, ...rest] = r.best;
      $('gx-mres').innerHTML = `<b>≈ ${esc(top.w)}</b>cosine ${top.sim.toFixed(2)}` + (rest.length ? `<span class="also">Next: ${rest.map(x => `${esc(x.w)} ${x.sim.toFixed(2)}`).join(' · ')}</span>` : '');
      draw(); detail();
      $('gx-scene').scrollIntoView({ behavior: SV.reduce ? 'auto' : 'smooth', block: 'start' });
      if (a === 'king' && b === 'man' && c === 'woman') done('math');
    } catch (err) { $('gx-mres').textContent = "Can't reach the model server" }
  });
  const ro = new ResizeObserver(draw); ro.observe($('gx-svg'));
  SV.on('galaxy', () => { if (!started) { started = true; load() } else draw() });
})();

/* Token Train: SmolLM2-360M picks the next token. */
(() => {
  const { $, esc, wait, reduce, api, done, toast, save } = SV;
  const DEF = { text: 'Once upon a time, there was a little train', temp: 0.8, ctx: 16, preds: 0 };
  const S = SV.state.train = Object.assign({}, DEF, SV.state.train || {});
  let info = null, cur = null, busy = false, seq = 0, deb, started = false;
  const show = t => t === '\n' ? '↵' : t.replace(/\n/g, '↵').replace(/^ /, '·') || '∅';


  const step = () => api('/api/step', { text: S.text, ctx: S.ctx, temp: S.temp });
  async function refresh(anim) {
    const my = ++seq;
    try {
      const d = await step();
      if (my !== seq) return;
      cur = d; renderTrain(anim); renderBoard();
    } catch (e) {
      if (my !== seq) return;
      $('tr-tip').textContent = "Can't reach the model server";
      $('tr-minfo').textContent = 'Offline';
    }
  }

  function pieces(toks) { let run = 0, mx = 0; for (const x of toks) { if (/^ [A-Za-z]+$/.test(x.t)) run = 1; else if (/^[A-Za-z]+$/.test(x.t)) run = run ? run + 1 : 1; else run = 0; if (run > mx) mx = run } return mx }
  function renderTrain(anim) {
    const toks = cur.tokens, cut = Math.max(0, toks.length - S.ctx);
    let h = '';
    toks.forEach((x, i) => {
      if (i === cut && cut > 0) h += '<div class="edge"></div>';
      h += `<div class="car c${i % 3}${i < cut ? ' gone' : ''}${anim && i === toks.length - 1 ? ' new' : ''}"><div class="box"><span class="t">${esc(show(x.t))}</span><span class="id">${x.id}</span></div></div>`;
    });
    h += `<div class="car" id="eng"><div class="box"><b><i></i>${esc(info ? info.model.replace(/-\d+M.*$/, '') : 'Model')}</b><small>${info ? Math.round(info.params / 1e6) + 'M params' : '…'}</small></div></div>`;
    $('tr-train').innerHTML = h;
    $('tr-track').scrollLeft = $('tr-track').scrollWidth;
    $('tr-ntok').textContent = `${toks.length} token${toks.length === 1 ? '' : 's'}${cut ? ` · ${cut} forgotten` : ''}`;
    if (cut > 0) done('forget');
    if (pieces(toks) >= 3) done('split');
  }
  function tip() {
    if (S.temp <= 0.3) return 'Low temperature: near-greedy';
    if (S.temp >= 1.5) return 'High temperature: more random';
    const cut = cur ? Math.max(0, cur.tokens.length - S.ctx) : 0;
    if (cut) return `${cut} token${cut > 1 ? 's' : ''} outside context`;
    return info ? `Vocabulary ${info.vocab.toLocaleString()}` : '';
  }
  function renderBoard() {
    const rows = cur.top.map(x => ({ ...x, label: show(x.t) })).concat([{ other: 1, label: 'Other', p: cur.tail }]);
    const mx = Math.max(...rows.map(x => x.p)), pc = p => p < 0.01 ? '<1' : Math.round(p * 100);
    $('tr-board').innerHTML = rows.map(x => `<li class="${x.other ? 'other' : ''}"><span class="tk">${esc(x.label)}</span><span class="mt"><i style="width:${(x.p / mx * 100).toFixed(1)}%"></i></span><b>${pc(x.p)}%</b></li>`).join('');
    $('tr-tip').textContent = tip();
  }

  async function predict() {
    seq++;
    const d = await step(); cur = d; renderBoard();
    const rows = [...$('tr-board').children];
    let idx = d.top.findIndex(x => x.id === d.pick.id);
    const other = idx < 0; if (other) idx = rows.length - 1;
    if (!reduce) {
      const total = rows.length * 2 + idx;
      for (let k = 0; k <= total; k++) { rows.forEach(x => x.classList.remove('hit')); rows[k % rows.length].classList.add('hit'); await wait(26 + ((k / total) ** 3) * 240) }
      rows.forEach(x => x.classList.remove('hit'));
    }
    rows[idx].classList.add('win');
    if (other) rows[idx].querySelector('.tk').textContent = show(d.pick.t);
    if (d.end) { toast('The model chose to end the story'); await wait(800); return }
    if (!reduce) { $('tr-scene').classList.add('moving'); await wait(380) }
    S.text = d.next_text; S.preds++; $('tr-say').value = S.text;
    if (S.temp <= 0.3) done('cold'); if (S.temp >= 1.5) done('hot'); if (S.preds >= 3) done('three');
    save();
    await refresh(true);
    if (!reduce) await wait(500);
    $('tr-scene').classList.remove('moving');
  }
  async function run(n) {
    if (busy) return; busy = true; ['tr-go', 'tr-x5', 'tr-reset'].forEach(i => $(i).disabled = true);
    try { for (let i = 0; i < n; i++) await predict() } catch (e) { $('tr-tip').textContent = "Can't reach the model server" }
    finally { busy = false; $('tr-scene').classList.remove('moving'); ['tr-go', 'tr-x5', 'tr-reset'].forEach(i => $(i).disabled = false) }
  }

  const later = () => { clearTimeout(deb); deb = setTimeout(() => refresh(false), 140) };
  $('tr-say').addEventListener('input', e => { S.text = e.target.value; save(); later() });
  $('tr-temp').addEventListener('input', e => { S.temp = +e.target.value; $('tr-tempv').textContent = S.temp.toFixed(1); save(); later() });
  $('tr-ctx').addEventListener('input', e => { S.ctx = +e.target.value; $('tr-ctxv').textContent = S.ctx; save(); if (cur) renderTrain(false); later() });
  $('tr-go').addEventListener('click', () => run(1));
  $('tr-x5').addEventListener('click', () => run(5));
  $('tr-reset').addEventListener('click', () => { if (busy) return; S.text = DEF.text; S.preds = 0; sync(); save(); refresh(false) });

  function sync() { $('tr-say').value = S.text; $('tr-temp').value = S.temp; $('tr-ctx').value = S.ctx; $('tr-tempv').textContent = S.temp.toFixed(1); $('tr-ctxv').textContent = S.ctx }
  sync();
  SV.on('train', () => {
    if (started) return; started = true;
    api('/api/info').then(d => { info = d; $('tr-minfo').textContent = `${d.model} · ${Math.round(d.params / 1e6)}M`; if (cur) { $('tr-tip').textContent = tip(); renderTrain(false) } })
      .catch(() => { $('tr-minfo').textContent = 'Offline' });
    refresh(false);
  });
})();

/* Prompt Forge: build a prompt from parts and see SmolLM2-360M-Instruct answer it. */
(() => {
  const { $, esc, api, done, save } = SV;
  const TASKS = [
    { id: 'explain', name: 'Explain', task: 'Explain why the sky is blue.', parts: {
      role: 'You are a friendly science teacher.', aud: 'Explain it to an 8-year-old.', fmt: 'Answer in 3 short bullet points.',
      len: 'Use fewer than 60 words.', ex: "Use a playful comparison, like: 'Sunlight is a box of crayons.'" } },
    { id: 'story', name: 'Story', task: 'Write the opening of a story about a lost robot.', parts: {
      role: "You are an award-winning children's author.", aud: 'The readers are 6 to 9 years old.', fmt: 'Write exactly 3 sentences.',
      len: 'Keep it under 60 words.', ex: "Start in this style: 'Beep had never seen rain before.'" } },
    { id: 'invite', name: 'Invite', task: 'Write a message inviting a friend to a picnic.', parts: {
      role: 'You are a cheerful friend who loves the outdoors.', aud: 'Your friend is busy and reads on a phone.', fmt: 'Start with a one-line subject, then the message.',
      len: 'Keep the message under 50 words.', ex: "Match this tone: 'Sun's out, snacks packed, you in?'" } }
  ];
  const PARTS = [{ k: 'role', name: 'Role' }, { k: 'aud', name: 'Audience' }, { k: 'fmt', name: 'Format' }, { k: 'len', name: 'Length' }, { k: 'ex', name: 'Example' }];
  const S = SV.state.forge = Object.assign({ task: 'explain', text: TASKS[0].task, on: {}, res: {}, view: 'forged' }, SV.state.forge || {});
  let busy = false;

  const T = () => TASKS.find(t => t.id === S.task);
  const count = () => PARTS.filter(p => S.on[p.k]).length;
  function build() {
    const p = T().parts, on = S.on;
    const user = [S.text.trim(), ...['aud', 'fmt', 'len', 'ex'].filter(k => on[k]).map(k => p[k])].join(' ');
    return { system: on.role ? p.role : '', prompt: user };
  }

  /* ---------- scene ---------- */
  const COL = { task: '#64748b', role: '#8b5cf6', aud: '#3b82f6', fmt: '#f59e0b', len: '#10b981', ex: '#f43f5e' };
  function drawScene() {
    const n = count(), rows = [{ k: 'task', name: 'TASK' }].concat(PARTS.map(p => ({ k: p.k, name: p.name.toUpperCase() })));
    const y0 = 14, rh = 18, gap = 4, x0 = 14, w = 150, mx = 198, my = 52, mw = 92, mh = 44;
    let s = '';
    rows.forEach((r, i) => {
      const y = y0 + i * (rh + gap), on = r.k === 'task' || S.on[r.k], c = COL[r.k];
      const sys = r.k === 'role';
      s += on ? `<rect x="${x0}" y="${y}" width="${w}" height="${rh}" rx="5" fill="${c}" fill-opacity=".16" stroke="${c}" stroke-opacity=".7"/>` +
        `<rect x="${x0}" y="${y}" width="3" height="${rh}" rx="1.5" fill="${c}"/><text class="rl" x="${x0 + 11}" y="${y + 12.5}" fill="${c}">${r.name}</text>` +
        `<text class="rl" x="${x0 + w - 8}" y="${y + 12.5}" text-anchor="end" fill="${c}" opacity=".75">${sys ? 'SYSTEM' : 'USER'}</text>`
        : `<rect class="off" x="${x0}" y="${y}" width="${w}" height="${rh}" rx="5"/><text class="rl offt" x="${x0 + 11}" y="${y + 12.5}">${r.name}</text>`;
      if (on) s += `<path class="wire" d="M${x0 + w} ${y + rh / 2} C${x0 + w + 26} ${y + rh / 2} ${mx - 26} ${my + mh / 2} ${mx} ${my + mh / 2}"/>`;
    });
    s += `<rect class="mdl" x="${mx}" y="${my}" width="${mw}" height="${mh}" rx="9"/>` +
      `<circle class="pulse" cx="${mx + 11}" cy="${my + 14}" r="3" fill="#16a34a"/><text class="mdlt" x="${mx + 19}" y="${my + 18}">SmolLM2</text>` +
      `<text class="mdls" x="${mx + 11}" y="${my + 33}">360M-Instruct</text>`;
    const ox = mx + mw + 14;
    s += `<path class="wire" d="M${mx + mw} ${my + mh / 2} H${ox - 4}"/>`;
    [38, 30, 42, 24, 34].forEach((lw, i) => { s += `<rect class="outl" x="${ox}" y="${my - 8 + i * 13}" width="${lw}" height="6" rx="3"/>` });
    s += `<text class="mt" x="${mx}" y="${y0 + 5 * (rh + gap) + 12.5}">SPECIFICITY</text>`;
    PARTS.forEach((p, i) => { s += `<rect class="seg${i < n ? 1 : 0}" x="${mx + i * 15}" y="${y0 + 5 * (rh + gap) + 17}" width="12" height="4" rx="2"/>` });
    $('fg-svg').innerHTML = s;
  }

  /* ---------- UI ---------- */
  function render() {
    $('fg-tasks').innerHTML = TASKS.map(t => `<button class="chip" data-t="${t.id}" aria-pressed="${t.id === S.task}">${t.name}</button>`).join('');
    $('fg-parts').innerHTML = PARTS.map(p => `<button class="chip" data-p="${p.k}" aria-pressed="${!!S.on[p.k]}">${p.name}</button>`).join('');
    const p = T().parts, on = S.on;
    let h = on.role ? `<small>System</small><span class="p pc-role">${esc(p.role)}</span><small>You</small>` : '';
    h += esc(S.text.trim());
    for (const k of ['aud', 'fmt', 'len', 'ex']) if (on[k]) h += ` <span class="p pc-${k}">${esc(p[k])}</span>`;
    $('fg-prompt').innerHTML = h;
    drawScene(); renderOut();
  }
  function renderOut() {
    const r = S.res[S.view];
    $('fg-sf').setAttribute('aria-pressed', S.view === 'forged'); $('fg-sp').setAttribute('aria-pressed', S.view === 'plain');
    const o = $('fg-out');
    if (busy === S.view) { o.className = 'wait'; o.textContent = 'Generating…'; $('fg-meta').textContent = ''; return }
    if (!r) { o.className = 'wait'; o.textContent = S.view === 'forged' ? 'Run the prompt to generate an answer.' : 'Run Plain to send only the task.'; $('fg-meta').textContent = ''; return }
    o.className = ''; o.textContent = r.text;
    $('fg-meta').textContent = `${r.parts} component${r.parts === 1 ? '' : 's'} · ${(r.ms / 1000).toFixed(1)}s`;
  }

  async function ask(kind) {
    if (busy) return;
    const b = kind === 'plain' ? { system: '', prompt: S.text.trim() } : build();
    if (!b.prompt) return;
    busy = kind; S.view = kind; renderOut();
    $('fg-out').closest('.card').scrollIntoView({ behavior: SV.reduce ? 'auto' : 'smooth', block: 'end' });
    ['fg-go', 'fg-plain'].forEach(i => $(i).disabled = true);
    $('fg-scene').classList.add('striking');
    try {
      const d = await api('/api/forge', b);
      S.res[kind] = { text: d.output, ms: d.ms, parts: kind === 'plain' ? 0 : count(), task: S.text.trim() };
      if (kind === 'forged' && count() >= 3) done('forge3');
      if (S.res.forged && S.res.plain && S.res.forged.task === S.res.plain.task && S.res.forged.parts > 0) done('compare');
      save();
    } catch (e) { S.res[kind] = { text: "Can't reach the model server.", ms: 0, parts: 0 } }
    finally { busy = false; $('fg-scene').classList.remove('striking'); ['fg-go', 'fg-plain'].forEach(i => $(i).disabled = false); renderOut() }
  }

  $('fg-tasks').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (!b || busy) return; S.task = b.dataset.t; S.text = T().task; $('fg-task').value = S.text; S.res = {}; save(); render() });
  $('fg-parts').addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (!b) return; S.on[b.dataset.p] = !S.on[b.dataset.p]; save(); render() });
  $('fg-task').addEventListener('input', e => { S.text = e.target.value; save(); render() });
  $('fg-go').addEventListener('click', () => ask('forged'));
  $('fg-plain').addEventListener('click', () => ask('plain'));
  $('fg-reset').addEventListener('click', () => { S.on = {}; save(); render() });
  $('fg-sf').addEventListener('click', () => { S.view = 'forged'; renderOut() });
  $('fg-sp').addEventListener('click', () => { S.view = 'plain'; renderOut() });

  $('fg-task').value = S.text;
  render();
})();

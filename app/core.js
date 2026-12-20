/* SkillVerse shell: tabs, XP, challenges, toasts, saved state, server calls. */
(() => {
  const $ = i => document.getElementById(i);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const WORLDS = [
    { id: 'train', name: 'Token Train', tab: 'Tokens', sub: 'Next-token prediction' },
    { id: 'city', name: 'Neuron City', tab: 'Networks', sub: 'Neural networks' },
    { id: 'forge', name: 'Prompt Forge', tab: 'Prompts', sub: 'Prompt engineering' },
    { id: 'galaxy', name: 'Embedding Galaxy', tab: 'Embeddings', sub: 'Vector embeddings' },
    { id: 'map', name: 'Progress', tab: 'Progress', sub: 'SkillVerse' }
  ];
  /* What each world is, in the app's own words: only what it really does. */
  const ABOUT = {
    train: {
      pitch: 'How language models read and write. Text is split into tokens, and at each step the model predicts a probability for every possible next token.',
      skills: ['Tokenization', 'Next-token prediction', 'Temperature', 'Context windows'],
      how: ['Type a sentence and see how it splits into tokens, each with its vocabulary ID.',
        'Press play. The model scores all 49,152 tokens; one is sampled from the top of the distribution.',
        'Raise Temperature for more varied output, lower it for predictable output. Shrink Memory to limit the context window.'],
      watch: 'The “Other” row. At high temperature, probability shifts into the long tail of rare tokens.',
      engine: 'SmolLM2-360M, an open model from Hugging Face with 362 million parameters, running locally.'
    },
    city: {
      pitch: 'A small neural network trained live. Each neuron is a node, each weight is a connection, and you can watch training reshape them.',
      skills: ['Neural networks', 'Weights', 'Activations', 'Backpropagation'],
      how: ['Choose a dataset, or select Draw your own and tap the decision map to place orange and blue points.',
        'Press play. Each training step, backpropagation adjusts every weight to reduce the loss.',
        'Change the number of hidden neurons. Too few, and the network cannot fit non-linear data like Cross.'],
      watch: 'The connections. In Weights view, blue pushes toward blue, orange toward orange, and thicker means stronger. In Errors view, red connections carry the most gradient, which flows backwards until they turn green. Misclassified points get a red ring.',
      engine: 'A real neural network with 2 inputs, 1 to 8 neurons and 1 answer, trained live in the app.'
    },
    forge: {
      pitch: 'Build a prompt from components and compare the result with the bare task, side by side.',
      skills: ['Prompt engineering', 'System prompts', 'Few-shot examples', 'Formats and constraints'],
      how: ['Pick a task, or write your own.',
        'Add parts. Role becomes a system prompt; Audience, Format, Length and Example shape your request.',
        'Run the prompt, then run Plain, and switch between the two answers to compare them.'],
      watch: 'The diagram shows which components reach the model. The specificity meter counts components, not answer quality, so judge the answers yourself.',
      engine: 'SmolLM2-360M-Instruct, a chat-tuned open model. It’s small, so it won’t always follow every instruction.'
    },
    galaxy: {
      pitch: 'Meaning as geometry. Every word becomes a 384-dimensional vector; similar meanings sit close together.',
      skills: ['Embeddings', 'Semantic similarity', 'Vector search'],
      how: ['Tap a point to see its nearest neighbours by cosine similarity, the core of vector search.',
        'Vector arithmetic: try king − man + woman. One arrow shows the man → woman offset; the second applies it to king.',
        'Add your own word to see where it lands. The strip shows the first 32 of its 384 values.'],
      watch: 'The two arrows. Man → woman is a direction in the space; applying it to king lands nearest queen. The arithmetic uses all 384 dimensions, so in this 2D projection the arrows are only roughly parallel.',
      engine: 'all-MiniLM-L6-v2, an open embedding model. The 2D map is an approximate projection; similarity scores are exact.'
    }
  };
  const SOON = [
    { name: 'Data Garden', pitch: 'Train a model by growing plants. Clean data grows healthy plants; biased or noisy data grows weeds that spread into the predictions.', skills: ['Data cleaning', 'Bias', 'Overfitting', 'Train/test splits'] },
    { name: 'Agent Arena', pitch: 'Build an AI agent from blocks: tools, memory, a planner and a goal. Then watch it try a quest, stumble and recover.', skills: ['AI agents', 'Tool use', 'RAG', 'Planning loops'] },
    { name: 'Pixel Dreams', pitch: 'See how image generators work: pure static slowly denoises into a picture, step by step.', skills: ['Diffusion models', 'Latent space', 'Embeddings'] }
  ];
  const skillTags = a => `<span class="tags">${a.map(k => `<span class="tag">${esc(k)}</span>`).join('')}</span>`;

  /* ---------- about sheet ---------- */
  let lastFocus = null;
  function openAbout(id) {
    const a = ABOUT[id], w = WORLDS.find(x => x.id === id);
    if (!a) return;
    $('ab-icon').className = 'wicon w-' + id; $('ab-icon').innerHTML = ICONS[id];
    $('ab-name').textContent = w.name;
    $('ab-pitch').textContent = a.pitch;
    $('ab-skills').innerHTML = skillTags(a.skills);
    $('ab-how').innerHTML = a.how.map(h => `<li>${esc(h)}</li>`).join('');
    $('ab-watch').textContent = a.watch;
    $('ab-engine').textContent = a.engine;
    lastFocus = document.activeElement;
    $('about').hidden = false;
    requestAnimationFrame(() => $('about').classList.add('open'));
    $('ab-go').focus({ preventScroll: true });
    document.querySelector('#about .sheet').scrollTop = 0;
    state.seen = state.seen || {}; state.seen[id] = 1; save();
  }
  function closeAbout() {
    $('about').classList.remove('open');
    setTimeout(() => { $('about').hidden = true }, reduce ? 0 : 250);
    if (lastFocus) lastFocus.focus();
  }

  const CH = [
    { w: 'train', k: 'split', t: 'Find a word that splits into 3+ tokens' },
    { w: 'train', k: 'three', t: 'Generate 3 tokens' },
    { w: 'train', k: 'cold', t: 'Sample at temperature 0.3 or lower' },
    { w: 'train', k: 'hot', t: 'Sample at temperature 1.5 or higher' },
    { w: 'train', k: 'forget', t: 'Push a token out of the context window' },
    { w: 'city', k: 'learn', t: 'Train to 95% accuracy' },
    { w: 'city', k: 'xor', t: 'Fit the non-linear Cross dataset' },
    { w: 'city', k: 'blame', t: 'Inspect the gradients in Errors view' },
    { w: 'forge', k: 'forge3', t: 'Run a prompt with 3+ components' },
    { w: 'forge', k: 'compare', t: 'Compare a plain and a built prompt' },
    { w: 'galaxy', k: 'star', t: 'Embed a word of your own' },
    { w: 'galaxy', k: 'near', t: 'Find a word’s nearest neighbours' },
    { w: 'galaxy', k: 'math', t: 'Compute king − man + woman' }
  ];
  const MAX = CH.length * 20;
  const RANKS = [[0, 'Getting started'], [60, 'Foundations'], [130, 'Intermediate'], [200, 'Advanced'], [MAX, 'All exercises complete']];

  let state = { done: {} };
  try {
    const v = JSON.parse(localStorage.getItem('sv') || 'null');
    if (v && typeof v === 'object') state = Object.assign(state, v);
    else { // carry over progress from the single-world version
      const old = JSON.parse(localStorage.getItem('tt-app') || 'null');
      if (old) state = { done: old.done || {}, train: { text: old.text, temp: old.temp, ctx: old.ctx, preds: old.preds } };
    }
  } catch (e) {}
  const save = () => { try { localStorage.setItem('sv', JSON.stringify(state)) } catch (e) {} };

  let tt;
  function toast(m) { const t = $('toast'); t.textContent = m; t.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), 2200) }

  function xp() { return Object.keys(state.done).filter(k => CH.some(c => c.k === k)).length * 20 }
  function renderXP() {
    const v = xp(), pct = v / MAX * 100;
    $('xpn').textContent = `${v / 20}/${CH.length}`;
    $('ring').style.setProperty('--v', pct);
  }
  function done(k) {
    if (state.done[k]) return;
    state.done[k] = 1; save(); renderXP();
    toast((CH.find(c => c.k === k) || { t: 'Exercise complete' }).t);
    if (current === 'map') renderMap();
  }

  async function api(path, body) {
    const r = await fetch(path, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  }

  /* ---------- map ---------- */
  function renderMap() {
    const v = xp();
    $('rank').textContent = RANKS.filter(r => v >= r[0]).pop()[1];
    $('xpline').textContent = `${v / 20} of ${CH.length} exercises · ${Math.round(v / MAX * 100)}%`;
    $('ring2').style.setProperty('--v', v / MAX * 100);
    $('worlds').innerHTML = WORLDS.filter(w => w.id !== 'map').map(w => {
      const cs = CH.filter(c => c.w === w.id), n = cs.filter(c => state.done[c.k]).length;
      return `<button class="card world w-${w.id}" data-go="${w.id}"><span class="wicon">${ICONS[w.id]}</span><span class="wtx"><b>${w.name}</b><span class="wn">${esc(w.sub)} · ${n}/${cs.length} exercises</span>
        <span class="wp">${esc(ABOUT[w.id].pitch)}</span>${skillTags(ABOUT[w.id].skills)}
        ${cs.map(c => `<span class="ch${state.done[c.k] ? ' ok' : ''}"><i></i>${esc(c.t)}</span>`).join('')}</span></button>`;
    }).join('') + `<div class="lbl">Upcoming modules</div>` + SOON.map(x => `<div class="card world soon"><span class="wicon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg></span><span class="wtx"><b>${esc(x.name)}</b><span class="wp">${esc(x.pitch)}</span>${skillTags(x.skills)}</span></div>`).join('');
  }

  /* ---------- tabs ---------- */
  const hooks = {};
  let current = null;
  function show(id) {
    if (!WORLDS.some(w => w.id === id)) id = 'train';
    current = id;
    for (const w of WORLDS) {
      $('v-' + w.id).hidden = w.id !== id;
      $('t-' + w.id).setAttribute('aria-selected', w.id === id);
    }
    const w = WORLDS.find(x => x.id === id);
    $('title').textContent = w.name; $('sub').textContent = w.sub;
    document.querySelector('.app').dataset.world = id;
    if (location.hash !== '#' + id) history.replaceState(null, '', '#' + id);
    $('infobtn').hidden = !ABOUT[id];
    if (id === 'map') renderMap();
    (hooks[id] || []).forEach(f => f());
    if (ABOUT[id] && !(state.seen || {})[id]) openAbout(id);
  }

  const ICONS = {
    train: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><rect x="3" y="5" width="18" height="11" rx="3"/><path d="M3 11h18"/><circle cx="8" cy="19" r="1.8"/><circle cx="16" cy="19" r="1.8"/></svg>',
    city: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="5" cy="7" r="2.2"/><circle cx="5" cy="17" r="2.2"/><circle cx="19" cy="12" r="2.2"/><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/><path d="M7 7.5l3 4M7 16.5l3-4M7 7l3-2M7 17l3 2M14 5.5l3 5M14 18.5l3-5M14 12h3"/></svg>',
    forge: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10h13l3-3h2v4l-4 3H6z"/><path d="M8 14l-1 6h10l-1-6"/><path d="M5 20h14"/></svg>',
    galaxy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 3l1.8 4.6L18.5 9l-4.7 1.5L12 15l-1.8-4.5L5.5 9l4.7-1.4z"/><circle cx="18" cy="18" r="1.6"/><circle cx="5" cy="17" r="1.2"/><path d="M8 20.5l7-3"/></svg>',
    map: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="5" cy="6" r="2"/><circle cx="19" cy="18" r="2"/><path d="M7 6h8a3 3 0 0 1 0 6H9a3 3 0 0 0 0 6h8"/></svg>'
  };

  window.SV = { $, esc, wait, reduce, state, save, toast, done, api, WORLDS,
    on(id, f) { (hooks[id] = hooks[id] || []).push(f); if (current === id) f(); } };

  document.addEventListener('DOMContentLoaded', () => {
    $('tabs').innerHTML = WORLDS.map(w => `<button role="tab" id="t-${w.id}" aria-controls="v-${w.id}" aria-selected="false">${ICONS[w.id]}${w.tab}</button>`).join('');
    WORLDS.forEach(w => $('t-' + w.id).addEventListener('click', () => show(w.id)));
    $('xpbtn').addEventListener('click', () => show('map'));
    $('infobtn').addEventListener('click', () => openAbout(current));
    $('ab-go').addEventListener('click', closeAbout);
    $('about').addEventListener('click', e => { if (e.target === $('about')) closeAbout() });
    addEventListener('keydown', e => { if (e.key === 'Escape' && !$('about').hidden) closeAbout() });
    $('worlds').addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) show(b.dataset.go) });
    addEventListener('hashchange', () => show(location.hash.slice(1)));
    renderXP();
    show(location.hash.slice(1));
  });
})();

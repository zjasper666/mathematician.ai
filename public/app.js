import { progressPanel, scoreHistory } from './progress.js';
let timeline;
import { initTracker } from './tracker.js';
let major;
import { drawChart } from './chart.js';
const $ = (s) => document.querySelector(s);
const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const date = (s) =>
  new Date(s + 'T00:00:00Z').toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
const percent = (n) => n.toFixed(1) + '%';
const scoreBar = (n) => `<span class="bar" aria-hidden="true"><i style="width:${n}%"></i></span>`;
const icons = {
  link: '<path d="m10 13 4-4m-5 1 4-4a4 4 0 0 1 6 6l-3 3M15 14l-4 4a4 4 0 1 1-6-6l3-3"/>',
  date: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v5m10-5v5M3 11h18"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4.5m0-3.5v.2" stroke-width="2.2"/>',
  solved: '<path d="m8 12 3 3 6-7"/><circle cx="12" cy="12" r="9"/>',
  limitations: '<path d="m10 4-8 14q-1 3 2 3h16q3 0 2-3L14 4Q12 1 10 4zM12 9v5m0 3v.15"/>',
  conjectures: '<path d="M9 18v-1.5c0-2-4-3-4-8a7 7 0 1 1 14 0c0 5-4 6-4 8V18zm1 3h4"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  up: '<path d="m6 15 6-6 6 6"/>',
  search: '<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>',
  book: '<path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/>',
  download: '<path d="M4 15v4q0 2 2 2h12q2 0 2-2v-4M12 3v12m-5-5 5 5 5-5"/>',
};
const icon = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[k]}</svg>`;
const labs = {
  Anthropic: 'claude-color',
  OpenAI: 'openai',
  'Google DeepMind': 'gemini-color',
  Tencent: 'hunyuan-color',
  Google: 'gemini-color',
  'Meta AI': 'meta-color',
  Alibaba: 'qwen-color',
  DeepSeek: 'deepseek-color',
  Moonshot: 'kimi',
  xAI: 'grok',
  Amazon: 'aws-color',
  'Z.ai (Zhipu AI)': 'zhipu-color',
  'Mistral AI': 'mistral-color',
  'Mistral AI, Nvidia': 'mistral-color',
};
const logo = (r) =>
  labs[r.provider]
    ? `<img alt="" width="24" height="24" src="./assets/labs/${labs[r.provider]}.svg">`
    : `<span class="labmark" aria-hidden="true">${esc(r.provider[0])}</span>`;
const kinds = {
  solved: {
    title: 'Solved problems',
    singular: 'Solved problem',
    intro:
      'Previously open problems where AI contributed a proof or a counterexample. Each account describes what people supplied and how the mathematics was checked.',
  },
  limitations: {
    title: 'Limitations',
    singular: 'Limitation',
    intro:
      'Where do frontier models fail? These studies document concrete mistakes, from a missing construction to a false verdict. Each finding applies to the model and test conditions shown.',
  },
  conjectures: {
    title: 'Conjectures',
    singular: 'Conjecture',
    intro:
      'Can machines ask interesting mathematical questions? Follow predictions from automated searches and AI agents through proof, counterexample, and the search for earlier work.',
  },
};
const pageTitles = {
  overview: $('#hero h1').textContent,
  leaderboard: 'Leaderboard',
  problems: 'Major problems',
  updates: 'Research updates',
  ...Object.fromEntries(Object.entries(kinds).map(([k, v]) => [k, v.title])),
};
const topic = (k, label) => `<span class="tag ${k}">${icon(k)}${esc(label || kinds[k].singular)}</span>`;
const ext = (url, text) => `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${text}</a>`;
const option = (id, label, active) =>
  `<option value="${esc(id)}" ${active === id ? 'selected' : ''}>${esc(label)}</option>`;
const select = (id, label, options) =>
  `<label class="select"><select id="${id}" aria-label="${label}">${options}</select>${icon('down')}</label>`;
const search = (placeholder) =>
  `<label class="search">${icon('search')}<input id="query" type="search" placeholder="${placeholder}" aria-label="${placeholder}"></label>`;
const infoButton = (type, label) =>
  `<button class="info" data-info="${type}" aria-label="${label}">${icon('info')}</button>`;
let dataset,
  research,
  board,
  page = 'overview',
  clearChart;
let sortKey = 'score',
  direction = -1,
  limit = 20,
  dialogOrigin = null;
const view = $('#view'),
  nav = $('#nav'),
  menu = $('.menu'),
  dialog = $('dialog');
const order = ['erdos', 'fm4', 'fm13', 'proofbench', 'otis', 'math5'];
const boardTypes = {
  erdos: 'Research · Lean', fm4: 'Research · Answers', fm13: 'Advanced · Answers',
  proofbench: 'Graduate · Lean', otis: 'Contest · Integers', math5: 'Contest · Answers',
};
const pickBoard = () => `
  <div class="difficulty"><b>Hardest first</b><span>Approximate order by mathematical level and task. Compare scores within each test.</span></div>
  <div class="board-switch" role="group" aria-label="Benchmarks, hardest first">
    ${dataset.benchmarks.map((b,i) => `<button data-board="${b.id}" aria-pressed="${b.id === board.id}">
      <span class="board-name"><span>${i+1}</span>${esc(b.name.replace('FrontierMath ', 'FM '))}</span>
      <span class="board-type">${boardTypes[b.id]}</span></button>`).join('')}
  </div>
  <div class="board-caption"><p><strong>${esc(board.name)}</strong> · ${board.size.toLocaleString('en-US')} ${board.id === 'erdos' ? 'statements' : 'problems'} · ${['erdos','proofbench'].includes(board.id) ? 'Lean verification' : 'Answer accuracy'}${board.id === 'proofbench' ? ' · Archived' : ''}</p><button class="textlink" data-info="benchmark">About this test</button></div>`;
const urlFor = (p, id = '') =>
  '#' +
  p +
  (id ? '/' + encodeURIComponent(id) : '') +
  ((p === 'overview' || p === 'leaderboard') && board.id !== dataset.benchmarks[0].id ? '?benchmark=' + board.id : '');
function renderOverview() {
  const labsSeen = new Set();
  const leaders = board.rows
    .filter((r) => {
      if (labsSeen.has(r.provider)) return false;
      labsSeen.add(r.provider);
      return true;
    })
    .slice(0, 5);
  const recent = Object.keys(kinds)
    .map((k) => {
      const v = research[k][0];
      return `<a class="feature ${k}" href="#${k}/${v.id}"><div class="byline">${topic(k)}<span class="date">${date(v.date)}</span></div><h3>${esc(v.title)}</h3><p class="summary">${esc(v.summary)}</p><div class="by">${esc(v.system)} · ${esc(v.status)}</div></a>`;
    })
    .join('');
  view.innerHTML = `<section id="progress" aria-label="AI math timeline"></section>
   <section class="olympiad">
   <div class="section-title"><h2>Three years at the Math Olympiad</h2></div>
   <div class="imo-comparison">
   <a href="#overview/imo-2024-silver"><span>2024 · AlphaProof &amp; AlphaGeometry 2</span><strong>28 <small>/ 42</small></strong><div class="medalbar"><i style="width:66.67%"></i></div><p>Silver standard. Humans translated the questions. Some proofs took up to three days.</p></a>
   <a href="#overview/imo-2025-gemini"><span>2025 · Gemini Deep Think</span><strong>35 <small>/ 42</small></strong><div class="medalbar"><i style="width:83.33%"></i></div><p>Gold standard. Five full solutions in natural language under the contest time limits.</p></a>
   <a href="#overview/imo-2026-perfect-score"><span>2026 · dots-note-3.0</span><strong>42 <small>/ 42</small></strong><div class="medalbar"><i style="width:100%"></i></div><p>The dots team reported full credit on all six proofs in grading arranged by the organizers.</p></a>
   </div><p class="more">Selected results on different exams. Choose a year to see how the solutions were produced and graded.</p></section>
   <div class="section-title benchmark-title"><h2>Benchmark progress</h2><span class="eyebrow">Epoch AI · ${date(dataset.asOf)}</span></div>
   ${pickBoard()}
   <section class="dashboard" aria-label="Benchmark results">
    <div class="panel chartpanel">
      <div class="paneltitle"><div class="inline"><h2>Scores by lab</h2>${infoButton('graph', 'How to read the chart')}</div></div>
      <p class="sub">Best score by lab, by model release date</p>
      <div class="chart"></div><div class="legend" role="group" aria-label="Show or hide labs"></div>
    </div>
    <div class="panel toplist">
      <div class="paneltitle"><h2>Leaderboard</h2><a class="textlink" href="${urlFor('leaderboard')}">View all models</a></div>
      <p class="sub">Top model per lab · ${esc(board.name)}</p>
      <div class="short">${leaders.map((r, i) => `<button class="shortrow" data-model="${board.rows.indexOf(r)}"><span class="rank">${leaders.findIndex((t) => t.score === r.score) + 1}</span><span class="row-name">${logo(r)}${esc(r.model)}</span>${scoreBar(r.score)}<span class="score">${percent(r.score)}</span></button>`).join('')}</div>
    </div>
   </section>
   <div id="cohort-summary"></div>
   ${major.teaser()}<div class="section-title"><h2>Research highlights</h2></div>
   <div class="features">${recent}</div>`;
  const cohort = scoreHistory(board, esc, percent);
  if (cohort)
    $('#cohort-summary').innerHTML =
      `<h3>Best score by model release year</h3>${cohort}<p class="sub">Each group took the same ${esc(board.name)} test. Earlier models may have been tested later.</p>`;
  progressPanel(timeline, { esc, select, option, match, icon, date, ext });
  clearChart = drawChart(board, { esc, date, percent });
}
function renderLeaderboard() {
  const providers = [...new Set(board.rows.map((r) => r.provider))].sort();
  view.innerHTML = `<section class="page"><h1 class="page-title">Model leaderboard</h1><p>Compare models on the same test. Select a model to see its scores across tests, evaluation settings, and uncertainty.</p><div class="updated">${icon('date')}Data as of ${date(dataset.asOf)}</div></section>
  ${pickBoard()}
  <div class="filters">${search('Search models or labs')}${select('lab', 'Filter by lab', option('', 'All labs') + providers.map((l) => option(l, l)).join(''))}<button class="btn" id="csv">${icon('download')}Export CSV</button><div class="total" role="status"></div></div>
  <div class="panel tablepanel"><div class="scores-head"><span>Rank</span><button data-sort="model">Model</button><button class="labcol" data-sort="provider">Lab</button><button class="datecol" data-sort="date">Released</button><span class="effort">Effort</span><button data-sort="score">Score</button></div>
  <div id="rows"></div></div>
  <p class="more">Each model appears at its highest reported reasoning effort, where available. Ranks reflect unrounded scores across this test. Small differences may be within measurement uncertainty. ${ext(board.url, 'Source and evaluation details')}</p>`;
  $('#query').oninput = $('#lab').onchange = () => {
    limit = 20;
    showRows();
  };
  $('#csv').onclick = downloadCSV;
  showRows();
}
const match = (q, ...fields) =>
  fields
    .join(' ')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .includes(q.trim().normalize('NFD').replace(/\p{M}/gu, '').toLowerCase());
const rank = (r) => board.rows.findIndex((t) => t.score === r.score) + 1;
function filtered() {
  const lab = $('#lab').value,
    q = $('#query').value;
  return board.rows
    .filter((r) => (!lab || r.provider === lab) && match(q, r.model, r.provider, r.version))
    .sort(
      (a, b) => direction * (sortKey === 'score' ? a.score - b.score : a[sortKey].localeCompare(b[sortKey])),
    );
}
function empty() {
  return '<div class="empty">No results match these filters.<button class="btn" id="reset">Clear filters</button></div>';
}
function showRows() {
  const rows = filtered();
  document.querySelectorAll('[data-sort]').forEach((b) => {
    const active = sortKey === b.dataset.sort;
    b.innerHTML = b.textContent + (active ? icon(direction === 1 ? 'up' : 'down') : '');
    b.setAttribute(
      'aria-label',
      'Sort by ' +
        b.textContent +
        (active ? (direction === 1 ? ', currently ascending' : ', currently descending') : ''),
    );
  });
  $('.total').textContent = rows.length + ' model' + (rows.length === 1 ? '' : 's');
  $('#csv').disabled = !rows.length;
  $('#rows').innerHTML = rows.length
    ? rows
        .slice(0, limit)
        .map(
          (r) =>
            `<button class="datarow" data-model="${board.rows.indexOf(r)}"><span>${rank(r)}</span><span class="row-name">${logo(r)}${esc(r.model)}</span><span class="labcol">${esc(r.provider)}</span><span class="datecol">${date(r.date)}</span><span class="effort">${esc(r.effort)}</span><span class="score">${scoreBar(r.score)}${percent(r.score)}</span></button>`,
        )
        .join('') +
      (rows.length > limit
        ? `<div class="tablebottom"><button class="btn" id="more">Show ${Math.min(rows.length - limit, 20)} more models</button></div>`
        : '')
    : empty();
}
function downloadCSV() {
  const header = [
    'rank',
    'model',
    'provider',
    'score_percent',
    'stderr_pp',
    'release',
    'evaluation_start',
    'effort',
    'version',
    'benchmark',
    'source',
    'license',
  ];
  const values = filtered().map((r) => [
    rank(r),
    r.model,
    r.provider,
    r.score,
    r.stderr,
    r.date,
    r.evaluated,
    r.effort,
    r.version,
    board.name,
    board.url,
    dataset.license,
  ]);
  const quote = (x) => '"' + String(x).replaceAll('"', '""') + '"';
  const file = [header, ...values].map((row) => row.map(quote).join(',')).join('\r\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([file], { type: 'text/csv;charset=utf-8;' }));
  link.download = 'mathematician-' + board.id + '-' + dataset.asOf + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 2000);
}
function renderResearch() {
  const { title, intro } = kinds[page];
  const statuses = [...new Set(research[page].map((v) => v.status))];
  view.innerHTML = `<section class="page"><h1 class="page-title">${title}</h1><p>${intro}</p></section>
    <div class="filters">${search('Search topics, models, or fields')}${select('status', page === 'limitations' ? 'Failure type' : 'Filter by status', option('', page === 'limitations' ? 'All failure types' : 'All statuses') + statuses.map((s) => option(s, s)).join(''))}${select('order', 'Sort by date', option('new', 'Newest first') + option('old', 'Oldest first'))}<div class="total" role="status"></div></div>
    <div class="articles"></div>`;
  $('#query').oninput = $('#status').onchange = $('#order').onchange = showEntries;
  showEntries();
}
function showEntries() {
  const status = $('#status').value;
  const items = research[page].filter(
    (v) =>
      (!status || v.status === status) &&
      match($('#query').value, v.system, v.field, v.summary, v.title, v.detail, v.status),
  );
  if ($('#order').value === 'old') items.reverse();
  $('.total').textContent = items.length + (items.length === 1 ? ' entry' : ' entries');
  $('.articles').innerHTML =
    items
      .map(
        (
          r,
        ) => `<a class="article ${page}" href="#${page}/${r.id}"><div class="byline">${topic(page, r.status)}<span class="date">${date(r.date)}</span></div>
    <h2>${esc(r.title)}</h2><p class="summary">${esc(r.summary)}</p><div class="by"><span>${esc(r.system)}</span><span>${esc(r.field)}</span></div></a>`,
      )
      .join('') || empty();
}

function openDialog(html, origin = null) {
  dialogOrigin = origin;
  $('#detail').innerHTML = html;
  document.body.classList.add('locked');
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
function showEntry(v, k) {
  openDialog(
    `<div class="byline">${topic(k, v.status)}<span class="date">${date(v.date)}</span></div>
    <h2 id="detailTitle">${esc(v.title)}</h2>
    <div class="by">${esc(v.field)} · ${esc(v.system)}</div>
    <p>${esc(v.summary)}</p><p>${esc(v.detail)}</p>
    <div class="links"><h3>Sources</h3>${v.sources.map((s) => ext(s.url, icon('book') + esc(s.name))).join('')}</div>`,
    k,
  );
}
function showModel(r) {
  const related = dataset.benchmarks
    .filter((test) => test !== board)
    .map((test) => {
      const match = test.rows.find((other) => other.model === r.model && other.provider === r.provider);
      if (!match) return '';
      return `<a class="other-score" href="#leaderboard?benchmark=${test.id}"><span>${esc(test.name)}</span><b>${percent(match.score)}</b></a>`;
    })
    .join('');

  const values = [
    ['Score', percent(r.score)],
    ['Rank on this test', rank(r) + ' of ' + board.rows.length],
    ['Standard error', r.stderr == null ? 'Not reported' : r.stderr.toFixed(2) + ' percentage points'],
    ['Reasoning effort', r.effort],
    ['Model released', date(r.date)],
    ['Evaluation started', r.evaluated ? date(r.evaluated) : 'Not reported'],
  ];
  openDialog(`<div class="model-info">${logo(r)}${esc(r.provider)}</div><h2 id="detailTitle">${esc(r.model)}</h2><div class="model-id">${esc(r.version)}</div>
    <dl class="measure">${values.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    ${related ? '<h3>Same model on other tests</h3>' + related : ''}
    <h3>${esc(board.name)}</h3><p>${esc(board.description)} ${esc(board.method)}</p>
    <div class="links">${ext(board.url, icon('book') + 'Epoch AI evaluation')}<button data-info="method">Methodology and data</button></div>`);
}
function explain(kind) {
  const all = kind === 'method',
    chart = kind === 'graph';
  openDialog(`<div class="eyebrow">Mathematician.ai · ${date(dataset.asOf)}</div>
   <h2 id="detailTitle">${all ? 'Methodology' : chart ? 'Reading the chart' : esc(board.name)}</h2>
   ${all ? '<p>The breakthroughs section lists new proofs, counterexamples and partial results where AI contributed to new mathematics. The other milestones section includes claims, corrections, formal checks, conjectures and competition results. Each list uses the public report or verification date. Counts describe editorial coverage. A competition score, a formalization of a known theorem, and a solution to a research problem represent different kinds of progress. Breakthroughs pair each AI model with its developer or research group. Using a company’s model does not imply the company coauthored the work. The people listed include researchers, project leads and reviewers, with their roles indicated. Large teams may list lead contributors alongside a link to the full paper. Benchmarks are ordered roughly by mathematical difficulty. Research conjectures come first, followed by research and university problems, then contests. Formal proof and answer-only tasks overlap in difficulty. The leader on one task can be far behind on another. We give each test its own ranking.</p>' : ''}
   ${
     chart || all
       ? `<h3>Progress over time</h3><p>Each dot is a new best for a lab on the selected test. Lines connect model releases, with no measurements implied between them. Dates refer to model releases. Epoch AI evaluated some earlier models retrospectively. The Tiers 1–3 chart starts in December 2024.</p>
    <p>The chart traces OpenAI, Anthropic, Google DeepMind and DeepSeek where data exist. Choose a lab in the legend to hide or restore its line. Focus or touch a point to see its score.</p>`
       : ''
   }
   ${(all ? dataset.benchmarks : [board]).map((b) => `<h3>${esc(b.name)}</h3><p>${esc(b.description)} ${esc(b.method)} ${ext(b.url, 'Test details')}</p>`).join('')}
   <h3>Model selection</h3>
   <p>We use each model version’s highest documented effort setting in the extract. ProofBench uses the configuration reported by Vals AI. Entries without model release dates or providers are excluded. This can vary in cost across labs. The overview ranks one leader per lab. The full leaderboard includes every selected version. Exact ties share rank, with earlier releases shown first.</p>
   <p>Scores are means rounded to one decimal place. Small differences can be noise. Open any model to see the version identifier and standard error where available. Some evaluations began before a model’s public release.</p>
   ${
     all
       ? `<h3>Research entries</h3><p>Each entry links to the relevant report or paper. Dates refer to a public report, submission, or revision. Status reflects the cited evidence. We review public research and indexed social posts. The source log shows the latest check and any gaps in coverage. A claim requires a primary source, and an independent check or a published resolution is labeled separately. Only the Clay Mathematics Institute can award a Millennium Prize.</p>
    <p>“Formalized” means the source reports a machine-checked proof. “Expert checked” indicates a separate review by mathematicians. “Peer reviewed” identifies published journal work. A proof of a machine’s conjecture may come from people. The entry explains who contributed what.</p>`
       : ''
   }
   <div class="links"><h3>Data and attribution</h3><p>We selected, grouped, and reformatted data from ${ext(dataset.url, esc(dataset.source))}, licensed under ${ext(dataset.license, 'CC BY 4.0')}.</p><a href="./ranks.json" download>${icon('download')}Download all scores (JSON)</a></div>`);
}
function openFeedback(id, origin = null) {
  const result = timeline?.find(m => m.id === id);
  const site = id === 'website' || id === 'blog';
  const section = id === 'blog' ? 'blog' : location.hash.startsWith('#updates/openai') ? 'archive' : page;
  const areas = {overview:'Homepage', problems:'Major problems', updates:'Updates', archive:'OpenAI Math archive',
    leaderboard:'Leaderboard', solved:'Solutions', limitations:'Limitations', conjectures:'Conjectures', blog:'Blog', site:'Whole website'};
  openDialog(`<div class="eyebrow">Private feedback</div><h2 id="detailTitle">${result?'Suggest a correction':'Help improve Mathematician.ai'}</h2>
    ${result?'<p class="feedback-context">'+esc(result.title)+'</p>':''}
    <form id="feedback">
      <label>What would you like to share?
        <select name="category" required>
          <option value="missing">Missing result</option>
          <option value="correction" ${result?'selected':''}>Correction or updated evidence</option>
          <option value="idea" ${site?'selected':''}>Website suggestion</option>
          <option value="bug">Report a bug</option>
        </select>
      </label>
      <label id="feedback-area">Which part of the site?
        <select name="area">${Object.entries(areas).map(([k,v])=>option(k,v,k===section)).join('')}</select>
      </label>
      <label>Details<textarea name="message" rows="4" minlength="10" maxlength="1200" placeholder="${result?'What should change, and why?':'Name the result, who contributed and what we missed.'}" required></textarea></label>
      <label><span>Source link <small></small></span><input name="source" type="url" inputmode="url" maxlength="900" placeholder="https://…" autocomplete="off" pattern="https://.+"></label>
      <input name="website" tabindex="-1" autocomplete="off" aria-hidden="true" hidden>
      <p>Only the site maintainer and the AI review process receive this message. Please leave out personal details. We verify sources before publishing results.</p>
      <div role="alert"></div>
      <button type="submit" class="btn">Send feedback</button>
    </form>`, origin);
  const form = $('#feedback');
  const fields = form.elements;
  fields.category.onchange = () => {
    const needSource = fields.category.value === 'missing';
    fields.source.required = needSource;
    $('#feedback-area').hidden = needSource || (result && fields.category.value === 'correction');
    form.querySelector('small').textContent = needSource ? 'Required' : 'Optional';
    fields.message.placeholder = needSource ? 'Name the result, who contributed and what we missed.' :
      fields.category.value === 'idea' ? 'What would make this part of the site more useful?' :
      fields.category.value === 'bug' ? 'What did you try? What happened, and on which device?' : 'What should change, and why?';
  };
  fields.category.onchange();
  form.onsubmit = async e => {
    e.preventDefault();
    const button = form.querySelector('button');
    const alert = form.querySelector('[role="alert"]');
    if (button.disabled) return;
    alert.textContent = '';
    button.disabled = true;
    button.textContent = 'Sending…';
    try {
      const payload = {category:fields.category.value,message:fields.message.value,source:fields.source.value,
        website:fields.website.value,item:$('#feedback-area').hidden ? result?.id||'' : 'page-'+fields.area.value};
      const reply = await fetch('/api/feedback',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
      const data = await reply.json();
      if (!reply.ok || data.ok !== true) {
        alert.textContent = data.error || 'Could not send your message. Please try again.';
        return;
      }
      form.innerHTML = '<p role="status" tabindex="-1">Thank you. Your feedback is in the private review queue.</p><button type="button" class="btn">Done</button>';
      form.querySelector('button').onclick = dismiss;
      form.querySelector('p').focus();
    } catch { alert.textContent = 'Could not confirm delivery. Check your connection and try again.'; }
    finally { button.disabled = false; button.textContent = 'Send feedback'; }
  };
}
function navigation(open) {
  menu.setAttribute('aria-expanded', String(open));
  menu.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
  nav.classList.toggle('open', open);
}
function dismiss() {
  if (dialog.open) dialog.close();
  document.body.classList.remove('locked');
  if (dialogOrigin) {
    history.replaceState(null, '', urlFor(page));
    dialogOrigin = null;
  }
}
function route(force = false) {
  const [path, params] = location.hash.slice(1).split('?');
  const [key, item] = path.split('/');
  const target = Object.hasOwn(pageTitles, key) ? key : 'overview';
  const requested = new URLSearchParams(params).get('benchmark');
  const selected = dataset.benchmarks.find((b) => b.id === requested) || dataset.benchmarks[0];
  const change = page !== target || selected !== board || force || target === 'overview' || target === 'updates';
  dialogOrigin = null;
  dismiss();
  navigation(false);
  page = target;
  board = selected;
  if (change) {
    clearChart?.();
    clearChart = null;
    document.title = pageTitles[page] + ' | Mathematician.ai';
    nav.querySelectorAll('a').forEach((a) => {
      if (a.hash.slice(1).split('?')[0] === page) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    nav.querySelector('[href^="#leaderboard"]').href = urlFor('leaderboard');
    nav.querySelector('[href^="#overview"]').href = urlFor('overview');
    $('#hero').hidden = page !== 'overview';
    limit = 20;
    if (page === 'overview') renderOverview();
    else if (page === 'leaderboard') renderLeaderboard();
    else if (page === 'problems') major.catalog();
    else if (page === 'updates' && item === 'openai') {
      document.title = 'OpenAI Math archive | Mathematician.ai';
      major.sourceIndex();
    } else if (page === 'updates') major.updates();
    else renderResearch();
    if (!force) window.scrollTo(0, 0);
    if (page === 'overview' && (item || new URLSearchParams(params).has('year')))
      ($('#progress details[open]') || $('#progress'))?.scrollIntoView?.({ block: 'start' });
  }
  if (key === 'feedback') openFeedback(item || 'website', 'overview');
  if (item && page === 'problems') major.detail(item);
  if (item && research[page]) {
    const article = research[page].find((v) => v.id === item);
    if (article) showEntry(article, page);
  }
}
dialog.addEventListener('cancel', (e) => {
  e.preventDefault();
  dismiss();
});
dialog.addEventListener('click', (e) => {
  if (e.target === dialog) dismiss();
});
$('.close').onclick = dismiss;
menu.onclick = () => navigation(!nav.classList.contains('open'));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && nav.classList.contains('open')) {
    navigation(false);
    menu.focus();
  }
});
document.addEventListener('click', (e) => {
  if (!menu.contains(e.target)) navigation(false);
  const action = e.target.closest('button,a');
  if (!action) return;
  if (action.hasAttribute('data-board')) {
    const id = action.dataset.board;
    if (id === board.id) return;
    const top = action.getBoundingClientRect().top;
    history.replaceState(null, '', '#' + page + (id === dataset.benchmarks[0].id ? '' : '?benchmark=' + id));
    sortKey = 'score';
    direction = -1;
    route(true);
    const selected = $('[data-board][aria-pressed="true"]');
    if (top > 0) window.scrollBy(0, selected.getBoundingClientRect().top - top);
    selected.focus({ preventScroll: true });
    return;
  }
  if (action.matches('.other-score')) {
    const model = $('#detailTitle').textContent;
    dismiss();
    window.addEventListener(
      'hashchange',
      () => {
        const other = board.rows.find((row) => row.model === model);
        if (other) showModel(other);
      },
      { once: true },
    );
  }
  if (action.hasAttribute('data-feedback')) {
    navigation(false);
    openFeedback(action.dataset.feedback);
  }
  if (action.matches('[data-info]')) explain(action.dataset.info);
  if (action.matches('[data-model]')) showModel(board.rows[Number(action.dataset.model)]);
  if (action.matches('[data-sort]')) {
    const k = action.dataset.sort;
    direction = k === sortKey ? -direction : k === 'date' || k === 'score' ? -1 : 1;
    sortKey = k;
    limit = 20;
    showRows();
  }
  if (action.id === 'more') {
    const prev = limit;
    limit += 20;
    showRows();
    document.querySelectorAll('.datarow')[prev]?.focus({ preventScroll: true });
  }
  if (action.id === 'reset') {
    $('#query').value = '';
    if (page === 'leaderboard') {
      $('#lab').value = '';
      showRows();
    } else {
      $('#status').value = '';
      showEntries();
    }
    $('#query').focus();
  }
  if (action.matches('nav a,.brand') && action.hash === location.hash) window.scrollTo(0, 0);
});
async function start() {
  let tracker;
  [dataset, research, tracker] = await Promise.all(
    ['ranks', 'research', 'tracker'].map(async (name) => {
      const response = await fetch('./' + name + '.json');
      if (!response.ok) throw Error('Could not load ' + name);
      return response.json();
    }),
  );
  dataset.benchmarks.sort((a,b) => order.indexOf(a.id) - order.indexOf(b.id));
  timeline = tracker.timeline;
  major = initTracker(tracker, { esc, select, option, match, search, openDialog, date, icon });
  $('#updated').innerHTML =
    icon('date') + 'Reviewed ' + date(tracker.asOf) + ' &nbsp;·&nbsp; <a href="#updates">Source coverage</a> <button class="suggest-link" data-feedback>Suggest a result</button>';
  window.addEventListener('hashchange', () => route());
  route(true);
}
start().catch((error) => {
  view.innerHTML =
    '<div class="empty" role="alert">The data could not load. <button class="btn" id="retry">Retry</button></div>';
  $('#retry').onclick = () => location.reload();
  console.error(error);
});

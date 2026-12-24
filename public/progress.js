// Each record describes the contribution at the cited date. Counts describe coverage.
const focus = {
  2021: 'A neural network helped mathematicians find a connection between two ways of studying knots. The team turned the prediction into a proof.',
  2022: 'AlphaTensor reduced the cost of multiplying small binary matrices from 49 to 47 multiplications. A separate proof search system solved past Olympiad questions in Lean.',
  2023: 'By writing programs and checking their output, FunSearch found a set of 512 points in an eight-dimensional grid with no three on a line.',
  2024: 'Google DeepMind’s systems solved four of six Olympiad problems with human translation and extra time. PatternBoost found an 81-edge counterexample to a graph conjecture.',
  2025: 'Gemini reached the gold threshold under contest time limits. AlphaEvolve improved packing records by searching for better configurations.',
  2026: 'AI helped disprove the Erdős unit distance conjecture and Hadwiger’s graph coloring conjecture. Two teams also constructed exotic 4-spheres.',
};
const dateYear = (entry) => entry.date.slice(0, 4);
const $ = (s) => document.querySelector(s);
export function progressPanel(entries, tools) {
  const { esc, select, option, match, icon, date, ext } = tools;
  const host = $('#progress');
  if (!entries?.length) {
    host.hidden = true;
    return;
  }
  const items = entries.slice().sort((a, b) => b.date.localeCompare(a.date));
  const years = [...new Set(items.map(dateYear))];
  let linked = items.find((m) => location.hash.split('?')[0] === '#overview/' + m.id);
  const requested = new URLSearchParams(location.hash.split('?')[1]).get('year');
  const filters = `<div class="year-tools">
    <label class="search">${icon('search')}<input id="result-search" type="search" aria-label="Search milestones" placeholder="Search results"></label>
    <button class="btn" id="timeline-toggle" aria-controls="result-year result-type timeline-links" aria-expanded="false">Filters${icon('down')}</button>
    ${select('result-year', 'Filter by year', option('all', 'All years') + years.map((y) => option(y, y)).join(''))}
    ${select('result-type', 'Milestone type', option('', 'All types') + option('research', 'Discoveries') + option('solutions', 'Proofs & counterexamples') + option('proof', 'Proofs') + option('refutation', 'Counterexamples') + option('partial', 'Partial results') + option('contests', 'Competitions') + option('formal', 'Formalizations') + option('ideas', 'Conjectures') + option('claims', 'Claims & corrections'))}
  </div>`;
  host.innerHTML = `<div class="timeline-tools">${filters}
    <div id="timeline-links">
      <button class="jump" data-jump="other">Other milestones</button>
      <button class="jump" data-jump="olympiad">Olympiad &amp; benchmarks</button>
    </div>
  </div>
  <p id="year-story" hidden></p>
  <div class="event-count" role="status"></div>
  <div id="breakthroughs"></div><div id="other"></div>
  <div class="empty" hidden>No milestones match this selection.<button class="btn" id="clearTimeline">Clear filters</button></div>`;
  const query = $('#result-search'), type = $('#result-type'), year = $('#result-year');
  if (!linked && years.includes(requested)) year.value = requested;
  const toggle = $('#timeline-toggle');
  toggle.setAttribute('aria-expanded', String(year.value !== 'all'));
  toggle.onclick = () => {
    toggle.setAttribute('aria-expanded', String(toggle.getAttribute('aria-expanded') !== 'true'));
  };
  const filtered = () =>
    items.filter(
      (m) =>
        (year.value === 'all' || dateYear(m) === year.value) &&
        (!type.value ||
          (type.value === 'research' && m.discovery) ||
          {
            solutions: ['Proof', 'Counterexample'],
            proof: ['Proof'],
            refutation: ['Counterexample'],
            partial: ['Partial result'],
            contests: ['Competition'],
            formal: ['Formalization'],
            ideas: ['Conjecture'],
            claims: ['Claim', 'Correction'],
          }[type.value]?.includes(m.kind)) &&
        match(
          query.value,
          m.title,
          m.system,
          ...(m.attribution?.models || []).flatMap(({ name, organization }) => [organization, name]),
          m.attribution?.people,
          m.kind,
          m.status,
          m.question,
          m.solution,
          m.credit,
          m.field,
          m.id,
          m.problem || '',
          m.date,
        ),
    );
  const highlights = {
    2021: [['studying knots', 'knot-geometry-signature']],
    2022: [
      ['multiplying small binary matrices', 'alphatensor-multiplication'],
      ['past Olympiad questions', 'htps-imo-1964'],
    ],
    2023: [['512 points', 'funsearch-cap-set']],
    2024: [
      ['four of six Olympiad problems', 'imo-2024-silver'],
      ['81-edge counterexample', 'patternboost-hypercube'],
    ],
    2025: [
      ['gold threshold', 'imo-2025-gemini'],
      ['packing records', 'packing-26-circles'],
    ],
    2026: [
      ['Erdős unit distance conjecture', 'unit-distance'],
      ['Hadwiger’s graph coloring conjecture', 'hadwiger-counterexample'],
      ['exotic 4-spheres', 'exotic-4-sphere'],
    ],
  };
  function showYear() {
    const y = focus[year.value];
    const story = $('#year-story');
    story.hidden = !y || !!query.value || !!type.value;
    if (story.hidden) return;
    let copy = esc(y);
    for (const [word, id] of highlights[year.value] || []) {
      if (items.some((m) => m.id === id))
        copy = copy.replace(word, '<a href="#overview/' + id + '">' + word + '</a>');
    }
    story.innerHTML = copy;
  }
  function renderDetail(m) {
    const solutionLabel =
      {
        Claim: 'What was claimed',
        Correction: 'What changed',
        Conjecture: 'What AI proposed',
        Formalization: 'What was formalized',
        Competition: 'How the system performed',
      }[m.kind] || 'What AI found';
    const sourceList = m.sources.map((s) => ext(s.url, icon('book') + esc(s.name))).join('');
    return `<div class="result-detail">
   <div class="result-meta"><span>${esc(m.field)}</span>${m.discovery ? '' : `<span class="mobile-system">${esc(m.system)}</span>`}</div>
   <dl class="explanation"><dt>The problem</dt><dd>${esc(m.question)}</dd><dt>${solutionLabel}</dt><dd>${esc(m.solution)}</dd>
   <dt>Credit and verification</dt><dd>${esc(m.credit)}</dd></dl>
   <div class="references">${sourceList}</div>
   <div class="result-actions">${m.problem ? `<a href="#problems/${esc(m.problem)}">Problem history</a>` : ''}
   <button data-feedback="${esc(m.id)}">Suggest a correction</button>
   <button data-share="${esc(m.id)}">${icon('link')}Copy link</button></div></div>`;
  }
  function attribution(m) {
    if (!m.discovery) return `<span class="event-system">${esc(m.system)}</span>`;
    const { models, people } = m.attribution || {};
    const teams = models?.map(({ name, organization }) => {
      const org = organization ? `<span class="model-org">${esc(organization)}</span> · ` : '';
      return `<span class="model-team">${org}${esc(name)}</span>`;
    }).join('');
    return `<span class="event-attribution">
      <span class="credit-label">AI</span>
      <span class="ai-credits">${teams || esc(m.system)}</span>
      <span class="credit-label">People</span>
      <span class="human-credits">${esc(people || m.credit)}</span>
    </span>`;
  }
  function row(m) {
    const tone = {
      Proof: 'proof', Counterexample: 'counter', 'Partial result': 'partial',
      Claim: 'claim', Correction: 'claim',
    }[m.kind] || 'pending';
    return `<details class="milestone" data-event="${esc(m.id)}" ${m === linked ? 'open' : ''}>
      <summary>
        <time datetime="${esc(m.date)}">${date(m.date)}</time>
        <span class="event-name"><strong>${esc(m.title)}</strong>${attribution(m)}</span>
        <span class="event-kind ${tone}">${esc(m.kind)}</span>
        <span class="event-status">${esc(m.status)}</span>
        ${icon('down')}
      </summary>
      ${renderDetail(m)}
    </details>`;
  }
  function group(id, title, rows) {
    const section = $('#' + id);
    section.hidden = !rows.length;
    section.innerHTML = rows.length ? `<h2 tabindex="-1">${title} <span>${rows.length}</span></h2>
      <div class="events">${rows.map(row).join('')}</div>` : '';
  }
  function render() {
    const count = Number(year.value !== 'all') + Number(!!type.value);
    toggle.firstChild.textContent = count ? 'Filters (' + count + ')' : 'Filters';
    const found = filtered();
    const discoveries = found.filter((m) => m.discovery);
    const other = found.filter((m) => !m.discovery);
    group('breakthroughs', 'Breakthroughs', discoveries);
    group('other', 'Other milestones', other);
    $('[data-jump="other"]').hidden = !discoveries.length || !other.length;
    $('#progress .empty').hidden = !!found.length;
    $('.event-count').textContent = found.length + ' milestone' + (found.length === 1 ? '' : 's');
    showYear();
  }
  function onFilter() {
    linked = undefined;
    const params = new URLSearchParams(location.hash.split('?')[1]);
    if (year.value === 'all') params.delete('year');
    else params.set('year', year.value);
    history.replaceState(null, '', '#overview' + (params.size ? '?' + params : ''));
    render();
  }
  query.oninput = type.onchange = year.onchange = onFilter;
  host.onclick = async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.jump) {
      const target = b.dataset.jump === 'other' ? $('#other h2') : $('.olympiad h2');
      target.tabIndex = -1;
      target.focus({ preventScroll: true });
      target.scrollIntoView?.({ block: 'start' });
    }
    if (b.id === 'clearTimeline') {
      query.value = type.value = '';
      year.value = 'all';
      onFilter();
      query.focus();
    }
    if (b.dataset.share) {
      const u = new URL(location.href);
      u.hash = 'overview/' + b.dataset.share;
      const url = u.toString();
      try {
        await navigator.clipboard.writeText(url);
        b.textContent = 'Link copied';
      } catch {
        const input = document.createElement('input');
        input.value = url;
        input.readOnly = true;
        input.setAttribute('aria-label', 'Share link');
        b.replaceWith(input);
        input.select();
      }
    }
  };
  render();
}
export function scoreHistory(board, esc, percent) {
  const rows = new Map();
  for (const r of board.rows) {
    const year = dateYear(r);
    if (!rows.has(year) || rows.get(year).score < r.score) rows.set(year, r);
  }
  if (rows.size < 2) return '';
  return `<div class="cohorts" aria-label="Best score by release year">${[...rows.keys()]
    .sort()
    .map((y) => {
      const row = rows.get(y);
      return `<div><span>${y}</span><strong>${percent(row.score)}</strong><small>${esc(row.model)}</small></div>`;
    })
    .join('')}</div>`;
}

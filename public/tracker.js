const $ = (s) => document.querySelector(s);
const find = (items, id) => items.find((x) => x.id === id);
const source = (url, name, esc) =>
  `<a class="source" href="${esc(url)}" rel="noopener noreferrer" target="_blank">${esc(name)}</a>`;
const badge = (p, esc) =>
  `<span class="state ${p.status === 'Open' ? 'pending' : p.status.includes('claimed') ? 'claim' : 'established'}">${esc(p.status)}</span>`;
function timestamp(t) {
  return new Date(t).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'America/Los_Angeles',
    timeZoneName: 'short',
  });
}
const listLink = (p) => '#problems/' + p.id;
const group = (p) => (p.millennium ? 'Millennium Prize' : p.field);
const pinKey = 'mathematician.pins.v1';
const saved = new Set();
try {
  for (const id of JSON.parse(localStorage.getItem(pinKey) || '[]')) saved.add(id);
} catch {}
const pin = (p, esc) =>
  `<button class="pin" data-pin="${p.id}" aria-label="Follow ${esc(p.title)}" aria-pressed="${saved.has(p.id)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4z"/></svg><span>${saved.has(p.id) ? 'Following' : 'Follow'}</span></button>`;

export function initTracker(tracker, tools) {
  const { esc, select, option, match, search, openDialog, date, icon } = tools;
  const { problems, coverage, changes } = tracker;
  const when = timestamp(tracker.checkedAt);
  let rerender;
  function teaser() {
    const pins = problems.filter((p) => saved.has(p.id));
    const featured = [
      ...new Set([
        ...pins,
        find(problems, 'exotic-4-sphere'),
        ...changes.map((c) => find(problems, c.problem)),
      ]),
    ]
      .filter(Boolean)
      .slice(0, 3);
    return `<section class="spotlight"><div class="section-title"><h2>Major problems</h2><a class="textlink" href="#problems">All ${problems.length} problems</a></div>
   <div class="problemstrip">${featured.map((p) => `<a href="${listLink(p)}"><small>${esc(group(p))}</small><h3>${esc(p.title)}</h3>${badge(p, esc)}</a>`).join('')}</div></section>`;
  }
  function catalog() {
    $('#view').innerHTML =
      `<section class="page"><h1 class="page-title">Major problems</h1><p>Follow all seven Millennium Prize Problems and other landmark questions. Open a problem for its history, the role of AI, and the evidence behind its status.</p>
   <a class="updated" href="#updates">${icon('date')}Last review · ${when}</a></section>
   <div class="filters">${search('Search problems or fields')}${select('group', 'Problem collection', option('all', 'All problems') + option('clay', 'Millennium Prize') + option('other', 'Beyond Clay') + option('pins', 'Following'))}
   ${select(
     'status',
     'Status',
     option('', 'All statuses') +
       [...new Set(problems.map((p) => p.status))]
         .sort()
         .map((v) => option(v, v))
         .join(''),
   )}<div class="total" role="status"></div></div>
   <div id="problemRows"></div><p class="more" id="storage-note">Followed problems are saved in this browser. A formal check, a published paper, and a prize award are separate milestones. ${source('https://www.claymath.org/millennium-problems/', 'Clay’s official list', esc)}</p>`;
    const redraw = () => {
      const group = $('#group').value,
        filter = $('#status').value;
      const visible = problems.filter(
        (p) =>
          (!filter || p.status === filter) &&
          (group === 'all' ||
            (group === 'pins' && saved.has(p.id)) ||
            (group === 'clay' && p.millennium) ||
            (group === 'other' && !p.millennium)) &&
          match(
            $('#query').value,
            p.title,
            p.field,
            p.question,
            p.summary,
            p.ai,
            p.millennium ? 'Millennium Prize' : '',
            p.id,
            p.id === 'exotic-4-sphere' ? 'smooth Poincare 4D exotic four dimensional sphere S4 S^4' : '',
            ...p.milestones.map((m) => m.text),
          ),
      );
      $('.total').textContent = visible.length + (visible.length === 1 ? ' problem' : ' problems');
      $('#problemRows').innerHTML =
        ['Millennium Prize Problems', 'Beyond the Millennium list']
          .map((title, i) => {
            const items = visible.filter((p) => Boolean(p.millennium) === (i === 0));
            if (!items.length) return '';
            return `<section class="collection"><h2>${title}</h2><div class="problem-list">${items
              .map(
                (p) => `<article class="problem-row">
        <a href="${listLink(p)}"><div class="problem-name"><span class="eyebrow">${esc(p.field)}</span><h3>${esc(p.title)}</h3></div>
        <div class="description">${esc(p.summary)}</div><div class="category">${badge(p, esc)}${p.prize ? `<small>${esc(p.prize)}</small>` : ''}</div></a>${pin(p, esc)}</article>`,
              )
              .join('')}</div></section>`;
          })
          .join('') ||
        `<div class="empty">${group === 'pins' && !saved.size ? 'Use Follow on any problem to build your list.' : 'No problems match these filters.'}<button class="btn" id="clearProblems">Show all problems</button></div>`;
      if ($('#clearProblems')) $('#clearProblems').onclick = catalog;
    };
    $('#query').oninput = $('#group').onchange = $('#status').onchange = rerender = redraw;
    redraw();
  }
  function detail(id) {
    const p = find(problems, id);
    if (!p) return;
    openDialog(
      `<div class="byline">${badge(p, esc)}<span class="eyebrow">${esc(p.field)}</span></div>
  <h2 id="detailTitle">${esc(p.title)}</h2><div class="problem-meta">${p.prize ? `<span>Millennium Prize · ${esc(p.prize)}</span>` : '<span>Beyond the Millennium list</span>'}${pin(p, esc)}</div>
  <p class="question">${esc(p.question)}</p><p>${esc(p.summary)}</p>
  <h3>AI’s contribution</h3><p>${esc(p.ai)}</p>
  <h3>Milestones</h3><ol class="timeline">${[...p.milestones]
    .reverse()
    .map(
      (m) => `<li><time>${esc(m.year)}</time><div>${esc(m.text)}${source(m.url, m.source, esc)}</div></li>`,
    )
    .join('')}</ol>
  <div class="links">${source(p.url, p.millennium ? 'Clay problem statement' : 'Reference and evidence', esc)}
  <button id="copyLink">Copy problem link</button></div>`,
      'problems',
    );
    $('#copyLink').onclick = async () => {
      const url = location.href;
      try {
        await navigator.clipboard.writeText(url);
        $('#copyLink').textContent = 'Link copied';
      } catch {
        $('#copyLink').outerHTML =
          `<input aria-label="Problem link" class="problem-url" readonly value="${esc(url)}">`;
        $('.problem-url').select();
      }
    };
  }
  function sourceIndex() {
    const index = tracker.openaiMath;
    if (!index) return updates();
    const rows = Object.entries(index.families).sort(([a],[b]) => Number(b)-Number(a));
    const count = rows.reduce((n,[,item]) => n + item.papers.length, 0);
    const base = 'https://github.com/openai/math/';
    const forFamily = new Map();
    for (const m of tracker.timeline) {
      if (!m.openaiFamily) continue;
      if (!forFamily.has(m.openaiFamily)) forFamily.set(m.openaiFamily, []);
      forFamily.get(m.openaiFamily).push(m);
    }
    const paperTitle = (path) => path.replace(/-[A-Za-z]+-\d{1,2}-20\d\d$/, '').replaceAll('-', ' ');
    $('#view').innerHTML = `<section class="page manuscript-index">
      <a class="textlink" href="#updates">← Source coverage</a>
      <h1 class="page-title">OpenAI Math archive</h1>
      <p>${count} manuscripts in ${rows.length} groups of related results. Each group links to the original papers and any published description of what was formalized in Lean. A listing here carries no independent verdict.</p>
      <div class="index-meta">Checked ${esc(timestamp(index.checkedAt))} · ${source(base+'tree/'+index.commit, 'Repository snapshot', esc)} · ${source(base+'blob/main/history.md', 'Release history', esc)}</div>
      <div class="index-tools">${search('Search by problem, paper or number')}${select('scope-list','Filter the archive',option('','All groups')+option('featured','In the tracker')+option('scope','With Lean scope')+option('none','No Lean scope listed'))}</div>
      <div id="catalog-total" role="status"></div><div id="catalog-results"></div>
      <button id="more-families" class="btn">Show more</button></section>`;
    let limit = 20;
    function render() {
      const term = $('#query').value.trim(), scope = $('#scope-list').value;
      const visible = rows.filter(([code,f]) => {
        const entries = forFamily.get(code) || [];
        return (!scope || (scope === 'scope' && f.scope) || (scope === 'none' && !f.scope) ||
          (scope === 'featured' && entries.length)) &&
          match(term, code, f.title, ...f.papers.map(paperTitle), ...entries.map(e=>e.title));
      });
      $('#catalog-total').textContent = visible.length + (visible.length === 1 ? ' group' : ' groups') +
        (visible.length ? '' : ' found. Try a different keyword or filter.');
      $('#catalog-results').innerHTML = visible.slice(0,limit).map(([code,f]) => {
        const selected = forFamily.get(code) || [];
        const links = selected.map(m => `<a href="#overview/${esc(m.id)}">${esc(m.title)}</a>`).join('');
        return `<article><span class="catalog-number">${esc(code)}</span><div>
          <h2>${esc(f.title)}</h2>
          <div class="index-meta">${f.papers.length} manuscript${f.papers.length===1?'':'s'} · ${f.scope?source(base+'blob/'+index.commit+'/lean/docs/'+code+'.md','Lean scope',esc):'No Lean scope listed'}</div>
          ${links?'<div class="catalog-links"><strong>In the tracker</strong>'+links+'</div>':''}
          <details><summary>Source papers</summary><div class="catalog-links">${f.papers.map(path=>source(base+'tree/'+index.commit+'/preprints/'+encodeURIComponent(path),paperTitle(path),esc)).join('')}</div></details>
        </div></article>`;
      }).join('');
      $('#more-families').hidden = limit >= visible.length;
    }
    $('#query').oninput = $('#scope-list').onchange = () => { limit = 20; render(); };
    $('#more-families').onclick = () => { limit += 20; render(); };
    render();
  }
  function updates() {
    $('#view').innerHTML =
      `<section class="page"><h1 class="page-title">Research updates</h1><p>Milestones from papers, proof repositories, and independent reviews. Public posts help surface leads. A social post alone cannot change a problem’s status.</p>
      ${tracker.openaiMath ? '<a class="textlink archive-link" href="#updates/openai">Browse the OpenAI Math archive →</a>' : ''}</section>
   <div class="update-layout"><section><div class="paneltitle"><h2>Recent developments</h2>${select('scope', 'Update collection', option('all', 'All problems') + option('clay', 'Millennium Prize') + option('pins', 'Following'))}</div><div class="news"></div></section>
   <aside class="check-panel panel"><h2>Source coverage</h2><div class="updated">${icon('date')}${when}</div>
   <p class="sub">Public social search covers indexed posts only. Some platforms restrict access or delay indexing.</p>
   <div class="sources">${coverage.map((c) => `<details><summary>${esc(c.name)}<span class="state ${c.status === 'Checked' ? 'established' : 'claim'}">${esc(c.status)}</span></summary><p class="sub">${esc(c.note)}</p></details>`).join('')}</div>
   ${
     tracker.runs?.length > 1
       ? `<details><summary>Earlier checks</summary>${tracker.runs
           .slice(1, 8)
           .map(
             (run) =>
               `<p class="sub">${timestamp(run.at)} · ${run.coverage.filter((s) => s.status === 'Unavailable').length} unavailable</p>`,
           )
           .join('')}</details>`
       : ''
   }</aside>
   </div>`;
    function feed() {
      const scope = $('#scope').value;
      const items = changes.filter(
        (c) =>
          scope === 'all' ||
          (scope === 'pins' && saved.has(c.problem)) ||
          (scope === 'clay' && find(problems, c.problem)?.millennium),
      );
      $('.news').innerHTML =
        items
          .map(
            (c) =>
              `<article><div class="eyebrow">${date(c.date)} · ${esc(c.kind)}</div><a href="#problems/${c.problem}"><h3>${esc(c.title)}</h3></a><div class="news-meta"><a href="#problems/${c.problem}">${esc(find(problems, c.problem).title)}</a>${source(c.url, c.source, esc)}</div></article>`,
          )
          .join('') ||
        '<div class="empty">No updates for this selection. <a class="source" href="#problems">Follow a problem</a></div>';
    }
    $('#scope').onchange = feed;
    feed();
  }
  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-pin]');
    if (!button) return;
    const id = button.dataset.pin;
    if (saved.has(id)) saved.delete(id);
    else saved.add(id);
    try {
      localStorage.setItem(pinKey, JSON.stringify([...saved]));
    } catch {
      if ($('#storage-note'))
        $('#storage-note').textContent = 'Followed problems can only be saved for this page session.';
    }
    const pressed = saved.has(id);
    button.setAttribute('aria-pressed', String(pressed));
    button.querySelector('span').textContent = pressed ? 'Following' : 'Follow';
    if ($('#problemRows') && (button.closest('dialog') || $('#group').value === 'pins')) rerender();
  });
  return { teaser, catalog, detail, updates, sourceIndex };
}

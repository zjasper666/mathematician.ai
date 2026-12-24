const labs = [
  ['OpenAI', '#008863'],
  ['Anthropic', '#e67d48'],
  ['Google DeepMind', '#3c79df'],
  ['DeepSeek', '#9462cf'],
];
const time = (r) => Date.parse(r.date);
export function records(rows, lab) {
  const best = [];
  rows
    .filter((row) => row.provider === lab)
    .sort((a, b) => time(a) - time(b) || b.score - a.score)
    .forEach((row) => {
      if (!best.length || row.score > best.at(-1).score) best.push(row);
    });
  return best;
}

export function drawChart(board, { esc, date, percent }) {
  const chart = document.querySelector('.chart');
  const legend = document.querySelector('.legend');
  const series = labs
    .map(([lab, color]) => ({ lab, color, rows: records(board.rows, lab) }))
    .filter((s) => s.rows.length);
  const hidden = new Set();
  legend.innerHTML = series
    .map(
      ({ lab, color }, idx) =>
        `<button data-series="${idx}" aria-pressed="true" style="--color:${color}"><i></i>${lab}</button>`,
    )
    .join('');
  legend.onclick = (e) => {
    const item = e.target.closest('button');
    if (!item) return;
    const idx = +item.dataset.series;
    if (hidden.has(idx)) hidden.delete(idx);
    else if (hidden.size === series.length - 1) hidden.clear();
    else hidden.add(idx);
    Array.from(legend.children).forEach((el, i) => el.setAttribute('aria-pressed', String(!hidden.has(i))));
    render();
  };
  function render() {
    const w = chart.clientWidth,
      h = chart.clientHeight;
    if (!w || !h) return;
    const pts = series.flatMap((s) => s.rows);
    const left = w < 400 ? 38 : 44,
      top = 14,
      right = w < 400 ? 20 : 25,
      bottom = h - 30;
    const t0 = board.id === 'fm13' ? Date.UTC(2024, 11, 1) : Math.min(...pts.map(time));
    const t1 = Math.max(...pts.map(time));
    const max =
      board.id === 'erdos' ? Math.max(40, Math.ceil(Math.max(...pts.map((p) => p.score)) / 20) * 20) : 100;
    const X = (t) => left + ((w - left - right) * (t - t0)) / (t1 - t0);
    const Y = (value) => bottom - ((bottom - top) * value) / max;
    let axes = '',
      lines = '',
      points = '';
    const visible = [];
    for (let j = 0; j <= 4; j++) {
      const value = (j * max) / 4;
      const y = Y(value);
      axes += `<text x="${left - 10}" y="${y + 4}" text-anchor="end">${value}%</text><path d="M${left},${y} H${w - right}" fill="none" stroke="${j ? '#dfe6e3' : '#d7dfdb'}" stroke-dasharray="${j ? '3 4' : '0'}"/>`;
    }
    const months = (d) => d.getUTCFullYear() * 12 + d.getUTCMonth();
    const count = months(new Date(t1)) - months(new Date(t0));
    const interval = w < 420 ? 2 : 4;
    for (let j = 0; j <= interval; j++) {
      const dt = new Date(t0);
      dt.setUTCDate(1);
      dt.setUTCMonth(dt.getUTCMonth() + Math.round((count * j) / interval));
      const label = dt
        .toLocaleDateString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' })
        .replace(' ', ' ’');
      const x = Math.max(left, X(dt.valueOf()));
      axes += `<text x="${x}" y="${h - 5}" text-anchor="middle">${label}</text>`;
    }
    series.forEach(({ lab, color, rows }, idx) => {
      if (hidden.has(idx)) return;
      const current = rows.filter((p) => time(p) >= t0);
      const coords = current.map((p) => [X(time(p)), Y(p.score)]);
      lines += `<polyline fill="none" stroke="${color}" stroke-linejoin="round" stroke-linecap="round" stroke-width="2.45" points="${coords.map((q) => q.join(',')).join(' ')}"/>`;
      current.forEach((row, i) => {
        const [x, y] = coords[i],
          id = visible.length;
        visible.push({ x, y, lab, row });
        const label = esc([row.model, percent(row.score), date(row.date)].join(', '));
        points += `<circle class="point" cx="${x}" cy="${y}" r="${i === current.length - 1 ? 5 : 4.2}" stroke="white" stroke-width="1.6" fill="${color}" data-point="${id}" tabindex="0" role="img" aria-label="${label}"/>`;
      });
    });
    chart.innerHTML = `<svg class="graph" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="group" aria-label="Record scores by model release date for ${esc(board.name)}">${axes}${lines}${points}</svg><div class="tip" hidden></div>`;
    const tip = chart.querySelector('.tip');
    let active;
    function point(i) {
      active?.classList.remove('active');
      if (i < 0) {
        tip.hidden = true;
        return;
      }
      active = chart.querySelector('[data-point="' + i + '"]');
      active.classList.add('active');
      const { row, x, y, lab } = visible[i];
      tip.innerHTML = `<span>${lab} · ${date(row.date)}</span><b>${esc(row.model)} · ${percent(row.score)}</b>`;
      tip.hidden = false;
      tip.style.left = Math.max(0, Math.min(w - tip.offsetWidth, x - tip.offsetWidth / 2)) + 'px';
      tip.style.top = (y < tip.offsetHeight + 16 ? y + 12 : y - tip.offsetHeight - 12) + 'px';
    }
    function nearby(e) {
      const box = chart.getBoundingClientRect();
      let best = -1,
        dist = 32;
      visible.forEach(({ x, y }, i) => {
        const d = Math.hypot(e.clientX - box.left - x, e.clientY - box.top - y);
        if (d < dist) {
          best = i;
          dist = d;
        }
      });
      point(best);
    }
    chart.onpointermove = nearby;
    chart.onpointerdown = nearby;
    chart.onpointerleave = (e) => {
      if (e.pointerType !== 'touch') point(-1);
    };
    const graph = chart.querySelector('.graph');
    graph.addEventListener('focusin', (e) => {
      if (e.target.dataset.point) point(+e.target.dataset.point);
    });
    graph.addEventListener('focusout', () => point(-1));
    chart.onkeydown = (e) => {
      if (e.key === 'Escape') point(-1);
    };
  }
  const ro = new ResizeObserver(render);
  ro.observe(chart);
  render();
  return () => ro.disconnect();
}

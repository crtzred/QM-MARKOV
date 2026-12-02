'use strict';

const M = MarkovMath;
const $ = (id) => document.getElementById(id);

// ==========================================================================
// Constants & Presets
// ==========================================================================

const colors = [
  '#4168d5',
  '#2f936e',
  '#d4963b',
  '#a366b7',
  '#db6479',
  '#36a0b0',
  '#7c8941',
  '#9e6a49',
  '#6673a0',
  '#c25da0',
];

const presets = {
  brand: {
    names: ['Brand A', 'Brand B', 'Brand C'],
    p: [
      [0.8, 0.15, 0.05],
      [0.2, 0.7, 0.1],
      [0.1, 0.2, 0.7],
    ],
    v: [0.5, 0.3, 0.2],
    description: 'Three competing brands. Customers can switch at every step.',
  },
  weather: {
    names: ['Sunny', 'Rainy'],
    p: [
      [0.8, 0.2],
      [0.4, 0.6],
    ],
    v: [1, 0],
    description: 'A two-state weather model, beginning with a sunny day.',
  },
  funnel: {
    names: ['Visitor', 'Trial', 'Converted', 'Churned'],
    p: [
      [0.5, 0.3, 0.1, 0.1],
      [0, 0.4, 0.4, 0.2],
      [0, 0, 1, 0],
      [0, 0, 0, 1],
    ],
    v: [1, 0, 0, 0],
    description:
      'Visitors move through a funnel. Converted and churned are absorbing states.',
  },
};

// ==========================================================================
// Application State & Formatting Helpers
// ==========================================================================

let state;
let result = null;
let precision = 4;
let activeTab = 'stationary';
let timer;

const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      }[c])
  );

const f = (x) =>
  Number.isFinite(x)
    ? (Math.abs(x) < 0.5 * 10 ** -precision ? 0 : x).toFixed(precision)
    : '∞';

const name = (i) => state.names[i] || `State ${i + 1}`;
const dot = (i) => `<span class="swatch" style="background:${colors[i]}"></span>`;

const vectorHTML = (v) =>
  `<div class="vector-chips">${v
    .map(
      (x, i) =>
        `<div class="vector-chip">${dot(i)} ${esc(name(i))}<b>${f(x)}</b></div>`
    )
    .join('')}</div>`;

function tableHTML(a, rows, cols) {
  const headerCells = cols
    .map((c) => `<th scope="col" title="${esc(c)}">${esc(c)}</th>`)
    .join('');

  const bodyRows = a
    .map(
      (r, i) =>
        `<tr><th scope="row" title="${esc(rows[i])}">${esc(rows[i])}</th>${r
          .map((x) => `<td>${f(x)}</td>`)
          .join('')}</tr>`
    )
    .join('');

  return `<div class="table-scroll"><table><thead><tr><th scope="col">From / to</th>${headerCells}</tr></thead><tbody>${bodyRows}</tbody></table></div>`;
}

// ==========================================================================
// Input Rendering & State Synchronization
// ==========================================================================

function loadPreset(key) {
  const p = presets[key];
  state = {
    names: p.names.slice(),
    p: p.p.map((r) => r.slice()),
    v: p.v.slice(),
    mode: 'probabilities',
    k: 10,
  };

  $('input-mode').value = state.mode;
  $('steps').value = 10;
  $('state-count').value = state.names.length;
  $('preset-description').textContent = p.description;

  renderInputs();
  calculate();
}

function renderInputs() {
  const n = state.names.length;

  $('state-names').innerHTML = state.names
    .map(
      (s, i) =>
        `<div class="state-name">${dot(i)}<input data-name="${i}" aria-label="State ${i + 1} name" maxlength="45" value="${esc(s)}"></div>`
    )
    .join('');

  $('initial-inputs').innerHTML = state.v
    .map(
      (v, i) =>
        `<div class="initial-item"><label for="initial-${i}" data-initial-label="${i}">${esc(name(i))}</label><input id="initial-${i}" type="number" min="0" step="any" data-initial="${i}" value="${v}"></div>`
    )
    .join('');

  const colHeaders = state.names
    .map((_, i) => `<th scope="col" data-column="${i}">${esc(name(i))}</th>`)
    .join('');

  const matrixRows = state.p
    .map((r, i) => {
      const cells = r
        .map(
          (v, j) =>
            `<td><input type="number" step="any" min="0" data-i="${i}" data-j="${j}" aria-label="${esc(name(i))} to ${esc(name(j))}" value="${v}"></td>`
        )
        .join('');
      return `<tr id="matrix-row-${i}"><th scope="row" data-row-name="${i}">${esc(name(i))}</th>${cells}<td id="row-sum-${i}"></td></tr>`;
    })
    .join('');

  $('matrix-editor').innerHTML = `<table class="matrix-editor"><thead><tr><th scope="col">From / to</th>${colHeaders}<th scope="col">Σ row</th></tr></thead><tbody>${matrixRows}</tbody></table>`;
}

function updateLabels() {
  state.names.forEach((_, i) => {
    document.querySelector(`[data-column="${i}"]`).textContent = name(i);
    document.querySelector(`[data-row-name="${i}"]`).textContent = name(i);
    document.querySelector(`[data-initial-label="${i}"]`).textContent = name(i);

    state.names.forEach((_, j) => {
      document
        .querySelector(`[data-i="${i}"][data-j="${j}"]`)
        .setAttribute('aria-label', `${name(i)} to ${name(j)}`);
    });
  });
}

// ==========================================================================
// Validation & Calculation Pipeline
// ==========================================================================

function calculate() {
  clearTimeout(timer);

  const c = M.validate(state.p, state.v, state.mode, state.k);
  const size = Number($('state-count').value);

  if (
    !Number.isInteger(size) ||
    size < 2 ||
    size > 10 ||
    size !== state.names.length
  ) {
    c.valid = false;
    c.errors.unshift(
      'Set the number of states to an integer from 2 to 10, then leave the field to apply it.'
    );
  }

  c.rows.forEach((r, i) => {
    $(`matrix-row-${i}`).classList.toggle('invalid', !r.valid);
    $(`row-sum-${i}`).textContent = Number.isFinite(r.sum)
      ? r.sum.toFixed(4)
      : '—';
  });

  const invalid = c.rows.filter((r) => !r.valid).length;
  $('matrix-status').textContent = invalid
    ? `${invalid} invalid row${invalid === 1 ? '' : 's'}`
    : '✓ All rows valid';
  $('matrix-status').classList.toggle('bad', !!invalid);

  const total = M.sum(state.v);
  const validInitial =
    state.v.every((x) => Number.isFinite(x) && x >= 0) &&
    Number.isFinite(total) &&
    total > 0 &&
    (state.mode === 'counts' || Math.abs(total - 1) <= M.TOL + 1e-12);

  $('initial-status').textContent =
    state.mode === 'counts'
      ? `Starting total: ${Number.isFinite(total) ? total.toLocaleString() : '—'}`
      : `Probability sum: ${Number.isFinite(total) ? total.toFixed(4) : '—'}`;
  $('initial-status').classList.toggle('bad', !validInitial);

  $('steps').setAttribute(
    'aria-invalid',
    String(!Number.isSafeInteger(state.k) || state.k < 0 || state.k > 1000000)
  );

  document.querySelectorAll('[data-i]').forEach((el) => {
    el.setAttribute('aria-invalid', String(!c.rows[+el.dataset.i].valid));
  });

  document.querySelectorAll('[data-initial]').forEach((el) => {
    el.setAttribute('aria-invalid', String(!validInitial));
  });

  if (!c.valid) {
    showErrors(c.errors);
    return;
  }

  try {
    result = M.analyze(state.p, state.v, state.k, state.mode);
    $('errors').hidden = true;
    $('results').hidden = false;
    renderResults();
  } catch (e) {
    showErrors([e.message]);
  }
}

function showErrors(errors) {
  result = null;
  $('results').hidden = true;
  $('errors').hidden = false;
  $('errors').innerHTML =
    '<strong>Update your inputs to continue.</strong><br>' +
    errors.map(esc).join('<br>');
}

// ==========================================================================
// Results, Tabs & Visualization Rendering
// ==========================================================================

function renderResults() {
  const r = result;
  const names = state.names.map((_, i) => name(i));

  $('result-heading').textContent = `The chain at step ${state.k.toLocaleString()}`;
  $('computation-note').textContent = r.adjusted
    ? 'Inputs are scaled to unit totals for computation. Displayed results are rounded; exports use the selected precision.'
    : 'Displayed results are rounded; exports use the selected precision.';

  $('distribution').innerHTML = r.distribution
    .map((v, i) => {
      const pct = (v * 100).toFixed(2);
      const expectedNote =
        state.mode === 'counts' ? ` · ${f(v * r.total)} expected` : '';
      const barWidth = Math.max(0, Math.min(100, v * 100));

      return `<article class="stat-card"><div class="state-label">${dot(i)} ${esc(name(i))}</div><div class="value">${f(v)}</div><small>${pct}% probability${expectedNote}</small><div class="mini-bar"><span style="width:${barWidth}%;background:${colors[i]}"></span></div></article>`;
    })
    .join('');

  renderChart();
  renderStationary();

  $('view-power').innerHTML = `<h3>Transition matrix after ${state.k.toLocaleString()} steps</h3><p class="hint">Entry (i, j) is the probability of ending in j after k transitions, starting from i.</p><div style="margin-top:18px">${tableHTML(r.pk, names, names)}</div>`;

  renderAbsorption();
  renderGraph();
}

function renderStationary() {
  const r = result;
  const s = r.stationary;
  let html;

  if (s.unique) {
    const periodic = s.periods[0] > 1;
    const diagnosis = periodic
      ? `The closed class has period ${s.periods[0]}. A stationary vector exists, but convergence to it is not guaranteed for every starting distribution.`
      : 'Every starting distribution converges to this vector because the single closed class is aperiodic.';

    html = `<div class="notice ${periodic ? 'warning' : ''}"><strong>Unique stationary distribution${periodic ? ' · periodic chain' : ''}</strong><br>${diagnosis}</div><h3>Equilibrium vector · π*P = π*</h3>${vectorHTML(s.basis[0])}`;
  } else {
    html = `<div class="notice warning"><strong>${s.basis.length} closed classes · no unique stationary vector</strong><br>Every convex combination of the class vectors below is stationary. The initial distribution determines which classes are reached.</div>`;

    s.basis.forEach((v, j) => {
      html += `<h3>Closed class ${j + 1} · period ${s.periods[j]}</h3>${vectorHTML(v)}`;
    });

    const mixtureHint = s.periods.every((x) => x === 1)
      ? 'This is the limiting distribution for your initial values.'
      : 'This is the long-run time-average (Cesàro) limit. Step-by-step convergence is not guaranteed because a closed class is periodic.';

    const weightSummary = s.weights
      .map((w, j) => `class ${j + 1}: ${f(w)}`)
      .join(' · ');

    html += `<h3 class="table-title">Stationary mixture for your initial distribution</h3><p class="hint">${mixtureHint}</p>${vectorHTML(s.selected)}<p class="hint">Class weights: ${weightSummary}</p>`;
  }

  const classSummary = r.info.closed
    .map(
      (c, j) =>
        `Closed class ${j + 1}: ${c.states.map((i) => esc(name(i))).join(', ')} · period ${c.period}`
    )
    .join('<br>');

  html += `<div class="class-list"><strong>${r.info.classes.length === 1 ? 'Irreducible' : 'Reducible'}</strong> · ${r.info.transient.length} transient state${r.info.transient.length === 1 ? '' : 's'}<br>${classSummary}</div><p class="hint">A stationary distribution exists for every finite stochastic matrix. Periodicity affects convergence; the number of closed classes determines uniqueness.</p>`;

  $('view-stationary').innerHTML = html;
}

function renderAbsorption() {
  const a = result.absorption;

  if (!a) {
    $('view-absorption').innerHTML =
      '<h3>No absorbing states</h3><p class="hint">An absorbing state stays in itself with probability 1. This chain has none, so an absorbing-chain fundamental matrix does not apply.</p>';
    return;
  }

  const tn = a.transient.map(name);
  const an = a.absorbing.map(name);
  const all = state.names.map((_, i) => name(i));

  const noticeTitle = a.certain
    ? 'Absorption is certain from every state'
    : 'Absorbing states exist, but absorption is not certain from every state';

  const noticeBody = a.certain
    ? `Absorbing states: ${an.map(esc).join(', ')}.`
    : `Non-absorbing closed states: ${a.otherClosed.map((i) => esc(name(i))).join(', ')}. A state that can reach these has infinite unconditional time to absorption. Absorption probabilities can sum to less than 1.`;

  const timeChips = a.times
    .map(
      (x, i) =>
        `<div class="vector-chip">${dot(i)} ${esc(name(i))}<b>${f(x)}</b></div>`
    )
    .join('');

  const initialProbsText = a.initialProbabilities
    .map((v, j) => `${esc(an[j])}: ${f(v)}`)
    .join(' · ');

  let html = `<div class="notice ${a.certain ? '' : 'warning'}"><strong>${noticeTitle}</strong><br>${noticeBody}</div><h3>Expected transitions until absorption</h3><div class="vector-chips">${timeChips}</div><p class="hint">From your initial distribution: <strong>${f(a.initialTime)}</strong> expected steps. Already absorbed states take 0 steps.</p><h3 class="table-title">Absorption probabilities by starting state</h3>${tableHTML(a.probabilities, all, an)}<p class="hint">From your initial distribution: ${initialProbsText}</p>`;

  if (a.transient.length) {
    const nNote = a.certain
      ? 'Its row sums give expected absorption times.'
      : 'Here N measures visits before entering any closed class. Its row sums are not times to an absorbing state when absorption can fail.';

    html += `<h3 class="table-title">Fundamental matrix · N = (I − Q)⁻¹</h3><p class="hint">Nᵢⱼ is the expected number of visits to transient j, starting in transient i, including time 0. ${nNote}</p>${tableHTML(a.N, tn, tn)}<details class="class-list"><summary>Show Q, R, and B = NR</summary><h3>Transient transitions · Q</h3>${tableHTML(a.Q, tn, tn)}<h3 class="table-title">Transitions to absorbing states · R</h3>${tableHTML(a.R, tn, an)}<h3 class="table-title">Absorption probabilities · B</h3>${tableHTML(a.B, tn, an)}</details>`;
  } else {
    html +=
      '<p class="hint">There are no transient states; Q, R, and N are empty.</p>';
  }

  const orderNames = a.order.map(name);
  const blockNote = a.certain
    ? 'Block form: [Q R; 0 I].'
    : 'This is not the standard absorbing-chain block form because other closed classes exist.';

  html += `<details class="class-list"><summary>Show ${a.certain ? 'canonical' : 'reordered'} transition matrix</summary><p>Order: transient states, absorbing states${a.certain ? '' : ', other closed states'}. ${blockNote}</p>${tableHTML(a.canonical, orderNames, orderNames)}</details>`;

  $('view-absorption').innerHTML = html;
}

function renderChart() {
  const r = result;
  const W = Math.max(300, $('chart').clientWidth || 820);
  const H = 285;
  const L = 48;
  const R = 18;
  const T = 18;
  const B = 40;
  const pw = W - L - R;
  const ph = H - T - B;

  const x = (s) => L + (r.k ? s / r.k : 0) * pw;
  const y = (v) => T + (1 - v) * ph;

  let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="State probabilities from step 0 to ${r.k}"><title>State distributions over time</title>`;

  for (let i = 0; i <= 4; i++) {
    const v = i / 4;
    svg += `<line x1="${L}" y1="${y(v)}" x2="${W - R}" y2="${y(v)}" stroke="#e5ebee" stroke-dasharray="3 4"/><text x="${L - 12}" y="${y(v) + 4}" text-anchor="end">${v.toFixed(2)}</text>`;
  }

  const tickCount = W < 500 ? 4 : 6;
  const ticks =
    r.k === 0
      ? [0]
      : [
          ...new Set(
            Array.from({ length: tickCount }, (_, i) =>
              Math.round((r.k * i) / (tickCount - 1))
            )
          ),
        ];

  for (const s of ticks) {
    svg += `<text x="${x(s)}" y="${H - 17}" text-anchor="middle">${s.toLocaleString()}</text>`;
  }

  r.matrix.forEach((_, i) => {
    const d = r.history
      .map(
        (h, j) =>
          `${j ? 'L' : 'M'}${x(h.step).toFixed(2)},${y(h.values[i]).toFixed(2)}`
      )
      .join(' ');

    svg += `<path d="${d}" fill="none" stroke="${colors[i]}" stroke-width="2.6" stroke-linejoin="round"><title>${esc(name(i))}</title></path><circle cx="${x(r.k)}" cy="${y(r.distribution[i])}" r="3.5" fill="${colors[i]}"/>`;
  });

  svg += `<line id="chart-cursor" x1="${L}" y1="${T}" x2="${L}" y2="${H - B}" stroke="#83929c" stroke-dasharray="3 3" visibility="hidden"/></svg>`;

  $('chart').innerHTML = svg;
  $('chart-legend').innerHTML = r.matrix
    .map((_, i) => `<span>${dot(i)}${esc(name(i))}</span>`)
    .join('');

  $('chart-description').textContent =
    r.stride > 1
      ? `Sampled every ${r.stride} steps, with the final step included. Sampling can hide periodic oscillations; see Stationary for the period diagnosis.`
      : 'Follow each state’s probability across every transition.';

  const chart = $('chart').querySelector('svg');
  chart.addEventListener('pointermove', (e) => {
    const rect = chart.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const step = Math.max(0, Math.min(r.k, Math.round(((px - L) / pw) * r.k)));
    const point = r.history.reduce(
      (best, h) =>
        Math.abs(h.step - step) < Math.abs(best.step - step) ? h : best,
      r.history[0]
    );

    const line = $('chart-cursor');
    line.setAttribute('x1', x(point.step));
    line.setAttribute('x2', x(point.step));
    line.setAttribute('visibility', 'visible');

    $('chart-readout').textContent =
      `Step ${point.step.toLocaleString()} · ` +
      point.values.map((v, i) => `${name(i)} ${f(v)}`).join(' · ');
  });
}

function renderGraph() {
  if (!result) return;

  const p = result.matrix;
  const n = p.length;
  const W = 760;
  const H = 540;
  const cx = W / 2;
  const cy = H / 2;
  const rad = n === 2 ? 145 : 180;
  const nodeR = 31;
  const threshold = Number($('edge-threshold').value);

  if (!Number.isFinite(threshold) || threshold < 0 || threshold > 1) {
    $('graph').textContent = 'Use an edge threshold from 0 to 1.';
    return;
  }

  const nodes = p.map((_, i) => {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / n;
    return { x: cx + rad * Math.cos(a), y: cy + rad * Math.sin(a), a };
  });

  let edges = '';
  let labels = '';
  const list = [];

  p.forEach((row, i) =>
    row.forEach((v, j) => {
      if (v <= 0 || v < threshold) return;

      list.push([i, j, v]);
      const a = nodes[i];
      const b = nodes[j];
      const title = `${esc(name(i))} to ${esc(name(j))}: ${f(v)}`;

      if (i === j) {
        const ux = Math.cos(a.a);
        const uy = Math.sin(a.a);
        const vx = -uy;
        const vy = ux;
        const sx = a.x + ux * 22 + vx * 22;
        const sy = a.y + uy * 22 + vy * 22;
        const ex = a.x + ux * 22 - vx * 22;
        const ey = a.y + uy * 22 - vy * 22;

        edges += `<path d="M${sx},${sy} C${a.x + ux * 95 + vx * 65},${a.y + uy * 95 + vy * 65} ${a.x + ux * 95 - vx * 65},${a.y + uy * 95 - vy * 65} ${ex},${ey}" fill="none" stroke="${colors[i]}" stroke-opacity=".6" stroke-width="1.7" marker-end="url(#arrow-${i})"><title>${title}</title></path>`;
        labels += `<text x="${a.x + ux * 79}" y="${a.y + uy * 79 + 4}" text-anchor="middle" font-size="12" fill="#405563" paint-order="stroke" stroke="white" stroke-width="5">${f(v)}</text>`;
        return;
      }

      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const mx = (a.x + b.x) / 2 - (dy / d) * 40;
      const my = (a.y + b.y) / 2 + (dx / d) * 40;

      const sa = Math.atan2(my - a.y, mx - a.x);
      const ea = Math.atan2(b.y - my, b.x - mx);
      const sx = a.x + nodeR * Math.cos(sa);
      const sy = a.y + nodeR * Math.sin(sa);
      const ex = b.x - (nodeR + 5) * Math.cos(ea);
      const ey = b.y - (nodeR + 5) * Math.sin(ea);

      edges += `<path d="M${sx},${sy} Q${mx},${my} ${ex},${ey}" fill="none" stroke="${colors[i]}" stroke-opacity=".5" stroke-width="${1 + v * 2}" marker-end="url(#arrow-${i})"><title>${title}</title></path>`;
      labels += `<text x="${0.25 * sx + 0.5 * mx + 0.25 * ex}" y="${0.25 * sy + 0.5 * my + 0.25 * ey}" text-anchor="middle" font-size="11" fill="#405563" paint-order="stroke" stroke="white" stroke-width="5">${f(v)}</text>`;
    })
  );

  const markers = p
    .map(
      (_, i) =>
        `<marker id="arrow-${i}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10Z" fill="${colors[i]}"/></marker>`
    )
    .join('');

  let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Directed state transition graph"><defs>${markers}</defs>${edges}${labels}`;

  nodes.forEach((a, i) => {
    const short = name(i).length > 14 ? name(i).slice(0, 12) + '…' : name(i);
    const isAbsorbing = result.absorption?.absorbing.includes(i);
    const innerRing = isAbsorbing
      ? `<circle cx="${a.x}" cy="${a.y}" r="26" fill="none" stroke="${colors[i]}"/>`
      : '';

    svg += `<g><title>${esc(name(i))}${isAbsorbing ? ' (absorbing)' : ''}</title><circle cx="${a.x}" cy="${a.y}" r="${nodeR}" fill="white" stroke="${colors[i]}" stroke-width="2.5"/>${innerRing}<text x="${a.x}" y="${a.y + 5}" text-anchor="middle" font-size="14" font-weight="600" fill="${colors[i]}">${i + 1}</text><text x="${a.x}" y="${a.y + nodeR + 20}" text-anchor="middle" font-size="13" fill="#182d3b" paint-order="stroke" stroke="white" stroke-width="4">${esc(short)}</text></g>`;
  });

  $('graph').innerHTML = svg + '</svg>';

  const transitionRows = list
    .map(
      ([i, j, v]) =>
        `<tr><th scope="row">${esc(name(i))}</th><td>${esc(name(j))}</td><td>${f(v)}</td></tr>`
    )
    .join('');

  $('edge-list').innerHTML = `<details><summary>View ${list.length} shown transitions as a table</summary><div class="table-scroll"><table><thead><tr><th>From</th><th>To</th><th>Probability</th></tr></thead><tbody>${transitionRows}</tbody></table></div></details>`;
}

// ==========================================================================
// Export Formatting (Markdown, LaTeX, CSV) & Clipboard / Toast UI
// ==========================================================================

function exportSections() {
  const r = result;
  const names = state.names.map((_, i) => name(i));

  const s = [
    {
      title: 'Transition matrix P (computational, normalized)',
      a: r.matrix,
      rows: names,
      cols: names,
    },
    {
      title: `Initial distribution (${r.mode}; original total ${r.total})`,
      a: [r.pi0],
      rows: ['pi0'],
      cols: names,
    },
    {
      title: `Distribution at step ${r.k}`,
      a: [r.distribution],
      rows: ['pi_k'],
      cols: names,
    },
    {
      title: `Transition matrix P^${r.k}`,
      a: r.pk,
      rows: names,
      cols: names,
    },
    {
      title: 'Stationary basis vectors',
      a: r.stationary.basis,
      rows: r.stationary.basis.map(
        (_, i) => `Class ${i + 1} (period ${r.stationary.periods[i]})`
      ),
      cols: names,
    },
    {
      title: 'Closed-class hitting weights from pi0',
      a: [r.stationary.weights],
      rows: ['Weight'],
      cols: r.stationary.weights.map((_, i) => `Class ${i + 1}`),
    },
    {
      title: 'Initial-dependent stationary mixture / Cesaro limit',
      a: [r.stationary.selected],
      rows: ['Mixture'],
      cols: names,
    },
  ];

  if (r.mode === 'counts') {
    s.push({
      title: 'Expected counts at step k',
      a: [r.distribution.map((v) => v * r.total)],
      rows: ['Count'],
      cols: names,
    });
  }

  const a = r.absorption;
  if (a) {
    const tn = a.transient.map(name);
    const an = a.absorbing.map(name);
    const order = a.order.map(name);

    s.push(
      {
        title: 'Reordered transition matrix',
        a: a.canonical,
        rows: order,
        cols: order,
      },
      {
        title: 'Absorption probabilities by starting state',
        a: a.probabilities,
        rows: names,
        cols: an,
      },
      {
        title: 'Expected steps to absorption (unconditional)',
        a: a.times.map((x) => [x]),
        rows: names,
        cols: ['Steps'],
      },
      {
        title: 'Absorption from initial distribution',
        a: [a.initialProbabilities],
        rows: ['Probability'],
        cols: an,
      },
      {
        title: 'Expected steps from initial distribution',
        a: [[a.initialTime]],
        rows: ['pi0'],
        cols: ['Steps'],
      }
    );

    if (tn.length) {
      s.push(
        {
          title: 'Q: transient transitions',
          a: a.Q,
          rows: tn,
          cols: tn,
        },
        {
          title: 'R: transitions to absorbing states',
          a: a.R,
          rows: tn,
          cols: an,
        },
        {
          title: 'N: fundamental matrix (visits before any closed class)',
          a: a.N,
          rows: tn,
          cols: tn,
        },
        {
          title: 'B = NR: transient absorption probabilities',
          a: a.B,
          rows: tn,
          cols: an,
        }
      );
    }
  }

  return s;
}

function exportNotes() {
  const r = result;
  return `${r.stationary.unique ? 'Unique stationary distribution.' : 'Multiple stationary distributions; all convex combinations of the basis are stationary.'} Closed-class periods: ${r.stationary.periods.join(', ')}. ${r.stationary.periods.some((x) => x > 1) ? 'Periodicity means stepwise convergence is not guaranteed.' : ''} ${r.absorption && !r.absorption.certain ? 'Absorption is not certain from every state; infinite times mean a non-absorbing closed class is reachable.' : ''} Floating-point results; precision ${precision} decimals. Accepted inputs are normalized to unit totals.`;
}

const md = (s) =>
  String(s)
    .replace(/\\/g, '\\\\')
    .replace(/\|/g, '\\|')
    .replace(/[\r\n]/g, ' ')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

const tex = (s) =>
  String(s).replace(
    /[\\{}$&#_%~^]/g,
    (c) =>
      ({
        '\\': '\\textbackslash{}',
        '{': '\\{',
        '}': '\\}',
        $: '\\$',
        '&': '\\&',
        '#': '\\#',
        _: '\\_',
        '%': '\\%',
        '~': '\\textasciitilde{}',
        '^': '\\textasciicircum{}',
      }[c])
  );

function markdown() {
  const sections = exportSections()
    .map((s) => {
      const header = `| State | ${s.cols.map(md).join(' | ')} |`;
      const divider = `| --- | ${s.cols.map(() => '---:').join(' | ')} |`;
      const rows = s.a
        .map((row, i) => `| ${md(s.rows[i])} | ${row.map(f).join(' | ')} |`)
        .join('\n');

      return `## ${s.title}\n\n${header}\n${divider}\n${rows}`;
    })
    .join('\n\n');

  return `# Markov chain analysis\n\n${exportNotes()}\n\n${sections}`;
}

function latex() {
  const sections = exportSections()
    .map((s) => {
      const colAlign = 'r'.repeat(s.cols.length);
      const colHeaders = s.cols.map((c) => `\\text{${tex(c)}}`).join(' & ');
      const rows = s.a
        .map(
          (row, i) =>
            `\\text{${tex(s.rows[i])}} & ${row
              .map((x) => (Number.isFinite(x) ? f(x) : '\\infty'))
              .join(' & ')} \\\\`
        )
        .join('\n');

      return `\\subsection*{${tex(s.title)}}\n\\[\n\\begin{array}{l${colAlign}}\n\\text{State} & ${colHeaders} \\\\\n\\hline\n${rows}\n\\end{array}\n\\]`;
    })
    .join('\n\n');

  return `% Compile with LuaLaTeX for Unicode state names.\n\\documentclass{article}\n\\usepackage{amsmath}\n\\usepackage[margin=1in,landscape]{geometry}\n\\begin{document}\n\\section*{Markov chain analysis}\n${tex(exportNotes())}\n\n${sections}\n\\end{document}\n`;
}

function csv() {
  const quote = (v) => '"' + String(v).replace(/"/g, '""') + '"';
  const rows = [['Markov chain analysis'], [exportNotes()], []];

  exportSections().forEach((s) => {
    rows.push(
      [s.title],
      ['State', ...s.cols],
      ...s.a.map((r, i) => [s.rows[i], ...r.map(f)]),
      []
    );
  });

  return '\uFEFF' + rows.map((r) => r.map(quote).join(',')).join('\r\n');
}

function toast(message) {
  $('toast').textContent = message;
  $('toast').style.display = 'block';
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => ($('toast').style.display = 'none'), 3500);
}

async function copy(kind) {
  if (!result) return;

  const text = kind === 'markdown' ? markdown() : latex();
  try {
    await navigator.clipboard.writeText(text);
    toast(`${kind === 'markdown' ? 'Markdown' : 'LaTeX'} copied`);
  } catch {
    $('copy-text').value = text;
    $('copy-dialog').showModal();
    $('copy-text').focus();
    $('copy-text').select();
  }
}

function selectTab(tab, focus = false) {
  activeTab = tab;
  document.querySelectorAll('[data-tab]').forEach((b) => {
    const selected = b.dataset.tab === tab;
    b.setAttribute('aria-selected', selected);
    b.tabIndex = selected ? 0 : -1;
    if (selected && focus) b.focus();
    $(`view-${b.dataset.tab}`).hidden = !selected;
  });
}

// ==========================================================================
// Event Listeners & Initialization
// ==========================================================================

$('preset').addEventListener('change', (e) => loadPreset(e.target.value));

$('state-count').addEventListener('input', () => {
  const n = Number($('state-count').value);
  if (!Number.isInteger(n) || n < 2 || n > 10) {
    $('state-count').setAttribute('aria-invalid', 'true');
    showErrors(['Number of states must be an integer from 2 to 10.']);
  }
});

$('state-count').addEventListener('change', (e) => {
  const n = Number(e.target.value);
  if (!Number.isInteger(n) || n < 2 || n > 10) {
    e.target.setAttribute('aria-invalid', 'true');
    toast('Use an integer from 2 to 10.');
    return;
  }

  e.target.setAttribute('aria-invalid', 'false');
  state.names = Array.from(
    { length: n },
    (_, i) => state.names[i] || `State ${i + 1}`
  );
  state.p = M.identity(n);
  state.v = Array.from({ length: n }, (_, i) => (i === 0 ? 1 : 0));
  $('preset-description').textContent =
    'Custom chain. Start with identity transitions and edit each row.';

  renderInputs();
  calculate();
});

$('state-names').addEventListener('input', (e) => {
  if (e.target.dataset.name !== undefined) {
    state.names[+e.target.dataset.name] = e.target.value;
    updateLabels();
    if (result) renderResults();
  }
});

$('matrix-editor').addEventListener('input', (e) => {
  if (e.target.dataset.i !== undefined) {
    state.p[+e.target.dataset.i][+e.target.dataset.j] =
      e.target.value === '' ? NaN : Number(e.target.value);
    calculate();
  }
});

$('initial-inputs').addEventListener('input', (e) => {
  if (e.target.dataset.initial !== undefined) {
    state.v[+e.target.dataset.initial] =
      e.target.value === '' ? NaN : Number(e.target.value);
    calculate();
  }
});

$('steps').addEventListener('input', (e) => {
  state.k = e.target.value === '' ? NaN : Number(e.target.value);
  timer = setTimeout(calculate, 100);
});

$('input-mode').addEventListener('change', (e) => {
  const old = state.mode;
  state.mode = e.target.value;

  if (
    old === 'counts' &&
    state.mode === 'probabilities' &&
    state.v.every((v) => Number.isFinite(v) && v >= 0) &&
    M.sum(state.v) > 0
  ) {
    const total = M.sum(state.v);
    state.v = state.v.map((v) => v / total);
    renderInputs();
  }

  calculate();
});

$('normalize').addEventListener('click', () => {
  try {
    state.p = M.normalizeRows(state.p);
    renderInputs();
    calculate();
    toast('Rows normalized to a sum of 1.');
  } catch (e) {
    toast(e.message);
  }
});

$('precision').addEventListener('change', (e) => {
  precision = +e.target.value;
  if (result) renderResults();
});

$('edge-threshold').addEventListener('input', renderGraph);

document.querySelectorAll('[data-tab]').forEach((b) => {
  b.addEventListener('click', () => selectTab(b.dataset.tab));
  b.addEventListener('keydown', (e) => {
    const tabs = ['stationary', 'power', 'absorption', 'graph'];
    const i = tabs.indexOf(activeTab);

    if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
      e.preventDefault();
      const nextTab =
        e.key === 'Home'
          ? tabs[0]
          : e.key === 'End'
          ? tabs.at(-1)
          : tabs[(i + (e.key === 'ArrowRight' ? 1 : 3)) % 4];
      selectTab(nextTab, true);
    }
  });
});

$('copy-markdown').addEventListener('click', () => copy('markdown'));
$('copy-latex').addEventListener('click', () => copy('latex'));
$('close-dialog').addEventListener('click', () => $('copy-dialog').close());

$('download-csv').addEventListener('click', () => {
  if (!result) return;

  const url = URL.createObjectURL(
    new Blob([csv()], { type: 'text/csv;charset=utf-8;' })
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = `markov-analysis-k${state.k}.csv`;
  a.click();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast('Analysis downloaded as CSV.');
});

loadPreset('brand');
/* Pure, dependency-free discrete-time Markov chain mathematics. Row-vector convention. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.MarkovMath = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const TOL = 1e-4;

  // ==========================================================================
  // Matrix & Vector Primitives
  // ==========================================================================

  const sum = (a) => a.reduce((s, v) => s + v, 0);

  const identity = (n) =>
    Array.from({ length: n }, (_, i) =>
      Array.from({ length: n }, (_, j) => +(i === j))
    );

  const multiply = (a, b) =>
    a.map((row) =>
      b[0].map((_, j) => sum(row.map((v, k) => v * b[k][j])))
    );

  const vectorMultiply = (v, p) =>
    p[0].map((_, j) => sum(v.map((x, i) => x * p[i][j])));

  function power(p, k) {
    if (!Number.isSafeInteger(k) || k < 0) {
      throw Error('Steps must be a non-negative safe integer.');
    }

    let a = p.map((r) => r.slice());
    let r = identity(p.length);

    while (k > 0) {
      if (k % 2 === 1) {
        r = multiply(r, a);
      }
      k = Math.floor(k / 2);
      if (k) {
        a = multiply(a, a);
      }
    }

    return r;
  }

  // ==========================================================================
  // Input Validation & Normalization
  // ==========================================================================

  function validate(p, v, mode = 'probabilities', k = 10) {
    const n = p.length;
    const errors = [];

    if (n < 2 || n > 10 || p.some((r) => r.length !== n)) {
      errors.push('Use a square matrix with 2–10 states.');
    }

    const rows = p.map((r) => ({
      sum: sum(r),
      valid:
        r.every((x) => Number.isFinite(x) && x >= 0) &&
        Math.abs(sum(r) - 1) <= TOL + 1e-12,
    }));

    rows.forEach((r, i) => {
      if (!r.valid) {
        errors.push(
          `Row ${i + 1} needs non-negative finite values with sum 1 (±0.0001).`
        );
      }
    });

    const invalidInitial =
      v.length !== n ||
      v.some((x) => !Number.isFinite(x) || x < 0) ||
      !Number.isFinite(sum(v)) ||
      sum(v) <= 0 ||
      (mode === 'probabilities' && Math.abs(sum(v) - 1) > TOL + 1e-12);

    if (invalidInitial) {
      errors.push(
        mode === 'counts'
          ? 'Starting counts must be finite, non-negative, and have a positive total.'
          : 'Initial probabilities must be non-negative and sum to 1 (±0.0001).'
      );
    }

    if (!Number.isSafeInteger(k) || k < 0 || k > 1000000) {
      errors.push('Steps must be an integer from 0 to 1,000,000.');
    }

    return { valid: !errors.length, errors, rows };
  }

  function normalizeRows(p) {
    return p.map((r, i) => {
      if (
        r.some((x) => !Number.isFinite(x) || x < 0) ||
        !Number.isFinite(sum(r)) ||
        sum(r) <= 0
      ) {
        throw Error(
          `Cannot normalize row ${i + 1}: use non-negative values with a positive total.`
        );
      }
      return r.map((x) => x / sum(r));
    });
  }

  // ==========================================================================
  // Linear System Solver (Gaussian Elimination with Partial Pivoting)
  // ==========================================================================

  function solve(a, b) {
    const n = a.length;
    if (!n) return [];

    const m = a.map((r, i) => [...r, b[i]]);

    for (let col = 0; col < n; col++) {
      let pivot = col;
      for (let i = col + 1; i < n; i++) {
        if (Math.abs(m[i][col]) > Math.abs(m[pivot][col])) {
          pivot = i;
        }
      }

      if (m[pivot][col] === 0 || !Number.isFinite(m[pivot][col])) {
        throw Error(
          'Numerically singular system. Try less extreme probabilities.'
        );
      }

      [m[col], m[pivot]] = [m[pivot], m[col]];

      const d = m[col][col];
      for (let j = col; j <= n; j++) {
        m[col][j] /= d;
      }

      for (let i = 0; i < n; i++) {
        if (i !== col) {
          const f = m[i][col];
          for (let j = col; j <= n; j++) {
            m[i][j] -= f * m[col][j];
          }
        }
      }
    }

    const x = m.map((r) => r[n]);
    if (x.some((v) => !Number.isFinite(v))) {
      throw Error('Numerical overflow. Try less extreme probabilities.');
    }

    return x;
  }

  const inverse = (a) => {
    const n = a.length;
    const columns = identity(n).map((b) => solve(a, b));
    return identity(n).map((_, i) => columns.map((c) => c[i]));
  };

  // ==========================================================================
  // Chain Structure & Stationary Distribution
  // ==========================================================================

  const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));

  function structure(p) {
    const n = p.length;
    const reach = p.map((r, i) => r.map((v, j) => v > 0 || i === j));

    // Floyd-Warshall transitive closure for state reachability
    for (let k = 0; k < n; k++) {
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          reach[i][j] ||= reach[i][k] && reach[k][j];
        }
      }
    }

    const seen = new Set();
    const classes = [];

    for (let i = 0; i < n; i++) {
      if (!seen.has(i)) {
        const states = Array.from({ length: n }, (_, j) => j).filter(
          (j) => reach[i][j] && reach[j][i]
        );
        states.forEach((j) => seen.add(j));

        const closed = states.every((a) =>
          p[a].every((v, b) => v === 0 || states.includes(b))
        );

        let period = 0;
        if (closed) {
          const d = { [states[0]]: 0 };
          const queue = [states[0]];

          for (const a of queue) {
            for (const b of states) {
              if (p[a][b] > 0 && d[b] === undefined) {
                d[b] = d[a] + 1;
                queue.push(b);
              }
            }
          }

          for (const a of states) {
            for (const b of states) {
              if (p[a][b] > 0) {
                period = gcd(period, d[a] + 1 - d[b]);
              }
            }
          }
        }

        classes.push({ states, closed, period });
      }
    }

    return {
      classes,
      closed: classes.filter((c) => c.closed),
      transient: classes.filter((c) => !c.closed).flatMap((c) => c.states),
      reach,
    };
  }

  function stationary(p, info = structure(p)) {
    const basis = info.closed.map((c) => {
      const ids = c.states;
      const m = ids.length;

      const a = ids.map((j) =>
        ids.map((i) =>
          i === j ? -sum(p[i].filter((_, k) => k !== i)) : p[i][j]
        )
      );
      const b = Array(m).fill(0);

      // Replace last balance equation with normalization constraint (sum = 1)
      a[m - 1] = Array(m).fill(1);
      b[m - 1] = 1;

      const local = solve(a, b);
      const total = sum(local);
      const v = Array(p.length).fill(0);

      ids.forEach((id, j) => {
        v[id] = Math.max(0, local[j] / total);
      });

      return v;
    });

    return {
      unique: basis.length === 1,
      basis,
      periods: info.closed.map((c) => c.period),
    };
  }

  // ==========================================================================
  // Full Chain Analysis
  // ==========================================================================

  function analyze(p, initial, k = 10, mode = 'probabilities') {
    const check = validate(p, initial, mode, k);
    if (!check.valid) {
      throw Error(check.errors.join(' '));
    }

    const adjusted = p.some((r) => sum(r) !== 1) || sum(initial) !== 1;
    const matrix = normalizeRows(p);
    const total = sum(initial);
    const pi0 = initial.map((x) => x / total);
    const pk = power(matrix, k);
    const distribution = vectorMultiply(pi0, pk);
    const info = structure(matrix);
    const stat = stationary(matrix, info);

    // Fundamental matrix N = (I - Q)^-1 and class hitting probabilities
    const t = info.transient;
    const Q = t.map((i) => t.map((j) => matrix[i][j]));
    const N = t.length
      ? inverse(
          Q.map((r, i) =>
            r.map((x, j) =>
              i === j ? sum(matrix[t[i]].filter((_, c) => c !== t[i])) : -x
            )
          )
        )
      : [];

    const classR = t.map((i) =>
      info.closed.map((c) => sum(c.states.map((j) => matrix[i][j])))
    );
    const classB = t.length ? multiply(N, classR) : [];

    const weights = info.closed.map(
      (c, j) =>
        sum(c.states.map((i) => pi0[i])) +
        sum(t.map((i, a) => pi0[i] * classB[a][j]))
    );
    const selected = matrix.map((_, i) =>
      sum(weights.map((w, j) => w * stat.basis[j][i]))
    );

    // Absorbing-state analysis (if any absorbing states exist)
    const absorbing = matrix
      .map((r, i) => (r.every((v, j) => v === (i === j ? 1 : 0)) ? i : -1))
      .filter((i) => i >= 0);

    let absorption = null;
    if (absorbing.length) {
      const bad = info.closed.filter((c) => !absorbing.includes(c.states[0]));
      const R = t.map((i) => absorbing.map((j) => matrix[i][j]));
      const B = t.length ? multiply(N, R) : [];

      const times = matrix.map((_, i) =>
        absorbing.includes(i)
          ? 0
          : bad.some((c) => info.reach[i][c.states[0]])
          ? Infinity
          : sum(N[t.indexOf(i)])
      );

      const probabilities = matrix.map((_, i) =>
        absorbing.map((a, j) =>
          i === a
            ? 1
            : t.includes(i)
            ? Math.max(0, Math.min(1, B[t.indexOf(i)][j]))
            : 0
        )
      );

      const order = [...t, ...absorbing, ...bad.flatMap((c) => c.states)];

      absorption = {
        absorbing,
        transient: t,
        otherClosed: bad.flatMap((c) => c.states),
        certain: !bad.length,
        Q,
        R,
        N,
        B,
        times,
        probabilities,
        order,
        canonical: order.map((i) => order.map((j) => matrix[i][j])),
        initialProbabilities: absorbing.map((_, j) =>
          sum(pi0.map((v, i) => v * probabilities[i][j]))
        ),
        initialTime: times.some((x, i) => !Number.isFinite(x) && pi0[i] > 0)
          ? Infinity
          : sum(times.map((x, i) => (pi0[i] === 0 ? 0 : pi0[i] * x))),
      };
    }

    // Exact plotted steps through 2,000; otherwise sample powers, retaining both endpoints.
    const stride = Math.max(1, Math.ceil(k / 2000));
    const steps = [];
    for (let s = 0; s <= k; s += stride) {
      steps.push(s);
    }
    if (steps.at(-1) !== k) {
      steps.push(k);
    }

    const jump = power(matrix, stride);
    let current = pi0.slice();
    const history = steps.map((step, index) => {
      if (index) {
        current =
          step - steps[index - 1] === stride
            ? vectorMultiply(current, jump)
            : vectorMultiply(pi0, power(matrix, step));
      }
      return { step, values: current.slice() };
    });

    const residual = Math.max(
      ...stat.basis.flatMap((v) =>
        vectorMultiply(v, matrix).map((x, i) => Math.abs(x - v[i]))
      )
    );

    if (
      residual > 1e-7 ||
      N.some((r) => r.some((x) => !Number.isFinite(x) || x < -1e-7))
    ) {
      throw Error(
        'Numerical instability detected. Try less extreme probabilities.'
      );
    }

    return {
      matrix,
      pi0,
      k,
      mode,
      total,
      pk,
      distribution,
      info,
      stationary: { ...stat, weights, selected, residual },
      absorption,
      history,
      stride,
      adjusted,
    };
  }

  return {
    TOL,
    sum,
    identity,
    multiply,
    vectorMultiply,
    power,
    validate,
    normalizeRows,
    solve,
    inverse,
    structure,
    stationary,
    analyze,
  };
});
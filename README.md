# Markov Lab

A dependency-free, responsive discrete-time Markov chain calculator. Open `markov-lab.html` directly for the complete offline app, or serve `dist/` using `npm start` (Python 3, port 4173). No installation or build is needed to run it.

## Features

- 2–10 editable named states, three presets, matrix validation and row normalization.
- Probability or starting-count inputs; k from 0 through 1,000,000; 4/6/8 decimal display.
- Distribution π₀Pᵏ, expected counts, Pᵏ, stationary basis vectors, communicating classes and class periods.
- Initial-dependent stationary mixture (Cesàro limit); convergence is distinguished from stationarity.
- Absorbing states, canonical ordering, Q, R, N, B, hitting probabilities and unconditional expected absorption times.
- SVG convergence chart and directed graph, an optional edge threshold and an accessible transition table.
- Markdown and complete LaTeX document copying (LuaLaTeX recommended for Unicode names), plus a CSV containing all analysis matrices. Clipboard fallback supports direct offline use.

## Source and verification

`dist/math.js` is a pure math module usable through `require()` in Node or `MarkovMath` in a browser. `dist/app.js` handles rendering and interaction. `dist/styles.css` contains responsive styles.

Run `npm test` for 18 tests covering known analytic solutions, random chains, periodicity, reducibility, partial absorption, tiny transition probabilities, validation, counts and exports. Run `node scripts/build-standalone.cjs` after changing the app to regenerate the offline HTML.

## Mathematical conventions

- Row-stochastic matrices and row distributions: πₖ = π₀Pᵏ. Matrix powers use exponentiation by squaring.
- Matrix rows and initial probabilities must sum to 1 within 0.0001. Accepted inputs are normalized for computation; negative or nonfinite entries are rejected. Counts require a positive finite total.
- Reachability uses every strictly positive edge, including very small ones. Closed communicating classes determine stationary uniqueness. The period is computed using the gcd of cycle lengths via graph distances.
- Each closed class has one stationary basis vector. Their convex combinations are all stationary distributions. Hitting probabilities from π₀ select the time-average limit; when all closed classes are aperiodic, this is also the ordinary limit. Periodicity alone does not imply a lack of a stationary vector.
- For absorption, Q contains only genuine transient states. If there are other closed classes, N remains the expected number of transient visits before entering any closed class. B = NR computes probabilities of reaching the absorbing singleton classes. Expected time to an absorbing state is infinite from any state that can reach a non-absorbing closed class. Already absorbed states take zero steps. The standard canonical block form [Q R; 0 I] is shown only for a fully absorbing chain.
- Calculations use double precision, not exact rational arithmetic. Partial pivoting and off-diagonal sums reduce cancellation in stationary/fundamental systems. A numerical failure is surfaced as an error. Very ill-conditioned inputs may exceed available precision.
- Every chart step is plotted through k = 2,000. Larger k uses at most 2,002 samples and retains both endpoints; a displayed warning explains that sampling can hide oscillation. Numeric analysis still uses the exact requested integer k (within floating-point accuracy).

Reference: [Yale Markov chain notes](https://cs.yale.edu/homes/aspnes/pinewiki/MarkovChains.html) and [Grinstead & Snell, Chapter 11](https://chance.dartmouth.edu/teaching_aids/books_articles/probability_book/Chapter11.pdf).
